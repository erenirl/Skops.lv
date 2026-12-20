<script lang="ts">
	import type { PriceHistogramBucket } from '$lib/db/queries';
	import type { Locale } from '$lib/i18n/locales';
	import { formatPriceShort, t } from '$lib/i18n';

	let {
		buckets = [],
		activeMinCents,
		activeMaxCents,
		locale = 'lv' as Locale,
		onSelectBucket
	}: {
		buckets: PriceHistogramBucket[];
		activeMinCents?: number;
		activeMaxCents?: number;
		locale: Locale;
		onSelectBucket: (minCents: number, maxCents: number) => void;
	} = $props();

	const maxCount = $derived(Math.max(...buckets.map((b) => b.count), 1));

	function isBucketActive(bucket: PriceHistogramBucket): boolean {
		const minOk = activeMinCents === undefined || bucket.maxCents >= activeMinCents;
		const maxOk = activeMaxCents === undefined || bucket.minCents <= activeMaxCents;
		return minOk && maxOk;
	}
</script>

{#if buckets.length > 0}
	<div class="pt-1 pb-2" role="group" aria-label={t(locale, 'category.priceDistribution')}>
		<div class="flex h-16 items-end gap-[3px]">
			{#each buckets as bucket}
				{@const heightPct = Math.max((bucket.count / maxCount) * 100, bucket.count > 0 ? 14 : 6)}
				{@const active = isBucketActive(bucket)}
				<button
					type="button"
					onclick={() => onSelectBucket(bucket.minCents, bucket.maxCents)}
					class="group relative flex-1 rounded-t-sm transition-all {active
						? 'bg-amber-brand/80 hover:bg-amber-brand'
						: 'bg-hairline hover:bg-amber-border'}"
					style="height: {heightPct}%;"
					title="{formatPriceShort(bucket.minCents, locale)} – {formatPriceShort(bucket.maxCents, locale)} ({bucket.count})"
					aria-label="{formatPriceShort(bucket.minCents, locale)} – {formatPriceShort(bucket.maxCents, locale)}: {bucket.count}"
				></button>
			{/each}
		</div>
		<!-- Subtle baseline rule -->
		<div class="mt-0.5 flex items-center justify-between border-t-2 border-amber-brand/40 pt-1 text-[10px] text-subtle tabular-nums">
			<span>{formatPriceShort(buckets[0].minCents, locale)}</span>
			<span>{formatPriceShort(buckets[buckets.length - 1].maxCents, locale)}</span>
		</div>
	</div>
{/if}
