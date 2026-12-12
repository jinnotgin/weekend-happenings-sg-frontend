<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import VueFeather from "vue-feather";
import { normalizeSearch } from "@/utils/discovery.js";

const props = defineProps({
	value: Object,
	places: { type: Array, default: () => [] },
	regions: { type: Object, required: true },
	activeLocation: { type: String, default: "anywhere" },
});
const emit = defineEmits(["close", "apply", "region"]);

const RADIUS_OPTIONS = [1, 3, 5, 10];

const isNamedRegion = (location) =>
	Boolean(
		location &&
			location !== "anywhere" &&
			location !== "nearMe" &&
			location !== "map" &&
			Object.prototype.hasOwnProperty.call(props.regions, location)
	);

const dialog = ref(null);
const surface = ref(null);
const search = ref(null);
const tabs = [
	{ id: "regions", label: "Regions", icon: "grid" },
	{ id: "map", label: "Map", icon: "map-pin" },
];
const query = ref("");
const point = ref(props.value?.point || null);
const label = ref(props.value?.label || "");
const radius = ref(props.value?.radius || 3);
const region = ref(isNamedRegion(props.activeLocation) ? props.activeLocation : "anywhere");
const mode = ref(props.value?.point || props.activeLocation === "map" ? "map" : "regions");
const mapStatus = ref("idle");
const tileStatus = ref("loading");
const mapLoading = computed(() => mapStatus.value !== "error" && tileStatus.value === "loading");

const regionEntries = computed(() =>
	Object.entries(props.regions).filter(([key]) => key !== "anywhere" && key !== "nearMe")
);

const matches = computed(() => {
	const terms = normalizeSearch(query.value).split(" ").filter(Boolean);
	return terms.length
		? props.places.filter((place) => terms.every((term) => place.search.includes(term))).slice(0, 7)
		: [];
});

let map;

function switchTab() {
	mode.value = mode.value === "map" ? "regions" : "map";
	dialog.value.querySelector(`#area-tab-${mode.value}`).focus();
}

function choose(place) {
	search.value?.blur();
	point.value = { lat: place.lat, lng: place.lng };
	label.value = place.label || "Dropped pin";
	query.value = "";
}

// Keep the dialog and region choices available even if a cached page requests an old map bundle.
async function showMap() {
	if (mapStatus.value === "loading") return;
	if (!map) {
		mapStatus.value = "loading";
		try {
			const { createAreaMap } = await import("./areaMap.js");
			if (!surface.value || mode.value !== "map") {
				mapStatus.value = "idle";
				return;
			}
			map = createAreaMap(surface.value, props.places, point.value, choose, (status) => {
				tileStatus.value = status;
			});
			mapStatus.value = "ready";
		} catch {
			mapStatus.value = "error";
			return;
		}
	}
	map.update(point.value, radius.value);
}

onMounted(() => {
	dialog.value.showModal();
	if (mode.value === "map") showMap();
});

watch(mode, (value) => {
	query.value = "";
	if (value === "map") showMap();
}, { flush: "post" });

watch([point, radius], () => map?.update(point.value, radius.value));
onBeforeUnmount(() => map?.remove());

function close() {
	dialog.value?.close();
}

function handleBackdropClick(event) {
	if (event.target === dialog.value) {
		close();
	}
}

function apply() {
	if (point.value) {
		emit("apply", { point: point.value, radius: Number(radius.value), label: label.value });
	}
	close();
}

function selectRegion(selectedKey) {
	region.value = selectedKey;
	emit("region", selectedKey);
	close();
}
</script>

<template>
	<dialog
		ref="dialog"
		aria-labelledby="map-picker-title"
		class="area-picker m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-xl flex-col overflow-hidden rounded-3xl bg-surface text-ink shadow-pop backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]"
		@click="handleBackdropClick"
		@close="emit('close')"
	>
		<div class="flex shrink-0 items-center gap-2 px-4 pt-3 pb-2 sm:px-6">
			<h2 id="map-picker-title" tabindex="-1" autofocus class="flex-1 text-xl font-bold text-ink outline-none">
				Where?
			</h2>
			<button
				type="button"
				aria-label="Close area picker"
				class="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-sunken hover:text-ink"
				@click="close"
			>
				<vue-feather type="x" class="h-5 w-5" aria-hidden="true" />
			</button>
		</div>

		<div
			role="tablist"
			aria-label="Choose an area"
			class="mx-4 mb-3 grid shrink-0 grid-cols-2 rounded-full bg-sunken p-1 sm:mx-6"
			@keydown.left.prevent="switchTab"
			@keydown.right.prevent="switchTab"
		>
			<button
				v-for="tab in tabs"
				:id="`area-tab-${tab.id}`"
				:key="tab.id"
				type="button"
				role="tab"
				:aria-selected="mode === tab.id"
				:aria-controls="`area-panel-${tab.id}`"
				:tabindex="mode === tab.id ? 0 : -1"
				class="flex h-10 items-center justify-center gap-2 rounded-full text-sm font-semibold"
				:class="mode === tab.id ? 'bg-night text-cream' : 'text-ink-2 hover:text-ink'"
				@click="mode = tab.id"
			>
				<vue-feather :type="tab.icon" class="size-4" aria-hidden="true" />
				{{ tab.label }}
			</button>
		</div>

		<div id="area-panel-regions" v-show="mode === 'regions'" role="tabpanel" aria-labelledby="area-tab-regions" class="overflow-y-auto overscroll-contain px-4 pt-1 pb-5 sm:px-6">
			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					class="flex min-h-[48px] items-center gap-2 rounded-xl px-3.5 text-left text-sm font-medium ring-1 transition-colors"
					:class="activeLocation === 'anywhere' && !value?.point ? 'bg-ink text-surface ring-ink' : 'bg-surface ring-line hover:ring-ink/30'"
					:aria-pressed="activeLocation === 'anywhere' && !value?.point"
					@click="selectRegion('anywhere')"
				>
					<vue-feather type="globe" class="h-4 w-4 shrink-0" aria-hidden="true" />
					All Singapore
				</button>
				<button
					type="button"
					class="flex min-h-[48px] items-center gap-2 rounded-xl px-3.5 text-left text-sm font-medium ring-1 transition-colors"
					:class="activeLocation === 'nearMe' ? 'bg-ink text-surface ring-ink' : 'bg-surface ring-line hover:ring-ink/30'"
					:aria-pressed="activeLocation === 'nearMe'"
					@click="selectRegion('nearMe')"
				>
					<vue-feather type="navigation" class="h-4 w-4 shrink-0" aria-hidden="true" />
					<span>Near me <span class="font-normal opacity-70">10 km</span></span>
				</button>
			</div>

			<div class="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
				<button
					v-for="[key, name] in regionEntries"
					:key="key"
					type="button"
					class="flex min-h-[48px] items-center justify-between gap-2 rounded-xl px-3.5 text-left text-sm font-medium ring-1 transition-colors"
					:class="activeLocation === key ? 'bg-accent-soft text-accent-ink ring-accent/50' : 'bg-surface ring-line hover:ring-ink/30'"
					:aria-pressed="activeLocation === key"
					@click="selectRegion(key)"
				>
					<span>{{ name }}</span>
					<vue-feather v-if="activeLocation === key" type="check" class="h-4 w-4 shrink-0" aria-hidden="true" />
				</button>
			</div>
		</div>

		<div id="area-panel-map" v-show="mode === 'map'" role="tabpanel" aria-labelledby="area-tab-map" class="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-4 pt-1 pb-3 sm:px-6">
			<form class="relative" @submit.prevent="matches.length && choose(matches[0])">
				<label class="sr-only" for="map-place-search">Find a venue or MRT</label>
				<vue-feather
					type="search"
					class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ink-3"
					aria-hidden="true"
				/>
				<input
					id="map-place-search"
					ref="search"
					v-model="query"
					type="search"
					enterkeyhint="search"
					placeholder="Find a venue or MRT, e.g. Bugis"
					class="h-10 w-full rounded-full bg-paper pl-10 pr-4 text-base text-ink ring-1 ring-line placeholder:text-ink-3 focus:outline-hidden focus:ring-2 focus:ring-accent sm:text-[15px]"
				/>
				<ul
					v-if="matches.length"
					class="absolute inset-x-0 top-full z-1000 mt-1.5 max-h-56 overflow-auto rounded-xl bg-surface py-1 shadow-pop ring-1 ring-line"
				>
					<li v-for="place in matches" :key="place.label">
						<button
							type="button"
							class="flex min-h-[40px] w-full items-center gap-2 px-3.5 text-left text-sm text-ink hover:bg-sunken"
							@click="choose(place)"
						>
							<vue-feather type="map-pin" class="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
							{{ place.label }}
						</button>
					</li>
				</ul>
				<p v-else-if="query.trim()" class="mt-1.5 text-sm text-ink-2">
					No places match. Tap the map to drop a pin instead.
				</p>
			</form>

			<div v-show="mapStatus !== 'error'" class="overflow-hidden rounded-2xl ring-1 ring-line">
				<div class="relative isolate h-[clamp(160px,calc(92dvh-25rem),320px)]" :aria-busy="mapLoading">
					<div
						ref="surface"
						class="area-map isolate h-full w-full"
						role="region"
						aria-label="Interactive map of Singapore"
						:inert="mapLoading || undefined"
					/>
					<div v-if="mapLoading" class="map-skeleton absolute inset-0 z-10 grid place-items-center" role="status">
						<span class="sr-only">Loading map…</span>
						<span class="grid size-24 place-items-center rounded-full border-2 border-dashed border-night/20 bg-night/5">
							<VueFeather type="map-pin" class="size-7 text-night/40" aria-hidden="true" />
						</span>
					</div>
				</div>
				<div class="flex flex-wrap items-center justify-center gap-x-1 bg-surface px-1 py-1 text-[10px] text-ink-2">
					<img v-if="mode === 'map'" src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" width="20" height="20" alt="" />
					<a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener noreferrer" class="underline">OneMap</a>
					© contributors |
					<a href="https://www.sla.gov.sg/" target="_blank" rel="noopener noreferrer" class="underline">Singapore Land Authority</a>
				</div>
			</div>
			<p v-if="mapStatus === 'error'" role="alert" class="rounded-xl bg-sunken p-3 text-sm">
				The map couldn’t load. Search for a venue above, choose a region, or refresh the page to try again.
			</p>

			<p v-if="mapStatus === 'ready' && tileStatus === 'unavailable'" class="text-xs text-ink-3" role="status">
				Some streets may be missing. You can still drop a pin or search for a venue.
			</p>
		</div>

		<div v-if="mode === 'map'" class="shrink-0 space-y-2.5 border-t border-line bg-surface px-4 pt-3 pb-4 sm:px-6">
			<p class="flex items-center gap-1.5 text-sm font-medium text-ink" aria-live="polite">
				<vue-feather type="crosshair" class="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
				<span class="line-clamp-2 wrap-anywhere" :title="label">{{ label || (mapStatus === "error" ? "Choose a venue above." : "Tap the map to drop a pin.") }}</span>
			</p>

			<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div class="flex items-center gap-1 rounded-full bg-sunken p-1" role="group" aria-label="Search radius">
					<button
						v-for="km in RADIUS_OPTIONS"
						:key="km"
						type="button"
						class="h-9 flex-1 whitespace-nowrap rounded-full px-1 text-sm font-medium transition-colors sm:px-3"
						:class="radius === km ? 'bg-night text-cream shadow-card' : 'text-ink-2 hover:text-ink'"
						:aria-pressed="radius === km"
						@click="radius = km"
					>
						{{ km }} km
					</button>
				</div>
				<button
					type="button"
					:disabled="!point"
					class="inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-accent px-6 text-sm font-semibold text-surface transition-colors hover:bg-accent-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-accent"
					@click="apply"
				>
					Show events
				</button>
			</div>
		</div>
	</dialog>
</template>

<style scoped>
.area-picker[open] {
	display: flex;
}

.map-skeleton {
	background:
		linear-gradient(32deg, transparent 51%, #fffaf4 51% 54%, transparent 54%),
		linear-gradient(115deg, transparent 32%, #fffaf4 32% 35%, transparent 35%),
		repeating-linear-gradient(25deg, transparent 0 28px, #fff9 28px 31px),
		repeating-linear-gradient(115deg, transparent 0 45px, #fff9 45px 48px),
		#e8e5df;
	overflow: hidden;
}
@media (prefers-reduced-motion: no-preference) {
	.map-skeleton::after {
		content: "";
		position: absolute;
		inset: 0;
		background: linear-gradient(105deg, transparent 20%, #fff9, transparent 80%);
		animation: map-shimmer 1.6s linear infinite;
	}
}
@keyframes map-shimmer {
	from { transform: translateX(-100%); }
	to { transform: translateX(100%); }
}
.area-map :deep(.leaflet-control-zoom) {
	border: 1px solid oklch(var(--ink) / 0.18);
	border-radius: 14px;
	overflow: hidden;
	box-shadow: var(--shadow-card);
}
.area-map {
	background: oklch(0.93 0.03 220);
}
.area-map :deep(.leaflet-control-zoom a) {
	display: grid;
	place-items: center;
	width: 40px;
	height: 40px;
	color: oklch(var(--night));
	background: oklch(var(--surface));
}
</style>
