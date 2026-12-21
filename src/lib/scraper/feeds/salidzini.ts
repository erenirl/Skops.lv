import * as cheerio from 'cheerio';
import type { CategorySlug, OfferInput } from '../types';
import { cleanMpnDisplay, cleanText, isPlaceholderImage, parsePriceCents, resolveHttpsUrl } from '../utils';

/**
 * Maps localized Latvian/Russian/English XML `<category_full>` paths from
 * Salidzini.lv / Kurpirkt.lv merchant feeds into Skops.lv category slugs.
 */
export function mapFeedCategory(rawCategory: string | undefined | null): CategorySlug | null {
	if (!rawCategory) return null;
	const c = rawCategory.toLowerCase();
	if (/monitor|displej/.test(c) && !/stiprin|kronštein|statīv|mount|kabel|cable/.test(c)) {
		return 'monitors';
	}
	if (/videokart|video\s*kart|gpu|graphics\s*card/.test(c)) return 'gpus';
	if (/procesor|\bcpu\b/.test(c) && !/dzesēt|cooler|ventil|kronštein/.test(c)) return 'cpus';
	if (/operat[iī]v[aā]\s*atmi[ņn]|atmi[ņn]as\s*modu|\bram\b/.test(c)) return 'ram';
	if (/\bssd\b|pusvad[iī]t[aā]ju\s*disk/.test(c) && !/korpus|housing|enclosure|adapter|kabel/.test(c)) {
		return 'ssds';
	}
	if (/pamatplat|m[aā]tesplat|motherboard|mainboard/.test(c)) return 'motherboards';
	return null;
}

export interface SalidziniParseOptions {
	storeSlug: string;
	baseUrl?: string;
	skipUsed?: boolean;
	onlySupportedCategories?: boolean;
}

export interface FeedParseResult {
	offers: OfferInput[];
	skippedUsed: number;
	skippedUnmappedCategory: number;
	skippedInvalid: number;
}

/**
 * Parses a Salidzini.lv / Kurpirkt.lv compatible merchant XML feed into normalized `OfferInput[]`.
 * Zero coupling to matching, DB, or UI layers — swapping HTML scraping for official XML feeds
 * requires only calling this parser instead of a DOM adapter.
 */
export function parseSalidziniXml(xml: string, options: SalidziniParseOptions): FeedParseResult {
	const $ = cheerio.load(xml, { xmlMode: true });
	const offers: OfferInput[] = [];
	const skipUsed = options.skipUsed ?? true;
	let skippedUsed = 0;
	let skippedUnmappedCategory = 0;
	let skippedInvalid = 0;

	const items = $('item');
	items.each((idx, el) => {
		const node = $(el);
		const usedFlag = cleanText(node.find('used').first().text()).toLowerCase();
		if (skipUsed && (usedFlag === '1' || usedFlag === 'true' || usedFlag === 'yes')) {
			skippedUsed++;
			return;
		}

		const rawTitle = cleanText(node.find('name').first().text());
		const rawLink = cleanText(node.find('link').first().text());
		const rawPrice = cleanText(node.find('price').first().text());
		const rawImage = cleanText(node.find('image').first().text());
		const rawCategory = cleanText(node.find('category_full').first().text()) || cleanText(node.find('category').first().text());
		const manufacturer = cleanText(node.find('manufacturer').first().text()) || null;
		const model = cleanText(node.find('model').first().text()) || null;
		const rawMpn = cleanText(node.find('mpn').first().text()) || model;
		const rawEan = cleanText(node.find('ean').first().text()).replace(/[^0-9]/g, '');
		const inStockRaw = cleanText(node.find('in_stock').first().text()).toLowerCase();
		const externalIdRaw = cleanText(node.find('id').first().text()) || cleanText(node.find('sku').first().text());

		const categorySlug = mapFeedCategory(rawCategory);
		if (!categorySlug) {
			skippedUnmappedCategory++;
			return;
		}

		const base = options.baseUrl ?? 'https://skops.lv';
		const url = resolveHttpsUrl(rawLink, base);
		const priceCents = parsePriceCents(rawPrice);
		if (!rawTitle || !url || !priceCents) {
			skippedInvalid++;
			return;
		}

		let imageUrl = resolveHttpsUrl(rawImage, base);
		if (isPlaceholderImage(imageUrl)) imageUrl = null;

		const additionalImageUrls: string[] = [];
		node.find('additional_image').each((__, imgEl) => {
			const extra = resolveHttpsUrl(cleanText($(imgEl).text()), base);
			if (extra && !isPlaceholderImage(extra) && extra !== imageUrl && !additionalImageUrls.includes(extra)) {
				additionalImageUrls.push(extra);
			}
		});

		const inStock =
			inStockRaw === '' ||
			inStockRaw === '1' ||
			inStockRaw === 'true' ||
			inStockRaw === 'yes' ||
			inStockRaw === 'in_stock' ||
			Number.parseInt(inStockRaw, 10) > 0;
		const stockLabel = inStock
			? Number.parseInt(inStockRaw, 10) > 0
				? `Ir noliktavā: ${Number.parseInt(inStockRaw, 10)}`
				: 'Ir noliktavā'
			: 'Nav noliktavā';

		const gtinEan = rawEan.length === 12 || rawEan.length === 13 || rawEan.length === 14 ? rawEan : null;
		const mpnHint = cleanMpnDisplay(rawMpn);
		const externalId = externalIdRaw || mpnHint || gtinEan || `${options.storeSlug}-xml-${idx + 1}`;

		offers.push({
			storeSlug: options.storeSlug,
			categorySlug,
			externalId,
			rawTitle,
			url,
			imageUrl,
			...(additionalImageUrls.length > 0 ? { additionalImageUrls } : {}),
			priceCents,
			currency: 'EUR',
			inStock,
			stockLabel,
			brandHint: manufacturer,
			mpnHint,
			gtinEan,
			dataSource: 'xml_feed'
		});
	});

	return { offers, skippedUsed, skippedUnmappedCategory, skippedInvalid };
}
