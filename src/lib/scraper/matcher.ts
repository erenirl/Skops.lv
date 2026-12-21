import { rankProductImages, upgradeStoreImageUrl } from './images';
import type {
	CategorySlug,
	NormalizedAttributeValue,
	NormalizedSpec,
	ScrapedOffer
} from './types';
import { normalizeMpn, slugify } from './utils';

export interface MatchedOffer {
	offer: ScrapedOffer;
	spec: NormalizedSpec;
	matchMethod: 'gtin' | 'mpn' | 'model_code' | 'signature' | 'new';
}

export interface CanonicalGroup {
	slug: string;
	categorySlug: CategorySlug;
	brand: string;
	mpn: string | null;
	gtinEan: string | null;
	canonicalName: string;
	imageUrl: string | null;
	gallery: string[];
	attributes: NormalizedAttributeValue[];
	offers: MatchedOffer[];
}

function attrMap(attrs: NormalizedAttributeValue[]): Map<string, string | number | boolean> {
	const m = new Map<string, string | number | boolean>();
	for (const a of attrs) {
		const v = a.valueText ?? a.valueNumber ?? a.valueBool;
		if (v !== null && v !== undefined) m.set(a.key, v);
	}
	return m;
}

const DISCRIMINATOR_KEYS: Record<CategorySlug, string[]> = {
	monitors: ['screen_size_in'],
	gpus: ['gpu_chipset', 'vram_gb'],
	cpus: ['socket'],
	ram: ['ram_type', 'capacity_gb', 'ram_speed_mhz'],
	ssds: ['capacity_gb', 'form_factor'],
	motherboards: ['chipset', 'socket', 'ram_type']
};

/**
 * Ensures two products don't falsely merge across capacity / VRAM / screen size / chipset variants.
 */
function hasCompatibleDiscriminators(
	category: CategorySlug,
	a: NormalizedAttributeValue[],
	b: NormalizedAttributeValue[],
	options?: { exactMpn?: boolean }
): boolean {
	const ma = attrMap(a);
	const mb = attrMap(b);
	for (const key of DISCRIMINATOR_KEYS[category]) {
		const va = ma.get(key);
		const vb = mb.get(key);
		if (va === undefined || vb === undefined) continue;
		if (category === 'monitors' && key === 'screen_size_in' && options?.exactMpn) {
			const na = Number(va);
			const nb = Number(vb);
			if (Number.isFinite(na) && Number.isFinite(nb) && Math.abs(na - nb) <= 1.0) {
				continue;
			}
		}
		if (String(va).toLowerCase() !== String(vb).toLowerCase()) {
			return false;
		}
	}
	return true;
}

function extractCoreTokens(sig: string): Set<string> {
	const parts = sig.split('|');
	const tokenStr = parts[2] ?? '';
	return new Set(
		tokenStr
			.split(/\s+/)
			.filter((t) => t.length >= 2 && /[a-z0-9]/.test(t))
	);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
	if (a.size === 0 || b.size === 0) return 0;
	let intersection = 0;
	for (const tok of a) {
		if (b.has(tok)) intersection++;
	}
	const union = a.size + b.size - intersection;
	return union > 0 ? intersection / union : 0;
}

/**
 * Checks whether a price outlier would indicate a false cross-store match (e.g. accessory vs GPU).
 */
function isPricePlausibleMatch(group: CanonicalGroup, priceCents: number): boolean {
	const prices = group.offers.map((o) => o.offer.priceCents).sort((x, y) => x - y);
	const median = prices[Math.floor(prices.length / 2)];
	if (!median) return true;
	const ratio = priceCents / median;
	return ratio >= 0.45 && ratio <= 2.2;
}

/**
 * Deduplicates scraped offers from multiple stores into canonical product clusters.
 * Priority:
 *  1. Exact GTIN/EAN
 *  2. Brand + normalized MPN (or strong unique normalized MPN >= 7 chars)
 *  3. Brand + high-precision normalized model signature token similarity within same category
 */
function titleQualityScore(title: string): number {
	let s = 0;
	if (title.includes('...')) s -= 8;
	// Detect unclosed parenthesis from M79 truncation like "68,6 cm (2 (210-BRDL)"
	const opens = (title.match(/\(/g) || []).length;
	const closes = (title.match(/\)/g) || []).length;
	if (opens !== closes) s -= 8;
	if (/\(\d{1,2}\s+\(/.test(title)) s -= 6;
	// Penalize M79 ~47-48 char mid-word cutoff right before parenthesized MPN
	const withoutMpn = title.replace(/\s*\([A-Z0-9\-/.]{4,28}\)\s*$/i, '').trim();
	if (withoutMpn.length >= 44 && withoutMpn.length <= 50 && /\b[a-z]{1,2}$/.test(withoutMpn)) {
		s -= 6;
	}
	if (/[-,/:;]\s*$/.test(withoutMpn)) s -= 4;
	if (withoutMpn.length >= 18 && withoutMpn.length <= 95 && opens === closes) s += 3;
	return s;
}

export function matchOffersToCanonical(
	items: Array<{ offer: ScrapedOffer; spec: NormalizedSpec }>
): CanonicalGroup[] {
	const groups: CanonicalGroup[] = [];
	const byGtin = new Map<string, CanonicalGroup>();
	const byBrandMpn = new Map<string, CanonicalGroup>();
	const byStrongMpn = new Map<string, CanonicalGroup>();
	const byBrandModelCode = new Map<string, CanonicalGroup>();
	const byCatBrand = new Map<string, CanonicalGroup[]>();
	const usedSlugs = new Set<string>();

	const hasSameStore = (group: CanonicalGroup, storeSlug: string) =>
		group.offers.some((o) => o.offer.storeSlug === storeSlug);

	const registerGroup = (group: CanonicalGroup, normMpn: string | null, modelCode: string | null) => {
		groups.push(group);
		if (group.gtinEan) byGtin.set(group.gtinEan, group);
		if (normMpn) {
			byBrandMpn.set(`${group.categorySlug}|${group.brand.toLowerCase()}|${normMpn}`, group);
			if (normMpn.length >= 7 && /[A-Z]/.test(normMpn) && /[0-9]/.test(normMpn)) {
				byStrongMpn.set(`${group.categorySlug}|${normMpn}`, group);
			}
		}
		if (modelCode) {
			byBrandModelCode.set(`${group.categorySlug}|${group.brand.toLowerCase()}|${modelCode}`, group);
		}
		const cbKey = `${group.categorySlug}|${group.brand.toLowerCase()}`;
		const list = byCatBrand.get(cbKey) ?? [];
		list.push(group);
		byCatBrand.set(cbKey, list);
	};

	const mergeInto = (group: CanonicalGroup, offer: ScrapedOffer, spec: NormalizedSpec, method: MatchedOffer['matchMethod']) => {
		group.offers.push({ offer, spec, matchMethod: method });
		if (!group.mpn && spec.mpn) group.mpn = spec.mpn;
		if (!group.gtinEan && offer.gtinEan) group.gtinEan = offer.gtinEan;

		// Prefer clean, non-truncated title without dangling parentheses
		const curQ = titleQualityScore(group.canonicalName);
		const newQ = titleQualityScore(spec.cleanTitle);
		if (
			newQ > curQ ||
			(newQ === curQ && spec.cleanTitle.length > group.canonicalName.length && spec.cleanTitle.length <= 105)
		) {
			group.canonicalName = spec.cleanTitle;
		}

		// Collect & upgrade all distinct valid HTTPS gallery images across matched stores
		const candidates: Array<string | null | undefined> = [
			...group.gallery,
			group.imageUrl,
			upgradeStoreImageUrl(offer.imageUrl, offer.storeSlug),
			...(offer.additionalImageUrls ?? []).map((u) => upgradeStoreImageUrl(u, offer.storeSlug))
		];
		const ranked = rankProductImages(candidates);
		if (ranked.length > 0) {
			group.imageUrl = ranked[0];
			group.gallery = ranked;
		}

		// Backfill missing attributes from competing store listings, and prefer decimal screen_size_in over rounded integer
		const existingByKey = new Map(group.attributes.map((a) => [a.key, a]));
		for (const attr of spec.attributes) {
			const existing = existingByKey.get(attr.key);
			if (!existing) {
				group.attributes.push(attr);
				existingByKey.set(attr.key, attr);
			} else if (
				attr.key === 'screen_size_in' &&
				existing.valueNumber != null &&
				attr.valueNumber != null &&
				Number.isInteger(existing.valueNumber) &&
				!Number.isInteger(attr.valueNumber)
			) {
				existing.valueNumber = attr.valueNumber;
			}
		}
	};

	// Sort items so listings with explicit MPN + clean titles + images seed canonical groups first
	const sorted = [...items].sort((a, b) => {
		const scoreA =
			(a.spec.mpn ? 2 : 0) +
			(a.offer.gtinEan ? 2 : 0) +
			(a.offer.imageUrl ? 1 : 0) +
			titleQualityScore(a.spec.cleanTitle);
		const scoreB =
			(b.spec.mpn ? 2 : 0) +
			(b.offer.gtinEan ? 2 : 0) +
			(b.offer.imageUrl ? 1 : 0) +
			titleQualityScore(b.spec.cleanTitle);
		return scoreB - scoreA;
	});

	for (const { offer, spec } of sorted) {
		const normMpn = normalizeMpn(spec.mpn, spec.brand);
		const brandKey = spec.brand.toLowerCase();
		const modelCode = spec.modelCode;
		let target: CanonicalGroup | undefined;
		let matchMethod: MatchedOffer['matchMethod'] = 'new';

		// 1. Exact GTIN/EAN (across different stores)
		if (offer.gtinEan) {
			const cand = byGtin.get(offer.gtinEan);
			if (cand && cand.categorySlug === offer.categorySlug && !hasSameStore(cand, offer.storeSlug)) {
				target = cand;
				matchMethod = 'gtin';
			}
		}

		// 2. Brand + normalized MPN (or strong MPN within same category, across different stores)
		if (!target && normMpn) {
			const cand =
				byBrandMpn.get(`${offer.categorySlug}|${brandKey}|${normMpn}`) ??
				byStrongMpn.get(`${offer.categorySlug}|${normMpn}`);
			if (
				cand &&
				!hasSameStore(cand, offer.storeSlug) &&
				hasCompatibleDiscriminators(offer.categorySlug, cand.attributes, spec.attributes, { exactMpn: true }) &&
				isPricePlausibleMatch(cand, offer.priceCents)
			) {
				target = cand;
				matchMethod = 'mpn';
			}
		}

		// 3. Brand + normalized short model code (e.g. Dell P2425H, ASUS XG27AQWMG, Samsung 990PRO2000G)
		if (!target && modelCode) {
			const cand = byBrandModelCode.get(`${offer.categorySlug}|${brandKey}|${modelCode}`);
			if (
				cand &&
				!hasSameStore(cand, offer.storeSlug) &&
				hasCompatibleDiscriminators(offer.categorySlug, cand.attributes, spec.attributes) &&
				isPricePlausibleMatch(cand, offer.priceCents)
			) {
				target = cand;
				matchMethod = 'model_code';
			}
		}

		// 4. Brand + normalized model signature similarity (high precision >= 0.72)
		if (!target) {
			const candidates = byCatBrand.get(`${offer.categorySlug}|${brandKey}`) ?? [];
			const itemTokens = extractCoreTokens(spec.modelSignature);
			let bestScore = 0;
			let bestCand: CanonicalGroup | undefined;
			for (const cand of candidates) {
				if (hasSameStore(cand, offer.storeSlug)) continue;
				if (!hasCompatibleDiscriminators(offer.categorySlug, cand.attributes, spec.attributes)) continue;
				if (!isPricePlausibleMatch(cand, offer.priceCents)) continue;
				const candTokens = extractCoreTokens(cand.offers[0].spec.modelSignature);
				const sim = jaccardSimilarity(itemTokens, candTokens);
				if (sim >= 0.72 && sim > bestScore) {
					bestScore = sim;
					bestCand = cand;
				}
			}
			if (bestCand) {
				target = bestCand;
				matchMethod = 'signature';
			}
		}

		if (target) {
			mergeInto(target, offer, spec, matchMethod);
			if (normMpn) {
				byBrandMpn.set(`${target.categorySlug}|${target.brand.toLowerCase()}|${normMpn}`, target);
				if (normMpn.length >= 7 && /[A-Z]/.test(normMpn) && /[0-9]/.test(normMpn)) {
					byStrongMpn.set(`${target.categorySlug}|${normMpn}`, target);
				}
			}
			if (modelCode) {
				byBrandModelCode.set(`${target.categorySlug}|${target.brand.toLowerCase()}|${modelCode}`, target);
			}
		} else {
			const baseSlug = slugify(
				[spec.brand, spec.mpn ?? spec.modelCode ?? spec.cleanTitle.slice(0, 48)].filter(Boolean).join('-')
			) || `product-${groups.length + 1}`;
			let uniqueSlug = baseSlug;
			let counter = 2;
			while (usedSlugs.has(uniqueSlug)) {
				uniqueSlug = `${baseSlug}-${counter++}`;
			}
			usedSlugs.add(uniqueSlug);

			const initGallery = rankProductImages([
				upgradeStoreImageUrl(offer.imageUrl, offer.storeSlug),
				...(offer.additionalImageUrls ?? []).map((u) => upgradeStoreImageUrl(u, offer.storeSlug))
			]);
			const img = initGallery[0] ?? null;
			const newGroup: CanonicalGroup = {
				slug: uniqueSlug,
				categorySlug: offer.categorySlug,
				brand: spec.brand,
				mpn: spec.mpn,
				gtinEan: offer.gtinEan ?? null,
				canonicalName: spec.cleanTitle,
				imageUrl: img,
				gallery: initGallery,
				attributes: [...spec.attributes],
				offers: [{ offer, spec, matchMethod: 'new' }]
			};
			registerGroup(newGroup, normMpn, modelCode);
		}
	}

	return groups;
}
