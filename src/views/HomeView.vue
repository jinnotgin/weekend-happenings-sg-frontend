<script setup>
import { computed, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { useEventsStore } from "@/stores/events.js";
import { useSavedEventsStore } from "@/stores/savedEvents.js";
import { isWithinLastDays } from "@/utils.js";
import {
	compareSavedEvents,
	formatEventDate,
	matchesCategories,
	matchesDates,
	matchesRadius,
	normalizeSearch,
	savedGroup,
	searchIndex,
	singaporeDate,
	presetDateRange,
	formatRangeLabel,
} from "@/utils/discovery.js";
import VueFeather from "vue-feather";
import EventCard from "@/components/EventCard.vue";
import RoundelMark from "@/components/RoundelMark.vue";

const events = useEventsStore();
const savedEvents = useSavedEventsStore();
const route = useRoute();
const router = useRouter();
const props = defineProps({
	activeTimeRange: { type: String, default: "thisWeekend" },
	activeCategories: { type: Array, default: () => [] },
	search: { type: String, default: "" },
	startDate: { type: String, default: "" },
	endDate: { type: String, default: "" },
	areaSelection: Object,
	activeLocation: { type: String, default: "anywhere" },
	userLocation: Object,
	locationStatus: String,
});
const emit = defineEmits(["reset-filters", "result-count", "result-picks"]);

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
			detailSegments.push(`Near ${location.approximate_nearest_mrt}`);
		}
		return {
			name: location.name || location.approximate_region || fallback,
			details: detailSegments.join(" • ") || null,
			mapUrl: location.google_maps_url || null,
			venueId: location.venue_id || null,
			venueName: location.venue_name || location.name || null,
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
	return events.getVenueName(activeVenueId.value) || "this venue";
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

const activeDates = computed(() =>
	presetDateRange(props.activeTimeRange, { startDate: props.startDate, endDate: props.endDate })
);
const rangeLabel = computed(() => formatRangeLabel(activeDates.value));
// Short settle after a filter change (events.triggerFakeLoading), shown in place, not as a full reload.
const isFilterSettling = computed(() => !isSavedFilterActive.value && events.isFilterLoading);

const searchableEvents = computed(() =>
	events.items.map((event) => ({ event, text: searchIndex(event) }))
);

const filteredEvents = computed(() => {
	const today = singaporeDate();
	let candidates;

	if (isSavedFilterActive.value) {
		const currentById = new Map(
			events.items.filter((event) => event.id).map((event) => [event.id, event])
		);
		candidates = savedEvents.list
			.map(({ id, event }) => currentById.get(id) || { ...event, source: [], isSavedCopy: true })
			.map((event) => ({ ...event, savedGroup: savedGroup(event, today) }))
			.sort((a, b) => compareSavedEvents(a, b, today));
	} else {
		const terms = normalizeSearch(props.search).split(" ").filter(Boolean);
		const dates = activeDates.value;

		if (dates[0] && dates[1] && dates[0] > dates[1]) {
			return [];
		}

		const matchesLocation = (event) => {
			if (activeVenueId.value) {
				return getEventVenueIds(event).includes(activeVenueId.value);
			}
			if (props.activeLocation === "map") {
				return matchesRadius(
					event,
					props.areaSelection?.point,
					props.areaSelection?.radius
				);
			}
			if (props.activeLocation === "nearMe") {
				return (
					props.locationStatus === "ready" &&
					matchesRadius(event, props.userLocation, NEAR_ME_RADIUS_KM)
				);
			}
			if (!props.activeLocation || props.activeLocation === "anywhere") {
				return true;
			}
			return Boolean(
				event.locations?.some(
					(place) =>
						place?.approximate_region?.toLowerCase() ===
						props.activeLocation.toLowerCase()
				)
			);
		};

		candidates = searchableEvents.value
			.filter(
				({ event, text }) =>
					terms.every((term) => text.includes(term)) &&
					matchesDates(event, ...dates) &&
					matchesCategories(event, props.activeCategories) &&
					matchesLocation(event)
			)
			.map(({ event }) => event);
	}

	return candidates.map((event) => ({
		...event,
		displayDate: formatEventDate(event),
		locationSummary: createLocationSummary(event),
		isNew: isNewEvent(event),
	}));
});

// Saved view is grouped (Upcoming / Dates to confirm / Past events); Explore is one group.
const eventGroups = computed(() => {
	const groups = [];
	for (const event of filteredEvents.value) {
		const label = event.savedGroup || null;
		const last = groups[groups.length - 1];
		if (last && last.label === label) {
			last.items.push(event);
		} else {
			groups.push({ label, items: [event] });
		}
	}
	return groups;
});

const isAwaitingLocationResults = computed(() => {
	return (
		!isSavedFilterActive.value &&
		props.activeLocation === "nearMe" &&
		props.locationStatus === "locating"
	);
});

const shouldShowEmptyState = computed(() => {
	if (isAwaitingLocationResults.value) {
		return false;
	}
	return filteredEvents.value.length === 0;
});

// Lets the page header say "42 things to do this weekend".
watch(
	() => (events.fetchEventsStatus === "success" && !isSavedFilterActive.value ? filteredEvents.value.length : null),
	(count) => emit?.("result-count", count),
	{ immediate: true }
);

// Three photo-led picks for the page header: those listed by the most sources come first.
watch(
	() => (events.fetchEventsStatus === "success" && !isSavedFilterActive.value ? filteredEvents.value : []),
	(list) => {
		const picks = list
			.map((item, index) => ({ item, index }))
			.filter(({ item }) => item.thumbnail)
			.filter(({ item }, i, all) => !item.link || all.findIndex(({ item: other }) => other.link === item.link) === i)
			.sort((a, b) => (b.item.source?.length || 0) - (a.item.source?.length || 0) || a.index - b.index)
			.slice(0, 3)
			.map(({ item }) => item);
		emit?.("result-picks", picks);
	},
	{ immediate: true }
);

async function retryFetchEvents() {
	try {
		await events.fetchEvents();
	} catch {
		/* Keep the retry and saved copies available. */
	}
}
</script>

<template>
	<div class="flex flex-col gap-6">
		<!-- First load of the events feed: the roundel's dot rides its line -->
		<div
			v-if="
				!isSavedFilterActive &&
				(events.fetchEventsStatus === 'idle' || events.fetchEventsStatus === 'fetching')
			"
			role="status"
			aria-busy="true"
			class="flex flex-col items-center gap-4 py-20 text-center sm:py-28"
		>
			<RoundelMark motion="ride" class="h-16 w-16" />
			<div>
				<p class="font-display text-lg font-bold text-ink">Rounding up what's on</p>
				<p class="mt-1 text-sm text-ink-2">Gigs, markets, shows and festivals…</p>
			</div>
		</div>

		<div
			v-else-if="!isSavedFilterActive && events.fetchEventsStatus === 'error'"
			role="alert"
			class="mx-auto flex w-full max-w-lg flex-col items-center px-4 py-16 text-center"
		>
			<div class="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
				<vue-feather type="wifi-off" class="h-6 w-6" aria-hidden="true" />
			</div>
			<h2 class="text-2xl font-semibold text-ink">There was an error loading this page.</h2>
			<p class="mt-2 text-ink-2">Please try again in a moment. Your saved events are still here.</p>
			<div class="mt-6 flex flex-wrap items-center justify-center gap-3">
				<button
					type="button"
					class="inline-flex h-11 items-center justify-center rounded-full bg-ink px-5 text-sm font-semibold text-surface transition-colors hover:bg-accent-ink"
					@click="retryFetchEvents"
				>
					Try again
				</button>
				<RouterLink
					v-if="savedEvents.count > 0"
					to="/saved"
					class="inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-semibold text-ink ring-1 ring-line transition-colors hover:bg-surface"
				>
					View saved ({{ savedEvents.count }})
				</RouterLink>
			</div>
		</div>

		<template v-else-if="isSavedFilterActive || events.fetchEventsStatus === 'success'">
			<div
				v-if="isSavedFilterActive && events.fetchEventsStatus === 'error'"
				role="alert"
				class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-3 text-sm text-ink"
			>
				<p>We couldn't check for updates. Your saved copies are still available.</p>
				<button
					type="button"
					class="inline-flex h-9 items-center rounded-full bg-ink px-4 text-sm font-semibold text-surface hover:bg-accent-ink"
					@click="retryFetchEvents"
				>
					Retry
				</button>
			</div>
			<p
				v-else-if="
					isSavedFilterActive &&
					(events.fetchEventsStatus === 'idle' || events.fetchEventsStatus === 'fetching')
				"
				class="text-sm text-ink-3"
			>
				Checking for updates…
			</p>

			<div
				v-if="
					!isSavedFilterActive &&
					events.fetchEventsStatus === 'success' &&
					!isAwaitingLocationResults &&
					filteredEvents.length > 0
				"
				class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
			>
				<p role="status" class="flex items-center text-sm text-ink-2">
					<span class="font-semibold text-ink">{{ rangeLabel }}</span>
					<span aria-hidden="true">&nbsp;·&nbsp;</span>
					<span>{{ filteredEvents.length }} {{ filteredEvents.length === 1 ? "event" : "events" }}</span>
					<!-- Filter change: the mark draws itself beside the count while cards settle -->
					<RoundelMark
						v-if="isFilterSettling"
						motion="draw"
						class="ml-2 h-[18px] w-[18px]"
					/>
					<span v-if="isFilterSettling" class="sr-only">Updating results</span>
				</p>
				<p class="text-xs text-ink-3">Summarised by AI, so details may be inaccurate.<span class="hidden sm:inline"> Check before heading out.</span></p>
			</div>

			<div
				v-if="isAwaitingLocationResults"
				class="flex items-center justify-center gap-2 py-16 text-ink-2"
				role="status"
			>
				<vue-feather type="navigation" class="h-4 w-4 animate-pulse text-accent" aria-hidden="true" />
				Finding events near you…
			</div>

			<div
				v-show="shouldShowEmptyState"
				class="mx-auto flex w-full max-w-lg flex-col items-center px-4 py-14 text-center"
			>
				<template v-if="activeVenueId">
					<div class="mb-4 text-4xl" aria-hidden="true">📍</div>
					<h2 class="text-xl font-semibold text-ink">Nothing at {{ activeVenueName }} for these filters</h2>
					<p class="mt-2 text-sm text-ink-2">
						<template v-if="activeVenueTotalEvents > 0">
							{{ activeVenueTotalEvents }} event<span v-if="activeVenueTotalEvents > 1">s</span>
							listed here for other dates or categories. Try widening your filters.
						</template>
						<template v-else>No events listed here right now.</template>
					</p>
					<button
						type="button"
						class="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-surface hover:bg-accent-ink"
						@click="clearVenueFilter"
					>
						Show all venues
					</button>
				</template>
				<template v-else-if="isSavedFilterActive && savedEvents.count === 0">
					<div class="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
						<vue-feather type="star" class="h-6 w-6" aria-hidden="true" />
					</div>
					<h2 class="text-xl font-semibold text-ink">Nothing saved yet</h2>
					<p class="mt-2 text-sm text-ink-2">
						Tap the star on any event to keep it here. Your list stays in this browser, no account needed.
					</p>
					<RouterLink
						to="/"
						class="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-surface hover:bg-accent-ink"
					>
						Explore events
					</RouterLink>
				</template>
				<template v-else-if="isSavedFilterActive">
					<h2 class="text-xl font-semibold text-ink">No saved events to show right now.</h2>
					<RouterLink
						to="/"
						class="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-surface hover:bg-accent-ink"
					>
						Explore events
					</RouterLink>
				</template>
				<template v-else>
					<div class="mb-4 text-4xl" aria-hidden="true">🔭</div>
					<h2 class="text-xl font-semibold text-ink">No events match your current search and filters.</h2>
					<p class="mt-2 text-sm text-ink-2">Try a wider date range, fewer categories, or all of Singapore.</p>
					<button
						type="button"
						class="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-surface hover:bg-accent-ink"
						@click="emit('reset-filters')"
					>
						Reset filters
					</button>
				</template>
			</div>

			<section
				v-for="group in eventGroups"
				v-show="filteredEvents.length > 0"
				:key="group.label || 'all'"
				:aria-label="group.label || undefined"
				:aria-busy="isFilterSettling || undefined"
				class="flex flex-col gap-4 transition-opacity duration-200 ease-out"
				:class="{ 'opacity-[0.45]': isFilterSettling }"
			>
				<h2 v-if="group.label" class="flex items-baseline gap-2 text-xl font-semibold text-ink sm:text-2xl">
					{{ group.label }}
					<span class="font-sans text-sm font-medium text-ink-3">{{ group.items.length }}</span>
				</h2>
				<ul class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
					<li
						v-for="(event, index) in group.items"
						:key="event.id || index"
						class="min-w-0"
						data-event-card
						:data-event-index="index"
						:class="{ 'opacity-75': group.label === 'Past events' }"
					>
						<EventCard
							:event="event"
							:show-saved-copy-note="Boolean(event.isSavedCopy && events.fetchEventsStatus === 'success')"
						/>
					</li>
				</ul>
			</section>

			<p
				v-show="filteredEvents.length > 0 && !isSavedFilterActive && formattedGenerationDate"
				class="-mb-6 pt-4 text-center text-xs text-ink-3"
			>
				Events sourced on {{ formattedGenerationDate }}.
			</p>
		</template>
	</div>
</template>
