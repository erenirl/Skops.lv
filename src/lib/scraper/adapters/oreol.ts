import * as cheerio from 'cheerio';
import { politeFetch } from '../robots';
import { upgradeStoreImageUrl } from '../images';
import type { CategorySlug, ScrapeOptions, ScrapedOffer, StoreAdapter } from '../types';
import {
	cleanText,
	isPlaceholderImage,
	parsePriceCents,
	resolveHttpsUrl
} from '../utils';

const BASE_URL = 'https://oreol.eu';

const CATEGORY_URLS: Record<CategorySlug, string> = {
	monitors: `${BASE_URL}/kompyuternaya-tehnika/multimedia/monitori-un-piederumi/monitory/`,
	gpus: `${BASE_URL}/kompyuternaya-tehnika/kompyuternye-komponenty/video-karty/`,
	cpus: `${BASE_URL}/kompyuternaya-tehnika/kompyuternye-komponenty/processory/`,
	ram: `${BASE_URL}/kompyuternaya-tehnika/kompyuternye-komponenty/operativnaya-pamyat/`,
	ssds: `${BASE_URL}/kompyuternaya-tehnika/kompyuternye-komponenty/ssd/`,
	motherboards: `${BASE_URL}/kompyuternaya-tehnika/kompyuternye-komponenty/materinskie-platy/`
};

export const oreolAdapter: StoreAdapter = {
	store: {
		slug: 'oreol',
		name: 'OReol.lv',
		countryCode: 'LV',
		domain: 'oreol.eu',
		rating: 0,
		reviewCount: 0,
		shippingBaseCents: 499,
		freeShippingThresholdCents: 25000,
		deliveryNote: '2-5 darba dienas',
		adapterType: 'html_scrape',
		// Oreol rate-limits rapid crawls with HTTP 429 — stay extra polite.
		minDelayMs: 2600
	},
	supportedCategories: ['monitors', 'gpus', 'cpus', 'ram', 'ssds', 'motherboards'],

	async scrapeCategory(category: CategorySlug, options?: ScrapeOptions): Promise<ScrapedOffer[]> {
		const baseUrl = CATEGORY_URLS[category];
		if (!baseUrl) return [];
		const maxPages = Math.min(options?.maxPagesPerCategory ?? 2, 2);
		const log = options?.logger ?? (() => {});
		const offers: ScrapedOffer[] = [];
		const seenIds = new Set<string>();

		for (let page = 1; page <= maxPages; page++) {
			const pageUrl = page === 1 ? baseUrl : `${baseUrl}?page=${page}`;
			const res = await politeFetch(pageUrl, { minDelayMs: this.store.minDelayMs, retries: 0 });
			if (!res.ok) {
				log(`[oreol] ${category} p${page} skipped: ${res.blockedReason ?? res.status}`);
				break;
			}

			const $ = cheerio.load(res.text);
			const cards = $('.product-thumb');
			if (cards.length === 0) break;

			let pageAdded = 0;
			cards.each((_, el) => {
				const card = $(el);
				const titleLink = card.find('.caption a').first();
				const href = titleLink.attr('href');
				if (!href) return;

				const fullUrl = resolveHttpsUrl(href, BASE_URL);
				if (!fullUrl) return;

				const rawTitle = cleanText(titleLink.text());
				if (!rawTitle || rawTitle.length < 4) return;

				const cartBtn = card.find('button.add_to_cart').first();
				const cartIdMatch = cartBtn.attr('onclick')?.match(/cart\.add\((\d+)\)/);
				const externalId = cartIdMatch?.[1] ?? fullUrl.split('/').filter(Boolean).pop() ?? fullUrl.slice(-32);
				if (seenIds.has(externalId)) return;

				// Prefer .price-new when discounted
				const priceText = cleanText(
					card.find('.price .price-new').first().text() ||
						card.find('.price').first().text()
				);
				const priceCents = parsePriceCents(priceText);
				if (!priceCents) return;

				const oldPriceText = cleanText(card.find('.price .price-old').first().text());
				const previousPriceCents = parsePriceCents(oldPriceText);

				const rawImg = card.find('.image img').first().attr('src');
				let imageUrl = upgradeStoreImageUrl(resolveHttpsUrl(rawImg, BASE_URL), this.store.slug);
				if (isPlaceholderImage(imageUrl)) imageUrl = null;

				// Extract trailing parenthesized MPN if present, e.g. "(100-100000457BOX)"
				const mpnParen = rawTitle.match(/\(([A-Z0-9][A-Z0-9\-/._]{4,28})\)\s*$/i)?.[1] ?? null;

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
					inStock: true,
					stockLabel: 'Pieejams',
					brandHint: null,
					mpnHint: mpnParen,
					previousPriceCents:
						previousPriceCents && previousPriceCents > priceCents ? previousPriceCents : null
				});
				pageAdded++;
			});

			log(`[oreol] ${category} p${page}: +${pageAdded} offers`);
			const hasNext = $(`a[href*="?page=${page + 1}"]`).length > 0;
			if (!hasNext || pageAdded === 0) break;
		}

		return offers;
	}
};
