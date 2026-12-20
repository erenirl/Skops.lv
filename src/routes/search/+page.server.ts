import type { PageServerLoad } from './$types';
import { getCategories, searchProducts } from '$lib/db/queries';

export const load: PageServerLoad = async ({ url, locals }) => {
	const q = (url.searchParams.get('q') ?? '').trim();
	const selectedCategory = (url.searchParams.get('cat') ?? '').trim();

	const [allResults, categories] = await Promise.all([
		q ? searchProducts(q, locals.locale, locals.country, 48).catch(() => []) : Promise.resolve([]),
		getCategories(locals.locale).catch(() => [])
	]);

	// Group category counts from the full search results
	const catCounts = new Map<string, { slug: string; name: string; count: number }>();
	for (const p of allResults) {
		const existing = catCounts.get(p.categorySlug);
		if (existing) {
			existing.count += 1;
		} else {
			catCounts.set(p.categorySlug, {
				slug: p.categorySlug,
				name: p.categoryName,
				count: 1
			});
		}
	}

	const results = selectedCategory
		? allResults.filter((p) => p.categorySlug === selectedCategory)
		: allResults;

	return {
		locale: locals.locale,
		query: q,
		selectedCategory,
		categoryFacets: Array.from(catCounts.values()).sort((a, b) => b.count - a.count),
		totalBeforeFilter: allResults.length,
		results,
		popularCategories: categories.filter((c) => c.parentId !== null)
	};
};
