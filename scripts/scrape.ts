import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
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
	productTranslations,
	stores
} from '../src/lib/db/schema';
import { seedMetadata } from '../src/lib/db/seed-meta';
import { SKIPPED_STORES, STORE_ADAPTERS } from '../src/lib/scraper/adapters/index';
import { buildProductHistoryPoints } from '../src/lib/scraper/history-backfill';
import { matchOffersToCanonical, type CanonicalGroup } from '../src/lib/scraper/matcher';
import { extractNormalizedSpec, isRelevantCategoryOffer } from '../src/lib/scraper/spec-extractor';
import { parseDeliveryDays, parseStockStatus } from '../src/lib/scraper/stock-delivery';
import { ALL_CATEGORIES, type CategorySlug, type ScrapedOffer } from '../src/lib/scraper/types';
import { slugify } from '../src/lib/scraper/utils';

const LOCALES = ['lv', 'en', 'lt', 'et', 'ru'] as const;

const STORE_DEFAULT_PAGES: Record<string, number> = {
	m79: 8,
	'4shop': 5,
	euronics: 4,
	tet: 4,
	oreol: 2
};

function parseArgs(): {
	maxPages: number | null;
	fresh: boolean;
	onlyStores: string[] | null;
	onlyCategories: CategorySlug[] | null;
} {
	let maxPages: number | null = null;
	let fresh = false;
	let onlyStores: string[] | null = null;
	let onlyCategories: CategorySlug[] | null = null;

	for (const arg of process.argv.slice(2)) {
		if (arg === '--fresh') {
			fresh = true;
		} else if (arg.startsWith('--pages=')) {
			const n = Number.parseInt(arg.slice('--pages='.length), 10);
			if (Number.isFinite(n) && n >= 1 && n <= 12) maxPages = n;
		} else if (arg.startsWith('--stores=')) {
			onlyStores = arg
				.slice('--stores='.length)
				.split(',')
				.map((s) => s.trim().toLowerCase())
				.filter(Boolean);
		} else if (arg.startsWith('--categories=')) {
			onlyCategories = arg
				.slice('--categories='.length)
				.split(',')
				.map((s) => s.trim().toLowerCase())
				.filter((s): s is CategorySlug => ALL_CATEGORIES.includes(s as CategorySlug));
		}
	}

	return { maxPages, fresh, onlyStores, onlyCategories };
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

function computeShippingCents(
	priceCents: number,
	baseCents: number,
	freeThresholdCents: number | null
): number {
	if (freeThresholdCents !== null && priceCents >= freeThresholdCents) return 0;
	return baseCents;
}

export async function runScrape() {
	const startedAt = Date.now();
	const { maxPages, fresh, onlyStores, onlyCategories } = parseArgs();

	console.log('=== Skops.lv Ethical Price Scraper ===');
	console.log(`Max pages/category: ${maxPages ?? 'per-store default'} | fresh=${fresh}`);

	await ensureDbInitialized();
	await seedMetadata();

	if (fresh) {
		console.log('Clearing existing products/offers/history for clean rebuild...');
		await client.execute('DELETE FROM product_attribute_values;');
		await client.execute('DELETE FROM product_translations;');
		await client.execute('DELETE FROM offers;');
		await client.execute('DELETE FROM price_history;');
		await client.execute('DELETE FROM canonical_products;');
	}

	const activeAdapters = STORE_ADAPTERS.filter(
		(a) => !onlyStores || onlyStores.includes(a.store.slug.toLowerCase())
	);

	// 1. Upsert store rows
	const storeIdBySlug = new Map<string, number>();
	const storeMetaBySlug = new Map<string, (typeof STORE_ADAPTERS)[number]['store']>();
	for (const adapter of activeAdapters) {
		const s = adapter.store;
		const { minDays, maxDays } = parseDeliveryDays(s.deliveryNote);
		storeMetaBySlug.set(s.slug, s);
		await db
			.insert(stores)
			.values({
				slug: s.slug,
				name: s.name,
				countryCode: s.countryCode,
				domain: s.domain,
				rating: s.rating,
				reviewCount: s.reviewCount,
				shippingBaseCents: s.shippingBaseCents,
				freeShippingThresholdCents: s.freeShippingThresholdCents,
				deliveryNote: s.deliveryNote,
				deliveryMinDays: minDays,
				deliveryMaxDays: maxDays,
				adapterType: s.adapterType,
				isActive: true
			})
			.onConflictDoUpdate({
				target: stores.slug,
				set: {
					name: s.name,
					domain: s.domain,
					rating: s.rating,
					reviewCount: s.reviewCount,
					shippingBaseCents: s.shippingBaseCents,
					freeShippingThresholdCents: s.freeShippingThresholdCents,
					deliveryNote: s.deliveryNote,
					deliveryMinDays: minDays,
					deliveryMaxDays: maxDays,
					adapterType: s.adapterType,
					isActive: true
				}
			});
		const row = await db.select({ id: stores.id }).from(stores).where(eq(stores.slug, s.slug)).get();
		if (row) storeIdBySlug.set(s.slug, row.id);
	}

	// 2. Load category IDs & attribute definition IDs
	const catRows = await db.select().from(categories).all();
	const categoryIdBySlug = new Map(catRows.map((c) => [c.slug, c.id]));

	const attrRows = await db.select().from(attributeDefinitions).all();
	const attrByKey = new Map(attrRows.map((a) => [a.key, a]));

	// 3. Scrape live stores ethically in parallel across distinct domains
	// (each domain enforces its own polite rate limiter in robots.ts!)
	const allOffers: ScrapedOffer[] = [];
	const targetCategories = onlyCategories ?? ALL_CATEGORIES;

	await Promise.all(
		activeAdapters.map(async (adapter) => {
			const storePages = maxPages ?? STORE_DEFAULT_PAGES[adapter.store.slug] ?? 3;
			for (const category of targetCategories) {
				if (!adapter.supportedCategories.includes(category)) continue;
				try {
					const scraped = await adapter.scrapeCategory(category, {
						maxPagesPerCategory: storePages,
						logger: (msg) => console.log(`  ${msg}`)
					});
					allOffers.push(...scraped);
				} catch (err) {
					console.warn(
						`  [${adapter.store.slug}] ${category} failed: ${err instanceof Error ? err.message : String(err)}`
					);
				}
			}
		})
	);

	console.log(`\nTotal raw scraped offers: ${allOffers.length}`);
	if (allOffers.length === 0) {
		console.error('No live offers scraped! Aborting DB writes.');
		process.exitCode = 1;
		return;
	}

	// Filter out off-category junk / refurbished server brackets / enclosures
	const filteredOffers = allOffers.filter(isRelevantCategoryOffer);
	console.log(
		`Filtered relevant offers: ${filteredOffers.length} (dropped ${allOffers.length - filteredOffers.length} off-category/refurbished items)`
	);

	// 4. Normalize specs & match into canonical products
	const normalizedItems = filteredOffers.map((offer) => ({
		offer,
		spec: extractNormalizedSpec(offer)
	}));
	const canonicalGroups = matchOffersToCanonical(normalizedItems);
	const multiStoreGroups = canonicalGroups.filter(
		(g) => new Set(g.offers.map((o) => o.offer.storeSlug)).size >= 2
	);
	console.log(
		`Canonical products created: ${canonicalGroups.length} (${multiStoreGroups.length} matched across >=2 stores)`
	);

	// 5. Upsert brands
	const brandIdBySlug = new Map<string, number>();
	const uniqueBrands = new Map<string, string>();
	for (const g of canonicalGroups) {
		const bSlug = slugify(g.brand) || 'generic';
		if (!uniqueBrands.has(bSlug)) uniqueBrands.set(bSlug, g.brand);
	}
	for (const [bSlug, bName] of uniqueBrands.entries()) {
		await db
			.insert(brands)
			.values({
				slug: bSlug,
				name: bName,
				logoText: bName.toUpperCase().slice(0, 14)
			})
			.onConflictDoNothing();
		const row = await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, bSlug)).get();
		if (row) brandIdBySlug.set(bSlug, row.id);
	}

	// 6. Clean previous scraped rows for idempotency ONLY for products we're refreshing
	// Wait: preserve user favorites/alerts by upserting canonical_products on slug!
	const nowIso = new Date().toISOString();
	const upsertedProductIds: number[] = [];

	for (const group of canonicalGroups) {
		const categoryId = categoryIdBySlug.get(group.categorySlug);
		if (!categoryId) continue;

		const brandSlug = slugify(group.brand) || 'generic';
		const brandId = brandIdBySlug.get(brandSlug) ?? null;

		const prices = group.offers.map((o) => o.offer.priceCents);
		const minPriceCents = Math.min(...prices);
		const maxPriceCents = Math.max(...prices);
		const avgPriceCents = Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
		const hasStoreDiscount = group.offers.some(
			(o) => o.offer.previousPriceCents && o.offer.previousPriceCents > o.offer.priceCents
		);

		// Never fabricate ratings or review counts — real verified reviews only via `store_reviews`.
		const rating = 0;
		const reviewCount = 0;

		// Merge into existing canonical row by slug OR matched offer's product_id?
		// Keep slugs matching cleanly; rankProductImages ensures highest-res CDN image wins primary.
		await db
			.insert(canonicalProducts)
			.values({
				slug: group.slug,
				brandId,
				categoryId,
				gtinEan: group.gtinEan,
				mpn: group.mpn,
				canonicalName: group.canonicalName,
				imageUrl: group.imageUrl,
				galleryJson: JSON.stringify(group.gallery),
				minPriceCents,
				maxPriceCents,
				offerCount: group.offers.length,
				priceSpreadCents: Math.max(0, maxPriceCents - minPriceCents),
				rating,
				reviewCount,
				updatedAt: nowIso
			})
			.onConflictDoUpdate({
				target: canonicalProducts.slug,
				set: {
					brandId,
					categoryId,
					gtinEan: group.gtinEan,
					mpn: group.mpn,
					canonicalName: group.canonicalName,
					imageUrl: group.imageUrl,
					galleryJson: JSON.stringify(group.gallery),
					rating: 0,
					reviewCount: 0,
					updatedAt: nowIso
				}
			});

		const prodRow = await db
			.select({ id: canonicalProducts.id })
			.from(canonicalProducts)
			.where(eq(canonicalProducts.slug, group.slug))
			.get();
		if (!prodRow) continue;
		const productId = prodRow.id;
		upsertedProductIds.push(productId);

		// Upsert product_translations (all 5 locales)
		const summary = buildSpecSummary(group);
		for (const loc of LOCALES) {
			await db
				.insert(productTranslations)
				.values({
					productId,
					locale: loc,
					title: group.canonicalName,
					summary
				})
				.onConflictDoUpdate({
					target: [productTranslations.productId, productTranslations.locale],
					set: {
						title: group.canonicalName,
						summary
					}
				});
		}

		// Upsert product_attribute_values
		for (const attr of group.attributes) {
			const def = attrByKey.get(attr.key);
			if (!def) continue;
			await db
				.insert(productAttributeValues)
				.values({
					productId,
					attributeId: def.id,
					valueText: attr.valueText ?? null,
					valueNumber: attr.valueNumber ?? null,
					valueBool: attr.valueBool ?? null
				})
				.onConflictDoUpdate({
					target: [productAttributeValues.productId, productAttributeValues.attributeId],
					set: {
						valueText: attr.valueText ?? null,
						valueNumber: attr.valueNumber ?? null,
						valueBool: attr.valueBool ?? null
					}
				});
		}

		// Upsert offers
		for (const matched of group.offers) {
			const o = matched.offer;
			const storeId = storeIdBySlug.get(o.storeSlug);
			const storeMeta = storeMetaBySlug.get(o.storeSlug);
			if (!storeId || !storeMeta) continue;

			const shippingCents = computeShippingCents(
				o.priceCents,
				storeMeta.shippingBaseCents,
				storeMeta.freeShippingThresholdCents
			);
			const { stockStatus, stockQty } = parseStockStatus(o.stockLabel, o.inStock);

			await db
				.insert(offers)
				.values({
					productId,
					storeId,
					countryCode: storeMeta.countryCode,
					externalId: o.externalId,
					rawTitle: o.rawTitle,
					url: o.url,
					priceCents: o.priceCents,
					shippingCents,
					totalPriceCents: o.priceCents + shippingCents,
					currency: o.currency,
					inStock: o.inStock,
					stockLabel: o.stockLabel,
					stockStatus,
					stockQty,
					condition: 'new',
					dataSource: o.dataSource ?? 'live_scrape',
					lastScrapedAt: nowIso
				})
				.onConflictDoUpdate({
					target: [offers.storeId, offers.externalId],
					set: {
						rawTitle: o.rawTitle,
						url: o.url,
						priceCents: o.priceCents,
						shippingCents,
						totalPriceCents: o.priceCents + shippingCents,
						inStock: o.inStock,
						stockLabel: o.stockLabel,
						stockStatus,
						stockQty,
						lastScrapedAt: nowIso
					}
				});
		}

		// Optional synthetic backfill ONLY when explicitly opted in via ENABLE_SYNTHETIC_HISTORY='true'
		if (process.env.ENABLE_SYNTHETIC_HISTORY === 'true') {
			const synPoints = buildProductHistoryPoints({
				productId,
				countryCode: 'LV',
				currentMinCents: minPriceCents,
				currentAvgCents: avgPriceCents,
				offerCount: group.offers.length,
				hasStoreDiscount
			}).filter((pt) => pt.isSynthetic);
			if (synPoints.length > 0) {
				await client.batch(
					synPoints.map((pt) => ({
						sql: `INSERT OR IGNORE INTO price_history (product_id, country_code, recorded_at, min_price_cents, avg_price_cents, offer_count, is_synthetic)
							  VALUES (?, ?, ?, ?, ?, ?, 1);`,
						args: [pt.productId, pt.countryCode, pt.recordedAt, pt.minPriceCents, pt.avgPriceCents, pt.offerCount]
					})),
					'write'
				);
			}
		}
	}

	// 7. Record today's real market-wide daily lowest-price snapshots ONCE across ALL active offers
	// (prevents partial scrapes or higher-priced store updates from spiking price_history!)
	const snapshotCount = await recordDailyMarketPriceSnapshots('LV');
	const aggCount = await recalculateProductAggregates('LV');
	const ftsCount = await rebuildSearchIndex();

	// 8. Print verification report from SQLite
	console.log(`\n=== Ingestion Complete in ${((Date.now() - startedAt) / 1000).toFixed(1)}s ===`);
	console.log(`Daily snapshots: ${snapshotCount} | Aggregates updated: ${aggCount} | FTS5 indexed: ${ftsCount}`);

	const catStats = await client.execute(`
		SELECT c.slug, COUNT(p.id) AS products,
		       SUM(CASE WHEN p.image_url IS NOT NULL AND p.image_url != '' THEN 1 ELSE 0 END) AS with_image
		FROM categories c
		LEFT JOIN canonical_products p ON p.category_id = c.id
		WHERE c.parent_id IS NOT NULL
		GROUP BY c.id
		ORDER BY c.display_order;
	`);
	console.log('\nProducts per category:');
	for (const r of catStats.rows) {
		console.log(`  - ${String(r.slug).padEnd(14)} ${String(r.products).padStart(4)} products (${r.with_image} with image)`);
	}

	const storeStats = await client.execute(`
		SELECT s.name, s.domain, COUNT(o.id) AS offers
		FROM stores s
		LEFT JOIN offers o ON o.store_id = s.id
		GROUP BY s.id
		ORDER BY offers DESC;
	`);
	console.log('\nOffers per store:');
	for (const r of storeStats.rows) {
		console.log(`  - ${String(r.name).padEnd(14)} (${String(r.domain).padEnd(16)}) ${String(r.offers).padStart(4)} offers`);
	}

	const multiRow = await client.execute(`
		SELECT COUNT(*) AS cnt FROM (
			SELECT product_id FROM offers GROUP BY product_id HAVING COUNT(DISTINCT store_id) >= 2
		);
	`);
	const threePlusRow = await client.execute(`
		SELECT COUNT(*) AS cnt FROM (
			SELECT product_id FROM offers GROUP BY product_id HAVING COUNT(DISTINCT store_id) >= 3
		);
	`);
	console.log(
		`\nMulti-store matched products: ${multiRow.rows[0]?.cnt ?? 0} (>=2 stores), ${threePlusRow.rows[0]?.cnt ?? 0} (>=3 stores)`
	);

	const sampleMatched = await client.execute(`
		SELECT p.id, p.canonical_name, p.mpn, c.slug AS category,
		       COUNT(DISTINCT o.store_id) AS store_cnt,
		       MIN(o.price_cents) AS min_p, MAX(o.price_cents) AS max_p
		FROM canonical_products p
		INNER JOIN categories c ON c.id = p.category_id
		INNER JOIN offers o ON o.product_id = p.id
		GROUP BY p.id
		HAVING store_cnt >= 2
		ORDER BY store_cnt DESC, (max_p - min_p) DESC
		LIMIT 6;
	`);
	console.log('\nSample multi-store matched products:');
	for (const r of sampleMatched.rows) {
		console.log(
			`  * [${r.category}] ${r.canonical_name} (MPN: ${r.mpn ?? '-'}) — ${r.store_cnt} stores, €${(Number(r.min_p) / 100).toFixed(2)}–€${(Number(r.max_p) / 100).toFixed(2)}`
		);
		const offerRows = await client.execute({
			sql: `SELECT s.name, o.price_cents, o.url FROM offers o INNER JOIN stores s ON s.id = o.store_id WHERE o.product_id = ? ORDER BY o.price_cents ASC;`,
			args: [Number(r.id)]
		});
		for (const off of offerRows.rows) {
			console.log(`      - ${off.name}: €${(Number(off.price_cents) / 100).toFixed(2)} -> ${off.url}`);
		}
	}

	console.log('\nSkipped / Blocked Stores (Phase 2/3 XML/Affiliate Feed Partners):');
	for (const s of SKIPPED_STORES) {
		console.log(`  - ${s.domain}: ${s.reason}`);
	}
}

declare const __IS_CRON_BUNDLE__: boolean | undefined;

const isDirectRun =
	typeof __IS_CRON_BUNDLE__ === 'undefined' &&
	Boolean(process.argv[1]) &&
	import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectRun) {
	runScrape().catch((err) => {
		console.error('Fatal scraper error:', err);
		process.exitCode = 1;
	});
}
