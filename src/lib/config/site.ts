/**
 * Canonical public site URL resolver for sitemaps, canonical links,
 * hreflang tags, and JSON-LD structured data.
 */
export function getSiteUrl(): string {
	const raw =
		process.env.PUBLIC_SITE_URL ||
		process.env.ORIGIN ||
		'https://skops.lv';
	return raw.trim().replace(/\/+$/, '');
}
