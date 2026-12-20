import * as cheerio from 'cheerio';
import { politeFetch } from '../robots';
import type { CategorySlug, ScrapeOptions, ScrapedOffer, StoreAdapter } from '../types';
import {
	cleanText,
	isPlaceholderImage,
	parsePriceCents,
	resolveHttpsUrl
} from '../utils';

const BASE_URL = 'https://4shop.lv';

const CATEGORY_URLS: Partial<Record<CategorySlug, string>> = {
	gpus: `${BASE_URL}/catalog/datoru-komponentes/videokartes`,
	cpus: `${BASE_URL}/catalog/datoru-komponentes/processori`,
	ram: `${BASE_URL}/catalog/datoru-komponentes/operativa-atmina`,
	ssds: `${BASE_URL}/catalog/datoru-komponentes/ssd-diski`,
	motherboards: `${BASE_URL}/catalog/datoru-komponentes/matesplates`
};

export const fourShopAdapter: StoreAdapter = {
	store: {
		slug: '4shop',
		name: '4shop.lv',
		countryCode: 'LV',
		domain: '4shop.lv',
		rating: 4.5,
		reviewCount: 1290,
		shippingBaseCents: 449,
		freeShippingThresholdCents: 20000,
		deliveryNote: '2-4 darba dienas',
		adapterType: 'html_scrape',
		minDelayMs: 700
	},
	supportedCategories: ['gpus', 'cpus', 'ram', 'ssds', 'motherboards'],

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
				log(`[4shop] ${category} p${page} skipped: ${res.blockedReason ?? res.status}`);
				break;
			}

			const $ = cheerio.load(res.text);
			const cards = $('.product-card');
			if (cards.length === 0) break;

			let pageAdded = 0;
			cards.each((_, el) => {
				const card = $(el);
				const linkEl = card.find('a.product-card__title').first();
				const href = linkEl.attr('href');
				if (!href) return;

				const fullUrl = resolveHttpsUrl(href, BASE_URL);
				if (!fullUrl) return;

				const idMatch = href.match(/\/(\d+)\//) ?? card.attr('wire:key')?.match(/cat-(\d+)/);
				const externalId = idMatch?.[1] ?? fullUrl.slice(-32);
				if (seenIds.has(externalId)) return;

				const rawTitle = cleanText(linkEl.text());
				if (!rawTitle || rawTitle.length < 4) return;

				// 4shop often embeds the 13-digit EAN/GTIN at the end of the product URL slug
				const eanMatch = fullUrl.match(/-(\d{13})(?:\/|$|\?)/);
				const gtinEan = eanMatch?.[1] ?? null;

				const priceText = cleanText(card.find('.product-card__price').first().text());
				const priceCents = parsePriceCents(priceText);
				if (!priceCents) return;

				const brandHint = cleanText(card.find('.product-card__brand').first().text()) || null;
				const rawImg = card.find('.product-card__media img').first().attr('src');
				let imageUrl = resolveHttpsUrl(rawImg, BASE_URL);
				if (isPlaceholderImage(imageUrl)) imageUrl = null;

				const stockLabel =
					cleanText(card.find('.product-card__availability').first().text()) || 'Pieejams';
				const inStock =
					card.find('.product-card__availability--yes').length > 0 ||
					!/nav\s+noliktav|nav\s+pieejam|izp[aā]rdot/i.test(stockLabel);

				const specLines: string[] = [];
				card.find('.product-card__spec').each((__, specEl) => {
					const line = cleanText($(specEl).text());
					if (line) specLines.push(line);
				});

				seenIds.add(externalId);
				offers.push({
					storeSlug: this.store.slug,
					categorySlug: category,
					externalId,
					rawTitle,
					url: fullUrl,
					imageUrl,
					priceCents,
					currency: 'EUR',
					inStock,
					stockLabel,
					brandHint,
					mpnHint: null,
					gtinEan,
					specLines
				});
				pageAdded++;
			});

			log(`[4shop] ${category} p${page}: +${pageAdded} offers`);
			const hasNext = $(`a[href*="?page=${page + 1}"]`).length > 0;
			if (!hasNext || pageAdded === 0) break;
		}

		return offers;
	}
};
