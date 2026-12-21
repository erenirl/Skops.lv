import type { PageServerLoad } from './$types';
import { getHomepageData } from '$lib/db/queries';

export const load: PageServerLoad = async ({ locals }) => {
	try {
		const home = await getHomepageData(locals.locale, locals.country);
		return {
			locale: locals.locale,
			home
		};
	} catch (err) {
		console.error('Failed to load homepage:', err);
		return {
			locale: locals.locale,
			home: {
				countries: [],
				categories: [],
				discounts: [],
				discountsFallbackToSavings: false,
				multiStoreSavings: [],
				spreads: [],
				lowest6m: [],
				popular: [],
				stats: {
					productCount: 0,
					offerCount: 0,
					storeCount: 0,
					multiStoreCount: 0
				}
			}
		};
	}
};
