export type CategorySlug =
	| 'monitors'
	| 'gpus'
	| 'cpus'
	| 'ram'
	| 'ssds'
	| 'motherboards';

export const ALL_CATEGORIES: CategorySlug[] = [
	'monitors',
	'gpus',
	'cpus',
	'ram',
	'ssds',
	'motherboards'
];

export interface ScrapedOffer {
	storeSlug: string;
	categorySlug: CategorySlug;
	externalId: string;
	rawTitle: string;
	url: string;
	imageUrl: string | null;
	/** Optional additional product gallery image URLs (e.g. from XML `<additional_image>` tags). */
	additionalImageUrls?: string[];
	priceCents: number;
	currency: string;
	inStock: boolean;
	stockLabel: string;
	brandHint?: string | null;
	mpnHint?: string | null;
	gtinEan?: string | null;
	specLines?: string[];
	/** Store listing's own crossed-out/previous price if available (cents). */
	previousPriceCents?: number | null;
	/** Ingestion provenance: HTML scraper today, XML/CSV/JSON merchant feeds in Phase 2/3. */
	dataSource?: 'live_scrape' | 'xml_feed' | 'csv_feed' | 'api';
}

/**
 * Feed-agnostic ingestion contract shared across HTML scrapers and future
 * official merchant XML/CSV/JSON feeds so matching, aggregation, DB, and UI
 * logic never change when swapping data sources.
 */
export type OfferInput = ScrapedOffer;

export interface NormalizedAttributeValue {
	key: string;
	valueText?: string | null;
	valueNumber?: number | null;
	valueBool?: boolean | null;
}

export interface NormalizedSpec {
	brand: string;
	mpn: string | null;
	/** Short manufacturer model code (e.g. P2425H, XG27AQWMG, AW3425DWM, PD2705U) for cross-store matching. */
	modelCode: string | null;
	modelSignature: string;
	cleanTitle: string;
	attributes: NormalizedAttributeValue[];
}

export interface StoreMetadata {
	slug: string;
	name: string;
	countryCode: string;
	domain: string;
	rating: number;
	reviewCount: number;
	shippingBaseCents: number;
	freeShippingThresholdCents: number | null;
	deliveryNote: string;
	adapterType: string;
	minDelayMs: number;
}

export interface ScrapeOptions {
	maxPagesPerCategory?: number;
	categories?: CategorySlug[];
	logger?: (msg: string) => void;
}

export interface StoreAdapter {
	store: StoreMetadata;
	supportedCategories: CategorySlug[];
	scrapeCategory(category: CategorySlug, options?: ScrapeOptions): Promise<ScrapedOffer[]>;
}
