<script setup>
import { computed, ref } from "vue";
import VueFeather from "vue-feather";
import SaveButton from "@/components/SaveButton.vue";
import { useEventsStore } from "@/stores/events.js";
import { categoryArtStyle, categoryIconStyle, categoryMeta } from "@/utils/categories.js";
import { dateStub, endingSoonLabel, parseMrt } from "@/utils/discovery.js";

const props = defineProps({
	event: { type: Object, required: true },
	showSavedCopyNote: { type: Boolean, default: false },
});

const events = useEventsStore();
const showMoreLocations = ref(false);
const showAllHours = ref(false);
// Opening hours can run to several lines ("Sun–Thu…", "Fri–Sat…", "Christmas Eve…"); show the first, fold the rest.
const hourLines = computed(() =>
	String(props.event.opening_hours || "")
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean)
);
const thumbnailBroken = ref(false);

const primaryCategory = computed(() => props.event.category?.[0] || "");
const hasPhoto = computed(() => Boolean(props.event.thumbnail) && !thumbnailBroken.value);
const sources = computed(() =>
	props.event.source?.length ? events.getSourcesData(props.event.source).filter(Boolean) : []
);
const location = computed(() => props.event.locationSummary || {});
const stub = computed(() => dateStub(props.event));
const endingSoon = computed(() => endingSoonLabel(props.event));
const places = computed(() => (Array.isArray(props.event.locations) ? props.event.locations.filter(Boolean) : []));
const mrt = computed(() => parseMrt(places.value[0]?.approximate_nearest_mrt));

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
		class="group relative flex h-full flex-col overflow-hidden rounded-[20px] bg-surface shadow-card ring-1 ring-line transition-[box-shadow,transform] duration-300 ease-out-quart hover:-translate-y-0.5 hover:shadow-lift"
	>
		<div class="relative aspect-[16/10] overflow-hidden bg-sunken">
			<component
				:is="event.link ? 'a' : 'div'"
				:href="event.link || undefined"
				:target="event.link ? '_blank' : undefined"
				:rel="event.link ? 'noopener' : undefined"
				:tabindex="event.link ? -1 : undefined"
				:aria-hidden="event.link ? 'true' : undefined"
				class="block h-full w-full"
			>
				<img
					v-if="hasPhoto"
					:src="event.thumbnail"
					alt=""
					class="h-full w-full object-cover transition-transform duration-700 ease-out-quart group-hover:scale-[1.04]"
					loading="lazy"
					@error="thumbnailBroken = true"
				/>
				<div v-else class="flex h-full w-full items-center justify-center" :style="categoryArtStyle(primaryCategory)">
					<VueFeather :type="categoryMeta(primaryCategory).icon" class="h-14 w-14" stroke-width="1.5" aria-hidden="true" />
				</div>
			</component>

			<!-- Ticket stub: the date at a glance -->
			<!-- Shadow sits on a wrapper: the stub's perforation mask would clip its own shadow -->
			<div v-if="stub" class="ticket-stub-shadow absolute bottom-0 left-4" aria-hidden="true">
				<div
					class="ticket-stub flex min-w-[3.75rem] flex-col items-center rounded-t-xl bg-surface px-3 pb-2 pt-2.5 text-center leading-none"
				>
					<span class="text-[11px] font-semibold text-accent-ink">{{ stub.label }}</span>
					<span class="mt-1 whitespace-nowrap font-display text-[1.2rem] font-extrabold tracking-tight text-ink">{{ stub.main }}</span>
					<span v-if="stub.sub" class="mt-1 text-[11px] font-medium text-ink-3">{{ stub.sub }}</span>
				</div>
			</div>

			<div class="absolute left-3 top-3 flex flex-wrap gap-1.5">
				<span
					v-if="endingSoon"
					class="inline-flex items-center gap-1 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-semibold text-surface backdrop-blur-sm"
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

			<p v-if="stub" class="sr-only">{{ event.displayDate }}</p>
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

			<p v-if="event.description" class="line-clamp-6 text-sm leading-relaxed text-ink-2">
				{{ event.description }}
			</p>

			<!-- When + where: pinned to the bottom so they line up across a row of cards.
			     Every row shares one icon column (14px + 8px gap) so text and MRT pills align. -->
			<div class="mt-auto min-w-0 space-y-2.5 pt-2 text-[13px] leading-5 text-ink-2">
				<p v-if="!stub" class="flex items-center gap-2 font-medium">
					<vue-feather type="calendar" class="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
					{{ event.displayDate || "Details coming soon" }}
				</p>
				<div v-if="hourLines.length" class="flex items-start gap-2">
					<vue-feather type="clock" class="mt-[3px] h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
					<div class="min-w-0">
						<p v-for="(line, i) in showAllHours ? hourLines : hourLines.slice(0, 1)" :key="i">
							{{ line }}
							<button
								v-if="i === 0 && hourLines.length > 1 && !showAllHours"
								type="button"
								class="relative ml-1 text-xs font-medium text-ink-3 underline decoration-line underline-offset-2 after:absolute after:-inset-2 after:content-[''] hover:text-ink"
								:aria-label="`Show ${hourLines.length - 1} more opening times`"
								@click="showAllHours = true"
							>+{{ hourLines.length - 1 }} more</button>
						</p>
					</div>
				</div>
				<div class="flex items-start gap-2">
					<vue-feather type="map-pin" class="mt-[3px] h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
					<div class="min-w-0 flex-1">
						<p class="truncate font-medium text-ink" :title="location.name">
							<a
								v-if="location.mapUrl"
								:href="location.mapUrl"
								target="_blank"
								rel="noopener"
								class="hover:text-accent-ink hover:underline"
								:aria-label="`${shortPlace(location.name)} (open in maps)`"
							>{{ shortPlace(location.name) }}</a>
							<span v-else>{{ shortPlace(location.name) }}</span>
						</p>
						<!-- MRT and the extra-locations toggle share one line -->
						<p v-if="mrt || location.additionalLocations" class="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
							<span v-if="mrt" class="flex min-w-0 items-center gap-1.5">
								<span class="flex shrink-0 gap-0.5">
									<span
										v-for="line in mrt.codes"
										:key="line.code"
										class="rounded-[5px] px-1 py-px text-[10px] font-bold leading-4 tracking-wide text-surface"
										:style="{ backgroundColor: line.colour }"
									>{{ line.code }}</span>
								</span>
								<span class="truncate">{{ mrt.name }}</span>
							</span>
							<button
								v-if="location.additionalLocations"
								type="button"
								class="relative inline-flex items-center gap-0.5 font-medium text-ink-3 after:absolute after:-inset-2 after:content-[''] hover:text-ink"
								:aria-expanded="showMoreLocations"
								@click="showMoreLocations = !showMoreLocations"
							>
								<span v-if="mrt" class="mr-1 text-line" aria-hidden="true">·</span>
								{{
									showMoreLocations
										? "Hide extra locations"
										: `+${location.additionalLocations} more ${location.additionalLocations === 1 ? "location" : "locations"}`
								}}
								<vue-feather
									type="chevron-down"
									class="h-3 w-3 transition-transform duration-200"
									:class="{ 'rotate-180': showMoreLocations }"
									aria-hidden="true"
								/>
							</button>
						</p>
						<ul v-if="showMoreLocations" class="mt-1.5 space-y-1 border-l border-line pl-2.5 text-xs">
							<li v-for="(other, i) in location.otherLocations" :key="i">
								<a
									v-if="other.mapUrl"
									:href="other.mapUrl"
									target="_blank"
									rel="noopener"
									class="font-medium text-ink hover:text-accent-ink hover:underline"
								>{{ shortPlace(other.name) }}</a>
								<span v-else class="font-medium text-ink">{{ shortPlace(other.name) }}</span>
							</li>
						</ul>
					</div>
				</div>
			</div>

			<!-- Sources sits in a reserved slot at the end of the last tag line, so it never wraps onto a line alone -->
			<div class="relative mt-2 border-t border-line/70 pt-2.5">
				<ul class="flex flex-wrap gap-1.5" :class="{ 'pr-12': sources.length }" aria-label="Categories">
					<li
						v-for="category in event.category"
						:key="category"
						class="inline-flex items-center gap-1 rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium leading-4 text-ink-2"
					>
						<VueFeather :type="categoryMeta(category).icon" class="h-3 w-3 shrink-0" :style="categoryIconStyle(category)" aria-hidden="true" />
						{{ category }}
					</li>
				</ul>
				<VMenu v-if="sources.length" class="absolute bottom-0 right-0" :distance="6" placement="top-end">
					<button
						type="button"
						:aria-label="`Event sources (${sources.length})`"
						:title="`Found on ${sources.length} ${sources.length === 1 ? 'source' : 'sources'}`"
						class="relative -mr-1.5 flex h-5 items-center gap-1 rounded-md px-1.5 text-xs font-medium tabular-nums leading-4 text-ink-3 transition-colors after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-[''] hover:bg-sunken hover:text-ink"
					>
						<vue-feather type="info" class="h-3.5 w-3.5" aria-hidden="true" />
						{{ sources.length }}
					</button>
					<template #popper>
						<div class="max-h-[50vh] w-[min(17rem,85vw)] overflow-y-auto rounded-xl bg-surface p-2 text-ink shadow-pop ring-1 ring-line">
							<p class="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-ink-3">Found on</p>
							<ol>
								<li v-for="(source, i) in sources" :key="i">
									<a
										:href="source.url"
										target="_blank"
										rel="noopener"
										class="group/source block rounded-lg px-2 py-1.5 hover:bg-sunken"
									>
										<span v-if="domainOf(source.url)" class="block text-[13px] font-semibold text-ink group-hover/source:text-accent-ink">{{ domainOf(source.url) }}</span>
										<span class="line-clamp-2 text-xs leading-snug text-ink-3">{{ source.title || source.url }}</span>
									</a>
								</li>
							</ol>
						</div>
					</template>
				</VMenu>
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
