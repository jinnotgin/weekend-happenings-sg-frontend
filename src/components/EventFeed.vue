<script setup>
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import EndingSoonBadge from "./EndingSoonBadge.vue";
import VueFeather from "vue-feather";
import EventCard from "./EventCard.vue";
import SaveButton from "./SaveButton.vue";
import { categoryArtStyle, categoryMeta } from "@/utils/categories.js";
import { createSheetSwipe } from "@/utils/sheetSwipe.js";
import { listingDateLabel } from "@/utils/discovery.js";

const props = defineProps({
	groups: { type: Array, required: true },
	settling: Boolean,
	updated: Boolean,
});

const sheet = ref(null);
const swipe = createSheetSwipe();
onUnmounted(swipe.reset);
const selectedKey = ref(null);
const broken = ref(new Set());
const keyOf = (event) => event.id || event.link || [event.title, event.displayDate, event.location].join("|");
const selected = computed(() => {
	if (selectedKey.value === null) return null;
	for (const group of props.groups) {
		const match = group.items.find((event) => keyOf(event) === selectedKey.value);
		if (match) return match;
	}
	return null;
});

watch(selected, (event) => {
	if (!event) sheet.value?.close();
});

async function choose(event, trigger) {
	// The dialog sits outside the listing and cannot inherit its date tag colour.
	sheet.value.style.setProperty("--tape", getComputedStyle(trigger).getPropertyValue("--tape"));
	selectedKey.value = keyOf(event);
	// Mount the event content before the slide starts so the sheet has its full height.
	await nextTick();
	if (!sheet.value || !selected.value) return;
	sheet.value.showModal();
	sheet.value.scrollTop = 0;
}

function venueLabel(event) {
	return event.locations?.find((place) => place?.name)?.name || event.location;
}
</script>

<template>
	<div class="min-w-0">
		<div class="min-w-0 space-y-6 transition-opacity" :class="{ 'opacity-45': settling }" :aria-busy="settling || undefined">
			<section v-for="group in groups" :key="group.label || 'all'" :aria-label="group.label || undefined">
				<h2 v-if="group.label" class="mb-2 text-xl font-semibold text-ink">
					{{ group.label }}
					<span class="font-sans text-sm font-medium text-ink-3">{{ group.items.length }}</span>
				</h2>
				<ul class="listings">
					<li
						v-for="(event, index) in group.items"
						:key="keyOf(event)"
						data-event-card
						:data-event-index="index"
						class="listing flex scroll-mt-20 items-center gap-1"
						:class="{ 'opacity-75': group.label === 'Past events' }"
					>
						<button
							type="button"
							class="open-event flex min-w-0 flex-1 items-center gap-4 rounded-xl py-3 text-left sm:gap-5"
							aria-haspopup="dialog"
							@click="choose(event, $event.currentTarget)"
						>
							<span
								class="photo grid size-16 shrink-0 place-items-center rounded-xl sm:size-20"
								:style="{ '--tint': categoryMeta(event.category?.[0]).hue, ...categoryArtStyle(event.category?.[0]) }"
							>
								<img
									v-if="event.thumbnail && !broken.has(event.thumbnail)"
									:src="event.thumbnail"
									:srcset="event.images?.[0]?.small && !broken.has(event.images[0].small) ? event.images[0].small + ' 480w, ' + event.thumbnail + ' 960w' : undefined"
									sizes="(max-width: 767px) 80px, (max-width: 1200px) 32vw, 380px"
									decoding="async"
									class="size-full min-h-0 min-w-0 rounded-xl object-cover"
									alt=""
									loading="lazy"
									@error="broken.add($event.target.currentSrc || event.thumbnail)"
								/>
								<VueFeather v-else :type="categoryMeta(event.category?.[0]).icon" aria-hidden="true" />
								<span v-if="event.images?.length > 1" class="absolute left-2 top-2 hidden items-center gap-1 rounded-full bg-black/70 px-2 py-1 text-xs font-semibold text-white md:flex">
									<VueFeather type="image" class="size-3.5" aria-hidden="true" />
									{{ event.images.length }}<span class="sr-only"> photos</span>
								</span>
								<span v-if="venueLabel(event)" class="venue" aria-hidden="true">
									<VueFeather type="map-pin" class="size-3.5 shrink-0" />
									<span class="truncate">{{ venueLabel(event) }}</span>
								</span>
							</span>
							<span class="caption min-w-0">
								<span class="date-row">
									<span class="date">{{ listingDateLabel(event) }}</span>
									<EndingSoonBadge :event="event" />
								</span>
								<span class="line-clamp-2 font-display text-[17px] font-bold leading-[1.15] tracking-[-0.02em] text-ink wrap-anywhere sm:text-xl">{{ event.title }}</span>
								<span v-if="event.isSavedCopy && updated" class="mt-1 block text-xs text-ink-2">Not in the current listings</span>
							</span>
						</button>
						<div class="save"><SaveButton :event="event" compact /></div>
					</li>
				</ul>
			</section>
		</div>

		<dialog
			ref="sheet"
			class="sheet outline-none"
			:aria-label="selected?.title || 'Event details'"
			@click.self="sheet.close()"
			@touchstart.passive="swipe.start"
			@touchmove="swipe.move"
			@touchend="swipe.end"
			@touchcancel="swipe.cancel"
			@close="swipe.close($event); selectedKey = null"
		>
			<div data-sheet-header class="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-4 pt-3 pb-1 md:pt-1">
				<span aria-hidden="true" class="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-ink/25 md:hidden"></span>
				<h2 tabindex="-1" autofocus class="font-display font-bold outline-none">Event details</h2>
				<button type="button" aria-label="Close details" class="grid size-11 place-items-center rounded-full hover:bg-sunken" @click="sheet.close()">
					<VueFeather type="x" class="size-5" aria-hidden="true" />
				</button>
			</div>
			<EventCard v-if="selected" :key="keyOf(selected)" :event="selected" :show-saved-copy-note="Boolean(selected.isSavedCopy && updated)" />
		</dialog>
	</div>
</template>

<style scoped>
.listing {
	margin-inline: -0.5rem;
	padding-inline: 0.5rem;
	border-bottom: 1px dashed oklch(var(--ink) / 0.22);
	--tape: #ffce69;
	position: relative;
}
.photo {
	position: relative;
	isolation: isolate;
}
.photo::before {
	content: "";
	position: absolute;
	inset: 0;
	border-radius: inherit;
	background: oklch(0.86 0.105 var(--tint));
	transform: rotate(-5deg) translate(-2px, 1px);
	z-index: -1;
}
.listing:nth-child(even) .photo::before {
	transform: rotate(5deg) translate(2px, 1px);
}
.listing:nth-child(4n + 2) { --tape: #ffb8cf; }
.listing:nth-child(4n + 3) { --tape: #a7e2d3; }
.listing:nth-child(4n) { --tape: #cec2fa; }
.date-row {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 4px 8px;
	margin: 0 0 5px -3px;
}
.date {
	display: block;
	width: fit-content;
	max-width: 100%;
	padding: 1px 8px;
	background: var(--tape);
	clip-path: polygon(0 5%, 100% 0, 98% 45%, 100% 93%, 1% 100%, 2% 55%);
	color: oklch(var(--ink));
	font-size: 12px;
	font-weight: 700;
	overflow-wrap: anywhere;
}
.venue { display: none; }
@media (min-width: 48rem) {
	.listings {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1.6rem 1.2rem;
	}
	.listing {
		align-items: stretch;
		margin: 0;
		padding: 8px;
		background: #fffdf5;
		border: 1.5px solid oklch(var(--ink));
		border-radius: 16px 16px 22px 12px;
		box-shadow: 3px 4px 0 var(--tape);
		transition: transform 180ms ease;
	}
	.open-event {
		flex-direction: column;
		align-items: stretch;
		padding: 0;
		gap: 0;
	}
	.photo {
		width: 100%;
		height: auto;
		aspect-ratio: 1.68;
		overflow: hidden;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
	}
	.photo::before { display: none; }
	.caption { padding: 0 6px 8px; }
	.date-row { margin: 12px 0 8px -3px; }
	.date {
		font-size: 13px;
		padding: 3px 12px;
		transform: rotate(-2deg);
	}
	.listing:nth-child(even) .date { transform: rotate(1.5deg); }
	.save {
		position: absolute;
		top: 14px;
		right: 14px;
		background: #fffdf5;
		border: 1px solid;
		border-radius: 50%;
	}
	.venue {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 22px 10px 21px;
		background: linear-gradient(transparent, #211932eb 45%);
		color: white;
		font-size: 13px;
		font-weight: 600;
		opacity: 0;
		transition: opacity 180ms ease;
	}
	.listing:is(:hover, :focus-within) .venue { opacity: 1; }
	.listing:is(:hover, :focus-within) { transform: translateY(-4px) rotate(-0.6deg); }
}
.sheet {
	position: fixed;
	margin: auto auto 0;
	width: min(100%, 36rem);
	max-width: none;
	max-height: 90dvh;
	border-radius: 24px 24px 0 0;
	background: oklch(var(--surface));
	color: oklch(var(--ink));
	padding-bottom: env(safe-area-inset-bottom);
	overscroll-behavior-y: none;
}
@media (width < 48rem) {
	[data-sheet-header] {
		touch-action: pinch-zoom;
		user-select: none;
	}
	.sheet {
		translate: 0 var(--pull, 0px);
		transition: translate 200ms cubic-bezier(0.2, 0.8, 0.3, 1);
	}
	.sheet::backdrop { transition: background-color 200ms ease-out; }
	.sheet.dragging, .sheet.dragging::backdrop { transition: none; }
}
@media (width < 48rem) and (prefers-reduced-motion: no-preference) {
	.sheet[open] { animation: slide-up 400ms cubic-bezier(0.22, 0.72, 0.2, 1); }
	.sheet[open]::backdrop { animation: dim 320ms ease-out; }
}
@keyframes slide-up {
	from { transform: translateY(100%); }
	to { transform: translateY(0); }
}
@keyframes dim {
	from { opacity: 0; }
	to { opacity: 1; }
}
@media (min-width: 48rem) {
	.sheet[open] { animation: reveal 180ms ease-out; }
	.sheet {
		margin: auto;
		border: 2px solid oklch(var(--ink));
		border-radius: 22px;
		box-shadow: 6px 6px 0 var(--tape);
	}
}
@keyframes reveal {
	from { opacity: 0; transform: translateY(14px); }
}
.sheet::backdrop {
	background: rgb(31 23 46 / var(--shade, 0.55));
}
:global(html:has(dialog.sheet[open])) {
	overflow: hidden;
}
</style>
