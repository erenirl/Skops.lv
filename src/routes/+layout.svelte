<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import type { LayoutData } from './$types';
	import Header from '$lib/components/Header.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import FavoritesDrawer from '$lib/components/FavoritesDrawer.svelte';
	import AlertsDrawer from '$lib/components/AlertsDrawer.svelte';
	import PriceAlertModal from '$lib/components/PriceAlertModal.svelte';
	import { createUserStateContext } from '$lib/components/user-state.svelte';
	import { t } from '$lib/i18n';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	const userState = createUserStateContext();

	$effect(() => {
		userState.hydrate(data.favoriteIds, data.favorites, data.alerts);
	});
</script>

<svelte:head>
	<title>{t(data.locale, 'site.title')}</title>
	<meta name="description" content={t(data.locale, 'site.description')} />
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
</div>
