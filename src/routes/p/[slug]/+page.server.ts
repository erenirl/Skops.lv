import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getProductDetailData, type HistoryRange } from '$lib/db/queries';

const VALID_RANGES: HistoryRange[] = ['1W', '1M', '6M', '1Y'];

export const load: PageServerLoad = async ({ params, url, locals }) => {
	const rangeParam = (url.searchParams.get('range') ?? '6M').toUpperCase() as HistoryRange;
	const range: HistoryRange = VALID_RANGES.includes(rangeParam) ? rangeParam : '6M';

	const detail = await getProductDetailData(params.slug, locals.locale, locals.country, range);
	if (!detail) {
		throw error(404, 'Product not found');
	}

	return {
		locale: locals.locale,
		detail
	};
};
