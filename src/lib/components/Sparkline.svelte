<script lang="ts">
	import type { SparklinePoint } from '$lib/db/queries';

	let {
		points = [],
		width = 112,
		height = 38,
		strokeColor = '#2D5A4C'
	}: {
		points: SparklinePoint[];
		width?: number;
		height?: number;
		strokeColor?: string;
	} = $props();

	const chartData = $derived.by(() => {
		if (!points || points.length < 2) {
			return null;
		}
		const padX = 4;
		const padY = 5;
		const innerW = width - padX * 2;
		const innerH = height - padY * 2;

		const vals = points.map((p) => p.priceCents);
		const minV = Math.min(...vals);
		const maxV = Math.max(...vals);
		const span = Math.max(maxV - minV, 1);

		const coords = points.map((p, i) => {
			const x = padX + (i / (points.length - 1)) * innerW;
			const y = padY + (1 - (p.priceCents - minV) / span) * innerH;
			return { x, y, point: p };
		});

		const linePath = coords
			.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
			.join(' ');
		const first = coords[0];
		const last = coords[coords.length - 1];
		const areaPath = `${linePath} L${last.x.toFixed(1)},${height - 2} L${first.x.toFixed(1)},${height - 2} Z`;

		const trendDown = last.point.priceCents <= first.point.priceCents;
		return {
			linePath,
			areaPath,
			last,
			stroke: trendDown ? strokeColor : '#B86B1B',
			fill: trendDown ? 'rgba(45, 90, 76, 0.10)' : 'rgba(184, 107, 27, 0.10)'
		};
	});
</script>

{#if chartData}
	<svg
		{width}
		{height}
		viewBox="0 0 {width} {height}"
		class="overflow-visible"
		role="img"
		aria-hidden="true"
	>
		<path d={chartData.areaPath} fill={chartData.fill} />
		<path
			d={chartData.linePath}
			fill="none"
			stroke={chartData.stroke}
			stroke-width="1.75"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
		<circle
			cx={chartData.last.x}
			cy={chartData.last.y}
			r="2.75"
			fill="#FFFFFF"
			stroke={chartData.stroke}
			stroke-width="1.75"
		/>
	</svg>
{:else}
	<div
		class="flex items-center justify-center rounded bg-linen/70 text-[10px] text-subtle"
		style="width: {width}px; height: {height}px;"
	>
		—
	</div>
{/if}
