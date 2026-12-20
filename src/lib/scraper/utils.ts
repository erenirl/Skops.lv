/**
 * Shared parsing, URL normalization, and text cleanup helpers for store adapters.
 */

export function cleanText(input: string | undefined | null): string {
	if (!input) return '';
	return input
		.replace(/\u00a0/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

export function resolveHttpsUrl(raw: string | undefined | null, baseUrl: string): string | null {
	if (!raw) return null;
	const trimmed = raw.trim();
	if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:')) return null;
	try {
		const resolved = new URL(trimmed, baseUrl);
		if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
		// Upgrade http image/product links to https when safe
		if (resolved.protocol === 'http:' && !resolved.hostname.startsWith('localhost')) {
			resolved.protocol = 'https:';
		}
		return resolved.toString();
	} catch {
		return null;
	}
}

/**
 * Parses EUR price strings such as "1714,02€", "1 234.50 EUR", "499", "333,00 €" into integer cents.
 * Returns null when price is missing, zero, or implausible.
 */
export function parsePriceCents(raw: string | number | undefined | null): number | null {
	if (typeof raw === 'number') {
		if (!Number.isFinite(raw) || raw <= 0) return null;
		return Math.round(raw * 100);
	}
	if (!raw) return null;
	let s = raw
		.replace(/\u00a0/g, '')
		.replace(/€|EUR|eur/g, '')
		.replace(/\/.*$/, '')
		.trim();
	// Keep only digits, comma, dot, minus
	const m = s.match(/[\d.,\s]+/);
	if (!m) return null;
	s = m[0].replace(/\s+/g, '');
	if (!s) return null;

	// Determine decimal separator
	const lastComma = s.lastIndexOf(',');
	const lastDot = s.lastIndexOf('.');
	if (lastComma > -1 && lastDot > -1) {
		if (lastComma > lastDot) {
			// European: 1.234,56
			s = s.replace(/\./g, '').replace(',', '.');
		} else {
			// US: 1,234.56
			s = s.replace(/,/g, '');
		}
	} else if (lastComma > -1) {
		const decimals = s.length - lastComma - 1;
		if (decimals === 2 || decimals === 1) {
			s = s.replace(',', '.');
		} else {
			s = s.replace(/,/g, '');
		}
	}

	const num = Number.parseFloat(s);
	if (!Number.isFinite(num) || num <= 0 || num > 50000) return null;
	return Math.round(num * 100);
}

export function slugify(value: string): string {
	return value
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 96);
}

/**
 * Normalizes a manufacturer part number (MPN) for matching.
 * Uppercases, drops non-alphanumeric separators, trims packaging suffixes like REV/1.0.
 */
export function normalizeMpn(raw: string | undefined | null, brand?: string | null): string | null {
	if (!raw) return null;
	let s = raw;
	try {
		s = decodeURIComponent(raw.replace(/\+/g, ' '));
	} catch {
		s = raw.replace(/\+/g, ' ');
	}
	s = s.trim();
	// M79 encodes slashes in URL segments as '='
	s = s.replace(/=/g, '/');
	// Drop trailing revision markers like " 1.0", " rev 1.0", " (bulk)"
	s = s.replace(/\s+(?:rev\.?\s*)?\d+\.\d+$/i, '');
	// Strip leading brand prefix like "DELL-P2425H" -> "P2425H"
	if (brand) {
		const bClean = brand.replace(/[^A-Za-z0-9]/g, '');
		if (bClean.length >= 2) {
			s = s.replace(new RegExp(`^${bClean}[-_\\s/]+`, 'i'), '');
		}
	}
	// Strip trailing regional packaging suffix like "/00" on Philips? No, keep for Philips precision, strip "/EU"
	s = s.replace(/\/EU$/i, '');
	const compact = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
	if (compact.length < 4 || compact.length > 32) return null;
	// Reject pure generic words
	if (/^(BLACK|WHITE|SILVER|GRAY|GREY|BULK|RETAIL|NONE|UNKNOWN|DEFAULT|MONITOR|VIDEO)$/i.test(compact)) {
		return null;
	}
	return compact;
}

/**
 * Cleans up an MPN string for display (keeps hyphens/slashes, strips URL encoding).
 */
export function cleanMpnDisplay(raw: string | undefined | null): string | null {
	if (!raw) return null;
	const decoded = raw
		.replace(/\+/g, ' ')
		.replace(/=/g, '/')
		.replace(/\s+(?:rev\.?\s*)?\d+\.\d+$/i, '')
		.trim()
		.toUpperCase();
	if (decoded.length < 4 || decoded.length > 36) return null;
	if (!/[0-9]/.test(decoded)) return null;
	return decoded;
}

/**
 * Determines whether a scraped image URL is a known placeholder logo rather than a product photo.
 */
export function isPlaceholderImage(url: string | null): boolean {
	if (!url) return true;
	return /no[_-]?image|placeholder|logo-m79|default\.png|blank\.gif|spacer/i.test(url);
}
