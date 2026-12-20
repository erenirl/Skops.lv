import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isValidLocale } from '$lib/i18n/locales';

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export const POST: RequestHandler = async ({ request, cookies }) => {
	try {
		const body = (await request.json()) as { locale?: unknown };
		const requested = typeof body?.locale === 'string' ? body.locale.toLowerCase().trim() : '';

		if (!isValidLocale(requested)) {
			return json({ ok: false, error: 'invalid_locale' }, { status: 400 });
		}

		cookies.set('skops_locale', requested, {
			path: '/',
			httpOnly: false,
			sameSite: 'lax',
			maxAge: ONE_YEAR_SECONDS
		});

		return json({ ok: true, locale: requested });
	} catch {
		return json({ ok: false, error: 'invalid_body' }, { status: 400 });
	}
};
