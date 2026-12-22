<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n';
	import { LOCALES } from '$lib/i18n/locales';
	import { ArrowRight, BarChart3 } from '@lucide/svelte';
	import ProductCard from '$lib/components/ProductCard.svelte';
	import ProductCarousel from '$lib/components/ProductCarousel.svelte';
	import { getCategoryIcon } from '$lib/components/ui-helpers';

	let { data }: { data: PageData } = $props();

	const locale = $derived(data.locale);
	const home = $derived(data.home);
	const childCategories = $derived(
		home.categories.filter((c) => c.parentId !== null).length > 0
			? home.categories.filter((c) => c.parentId !== null)
			: home.categories.filter((c) => c.slug !== 'pc-parts')
	);
	const hasCatalog = $derived(home.stats.productCount > 0);
	const CATEGORY_SVG_SLUGS = new Set(['monitors', 'gpus', 'cpus', 'ram', 'ssds', 'motherboards']);

	const homeJsonLd = $derived.by(() => {
		const siteUrl = data.siteUrl;
		const description = t(locale, 'seo.homeDescription');
		const graph = {
			'@context': 'https://schema.org',
			'@graph': [
				{
					'@type': 'Organization',
					'@id': `${siteUrl}/#organization`,
					name: 'Skops.lv',
					url: siteUrl,
					email: 'info@skops.lv',
					logo: `${siteUrl}/favicon.svg`,
					description,
					contactPoint: {
						'@type': 'ContactPoint',
						contactType: 'customer support',
						email: 'info@skops.lv',
						availableLanguage: ['lv', 'en', 'lt', 'et', 'ru']
					}
				},
				{
					'@type': 'WebSite',
					'@id': `${siteUrl}/#website`,
					name: 'Skops.lv',
					url: siteUrl,
					inLanguage: LOCALES[locale].htmlLang,
					publisher: {
						'@id': `${siteUrl}/#organization`
					}
				}
			]
		};
		return JSON.stringify(graph).replace(/</g, '\\u003c');
	});
</script>

<svelte:head>
	<title>{t(locale, 'seo.homeTitle')}</title>
	<meta name="description" content={t(locale, 'seo.homeDescription')} />
	{@html `<script type="application/ld+json">${homeJsonLd}</script>`}
</svelte:head>

<div class="mx-auto max-w-[1280px] px-4 py-5 sm:px-6 sm:py-7">
	<!-- Akakce-style Hero Headline + Visual Category Tiles -->
	<section class="mb-8">
		<div class="mb-5">
			<h1 class="text-[22px] font-extrabold tracking-tight text-ink sm:text-[26px]">
				{t(locale, 'home.heroTitle')}
			</h1>
			<p class="mt-1 max-w-2xl text-sm text-muted">
				{t(locale, 'home.heroSubtitle')}
			</p>
		</div>

		{#if childCategories.length > 0}
			<nav
				aria-label={t(locale, 'nav.categories')}
				class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6"
			>
				{#each childCategories as cat (cat.slug)}
					<a
						href="/c/{cat.slug}"
						class="skops-card group flex items-center gap-3 rounded-xl p-2.5 transition-all hover:border-amber-brand sm:flex-col sm:gap-2 sm:p-3.5 sm:text-center"
					>
						{#if CATEGORY_SVG_SLUGS.has(cat.slug)}
							<img
								src="/images/categories/{cat.slug}.svg"
								alt={cat.name}
								width="56"
								height="56"
								class="h-12 w-12 shrink-0 rounded-xl transition-transform duration-200 group-hover:scale-105 sm:h-14 sm:w-14"
							/>
						{:else}
							{@const IconComp = getCategoryIcon(cat.slug)}
							<div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-linen text-amber-brand sm:h-14 sm:w-14">
								<IconComp class="h-6 w-6" />
							</div>
						{/if}
						<div class="min-w-0">
							<div class="truncate text-xs font-bold text-ink transition-colors group-hover:text-amber-hover sm:text-[13px]">
								{cat.name}
							</div>
							{#if cat.productCount > 0}
								<div class="mt-0.5 text-[11px] font-medium text-subtle tabular-nums">
									{cat.productCount}
								</div>
							{/if}
						</div>
					</a>
				{/each}
			</nav>
		{/if}
	</section>

	{#if !hasCatalog}
		<!-- Graceful Empty State -->
		<section class="rounded-2xl border border-hairline bg-surface p-10 text-center shadow-card">
			<div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-soft text-amber-brand">
				<BarChart3 class="h-6 w-6" />
			</div>
			<h2 class="text-xl font-extrabold text-ink">{t(locale, 'home.emptyCatalogTitle')}</h2>
			<p class="mx-auto mt-2 max-w-md text-sm text-muted">{t(locale, 'home.emptyCatalogBody')}</p>
		</section>
	{:else}
		<!-- Section 1: Real Price Drops OR Best Multi-Store Savings Fallback -->
		{#if !home.discountsFallbackToSavings && home.discounts.length > 0}
			<section class="mb-9">
				<div class="mb-3 flex items-end justify-between gap-4">
					<div>
						<h2 class="text-[18px] font-extrabold tracking-tight text-ink sm:text-[20px]">
							{t(locale, 'home.sectionDiscounts')}
						</h2>
						<p class="mt-0.5 text-xs text-muted">{t(locale, 'home.sectionDiscountsSub')}</p>
					</div>
					<a
						href="/c/pc-parts?sort=drop_desc"
						class="inline-flex shrink-0 items-center gap-1 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover"
					>
						<span>{t(locale, 'home.viewAll')}</span>
						<ArrowRight class="h-3.5 w-3.5" />
					</a>
				</div>

				<ProductCarousel {locale} ariaLabel={t(locale, 'home.sectionDiscounts')}>
					{#each home.discounts as product (product.id)}
						<div class="w-[202px] shrink-0 sm:w-[214px]">
							<ProductCard {product} {locale} badgeMode="drop" />
						</div>
					{/each}
				</ProductCarousel>
			</section>
		{:else if home.multiStoreSavings.length > 0}
			<section class="mb-9">
				<div class="mb-3 flex items-end justify-between gap-4">
					<div>
						<h2 class="text-[18px] font-extrabold tracking-tight text-ink sm:text-[20px]">
							{t(locale, 'home.sectionMultiStoreSavings')}
						</h2>
						<p class="mt-0.5 text-xs text-muted">{t(locale, 'home.sectionMultiStoreSavingsSub')}</p>
					</div>
					<a
						href="/c/pc-parts?sort=spread_desc"
						class="inline-flex shrink-0 items-center gap-1 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover"
					>
						<span>{t(locale, 'home.viewAll')}</span>
						<ArrowRight class="h-3.5 w-3.5" />
					</a>
				</div>

				<ProductCarousel {locale} ariaLabel={t(locale, 'home.sectionMultiStoreSavings')}>
					{#each home.multiStoreSavings as product (product.id)}
						<div class="w-[202px] shrink-0 sm:w-[214px]">
							<ProductCard {product} {locale} badgeMode="spread" />
						</div>
					{/each}
				</ProductCarousel>
			</section>
		{/if}

		<!-- Section 2: Prices That Make a Difference -->
		{#if !home.discountsFallbackToSavings && home.spreads.length > 0}
			<section class="mb-9">
				<div class="mb-3 flex items-end justify-between gap-4">
					<div>
						<h2 class="text-[18px] font-extrabold tracking-tight text-ink sm:text-[20px]">
							{t(locale, 'home.sectionSpread')}
						</h2>
						<p class="mt-0.5 text-xs text-muted">{t(locale, 'home.sectionSpreadSub')}</p>
					</div>
					<a
						href="/c/pc-parts?sort=spread_desc"
						class="inline-flex shrink-0 items-center gap-1 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover"
					>
						<span>{t(locale, 'home.viewAll')}</span>
						<ArrowRight class="h-3.5 w-3.5" />
					</a>
				</div>

				<ProductCarousel {locale} ariaLabel={t(locale, 'home.sectionSpread')}>
					{#each home.spreads as product (product.id)}
						<div class="w-[202px] shrink-0 sm:w-[214px]">
							<ProductCard {product} {locale} badgeMode="spread" />
						</div>
					{/each}
				</ProductCarousel>
			</section>
		{/if}

		<!-- Section 3: Lowest Priced Products of the Last 6 Months -->
		{#if home.lowest6m.length > 0}
			<section class="mb-9">
				<div class="mb-3 flex items-end justify-between gap-4">
					<div>
						<h2 class="text-[18px] font-extrabold tracking-tight text-ink sm:text-[20px]">
							{t(locale, 'home.sectionLowest6m')}
						</h2>
						<p class="mt-0.5 text-xs text-muted">{t(locale, 'home.sectionLowest6mSub')}</p>
					</div>
					<a
						href="/c/pc-parts?sort=drop_desc"
						class="inline-flex shrink-0 items-center gap-1 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover"
					>
						<span>{t(locale, 'home.viewAll')}</span>
						<ArrowRight class="h-3.5 w-3.5" />
					</a>
				</div>

				<ProductCarousel {locale} ariaLabel={t(locale, 'home.sectionLowest6m')}>
					{#each home.lowest6m as product (product.id)}
						<div class="w-[202px] shrink-0 sm:w-[214px]">
							<ProductCard {product} {locale} badgeMode="lowest6m" />
						</div>
					{/each}
				</ProductCarousel>
			</section>
		{/if}

		<!-- Section 4: Popular Products Grid -->
		{#if home.popular.length > 0}
			<section class="mb-4">
				<div class="mb-3 flex items-end justify-between gap-4">
					<div>
						<h2 class="text-[18px] font-extrabold tracking-tight text-ink sm:text-[20px]">
							{t(locale, 'home.sectionPopular')}
						</h2>
						<p class="mt-0.5 text-xs text-muted">{t(locale, 'home.sectionPopularSub')}</p>
					</div>
					<a
						href="/c/pc-parts?sort=popular"
						class="inline-flex shrink-0 items-center gap-1 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover"
					>
						<span>{t(locale, 'home.viewAll')}</span>
						<ArrowRight class="h-3.5 w-3.5" />
					</a>
				</div>

				<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
					{#each home.popular as product (product.id)}
						<ProductCard {product} {locale} badgeMode="popular" />
					{/each}
				</div>
			</section>
		{/if}
	{/if}
</div>
