import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchProducts } from '$lib/db/queries';

export const GET: RequestHandler = async ({ url, locals }) => {
	const q = (url.searchParams.get('q') ?? '').trim();
	const rawLimit = Number(url.searchParams.get('limit') ?? '8');
	const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 24) : 8;

	if (!q) {
		return json({ query: '', results: [] });
	}

	try {
		const results = await searchProducts(q, locals.locale, locals.country, limit);
		return json({ query: q, results });
	} catch (err) {
		console.error('GET /api/search failed:', err);
		return json({ query: q, results: [] }, { status: 200 });
	}
};
