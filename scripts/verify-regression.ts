/**
 * Automated Regression Suite (`npm run test:regression`)
 *
 * Verifies every Track B Stage 1 invariant against live `data/skops.db`:
 *  1. Search parity (spaced vs compact, units, separators, synonyms, typo fallback)
 *  2. Zero facet value collisions across all categories/attributes; `RTX 3060 Ti` present
 *  3. Zero garbage/numeric brands; `Verbatim` clean (no `Verbatims`)
 *  4. Zero unmerged exact-MPN monitors within ±1.0"; zero same-store merges; zero false merges
 *  5. XML & CSV Feed-Ready parser tests (`tests/fixtures/salidzini-sample.xml`)
 *  6. Non-destructive integrity (`price_history` & `outbound_clicks` rows present and valid)
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { client } from '../src/lib/db/index';
import { recordDailyMarketPriceSnapshots } from '../src/lib/db/index';
import { getCategoryPageData, searchProducts } from '../src/lib/db/queries';
import { parseMerchantCsv, parseSalidziniXml } from '../src/lib/scraper/feeds/index';
import { matchOffersToCanonical } from '../src/lib/scraper/matcher';
import { extractNormalizedSpec } from '../src/lib/scraper/spec-extractor';
import { normalizeAttrValue } from '../src/lib/search/normalize';
import { computeOfferContentHash, isLlmFallbackEnabled, needsLlmFallback } from '../src/lib/scraper/llm-fallback';

interface TestResult {
	name: string;
	pass: boolean;
	detail: string;
}

const results: TestResult[] = [];
function assertTest(name: string, cond: boolean, detail: string) {
	results.push({ name, pass: cond, detail });
	console.log(`${cond ? 'PASS' : 'FAIL'} | ${name} — ${detail}`);
}

async function main() {
	console.log('=== Skops.lv Regression Suite ===\n');

	// 1. Search parity tests
	const parityPairs: Array<[string, string, number?]> = [
		['RTX 3060', 'RTX3060'],
		['2TB', '2 TB'],
		['DDR5', 'DDR 5'],
		['M.2', 'M2'],
		['144Hz', '144 Hz'],
		['7800X3D', '7800 X3D'],
		['QHD', '1440p']
	];
	for (const [a, b] of parityPairs) {
		const ra = await searchProducts(a, 'en', 'LV', 50);
		const rb = await searchProducts(b, 'en', 'LV', 50);
		const idsA = ra.map((p) => p.id).sort((x, y) => x - y);
		const idsB = rb.map((p) => p.id).sort((x, y) => x - y);
		const exactSame =
			idsA.length > 0 &&
			idsA.length === idsB.length &&
			idsA.every((v, idx) => v === idsB[idx]);
		assertTest(
			`Search parity: "${a}" === "${b}"`,
			exactSame,
			`${ra.length} vs ${rb.length} hits (exact ID set match=${exactSame})`
		);
	}

	// Specifically check truncated M79 RTX 3060 product (#3395 or title containing RTX3060) appears in BOTH queries
	const rtxSpaced = await searchProducts('RTX 3060', 'en', 'LV', 50);
	const rtxCompact = await searchProducts('RTX3060', 'en', 'LV', 50);
	const hasTruncatedRtx =
		rtxSpaced.some((p) => /rtx3060/i.test(p.title)) && rtxCompact.some((p) => /rtx3060/i.test(p.title));
	assertTest(
		'Search includes compact-titled RTX3060 listing in both queries',
		hasTruncatedRtx,
		`spaced=${rtxSpaced.length}, compact=${rtxCompact.length}`
	);

	// Typo fallback
	const typoHits = await searchProducts('ryzn', 'en', 'LV', 10);
	assertTest('Typo fallback: "ryzn"', typoHits.length >= 3, `${typoHits.length} hits`);

	// 2. Facet normalization & truncation checks across all 6 categories
	const cats = ['monitors', 'gpus', 'cpus', 'ram', 'ssds', 'motherboards'];
	let totalCollisions = 0;
	let collisionDetails: string[] = [];
	for (const cat of cats) {
		const data = await getCategoryPageData(cat, 'en', 'LV', {});
		for (const facet of data.attributeFacets) {
			const seen = new Map<string, string>();
			for (const opt of facet.values) {
				const norm = normalizeAttrValue(facet.key, facet.dataType, opt.value)?.valueNorm ?? opt.value.toLowerCase();
				if (seen.has(norm) && seen.get(norm) !== opt.value) {
					totalCollisions++;
					collisionDetails.push(`${cat}.${facet.key}: "${seen.get(norm)}" vs "${opt.value}"`);
				}
				seen.set(norm, opt.value);
			}
		}
	}
	assertTest(
		'Zero facet value collisions across all 6 categories',
		totalCollisions === 0,
		totalCollisions === 0 ? '0 collisions' : collisionDetails.slice(0, 5).join('; ')
	);

	const gpuData = await getCategoryPageData('gpus', 'en', 'LV', {});
	const chipsetFacet = gpuData.attributeFacets.find((f) => f.key === 'gpu_chipset');
	const has3060Ti = Boolean(chipsetFacet?.values.some((v) => /RTX\s*3060\s*Ti/i.test(v.value)));
	assertTest(
		'RTX 3060 Ti present in gpus.gpu_chipset facet (not truncated)',
		has3060Ti,
		`gpu_chipset has ${chipsetFacet?.values.length ?? 0} values`
	);

	// 3. Brand hygiene
	const brandRows = (await client.execute('SELECT name FROM brands')).rows.map((r) => String(r.name));
	const hasVerbatims = brandRows.includes('Verbatims');
	const hasVerbatim = brandRows.includes('Verbatim');
	const garbageBrands = brandRows.filter(
		(n) => /^[-_./]/.test(n) || /^\d+(?:[.,]\d+)?\s*(?:gb|tb|mb|hz)$/i.test(n) || (/^\d+[a-z0-9\-/]*$/i.test(n) && n.length > 4)
	);
	assertTest(
		'Brand hygiene: Verbatim clean & 0 garbage/numeric brands',
		!hasVerbatims && hasVerbatim && garbageBrands.length === 0,
		`hasVerbatims=${hasVerbatims}, hasVerbatim=${hasVerbatim}, garbage=${JSON.stringify(garbageBrands)}`
	);

	// 4. Matching invariants
	const unmergedMon = (
		await client.execute(`
			SELECT UPPER(REPLACE(REPLACE(REPLACE(p.mpn,'-',''),'/',''),' ','')) AS nmpn,
			       COUNT(DISTINCT p.id) AS prods
			FROM canonical_products p
			INNER JOIN categories c ON c.id = p.category_id
			WHERE c.slug = 'monitors' AND p.mpn IS NOT NULL AND LENGTH(p.mpn) >= 5
			GROUP BY nmpn
			HAVING prods >= 2;
		`)
	).rows;
	assertTest(
		'Zero unmerged exact-MPN monitors (within ±1.0")',
		unmergedMon.length === 0,
		`${unmergedMon.length} remaining`
	);

	const sameStoreMerges = Number(
		(
			await client.execute(`
				SELECT COUNT(*) AS c FROM (
					SELECT product_id, store_id FROM offers GROUP BY product_id, store_id HAVING COUNT(*) >= 2
				);
			`)
		).rows[0]?.c ?? 0
	);
	assertTest('Zero same-store duplicate merges', sameStoreMerges === 0, `${sameStoreMerges} found`);

	// Synthetic negative-guard unit test: Z890-F !== Z890-A, X870E-E !== X870-F, 8GB !== 16GB
	const negOffers = [
		{ storeSlug: 'store_a', categorySlug: 'motherboards' as const, externalId: '1', rawTitle: 'ASUS ROG STRIX Z890-F GAMING WIFI', url: 'https://a.lv/1', imageUrl: null, priceCents: 45000, currency: 'EUR', inStock: true, stockLabel: 'In stock', mpnHint: 'Z890-F' },
		{ storeSlug: 'store_b', categorySlug: 'motherboards' as const, externalId: '2', rawTitle: 'ASUS ROG STRIX Z890-A GAMING WIFI', url: 'https://b.lv/2', imageUrl: null, priceCents: 44000, currency: 'EUR', inStock: true, stockLabel: 'In stock', mpnHint: 'Z890-A' },
		{ storeSlug: 'store_a', categorySlug: 'motherboards' as const, externalId: '3', rawTitle: 'ASUS ROG STRIX X870E-E GAMING WIFI', url: 'https://a.lv/3', imageUrl: null, priceCents: 52000, currency: 'EUR', inStock: true, stockLabel: 'In stock', mpnHint: 'X870E-E' },
		{ storeSlug: 'store_b', categorySlug: 'motherboards' as const, externalId: '4', rawTitle: 'ASUS ROG STRIX X870-F GAMING WIFI', url: 'https://b.lv/4', imageUrl: null, priceCents: 46000, currency: 'EUR', inStock: true, stockLabel: 'In stock', mpnHint: 'X870-F' },
		{ storeSlug: 'store_a', categorySlug: 'gpus' as const, externalId: '5', rawTitle: 'MSI GeForce RTX 4060 Ti 8GB GDDR6', url: 'https://a.lv/5', imageUrl: null, priceCents: 39900, currency: 'EUR', inStock: true, stockLabel: 'In stock' },
		{ storeSlug: 'store_b', categorySlug: 'gpus' as const, externalId: '6', rawTitle: 'MSI GeForce RTX 4060 Ti 16GB GDDR6', url: 'https://b.lv/6', imageUrl: null, priceCents: 47900, currency: 'EUR', inStock: true, stockLabel: 'In stock' }
	];
	const negGroups = matchOffersToCanonical(negOffers.map((offer) => ({ offer, spec: extractNormalizedSpec(offer) })));
	assertTest(
		'Negative matching guards (Z890-F≠A, X870E-E≠X870-F, 8GB≠16GB)',
		negGroups.length === 6,
		`${negGroups.length}/6 distinct canonical groups`
	);

	// 5. XML & CSV Feed-Ready parser test (including <additional_image>)
	const xmlPath = resolve(process.cwd(), 'tests/fixtures/salidzini-sample.xml');
	const xmlText = readFileSync(xmlPath, 'utf-8');
	const xmlParsed = parseSalidziniXml(xmlText, { storeSlug: 'partner_xml' });
	const u2725Xml = xmlParsed.offers.find((o) => o.externalId === 'SLZ-MON-001');
	assertTest(
		'Salidzini XML fixture parses 6 categories, <additional_image> & filters <used>1</used>',
		xmlParsed.offers.length === 6 &&
			xmlParsed.skippedUsed === 1 &&
			xmlParsed.offers.every((o) => o.dataSource === 'xml_feed' && Boolean(o.gtinEan) && Boolean(o.mpnHint)) &&
			(u2725Xml?.additionalImageUrls?.length ?? 0) === 2,
		`offers=${xmlParsed.offers.length}, skippedUsed=${xmlParsed.skippedUsed}, additionalImgs=${u2725Xml?.additionalImageUrls?.length ?? 0}`
	);

	const sampleCsv = [
		'id;name;link;price;category_full;manufacturer;mpn;ean;in_stock;used',
		'CSV-1;AMD Ryzen 7 7800X3D AM5 BOX;https://csv.lv/1;389.99;Procesori;AMD;100-100000910WOF;0730143314930;3;0',
		'CSV-2;Used AMD Ryzen 7 7800X3D;https://csv.lv/2;299.00;Procesori;AMD;100-100000910WOF;;1;1'
	].join('\n');
	const csvParsed = parseMerchantCsv(sampleCsv, { storeSlug: 'partner_csv' });
	assertTest(
		'CSV feed parser maps OfferInput & skips used rows',
		csvParsed.offers.length === 1 && csvParsed.skippedUsed === 1 && csvParsed.offers[0].dataSource === 'csv_feed',
		`offers=${csvParsed.offers.length}, skippedUsed=${csvParsed.skippedUsed}`
	);

	// 6. Stage 2 LLM scaffold safety check
	const h1 = computeOfferContentHash(xmlParsed.offers[0]);
	const h2 = computeOfferContentHash({ ...xmlParsed.offers[0], priceCents: 999999, inStock: false });
	assertTest(
		'Stage 2 content hash ignores price/stock & LLM fallback disabled',
		h1 === h2 && !isLlmFallbackEnabled() && typeof needsLlmFallback === 'function',
		`hashMatch=${h1 === h2}, enabled=${isLlmFallbackEnabled()}`
	);

	// 7. Data preservation & production truthfulness checks (zero synthetic history, zero fake reviews)
	const histSynthetic = Number((await client.execute('SELECT COUNT(*) AS c FROM price_history WHERE is_synthetic = 1')).rows[0]?.c ?? 0);
	const histReal = Number((await client.execute('SELECT COUNT(*) AS c FROM price_history WHERE is_synthetic = 0')).rows[0]?.c ?? 0);
	const clicksCount = Number((await client.execute('SELECT COUNT(*) AS c FROM outbound_clicks')).rows[0]?.c ?? 0);
	const cacheExists = (
		await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='llm_extraction_cache'")
	).rows.length === 1;
	assertTest(
		'Real-only price_history, outbound_clicks & llm_extraction_cache intact',
		histSynthetic === 0 && histReal >= 1500 && clicksCount >= 2 && cacheExists,
		`synthetic=${histSynthetic}, real=${histReal}, clicks=${clicksCount}, llmCacheTable=${cacheExists}`
	);

	// 8. Zero fake reviews/ratings + EU Omnibus store_reviews table
	const fakeProdRatings = Number(
		(await client.execute('SELECT COUNT(*) AS c FROM canonical_products WHERE rating != 0 OR review_count != 0')).rows[0]?.c ?? 0
	);
	const fakeStoreRatings = Number(
		(await client.execute('SELECT COUNT(*) AS c FROM stores WHERE rating != 0 OR review_count != 0')).rows[0]?.c ?? 0
	);
	const srCols = (await client.execute('PRAGMA table_info(store_reviews)')).rows.map((r) => String(r.name));
	assertTest(
		'Zero fake ratings/reviews & store_reviews table has verification_status',
		fakeProdRatings === 0 && fakeStoreRatings === 0 && srCols.includes('verification_status'),
		`fakeProd=${fakeProdRatings}, fakeStore=${fakeStoreRatings}, storeReviewsCols=${srCols.includes('verification_status')}`
	);

	// 9. Zero leaked generic category nouns in canonical_name
	const allNames = (await client.execute('SELECT id, canonical_name FROM canonical_products')).rows;
	const bannedNouns = [
		/atmiņas modulis/i,
		/operatīvā atmiņa/i,
		/videokarte/i,
		/grafikas karte/i,
		/mātesplate/i,
		/pamatplate/i,
		/cietais disks/i,
		/procesors/i,
		/graphics card/i,
		/mainboard/i,
		/motherboard/i,
		/memory module/i
	];
	const leakedNouns = allNames.filter((r) => bannedNouns.some((re) => re.test(String(r.canonical_name))));
	assertTest(
		'Zero leaked generic category nouns in canonical_name',
		leakedNouns.length === 0,
		leakedNouns.length === 0
			? '0 leaked nouns'
			: `${leakedNouns.length} leaked e.g. ${leakedNouns.slice(0, 3).map((x) => x.canonical_name).join(' | ')}`
	);

	// 10. Zero-count facet preservation + 18-bar histogram
	const gpuFiltered = await getCategoryPageData('gpus', 'en', 'LV', { minPriceCents: 200000 });
	const baseStores = gpuData.stores.length;
	const filtStores = gpuFiltered.stores.length;
	const baseBrands = gpuData.brands.length;
	const filtBrands = gpuFiltered.brands.length;
	const baseChips = chipsetFacet?.values.length ?? 0;
	const filtChips = gpuFiltered.attributeFacets.find((f) => f.key === 'gpu_chipset')?.values.length ?? 0;
	const zeroCountChips =
		gpuFiltered.attributeFacets.find((f) => f.key === 'gpu_chipset')?.values.filter((v) => v.count === 0).length ?? 0;
	assertTest(
		'Zero-count facet preservation on filtered GPUs (min €2000)',
		baseStores === filtStores && baseBrands === filtBrands && baseChips === filtChips && zeroCountChips > 0,
		`stores=${filtStores}/${baseStores}, brands=${filtBrands}/${baseBrands}, gpu_chipset=${filtChips}/${baseChips}, zeroCountChips=${zeroCountChips}`
	);

	const monData = await getCategoryPageData('monitors', 'en', 'LV', {});
	assertTest(
		'18-bar price histogram on gpus and monitors',
		gpuData.priceHistogram.length === 18 && monData.priceHistogram.length === 18,
		`gpus=${gpuData.priceHistogram.length} bars, monitors=${monData.priceHistogram.length} bars`
	);

	// 11. Market-wide lowest-price history invariant
	const lenovoRows = (
		await client.execute(`
			SELECT p.id, p.canonical_name, ph.recorded_at, ph.min_price_cents
			FROM canonical_products p
			INNER JOIN price_history ph ON ph.product_id = p.id
			WHERE p.canonical_name LIKE '%32UD-10%' AND ph.is_synthetic = 0
			ORDER BY ph.recorded_at ASC;
		`)
	).rows;
	const lenovoFlat = lenovoRows.length >= 1 && lenovoRows.every((r) => Number(r.min_price_cents) === 66600);
	assertTest(
		'Lenovo Legion Pro 32UD-10 price_history flat at €666.00 (no €899.99 spike)',
		lenovoFlat,
		lenovoRows.map((r) => `${r.recorded_at}=${r.min_price_cents}`).join(', ') || 'not found'
	);

	// Insert temporary higher-priced offer alongside an active €666.00 product, verify snapshot stays €666.00
	const testPid = Number(lenovoRows[0]?.id ?? 0);
	let invariantOk = false;
	let invariantDetail = 'no test product';
	if (testPid > 0) {
		const testDate = '2099-01-01';
		const anyStore = Number((await client.execute("SELECT id FROM stores WHERE slug = 'euronics' LIMIT 1")).rows[0]?.id ?? 1);
		const insertedTemp = await client.execute({
			sql: `INSERT INTO offers (product_id, store_id, country_code, external_id, raw_title, url, price_cents, shipping_cents, total_price_cents, currency, in_stock, stock_label, stock_status, condition, data_source, last_scraped_at)
				  VALUES (?, ?, 'LV', '__regression_temp__', 'Temp High Price Offer', 'https://skops.lv/temp', 89999, 0, 89999, 'EUR', 1, 'In stock', 'in_stock', 'new', 'live_scrape', ?) RETURNING id;`,
			args: [testPid, anyStore, new Date().toISOString()]
		});
		const tempOfferId = Number(insertedTemp.rows[0]?.id);
		try {
			await recordDailyMarketPriceSnapshots('LV', testDate);
			const snap = (
				await client.execute({
					sql: 'SELECT min_price_cents FROM price_history WHERE product_id = ? AND country_code = ? AND recorded_at = ?;',
					args: [testPid, 'LV', testDate]
				})
			).rows[0];
			const snapMin = Number(snap?.min_price_cents ?? -1);
			invariantOk = snapMin === 66600;
			invariantDetail = `snapshot=${snapMin} (expected 66600 despite 89999 offer)`;
		} finally {
			await client.execute({ sql: 'DELETE FROM price_history WHERE product_id = ? AND recorded_at = ?;', args: [testPid, testDate] });
			await client.execute({ sql: 'DELETE FROM offers WHERE id = ?;', args: [tempOfferId] });
		}
	}
	assertTest('Market-wide daily snapshot keeps active lowest price', invariantOk, invariantDetail);

	// 12. Structured stock_status & delivery_min/max_days coverage
	const badStock = Number(
		(
			await client.execute(`
				SELECT COUNT(*) AS c FROM offers
				WHERE stock_status NOT IN ('in_stock','available','supplier_stock','out_of_stock')
				   OR stock_status IS NULL;
			`)
		).rows[0]?.c ?? 0
	);
	const badStores = Number(
		(
			await client.execute(`
				SELECT COUNT(*) AS c FROM stores
				WHERE is_active = 1 AND (delivery_min_days IS NULL OR delivery_max_days IS NULL);
			`)
		).rows[0]?.c ?? 0
	);
	assertTest(
		'100% structured stock_status on offers & delivery_min/max_days on stores',
		badStock === 0 && badStores === 0,
		`badStockOffers=${badStock}, badDeliveryStores=${badStores}`
	);

	// 12. GDPR / ePrivacy compliance invariants
	const clickCols = (await client.execute(`PRAGMA table_info(outbound_clicks);`)).rows.map((r) =>
		String(r.name).toLowerCase()
	);
	const hasIpCol = clickCols.includes('ip') || clickCols.includes('ip_address');
	assertTest(
		'GDPR: outbound_clicks stores no visitor IP column',
		!hasIpCol,
		`cols=[${clickCols.join(',')}]`
	);

	const alertEmails = Number(
		(await client.execute(`SELECT COUNT(*) AS c FROM price_alerts WHERE email IS NOT NULL;`))
			.rows[0]?.c ?? 0
	);
	assertTest(
		'GDPR: price_alerts stores 0 non-null emails in MVP',
		alertEmails === 0,
		`nonNullEmails=${alertEmails}`
	);

	const appHtml = readFileSync(resolve(process.cwd(), 'src/app.html'), 'utf8');
	const hasGoogleFonts =
		/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(appHtml);
	assertTest(
		'GDPR: src/app.html contains no external Google Fonts links',
		!hasGoogleFonts,
		hasGoogleFonts ? 'found external Google Fonts reference' : 'self-hosted only'
	);

	const failed = results.filter((r) => !r.pass);
	console.log(`\n=== Summary: ${results.length - failed.length}/${results.length} PASSED ===`);
	if (failed.length > 0) process.exitCode = 1;
}

main().catch((err) => {
	console.error('Regression suite error:', err);
	process.exitCode = 1;
});
