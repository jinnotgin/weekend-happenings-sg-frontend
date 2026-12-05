import { calculateDistanceKm } from "../utils.js";

const sgt = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Singapore", year: "numeric", month: "2-digit", day: "2-digit",
});
const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function singaporeDate(now = new Date()) {
	return sgt.format(now);
}

export function dateKey(value) {
	if (typeof value !== "string") return null;
	const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	const display = /^(\d{1,2})\s+([a-z]{3})\s+(\d{4})$/i.exec(value.trim());
	let year, month, day;
	if (iso) [, year, month, day] = iso.map(Number);
	else if (display) {
		day = Number(display[1]);
		month = months.indexOf(display[2].toLowerCase()) + 1;
		year = Number(display[3]);
	} else return null;
	const parsed = new Date(Date.UTC(year, month - 1, day));
	return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
		? parsed.toISOString().slice(0, 10) : null;
}

export function eventDateRange(range) {
	const pair = Array.isArray(range) ? range
		: typeof range === "string" ? [range, range]
		: [range?.start ?? range?.from ?? range?.begin ?? range?.[0], range?.end ?? range?.to ?? range?.finish ?? range?.[1]];
	const start = dateKey(pair[0]);
	const end = dateKey(pair[1]);
	return start && end && start <= end ? [start, end] : null;
}

export function matchesDates(event, start, end) {
	if (!start && !end) return true;
	const dates = eventDateRange(event.daterange);
	return !!dates && dates[1] >= (start || end) && dates[0] <= (end || start);
}

export function normalizeSearch(value) {
	return String(value ?? "").normalize("NFKD").replace(/\p{Diacritic}/gu, "")
		.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, " ").trim();
}

export function searchIndex(event) {
	return normalizeSearch([
		event.title, event.description, event.location, ...(event.category || []),
		...(event.locations || []).flatMap((place) => [
			place?.name, place?.venue_name, place?.approximate_region, place?.approximate_nearest_mrt,
		]),
	].filter(Boolean).join(" "));
}

export function matchesCategories(event, selections) {
	return !selections.length || selections.some((category) => event.category?.includes(category));
}

export function coordinates(value) {
	const lat = value?.lat ?? value?.latitude;
	const lng = value?.lng ?? value?.longitude;
	return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
		? { lat, lng } : null;
}

export function matchesRadius(event, point, radiusKm) {
	return !!point && !!event.locations?.some((place) => {
		const location = coordinates(place?.approximate_gps);
		return location && calculateDistanceKm(point, location) <= radiusKm;
	});
}

export function mapPlaces(events) {
	const places = new Map();
	for (const event of events) for (const place of event.locations || []) {
		const point = coordinates(place?.approximate_gps);
		const label = place?.venue_name || place?.name;
		if (point && label && !places.has(normalizeSearch(label))) {
			places.set(normalizeSearch(label), { ...point, label, search: normalizeSearch([label, place.approximate_nearest_mrt, place.approximate_region].filter(Boolean).join(" ")) });
		}
	}
	return [...places.values()];
}
