import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema';
import { foldDiacritics, normalizeAttrValue, normalizeSearchText } from '../search/normalize';

function resolveDbConfig(): { url: string; resolvedPath: string } {
	const envPath = process.env.DATABASE_PATH?.trim();
	if (envPath) {
		if (envPath === ':memory:') {
			return { url: ':memory:', resolvedPath: ':memory:' };
		}
		const absPath = resolve(process.cwd(), envPath);
		mkdirSync(dirname(absPath), { recursive: true });
		return {
			url: `file:${absPath.replace(/\\/g, '/')}`,
			resolvedPath: absPath
		};
	}

	const envUrl = process.env.DATABASE_URL?.trim();
	const rawUrl = envUrl || 'file:./data/skops.db';
	if (!rawUrl.startsWith('file:')) {
		return { url: rawUrl, resolvedPath: rawUrl };
	}

	const filePart = rawUrl.slice('file:'.length);
	if (!filePart || filePart === ':memory:') {
		return { url: rawUrl, resolvedPath: ':memory:' };
	}

	const absPath = resolve(process.cwd(), filePart);
	mkdirSync(dirname(absPath), { recursive: true });
	return { url: rawUrl, resolvedPath: absPath };
}

const DB_CONFIG = resolveDbConfig();

export function getResolvedDbPath(): string {
	return DB_CONFIG.resolvedPath;
}

export const client: Client = createClient({
	url: DB_CONFIG.url
});

export const db: LibSQLDatabase<typeof schema> = drizzle(client, { schema });

export { schema };

const SCHEMA_STATEMENTS = [
	`PRAGMA foreign_keys = ON;`,
	`PRAGMA journal_mode = WAL;`,
	`PRAGMA busy_timeout = 5000;`,
	`CREATE TABLE IF NOT EXISTS countries (
		code TEXT PRIMARY KEY NOT NULL,
		currency TEXT NOT NULL DEFAULT 'EUR',
		vat_rate REAL NOT NULL DEFAULT 0.21,
		default_locale TEXT NOT NULL DEFAULT 'lv',
		is_active INTEGER NOT NULL DEFAULT 0
	);`,
	`CREATE TABLE IF NOT EXISTS categories (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		parent_id INTEGER,
		slug TEXT NOT NULL UNIQUE,
		icon TEXT NOT NULL DEFAULT 'package',
		display_order INTEGER NOT NULL DEFAULT 0
	);`,
	`CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);`,
	`CREATE TABLE IF NOT EXISTS category_translations (
		category_id INTEGER NOT NULL,
		locale TEXT NOT NULL,
		name TEXT NOT NULL,
		description TEXT NOT NULL DEFAULT '',
		PRIMARY KEY (category_id, locale),
		FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
	);`,
	`CREATE TABLE IF NOT EXISTS attribute_definitions (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		key TEXT NOT NULL UNIQUE,
		data_type TEXT NOT NULL DEFAULT 'text',
		unit TEXT,
		is_filterable INTEGER NOT NULL DEFAULT 1,
		is_quick_chip INTEGER NOT NULL DEFAULT 0,
		display_order INTEGER NOT NULL DEFAULT 0
	);`,
	`CREATE TABLE IF NOT EXISTS category_attributes (
		category_id INTEGER NOT NULL,
		attribute_id INTEGER NOT NULL,
		display_order INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (category_id, attribute_id),
		FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
		FOREIGN KEY (attribute_id) REFERENCES attribute_definitions(id) ON DELETE CASCADE
	);`,
	`CREATE TABLE IF NOT EXISTS attribute_translations (
		attribute_id INTEGER NOT NULL,
		locale TEXT NOT NULL,
		label TEXT NOT NULL,
		unit_label TEXT,
		PRIMARY KEY (attribute_id, locale),
		FOREIGN KEY (attribute_id) REFERENCES attribute_definitions(id) ON DELETE CASCADE
	);`,
	`CREATE TABLE IF NOT EXISTS brands (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		slug TEXT NOT NULL UNIQUE,
		name TEXT NOT NULL,
		logo_text TEXT NOT NULL
	);`,
	`CREATE TABLE IF NOT EXISTS canonical_products (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		slug TEXT NOT NULL UNIQUE,
		brand_id INTEGER,
		category_id INTEGER NOT NULL,
		gtin_ean TEXT,
		mpn TEXT,
		canonical_name TEXT NOT NULL,
		image_url TEXT,
		gallery_json TEXT NOT NULL DEFAULT '[]',
		min_price_cents INTEGER,
		max_price_cents INTEGER,
		offer_count INTEGER NOT NULL DEFAULT 0,
		price_drop_pct REAL NOT NULL DEFAULT 0,
		price_spread_cents INTEGER NOT NULL DEFAULT 0,
		lowest_6m_cents INTEGER,
		popularity_score REAL NOT NULL DEFAULT 0,
		rating REAL NOT NULL DEFAULT 0,
		review_count INTEGER NOT NULL DEFAULT 0,
		last_drop_at TEXT,
		updated_at TEXT NOT NULL,
		FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL,
		FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
	);`,
	`CREATE INDEX IF NOT EXISTS idx_products_category ON canonical_products(category_id);`,
	`CREATE INDEX IF NOT EXISTS idx_products_brand ON canonical_products(brand_id);`,
	`CREATE INDEX IF NOT EXISTS idx_products_gtin ON canonical_products(gtin_ean);`,
	`CREATE INDEX IF NOT EXISTS idx_products_mpn ON canonical_products(mpn);`,
	`CREATE INDEX IF NOT EXISTS idx_products_min_price ON canonical_products(min_price_cents);`,
	`CREATE INDEX IF NOT EXISTS idx_products_drop ON canonical_products(price_drop_pct);`,
	`CREATE INDEX IF NOT EXISTS idx_products_spread ON canonical_products(price_spread_cents);`,
	`CREATE INDEX IF NOT EXISTS idx_products_popularity ON canonical_products(popularity_score);`,
	`CREATE TABLE IF NOT EXISTS product_translations (
		product_id INTEGER NOT NULL,
		locale TEXT NOT NULL,
		title TEXT NOT NULL,
		summary TEXT NOT NULL DEFAULT '',
		PRIMARY KEY (product_id, locale),
		FOREIGN KEY (product_id) REFERENCES canonical_products(id) ON DELETE CASCADE
	);`,
	`CREATE TABLE IF NOT EXISTS product_attribute_values (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		product_id INTEGER NOT NULL,
		attribute_id INTEGER NOT NULL,
		value_text TEXT,
		value_number REAL,
		value_bool INTEGER,
		FOREIGN KEY (product_id) REFERENCES canonical_products(id) ON DELETE CASCADE,
		FOREIGN KEY (attribute_id) REFERENCES attribute_definitions(id) ON DELETE CASCADE
	);`,
	`CREATE UNIQUE INDEX IF NOT EXISTS idx_pav_product_attr ON product_attribute_values(product_id, attribute_id);`,
	`CREATE INDEX IF NOT EXISTS idx_pav_attr_text ON product_attribute_values(attribute_id, value_text);`,
	`CREATE INDEX IF NOT EXISTS idx_pav_attr_num ON product_attribute_values(attribute_id, value_number);`,
	`CREATE TABLE IF NOT EXISTS stores (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		slug TEXT NOT NULL UNIQUE,
		name TEXT NOT NULL,
		country_code TEXT NOT NULL DEFAULT 'LV',
		domain TEXT NOT NULL,
		rating REAL NOT NULL DEFAULT 0,
		review_count INTEGER NOT NULL DEFAULT 0,
		shipping_base_cents INTEGER NOT NULL DEFAULT 499,
		free_shipping_threshold_cents INTEGER,
		delivery_note TEXT NOT NULL DEFAULT '1-3 work days',
		delivery_min_days INTEGER,
		delivery_max_days INTEGER,
		adapter_type TEXT NOT NULL DEFAULT 'html_scrape',
		is_active INTEGER NOT NULL DEFAULT 1,
		FOREIGN KEY (country_code) REFERENCES countries(code)
	);`,
	`CREATE INDEX IF NOT EXISTS idx_stores_country ON stores(country_code);`,
	`CREATE TABLE IF NOT EXISTS offers (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		product_id INTEGER NOT NULL,
		store_id INTEGER NOT NULL,
		country_code TEXT NOT NULL DEFAULT 'LV',
		external_id TEXT NOT NULL,
		raw_title TEXT NOT NULL,
		url TEXT NOT NULL,
		price_cents INTEGER NOT NULL,
		shipping_cents INTEGER NOT NULL DEFAULT 0,
		total_price_cents INTEGER NOT NULL,
		currency TEXT NOT NULL DEFAULT 'EUR',
		in_stock INTEGER NOT NULL DEFAULT 1,
		stock_label TEXT NOT NULL DEFAULT 'In stock',
		stock_status TEXT NOT NULL DEFAULT 'in_stock',
		stock_qty TEXT,
		condition TEXT NOT NULL DEFAULT 'new',
		data_source TEXT NOT NULL DEFAULT 'live_scrape',
		last_scraped_at TEXT NOT NULL,
		FOREIGN KEY (product_id) REFERENCES canonical_products(id) ON DELETE CASCADE,
		FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE,
		FOREIGN KEY (country_code) REFERENCES countries(code)
	);`,
	`CREATE UNIQUE INDEX IF NOT EXISTS idx_offers_store_ext ON offers(store_id, external_id);`,
	`CREATE INDEX IF NOT EXISTS idx_offers_product ON offers(product_id);`,
	`CREATE INDEX IF NOT EXISTS idx_offers_country_price ON offers(country_code, price_cents);`,
	`CREATE TABLE IF NOT EXISTS price_history (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		product_id INTEGER NOT NULL,
		country_code TEXT NOT NULL DEFAULT 'LV',
		recorded_at TEXT NOT NULL,
		min_price_cents INTEGER NOT NULL,
		avg_price_cents INTEGER NOT NULL,
		offer_count INTEGER NOT NULL DEFAULT 1,
		is_synthetic INTEGER NOT NULL DEFAULT 0,
		FOREIGN KEY (product_id) REFERENCES canonical_products(id) ON DELETE CASCADE,
		FOREIGN KEY (country_code) REFERENCES countries(code)
	);`,
	`CREATE UNIQUE INDEX IF NOT EXISTS idx_history_product_date ON price_history(product_id, country_code, recorded_at);`,
	`CREATE INDEX IF NOT EXISTS idx_history_product_country ON price_history(product_id, country_code);`,
	`CREATE TABLE IF NOT EXISTS price_alerts (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		session_id TEXT NOT NULL,
		product_id INTEGER NOT NULL,
		target_price_cents INTEGER NOT NULL,
		email TEXT,
		created_at TEXT NOT NULL,
		is_active INTEGER NOT NULL DEFAULT 1,
		FOREIGN KEY (product_id) REFERENCES canonical_products(id) ON DELETE CASCADE
	);`,
	`CREATE INDEX IF NOT EXISTS idx_alerts_session ON price_alerts(session_id);`,
	`CREATE TABLE IF NOT EXISTS favorites (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		session_id TEXT NOT NULL,
		product_id INTEGER NOT NULL,
		created_at TEXT NOT NULL,
		FOREIGN KEY (product_id) REFERENCES canonical_products(id) ON DELETE CASCADE
	);`,
	`CREATE UNIQUE INDEX IF NOT EXISTS idx_favorites_session_product ON favorites(session_id, product_id);`,
	`CREATE INDEX IF NOT EXISTS idx_favorites_session ON favorites(session_id);`,
	`CREATE TABLE IF NOT EXISTS outbound_clicks (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		offer_id INTEGER NOT NULL,
		product_id INTEGER NOT NULL,
		store_id INTEGER NOT NULL,
		country_code TEXT NOT NULL DEFAULT 'LV',
		locale TEXT NOT NULL DEFAULT 'lv',
		referer_path TEXT,
		clicked_at TEXT NOT NULL,
		FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
	);`,
	`CREATE INDEX IF NOT EXISTS idx_outbound_clicks_offer ON outbound_clicks (offer_id);`,
	`CREATE TABLE IF NOT EXISTS llm_extraction_cache (
		content_hash TEXT PRIMARY KEY NOT NULL,
		schema_version TEXT NOT NULL,
		model TEXT NOT NULL,
		payload_json TEXT NOT NULL,
		input_tokens INTEGER NOT NULL DEFAULT 0,
		output_tokens INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL
	);`,
	`CREATE TABLE IF NOT EXISTS store_reviews (
		id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
		store_id INTEGER NOT NULL,
		author_name TEXT NOT NULL,
		rating INTEGER NOT NULL,
		title TEXT NOT NULL DEFAULT '',
		body TEXT NOT NULL DEFAULT '',
		verification_status TEXT NOT NULL DEFAULT 'unverified',
		verification_method TEXT,
		is_published INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL,
		FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
	);`,
	`CREATE INDEX IF NOT EXISTS idx_store_reviews_store ON store_reviews(store_id);`
];

const FTS5_CREATE_SQL = `CREATE VIRTUAL TABLE IF NOT EXISTS products_fts USING fts5(
	product_id UNINDEXED,
	canonical_name,
	brand_name,
	mpn_compact,
	normalized_spaced,
	normalized_compact,
	alt_offer_titles,
	category_terms,
	attrs_text,
	tokenize = 'unicode61 remove_diacritics 2'
);`;

const FTS5_TRIGRAM_CREATE_SQL = `CREATE VIRTUAL TABLE IF NOT EXISTS products_fts_trigram USING fts5(
	product_id UNINDEXED,
	search_blob,
	tokenize = 'trigram'
);`;

let initPromise: Promise<void> | null = null;
let trigramSupported = false;

export function isTrigramSearchSupported(): boolean {
	return trigramSupported;
}

export function ensureDbInitialized(): Promise<void> {
	if (!initPromise) {
		initPromise = (async () => {
			for (const sql of SCHEMA_STATEMENTS) {
				await client.execute(sql);
			}

			// Safe idempotent column migrations for existing databases
			const offerCols = await client.execute(`PRAGMA table_info(offers);`);
			const offerColNames = new Set(offerCols.rows.map((r) => String(r.name)));
			if (!offerColNames.has('stock_status')) {
				await client.execute(`ALTER TABLE offers ADD COLUMN stock_status TEXT NOT NULL DEFAULT 'in_stock';`);
			}
			if (!offerColNames.has('stock_qty')) {
				await client.execute(`ALTER TABLE offers ADD COLUMN stock_qty TEXT;`);
			}

			const storeCols = await client.execute(`PRAGMA table_info(stores);`);
			const storeColNames = new Set(storeCols.rows.map((r) => String(r.name)));
			if (!storeColNames.has('delivery_min_days')) {
				await client.execute(`ALTER TABLE stores ADD COLUMN delivery_min_days INTEGER;`);
			}
			if (!storeColNames.has('delivery_max_days')) {
				await client.execute(`ALTER TABLE stores ADD COLUMN delivery_max_days INTEGER;`);
			}

			// Check if products_fts needs upgrade to the 9-column dual-representation schema
			const ftsInfo = await client.execute(
				`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'products_fts' LIMIT 1;`
			);
			const existingSql = String(ftsInfo.rows[0]?.sql ?? '');
			if (existingSql && !existingSql.includes('normalized_spaced')) {
				await client.execute(`DROP TABLE IF EXISTS products_fts;`);
			}
			await client.execute(FTS5_CREATE_SQL);

			// Trigram FTS5 table for typo/substring fallback
			try {
				await client.execute(FTS5_TRIGRAM_CREATE_SQL);
				trigramSupported = true;
			} catch {
				trigramSupported = false;
			}
		})().catch((err) => {
			initPromise = null;
			throw err;
		});
	}
	return initPromise;
}

/**
 * Rebuilds the dual-representation SQLite FTS5 search index (`products_fts`)
 * and trigram fallback index (`products_fts_trigram`) from canonical products,
 * brands, EAN/MPN codes, competing offer titles, 5-locale category names, and
 * normalized attribute values.
 */
export async function rebuildSearchIndex(): Promise<number> {
	await ensureDbInitialized();
	await client.execute(`DELETE FROM products_fts;`);
	if (trigramSupported) {
		await client.execute(`DELETE FROM products_fts_trigram;`);
	}

	// Load category terms across all 5 locales once
	const catTermsRes = await client.execute(`
		SELECT c.id, c.slug, GROUP_CONCAT(ct.name, ' ') AS locale_names
		FROM categories c
		LEFT JOIN category_translations ct ON ct.category_id = c.id
		GROUP BY c.id;
	`);
	const catTermsMap = new Map<number, string>();
	for (const cr of catTermsRes.rows) {
		const rawCat = `${String(cr.slug ?? '')} ${String(cr.locale_names ?? '')}`;
		const normCat = normalizeSearchText(rawCat);
		catTermsMap.set(
			Number(cr.id),
			Array.from(new Set([...normCat.tokens, ...normCat.expandedTerms])).join(' ')
		);
	}

	// Load deduplicated offer raw titles per product
	const offerTitlesRes = await client.execute(`
		SELECT product_id, raw_title FROM offers WHERE raw_title IS NOT NULL;
	`);
	const offerTitlesMap = new Map<number, Set<string>>();
	for (const orow of offerTitlesRes.rows) {
		const pid = Number(orow.product_id);
		const title = String(orow.raw_title ?? '').trim();
		if (!title) continue;
		const set = offerTitlesMap.get(pid) ?? new Set<string>();
		set.add(title);
		offerTitlesMap.set(pid, set);
	}

	// Load normalized attribute values per product
	const attrsRes = await client.execute(`
		SELECT pav.product_id, ad.key, ad.data_type, ad.unit, pav.value_text, pav.value_number, pav.value_bool
		FROM product_attribute_values pav
		INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id;
	`);
	const attrsTextMap = new Map<number, Set<string>>();
	for (const ar of attrsRes.rows) {
		const pid = Number(ar.product_id);
		const rawVal =
			ar.value_number !== null && ar.value_number !== undefined
				? Number(ar.value_number)
				: ar.value_text !== null && ar.value_text !== undefined
					? String(ar.value_text)
					: ar.value_bool !== null && ar.value_bool !== undefined
						? Number(ar.value_bool) === 1
						: null;
		const norm = normalizeAttrValue(String(ar.key), String(ar.data_type), rawVal);
		if (!norm) continue;
		const unit = ar.unit !== null && ar.unit !== undefined ? String(ar.unit) : '';
		const set = attrsTextMap.get(pid) ?? new Set<string>();
		set.add(norm.displayValue);
		set.add(norm.valueNorm);
		if (unit) {
			set.add(`${norm.displayValue}${unit}`);
			set.add(`${norm.displayValue} ${unit}`);
		}
		attrsTextMap.set(pid, set);
	}

	const productsRes = await client.execute(`
		SELECT
			p.id AS product_id,
			p.category_id,
			p.canonical_name,
			COALESCE(b.name, '') AS brand_name,
			COALESCE(p.mpn, '') AS mpn,
			COALESCE(p.gtin_ean, '') AS gtin_ean
		FROM canonical_products p
		LEFT JOIN brands b ON b.id = p.brand_id;
	`);

	const ftsStatements: Array<{ sql: string; args: (string | number)[] }> = [];
	const trigramStatements: Array<{ sql: string; args: (string | number)[] }> = [];

	for (const r of productsRes.rows) {
		const productId = Number(r.product_id);
		const categoryId = Number(r.category_id);
		const canonicalName = String(r.canonical_name ?? '');
		const brandName = String(r.brand_name ?? '');
		const mpn = String(r.mpn ?? '');
		const gtinEan = String(r.gtin_ean ?? '');

		const mpnCompactParts = new Set<string>();
		if (mpn) {
			mpnCompactParts.add(foldDiacritics(mpn).replace(/[\s/._\-\\]/g, ''));
			mpnCompactParts.add(foldDiacritics(mpn));
		}
		if (gtinEan) {
			mpnCompactParts.add(gtinEan.replace(/\D/g, ''));
		}
		const mpnCompact = Array.from(mpnCompactParts).filter(Boolean).join(' ');

		const altTitlesRaw = Array.from(offerTitlesMap.get(productId) ?? []).join(' ');
		const categoryTermsRaw = catTermsMap.get(categoryId) ?? '';
		const attrsRaw = Array.from(attrsTextMap.get(productId) ?? []).join(' ');

		const combinedForNorm = `${canonicalName} ${brandName} ${mpn} ${altTitlesRaw} ${attrsRaw}`;
		const norm = normalizeSearchText(combinedForNorm);
		const catNorm = normalizeSearchText(categoryTermsRaw);

		const categoryTerms = Array.from(
			new Set([...catNorm.tokens, ...catNorm.expandedTerms, ...norm.expandedTerms])
		).join(' ');
		const attrsNorm = normalizeSearchText(attrsRaw);
		const attrsIndexed = Array.from(
			new Set([
				...Array.from(attrsTextMap.get(productId) ?? []).map((v) => foldDiacritics(v)),
				...attrsNorm.tokens,
				...attrsNorm.compact.split(/\s+/).filter(Boolean)
			])
		).join(' ');

		ftsStatements.push({
			sql: `INSERT INTO products_fts (
					product_id, canonical_name, brand_name, mpn_compact,
					normalized_spaced, normalized_compact, alt_offer_titles,
					category_terms, attrs_text
				  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
			args: [
				productId,
				canonicalName,
				brandName,
				mpnCompact,
				norm.spaced,
				norm.compact,
				altTitlesRaw,
				categoryTerms,
				attrsIndexed
			]
		});

		if (trigramSupported) {
			const searchBlob = foldDiacritics(
				`${canonicalName} ${brandName} ${mpnCompact} ${norm.spaced} ${norm.compact}`
			).slice(0, 600);
			trigramStatements.push({
				sql: `INSERT INTO products_fts_trigram (product_id, search_blob) VALUES (?, ?);`,
				args: [productId, searchBlob]
			});
		}
	}

	const BATCH_SIZE = 100;
	for (let i = 0; i < ftsStatements.length; i += BATCH_SIZE) {
		await client.batch(ftsStatements.slice(i, i + BATCH_SIZE), 'write');
	}
	if (trigramSupported) {
		for (let i = 0; i < trigramStatements.length; i += BATCH_SIZE) {
			await client.batch(trigramStatements.slice(i, i + BATCH_SIZE), 'write');
		}
	}

	return ftsStatements.length;
}

/**
 * Recomputes denormalized market aggregates on `canonical_products`:
 * min/max price, offer count, price spread, 6-month lowest, drop % vs recent
 * history median/average, lastDropAt, and popularity score.
 */
export async function recalculateProductAggregates(countryCode = 'LV'): Promise<number> {
	await ensureDbInitialized();

	const productsRes = await client.execute(`SELECT id, review_count, rating FROM canonical_products;`);
	const nowIso = new Date().toISOString();
	const cutoff6m = new Date(Date.now() - 183 * 86400_000).toISOString().slice(0, 10);
	const cutoff30d = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);

	const updates: Array<{ sql: string; args: (string | number | null)[] }> = [];

	for (const row of productsRes.rows) {
		const productId = Number(row.id);

		const offerStats = await client.execute({
			sql: `SELECT
					COUNT(*) AS cnt,
					MIN(price_cents) AS min_p,
					MAX(price_cents) AS max_p,
					SUM(CASE WHEN in_stock = 1 THEN 1 ELSE 0 END) AS stock_cnt
				  FROM offers
				  WHERE product_id = ? AND country_code = ? AND price_cents > 0;`,
			args: [productId, countryCode]
		});

		const stats = offerStats.rows[0];
		const offerCount = Number(stats?.cnt ?? 0);
		const minPrice = stats?.min_p !== null && stats?.min_p !== undefined ? Number(stats.min_p) : null;
		const maxPrice = stats?.max_p !== null && stats?.max_p !== undefined ? Number(stats.max_p) : null;
		const inStockCount = Number(stats?.stock_cnt ?? 0);
		const spread = minPrice !== null && maxPrice !== null ? Math.max(0, maxPrice - minPrice) : 0;

		// Strictly compute historical metrics from REAL scraped observations (`is_synthetic = 0`)
		const realCountRes = await client.execute({
			sql: `SELECT COUNT(*) AS cnt
				  FROM price_history
				  WHERE product_id = ? AND country_code = ? AND is_synthetic = 0;`,
			args: [productId, countryCode]
		});
		const realSnapshotCount = Number(realCountRes.rows[0]?.cnt ?? 0);

		let lowest6m: number | null = null;
		let priceDropPct = 0;
		let lastDropAt: string | null = null;

		if (realSnapshotCount >= 2) {
			const hist6m = await client.execute({
				sql: `SELECT MIN(min_price_cents) AS low_6m, AVG(min_price_cents) AS avg_6m
					  FROM price_history
					  WHERE product_id = ? AND country_code = ? AND is_synthetic = 0 AND recorded_at >= ?;`,
				args: [productId, countryCode, cutoff6m]
			});

			const hist30d = await client.execute({
				sql: `SELECT AVG(min_price_cents) AS avg_30d, MAX(min_price_cents) AS high_30d, MAX(recorded_at) AS latest_dt
					  FROM price_history
					  WHERE product_id = ? AND country_code = ? AND is_synthetic = 0 AND recorded_at >= ?;`,
				args: [productId, countryCode, cutoff30d]
			});

			const low6mHist =
				hist6m.rows[0]?.low_6m !== null && hist6m.rows[0]?.low_6m !== undefined
					? Number(hist6m.rows[0].low_6m)
					: null;
			lowest6m =
				minPrice !== null && low6mHist !== null
					? Math.min(minPrice, low6mHist)
					: (minPrice ?? low6mHist);

			const refAvg30d =
				hist30d.rows[0]?.avg_30d !== null && hist30d.rows[0]?.avg_30d !== undefined
					? Number(hist30d.rows[0].avg_30d)
					: null;
			const refHigh30d =
				hist30d.rows[0]?.high_30d !== null && hist30d.rows[0]?.high_30d !== undefined
					? Number(hist30d.rows[0].high_30d)
					: null;

			if (minPrice !== null && refAvg30d !== null && refAvg30d > 0) {
				const baseline = Math.max(refAvg30d, refHigh30d ?? 0);
				if (baseline > minPrice) {
					const rawDrop = ((baseline - minPrice) / baseline) * 100;
					priceDropPct = Math.round(rawDrop * 10) / 10;
					lastDropAt = hist30d.rows[0]?.latest_dt ? String(hist30d.rows[0].latest_dt) : nowIso.slice(0, 10);
				}
			}
		}

		const spreadRatio = minPrice && minPrice > 0 ? spread / minPrice : 0;
		const rating = Number(row.rating ?? 0);
		const reviewCount = Number(row.review_count ?? 0);
		const popularityScore =
			Math.round(
				(offerCount * 22 +
					inStockCount * 10 +
					priceDropPct * 1.4 +
					Math.min(spreadRatio * 30, 15) +
					(rating > 0 ? rating * 4 : 0) +
					(reviewCount > 0 ? Math.log10(reviewCount + 1) * 8 : 0)) *
					10
			) / 10;

		updates.push({
			sql: `UPDATE canonical_products
				  SET min_price_cents = ?,
				      max_price_cents = ?,
				      offer_count = ?,
				      price_spread_cents = ?,
				      lowest_6m_cents = ?,
				      price_drop_pct = ?,
				      last_drop_at = ?,
				      popularity_score = ?,
				      updated_at = ?
				  WHERE id = ?;`,
			args: [
				minPrice,
				maxPrice,
				offerCount,
				spread,
				lowest6m,
				priceDropPct,
				lastDropAt,
				popularityScore,
				nowIso,
				productId
			]
		});
	}

	const BATCH_SIZE = 100;
	for (let i = 0; i < updates.length; i += BATCH_SIZE) {
		await client.batch(updates.slice(i, i + BATCH_SIZE), 'write');
	}

	return updates.length;
}

/**
 * Records one real (`is_synthetic = 0`) daily price snapshot per product across
 * ALL active offers in the database. Prefers in-stock offers for the market
 * minimum, falling back to any priced offer if none are in stock.
 *
 * On conflict for the same `(product_id, country_code, recorded_at)`, retains
 * `MIN(existing, excluded)` so a partial scrape or higher-priced store update
 * can never raise a product's daily price above a still-active cheaper offer.
 */
export async function recordDailyMarketPriceSnapshots(
	countryCode = 'LV',
	dateIso = new Date().toISOString().slice(0, 10)
): Promise<number> {
	await ensureDbInitialized();

	const rows = await client.execute({
		sql: `SELECT
				o.product_id,
				COUNT(*) AS offer_count,
				COALESCE(
					MIN(CASE WHEN o.in_stock = 1 THEN o.price_cents END),
					MIN(o.price_cents)
				) AS min_price_cents,
				CAST(
					ROUND(
						COALESCE(
							AVG(CASE WHEN o.in_stock = 1 THEN o.price_cents END),
							AVG(o.price_cents)
						)
					) AS INTEGER
				) AS avg_price_cents
			  FROM offers o
			  WHERE o.country_code = ? AND o.price_cents > 0
			  GROUP BY o.product_id;`,
		args: [countryCode]
	});

	const statements: Array<{ sql: string; args: (string | number)[] }> = [];
	for (const r of rows.rows) {
		const productId = Number(r.product_id);
		const minCents = Number(r.min_price_cents ?? 0);
		const avgCents = Number(r.avg_price_cents ?? minCents);
		const offerCount = Number(r.offer_count ?? 1);
		if (!productId || minCents <= 0) continue;

		statements.push({
			sql: `INSERT INTO price_history (product_id, country_code, recorded_at, min_price_cents, avg_price_cents, offer_count, is_synthetic)
				  VALUES (?, ?, ?, ?, ?, ?, 0)
				  ON CONFLICT(product_id, country_code, recorded_at) DO UPDATE SET
				    min_price_cents = CASE
				      WHEN price_history.is_synthetic = 1 THEN excluded.min_price_cents
				      ELSE MIN(price_history.min_price_cents, excluded.min_price_cents)
				    END,
				    avg_price_cents = excluded.avg_price_cents,
				    offer_count = MAX(price_history.offer_count, excluded.offer_count),
				    is_synthetic = 0;`,
			args: [productId, countryCode, dateIso, minCents, avgCents, offerCount]
		});
	}

	const BATCH_SIZE = 100;
	for (let i = 0; i < statements.length; i += BATCH_SIZE) {
		await client.batch(statements.slice(i, i + BATCH_SIZE), 'write');
	}

	return statements.length;
}
