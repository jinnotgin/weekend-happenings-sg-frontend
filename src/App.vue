<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount, watch } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import VueFeather from "vue-feather";
import posthog from "posthog-js";
import { useEventsStore } from "@/stores/events.js";
import { useSavedEventsStore } from "@/stores/savedEvents.js";
import { mapPlaces, presetDateRange, formatRangeLabel, matchesDates } from "@/utils/discovery.js";
import { categoryMeta, categoryIconStyle, headerIllustration, nextHeaderArt } from "@/utils/categories.js";
import { hideAllPoppers } from "floating-vue";
import AreaPicker from "@/components/AreaPicker.vue";
import HeroStack from "@/components/HeroStack.vue";
import DateFilterMenu from "@/components/DateFilterMenu.vue";
import CategoryFilterMenu from "@/components/CategoryFilterMenu.vue";
import InstallHint from "@/components/InstallHint.vue";
import {
	computeQuickCloseScrollTop,
	computeQuickFilterScrollTop,
	shouldAutoCloseQuickSearchOnScroll,
} from "@/utils/quickSearch.js";

const route = useRoute();
const router = useRouter();
function isCurrentRoute(path) {
	return route.path === path;
}

const headerRef = ref(null);
const mainHeaderRef = ref(null);
const mainContentRef = ref(null);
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

	const headerHeight = Math.round(headerRef.value?.getBoundingClientRect().height || 56);
	const observer = new IntersectionObserver(
		([entry]) => {
			if (quickSearchOpen.value) return;
			showOverlayHeader.value = !entry.isIntersecting;
		},
		{ threshold: 0, rootMargin: `-${headerHeight + 2}px 0px 0px 0px` }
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
	closeQuickSearch({ alignFeed: false });
	window.scrollTo({ top: 0, behavior: "smooth" });
}
// The logo already points at "/"; when we're there, a click should still take you back to the top.
function scrollHomeToTop() {
	if (route.path === "/") handleOverlayBackToTop();
}

const events = useEventsStore();
const savedEvents = useSavedEventsStore();
let expiryTimer;
function scheduleExpiry() {
	const now = new Date();
	// Singapore midnight is 16:00 UTC on the preceding calendar day.
	const midnight = new Date(now);
	midnight.setUTCHours(16, 0, 0, 0);
	if (midnight <= now) midnight.setUTCDate(midnight.getUTCDate() + 1);
	expiryTimer = setTimeout(() => {
		savedEvents.refreshFromStorage();
		scheduleExpiry();
	}, midnight - now);
}
onMounted(scheduleExpiry);
onBeforeUnmount(() => clearTimeout(expiryTimer));
const handleSavedStorage = (event) => savedEvents.handleStorageChange(event);
onMounted(() => window.addEventListener("storage", handleSavedStorage));
onBeforeUnmount(() => window.removeEventListener("storage", handleSavedStorage));
onMounted(() => {
	if (events.fetchEventsStatus === "idle" || events.fetchEventsStatus === "error") {
		events.fetchEvents().catch(() => {
			savedEvents.refreshFromStorage();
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
	if (newValue !== activeTimeRange.value) posthog.capture("time_range_selected", { time_range: newValue });
	activeTimeRange.value = newValue;
}

const search = ref("");
const startDate = ref("");
const endDate = ref("");
const activeCategories = ref([]);
const illustrations = import.meta.glob("./assets/weekend-*.svg", { eager: true, import: "default" });
function pickGeneralArt(leaving) {
	try {
		const name = nextHeaderArt(sessionStorage.getItem("lastHeaderArt"), leaving);
		sessionStorage.setItem("lastHeaderArt", name);
		return name;
	} catch {
		return nextHeaderArt(undefined, leaving);
	}
}
const generalArt = ref(pickGeneralArt());
watch(activeCategories, (categories, previous) => {
	if (!categories.length && previous.length) {
		generalArt.value = pickGeneralArt(headerIllustration(previous, generalArt.value));
	}
});
const headerArt = computed(() => {
	const name = headerIllustration(activeCategories.value, generalArt.value);
	return illustrations[`./assets/weekend-${name}.svg`];
});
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
const draftCategories = ref([]);
function toggleDraftCategory(category) {
	const draft = draftCategories.value;
	draftCategories.value = draft.includes(category)
		? draft.filter((item) => item !== category)
		: [...draft, category];
}
function applyCategories() {
	const draft = draftCategories.value;
	if (draft.length !== activeCategories.value.length || draft.some((item) => !activeCategories.value.includes(item))) {
		activeCategories.value = draft;
		posthog.capture("category_filter_applied", { categories: draft, category_count: draft.length });
	}
}

const showAreaPicker = ref(false);
const areaPickerTrigger = ref(null);
const areaSelection = ref(null);
const availablePlaces = computed(() => (showAreaPicker.value ? mapPlaces(events.items) : []));
function openAreaPicker(event) {
	areaPickerTrigger.value = event.currentTarget;
	showAreaPicker.value = true;
}
function closeAreaPicker() {
	showAreaPicker.value = false;
	areaPickerTrigger.value?.focus({ preventScroll: true });
	areaPickerTrigger.value = null;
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

	options.nearMe = "Your Area";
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
	if (newValue !== activeLocation.value) posthog.capture("location_filter_changed", { location: newValue });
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
	posthog.capture("filters_reset");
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

const heroSearchInput = ref(null);
const dockSearchButton = ref(null);
const quickSearchPanel = ref(null);
const quickSearchInput = ref(null);
const quickSearchOpen = ref(false);
const quickSearchDirty = ref(false);
const quickWhenOpen = ref(false);
const quickTypeOpen = ref(false);
const isQuickPopperOpen = computed(() => quickWhenOpen.value || quickTypeOpen.value);

let lastScrollY = 0;
let programmaticScroll = false;
let programmaticScrollRaf = null;
let programmaticScrollTimer = null;

function clearProgrammaticScrollTimers() {
	if (programmaticScrollRaf !== null && typeof cancelAnimationFrame === "function") {
		cancelAnimationFrame(programmaticScrollRaf);
		programmaticScrollRaf = null;
	}
	if (programmaticScrollTimer !== null) {
		clearTimeout(programmaticScrollTimer);
		programmaticScrollTimer = null;
	}
}

function setProgrammaticScroll() {
	clearProgrammaticScrollTimers();
	programmaticScroll = true;
	const release = () => {
		programmaticScroll = false;
	};
	if (typeof requestAnimationFrame === "function") {
		programmaticScrollRaf = requestAnimationFrame(() => {
			programmaticScrollRaf = null;
			programmaticScrollTimer = setTimeout(() => {
				programmaticScrollTimer = null;
				release();
			}, 100);
		});
	} else {
		programmaticScrollTimer = setTimeout(() => {
			programmaticScrollTimer = null;
			release();
		}, 100);
	}
}

function scrollToInstant(top) {
	setProgrammaticScroll();
	lastScrollY = top;
	window.scrollTo({ top, behavior: "instant" });
}

function openQuickSearch() {
	if (route.path !== "/") return;
	quickSearchOpen.value = true;
	quickSearchDirty.value = false;
	setProgrammaticScroll();

	const panel = quickSearchPanel.value;
	const input = quickSearchInput.value;
	// Remove inert and restore tabindex synchronously so iOS Safari opens the keyboard on one tap.
	if (panel) {
		panel.inert = false;
		panel.removeAttribute("inert");
	}
	if (input) {
		input.tabIndex = 0;
		input.focus({ preventScroll: true });
	}
}

async function closeQuickSearch({ restoreFocus = false, alignFeed = true } = {}) {
	const wasOpen = quickSearchOpen.value;
	const wasDirty = quickSearchDirty.value;
	quickSearchOpen.value = false;
	quickSearchDirty.value = false;
	quickWhenOpen.value = false;
	quickTypeOpen.value = false;
	if (!wasOpen) return;

	hideAllPoppers();
	quickSearchInput.value?.blur();
	setProgrammaticScroll();

	await nextTick();
	if (quickSearchOpen.value) return;

	const headerHeight = Math.round(headerRef.value?.getBoundingClientRect().height || 56);
	if (alignFeed && wasDirty && mainContentRef.value) {
		const mainTop = mainContentRef.value.getBoundingClientRect().top;
		const targetTop = computeQuickCloseScrollTop({
			dirty: wasDirty,
			scrollY: window.scrollY,
			mainTop,
			headerHeight,
			scrollHeight: document.documentElement.scrollHeight,
			innerHeight: window.innerHeight,
		});
		if (targetTop !== null) {
			scrollToInstant(targetTop);
		}
	}

	if (mainHeaderRef.value) {
		showOverlayHeader.value = mainHeaderRef.value.getBoundingClientRect().top < headerHeight + 2;
	}

	if (restoreFocus && showOverlayHeader.value) {
		await nextTick();
		if (!quickSearchOpen.value && showOverlayHeader.value) {
			dockSearchButton.value?.focus({ preventScroll: true });
		}
	}
}

function submitQuickSearch() {
	const queryLength = search.value.trim().length;
	if (queryLength) posthog.capture("search_submitted", { query_length: queryLength });
	closeQuickSearch({ restoreFocus: false, alignFeed: true });
}

function clearQuickSearch() {
	search.value = "";
	quickSearchInput.value?.focus({ preventScroll: true });
}

function toggleQuickSearch() {
	if (quickSearchOpen.value) {
		closeQuickSearch();
	} else {
		openQuickSearch();
	}
}

watch(
	[
		search,
		activeTimeRange,
		startDate,
		endDate,
		activeCategories,
		activeLocation,
		areaSelection,
		activeVenueId,
	],
	async () => {
		if (!quickSearchOpen.value) return;
		quickSearchDirty.value = true;
		await nextTick();
		if (!quickSearchOpen.value || !mainContentRef.value) return;
		const headerHeight = headerRef.value?.getBoundingClientRect().height || 64;
		const quickBarHeight = quickSearchPanel.value?.getBoundingClientRect().height || 0;
		const mainTop = mainContentRef.value.getBoundingClientRect().top;
		const targetTop = computeQuickFilterScrollTop({
			scrollY: window.scrollY,
			mainTop,
			headerHeight,
			quickBarHeight,
		});
		if (targetTop !== null) {
			scrollToInstant(targetTop);
		}
	}
);

watch(
	() => route.path,
	(path) => {
		if (path !== "/" && quickSearchOpen.value) {
			closeQuickSearch({ alignFeed: false });
		}
	}
);

// Popovers open downward; if the bar sits low on screen, scroll it up first so they have room.
const filterBar = ref(null);
// A filter popover shouldn't float on after its bar has scrolled away under the sticky header,
// unless the quick-search bar owns its own fixed popovers.
function handleWindowScroll() {
	const currentY = window.scrollY;
	const isManualUpwardScroll = !programmaticScroll && currentY < lastScrollY;
	lastScrollY = currentY;

	const headerHeight = headerRef.value?.getBoundingClientRect().height || 64;
	const bar = filterBar.value;

	if (quickSearchOpen.value) {
		if (
			shouldAutoCloseQuickSearchOnScroll({
				quickSearchOpen: quickSearchOpen.value,
				isManualUpwardScroll,
				isInputFocused: document.activeElement === quickSearchInput.value,
				hasOpenOverlay: isQuickPopperOpen.value || showAreaPicker.value,
				filterBarTop: bar?.getBoundingClientRect().top ?? -1,
				headerHeight,
				quickBarHeight: quickSearchPanel.value?.getBoundingClientRect().height || 0,
			})
		) {
			closeQuickSearch({ alignFeed: false });
		}
		return;
	}

	if (bar && bar.getBoundingClientRect().bottom < headerHeight) {
		hideAllPoppers();
	}
}

function isEditableTarget(target) {
	if (!target) return false;
	const tagName = target.tagName;
	return (
		tagName === "INPUT" ||
		tagName === "TEXTAREA" ||
		tagName === "SELECT" ||
		Boolean(target.isContentEditable)
	);
}

function handleGlobalKeydown(event) {
	if (route.path !== "/" || showAreaPicker.value || document.querySelector("dialog[open]")) return;

	if (event.key === "Escape" && quickSearchOpen.value) {
		if (isQuickPopperOpen.value) {
			hideAllPoppers();
			return;
		}
		event.preventDefault();
		closeQuickSearch({ restoreFocus: true });
		return;
	}

	const isShortcut =
		((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") ||
		(event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !isEditableTarget(event.target));

	if (!isShortcut) return;

	event.preventDefault();
	if (showOverlayHeader.value) {
		openQuickSearch();
	} else {
		heroSearchInput.value?.focus();
	}
}

onMounted(() => {
	lastScrollY = window.scrollY;
	window.addEventListener("scroll", handleWindowScroll, { passive: true });
	window.addEventListener("keydown", handleGlobalKeydown);
});
onBeforeUnmount(() => {
	clearProgrammaticScrollTimers();
	window.removeEventListener("scroll", handleWindowScroll);
	window.removeEventListener("keydown", handleGlobalKeydown);
});
function revealFilterBar() {
	const bar = filterBar.value;
	if (!bar) return;
	const { bottom } = bar.getBoundingClientRect();
	if (window.innerHeight - bottom < 420) {
		const headerHeight = (headerRef.value?.getBoundingClientRect().height || 56) + 16;
		window.scrollTo({ top: window.scrollY + bar.getBoundingClientRect().top - headerHeight, behavior: "smooth" });
	}
}


const buildCommit = import.meta.env.BUILD_COMMIT;
const currentYear = new Date().getFullYear();
</script>

<template>
	<a
		href="#main"
		class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:text-surface"
	>
		Skip to events
	</a>

	<InstallHint :raised="showOverlayHeader && !quickSearchOpen" />

	<!-- Floating dock once the filter bar is out of view: toggle quick search/filters, or to the top.
	     Light surface + ring so it reads over pale cards and the dark footer alike. -->
	<transition name="dock">
		<div
			v-if="showOverlayHeader && !quickSearchOpen"
			class="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-end px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:pb-5"
		>
			<div class="pointer-events-auto flex items-center gap-1 rounded-full bg-surface p-1 shadow-pop ring-1 ring-ink/10">
				<button
					v-if="isCurrentRoute('/')"
					ref="dockSearchButton"
					type="button"
					aria-label="Search and filters"
					:aria-expanded="quickSearchOpen"
					aria-controls="quick-search-bar"
					class="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-sunken"
					@click="toggleQuickSearch"
				>
					<VueFeather type="search" class="h-[18px] w-[18px]" aria-hidden="true" />
					<span
						v-if="hasActiveFilters"
						class="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-accent ring-2 ring-surface"
						aria-hidden="true"
					></span>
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

	<header ref="headerRef" class="app-header sticky top-0 z-30 text-cream">
		<div class="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
			<RouterLink to="/" class="flex items-center gap-2.5 rounded-lg" aria-label="Now in Singapore, home" @click="scrollHomeToTop">
				<!-- Mark: an interchange roundel -->
				<svg viewBox="0 0 32 32" class="h-8 w-8 shrink-0" aria-hidden="true">
					<rect x="1" y="1" width="30" height="30" rx="9" fill="oklch(0.64 0.19 33)" />
					<path d="M7 21 L13 11 L19 21 L25 11" fill="none" stroke="oklch(0.96 0.025 85)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
					<circle cx="13" cy="11" r="2.6" fill="oklch(var(--night))" stroke="oklch(0.96 0.025 85)" stroke-width="1.6" />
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
						class="min-w-5 rounded-full bg-accent px-1.5 text-center text-[11px] font-semibold leading-5 text-surface"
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

	<!-- Quick Search & Filter bar: stays mounted on Explore so mobile focus opens the keyboard in one tap -->
	<div
		v-if="isCurrentRoute('/')"
		id="quick-search-bar"
		ref="quickSearchPanel"
		role="region"
		aria-label="Quick search and filters"
		:inert="!quickSearchOpen || undefined"
		:aria-hidden="!quickSearchOpen || undefined"
		class="quick-search-panel fixed inset-x-0 top-14 z-29 border-b border-ink/10 bg-surface/95 shadow-lift backdrop-blur-md transition-[opacity,translate] duration-200 ease-out-quart sm:top-16"
		:class="quickSearchOpen ? 'pointer-events-auto translate-y-0 opacity-100' : 'pointer-events-none -translate-y-2 opacity-0'"
	>
		<div class="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-2 px-4 py-2.5 sm:px-6 md:flex-nowrap md:py-2">
			<form class="order-1 relative flex min-w-0 flex-1 items-center" @submit.prevent="submitQuickSearch">
				<label for="quick-event-search" class="sr-only">Search events, venues, or MRTs</label>
				<VueFeather type="search" aria-hidden="true" class="pointer-events-none absolute left-3.5 h-4 w-4 text-ink-3" />
				<input
					id="quick-event-search"
					ref="quickSearchInput"
					v-model="search"
					type="search"
					enterkeyhint="search"
					autocomplete="off"
					:tabindex="quickSearchOpen ? 0 : -1"
					placeholder="Search events, venues or MRT"
					class="search-input h-10 w-full rounded-full bg-paper pl-10 pr-9 text-base text-ink ring-1 ring-line placeholder:text-ink-3 focus:bg-surface focus:outline-hidden focus:ring-2 focus:ring-accent md:text-[15px]"
				/>
				<button
					v-if="search"
					type="button"
					aria-label="Clear search"
					:tabindex="quickSearchOpen ? 0 : -1"
					class="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-full text-ink-3 hover:bg-sunken hover:text-ink"
					@click="clearQuickSearch"
				>
					<VueFeather type="x" class="h-3.5 w-3.5" aria-hidden="true" />
				</button>
				<button type="submit" class="sr-only" tabindex="-1">Search</button>
			</form>

			<div class="order-2 flex shrink-0 items-center gap-1.5 md:order-3">
				<button
					v-if="resultCount === null || resultCount > 0"
					type="button"
					:tabindex="quickSearchOpen ? 0 : -1"
					class="inline-flex h-10 items-center justify-center rounded-full bg-ink px-3.5 text-[13px] font-semibold text-surface transition-colors hover:bg-night"
					@click="submitQuickSearch"
				>
					<template v-if="resultCount !== null">Show {{ resultCount }}</template>
					<template v-else>Done</template>
				</button>
				<span
					v-else
					role="status"
					class="inline-flex h-10 items-center px-2 text-xs font-medium tabular-nums text-ink-3"
				>
					0 results
				</span>
				<button
					type="button"
					aria-label="Close quick search"
					:tabindex="quickSearchOpen ? 0 : -1"
					class="flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-sunken hover:text-ink"
					@click="closeQuickSearch()"
				>
					<VueFeather type="x" class="h-4 w-4" aria-hidden="true" />
				</button>
			</div>

			<div class="order-3 flex w-full items-center gap-1.5 overflow-x-auto px-0.5 py-0.5 scrollbar-none md:order-2 md:w-auto md:shrink-0">
				<VDropdown
					:distance="8"
					:overflow-padding="12"
					placement="bottom-start"
					strategy="fixed"
					:flip="false"
					@show="quickWhenOpen = true"
					@hide="quickWhenOpen = false"
				>
					<template #default="{ shown }">
						<button
							type="button"
							class="quick-chip"
							:class="{ 'is-open': shown, 'is-set': activeTimeRange !== 'thisWeekend' }"
							:tabindex="quickSearchOpen ? 0 : -1"
							aria-label="Choose dates"
							:aria-expanded="shown"
						>
							<VueFeather
								type="calendar"
								class="h-3.5 w-3.5 shrink-0"
								:class="activeTimeRange !== 'thisWeekend' ? '' : 'text-ink-3'"
								aria-hidden="true"
							/>
							<span class="max-w-36 truncate">{{ whenTriggerLabel }}</span>
							<VueFeather type="chevron-down" class="h-3.5 w-3.5 shrink-0 text-ink" aria-hidden="true" />
						</button>
					</template>
					<template #popper="{ hide }">
						<DateFilterMenu
							:active-time-range="activeTimeRange"
							:start-date="startDate"
							:end-date="endDate"
							:time-range-options="timeRangeOptions"
							@select-range="handleTimeRangeChange"
							@update:start-date="(value) => (startDate = value)"
							@update:end-date="(value) => (endDate = value)"
							@close="hide()"
						/>
					</template>
				</VDropdown>

				<button
					v-if="activeVenueId"
					type="button"
					class="quick-chip is-set"
					:tabindex="quickSearchOpen ? 0 : -1"
					:aria-label="`Showing events at ${activeVenueName}. Clear venue filter`"
					@click="clearVenueFilter"
				>
					<VueFeather type="map-pin" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
					<span class="max-w-36 truncate">{{ activeVenueName }}</span>
					<VueFeather type="x" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
				</button>
				<button
					v-else
					type="button"
					class="quick-chip"
					:class="{ 'is-set': activeLocation !== 'anywhere' }"
					:tabindex="quickSearchOpen ? 0 : -1"
					aria-label="Choose area or map radius"
					aria-haspopup="dialog"
					@click="openAreaPicker"
				>
					<VueFeather
						type="map-pin"
						class="h-3.5 w-3.5 shrink-0"
						:class="activeLocation !== 'anywhere' ? '' : 'text-ink-3'"
						aria-hidden="true"
					/>
					<span class="max-w-36 truncate">{{ areaTriggerLabel }}</span>
					<VueFeather type="chevron-down" class="h-3.5 w-3.5 shrink-0 text-ink" aria-hidden="true" />
				</button>

				<VDropdown
					:distance="8"
					:overflow-padding="12"
					placement="bottom-end"
					strategy="fixed"
					:flip="false"
					@show="draftCategories = activeCategories; quickTypeOpen = true"
					@hide="quickTypeOpen = false"
				>
					<template #default="{ shown }">
						<button
							type="button"
							class="quick-chip"
							:class="{ 'is-open': shown, 'is-set': activeCategories.length }"
							:tabindex="quickSearchOpen ? 0 : -1"
							aria-label="Filter by categories"
							:aria-expanded="shown"
						>
							<VueFeather
								type="grid"
								class="h-3.5 w-3.5 shrink-0"
								:class="activeCategories.length ? '' : 'text-ink-3'"
								aria-hidden="true"
							/>
							<span class="max-w-36 truncate">{{ typeTriggerLabel }}</span>
							<VueFeather type="chevron-down" class="h-3.5 w-3.5 shrink-0 text-ink" aria-hidden="true" />
						</button>
					</template>
					<template #popper="{ hide }">
						<CategoryFilterMenu
							:category-options="categoryOptions"
							:active-categories="draftCategories"
							:category-counts="categoryCounts"
							:active-time-range-phrase="heroPhrases[activeTimeRange]"
							@toggle="toggleDraftCategory"
							@clear="draftCategories = []"
							@apply="applyCategories(); hide()"
						/>
					</template>
				</VDropdown>

				<button
					v-if="hasActiveFilters"
					type="button"
					:tabindex="quickSearchOpen ? 0 : -1"
					class="inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-sunken hover:text-ink"
					@click="resetFilters"
				>
					<VueFeather type="rotate-ccw" class="h-3 w-3" aria-hidden="true" />
					Reset
				</button>
			</div>
		</div>
	</div>

	<!-- Hero band (Explore + Saved) -->
	<section
		v-if="isCurrentRoute('/') || isCurrentRoute('/saved')"
		class="weekend-band relative overflow-hidden text-ink"
		:class="isCurrentRoute('/') ? 'pb-20 md:pb-16 lg:pb-18' : 'pb-10 sm:pb-14'"
		:aria-labelledby="isCurrentRoute('/') ? 'explore-title' : 'saved-title'"
	>
		<!-- A few of the current picks, fanned like postcards -->
		<div
			v-if="isCurrentRoute('/') && resultPicks.length"
			class="absolute top-2 z-10 hidden origin-top-right scale-90 lg:right-[max(1.5rem,calc((100vw-72rem)/2+1rem))] lg:block"
		>
			<HeroStack :picks="resultPicks" />
		</div>

		<div class="relative mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6 sm:pt-6">
			<img v-if="isCurrentRoute('/')" class="weekend-art" :src="headerArt" alt="" />
			<template v-if="isCurrentRoute('/')">
				<p class="hidden text-sm font-medium text-ink-2 sm:block">
					{{ activeVenueId ? activeVenueName : "Singapore" }} · {{ activeRangeLabel }}
				</p>
				<h1
					id="explore-title"
					class="mt-2 max-w-[75%] lg:max-w-[43%] font-display text-[clamp(1.7rem,8.3vw,2.25rem)] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-5xl lg:text-[3.5rem]"
				>
					<span class="block">
						<template v-if="resultCount !== null">{{ resultCount }} {{ resultCount === 1 ? "thing" : "things" }} to do</template>
						<template v-else>Things to do</template>
					</span>
					<span class="headline-accent">{{ activeVenueId ? `at ${activeVenueName}` : heroPhrases[activeTimeRange] }}</span>
				</h1>
				<p class="mt-4 hidden max-w-[40%] text-[15px] leading-relaxed text-ink-2 lg:block">
					Gigs, markets, festivals &amp; a few surprises.
				</p>
			</template>
			<template v-else>
				<p class="hidden text-sm font-medium text-ink-2 sm:block">Saved in this browser</p>
				<h1 id="saved-title" class="mt-2 font-display text-[clamp(1.7rem,8.3vw,2.25rem)] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-5xl lg:text-[3.5rem]">
					Your <span class="headline-accent">shortlist</span>
				</h1>
				<p class="mt-4 hidden max-w-[40%] text-[15px] leading-relaxed text-ink-2 lg:block">
					Events leave your shortlist after their last day in Singapore.
				</p>
			</template>
		</div>
	</section>

	<!-- Search + filter bar: summaries first, details on demand -->
	<div v-if="isCurrentRoute('/')" ref="filterBar" class="relative z-20 mx-auto -mt-15 w-full max-w-6xl px-4 md:-mt-8.5 sm:px-6">
		<div
			class="flex flex-col rounded-[20px] border-[1.5px] border-ink bg-surface p-1.5 shadow-[3px_4px_0_#382743] md:flex-row md:items-stretch"
		>
			<div class="relative flex min-w-0 flex-1 items-center">
				<label for="event-search" class="sr-only">Search events, venues, or MRTs</label>
				<VueFeather type="search" aria-hidden="true" class="pointer-events-none absolute left-4 h-[18px] w-[18px] text-ink-3" />
				<input
					id="event-search"
					ref="heroSearchInput"
					v-model="search"
					type="search"
					enterkeyhint="search"
					placeholder="Search events, venues or MRT"
					class="search-input h-12 w-full rounded-2xl bg-transparent pl-11 pr-10 text-base text-ink placeholder:text-ink-3 focus:bg-sunken/60 md:h-14 md:rounded-full md:text-[15px]"
					style="outline: none"
					@keydown.enter.prevent="$event.target.blur()"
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

			<div class="grid grid-cols-[1.15fr_1.15fr_1fr] gap-1.5 border-t border-line pt-1.5 md:flex md:border-l md:border-t-0 md:pl-1.5 md:pt-0">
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
							<span class="filter-seg-label"><VueFeather type="calendar" class="h-3 w-3" aria-hidden="true" />When<VueFeather type="chevron-down" class="ml-auto h-3.5 w-3.5 shrink-0 text-ink" aria-hidden="true" /></span>
							<span class="filter-seg-value">{{ whenTriggerLabel }}</span>
						</button>
					</template>
					<template #popper="{ hide }">
						<DateFilterMenu
							:active-time-range="activeTimeRange"
							:start-date="startDate"
							:end-date="endDate"
							:time-range-options="timeRangeOptions"
							@select-range="handleTimeRangeChange"
							@update:start-date="(value) => (startDate = value)"
							@update:end-date="(value) => (endDate = value)"
							@close="hide()"
						/>
					</template>
				</VDropdown>

				<!-- Where -->
				<button
					v-if="activeVenueId"
					type="button"
					class="filter-seg filter-area is-set"
					:aria-label="`Showing events at ${activeVenueName}. Clear venue filter`"
					@click="clearVenueFilter"
				>
					<span class="filter-seg-label"><VueFeather type="map-pin" class="h-3 w-3" aria-hidden="true" />Where</span>
					<span class="filter-seg-value flex items-center gap-1"><span class="truncate">{{ activeVenueName }}</span><VueFeather type="x" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></span>
				</button>
				<button
					v-else
					type="button"
					class="filter-seg filter-area"
					:class="{ 'is-open': showAreaPicker, 'is-set': activeLocation !== 'anywhere' }"
					aria-label="Choose area or map radius"
					aria-haspopup="dialog"
					@click="openAreaPicker"
				>
					<span class="filter-seg-label"><VueFeather type="map-pin" class="h-3 w-3" aria-hidden="true" />Where<VueFeather type="chevron-down" class="ml-auto h-3.5 w-3.5 shrink-0 text-ink" aria-hidden="true" /></span>
					<span class="filter-seg-value">{{ areaTriggerLabel }}</span>
				</button>

				<!-- Type -->
				<VDropdown :distance="10" :overflow-padding="12" placement="bottom-end" class="min-w-0" :flip="false" @show="draftCategories = activeCategories; revealFilterBar()" @apply-show="revealFilterBar">
					<template #default="{ shown }">
						<button
							type="button"
							class="filter-seg"
							:class="{ 'is-open': shown, 'is-set': activeCategories.length }"
							aria-label="Filter by categories"
							:aria-expanded="shown"
						>
							<span class="filter-seg-label"><VueFeather type="grid" class="h-3 w-3" aria-hidden="true" />Type<VueFeather type="chevron-down" class="ml-auto h-3.5 w-3.5 shrink-0 text-ink" aria-hidden="true" /></span>
							<span class="filter-seg-value">{{ typeTriggerLabel }}</span>
						</button>
					</template>
					<template #popper="{ hide }">
						<CategoryFilterMenu
							:category-options="categoryOptions"
							:active-categories="draftCategories"
							:category-counts="categoryCounts"
							:active-time-range-phrase="heroPhrases[activeTimeRange]"
							@toggle="toggleDraftCategory"
							@clear="draftCategories = []"
							@apply="applyCategories(); hide()"
						/>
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
				@click="activeCategories = activeCategories.filter((item) => item !== category)"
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

	<main
		id="main"
		ref="mainContentRef"
		class="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-4 sm:px-6 sm:pt-8"
		:class="{ 'quick-search-main-floor': quickSearchOpen }"
	>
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
			<p class="flex items-center justify-between gap-3">
				<span>Made by
				<a href="https://jinn.me" class="font-medium text-cream underline decoration-accent underline-offset-4" target="_blank" rel="noopener">Jin</a>
				· © 2024–{{ currentYear }}</span>
				<a
					v-if="buildCommit"
					href="https://github.com/jinnotgin/weekend-happenings-sg-frontend"
					class="shrink-0 font-mono text-xs text-cream/50 hover:text-cream hover:underline focus-visible:text-cream"
					target="_blank"
					rel="noopener"
					:aria-label="`View project on GitHub (version ${buildCommit.slice(0, 7)})`"
				>{{ buildCommit.slice(0, 7) }}</a>
			</p>
			<p>
				Know an event we missed? Email
				<a href="mailto:nowinsg@itsjin.com" class="font-medium text-cream underline decoration-accent underline-offset-4">nowinsg@itsjin.com</a>
			</p>
		</div>
	</footer>
</template>

<style>
.app-header,
.quick-search-panel {
	padding-inline: env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px);
}

.app-header {
	/* WebKit can skip sticky headers with backdrop-filter when sampling the status bar. */
	background-color: var(--app-chrome);
	padding-top: env(safe-area-inset-top, 0px);
}

.quick-search-panel {
	margin-top: env(safe-area-inset-top, 0px);
}

@media (max-width: 370px) {
	header nav[aria-label="Main navigation"] a { padding-inline: 0.4rem; }
}
.weekend-band {
	background-color: #ffdf72;
	background-image: conic-gradient(#fff3ad55 25%, transparent 0 50%, #fff3ad55 0 75%, transparent 0);
	background-size: 40px 40px;
	border-bottom: 1.5px solid;
}
.weekend-art {
	position: absolute;
	right: 3%;
	top: 0.6rem;
	width: min(25%, 10rem);
	transform: rotate(7deg);
}
@media (min-width: 64rem) {
	.weekend-art {
		width: 17%;
		right: 40%;
		top: 2.2rem;
	}
}
.headline-accent {
	position: relative;
	display: inline-block;
	max-width: 100%;
	isolation: isolate;
	font-family: Georgia, "Times New Roman", serif;
	font-style: italic;
	font-weight: 700;
	overflow-wrap: anywhere;
	transform: rotate(-2deg);
}
.headline-accent::before {
	content: "";
	position: absolute;
	z-index: -1;
	inset: 19% -4% -12% -2%;
	background: #ff9dbb;
	clip-path: polygon(0 8%, 99% 0, 97% 28%, 100% 40%, 98% 96%, 1% 100%, 2% 61%);
}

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
	background-color: transparent;
	border: 0;
	display: flex;
	width: 100%;
	min-width: 0;
	height: 3.5rem;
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
		width: auto;
		min-width: 9.5rem;
		max-width: 15rem;
		border-radius: 0.875rem;
		padding: 0 0.875rem;
	}
}
.filter-seg:hover,
.filter-seg.is-set,
.filter-seg.is-open {
	background-color: oklch(var(--accent-soft));
}
/* Center the dividers in the gaps on either side of Where. */
.filter-area {
	position: relative;
}
.filter-area::before,
.filter-area::after {
	content: "";
	position: absolute;
	inset-block: 0.625rem;
	width: 1px;
	background-color: oklch(var(--line));
	pointer-events: none;
}
.filter-area::before {
	left: -0.1875rem;
}
.filter-area::after {
	right: -0.1875rem;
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
@media (max-width: 370px) {
	.filter-seg {
		padding-inline: 0.25rem;
	}
	.filter-seg-value {
		font-size: 0.72rem;
	}
}
.filter-seg.is-set .filter-seg-label {
	color: oklch(var(--accent-ink));
}

.quick-chip {
	display: inline-flex;
	height: 2.25rem;
	flex-shrink: 0;
	align-items: center;
	gap: 0.375rem;
	border-radius: 9999px;
	padding: 0 0.75rem;
	font-size: 0.8125rem;
	font-weight: 500;
	color: oklch(var(--ink));
	background-color: oklch(var(--surface));
	box-shadow: inset 0 0 0 1px oklch(var(--line));
	transition: background-color 150ms, color 150ms, box-shadow 150ms;
}
@media (max-width: 480px) {
	.quick-chip {
		padding-inline: 0.5rem;
		gap: 0.25rem;
		font-size: 0.75rem;
	}
	.quick-chip > :first-child:not(span) {
		display: none;
	}
}
.quick-chip:hover,
.quick-chip.is-open {
	background-color: oklch(var(--sunken));
	box-shadow: inset 0 0 0 1px oklch(var(--ink) / 0.3);
}
.quick-chip.is-set {
	background-color: oklch(var(--accent-soft));
	color: oklch(var(--accent-ink));
	box-shadow: inset 0 0 0 1px oklch(var(--accent) / 0.4);
}
.quick-chip.is-set.is-open {
	box-shadow: inset 0 0 0 1px oklch(var(--accent) / 0.6);
}

.quick-search-main-floor {
	min-height: calc(100vh - 3.5rem);
	min-height: calc(100dvh - 3.5rem);
}
@media (min-width: 640px) {
	.quick-search-main-floor {
		min-height: calc(100vh - 4rem);
		min-height: calc(100dvh - 4rem);
	}
}
</style>
