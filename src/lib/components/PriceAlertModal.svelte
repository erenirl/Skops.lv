<script lang="ts">
	import type { Locale } from '$lib/i18n/locales';
	import { formatPrice, t } from '$lib/i18n';
	import { Bell, CheckCircle2, X } from '@lucide/svelte';
	import { getUserState } from './user-state.svelte';
	import { handleImageError, PLACEHOLDER_IMAGE_DATA_URI } from './ui-helpers';

	let { locale = 'lv' as Locale }: { locale: Locale } = $props();
	const userState = getUserState();

	let targetInput = $state('');
	let emailInput = $state('');
	let errorMsg = $state('');
	let saving = $state(false);
	let saved = $state(false);

	$effect(() => {
		const target = userState.alertModalTarget;
		if (target) {
			const existing = userState.getAlertForProduct(target.id);
			if (existing) {
				targetInput = (existing.targetPriceCents / 100).toFixed(2);
				emailInput = existing.email ?? '';
			} else if (target.minPriceCents) {
				// Suggest ~5% below current lowest price
				const suggested = Math.max(1, Math.round((target.minPriceCents * 0.95) / 100));
				targetInput = String(suggested);
				emailInput = '';
			} else {
				targetInput = '';
				emailInput = '';
			}
			errorMsg = '';
			saved = false;
		}
	});

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		const target = userState.alertModalTarget;
		if (!target) return;

		const parsed = Number(targetInput.replace(',', '.'));
		if (!Number.isFinite(parsed) || parsed <= 0) {
			errorMsg = t(locale, 'alert.errorInvalidPrice');
			return;
		}

		saving = true;
		errorMsg = '';
		const res = await userState.saveAlert(target.id, Math.round(parsed * 100), emailInput.trim());
		saving = false;

		if (res.ok) {
			saved = true;
			setTimeout(() => {
				userState.closeAlertModal();
			}, 950);
		} else {
			errorMsg = t(locale, 'alert.errorGeneric');
		}
	}
</script>

{#if userState.alertModalTarget}
	{@const prod = userState.alertModalTarget}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4">
		<button
			type="button"
			class="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
			onclick={() => userState.closeAlertModal()}
			aria-label={t(locale, 'alert.close')}
		></button>

		<div
			class="relative z-10 w-full max-w-[420px] rounded-2xl border border-hairline bg-surface p-5 shadow-dropdown"
			role="dialog"
			aria-modal="true"
			aria-label={t(locale, 'alert.title')}
		>
			<div class="mb-4 flex items-start justify-between gap-3">
				<div>
					<h2 class="flex items-center gap-2 text-base font-bold text-ink">
						<Bell class="h-4.5 w-4.5 text-amber-brand" />
						{t(locale, 'alert.title')}
					</h2>
					<p class="mt-0.5 text-xs text-muted">{t(locale, 'alert.subtitle')}</p>
				</div>
				<button
					type="button"
					onclick={() => userState.closeAlertModal()}
					class="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-linen hover:text-ink"
					aria-label={t(locale, 'alert.close')}
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<!-- Product preview -->
			<div class="mb-4 flex items-center gap-3 rounded-xl border border-hairline bg-linen/50 p-2.5">
				<div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white p-1">
					<img
						src={prod.imageUrl || PLACEHOLDER_IMAGE_DATA_URI}
						alt={prod.title}
						onerror={handleImageError}
						class="h-full w-full object-contain"
					/>
				</div>
				<div class="min-w-0">
					<div class="line-clamp-2 text-xs font-semibold text-ink">{prod.title}</div>
					{#if prod.minPriceCents !== null}
						<div class="mt-0.5 text-[11px] font-medium text-pine tabular-nums">
							{t(locale, 'alert.currentLowest', { price: formatPrice(prod.minPriceCents, locale) })}
						</div>
					{/if}
				</div>
			</div>

			{#if saved}
				<div class="flex flex-col items-center py-6 text-center">
					<div class="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-sage text-pine">
						<CheckCircle2 class="h-6 w-6" />
					</div>
					<h3 class="text-sm font-bold text-ink">{t(locale, 'alert.successTitle')}</h3>
					<p class="mt-1 text-xs text-muted">{t(locale, 'alert.successBody')}</p>
				</div>
			{:else}
				<form onsubmit={handleSubmit} class="space-y-3.5">
					<div>
						<label for="alert-target-price" class="mb-1 block text-xs font-semibold text-ink">
							{t(locale, 'alert.targetPriceLabel')}
						</label>
						<input
							id="alert-target-price"
							type="number"
							step="0.01"
							min="0.01"
							required
							bind:value={targetInput}
							class="h-10 w-full rounded-lg border border-hairline-strong bg-surface px-3 text-sm font-semibold text-ink tabular-nums focus:border-amber-brand focus:outline-none"
						/>
						<p class="mt-1 text-[11px] text-subtle">{t(locale, 'alert.targetPriceHint')}</p>
					</div>

					<div>
						<label for="alert-email" class="mb-1 block text-xs font-semibold text-ink">
							{t(locale, 'alert.emailLabel')}
						</label>
						<input
							id="alert-email"
							type="email"
							bind:value={emailInput}
							placeholder={t(locale, 'alert.emailPlaceholder')}
							class="h-10 w-full rounded-lg border border-hairline bg-surface px-3 text-sm text-ink placeholder:text-subtle focus:border-amber-brand focus:outline-none"
						/>
						<p class="mt-1 text-[11px] text-subtle">{t(locale, 'alert.emailHint')}</p>
					</div>

					{#if errorMsg}
						<div class="rounded-lg bg-berry-soft px-3 py-2 text-xs font-medium text-berry">
							{errorMsg}
						</div>
					{/if}

					<div class="flex items-center justify-end gap-2 pt-2">
						<button
							type="button"
							onclick={() => userState.closeAlertModal()}
							class="rounded-full border border-hairline px-4 py-2 text-xs font-semibold text-ink hover:bg-linen"
						>
							{t(locale, 'common.cancel')}
						</button>
						<button
							type="submit"
							disabled={saving}
							class="rounded-full bg-amber-brand px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-hover disabled:opacity-60"
						>
							{saving ? t(locale, 'common.loading') : t(locale, 'alert.submit')}
						</button>
					</div>
				</form>
			{/if}
		</div>
	</div>
{/if}
