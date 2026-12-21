<script lang="ts">
	import type { Locale } from '$lib/i18n/locales';
	import { t } from '$lib/i18n';
	import { ShieldCheck } from '@lucide/svelte';

	const STORAGE_KEY = 'skops_notice_dismissed';

	let { locale = 'lv' as Locale }: { locale: Locale } = $props();
	let visible = $state(false);

	$effect(() => {
		try {
			visible = window.localStorage.getItem(STORAGE_KEY) !== '1';
		} catch {
			visible = false;
		}
	});

	function dismiss() {
		visible = false;
		try {
			window.localStorage.setItem(STORAGE_KEY, '1');
		} catch {
			// ignore storage restrictions
		}
	}
</script>

{#if visible}
	<div
		class="fixed inset-x-0 bottom-3 z-40 px-3 sm:bottom-4 sm:px-6 pointer-events-none"
		role="region"
		aria-label={t(locale, 'cookies.title')}
		data-testid="cookie-notice"
	>
		<div class="pointer-events-auto mx-auto flex max-w-[920px] flex-col gap-2.5 rounded-2xl border border-hairline-strong bg-surface/95 px-4 py-3 shadow-dropdown backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:gap-4">
			<div class="flex items-start gap-2.5 text-xs leading-relaxed text-ink-secondary sm:items-center">
				<ShieldCheck class="mt-0.5 h-4 w-4 shrink-0 text-pine sm:mt-0" />
				<p>
					{t(locale, 'cookieNotice.text')}
					<a
						href="/cookies"
						class="ml-1 whitespace-nowrap font-semibold text-amber-brand underline-offset-2 hover:underline"
					>
						{t(locale, 'cookieNotice.learnMore')}
					</a>
				</p>
			</div>

			<button
				type="button"
				onclick={dismiss}
				data-testid="cookie-notice-dismiss"
				class="shrink-0 self-end rounded-full border border-hairline-strong bg-linen px-4 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-amber-brand hover:bg-amber-soft hover:text-amber-hover sm:self-center"
			>
				{t(locale, 'cookieNotice.dismiss')}
			</button>
		</div>
	</div>
{/if}
