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

const BASE_URL = 'https://www.tet.lv';

const CATEGORY_URLS: Partial<Record<CategorySlug, string>> = {
	monitors: `${BASE_URL}/veikals/datortehnika/stacionarie-datori-un-piederumi/monitori.html`,
	cpus: `${BASE_URL}/veikals/datortehnika/datoru-komponentes/procesori.html`
};

export const tetAdapter: StoreAdapter = {
	store: {
		slug: 'tet',
		name: 'Tet.lv',
		countryCode: 'LV',
		domain: 'www.tet.lv',
		rating: 0,
		reviewCount: 0,
		shippingBaseCents: 299,
		freeShippingThresholdCents: 10000,
		deliveryNote: '1-3 darba dienas',
		adapterType: 'html_scrape',
		minDelayMs: 700
	},
	supportedCategories: ['monitors', 'cpus'],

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
				log(`[tet] ${category} p${page} skipped: ${res.blockedReason ?? res.status}`);
				break;
			}

			const $ = cheerio.load(res.text);
			const cards = $('.i-product-item[data-id]');
			if (cards.length === 0) break;

			let pageAdded = 0;
			cards.each((_, el) => {
				const card = $(el);
				const externalId = cleanText(card.attr('data-id'));
				if (!externalId || seenIds.has(externalId)) return;

				const rawTitle = cleanText(
					card.attr('data-name') || card.find('.i-product-item__name').first().text()
				);
				if (!rawTitle || rawTitle.length < 4) return;

				const href = card.find('a.i-product-item__link').first().attr('href');
				const fullUrl = resolveHttpsUrl(href, BASE_URL);
				if (!fullUrl) return;

				const priceAttr = card.attr('data-price');
				const priceCents = parsePriceCents(priceAttr);
				if (!priceCents) return;

				const brandHint = cleanText(card.attr('data-brand')) || null;
				const mpnHint = cleanMpnDisplay(cleanText(card.attr('data-mpn')));

				const rawImg =
					card.find('img.i-product-item__image-img').first().attr('src') ||
					card.find('source').first().attr('srcset')?.split(' ')[0];
				let imageUrl = upgradeStoreImageUrl(resolveHttpsUrl(rawImg, BASE_URL), this.store.slug);
				if (isPlaceholderImage(imageUrl)) imageUrl = null;

				// Tet displays buyable catalog items unless marked out-of-stock
				const fullCardText = cleanText(card.text());
				const inStock = !/nav\s+noliktav|izp[aā]rdot|nav\s+pieejam/i.test(fullCardText);
				const stockLabel = inStock ? 'Ir noliktavā' : 'Nav noliktavā';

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

			log(`[tet] ${category} p${page}: +${pageAdded} offers`);
			const hasNext = $(`a[href*="?page=${page + 1}"]`).length > 0;
			if (!hasNext || pageAdded === 0) break;
		}

		return offers;
	}
};
