import {
	sqliteTable,
	text,
	integer,
	real,
	primaryKey,
	uniqueIndex,
	index
} from 'drizzle-orm/sqlite-core';

// ---------------------------------------------------------------------------
// Countries (Pan-Baltic expansion: LV active, LT & EE staged)
// ---------------------------------------------------------------------------
export const countries = sqliteTable('countries', {
	code: text('code').primaryKey(), // 'LV' | 'LT' | 'EE'
	currency: text('currency').notNull().default('EUR'),
	vatRate: real('vat_rate').notNull().default(0.21),
	defaultLocale: text('default_locale').notNull().default('lv'),
	isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false)
});

// ---------------------------------------------------------------------------
// Categories & Localized Metadata
// ---------------------------------------------------------------------------
export const categories = sqliteTable(
	'categories',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		parentId: integer('parent_id'),
		slug: text('slug').notNull().unique(),
		icon: text('icon').notNull().default('package'),
		displayOrder: integer('display_order').notNull().default(0)
	},
	(t) => [index('idx_categories_parent').on(t.parentId)]
);

export const categoryTranslations = sqliteTable(
	'category_translations',
	{
		categoryId: integer('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'cascade' }),
		locale: text('locale').notNull(), // 'lv' | 'en' | 'lt' | 'et' | 'ru'
		name: text('name').notNull(),
		description: text('description').notNull().default('')
	},
	(t) => [primaryKey({ columns: [t.categoryId, t.locale] })]
);

// ---------------------------------------------------------------------------
// Polymorphic Attribute System (EAV + Category Templates)
// ---------------------------------------------------------------------------
export type AttributeDataType = 'number' | 'text' | 'boolean' | 'enum';

export const attributeDefinitions = sqliteTable('attribute_definitions', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	key: text('key').notNull().unique(),
	dataType: text('data_type').$type<AttributeDataType>().notNull().default('text'),
	unit: text('unit'),
	isFilterable: integer('is_filterable', { mode: 'boolean' }).notNull().default(true),
	isQuickChip: integer('is_quick_chip', { mode: 'boolean' }).notNull().default(false),
	displayOrder: integer('display_order').notNull().default(0)
});

export const categoryAttributes = sqliteTable(
	'category_attributes',
	{
		categoryId: integer('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'cascade' }),
		attributeId: integer('attribute_id')
			.notNull()
			.references(() => attributeDefinitions.id, { onDelete: 'cascade' }),
		displayOrder: integer('display_order').notNull().default(0)
	},
	(t) => [primaryKey({ columns: [t.categoryId, t.attributeId] })]
);

export const attributeTranslations = sqliteTable(
	'attribute_translations',
	{
		attributeId: integer('attribute_id')
			.notNull()
			.references(() => attributeDefinitions.id, { onDelete: 'cascade' }),
		locale: text('locale').notNull(),
		label: text('label').notNull(),
		unitLabel: text('unit_label')
	},
	(t) => [primaryKey({ columns: [t.attributeId, t.locale] })]
);

// ---------------------------------------------------------------------------
// Brands
// ---------------------------------------------------------------------------
export const brands = sqliteTable('brands', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	logoText: text('logo_text').notNull()
});

// ---------------------------------------------------------------------------
// Canonical Products & Translations
// ---------------------------------------------------------------------------
export const canonicalProducts = sqliteTable(
	'canonical_products',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		slug: text('slug').notNull().unique(),
		brandId: integer('brand_id').references(() => brands.id, { onDelete: 'set null' }),
		categoryId: integer('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'restrict' }),
		gtinEan: text('gtin_ean'),
		mpn: text('mpn'),
		canonicalName: text('canonical_name').notNull(),
		imageUrl: text('image_url'),
		galleryJson: text('gallery_json').notNull().default('[]'),
		minPriceCents: integer('min_price_cents'),
		maxPriceCents: integer('max_price_cents'),
		offerCount: integer('offer_count').notNull().default(0),
		priceDropPct: real('price_drop_pct').notNull().default(0),
		priceSpreadCents: integer('price_spread_cents').notNull().default(0),
		lowest6mCents: integer('lowest_6m_cents'),
		popularityScore: real('popularity_score').notNull().default(0),
		rating: real('rating').notNull().default(0),
		reviewCount: integer('review_count').notNull().default(0),
		lastDropAt: text('last_drop_at'),
		updatedAt: text('updated_at').notNull()
	},
	(t) => [
		index('idx_products_category').on(t.categoryId),
		index('idx_products_brand').on(t.brandId),
		index('idx_products_gtin').on(t.gtinEan),
		index('idx_products_mpn').on(t.mpn),
		index('idx_products_min_price').on(t.minPriceCents),
		index('idx_products_drop').on(t.priceDropPct),
		index('idx_products_spread').on(t.priceSpreadCents),
		index('idx_products_popularity').on(t.popularityScore)
	]
);

export const productTranslations = sqliteTable(
	'product_translations',
	{
		productId: integer('product_id')
			.notNull()
			.references(() => canonicalProducts.id, { onDelete: 'cascade' }),
		locale: text('locale').notNull(),
		title: text('title').notNull(),
		summary: text('summary').notNull().default('')
	},
	(t) => [primaryKey({ columns: [t.productId, t.locale] })]
);

export const productAttributeValues = sqliteTable(
	'product_attribute_values',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		productId: integer('product_id')
			.notNull()
			.references(() => canonicalProducts.id, { onDelete: 'cascade' }),
		attributeId: integer('attribute_id')
			.notNull()
			.references(() => attributeDefinitions.id, { onDelete: 'cascade' }),
		valueText: text('value_text'),
		valueNumber: real('value_number'),
		valueBool: integer('value_bool', { mode: 'boolean' })
	},
	(t) => [
		uniqueIndex('idx_pav_product_attr').on(t.productId, t.attributeId),
		index('idx_pav_attr_text').on(t.attributeId, t.valueText),
		index('idx_pav_attr_num').on(t.attributeId, t.valueNumber)
	]
);

// ---------------------------------------------------------------------------
// Stores & Competing Offers
// ---------------------------------------------------------------------------
export const stores = sqliteTable(
	'stores',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		slug: text('slug').notNull().unique(),
		name: text('name').notNull(),
		countryCode: text('country_code')
			.notNull()
			.default('LV')
			.references(() => countries.code),
		domain: text('domain').notNull(),
		rating: real('rating').notNull().default(0),
		reviewCount: integer('review_count').notNull().default(0),
		shippingBaseCents: integer('shipping_base_cents').notNull().default(499),
		freeShippingThresholdCents: integer('free_shipping_threshold_cents'),
		deliveryNote: text('delivery_note').notNull().default('1-3 work days'),
		deliveryMinDays: integer('delivery_min_days'),
		deliveryMaxDays: integer('delivery_max_days'),
		adapterType: text('adapter_type').notNull().default('html_scrape'), // 'html_scrape' | 'xml_feed' | 'json_api'
		isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [index('idx_stores_country').on(t.countryCode)]
);

export const offers = sqliteTable(
	'offers',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		productId: integer('product_id')
			.notNull()
			.references(() => canonicalProducts.id, { onDelete: 'cascade' }),
		storeId: integer('store_id')
			.notNull()
			.references(() => stores.id, { onDelete: 'cascade' }),
		countryCode: text('country_code')
			.notNull()
			.default('LV')
			.references(() => countries.code),
		externalId: text('external_id').notNull(),
		rawTitle: text('raw_title').notNull(),
		url: text('url').notNull(),
		priceCents: integer('price_cents').notNull(),
		shippingCents: integer('shipping_cents').notNull().default(0),
		totalPriceCents: integer('total_price_cents').notNull(),
		currency: text('currency').notNull().default('EUR'),
		inStock: integer('in_stock', { mode: 'boolean' }).notNull().default(true),
		stockLabel: text('stock_label').notNull().default('In stock'),
		stockStatus: text('stock_status').notNull().default('in_stock'), // 'in_stock' | 'available' | 'supplier_stock' | 'out_of_stock'
		stockQty: text('stock_qty'),
		condition: text('condition').notNull().default('new'), // 'new' | 'used' | 'refurbished'
		dataSource: text('data_source').notNull().default('live_scrape'), // 'live_scrape' | 'xml_feed' | 'api'
		lastScrapedAt: text('last_scraped_at').notNull()
	},
	(t) => [
		uniqueIndex('idx_offers_store_ext').on(t.storeId, t.externalId),
		index('idx_offers_product').on(t.productId),
		index('idx_offers_country_price').on(t.countryCode, t.priceCents)
	]
);

// ---------------------------------------------------------------------------
// Historical Price Time Series
// ---------------------------------------------------------------------------
export const priceHistory = sqliteTable(
	'price_history',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		productId: integer('product_id')
			.notNull()
			.references(() => canonicalProducts.id, { onDelete: 'cascade' }),
		countryCode: text('country_code')
			.notNull()
			.default('LV')
			.references(() => countries.code),
		recordedAt: text('recorded_at').notNull(), // ISO date YYYY-MM-DD
		minPriceCents: integer('min_price_cents').notNull(),
		avgPriceCents: integer('avg_price_cents').notNull(),
		offerCount: integer('offer_count').notNull().default(1),
		isSynthetic: integer('is_synthetic', { mode: 'boolean' }).notNull().default(false)
	},
	(t) => [
		uniqueIndex('idx_history_product_date').on(t.productId, t.countryCode, t.recordedAt),
		index('idx_history_product_country').on(t.productId, t.countryCode)
	]
);

// ---------------------------------------------------------------------------
// User Session State: Price Alerts & Favorites
// ---------------------------------------------------------------------------
export const priceAlerts = sqliteTable(
	'price_alerts',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		sessionId: text('session_id').notNull(),
		productId: integer('product_id')
			.notNull()
			.references(() => canonicalProducts.id, { onDelete: 'cascade' }),
		targetPriceCents: integer('target_price_cents').notNull(),
		email: text('email'),
		createdAt: text('created_at').notNull(),
		isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [index('idx_alerts_session').on(t.sessionId)]
);

export const favorites = sqliteTable(
	'favorites',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		sessionId: text('session_id').notNull(),
		productId: integer('product_id')
			.notNull()
			.references(() => canonicalProducts.id, { onDelete: 'cascade' }),
		createdAt: text('created_at').notNull()
	},
	(t) => [
		uniqueIndex('idx_favorites_session_product').on(t.sessionId, t.productId),
		index('idx_favorites_session').on(t.sessionId)
	]
);

// ---------------------------------------------------------------------------
// Outbound Click Tracking (CPC / Affiliate Referral Analytics)
// ---------------------------------------------------------------------------
export const outboundClicks = sqliteTable(
	'outbound_clicks',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		offerId: integer('offer_id')
			.notNull()
			.references(() => offers.id, { onDelete: 'cascade' }),
		productId: integer('product_id').notNull(),
		storeId: integer('store_id').notNull(),
		countryCode: text('country_code').notNull().default('LV'),
		locale: text('locale').notNull().default('lv'),
		refererPath: text('referer_path'),
		clickedAt: text('clicked_at').notNull()
	},
	(t) => [index('idx_outbound_clicks_offer').on(t.offerId)]
);

// ---------------------------------------------------------------------------
// Stage 2 Scaffold: Content-Hash-Cached LLM Extraction Fallback (no live calls)
// ---------------------------------------------------------------------------
export const llmExtractionCache = sqliteTable('llm_extraction_cache', {
	contentHash: text('content_hash').primaryKey(),
	schemaVersion: text('schema_version').notNull(),
	model: text('model').notNull(),
	payloadJson: text('payload_json').notNull(),
	inputTokens: integer('input_tokens').notNull().default(0),
	outputTokens: integer('output_tokens').notNull().default(0),
	createdAt: text('created_at').notNull()
});

// ---------------------------------------------------------------------------
// Future-Ready EU Omnibus-Compliant Store Reviews (unpublished by default)
// ---------------------------------------------------------------------------
export type ReviewVerificationStatus = 'verified_purchase' | 'verified_click' | 'unverified';

export const storeReviews = sqliteTable(
	'store_reviews',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		storeId: integer('store_id')
			.notNull()
			.references(() => stores.id, { onDelete: 'cascade' }),
		authorName: text('author_name').notNull(),
		rating: integer('rating').notNull(),
		title: text('title').notNull().default(''),
		body: text('body').notNull().default(''),
		verificationStatus: text('verification_status')
			.$type<ReviewVerificationStatus>()
			.notNull()
			.default('unverified'),
		verificationMethod: text('verification_method'),
		isPublished: integer('is_published', { mode: 'boolean' }).notNull().default(false),
		createdAt: text('created_at').notNull()
	},
	(t) => [index('idx_store_reviews_store').on(t.storeId)]
);
