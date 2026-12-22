import { randomUUID } from 'node:crypto';
import type { Handle } from '@sveltejs/kit';
import { DEFAULT_LOCALE, LOCALES, isValidLocale, resolveLocale, type Locale } from '$lib/i18n/locales';

const LOCALE_COOKIE = 'skops_locale';
const SESSION_COOKIE = 'skops_session';
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export const handle: Handle = async ({ event, resolve }) => {
	// 1. Resolve locale: ?lang= > cookie > default ('lv')
	// Never auto-switch clean URLs on Accept-Language so crawlers always receive Latvian SSR HTML.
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
