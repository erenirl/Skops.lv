import { client, ensureDbInitialized, isTrigramSearchSupported } from './index';
import type { Locale } from '$lib/i18n/locales';
import { t } from '../i18n/index';
import {
	damerauLevenshtein,
	deriveModelFamily,
	foldDiacritics,
	naturalCompare,
	normalizeAttrValue,
	normalizeSearchText
} from '../search/normalize';
import type { AttributeDataType } from './schema';

export type SortOption =
	| 'popular'
	| 'price_asc'
	| 'price_desc'
	| 'drop_desc'
	| 'spread_desc'
	| 'offers_desc';

export type HistoryRange = '1W' | '1M' | '6M' | '1Y';

export interface CountrySummary {
	code: string;
	currency: string;
	vatRate: number;
	defaultLocale: string;
	isActive: boolean;
}

export interface CategorySummary {
	id: number;
	parentId: number | null;
	slug: string;
	icon: string;
	displayOrder: number;
	name: string;
	description: string;
	productCount: number;
}

export type StockStatus = 'in_stock' | 'available' | 'supplier_stock' | 'out_of_stock';

export interface TopOfferPreview {
	id: number;
	storeSlug: string;
	storeName: string;
	priceCents: number;
	shippingCents: number;
	totalPriceCents: number;
	url: string;
	inStock: boolean;
	stockLabel: string;
	stockStatus: StockStatus;
	stockQty: string | null;
	deliveryMinDays: number | null;
	deliveryMaxDays: number | null;
}

export interface SpecBadge {
	key: string;
	label: string;
	value: string;
	unit: string | null;
}

export interface SparklinePoint {
	date: string;
	priceCents: number;
	isSynthetic: boolean;
}

export interface ProductCard {
	id: number;
	slug: string;
	categorySlug: string;
	categoryName: string;
	brandName: string | null;
	brandSlug: string | null;
	mpn: string | null;
	title: string;
	summary: string;
	imageUrl: string | null;
	minPriceCents: number | null;
	maxPriceCents: number | null;
	offerCount: number;
	priceDropPct: number;
	priceSpreadCents: number;
	lowest6mCents: number | null;
	isLowest6m: boolean;
	popularityScore: number;
	rating: number;
	reviewCount: number;
	lastDropAt: string | null;
	updatedAt: string;
	topOffers: TopOfferPreview[];
	keySpecs: SpecBadge[];
	sparkline: SparklinePoint[];
}

export interface HomepageData {
	countries: CountrySummary[];
	categories: CategorySummary[];
	discounts: ProductCard[];
	discountsFallbackToSavings: boolean;
	multiStoreSavings: ProductCard[];
	spreads: ProductCard[];
	lowest6m: ProductCard[];
	popular: ProductCard[];
	stats: {
		productCount: number;
		offerCount: number;
		storeCount: number;
		multiStoreCount: number;
	};
}

export interface CategoryFilterInput {
	minPriceCents?: number;
	maxPriceCents?: number;
	brands?: string[];
	stores?: string[];
	families?: string[];
	attrs?: Record<string, string[]>;
	inStockOnly?: boolean;
	sort?: SortOption;
	page?: number;
	pageSize?: number;
}

export interface ModelFamilyFacet {
	attrKey: string;
	family: string;
	count: number;
}

export interface PriceHistogramBucket {
	minCents: number;
	maxCents: number;
	count: number;
}

export interface BrandFacet {
	slug: string;
	name: string;
	count: number;
}

export interface StoreFacet {
	slug: string;
	name: string;
	count: number;
}

export interface AttributeFacetValue {
	value: string;
	displayValue: string;
	count: number;
}

export interface AttributeFacet {
	key: string;
	label: string;
	unit: string | null;
	dataType: AttributeDataType;
	isQuickChip: boolean;
	values: AttributeFacetValue[];
}

export interface CategoryPageData {
	category: CategorySummary;
	breadcrumbs: Array<{ slug: string; name: string }>;
	subcategories: CategorySummary[];
	products: ProductCard[];
	priceHistogram: PriceHistogramBucket[];
	priceHistogramScale: 'log' | 'linear';
	priceBounds: { minCents: number; maxCents: number };
	priceQuartiles: number[];
	brands: BrandFacet[];
	stores: StoreFacet[];
	attributeFacets: AttributeFacet[];
	modelFamilies: ModelFamilyFacet[];
	quickChips: Array<{ key: string; label: string; value: string; displayValue: string; count: number }>;
	total: number;
	page: number;
	pageSize: number;
	totalPages: number;
	sort: SortOption;
}

export interface OfferDetail {
	id: number;
	storeId: number;
	storeSlug: string;
	storeName: string;
	storeDomain: string;
	storeRating: number;
	storeReviewCount: number;
	deliveryNote: string;
	deliveryMinDays: number | null;
	deliveryMaxDays: number | null;
	externalId: string;
	rawTitle: string;
	url: string;
	priceCents: number;
	shippingCents: number;
	totalPriceCents: number;
	currency: string;
	inStock: boolean;
	stockLabel: string;
	stockStatus: StockStatus;
	stockQty: string | null;
	condition: string;
	dataSource: string;
	lastScrapedAt: string;
}

export interface PriceHistoryPoint {
	recordedAt: string;
	minPriceCents: number;
	avgPriceCents: number;
	offerCount: number;
	isSynthetic: boolean;
}

export interface ProductSpecItem {
	key: string;
	label: string;
	value: string;
	unit: string | null;
	dataType: AttributeDataType;
}

export interface ProductDetailData {
	product: ProductCard & {
		gtinEan: string | null;
		gallery: string[];
	};
	breadcrumbs: Array<{ slug: string; name: string }>;
	specs: ProductSpecItem[];
	offers: OfferDetail[];
	history: {
		range: HistoryRange;
		points: PriceHistoryPoint[];
		minCents: number | null;
		maxCents: number | null;
		avgCents: number | null;
		liveCount: number;
		syntheticCount: number;
		trackedSince: string | null;
	};
	related: ProductCard[];
}

export interface FavoriteItem {
	favoriteId: number;
	productId: number;
	createdAt: string;
	product: ProductCard;
}

export interface PriceAlertItem {
	id: number;
	productId: number;
	targetPriceCents: number;
	email: string | null;
	createdAt: string;
	isActive: boolean;
	isReached: boolean;
	diffCents: number;
	product: ProductCard;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------
function formatAttrValue(
	valueText: string | null,
	valueNumber: number | null,
	valueBool: number | null,
	unit: string | null
): { raw: string; display: string } | null {
	if (valueNumber !== null && valueNumber !== undefined) {
		const numStr = Number.isInteger(valueNumber) ? String(valueNumber) : String(Math.round(valueNumber * 100) / 100);
		return { raw: numStr, display: unit ? `${numStr}${unit === '"' ? '"' : ` ${unit}`}` : numStr };
	}
	if (valueText !== null && valueText !== undefined && valueText.trim() !== '') {
		return { raw: valueText, display: unit ? `${valueText} ${unit}` : valueText };
	}
	if (valueBool !== null && valueBool !== undefined) {
		const b = Number(valueBool) === 1;
		return { raw: b ? 'true' : 'false', display: b ? 'Yes' : 'No' };
	}
	return null;
}

function parseGallery(galleryJson: unknown, fallback: string | null): string[] {
	try {
		const parsed = JSON.parse(String(galleryJson ?? '[]'));
		if (Array.isArray(parsed)) {
			const clean = parsed.filter((x): x is string => typeof x === 'string' && x.length > 0);
			if (clean.length > 0) return clean;
		}
	} catch {
		// ignore malformed json
	}
	return fallback ? [fallback] : [];
}

function rangeToDays(range: HistoryRange): number {
	switch (range) {
		case '1W':
			return 7;
		case '1M':
			return 31;
		case '6M':
			return 183;
		case '1Y':
			return 366;
		default:
			return 183;
	}
}

async function hydrateProductCards(
	productRows: Array<Record<string, unknown>>,
	locale: Locale,
	country: string,
	includeSparkline = true,
	topOfferLimit = 3
): Promise<ProductCard[]> {
	if (productRows.length === 0) return [];
	const ids = productRows.map((r) => Number(r.id));
	const placeholders = ids.map(() => '?').join(',');

	// Top offers per product
	const offersRes = await client.execute({
		sql: `SELECT
				o.id,
				o.product_id,
				s.slug AS store_slug,
				s.name AS store_name,
				o.price_cents,
				o.shipping_cents,
				o.total_price_cents,
				o.url,
				o.in_stock,
				o.stock_label,
				o.stock_status,
				o.stock_qty,
				s.delivery_min_days,
				s.delivery_max_days
			  FROM offers o
			  INNER JOIN stores s ON s.id = o.store_id
			  WHERE o.product_id IN (${placeholders}) AND o.country_code = ?
			  ORDER BY o.in_stock DESC, o.price_cents ASC;`,
		args: [...ids, country]
	});

	const offersByProduct = new Map<number, TopOfferPreview[]>();
	for (const r of offersRes.rows) {
		const pid = Number(r.product_id);
		const arr = offersByProduct.get(pid) ?? [];
		if (arr.length < topOfferLimit) {
			arr.push({
				id: Number(r.id),
				storeSlug: String(r.store_slug),
				storeName: String(r.store_name),
				priceCents: Number(r.price_cents),
				shippingCents: Number(r.shipping_cents),
				totalPriceCents: Number(r.total_price_cents),
				url: String(r.url),
				inStock: Number(r.in_stock) === 1,
				stockLabel: String(r.stock_label ?? ''),
				stockStatus: String(r.stock_status ?? (Number(r.in_stock) === 1 ? 'in_stock' : 'out_of_stock')) as StockStatus,
				stockQty: r.stock_qty !== null && r.stock_qty !== undefined ? String(r.stock_qty) : null,
				deliveryMinDays:
					r.delivery_min_days !== null && r.delivery_min_days !== undefined
						? Number(r.delivery_min_days)
						: null,
				deliveryMaxDays:
					r.delivery_max_days !== null && r.delivery_max_days !== undefined
						? Number(r.delivery_max_days)
						: null
			});
			offersByProduct.set(pid, arr);
		}
	}

	// Key spec badges
	const specsRes = await client.execute({
		sql: `SELECT
				pav.product_id,
				ad.key,
				COALESCE(at_loc.label, at_en.label, ad.key) AS label,
				COALESCE(at_loc.unit_label, at_en.unit_label, ad.unit) AS unit,
				pav.value_text,
				pav.value_number,
				pav.value_bool
			  FROM product_attribute_values pav
			  INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id
			  LEFT JOIN attribute_translations at_loc ON at_loc.attribute_id = ad.id AND at_loc.locale = ?
			  LEFT JOIN attribute_translations at_en ON at_en.attribute_id = ad.id AND at_en.locale = 'en'
			  WHERE pav.product_id IN (${placeholders})
			  ORDER BY ad.display_order ASC;`,
		args: [locale, ...ids]
	});

	const specsByProduct = new Map<number, SpecBadge[]>();
	for (const r of specsRes.rows) {
		const pid = Number(r.product_id);
		const arr = specsByProduct.get(pid) ?? [];
		if (arr.length < 4) {
			const unit = r.unit !== null && r.unit !== undefined ? String(r.unit) : null;
			const formatted = formatAttrValue(
				r.value_text !== null ? String(r.value_text) : null,
				r.value_number !== null && r.value_number !== undefined ? Number(r.value_number) : null,
				r.value_bool !== null && r.value_bool !== undefined ? Number(r.value_bool) : null,
				unit
			);
			if (formatted) {
				arr.push({
					key: String(r.key),
					label: String(r.label),
					value: formatted.display,
					unit
				});
				specsByProduct.set(pid, arr);
			}
		}
	}

	// Optional sparkline (strictly real observations, `is_synthetic = 0`)
	const sparkByProduct = new Map<number, SparklinePoint[]>();
	if (includeSparkline) {
		const cutoff90d = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10);
		const histRes = await client.execute({
			sql: `SELECT product_id, recorded_at, min_price_cents, is_synthetic
				  FROM price_history
				  WHERE product_id IN (${placeholders}) AND country_code = ? AND is_synthetic = 0 AND recorded_at >= ?
				  ORDER BY recorded_at ASC;`,
			args: [...ids, country, cutoff90d]
		});
		const rawMap = new Map<number, SparklinePoint[]>();
		for (const r of histRes.rows) {
			const pid = Number(r.product_id);
			const arr = rawMap.get(pid) ?? [];
			arr.push({
				date: String(r.recorded_at),
				priceCents: Number(r.min_price_cents),
				isSynthetic: Number(r.is_synthetic) === 1
			});
			rawMap.set(pid, arr);
		}
		for (const [pid, pts] of rawMap.entries()) {
			if (pts.length <= 16) {
				sparkByProduct.set(pid, pts);
			} else {
				const step = (pts.length - 1) / 15;
				const sampled: SparklinePoint[] = [];
				for (let i = 0; i < 16; i++) {
					sampled.push(pts[Math.round(i * step)]);
				}
				sparkByProduct.set(pid, sampled);
			}
		}
	}

	return productRows.map((r) => {
		const pid = Number(r.id);
		const minP = r.min_price_cents !== null && r.min_price_cents !== undefined ? Number(r.min_price_cents) : null;
		const low6m = r.lowest_6m_cents !== null && r.lowest_6m_cents !== undefined ? Number(r.lowest_6m_cents) : null;
		return {
			id: pid,
			slug: String(r.slug),
			categorySlug: String(r.category_slug),
			categoryName: String(r.category_name),
			brandName: r.brand_name !== null && r.brand_name !== undefined ? String(r.brand_name) : null,
			brandSlug: r.brand_slug !== null && r.brand_slug !== undefined ? String(r.brand_slug) : null,
			mpn: r.mpn !== null && r.mpn !== undefined ? String(r.mpn) : null,
			title: String(r.title),
			summary: String(r.summary ?? ''),
			imageUrl: r.image_url !== null && r.image_url !== undefined ? String(r.image_url) : null,
			minPriceCents: minP,
			maxPriceCents: r.max_price_cents !== null && r.max_price_cents !== undefined ? Number(r.max_price_cents) : null,
			offerCount: Number(r.offer_count ?? 0),
			priceDropPct: Number(r.price_drop_pct ?? 0),
			priceSpreadCents: Number(r.price_spread_cents ?? 0),
			lowest6mCents: low6m,
			isLowest6m: minP !== null && low6m !== null && minP <= low6m,
			popularityScore: Number(r.popularity_score ?? 0),
			rating: Number(r.rating ?? 0),
			reviewCount: Number(r.review_count ?? 0),
			lastDropAt: r.last_drop_at !== null && r.last_drop_at !== undefined ? String(r.last_drop_at) : null,
			updatedAt: String(r.updated_at ?? ''),
			topOffers: offersByProduct.get(pid) ?? [],
			keySpecs: specsByProduct.get(pid) ?? [],
			sparkline: sparkByProduct.get(pid) ?? []
		};
	});
}

function baseProductSelectSql(): string {
	return `
		SELECT
			p.id,
			p.slug,
			p.gtin_ean,
			p.mpn,
			p.gallery_json,
			COALESCE(pt_loc.title, pt_lv.title, p.canonical_name) AS title,
			COALESCE(pt_loc.summary, pt_lv.summary, '') AS summary,
			p.image_url,
			p.min_price_cents,
			p.max_price_cents,
			p.offer_count,
			p.price_drop_pct,
			p.price_spread_cents,
			p.lowest_6m_cents,
			p.popularity_score,
			p.rating,
			p.review_count,
			p.last_drop_at,
			p.updated_at,
			c.slug AS category_slug,
			COALESCE(ct_loc.name, ct_en.name, c.slug) AS category_name,
			b.name AS brand_name,
			b.slug AS brand_slug
		FROM canonical_products p
		INNER JOIN categories c ON c.id = p.category_id
		LEFT JOIN category_translations ct_loc ON ct_loc.category_id = c.id AND ct_loc.locale = ?
		LEFT JOIN category_translations ct_en ON ct_en.category_id = c.id AND ct_en.locale = 'en'
		LEFT JOIN product_translations pt_loc ON pt_loc.product_id = p.id AND pt_loc.locale = ?
		LEFT JOIN product_translations pt_lv ON pt_lv.product_id = p.id AND pt_lv.locale = 'lv'
		LEFT JOIN brands b ON b.id = p.brand_id
	`;
}

// ---------------------------------------------------------------------------
// Public Query API
// ---------------------------------------------------------------------------
export async function getCountries(): Promise<CountrySummary[]> {
	await ensureDbInitialized();
	const res = await client.execute(
		`SELECT code, currency, vat_rate, default_locale, is_active FROM countries ORDER BY is_active DESC, code ASC;`
	);
	return res.rows.map((r) => ({
		code: String(r.code),
		currency: String(r.currency),
		vatRate: Number(r.vat_rate),
		defaultLocale: String(r.default_locale),
		isActive: Number(r.is_active) === 1
	}));
}

export async function getCategories(locale: Locale): Promise<CategorySummary[]> {
	await ensureDbInitialized();
	const res = await client.execute({
		sql: `SELECT
				c.id,
				c.parent_id,
				c.slug,
				c.icon,
				c.display_order,
				COALESCE(ct_loc.name, ct_en.name, c.slug) AS name,
				COALESCE(ct_loc.description, ct_en.description, '') AS description,
				COUNT(DISTINCT CASE WHEN p.offer_count > 0 THEN p.id ELSE NULL END) AS product_count
			  FROM categories c
			  LEFT JOIN category_translations ct_loc ON ct_loc.category_id = c.id AND ct_loc.locale = ?
			  LEFT JOIN category_translations ct_en ON ct_en.category_id = c.id AND ct_en.locale = 'en'
			  LEFT JOIN canonical_products p ON p.category_id = c.id
			  GROUP BY c.id
			  ORDER BY c.display_order ASC, c.id ASC;`,
		args: [locale]
	});

	return res.rows.map((r) => ({
		id: Number(r.id),
		parentId: r.parent_id !== null && r.parent_id !== undefined ? Number(r.parent_id) : null,
		slug: String(r.slug),
		icon: String(r.icon),
		displayOrder: Number(r.display_order),
		name: String(r.name),
		description: String(r.description),
		productCount: Number(r.product_count ?? 0)
	}));
}

export async function getHomepageData(locale: Locale, country = 'LV'): Promise<HomepageData> {
	await ensureDbInitialized();

	const [countries, categories, statsRes] = await Promise.all([
		getCountries(),
		getCategories(locale),
		client.execute({
			sql: `SELECT
					(SELECT COUNT(*) FROM canonical_products WHERE offer_count > 0) AS product_count,
					(SELECT COUNT(*) FROM offers WHERE country_code = ?) AS offer_count,
					(SELECT COUNT(DISTINCT store_id) FROM offers WHERE country_code = ?) AS store_count,
					(SELECT COUNT(*) FROM canonical_products WHERE offer_count >= 2) AS multi_store_count;`,
			args: [country, country]
		})
	]);

	const base = baseProductSelectSql();

	const [discountsRes, multiStoreSavingsRes, spreadsRes, lowest6mRes, popularRes] = await Promise.all([
		client.execute({
			sql: `${base}
				  WHERE p.offer_count > 0
				    AND p.price_drop_pct > 0
				    AND (
						SELECT COUNT(*) FROM price_history ph
						WHERE ph.product_id = p.id AND ph.country_code = ? AND ph.is_synthetic = 0
				    ) >= 2
				  ORDER BY p.price_drop_pct DESC, p.popularity_score DESC
				  LIMIT 8;`,
			args: [locale, locale, country]
		}),
		client.execute({
			sql: `${base}
				  WHERE p.offer_count >= 2 AND p.price_spread_cents > 0 AND p.max_price_cents > 0
				  ORDER BY p.price_spread_cents DESC, (p.price_spread_cents * 1.0 / p.max_price_cents) DESC
				  LIMIT 12;`,
			args: [locale, locale]
		}),
		client.execute({
			sql: `${base}
				  WHERE p.offer_count >= 2 AND p.price_spread_cents > 0
				  ORDER BY p.price_spread_cents DESC, p.offer_count DESC
				  LIMIT 8;`,
			args: [locale, locale]
		}),
		client.execute({
			sql: `${base}
				  WHERE p.offer_count > 0 AND p.min_price_cents IS NOT NULL AND p.lowest_6m_cents IS NOT NULL
				    AND p.min_price_cents <= p.lowest_6m_cents
				    AND (
						SELECT COUNT(*) FROM price_history ph
						WHERE ph.product_id = p.id AND ph.country_code = ? AND ph.is_synthetic = 0
				    ) >= 2
				  ORDER BY p.price_drop_pct DESC, p.offer_count DESC, p.popularity_score DESC
				  LIMIT 8;`,
			args: [locale, locale, country]
		}),
		client.execute({
			sql: `${base}
				  WHERE p.offer_count > 0
				  ORDER BY p.popularity_score DESC, p.offer_count DESC
				  LIMIT 8;`,
			args: [locale, locale]
		})
	]);

	const [discounts, multiStoreSavings, spreads, lowest6m, popular] = await Promise.all([
		hydrateProductCards(discountsRes.rows as Array<Record<string, unknown>>, locale, country, true, 3),
		hydrateProductCards(multiStoreSavingsRes.rows as Array<Record<string, unknown>>, locale, country, true, 3),
		hydrateProductCards(spreadsRes.rows as Array<Record<string, unknown>>, locale, country, true, 3),
		hydrateProductCards(lowest6mRes.rows as Array<Record<string, unknown>>, locale, country, true, 3),
		hydrateProductCards(popularRes.rows as Array<Record<string, unknown>>, locale, country, true, 3)
	]);

	const discountsFallbackToSavings = discounts.length < 4;

	const sr = statsRes.rows[0];
	return {
		countries,
		categories,
		discounts,
		discountsFallbackToSavings,
		multiStoreSavings,
		spreads,
		lowest6m,
		popular,
		stats: {
			productCount: Number(sr?.product_count ?? 0),
			offerCount: Number(sr?.offer_count ?? 0),
			storeCount: Number(sr?.store_count ?? 0),
			multiStoreCount: Number(sr?.multi_store_count ?? 0)
		}
	};
}

export async function getCategoryPageData(
	slug: string,
	locale: Locale,
	country = 'LV',
	filters: CategoryFilterInput = {}
): Promise<CategoryPageData | null> {
	await ensureDbInitialized();
	const allCategories = await getCategories(locale);
	const category = allCategories.find((c) => c.slug === slug);
	if (!category) return null;

	const subcategories = allCategories.filter((c) => c.parentId === category.id);
	const targetCatIds =
		subcategories.length > 0 ? [category.id, ...subcategories.map((s) => s.id)] : [category.id];
	const catPlaceholders = targetCatIds.map(() => '?').join(',');

	// Breadcrumbs
	const breadcrumbs: Array<{ slug: string; name: string }> = [];
	if (category.parentId !== null) {
		const parent = allCategories.find((c) => c.id === category.parentId);
		if (parent) breadcrumbs.push({ slug: parent.slug, name: parent.name });
	}
	breadcrumbs.push({ slug: category.slug, name: category.name });

	// Price bounds & histogram (always computed across whole category)
	const priceRowsRes = await client.execute({
		sql: `SELECT min_price_cents FROM canonical_products
			  WHERE category_id IN (${catPlaceholders}) AND offer_count > 0 AND min_price_cents IS NOT NULL
			  ORDER BY min_price_cents ASC;`,
		args: [...targetCatIds]
	});

	const allPrices = priceRowsRes.rows.map((r) => Number(r.min_price_cents));
	const boundMin = allPrices.length > 0 ? allPrices[0] : 0;
	const boundMax = allPrices.length > 0 ? allPrices[allPrices.length - 1] : 0;

	// Smart quartile presets [q25, q50, q75] rounded to clean EUR ints
	const pickQuartileEur = (q: number): number => {
		if (allPrices.length === 0) return 0;
		const idx = Math.min(allPrices.length - 1, Math.max(0, Math.floor((allPrices.length - 1) * q)));
		const eur = allPrices[idx] / 100;
		if (eur >= 1000) return Math.round(eur / 50) * 50;
		if (eur >= 200) return Math.round(eur / 10) * 10;
		if (eur >= 50) return Math.round(eur / 5) * 5;
		return Math.max(1, Math.round(eur));
	};
	const priceQuartiles: number[] =
		allPrices.length >= 4
			? [pickQuartileEur(0.25), pickQuartileEur(0.5), pickQuartileEur(0.75)]
			: [];

	// 18-bar histogram with log1p scaling when range is wide (outliers won't flatten chart)
	const bucketCount = 18;
	const priceHistogramScale: 'log' | 'linear' =
		allPrices.length > 0 && boundMax > boundMin && boundMax > Math.max(boundMin, 1) * 3
			? 'log'
			: 'linear';
	const priceHistogram: PriceHistogramBucket[] = [];
	if (allPrices.length > 0 && boundMax > boundMin) {
		const useLog = priceHistogramScale === 'log';
		const edges: number[] = [];
		if (useLog) {
			const logMin = Math.log1p(boundMin);
			const logMax = Math.log1p(boundMax);
			const logStep = (logMax - logMin) / bucketCount;
			for (let i = 0; i <= bucketCount; i++) {
				edges.push(i === 0 ? boundMin : i === bucketCount ? boundMax : Math.round(Math.expm1(logMin + i * logStep)));
			}
		} else {
			const step = (boundMax - boundMin) / bucketCount;
			for (let i = 0; i <= bucketCount; i++) {
				edges.push(i === 0 ? boundMin : i === bucketCount ? boundMax : Math.round(boundMin + i * step));
			}
		}
		// Ensure strictly non-decreasing bounds with monotonic floor
		for (let i = 1; i < edges.length; i++) {
			if (edges[i] < edges[i - 1]) edges[i] = edges[i - 1];
		}

		for (let i = 0; i < bucketCount; i++) {
			const bMin = edges[i];
			const bMax = i === bucketCount - 1 ? boundMax + 1 : Math.max(edges[i + 1], bMin + 1);
			const count = allPrices.filter((p) => p >= bMin && p < bMax).length;
			priceHistogram.push({
				minCents: bMin,
				maxCents: Math.min(edges[i + 1], boundMax),
				count
			});
		}
	} else if (allPrices.length > 0) {
		for (let i = 0; i < bucketCount; i++) {
			priceHistogram.push({
				minCents: boundMin,
				maxCents: boundMax,
				count: i === Math.floor(bucketCount / 2) ? allPrices.length : 0
			});
		}
	}

	// Load dynamic attribute definitions once for this category
	const attrDefsRes = await client.execute({
		sql: `SELECT
				ad.id,
				ad.key,
				ad.data_type,
				ad.is_quick_chip,
				COALESCE(at_loc.label, at_en.label, ad.key) AS label,
				COALESCE(at_loc.unit_label, at_en.unit_label, ad.unit) AS unit
			  FROM category_attributes ca
			  INNER JOIN attribute_definitions ad ON ad.id = ca.attribute_id
			  LEFT JOIN attribute_translations at_loc ON at_loc.attribute_id = ad.id AND at_loc.locale = ?
			  LEFT JOIN attribute_translations at_en ON at_en.attribute_id = ad.id AND at_en.locale = 'en'
			  WHERE ca.category_id IN (${catPlaceholders}) AND ad.is_filterable = 1
			  GROUP BY ad.id
			  ORDER BY MIN(ca.display_order) ASC, ad.display_order ASC;`,
		args: [locale, ...targetCatIds]
	});

	const attrMetaByKey = new Map<
		string,
		{ id: number; key: string; label: string; unit: string | null; dataType: AttributeDataType; isQuickChip: boolean }
	>();
	for (const ad of attrDefsRes.rows) {
		const key = String(ad.key);
		attrMetaByKey.set(key, {
			id: Number(ad.id),
			key,
			label: String(ad.label),
			unit: ad.unit !== null && ad.unit !== undefined ? String(ad.unit) : null,
			dataType: String(ad.data_type) as AttributeDataType,
			isQuickChip: Number(ad.is_quick_chip) === 1
		});
	}

	// Build raw-text lookup maps for canonical attribute value matching & auto-derived model families
	const rawByNormByKey = new Map<string, Map<string, Set<string>>>();
	const familyRawValues = new Map<string, { attrKey: string; family: string; rawTexts: Set<string> }>();
	const attrIdList = Array.from(attrMetaByKey.values()).map((a) => a.id);

	if (attrIdList.length > 0) {
		const attrPlaceholders = attrIdList.map(() => '?').join(',');
		const allCatTextVals = await client.execute({
			sql: `SELECT DISTINCT ad.key, ad.data_type, pav.value_text
				  FROM product_attribute_values pav
				  INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id
				  INNER JOIN canonical_products p ON p.id = pav.product_id
				  WHERE pav.attribute_id IN (${attrPlaceholders})
				    AND p.category_id IN (${catPlaceholders})
				    AND p.offer_count > 0
				    AND pav.value_text IS NOT NULL;`,
			args: [...attrIdList, ...targetCatIds]
		});

		for (const vr of allCatTextVals.rows) {
			const key = String(vr.key);
			const dataType = String(vr.data_type);
			const rawText = String(vr.value_text);
			const norm = normalizeAttrValue(key, dataType, rawText);
			if (!norm) continue;

			const byNorm = rawByNormByKey.get(key) ?? new Map<string, Set<string>>();
			const rawSet = byNorm.get(norm.valueNorm) ?? new Set<string>();
			rawSet.add(rawText);
			byNorm.set(norm.valueNorm, rawSet);
			rawByNormByKey.set(key, byNorm);

			// Derive parent model families for model/chipset/enum attributes
			if (dataType === 'enum' || dataType === 'text') {
				const fam = deriveModelFamily(norm.displayValue);
				if (fam) {
					const famKey = `${key}:${fam}`;
					const entry = familyRawValues.get(famKey) ?? {
						attrKey: key,
						family: fam,
						rawTexts: new Set<string>()
					};
					entry.rawTexts.add(rawText);
					familyRawValues.set(famKey, entry);
				}
			}
		}
	}

	// Disjunctive filter builder: excludes the specified facet group when computing its own counts
	const buildFilterWhere = (exclude?: {
		kind: 'stores' | 'brands' | 'attr' | 'family';
		attrKey?: string;
	}): { whereSql: string; whereArgs: (string | number)[] } => {
		const clauses: string[] = [`p.category_id IN (${catPlaceholders})`, `p.offer_count > 0`];
		const args: (string | number)[] = [...targetCatIds];

		if (filters.minPriceCents !== undefined && Number.isFinite(filters.minPriceCents)) {
			clauses.push(`p.min_price_cents >= ?`);
			args.push(filters.minPriceCents);
		}
		if (filters.maxPriceCents !== undefined && Number.isFinite(filters.maxPriceCents)) {
			clauses.push(`p.min_price_cents <= ?`);
			args.push(filters.maxPriceCents);
		}
		if (exclude?.kind !== 'brands' && filters.brands && filters.brands.length > 0) {
			const cleanBrands = filters.brands.map((v) => v.trim()).filter(Boolean);
			if (cleanBrands.length > 0) {
				const bp = cleanBrands.map(() => '?').join(',');
				clauses.push(`b.slug IN (${bp})`);
				args.push(...cleanBrands);
			}
		}
		if (exclude?.kind !== 'stores' && filters.stores && filters.stores.length > 0) {
			const cleanStores = filters.stores.map((v) => v.trim()).filter(Boolean);
			if (cleanStores.length > 0) {
				const sp = cleanStores.map(() => '?').join(',');
				clauses.push(
					`EXISTS (SELECT 1 FROM offers o INNER JOIN stores s ON s.id = o.store_id WHERE o.product_id = p.id AND o.country_code = ? AND s.slug IN (${sp})${filters.inStockOnly ? ' AND o.in_stock = 1' : ''})`
				);
				args.push(country, ...cleanStores);
			}
		}
		if (filters.inStockOnly) {
			clauses.push(
				`EXISTS (SELECT 1 FROM offers o WHERE o.product_id = p.id AND o.country_code = ? AND o.in_stock = 1)`
			);
			args.push(country);
		}
		if (exclude?.kind !== 'family' && filters.families && filters.families.length > 0) {
			const familyOrClauses: string[] = [];
			const familyOrArgs: (string | number)[] = [];
			for (const famInput of filters.families) {
				const target = famInput.trim();
				if (!target) continue;
				const targetLower = target.toLowerCase();
				for (const entry of familyRawValues.values()) {
					if (
						entry.family.toLowerCase() === targetLower ||
						`${entry.attrKey}:${entry.family}`.toLowerCase() === targetLower
					) {
						const raws = Array.from(entry.rawTexts);
						if (raws.length === 0) continue;
						const rp = raws.map(() => '?').join(',');
						familyOrClauses.push(
							`(ad.key = ? AND pav.value_text IN (${rp}))`
						);
						familyOrArgs.push(entry.attrKey, ...raws);
					}
				}
			}
			if (familyOrClauses.length > 0) {
				clauses.push(`EXISTS (
					SELECT 1 FROM product_attribute_values pav
					INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id
					WHERE pav.product_id = p.id AND (${familyOrClauses.join(' OR ')})
				)`);
				args.push(...familyOrArgs);
			} else {
				// Unknown family filter yields 0 results safely
				clauses.push(`1 = 0`);
			}
		}
		if (filters.attrs) {
			for (const [attrKey, selectedVals] of Object.entries(filters.attrs)) {
				if (exclude?.kind === 'attr' && exclude.attrKey === attrKey) continue;
				const cleanVals = selectedVals.map((v) => v.trim()).filter(Boolean);
				if (cleanVals.length === 0) continue;
				const meta = attrMetaByKey.get(attrKey);
				const dataType = meta?.dataType ?? 'text';
				const byNorm = rawByNormByKey.get(attrKey);

				const expandedTexts = new Set<string>();
				const numericVals: number[] = [];
				let allNumeric = true;

				for (const cv of cleanVals) {
					expandedTexts.add(cv);
					const norm = normalizeAttrValue(attrKey, dataType, cv);
					if (norm && byNorm?.has(norm.valueNorm)) {
						for (const raw of byNorm.get(norm.valueNorm)!) expandedTexts.add(raw);
					}
					const asNum = Number(cv.replace(',', '.'));
					if (Number.isFinite(asNum)) numericVals.push(asNum);
					else allNumeric = false;
				}

				const textList = Array.from(expandedTexts);
				const vp = textList.map(() => '?').join(',');

				if (dataType === 'boolean') {
					const boolVals = cleanVals.map((v) => (v === 'true' || v === '1' ? 1 : 0));
					const bp = boolVals.map(() => '?').join(',');
					clauses.push(`EXISTS (
						SELECT 1 FROM product_attribute_values pav
						INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id
						WHERE pav.product_id = p.id AND ad.key = ? AND pav.value_bool IN (${bp})
					)`);
					args.push(attrKey, ...boolVals);
				} else if (allNumeric && numericVals.length > 0) {
					const np = numericVals.map(() => '?').join(',');
					clauses.push(`EXISTS (
						SELECT 1 FROM product_attribute_values pav
						INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id
						WHERE pav.product_id = p.id
						  AND ad.key = ?
						  AND (pav.value_number IN (${np}) OR pav.value_text IN (${vp}))
					)`);
					args.push(attrKey, ...numericVals, ...textList);
				} else {
					clauses.push(`EXISTS (
						SELECT 1 FROM product_attribute_values pav
						INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id
						WHERE pav.product_id = p.id
						  AND ad.key = ?
						  AND pav.value_text IN (${vp})
					)`);
					args.push(attrKey, ...textList);
				}
			}
		}

		return { whereSql: clauses.join(' AND '), whereArgs: args };
	};

	// Disjunctive seller / store facet counts merged onto full category baseline (never hides 0-count options)
	const baselineStoresRes = await client.execute({
		sql: `SELECT s.slug, s.name
			  FROM canonical_products p
			  INNER JOIN offers o ON o.product_id = p.id AND o.country_code = ?
			  INNER JOIN stores s ON s.id = o.store_id
			  WHERE p.category_id IN (${catPlaceholders}) AND p.offer_count > 0
			  GROUP BY s.id
			  ORDER BY s.name ASC;`,
		args: [country, ...targetCatIds]
	});
	const storesFilter = buildFilterWhere({ kind: 'stores' });
	const storeRes = await client.execute({
		sql: `SELECT s.slug, s.name, COUNT(DISTINCT p.id) AS cnt
			  FROM canonical_products p
			  LEFT JOIN brands b ON b.id = p.brand_id
			  INNER JOIN offers o ON o.product_id = p.id AND o.country_code = ?${filters.inStockOnly ? ' AND o.in_stock = 1' : ''}
			  INNER JOIN stores s ON s.id = o.store_id
			  WHERE ${storesFilter.whereSql}
			  GROUP BY s.id;`,
		args: [country, ...storesFilter.whereArgs]
	});
	const storeCountMap = new Map<string, number>();
	for (const r of storeRes.rows) {
		storeCountMap.set(String(r.slug), Number(r.cnt));
	}
	const stores: StoreFacet[] = baselineStoresRes.rows
		.map((r) => {
			const slugVal = String(r.slug);
			return {
				slug: slugVal,
				name: String(r.name),
				count: storeCountMap.get(slugVal) ?? 0
			};
		})
		.sort((a, b) => b.count - a.count || naturalCompare(a.name, b.name));

	// Disjunctive brand facet counts merged onto full category baseline (never hides 0-count options)
	const baselineBrandsRes = await client.execute({
		sql: `SELECT b.slug, b.name
			  FROM canonical_products p
			  INNER JOIN brands b ON b.id = p.brand_id
			  WHERE p.category_id IN (${catPlaceholders}) AND p.offer_count > 0
			  GROUP BY b.id
			  ORDER BY b.name ASC;`,
		args: [...targetCatIds]
	});
	const brandsFilter = buildFilterWhere({ kind: 'brands' });
	const brandRes = await client.execute({
		sql: `SELECT b.slug, b.name, COUNT(*) AS cnt
			  FROM canonical_products p
			  INNER JOIN brands b ON b.id = p.brand_id
			  WHERE ${brandsFilter.whereSql}
			  GROUP BY b.id;`,
		args: brandsFilter.whereArgs
	});
	const brandCountMap = new Map<string, number>();
	for (const r of brandRes.rows) {
		brandCountMap.set(String(r.slug), Number(r.cnt));
	}
	const brands: BrandFacet[] = baselineBrandsRes.rows
		.map((r) => {
			const slugVal = String(r.slug);
			return {
				slug: slugVal,
				name: String(r.name),
				count: brandCountMap.get(slugVal) ?? 0
			};
		})
		.sort((a, b) => b.count - a.count || naturalCompare(a.name, b.name));

	// Dynamic attribute facets with canonical valueNorm grouping merged onto full category baseline (LIMIT 250)
	const attributeFacets: AttributeFacet[] = [];
	const quickChips: Array<{ key: string; label: string; value: string; displayValue: string; count: number }> = [];

	const groupAttrRows = (
		meta: { key: string; unit: string | null; dataType: AttributeDataType },
		rows: Array<Record<string, unknown>>
	) => {
		const grouped = new Map<
			string,
			{ value: string; displayValue: string; productIds: Set<number> }
		>();
		for (const vr of rows) {
			const pid = Number(vr.product_id);
			const rawVal =
				vr.value_number !== null && vr.value_number !== undefined
					? Number(vr.value_number)
					: vr.value_text !== null && vr.value_text !== undefined
						? String(vr.value_text)
						: vr.value_bool !== null && vr.value_bool !== undefined
							? Number(vr.value_bool) === 1
							: null;

			const norm = normalizeAttrValue(meta.key, meta.dataType, rawVal);
			if (!norm) continue;

			let displayWithUnit: string;
			let filterValue: string;
			if (meta.dataType === 'boolean') {
				filterValue = norm.valueNorm;
				displayWithUnit = norm.valueNorm === 'true' ? t(locale, 'common.yes') : t(locale, 'common.no');
			} else if (meta.dataType === 'number') {
				filterValue = norm.valueNorm;
				displayWithUnit = meta.unit
					? `${norm.displayValue}${meta.unit === '"' ? '"' : ` ${meta.unit}`}`
					: norm.displayValue;
			} else {
				filterValue = norm.displayValue;
				displayWithUnit = meta.unit ? `${norm.displayValue} ${meta.unit}` : norm.displayValue;
			}

			const existing = grouped.get(norm.valueNorm);
			if (existing) {
				existing.productIds.add(pid);
			} else {
				grouped.set(norm.valueNorm, {
					value: filterValue,
					displayValue: displayWithUnit,
					productIds: new Set([pid])
				});
			}
		}
		return grouped;
	};

	for (const meta of attrMetaByKey.values()) {
		const baseValsRes = await client.execute({
			sql: `SELECT pav.product_id, pav.value_text, pav.value_number, pav.value_bool
				  FROM product_attribute_values pav
				  INNER JOIN canonical_products p ON p.id = pav.product_id
				  WHERE pav.attribute_id = ?
				    AND p.category_id IN (${catPlaceholders})
				    AND p.offer_count > 0;`,
			args: [meta.id, ...targetCatIds]
		});
		const baselineGrouped = groupAttrRows(meta, baseValsRes.rows as Array<Record<string, unknown>>);
		if (baselineGrouped.size === 0) continue;

		const attrFilter = buildFilterWhere({ kind: 'attr', attrKey: meta.key });
		const filtValsRes = await client.execute({
			sql: `SELECT pav.product_id, pav.value_text, pav.value_number, pav.value_bool
				  FROM product_attribute_values pav
				  INNER JOIN canonical_products p ON p.id = pav.product_id
				  LEFT JOIN brands b ON b.id = p.brand_id
				  WHERE pav.attribute_id = ?
				    AND ${attrFilter.whereSql};`,
			args: [meta.id, ...attrFilter.whereArgs]
		});
		const filteredGrouped = groupAttrRows(meta, filtValsRes.rows as Array<Record<string, unknown>>);

		const values: AttributeFacetValue[] = Array.from(baselineGrouped.entries())
			.map(([normKey, g]) => ({
				value: g.value,
				displayValue: g.displayValue,
				count: filteredGrouped.get(normKey)?.productIds.size ?? 0
			}))
			.sort((a, b) => b.count - a.count || naturalCompare(a.displayValue, b.displayValue))
			.slice(0, 250);

		if (values.length > 0) {
			attributeFacets.push({
				key: meta.key,
				label: meta.label,
				unit: meta.unit,
				dataType: meta.dataType,
				isQuickChip: meta.isQuickChip,
				values
			});
			if (meta.isQuickChip) {
				for (const v of values.slice(0, 3)) {
					if (quickChips.length < 10) {
						quickChips.push({
							key: meta.key,
							label: meta.label,
							value: v.value,
							displayValue: v.displayValue,
							count: v.count
						});
					}
				}
			}
		}
	}

	// Disjunctive auto-derived model families merged onto baseline (baseline count >= 2, never hides 0-count options)
	const modelFamilies: ModelFamilyFacet[] = [];
	if (familyRawValues.size > 0) {
		const baseFamRows = await client.execute({
			sql: `SELECT pav.product_id, ad.key, ad.data_type, pav.value_text
				  FROM product_attribute_values pav
				  INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id
				  INNER JOIN canonical_products p ON p.id = pav.product_id
				  WHERE p.category_id IN (${catPlaceholders})
				    AND p.offer_count > 0
				    AND ad.data_type IN ('enum', 'text')
				    AND pav.value_text IS NOT NULL;`,
			args: [...targetCatIds]
		});
		const baseFamCounts = new Map<string, { attrKey: string; family: string; productIds: Set<number> }>();
		for (const fr of baseFamRows.rows) {
			const key = String(fr.key);
			const norm = normalizeAttrValue(key, String(fr.data_type), String(fr.value_text));
			if (!norm) continue;
			const fam = deriveModelFamily(norm.displayValue);
			if (!fam) continue;
			const mapKey = `${key}:${fam}`;
			const entry = baseFamCounts.get(mapKey) ?? {
				attrKey: key,
				family: fam,
				productIds: new Set<number>()
			};
			entry.productIds.add(Number(fr.product_id));
			baseFamCounts.set(mapKey, entry);
		}

		const famFilter = buildFilterWhere({ kind: 'family' });
		const famRows = await client.execute({
			sql: `SELECT pav.product_id, ad.key, ad.data_type, pav.value_text
				  FROM product_attribute_values pav
				  INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id
				  INNER JOIN canonical_products p ON p.id = pav.product_id
				  LEFT JOIN brands b ON b.id = p.brand_id
				  WHERE ${famFilter.whereSql}
				    AND ad.data_type IN ('enum', 'text')
				    AND pav.value_text IS NOT NULL;`,
			args: famFilter.whereArgs
		});
		const filtFamCounts = new Map<string, Set<number>>();
		for (const fr of famRows.rows) {
			const key = String(fr.key);
			const norm = normalizeAttrValue(key, String(fr.data_type), String(fr.value_text));
			if (!norm) continue;
			const fam = deriveModelFamily(norm.displayValue);
			if (!fam) continue;
			const mapKey = `${key}:${fam}`;
			const set = filtFamCounts.get(mapKey) ?? new Set<number>();
			set.add(Number(fr.product_id));
			filtFamCounts.set(mapKey, set);
		}

		for (const [mapKey, entry] of baseFamCounts.entries()) {
			if (entry.productIds.size >= 2) {
				modelFamilies.push({
					attrKey: entry.attrKey,
					family: entry.family,
					count: filtFamCounts.get(mapKey)?.size ?? 0
				});
			}
		}
		modelFamilies.sort((a, b) => b.count - a.count || naturalCompare(a.family, b.family));
	}

	// Build filtered product query (all active filters applied)
	const { whereSql, whereArgs } = buildFilterWhere();

	const countRes = await client.execute({
		sql: `SELECT COUNT(*) AS cnt
			  FROM canonical_products p
			  LEFT JOIN brands b ON b.id = p.brand_id
			  WHERE ${whereSql};`,
		args: whereArgs
	});
	const total = Number(countRes.rows[0]?.cnt ?? 0);

	const sort: SortOption = filters.sort ?? 'popular';
	const orderByMap: Record<SortOption, string> = {
		popular: 'p.popularity_score DESC, p.offer_count DESC',
		price_asc: 'p.min_price_cents ASC, p.offer_count DESC',
		price_desc: 'p.min_price_cents DESC, p.offer_count DESC',
		drop_desc: 'p.price_drop_pct DESC, p.popularity_score DESC',
		spread_desc: 'p.price_spread_cents DESC, p.offer_count DESC',
		offers_desc: 'p.offer_count DESC, p.popularity_score DESC'
	};
	const orderBy = orderByMap[sort] ?? orderByMap.popular;

	const pageSize = Math.min(Math.max(filters.pageSize ?? 20, 1), 60);
	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	const page = Math.min(Math.max(filters.page ?? 1, 1), totalPages);
	const offset = (page - 1) * pageSize;

	const productsRes = await client.execute({
		sql: `${baseProductSelectSql()}
			  WHERE ${whereSql}
			  ORDER BY ${orderBy}
			  LIMIT ? OFFSET ?;`,
		args: [locale, locale, ...whereArgs, pageSize, offset]
	});

	const products = await hydrateProductCards(
		productsRes.rows as Array<Record<string, unknown>>,
		locale,
		country,
		true,
		3
	);

	return {
		category,
		breadcrumbs,
		subcategories,
		products,
		priceHistogram,
		priceHistogramScale,
		priceBounds: { minCents: boundMin, maxCents: boundMax },
		priceQuartiles,
		brands,
		stores,
		attributeFacets,
		modelFamilies,
		quickChips,
		total,
		page,
		pageSize,
		totalPages,
		sort
	};
}

export async function getProductDetailData(
	slug: string,
	locale: Locale,
	country = 'LV',
	range: HistoryRange = '6M'
): Promise<ProductDetailData | null> {
	await ensureDbInitialized();
	const productRes = await client.execute({
		sql: `${baseProductSelectSql()} WHERE p.slug = ? LIMIT 1;`,
		args: [locale, locale, slug]
	});

	if (productRes.rows.length === 0) return null;
	const row = productRes.rows[0] as Record<string, unknown>;
	const productId = Number(row.id);

	const [card] = await hydrateProductCards([row], locale, country, true, 3);
	const allCategories = await getCategories(locale);
	const category = allCategories.find((c) => c.slug === card.categorySlug);
	const breadcrumbs: Array<{ slug: string; name: string }> = [];
	if (category?.parentId) {
		const parent = allCategories.find((c) => c.id === category.parentId);
		if (parent) breadcrumbs.push({ slug: parent.slug, name: parent.name });
	}
	if (category) breadcrumbs.push({ slug: category.slug, name: category.name });

	// Full localized specs
	const specsRes = await client.execute({
		sql: `SELECT
				ad.key,
				ad.data_type,
				COALESCE(at_loc.label, at_en.label, ad.key) AS label,
				COALESCE(at_loc.unit_label, at_en.unit_label, ad.unit) AS unit,
				pav.value_text,
				pav.value_number,
				pav.value_bool
			  FROM product_attribute_values pav
			  INNER JOIN attribute_definitions ad ON ad.id = pav.attribute_id
			  LEFT JOIN attribute_translations at_loc ON at_loc.attribute_id = ad.id AND at_loc.locale = ?
			  LEFT JOIN attribute_translations at_en ON at_en.attribute_id = ad.id AND at_en.locale = 'en'
			  WHERE pav.product_id = ?
			  ORDER BY ad.display_order ASC;`,
		args: [locale, productId]
	});
	const specs: ProductSpecItem[] = [];
	for (const r of specsRes.rows) {
		const unit = r.unit !== null && r.unit !== undefined ? String(r.unit) : null;
		const formatted = formatAttrValue(
			r.value_text !== null ? String(r.value_text) : null,
			r.value_number !== null && r.value_number !== undefined ? Number(r.value_number) : null,
			r.value_bool !== null && r.value_bool !== undefined ? Number(r.value_bool) : null,
			unit
		);
		if (formatted) {
			specs.push({
				key: String(r.key),
				label: String(r.label),
				value: formatted.display,
				unit,
				dataType: String(r.data_type) as AttributeDataType
			});
		}
	}

	// All offers sorted by in_stock then price
	const offersRes = await client.execute({
		sql: `SELECT
				o.id,
				o.store_id,
				s.slug AS store_slug,
				s.name AS store_name,
				s.domain AS store_domain,
				s.rating AS store_rating,
				s.review_count AS store_review_count,
				s.delivery_note,
				s.delivery_min_days,
				s.delivery_max_days,
				o.external_id,
				o.raw_title,
				o.url,
				o.price_cents,
				o.shipping_cents,
				o.total_price_cents,
				o.currency,
				o.in_stock,
				o.stock_label,
				o.stock_status,
				o.stock_qty,
				o.condition,
				o.data_source,
				o.last_scraped_at
			  FROM offers o
			  INNER JOIN stores s ON s.id = o.store_id
			  WHERE o.product_id = ? AND o.country_code = ?
			  ORDER BY o.in_stock DESC, o.price_cents ASC;`,
		args: [productId, country]
	});

	const offers: OfferDetail[] = offersRes.rows.map((r) => ({
		id: Number(r.id),
		storeId: Number(r.store_id),
		storeSlug: String(r.store_slug),
		storeName: String(r.store_name),
		storeDomain: String(r.store_domain),
		storeRating: Number(r.store_rating ?? 0),
		storeReviewCount: Number(r.store_review_count ?? 0),
		deliveryNote: String(r.delivery_note ?? ''),
		deliveryMinDays:
			r.delivery_min_days !== null && r.delivery_min_days !== undefined
				? Number(r.delivery_min_days)
				: null,
		deliveryMaxDays:
			r.delivery_max_days !== null && r.delivery_max_days !== undefined
				? Number(r.delivery_max_days)
				: null,
		externalId: String(r.external_id),
		rawTitle: String(r.raw_title),
		url: String(r.url),
		priceCents: Number(r.price_cents),
		shippingCents: Number(r.shipping_cents),
		totalPriceCents: Number(r.total_price_cents),
		currency: String(r.currency),
		inStock: Number(r.in_stock) === 1,
		stockLabel: String(r.stock_label ?? ''),
		stockStatus: String(r.stock_status ?? (Number(r.in_stock) === 1 ? 'in_stock' : 'out_of_stock')) as StockStatus,
		stockQty: r.stock_qty !== null && r.stock_qty !== undefined ? String(r.stock_qty) : null,
		condition: String(r.condition ?? 'new'),
		dataSource: String(r.data_source ?? 'live_scrape'),
		lastScrapedAt: String(r.last_scraped_at)
	}));

	// Price history points for requested range — STRICTLY real observations (`is_synthetic = 0`)
	const days = rangeToDays(range);
	const cutoff = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
	const historyRes = await client.execute({
		sql: `SELECT recorded_at, min_price_cents, avg_price_cents, offer_count, is_synthetic
			  FROM price_history
			  WHERE product_id = ? AND country_code = ? AND is_synthetic = 0 AND recorded_at >= ?
			  ORDER BY recorded_at ASC;`,
		args: [productId, country, cutoff]
	});

	const points: PriceHistoryPoint[] = historyRes.rows.map((r) => ({
		recordedAt: String(r.recorded_at),
		minPriceCents: Number(r.min_price_cents),
		avgPriceCents: Number(r.avg_price_cents),
		offerCount: Number(r.offer_count ?? 1),
		isSynthetic: false
	}));

	const minValues = points.map((p) => p.minPriceCents);
	const histMin = minValues.length > 0 ? Math.min(...minValues) : null;
	const histMax = minValues.length > 0 ? Math.max(...minValues) : null;
	const histAvg =
		minValues.length > 0
			? Math.round(minValues.reduce((acc, v) => acc + v, 0) / minValues.length)
			: null;
	const liveCount = points.length;
	const syntheticCount = 0;

	const firstHistRes = await client.execute({
		sql: `SELECT MIN(recorded_at) AS first_dt
			  FROM price_history
			  WHERE product_id = ? AND country_code = ? AND is_synthetic = 0;`,
		args: [productId, country]
	});
	const trackedSince =
		firstHistRes.rows[0]?.first_dt !== null && firstHistRes.rows[0]?.first_dt !== undefined
			? String(firstHistRes.rows[0].first_dt)
			: card.updatedAt
				? card.updatedAt.slice(0, 10)
				: null;

	// Related products in same category near the same price
	const relatedRes = await client.execute({
		sql: `${baseProductSelectSql()}
			  WHERE c.slug = ? AND p.id != ? AND p.offer_count > 0
			  ORDER BY
			    CASE WHEN p.min_price_cents IS NOT NULL AND ? IS NOT NULL
			         THEN ABS(p.min_price_cents - ?)
			         ELSE 9999999
			    END ASC,
			    p.popularity_score DESC
			  LIMIT 6;`,
		args: [locale, locale, card.categorySlug, productId, card.minPriceCents, card.minPriceCents]
	});
	const related = await hydrateProductCards(
		relatedRes.rows as Array<Record<string, unknown>>,
		locale,
		country,
		false,
		2
	);

	return {
		product: {
			...card,
			gtinEan: row.gtin_ean !== null && row.gtin_ean !== undefined ? String(row.gtin_ean) : null,
			gallery: parseGallery(row.gallery_json, card.imageUrl)
		},
		breadcrumbs,
		specs,
		offers,
		history: {
			range,
			points,
			minCents: histMin,
			maxCents: histMax,
			avgCents: histAvg,
			liveCount,
			syntheticCount,
			trackedSince
		},
		related
	};
}

function ftsQuote(token: string, prefix = false): string {
	const safe = token.replace(/"/g, '').trim();
	if (!safe) return '';
	return prefix && safe.length >= 2 ? `"${safe}"*` : `"${safe}"`;
}

/**
 * Builds a dual-representation FTS5 MATCH expression with alpha↔digit parity
 * (`RTX 3060` === `RTX3060`, `2TB` === `2 TB`, `M.2` === `M2`, `DDR5` === `DDR 5`,
 * `144Hz` === `144 Hz`, `7800X3D` === `7800 X3D`) and synonym expansion (`QHD` ↔ `1440p`).
 */
export function buildFtsQuery(raw: string): string | null {
	const norm = normalizeSearchText(raw);
	if (norm.tokens.length === 0 && !norm.compact) return null;

	const wholeCompact = foldDiacritics(raw).replace(/[\s/._\-\\()"'`,;:]+/g, '');
	const branches: string[] = [];

	// If the entire query triggers a single synonym group (e.g. `QHD` <-> `1440p`,
	// `4K` <-> `UHD`, `FHD` <-> `1080p`), emit the canonical synonym OR set directly
	// so every alias produces the exact same FTS5 match set.
	const isSingleSynonymQuery =
		norm.expandedTerms.length > 0 &&
		raw.trim().split(/\s+/).length <= 2 &&
		norm.expandedTerms.some(
			(syn) => foldDiacritics(syn).replace(/[\s/._\-\\()"'`,;:]+/g, '') === wholeCompact
		);

	if (isSingleSynonymQuery) {
		for (const syn of norm.expandedTerms.slice(0, 12)) {
			const synToks = syn.split(/\s+/).filter((t) => t.length >= 2);
			if (synToks.length === 0) continue;
			const clause = synToks.map((t) => ftsQuote(t, t.length >= 3)).join(' AND ');
			if (clause) branches.push(`(${clause})`);
		}
		const uniqueSyn = Array.from(new Set(branches));
		return uniqueSyn.length > 0 ? uniqueSyn.join(' OR ') : null;
	}

	// 1. Primary spaced branch: require all normalized split tokens (capped at 8)
	const spacedTokens = norm.tokens.slice(0, 8);
	if (spacedTokens.length > 0) {
		const spacedClause = spacedTokens
			.map((tok, i) => {
				// Avoid over-broad prefix matches on 1-char tokens (e.g. `x`, `d`, `3` in `7800X3D`)
				const usePrefix = tok.length >= 3 || (i === spacedTokens.length - 1 && tok.length >= 2);
				return ftsQuote(tok, usePrefix);
			})
			.filter(Boolean)
			.join(' AND ');
		if (spacedClause) {
			branches.push(`(${spacedClause})`);
		}
	}

	// 2. Whole compact form (e.g. `rtx3060`, `2tb`, `m2`, `7800x3d`, `snv3s2000g`)
	if (wholeCompact.length >= 2 && wholeCompact.length <= 32) {
		branches.push(`(${ftsQuote(wholeCompact, wholeCompact.length >= 3)})`);
	}

	// 3. Synonym expansion (e.g. `qhd` <-> `wqhd` <-> `1440p` <-> `2560x1440`)
	if (norm.expandedTerms.length > 0 && spacedTokens.length <= 2) {
		for (const syn of norm.expandedTerms.slice(0, 8)) {
			const synToks = syn.split(/\s+/).filter((t) => t.length >= 2);
			if (synToks.length === 0) continue;
			const clause = synToks.map((t) => ftsQuote(t, t.length >= 3)).join(' AND ');
			if (clause) branches.push(`(${clause})`);
		}
	}

	const unique = Array.from(new Set(branches));
	return unique.length > 0 ? unique.join(' OR ') : null;
}

let typoVocabCache: { tokens: string[]; expiresAt: number } | null = null;

async function getTypoVocab(): Promise<string[]> {
	if (typoVocabCache && typoVocabCache.expiresAt > Date.now()) {
		return typoVocabCache.tokens;
	}
	const res = await client.execute(`
		SELECT canonical_name, COALESCE(b.name, '') AS brand_name, COALESCE(p.mpn, '') AS mpn
		FROM canonical_products p
		LEFT JOIN brands b ON b.id = p.brand_id
		WHERE p.offer_count > 0;
	`);
	const set = new Set<string>();
	for (const r of res.rows) {
		const norm = normalizeSearchText(
			`${String(r.canonical_name ?? '')} ${String(r.brand_name ?? '')} ${String(r.mpn ?? '')}`
		);
		for (const tok of norm.tokens) {
			if (tok.length >= 4 && tok.length <= 24) set.add(tok);
		}
		for (const tok of norm.compact.split(/\s+/)) {
			if (tok.length >= 4 && tok.length <= 24) set.add(tok);
		}
	}
	const tokens = Array.from(set);
	typoVocabCache = { tokens, expiresAt: Date.now() + 60_000 };
	return tokens;
}

export async function searchProducts(
	query: string,
	locale: Locale,
	country = 'LV',
	limit = 24
): Promise<ProductCard[]> {
	await ensureDbInitialized();
	const trimmed = query.trim();
	if (!trimmed) return [];
	const safeLimit = Math.min(Math.max(limit, 1), 60);

	const collectedRows: Array<Record<string, unknown>> = [];
	const seenIds = new Set<number>();

	const appendRows = (rows: Array<Record<string, unknown>>) => {
		for (const r of rows) {
			const id = Number(r.id);
			if (seenIds.has(id)) continue;
			seenIds.add(id);
			collectedRows.push(r);
			if (collectedRows.length >= safeLimit) break;
		}
	};

	// 1. Primary dual-representation FTS5 match with weighted BM25
	// Columns: (product_id UNINDEXED, canonical_name, brand_name, mpn_compact,
	//           normalized_spaced, normalized_compact, alt_offer_titles, category_terms, attrs_text)
	const ftsQuery = buildFtsQuery(trimmed);
	if (ftsQuery) {
		try {
			const res = await client.execute({
				sql: `${baseProductSelectSql()}
					  INNER JOIN products_fts fts ON fts.product_id = p.id
					  WHERE products_fts MATCH ? AND p.offer_count > 0
					  ORDER BY bm25(products_fts, 0.0, 10.0, 6.0, 12.0, 5.0, 5.0, 2.0, 3.0, 4.0), p.popularity_score DESC
					  LIMIT ?;`,
				args: [locale, locale, ftsQuery, safeLimit]
			});
			appendRows(res.rows as Array<Record<string, unknown>>);
		} catch {
			// Continue to trigram / typo / LIKE fallbacks
		}
	}

	// 2. Trigram substring fallback when primary FTS5 returns < 3 hits
	if (collectedRows.length < 3 && isTrigramSearchSupported()) {
		const compactTerm = foldDiacritics(trimmed).replace(/[\s/._\-\\()"'`,;:]+/g, '');
		if (compactTerm.length >= 3) {
			try {
				const triRes = await client.execute({
					sql: `${baseProductSelectSql()}
						  INNER JOIN products_fts_trigram tri ON tri.product_id = p.id
						  WHERE products_fts_trigram MATCH ? AND p.offer_count > 0
						  ORDER BY p.popularity_score DESC
						  LIMIT ?;`,
					args: [locale, locale, ftsQuote(compactTerm, false), safeLimit]
				});
				appendRows(triRes.rows as Array<Record<string, unknown>>);
			} catch {
				// ignore trigram parse failures
			}
		}
	}

	// 3. Bounded Damerau-Levenshtein typo fallback when still < 3 hits
	if (collectedRows.length < 3) {
		const qNorm = normalizeSearchText(trimmed);
		const probeTokens = qNorm.tokens.filter((t) => t.length >= 4).slice(0, 3);
		if (probeTokens.length > 0) {
			const vocab = await getTypoVocab();
			const corrections = new Set<string>();
			for (const pt of probeTokens) {
				const maxDist = pt.length >= 6 ? 2 : 1;
				for (const cand of vocab) {
					if (cand === pt) continue;
					if (Math.abs(cand.length - pt.length) > maxDist) continue;
					const d = damerauLevenshtein(pt, cand, maxDist);
					if (d <= maxDist) {
						corrections.add(cand);
						if (corrections.size >= 8) break;
					}
				}
			}
			if (corrections.size > 0) {
				const corrQuery = Array.from(corrections)
					.map((c) => ftsQuote(c, c.length >= 4))
					.join(' OR ');
				try {
					const typoRes = await client.execute({
						sql: `${baseProductSelectSql()}
							  INNER JOIN products_fts fts ON fts.product_id = p.id
							  WHERE products_fts MATCH ? AND p.offer_count > 0
							  ORDER BY bm25(products_fts, 0.0, 10.0, 6.0, 12.0, 5.0, 5.0, 2.0, 3.0, 4.0), p.popularity_score DESC
							  LIMIT ?;`,
						args: [locale, locale, corrQuery, safeLimit]
					});
					appendRows(typoRes.rows as Array<Record<string, unknown>>);
				} catch {
					// ignore typo FTS failures
				}
			}
		}
	}

	// 4. Safe LIKE fallback if still empty
	if (collectedRows.length === 0) {
		const likeTerm = `%${trimmed.replace(/[%_]/g, '')}%`;
		const fallbackRes = await client.execute({
			sql: `${baseProductSelectSql()}
				  WHERE p.offer_count > 0 AND (
					p.canonical_name LIKE ? OR
					COALESCE(p.mpn, '') LIKE ? OR
					COALESCE(p.gtin_ean, '') LIKE ? OR
					COALESCE(b.name, '') LIKE ? OR
					c.slug LIKE ?
				  )
				  ORDER BY p.popularity_score DESC
				  LIMIT ?;`,
			args: [locale, locale, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, safeLimit]
		});
		appendRows(fallbackRes.rows as Array<Record<string, unknown>>);
	}

	return hydrateProductCards(collectedRows, locale, country, true, 3);
}

// ---------------------------------------------------------------------------
// Favorites CRUD
// ---------------------------------------------------------------------------
export async function getFavoriteIds(sessionId: string): Promise<number[]> {
	await ensureDbInitialized();
	if (!sessionId) return [];
	const res = await client.execute({
		sql: `SELECT product_id FROM favorites WHERE session_id = ? ORDER BY created_at DESC;`,
		args: [sessionId]
	});
	return res.rows.map((r) => Number(r.product_id));
}

export async function getFavorites(
	sessionId: string,
	locale: Locale,
	country = 'LV'
): Promise<FavoriteItem[]> {
	await ensureDbInitialized();
	if (!sessionId) return [];
	const res = await client.execute({
		sql: `SELECT f.id AS fav_id, f.product_id, f.created_at AS fav_created_at,
			    p.id, p.slug, p.gtin_ean, p.mpn, p.gallery_json,
			    COALESCE(pt_loc.title, pt_lv.title, p.canonical_name) AS title,
			    COALESCE(pt_loc.summary, pt_lv.summary, '') AS summary,
			    p.image_url, p.min_price_cents, p.max_price_cents, p.offer_count,
			    p.price_drop_pct, p.price_spread_cents, p.lowest_6m_cents,
			    p.popularity_score, p.rating, p.review_count, p.last_drop_at, p.updated_at,
			    c.slug AS category_slug,
			    COALESCE(ct_loc.name, ct_en.name, c.slug) AS category_name,
			    b.name AS brand_name, b.slug AS brand_slug
			  FROM favorites f
			  INNER JOIN canonical_products p ON p.id = f.product_id
			  INNER JOIN categories c ON c.id = p.category_id
			  LEFT JOIN category_translations ct_loc ON ct_loc.category_id = c.id AND ct_loc.locale = ?
			  LEFT JOIN category_translations ct_en ON ct_en.category_id = c.id AND ct_en.locale = 'en'
			  LEFT JOIN product_translations pt_loc ON pt_loc.product_id = p.id AND pt_loc.locale = ?
			  LEFT JOIN product_translations pt_lv ON pt_lv.product_id = p.id AND pt_lv.locale = 'lv'
			  LEFT JOIN brands b ON b.id = p.brand_id
			  WHERE f.session_id = ?
			  ORDER BY f.created_at DESC;`,
		args: [locale, locale, sessionId]
	});

	const cards = await hydrateProductCards(
		res.rows as Array<Record<string, unknown>>,
		locale,
		country,
		false,
		2
	);
	return res.rows.map((r, i) => ({
		favoriteId: Number(r.fav_id),
		productId: Number(r.product_id),
		createdAt: String(r.fav_created_at),
		product: cards[i]
	}));
}

export async function toggleFavorite(
	sessionId: string,
	productId: number
): Promise<{ favorited: boolean; count: number }> {
	await ensureDbInitialized();
	const existing = await client.execute({
		sql: `SELECT id FROM favorites WHERE session_id = ? AND product_id = ? LIMIT 1;`,
		args: [sessionId, productId]
	});
	let favorited: boolean;
	if (existing.rows.length > 0) {
		await client.execute({
			sql: `DELETE FROM favorites WHERE id = ?;`,
			args: [Number(existing.rows[0].id)]
		});
		favorited = false;
	} else {
		await client.execute({
			sql: `INSERT INTO favorites (session_id, product_id, created_at) VALUES (?, ?, ?);`,
			args: [sessionId, productId, new Date().toISOString()]
		});
		favorited = true;
	}
	const countRes = await client.execute({
		sql: `SELECT COUNT(*) AS cnt FROM favorites WHERE session_id = ?;`,
		args: [sessionId]
	});
	return { favorited, count: Number(countRes.rows[0]?.cnt ?? 0) };
}

// ---------------------------------------------------------------------------
// Price Alerts CRUD
// ---------------------------------------------------------------------------
export async function getAlerts(
	sessionId: string,
	locale: Locale,
	country = 'LV'
): Promise<PriceAlertItem[]> {
	await ensureDbInitialized();
	if (!sessionId) return [];
	const res = await client.execute({
		sql: `SELECT a.id AS alert_id, a.product_id, a.target_price_cents, a.email,
			    a.created_at AS alert_created_at, a.is_active AS alert_active,
			    p.id, p.slug, p.gtin_ean, p.mpn, p.gallery_json,
			    COALESCE(pt_loc.title, pt_lv.title, p.canonical_name) AS title,
			    COALESCE(pt_loc.summary, pt_lv.summary, '') AS summary,
			    p.image_url, p.min_price_cents, p.max_price_cents, p.offer_count,
			    p.price_drop_pct, p.price_spread_cents, p.lowest_6m_cents,
			    p.popularity_score, p.rating, p.review_count, p.last_drop_at, p.updated_at,
			    c.slug AS category_slug,
			    COALESCE(ct_loc.name, ct_en.name, c.slug) AS category_name,
			    b.name AS brand_name, b.slug AS brand_slug
			  FROM price_alerts a
			  INNER JOIN canonical_products p ON p.id = a.product_id
			  INNER JOIN categories c ON c.id = p.category_id
			  LEFT JOIN category_translations ct_loc ON ct_loc.category_id = c.id AND ct_loc.locale = ?
			  LEFT JOIN category_translations ct_en ON ct_en.category_id = c.id AND ct_en.locale = 'en'
			  LEFT JOIN product_translations pt_loc ON pt_loc.product_id = p.id AND pt_loc.locale = ?
			  LEFT JOIN product_translations pt_lv ON pt_lv.product_id = p.id AND pt_lv.locale = 'lv'
			  LEFT JOIN brands b ON b.id = p.brand_id
			  WHERE a.session_id = ? AND a.is_active = 1
			  ORDER BY a.created_at DESC;`,
		args: [locale, locale, sessionId]
	});

	const cards = await hydrateProductCards(
		res.rows as Array<Record<string, unknown>>,
		locale,
		country,
		false,
		1
	);

	return res.rows.map((r, i) => {
		const target = Number(r.target_price_cents);
		const current = cards[i].minPriceCents ?? 0;
		const isReached = current > 0 && current <= target;
		return {
			id: Number(r.alert_id),
			productId: Number(r.product_id),
			targetPriceCents: target,
			email: r.email !== null && r.email !== undefined ? String(r.email) : null,
			createdAt: String(r.alert_created_at),
			isActive: Number(r.alert_active) === 1,
			isReached,
			diffCents: Math.max(0, current - target),
			product: cards[i]
		};
	});
}

export async function createAlert(
	sessionId: string,
	productId: number,
	targetPriceCents: number,
	email?: string | null
): Promise<{ id: number; productId: number; targetPriceCents: number; createdAt: string }> {
	await ensureDbInitialized();
	const createdAt = new Date().toISOString();
	const cleanEmail = email && email.trim() ? email.trim() : null;

	// Replace any existing active alert for the same product & session
	await client.execute({
		sql: `DELETE FROM price_alerts WHERE session_id = ? AND product_id = ?;`,
		args: [sessionId, productId]
	});

	const res = await client.execute({
		sql: `INSERT INTO price_alerts (session_id, product_id, target_price_cents, email, created_at, is_active)
			  VALUES (?, ?, ?, ?, ?, 1);`,
		args: [sessionId, productId, Math.round(targetPriceCents), cleanEmail, createdAt]
	});

	return {
		id: Number(res.lastInsertRowid),
		productId,
		targetPriceCents: Math.round(targetPriceCents),
		createdAt
	};
}

export async function deleteAlert(sessionId: string, alertId: number): Promise<boolean> {
	await ensureDbInitialized();
	const res = await client.execute({
		sql: `DELETE FROM price_alerts WHERE id = ? AND session_id = ?;`,
		args: [alertId, sessionId]
	});
	return res.rowsAffected > 0;
}

// ---------------------------------------------------------------------------
// Outbound Click Tracking (/go/[listingId])
// ---------------------------------------------------------------------------
export interface OfferRedirectTarget {
	id: number;
	productId: number;
	storeId: number;
	countryCode: string;
	url: string;
}

export interface OutboundClickEntry {
	offerId: number;
	productId: number;
	storeId: number;
	countryCode: string;
	locale: string;
	refererPath?: string | null;
}

export async function getOfferForRedirect(offerId: number): Promise<OfferRedirectTarget | null> {
	await ensureDbInitialized();
	if (!Number.isInteger(offerId) || offerId <= 0) return null;
	const res = await client.execute({
		sql: `SELECT id, product_id, store_id, country_code, url
			  FROM offers
			  WHERE id = ?
			  LIMIT 1;`,
		args: [offerId]
	});
	if (res.rows.length === 0) return null;
	const row = res.rows[0];
	return {
		id: Number(row.id),
		productId: Number(row.product_id),
		storeId: Number(row.store_id),
		countryCode: String(row.country_code),
		url: String(row.url)
	};
}

export async function logOutboundClick(entry: OutboundClickEntry): Promise<void> {
	await ensureDbInitialized();
	await client.execute({
		sql: `INSERT INTO outbound_clicks (offer_id, product_id, store_id, country_code, locale, referer_path, clicked_at)
			  VALUES (?, ?, ?, ?, ?, ?, ?);`,
		args: [
			entry.offerId,
			entry.productId,
			entry.storeId,
			entry.countryCode,
			entry.locale,
			entry.refererPath ?? null,
			new Date().toISOString()
		]
	});
}

export async function getOutboundClickCount(offerId?: number): Promise<number> {
	await ensureDbInitialized();
	if (offerId !== undefined) {
		const res = await client.execute({
			sql: `SELECT COUNT(*) AS cnt FROM outbound_clicks WHERE offer_id = ?;`,
			args: [offerId]
		});
		return Number(res.rows[0]?.cnt ?? 0);
	}
	const res = await client.execute(`SELECT COUNT(*) AS cnt FROM outbound_clicks;`);
	return Number(res.rows[0]?.cnt ?? 0);
}

// ---------------------------------------------------------------------------
// Health Check & Dynamic XML Sitemap Helpers
// ---------------------------------------------------------------------------
export async function getHealthStats(): Promise<{ products: number; offers: number }> {
	await ensureDbInitialized();
	const res = await client.execute(`
		SELECT
			(SELECT COUNT(*) FROM canonical_products WHERE offer_count > 0) AS products,
			(SELECT COUNT(*) FROM offers) AS offers;
	`);
	return {
		products: Number(res.rows[0]?.products ?? 0),
		offers: Number(res.rows[0]?.offers ?? 0)
	};
}

export async function getSitemapEntries(): Promise<{
	latestUpdatedAt: string | null;
	categories: Array<{ slug: string; updatedAt: string | null }>;
	products: Array<{ slug: string; updatedAt: string }>;
}> {
	await ensureDbInitialized();
	const [catRes, prodRes] = await Promise.all([
		client.execute(`
			SELECT c.slug, MAX(p.updated_at) AS last_updated
			FROM categories c
			LEFT JOIN canonical_products p ON p.category_id = c.id AND p.offer_count > 0
			WHERE c.parent_id IS NOT NULL
			GROUP BY c.id, c.slug, c.display_order
			ORDER BY c.display_order ASC, c.id ASC;
		`),
		client.execute(`
			SELECT slug, updated_at
			FROM canonical_products
			WHERE offer_count > 0
			ORDER BY popularity_score DESC, id ASC;
		`)
	]);
	const products = prodRes.rows.map((r) => ({
		slug: String(r.slug),
		updatedAt: String(r.updated_at ?? '')
	}));
	let latestUpdatedAt: string | null = null;
	for (const p of products) {
		if (p.updatedAt && (!latestUpdatedAt || p.updatedAt > latestUpdatedAt)) {
			latestUpdatedAt = p.updatedAt;
		}
	}
	return {
		latestUpdatedAt,
		categories: catRes.rows.map((r) => ({
			slug: String(r.slug),
			updatedAt: r.last_updated ? String(r.last_updated) : null
		})),
		products
	};
}
