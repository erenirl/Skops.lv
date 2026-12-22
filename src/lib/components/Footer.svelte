<script lang="ts">
	import type { CategorySummary, CountrySummary } from '$lib/db/queries';
	import type { Locale } from '$lib/i18n/locales';
	import { t } from '$lib/i18n';
	import { ArrowDown, CheckCircle2, Info, Percent, Tag } from '@lucide/svelte';

	let {
		locale = 'lv' as Locale,
		countries = [],
		categories = []
	}: {
		locale: Locale;
		countries: CountrySummary[];
		categories: CategorySummary[];
	} = $props();

	const year = new Date().getFullYear();
	const childCategories = $derived(
		categories.filter((c) => c.parentId !== null).length > 0
			? categories.filter((c) => c.parentId !== null)
			: categories.filter((c) => c.slug !== 'pc-parts')
	);
</script>

<div class="mt-14">
	<!-- Pre-Footer Trust Section (crisp white surface above dark charcoal-pine band) -->
	<section class="border-t border-hairline bg-surface">
		<div class="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 sm:py-12">
			<div class="mb-7">
				<a href="/" class="inline-flex items-center gap-1 text-[22px] font-extrabold tracking-tight text-ink">
					<span>skops<span class="font-semibold text-muted">.lv</span></span>
					<CheckCircle2 class="h-5 w-5 fill-amber-brand text-white -mt-2" strokeWidth={2.5} />
				</a>
				<p class="mt-1 text-xs font-medium text-muted">
					{t(locale, 'prefooter.tagline')}
				</p>
			</div>

			<div class="grid grid-cols-1 gap-7 md:grid-cols-3 md:gap-8">
				<div class="flex items-start gap-3.5">
					<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-white">
						<ArrowDown class="h-5 w-5" strokeWidth={2.25} />
					</div>
					<div>
						<h3 class="text-sm font-bold leading-snug text-ink">
							{t(locale, 'prefooter.pillar1Title')}
						</h3>
						<p class="mt-1.5 text-xs leading-relaxed text-muted">
							{t(locale, 'prefooter.pillar1Body')}
						</p>
					</div>
				</div>

				<div class="flex items-start gap-3.5">
					<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pine text-white">
						<Percent class="h-5 w-5" strokeWidth={2.25} />
					</div>
					<div>
						<h3 class="text-sm font-bold leading-snug text-ink">
							{t(locale, 'prefooter.pillar2Title')}
						</h3>
						<p class="mt-1.5 text-xs leading-relaxed text-muted">
							{t(locale, 'prefooter.pillar2Body')}
						</p>
					</div>
				</div>

				<div class="flex items-start gap-3.5">
					<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-brand text-white">
						<Tag class="h-5 w-5" strokeWidth={2.25} />
					</div>
					<div>
						<h3 class="text-sm font-bold leading-snug text-ink">
							{t(locale, 'prefooter.pillar3Title')}
						</h3>
						<p class="mt-1.5 text-xs leading-relaxed text-muted">
							{t(locale, 'prefooter.pillar3Body')}
						</p>
					</div>
				</div>
			</div>
		</div>
	</section>

	<!-- Dark Charcoal-Pine Footer Band -->
	<footer class="bg-[#1C211E] text-white/85">
		<div class="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
			<div class="grid grid-cols-1 gap-8 md:grid-cols-4">
				<!-- Brand column -->
				<div class="md:col-span-1">
					<a href="/" class="mb-2.5 inline-flex items-center gap-1 text-xl font-extrabold tracking-tight text-white">
						<span>skops<span class="font-semibold text-white/60">.lv</span></span>
						<CheckCircle2 class="h-4.5 w-4.5 fill-amber-brand text-[#1C211E] -mt-2" strokeWidth={2.5} />
					</a>
					<p class="text-xs leading-relaxed text-white/65">
						{t(locale, 'footer.tagline')}
					</p>
				</div>

				<!-- Categories -->
				<div>
					<h3 class="mb-3 text-xs font-bold uppercase tracking-wider text-white">
						{t(locale, 'footer.categoriesHeading')}
					</h3>
					<ul class="space-y-2 text-sm">
						{#each childCategories as cat}
							<li>
								<a href="/c/{cat.slug}" class="text-white/75 transition-colors hover:text-amber-soft">
									{cat.name}
								</a>
							</li>
						{/each}
					</ul>
				</div>

				<!-- Platform links -->
				<div>
					<h3 class="mb-3 text-xs font-bold uppercase tracking-wider text-white">
						{t(locale, 'footer.platformHeading')}
					</h3>
					<ul class="space-y-2 text-sm text-white/75">
						<li><a href="/c/pc-parts" class="hover:text-amber-soft">{t(locale, 'nav.allCategories')}</a></li>
						<li><a href="/about" class="hover:text-amber-soft">{t(locale, 'footer.about')}</a></li>
						<li><a href="/partners" class="hover:text-amber-soft">{t(locale, 'footer.forStores')}</a></li>
						<li><a href="mailto:info@skops.lv" class="hover:text-amber-soft">{t(locale, 'footer.contact')}</a></li>
						<li><a href="/privacy" class="hover:text-amber-soft">{t(locale, 'footer.privacy')}</a></li>
						<li><a href="/cookies" class="hover:text-amber-soft">{t(locale, 'footer.cookies')}</a></li>
						<li><a href="/disclaimer" class="hover:text-amber-soft">{t(locale, 'footer.disclaimer')}</a></li>
					</ul>
				</div>

				<!-- Baltic markets -->
				<div>
					<h3 class="mb-3 text-xs font-bold uppercase tracking-wider text-white">
						{t(locale, 'footer.marketsHeading')}
					</h3>
					<div class="space-y-2">
						{#each countries as c}
							<div class="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs">
								<span class="font-bold text-white">{c.code} · {c.currency}</span>
								<span
									class="rounded-full px-2 py-0.5 text-[10px] font-semibold {c.isActive
										? 'bg-pine text-white'
										: 'bg-white/10 text-white/65'}"
								>
									{c.isActive ? t(locale, 'footer.activeMarket') : t(locale, 'footer.comingSoon')}
								</span>
							</div>
						{/each}
					</div>
				</div>
			</div>

			<!-- Transparency Disclaimer -->
			<div class="mt-8 flex items-start gap-2.5 rounded-xl border border-amber-brand/35 bg-amber-brand/10 px-4 py-3 text-xs leading-relaxed text-white/80">
				<Info class="mt-0.5 h-4 w-4 shrink-0 text-amber-soft" />
				<div>
					<strong class="font-semibold text-white">{t(locale, 'footer.disclaimerTitle')}:</strong>
					<span class="ml-1">{t(locale, 'footer.disclaimerBody')}</span>
				</div>
			</div>

			<!-- Bottom copyright bar -->
			<div class="mt-6 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-5 text-xs text-white/55 sm:flex-row">
				<span>{t(locale, 'footer.copyright', { year })}</span>
				<span>{t(locale, 'footer.madeInBaltics')}</span>
			</div>
		</div>
	</footer>
</div>
