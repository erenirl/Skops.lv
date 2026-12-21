<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n';
	import { Cookie, ShieldCheck } from '@lucide/svelte';

	let { data }: { data: PageData } = $props();
	const locale = $derived(data.locale);

	const storageRows = $derived([
		{
			name: 'skops_locale',
			typeKey: 'cookies.typeCookie',
			purposeKey: 'cookies.rowLocalePurpose',
			partyKey: 'cookies.partyFirst',
			retentionKey: 'cookies.rowLocaleRetention'
		},
		{
			name: 'skops_session',
			typeKey: 'cookies.typeCookieHttpOnly',
			purposeKey: 'cookies.rowSessionPurpose',
			partyKey: 'cookies.partyFirst',
			retentionKey: 'cookies.rowSessionRetention'
		},
		{
			name: 'skops_notice_dismissed',
			typeKey: 'cookies.typeLocalStorage',
			purposeKey: 'cookies.rowNoticePurpose',
			partyKey: 'cookies.partyFirst',
			retentionKey: 'cookies.rowNoticeRetention'
		}
	]);
</script>

<svelte:head>
	<title>{t(locale, 'cookies.title')} | {t(locale, 'site.name')}</title>
	<meta name="description" content={t(locale, 'cookies.subtitle')} />
</svelte:head>

<div class="mx-auto max-w-[960px] px-4 py-8 sm:px-6 sm:py-12">
	<div class="rounded-2xl border border-hairline bg-surface p-6 shadow-card sm:p-8">
		<div class="mb-4 flex flex-wrap items-center gap-3">
			<div class="flex h-11 w-11 items-center justify-center rounded-xl bg-sage text-pine">
				<Cookie class="h-5.5 w-5.5" />
			</div>
			<span class="inline-flex items-center gap-1.5 rounded-full border border-sage-border bg-sage px-3 py-1 text-xs font-bold text-pine">
				<ShieldCheck class="h-3.5 w-3.5" />
				{t(locale, 'cookies.strictOnlyBadge')}
			</span>
		</div>

		<h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
			{t(locale, 'cookies.title')}
		</h1>
		<p class="mt-2 text-sm font-medium text-ink-secondary">
			{t(locale, 'cookies.subtitle')}
		</p>
		<p class="mt-3 text-sm leading-relaxed text-muted">
			{t(locale, 'cookies.intro')}
		</p>

		<!-- Storage Inventory Table -->
		<section class="mt-8 border-t border-hairline pt-6">
			<h2 class="mb-4 text-base font-bold text-ink">{t(locale, 'cookies.tableTitle')}</h2>
			<div class="overflow-x-auto rounded-xl border border-hairline">
				<table class="w-full min-w-[640px] border-collapse text-left text-xs">
					<thead class="bg-linen/70 text-[11px] font-bold uppercase tracking-wider text-muted">
						<tr>
							<th class="border-b border-hairline px-3.5 py-2.5">{t(locale, 'cookies.colName')}</th>
							<th class="border-b border-hairline px-3.5 py-2.5">{t(locale, 'cookies.colType')}</th>
							<th class="border-b border-hairline px-3.5 py-2.5">{t(locale, 'cookies.colPurpose')}</th>
							<th class="border-b border-hairline px-3.5 py-2.5">{t(locale, 'cookies.colParty')}</th>
							<th class="border-b border-hairline px-3.5 py-2.5">{t(locale, 'cookies.colRetention')}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-hairline bg-surface">
						{#each storageRows as row (row.name)}
							<tr>
								<td class="px-3.5 py-3 font-mono text-[11px] font-bold text-ink whitespace-nowrap">
									{row.name}
								</td>
								<td class="px-3.5 py-3 text-ink-secondary whitespace-nowrap">
									{t(locale, row.typeKey)}
								</td>
								<td class="px-3.5 py-3 leading-relaxed text-muted">
									{t(locale, row.purposeKey)}
								</td>
								<td class="px-3.5 py-3 text-ink-secondary whitespace-nowrap">
									{t(locale, row.partyKey)}
								</td>
								<td class="px-3.5 py-3 text-ink-secondary whitespace-nowrap">
									{t(locale, row.retentionKey)}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>

		<div class="mt-8 space-y-6 border-t border-hairline pt-6">
			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'cookies.manageTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'cookies.manageBody')}</p>
			</section>

			<section>
				<h2 class="text-base font-bold text-ink">{t(locale, 'cookies.futureConsentTitle')}</h2>
				<p class="mt-1.5 text-sm leading-relaxed text-muted">{t(locale, 'cookies.futureConsentBody')}</p>
			</section>
		</div>
	</div>
</div>
