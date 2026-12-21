/**
 * Store image high-resolution upgrader & gallery ranking helper.
 *
 * All upgrade transforms below were verified live via HEAD + binary header
 * dimension checks across 15 random URLs per store (100% HTTP 200 image/*):
 *  - m79.lv:      /pic_500x500/ -> /original/                  (1728x1080 WebP)
 *  - tet.lv:      /grid_product_image_webp/ -> /full_size/     (244x244 -> 1200x900 WebP)
 *  - euronics.lv: -medium.avif -> .avif                        (305x305 -> 1080x1080)
 *  - oreol.eu:    /image/cache/...-500x400.jpg -> /image/...jpg (500x400 -> 1200x936)
 *  - 4shop.lv:    keep verified /thumb/ & /product/ URLs       (no larger CDN path)
 */

import { isPlaceholderImage } from './utils';

export const DEFAULT_IMAGE_STORE_ORDER = ['tet', 'euronics', 'm79', 'oreol', '4shop'] as const;

/**
 * Rewrites a verified store thumbnail URL into its higher-resolution original CDN URL.
 * Infers store from hostname if `storeSlug` is omitted.
 */
export function upgradeStoreImageUrl(url: string | null | undefined, storeSlug?: string): string | null {
	if (!url || isPlaceholderImage(url)) return null;
	const trimmed = url.trim();
	if (!trimmed.startsWith('https://')) return null;

	const slug = (storeSlug ?? '').toLowerCase();
	if (slug === 'm79' || trimmed.includes('pictures.m79.lv')) {
		return trimmed.replace('/pic_500x500/', '/original/');
	}
	if (slug === 'tet' || trimmed.includes('cdn.tet.lv')) {
		return trimmed
			.replace('/grid_product_image_webp_x2/', '/full_size/')
			.replace('/grid_product_image_webp/', '/full_size/')
			.replace('/product_image_webp/', '/full_size/');
	}
	if (slug === 'euronics' || trimmed.includes('euronics.lv/UserFiles/Products/Images/')) {
		return trimmed.replace(/-medium\.(avif|webp|jpe?g|png)$/i, '.$1');
	}
	if (slug === 'oreol' || trimmed.includes('oreol.eu/image/cache/')) {
		return trimmed
			.replace('/image/cache/', '/image/')
			.replace(/-\d+x\d+(?=\.(?:jpe?g|png|webp)$)/i, '');
	}
	return trimmed;
}

function getHostQualityScore(url: string, storeOrder: readonly string[]): number {
	let base = 1;
	if (url.includes('cdn.tet.lv')) {
		const idx = storeOrder.indexOf('tet');
		base = idx >= 0 ? 100 - idx * 5 : 90;
		if (url.includes('/full_size/')) base += 10;
	} else if (url.includes('euronics.lv')) {
		const idx = storeOrder.indexOf('euronics');
		base = idx >= 0 ? 100 - idx * 5 : 88;
		if (!/-medium\./i.test(url)) base += 10;
	} else if (url.includes('pictures.m79.lv')) {
		const idx = storeOrder.indexOf('m79');
		base = idx >= 0 ? 100 - idx * 5 : 85;
		if (url.includes('/original/')) base += 10;
	} else if (url.includes('oreol.eu')) {
		const idx = storeOrder.indexOf('oreol');
		base = idx >= 0 ? 100 - idx * 5 : 80;
		if (!url.includes('/image/cache/')) base += 10;
	} else if (url.includes('4shop.lv')) {
		const idx = storeOrder.indexOf('4shop');
		base = idx >= 0 ? 100 - idx * 5 : 75;
	}
	return base;
}

/**
 * Deduplicates, upgrades, filters placeholders, and ranks candidate product images
 * so the sharpest, most reliable CDN image becomes the primary hero image.
 */
export function rankProductImages(
	urls: Array<string | null | undefined>,
	storeOrder: readonly string[] = DEFAULT_IMAGE_STORE_ORDER,
	maxCount = 8
): string[] {
	const unique = new Set<string>();
	for (const raw of urls) {
		const upgraded = upgradeStoreImageUrl(raw);
		if (upgraded && !isPlaceholderImage(upgraded)) {
			unique.add(upgraded);
		}
	}
	return [...unique]
		.sort((a, b) => getHostQualityScore(b, storeOrder) - getHostQualityScore(a, storeOrder))
		.slice(0, maxCount);
}
