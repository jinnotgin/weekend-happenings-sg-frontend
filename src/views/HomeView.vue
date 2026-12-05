<script setup>
import {
	computed,
	ref,
	watch,
} from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useEventsStore } from "@/stores/events.js";
import { useSavedEventsStore } from "@/stores/savedEvents.js";
import { isWithinLastDays, getDateRanges } from "@/utils.js";
import { dateKey, eventDateRange, matchesCategories, matchesDates, matchesRadius, normalizeSearch, searchIndex, singaporeDate } from "@/utils/discovery.js";
import VueFeather from "vue-feather";
import CurvedLoop from "@/components/CurvedLoop.vue";
import SaveButton from "@/components/SaveButton.vue";

const events = useEventsStore();
const savedEvents = useSavedEventsStore();
const route = useRoute();
const router = useRouter();
const props = defineProps({
	activeTimeRange: String,
	activeCategories: { type: Array, default: () => [] },
	search: String,
	startDate: String,
	endDate: String,
	areaSelection: Object,
	activeLocation: String,
	userLocation: Object,
	locationStatus: String,
});

const NEAR_ME_RADIUS_KM = 10;
const NEW_EVENT_WINDOW_DAYS = 7;
const formattedGenerationDate = computed(() => {
	if (!events.generationTime) {
		return "";
	}
	const generationDate = new Date(events.generationTime);
	if (Number.isNaN(generationDate.getTime())) {
		return "";
	}
	const datePart = generationDate.toLocaleDateString("en-GB", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
	const timePart = generationDate.toLocaleTimeString("en-GB", {
		hour: "numeric",
		minute: "2-digit",
		second: "2-digit",
		hour12: true,
	});
	const normalizedTime = timePart
		.replace(/\s?(am|pm)$/i, (_, meridiem) => ` ${meridiem.toLowerCase()}`)
		.trim();
	return `${datePart}, ${normalizedTime}`;
});

const createLocationSummary = (event) => {
	const locationsArray = Array.isArray(event.locations)
		? event.locations.filter(Boolean)
		: [];
	const fallbackName =
		event.location ||
		locationsArray[0]?.name ||
		locationsArray[0]?.approximate_region ||
		"Details coming soon";

	const summarizeLocation = (location, fallback) => {
		if (!location) {
			return null;
		}
		const detailSegments = [];
		if (location.approximate_region) {
			detailSegments.push(location.approximate_region);
		}
		if (location.approximate_nearest_mrt) {
			detailSegments.push(
				`Near ${location.approximate_nearest_mrt}`
			);
		}
		return {
			name:
				location.name ||
				location.approximate_region ||
				fallback,
			details: detailSegments.join(" • ") || null,
			mapUrl: location.google_maps_url || null,
			venueId: location.venue_id || null,
			venueName:
				location.venue_name ||
				location.name ||
				null,
		};
	};

	if (!locationsArray.length) {
		return {
			name: fallbackName,
			details: null,
			mapUrl: null,
			venueId: null,
			venueName: null,
			additionalLocations: 0,
			otherLocations: [],
		};
	}

	const [primaryLocation, ...otherLocationsRaw] = locationsArray;
	const primarySummary = summarizeLocation(primaryLocation, fallbackName);
	const otherLocations = otherLocationsRaw
		.map((location) => summarizeLocation(location, fallbackName))
		.filter(Boolean);

	return {
		name: primarySummary?.name || fallbackName,
		details: primarySummary?.details || null,
		mapUrl: primarySummary?.mapUrl || null,
		venueId: primarySummary?.venueId || null,
		venueName: primarySummary?.venueName || null,
		additionalLocations: otherLocations.length,
		otherLocations,
	};
};

const getEventVenueIds = (event) => {
	return (Array.isArray(event.locations) ? event.locations : [])
		.map((location) => location?.venue_id)
		.filter(Boolean);
};

// single-venue filter from the query string, e.g. /?venue=v_esplanade
const activeVenueId = computed(() => {
	const rawVenue = route.query.venue;
	const venueId = Array.isArray(rawVenue) ? rawVenue[0] : rawVenue;
	return venueId ? events.resolveVenueId(venueId) : null;
});

const activeVenueName = computed(() => {
	if (!activeVenueId.value) {
		return "";
	}
	return (
		events.getVenueName(activeVenueId.value) ||
		"this venue"
	);
});

const isSavedFilterActive = computed(() => {
	return route.path === "/saved";
});

// events at the selected venue regardless of date / category, to hint at other periods
const activeVenueTotalEvents = computed(() => {
	if (!activeVenueId.value) {
		return 0;
	}
	return events.eventCountsByVenueId.get(activeVenueId.value) || 0;
});

function clearVenueFilter() {
	const { venue, ...restQuery } = route.query;
	router.replace({ query: restQuery });
}

// Skip the "New" badge when most events are new (e.g. the first run with first_seen data),
// since it would then be on nearly every card and carry no information.
const shouldShowNewBadges = computed(() => {
	if (!events.items.length) {
		return false;
	}
	const newCount = events.items.filter((item) =>
		isWithinLastDays(item.first_seen, NEW_EVENT_WINDOW_DAYS)
	).length;
	return newCount > 0 && newCount / events.items.length < 0.5;
});

const isNewEvent = (event) => {
	return (
		shouldShowNewBadges.value &&
		isWithinLastDays(event.first_seen, NEW_EVENT_WINDOW_DAYS)
	);
};

const searchableEvents = computed(() => events.items.map((event) => ({ event, text: searchIndex(event) })));

function savedGroup(event, today) {
	const range = eventDateRange(event.daterange);
	if (!range) return "Dates to confirm";
	return range[1] < today ? "Past events" : "Upcoming";
}

const filteredEvents = computed(() => {
	const today = singaporeDate();
	let candidates;
	if (isSavedFilterActive.value) {
		const currentById = new Map(events.items.filter((event) => event.id).map((event) => [event.id, event]));
		const groups = { "Upcoming": 0, "Dates to confirm": 1, "Past events": 2 };
		candidates = savedEvents.list.map(({ id, event }) => currentById.get(id) || { ...event, source: [], isSavedCopy: true })
			.map((event) => ({ ...event, savedGroup: savedGroup(event, today) }))
			.sort((a, b) => {
				const groupDifference = groups[a.savedGroup] - groups[b.savedGroup];
				const first = eventDateRange(a.daterange)?.[0] || "";
				const second = eventDateRange(b.daterange)?.[0] || "";
				return groupDifference || (a.savedGroup === "Past events" ? second.localeCompare(first) : first.localeCompare(second));
			});
	} else {
		const terms = normalizeSearch(props.search).split(" ").filter(Boolean);
		const [year, month, day] = today.split("-").map(Number);
		const localCalendarDay = new Date(year, month - 1, day, 12);
		const preset = getDateRanges(localCalendarDay)[props.activeTimeRange];
		const dates = props.activeTimeRange === "custom"
			? [dateKey(props.startDate), dateKey(props.endDate)]
			: props.activeTimeRange === "today" ? [today, today] : preset?.map(dateKey) || [];
		const matchesLocation = (event) => {
			if (activeVenueId.value) return getEventVenueIds(event).includes(activeVenueId.value);
			if (props.activeLocation === "map") return matchesRadius(event, props.areaSelection?.point, props.areaSelection?.radius);
			if (props.activeLocation === "nearMe") return props.locationStatus === "ready" && matchesRadius(event, props.userLocation, NEAR_ME_RADIUS_KM);
			if (!props.activeLocation || props.activeLocation === "anywhere") return true;
			return event.locations?.some((place) => place?.approximate_region?.toLowerCase() === props.activeLocation.toLowerCase());
		};
		candidates = searchableEvents.value.filter(({ event, text }) =>
			terms.every((term) => text.includes(term)) &&
			(!(dates[0] && dates[1] && dates[0] > dates[1])) &&
			matchesDates(event, ...dates) &&
			matchesCategories(event, props.activeCategories) &&
			matchesLocation(event)
		).map(({ event }) => event);
	}

	return candidates.map((event) => ({
		...event,
		locationSummary: createLocationSummary(event),
		isNew: isNewEvent(event),
	}));
});

const expandedLocationCards = ref(new Set());

const resetLocationExpansions = () => {
	expandedLocationCards.value = new Set();
};

const isLocationsExpanded = (index) => {
	return expandedLocationCards.value.has(index);
};

const toggleLocationsExpanded = (index) => {
	const next = new Set(expandedLocationCards.value);
	if (next.has(index)) {
		next.delete(index);
	} else {
		next.add(index);
	}
	expandedLocationCards.value = next;
};
const isAwaitingLocationResults = computed(() => {
	return (
		!isSavedFilterActive.value && props.activeLocation === "nearMe" &&
		props.locationStatus === "locating"
	);
});

const shouldShowEmptyState = computed(() => {
	if (isAwaitingLocationResults.value) {
		return false;
	}
	return filteredEvents.value.length === 0;
});

watch(filteredEvents, resetLocationExpansions);

const compactDateFormat = new Intl.DateTimeFormat("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
function shortDate(event) {
	const dates = eventDateRange(event.daterange);
	if (!dates) return event.datetime;
	if (dates[0] === dates[1]) return compactDateFormat.format(new Date(dates[0]));
	return compactDateFormat.formatRange?.(new Date(dates[0]), new Date(dates[1])) || event.datetime;
}

async function retryFetchEvents() {
	try { await events.fetchEvents(); } catch { /* Keep the retry and saved copies available. */ }
}

</script>

<template>
	<main class="flex flex-col gap-3 px-0">
		<div class="mx-auto flex w-full scale-125 flex-col items-center bg-white/85 backdrop-blur pb-14 sm:pb-28"
			v-if="!isSavedFilterActive && events.displayEventsStatus !== 'success'">
			<!-- hack: using scale-125 to combat the popping issue-->
			<div class="flex w-full flex-col items-center gap-6" v-show="events.displayEventsStatus === 'idle' ||
				events.displayEventsStatus === 'fetching'
				">
				<!-- hack: due to using scale-125, we will begin with "p" and end with "Scoo" (rather than end with "Scoop")-->
				<!-- CurveLoop component has a hack as well due to this, refer to the component to see more -->
				<CurvedLoop marquee-text="p ✦ Buzz ✦ Scoo" text-class="font-sans uppercase tracking-[0.35em]" :speed="3.5"
					:curve-amount="400" :interactive="false" />
			</div>
			<div v-show="events.displayEventsStatus === 'error'"
				class="mx-auto w-full max-w-6xl rounded-[32px] border-4 border-black bg-[#ff8ba7]/20 px-4 py-8 text-center font-sans shadow-[8px_8px_0_#1f1b2c] backdrop-blur sm:px-8 sm:py-10 sm:shadow-[16px_16px_0_#f15a24]">
				<p class="text-base font-semibold text-[#1f1b2c] sm:text-2xl">
					There was an error loading this page.
				</p>
				<p class="mt-4 text-xs uppercase tracking-[0.3em] text-[#f15a24] sm:text-sm">
					Please try again later!
				</p>
			</div>
		</div>
		<div v-show="isSavedFilterActive || events.displayEventsStatus === 'success'" class="flex flex-col gap-2 pb-3 sm:gap-4">
			<div v-if="isSavedFilterActive && events.fetchEventsStatus === 'error'" role="alert"
				class="rounded-2xl border-2 border-[#f15a24] bg-[#ffe066]/30 px-4 py-4 font-sans text-sm">
				<p>We couldn't check for updates. Your saved copies are still available.</p>
				<button type="button" @click="retryFetchEvents" class="mt-3 rounded-full border-2 border-black bg-[#ffe066] px-4 py-2 font-semibold focus-visible:ring-4 focus-visible:ring-[#8ec5ff]/60">Retry</button>
			</div>
			<p v-else-if="isSavedFilterActive && (events.fetchEventsStatus === 'idle' || events.fetchEventsStatus === 'fetching')" class="text-center font-sans text-sm">Checking for updates…</p>
			<div v-if="isAwaitingLocationResults"
				class="mx-auto w-full max-w-6xl rounded-[32px] border-4 border-black bg-white/80 px-4 py-8 text-center font-sans text-sm shadow-[8px_8px_0_#1f1b2c] backdrop-blur sm:px-8 sm:py-12 sm:text-lg sm:shadow-[16px_16px_0_#1f1b2c]">
				<p class="font-sans text-sm text-[#1f1b2c] sm:text-base">
					Finding events near you…
				</p>
			</div>
			<div v-show="shouldShowEmptyState"
				class="mx-auto w-full max-w-6xl rounded-[32px] border-4 border-black bg-white/80 px-4 py-8 text-center font-sans text-sm shadow-[8px_8px_0_#1f1b2c] backdrop-blur sm:px-8 sm:py-12 sm:text-lg sm:shadow-[16px_16px_0_#1f1b2c]">
				<template v-if="activeVenueId">
					<p>No events at {{ activeVenueName }} for this category / time period.</p>
					<p class="mt-4 text-xs uppercase tracking-[0.3em] text-[#f15a24] sm:text-sm">
						<template v-if="activeVenueTotalEvents > 0">
							{{ activeVenueTotalEvents }} event<span v-if="activeVenueTotalEvents > 1">s</span>
							listed here for other dates or categories - try widening your filters!
						</template>
						<template v-else>No events listed here right now.</template>
					</p>
					<button type="button"
						class="mt-6 rounded-full border-2 border-black bg-[#ffe066] px-4 py-2 font-sans text-xs font-semibold uppercase tracking-[0.2em] text-[#1f1b2c] shadow-[4px_4px_0_#1f1b2c] transition-transform hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#f15a24] sm:text-sm"
						@click="clearVenueFilter">
						Show all venues
					</button>
				</template>
				<template v-else-if="isSavedFilterActive && savedEvents.count === 0">
					<p>You haven't saved anything yet. ⭐</p>
					<p class="mt-3 text-[#1f1b2c]/80">
						Tap the
						<vue-feather type="star" class="inline-block h-4 w-4 align-[-2px]" aria-hidden="true" />
						<span class="sr-only">star</span>
						on an event to save it here.
					</p>
					<p class="mt-4 text-xs uppercase tracking-[0.3em] text-[#f15a24] sm:text-sm">
						<RouterLink to="/" class="inline-flex min-h-[44px] min-w-[44px] items-center underline decoration-2 underline-offset-4">Explore events</RouterLink>
					</p>
				</template>
				<template v-else-if="isSavedFilterActive">
					<p>No saved events match these filters.</p>
					<p class="mt-4 text-xs uppercase tracking-[0.3em] text-[#f15a24] sm:text-sm">
						Try widening your filters, or
						<RouterLink to="/" class="underline decoration-2 underline-offset-4 hover:text-[#1f1b2c]">
							browse all events</RouterLink>.
					</p>
				</template>
				<template v-else>
					<p>No events match your search and filters.</p>
					<p class="mt-4 text-xs uppercase tracking-[0.3em] text-[#f15a24] sm:text-sm">
						Try adjusting your filters for more results!
					</p>
				</template>
			</div>
			<p v-if="!isSavedFilterActive && events.displayEventsStatus === 'success' && !isAwaitingLocationResults"
				class="px-3.5 py-1 text-sm font-semibold text-[#1f1b2c]/80 sm:px-6" role="status">
				{{ filteredEvents.length }} {{ filteredEvents.length === 1 ? 'event' : 'events' }}
			</p>
			<ul class="flex flex-col gap-2.5 sm:gap-4" v-show="filteredEvents.length > 0">
				<li v-for="(event, index) in filteredEvents" :key="event.id || index" class="transition-transform duration-200"
					data-event-card :data-event-index="index">
					<h2 v-if="event.savedGroup && (index === 0 || event.savedGroup !== filteredEvents[index - 1].savedGroup)"
						class="mb-2 px-3.5 font-serif text-xl font-bold sm:px-6">{{ event.savedGroup }}</h2>
					<div
						class="group relative overflow-hidden rounded-[18px] border-2 border-black bg-white/90 px-3 py-2 shadow-[3px_3px_0_#1f1b2c] sm:px-6 sm:py-4 sm:shadow-[6px_6px_0_#1f1b2c]">
						<div
							class="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gradient-to-br from-[#ffe066] via-[#ff8ba7] to-[#8ec5ff] opacity-40 blur-3xl transition-opacity group-hover:opacity-60">
						</div>
						<div class="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-8">
							<div class="flex min-w-0 flex-1 flex-col gap-2">
								<p v-if="event.isSavedCopy && events.fetchEventsStatus === 'success'" class="font-sans text-xs text-[#1f1b2c]/70">Not in the current listings. Showing your saved copy.</p>
								<div class="flex items-start gap-2">
									<div class="min-w-0 flex-1">
										<component :is="event.link ? 'a' : 'span'" :href="event.link" target="_blank" rel="noopener"
											class="flex min-h-[44px] items-center break-words py-0.5 text-base font-bold leading-snug text-[#1f1b2c] hover:underline sm:text-2xl">
											<span>{{ event.title }}</span>
											<span v-if="event.isNew" class="ml-2 shrink-0 rounded-full bg-[#ffe066] px-1.5 text-xs">New</span>
										</component>
										<p v-if="shortDate(event)" class="text-sm font-semibold text-[#1f1b2c]">{{ shortDate(event) }}</p>
										<p class="mt-0.5 break-words text-sm text-[#1f1b2c]/80">{{ event.locationSummary.details || event.locationSummary.name }}</p>
										<p v-if="typeof event.price === 'string' && event.price.trim()" class="text-sm">{{ event.price }}</p>
									</div>
									<img v-if="event.thumbnail" :src="event.thumbnail" alt="" loading="lazy" @error="(error) => { error.target.hidden = true; }"
										class="mt-0.5 h-14 w-14 shrink-0 rounded-lg border border-[#1f1b2c]/30 object-cover sm:hidden" />
								</div>
								<p class="hidden text-base leading-relaxed sm:block">{{ event.description }}</p>
								<div class="relative border-t border-[#1f1b2c]/15">
									<details>
										<summary class="flex min-h-[44px] w-[calc(100%_-_88px)] cursor-pointer items-center gap-1 rounded-lg px-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2">
											<span aria-hidden="true">＋</span> Event details
										</summary>
										<p class="mb-2 text-sm leading-relaxed sm:hidden">{{ event.description }}</p>
								<div class="grid items-start gap-3 sm:grid-cols-3 sm:gap-6">
									<div
										class="rounded-2xl border-2 border-dashed border-[#1f1b2c]/40 bg-[#ffe066]/30 px-3 py-2.5 sm:px-4 sm:py-3">
										<p class="font-sans text-xs uppercase tracking-[0.3em] text-[#f15a24]">
											Date
										</p>
										<p class="mt-2 font-serif text-base text-[#1f1b2c] sm:text-lg">
											{{ event.datetime }}
										</p>
										<template v-if="event.opening_hours">
											<p
												v-for="(line, i) in event.opening_hours.split('\n')"
												:key="i"
												class="mt-1 font-sans text-xs text-[#1f1b2c]/80"
											>{{ line }}</p>
										</template>
									</div>
									<div
										class="rounded-2xl border-2 border-dashed border-[#1f1b2c]/40 bg-[#8ec5ff]/20 px-3 py-2.5 sm:px-4 sm:py-3">
										<p class="font-sans text-xs uppercase tracking-[0.3em] text-[#f15a24]">
											Location
										</p>
										<div class="mt-2 flex flex-col gap-2">
											<div class="flex items-start gap-2">
												<div class="flex-1 flex flex-col gap-1 lg:gap-1.5">
													<p class="font-serif text-base text-[#1f1b2c] sm:text-lg">
														{{
															event.locationSummary.name
														}}
													</p>
													<p v-if="event.locationSummary.details" class="font-sans text-xs text-[#1f1b2c]/70">
														{{
															event.locationSummary.details
														}}
													</p>
												</div>
												<!-- stack icons vertically while the location column is narrow -->
												<div v-if="event.locationSummary.mapUrl"
													class="flex shrink-0 items-center gap-2 sm:flex-col sm:gap-4 xl:flex-row xl:gap-2">
													<a v-if="event.locationSummary.mapUrl" :href="event.locationSummary.mapUrl" target="_blank"
														rel="noopener"
														class="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-[#1f1b2c]/40 bg-white/70 p-1.5 text-[#1f1b2c] transition-colors hover:bg-[#1f1b2c] hover:text-white">
														<vue-feather type="map-pin" class="h-4 w-4" />
														<span class="sr-only">Open
															map</span>
													</a>
												</div>
											</div>
											<div v-if="event.locationSummary.additionalLocations" class="flex flex-col gap-2">
												<button type="button"
													class="inline-flex min-h-[44px] min-w-[44px] items-center gap-1 self-start rounded-full border border-[#1f1b2c]/30 bg-transparent px-2.5 py-1 text-xs font-sans text-[#1f1b2c] transition-colors hover:border-[#1f1b2c] hover:bg-[#1f1b2c]/5"
													@click="toggleLocationsExpanded(index)" :aria-expanded="isLocationsExpanded(index)"
													:aria-controls="`event-location-list-${index}`">
													<vue-feather :type="isLocationsExpanded(index) ? 'chevron-up' : 'chevron-down'"
														class="h-3.5 w-3.5" />
													<span v-if="!isLocationsExpanded(index)">
														+{{
															event.locationSummary.additionalLocations
														}}
														more
														location<span v-if="event.locationSummary.additionalLocations > 1">s</span>
													</span>
													<span v-else>Hide
														extra
														locations</span>
												</button>
												<ul v-if="isLocationsExpanded(index)" :id="`event-location-list-${index}`"
													class="space-y-2 border-t border-dashed border-[#1f1b2c]/20 pt-2">
													<li v-for="(location, locationIndex) in event.locationSummary.otherLocations"
														:key="locationIndex" class="flex items-start gap-2">
														<span class="mt-2 inline-block h-1.5 w-1.5 rounded-full bg-[#1f1b2c]/50"></span>
														<div class="flex flex-1 flex-col gap-1">
															<div class="flex items-start gap-2">
																<p class="font-serif text-sm text-[#1f1b2c]">
																	{{
																		location.name
																	}}
																</p>
																<a v-if="location.mapUrl" :href="location.mapUrl" target="_blank" rel="noopener"
																	class="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-[#1f1b2c]/40 bg-white/70 p-1 text-[#1f1b2c] transition-colors hover:bg-[#1f1b2c] hover:text-white">
																	<vue-feather type="map-pin" class="h-3.5 w-3.5" />
																	<span class="sr-only">Open
																		map
																		for
																		{{
																			location.name
																		}}</span>
																</a>
															</div>
															<p v-if="location.details" class="font-sans text-xs text-[#1f1b2c]/70">
																{{
																	location.details
																}}
															</p>
														</div>
													</li>
												</ul>
											</div>
										</div>
									</div>
									<div
										class="rounded-2xl border-2 border-dashed border-[#1f1b2c]/40 bg-[#ff8ba7]/20 px-3 py-2.5 sm:px-4 sm:py-3">
										<p class="font-sans text-xs uppercase tracking-[0.3em] text-[#f15a24]">
											Type
										</p>
										<div class="mt-2 flex flex-wrap gap-2">
											<span v-for="(category, index) in event.category" :key="index"
												class="rounded-full border-2 border-[#1f1b2c] bg-white/80 px-3 py-1 font-sans text-xs uppercase tracking-[0.2em] text-[#1f1b2c]">
												{{ category }}
											</span>
										</div>
									</div>
								</div>
									<div v-if="event.source?.length" class="py-3 text-sm">
										<p class="font-semibold">Sources</p>
										<ul class="mt-1 flex flex-wrap gap-x-4 gap-y-2">
											<li v-for="(source, sourceIndex) in events.getSourcesData(event.source).filter(Boolean)" :key="sourceIndex">
												<a :href="source.url" target="_blank" rel="noopener" class="inline-flex min-h-[44px] min-w-[44px] items-center underline underline-offset-4">{{ source.name }}</a>
											</li>
										</ul>
									</div>
									</details>
									<div class="absolute right-0 top-0">
										<SaveButton :event="event" />
									</div>
								</div>
							</div>
							<div v-if="event.thumbnail" class="hidden sm:block lg:w-64 lg:flex-none">
								<div class="block overflow-hidden rounded-[24px] border-4 border-black bg-white shadow-[8px_8px_0_#1f1b2c] transition-transform duration-200 hover:-translate-y-1 hover:shadow-[12px_12px_0_#f15a24]">
									<img :src="event.thumbnail" :alt="event.title" @error="(error) => { error.target.hidden = true; }" class="aspect-video w-full object-cover"
										loading="lazy" />
								</div>
							</div>
						</div>
					</div>
				</li>
			</ul>
			<p class="text-center font-sans text-xs sm:text-sm uppercase tracking-[0.3em] text-[#1f1b2c]/70"
				v-show="filteredEvents.length > 0 && !isSavedFilterActive">
				Events sourced on {{ formattedGenerationDate }}. Double-check details before you go.
			</p>
		</div>
	</main>
</template>
