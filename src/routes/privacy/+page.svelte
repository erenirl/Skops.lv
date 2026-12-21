<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n';
	import { ShieldCheck } from '@lucide/svelte';

	let { data }: { data: PageData } = $props();
	const locale = $derived(data.locale);

	const dataRows = $derived([
		{
			categoryKey: 'privacy.rowLogsCategory',
			purposeKey: 'privacy.rowLogsPurpose',
			basisKey: 'privacy.rowLogsBasis',
			retentionKey: 'privacy.rowLogsRetention'
		},
		{
			categoryKey: 'privacy.rowClicksCategory',
			purposeKey: 'privacy.rowClicksPurpose',
			basisKey: 'privacy.rowClicksBasis',
			retentionKey: 'privacy.rowClicksRetention'
		},
		{
			categoryKey: 'privacy.rowPrefsCategory',
			purposeKey: 'privacy.rowPrefsPurpose',
			basisKey: 'privacy.rowPrefsBasis',
			retentionKey: 'privacy.rowPrefsRetention'
		}
	]);
</script>

<svelte:head>
	<title>{t(locale, 'privacy.title')} | {t(locale, 'site.name')}</title>
	<meta name="description" content={t(locale, 'privacy.intro')} />
</svelte:head>

<div class="mx-auto max-w-[960px] px-4 py-8 sm:px-6 sm:py-12">
	<div class="rounded-2xl border border-hairline bg-surface p-6 shadow-card sm:p-8">
		<div class="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-sage text-pine">
			<ShieldCheck class="h-5.5 w-5.5" />
		</div>
		<h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
			{t(locale, 'privacy.title')}
		</h1>
		<p class="mt-3 text-sm leading-relaxed text-ink-secondary">
			{t(locale, 'privacy.intro')}
		</p>

		<div class="mt-8 space-y-7 border-t border-hairline pt-6">
			<!-- Controller -->
			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'privacy.controllerTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'privacy.controllerBody')}</p>
			</section>

			<!-- Data Categories Table (GDPR Art. 13) -->
			<section>
				<h2 class="mb-3 text-base font-bold text-ink">{t(locale, 'privacy.dataTableTitle')}</h2>
				<div class="overflow-x-auto rounded-xl border border-hairline">
					<table class="w-full min-w-[640px] border-collapse text-left text-xs">
						<thead class="bg-linen/70 text-[11px] font-bold uppercase tracking-wider text-muted">
							<tr>
								<th class="border-b border-hairline px-3.5 py-2.5">{t(locale, 'privacy.colCategory')}</th>
								<th class="border-b border-hairline px-3.5 py-2.5">{t(locale, 'privacy.colPurpose')}</th>
								<th class="border-b border-hairline px-3.5 py-2.5">{t(locale, 'privacy.colLegalBasis')}</th>
								<th class="border-b border-hairline px-3.5 py-2.5">{t(locale, 'privacy.colRetention')}</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-hairline bg-surface">
							{#each dataRows as row (row.categoryKey)}
								<tr>
									<td class="px-3.5 py-3 font-semibold text-ink align-top">
										{t(locale, row.categoryKey)}
									</td>
									<td class="px-3.5 py-3 leading-relaxed text-muted align-top">
										{t(locale, row.purposeKey)}
									</td>
									<td class="px-3.5 py-3 text-ink-secondary align-top">
										{t(locale, row.basisKey)}
									</td>
									<td class="px-3.5 py-3 text-ink-secondary align-top">
										{t(locale, row.retentionKey)}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>

			<!-- Cookies & Storage link -->
			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'privacy.cookiesTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">
					{t(locale, 'privacy.cookiesBody')}
					<a href="/cookies" class="ml-1 font-semibold text-amber-brand hover:underline">
						{t(locale, 'cookieNotice.learnMore')}
					</a>
				</p>
			</section>

			<!-- Anonymized Click Analytics -->
			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'privacy.analyticsTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'privacy.analyticsBody')}</p>
			</section>

			<!-- Recipients -->
			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'privacy.recipientsTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'privacy.recipientsBody')}</p>
			</section>

			<!-- Data Subject Rights -->
			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'privacy.rightsTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'privacy.rightsBody')}</p>
			</section>

			<!-- Supervisory Authority (DVI Latvia) -->
			<section class="rounded-xl border border-hairline bg-linen/50 p-4">
				<h2 class="text-base font-bold text-ink">{t(locale, 'privacy.dviTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'privacy.dviBody')}</p>
				<a
					href="https://www.dvi.gov.lv"
					target="_blank"
					rel="noopener"
					class="mt-2 inline-block text-xs font-semibold text-amber-brand hover:underline"
				>
					https://www.dvi.gov.lv
				</a>
			</section>

			<!-- Contact -->
			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'privacy.contactTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'privacy.contactBody')}</p>
			</section>
		</div>
	</div>
</div>
