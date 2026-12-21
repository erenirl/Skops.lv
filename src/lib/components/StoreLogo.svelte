<script lang="ts">
	const KNOWN_STORE_LOGOS = new Set(['m79', 'tet', '4shop', 'oreol', 'euronics']);

	// Optical height normalization so wide wordmarks match compact badges visually
	const OPTICAL_HEIGHTS: Record<string, { sm: string; md: string }> = {
		tet: { sm: 'h-[15px]', md: 'h-[18px]' },
		'4shop': { sm: 'h-[17px]', md: 'h-[21px]' },
		oreol: { sm: 'h-[17px]', md: 'h-[21px]' },
		m79: { sm: 'h-[18px]', md: 'h-[22px]' },
		euronics: { sm: 'h-[21px]', md: 'h-[26px]' }
	};

	let {
		slug,
		name,
		size = 'sm'
	}: {
		slug: string;
		name: string;
		size?: 'sm' | 'md';
	} = $props();

	let imgFailed = $state(false);
	const normalizedSlug = $derived(slug.toLowerCase().trim());
	const hasLogo = $derived(KNOWN_STORE_LOGOS.has(normalizedSlug) && !imgFailed);
	const wrapperHeightClass = $derived(size === 'md' ? 'h-6' : 'h-5');
	const imgHeightClass = $derived(
		OPTICAL_HEIGHTS[normalizedSlug]?.[size] ?? (size === 'md' ? 'h-5' : 'h-[17px]')
	);
</script>

{#if hasLogo}
	<span class="inline-flex shrink-0 items-center justify-center {wrapperHeightClass}">
		<img
			src="/images/stores/{normalizedSlug}.svg"
			alt={name}
			title={name}
			loading="lazy"
			decoding="async"
			onerror={() => (imgFailed = true)}
			class="w-auto max-w-[118px] shrink-0 object-contain {imgHeightClass}"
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
