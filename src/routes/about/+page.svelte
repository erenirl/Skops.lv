<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n';
	import { Info } from '@lucide/svelte';

	let { data }: { data: PageData } = $props();
	const locale = $derived(data.locale);
</script>

<svelte:head>
	<title>{t(locale, 'about.title')} | {t(locale, 'site.name')}</title>
	<meta name="description" content={t(locale, 'about.intro')} />
</svelte:head>

<div class="mx-auto max-w-[820px] px-4 py-8 sm:px-6 sm:py-12">
	<div class="rounded-2xl border border-hairline bg-surface p-6 shadow-card sm:p-8">
		<div class="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-sage text-pine">
			<Info class="h-5.5 w-5.5" />
		</div>
		<h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
			{t(locale, 'about.title')}
		</h1>
		<p class="mt-3 text-sm leading-relaxed text-ink-secondary">
			{t(locale, 'about.intro')}
		</p>

		<div class="mt-8 space-y-6 border-t border-hairline pt-6">
			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'about.missionTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'about.missionBody')}</p>
			</section>

			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'about.howItWorksTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'about.howItWorksBody')}</p>
			</section>

			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'about.independenceTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'about.independenceBody')}</p>
			</section>

			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'about.contactTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">
					{t(locale, 'about.contactBody')}
					<a href="mailto:info@skops.lv" class="ml-1 font-semibold text-amber-brand hover:underline">
						info@skops.lv
					</a>
				</p>
			</section>
		</div>
	</div>
</div>
