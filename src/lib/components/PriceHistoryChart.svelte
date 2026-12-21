<script lang="ts">
	import type { HistoryRange, PriceHistoryPoint } from '$lib/db/queries';
	import type { Locale } from '$lib/i18n/locales';
	import { formatDate, formatPrice, formatPriceShort, t } from '$lib/i18n';
	import { Bell, Info } from '@lucide/svelte';

	let {
		points = [],
		range = '6M',
		minCents = null,
		maxCents = null,
		avgCents = null,
		currentPriceCents = null,
		liveCount = 0,
		syntheticCount = 0,
		trackedSince = null,
		locale = 'lv' as Locale,
		hasAlert = false,
		onRangeChange,
		onAlertClick
	}: {
		points: PriceHistoryPoint[];
		range: HistoryRange;
		minCents: number | null;
		maxCents: number | null;
		avgCents: number | null;
		currentPriceCents: number | null;
		liveCount: number;
		syntheticCount: number;
		trackedSince?: string | null;
		locale: Locale;
		hasAlert?: boolean;
		onRangeChange: (next: HistoryRange) => void;
		onAlertClick: () => void;
	} = $props();

	const RANGES: Array<{ id: HistoryRange; labelKey: string }> = [
		{ id: '1W', labelKey: 'product.range1w' },
		{ id: '1M', labelKey: 'product.range1m' },
		{ id: '6M', labelKey: 'product.range6m' },
		{ id: '1Y', labelKey: 'product.range1y' }
	];

	const H = 164;
	const PAD_L = 54;
	const PAD_R = 14;
	const PAD_T = 16;
	const PAD_B = 26;

	let hoverIndex = $state<number | null>(null);
	let containerEl = $state<HTMLDivElement | null>(null);
	let svgEl = $state<SVGSVGElement | null>(null);
	let containerWidth = $state(0);
	let tooltipWidth = $state(128);
	let tooltipHeight = $state(58);

	// Dynamic 1:1 responsive viewBox width (zero letterboxing on desktop or mobile)
	const W = $derived(Math.max(260, Math.round(containerWidth || 540)));

	const realPointsCount = $derived(points.filter((p) => !p.isSynthetic).length);
	const hasEnoughHistory = $derived(realPointsCount >= 2 && points.length >= 2);
	const trackingStartLabel = $derived(
		formatDate(trackedSince || points[0]?.recordedAt || new Date().toISOString(), locale)
	);

	const chart = $derived.by(() => {
		if (!hasEnoughHistory) return null;

		const allMins = points.map((p) => p.minPriceCents);
		const rawMin = Math.min(...allMins);
		const rawMax = Math.max(...allMins);
		const buffer = Math.max(Math.round((rawMax - rawMin) * 0.14), 500);
		const yMin = Math.max(0, rawMin - buffer);
		const yMax = rawMax + buffer;
		const ySpan = Math.max(yMax - yMin, 100);
		const plotW = W - PAD_L - PAD_R;
		const plotH = H - PAD_T - PAD_B;

		const coords = points.map((p, i) => {
			const x =
				points.length === 1 ? PAD_L + plotW / 2 : PAD_L + (i / (points.length - 1)) * plotW;
			const y = PAD_T + (1 - (p.minPriceCents - yMin) / ySpan) * plotH;
			return { x, y, point: p };
		});

		const linePath = coords
			.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
			.join(' ');
		const first = coords[0];
		const last = coords[coords.length - 1];
		const areaPath =
			coords.length > 1
				? `${linePath} L${last.x.toFixed(1)},${PAD_T + plotH} L${first.x.toFixed(1)},${PAD_T + plotH} Z`
				: '';

		const yTicks = [0, 0.5, 1].map((tRatio) => {
			const val = Math.round(yMin + tRatio * ySpan);
			const y = PAD_T + (1 - tRatio) * plotH;
			return { val, y };
		});

		const xTickIndices =
			points.length <= 2
				? [0, points.length - 1].filter((v, idx, arr) => arr.indexOf(v) === idx)
				: [0, Math.floor((points.length - 1) / 2), points.length - 1];

		const xTicks = xTickIndices.map((idx) => ({
			x: coords[idx].x,
			label: formatDate(points[idx].recordedAt, locale, { day: 'numeric', month: 'short' })
		}));

		return { coords, linePath, areaPath, yTicks, xTicks, plotW, plotH, last };
	});

	const activeCoord = $derived(
		chart && hoverIndex !== null && chart.coords[hoverIndex] ? chart.coords[hoverIndex] : null
	);

	// Convert active SVG coordinates to exact container-relative pixels and edge-flip tooltip
	const tooltipPos = $derived.by(() => {
		if (!activeCoord) return null;

		const containerW = containerWidth || W;
		let pxX = activeCoord.x;
		let pxY = activeCoord.y;

		if (svgEl && containerEl) {
			const ctm = svgEl.getScreenCTM();
			if (ctm) {
				const containerRect = containerEl.getBoundingClientRect();
				const screenPt = new DOMPoint(activeCoord.x, activeCoord.y).matrixTransform(ctm);
				pxX = screenPt.x - containerRect.left;
				pxY = screenPt.y - containerRect.top;
			}
		}

		const tooltipW = tooltipWidth || 128;
		const tooltipH = tooltipHeight || 58;
		const halfW = tooltipW / 2;

		let left: number;
		if (pxX >= halfW + 6 && pxX <= containerW - halfW - 6) {
			// Centered directly on dot / cursor
			left = pxX - halfW;
		} else if (pxX < halfW + 6) {
			// Near left edge: flip to right of crosshair
			left = Math.min(containerW - tooltipW - 4, Math.max(4, pxX + 10));
		} else {
			// Near right edge: flip to left of crosshair
			left = Math.max(4, pxX - tooltipW - 10);
		}

		const top =
			pxY >= tooltipH + 14
				? Math.max(2, pxY - tooltipH - 10)
				: Math.min(H - tooltipH - 2, pxY + 12);

		return { left, top };
	});

	function clientToSvgX(clientX: number, clientY: number): number | null {
		if (!svgEl) return null;
		const ctm = svgEl.getScreenCTM();
		if (ctm) {
			const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
			return pt.x;
		}
		const rect = svgEl.getBoundingClientRect();
		if (rect.width <= 0) return null;
		return ((clientX - rect.left) / rect.width) * W;
	}

	function handlePointerMove(e: PointerEvent) {
		if (!svgEl || !chart || chart.coords.length === 0) return;
		const rawSvgX = clientToSvgX(e.clientX, e.clientY);
		if (rawSvgX === null) return;
		const svgX = Math.min(Math.max(rawSvgX, PAD_L), W - PAD_R);

		let bestIdx = 0;
		let bestDist = Infinity;
		for (let i = 0; i < chart.coords.length; i++) {
			const d = Math.abs(chart.coords[i].x - svgX);
			if (d < bestDist) {
				bestDist = d;
				bestIdx = i;
			}
		}
		hoverIndex = bestIdx;
	}

	function handlePointerLeave() {
		hoverIndex = null;
	}
</script>

<div class="rounded-xl border border-hairline bg-linen/40 p-4">
	<!-- Header row with title + range tabs -->
	<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
		<div class="flex items-center gap-2">
			<h3 class="text-sm font-bold text-ink">{t(locale, 'product.priceHistoryHeading')}</h3>
			{#if syntheticCount > 0 && hasEnoughHistory}
				<span
					class="inline-flex items-center gap-1 rounded-full border border-amber-border bg-amber-soft px-2 py-0.5 text-[10px] font-medium text-amber-hover"
					title={t(locale, 'product.historyDisclaimer')}
				>
					<Info class="h-3 w-3" />
					{t(locale, 'badge.historicalEstimate')}
				</span>
			{/if}
		</div>
		{#if hasEnoughHistory}
			<div class="inline-flex items-center rounded-lg border border-hairline bg-surface p-0.5">
				{#each RANGES as r}
					<button
						type="button"
						onclick={() => onRangeChange(r.id)}
						class="rounded-md px-2.5 py-1 text-xs font-semibold transition-colors {range === r.id
							? 'bg-amber-brand text-white shadow-xs'
							: 'text-muted hover:bg-linen hover:text-ink'}"
					>
						{t(locale, r.labelKey)}
					</button>
				{/each}
			</div>
		{/if}
	</div>

	<!-- Chart area -->
	{#if chart}
		<div bind:this={containerEl} bind:clientWidth={containerWidth} class="relative select-none">
			<svg
				bind:this={svgEl}
				data-testid="chart-svg"
				viewBox="0 0 {W} {H}"
				width={W}
				height={H}
				class="block h-[164px] w-full overflow-visible"
				role="img"
				aria-label={t(locale, 'product.priceHistoryHeading')}
				onpointermove={handlePointerMove}
				onpointerdown={handlePointerMove}
				onpointerleave={handlePointerLeave}
			>
				<defs>
					<linearGradient id="skops-area-grad" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stop-color="#2D5A4C" stop-opacity="0.18" />
						<stop offset="100%" stop-color="#2D5A4C" stop-opacity="0.01" />
					</linearGradient>
				</defs>

				<!-- Y gridlines & labels -->
				{#each chart.yTicks as tick}
					<line
						x1={PAD_L}
						y1={tick.y}
						x2={W - PAD_R}
						y2={tick.y}
						stroke="#E6E2D8"
						stroke-dasharray="3 3"
						stroke-width="1"
					/>
					<text
						x={PAD_L - 8}
						y={tick.y + 3.5}
						text-anchor="end"
						class="fill-muted text-[10px] font-medium tabular-nums"
					>
						{formatPriceShort(tick.val, locale)}
					</text>
				{/each}

				<!-- Area + line -->
				{#if chart.areaPath}
					<path d={chart.areaPath} fill="url(#skops-area-grad)" />
				{/if}
				<path
					d={chart.linePath}
					fill="none"
					stroke="#2D5A4C"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>

				<!-- Endpoint dot -->
				<circle
					cx={chart.last.x}
					cy={chart.last.y}
					r="3.5"
					fill="#FFFFFF"
					stroke="#2D5A4C"
					stroke-width="2"
				/>

				<!-- X axis labels -->
				{#each chart.xTicks as xt, idx}
					<text
						x={xt.x}
						y={H - 6}
						text-anchor={idx === 0 ? 'start' : idx === chart.xTicks.length - 1 ? 'end' : 'middle'}
						class="fill-subtle text-[10px] font-medium"
					>
						{xt.label}
					</text>
				{/each}

				<!-- Interactive crosshair -->
				{#if activeCoord}
					<line
						x1={activeCoord.x}
						y1={PAD_T}
						x2={activeCoord.x}
						y2={PAD_T + chart.plotH}
						stroke="#B86B1B"
						stroke-dasharray="2 2"
						stroke-width="1.2"
					/>
					<circle
						data-testid="chart-active-dot"
						cx={activeCoord.x}
						cy={activeCoord.y}
						r="5"
						fill="#B86B1B"
						stroke="#FFFFFF"
						stroke-width="2"
					/>
				{/if}
			</svg>

			<!-- Floating edge-aware tooltip -->
			{#if activeCoord && tooltipPos}
				<div
					data-testid="chart-tooltip"
					bind:clientWidth={tooltipWidth}
					bind:clientHeight={tooltipHeight}
					class="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-[11px] shadow-dropdown"
					style="left: {tooltipPos.left.toFixed(1)}px; top: {tooltipPos.top.toFixed(1)}px;"
				>
					<div class="font-semibold text-ink tabular-nums">
						{formatPrice(activeCoord.point.minPriceCents, locale)}
					</div>
					<div class="text-muted">
						{formatDate(activeCoord.point.recordedAt, locale)}
					</div>
					<div class="mt-0.5 flex items-center gap-1.5 text-[10px]">
						{#if activeCoord.point.isSynthetic}
							<span class="rounded bg-amber-soft px-1 text-amber-hover">
								{t(locale, 'badge.historicalEstimate')}
							</span>
						{:else}
							<span class="rounded bg-sage px-1 text-pine">
								{t(locale, 'badge.verifiedSource')}
							</span>
						{/if}
					</div>
				</div>
			{/if}
		</div>
	{:else}
		<div class="flex flex-col items-center justify-center rounded-lg border border-dashed border-hairline-strong bg-surface/60 px-4 py-6 text-center">
			<div class="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-sage text-pine">
				<Info class="h-4.5 w-4.5" />
			</div>
			<div class="text-sm font-bold text-ink">
				{t(locale, 'product.trackingStartedTitle', { date: trackingStartLabel })}
			</div>
			<p class="mt-1 max-w-md text-xs text-muted">
				{t(locale, 'product.trackingStartedBody', { date: trackingStartLabel })}
			</p>
		</div>
	{/if}

	<!-- Stats strip + Alert button -->
	<div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
		<div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
			{#if hasEnoughHistory && minCents !== null}
				<div>
					<span class="text-muted">{t(locale, 'product.historyMin')}: </span>
					<strong class="font-bold text-pine tabular-nums">{formatPrice(minCents, locale)}</strong>
				</div>
			{/if}
			{#if hasEnoughHistory && avgCents !== null}
				<div>
					<span class="text-muted">{t(locale, 'product.historyAvg')}: </span>
					<strong class="font-semibold text-ink tabular-nums">{formatPrice(avgCents, locale)}</strong>
				</div>
			{/if}
			{#if currentPriceCents !== null}
				<div>
					<span class="text-muted">{t(locale, 'product.historyCurrent')}: </span>
					<strong class="font-semibold text-ink tabular-nums">{formatPrice(currentPriceCents, locale)}</strong>
				</div>
			{/if}
			{#if hasEnoughHistory && liveCount > 0}
				<div class="text-[11px] text-subtle">
					{t(locale, 'product.historyLivePoints')}: <span class="tabular-nums font-medium text-pine">{liveCount}</span>
				</div>
			{/if}
		</div>

		<button
			type="button"
			onclick={onAlertClick}
			class="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors {hasAlert
				? 'border-pine bg-sage text-pine hover:bg-sage/80'
				: 'border-hairline-strong bg-surface text-ink hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover'}"
		>
			<Bell class="h-3.5 w-3.5" />
			{hasAlert ? t(locale, 'product.alertActive') : t(locale, 'product.setAlert')}
		</button>
	</div>

	{#if syntheticCount > 0}
		<p class="mt-2 text-[10px] leading-relaxed text-subtle">
			{t(locale, 'product.historyDisclaimer')}
		</p>
	{/if}
</div>
