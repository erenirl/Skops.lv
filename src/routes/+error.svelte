<script lang="ts">
	import { page } from '$app/state';
	import type { Locale } from '$lib/i18n/locales';
	import { DEFAULT_LOCALE, t } from '$lib/i18n';
	import { ArrowLeft, SearchX } from '@lucide/svelte';

	const locale = $derived(((page.data as { locale?: Locale })?.locale ?? DEFAULT_LOCALE) as Locale);
	const is404 = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{is404 ? t(locale, 'error.notFoundTitle') : t(locale, 'error.serverErrorTitle')} | {t(locale, 'site.name')}</title>
	<meta name="description" content={is404 ? t(locale, 'error.notFoundBody') : t(locale, 'error.serverErrorBody')} />
</svelte:head>

<div class="mx-auto flex max-w-[640px] flex-col items-center justify-center px-4 py-20 text-center">
	<div class="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-border bg-amber-soft text-amber-brand">
		<SearchX class="h-7 w-7" />
	</div>
	<div class="mb-1 text-xs font-bold uppercase tracking-widest text-subtle tabular-nums">
		{page.status}
	</div>
	<h1 class="text-2xl font-extrabold tracking-tight text-ink">
		{is404 ? t(locale, 'error.notFoundTitle') : t(locale, 'error.serverErrorTitle')}
	</h1>
	<p class="mt-2 max-w-[400px] text-sm text-muted">
		{is404 ? t(locale, 'error.notFoundBody') : t(locale, 'error.serverErrorBody')}
	</p>
	<a
		href="/"
		class="mt-6 inline-flex items-center gap-2 rounded-full bg-amber-brand px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-amber-hover"
	>
		<ArrowLeft class="h-4 w-4" />
		{t(locale, 'error.backHome')}
	</a>
</div>
