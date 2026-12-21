import type { LayoutServerLoad } from './$types';
import { getSiteUrl } from '$lib/config/site';
import { getAlerts, getCategories, getCountries, getFavorites } from '$lib/db/queries';

export const load: LayoutServerLoad = async ({ locals, url }) => {
	const [countries, categories, favorites, alerts] = await Promise.all([
		getCountries().catch(() => []),
		getCategories(locals.locale).catch(() => []),
		getFavorites(locals.sessionId, locals.locale, locals.country).catch(() => []),
		getAlerts(locals.sessionId, locals.locale, locals.country).catch(() => [])
	]);

	return {
		locale: locals.locale,
		country: locals.country,
		siteUrl: getSiteUrl(),
		countries,
		categories,
		favoriteIds: favorites.map((f) => f.productId),
		favorites,
		alerts,
		currentQuery: url.pathname === '/search' ? (url.searchParams.get('q') ?? '') : ''
	};
};
