export const SUPPORTED_LOCALES = ['lv', 'en', 'lt', 'et', 'ru'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'lv';

export interface LocaleMeta {
	code: Locale;
	label: string;
	nativeLabel: string;
	shortCode: string;
	intlLocale: string;
	htmlLang: string;
	countryHint: string;
}

export const LOCALES: Record<Locale, LocaleMeta> = {
	lv: {
		code: 'lv',
		label: 'Latvian',
		nativeLabel: 'Latviešu',
		shortCode: 'LV',
		intlLocale: 'lv-LV',
		htmlLang: 'lv',
		countryHint: 'LV'
	},
	en: {
		code: 'en',
		label: 'English',
		nativeLabel: 'English',
		shortCode: 'EN',
		intlLocale: 'en-GB',
		htmlLang: 'en',
		countryHint: 'LV'
	},
	lt: {
		code: 'lt',
		label: 'Lithuanian',
		nativeLabel: 'Lietuvių',
		shortCode: 'LT',
		intlLocale: 'lt-LT',
		htmlLang: 'lt',
		countryHint: 'LT'
	},
	et: {
		code: 'et',
		label: 'Estonian',
		nativeLabel: 'Eesti',
		shortCode: 'ET',
		intlLocale: 'et-EE',
		htmlLang: 'et',
		countryHint: 'EE'
	},
	ru: {
		code: 'ru',
		label: 'Russian',
		nativeLabel: 'Русский',
		shortCode: 'RU',
		intlLocale: 'ru-LV',
		htmlLang: 'ru',
		countryHint: 'LV'
	}
};

export function isValidLocale(value: string | null | undefined): value is Locale {
	if (!value) return false;
	return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(value: string | null | undefined): Locale {
	if (!value) return DEFAULT_LOCALE;
	const normalized = value.toLowerCase().trim().slice(0, 2);
	return isValidLocale(normalized) ? normalized : DEFAULT_LOCALE;
}
