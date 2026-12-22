<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageData } from './$types';
	import type { HistoryRange } from '$lib/db/queries';
	import {
		formatDate,
		formatDeliveryLabel,
		formatPrice,
		formatPriceShort,
		formatRelativeTime,
		formatStockLabel,
		t
	} from '$lib/i18n';
	import {
		ArrowUpRight,
		Bell,
		Check,
		ChevronRight,
		ExternalLink,
		Heart,
		Home,
		Share2,
		Star,
		TrendingDown,
		Truck
	} from '@lucide/svelte';
	import PriceHistoryChart from '$lib/components/PriceHistoryChart.svelte';
	import ProductCard from '$lib/components/ProductCard.svelte';
	import ProductCarousel from '$lib/components/ProductCarousel.svelte';
	import ProductGallery from '$lib/components/ProductGallery.svelte';
	import StoreLogo from '$lib/components/StoreLogo.svelte';
	import { getUserState } from '$lib/components/user-state.svelte';
	import { PLACEHOLDER_IMAGE_DATA_URI } from '$lib/components/ui-helpers';

	let { data }: { data: PageData } = $props();

	const locale = $derived(data.locale);
	const detail = $derived(data.detail);
	const product = $derived(detail.product);
	const userState = getUserState();

	let includeShipping = $state(true);
	let copied = $state(false);

	const galleryImages = $derived(
		product.gallery && product.gallery.length > 0
			? product.gallery
			: product.imageUrl
				? [product.imageUrl]
				: [PLACEHOLDER_IMAGE_DATA_URI]
	);

	const sortedOffers = $derived.by(() => {
		const list = [...detail.offers];
		list.sort((a, b) => {
			// In-stock always ranked first
			if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
			const aPrice = includeShipping ? a.totalPriceCents : a.priceCents;
			const bPrice = includeShipping ? b.totalPriceCents : b.priceCents;
			return aPrice - bPrice;
		});
		return list;
	});

	const cheapestOffer = $derived(sortedOffers[0] ?? null);
	const isFav = $derived(userState.isFavorited(product.id));
	const hasAlert = $derived(userState.hasAlert(product.id));

	function handleRangeChange(nextRange: HistoryRange) {
		const sp = new URLSearchParams(page.url.searchParams);
		sp.set('range', nextRange);
		void goto(`${page.url.pathname}?${sp.toString()}`, {
			noScroll: true,
			keepFocus: true
		});
	}

	async function copyShareLink() {
		try {
			await navigator.clipboard.writeText(window.location.href);
			copied = true;
			setTimeout(() => (copied = false), 1800);
		} catch {
			// ignore clipboard errors in restricted contexts
		}
	}
	const lowCents = $derived(product.minPriceCents ?? detail.offers[0]?.priceCents ?? null);
	const highCents = $derived(
		product.maxPriceCents ??
			(detail.offers.length > 0 ? Math.max(...detail.offers.map((o) => o.priceCents)) : lowCents)
	);
	const productMetaTitle = $derived(
		lowCents !== null
			? t(locale, 'seo.productTitle', {
					title: product.title,
					price: formatPrice(lowCents, locale),
					site: t(locale, 'site.name')
				})
			: `${product.title} | ${t(locale, 'site.name')}`
	);
	const productMetaDescription = $derived.by(() => {
		const offersCount = detail.offers.length || product.offerCount;
		const offersLabel =
			offersCount === 1
				? t(locale, 'badge.offersCountOne', { count: offersCount })
				: t(locale, 'badge.offersCount', { count: offersCount });
		if (lowCents !== null && highCents !== null && highCents > lowCents) {
			return t(locale, 'seo.productDescriptionRange', {
				title: product.title,
				min: formatPrice(lowCents, locale),
				max: formatPrice(highCents, locale),
				offers: offersLabel
			});
		}
		if (lowCents !== null) {
			return t(locale, 'seo.productDescriptionSingle', {
				title: product.title,
				min: formatPrice(lowCents, locale),
				offers: offersLabel
			});
		}
		return product.summary || t(locale, 'site.description');
	});
	const productJsonLd = $derived.by(() => {
		const offerList = detail.offers;
		const httpImages = galleryImages.filter((u) => u.startsWith('http'));
		const productUrl = `${data.siteUrl}/p/${product.slug}`;
		const productNode: Record<string, unknown> = {
			'@type': 'Product',
			name: product.title,
			url: productUrl,
			description: productMetaDescription
		};
		if (httpImages.length > 0) {
			productNode.image = httpImages;
		}
		if (product.brandName) {
			productNode.brand = { '@type': 'Brand', name: product.brandName };
		}
		if (product.mpn) productNode.mpn = product.mpn;
		if (product.gtinEan) productNode.gtin = product.gtinEan;
		if (lowCents !== null && offerList.length > 0) {
			productNode.offers = {
				'@type': 'AggregateOffer',
				priceCurrency: 'EUR',
				lowPrice: Number((lowCents / 100).toFixed(2)),
				highPrice: Number(((highCents ?? lowCents) / 100).toFixed(2)),
				offerCount: offerList.length,
				availability: offerList.some((o) => o.inStock)
					? 'https://schema.org/InStock'
					: 'https://schema.org/OutOfStock'
			};
		}
		// Strictly omit aggregateRating / review unless verified real reviews exist
		if (product.reviewCount > 0 && product.rating > 0) {
			productNode.aggregateRating = {
				'@type': 'AggregateRating',
				ratingValue: Number(product.rating.toFixed(1)),
				reviewCount: product.reviewCount
			};
		}

		const breadcrumbItems: Array<Record<string, unknown>> = [
			{
				'@type': 'ListItem',
				position: 1,
				name: t(locale, 'category.breadcrumbHome'),
				item: `${data.siteUrl}/`
			}
		];
		detail.breadcrumbs.forEach((crumb, idx) => {
			breadcrumbItems.push({
				'@type': 'ListItem',
				position: idx + 2,
				name: crumb.name,
				item: `${data.siteUrl}/c/${crumb.slug}`
			});
		});
		breadcrumbItems.push({
			'@type': 'ListItem',
			position: breadcrumbItems.length + 1,
			name: product.title,
			item: productUrl
		});

		const graph = {
			'@context': 'https://schema.org',
			'@graph': [
				productNode,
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
	<title>{productMetaTitle}</title>
	<meta name="description" content={productMetaDescription} />
	{@html `<script type="application/ld+json">${productJsonLd}</script>`}
</svelte:head>

<div class="mx-auto max-w-[1280px] px-4 py-4 sm:px-6 sm:py-5">
	<!-- Breadcrumbs -->
	<nav aria-label="Breadcrumb" class="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
		<a href="/" class="inline-flex items-center gap-1 hover:text-amber-brand">
			<Home class="h-3.5 w-3.5" />
			<span>{t(locale, 'category.breadcrumbHome')}</span>
		</a>
		{#each detail.breadcrumbs as crumb}
			<ChevronRight class="h-3.5 w-3.5 text-subtle" />
			<a href="/c/{crumb.slug}" class="hover:text-amber-brand">{crumb.name}</a>
		{/each}
		<ChevronRight class="h-3.5 w-3.5 text-subtle" />
		<span class="truncate max-w-[260px] font-semibold text-ink">{product.title}</span>
	</nav>

	<!-- Hero 2-Column Product Card (Akakce Screenshot 4) -->
	<section class="mb-6 rounded-2xl border border-hairline bg-surface p-4 shadow-card sm:p-6">
		<div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
			<!-- Left column: Compact multi-image gallery + floating action icons -->
			<div class="lg:col-span-5">
				<ProductGallery images={galleryImages} alt={t(locale, 'seo.productImageAlt', { title: product.title })}>
					{#snippet actions()}
						<button
							type="button"
							onclick={() => void userState.toggleFavorite(product.id)}
							class="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface/95 shadow-xs transition-colors {isFav
								? 'border-amber-border bg-amber-soft text-amber-brand'
								: 'text-muted hover:border-amber-border hover:text-amber-brand'}"
							aria-label={isFav ? t(locale, 'product.removeFavorite') : t(locale, 'product.addFavorite')}
							title={isFav ? t(locale, 'product.removeFavorite') : t(locale, 'product.addFavorite')}
						>
							<Heart class="h-4 w-4 {isFav ? 'fill-amber-brand' : ''}" />
						</button>
						<button
							type="button"
							onclick={() => void copyShareLink()}
							class="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface/95 text-muted shadow-xs transition-colors hover:border-amber-border hover:text-amber-brand"
							aria-label={copied ? t(locale, 'product.linkCopied') : t(locale, 'product.share')}
							title={copied ? t(locale, 'product.linkCopied') : t(locale, 'product.share')}
						>
							{#if copied}
								<Check class="h-4 w-4 text-pine" />
							{:else}
								<Share2 class="h-4 w-4" />
							{/if}
						</button>
						<button
							type="button"
							onclick={() => userState.openAlertModal(product)}
							class="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface/95 shadow-xs transition-colors {hasAlert
								? 'border-sage-border bg-sage text-pine'
								: 'text-muted hover:border-sage-border hover:text-pine'}"
							aria-label={hasAlert ? t(locale, 'product.alertActive') : t(locale, 'product.setAlert')}
							title={hasAlert ? t(locale, 'product.alertActive') : t(locale, 'product.setAlert')}
						>
							<Bell class="h-4 w-4 {hasAlert ? 'fill-pine/20' : ''}" />
						</button>
					{/snippet}
				</ProductGallery>
			</div>

			<!-- Right column: Brand, Title, Cheapest Offer Highlight, Price History Chart -->
			<div class="lg:col-span-7 flex flex-col">
				{#if product.brandName}
					<a
						href="/c/{product.categorySlug}?brand={encodeURIComponent(product.brandSlug ?? '')}"
						class="mb-1 inline-block w-fit text-xs font-bold uppercase tracking-wider text-amber-brand hover:underline"
					>
						{product.brandName}
					</a>
				{/if}

				<h1 class="text-xl font-extrabold leading-snug tracking-tight text-ink sm:text-[23px]">
					{product.title}
				</h1>

				<!-- Badges & rating row -->
				<div class="mt-2.5 flex flex-wrap items-center gap-2">
					{#if product.isLowest6m}
						<span class="rounded-md bg-sage px-2 py-0.5 text-[11px] font-bold text-pine">
							{t(locale, 'badge.lowest6m')}
						</span>
					{:else}
						<span class="rounded-md bg-linen px-2 py-0.5 text-[11px] font-bold text-ink-secondary">
							{t(locale, 'badge.popular')}
						</span>
					{/if}

					{#if product.priceDropPct > 0}
						<span class="inline-flex items-center gap-0.5 rounded-md bg-sage px-2 py-0.5 text-[11px] font-bold text-pine tabular-nums">
							<TrendingDown class="h-3 w-3" />
							{t(locale, 'badge.discountPct', { pct: Math.round(product.priceDropPct) })}
						</span>
					{/if}

					{#if product.rating > 0 && product.reviewCount > 0}
						<span class="inline-flex items-center gap-1 text-xs font-medium text-muted tabular-nums">
							<Star class="h-3.5 w-3.5 fill-amber-brand text-amber-brand" />
							<strong class="text-ink">{product.rating.toFixed(1)}</strong>
							<span>({product.reviewCount})</span>
						</span>
					{/if}
				</div>

				<!-- Cheapest Offer Highlight Block -->
				{#if cheapestOffer}
					<div class="mt-4 rounded-xl border border-amber-border bg-amber-soft/50 p-4">
						<div class="mb-1 text-xs font-semibold text-ink-secondary">
							{t(locale, 'product.offerCountSummary', { count: detail.offers.length })}
						</div>

						<div class="flex flex-wrap items-center gap-x-4 gap-y-3">
							<div>
								<div class="text-3xl font-extrabold tracking-tight text-ink tabular-nums">
									{formatPrice(includeShipping ? cheapestOffer.totalPriceCents : cheapestOffer.priceCents, locale)}
								</div>
								<div class="mt-0.5 flex items-center gap-1.5 text-xs font-semibold {cheapestOffer.shippingCents === 0 || includeShipping ? 'text-pine' : 'text-muted'}">
									<Truck class="h-3.5 w-3.5" />
									{#if cheapestOffer.shippingCents === 0}
										<span>{t(locale, 'badge.freeShipping')}</span>
									{:else if includeShipping}
										<span>{t(locale, 'badge.shippingIncluded')}</span>
									{:else}
										<span>{t(locale, 'badge.plusShipping', { amount: formatPriceShort(cheapestOffer.shippingCents, locale) })}</span>
									{/if}
								</div>
							</div>

							<a
								href="/go/{cheapestOffer.id}"
								target="_blank"
								rel="nofollow noopener"
								class="inline-flex h-11 items-center gap-1.5 rounded-xl bg-amber-brand px-6 text-sm font-bold text-white shadow-xs transition-colors hover:bg-amber-hover"
							>
								<span>{t(locale, 'product.goToStore')}</span>
								<ArrowUpRight class="h-4.5 w-4.5" />
							</a>
						</div>

						<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-amber-border/70 pt-2.5 text-xs text-muted">
							<span class="inline-flex items-center gap-1.5">
								<span>{t(locale, 'product.store')}:</span>
								<StoreLogo slug={cheapestOffer.storeSlug} name={cheapestOffer.storeName} size="sm" />
							</span>
							<span class="font-semibold {cheapestOffer.inStock ? 'text-pine' : 'text-berry'}">
								{formatStockLabel(locale, cheapestOffer.stockStatus, cheapestOffer.stockQty)}
							</span>
							<span class="text-subtle">
								{t(locale, 'product.updatedAgo', {
									time: formatRelativeTime(cheapestOffer.lastScrapedAt, locale)
								})}
							</span>
						</div>

						<!-- Key spec snippet + jump link -->
						{#if detail.specs.length > 0}
							<div class="mt-2.5 text-xs leading-relaxed text-ink-secondary">
								<span class="font-semibold text-ink">{t(locale, 'product.keySpecs')}:</span>
								{detail.specs
									.slice(0, 5)
									.map((s) => `${s.label}: ${s.value}`)
									.join(' · ')}
								<a href="#specs" class="ml-1.5 font-semibold text-amber-brand hover:underline">
									{t(locale, 'product.allSpecs')} →
								</a>
							</div>
						{/if}
					</div>
				{:else}
					<div class="mt-4 rounded-xl border border-hairline bg-linen/50 p-4 text-sm text-muted">
						{t(locale, 'product.noOffers')}
					</div>
				{/if}

				<!-- Inline Interactive SVG Price History Chart (Screenshot 4) -->
				<div class="mt-4">
					<PriceHistoryChart
						points={detail.history.points}
						range={detail.history.range}
						minCents={detail.history.minCents}
						maxCents={detail.history.maxCents}
						avgCents={detail.history.avgCents}
						currentPriceCents={product.minPriceCents}
						liveCount={detail.history.liveCount}
						syntheticCount={detail.history.syntheticCount}
						trackedSince={detail.history.trackedSince}
						{locale}
						{hasAlert}
						onRangeChange={handleRangeChange}
						onAlertClick={() => userState.openAlertModal(product)}
					/>
				</div>
			</div>
		</div>
	</section>

	<!-- Quick Market Prices Strip (Screenshot 4) -->
	{#if sortedOffers.length > 1}
		<section class="mb-6">
			<div class="no-scrollbar flex items-center gap-2.5 overflow-x-auto rounded-xl border border-hairline bg-surface px-4 py-3 shadow-card">
				<span class="shrink-0 text-xs font-bold text-muted">
					{t(locale, 'product.marketOverview')} ({sortedOffers.length})
				</span>
				{#each sortedOffers.slice(0, 6) as offer}
					<a
						href="/go/{offer.id}"
						target="_blank"
						rel="nofollow noopener"
						class="inline-flex shrink-0 items-center gap-2 rounded-lg border border-hairline bg-linen/40 px-3 py-2 text-xs transition-colors hover:border-amber-brand hover:bg-amber-soft"
					>
						<StoreLogo slug={offer.storeSlug} name={offer.storeName} size="sm" />
						<span class="font-extrabold text-ink tabular-nums">
							{formatPrice(includeShipping ? offer.totalPriceCents : offer.priceCents, locale)}
						</span>
						<ArrowUpRight class="h-3.5 w-3.5 text-amber-brand" />
					</a>
				{/each}
			</div>
		</section>
	{/if}

	<!-- All Prices Comparison Table (Screenshot 4) -->
	<section id="offers" class="mb-8">
		<div class="mb-3 flex flex-wrap items-center justify-between gap-3">
			<h2 class="text-lg font-extrabold tracking-tight text-ink">
				{t(locale, 'product.offersHeading')}
				<span class="ml-1 text-sm font-semibold text-muted tabular-nums">({sortedOffers.length})</span>
			</h2>

			<!-- Include Shipping Toggle Switch -->
			<button
				type="button"
				role="switch"
				aria-checked={includeShipping}
				onclick={() => (includeShipping = !includeShipping)}
				class="inline-flex items-center gap-2.5 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink shadow-xs transition-colors hover:border-amber-border"
			>
				<span>{t(locale, 'product.sortTotalPrice')}</span>
				<span
					class="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors {includeShipping
						? 'bg-amber-brand'
						: 'bg-hairline-strong'}"
				>
					<span
						class="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform {includeShipping
							? 'translate-x-[18px]'
							: 'translate-x-[3px]'}"
					></span>
				</span>
			</button>
		</div>

		{#if sortedOffers.length > 0}
			<div class="space-y-2.5">
				{#each sortedOffers as offer, idx (offer.id)}
					{@const displayPrice = includeShipping ? offer.totalPriceCents : offer.priceCents}
					<div
						class="skops-card flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between {idx === 0
							? 'border-amber-border bg-amber-soft/30'
							: ''}"
					>
						<!-- Price & shipping column -->
						<div class="shrink-0 sm:w-[155px]">
							{#if idx === 0}
								<span class="mb-1 inline-flex rounded bg-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
									{includeShipping ? t(locale, 'product.lowestTotalTag') : t(locale, 'product.bestValueTag')}
								</span>
							{/if}
							<div class="text-lg font-extrabold tracking-tight text-ink tabular-nums">
								{formatPrice(displayPrice, locale)}
							</div>
							<div class="text-[11px] font-medium {offer.shippingCents === 0 || includeShipping ? 'text-pine' : 'text-muted'}">
								{#if offer.shippingCents === 0}
									{t(locale, 'badge.freeShipping')}
								{:else if includeShipping}
									{t(locale, 'badge.shippingIncluded')}
								{:else}
									{t(locale, 'badge.plusShipping', { amount: formatPriceShort(offer.shippingCents, locale) })}
								{/if}
							</div>
						</div>

						<!-- Offer title & note -->
						<div class="min-w-0 flex-1">
							<a
								href="/go/{offer.id}"
								target="_blank"
								rel="nofollow noopener"
								class="line-clamp-2 text-sm font-semibold text-ink transition-colors hover:text-amber-hover hover:underline"
							>
								{offer.rawTitle}
							</a>
							{#if formatDeliveryLabel(locale, offer.deliveryMinDays, offer.deliveryMaxDays)}
								<div class="mt-0.5 text-[11px] text-subtle">
									{formatDeliveryLabel(locale, offer.deliveryMinDays, offer.deliveryMaxDays)}
								</div>
							{/if}
						</div>

						<!-- Stock & last updated -->
						<div class="flex shrink-0 flex-row gap-3 text-xs sm:w-[148px] sm:flex-col sm:gap-0.5">
							<span class="font-semibold {offer.inStock ? 'text-pine' : 'text-berry'}">
								{formatStockLabel(locale, offer.stockStatus, offer.stockQty)}
							</span>
							<span class="text-[11px] text-subtle">
								{t(locale, 'product.updatedAgo', {
									time: formatRelativeTime(offer.lastScrapedAt, locale)
								})}
							</span>
						</div>

						<!-- Store logo & optional verified trust rating -->
						<div class="shrink-0 sm:w-[138px]">
							<StoreLogo slug={offer.storeSlug} name={offer.storeName} size="md" />
							{#if offer.storeReviewCount > 0 && offer.storeRating > 0}
								<div class="mt-1 flex items-center gap-1 text-[11px] text-muted tabular-nums">
									<span class="inline-flex items-center gap-0.5 rounded bg-sage px-1.5 py-0.5 font-bold text-pine">
										<Star class="h-2.5 w-2.5 fill-pine" />
										{offer.storeRating.toFixed(1)}
									</span>
									<span>({offer.storeReviewCount})</span>
								</div>
							{/if}
						</div>

						<!-- CTA button -->
						<div class="shrink-0">
							<a
								href="/go/{offer.id}"
								target="_blank"
								rel="nofollow noopener"
								class="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-amber-brand px-5 text-xs font-bold text-white transition-colors hover:bg-amber-hover sm:w-auto"
							>
								<span>{t(locale, 'product.goToStore')}</span>
								<ExternalLink class="h-3.5 w-3.5" />
							</a>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<div class="rounded-xl border border-hairline bg-surface p-8 text-center text-sm text-muted">
				{t(locale, 'product.noOffers')}
			</div>
		{/if}
	</section>

	<!-- Technical Specifications Table -->
	<section id="specs" class="mb-8 rounded-2xl border border-hairline bg-surface p-5 shadow-card">
		<h2 class="mb-4 text-lg font-extrabold tracking-tight text-ink">
			{t(locale, 'product.specsHeading')}
		</h2>
		<div class="grid grid-cols-1 gap-x-8 divide-y divide-hairline md:grid-cols-2">
			<div class="flex items-center justify-between gap-4 py-2.5 text-sm">
				<span class="text-muted">{t(locale, 'product.brand')}</span>
				<span class="font-semibold text-ink">{product.brandName || t(locale, 'common.unknown')}</span>
			</div>
			<div class="flex items-center justify-between gap-4 py-2.5 text-sm">
				<span class="text-muted">{t(locale, 'product.category')}</span>
				<a href="/c/{product.categorySlug}" class="font-semibold text-amber-brand hover:underline">
					{product.categoryName}
				</a>
			</div>
			{#if product.mpn}
				<div class="flex items-center justify-between gap-4 py-2.5 text-sm">
					<span class="text-muted">{t(locale, 'product.mpn')}</span>
					<span class="font-mono text-xs font-semibold text-ink">{product.mpn}</span>
				</div>
			{/if}
			{#if product.gtinEan}
				<div class="flex items-center justify-between gap-4 py-2.5 text-sm">
					<span class="text-muted">{t(locale, 'product.ean')}</span>
					<span class="font-mono text-xs font-semibold text-ink">{product.gtinEan}</span>
				</div>
			{/if}
			{#if detail.history.trackedSince}
				<div class="flex items-center justify-between gap-4 py-2.5 text-sm">
					<span class="text-muted">{t(locale, 'product.trackedSince')}</span>
					<span class="font-semibold text-ink tabular-nums">
						{formatDate(detail.history.trackedSince, locale)}
					</span>
				</div>
			{/if}
			{#each detail.specs as spec}
				<div class="flex items-center justify-between gap-4 py-2.5 text-sm">
					<span class="text-muted">{spec.label}</span>
					<span class="text-right font-semibold text-ink tabular-nums">{spec.value}</span>
				</div>
			{/each}
		</div>
	</section>

	<!-- Related Products Carousel -->
	{#if detail.related.length > 0}
		<section class="mb-4">
			<h2 class="mb-3 text-lg font-extrabold tracking-tight text-ink">
				{t(locale, 'product.relatedHeading')}
			</h2>
			<ProductCarousel {locale} ariaLabel={t(locale, 'product.relatedHeading')}>
				{#each detail.related as rp (rp.id)}
					<div class="w-[202px] shrink-0 sm:w-[214px]">
						<ProductCard product={rp} {locale} badgeMode="popular" />
					</div>
				{/each}
			</ProductCarousel>
		</section>
	{/if}
</div>
