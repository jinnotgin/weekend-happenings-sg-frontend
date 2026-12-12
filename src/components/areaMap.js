import L from "leaflet";
import "leaflet/dist/leaflet.css";
import outline from "@/assets/singapore-outline.json";

const DEFAULT_CENTER = [1.3521, 103.8198];

export function createAreaMap(surface, places, point, onPick, onTileStatus) {
	let circle, marker;

	function updateLayers(point, radius) {
		if (!point) return;
		const position = [point.lat, point.lng];
		if (!circle) {
			circle = L.circle(position, {
				color: "#e0553a",
				weight: 2,
				fillColor: "#e0553a",
				fillOpacity: 0.12,
			}).addTo(map);
		}
		if (!marker) {
			marker = L.circleMarker(position, {
				radius: 7,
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
		maxZoom: 17,
		scrollWheelZoom: false,
		zoomAnimation: false,
	}).setView([start.lat, start.lng], point ? 13 : 11);

	// Natural Earth coastline keeps map picking usable if optional OSM tiles fail.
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
			fillColor: "#355c58",
			fillOpacity: 0.55,
			interactive: false,
		}).addTo(map);
	}

	L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
		attribution:
			'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
		referrerPolicy: "strict-origin-when-cross-origin",
	})
		.on("tileerror", () => {
			onTileStatus(true);
		})
		.on("tileload", () => {
			onTileStatus(false);
		})
		.addTo(map);
	map.on("click", ({ latlng }) => onPick(latlng));

	return {
		update(point, radius) {
			map.stop();
			updateLayers(point, radius);
			map.invalidateSize();
			fitOrCenterMap(point);
		},
		remove: () => map.remove(),
	};
}
