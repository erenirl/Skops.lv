<script lang="ts">
	type LogoSize = 'sm' | 'md' | 'lg';
	interface LogoDims {
		w: number;
		h: number;
	}

	// Exact integer dimensions matching each tightly cropped SVG's aspect ratio,
	// normalized by optical weight (compact solid badge smaller, open/multi-tier wordmarks larger).
	const STORE_LOGO_DIMS: Record<string, Record<LogoSize, LogoDims>> = {
		m79: { sm: { w: 56, h: 15 }, md: { w: 68, h: 18 }, lg: { w: 83, h: 22 } },
		tet: { sm: { w: 36, h: 17 }, md: { w: 44, h: 21 }, lg: { w: 55, h: 26 } },
		euronics: { sm: { w: 73, h: 17 }, md: { w: 90, h: 21 }, lg: { w: 111, h: 26 } },
		'4shop': { sm: { w: 63, h: 20 }, md: { w: 79, h: 25 }, lg: { w: 98, h: 31 } },
		oreol: { sm: { w: 70, h: 21 }, md: { w: 87, h: 26 }, lg: { w: 107, h: 32 } }
	};

	const SLOT_HEIGHT_CLASS: Record<LogoSize, string> = {
		sm: 'h-[22px]',
		md: 'h-[28px]',
		lg: 'h-[34px]'
	};

	const FALLBACK_DIMS: Record<LogoSize, LogoDims> = {
		sm: { w: 68, h: 18 },
		md: { w: 84, h: 22 },
		lg: { w: 104, h: 28 }
	};

	let {
		slug,
		name,
		size = 'sm'
	}: {
		slug: string;
		name: string;
		size?: LogoSize;
	} = $props();

	let imgFailed = $state(false);
	const normalizedSlug = $derived(slug.toLowerCase().trim());
	const hasLogo = $derived(normalizedSlug in STORE_LOGO_DIMS && !imgFailed);
	const dims = $derived(STORE_LOGO_DIMS[normalizedSlug]?.[size] ?? FALLBACK_DIMS[size]);
	const slotHeightClass = $derived(SLOT_HEIGHT_CLASS[size]);
</script>

{#if hasLogo}
	<span class="inline-flex shrink-0 items-center justify-center {slotHeightClass}">
		<img
			src="/images/stores/{normalizedSlug}.svg"
			alt={name}
			title={name}
			width={dims.w}
			height={dims.h}
			loading="lazy"
			decoding="async"
			onerror={() => (imgFailed = true)}
			style="width: {dims.w}px; height: {dims.h}px;"
			class="block max-w-full shrink-0 object-contain"
		/>
	</span>
{:else}
	<span
		class="inline-flex shrink-0 items-center rounded bg-linen px-1.5 py-0.5 text-[11px] font-bold text-ink"
		title={name}
	>
		{name}
	</span>
{/if}
