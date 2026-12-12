import L from "leaflet";
import "leaflet/dist/leaflet.css";
import outline from "@/assets/singapore-outline.json";

const DEFAULT_CENTER = [1.3521, 103.8198];
const SINGAPORE_BOUNDS = [[1.16, 103.502], [1.56073, 104.11475]];

export function createAreaMap(surface, places, point, onPick, onTileStatus) {
	let circle, marker;

	function updateLayers(point, radius) {
		if (!point) return;
		const position = [point.lat, point.lng];
		if (!circle) {
			circle = L.circle(position, {
				color: "#412e65",
				weight: 2.5,
				dashArray: "7 5",
				fillColor: "#ad84ea",
				fillOpacity: 0.2,
			}).addTo(map);
		}
		if (!marker) {
			marker = L.circleMarker(position, {
				radius: 8,
				color: "#fffaf3",
				weight: 3,
				fillColor: "#e0553a",
				fillOpacity: 1,
			}).addTo(map);
		}
		circle.setLatLng(position).setRadius(Number(radius) * 1000);
		marker.setLatLng(position);
	}

	function fitOrCenterMap(point) {
		if (circle) {
			map.fitBounds(circle.getBounds(), { maxZoom: 15, padding: [22, 22], animate: false });
		} else {
			const start = point ? [point.lat, point.lng] : DEFAULT_CENTER;
			map.setView(start, point ? 13 : 11, { animate: false });
		}
	}

	const start = point || { lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1] };
	const map = L.map(surface, {
		minZoom: 10,
		maxZoom: 18,
		maxBounds: SINGAPORE_BOUNDS,
		attributionControl: false,
		scrollWheelZoom: false,
		zoomAnimation: false,
	}).setView([start.lat, start.lng], point ? 13 : 11);

	// Natural Earth coastline keeps map picking usable if OneMap tiles fail.
	const pane = map.createPane("outline");
	pane.style.zIndex = "190";
	L.geoJSON(outline, {
		pane: "outline",
		interactive: false,
		style: {
			color: "#4b7561",
			weight: 2,
			fillColor: "#cde6bd",
			fillOpacity: 1,
		},
	}).addTo(map);

	for (const place of places) {
		L.circleMarker([place.lat, place.lng], {
			radius: 2.5,
			stroke: false,
			fillColor: "#342446",
			fillOpacity: 0.7,
			interactive: false,
		}).addTo(map);
	}

	// OneMap serves native tiles from zoom 11. Scale them down for the 10 km radius.
	const tiles = L.tileLayer("https://www.onemap.gov.sg/maps/tiles/Grey/{z}/{x}/{y}.png", {
		minNativeZoom: 11,
		bounds: SINGAPORE_BOUNDS,
		noWrap: true,
	});
	// Never let a stalled tile request hide the local outline and event markers.
	const fallback = setTimeout(() => onTileStatus("unavailable"), 5000);
	let failed = false;
	tiles.on("loading", () => { failed = false; });
	tiles.on("tileerror", () => { failed = true; });
	tiles.on("load", () => {
		clearTimeout(fallback);
		onTileStatus(failed ? "unavailable" : "ready");
	});
	tiles.addTo(map);
	map.on("click", ({ latlng }) => onPick(latlng));

	return {
		update(point, radius) {
			map.stop();
			updateLayers(point, radius);
			map.invalidateSize();
			fitOrCenterMap(point);
		},
		remove() {
			clearTimeout(fallback);
			map.remove();
		},
	};
}
