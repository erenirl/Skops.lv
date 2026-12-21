import lv from './messages/lv.json';
import en from './messages/en.json';
import lt from './messages/lt.json';
import et from './messages/et.json';
import ru from './messages/ru.json';
import {
	DEFAULT_LOCALE,
	LOCALES,
	SUPPORTED_LOCALES,
	isValidLocale,
	resolveLocale,
	type Locale,
	type LocaleMeta
} from './locales';

export type MessageKey = keyof typeof lv;

const CATALOGS: Record<Locale, Record<string, string>> = {
	lv,
	en,
	lt,
	et,
	ru
};

export type TranslationParams = Record<string, string | number>;

export function t(locale: Locale, key: MessageKey | string, params?: TranslationParams): string {
	const resolved = isValidLocale(locale) ? locale : DEFAULT_LOCALE;
	const catalog = CATALOGS[resolved];
	let template = catalog[key] ?? CATALOGS[DEFAULT_LOCALE][key] ?? CATALOGS.en[key] ?? key;

	if (params) {
		for (const [k, v] of Object.entries(params)) {
			template = template.replaceAll(`{${k}}`, String(v));
		}
	}
	return template;
}

export function getMessages(locale: Locale): Record<string, string> {
	const resolved = isValidLocale(locale) ? locale : DEFAULT_LOCALE;
	return { ...CATALOGS.en, ...CATALOGS[DEFAULT_LOCALE], ...CATALOGS[resolved] };
}

export function formatPrice(cents: number | null | undefined, locale: Locale = DEFAULT_LOCALE, currency = 'EUR'): string {
	if (cents === null || cents === undefined || !Number.isFinite(cents)) {
		return '—';
	}
	const meta = LOCALES[isValidLocale(locale) ? locale : DEFAULT_LOCALE];
	return new Intl.NumberFormat(meta.intlLocale, {
		style: 'currency',
		currency,
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	}).format(cents / 100);
}

export function formatPriceShort(cents: number | null | undefined, locale: Locale = DEFAULT_LOCALE, currency = 'EUR'): string {
	if (cents === null || cents === undefined || !Number.isFinite(cents)) {
		return '—';
	}
	const meta = LOCALES[isValidLocale(locale) ? locale : DEFAULT_LOCALE];
	const isWhole = cents % 100 === 0;
	return new Intl.NumberFormat(meta.intlLocale, {
		style: 'currency',
		currency,
		minimumFractionDigits: isWhole ? 0 : 2,
		maximumFractionDigits: isWhole ? 0 : 2
	}).format(cents / 100);
}

export function formatNumber(value: number, locale: Locale = DEFAULT_LOCALE, maximumFractionDigits = 0): string {
	const meta = LOCALES[isValidLocale(locale) ? locale : DEFAULT_LOCALE];
	return new Intl.NumberFormat(meta.intlLocale, {
		maximumFractionDigits
	}).format(value);
}

export function formatDate(
	iso: string | Date | null | undefined,
	locale: Locale = DEFAULT_LOCALE,
	options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
): string {
	if (!iso) return '—';
	const date = typeof iso === 'string' ? new Date(iso) : iso;
	if (Number.isNaN(date.getTime())) return '—';
	const meta = LOCALES[isValidLocale(locale) ? locale : DEFAULT_LOCALE];
	return new Intl.DateTimeFormat(meta.intlLocale, options).format(date);
}

export function formatRelativeTime(iso: string | Date | null | undefined, locale: Locale = DEFAULT_LOCALE): string {
	if (!iso) return '—';
	const date = typeof iso === 'string' ? new Date(iso) : iso;
	if (Number.isNaN(date.getTime())) return '—';

	const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
	const absSeconds = Math.abs(diffSeconds);
	const meta = LOCALES[isValidLocale(locale) ? locale : DEFAULT_LOCALE];
	const rtf = new Intl.RelativeTimeFormat(meta.intlLocale, { numeric: 'auto' });

	if (absSeconds < 60) {
		return rtf.format(diffSeconds, 'second');
	}
	const diffMinutes = Math.round(diffSeconds / 60);
	if (Math.abs(diffMinutes) < 60) {
		return rtf.format(diffMinutes, 'minute');
	}
	const diffHours = Math.round(diffMinutes / 60);
	if (Math.abs(diffHours) < 24) {
		return rtf.format(diffHours, 'hour');
	}
	const diffDays = Math.round(diffHours / 24);
	if (Math.abs(diffDays) < 30) {
		return rtf.format(diffDays, 'day');
	}
	const diffMonths = Math.round(diffDays / 30);
	if (Math.abs(diffMonths) < 12) {
		return rtf.format(diffMonths, 'month');
	}
	return rtf.format(Math.round(diffDays / 365), 'year');
}

export type StockStatusKey = 'in_stock' | 'available' | 'supplier_stock' | 'out_of_stock';

export function formatStockLabel(
	locale: Locale,
	status: StockStatusKey | string | null | undefined,
	qty?: string | null
): string {
	switch (status) {
		case 'supplier_stock':
			return qty && qty.trim()
				? t(locale, 'stock.supplierStockQty', { qty: qty.trim() })
				: t(locale, 'stock.supplierStock');
		case 'available':
			return t(locale, 'stock.available');
		case 'out_of_stock':
			return t(locale, 'stock.outOfStock');
		case 'in_stock':
		default:
			return t(locale, 'stock.inStock');
	}
}

export function formatDeliveryLabel(
	locale: Locale,
	minDays: number | null | undefined,
	maxDays: number | null | undefined
): string {
	const hasMin = typeof minDays === 'number' && Number.isFinite(minDays) && minDays > 0;
	const hasMax = typeof maxDays === 'number' && Number.isFinite(maxDays) && maxDays > 0;
	if (!hasMin && !hasMax) return '';
	if (hasMin && hasMax && minDays !== maxDays) {
		const lo = Math.min(minDays, maxDays);
		const hi = Math.max(minDays, maxDays);
		return t(locale, 'delivery.workDaysRange', { min: lo, max: hi });
	}
	const single = hasMin ? minDays! : maxDays!;
	return t(locale, 'delivery.workDaysSingle', { days: single });
}

export { DEFAULT_LOCALE, LOCALES, SUPPORTED_LOCALES, isValidLocale, resolveLocale };
export type { Locale, LocaleMeta };
