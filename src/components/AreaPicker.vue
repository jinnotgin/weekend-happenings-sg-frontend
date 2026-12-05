<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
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
		query.value = "";
		updateLayers();
		map.fitBounds(circle.getBounds(), { maxZoom: 15, padding: [22, 22], animate: false });
	}
}
onMounted(() => {
	dialog.value.showModal();
	const start = point.value || { lat: 1.3521, lng: 103.8198 };
	map = L.map(surface.value, { minZoom: 10, maxZoom: 17, scrollWheelZoom: false })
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
	<dialog ref="dialog" aria-labelledby="map-picker-title" class="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-auto rounded-[28px] border-4 border-black bg-white p-4 text-[#1f1b2c] shadow-[8px_8px_0_#1f1b2c] backdrop:bg-black/45 sm:p-6" @close="emit('close')">
		<div class="mb-3 flex items-start justify-between gap-4">
			<div>
				<h2 id="map-picker-title" class="font-serif text-2xl font-bold">Pick an area</h2>
				<p class="text-sm">Tap the map or choose a place from the current listings.</p>
			</div>
			<button type="button" class="min-h-[44px] rounded-full border-2 border-black px-3" autofocus @click="close">Close</button>
		</div>
		<label class="mb-1 block text-sm font-semibold" for="map-place-search">Find a venue or MRT</label>
		<input id="map-place-search" v-model="query" type="search" placeholder="e.g. Bugis" class="mb-2 min-h-[44px] w-full rounded-xl border-2 border-black px-3" />
		<ul v-if="matches.length" class="mb-3 max-h-32 divide-y overflow-auto rounded-xl border border-black/20">
			<li v-for="place in matches" :key="place.label"><button type="button" class="min-h-[44px] w-full px-3 text-left hover:bg-[#ffe066]/30" @click="choose(place, true)">{{ place.label }}</button></li>
		</ul>
		<p v-else-if="query.trim()" class="mb-2 text-sm">No matching places in the listings. Try dropping a pin or choosing a region below.</p>
		<div ref="surface" class="area-map isolate h-52 w-full rounded-xl border-2 border-black sm:h-72" role="region" aria-label="Interactive map of Singapore" />
		<p v-if="tilesUnavailable" class="mt-2 text-sm" role="status">Showing the island outline and event locations while map tiles are unavailable.</p>
		<div class="mt-3 flex flex-wrap items-center gap-2">
			<p class="grow text-sm" aria-live="polite">{{ label || "No pin selected" }}</p>
			<label class="text-sm font-semibold">Radius
				<select v-model.number="radius" class="ml-1 min-h-[44px] rounded-xl border-2 border-black px-2">
					<option :value="1">1 km</option><option :value="3">3 km</option><option :value="5">5 km</option><option :value="10">10 km</option>
				</select>
			</label>
			<button type="button" :disabled="!point" class="min-h-[44px] rounded-full border-2 border-black bg-[#ffe066] px-3 font-semibold disabled:opacity-40" @click="apply">Show events</button>
		</div>
		<div class="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
			<label class="text-sm font-semibold">Or choose a region
				<select v-model="region" class="ml-1 min-h-[44px] rounded-xl border-2 border-black px-2">
					<option v-for="(name, key) in regions" :key="key" :value="key">{{ key === 'nearMe' ? 'Near me' : name }}</option>
				</select>
			</label>
			<button type="button" class="min-h-[44px] rounded-full border-2 border-black px-3" @click="applyRegion">Use region</button>
		</div>
	</dialog>
</template>

<style scoped>
.area-map { background: #d3edf7; }
</style>
