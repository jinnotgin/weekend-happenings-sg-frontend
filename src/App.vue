<script setup>
import { ref, computed, defineAsyncComponent, onMounted, onBeforeUnmount } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import VueFeather from "vue-feather";
import { useEventsStore } from "@/stores/events.js";
import { useSavedEventsStore } from "@/stores/savedEvents.js";
import { mapPlaces, presetDateRange, formatRangeLabel, matchesDates } from "@/utils/discovery.js";
import { categoryMeta, categoryBadgeStyle, categoryIconStyle } from "@/utils/categories.js";
import { hideAllPoppers } from "floating-vue";
import HeroStack from "@/components/HeroStack.vue";

const AreaPicker = defineAsyncComponent(() => import("@/components/AreaPicker.vue"));

const route = useRoute();
const router = useRouter();
function isCurrentRoute(path) {
	return route.path === path;
}

const mainHeaderRef = ref(null);
const showOverlayHeader = ref(false);
const cleanupObserver = ref(null);

onMounted(() => {
	if (!mainHeaderRef.value) {
		return;
	}

	if (!("IntersectionObserver" in window)) {
		showOverlayHeader.value = true;
		return;
	}

	const observer = new IntersectionObserver(
		([entry]) => {
			showOverlayHeader.value = !entry.isIntersecting;
		},
		{ threshold: 0 }
	);

	observer.observe(mainHeaderRef.value);
	cleanupObserver.value = () => observer.disconnect();
});

onBeforeUnmount(() => {
	if (cleanupObserver.value) {
		cleanupObserver.value();
		cleanupObserver.value = null;
	}
});

function handleOverlayBackToTop() {
	window.scrollTo({ top: 0, behavior: "smooth" });
}
// The logo already points at "/"; when we're there, a click should still take you back to the top.
function scrollHomeToTop() {
	if (route.path === "/") handleOverlayBackToTop();
}

const events = useEventsStore();
const savedEvents = useSavedEventsStore();
const handleSavedStorage = (event) => savedEvents.handleStorageChange(event);
onMounted(() => window.addEventListener("storage", handleSavedStorage));
onBeforeUnmount(() => window.removeEventListener("storage", handleSavedStorage));
onMounted(() => {
	if (events.fetchEventsStatus === "idle" || events.fetchEventsStatus === "error") {
		events.fetchEvents().catch(() => {
			/* The feed exposes the failure and retry state. */
		});
	}
});

const timeRangeOptions = {
	today: "Today",
	thisWeekend: "This weekend",
	thisWeek: "This week",
	nextWeekend: "Next weekend",
	nextWeek: "Next week",
	anyTime: "Any time",
	custom: "Pick dates",
};
const heroPhrases = {
	today: "today",
	thisWeekend: "this weekend",
	thisWeek: "this week",
	nextWeekend: "next weekend",
	nextWeek: "next week",
	anyTime: "coming up",
	custom: "on your dates",
};
const rangeHint = (key) => (key === "anyTime" || key === "custom" ? "" : formatRangeLabel(presetDateRange(key)));
const activeRangeLabel = computed(() =>
	formatRangeLabel(presetDateRange(activeTimeRange.value, { startDate: startDate.value, endDate: endDate.value }))
);
const whenTriggerLabel = computed(() =>
	activeTimeRange.value === "custom" ? activeRangeLabel.value : timeRangeOptions[activeTimeRange.value]
);

// Count reported by the feed, for the headline ("42 things to do this weekend").
const resultCount = ref(null);
const resultPicks = ref([]);
const activeTimeRange = ref("thisWeekend");
function handleTimeRangeChange(newValue) {
	activeTimeRange.value = newValue;
}

const search = ref("");
const startDate = ref("");
const endDate = ref("");
const activeCategories = ref([]);
// Per-category counts within the chosen dates, most-listed first.
const categoryCounts = computed(() => {
	const dates = presetDateRange(activeTimeRange.value, { startDate: startDate.value, endDate: endDate.value });
	const counts = new Map();
	for (const item of events.items) {
		if (!matchesDates(item, ...dates)) continue;
		for (const category of item.category || []) {
			counts.set(category, (counts.get(category) || 0) + 1);
		}
	}
	return counts;
});
const categoryOptions = computed(() =>
	[...events.categories].sort(
		(a, b) => (categoryCounts.value.get(b) || 0) - (categoryCounts.value.get(a) || 0) || a.localeCompare(b)
	)
);
const typeTriggerLabel = computed(() => {
	if (!activeCategories.value.length) return "Any type";
	if (activeCategories.value.length === 1) return activeCategories.value[0];
	return `${activeCategories.value.length} types`;
});
function toggleCategory(category) {
	if (activeCategories.value.includes(category)) {
		activeCategories.value = activeCategories.value.filter((item) => item !== category);
	} else {
		activeCategories.value = [...activeCategories.value, category];
	}
}

const showAreaPicker = ref(false);
const mapButton = ref(null);
const areaSelection = ref(null);
const availablePlaces = computed(() => (showAreaPicker.value ? mapPlaces(events.items) : []));
function closeAreaPicker() {
	showAreaPicker.value = false;
	mapButton.value?.focus();
}
function applyMapArea(value) {
	clearVenueFilter();
	handleLocationChange("map");
	areaSelection.value = value;
}

const preferredRegionOrder = [
	"Central",
	"East",
	"North-East",
	"North",
	"West",
	"Islands & Offshore",
];
const locationOptions = computed(() => {
	const options = {
		anywhere: "All Singapore",
	};
	const regions = Array.isArray(events.regions) ? events.regions : [];
	const normalizedRegions = new Map(regions.map((region) => [region.toLowerCase(), region]));

	const orderedRegions = [];
	for (const regionName of preferredRegionOrder) {
		const match = normalizedRegions.get(regionName.toLowerCase());
		if (match) {
			orderedRegions.push(match);
			normalizedRegions.delete(regionName.toLowerCase());
		}
	}

	for (const region of orderedRegions) {
		options[region] = region;
	}

	options.nearMe = "your area";
	return options;
});

// single-venue filter, e.g. /?venue=v_esplanade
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
function clearVenueFilter() {
	if (!route.query.venue) return;
	const { venue, ...restQuery } = route.query;
	router.replace({ query: restQuery });
}

const activeLocation = ref("anywhere");
const userLocation = ref(null);
/** @type {import('vue').Ref<'idle' | 'locating' | 'ready' | 'error' | 'unsupported'>} */
const locationStatus = ref("idle");
const locationErrorMessage = ref("");
const canRetryLocation = ref(false);

const areaTriggerLabel = computed(() => {
	if (activeLocation.value === "map" && areaSelection.value) {
		return `${areaSelection.value.label} · ${areaSelection.value.radius} km`;
	}
	return locationOptions.value[activeLocation.value] || "All Singapore";
});

function handleLocationChange(newValue) {
	if (newValue !== "map") {
		areaSelection.value = null;
	}
	locationErrorMessage.value = "";
	canRetryLocation.value = false;
	if (newValue === "nearMe") {
		if (!("geolocation" in navigator)) {
			locationStatus.value = "unsupported";
			locationErrorMessage.value =
				"Location access isn't supported on this device. Showing all events instead.";
			activeLocation.value = "anywhere";
			return;
		}

		activeLocation.value = "nearMe";
		locationStatus.value = "locating";

		navigator.geolocation.getCurrentPosition(
			(position) => {
				if (activeLocation.value !== "nearMe") return;
				userLocation.value = {
					lat: position.coords.latitude,
					lng: position.coords.longitude,
				};
				locationStatus.value = "ready";
			},
			(error) => {
				if (activeLocation.value !== "nearMe") return;
				locationStatus.value = "error";
				canRetryLocation.value = true;
				if (error.code === error.PERMISSION_DENIED) {
					locationErrorMessage.value =
						"Location permission denied. Showing Singapore events instead.";
				} else {
					locationErrorMessage.value =
						"We couldn't fetch your location right now. Showing Singapore events instead.";
				}
				activeLocation.value = "anywhere";
				userLocation.value = null;
			},
			{
				enableHighAccuracy: false,
				timeout: 10000,
				maximumAge: 300000,
			}
		);
		return;
	}

	userLocation.value = null;
	locationStatus.value = "idle";
	activeLocation.value = newValue;
}

function retryLocationRequest() {
	handleLocationChange("nearMe");
}

function resetFilters() {
	search.value = "";
	activeTimeRange.value = "thisWeekend";
	startDate.value = "";
	endDate.value = "";
	activeCategories.value = [];
	handleLocationChange("anywhere");
	clearVenueFilter();
}

const hasActiveFilters = computed(() =>
	Boolean(
		search.value.trim() ||
			activeTimeRange.value !== "thisWeekend" ||
			activeLocation.value !== "anywhere" ||
			activeCategories.value.length ||
			activeVenueId.value
	)
);

// Bring the filter bar back under the sticky header; on desktop, also put the cursor in search.
function jumpToFilters() {
	const bar = filterBar.value;
	if (!bar) return;
	const headerHeight = 72;
	window.scrollTo({ top: window.scrollY + bar.getBoundingClientRect().top - headerHeight - 12, behavior: "smooth" });
	if (window.matchMedia("(pointer: fine)").matches) {
		document.getElementById("event-search")?.focus({ preventScroll: true });
	}
}

// Popovers open downward; if the bar sits low on screen, scroll it up first so they have room.
const filterBar = ref(null);
// A filter popover shouldn't float on after its bar has scrolled away under the sticky header.
function closeFiltersWhenBarLeaves() {
	const bar = filterBar.value;
	if (bar && bar.getBoundingClientRect().bottom < 64) hideAllPoppers();
}
onMounted(() => window.addEventListener("scroll", closeFiltersWhenBarLeaves, { passive: true }));
onBeforeUnmount(() => window.removeEventListener("scroll", closeFiltersWhenBarLeaves));
function revealFilterBar() {
	const bar = filterBar.value;
	if (!bar) return;
	const { bottom } = bar.getBoundingClientRect();
	if (window.innerHeight - bottom < 420) {
		const headerHeight = 72;
		window.scrollTo({ top: window.scrollY + bar.getBoundingClientRect().top - headerHeight, behavior: "smooth" });
	}
}


const currentYear = new Date().getFullYear();
</script>

<template>
	<a
		href="#main"
		class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:text-surface"
	>
		Skip to events
	</a>

	<!-- Floating dock once the filter bar is out of view: jump back to search/filters, or to the top.
	     Light surface + ring so it reads over pale cards and the dark footer alike. -->
	<transition name="dock">
		<div
			v-if="showOverlayHeader"
			class="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-end px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5"
		>
			<div class="pointer-events-auto flex items-center gap-1 rounded-full bg-surface p-1 shadow-pop ring-1 ring-ink/10">
				<button
					v-if="isCurrentRoute('/')"
					type="button"
					aria-label="Search and filters"
					class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-sunken"
					@click="jumpToFilters"
				>
					<VueFeather type="search" class="h-[18px] w-[18px]" aria-hidden="true" />
				</button>
				<span v-if="isCurrentRoute('/')" class="h-5 w-px bg-line" aria-hidden="true"></span>
				<button
					type="button"
					aria-label="Back to top"
					class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-sunken"
					@click="handleOverlayBackToTop"
				>
					<VueFeather type="arrow-up" class="h-5 w-5" aria-hidden="true" />
				</button>
			</div>
		</div>
	</transition>

	<header class="sticky top-0 z-30 bg-night/95 text-cream backdrop-blur-md">
		<div class="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
			<RouterLink to="/" class="flex items-center gap-2.5 rounded-lg" aria-label="Now in Singapore, home" @click="scrollHomeToTop">
				<!-- Mark: an interchange roundel -->
				<svg viewBox="0 0 32 32" class="h-8 w-8 shrink-0" aria-hidden="true">
					<rect x="1" y="1" width="30" height="30" rx="9" fill="oklch(0.64 0.19 33)" />
					<path d="M7 21 L13 11 L19 21 L25 11" fill="none" stroke="oklch(0.96 0.025 85)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
					<circle cx="13" cy="11" r="2.6" fill="oklch(0.27 0.05 168)" stroke="oklch(0.96 0.025 85)" stroke-width="1.6" />
				</svg>
				<span class="font-display text-lg font-extrabold tracking-[-0.02em] sm:text-xl">
					now<span class="text-accent sm:ml-[0.25em]">in</span><span class="hidden sm:ml-[0.25em] sm:inline">singapore</span><span class="sm:hidden">sg</span>
				</span>
			</RouterLink>

			<nav aria-label="Main navigation" class="flex items-center gap-1 text-sm font-medium">
				<RouterLink
					to="/"
					class="hidden h-9 items-center rounded-full px-3 transition-colors sm:inline-flex"
					:class="isCurrentRoute('/') ? 'bg-cream/10 text-cream' : 'text-cream/70 hover:text-cream'"
					:aria-current="isCurrentRoute('/') ? 'page' : undefined"
				>
					Explore
				</RouterLink>
				<RouterLink
					to="/saved"
					:aria-label="`Saved (${savedEvents.count})`"
					:aria-current="isCurrentRoute('/saved') ? 'page' : undefined"
					class="inline-flex h-9 items-center gap-1.5 rounded-full px-3 transition-colors"
					:class="isCurrentRoute('/saved') ? 'bg-cream/10 text-cream' : 'text-cream/70 hover:text-cream'"
				>
					<VueFeather
						type="star"
						class="h-4 w-4"
						:class="savedEvents.count ? 'text-accent' : ''"
						:fill="savedEvents.count ? 'currentColor' : 'none'"
						aria-hidden="true"
					/>
					Saved
					<span
						v-if="savedEvents.count"
						class="min-w-[1.25rem] rounded-full bg-accent px-1.5 text-center text-[11px] font-semibold leading-5 text-surface"
					>{{ savedEvents.count }}</span>
				</RouterLink>
				<RouterLink
					to="/about"
					class="inline-flex h-9 items-center rounded-full px-3 transition-colors"
					:class="isCurrentRoute('/about') ? 'bg-cream/10 text-cream' : 'text-cream/70 hover:text-cream'"
					:aria-current="isCurrentRoute('/about') ? 'page' : undefined"
				>
					About
				</RouterLink>
			</nav>
		</div>
	</header>

	<!-- Hero band (Explore + Saved) -->
	<section
		v-if="isCurrentRoute('/') || isCurrentRoute('/saved')"
		class="relative overflow-hidden bg-night text-cream"
		:class="isCurrentRoute('/') ? 'pb-[5.75rem] sm:pb-[5.625rem]' : 'pb-10 sm:pb-14'"
		:aria-labelledby="isCurrentRoute('/') ? 'explore-title' : 'saved-title'"
	>
		<!-- A few of the current picks, fanned like postcards -->
		<div
			v-if="isCurrentRoute('/') && resultPicks.length"
			class="absolute top-8 z-10 hidden lg:right-[max(1.5rem,calc((100vw-72rem)/2+1rem))] lg:block"
		>
			<HeroStack :picks="resultPicks" />
		</div>

		<div class="relative mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 sm:pt-14">
			<template v-if="isCurrentRoute('/')">
				<p class="text-sm font-medium text-cream/70">
					{{ activeVenueId ? activeVenueName : "Singapore" }} · {{ activeRangeLabel }}
				</p>
				<h1
					id="explore-title"
					class="mt-2 max-w-3xl font-display text-[2.6rem] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-7xl"
				>
					<span class="block">
						<template v-if="resultCount !== null">{{ resultCount }} {{ resultCount === 1 ? "thing" : "things" }} to do</template>
						<template v-else>Things to do</template>
					</span>
					<span class="block text-accent">{{ activeVenueId ? `at ${activeVenueName}` : heroPhrases[activeTimeRange] }}</span>
				</h1>
				<p class="mt-4 max-w-md text-[15px] leading-relaxed text-cream/75">
					Gigs, markets, shows and festivals, rounded up<template v-if="events.sources.length"> from {{ events.sources.length }} sources</template> so you don't have to.
				</p>
			</template>
			<template v-else>
				<p class="text-sm font-medium text-cream/70">Saved in this browser</p>
				<h1 id="saved-title" class="mt-2 font-display text-[2.6rem] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-7xl">
					Your <span class="text-accent">shortlist</span>
				</h1>
				<p class="mt-4 max-w-md text-[15px] leading-relaxed text-cream/75">
					Past events drop to the bottom so you can look back on them.
				</p>
			</template>
		</div>
	</section>

	<!-- Search + filter bar: summaries first, details on demand -->
	<div v-if="isCurrentRoute('/')" ref="filterBar" class="relative z-20 mx-auto -mt-[3.75rem] w-full max-w-6xl px-4 sm:-mt-[2.125rem] sm:px-6">
		<div
			class="flex flex-col rounded-[22px] bg-surface p-1.5 shadow-pop ring-1 ring-ink/5 md:flex-row md:items-stretch md:rounded-full"
		>
			<div class="relative flex min-w-0 flex-1 items-center">
				<label for="event-search" class="sr-only">Search events, venues, or MRTs</label>
				<VueFeather type="search" aria-hidden="true" class="pointer-events-none absolute left-4 h-[18px] w-[18px] text-ink-3" />
				<input
					id="event-search"
					v-model="search"
					type="search"
					placeholder="Search events, venues or MRT"
					class="search-input h-12 w-full rounded-2xl bg-transparent pl-11 pr-10 text-[15px] text-ink placeholder:text-ink-3 focus:bg-sunken/60 md:h-14 md:rounded-full"
					style="outline: none"
				/>
				<button
					v-if="search"
					type="button"
					aria-label="Clear search"
					class="absolute right-2 flex h-8 w-8 items-center justify-center rounded-full text-ink-3 hover:bg-sunken hover:text-ink"
					@click="search = ''"
				>
					<VueFeather type="x" class="h-4 w-4" aria-hidden="true" />
				</button>
			</div>

			<div class="grid grid-cols-3 border-t border-line pt-1.5 md:flex md:border-l md:border-t-0 md:pl-1.5 md:pt-0">
				<!-- When -->
				<VDropdown :distance="10" :overflow-padding="12" placement="bottom-start" class="min-w-0" :flip="false" @show="revealFilterBar" @apply-show="revealFilterBar">
					<template #default="{ shown }">
						<button
							type="button"
							class="filter-seg"
							:class="{ 'is-open': shown, 'is-set': activeTimeRange !== 'thisWeekend' }"
							aria-label="Choose dates"
							:aria-expanded="shown"
						>
							<span class="filter-seg-label"><VueFeather type="calendar" class="h-3 w-3" aria-hidden="true" />When</span>
							<span class="filter-seg-value">{{ whenTriggerLabel }}</span>
						</button>
					</template>
					<template #popper="{ hide }">
						<div class="w-[min(calc(100vw-24px),21rem)] rounded-2xl bg-surface p-1.5 text-ink shadow-pop ring-1 ring-line">
							<button
								v-for="(label, key) in timeRangeOptions"
								v-show="key !== 'custom'"
								:key="key"
								type="button"
								class="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm transition-colors hover:bg-sunken"
								:class="activeTimeRange === key ? 'bg-accent-soft font-semibold text-accent-ink hover:bg-accent-soft' : 'text-ink'"
								@click="handleTimeRangeChange(key); hide()"
							>
								<span>{{ label }}</span>
								<span class="text-xs font-normal text-ink-3">{{ rangeHint(key) }}</span>
							</button>
							<div class="mt-1 border-t border-line pt-1.5">
								<button
									type="button"
									class="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left text-sm transition-colors hover:bg-sunken"
									:class="activeTimeRange === 'custom' ? 'font-semibold text-accent-ink' : 'text-ink'"
									@click="handleTimeRangeChange('custom')"
								>
									<VueFeather type="edit-3" class="h-4 w-4" aria-hidden="true" />
									Pick your own dates
								</button>
								<div v-if="activeTimeRange === 'custom'" class="grid grid-cols-2 gap-2 px-2 pb-2 pt-1">
									<label class="grid gap-1 text-xs font-medium text-ink-2">
										From
										<input v-model="startDate" type="date" class="h-10 w-full rounded-lg bg-paper px-2 text-sm text-ink ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-accent" />
									</label>
									<label class="grid gap-1 text-xs font-medium text-ink-2">
										To (optional)
										<input v-model="endDate" :min="startDate || undefined" type="date" class="h-10 w-full rounded-lg bg-paper px-2 text-sm text-ink ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-accent" />
									</label>
									<p v-if="startDate && endDate && endDate < startDate" role="alert" class="col-span-2 text-xs font-medium text-danger">
										Choose an end date on or after the start date.
									</p>
								</div>
							</div>
						</div>
					</template>
				</VDropdown>

				<!-- Where -->
				<button
					v-if="activeVenueId"
					type="button"
					class="filter-seg is-set"
					:aria-label="`Showing events at ${activeVenueName}. Clear venue filter`"
					@click="clearVenueFilter"
				>
					<span class="filter-seg-label"><VueFeather type="map-pin" class="h-3 w-3" aria-hidden="true" />Where</span>
					<span class="filter-seg-value flex items-center gap-1"><span class="truncate">{{ activeVenueName }}</span><VueFeather type="x" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></span>
				</button>
				<button
					v-else
					ref="mapButton"
					type="button"
					class="filter-seg"
					:class="{ 'is-set': activeLocation !== 'anywhere' }"
					aria-label="Choose area or map radius"
					@click="showAreaPicker = true"
				>
					<span class="filter-seg-label"><VueFeather type="map-pin" class="h-3 w-3" aria-hidden="true" />Where</span>
					<span class="filter-seg-value">{{ areaTriggerLabel }}</span>
				</button>

				<!-- Type -->
				<VDropdown :distance="10" :overflow-padding="12" placement="bottom-end" class="min-w-0" :flip="false" @show="revealFilterBar" @apply-show="revealFilterBar">
					<template #default="{ shown }">
						<button
							type="button"
							class="filter-seg"
							:class="{ 'is-open': shown, 'is-set': activeCategories.length }"
							aria-label="Filter by categories"
							:aria-expanded="shown"
						>
							<span class="filter-seg-label"><VueFeather type="grid" class="h-3 w-3" aria-hidden="true" />Type</span>
							<span class="filter-seg-value">{{ typeTriggerLabel }}</span>
						</button>
					</template>
					<template #popper="{ hide }">
						<div class="w-[min(calc(100vw-24px),27rem)] rounded-2xl bg-surface p-3 text-ink shadow-pop ring-1 ring-line">
							<div class="mb-2.5 flex items-center justify-between gap-2 px-1">
								<p class="text-sm font-semibold">What are you in the mood for?</p>
								<span class="sr-only">Counts are for {{ heroPhrases[activeTimeRange] }}.</span>
								<button
									v-if="activeCategories.length"
									type="button"
									class="text-xs font-medium text-ink-2 underline underline-offset-4 hover:text-ink"
									@click="activeCategories = []"
								>
									Clear
								</button>
							</div>
							<div class="-mx-1 grid max-h-[55vh] grid-cols-2 gap-1.5 overflow-y-auto p-1" role="group" aria-label="Event categories (any match)">
								<button
									v-for="category in categoryOptions"
									:key="category"
									type="button"
									class="flex min-h-[48px] items-center gap-2.5 rounded-xl px-2 text-left ring-1 transition-colors"
									:class="activeCategories.includes(category) ? 'bg-accent-soft text-accent-ink ring-accent/60' : 'ring-line hover:bg-sunken'"
									:aria-pressed="activeCategories.includes(category)"
									@click="toggleCategory(category)"
								>
									<span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" :style="categoryBadgeStyle(category)" aria-hidden="true">
										<VueFeather :type="categoryMeta(category).icon" class="h-4 w-4" />
									</span>
									<span class="min-w-0 flex-1 text-[13px] font-semibold leading-tight">{{ category }}</span>
									<VueFeather v-if="activeCategories.includes(category)" type="check" class="h-4 w-4 shrink-0" aria-hidden="true" />
									<span v-else class="text-[11px] tabular-nums text-ink-3">{{ categoryCounts.get(category) || 0 }}</span>
								</button>
							</div>
							<button
								type="button"
								class="mt-2.5 flex h-10 w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-surface hover:bg-night"
								@click="hide()"
							>
								Done
							</button>
						</div>
					</template>
				</VDropdown>
			</div>
		</div>

		<!-- Active filters, only when something differs from the default -->
		<div
			v-if="hasActiveFilters || locationStatus === 'locating' || locationErrorMessage"
			class="mt-3 flex flex-wrap items-center gap-2 text-sm"
		>
			<button
				v-for="category in activeCategories"
				:key="category"
				type="button"
				class="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface pl-2.5 pr-2 text-[13px] font-medium text-ink ring-1 ring-line hover:ring-ink/30"
				:aria-label="`Remove category ${category}`"
				@click="toggleCategory(category)"
			>
				<VueFeather :type="categoryMeta(category).icon" class="h-3.5 w-3.5" :style="categoryIconStyle(category)" aria-hidden="true" />{{ category }}
				<VueFeather type="x" class="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
			</button>
			<button
				v-if="activeLocation !== 'anywhere' && !activeVenueId"
				type="button"
				class="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface pl-2.5 pr-2 text-[13px] font-medium text-ink ring-1 ring-line hover:ring-ink/30"
				aria-label="Clear area filter"
				@click="handleLocationChange('anywhere')"
			>
				<VueFeather type="map-pin" class="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />{{ areaTriggerLabel }}
				<VueFeather type="x" class="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
			</button>
			<p v-if="locationStatus === 'locating'" class="text-ink-2" role="status">Finding your location…</p>
			<p v-else-if="locationErrorMessage" class="flex flex-wrap items-center gap-2 text-danger" role="status">
				{{ locationErrorMessage }}
				<button v-if="canRetryLocation" type="button" class="font-semibold underline underline-offset-4 hover:text-ink" @click="retryLocationRequest">
					Try again
				</button>
			</p>
			<button
				v-if="hasActiveFilters"
				type="button"
				class="ml-1 inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 underline decoration-ink/20 underline-offset-4 hover:text-ink hover:decoration-ink"
				@click="resetFilters"
			>
				Reset all
			</button>
		</div>

		<AreaPicker
			v-if="showAreaPicker"
			:value="areaSelection"
			:places="availablePlaces"
			:regions="locationOptions"
			:activeLocation="activeLocation"
			@close="closeAreaPicker"
			@apply="applyMapArea"
			@region="(region) => { clearVenueFilter(); handleLocationChange(region); }"
		/>
	</div>

	<div ref="mainHeaderRef" class="h-px" aria-hidden="true"></div>

	<main id="main" class="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
		<RouterView
			:activeTimeRange="activeTimeRange"
			:activeCategories="activeCategories"
			:search="search"
			:startDate="startDate"
			:endDate="endDate"
			:areaSelection="areaSelection"
			:activeLocation="activeLocation"
			:userLocation="userLocation"
			:locationStatus="locationStatus"
			@reset-filters="resetFilters"
			@result-count="(count) => (resultCount = count)"
			@result-picks="(picks) => (resultPicks = picks)"
		/>
	</main>

	<footer class="bg-night text-cream/75">
		<div class="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pb-24 pt-10 text-sm sm:flex-row sm:pb-10 sm:items-center sm:justify-between sm:px-6">
			<p>
				Made by
				<a href="https://jinn.me" class="font-medium text-cream underline decoration-accent underline-offset-4" target="_blank" rel="noopener">Jin</a>
				· © 2024–{{ currentYear }}
			</p>
			<p>
				Know an event we missed? Email
				<a href="mailto:nowinsg@jinn.me" class="font-medium text-cream underline decoration-accent underline-offset-4">nowinsg@jinn.me</a>
			</p>
		</div>
	</footer>
</template>

<style>
.fade-enter-active,
.fade-leave-active {
	transition: opacity 0.2s cubic-bezier(0.25, 1, 0.5, 1);
}

.fade-enter-from,
.fade-leave-to {
	opacity: 0;
}

.dock-enter-active,
.dock-leave-active {
	transition: opacity 0.2s cubic-bezier(0.25, 1, 0.5, 1), transform 0.25s cubic-bezier(0.25, 1, 0.5, 1);
}
.dock-enter-from,
.dock-leave-to {
	opacity: 0;
	transform: translateY(12px);
}

.search-input::-webkit-search-cancel-button {
	display: none;
}

/* Filter-bar segments: small label over the current value */
.filter-seg {
	display: flex;
	width: 100%;
	min-width: 0;
	height: 3.25rem;
	flex-direction: column;
	justify-content: center;
	gap: 0.125rem;
	border-radius: 1rem;
	padding: 0 0.5rem;
	text-align: left;
	transition: background-color 150ms;
}
@media (min-width: 768px) {
	.filter-seg {
		height: 3.5rem;
		width: auto;
		min-width: 9.5rem;
		max-width: 15rem;
		border-radius: 9999px;
		padding: 0 1.25rem;
	}
}
.filter-seg:hover,
.filter-seg.is-open {
	background-color: oklch(var(--sunken));
}
.filter-seg-label {
	display: flex;
	align-items: center;
	gap: 0.3rem;
	font-size: 11px;
	font-weight: 600;
	color: oklch(var(--ink-3));
}
.filter-seg-value {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 0.8125rem;
	font-weight: 600;
	color: oklch(var(--ink));
}
@media (min-width: 768px) {
	.filter-seg-value {
		font-size: 0.875rem;
	}
}
.filter-seg.is-set .filter-seg-label {
	color: oklch(var(--accent-ink));
}
</style>
