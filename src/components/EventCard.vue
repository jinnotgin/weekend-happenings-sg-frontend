<script setup>
import EventGallery from "./EventGallery.vue";
import { actionLabel } from "@/utils/eventMedia.js";
import { computed } from "vue";
import VueFeather from "vue-feather";
import SaveButton from "@/components/SaveButton.vue";
import { useEventsStore } from "@/stores/events.js";
import { categoryArtStyle, categoryIconStyle, categoryMeta } from "@/utils/categories.js";
import { endingSoonLabel, formatEventDate, parseMrt } from "@/utils/discovery.js";

const props = defineProps({
	event: { type: Object, required: true },
	showSavedCopyNote: { type: Boolean, default: false },
});

const events = useEventsStore();
const hourLines = computed(() =>
	String(props.event.opening_hours || "")
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean)
);


const primaryCategory = computed(() => props.event.category?.[0] || "");

const sources = computed(() =>
	props.event.source?.length ? events.getSourcesData(props.event.source).filter(Boolean) : []
);
// Each record is one place. Commas can separate rooms or parts of a single address.
const places = computed(() => {
	const records = Array.isArray(props.event.locations) ? props.event.locations.filter(Boolean) : [];
	return (records.length ? records : [{}]).map((place) => ({
		name: place.name || place.approximate_region || props.event.location || "Details coming soon",
		mapUrl: place.google_maps_url,
		mrt: parseMrt(place.approximate_nearest_mrt),
	}));
});
const singlePlace = computed(() => places.value.length === 1 ? places.value[0] : null);
const displayDate = computed(() => formatEventDate(props.event));
const showTicket = computed(() => displayDate.value && displayDate.value.length <= 32);
const endingSoon = computed(() => endingSoonLabel(props.event));

// "https://www.honeykidsasia.com/..." -> "honeykidsasia.com"
function domainOf(url) {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return "";
	}
}

// "Supertree Grove, Gardens by the Bay, 18 Marina..." reads best as its first meaningful segment.
function shortPlace(name) {
	if (!name) return "";
	const parts = String(name).split(/,\s*/).filter(Boolean);
	const first = parts.find((part) => !/^(#|\d|blk\b|block\b)/i.test(part)) || parts[0];
	return first || name;
}
</script>

<template>
	<article
		class="flex min-w-0 flex-col overflow-hidden bg-surface"
	>
		<div class="relative aspect-16/9 overflow-hidden bg-sunken">
			<EventGallery :event="event">
				<div class="flex h-full w-full items-center justify-center" :style="categoryArtStyle(primaryCategory)">
					<VueFeather :type="categoryMeta(primaryCategory).icon" class="h-14 w-14" stroke-width="1.5" aria-hidden="true" />
				</div>
			</EventGallery>

			<!-- Ticket stub: the date at a glance -->
			<!-- Shadow sits on a wrapper: the stub's perforation mask would clip its own shadow -->
			<div v-if="showTicket" class="ticket-stub-shadow pointer-events-none absolute inset-x-4 bottom-0 max-w-[65%]">
				<p class="ticket-stub max-w-full truncate w-fit rounded-t-xl bg-surface px-3 pb-1 pt-3 text-sm font-semibold text-accent-ink">
					{{ displayDate }}
				</p>
			</div>

			<div class="absolute left-3 top-3 flex flex-wrap gap-1.5">
				<span
					v-if="endingSoon"
					class="inline-flex items-center gap-1 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-semibold text-surface backdrop-blur-xs"
				>
					<span class="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden="true"></span>
					{{ endingSoon }}
				</span>
				<span v-if="event.isNew" class="rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-surface">
					New<span class="sr-only">:</span>
				</span>
			</div>
			<div class="absolute right-3 top-3">
				<SaveButton :event="event" />
			</div>
		</div>

		<div class="flex flex-1 flex-col gap-2.5 px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5">
			<p v-if="showSavedCopyNote" class="rounded-lg bg-sunken px-2.5 py-1.5 text-xs text-ink-2">
				Not in the current listings. Showing your saved copy.
			</p>

			<h3 class="font-display text-[1.15rem] font-bold leading-snug tracking-[-0.01em] text-ink sm:text-[1.25rem]">
				<a
					v-if="event.link"
					:href="event.link"
					target="_blank"
					rel="noopener"
					class="decoration-accent decoration-2 underline-offset-[5px] hover:underline"
				>{{ event.title }}</a>
				<span v-else>{{ event.title }}</span>
			</h3>

			<p v-if="event.description" class="text-sm leading-relaxed text-ink-2">
				{{ event.description }}
			</p>

			<div class="mt-auto min-w-0 space-y-2.5 pt-2 text-[13px] leading-5 text-ink-2">
				<p v-if="!showTicket" class="flex items-center gap-2 font-medium">
					<vue-feather type="calendar" class="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
					{{ displayDate || "Details coming soon" }}
				</p>
				<div v-if="hourLines.length" class="flex items-start gap-2">
					<vue-feather type="clock" class="mt-[3px] h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
					<div class="min-w-0 space-y-1 wrap-anywhere">
						<p v-for="(line, i) in hourLines" :key="i">{{ line }}</p>
					</div>
				</div>
				<div class="flex items-start gap-2">
					<vue-feather type="map-pin" class="mt-[3px] h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
					<div class="min-w-0 flex-1">
						<p v-if="!singlePlace" class="mb-1 font-semibold text-ink">{{ places.length }} locations</p>
						<ul role="list" aria-label="Event locations">
							<li v-for="(place, index) in places" :key="index" :class="{ 'border-b border-line py-3 last:border-0': !singlePlace }">
								<component
									:is="place.mapUrl ? 'a' : 'div'"
									:href="place.mapUrl || undefined"
									:target="place.mapUrl ? '_blank' : undefined"
									:rel="place.mapUrl ? 'noopener' : undefined"
									class="flex items-center gap-2"
									:class="{ 'min-h-11': !singlePlace && place.mapUrl }"
								>
									<span class="min-w-0 flex-1">
										<span class="block font-medium text-ink wrap-anywhere" :class="{ 'hover:text-accent-ink hover:underline': place.mapUrl }">
											{{ place.name }}<span v-if="place.mapUrl" class="sr-only"> (open in maps)</span>
										</span>
										<span v-if="place.mrt" class="mt-1 flex flex-wrap items-center gap-1 text-xs">
											<span
												v-for="line in place.mrt.codes"
												:key="line.code"
												class="rounded-[5px] px-1 py-px text-[10px] font-bold leading-4 tracking-wide text-surface"
												:style="{ backgroundColor: line.colour }"
											>{{ line.code }}</span>
											<span class="wrap-anywhere">{{ place.mrt.name }}</span>
										</span>
									</span>
									<VueFeather v-if="!singlePlace && place.mapUrl" type="navigation" class="size-4 shrink-0 text-night" aria-hidden="true" />
								</component>
							</li>
						</ul>
					</div>
				</div>
			</div>

			<div v-if="event.socials?.length || event.links?.venue || (event.links?.tickets && event.links.tickets !== event.link)" class="flex flex-wrap gap-2 text-xs font-semibold">
				<a v-if="event.links?.tickets && event.links.tickets !== event.link" :href="event.links.tickets" target="_blank" rel="noopener"
					class="rounded-full bg-accent px-3 py-2 text-ink">Get tickets ↗</a>
				<a v-if="event.links?.venue && event.links.venue !== event.link" :href="event.links.venue" target="_blank" rel="noopener"
					class="rounded-full bg-sunken px-3 py-2">Venue ↗</a>
				<a v-for="account in event.socials" :key="account.url" :href="account.url" target="_blank" rel="noopener"
					class="inline-flex items-center gap-1.5 rounded-full bg-sunken px-3 py-2 hover:underline">
					<VueFeather :type="['Instagram','Facebook','YouTube'].includes(account.platform) ? account.platform.toLowerCase() : 'external-link'" class="size-3.5" aria-hidden="true" />
					{{ account.entity === 'organiser' ? 'Organiser’s ' : account.entity === 'venue' ? 'Venue’s ' : '' }}{{ account.platform }}{{ account.type === 'post' ? ' post' : '' }}
				</a>
			</div>
			<div v-if="event.link || singlePlace?.mapUrl" class="mt-2 flex items-stretch gap-2.5">
				<a
					v-if="singlePlace?.mapUrl"
					:href="singlePlace?.mapUrl"
					target="_blank"
					rel="noopener"
					:aria-label="`Navigate to ${shortPlace(singlePlace.name)} in Google Maps`"
					title="Open in Google Maps"
					class="flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-full border border-night text-sm font-semibold text-night hover:bg-sunken"
					:class="{ 'flex-1': !event.link }"
				>
					<VueFeather
						type="navigation"
						class="size-5"
						:class="{ '-translate-x-px translate-y-px': event.link }"
						aria-hidden="true"
					/>
					<span v-if="!event.link">Open in Google Maps</span>
				</a>
				<a
					v-if="event.link"
					:href="event.link"
					target="_blank"
					rel="noopener"
					class="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-night px-3 py-3 text-center text-sm font-semibold text-cream hover:bg-night-2"
				>
					{{ actionLabel(event.links?.kind) }} <VueFeather type="arrow-up-right" class="size-4 shrink-0" aria-hidden="true" />
				</a>
			</div>
			<div class="relative mt-2 border-t border-line/70 pt-2.5">
				<ul class="flex flex-wrap gap-1.5" aria-label="Categories">
					<li
						v-for="category in event.category"
						:key="category"
						class="inline-flex items-center gap-1 rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium leading-4 text-ink-2"
					>
						<VueFeather :type="categoryMeta(category).icon" class="h-3 w-3 shrink-0" :style="categoryIconStyle(category)" aria-hidden="true" />
						{{ category }}
					</li>
				</ul>
				<details v-if="sources.length" class="mt-3 text-sm">
					<summary class="cursor-pointer py-2 font-medium">Sources ({{ sources.length }})</summary>
					<ol>
						<li v-for="(source, i) in sources" :key="i">
							<a :href="source.url" target="_blank" rel="noopener" class="block rounded-lg p-2 hover:bg-sunken">
								<span class="block font-semibold">{{ domainOf(source.url) }}</span>
								<span class="text-xs text-ink-2 wrap-anywhere">{{ source.title || source.url }}</span>
							</a>
						</li>
					</ol>
				</details>
			</div>
		</div>
	</article>
</template>

<style scoped>
/* Lifts the stub off pale photos (white posters, flyers) */
.ticket-stub-shadow {
	filter: drop-shadow(0 -1px 0 oklch(0.25 0.02 40 / 0.06)) drop-shadow(0 -2px 6px oklch(0.25 0.03 40 / 0.14));
}

/* Perforated top edge, like a torn ticket */
.ticket-stub {
	-webkit-mask: radial-gradient(circle 3px at 6px 0, transparent 97%, #000 100%) -1px 0 / 12px 100% repeat-x;
	mask: radial-gradient(circle 3px at 6px 0, transparent 97%, #000 100%) -1px 0 / 12px 100% repeat-x;
}
</style>
