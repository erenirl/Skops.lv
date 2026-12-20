<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { Locale } from '$lib/i18n/locales';
	import { t } from '$lib/i18n';

	let {
		children,
		scrollAmount = 440,
		ariaLabel = '',
		locale = 'lv' as Locale
	}: {
		children: Snippet;
		scrollAmount?: number;
		ariaLabel?: string;
		locale?: Locale;
	} = $props();

	let container = $state<HTMLDivElement | null>(null);
	let canLeft = $state(false);
	let canRight = $state(true);

	function updateScrollState() {
		if (!container) return;
		canLeft = container.scrollLeft > 8;
		canRight = container.scrollLeft + container.clientWidth < container.scrollWidth - 8;
	}

	function scrollBy(delta: number) {
		if (!container) return;
		container.scrollBy({ left: delta, behavior: 'smooth' });
	}

	$effect(() => {
		if (container) {
			updateScrollState();
			const observer = new ResizeObserver(updateScrollState);
			observer.observe(container);
			return () => observer.disconnect();
		}
	});
</script>

<div class="relative" role="region" aria-label={ariaLabel}>
	{#if canLeft}
		<button
			type="button"
			onclick={() => scrollBy(-scrollAmount)}
			class="hidden sm:flex absolute top-1/2 -left-3 z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-surface text-ink shadow-dropdown transition-colors hover:border-amber-brand hover:text-amber-brand"
			aria-label={t(locale, 'category.paginationPrev')}
		>
			<ChevronLeft class="h-4.5 w-4.5" />
		</button>
	{/if}

	<div
		bind:this={container}
		onscroll={updateScrollState}
		class="no-scrollbar flex gap-3 overflow-x-auto pb-1.5 scroll-smooth"
	>
		{@render children()}
	</div>

	{#if canRight}
		<button
			type="button"
			onclick={() => scrollBy(scrollAmount)}
			class="hidden sm:flex absolute top-1/2 -right-3 z-20 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-surface text-ink shadow-dropdown transition-colors hover:border-amber-brand hover:text-amber-brand"
			aria-label={t(locale, 'category.paginationNext')}
		>
			<ChevronRight class="h-4.5 w-4.5" />
		</button>
	{/if}
</div>
