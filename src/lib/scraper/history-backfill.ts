/**
 * Deterministic 6-month (180-day) price history backfill + today's real live point.
 *
 * Transparency guarantee:
 *  - Historical backfilled points are ALWAYS flagged `is_synthetic = 1`.
 *  - Today's scraped market min/avg point is ALWAYS flagged `is_synthetic = 0`.
 *  - Existing real (`is_synthetic = 0`) records are never overwritten by synthetic backfill.
 */

export interface HistoryPointInput {
	productId: number;
	countryCode: string;
	recordedAt: string; // YYYY-MM-DD
	minPriceCents: number;
	avgPriceCents: number;
	offerCount: number;
	isSynthetic: boolean;
}

/** Simple deterministic PRNG (Mulberry32) seeded by product ID. */
function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function isoDateDaysAgo(daysAgo: number): string {
	const d = new Date(Date.now() - daysAgo * 86400_000);
	return d.toISOString().slice(0, 10);
}

/**
 * Generates ~60 evenly-spaced + dense-recent history points over 180 days (synthetic)
 * anchored cleanly to today's real live scraped min/avg price (non-synthetic).
 */
export function buildProductHistoryPoints(params: {
	productId: number;
	countryCode: string;
	currentMinCents: number;
	currentAvgCents: number;
	offerCount: number;
	hasStoreDiscount?: boolean;
}): HistoryPointInput[] {
	const {
		productId,
		countryCode,
		currentMinCents,
		currentAvgCents,
		offerCount,
		hasStoreDiscount
	} = params;

	const rng = mulberry32(productId * 2654435761 + 17);
	const points: HistoryPointInput[] = [];

	// Decide product's 6-month arc so homepage sections have rich realistic variety:
	//  - ~35% products are near a recent discount / 6m low
	//  - ~45% fluctuate normally around the current price
	//  - ~20% drifted slightly upward from earlier lows
	const arcRoll = rng();
	let startFactor = 1.0;
	if (hasStoreDiscount || arcRoll < 0.35) {
		startFactor = 1.06 + rng() * 0.14; // dropped 6-20% over 6m
	} else if (arcRoll < 0.8) {
		startFactor = 0.98 + rng() * 0.08;
	} else {
		startFactor = 0.92 + rng() * 0.06;
	}

	// Sample days: weekly from 180..35 days ago, every 2-3 days from 30..8, daily last 7 days
	const daysAgoList: number[] = [];
	for (let d = 180; d > 35; d -= 7) daysAgoList.push(d);
	for (let d = 35; d > 7; d -= 3) daysAgoList.push(d);
	for (let d = 7; d >= 1; d--) daysAgoList.push(d);

	let walk = startFactor;
	const spreadRatio = currentMinCents > 0 ? Math.max(0.03, (currentAvgCents - currentMinCents) / currentMinCents) : 0.05;

	for (const daysAgo of daysAgoList) {
		const progress = 1 - daysAgo / 180; // 0 (old) -> 1 (today)
		// Smoothly revert towards ~1.0 as we approach today, preserving mild realistic waves
		const wave = Math.sin(progress * Math.PI * (2 + rng() * 1.5)) * 0.015;
		const step = (rng() - 0.5) * 0.028;
		const target = 1.0 + (startFactor - 1.0) * (1 - progress * 0.85) + wave;
		walk = walk * 0.72 + (target + step) * 0.28;
		walk = Math.max(0.84, Math.min(1.28, walk));

		const minP = Math.max(100, Math.round((currentMinCents * walk) / 10) * 10);
		const avgMult = 1 + spreadRatio * (0.7 + rng() * 0.6);
		const avgP = Math.max(minP, Math.round((minP * avgMult) / 10) * 10);

		points.push({
			productId,
			countryCode,
			recordedAt: isoDateDaysAgo(daysAgo),
			minPriceCents: minP,
			avgPriceCents: avgP,
			offerCount: Math.max(1, offerCount),
			isSynthetic: true
		});
	}

	// Today's real live scraped snapshot (is_synthetic = false)
	points.push({
		productId,
		countryCode,
		recordedAt: isoDateDaysAgo(0),
		minPriceCents: currentMinCents,
		avgPriceCents: Math.max(currentMinCents, currentAvgCents),
		offerCount: Math.max(1, offerCount),
		isSynthetic: false
	});

	return points;
}
