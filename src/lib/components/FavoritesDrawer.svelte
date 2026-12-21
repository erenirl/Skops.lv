<script lang="ts">
	import type { Locale } from '$lib/i18n/locales';
	import { formatPrice, t } from '$lib/i18n';
	import { Heart, Trash2, TrendingDown, X } from '@lucide/svelte';
	import { getUserState } from './user-state.svelte';
	import { handleImageError, PLACEHOLDER_IMAGE_DATA_URI } from './ui-helpers';

	let { locale = 'lv' as Locale }: { locale: Locale } = $props();
	const userState = getUserState();
</script>

{#if userState.favoritesOpen}
	<div class="fixed inset-0 z-50 flex justify-end">
		<button
			type="button"
			class="fixed inset-0 bg-ink/35 backdrop-blur-[1px]"
			onclick={() => userState.closeDrawers()}
			aria-label={t(locale, 'favorites.close')}
		></button>

		<div
			class="relative z-10 flex h-full w-full max-w-[400px] flex-col border-l border-hairline bg-surface shadow-dropdown"
			role="dialog"
			aria-modal="true"
			aria-label={t(locale, 'favorites.title')}
		>
			<div class="flex items-center justify-between border-b border-hairline px-5 py-4">
				<div>
					<h2 class="flex items-center gap-2 text-base font-bold text-ink">
						<Heart class="h-4.5 w-4.5 fill-amber-brand text-amber-brand" />
						{t(locale, 'favorites.title')}
					</h2>
					<p class="mt-0.5 text-xs text-muted">
						{t(locale, 'favorites.countLabel', { count: userState.favoriteItems.length })}
					</p>
				</div>
				<button
					type="button"
					onclick={() => userState.closeDrawers()}
					class="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-linen hover:text-ink"
					aria-label={t(locale, 'favorites.close')}
				>
					<X class="h-4.5 w-4.5" />
				</button>
			</div>

			<div class="flex-1 overflow-y-auto p-4">
				{#if userState.favoritesLoading && userState.favoriteItems.length === 0}
					<div class="py-12 text-center text-sm text-muted">{t(locale, 'common.loading')}</div>
				{:else if userState.favoriteItems.length === 0}
					<div class="flex flex-col items-center justify-center py-14 text-center">
						<div class="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-soft text-amber-brand">
							<Heart class="h-6 w-6" />
						</div>
						<h3 class="text-sm font-bold text-ink">{t(locale, 'favorites.emptyTitle')}</h3>
						<p class="mt-1 max-w-[240px] text-xs text-muted">{t(locale, 'favorites.emptyBody')}</p>
						<a
							href="/c/pc-parts"
							onclick={() => userState.closeDrawers()}
							class="mt-4 inline-flex rounded-full bg-amber-brand px-4 py-2 text-xs font-semibold text-white hover:bg-amber-hover"
						>
							{t(locale, 'favorites.browseCategories')}
						</a>
					</div>
				{:else}
					<ul class="space-y-2.5">
						{#each userState.favoriteItems as item (item.productId)}
							<li class="flex gap-3 rounded-xl border border-hairline bg-linen/30 p-2.5">
								<a
									href="/p/{item.product.slug}"
									onclick={() => userState.closeDrawers()}
									class="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-hairline bg-white p-1"
								>
									<img
										src={item.product.imageUrl || PLACEHOLDER_IMAGE_DATA_URI}
										alt={item.product.title}
										loading="lazy"
										decoding="async"
										referrerpolicy="no-referrer"
										onerror={handleImageError}
										class="h-full w-full object-contain"
									/>
								</a>
								<div class="flex min-w-0 flex-1 flex-col">
									<a
										href="/p/{item.product.slug}"
										onclick={() => userState.closeDrawers()}
										class="line-clamp-2 text-xs font-semibold text-ink hover:text-amber-brand"
									>
										{item.product.title}
									</a>
									<div class="mt-auto flex items-center justify-between pt-1.5">
										<div class="flex items-center gap-1.5">
											<span class="text-sm font-extrabold text-ink tabular-nums">
												{formatPrice(item.product.minPriceCents, locale)}
											</span>
											{#if item.product.priceDropPct > 0}
												<span class="inline-flex items-center gap-0.5 rounded bg-sage px-1.5 py-0.5 text-[10px] font-bold text-pine tabular-nums">
													<TrendingDown class="h-2.5 w-2.5" />
													{Math.round(item.product.priceDropPct)}%
												</span>
											{/if}
										</div>
										<button
											type="button"
											onclick={() => void userState.toggleFavorite(item.productId)}
											class="rounded-md p-1 text-subtle hover:bg-berry-soft hover:text-berry"
											aria-label={t(locale, 'favorites.remove')}
											title={t(locale, 'favorites.remove')}
										>
											<Trash2 class="h-3.5 w-3.5" />
										</button>
									</div>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
	</div>
{/if}
