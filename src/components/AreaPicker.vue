<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import outline from "@/assets/singapore-outline.json";
import { normalizeSearch } from "@/utils/discovery.js";

const props = defineProps({ value: Object, places: { type: Array, default: () => [] }, regions: { type: Object, required: true } });
const emit = defineEmits(["close", "apply", "region"]);
const dialog = ref(null);
const surface = ref(null);
const query = ref("");
const point = ref(props.value?.point || null);
const label = ref(props.value?.label || "");
const radius = ref(props.value?.radius || 3);
const region = ref("anywhere");
const mode = ref("map");
watch(mode, async (value) => { if (value === "map") { await nextTick(); map?.invalidateSize(); } });
const tilesUnavailable = ref(false);
const matches = computed(() => {
	const terms = normalizeSearch(query.value).split(" ").filter(Boolean);
	return terms.length ? props.places.filter((place) => terms.every((term) => place.search.includes(term))).slice(0, 7) : [];
});
let map, circle, marker;
function updateLayers() {
	if (!map || !point.value) return;
	const position = [point.value.lat, point.value.lng];
	if (!circle) circle = L.circle(position, { color: "#b84221", fillOpacity: 0.16 }).addTo(map);
	if (!marker) marker = L.circleMarker(position, { radius: 7, color: "#1f1b2c", fillColor: "#ffe066", fillOpacity: 1 }).addTo(map);
	circle.setLatLng(position).setRadius(Number(radius.value) * 1000);
	marker.setLatLng(position);
}
function choose(place, pan = false) {
	point.value = { lat: place.lat, lng: place.lng };
	label.value = place.label || "Dropped pin";
	if (pan) {
		map.stop();
		query.value = "";
		updateLayers();
		map.fitBounds(circle.getBounds(), { maxZoom: 15, padding: [22, 22], animate: false });
	}
}
onMounted(() => {
	dialog.value.showModal();
	const start = point.value || { lat: 1.3521, lng: 103.8198 };
	map = L.map(surface.value, { minZoom: 10, maxZoom: 17, scrollWheelZoom: false, zoomAnimation: false })
		.setView([start.lat, start.lng], point.value ? 13 : 11);
	// Natural Earth coastline keeps map picking usable if the optional tiles fail.
	const pane = map.createPane("outline");
	pane.style.zIndex = "190";
	L.geoJSON(outline, { pane: "outline", interactive: false, style: {
		color: "#4b7561", weight: 2, fillColor: "#cde6bd", fillOpacity: 1,
	} }).addTo(map);
	for (const place of props.places) {
		L.circleMarker([place.lat, place.lng], { radius: 2, stroke: false, fillColor: "#355c58", fillOpacity: 0.55, interactive: false }).addTo(map);
	}
	L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
		attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
		referrerPolicy: "strict-origin-when-cross-origin",
	}).on("tileerror", () => { tilesUnavailable.value = true; })
		.on("tileload", () => { tilesUnavailable.value = false; }).addTo(map);
	map.on("click", ({ latlng }) => choose(latlng));
	updateLayers();
	if (circle) map.fitBounds(circle.getBounds(), { maxZoom: 15, padding: [22, 22], animate: false });
});
watch(point, updateLayers);
watch(radius, () => {
	updateLayers();
	if (circle) map.fitBounds(circle.getBounds(), { maxZoom: 15, padding: [22, 22], animate: false });
});
onBeforeUnmount(() => map?.remove());
function close() { dialog.value.close(); }
function apply() {
	if (point.value) emit("apply", { point: point.value, radius: Number(radius.value), label: label.value });
	close();
}
function applyRegion() {
	emit("region", region.value);
	close();
}
</script>

<template>
	<dialog ref="dialog" aria-labelledby="map-picker-title" class="area-dialog m-auto max-h-[92dvh] w-[calc(100%_-_1.5rem)] max-w-xl overflow-auto rounded-[20px] border-2 border-black bg-white p-3 text-[#1f1b2c] shadow-[4px_4px_0_#1f1b2c] backdrop:bg-black/45 sm:p-5" @close="emit('close')">
		<div class="flex items-center justify-between gap-2">
			<h2 id="map-picker-title" class="font-serif text-2xl font-bold">Pick an area</h2>
			<button type="button" class="area-control px-2 underline underline-offset-4" autofocus @click="close">Close</button>
		</div>
		<div class="mb-2 grid grid-cols-2 gap-1 rounded-xl bg-[#1f1b2c]/5 p-1" role="group" aria-label="Area selection method">
			<button type="button" class="area-control" :class="{ 'bg-[#ffe066]': mode === 'map' }" :aria-pressed="mode === 'map'" @click="mode = 'map'">Map</button>
			<button type="button" class="area-control" :class="{ 'bg-[#ffe066]': mode === 'regions' }" :aria-pressed="mode === 'regions'" @click="mode = 'regions'">Regions</button>
		</div>
		<div v-show="mode === 'map'" class="space-y-2">
			<form class="space-y-1" @submit.prevent="matches.length && choose(matches[0], true)">
				<label class="block text-sm font-semibold" for="map-place-search">Find a venue or MRT</label>
				<input id="map-place-search" v-model="query" type="search" placeholder="e.g. Bugis" class="area-control w-full border border-[#1f1b2c]/40 px-2 text-base" />
				<ul v-if="matches.length" class="max-h-32 divide-y overflow-auto rounded-lg border border-black/20">
					<li v-for="place in matches" :key="place.label"><button type="button" class="area-control w-full !justify-start px-2 text-left hover:bg-[#ffe066]/30" @click="choose(place, true)">{{ place.label }}</button></li>
				</ul>
				<p v-else-if="query.trim()" class="text-sm">No places match. Drop a pin or switch to Regions.</p>
			</form>
			<div ref="surface" class="area-map isolate h-[clamp(164px,28dvh,240px)] w-full rounded-lg border border-[#1f1b2c]/40 sm:h-72" role="region" aria-label="Interactive map of Singapore" />
			<p v-if="tilesUnavailable" class="text-sm text-[#1f1b2c]/75" role="status">Street tiles unavailable. Showing the island outline and event locations.</p>
			<p class="break-words text-sm font-semibold" aria-live="polite">{{ label || "Tap the map to drop a pin." }}</p>
			<div class="grid grid-cols-[auto_1fr] items-center gap-2">
				<label class="flex items-center gap-1 text-sm font-semibold">Radius
					<select v-model.number="radius" class="area-control border border-[#1f1b2c]/40 px-1 text-base">
						<option :value="1">1 km</option><option :value="3">3 km</option><option :value="5">5 km</option><option :value="10">10 km</option>
					</select>
				</label>
				<button type="button" :disabled="!point" class="area-control bg-[#ffe066] px-1 disabled:opacity-50" @click="apply">Show events</button>
			</div>
		</div>
		<div v-if="mode === 'regions'" class="space-y-2">
			<label class="grid gap-1 text-sm font-semibold">Choose a region
				<select v-model="region" class="area-control w-full border border-[#1f1b2c]/40 px-2 text-base">
					<option v-for="(name, key) in regions" :key="key" :value="key">{{ key === 'nearMe' ? 'Near me' : name }}</option>
				</select>
			</label>
			<button type="button" class="area-control w-full bg-[#ffe066]" @click="applyRegion">Use region</button>
		</div>
	</dialog>
</template>

<style scoped>
.area-map { background: #d3edf7; }
input.area-control, select.area-control { font-size: 16px; }
.area-control {
	@apply inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-sm font-semibold focus-visible:outline focus-visible:outline-2;
}
.area-map :deep(.leaflet-control-zoom a) {
	display: grid;
	place-items: center;
	width: 44px;
	height: 44px;
}
</style>
