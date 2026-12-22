<script lang="ts">
	import type { Snippet } from 'svelte';
	import { handleImageError, PLACEHOLDER_IMAGE_DATA_URI } from './ui-helpers';

	let {
		images = [],
		alt = '',
		actions
	}: {
		images: string[];
		alt: string;
		actions?: Snippet;
	} = $props();

	let activeIdx = $state(0);
	let trackEl = $state<HTMLDivElement | null>(null);

	const safeImages = $derived(
		images && images.length > 0 ? images : [PLACEHOLDER_IMAGE_DATA_URI]
	);
	const hasMultiple = $derived(safeImages.length > 1);

	// Reset active index when switching product gallery
	$effect(() => {
		void safeImages[0];
		activeIdx = 0;
		if (trackEl) trackEl.scrollLeft = 0;
	});

	function selectImage(idx: number) {
		if (idx < 0 || idx >= safeImages.length) return;
		activeIdx = idx;
		if (trackEl) {
			trackEl.scrollTo({ left: idx * trackEl.clientWidth, behavior: 'smooth' });
		}
	}

	function handleThumbPointerEnter(e: PointerEvent, idx: number) {
		if (e.pointerType === 'mouse') {
			selectImage(idx);
		}
	}

	function handleTrackScroll() {
		if (!trackEl || trackEl.clientWidth <= 0) return;
		const nextIdx = Math.round(trackEl.scrollLeft / trackEl.clientWidth);
		if (nextIdx >= 0 && nextIdx < safeImages.length && nextIdx !== activeIdx) {
			activeIdx = nextIdx;
		}
	}
</script>

<div class="flex flex-col">
	<!-- Compact main image box -->
	<div class="relative overflow-hidden rounded-xl border border-hairline bg-white">
		{#if actions}
			<div class="absolute top-2.5 right-2.5 z-10 flex flex-col gap-1.5">
				{@render actions()}
			</div>
		{/if}

		{#if hasMultiple}
			<div
				bind:this={trackEl}
				onscroll={handleTrackScroll}
				class="no-scrollbar flex h-[240px] w-full snap-x snap-mandatory overflow-x-auto sm:h-[280px] lg:h-[300px]"
			>
				{#each safeImages as imgUrl, idx (`slide-${idx}-${imgUrl}`)}
					<div class="flex h-full w-full shrink-0 snap-center items-center justify-center p-4 sm:p-5">
						<img
							src={imgUrl}
							alt="{alt} {idx + 1}"
							width="480"
							height="300"
							loading={idx === 0 ? 'eager' : 'lazy'}
							fetchpriority={idx === 0 ? 'high' : undefined}
							decoding="async"
							referrerpolicy="no-referrer"
							onerror={handleImageError}
							class="h-full w-full object-contain"
						/>
					</div>
				{/each}
			</div>
		{:else}
			<div class="flex h-[240px] w-full items-center justify-center p-4 sm:h-[280px] sm:p-5 lg:h-[300px]">
				<img
					src={safeImages[0]}
					{alt}
					width="480"
					height="300"
					loading="eager"
					fetchpriority="high"
					decoding="async"
					referrerpolicy="no-referrer"
					onerror={handleImageError}
					class="h-full w-full object-contain"
				/>
			</div>
		{/if}
	</div>

	<!-- Only show dots + thumbnails when there are multiple images -->
	{#if hasMultiple}
		<!-- Touch/mobile dot indicators -->
		<div class="mt-2.5 flex items-center justify-center gap-1.5 sm:hidden">
			{#each safeImages as _, idx (`dot-${idx}`)}
				<button
					type="button"
					onclick={() => selectImage(idx)}
					aria-label="{alt} {idx + 1}"
					class="h-1.5 rounded-full transition-all {activeIdx === idx
						? 'w-4 bg-amber-brand'
						: 'w-1.5 bg-hairline-strong'}"
				></button>
			{/each}
		</div>

		<!-- Thumbnail strip (hover switches on desktop mouse, focus/click accessible) -->
		<div class="no-scrollbar mt-2.5 flex items-center justify-center gap-2 overflow-x-auto py-0.5">
			{#each safeImages as imgUrl, idx (`thumb-${idx}-${imgUrl}`)}
				<button
					type="button"
					onpointerenter={(e) => handleThumbPointerEnter(e, idx)}
					onfocus={() => selectImage(idx)}
					onclick={() => selectImage(idx)}
					aria-label="{alt} {idx + 1}"
					class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 bg-white p-1 transition-colors sm:h-14 sm:w-14 {activeIdx === idx
						? 'border-amber-brand'
						: 'border-hairline hover:border-hairline-strong'}"
				>
					<img
						src={imgUrl}
						alt=""
						width="56"
						height="56"
						loading="lazy"
						decoding="async"
						referrerpolicy="no-referrer"
						onerror={handleImageError}
						class="h-full w-full object-contain"
					/>
				</button>
			{/each}
		</div>
	{/if}
</div>
