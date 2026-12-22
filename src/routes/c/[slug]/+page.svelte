<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageData } from './$types';
	import { formatPrice, formatPriceShort, t } from '$lib/i18n';
	import { LOCALES } from '$lib/i18n/locales';
	import {
		ChevronDown,
		ChevronLeft,
		ChevronRight,
		Heart,
		Home,
		SlidersHorizontal,
		TrendingDown,
		X
	} from '@lucide/svelte';
	import PriceHistogram from '$lib/components/PriceHistogram.svelte';
	import ProductComparisonRow from '$lib/components/ProductComparisonRow.svelte';
	import ProductCarousel from '$lib/components/ProductCarousel.svelte';
	import { getUserState } from '$lib/components/user-state.svelte';
	import { getCategoryIcon, handleImageError, PLACEHOLDER_IMAGE_DATA_URI } from '$lib/components/ui-helpers';
	import { naturalCompare, normalizeSearchText } from '$lib/search/normalize';
	import type { AttributeFacet, AttributeFacetValue, BrandFacet, SortOption, StoreFacet } from '$lib/db/queries';

	let { data }: { data: PageData } = $props();

	const locale = $derived(data.locale);
	const cat = $derived(data.categoryData);
	const filters = $derived(data.activeFilters);
	const userState = getUserState();

	let filterSearch = $state('');
	let minInput = $state<string | number | null>('');
	let maxInput = $state<string | number | null>('');
	let mobileFiltersOpen = $state(false);
	let openFacets = $state<Record<string, boolean>>({});
	let expandedFacets = $state<Record<string, boolean>>({});
	let facetSearch = $state<Record<string, string>>({});

	$effect(() => {
		minInput = filters.minEur;
		maxInput = filters.maxEur;
	});

	function isFacetOpen(key: string): boolean {
		return openFacets[key] ?? true;
	}

	function toggleFacetAccordion(key: string) {
		openFacets = { ...openFacets, [key]: !isFacetOpen(key) };
	}

	function isFacetExpanded(key: string): boolean {
		return expandedFacets[key] ?? false;
	}

	function toggleFacetExpanded(key: string) {
		expandedFacets = { ...expandedFacets, [key]: !isFacetExpanded(key) };
	}

	function getFacetQuery(key: string): string {
		return facetSearch[key] ?? '';
	}

	function setFacetQuery(key: string, value: string) {
		facetSearch = { ...facetSearch, [key]: value };
	}

	function matchesNormalized(label: string, query: string): boolean {
		const qNorm = normalizeSearchText(query);
		if (!qNorm.spaced && !qNorm.compact) return true;
		const lNorm = normalizeSearchText(label);
		if (qNorm.compact && lNorm.compact.includes(qNorm.compact)) return true;
		if (qNorm.spaced && lNorm.spaced.includes(qNorm.spaced)) return true;
		return qNorm.tokens.every((tok) => lNorm.spaced.includes(tok) || lNorm.compact.includes(tok));
	}

	function parseLeadingNumber(raw: string): number {
		const m = raw.replace(',', '.').match(/-?\d+(?:\.\d+)?/);
		return m ? Number(m[0]) : Number.POSITIVE_INFINITY;
	}

	function sortFacetItems<T extends { count: number }>(
		items: T[],
		opts: {
			isSelected: (item: T) => boolean;
			getLabel: (item: T) => string;
			numeric?: boolean;
			expanded: boolean;
			collapsedLimit: number;
		}
	): T[] {
		const copy = [...items];
		copy.sort((a, b) => {
			// Always pin currently selected values at the top
			const selA = opts.isSelected(a);
			const selB = opts.isSelected(b);
			if (selA !== selB) return selA ? -1 : 1;

			if (opts.expanded) {
				if (opts.numeric) {
					const na = parseLeadingNumber(opts.getLabel(a));
					const nb = parseLeadingNumber(opts.getLabel(b));
					if (na !== nb) return na - nb;
				}
				return naturalCompare(opts.getLabel(a), opts.getLabel(b));
			}

			// Collapsed: sort by product count descending (popularity)
			if (b.count !== a.count) return b.count - a.count;
			return naturalCompare(opts.getLabel(a), opts.getLabel(b));
		});

		if (opts.expanded) return copy;
		// Ensure all selected items remain visible even if beyond collapsedLimit
		const selectedCount = copy.filter(opts.isSelected).length;
		return copy.slice(0, Math.max(opts.collapsedLimit, selectedCount));
	}

	function buildUrl(mutator: (sp: URLSearchParams) => void): string {
		const sp = new URLSearchParams(page.url.searchParams);
		sp.delete('page');
		mutator(sp);
		const qs = sp.toString();
		return `${page.url.pathname}${qs ? `?${qs}` : ''}`;
	}

	function navigateWith(mutator: (sp: URLSearchParams) => void) {
		void goto(buildUrl(mutator), { keepFocus: true, noScroll: true });
	}

	function toggleBrand(slug: string) {
		navigateWith((sp) => {
			const current = sp.getAll('brand');
			sp.delete('brand');
			const next = current.includes(slug) ? current.filter((b) => b !== slug) : [...current, slug];
			for (const b of next) sp.append('brand', b);
		});
	}

	function toggleStore(slug: string) {
		navigateWith((sp) => {
			const current = sp.getAll('store');
			sp.delete('store');
			const next = current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug];
			for (const s of next) sp.append('store', s);
		});
	}

	function toggleFamily(family: string) {
		navigateWith((sp) => {
			const current = sp.getAll('family');
			sp.delete('family');
			const next = current.includes(family)
				? current.filter((f) => f !== family)
				: [...current, family];
			for (const f of next) sp.append('family', f);
		});
	}

	function toggleAttr(key: string, value: string) {
		const param = `attr_${key}`;
		navigateWith((sp) => {
			const current = sp.getAll(param);
			sp.delete(param);
			const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
			for (const v of next) sp.append(param, v);
		});
	}

	function applyPriceRange(
		minVal: string | number | null | undefined,
		maxVal: string | number | null | undefined
	) {
		const minStr = String(minVal ?? '').trim();
		const maxStr = String(maxVal ?? '').trim();
		const rawMin = minStr !== '' && Number.isFinite(Number(minStr)) ? Math.max(0, Math.round(Number(minStr))) : null;
		const rawMax = maxStr !== '' && Number.isFinite(Number(maxStr)) ? Math.max(0, Math.round(Number(maxStr))) : null;

		let finalMin = rawMin;
		let finalMax = rawMax;
		if (finalMin !== null && finalMax !== null && finalMin > finalMax) {
			[finalMin, finalMax] = [finalMax, finalMin];
		}

		// Immediately sync inputs & histogram thumbs/bars
		minInput = finalMin !== null ? String(finalMin) : '';
		maxInput = finalMax !== null ? String(finalMax) : '';

		navigateWith((sp) => {
			sp.delete('min');
			sp.delete('max');
			if (finalMin !== null) sp.set('min', String(finalMin));
			if (finalMax !== null) sp.set('max', String(finalMax));
		});
	}

	function toggleInStock() {
		navigateWith((sp) => {
			if (sp.get('inStock') === '1') {
				sp.delete('inStock');
			} else {
				sp.set('inStock', '1');
			}
		});
	}

	function changeSort(nextSort: SortOption) {
		navigateWith((sp) => {
			if (nextSort === 'popular') {
				sp.delete('sort');
			} else {
				sp.set('sort', nextSort);
			}
		});
	}

	function goToPage(targetPage: number) {
		const sp = new URLSearchParams(page.url.searchParams);
		if (targetPage <= 1) {
			sp.delete('page');
		} else {
			sp.set('page', String(targetPage));
		}
		const qs = sp.toString();
		void goto(`${page.url.pathname}${qs ? `?${qs}` : ''}`);
	}

	function clearAllFilters() {
		void goto(page.url.pathname, { keepFocus: true, noScroll: true });
	}

	const activeFilterCount = $derived(
		filters.brands.length +
			filters.stores.length +
			filters.families.length +
			Object.values(filters.attrs).reduce((sum, arr) => sum + arr.length, 0) +
			(filters.minEur ? 1 : 0) +
			(filters.maxEur ? 1 : 0) +
			(filters.inStockOnly ? 1 : 0)
	);

	// Dynamic price range radio presets computed from category quartiles ([q25, q50, q75])
	const pricePresets = $derived.by(() => {
		const q = cat.priceQuartiles ?? [];
		if (q.length === 3 && q[0] > 0 && q[1] > q[0] && q[2] > q[1]) {
			const [q25, q50, q75] = q;
			return [
				{ label: `${t(locale, 'category.to')} ${formatPriceShort(q25 * 100, locale)}`, min: '', max: String(q25) },
				{ label: `${formatPriceShort(q25 * 100, locale)} – ${formatPriceShort(q50 * 100, locale)}`, min: String(q25), max: String(q50) },
				{ label: `${formatPriceShort(q50 * 100, locale)} – ${formatPriceShort(q75 * 100, locale)}`, min: String(q50), max: String(q75) },
				{ label: `${t(locale, 'category.from')} ${formatPriceShort(q75 * 100, locale)}`, min: String(q75), max: '' }
			];
		}
		const maxCents = cat.priceBounds.maxCents;
		if (maxCents <= 0) return [];
		const maxEur = maxCents / 100;
		const step =
			maxEur <= 300 ? 75 : maxEur <= 800 ? 200 : maxEur <= 1600 ? 400 : 600;
		return [
			{ label: `${t(locale, 'category.to')} ${formatPriceShort(step * 100, locale)}`, min: '', max: String(step) },
			{ label: `${formatPriceShort(step * 100, locale)} – ${formatPriceShort(step * 200, locale)}`, min: String(step), max: String(step * 2) },
			{ label: `${formatPriceShort(step * 200, locale)} – ${formatPriceShort(step * 300, locale)}`, min: String(step * 2), max: String(step * 3) },
			{ label: `${t(locale, 'category.from')} ${formatPriceShort(step * 300, locale)}`, min: String(step * 3), max: '' }
		];
	});

	// Filter sidebar search across sellers, brands & attribute facet values
	const matchingStores = $derived.by((): StoreFacet[] => {
		const globalQ = filterSearch.trim();
		const localQ = getFacetQuery('__stores__').trim();
		let list = cat.stores;
		if (globalQ) list = list.filter((s) => matchesNormalized(s.name, globalQ));
		if (localQ) list = list.filter((s) => matchesNormalized(s.name, localQ));
		return list;
	});

	const visibleStores = $derived.by(() => {
		const expanded = isFacetExpanded('__stores__') || Boolean(filterSearch.trim() || getFacetQuery('__stores__').trim());
		return sortFacetItems(matchingStores, {
			isSelected: (s) => filters.stores.includes(s.slug),
			getLabel: (s) => s.name,
			expanded,
			collapsedLimit: 8
		});
	});

	const matchingBrands = $derived.by((): BrandFacet[] => {
		const globalQ = filterSearch.trim();
		const localQ = getFacetQuery('__brands__').trim();
		let list = cat.brands;
		if (globalQ) list = list.filter((b) => matchesNormalized(b.name, globalQ));
		if (localQ) list = list.filter((b) => matchesNormalized(b.name, localQ));
		return list;
	});

	const visibleBrands = $derived.by(() => {
		const expanded = isFacetExpanded('__brands__') || Boolean(filterSearch.trim() || getFacetQuery('__brands__').trim());
		return sortFacetItems(matchingBrands, {
			isSelected: (b) => filters.brands.includes(b.slug),
			getLabel: (b) => b.name,
			expanded,
			collapsedLimit: 8
		});
	});

	function getMatchingAttrValues(facet: AttributeFacet): AttributeFacetValue[] {
		const globalQ = filterSearch.trim();
		const localQ = getFacetQuery(facet.key).trim();
		let list = facet.values;
		if (globalQ && !matchesNormalized(facet.label, globalQ)) {
			list = list.filter((v) => matchesNormalized(`${v.displayValue} ${v.value}`, globalQ));
		}
		if (localQ) {
			list = list.filter((v) => matchesNormalized(`${v.displayValue} ${v.value}`, localQ));
		}
		return list;
	}

	function getVisibleAttrValues(facet: AttributeFacet): AttributeFacetValue[] {
		const list = getMatchingAttrValues(facet);
		const expanded =
			isFacetExpanded(facet.key) || Boolean(filterSearch.trim() || getFacetQuery(facet.key).trim());
		return sortFacetItems(list, {
			isSelected: (v) => (filters.attrs[facet.key] ?? []).includes(v.value),
			getLabel: (v) => (facet.dataType === 'number' ? v.value : v.displayValue),
			numeric: facet.dataType === 'number',
			expanded,
			collapsedLimit: 10
		});
	}

	const filteredAttrFacets = $derived.by(() => {
		const globalQ = filterSearch.trim();
		if (!globalQ) return cat.attributeFacets;
		return cat.attributeFacets.filter(
			(f) => matchesNormalized(f.label, globalQ) || getMatchingAttrValues(f).length > 0
		);
	});

	// 3 quick-pick curated banners matching Akakce Screenshot 2
	const quickPickBanners = $derived.by(() => {
		const picks: Array<{ title: string; subtitle: string; href: string; image: string | null }> = [];
		const sampleProducts = data.reducedProducts.length > 0 ? data.reducedProducts : cat.products;

		for (let i = 0; i < Math.min(cat.quickChips.length, 3); i++) {
			const chip = cat.quickChips[i];
			const sp = new URLSearchParams();
			sp.set(`attr_${chip.key}`, chip.value);
			picks.push({
				title: chip.displayValue,
				subtitle: chip.label,
				href: `${page.url.pathname}?${sp.toString()}`,
				image: sampleProducts[i]?.imageUrl ?? null
			});
		}

		// Fill up to 3 if fewer quick chips exist
		if (picks.length < 3 && cat.subcategories.length > 0) {
			for (const sub of cat.subcategories.slice(0, 3 - picks.length)) {
				picks.push({
					title: sub.name,
					subtitle: `${sub.productCount}`,
					href: `/c/${sub.slug}`,
					image: sampleProducts[picks.length]?.imageUrl ?? null
				});
			}
		} else if (picks.length < 3 && cat.brands.length > 0) {
			for (const b of cat.brands.slice(0, 3 - picks.length)) {
				picks.push({
					title: b.name,
					subtitle: cat.category.name,
					href: `${page.url.pathname}?brand=${encodeURIComponent(b.slug)}`,
					image: sampleProducts[picks.length]?.imageUrl ?? null
				});
			}
		}

		return picks;
	});

	const resultsLabel = $derived(
		cat.total === 1
			? t(locale, 'category.resultsCountOne', { count: cat.total })
			: t(locale, 'category.resultsCount', { count: cat.total })
	);

	const sortOptions: Array<{ value: SortOption; labelKey: string }> = [
		{ value: 'popular', labelKey: 'category.sortPopular' },
		{ value: 'price_asc', labelKey: 'category.sortPriceAsc' },
		{ value: 'price_desc', labelKey: 'category.sortPriceDesc' },
		{ value: 'drop_desc', labelKey: 'category.sortDropDesc' },
		{ value: 'spread_desc', labelKey: 'category.sortSpreadDesc' },
		{ value: 'offers_desc', labelKey: 'category.sortOffersDesc' }
	];

	const categoryMetaTitle = $derived(
		t(locale, 'seo.categoryTitle', {
			category: cat.category.name,
			count: cat.total,
			site: t(locale, 'site.name')
		})
	);

	const categoryMetaDescription = $derived(
		cat.priceBounds.minCents > 0
			? t(locale, 'seo.categoryDescription', {
					category: cat.category.name,
					count: cat.total,
					minPrice: formatPrice(cat.priceBounds.minCents, locale)
				})
			: t(locale, 'seo.categoryDescriptionNoPrice', {
					category: cat.category.name,
					count: cat.total
				})
	);

	const categoryJsonLd = $derived.by(() => {
		const siteUrl = data.siteUrl;
		const categoryUrl = `${siteUrl}/c/${cat.category.slug}`;
		const breadcrumbItems: Array<Record<string, unknown>> = [
			{
				'@type': 'ListItem',
				position: 1,
				name: t(locale, 'category.breadcrumbHome'),
				item: `${siteUrl}/`
			}
		];
		cat.breadcrumbs.forEach((crumb, idx) => {
			breadcrumbItems.push({
				'@type': 'ListItem',
				position: idx + 2,
				name: crumb.name,
				item: `${siteUrl}/c/${crumb.slug}`
			});
		});

		const graph = {
			'@context': 'https://schema.org',
			'@graph': [
				{
					'@type': 'CollectionPage',
					name: cat.category.name,
					description: categoryMetaDescription,
					url: categoryUrl,
					inLanguage: LOCALES[locale].htmlLang,
					mainEntity: {
						'@type': 'ItemList',
						numberOfItems: cat.total,
						itemListElement: cat.products.slice(0, 20).map((p, idx) => ({
							'@type': 'ListItem',
							position: idx + 1,
							name: p.title,
							url: `${siteUrl}/p/${p.slug}`
						}))
					}
				},
				{
					'@type': 'BreadcrumbList',
					itemListElement: breadcrumbItems
				}
			]
		};
		return JSON.stringify(graph).replace(/</g, '\\u003c');
	});
</script>

<svelte:head>
	<title>{categoryMetaTitle}</title>
	<meta name="description" content={categoryMetaDescription} />
	{@html `<script type="application/ld+json">${categoryJsonLd}</script>`}
</svelte:head>

{#snippet filterPanelContent()}
	<div class="space-y-5">
		<!-- Filter header -->
		<div class="flex items-center justify-between">
			<h2 class="text-base font-extrabold text-ink">{t(locale, 'category.filters')}</h2>
			{#if activeFilterCount > 0}
				<button
					type="button"
					onclick={clearAllFilters}
					class="text-[11px] font-semibold text-amber-brand hover:text-amber-hover hover:underline"
				>
					{t(locale, 'category.clearFilters')}
				</button>
			{/if}
		</div>

		<!-- Filter search input -->
		<input
			type="search"
			bind:value={filterSearch}
			placeholder={t(locale, 'category.filters')}
			class="h-9 w-full rounded-lg border border-hairline bg-linen/50 px-3 text-xs text-ink placeholder:text-subtle focus:border-amber-brand focus:bg-surface focus:outline-none"
		/>

		<!-- Price range + interactive histogram -->
		<div class="border-t border-hairline pt-4">
			<h3 class="mb-2 text-xs font-bold text-ink">{t(locale, 'category.priceRange')}</h3>
			<PriceHistogram
				buckets={cat.priceHistogram}
				boundMinCents={cat.priceBounds.minCents}
				boundMaxCents={cat.priceBounds.maxCents}
				scale={cat.priceHistogramScale}
				activeMinCents={filters.minPriceCents}
				activeMaxCents={filters.maxPriceCents}
				previewMinEur={minInput}
				previewMaxEur={maxInput}
				{locale}
				onSelectBucket={(bMin, bMax) =>
					applyPriceRange(String(Math.floor(bMin / 100)), String(Math.ceil(bMax / 100)))}
				onRangePreview={(minStr, maxStr) => {
					minInput = minStr;
					maxInput = maxStr;
				}}
				onRangeCommit={(minStr, maxStr) => applyPriceRange(minStr, maxStr)}
			/>
			<form
				onsubmit={(e) => {
					e.preventDefault();
					applyPriceRange(minInput, maxInput);
				}}
				class="mt-2 flex items-center gap-1.5"
			>
				<input
					type="number"
					min="0"
					bind:value={minInput}
					placeholder={t(locale, 'category.from')}
					aria-label={t(locale, 'category.minPrice')}
					class="h-8 w-full min-w-0 rounded-md border border-hairline bg-surface px-2 text-xs text-ink tabular-nums focus:border-amber-brand focus:outline-none"
				/>
				<input
					type="number"
					min="0"
					bind:value={maxInput}
					placeholder={t(locale, 'category.to')}
					aria-label={t(locale, 'category.maxPrice')}
					class="h-8 w-full min-w-0 rounded-md border border-hairline bg-surface px-2 text-xs text-ink tabular-nums focus:border-amber-brand focus:outline-none"
				/>
				<button
					type="submit"
					class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-ink text-white transition-colors hover:bg-amber-brand"
					aria-label={t(locale, 'category.applyFilters')}
				>
					<ChevronRight class="h-4 w-4" />
				</button>
			</form>

			{#if pricePresets.length > 0}
				<div class="mt-2.5 space-y-1.5 px-0.5">
					{#each pricePresets as preset}
						{@const isActive = filters.minEur === preset.min && filters.maxEur === preset.max}
						<label class="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary hover:text-ink">
							<input
								type="radio"
								name="price-preset"
								checked={isActive}
								onclick={() => applyPriceRange(preset.min, preset.max)}
								class="m-0 h-3.5 w-3.5 shrink-0 accent-amber-brand"
							/>
							<span class="tabular-nums {isActive ? 'font-semibold text-ink' : ''}">{preset.label}</span>
						</label>
					{/each}
				</div>
			{/if}
		</div>

		<!-- In stock only toggle -->
		<div class="border-t border-hairline pt-4">
			<label class="flex cursor-pointer items-center justify-between px-0.5 text-xs font-semibold text-ink">
				<span>{t(locale, 'badge.inStock')}</span>
				<input
					type="checkbox"
					checked={filters.inStockOnly}
					onchange={toggleInStock}
					class="m-0 h-4 w-4 shrink-0 rounded accent-pine"
				/>
			</label>
		</div>

		<!-- Seller / Store checkboxes (disjunctive facet counts) -->
		{#if cat.stores.length > 0}
			<div class="border-t border-hairline pt-4">
				<button
					type="button"
					onclick={() => toggleFacetAccordion('__stores__')}
					class="mb-2 flex w-full items-center justify-between text-left text-xs font-bold text-ink"
				>
					<span>{t(locale, 'category.seller')}</span>
					<ChevronDown
						class="h-3.5 w-3.5 text-subtle transition-transform {isFacetOpen('__stores__') ? 'rotate-180' : ''}"
					/>
				</button>
				{#if isFacetOpen('__stores__')}
					{#if cat.stores.length > 12}
						<input
							type="search"
							value={getFacetQuery('__stores__')}
							oninput={(e) => setFacetQuery('__stores__', (e.currentTarget as HTMLInputElement).value)}
							placeholder={t(locale, 'category.searchInFacet')}
							class="mb-2 h-8 w-full rounded-md border border-hairline bg-linen/50 px-2.5 text-[11px] text-ink placeholder:text-subtle focus:border-amber-brand focus:bg-surface focus:outline-none"
						/>
					{/if}
					<div class="max-h-56 space-y-1.5 overflow-y-auto px-1.5 py-1">
						{#each visibleStores as store (store.slug)}
							{@const checked = filters.stores.includes(store.slug)}
							{@const isDisabled = !checked && store.count === 0}
							<label
								class="flex items-center justify-between gap-2 text-xs {isDisabled
									? 'cursor-not-allowed text-subtle opacity-45'
									: 'cursor-pointer hover:text-ink'}"
							>
								<span class="flex min-w-0 items-center gap-2">
									<input
										type="checkbox"
										{checked}
										disabled={isDisabled}
										onchange={() => toggleStore(store.slug)}
										class="m-0 h-3.5 w-3.5 shrink-0 rounded accent-amber-brand disabled:cursor-not-allowed"
									/>
									<span class="truncate {checked ? 'font-semibold text-ink' : isDisabled ? 'text-subtle' : 'text-ink-secondary'}">
										{store.name}
									</span>
								</span>
								<span class="text-[10px] text-subtle tabular-nums">({store.count})</span>
							</label>
						{/each}
					</div>
					{#if !filterSearch.trim() && !getFacetQuery('__stores__').trim() && matchingStores.length > 8}
						<button
							type="button"
							onclick={() => toggleFacetExpanded('__stores__')}
							class="mt-1.5 px-1.5 text-[11px] font-semibold text-amber-brand hover:underline"
						>
							{isFacetExpanded('__stores__')
								? t(locale, 'category.showLess')
								: t(locale, 'category.showAllCount', { count: matchingStores.length })}
						</button>
					{/if}
				{/if}
			</div>
		{/if}

		<!-- Brand checkboxes -->
		{#if matchingBrands.length > 0 || Boolean(getFacetQuery('__brands__').trim())}
			<div class="border-t border-hairline pt-4">
				<button
					type="button"
					onclick={() => toggleFacetAccordion('__brands__')}
					class="mb-2 flex w-full items-center justify-between text-left text-xs font-bold text-ink"
				>
					<span>{t(locale, 'category.brand')}</span>
					<ChevronDown
						class="h-3.5 w-3.5 text-subtle transition-transform {isFacetOpen('__brands__') ? 'rotate-180' : ''}"
					/>
				</button>
				{#if isFacetOpen('__brands__')}
					{#if cat.brands.length > 12}
						<input
							type="search"
							value={getFacetQuery('__brands__')}
							oninput={(e) => setFacetQuery('__brands__', (e.currentTarget as HTMLInputElement).value)}
							placeholder={t(locale, 'category.searchInFacet')}
							class="mb-2 h-8 w-full rounded-md border border-hairline bg-linen/50 px-2.5 text-[11px] text-ink placeholder:text-subtle focus:border-amber-brand focus:bg-surface focus:outline-none"
						/>
					{/if}
					<div class="max-h-56 space-y-1.5 overflow-y-auto px-1.5 py-1">
						{#each visibleBrands as brand (brand.slug)}
							{@const checked = filters.brands.includes(brand.slug)}
							{@const isDisabled = !checked && brand.count === 0}
							<label
								class="flex items-center justify-between gap-2 text-xs {isDisabled
									? 'cursor-not-allowed text-subtle opacity-45'
									: 'cursor-pointer hover:text-ink'}"
							>
								<span class="flex min-w-0 items-center gap-2">
									<input
										type="checkbox"
										{checked}
										disabled={isDisabled}
										onchange={() => toggleBrand(brand.slug)}
										class="m-0 h-3.5 w-3.5 shrink-0 rounded accent-amber-brand disabled:cursor-not-allowed"
									/>
									<span class="truncate {checked ? 'font-semibold text-ink' : isDisabled ? 'text-subtle' : 'text-ink-secondary'}">
										{brand.name}
									</span>
								</span>
								<span class="text-[10px] text-subtle tabular-nums">({brand.count})</span>
							</label>
						{/each}
					</div>
					{#if !filterSearch.trim() && !getFacetQuery('__brands__').trim() && matchingBrands.length > 8}
						<button
							type="button"
							onclick={() => toggleFacetExpanded('__brands__')}
							class="mt-1.5 px-1.5 text-[11px] font-semibold text-amber-brand hover:underline"
						>
							{isFacetExpanded('__brands__')
								? t(locale, 'category.showLess')
								: t(locale, 'category.showAllCount', { count: matchingBrands.length })}
						</button>
					{/if}
				{/if}
			</div>
		{/if}

		<!-- Dynamic polymorphic attribute facets -->
		{#each filteredAttrFacets as facet (facet.key)}
			{@const totalMatching = getMatchingAttrValues(facet).length}
			{@const visibleVals = getVisibleAttrValues(facet)}
			<div class="border-t border-hairline pt-4">
				<button
					type="button"
					onclick={() => toggleFacetAccordion(facet.key)}
					class="mb-2 flex w-full items-center justify-between text-left text-xs font-bold text-ink"
				>
					<span>{facet.label}</span>
					<ChevronDown
						class="h-3.5 w-3.5 text-subtle transition-transform {isFacetOpen(facet.key) ? 'rotate-180' : ''}"
					/>
				</button>
				{#if isFacetOpen(facet.key)}
					{#if facet.values.length > 12}
						<input
							type="search"
							value={getFacetQuery(facet.key)}
							oninput={(e) => setFacetQuery(facet.key, (e.currentTarget as HTMLInputElement).value)}
							placeholder={t(locale, 'category.searchInFacet')}
							class="mb-2 h-8 w-full rounded-md border border-hairline bg-linen/50 px-2.5 text-[11px] text-ink placeholder:text-subtle focus:border-amber-brand focus:bg-surface focus:outline-none"
						/>
					{/if}
					<div class="max-h-56 space-y-1.5 overflow-y-auto px-1.5 py-1">
						{#each visibleVals as val (val.value)}
							{@const checked = (filters.attrs[facet.key] ?? []).includes(val.value)}
							{@const isDisabled = !checked && val.count === 0}
							<label
								class="flex items-center justify-between gap-2 text-xs {isDisabled
									? 'cursor-not-allowed text-subtle opacity-45'
									: 'cursor-pointer hover:text-ink'}"
							>
								<span class="flex min-w-0 items-center gap-2">
									<input
										type="checkbox"
										{checked}
										disabled={isDisabled}
										onchange={() => toggleAttr(facet.key, val.value)}
										class="m-0 h-3.5 w-3.5 shrink-0 rounded accent-amber-brand disabled:cursor-not-allowed"
									/>
									<span class="truncate {checked ? 'font-semibold text-ink' : isDisabled ? 'text-subtle' : 'text-ink-secondary'}">
										{val.displayValue}
									</span>
								</span>
								<span class="text-[10px] text-subtle tabular-nums">({val.count})</span>
							</label>
						{/each}
					</div>
					{#if !filterSearch.trim() && !getFacetQuery(facet.key).trim() && totalMatching > 10}
						<button
							type="button"
							onclick={() => toggleFacetExpanded(facet.key)}
							class="mt-1.5 px-1.5 text-[11px] font-semibold text-amber-brand hover:underline"
						>
							{isFacetExpanded(facet.key)
								? t(locale, 'category.showLess')
								: t(locale, 'category.showAllCount', { count: totalMatching })}
						</button>
					{/if}
				{/if}
			</div>
		{/each}
	</div>
{/snippet}

<div class="mx-auto max-w-[1280px] px-4 py-4 sm:px-6 sm:py-5">
	<!-- Breadcrumbs -->
	<nav aria-label="Breadcrumb" class="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
		<a href="/" class="inline-flex items-center gap-1 hover:text-amber-brand">
			<Home class="h-3.5 w-3.5" />
			<span>{t(locale, 'category.breadcrumbHome')}</span>
		</a>
		{#each cat.breadcrumbs as crumb, idx}
			<ChevronRight class="h-3.5 w-3.5 text-subtle" />
			{#if idx === cat.breadcrumbs.length - 1}
				<span class="font-semibold text-ink">{crumb.name}</span>
			{:else}
				<a href="/c/{crumb.slug}" class="hover:text-amber-brand">{crumb.name}</a>
			{/if}
		{/each}
	</nav>

	<!-- Category Heading -->
	<div class="mb-5 flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="text-2xl font-extrabold tracking-tight text-ink">{cat.category.name}</h1>
			{#if cat.category.description}
				<p class="mt-0.5 text-xs text-muted">{cat.category.description}</p>
			{/if}
		</div>

		<!-- Mobile filter trigger -->
		<button
			type="button"
			onclick={() => (mobileFiltersOpen = true)}
			class="inline-flex items-center gap-2 rounded-full border border-hairline-strong bg-surface px-4 py-2 text-xs font-semibold text-ink shadow-xs lg:hidden"
		>
			<SlidersHorizontal class="h-3.5 w-3.5 text-amber-brand" />
			<span>{t(locale, 'category.filters')}</span>
			{#if activeFilterCount > 0}
				<span class="rounded-full bg-amber-brand px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
					{activeFilterCount}
				</span>
			{/if}
		</button>
	</div>

	<!-- Subcategory pills (shown on parent category /c/pc-parts) -->
	{#if cat.subcategories.length > 0}
		<div class="no-scrollbar mb-5 flex items-center gap-2 overflow-x-auto pb-1">
			{#each cat.subcategories as sub}
				{@const IconComp = getCategoryIcon(sub.slug)}
				<a
					href="/c/{sub.slug}"
					class="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover"
				>
					<IconComp class="h-3.5 w-3.5 text-amber-brand" />
					<span>{sub.name}</span>
					<span class="text-[10px] text-subtle tabular-nums">{sub.productCount}</span>
				</a>
			{/each}
		</div>
	{/if}

	<!-- Main 2-column layout -->
	<div class="flex items-start gap-5">
		<!-- Left Faceted Sidebar (Desktop) -->
		<aside class="hidden w-[252px] shrink-0 rounded-2xl border border-hairline bg-surface p-4 shadow-card lg:block">
			{@render filterPanelContent()}
		</aside>

		<!-- Right Column -->
		<div class="min-w-0 flex-1 space-y-4">
			<!-- Top 3 Quick-Pick Curated Banners (Screenshot 2) -->
			{#if quickPickBanners.length > 0}
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					{#each quickPickBanners as banner}
						<a
							href={banner.href}
							class="group relative flex h-[78px] items-center justify-between overflow-hidden rounded-xl border border-hairline bg-gradient-to-r from-[#4b4741] to-[#6d675f] px-4 text-white shadow-card transition-all hover:border-amber-brand hover:shadow-card-hover"
						>
							<div class="flex h-14 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-xs">
								<img
									src={banner.image || PLACEHOLDER_IMAGE_DATA_URI}
									alt={banner.title}
									width="64"
									height="56"
									loading="lazy"
									decoding="async"
									referrerpolicy="no-referrer"
									onerror={handleImageError}
									class="h-full w-full object-contain transition-transform group-hover:scale-105"
								/>
							</div>
							<div class="min-w-0 pl-3 text-right">
								<div class="truncate text-sm font-extrabold uppercase tracking-wide">
									{banner.title}
								</div>
								<div class="truncate text-[10px] font-medium text-white/75 uppercase tracking-wider">
									{banner.subtitle}
								</div>
							</div>
						</a>
					{/each}
				</div>
			{/if}

			<!-- Horizontal Brand Wordmark Bar (Screenshot 2) -->
			{#if cat.brands.length > 1}
				<div class="no-scrollbar flex items-center gap-2 overflow-x-auto rounded-xl border border-hairline bg-surface px-3 py-2.5 shadow-card">
					{#each cat.brands.slice(0, 12) as brand}
						{@const active = filters.brands.includes(brand.slug)}
						<button
							type="button"
							onclick={() => toggleBrand(brand.slug)}
							class="shrink-0 rounded-lg border px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider transition-colors {active
								? 'border-amber-brand bg-amber-soft text-amber-hover'
								: 'border-transparent bg-linen/40 text-ink-secondary hover:border-hairline hover:bg-linen hover:text-ink'}"
						>
							{brand.name}
						</button>
					{/each}
				</div>
			{/if}

			<!-- Compact "Reduced Prices" Mini-Carousel (Screenshot 2) -->
			{#if data.reducedProducts.length > 0 && activeFilterCount === 0}
				<div class="rounded-xl border border-hairline bg-surface p-3.5 shadow-card">
					<div class="flex flex-col gap-3 sm:flex-row sm:items-center">
						<div class="shrink-0 sm:w-[118px] sm:pr-2">
							<div class="text-sm font-extrabold leading-snug text-ink">
								{t(locale, 'home.sectionDiscounts')}
							</div>
							<button
								type="button"
								onclick={() => changeSort('drop_desc')}
								class="mt-1 text-[11px] font-semibold text-amber-brand hover:underline"
							>
								{t(locale, 'home.viewAll')}
							</button>
						</div>

						<div class="min-w-0 flex-1">
							<ProductCarousel {locale} scrollAmount={340} ariaLabel={t(locale, 'home.sectionDiscounts')}>
								{#each data.reducedProducts as rp (rp.id)}
									{@const isFav = userState.isFavorited(rp.id)}
									<div class="group relative flex w-[132px] shrink-0 flex-col rounded-lg border border-hairline bg-white p-2 transition-colors hover:border-amber-border">
										<button
											type="button"
											onclick={() => void userState.toggleFavorite(rp.id)}
											class="absolute top-1.5 right-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-surface/90 text-muted shadow-xs hover:text-amber-brand"
											aria-label={isFav ? t(locale, 'product.removeFavorite') : t(locale, 'product.addFavorite')}
										>
											<Heart class="h-3 w-3 {isFav ? 'fill-amber-brand text-amber-brand' : ''}" />
										</button>
										<a href="/p/{rp.slug}" class="mb-1.5 flex h-20 items-center justify-center p-1">
											<img
												src={rp.imageUrl || PLACEHOLDER_IMAGE_DATA_URI}
												alt={t(locale, 'seo.productImageAlt', { title: rp.title })}
												width="116"
												height="80"
												loading="lazy"
												decoding="async"
												referrerpolicy="no-referrer"
												onerror={handleImageError}
												class="h-full w-full object-contain"
											/>
										</a>
										<div class="inline-flex items-center gap-0.5 text-[10px] font-bold text-pine tabular-nums">
											<TrendingDown class="h-3 w-3" />
											{Math.round(rp.priceDropPct)}%
										</div>
										<a href="/p/{rp.slug}" class="text-xs font-extrabold text-ink tabular-nums hover:text-amber-brand">
											{formatPrice(rp.minPriceCents, locale)}
										</a>
									</div>
								{/each}
							</ProductCarousel>
						</div>
					</div>
				</div>
			{/if}

			<!-- Auto-derived Model Family Chips (Track B) -->
			{#if cat.modelFamilies && cat.modelFamilies.length > 0}
				<div class="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
					<span class="shrink-0 text-[11px] font-bold uppercase tracking-wider text-subtle">
						{t(locale, 'category.modelFamilies')}:
					</span>
					{#each cat.modelFamilies as mf (`${mf.attrKey}-${mf.family}`)}
						{@const active = filters.families.includes(mf.family)}
						{@const isDisabled = !active && mf.count === 0}
						<button
							type="button"
							disabled={isDisabled}
							onclick={() => toggleFamily(mf.family)}
							class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors {active
								? 'border-pine bg-sage text-pine'
								: isDisabled
									? 'cursor-not-allowed border-hairline bg-linen/50 text-subtle opacity-45'
									: 'border-hairline bg-surface text-ink shadow-xs hover:border-pine/50 hover:bg-sage/40'}"
						>
							<span>{mf.family}</span>
							<span class="text-[10px] font-bold opacity-70 tabular-nums">({mf.count})</span>
						</button>
					{/each}
				</div>
			{/if}

			<!-- Quick Spec Chips Row (Screenshot 3) -->
			{#if cat.quickChips.length > 0}
				<div class="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
					{#each cat.quickChips as chip}
						{@const active = (filters.attrs[chip.key] ?? []).includes(chip.value)}
						<button
							type="button"
							onclick={() => toggleAttr(chip.key, chip.value)}
							class="flex shrink-0 flex-col rounded-xl border px-3.5 py-2 text-left transition-colors {active
								? 'border-amber-brand bg-amber-soft text-amber-hover'
								: 'border-hairline bg-surface text-ink shadow-xs hover:border-amber-border hover:bg-amber-soft/50'}"
						>
							<span class="text-[10px] font-medium text-subtle leading-tight">{chip.label}</span>
							<span class="text-xs font-bold leading-tight mt-0.5">{chip.displayValue}</span>
						</button>
					{/each}
				</div>
			{/if}

			<!-- Active filter tags + Results count + Sort bar -->
			<div class="flex flex-wrap items-center justify-between gap-3 pt-1">
				<div class="flex flex-wrap items-center gap-2">
					<span class="text-sm font-medium text-muted tabular-nums">
						{resultsLabel}
					</span>

					{#if activeFilterCount > 0}
						<button
							type="button"
							onclick={clearAllFilters}
							class="inline-flex items-center gap-1 rounded-full border border-amber-border bg-amber-soft px-2.5 py-0.5 text-[11px] font-semibold text-amber-hover hover:bg-amber-border/50"
						>
							<X class="h-3 w-3" />
							{t(locale, 'category.clearFilters')}
						</button>
					{/if}
				</div>

				<div class="flex items-center gap-2">
					<label for="cat-sort" class="text-xs font-medium text-muted">
						{t(locale, 'category.sortBy')}:
					</label>
					<select
						id="cat-sort"
						value={cat.sort}
						onchange={(e) => changeSort((e.currentTarget as HTMLSelectElement).value as SortOption)}
						class="h-9 rounded-lg border border-hairline bg-surface px-3 text-xs font-semibold text-ink shadow-xs focus:border-amber-brand focus:outline-none"
					>
						{#each sortOptions as opt}
							<option value={opt.value}>{t(locale, opt.labelKey)}</option>
						{/each}
					</select>
				</div>
			</div>

			<!-- Horizontal Product Comparison Rows (Screenshot 3) -->
			{#if cat.products.length > 0}
				<div class="space-y-3">
					{#each cat.products as product (product.id)}
						<ProductComparisonRow {product} {locale} />
					{/each}
				</div>

				<!-- Pagination -->
				{#if cat.totalPages > 1}
					<nav
						aria-label={t(locale, 'category.paginationPage', { page: cat.page, total: cat.totalPages })}
						class="mt-6 flex items-center justify-center gap-2 pt-2"
					>
						<button
							type="button"
							disabled={cat.page <= 1}
							onclick={() => goToPage(cat.page - 1)}
							class="inline-flex h-9 items-center gap-1 rounded-full border border-hairline bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:text-amber-brand disabled:opacity-40"
						>
							<ChevronLeft class="h-4 w-4" />
							{t(locale, 'category.paginationPrev')}
						</button>
						<span class="px-3 text-xs font-semibold text-muted tabular-nums">
							{t(locale, 'category.paginationPage', { page: cat.page, total: cat.totalPages })}
						</span>
						<button
							type="button"
							disabled={cat.page >= cat.totalPages}
							onclick={() => goToPage(cat.page + 1)}
							class="inline-flex h-9 items-center gap-1 rounded-full border border-hairline bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:text-amber-brand disabled:opacity-40"
						>
							{t(locale, 'category.paginationNext')}
							<ChevronRight class="h-4 w-4" />
						</button>
					</nav>
				{/if}
			{:else}
				<div class="rounded-2xl border border-hairline bg-surface p-12 text-center shadow-card">
					<h2 class="text-base font-bold text-ink">{t(locale, 'category.noResultsTitle')}</h2>
					<p class="mx-auto mt-1 max-w-sm text-xs text-muted">{t(locale, 'category.noResultsBody')}</p>
					{#if activeFilterCount > 0}
						<button
							type="button"
							onclick={clearAllFilters}
							class="mt-4 inline-flex rounded-full bg-amber-brand px-5 py-2 text-xs font-semibold text-white hover:bg-amber-hover"
						>
							{t(locale, 'category.clearFilters')}
						</button>
					{/if}
				</div>
			{/if}
		</div>
	</div>
</div>

<!-- Mobile Filter Drawer -->
{#if mobileFiltersOpen}
	<div class="fixed inset-0 z-50 flex lg:hidden">
		<button
			type="button"
			class="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
			onclick={() => (mobileFiltersOpen = false)}
			aria-label={t(locale, 'nav.close')}
		></button>
		<aside class="relative z-10 flex h-full w-full max-w-[320px] flex-col bg-surface shadow-dropdown">
			<div class="flex items-center justify-between border-b border-hairline px-4 py-3">
				<span class="text-sm font-bold text-ink">{t(locale, 'category.filters')}</span>
				<button
					type="button"
					onclick={() => (mobileFiltersOpen = false)}
					class="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-linen"
					aria-label={t(locale, 'nav.close')}
				>
					<X class="h-4.5 w-4.5" />
				</button>
			</div>
			<div class="flex-1 overflow-y-auto p-4">
				{@render filterPanelContent()}
			</div>
			<div class="border-t border-hairline p-3">
				<button
					type="button"
					onclick={() => (mobileFiltersOpen = false)}
					class="w-full rounded-full bg-amber-brand py-2.5 text-xs font-semibold text-white hover:bg-amber-hover"
				>
					{resultsLabel}
				</button>
			</div>
		</aside>
	</div>
{/if}
