<script lang="ts">
	import type { PriceHistogramBucket } from '$lib/db/queries';
	import type { Locale } from '$lib/i18n/locales';
	import { formatPriceShort, t } from '$lib/i18n';

	let {
		buckets = [],
		boundMinCents = 0,
		boundMaxCents = 0,
		scale,
		activeMinCents,
		activeMaxCents,
		previewMinEur = '',
		previewMaxEur = '',
		locale = 'lv' as Locale,
		onSelectBucket,
		onRangePreview,
		onRangeCommit
	}: {
		buckets: PriceHistogramBucket[];
		boundMinCents?: number;
		boundMaxCents?: number;
		scale?: 'log' | 'linear';
		activeMinCents?: number;
		activeMaxCents?: number;
		previewMinEur?: string | number | null;
		previewMaxEur?: string | number | null;
		locale: Locale;
		onSelectBucket: (minCents: number, maxCents: number) => void;
		onRangePreview?: (minEur: string, maxEur: string) => void;
		onRangeCommit?: (minEur: string, maxEur: string) => void;
	} = $props();

	const TRACK_MAX = 1000;

	const effectiveMin = $derived(
		boundMinCents > 0 || boundMaxCents > 0
			? Math.floor(boundMinCents / 100)
			: buckets.length > 0
				? Math.floor(buckets[0].minCents / 100)
				: 0
	);

	const effectiveMax = $derived(
		boundMaxCents > boundMinCents
			? Math.ceil(boundMaxCents / 100)
			: buckets.length > 0
				? Math.ceil(buckets[buckets.length - 1].maxCents / 100)
				: 0
	);

	const canSlide = $derived(effectiveMax > effectiveMin);
	const useLogScale = $derived(
		scale ? scale === 'log' : effectiveMax > Math.max(effectiveMin, 1) * 3
	);

	// Exact same log1p / expm1 mapping used for the 18 histogram bucket edges
	function eurToTrack(eur: number): number {
		if (!canSlide) return 0;
		const clamped = Math.min(Math.max(eur, effectiveMin), effectiveMax);
		let ratio: number;
		if (useLogScale) {
			const logMin = Math.log1p(Math.max(0, effectiveMin));
			const logMax = Math.log1p(Math.max(0, effectiveMax));
			const logSpan = Math.max(logMax - logMin, 1e-6);
			ratio = (Math.log1p(Math.max(0, clamped)) - logMin) / logSpan;
		} else {
			ratio = (clamped - effectiveMin) / Math.max(effectiveMax - effectiveMin, 1);
		}
		return Math.round(Math.min(Math.max(ratio, 0), 1) * TRACK_MAX);
	}

	function trackToEur(trackVal: number): number {
		if (!canSlide) return effectiveMin;
		const ratio = Math.min(Math.max(trackVal / TRACK_MAX, 0), 1);
		if (ratio <= 0) return effectiveMin;
		if (ratio >= 1) return effectiveMax;
		let eur: number;
		if (useLogScale) {
			const logMin = Math.log1p(Math.max(0, effectiveMin));
			const logMax = Math.log1p(Math.max(0, effectiveMax));
			eur = Math.expm1(logMin + ratio * (logMax - logMin));
		} else {
			eur = effectiveMin + ratio * (effectiveMax - effectiveMin);
		}
		return Math.min(Math.max(Math.round(eur), effectiveMin), effectiveMax);
	}

	let dragMinTrack = $state<number | null>(null);
	let dragMaxTrack = $state<number | null>(null);

	function parsePreviewEur(raw: string | number | null | undefined): number | null {
		if (raw === null || raw === undefined) return null;
		if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : null;
		const trimmed = String(raw).trim();
		if (trimmed === '') return null;
		const num = Number(trimmed);
		return Number.isFinite(num) && num >= 0 ? num : null;
	}

	const committedMinEur = $derived.by(() => {
		const p = parsePreviewEur(previewMinEur);
		if (p !== null) return Math.min(Math.max(p, effectiveMin), effectiveMax);
		if (activeMinCents !== undefined && Number.isFinite(activeMinCents)) {
			return Math.min(Math.max(Math.floor(activeMinCents / 100), effectiveMin), effectiveMax);
		}
		return effectiveMin;
	});

	const committedMaxEur = $derived.by(() => {
		const p = parsePreviewEur(previewMaxEur);
		if (p !== null) return Math.max(Math.min(p, effectiveMax), effectiveMin);
		if (activeMaxCents !== undefined && Number.isFinite(activeMaxCents)) {
			return Math.max(Math.min(Math.ceil(activeMaxCents / 100), effectiveMax), effectiveMin);
		}
		return effectiveMax;
	});

	const rawMinTrack = $derived(
		dragMinTrack !== null ? dragMinTrack : eurToTrack(committedMinEur)
	);
	const rawMaxTrack = $derived(
		dragMaxTrack !== null ? dragMaxTrack : eurToTrack(committedMaxEur)
	);
	const minTrack = $derived(Math.min(rawMinTrack, rawMaxTrack));
	const maxTrack = $derived(Math.max(rawMinTrack, rawMaxTrack));

	const leftPct = $derived((minTrack / TRACK_MAX) * 100);
	const rightPct = $derived((maxTrack / TRACK_MAX) * 100);
	const maxCount = $derived(Math.max(...buckets.map((b) => b.count), 1));

	function isBucketActive(index: number): boolean {
		if (buckets.length === 0) return false;
		const centerTrack = ((index + 0.5) / buckets.length) * TRACK_MAX;
		return centerTrack >= minTrack && centerTrack <= maxTrack;
	}

	function formatTrackBound(trackVal: number, isMax: boolean): string {
		if (isMax && trackVal >= TRACK_MAX) return '';
		if (!isMax && trackVal <= 0) return '';
		return String(trackToEur(trackVal));
	}

	function handleMinInput(e: Event) {
		const val = Number((e.currentTarget as HTMLInputElement).value);
		const clamped = Math.min(Math.max(val, 0), maxTrack);
		dragMinTrack = clamped;
		onRangePreview?.(formatTrackBound(clamped, false), formatTrackBound(maxTrack, true));
	}

	function handleMaxInput(e: Event) {
		const val = Number((e.currentTarget as HTMLInputElement).value);
		const clamped = Math.max(Math.min(val, TRACK_MAX), minTrack);
		dragMaxTrack = clamped;
		onRangePreview?.(formatTrackBound(minTrack, false), formatTrackBound(clamped, true));
	}

	function commitDrag() {
		if (dragMinTrack === null && dragMaxTrack === null) return;
		const minStr = formatTrackBound(minTrack, false);
		const maxStr = formatTrackBound(maxTrack, true);
		dragMinTrack = null;
		dragMaxTrack = null;
		onRangeCommit?.(minStr, maxStr);
	}
</script>

{#if buckets.length > 0}
	<div class="pt-1 pb-1" role="group" aria-label={t(locale, 'category.priceDistribution')}>
		<!-- 18-bar Baltic Amber / Linen Histogram (aligned flush inside 7px = half of 14px thumb) -->
		<div class="flex h-[70px] items-end gap-[2px] px-[7px]">
			{#each buckets as bucket, idx (`b-${idx}-${bucket.minCents}`)}
				{@const ratio = bucket.count / maxCount}
				{@const heightPct = bucket.count > 0 ? Math.max(Math.round(Math.pow(ratio, 0.72) * 100), 12) : 4}
				{@const active = isBucketActive(idx)}
				<button
					type="button"
					onclick={() => onSelectBucket(bucket.minCents, bucket.maxCents)}
					class="flex-1 rounded-t-[3px] transition-colors {active
						? 'bg-amber-brand/85 hover:bg-amber-brand'
						: 'bg-hairline hover:bg-amber-border'}"
					style="height: {heightPct}%;"
					title="{formatPriceShort(bucket.minCents, locale)} – {formatPriceShort(bucket.maxCents, locale)} ({bucket.count})"
					aria-label="{formatPriceShort(bucket.minCents, locale)} – {formatPriceShort(bucket.maxCents, locale)}: {bucket.count}"
				></button>
			{/each}
		</div>

		<!-- Normalized [0..1000] Dual-Thumb Range Slider flush with bar edges -->
		{#if canSlide}
			<div class="relative mt-0.5 flex h-5 items-center">
				<!-- Inactive track aligned with thumb centers -->
				<div class="mx-[7px] h-[3px] w-[calc(100%-14px)] rounded-full bg-hairline"></div>
				<!-- Active track between thumb centers -->
				<div class="pointer-events-none absolute inset-x-[7px] h-[3px]">
					<div
						class="absolute h-full rounded-full bg-amber-brand"
						style="left: {leftPct}%; right: {100 - rightPct}%;"
					></div>
				</div>

				<input
					type="range"
					min="0"
					max={TRACK_MAX}
					step="1"
					value={minTrack}
					oninput={handleMinInput}
					onchange={commitDrag}
					onpointerup={commitDrag}
					ontouchend={commitDrag}
					aria-label={t(locale, 'category.minPrice')}
					class="skops-dual-range pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent"
				/>
				<input
					type="range"
					min="0"
					max={TRACK_MAX}
					step="1"
					value={maxTrack}
					oninput={handleMaxInput}
					onchange={commitDrag}
					onpointerup={commitDrag}
					ontouchend={commitDrag}
					aria-label={t(locale, 'category.maxPrice')}
					class="skops-dual-range pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent"
				/>
			</div>
		{:else}
			<div class="mx-[7px] mt-0.5 h-[3px] rounded-full bg-amber-brand/50"></div>
		{/if}

		<!-- Min/Max labels with generous leading so zero clipping -->
		<div class="flex items-center justify-between px-[7px] py-1 text-[11px] font-medium leading-normal text-subtle tabular-nums">
			<span>{formatPriceShort(effectiveMin * 100, locale)}</span>
			<span>{formatPriceShort(effectiveMax * 100, locale)}</span>
		</div>
	</div>
{/if}

<style>
	.skops-dual-range::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		pointer-events: auto;
		width: 14px;
		height: 14px;
		border-radius: 9999px;
		background: #b86b1b;
		border: 2px solid #ffffff;
		box-shadow: 0 1px 3px rgba(28, 33, 30, 0.3);
		cursor: pointer;
		transition: transform 120ms ease, background-color 120ms ease;
	}
	.skops-dual-range::-webkit-slider-thumb:hover {
		background: #9a5714;
		transform: scale(1.12);
	}
	.skops-dual-range::-moz-range-thumb {
		pointer-events: auto;
		width: 14px;
		height: 14px;
		border-radius: 9999px;
		background: #b86b1b;
		border: 2px solid #ffffff;
		box-shadow: 0 1px 3px rgba(28, 33, 30, 0.3);
		cursor: pointer;
	}
	.skops-dual-range:focus-visible::-webkit-slider-thumb {
		outline: 2px solid #b86b1b;
		outline-offset: 2px;
	}
</style>
