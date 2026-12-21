<script lang="ts">
	import type { Locale } from '$lib/i18n/locales';
	import { formatPrice, formatRelativeTime, t } from '$lib/i18n';
	import { Bell, CheckCircle2, Trash2, X } from '@lucide/svelte';
	import { getUserState } from './user-state.svelte';
	import { handleImageError, PLACEHOLDER_IMAGE_DATA_URI } from './ui-helpers';

	let { locale = 'lv' as Locale }: { locale: Locale } = $props();
	const userState = getUserState();
</script>

{#if userState.alertsOpen}
	<div class="fixed inset-0 z-50 flex justify-end">
		<button
			type="button"
			class="fixed inset-0 bg-ink/35 backdrop-blur-[1px]"
			onclick={() => userState.closeDrawers()}
			aria-label={t(locale, 'alert.close')}
		></button>

		<div
			class="relative z-10 flex h-full w-full max-w-[400px] flex-col border-l border-hairline bg-surface shadow-dropdown"
			role="dialog"
			aria-modal="true"
			aria-label={t(locale, 'alert.activeTitle')}
		>
			<div class="flex items-center justify-between border-b border-hairline px-5 py-4">
				<div>
					<h2 class="flex items-center gap-2 text-base font-bold text-ink">
						<Bell class="h-4.5 w-4.5 text-pine" />
						{t(locale, 'alert.activeTitle')}
					</h2>
					<p class="mt-0.5 text-xs text-muted tabular-nums">
						{userState.alerts.length}
					</p>
				</div>
				<button
					type="button"
					onclick={() => userState.closeDrawers()}
					class="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-linen hover:text-ink"
					aria-label={t(locale, 'alert.close')}
				>
					<X class="h-4.5 w-4.5" />
				</button>
			</div>

			<div class="flex-1 overflow-y-auto p-4">
				{#if userState.alertsLoading && userState.alerts.length === 0}
					<div class="py-12 text-center text-sm text-muted">{t(locale, 'common.loading')}</div>
				{:else if userState.alerts.length === 0}
					<div class="flex flex-col items-center justify-center py-14 text-center">
						<div class="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-sage text-pine">
							<Bell class="h-6 w-6" />
						</div>
						<h3 class="text-sm font-bold text-ink">{t(locale, 'alert.emptyTitle')}</h3>
						<p class="mt-1 max-w-[260px] text-xs text-muted">{t(locale, 'alert.emptyBody')}</p>
					</div>
				{:else}
					<ul class="space-y-2.5">
						{#each userState.alerts as alert (alert.id)}
							<li class="rounded-xl border border-hairline bg-linen/30 p-3">
								<div class="flex gap-3">
									<a
										href="/p/{alert.product.slug}"
										onclick={() => userState.closeDrawers()}
										class="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-hairline bg-white p-1"
									>
										<img
											src={alert.product.imageUrl || PLACEHOLDER_IMAGE_DATA_URI}
											alt={alert.product.title}
											loading="lazy"
											decoding="async"
											referrerpolicy="no-referrer"
											onerror={handleImageError}
											class="h-full w-full object-contain"
										/>
									</a>
									<div class="min-w-0 flex-1">
										<a
											href="/p/{alert.product.slug}"
											onclick={() => userState.closeDrawers()}
											class="line-clamp-2 text-xs font-semibold text-ink hover:text-amber-brand"
										>
											{alert.product.title}
										</a>
										<div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
											<span class="font-bold text-ink tabular-nums">
												{formatPrice(alert.product.minPriceCents, locale)}
											</span>
											<span class="text-muted tabular-nums">
												{t(locale, 'alert.targetLabel', {
													price: formatPrice(alert.targetPriceCents, locale)
												})}
											</span>
										</div>
									</div>
									<button
										type="button"
										onclick={() => void userState.removeAlert(alert.id)}
										class="self-start rounded-md p-1 text-subtle hover:bg-berry-soft hover:text-berry"
										aria-label={t(locale, 'alert.delete')}
										title={t(locale, 'alert.delete')}
									>
										<Trash2 class="h-3.5 w-3.5" />
									</button>
								</div>

								<div class="mt-2 flex items-center justify-between border-t border-hairline pt-2 text-[10px]">
									{#if alert.isReached}
										<span class="inline-flex items-center gap-1 rounded-full bg-sage px-2 py-0.5 font-bold text-pine">
											<CheckCircle2 class="h-3 w-3" />
											{t(locale, 'alert.belowTarget')}
										</span>
									{:else}
										<span class="text-muted tabular-nums">
											{t(locale, 'alert.aboveTarget', {
												diff: formatPrice(alert.diffCents, locale)
											})}
										</span>
									{/if}
									<span class="text-subtle">
										{t(locale, 'alert.createdAt', {
											time: formatRelativeTime(alert.createdAt, locale)
										})}
									</span>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
	</div>
{/if}
