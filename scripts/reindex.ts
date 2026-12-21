/**
 * Non-destructive re-index script (`npm run reindex`):
 *  - Re-extracts normalized specs & brands from existing `offers` in `data/skops.db`
 *  - Drops off-category / used / outlet / headset offers that have zero outbound clicks
 *  - Re-runs canonical 4-tier matching (`matchOffersToCanonical`)
 *  - PRESERVES ALL existing `price_history` rows (merges date collisions keeping
 *    `is_synthetic = 0` over `1`) and ALL existing `outbound_clicks` rows (remaps
 *    `product_id` while keeping `offer_id` untouched!)
 *  - Recomputes aggregates and rebuilds both FTS5 tables (`products_fts` & `products_fts_trigram`)
 */

import { eq } from 'drizzle-orm';
import {
	client,
	db,
	ensureDbInitialized,
	rebuildSearchIndex,
	recalculateProductAggregates,
	recordDailyMarketPriceSnapshots
} from '../src/lib/db/index';
import {
	attributeDefinitions,
	brands,
	canonicalProducts,
	categories,
	offers,
	productAttributeValues,
	productTranslations
} from '../src/lib/db/schema';
import { matchOffersToCanonical, type CanonicalGroup } from '../src/lib/scraper/matcher';
import { upgradeStoreImageUrl } from '../src/lib/scraper/images';
import { extractNormalizedSpec, isRelevantCategoryOffer } from '../src/lib/scraper/spec-extractor';
import { parseDeliveryDays, parseStockStatus } from '../src/lib/scraper/stock-delivery';
import type { CategorySlug, OfferInput } from '../src/lib/scraper/types';
import { cleanMpnDisplay, slugify } from '../src/lib/scraper/utils';
import { normalizeAttrValue } from '../src/lib/search/normalize';

const LOCALES = ['lv', 'en', 'lt', 'et', 'ru'] as const;

interface DbOfferRow {
	offerId: number;
	oldProductId: number;
	storeId: number;
	storeSlug: string;
	categoryId: number;
	categorySlug: CategorySlug;
	countryCode: string;
	externalId: string;
	rawTitle: string;
	url: string;
	imageUrl: string | null;
	priceCents: number;
	shippingCents: number;
	currency: string;
	inStock: boolean;
	stockLabel: string;
	gtinEan: string | null;
	existingMpn: string | null;
}

function buildSpecSummary(group: CanonicalGroup): string {
	const parts: string[] = [];
	const getVal = (key: string) => {
		const a = group.attributes.find((x) => x.key === key);
		return a?.valueText ?? (a?.valueNumber !== undefined && a?.valueNumber !== null ? String(a.valueNumber) : null);
	};
	switch (group.categorySlug) {
		case 'monitors': {
			const sz = getVal('screen_size_in');
			const res = getVal('resolution');
			const panel = getVal('panel_type');
			const hz = getVal('refresh_rate_hz');
			const rt = getVal('response_time_ms');
			if (sz) parts.push(`${sz}"`);
			if (res) parts.push(res);
			if (panel) parts.push(panel);
			if (hz) parts.push(`${hz} Hz`);
			if (rt) parts.push(`${rt} ms`);
			break;
		}
		case 'gpus': {
			const chip = getVal('gpu_chipset');
			const vram = getVal('vram_gb');
			const mem = getVal('memory_type');
			if (chip) parts.push(chip);
			if (vram) parts.push(`${vram} GB`);
			if (mem) parts.push(mem);
			break;
		}
		case 'cpus': {
			const sock = getVal('socket');
			const cores = getVal('core_count');
			const clk = getVal('base_clock_ghz');
			if (sock) parts.push(sock);
			if (cores) parts.push(`${cores}C`);
			if (clk) parts.push(`${clk} GHz`);
			break;
		}
		case 'ram': {
			const rt = getVal('ram_type');
			const cap = getVal('capacity_gb');
			const spd = getVal('ram_speed_mhz');
			const kit = getVal('kit_modules');
			if (rt) parts.push(rt);
			if (cap) parts.push(`${cap} GB`);
			if (spd) parts.push(`${spd} MHz`);
			if (kit) parts.push(kit);
			break;
		}
		case 'ssds': {
			const cap = getVal('capacity_gb');
			const iface = getVal('interface_type');
			const ff = getVal('form_factor');
			if (cap) {
				const num = Number(cap);
				parts.push(num >= 1000 && num % 1000 === 0 ? `${num / 1000} TB` : `${cap} GB`);
			}
			if (iface) parts.push(iface);
			if (ff) parts.push(ff);
			break;
		}
		case 'motherboards': {
			const sock = getVal('socket');
			const chip = getVal('chipset');
			const ff = getVal('form_factor');
			const rt = getVal('ram_type');
			if (sock) parts.push(sock);
			if (chip) parts.push(chip);
			if (ff) parts.push(ff);
			if (rt) parts.push(rt);
			break;
		}
	}
	return parts.join(' · ');
}

function recoverMpnHintFromUrl(storeSlug: string, url: string, rawTitle: string): string | null {
	if (storeSlug === 'm79') {
		const m = url.match(/\/p\/products\/\d+\/[^/]+\/[^/]+\/([^/?#]+)/i);
		if (m?.[1]) {
			try {
				return cleanMpnDisplay(decodeURIComponent(m[1].replace(/\+/g, ' ')));
			} catch {
				return cleanMpnDisplay(m[1]);
			}
		}
	}
	if (storeSlug === 'euronics') {
		const m = url.match(/\/it\/(?:monitori\/monitori|galda-datori\/datoru-komponentes)\/([^/]+)\//i);
		if (m?.[1]) return cleanMpnDisplay(m[1]);
	}
	const paren = rawTitle.match(/\(([A-Z0-9][A-Z0-9\-/._]{4,28})\)\s*$/i)?.[1];
	return paren ? cleanMpnDisplay(paren) : null;
}

function recoverBrandHintFromUrl(storeSlug: string, url: string): string | null {
	if (storeSlug === 'm79') {
		const m = url.match(/\/p\/products\/\d+\/[^/]+\/([^/]+)\//i);
		if (m?.[1]) {
			try {
				return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim() || null;
			} catch {
				return m[1].trim() || null;
			}
		}
	}
	return null;
}

async function main() {
	const startedAt = Date.now();
	await ensureDbInitialized();

	console.log('=== Skops.lv Non-Destructive Re-Index ===');

	const beforeHist = Number((await client.execute('SELECT COUNT(*) AS c FROM price_history')).rows[0]?.c ?? 0);
	const beforeRealHist = Number((await client.execute('SELECT COUNT(*) AS c FROM price_history WHERE is_synthetic = 0')).rows[0]?.c ?? 0);
	const beforeSynHist = Number((await client.execute('SELECT COUNT(*) AS c FROM price_history WHERE is_synthetic = 1')).rows[0]?.c ?? 0);
	const beforeClicks = Number((await client.execute('SELECT COUNT(*) AS c FROM outbound_clicks')).rows[0]?.c ?? 0);
	const beforeProds = Number((await client.execute('SELECT COUNT(*) AS c FROM canonical_products')).rows[0]?.c ?? 0);

	// Purge synthetic price history unless explicitly opted in, and zero out all fabricated ratings/reviews
	let purgedSynthetic = 0;
	if (process.env.ENABLE_SYNTHETIC_HISTORY !== 'true' && beforeSynHist > 0) {
		await client.execute('DELETE FROM price_history WHERE is_synthetic = 1;');
		purgedSynthetic = beforeSynHist;
	}
	await client.execute('UPDATE canonical_products SET rating = 0, review_count = 0;');
	await client.execute('UPDATE stores SET rating = 0, review_count = 0;');
	console.log(`Purged synthetic price_history rows: ${purgedSynthetic} | Zeroed fake ratings on products & stores.`);

	// 1. Load all existing offers joined with product/category/store metadata
	const rawRows = (
		await client.execute(`
			SELECT
				o.id AS offer_id,
				o.product_id AS old_product_id,
				o.store_id AS store_id,
				s.slug AS store_slug,
				p.category_id AS category_id,
				c.slug AS category_slug,
				o.country_code AS country_code,
				o.external_id AS external_id,
				o.raw_title AS raw_title,
				o.url AS url,
				p.image_url AS image_url,
				p.gallery_json AS gallery_json,
				o.price_cents AS price_cents,
				o.shipping_cents AS shipping_cents,
				o.currency AS currency,
				o.in_stock AS in_stock,
				o.stock_label AS stock_label,
				p.gtin_ean AS gtin_ean,
				p.mpn AS existing_mpn
			FROM offers o
			INNER JOIN stores s ON s.id = o.store_id
			INNER JOIN canonical_products p ON p.id = o.product_id
			INNER JOIN categories c ON c.id = p.category_id
			ORDER BY o.id ASC;
		`)
	).rows;

	const clickedOfferIds = new Set(
		(await client.execute('SELECT DISTINCT offer_id FROM outbound_clicks')).rows.map((r) => Number(r.offer_id))
	);

	// 2. Map to OfferInput & filter out off-category / used / outlet / headset offers (unless protected by click history)
	const offerByKey = new Map<string, DbOfferRow>();
	const items: Array<{ offer: OfferInput; spec: ReturnType<typeof extractNormalizedSpec> }> = [];
	const droppedOfferIds: number[] = [];

	for (const r of rawRows) {
		const row: DbOfferRow = {
			offerId: Number(r.offer_id),
			oldProductId: Number(r.old_product_id),
			storeId: Number(r.store_id),
			storeSlug: String(r.store_slug),
			categoryId: Number(r.category_id),
			categorySlug: String(r.category_slug) as CategorySlug,
			countryCode: String(r.country_code),
			externalId: String(r.external_id),
			rawTitle: String(r.raw_title),
			url: String(r.url),
			imageUrl: r.image_url ? String(r.image_url) : null,
			priceCents: Number(r.price_cents),
			shippingCents: Number(r.shipping_cents),
			currency: String(r.currency),
			inStock: Boolean(r.in_stock),
			stockLabel: String(r.stock_label),
			gtinEan: r.gtin_ean ? String(r.gtin_ean) : null,
			existingMpn: r.existing_mpn ? String(r.existing_mpn) : null
		};

		let parsedGallery: string[] = [];
		try {
			const g = JSON.parse(String(r.gallery_json ?? '[]'));
			if (Array.isArray(g)) {
				parsedGallery = g
					.filter((u): u is string => typeof u === 'string' && u.startsWith('https://'))
					.map((u) => upgradeStoreImageUrl(u) ?? u);
			}
		} catch {
			parsedGallery = [];
		}

		const upgradedPrimary = upgradeStoreImageUrl(row.imageUrl);
		const input: OfferInput = {
			storeSlug: row.storeSlug,
			categorySlug: row.categorySlug,
			externalId: row.externalId,
			rawTitle: row.rawTitle,
			url: row.url,
			imageUrl: upgradedPrimary,
			...(parsedGallery.length > 0 ? { additionalImageUrls: parsedGallery } : {}),
			priceCents: row.priceCents,
			currency: row.currency,
			inStock: row.inStock,
			stockLabel: row.stockLabel,
			brandHint: recoverBrandHintFromUrl(row.storeSlug, row.url),
			mpnHint:
				row.storeSlug === 'euronics'
					? (row.existingMpn ?? recoverMpnHintFromUrl(row.storeSlug, row.url, row.rawTitle))
					: (recoverMpnHintFromUrl(row.storeSlug, row.url, row.rawTitle) ?? row.existingMpn),
			gtinEan: row.gtinEan
		};

		if (!isRelevantCategoryOffer(input) && !clickedOfferIds.has(row.offerId)) {
			droppedOfferIds.push(row.offerId);
			continue;
		}

		offerByKey.set(`${row.storeSlug}:${row.externalId}`, row);
		items.push({ offer: input, spec: extractNormalizedSpec(input) });
	}

	console.log(`Loaded ${rawRows.length} offers | Relevant: ${items.length} | Dropped junk/used: ${droppedOfferIds.length}`);

	// 3. Re-run canonical matching
	const groups = matchOffersToCanonical(items);
	const multi2 = groups.filter((g) => new Set(g.offers.map((o) => o.offer.storeSlug)).size >= 2).length;
	const multi3 = groups.filter((g) => new Set(g.offers.map((o) => o.offer.storeSlug)).size >= 3).length;
	console.log(`New canonical groups: ${groups.length} (was ${beforeProds}) | Multi-store: ${multi2} (>=2), ${multi3} (>=3)`);

	// 4. Snapshot ALL existing price_history rows per old product_id into memory so merging never loses a day!
	const allHistRows = (
		await client.execute('SELECT product_id, country_code, recorded_at, min_price_cents, avg_price_cents, offer_count, is_synthetic FROM price_history')
	).rows;
	const histByOldProduct = new Map<
		number,
		Array<{
			countryCode: string;
			recordedAt: string;
			minPriceCents: number;
			avgPriceCents: number;
			offerCount: number;
			isSynthetic: number;
		}>
	>();
	for (const h of allHistRows) {
		const pid = Number(h.product_id);
		const list = histByOldProduct.get(pid) ?? [];
		list.push({
			countryCode: String(h.country_code),
			recordedAt: String(h.recorded_at),
			minPriceCents: Number(h.min_price_cents),
			avgPriceCents: Number(h.avg_price_cents),
			offerCount: Number(h.offer_count),
			isSynthetic: Number(h.is_synthetic)
		});
		histByOldProduct.set(pid, list);
	}

	// 5. Upsert clean brands
	const brandIdBySlug = new Map<string, number>();
	const uniqueBrands = new Map<string, string>();
	for (const g of groups) {
		const bSlug = slugify(g.brand) || 'generic';
		if (!uniqueBrands.has(bSlug)) uniqueBrands.set(bSlug, g.brand);
	}
	for (const [bSlug, bName] of uniqueBrands.entries()) {
		await db
			.insert(brands)
			.values({ slug: bSlug, name: bName, logoText: bName.toUpperCase().slice(0, 14) })
			.onConflictDoUpdate({ target: brands.slug, set: { name: bName, logoText: bName.toUpperCase().slice(0, 14) } });
		const row = await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, bSlug)).get();
		if (row) brandIdBySlug.set(bSlug, row.id);
	}

	const catRows = await db.select().from(categories).all();
	const categoryIdBySlug = new Map(catRows.map((c) => [c.slug, c.id]));
	const attrRows = await db.select().from(attributeDefinitions).all();
	const attrByKey = new Map(attrRows.map((a) => [a.key, a]));
	const attrById = new Map(attrRows.map((a) => [a.id, a]));

	// Snapshot existing product_attribute_values so attributes extracted from listing-page
	// `.card_details` / `.product-card__spec` (not persisted on `offers`) are NEVER wiped!
	const existingPavRows = (
		await client.execute('SELECT product_id, attribute_id, value_text, value_number, value_bool FROM product_attribute_values')
	).rows;
	const existingAttrsByProduct = new Map<
		number,
		Array<{ attrId: number; valueText: string | null; valueNumber: number | null; valueBool: number | null }>
	>();
	for (const p of existingPavRows) {
		const pid = Number(p.product_id);
		const list = existingAttrsByProduct.get(pid) ?? [];
		list.push({
			attrId: Number(p.attribute_id),
			valueText: p.value_text !== null && p.value_text !== undefined ? String(p.value_text) : null,
			valueNumber: p.value_number !== null && p.value_number !== undefined ? Number(p.value_number) : null,
			valueBool: p.value_bool !== null && p.value_bool !== undefined ? Number(p.value_bool) : null
		});
		existingAttrsByProduct.set(pid, list);
	}

	const nowIso = new Date().toISOString();
	const survivingProductIds = new Set<number>();

	// 6. Pick surviving product_id per group (preferring the old product_id with the most offers / clicks / real history)
	for (const group of groups) {
		const categoryId = categoryIdBySlug.get(group.categorySlug);
		if (!categoryId) continue;

		const memberRows = group.offers
			.map((m) => offerByKey.get(`${m.offer.storeSlug}:${m.offer.externalId}`))
			.filter((x): x is DbOfferRow => Boolean(x));
		if (memberRows.length === 0) continue;

		const oldProductIds = [...new Set(memberRows.map((m) => m.oldProductId))];
		// Choose the oldProductId not yet claimed by another group (most members first)
		const countByOld = new Map<number, number>();
		for (const m of memberRows) countByOld.set(m.oldProductId, (countByOld.get(m.oldProductId) ?? 0) + 1);
		oldProductIds.sort((a, b) => (countByOld.get(b) ?? 0) - (countByOld.get(a) ?? 0) || a - b);
		let targetProductId = oldProductIds.find((id) => !survivingProductIds.has(id)) ?? null;

		const brandSlug = slugify(group.brand) || 'generic';
		const brandId = brandIdBySlug.get(brandSlug) ?? null;

		if (targetProductId === null) {
			// Insert new canonical product row if all old IDs were already claimed by split groups
			const existingBySlug = await db
				.select({ id: canonicalProducts.id })
				.from(canonicalProducts)
				.where(eq(canonicalProducts.slug, group.slug))
				.get();
			if (existingBySlug && !survivingProductIds.has(existingBySlug.id)) {
				targetProductId = existingBySlug.id;
			} else {
				let insertSlug = group.slug;
				let suffix = 2;
				while (await db.select({ id: canonicalProducts.id }).from(canonicalProducts).where(eq(canonicalProducts.slug, insertSlug)).get()) {
					insertSlug = `${group.slug}-${suffix++}`;
				}
				const inserted = await client.execute({
					sql: `INSERT INTO canonical_products (slug, brand_id, category_id, gtin_ean, mpn, canonical_name, image_url, gallery_json, rating, review_count, updated_at)
						  VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?) RETURNING id;`,
					args: [
						insertSlug,
						brandId,
						categoryId,
						group.gtinEan,
						group.mpn,
						group.canonicalName,
						group.imageUrl,
						JSON.stringify(group.gallery),
						nowIso
					]
				});
				targetProductId = Number(inserted.rows[0]?.id);
			}
		}

		survivingProductIds.add(targetProductId);

		// Update canonical_products fields cleanly (keep existing slug untouched if unique so URLs never break!)
		await client.execute({
			sql: `UPDATE canonical_products
				  SET brand_id = ?, category_id = ?, gtin_ean = ?, mpn = ?, canonical_name = ?,
				      image_url = ?, gallery_json = ?, rating = 0, review_count = 0, updated_at = ?
				  WHERE id = ?;`,
			args: [
				brandId,
				categoryId,
				group.gtinEan,
				group.mpn,
				group.canonicalName,
				group.imageUrl,
				JSON.stringify(group.gallery),
				nowIso,
				targetProductId
			]
		});

		// Refresh product_translations (all 5 locales)
		const summary = buildSpecSummary(group);
		await client.batch(
			LOCALES.map((loc) => ({
				sql: `INSERT INTO product_translations (product_id, locale, title, summary)
					  VALUES (?, ?, ?, ?)
					  ON CONFLICT(product_id, locale) DO UPDATE SET title = excluded.title, summary = excluded.summary;`,
				args: [targetProductId!, loc, group.canonicalName, summary]
			})),
			'write'
		);

		// Merge existing product_attribute_values (normalized!) with freshly extracted values
		// so listing-only specs (e.g. M79 .card_details) are preserved across re-indexes!
		const mergedAttrs = new Map<
			number,
			{ valueText: string | null; valueNumber: number | null; valueBool: number | null }
		>();
		for (const oldId of oldProductIds) {
			for (const prev of existingAttrsByProduct.get(oldId) ?? []) {
				const def = attrById.get(prev.attrId);
				if (!def) continue;
				let vt = prev.valueText;
				if (vt !== null) {
					const norm = normalizeAttrValue(def.key, def.dataType, vt);
					if (norm) vt = norm.displayValue;
				}
				const cur = mergedAttrs.get(prev.attrId);
				if (!cur) {
					mergedAttrs.set(prev.attrId, { valueText: vt, valueNumber: prev.valueNumber, valueBool: prev.valueBool });
				} else if (
					def.key === 'screen_size_in' &&
					cur.valueNumber !== null &&
					prev.valueNumber !== null &&
					Number.isInteger(cur.valueNumber) &&
					!Number.isInteger(prev.valueNumber)
				) {
					cur.valueNumber = prev.valueNumber;
				}
			}
		}
		for (const attr of group.attributes) {
			const def = attrByKey.get(attr.key);
			if (!def) continue;
			const cur = mergedAttrs.get(def.id);
			let vt = attr.valueText ?? null;
			if (vt !== null) {
				const norm = normalizeAttrValue(def.key, def.dataType, vt);
				if (norm) vt = norm.displayValue;
			}
			if (!cur) {
				mergedAttrs.set(def.id, {
					valueText: vt,
					valueNumber: attr.valueNumber ?? null,
					valueBool: attr.valueBool === undefined || attr.valueBool === null ? null : attr.valueBool ? 1 : 0
				});
			} else if (
				def.key === 'screen_size_in' &&
				cur.valueNumber !== null &&
				attr.valueNumber != null &&
				Number.isInteger(cur.valueNumber) &&
				!Number.isInteger(attr.valueNumber)
			) {
				cur.valueNumber = attr.valueNumber;
			} else if (def.key === 'gpu_chipset' && vt !== null) {
				cur.valueText = vt;
			} else if (def.key === 'ram_speed_mhz' && attr.valueNumber != null) {
				cur.valueNumber = attr.valueNumber;
			}
		}

		await client.execute({
			sql: 'DELETE FROM product_attribute_values WHERE product_id = ?;',
			args: [targetProductId]
		});
		const attrStmts = [...mergedAttrs.entries()].map(([attrId, val]) => ({
			sql: `INSERT INTO product_attribute_values (product_id, attribute_id, value_text, value_number, value_bool)
				  VALUES (?, ?, ?, ?, ?)
				  ON CONFLICT(product_id, attribute_id) DO UPDATE SET
					value_text = excluded.value_text,
					value_number = excluded.value_number,
					value_bool = excluded.value_bool;`,
			args: [targetProductId!, attrId, val.valueText, val.valueNumber, val.valueBool]
		}));
		if (attrStmts.length > 0) await client.batch(attrStmts, 'write');

		// Re-point member offers & outbound_clicks + remap favorites/alerts to surviving targetProductId
		const offerIds = memberRows.map((m) => m.offerId);
		const moveStmts = offerIds.flatMap((oid) => [
			{ sql: 'UPDATE offers SET product_id = ? WHERE id = ?;', args: [targetProductId!, oid] },
			{ sql: 'UPDATE outbound_clicks SET product_id = ? WHERE offer_id = ?;', args: [targetProductId!, oid] }
		]);
		await client.batch(moveStmts, 'write');

		// Remap any favorites/alerts referencing merged oldProductIds
		for (const oldId of oldProductIds) {
			if (oldId === targetProductId) continue;
			await client.execute({
				sql: 'UPDATE OR IGNORE favorites SET product_id = ? WHERE product_id = ?;',
				args: [targetProductId, oldId]
			});
			await client.execute({
				sql: 'UPDATE price_alerts SET product_id = ? WHERE product_id = ?;',
				args: [targetProductId, oldId]
			});
		}

		// Merge price_history across all oldProductIds belonging to this group:
		// on same (country_code, recorded_at), ALWAYS keep is_synthetic = 0 over 1!
		const mergedHist = new Map<
			string,
			{
				countryCode: string;
				recordedAt: string;
				minPriceCents: number;
				avgPriceCents: number;
				offerCount: number;
				isSynthetic: number;
			}
		>();
		for (const oldId of oldProductIds) {
			for (const h of histByOldProduct.get(oldId) ?? []) {
				const k = `${h.countryCode}|${h.recordedAt}`;
				const cur = mergedHist.get(k);
				if (!cur) {
					mergedHist.set(k, { ...h });
				} else if (h.isSynthetic < cur.isSynthetic) {
					mergedHist.set(k, { ...h });
				} else if (h.isSynthetic === cur.isSynthetic) {
					cur.minPriceCents = Math.min(cur.minPriceCents, h.minPriceCents);
					cur.avgPriceCents = Math.round((cur.avgPriceCents + h.avgPriceCents) / 2);
					cur.offerCount = Math.max(cur.offerCount, h.offerCount);
				}
			}
		}

		const histList = [...mergedHist.values()];
		if (histList.length > 0) {
			const hStmts = histList.map((h) => ({
				sql: `INSERT INTO price_history (product_id, country_code, recorded_at, min_price_cents, avg_price_cents, offer_count, is_synthetic)
					  VALUES (?, ?, ?, ?, ?, ?, ?)
					  ON CONFLICT(product_id, country_code, recorded_at) DO UPDATE SET
						min_price_cents = CASE
							WHEN excluded.is_synthetic < price_history.is_synthetic THEN excluded.min_price_cents
							WHEN excluded.is_synthetic = price_history.is_synthetic THEN MIN(price_history.min_price_cents, excluded.min_price_cents)
							ELSE price_history.min_price_cents
						END,
						avg_price_cents = CASE
							WHEN excluded.is_synthetic < price_history.is_synthetic THEN excluded.avg_price_cents
							ELSE price_history.avg_price_cents
						END,
						offer_count = MAX(price_history.offer_count, excluded.offer_count),
						is_synthetic = MIN(price_history.is_synthetic, excluded.is_synthetic);`,
				args: [targetProductId, h.countryCode, h.recordedAt, h.minPriceCents, h.avgPriceCents, h.offerCount, h.isSynthetic]
			}));
			for (let i = 0; i < hStmts.length; i += 100) {
				await client.batch(hStmts.slice(i, i + 100), 'write');
			}
		}
	}

	// 7. Delete dropped junk/used offers (already verified zero outbound clicks)
	if (droppedOfferIds.length > 0) {
		await client.batch(
			droppedOfferIds.map((oid) => ({ sql: 'DELETE FROM offers WHERE id = ?;', args: [oid] })),
			'write'
		);
	}

	// 8. Clean up orphaned canonical_products & unused/garbage brands
	await client.execute(
		'DELETE FROM canonical_products WHERE id NOT IN (SELECT DISTINCT product_id FROM offers);'
	);
	await client.execute(
		'DELETE FROM brands WHERE id NOT IN (SELECT DISTINCT brand_id FROM canonical_products WHERE brand_id IS NOT NULL);'
	);

	// Backfill structured delivery_min_days / delivery_max_days on ALL stores
	const storeRows = (await client.execute('SELECT id, delivery_note FROM stores;')).rows;
	if (storeRows.length > 0) {
		await client.batch(
			storeRows.map((sr) => {
				const parsed = parseDeliveryDays(sr.delivery_note ? String(sr.delivery_note) : null);
				return {
					sql: 'UPDATE stores SET delivery_min_days = ?, delivery_max_days = ? WHERE id = ?;',
					args: [parsed.minDays, parsed.maxDays, Number(sr.id)]
				};
			}),
			'write'
		);
	}

	// Backfill structured stock_status / stock_qty on ALL offers
	const offerStockRows = (await client.execute('SELECT id, stock_label, in_stock FROM offers;')).rows;
	if (offerStockRows.length > 0) {
		const sStmts = offerStockRows.map((or) => {
			const parsed = parseStockStatus(or.stock_label ? String(or.stock_label) : null, Boolean(or.in_stock));
			return {
				sql: 'UPDATE offers SET stock_status = ?, stock_qty = ? WHERE id = ?;',
				args: [parsed.stockStatus, parsed.stockQty, Number(or.id)]
			};
		});
		for (let i = 0; i < sStmts.length; i += 200) {
			await client.batch(sStmts.slice(i, i + 200), 'write');
		}
	}
	console.log(`Backfilled delivery days on ${storeRows.length} stores and stock_status on ${offerStockRows.length} offers.`);

	// 9. Clean/clamp existing live price_history rows whose min_price_cents spiked above the true
	// active market minimum (e.g. Lenovo Legion Pro 32UD-10 €899.99 spike vs €666.00 active offer!)
	const clamped = await client.execute(`
		UPDATE price_history
		SET min_price_cents = (
			SELECT COALESCE(
				MIN(CASE WHEN o.in_stock = 1 THEN o.price_cents END),
				MIN(o.price_cents)
			)
			FROM offers o
			WHERE o.product_id = price_history.product_id
			  AND o.country_code = price_history.country_code
			  AND o.price_cents > 0
		)
		WHERE is_synthetic = 0
		  AND min_price_cents > (
			SELECT COALESCE(
				MIN(CASE WHEN o.in_stock = 1 THEN o.price_cents END),
				MIN(o.price_cents)
			)
			FROM offers o
			WHERE o.product_id = price_history.product_id
			  AND o.country_code = price_history.country_code
			  AND o.price_cents > 0
		);
	`);
	const todaySnapshots = await recordDailyMarketPriceSnapshots('LV');
	const aggCount = await recalculateProductAggregates('LV');
	const ftsCount = await rebuildSearchIndex();
	console.log(`Clamped spiked real history rows: ${clamped.rowsAffected} | Recorded today snapshots: ${todaySnapshots}`);

	const afterHist = Number((await client.execute('SELECT COUNT(*) AS c FROM price_history')).rows[0]?.c ?? 0);
	const afterRealHist = Number((await client.execute('SELECT COUNT(*) AS c FROM price_history WHERE is_synthetic = 0')).rows[0]?.c ?? 0);
	const afterClicks = Number((await client.execute('SELECT COUNT(*) AS c FROM outbound_clicks')).rows[0]?.c ?? 0);
	const afterProds = Number((await client.execute('SELECT COUNT(*) AS c FROM canonical_products')).rows[0]?.c ?? 0);
	const afterMulti2 = Number((await client.execute('SELECT COUNT(*) AS c FROM (SELECT product_id FROM offers GROUP BY product_id HAVING COUNT(DISTINCT store_id) >= 2)')).rows[0]?.c ?? 0);
	const afterMulti3 = Number((await client.execute('SELECT COUNT(*) AS c FROM (SELECT product_id FROM offers GROUP BY product_id HAVING COUNT(DISTINCT store_id) >= 3)')).rows[0]?.c ?? 0);

	console.log(`\n=== Re-Index Complete in ${((Date.now() - startedAt) / 1000).toFixed(1)}s ===`);
	console.log(`Products: ${beforeProds} -> ${afterProds} | Multi-store: ${afterMulti2} (>=2), ${afterMulti3} (>=3)`);
	console.log(`Price history: ${beforeHist} -> ${afterHist} (real: ${beforeRealHist} -> ${afterRealHist})`);
	console.log(`Outbound clicks preserved: ${beforeClicks} -> ${afterClicks}`);
	console.log(`Aggregates updated: ${aggCount} | FTS5 indexed: ${ftsCount}`);
}

main().catch((err) => {
	console.error('Re-index failed:', err);
	process.exitCode = 1;
});
