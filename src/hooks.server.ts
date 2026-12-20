import { randomUUID } from 'node:crypto';
import type { Handle } from '@sveltejs/kit';
import { DEFAULT_LOCALE, LOCALES, isValidLocale, resolveLocale, type Locale } from '$lib/i18n/locales';

const LOCALE_COOKIE = 'skops_locale';
const SESSION_COOKIE = 'skops_session';
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function parseAcceptLanguage(header: string | null): Locale | null {
	if (!header) return null;
	const parts = header
		.split(',')
		.map((part) => {
			const [lang, qPart] = part.trim().split(';');
			const q = qPart?.startsWith('q=') ? Number(qPart.slice(2)) : 1;
			return { code: (lang ?? '').trim().slice(0, 2).toLowerCase(), q: Number.isFinite(q) ? q : 1 };
		})
		.sort((a, b) => b.q - a.q);

	for (const part of parts) {
		if (isValidLocale(part.code)) {
			return part.code;
		}
	}
	return null;
}

export const handle: Handle = async ({ event, resolve }) => {
	// 1. Resolve locale: ?lang= > cookie > Accept-Language > default ('lv')
	const langParam = event.url.searchParams.get('lang');
	const cookieLocale = event.cookies.get(LOCALE_COOKIE);

	let locale: Locale = DEFAULT_LOCALE;
	if (langParam && isValidLocale(langParam.toLowerCase())) {
		locale = resolveLocale(langParam);
		event.cookies.set(LOCALE_COOKIE, locale, {
			path: '/',
			httpOnly: false,
			sameSite: 'lax',
			maxAge: ONE_YEAR_SECONDS
		});
	} else if (cookieLocale && isValidLocale(cookieLocale)) {
		locale = cookieLocale;
	} else {
		locale = parseAcceptLanguage(event.request.headers.get('accept-language')) ?? DEFAULT_LOCALE;
	}

	// 2. Persistent session cookie for favorites & price alerts
	let sessionId = event.cookies.get(SESSION_COOKIE);
	if (!sessionId || sessionId.length < 16) {
		sessionId = randomUUID();
		event.cookies.set(SESSION_COOKIE, sessionId, {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			maxAge: ONE_YEAR_SECONDS
		});
	}

	event.locals.locale = locale;
	event.locals.country = 'LV';
	event.locals.sessionId = sessionId;

	const htmlLang = LOCALES[locale].htmlLang;
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%lang%', htmlLang)
	});
};
