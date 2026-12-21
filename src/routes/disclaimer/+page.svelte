<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n';
	import { Info } from '@lucide/svelte';

	let { data }: { data: PageData } = $props();
	const locale = $derived(data.locale);
</script>

<svelte:head>
	<title>{t(locale, 'disclaimer.title')} | {t(locale, 'site.name')}</title>
	<meta name="description" content={t(locale, 'disclaimer.intro')} />
</svelte:head>

<div class="mx-auto max-w-[820px] px-4 py-8 sm:px-6 sm:py-12">
	<div class="rounded-2xl border border-hairline bg-surface p-6 shadow-card sm:p-8">
		<div class="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-soft text-amber-brand">
			<Info class="h-5.5 w-5.5" />
		</div>
		<h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
			{t(locale, 'disclaimer.title')}
		</h1>
		<p class="mt-3 text-sm leading-relaxed text-ink-secondary">
			{t(locale, 'disclaimer.intro')}
		</p>

		<div class="mt-8 space-y-6 border-t border-hairline pt-6">
			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'disclaimer.priceFreshnessTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'disclaimer.priceFreshnessBody')}</p>
			</section>

			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'disclaimer.outboundLinksTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'disclaimer.outboundLinksBody')}</p>
			</section>

			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'disclaimer.contactTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'disclaimer.contactBody')}</p>
			</section>
		</div>
	</div>
</div>
