<script lang="ts">
	import type { PageData } from './$types';
	import { t } from '$lib/i18n';
	import { ArrowRight, CheckCircle2, FileCode2, Link2, Mail, Sparkles } from '@lucide/svelte';

	let { data }: { data: PageData } = $props();
	const locale = $derived(data.locale);
	const email = $derived(t(locale, 'partners.contactEmail'));
</script>

<svelte:head>
	<title>{t(locale, 'partners.title')} | {t(locale, 'site.name')}</title>
	<meta name="description" content={t(locale, 'partners.subtitle')} />
</svelte:head>

<div class="mx-auto max-w-[920px] px-4 py-8 sm:px-6 sm:py-12">
	<header class="mb-8 rounded-2xl border border-amber-border bg-amber-soft/50 p-6 sm:p-8">
		<h1 class="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
			{t(locale, 'partners.title')}
		</h1>
		<p class="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
			{t(locale, 'partners.subtitle')}
		</p>
		<a
			href="mailto:{email}"
			class="mt-5 inline-flex items-center gap-2 rounded-full bg-amber-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-amber-hover"
		>
			<Mail class="h-4 w-4" />
			<span>{email}</span>
			<ArrowRight class="h-4 w-4" />
		</a>
	</header>

	<section class="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3">
		<div class="rounded-2xl border border-hairline bg-surface p-5 shadow-card">
			<div class="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-sage text-pine">
				<Sparkles class="h-5 w-5" />
			</div>
			<h2 class="text-sm font-bold text-ink">{t(locale, 'partners.betaFreeTitle')}</h2>
			<p class="mt-1.5 text-xs leading-relaxed text-muted">{t(locale, 'partners.betaFreeBody')}</p>
		</div>

		<div class="rounded-2xl border border-hairline bg-surface p-5 shadow-card">
			<div class="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-soft text-amber-brand">
				<FileCode2 class="h-5 w-5" />
			</div>
			<h2 class="text-sm font-bold text-ink">{t(locale, 'partners.xmlSupportTitle')}</h2>
			<p class="mt-1.5 text-xs leading-relaxed text-muted">{t(locale, 'partners.xmlSupportBody')}</p>
		</div>

		<div class="rounded-2xl border border-hairline bg-surface p-5 shadow-card">
			<div class="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-linen text-ink">
				<Link2 class="h-5 w-5" />
			</div>
			<h2 class="text-sm font-bold text-ink">{t(locale, 'partners.utmTrackingTitle')}</h2>
			<p class="mt-1.5 text-xs leading-relaxed text-muted">{t(locale, 'partners.utmTrackingBody')}</p>
		</div>
	</section>

	<section class="mb-8 rounded-2xl border border-hairline bg-surface p-6 shadow-card">
		<h2 class="mb-4 text-lg font-extrabold tracking-tight text-ink">
			{t(locale, 'partners.stepsTitle')}
		</h2>
		<ol class="space-y-3 text-sm text-ink-secondary">
			<li class="flex items-start gap-3">
				<CheckCircle2 class="mt-0.5 h-4.5 w-4.5 shrink-0 text-pine" />
				<span>{t(locale, 'partners.step1')}</span>
			</li>
			<li class="flex items-start gap-3">
				<CheckCircle2 class="mt-0.5 h-4.5 w-4.5 shrink-0 text-pine" />
				<span>{t(locale, 'partners.step2')}</span>
			</li>
			<li class="flex items-start gap-3">
				<CheckCircle2 class="mt-0.5 h-4.5 w-4.5 shrink-0 text-pine" />
				<span>{t(locale, 'partners.step3')}</span>
			</li>
		</ol>
	</section>

	<section class="rounded-2xl border border-hairline bg-surface p-6 shadow-card">
		<h2 class="text-lg font-extrabold tracking-tight text-ink">
			{t(locale, 'partners.contactTitle')}
		</h2>
		<p class="mt-1.5 text-sm leading-relaxed text-muted">
			{t(locale, 'partners.contactBody')}
		</p>
		<a
			href="mailto:{email}"
			class="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-amber-brand hover:underline"
		>
			<Mail class="h-4 w-4" />
			<span>{email}</span>
		</a>
	</section>
</div>
