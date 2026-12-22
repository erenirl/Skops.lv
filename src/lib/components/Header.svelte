<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import type { CategorySummary, CountrySummary, ProductCard } from '$lib/db/queries';
	import { LOCALES, SUPPORTED_LOCALES, type Locale } from '$lib/i18n/locales';
	import { formatPrice, t } from '$lib/i18n';
	import {
		Bell,
		CheckCircle2,
		ChevronDown,
		ChevronRight,
		Heart,
		LayoutGrid,
		Search,
		X
	} from '@lucide/svelte';
	import { getUserState } from './user-state.svelte';
	import { getCategoryIcon, handleImageError, PLACEHOLDER_IMAGE_DATA_URI } from './ui-helpers';

	let {
		locale = 'lv' as Locale,
		country = 'LV',
		countries = [],
		categories = [],
		initialQuery = ''
	}: {
		locale: Locale;
		country: string;
		countries: CountrySummary[];
		categories: CategorySummary[];
		initialQuery?: string;
	} = $props();

	const userState = getUserState();
	const CATEGORY_SVG_SLUGS = new Set(['monitors', 'gpus', 'cpus', 'ram', 'ssds', 'motherboards']);

	let searchQuery = $state('');
	let suggestions = $state<ProductCard[]>([]);
	let searchOpen = $state(false);
	let searchLoading = $state(false);
	let catMenuOpen = $state(false);
	let countryMenuOpen = $state(false);
	let switchingLocale = $state(false);

	let debounceTimer: ReturnType<typeof setTimeout> | null = null;
	let searchContainer = $state<HTMLDivElement | null>(null);
	let catContainer = $state<HTMLDivElement | null>(null);
	let countryContainer = $state<HTMLDivElement | null>(null);

	// Keep search input synced when navigating to/from /search
	$effect(() => {
		searchQuery = initialQuery;
	});

	const childCategories = $derived(
		categories.filter((c) => c.parentId !== null).length > 0
			? categories.filter((c) => c.parentId !== null)
			: categories.filter((c) => c.slug !== 'pc-parts')
	);

	const stagedVerticals = $derived([
		{ key: 'nav.verticalLaptops' },
		{ key: 'nav.verticalAppliances' },
		{ key: 'nav.verticalTools' }
	]);

	const quickLinks = $derived([
		{
			headingKey: 'nav.monitors',
			href: '/c/monitors',
			links: [
				{ label: '27"', href: '/c/monitors?attr_screen_size_in=27' },
				{ label: '144 Hz', href: '/c/monitors?attr_refresh_rate_hz=144' },
				{ label: '180 Hz', href: '/c/monitors?attr_refresh_rate_hz=180' },
				{ label: 'IPS', href: '/c/monitors?attr_panel_type=IPS' },
				{ label: 'OLED', href: '/c/monitors?attr_panel_type=OLED' }
			]
		},
		{
			headingKey: 'nav.gpus',
			href: '/c/gpus',
			links: [
				{ label: '16 GB', href: '/c/gpus?attr_vram_gb=16' },
				{ label: '12 GB', href: '/c/gpus?attr_vram_gb=12' },
				{ label: '8 GB', href: '/c/gpus?attr_vram_gb=8' },
				{ label: 'GDDR6', href: '/c/gpus?attr_memory_type=GDDR6' }
			]
		},
		{
			headingKey: 'nav.cpus',
			href: '/c/cpus',
			links: [
				{ label: 'AM5', href: '/c/cpus?attr_socket=AM5' },
				{ label: 'LGA1700', href: '/c/cpus?attr_socket=LGA1700' },
				{ label: 'AM4', href: '/c/cpus?attr_socket=AM4' }
			]
		},
		{
			headingKey: 'nav.ram',
			href: '/c/ram',
			links: [
				{ label: 'DDR5', href: '/c/ram?attr_ram_type=DDR5' },
				{ label: 'DDR4', href: '/c/ram?attr_ram_type=DDR4' },
				{ label: '32 GB', href: '/c/ram?attr_capacity_gb=32' }
			]
		},
		{
			headingKey: 'nav.ssds',
			href: '/c/ssds',
			links: [
				{ label: 'NVMe', href: '/c/ssds?attr_interface_type=NVMe' },
				{ label: '1 TB', href: '/c/ssds?attr_capacity_gb=1000' },
				{ label: '2 TB', href: '/c/ssds?attr_capacity_gb=2000' }
			]
		},
		{
			headingKey: 'nav.motherboards',
			href: '/c/motherboards',
			links: [
				{ label: 'AM5', href: '/c/motherboards?attr_socket=AM5' },
				{ label: 'ATX', href: '/c/motherboards?attr_form_factor=ATX' },
				{ label: 'mATX', href: '/c/motherboards?attr_form_factor=mATX' }
			]
		}
	]);

	function handleSearchInput() {
		const q = searchQuery.trim();
		if (debounceTimer) clearTimeout(debounceTimer);
		if (q.length < 2) {
			suggestions = [];
			searchOpen = false;
			searchLoading = false;
			return;
		}
		searchLoading = true;
		searchOpen = true;
		debounceTimer = setTimeout(async () => {
			try {
				const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=7`);
				if (res.ok) {
					const data = (await res.json()) as { results: ProductCard[] };
					suggestions = data.results ?? [];
				}
			} catch {
				suggestions = [];
			} finally {
				searchLoading = false;
			}
		}, 180);
	}

	function submitSearch(e: SubmitEvent) {
		e.preventDefault();
		const q = searchQuery.trim();
		searchOpen = false;
		if (q) {
			void goto(`/search?q=${encodeURIComponent(q)}`);
		}
	}

	async function switchLocale(nextLocale: Locale) {
		if (nextLocale === locale || switchingLocale) return;
		switchingLocale = true;
		try {
			const res = await fetch('/api/locale', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ locale: nextLocale })
			});
			if (res.ok) {
				const url = new URL(window.location.href);
				if (url.searchParams.has('lang')) {
					url.searchParams.delete('lang');
					await goto(`${url.pathname}${url.search}${url.hash}`, {
						replaceState: true,
						invalidateAll: true,
						noScroll: true,
						keepFocus: true
					});
				} else {
					await invalidateAll();
				}
			}
		} finally {
			switchingLocale = false;
		}
	}

	function handleWindowClick(e: MouseEvent) {
		const target = e.target as Node;
		if (searchContainer && !searchContainer.contains(target)) {
			searchOpen = false;
		}
		if (catContainer && !catContainer.contains(target)) {
			catMenuOpen = false;
		}
		if (countryContainer && !countryContainer.contains(target)) {
			countryMenuOpen = false;
		}
	}

	function handleWindowKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			catMenuOpen = false;
			countryMenuOpen = false;
			searchOpen = false;
		}
	}
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

<header class="sticky top-0 z-40 border-b border-hairline bg-surface/95 backdrop-blur-md">
	<div class="relative mx-auto flex h-16 max-w-[1280px] items-center gap-1.5 px-3 sm:gap-3.5 sm:px-6">
		<!-- Brand Wordmark -->
		<a
			href="/"
			class="flex shrink-0 items-center gap-1 text-[21px] font-extrabold tracking-tight text-ink sm:text-[23px]"
			aria-label={t(locale, 'site.name')}
		>
			<span>skops<span class="font-semibold text-muted">.lv</span></span>
			<CheckCircle2 class="h-5 w-5 fill-amber-brand text-white -mt-2" strokeWidth={2.5} />
		</a>

		<!-- Baltic Amber Categories Visual Mega-Menu Trigger -->
		<div bind:this={catContainer} class="shrink-0">
			<button
				type="button"
				onclick={() => {
					catMenuOpen = !catMenuOpen;
					countryMenuOpen = false;
				}}
				class="inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-brand px-3 text-sm font-semibold text-white transition-colors hover:bg-amber-hover sm:px-4"
				aria-expanded={catMenuOpen}
				aria-haspopup="true"
			>
				<LayoutGrid class="h-4 w-4 sm:hidden" />
				<span class="hidden sm:inline">{t(locale, 'nav.categories')}</span>
				<ChevronDown class="h-4 w-4 transition-transform {catMenuOpen ? 'rotate-180' : ''}" />
			</button>

			{#if catMenuOpen}
				<div
					class="absolute left-4 right-4 top-[calc(100%+4px)] z-50 overflow-hidden rounded-2xl border border-hairline bg-surface shadow-dropdown sm:left-6 sm:right-6 lg:max-w-[1040px]"
				>
					<div class="grid grid-cols-1 lg:grid-cols-[224px_1fr_250px]">
						<!-- Left Rail: Active & Staged Verticals -->
						<div class="border-b border-hairline bg-linen/55 p-2.5 lg:border-b-0 lg:border-r">
							<a
								href="/c/pc-parts"
								onclick={() => (catMenuOpen = false)}
								class="flex items-center justify-between rounded-xl bg-surface px-3 py-2.5 text-xs font-bold text-amber-brand shadow-xs"
							>
								<span>{t(locale, 'nav.pcParts')}</span>
								<ChevronRight class="h-3.5 w-3.5" />
							</a>

							<div class="mt-3 px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-subtle">
								{t(locale, 'nav.comingSoonCategories')}
							</div>
							<ul class="space-y-0.5">
								{#each stagedVerticals as v}
									<li class="flex items-center justify-between rounded-lg px-3 py-2 text-xs text-muted/80">
										<span>{t(locale, v.key)}</span>
										<span class="rounded-full bg-linen-deep px-1.5 py-0.5 text-[9px] font-semibold text-subtle">
											{t(locale, 'footer.comingSoon')}
										</span>
									</li>
								{/each}
							</ul>
						</div>

						<!-- Center Visual Tile Grid: 6 Bespoke Local SVG Categories -->
						<div class="p-4 sm:p-5">
							<div class="mb-3 flex items-center justify-between">
								<span class="text-xs font-bold uppercase tracking-wider text-subtle">
									{t(locale, 'nav.featuredCategories')}
								</span>
								<a
									href="/c/pc-parts"
									onclick={() => (catMenuOpen = false)}
									class="text-xs font-semibold text-amber-brand hover:underline"
								>
									{t(locale, 'nav.allCategories')} →
								</a>
							</div>

							<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
								{#each childCategories as cat (cat.slug)}
									<a
										href="/c/{cat.slug}"
										onclick={() => (catMenuOpen = false)}
										class="group flex flex-col items-center rounded-xl border border-hairline/80 bg-surface px-2 py-3 text-center transition-all hover:border-amber-border hover:bg-amber-soft/45 hover:shadow-xs"
									>
										{#if CATEGORY_SVG_SLUGS.has(cat.slug)}
											<img
												src="/images/categories/{cat.slug}.svg"
												alt={cat.name}
												width="60"
												height="60"
												class="mb-2 h-[60px] w-[60px] rounded-xl transition-transform duration-200 group-hover:scale-105"
											/>
										{:else}
											{@const IconComp = getCategoryIcon(cat.slug)}
											<div class="mb-2 flex h-[60px] w-[60px] items-center justify-center rounded-xl bg-linen text-amber-brand">
												<IconComp class="h-6 w-6" />
											</div>
										{/if}
										<div class="text-xs font-bold leading-snug text-ink group-hover:text-amber-hover">
											{cat.name}
										</div>
										<div class="mt-0.5 text-[10px] font-medium text-subtle tabular-nums">
											{cat.productCount}
										</div>
									</a>
								{/each}
							</div>
						</div>

						<!-- Right Column: Quick Pre-Filtered Spec Links -->
						<div class="hidden border-l border-hairline bg-linen/30 p-4 lg:block">
							<div class="mb-3 text-xs font-bold uppercase tracking-wider text-subtle">
								{t(locale, 'nav.quickLinks')}
							</div>
							<div class="space-y-3">
								{#each quickLinks as group}
									<div>
										<a
											href={group.href}
											onclick={() => (catMenuOpen = false)}
											class="text-xs font-bold text-amber-brand hover:underline"
										>
											{t(locale, group.headingKey)}
										</a>
										<div class="mt-1 flex flex-wrap gap-x-2.5 gap-y-1">
											{#each group.links as lnk}
												<a
													href={lnk.href}
													onclick={() => (catMenuOpen = false)}
													class="text-[11px] font-medium text-ink-secondary transition-colors hover:text-amber-brand"
												>
													{lnk.label}
												</a>
											{/each}
										</div>
									</div>
								{/each}
							</div>
						</div>
					</div>
				</div>
			{/if}
		</div>

		<!-- Search bar with live FTS5 autocomplete -->
		<div bind:this={searchContainer} class="relative min-w-0 flex-1 max-w-[540px]">
			<form onsubmit={submitSearch} class="relative flex items-center">
				<input
					type="search"
					bind:value={searchQuery}
					oninput={handleSearchInput}
					onfocus={() => {
						if (searchQuery.trim().length >= 2) searchOpen = true;
					}}
					placeholder={t(locale, 'nav.searchPlaceholder')}
					aria-label={t(locale, 'nav.searchPlaceholder')}
					autocomplete="off"
					class="h-10 w-full rounded-lg border border-hairline bg-linen/70 pl-3.5 pr-11 text-sm text-ink placeholder:text-subtle transition-colors focus:border-amber-brand focus:bg-surface focus:outline-none"
				/>
				{#if searchQuery}
					<button
						type="button"
						onclick={() => {
							searchQuery = '';
							suggestions = [];
							searchOpen = false;
						}}
						class="absolute right-9 flex h-6 w-6 items-center justify-center rounded-full text-subtle hover:bg-linen-deep hover:text-ink"
						aria-label={t(locale, 'search.clearSearch')}
					>
						<X class="h-3.5 w-3.5" />
					</button>
				{/if}
				<button
					type="submit"
					class="absolute right-2 flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-amber-soft hover:text-amber-brand"
					aria-label={t(locale, 'nav.searchButton')}
				>
					<Search class="h-4.5 w-4.5" />
				</button>
			</form>

			{#if searchOpen && searchQuery.trim().length >= 2}
				<div class="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-hairline bg-surface shadow-dropdown">
					{#if searchLoading}
						<div class="px-4 py-3 text-xs text-muted">{t(locale, 'common.loading')}</div>
					{:else if suggestions.length > 0}
						<div class="border-b border-hairline bg-linen/40 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-subtle">
							{t(locale, 'search.suggestionsHeading')}
						</div>
						<ul class="divide-y divide-hairline">
							{#each suggestions as item}
								<li>
									<a
										href="/p/{item.slug}"
										onclick={() => (searchOpen = false)}
										class="flex items-center gap-3 px-3 py-2 transition-colors hover:bg-amber-soft/60"
									>
										<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-hairline bg-white p-1">
											<img
												src={item.imageUrl || PLACEHOLDER_IMAGE_DATA_URI}
												alt={item.title}
												width="40"
												height="40"
												loading="lazy"
												decoding="async"
												referrerpolicy="no-referrer"
												onerror={handleImageError}
												class="h-full w-full object-contain"
											/>
										</div>
										<div class="min-w-0 flex-1">
											<div class="truncate text-xs font-semibold text-ink">{item.title}</div>
											<div class="truncate text-[11px] text-subtle">{item.categoryName}</div>
										</div>
										<div class="shrink-0 text-right">
											<div class="text-xs font-extrabold text-ink tabular-nums">
												{formatPrice(item.minPriceCents, locale)}
											</div>
											<div class="text-[10px] text-pine tabular-nums">
												{item.offerCount === 1
													? t(locale, 'badge.offersCountOne', { count: item.offerCount })
													: t(locale, 'badge.offersCount', { count: item.offerCount })}
											</div>
										</div>
									</a>
								</li>
							{/each}
						</ul>
						<a
							href="/search?q={encodeURIComponent(searchQuery.trim())}"
							onclick={() => (searchOpen = false)}
							class="block bg-linen/60 px-3 py-2 text-center text-xs font-semibold text-amber-brand transition-colors hover:bg-amber-soft hover:text-amber-hover"
						>
							{t(locale, 'search.viewAllResults')}
						</a>
					{:else}
						<div class="px-4 py-4 text-center text-xs text-muted">
							{t(locale, 'search.noResultsTitle')}
						</div>
					{/if}
				</div>
			{/if}
		</div>

		<!-- Right cluster: Country badge, 1-click Language switcher, Favorites, Alerts -->
		<div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
			<!-- Baltic Market Selector (LV active, LT/EE coming soon) -->
			<div bind:this={countryContainer} class="relative hidden lg:block">
				<button
					type="button"
					onclick={() => {
						countryMenuOpen = !countryMenuOpen;
						catMenuOpen = false;
					}}
					class="inline-flex h-8 items-center gap-1 rounded-full border border-hairline bg-linen/60 px-2.5 text-xs font-bold text-ink transition-colors hover:border-amber-border hover:bg-amber-soft"
					aria-label={t(locale, 'nav.countries')}
				>
					<span class="h-1.5 w-1.5 rounded-full bg-pine"></span>
					<span>{country}</span>
					<ChevronDown class="h-3 w-3 text-subtle" />
				</button>

				{#if countryMenuOpen}
					<div class="absolute right-0 top-[calc(100%+6px)] z-50 w-44 rounded-xl border border-hairline bg-surface p-1.5 shadow-dropdown">
						<div class="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-subtle">
							{t(locale, 'nav.countries')}
						</div>
						{#each countries as c}
							<div
								class="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs {c.isActive
									? 'bg-sage/60 font-semibold text-ink'
									: 'text-subtle'}"
								title={c.isActive ? t(locale, 'nav.countryActive') : t(locale, 'footer.comingSoon')}
							>
								<span>{c.code} · {c.currency}</span>
								<span
									class="rounded-full px-1.5 py-0.5 text-[10px] font-semibold {c.isActive
										? 'bg-pine text-white'
										: 'bg-linen text-muted'}"
								>
									{c.isActive ? t(locale, 'nav.countryActive') : t(locale, 'nav.countrySoon')}
								</span>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<!-- 1-Click Language Switcher (LV | EN | LT | ET | RU) -->
			<div
				class="hidden items-center rounded-lg border border-hairline bg-linen/60 p-0.5 md:inline-flex"
				role="group"
				aria-label={t(locale, 'nav.language')}
			>
				{#each SUPPORTED_LOCALES as code}
					<button
						type="button"
						disabled={switchingLocale}
						onclick={() => void switchLocale(code)}
						class="rounded-md px-2 py-1 text-[11px] font-bold transition-colors {locale === code
							? 'bg-surface text-amber-brand shadow-xs'
							: 'text-muted hover:text-ink'}"
						title={LOCALES[code].nativeLabel}
						aria-pressed={locale === code}
					>
						{LOCALES[code].shortCode}
					</button>
				{/each}
			</div>

			<!-- Compact mobile language select -->
			<select
				value={locale}
				onchange={(e) => void switchLocale((e.currentTarget as HTMLSelectElement).value as Locale)}
				aria-label={t(locale, 'nav.language')}
				class="h-8 rounded-lg border border-hairline bg-linen/70 px-1.5 text-[11px] font-bold text-ink md:hidden"
			>
				{#each SUPPORTED_LOCALES as code}
					<option value={code}>{LOCALES[code].shortCode}</option>
				{/each}
			</select>

			<!-- Favorites button -->
			<button
				type="button"
				onclick={() => userState.openFavoritesDrawer()}
				class="relative flex h-8 w-8 items-center justify-center rounded-full border border-transparent text-ink transition-colors hover:border-hairline hover:bg-linen sm:h-9 sm:w-9"
				aria-label={t(locale, 'nav.favorites')}
				title={t(locale, 'nav.favorites')}
			>
				<Heart class="h-4.5 w-4.5 sm:h-5 sm:w-5" />
				{#if userState.favoriteIds.length > 0}
					<span class="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-brand px-1 text-[10px] font-bold text-white tabular-nums">
						{userState.favoriteIds.length}
					</span>
				{/if}
			</button>

			<!-- Alerts button -->
			<button
				type="button"
				onclick={() => userState.openAlertsDrawer()}
				class="relative flex h-8 w-8 items-center justify-center rounded-full border border-transparent text-ink transition-colors hover:border-hairline hover:bg-linen sm:h-9 sm:w-9"
				aria-label={t(locale, 'nav.alerts')}
				title={t(locale, 'nav.alerts')}
			>
				<Bell class="h-4.5 w-4.5 sm:h-5 sm:w-5" />
				{#if userState.alerts.length > 0}
					<span class="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-pine px-1 text-[10px] font-bold text-white tabular-nums">
						{userState.alerts.length}
					</span>
				{/if}
			</button>
		</div>
	</div>
</header>
