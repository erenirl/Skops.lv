<script lang="ts">
	import type { ProductCard as ProductCardData } from '$lib/db/queries';
	import type { Locale } from '$lib/i18n/locales';
	import { formatPrice, formatPriceShort, t } from '$lib/i18n';
	import { Bell, ExternalLink, Heart, Star, TrendingDown } from '@lucide/svelte';
	import Sparkline from './Sparkline.svelte';
	import StoreLogo from './StoreLogo.svelte';
	import { getUserState } from './user-state.svelte';
	import { handleImageError, PLACEHOLDER_IMAGE_DATA_URI } from './ui-helpers';

	let {
		product,
		locale = 'lv' as Locale
	}: {
		product: ProductCardData;
		locale: Locale;
	} = $props();

	const userState = getUserState();
	const isFav = $derived(userState.isFavorited(product.id));
	const hasAlert = $derived(userState.hasAlert(product.id));
	const top3 = $derived(product.topOffers.slice(0, 3));
</script>

<article class="skops-card group rounded-xl p-4">
	<div class="flex flex-col gap-4 lg:flex-row lg:items-center">
		<!-- Left: Image + drop badge -->
		<a
			href="/p/{product.slug}"
			class="relative flex h-36 w-full shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-2 lg:h-[132px] lg:w-[164px]"
		>
			{#if product.priceDropPct > 0}
				<span class="absolute top-1.5 left-1.5 z-10 inline-flex items-center gap-0.5 rounded-md bg-sage px-1.5 py-0.5 text-[10px] font-bold text-pine tabular-nums">
					<TrendingDown class="h-3 w-3" />
					{Math.round(product.priceDropPct)}%
				</span>
			{:else if product.isLowest6m}
				<span class="absolute top-1.5 left-1.5 z-10 rounded-md bg-sage px-1.5 py-0.5 text-[10px] font-bold text-pine">
					{t(locale, 'badge.lowest6m')}
				</span>
			{/if}
			<img
				src={product.imageUrl || PLACEHOLDER_IMAGE_DATA_URI}
				alt={t(locale, 'seo.productImageAlt', { title: product.title })}
				width="164"
				height="132"
				loading="lazy"
				decoding="async"
				referrerpolicy="no-referrer"
				onerror={handleImageError}
				class="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
			/>
		</a>

		<!-- Middle: Title, specs, rating, Top-3 offers -->
		<div class="flex min-w-0 flex-1 flex-col">
			<div class="mb-1 flex flex-wrap items-center gap-2">
				{#if product.brandName}
					<span class="text-[11px] font-semibold uppercase tracking-wide text-amber-brand">
						{product.brandName}
					</span>
				{/if}
				{#if product.rating > 0 && product.reviewCount > 0}
					<span class="inline-flex items-center gap-0.5 text-[11px] font-medium text-muted tabular-nums">
						<Star class="h-3 w-3 fill-amber-brand text-amber-brand" />
						{product.rating.toFixed(1)}
					</span>
				{/if}
				{#if product.priceSpreadCents > 0 && product.offerCount >= 2}
					<span class="rounded bg-sage px-1.5 py-0.5 text-[10px] font-semibold text-pine tabular-nums">
						{t(locale, 'badge.priceSpread', { amount: formatPriceShort(product.priceSpreadCents, locale) })}
					</span>
				{/if}
			</div>

			<a
				href="/p/{product.slug}"
				class="mb-1.5 line-clamp-2 text-[15px] font-semibold leading-snug text-ink transition-colors hover:text-amber-hover"
			>
				{product.title}
			</a>

			{#if product.keySpecs.length > 0}
				<div class="mb-3 flex flex-wrap items-center gap-1.5">
					{#each product.keySpecs.slice(0, 4) as spec}
						<span class="rounded-md bg-linen px-2 py-0.5 text-[11px] text-ink-secondary">
							<span class="text-subtle">{spec.label}:</span>
							<span class="font-medium">{spec.value}</span>
						</span>
					{/each}
				</div>
			{/if}

			<!-- Top-3 store offers grid (Akakce Screenshot 3) -->
			{#if top3.length > 0}
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
					{#each top3 as offer, idx}
						<div class="flex flex-col rounded-lg border px-2.5 py-2 {idx === 0 ? 'border-amber-border bg-amber-soft/50' : 'border-hairline bg-linen/30'}">
							<div class="min-h-[14px] text-[10px] font-semibold {idx === 0 ? 'text-amber-hover' : 'text-transparent'}">
								{idx === 0 ? t(locale, 'product.bestValueTag') : '.'}
							</div>
							<div class="text-[15px] font-extrabold tracking-tight text-ink tabular-nums">
								{formatPrice(offer.priceCents, locale)}
							</div>
							<div class="mb-1.5 truncate text-[10px] font-medium {offer.shippingCents === 0 ? 'text-pine' : 'text-muted'}">
								{#if offer.shippingCents === 0}
									{t(locale, 'badge.freeShipping')}
								{:else}
									{t(locale, 'badge.plusShipping', { amount: formatPriceShort(offer.shippingCents, locale) })}
								{/if}
							</div>
							<a
								href="/go/{offer.id}"
								target="_blank"
								rel="nofollow noopener"
								class="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-hairline-strong bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover"
								title={offer.storeName}
							>
								<StoreLogo slug={offer.storeSlug} name={offer.storeName} size="sm" />
								<ExternalLink class="h-2.5 w-2.5 shrink-0 text-subtle" />
							</a>
						</div>
					{/each}
				</div>
			{:else}
				<div class="text-sm font-bold text-ink tabular-nums">
					{formatPrice(product.minPriceCents, locale)}
				</div>
			{/if}
		</div>

		<!-- Right column: Heart/Bell + Sparkline + Go to Product CTA -->
		<div class="flex shrink-0 flex-row items-center justify-between gap-3 border-t border-hairline pt-3 lg:w-[152px] lg:flex-col lg:items-end lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
			<div class="flex items-center gap-1.5">
				<button
					type="button"
					onclick={() => void userState.toggleFavorite(product.id)}
					class="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface transition-colors {isFav
						? 'border-amber-border bg-amber-soft text-amber-brand'
						: 'text-muted hover:border-amber-border hover:text-amber-brand'}"
					aria-label={isFav ? t(locale, 'product.removeFavorite') : t(locale, 'product.addFavorite')}
				>
					<Heart class="h-4 w-4 {isFav ? 'fill-amber-brand' : ''}" />
				</button>
				<button
					type="button"
					onclick={() => userState.openAlertModal(product)}
					class="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface transition-colors {hasAlert
						? 'border-sage-border bg-sage text-pine'
						: 'text-muted hover:border-sage-border hover:text-pine'}"
					aria-label={hasAlert ? t(locale, 'product.alertActive') : t(locale, 'product.setAlert')}
				>
					<Bell class="h-4 w-4 {hasAlert ? 'fill-pine/20' : ''}" />
				</button>
			</div>

			<div class="hidden lg:block">
				<Sparkline points={product.sparkline} width={116} height={38} />
			</div>

			<a
				href="/p/{product.slug}"
				class="inline-flex items-center justify-center rounded-full border border-hairline-strong bg-linen/70 px-3.5 py-2 text-center text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-brand hover:text-white lg:w-full"
			>
				{t(locale, 'category.showMoreOffers', { count: product.offerCount })}
			</a>
		</div>
	</div>
</article>
