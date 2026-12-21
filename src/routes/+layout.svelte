<script lang="ts">
	import '@fontsource/plus-jakarta-sans/400.css';
	import '@fontsource/plus-jakarta-sans/500.css';
	import '@fontsource/plus-jakarta-sans/600.css';
	import '@fontsource/plus-jakarta-sans/700.css';
	import '@fontsource/plus-jakarta-sans/800.css';
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import type { LayoutData } from './$types';
	import Header from '$lib/components/Header.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import FavoritesDrawer from '$lib/components/FavoritesDrawer.svelte';
	import AlertsDrawer from '$lib/components/AlertsDrawer.svelte';
	import PriceAlertModal from '$lib/components/PriceAlertModal.svelte';
	import CookieNotice from '$lib/components/CookieNotice.svelte';
	import { createUserStateContext } from '$lib/components/user-state.svelte';
	import { t } from '$lib/i18n';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	const userState = createUserStateContext();

	$effect(() => {
		userState.hydrate(data.favoriteIds, data.favorites, data.alerts);
	});

	const canonicalUrl = $derived(`${data.siteUrl}${page.url.pathname}`);
</script>

<svelte:head>
	<title>{t(data.locale, 'site.title')}</title>
	<meta name="description" content={t(data.locale, 'site.description')} />
	<link rel="canonical" href={canonicalUrl} />
	<link rel="alternate" hreflang="lv" href={canonicalUrl} />
	<link rel="alternate" hreflang="en" href="{canonicalUrl}?lang=en" />
	<link rel="alternate" hreflang="x-default" href={canonicalUrl} />
</svelte:head>

<div class="flex min-h-screen flex-col bg-linen text-ink">
	<Header
		locale={data.locale}
		country={data.country}
		countries={data.countries}
		categories={data.categories}
		initialQuery={data.currentQuery}
	/>

	<main class="flex-1">
		{@render children()}
	</main>

	<Footer locale={data.locale} countries={data.countries} categories={data.categories} />

	<FavoritesDrawer locale={data.locale} />
	<AlertsDrawer locale={data.locale} />
	<PriceAlertModal locale={data.locale} />
	<CookieNotice locale={data.locale} />
</div>
