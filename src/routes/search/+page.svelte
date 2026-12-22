<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n';
	import { Search, SearchX } from '@lucide/svelte';
	import ProductComparisonRow from '$lib/components/ProductComparisonRow.svelte';

	let { data }: { data: PageData } = $props();
	const locale = $derived(data.locale);
	const resultsLabel = $derived(
		data.results.length === 1
			? t(locale, 'search.resultsCountOne', { count: data.results.length })
			: t(locale, 'search.resultsCount', { count: data.results.length })
	);
	const sampleQueries = ['RTX 4070', '27" IPS', 'Ryzen 7', 'DDR5', 'Samsung 990', 'B650'];
</script>

<svelte:head>
	<title>{data.query ? `${data.query} | ${t(locale, 'site.name')}` : `${t(locale, 'search.title')} | ${t(locale, 'site.name')}`}</title>
	<meta name="description" content={t(locale, 'search.metaDescription')} />
</svelte:head>

<div class="mx-auto max-w-[1280px] px-4 py-5 sm:px-6 sm:py-6">
	<div class="mb-4 flex flex-wrap items-end justify-between gap-2">
		<div>
			<h1 class="text-2xl font-extrabold tracking-tight text-ink">
				{#if data.query}
					{t(locale, 'search.resultsFor', { query: data.query })}
				{:else}
					{t(locale, 'search.title')}
				{/if}
			</h1>
			{#if data.query}
				<p class="mt-0.5 text-xs text-muted tabular-nums">{resultsLabel}</p>
			{/if}
		</div>

		{#if data.query}
			<a
				href="/search"
				class="text-xs font-semibold text-amber-brand hover:text-amber-hover hover:underline"
			>
				{t(locale, 'search.clearSearch')}
			</a>
		{/if}
	</div>

	<!-- Category Filter Tabs -->
	{#if data.categoryFacets.length > 1}
		<div class="no-scrollbar mb-4 flex items-center gap-2 overflow-x-auto pb-1">
			<a
				href="/search?q={encodeURIComponent(data.query)}"
				class="shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors {!data.selectedCategory
					? 'border-amber-brand bg-amber-brand text-white'
					: 'border-hairline bg-surface text-ink hover:border-amber-border hover:bg-amber-soft'}"
			>
				{t(locale, 'common.all')} ({data.totalBeforeFilter})
			</a>
			{#each data.categoryFacets as cf}
				<a
					href="/search?q={encodeURIComponent(data.query)}&cat={encodeURIComponent(cf.slug)}"
					class="shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors {data.selectedCategory === cf.slug
						? 'border-amber-brand bg-amber-brand text-white'
						: 'border-hairline bg-surface text-ink hover:border-amber-border hover:bg-amber-soft'}"
				>
					{cf.name} ({cf.count})
				</a>
			{/each}
		</div>
	{/if}

	{#if !data.query}
		<div class="rounded-2xl border border-hairline bg-surface p-10 text-center shadow-card">
			<div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-soft text-amber-brand">
				<Search class="h-6 w-6" />
			</div>
			<h2 class="text-base font-bold text-ink">{t(locale, 'search.trySuggestions')}</h2>
			<div class="mt-4 flex flex-wrap items-center justify-center gap-2">
				{#each sampleQueries as sq}
					<a
						href="/search?q={encodeURIComponent(sq)}"
						class="rounded-full border border-hairline bg-linen/60 px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover"
					>
						{sq}
					</a>
				{/each}
			</div>
			{#if data.popularCategories.length > 0}
				<div class="mt-6 flex flex-wrap items-center justify-center gap-2 border-t border-hairline pt-5">
					{#each data.popularCategories as cat}
						<a
							href="/c/{cat.slug}"
							class="text-xs font-semibold text-amber-brand hover:underline"
						>
							{cat.name}
						</a>
					{/each}
				</div>
			{/if}
		</div>
	{:else if data.results.length === 0}
		<div class="rounded-2xl border border-hairline bg-surface p-12 text-center shadow-card">
			<div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-linen text-muted">
				<SearchX class="h-6 w-6" />
			</div>
			<h2 class="text-base font-bold text-ink">{t(locale, 'search.noResultsTitle')}</h2>
			<p class="mx-auto mt-1 max-w-md text-xs text-muted">{t(locale, 'search.noResultsBody')}</p>
			<div class="mt-4 flex flex-wrap items-center justify-center gap-2">
				{#each sampleQueries as sq}
					<a
						href="/search?q={encodeURIComponent(sq)}"
						class="rounded-full border border-hairline bg-linen/60 px-3 py-1 text-xs font-semibold text-ink hover:border-amber-brand hover:bg-amber-soft"
					>
						{sq}
					</a>
				{/each}
			</div>
		</div>
	{:else}
		<div class="space-y-3">
			{#each data.results as product (product.id)}
				<ProductComparisonRow {product} {locale} />
			{/each}
		</div>
	{/if}
</div>
