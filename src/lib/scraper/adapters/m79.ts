import * as cheerio from 'cheerio';
import { politeFetch } from '../robots';
import type { CategorySlug, ScrapeOptions, ScrapedOffer, StoreAdapter } from '../types';
import {
	cleanMpnDisplay,
	cleanText,
	isPlaceholderImage,
	parsePriceCents,
	resolveHttpsUrl
} from '../utils';

const BASE_URL = 'https://www.m79.lv';

const CATEGORY_URLS: Record<CategorySlug, string> = {
	monitors: `${BASE_URL}/c/category/Monitori`,
	gpus: `${BASE_URL}/c/category/Videokartes`,
	cpus: `${BASE_URL}/c/category/Procesori`,
	ram: `${BASE_URL}/c/category/Operativa+atmina+(RAM)`,
	ssds: `${BASE_URL}/c/category/SSD+diski`,
	motherboards: `${BASE_URL}/c/category/Matesplates`
};

function parseM79ProductUrl(href: string): {
	externalId: string;
	brandHint: string | null;
	mpnHint: string | null;
} {
	// Format: /p/products/119359/Videokartes/GIGABYTE/GV-N507TGAMING+OC-16GD+1.0
	const m = href.match(/\/p\/products\/(\d+)\/[^/]+\/([^/]+)\/([^/?#]+)/i);
	if (!m) {
		const idMatch = href.match(/\/(\d+)(?:\/|$)/);
		return {
			externalId: idMatch?.[1] ?? href.slice(-32),
			brandHint: null,
			mpnHint: null
		};
	}
	const decodePart = (s: string) => {
		try {
			return decodeURIComponent(s.replace(/\+/g, ' ')).trim();
		} catch {
			return s.replace(/\+/g, ' ').trim();
		}
	};
	const brand = decodePart(m[2]);
	const rawMpn = decodePart(m[3]);
	return {
		externalId: m[1],
		brandHint: brand && brand.length >= 2 ? brand : null,
		mpnHint: cleanMpnDisplay(rawMpn)
	};
}

function isOutOfStock(label: string): boolean {
	return /nav\s+noliktav|izp[aā]rdot|nav\s+pieejam|p[aā]rdots/i.test(label);
}

export const m79Adapter: StoreAdapter = {
	store: {
		slug: 'm79',
		name: 'M79.lv',
		countryCode: 'LV',
		domain: 'www.m79.lv',
		rating: 4.6,
		reviewCount: 3840,
		shippingBaseCents: 399,
		freeShippingThresholdCents: 15000,
		deliveryNote: '1-3 darba dienas',
		adapterType: 'html_scrape',
		minDelayMs: 650
	},
	supportedCategories: ['monitors', 'gpus', 'cpus', 'ram', 'ssds', 'motherboards'],

	async scrapeCategory(category: CategorySlug, options?: ScrapeOptions): Promise<ScrapedOffer[]> {
		const baseUrl = CATEGORY_URLS[category];
		if (!baseUrl) return [];
		const maxPages = options?.maxPagesPerCategory ?? 2;
		const log = options?.logger ?? (() => {});
		const offers: ScrapedOffer[] = [];
		const seenIds = new Set<string>();

		for (let page = 1; page <= maxPages; page++) {
			const pageUrl = page === 1 ? baseUrl : `${baseUrl}?page=${page}`;
			const res = await politeFetch(pageUrl, { minDelayMs: this.store.minDelayMs });
			if (!res.ok) {
				log(`[m79] ${category} p${page} skipped: ${res.blockedReason ?? res.status}`);
				break;
			}

			const $ = cheerio.load(res.text);
			const cards = $('.product_card');
			if (cards.length === 0) break;

			let pageAdded = 0;
			cards.each((_, el) => {
				const card = $(el);
				const linkEl = card.find('a[href*="/p/products/"]').first();
				const href = linkEl.attr('href');
				if (!href) return;

				const fullUrl = resolveHttpsUrl(href, BASE_URL);
				if (!fullUrl) return;

				const { externalId, brandHint, mpnHint } = parseM79ProductUrl(href);
				if (seenIds.has(externalId)) return;

				const rawTitleRaw = cleanText(card.find('.card_title').first().text());
				// Clean trailing ellipsis if duplicated or truncated
				const rawTitle = rawTitleRaw.replace(/\s*\.\.\.$/, '').trim();
				if (!rawTitle || rawTitle.length < 4) return;

				// Filter out stray non-product accessories
				if (category === 'monitors' && /stiprin[aā]jum|kron[sš]tein|stat[iī]v|kabelis|adapteris|aizsargpl[eē]ve/i.test(rawTitle)) {
					return;
				}
				if (category === 'ssds' && /korpuss|adapteris|kabelis|radiators|heatsink/i.test(rawTitle)) {
					return;
				}

				const priceNowText = cleanText(card.find('.card_price .now').first().text());
				const priceCents = parsePriceCents(priceNowText);
				if (!priceCents) return;

				const priceBeforeText = cleanText(card.find('.card_price .before').first().text());
				const previousPriceCents = parsePriceCents(priceBeforeText);

				const fig = card.find('figure.card_img').first();
				// Prefer /original/ (data-src-bg-fallback) because M79's /pic_500x500/ cache returns 404 HTML for many items.
				const rawImg = fig.attr('data-src-bg-fallback') || fig.attr('data-src-bg') || card.find('img').first().attr('src');
				let imageUrl = resolveHttpsUrl(rawImg, BASE_URL);
				if (imageUrl && imageUrl.includes('/pic_500x500/')) {
					imageUrl = imageUrl.replace('/pic_500x500/', '/original/');
				}
				if (isPlaceholderImage(imageUrl)) imageUrl = null;

				const stockLabel = cleanText(card.find('.card_availability').first().text()) || 'Pieejams';
				const inStock = !isOutOfStock(stockLabel);

				const specSet = new Set<string>();
				card.find('.card_details').each((__, specEl) => {
					const line = cleanText($(specEl).text());
					if (line && line.length < 160) specSet.add(line);
				});

				// If title ends with "..." and we know brand + MPN, append MPN to improve matching & readability
				const titleWithMpn =
					mpnHint && !rawTitle.toUpperCase().includes(mpnHint.replace(/\//g, ''))
						? `${rawTitle} (${mpnHint})`
						: rawTitle;

				seenIds.add(externalId);
				offers.push({
					storeSlug: this.store.slug,
					categorySlug: category,
					externalId,
					rawTitle: titleWithMpn,
					url: fullUrl,
					imageUrl,
					priceCents,
					currency: 'EUR',
					inStock,
					stockLabel,
					brandHint,
					mpnHint,
					specLines: [...specSet],
					previousPriceCents:
						previousPriceCents && previousPriceCents > priceCents ? previousPriceCents : null
				});
				pageAdded++;
			});

			log(`[m79] ${category} p${page}: +${pageAdded} offers`);
			const maxAvailable = Number.parseInt($('.pager').attr('data-pages') ?? '1', 10);
			if (page >= maxAvailable || pageAdded === 0) break;
		}

		return offers;
	}
};
