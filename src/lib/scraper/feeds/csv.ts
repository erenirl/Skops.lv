import type { OfferInput } from '../types';
import { cleanMpnDisplay, cleanText, isPlaceholderImage, parsePriceCents, resolveHttpsUrl } from '../utils';
import { mapFeedCategory, type FeedParseResult } from './salidzini';

function parseCsvLine(line: string, delimiter: string): string[] {
	const out: string[] = [];
	let cur = '';
	let inQuotes = false;
	for (let i = 0; i < line.length; i++) {
		const ch = line[i];
		if (ch === '"') {
			if (inQuotes && line[i + 1] === '"') {
				cur += '"';
				i++;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (ch === delimiter && !inQuotes) {
			out.push(cur);
			cur = '';
		} else {
			cur += ch;
		}
	}
	out.push(cur);
	return out.map((v) => v.trim());
}

export interface CsvFeedOptions {
	storeSlug: string;
	baseUrl?: string;
	delimiter?: ',' | ';' | '\t';
	skipUsed?: boolean;
}

/**
 * Parses a generic merchant CSV/TSV catalog feed into normalized `OfferInput[]`.
 * Supports common Latvian/English column headers (`name|title`, `link|url`, `price`,
 * `image|image_url`, `category|category_full`, `manufacturer|brand`, `mpn|sku`, `ean|gtin`,
 * `in_stock|stock`, `used|condition`).
 */
export function parseMerchantCsv(csv: string, options: CsvFeedOptions): FeedParseResult {
	const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
	if (lines.length < 2) {
		return { offers: [], skippedUsed: 0, skippedUnmappedCategory: 0, skippedInvalid: 0 };
	}

	const delimiter =
		options.delimiter ??
		(lines[0].includes(';') ? ';' : lines[0].includes('\t') ? '\t' : ',');
	const headers = parseCsvLine(lines[0], delimiter).map((h) => h.toLowerCase().replace(/^\ufeff/, ''));

	const colIdx = (aliases: string[]) => headers.findIndex((h) => aliases.includes(h));
	const iId = colIdx(['id', 'external_id', 'sku']);
	const iName = colIdx(['name', 'title', 'product_name']);
	const iUrl = colIdx(['link', 'url', 'product_url']);
	const iPrice = colIdx(['price', 'price_eur', 'cena']);
	const iImg = colIdx(['image', 'image_url', 'img']);
	const iCat = colIdx(['category_full', 'category', 'kategorija']);
	const iBrand = colIdx(['manufacturer', 'brand', 'razotajs']);
	const iMpn = colIdx(['mpn', 'model', 'part_number']);
	const iEan = colIdx(['ean', 'gtin', 'barcode']);
	const iStock = colIdx(['in_stock', 'stock', 'availability']);
	const iUsed = colIdx(['used', 'condition']);

	const offers: OfferInput[] = [];
	const skipUsed = options.skipUsed ?? true;
	const base = options.baseUrl ?? 'https://skops.lv';
	let skippedUsed = 0;
	let skippedUnmappedCategory = 0;
	let skippedInvalid = 0;

	for (let r = 1; r < lines.length; r++) {
		const row = parseCsvLine(lines[r], delimiter);
		const get = (idx: number) => (idx >= 0 ? cleanText(row[idx]) : '');

		const usedRaw = get(iUsed).toLowerCase();
		if (skipUsed && (usedRaw === '1' || usedRaw === 'true' || usedRaw === 'used' || usedRaw === 'refurbished')) {
			skippedUsed++;
			continue;
		}

		const categorySlug = mapFeedCategory(get(iCat));
		if (!categorySlug) {
			skippedUnmappedCategory++;
			continue;
		}

		const rawTitle = get(iName);
		const url = resolveHttpsUrl(get(iUrl), base);
		const priceCents = parsePriceCents(get(iPrice));
		if (!rawTitle || !url || !priceCents) {
			skippedInvalid++;
			continue;
		}

		let imageUrl = resolveHttpsUrl(get(iImg), base);
		if (isPlaceholderImage(imageUrl)) imageUrl = null;

		const stockRaw = get(iStock).toLowerCase();
		const inStock =
			stockRaw === '' ||
			stockRaw === '1' ||
			stockRaw === 'true' ||
			stockRaw === 'in_stock' ||
			stockRaw === 'yes' ||
			Number.parseInt(stockRaw, 10) > 0;
		const eanRaw = get(iEan).replace(/[^0-9]/g, '');
		const gtinEan = eanRaw.length === 12 || eanRaw.length === 13 || eanRaw.length === 14 ? eanRaw : null;
		const mpnHint = cleanMpnDisplay(get(iMpn));
		const externalId = get(iId) || mpnHint || gtinEan || `${options.storeSlug}-csv-${r}`;

		offers.push({
			storeSlug: options.storeSlug,
			categorySlug,
			externalId,
			rawTitle,
			url,
			imageUrl,
			priceCents,
			currency: 'EUR',
			inStock,
			stockLabel: inStock ? 'Ir noliktavā' : 'Nav noliktavā',
			brandHint: get(iBrand) || null,
			mpnHint,
			gtinEan,
			dataSource: 'csv_feed'
		});
	}

	return { offers, skippedUsed, skippedUnmappedCategory, skippedInvalid };
}
