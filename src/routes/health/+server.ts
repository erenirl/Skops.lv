import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getResolvedDbPath } from '$lib/db';
import { getHealthStats } from '$lib/db/queries';

export const GET: RequestHandler = async () => {
	try {
		const stats = await getHealthStats();
		return json(
			{
				status: 'ok',
				products: stats.products,
				offers: stats.offers,
				dbPath: getResolvedDbPath()
			},
			{
				status: 200,
				headers: {
					'Cache-Control': 'no-store'
				}
			}
		);
	} catch (err) {
		console.error('GET /health failed:', err);
		return json(
			{
				status: 'error',
				products: 0,
				offers: 0,
				dbPath: getResolvedDbPath()
			},
			{
				status: 500,
				headers: {
					'Cache-Control': 'no-store'
				}
			}
		);
	}
};
