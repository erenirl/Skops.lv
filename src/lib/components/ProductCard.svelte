<script lang="ts">
	import type { ProductCard as ProductCardData } from '$lib/db/queries';
	import type { Locale } from '$lib/i18n/locales';
	import { formatPrice, formatPriceShort, formatRelativeTime, t } from '$lib/i18n';
	import { Bell, Heart, TrendingDown } from '@lucide/svelte';
	import { getUserState } from './user-state.svelte';
	import { handleImageError, PLACEHOLDER_IMAGE_DATA_URI } from './ui-helpers';

	let {
		product,
		locale = 'lv' as Locale,
		badgeMode = 'drop'
	}: {
		product: ProductCardData;
		locale: Locale;
		badgeMode?: 'drop' | 'spread' | 'lowest6m' | 'popular';
	} = $props();

	const userState = getUserState();
	const isFav = $derived(userState.isFavorited(product.id));
	const hasAlert = $derived(userState.hasAlert(product.id));

	const offersLabel = $derived(
		product.offerCount === 1
			? t(locale, 'badge.offersCountOne', { count: product.offerCount })
			: t(locale, 'badge.offersCount', { count: product.offerCount })
	);

	const topBadge = $derived.by(() => {
		if (badgeMode === 'spread' && product.priceSpreadCents > 0) {
			return {
				text: t(locale, 'badge.saveUpTo', {
					amount: formatPriceShort(product.priceSpreadCents, locale)
				}),
				tone: 'sage' as const
			};
		}
		if (badgeMode === 'lowest6m' || (badgeMode === 'popular' && product.isLowest6m)) {
			return {
				text: t(locale, 'badge.lowest6m'),
				tone: 'sage' as const
			};
		}
		if (badgeMode === 'drop' && product.lastDropAt) {
			return {
				text: formatRelativeTime(product.lastDropAt, locale),
				tone: 'sage' as const
			};
		}
		if (product.priceDropPct > 0) {
			return {
				text: t(locale, 'badge.discountPct', { pct: Math.round(product.priceDropPct) }),
				tone: 'sage' as const
			};
		}
		return null;
	});
</script>

<article class="skops-card group relative flex h-full flex-col rounded-xl p-3">
	<!-- Top row: badge left, quick actions right -->
	{#if topBadge}
		<div class="pointer-events-none absolute top-2.5 left-2.5 z-10 max-w-[70%]">
			<span
				class="inline-flex truncate rounded-md px-2 py-0.5 text-[10px] font-semibold {topBadge.tone === 'sage'
					? 'bg-sage text-pine'
					: 'bg-amber-soft text-amber-hover'}"
			>
				{topBadge.text}
			</span>
		</div>
	{/if}

	<div class="absolute top-2 right-2 z-10 flex flex-col gap-1.5">
		<button
			type="button"
			onclick={(e) => {
				e.preventDefault();
				e.stopPropagation();
				void userState.toggleFavorite(product.id);
			}}
			class="flex h-7 w-7 items-center justify-center rounded-full border border-hairline bg-surface/95 shadow-xs transition-colors {isFav
				? 'border-amber-border bg-amber-soft text-amber-brand'
				: 'text-muted hover:border-amber-border hover:text-amber-brand'}"
			aria-label={isFav ? t(locale, 'product.removeFavorite') : t(locale, 'product.addFavorite')}
			title={isFav ? t(locale, 'product.removeFavorite') : t(locale, 'product.addFavorite')}
		>
			<Heart class="h-3.5 w-3.5 {isFav ? 'fill-amber-brand' : ''}" />
		</button>
		<button
			type="button"
			onclick={(e) => {
				e.preventDefault();
				e.stopPropagation();
				userState.openAlertModal(product);
			}}
			class="flex h-7 w-7 items-center justify-center rounded-full border border-hairline bg-surface/95 shadow-xs transition-colors {hasAlert
				? 'border-sage-border bg-sage text-pine'
				: 'text-muted hover:border-sage-border hover:text-pine'}"
			aria-label={hasAlert ? t(locale, 'product.alertActive') : t(locale, 'product.setAlert')}
			title={hasAlert ? t(locale, 'product.alertActive') : t(locale, 'product.setAlert')}
		>
			<Bell class="h-3.5 w-3.5 {hasAlert ? 'fill-pine/20' : ''}" />
		</button>
	</div>

	<!-- Product image link -->
	<a
		href="/p/{product.slug}"
		class="mb-2.5 flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg bg-white p-2"
	>
		<img
			src={product.imageUrl || PLACEHOLDER_IMAGE_DATA_URI}
			alt={t(locale, 'seo.productImageAlt', { title: product.title })}
			width="320"
			height="240"
			loading="lazy"
			decoding="async"
			referrerpolicy="no-referrer"
			onerror={handleImageError}
			class="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
		/>
	</a>

	<!-- Content -->
	<div class="mb-2 h-[38px] overflow-hidden">
		<a
			href="/p/{product.slug}"
			class="line-clamp-2 text-[13px] font-medium leading-[19px] text-ink transition-colors group-hover:text-amber-hover"
		>
			{product.title}
		</a>
	</div>

	<div class="mt-auto">
		<!-- Label + drop indicator -->
		<div class="mb-0.5 flex items-center gap-1.5 text-[11px]">
			<span class="font-medium text-muted">
				{product.isLowest6m ? t(locale, 'badge.lowest6m') : t(locale, 'product.lowestPrice')}
			</span>
			{#if product.priceDropPct > 0}
				<span class="inline-flex items-center gap-0.5 font-bold text-pine tabular-nums">
					<TrendingDown class="h-3 w-3" />
					{Math.round(product.priceDropPct)}%
				</span>
			{/if}
		</div>

		<!-- Bold price + offers count -->
		<div class="flex items-baseline justify-between gap-2">
			<a href="/p/{product.slug}" class="text-[16px] font-extrabold tracking-tight text-ink tabular-nums">
				{formatPrice(product.minPriceCents, locale)}
			</a>
			<a
				href="/p/{product.slug}#offers"
				class="shrink-0 text-[10px] font-semibold text-amber-brand uppercase tracking-wide hover:text-amber-hover hover:underline"
			>
				+{offersLabel}
			</a>
		</div>
	</div>
</article>
