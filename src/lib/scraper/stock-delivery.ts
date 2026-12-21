/**
 * Normalizers for structured offer stock status/quantity and store delivery-day ranges.
 * Keeps DB values language-agnostic so UI renders translated labels via `$lib/i18n`.
 */

export type StockStatus = 'in_stock' | 'available' | 'supplier_stock' | 'out_of_stock';

export interface ParsedStock {
	stockStatus: StockStatus;
	stockQty: string | null;
}

export interface ParsedDelivery {
	minDays: number | null;
	maxDays: number | null;
}

/**
 * Classifies raw Latvian/English/Russian store availability strings into a canonical
 * `stockStatus` enum plus optional quantity hint (e.g. `">5"`, `"3"`, `"10+"`).
 */
export function parseStockStatus(rawStockLabel: string | null | undefined, inStock: boolean): ParsedStock {
	if (!inStock) {
		return { stockStatus: 'out_of_stock', stockQty: null };
	}

	const label = (rawStockLabel ?? '').replace(/\s+/g, ' ').trim();
	const lower = label.toLowerCase();

	if (/nav\s+noliktav|nav\s+pieejam|izp[aā]rdot|out\s+of\s+stock|sold\s+out|нет\s+в\s+наличии/.test(lower)) {
		return { stockStatus: 'out_of_stock', stockQty: null };
	}

	// Extract optional trailing/colon quantity indicator like ": >5", ": 12", "(3+)"
	const qtyMatch = label.match(/(?::\s*|\b)([><~]?\s*\d+(?:\s*[-–]\s*\d+)?\s*\+?)\s*(?:gab\.?|gb\.?|pcs|шт\.?)?\s*$/i);
	const stockQty = qtyMatch?.[1] ? qtyMatch[1].replace(/\s+/g, '') : null;

	if (/pieg[aā]d[aā]t[aā]ja\s+noliktav|noliktav[aā]\s+pie\s+pieg[aā]d[aā]t[aā]j|supplier|tiek[eē]jo\s+sand[eē]lyje|tarnija\s+laos|на\s+складе\s+поставщика/.test(lower)) {
		return { stockStatus: 'supplier_stock', stockQty };
	}

	if (/ir\s+noliktav|ir\s+veikal|noliktav[aā]|in\s+stock|в\s+наличии/.test(lower)) {
		return { stockStatus: 'in_stock', stockQty };
	}

	if (/pieejam|available|saadaval|prieinama|доступно/.test(lower)) {
		return { stockStatus: 'available', stockQty };
	}

	return { stockStatus: inStock ? 'in_stock' : 'out_of_stock', stockQty };
}

/**
 * Parses delivery window notes such as `"1-3 darba dienas"`, `"2–5 darba dienas"`,
 * `"1 darba diena"` into integer `{ minDays, maxDays }`.
 */
export function parseDeliveryDays(rawDeliveryNote: string | null | undefined): ParsedDelivery {
	const text = (rawDeliveryNote ?? '').trim();
	if (!text) return { minDays: null, maxDays: null };

	const rangeMatch = text.match(/(\d+)\s*[-–—]\s*(\d+)/);
	if (rangeMatch?.[1] && rangeMatch?.[2]) {
		const a = Number.parseInt(rangeMatch[1], 10);
		const b = Number.parseInt(rangeMatch[2], 10);
		if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b >= a && b <= 60) {
			return { minDays: a, maxDays: b };
		}
	}

	const singleMatch = text.match(/\b(\d+)\b/);
	if (singleMatch?.[1]) {
		const n = Number.parseInt(singleMatch[1], 10);
		if (Number.isFinite(n) && n > 0 && n <= 60) {
			return { minDays: n, maxDays: n };
		}
	}

	return { minDays: null, maxDays: null };
}
