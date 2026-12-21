import * as cheerio from 'cheerio';
import { politeFetch } from '../robots';
import { upgradeStoreImageUrl } from '../images';
import type { CategorySlug, ScrapeOptions, ScrapedOffer, StoreAdapter } from '../types';
import {
	cleanMpnDisplay,
	cleanText,
	isPlaceholderImage,
	parsePriceCents,
	resolveHttpsUrl
} from '../utils';

const BASE_URL = 'https://www.euronics.lv';

const CATEGORY_URLS: Partial<Record<CategorySlug, string>> = {
	monitors: `${BASE_URL}/it/monitori/monitori`,
	ssds: `${BASE_URL}/it/galda-datori/datoru-komponentes`
};

export const euronicsAdapter: StoreAdapter = {
	store: {
		slug: 'euronics',
		name: 'Euronics.lv',
		countryCode: 'LV',
		domain: 'www.euronics.lv',
		rating: 0,
		reviewCount: 0,
		shippingBaseCents: 399,
		freeShippingThresholdCents: 5000,
		deliveryNote: '1-2 darba dienas',
		adapterType: 'html_scrape',
		minDelayMs: 650
	},
	supportedCategories: ['monitors', 'ssds'],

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
				log(`[euronics] ${category} p${page} skipped: ${res.blockedReason ?? res.status}`);
				break;
			}

			const $ = cheerio.load(res.text);
			const cards = $('article.product-card[data-product-id]');
			if (cards.length === 0) break;

			let pageAdded = 0;
			cards.each((_, el) => {
				const card = $(el);
				const externalId = cleanText(card.attr('data-product-id'));
				if (!externalId || seenIds.has(externalId)) return;

				const rawTitle = cleanText(
					card.attr('data-product-name') || card.find('img.product-card__image').attr('alt')
				);
				if (!rawTitle || rawTitle.length < 4) return;

				// On /it/galda-datori/datoru-komponentes Euronics mixes SSDs with thermal paste/fans
				if (category === 'ssds' && !/\bssd\b/i.test(rawTitle)) return;
				if (category === 'monitors' && /stat[iī]v|stiprin[aā]jum|mount|cable|kabel|apgaismojum/i.test(rawTitle)) {
					return;
				}

				const href =
					card.find('a[href*="/it/"]').first().attr('href') ||
					card.find('a').first().attr('href');
				const fullUrl = resolveHttpsUrl(href, BASE_URL);
				if (!fullUrl) return;

				const priceAttr = card.attr('data-product-price');
				const priceCents =
					parsePriceCents(priceAttr) ??
					parsePriceCents(cleanText(card.find('.price').first().text()));
				if (!priceCents) return;

				const rawMpn = cleanText(card.attr('data-product-code'));
				const mpnHint = cleanMpnDisplay(rawMpn);

				// Euronics sets data-product-brand="Vaikimisi" (default placeholder) on many cards
				const rawBrand = cleanText(card.attr('data-product-brand'));
				const brandHint =
					rawBrand && !/vaikimisi|default|none|unknown/i.test(rawBrand) ? rawBrand : null;

				const rawImg =
					card.find('img.product-card__image').attr('src') ||
					card.find('img').first().attr('data-src');
				let imageUrl = upgradeStoreImageUrl(resolveHttpsUrl(rawImg, BASE_URL), this.store.slug);
				if (isPlaceholderImage(imageUrl)) imageUrl = null;

				const stockLabel =
					cleanText(card.find('.product-card__availability').first().text()) || 'Pieejams';
				const inStock =
					card.find('.badge--success').length > 0 ||
					!/nav\s+noliktav|nav\s+pieejam|izp[aā]rdot/i.test(stockLabel);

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
					mpnHint
				});
				pageAdded++;
			});

			log(`[euronics] ${category} p${page}: +${pageAdded} offers`);
			const hasNext = $(`a[href*="?page=${page + 1}"]`).length > 0;
			if (!hasNext || pageAdded === 0) break;
		}

		return offers;
	}
};
