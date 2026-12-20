/**
 * Stage 2 Scaffold: Content-Hash-Cached Fast LLM Extraction Fallback.
 *
 * Design invariant (see docs/data-pipeline-report.md):
 *  - ZERO live LLM API calls are made in Stage 1 or when ENABLE_LLM_FALLBACK !== 'true'.
 *  - Cache key is SHA-256 of immutable product descriptor fields (EXCLUDING price and stock)
 *    so daily price fluctuations achieve an ~85-95% cache hit rate.
 *  - Deterministic parsers always run first; LLM fallback is invoked strictly when confidence
 *    falls below threshold and structured fields are missing/ambiguous.
 */

import { createHash } from 'node:crypto';
import type { CategorySlug, NormalizedAttributeValue, OfferInput } from './types';

export const LLM_SCHEMA_VERSION = 'v1.0';
export const DEFAULT_LLM_MODEL = 'gemini-2.5-flash-lite';

export interface LlmFallbackPayload {
	brand?: string | null;
	mpn?: string | null;
	modelCode?: string | null;
	attributes: NormalizedAttributeValue[];
	confidence: number;
}

export interface LlmCacheStore {
	get(contentHash: string): Promise<{ schemaVersion: string; payloadJson: string } | null>;
	set(entry: {
		contentHash: string;
		schemaVersion: string;
		model: string;
		payloadJson: string;
		inputTokens: number;
		outputTokens: number;
	}): Promise<void>;
}

/**
 * Computes a deterministic SHA-256 content hash over the immutable descriptor fields
 * of an offer. Deliberately excludes `priceCents`, `inStock`, `stockLabel`, and
 * `previousPriceCents` so daily price/stock churn reuses cached extractions.
 */
export function computeOfferContentHash(offer: OfferInput): string {
	const payload = {
		v: LLM_SCHEMA_VERSION,
		cat: offer.categorySlug,
		brand: (offer.brandHint ?? '').trim().toLowerCase(),
		mpn: (offer.mpnHint ?? '').trim().toUpperCase(),
		ean: (offer.gtinEan ?? '').trim(),
		title: offer.rawTitle.trim().replace(/\s+/g, ' ').toLowerCase(),
		specs: (offer.specLines ?? []).map((s) => s.trim().replace(/\s+/g, ' ').toLowerCase()).sort()
	};
	return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

const REQUIRED_KEY_ATTRS: Record<CategorySlug, string[]> = {
	monitors: ['screen_size_in', 'refresh_rate_hz', 'resolution'],
	gpus: ['gpu_chipset', 'vram_gb'],
	cpus: ['socket', 'core_count'],
	ram: ['ram_type', 'capacity_gb', 'ram_speed_mhz'],
	ssds: ['capacity_gb', 'interface_type'],
	motherboards: ['socket', 'chipset', 'form_factor']
};

/**
 * Deterministic confidence gate: returns true only when an offer is missing
 * key structured specs or has an unparseable/generic brand or missing MPN.
 */
export function needsLlmFallback(
	offer: OfferInput,
	extracted: { brand: string; mpn: string | null; attributes: NormalizedAttributeValue[] }
): boolean {
	if (!extracted.brand || extracted.brand === 'Generic') return true;
	const keys = new Set(extracted.attributes.map((a) => a.key));
	const required = REQUIRED_KEY_ATTRS[offer.categorySlug] ?? [];
	const missingCount = required.filter((k) => !keys.has(k)).length;
	if (missingCount >= 2) return true;
	if (!extracted.mpn && missingCount >= 1) return true;
	return false;
}

export function isLlmFallbackEnabled(): boolean {
	return process.env.ENABLE_LLM_FALLBACK === 'true';
}

/**
 * Stage 2 stub: checks `llm_extraction_cache` when provided, and never performs
 * network/LLM API calls while disabled (always returns null on cache miss).
 */
export async function resolveLlmFallback(
	offer: OfferInput,
	cache?: LlmCacheStore
): Promise<{ payload: LlmFallbackPayload; cacheHit: boolean } | null> {
	if (!isLlmFallbackEnabled()) return null;

	const contentHash = computeOfferContentHash(offer);
	if (cache) {
		const hit = await cache.get(contentHash);
		if (hit && hit.schemaVersion === LLM_SCHEMA_VERSION) {
			try {
				const parsed = JSON.parse(hit.payloadJson) as LlmFallbackPayload;
				return { payload: parsed, cacheHit: true };
			} catch {
				// Corrupt cache entry ignored safely.
			}
		}
	}

	// Stage 2 implementation hook: live API call intentionally omitted in Stage 1.
	return null;
}
