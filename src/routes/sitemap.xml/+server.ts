import type { RequestHandler } from './$types';
import { getSiteUrl } from '$lib/config/site';
import { getSitemapEntries } from '$lib/db/queries';

function escapeXml(str: string): string {
	return str
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&apos;');
}

function toLastMod(iso: string | null | undefined): string | null {
	if (!iso) return null;
	const d = iso.slice(0, 10);
	return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
}

export const GET: RequestHandler = async () => {
	const siteUrl = getSiteUrl();
	const { latestUpdatedAt, categories, products } = await getSitemapEntries();

	const urls: string[] = [];
	const pushUrl = (path: string, lastmod?: string | null, priority?: string) => {
		const loc = `${siteUrl}${path}`;
		const parts = [`<loc>${escapeXml(loc)}</loc>`];
		const lm = toLastMod(lastmod);
		if (lm) parts.push(`<lastmod>${lm}</lastmod>`);
		if (priority) parts.push(`<priority>${priority}</priority>`);
		urls.push(`  <url>${parts.join('')}</url>`);
	};

	pushUrl('/', latestUpdatedAt, '1.0');
	pushUrl('/about', null, '0.5');
	pushUrl('/partners', null, '0.6');
	pushUrl('/privacy', null, '0.3');
	pushUrl('/cookies', null, '0.3');
	pushUrl('/disclaimer', null, '0.3');

	for (const cat of categories) {
		pushUrl(`/c/${encodeURIComponent(cat.slug)}`, cat.updatedAt, '0.8');
	}

	for (const prod of products) {
		pushUrl(`/p/${encodeURIComponent(prod.slug)}`, prod.updatedAt, '0.7');
	}

	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;

	return new Response(xml, {
		status: 200,
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=3600'
		}
	});
};
