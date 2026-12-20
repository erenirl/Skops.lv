import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getCategoryPageData, type SortOption } from '$lib/db/queries';

const VALID_SORTS: SortOption[] = [
	'popular',
	'price_asc',
	'price_desc',
	'drop_desc',
	'spread_desc',
	'offers_desc'
];

export const load: PageServerLoad = async ({ params, url, locals }) => {
	const slug = params.slug;

	const minRaw = url.searchParams.get('min');
	const maxRaw = url.searchParams.get('max');
	const minPriceCents = minRaw !== null && minRaw !== '' && Number.isFinite(Number(minRaw)) ? Math.max(0, Math.round(Number(minRaw) * 100)) : undefined;
	const maxPriceCents = maxRaw !== null && maxRaw !== '' && Number.isFinite(Number(maxRaw)) ? Math.max(0, Math.round(Number(maxRaw) * 100)) : undefined;

	const brands = url.searchParams.getAll('brand').map((b) => b.trim()).filter(Boolean);
	const stores = url.searchParams.getAll('store').map((s) => s.trim()).filter(Boolean);
	const families = url.searchParams.getAll('family').map((f) => f.trim()).filter(Boolean);
	const inStockOnly = url.searchParams.get('inStock') === '1';

	const sortParam = url.searchParams.get('sort') as SortOption | null;
	const sort: SortOption = sortParam && VALID_SORTS.includes(sortParam) ? sortParam : 'popular';

	const pageParam = Number(url.searchParams.get('page') ?? '1');
	const page = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;

	const attrs: Record<string, string[]> = {};
	for (const [k, v] of url.searchParams.entries()) {
		if (k.startsWith('attr_') && v.trim()) {
			const attrKey = k.slice(5);
			const existing = attrs[attrKey] ?? [];
			if (!existing.includes(v.trim())) {
				existing.push(v.trim());
			}
			attrs[attrKey] = existing;
		}
	}

	const [data, reducedData] = await Promise.all([
		getCategoryPageData(slug, locals.locale, locals.country, {
			minPriceCents,
			maxPriceCents,
			brands,
			stores,
			families,
			attrs,
			inStockOnly,
			sort,
			page,
			pageSize: 16
		}),
		getCategoryPageData(slug, locals.locale, locals.country, {
			sort: 'drop_desc',
			page: 1,
			pageSize: 8
		})
	]);

	if (!data) {
		throw error(404, 'Category not found');
	}

	return {
		locale: locals.locale,
		categoryData: data,
		reducedProducts: (reducedData?.products ?? []).filter((p) => p.priceDropPct > 0).slice(0, 8),
		activeFilters: {
			minEur: minPriceCents !== undefined ? String(Math.round(minPriceCents / 100)) : '',
			maxEur: maxPriceCents !== undefined ? String(Math.round(maxPriceCents / 100)) : '',
			minPriceCents,
			maxPriceCents,
			brands,
			stores,
			families,
			attrs,
			inStockOnly,
			sort,
			page
		}
	};
};
