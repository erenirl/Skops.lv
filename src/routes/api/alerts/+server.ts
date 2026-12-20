import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createAlert, deleteAlert, getAlerts } from '$lib/db/queries';

export const GET: RequestHandler = async ({ locals }) => {
	try {
		const items = await getAlerts(locals.sessionId, locals.locale, locals.country);
		return json({ items, count: items.length });
	} catch (err) {
		console.error('GET /api/alerts failed:', err);
		return json({ items: [], count: 0 });
	}
};

export const POST: RequestHandler = async ({ request, locals }) => {
	try {
		const body = (await request.json()) as {
			productId?: unknown;
			targetPriceCents?: unknown;
			email?: unknown;
		};
		const productId = Number(body?.productId);
		const targetPriceCents = Number(body?.targetPriceCents);
		const email = typeof body?.email === 'string' ? body.email.trim() : null;

		if (!Number.isInteger(productId) || productId <= 0) {
			return json({ ok: false, error: 'invalid_product_id' }, { status: 400 });
		}
		if (!Number.isFinite(targetPriceCents) || targetPriceCents <= 0) {
			return json({ ok: false, error: 'invalid_target_price' }, { status: 400 });
		}
		if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
			return json({ ok: false, error: 'invalid_email' }, { status: 400 });
		}

		const created = await createAlert(locals.sessionId, productId, Math.round(targetPriceCents), email);
		const items = await getAlerts(locals.sessionId, locals.locale, locals.country);
		return json({ ok: true, alert: created, items, count: items.length });
	} catch (err) {
		console.error('POST /api/alerts failed:', err);
		return json({ ok: false, error: 'server_error' }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ url, locals }) => {
	try {
		const id = Number(url.searchParams.get('id'));
		if (!Number.isInteger(id) || id <= 0) {
			return json({ ok: false, error: 'invalid_alert_id' }, { status: 400 });
		}

		const deleted = await deleteAlert(locals.sessionId, id);
		const items = await getAlerts(locals.sessionId, locals.locale, locals.country);
		return json({ ok: deleted, items, count: items.length });
	} catch (err) {
		console.error('DELETE /api/alerts failed:', err);
		return json({ ok: false, error: 'server_error' }, { status: 500 });
	}
};
