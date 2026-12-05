<script setup>
import { ref, computed, defineAsyncComponent, onMounted, onBeforeUnmount } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import VueFeather from "vue-feather";
import { useEventsStore } from "@/stores/events.js";
import { useSavedEventsStore } from "@/stores/savedEvents.js";
import { mapPlaces } from "@/utils/discovery.js";
const AreaPicker = defineAsyncComponent(() => import("@/components/AreaPicker.vue"));
import GlassSurface from "@/components/GlassSurface.vue";
import overlayLogo from "@/assets/nowinsg_logo_withShadow.svg";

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
    {
      threshold: 0,
    }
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

function handleOverlayBrandClick() {
  if (route.path !== "/") {
    router.push("/");
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function handleOverlayBackToTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

const events = useEventsStore();
const savedEvents = useSavedEventsStore();
const handleSavedStorage = (event) => savedEvents.handleStorageChange(event);
onMounted(() => window.addEventListener("storage", handleSavedStorage));
onBeforeUnmount(() => window.removeEventListener("storage", handleSavedStorage));
onMounted(() => {
  if (
    events.fetchEventsStatus === "idle" ||
    events.fetchEventsStatus === "error"
  ) {
    events.fetchEvents().catch(() => { /* The feed exposes the failure and retry state. */ });
  }
});
const timeRangeOptions = {
  anyTime: "any time",
  thisWeek: "this week",
  nextWeek: "next week",
  nextWeekend: "next weekend",
  thisMonth: "this month",
  nextMonth: "next month",
  custom: "pick dates",
};
const activeTimeRange = ref("thisWeekend");
const moreDates = computed({
  get: () => ["today", "thisWeekend"].includes(activeTimeRange.value) ? "" : activeTimeRange.value,
  set: (value) => { activeTimeRange.value = value; },
});
const search = ref("");
const startDate = ref("");
const endDate = ref("");
const activeCategories = ref([]);
const showCategories = ref(false);
const categoryOptions = computed(() => [...events.categories].sort((a, b) => a.localeCompare(b)));
const showAreaPicker = ref(false);
const mapButton = ref(null);
const areaSelection = ref(null);
const availablePlaces = computed(() => showAreaPicker.value ? mapPlaces(events.items) : []);
function closeAreaPicker() {
  showAreaPicker.value = false;
  mapButton.value?.focus();
}
function applyMapArea(value) {
  clearVenueFilter();
  handleLocationChange("map");
  areaSelection.value = value;
}
function resetFilters() {
  search.value = "";
  activeTimeRange.value = "thisWeekend";
  startDate.value = "";
  endDate.value = "";
  activeCategories.value = [];
  showCategories.value = false;
  handleLocationChange("anywhere");
  clearVenueFilter();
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
    anywhere: "Singapore",
  };
  const savedRegions = isCurrentRoute("/saved") ? savedEvents.items.flatMap(({ event }) => event.locations.map((location) => location.approximate_region).filter(Boolean)) : [];
  const regions = [...(Array.isArray(events.regions) ? events.regions : []), ...savedRegions];
  const normalizedRegions = new Map(
    regions.map((region) => [region.toLowerCase(), region])
  );

  const orderedRegions = [];
  for (const regionName of preferredRegionOrder) {
    const match = normalizedRegions.get(regionName.toLowerCase());
    if (match) {
      orderedRegions.push(match);
      normalizedRegions.delete(regionName.toLowerCase());
    }
  }

  // const remainingRegions = Array.from(normalizedRegions.values()).sort(
  //      (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })
  // );

  // for (const region of [...orderedRegions, ...remainingRegions]) {
  //      options[region] = region;
  // }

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
  return (
    events.getVenueName(activeVenueId.value) ||
    "this venue"
  );
});
function clearVenueFilter() {
  if (!route.query.venue) return;
  const { venue, ...restQuery } = route.query;
  router.replace({ query: restQuery });
}
const activeLocation = ref("anywhere");
const userLocation = ref(null);
/**
 * @type {import('vue').Ref<'idle' | 'locating' | 'ready' | 'error' | 'unsupported'>}
 */
const locationStatus = ref("idle");
const locationErrorMessage = ref("");
const canRetryLocation = ref(false);

function handleLocationChange(newValue) {
  if (newValue !== "map") areaSelection.value = null;
  locationErrorMessage.value = "";
  canRetryLocation.value = false;
  if (newValue === "nearMe") {
    if (!("geolocation" in navigator)) {
      locationStatus.value = "unsupported";
      locationErrorMessage.value =
        "Location access isn't supported on this device. Showing all events instead.";
      activeLocation.value = "anywhere";
      events.triggerFakeLoading();
      return;
    }

    activeLocation.value = "nearMe";
    locationStatus.value = "locating";
    events.triggerFakeLoading();

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (activeLocation.value !== "nearMe") return;
        userLocation.value = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        locationStatus.value = "ready";
        events.triggerFakeLoading();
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
        events.triggerFakeLoading();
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

const currentYear = new Date().getFullYear();
</script>

<template>
  <transition name="fade">
    <div
      v-if="showOverlayHeader"
      class="fixed inset-x-0 top-0 z-50 px-4 pt-4 sm:pt-5"
    >
	<!-- Remove app header icon for now -->
	<!--
      <div
        class="mx-auto flex w-full max-w-6xl items-start justify-between gap-4"
      >
        <GlassSurface
          class="overlay-chip overlay-chip--brand shadow-[6px_6px_0_#1f1b2c]"
          width="auto"
          height="auto"
          :border-radius="999"
          :border-width="0.16"
          :brightness="64"
          :opacity="0.9"
          :blur="18"
          :displace="1.05"
          :background-opacity="0.22"
          :saturation="1.5"
          :distortion-scale="-110"
          :red-offset="2"
          :green-offset="10"
          :blue-offset="18"
          x-channel="R"
          y-channel="G"
          mix-blend-mode="screen"
          content-class="overlay-chip__content overlay-chip__content--brand"
        >
          <button
            type="button"
            class="overlay-chip__brand-button px-1 flex items-center gap-2 font-sans text-xs font-bold uppercase tracking-[0.18em] text-[#1f1b2c] transition-transform hover:-translate-y-0.5 sm:text-sm"
            @click="handleOverlayBrandClick"
          >
            <img :src="overlayLogo" alt="Now in SG" class="h-6 w-auto sm:h-7" />
            <span
              class="font-serif text-sm normal-case tracking-tight sm:text-base"
            >
              Now in SG
            </span>
          </button>
        </GlassSurface>
	-->
      <div
        class="mx-auto flex w-full max-w-6xl items-start justify-end gap-4"
      >
        <button
          type="button"
          class="overlay-chip-button"
          @click="handleOverlayBackToTop"
          aria-label="Back to top"
        >
          <GlassSurface
            class="overlay-chip overlay-chip--nav shadow-[6px_6px_0_#1f1b2c]"
            width="auto"
            height="auto"
            :border-radius="999"
            :border-width="0.16"
            :brightness="64"
            :opacity="0.82"
            :blur="18"
            :displace="1.05"
            :background-opacity="0.12"
            :saturation="1.5"
            :distortion-scale="-110"
            :red-offset="2"
            :green-offset="10"
            :blue-offset="18"
            x-channel="R"
            y-channel="G"
            mix-blend-mode="screen"
            content-class="overlay-chip__content overlay-chip__content--nav"
          >
            <VueFeather
              type="chevrons-up"
              class="overlay-chip__back-icon h-6 w-auto sm:h-7"
              aria-hidden="true"
              stroke-width="2"
            />
          </GlassSurface>
        </button>
      </div>
    </div>
  </transition>

  <header ref="mainHeaderRef" class="relative pl-4 pr-6 pt-8 pb-5 sm:pt-10">
    <div
      class="absolute inset-x-3 -top-10 h-48 rounded-[36px] bg-gradient-to-r from-[#ffe066] via-[#ff8ba7] to-[#8ec5ff] opacity-60 blur-3xl"
    ></div>
    <div
      class="relative mx-auto flex w-full max-w-6xl flex-col gap-2 sm:gap-6 rounded-[32px] border-4 border-black bg-white/80 px-3 py-5 shadow-[8px_8px_0_#1f1b2c] backdrop-blur sm:gap-8 sm:px-6 sm:py-8 sm:shadow-[16px_16px_0_#1f1b2c]"
    >
      <div
        class="grid items-start gap-3 [grid-template-columns:minmax(0,1fr)_auto] sm:flex sm:gap-6 sm:items-start sm:justify-between"
      >
        <RouterLink to="/" class="block w-full">
          <h1
            class="flex items-center gap-2 text-3xl font-bold leading-tight text-[#1f1b2c] sm:gap-3 sm:text-5xl md:text-6xl"
          >
            <span>
              <span>Now in </span>
              <span>Singapore</span>
            </span>
            <span aria-hidden="true" class="text-2xl sm:text-4xl">🇸🇬</span>
          </h1>
          <p
            class="mt-1 font-sans text-xs uppercase tracking-[0.2em] text-[#f15a24] sm:mt-3 sm:text-base"
          >
            F<span class="hidden sm:inline">ast f</span>inds for your<span
              class="hidden sm:inline"
            >
              next</span
            >
            outing<span class="inline sm:hidden">s</span>.
          </p>
        </RouterLink>

      </div>

      <nav aria-label="Main navigation" class="flex flex-wrap items-center gap-2 sm:gap-3">
        <RouterLink to="/" class="discovery-chip" :class="{ 'discovery-active': isCurrentRoute('/') }">Explore</RouterLink>
        <RouterLink to="/saved" class="discovery-chip" :class="{ 'discovery-active': isCurrentRoute('/saved') }">
          <VueFeather type="star" class="h-4 w-4" aria-hidden="true" />
          Saved<span v-if="savedEvents.count"> ({{ savedEvents.count }})</span>
        </RouterLink>
        <RouterLink to="/about" class="ml-auto inline-flex min-h-[44px] items-center px-2 text-sm font-semibold underline underline-offset-4">About</RouterLink>
      </nav>

      <section v-if="isCurrentRoute('/')" class="space-y-3" aria-label="Find events">
        <div>
          <label for="event-search" class="mb-1 block text-sm font-semibold">Search events</label>
          <input id="event-search" v-model="search" type="search" placeholder="Event, venue or neighbourhood"
            class="min-h-[44px] w-full rounded-xl border-2 border-black bg-white px-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button v-for="key in ['today', 'thisWeekend']" :key="key" type="button" class="discovery-chip"
            :class="{ 'discovery-active': activeTimeRange === key }" :aria-pressed="activeTimeRange === key" @click="activeTimeRange = key">
            {{ key === 'today' ? 'Today' : 'This weekend' }}
          </button>
          <button type="button" ref="mapButton" class="discovery-chip max-w-full" @click="showAreaPicker = true">
            <VueFeather type="map-pin" class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ areaSelection ? areaSelection.label + ' · ' + areaSelection.radius + ' km' : activeLocation === 'anywhere' ? 'Area' : locationOptions[activeLocation] }}</span>
          </button>
          <label class="inline-flex items-center gap-1 text-sm font-semibold">
            <span class="sr-only">Date range</span>
            <select v-model="moreDates" class="discovery-chip max-w-full">
              <option value="" disabled>More dates</option>
              <option v-for="(label, key) in timeRangeOptions" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
          <button type="button" class="discovery-chip" :class="{ 'discovery-active': activeCategories.length }"
            :aria-expanded="showCategories" aria-controls="event-categories" @click="showCategories = !showCategories">
            Categories{{ activeCategories.length ? ' (' + activeCategories.length + ')' : '' }}
          </button>
          <button v-if="activeVenueId" type="button" class="discovery-chip discovery-active max-w-full" @click="clearVenueFilter">
            <span class="truncate">{{ activeVenueName }}</span><span aria-hidden="true">×</span><span class="sr-only">Clear venue filter</span>
          </button>
          <button v-if="search || activeTimeRange !== 'thisWeekend' || activeLocation !== 'anywhere' || activeCategories.length || activeVenueId" type="button"
            class="min-h-[44px] px-2 text-sm font-semibold underline underline-offset-4" @click="resetFilters">Reset</button>
        </div>
        <div v-if="activeTimeRange === 'custom'" class="flex flex-wrap gap-3 text-sm">
          <label class="grid gap-1 font-semibold">From <input v-model="startDate" type="date" class="min-h-[44px] rounded-xl border-2 border-black bg-white px-2" /></label>
          <label class="grid gap-1 font-semibold">To (optional) <input v-model="endDate" :min="startDate || undefined" type="date" class="min-h-[44px] rounded-xl border-2 border-black bg-white px-2" /></label>
          <p v-if="startDate && endDate && endDate < startDate" role="alert" class="self-end text-[#a73517]">Choose an end date on or after the start.</p>
        </div>
        <fieldset v-show="showCategories" id="event-categories" class="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border-2 border-black/20 bg-white/60 px-3 pb-2">
          <legend class="sr-only">Match any selected category</legend>
          <label v-for="category in categoryOptions" :key="category" class="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-sm capitalize">
            <input v-model="activeCategories" type="checkbox" :value="category" class="h-4 w-4 accent-[#b84221]" />{{ category }}
          </label>
          <button v-if="activeCategories.length" type="button" class="min-h-[40px] text-sm font-semibold underline" @click="activeCategories = []">Clear categories</button>
        </fieldset>
        <AreaPicker v-if="showAreaPicker" :value="areaSelection" :places="availablePlaces" :regions="locationOptions"
          @close="closeAreaPicker" @apply="applyMapArea" @region="(region) => { clearVenueFilter(); handleLocationChange(region); }" />
      </section>
      <p v-else-if="isCurrentRoute('/saved')" class="text-sm text-[#1f1b2c]/80">Your shortlist, saved in this browser.</p>
      <p
        v-if="isCurrentRoute('/') && locationStatus === 'locating'"
        class="mt-1 font-sans text-[11px] uppercase tracking-[0.25em] text-[#1f1b2c]/70 sm:text-xs"
      >
        Fetching events near you…
      </p>
      <div
        v-else-if="isCurrentRoute('/') && locationErrorMessage"
        class="mt-1 flex flex-wrap items-center gap-2 font-sans text-[11px] uppercase tracking-[0.25em] text-[#f15a24] sm:text-xs"
      >
        <span>{{ locationErrorMessage }}</span>
        <button
          v-if="canRetryLocation"
          type="button"
          class="rounded-full border border-[#f15a24] px-2 py-1 font-semibold tracking-[0.2em] text-[#f15a24] transition-colors hover:bg-[#f15a24] hover:text-white sm:px-3"
          @click="retryLocationRequest"
        >
          Try again
        </button>
      </div>
    </div>
  </header>

  <main class="pl-4 pr-6 pb-8 pt-4 sm:pb-14 sm:pt-8">
    <RouterView
      class="mx-auto w-full max-w-6xl"
      :activeTimeRange="activeTimeRange"
      :activeCategories="activeCategories"
      :search="search"
      :startDate="startDate"
      :endDate="endDate"
      :areaSelection="areaSelection"
      :activeLocation="activeLocation"
      :userLocation="userLocation"
      :locationStatus="locationStatus"
    />
  </main>
  <footer class="pl-4 pr-6 pb-24 lg:pb-14">
    <div
      class="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 rounded-[28px] border-4 border-black bg-white/80 px-5 py-5 font-serif text-sm sm:text-base shadow-[8px_8px_0_#1f1b2c] backdrop-blur sm:shadow-[16px_16px_0_#1f1b2c] md:flex-row md:items-center"
    >
      <span
        class="font-sans text-xs sm:text-sm uppercase tracking-[0.3em] text-[#1f1b2c]"
      >
        Made by
        <a
          href="https://jinn.me"
          class="underline decoration-2 decoration-[#f15a24] underline-offset-4 hover:text-[#f15a24]"
          target="_blank"
        >
          Jin
        </a>
        · © 2024 - {{ currentYear }}
      </span>
      <VMenu placement="top">
        <a
          href="mailto:nowinsg@jinn.me"
          class="font-sans text-xs sm:text-sm uppercase tracking-[0.3em] text-[#1f1b2c] underline decoration-dotted underline-offset-4 hover:text-[#f15a24]"
        >
          Submit your event
        </a>
        <template #popper>
          <div
            class="rounded-md bg-[#1f1b2c] px-3 py-2 font-sans text-xs text-white"
          >
            nowinsg@jinn.me
          </div>
        </template>
      </VMenu>
    </div>
  </footer>
</template>

<style>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.overlay-chip {
  color: #1f1b2c;
}

.overlay-chip.glass-surface--fallback {
  border-radius: 999px;
  border: 1px solid rgba(31, 27, 44, 0.18);
  background: linear-gradient(
    135deg,
    rgba(255, 255, 255, 0.85) 0%,
    rgba(255, 255, 255, 0.55) 45%,
    rgba(255, 255, 255, 0.35) 100%
  );
  backdrop-filter: saturate(1.5) blur(18px);
}

.overlay-chip__content {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.9rem;
}

.overlay-chip__content--brand {
  padding-left: 1.1rem;
  padding-right: 1.1rem;
}

.overlay-chip__content--nav {
  padding-left: 1rem;
  padding-right: 1rem;
}

.overlay-chip__brand-button {
  text-shadow: 0 0 1px rgba(255, 255, 255, 0.25);
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.overlay-chip-button {
  appearance: none;
  border: none;
  background: transparent;
  padding: 0;
  margin: 0;
  display: flex;
  align-items: center;
  transition: transform 0.2s ease;
}

.overlay-chip-button:hover {
  transform: translateY(-2px);
}

.overlay-chip-button:active {
  transform: translateY(1px);
}

.overlay-chip-button:focus-visible {
  outline: none;
}

.overlay-chip-button:focus-visible .overlay-chip {
  box-shadow: 0 0 0 3px rgba(255, 224, 102, 0.65), 6px 6px 0 #1f1b2c;
}

.overlay-chip__back-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 8.5rem;
  text-shadow: 0 0 1px rgba(255, 255, 255, 0.3);
  letter-spacing: 0.22em;
}
</style>

<style scoped>
.discovery-chip {
  @apply inline-flex min-h-[44px] items-center gap-1.5 rounded-full border-2 border-black bg-white px-3 py-1 text-sm font-semibold text-[#1f1b2c] hover:bg-[#ffe066]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2;
}
.discovery-active { @apply bg-[#ffe066]; }
</style>
