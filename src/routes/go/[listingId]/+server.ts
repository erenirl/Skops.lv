import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getOfferForRedirect, logOutboundClick } from '$lib/db/queries';

const BOT_UA_RE =
	/bot|crawler|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|discordbot|headlesschrome|lighthouse|curl|wget|python-urllib|axios|go-http-client|semrush|ahrefs|mj12bot|bytespider|gptbot|claudebot|bingbot|googlebot|yandex|duckduckbot/i;

function isBotUserAgent(ua: string | null): boolean {
	if (!ua || ua.trim() === '') return true;
	return BOT_UA_RE.test(ua);
}

export const GET: RequestHandler = async ({ params, request, locals }) => {
	const rawId = params.listingId?.trim() ?? '';
	if (!/^\d+$/.test(rawId)) {
		throw error(404, 'Offer not found');
	}
	const offerId = Number(rawId);
	if (!Number.isSafeInteger(offerId) || offerId <= 0) {
		throw error(404, 'Offer not found');
	}

	const offer = await getOfferForRedirect(offerId);
	if (!offer) {
		throw error(404, 'Offer not found');
	}

	let targetUrl: URL;
	try {
		targetUrl = new URL(offer.url);
	} catch {
		throw error(404, 'Invalid offer URL');
	}

	if (targetUrl.protocol !== 'https:' && targetUrl.protocol !== 'http:') {
		throw error(404, 'Unsupported offer URL protocol');
	}

	targetUrl.searchParams.set('utm_source', 'skops.lv');
	targetUrl.searchParams.set('utm_medium', 'referral');
	targetUrl.searchParams.set('utm_campaign', 'price_comparison');

	if (!isBotUserAgent(request.headers.get('user-agent'))) {
		let refererPath: string | null = null;
		const refererHeader = request.headers.get('referer');
		if (refererHeader) {
			try {
				const refUrl = new URL(refererHeader);
				refererPath = `${refUrl.pathname}${refUrl.search}`.slice(0, 500);
			} catch {
				refererPath = refererHeader.slice(0, 500);
			}
		}

		try {
			await logOutboundClick({
				offerId: offer.id,
				productId: offer.productId,
				storeId: offer.storeId,
				countryCode: offer.countryCode,
				locale: locals.locale,
				refererPath
			});
		} catch (err) {
			// Never block the shopper redirect if analytics write fails
			console.error('logOutboundClick failed:', err);
		}
	}

	return new Response(null, {
		status: 302,
		headers: {
			Location: targetUrl.toString(),
			'Cache-Control': 'no-store'
		}
	});
};
