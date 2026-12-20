import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getFavorites, toggleFavorite } from '$lib/db/queries';

export const GET: RequestHandler = async ({ locals }) => {
	try {
		const items = await getFavorites(locals.sessionId, locals.locale, locals.country);
		return json({
			items,
			ids: items.map((i) => i.productId),
			count: items.length
		});
	} catch (err) {
		console.error('GET /api/favorites failed:', err);
		return json({ items: [], ids: [], count: 0 });
	}
};

export const POST: RequestHandler = async ({ request, locals }) => {
	try {
		const body = (await request.json()) as { productId?: unknown };
		const productId = Number(body?.productId);
		if (!Number.isInteger(productId) || productId <= 0) {
			return json({ ok: false, error: 'invalid_product_id' }, { status: 400 });
		}

		const result = await toggleFavorite(locals.sessionId, productId);
		const items = await getFavorites(locals.sessionId, locals.locale, locals.country);
		return json({
			ok: true,
			productId,
			favorited: result.favorited,
			count: result.count,
			ids: items.map((i) => i.productId),
			items
		});
	} catch (err) {
		console.error('POST /api/favorites failed:', err);
		return json({ ok: false, error: 'server_error' }, { status: 500 });
	}
};
