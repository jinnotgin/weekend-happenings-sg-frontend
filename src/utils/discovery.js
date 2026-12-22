import { calculateDistanceKm, getDateRanges } from "../utils.js";

const sgt = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Singapore",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});
const compactDateFormat = new Intl.DateTimeFormat("en-SG", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});
const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const SAVED_GROUP_ORDER = {
	Upcoming: 0,
	"Dates to confirm": 1,
};

export function singaporeDate(now = new Date()) {
	return sgt.format(now);
}

export function dateKey(value) {
	if (typeof value !== "string") return null;
	const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	const display = /^(\d{1,2})\s+([a-z]{3})\s+(\d{4})$/i.exec(value.trim());
	let year, month, day;
	if (iso) {
		[, year, month, day] = iso.map(Number);
	} else if (display) {
		day = Number(display[1]);
		month = months.indexOf(display[2].toLowerCase()) + 1;
		year = Number(display[3]);
	} else {
		return null;
	}
	const parsed = new Date(Date.UTC(year, month - 1, day));
	return parsed.getUTCFullYear() === year &&
		parsed.getUTCMonth() === month - 1 &&
		parsed.getUTCDate() === day
		? parsed.toISOString().slice(0, 10)
		: null;
}

export function isSentinelStartDate(key) {
	return Boolean(key && key <= "1970-01-02");
}

// Stands in for a missing end date ("From 15 Jan 2027"), as 1970 does for a missing start.
const OPEN_END_DATE = "9999-12-31";

export function isOpenEndDate(key) {
	return key === OPEN_END_DATE;
}

export function eventDateRange(range) {
	const pair = Array.isArray(range)
		? range
		: typeof range === "string"
			? [range, range]
			: [
					range?.start ?? range?.from ?? range?.begin ?? range?.[0],
					range?.end ?? range?.to ?? range?.finish ?? range?.[1],
				];
	const start = dateKey(pair[0]);
	const end = pair[1] == null && start && !isSentinelStartDate(start) ? OPEN_END_DATE : dateKey(pair[1]);
	return start && end && start <= end ? [start, end] : null;
}

/**
 * Formats an event's display date, preferring the explicit `datetime` string
 * and shielding users from sentinel 1970 start dates in `daterange`.
 */
export function formatEventDate(event) {
	const explicit = typeof event?.datetime === "string" ? event.datetime.trim() : "";
	if (explicit) return explicit;
	const dates = eventDateRange(event?.daterange);
	if (!dates) return "";
	const formatKey = (key) => compactDateFormat.format(new Date(`${key}T00:00:00Z`));
	if (dates[0] === dates[1]) return formatKey(dates[0]);
	if (isSentinelStartDate(dates[0])) return `Until ${formatKey(dates[1])}`;
	if (isOpenEndDate(dates[1])) return `From ${formatKey(dates[0])}`;
	return compactDateFormat.formatRange?.(new Date(`${dates[0]}T00:00:00Z`), new Date(`${dates[1]}T00:00:00Z`)) ||
		`${formatKey(dates[0])} – ${formatKey(dates[1])}`;
}

export function matchesDates(event, start, end) {
	if (!start && !end) return true;
	const dates = eventDateRange(event.daterange);
	return Boolean(dates && dates[1] >= (start || end) && dates[0] <= (end || start));
}

export function normalizeSearch(value) {
	return String(value ?? "")
		.normalize("NFKD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replace(/[^\p{Letter}\p{Number}]+/gu, " ")
		.trim();
}

export function searchIndex(event) {
	return normalizeSearch(
		[
			event.title,
			event.description,
			event.location,
			...(event.category || []),
			...(event.locations || []).flatMap((place) => [
				place?.name,
				place?.venue_name,
				place?.approximate_region,
				place?.approximate_nearest_mrt,
			]),
		]
			.filter(Boolean)
			.join(" ")
	);
}

export function matchesCategories(event, selections) {
	return !selections.length || selections.some((category) => event.category?.includes(category));
}

export function coordinates(value) {
	const lat = value?.lat ?? value?.latitude;
	const lng = value?.lng ?? value?.longitude;
	return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
		? { lat, lng }
		: null;
}

export function matchesRadius(event, point, radiusKm) {
	return Boolean(
		point &&
			event.locations?.some((place) => {
				const location = coordinates(place?.approximate_gps);
				return location && calculateDistanceKm(point, location) <= radiusKm;
			})
	);
}

export function mapPlaces(events) {
	const places = new Map();
	for (const event of events) {
		for (const place of event.locations || []) {
			const point = coordinates(place?.approximate_gps);
			const label = place?.venue_name || place?.name;
			if (point && label && !places.has(normalizeSearch(label))) {
				places.set(normalizeSearch(label), {
					...point,
					label,
					search: normalizeSearch(
						[label, place.approximate_nearest_mrt, place.approximate_region]
							.filter(Boolean)
							.join(" ")
					),
				});
			}
		}
	}
	return [...places.values()];
}

export function savedGroup(event, today = singaporeDate()) {
	const range = eventDateRange(event?.daterange);
	if (!range) return "Dates to confirm";
	return range[1] < today ? null : "Upcoming";
}

export function compareSavedEvents(a, b, today = singaporeDate()) {
	const groupA = a.savedGroup || savedGroup(a, today);
	const groupB = b.savedGroup || savedGroup(b, today);
	const groupDifference = (SAVED_GROUP_ORDER[groupA] ?? 99) - (SAVED_GROUP_ORDER[groupB] ?? 99);
	if (groupDifference !== 0) return groupDifference;

	const rangeA = eventDateRange(a.daterange);
	const rangeB = eventDateRange(b.daterange);

	if (groupA === "Upcoming") {
		const effectiveStartA = rangeA ? (isSentinelStartDate(rangeA[0]) ? today : rangeA[0]) : "";
		const effectiveStartB = rangeB ? (isSentinelStartDate(rangeB[0]) ? today : rangeB[0]) : "";
		const startDifference = effectiveStartA.localeCompare(effectiveStartB);
		if (startDifference !== 0) return startDifference;
		const endDifference = (rangeA?.[1] || "").localeCompare(rangeB?.[1] || "");
		if (endDifference !== 0) return endDifference;
	}

	return (a.title || "").localeCompare(b.title || "");
}

/**
 * [start, end] date keys (YYYY-MM-DD) for an Explore preset in Singapore time.
 * Empty array means "any time"; custom ranges may have only one side set.
 */
export function presetDateRange(preset, { startDate = "", endDate = "", today = singaporeDate() } = {}) {
	if (preset === "custom") return [dateKey(startDate), dateKey(endDate)];
	if (preset === "today") return [today, today];
	const [year, month, day] = today.split("-").map(Number);
	const localCalendarDay = new Date(year, month - 1, day, 12);
	return getDateRanges(localCalendarDay)[preset]?.map(dateKey) || [];
}

const shortDay = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const utcDate = (key) => new Date(`${key}T00:00:00Z`);

/** "Sat 5 Dec – Sun 6 Dec" style label for a [start, end] pair of date keys. */
export function formatRangeLabel([start, end] = []) {
	if (start && end) {
		return start === end ? shortDay.format(utcDate(start)) : `${shortDay.format(utcDate(start))} – ${shortDay.format(utcDate(end))}`;
	}
	if (start) return `From ${shortDay.format(utcDate(start))}`;
	if (end) return `Until ${shortDay.format(utcDate(end))}`;
	return "Any date";
}

/** Two-line ticket-stub date for a card: { top, bottom } e.g. { top: "6", bottom: "Dec" } or { top: "Until", bottom: "3 Jan" }. */
export function listingDateLabel(event, today = singaporeDate()) {
	const range = eventDateRange(event?.daterange);
	if (!range) return event.displayDate || "Dates to confirm";
	const [start, end] = range;
	if (isOpenEndDate(end)) return "From " + dayMonth.format(utcDate(start));
	const endDate = dayMonth.format(utcDate(end));
	if (endingSoonLabel(event, today)) return endDate;
	if (isSentinelStartDate(start)) return endDate + " · End date";
	if (start === end) return endDate + " · " + shortDay.format(utcDate(end)).split(" ")[0];
	if (start.slice(0, 4) !== end.slice(0, 4)) return formatEventDate({ daterange: range });
	const first = dayMonth.format(utcDate(start));
	return start.slice(0, 7) === end.slice(0, 7) ? first.split(" ")[0] + "–" + endDate : first + " – " + endDate;
}

/**
 * The date tab on an event photo: a small label over the one date worth acting on.
 *   one day            -> { label: "Sat",   main: "12 Dec" }
 *   short run (<=4d)   -> { label: "Sat–Sun", main: "12–13 Dec" }
 *   already running    -> { label: "Until", main: "3 Jan" }   (its start date is history)
 *   starts later, long -> { label: "From",  main: "20 Dec", sub: "to 3 Jan" }
 */
export function dateStub(event, today = singaporeDate()) {
	const range = eventDateRange(event?.daterange);
	if (!range) return null;
	const [start, end] = range;
	if (isOpenEndDate(end)) return { label: start <= today ? "Since" : "From", main: dayMonth.format(utcDate(start)) };
	const weekday = (key) => shortDay.format(utcDate(key)).split(" ")[0];
	if (start === end) return { label: weekday(start), main: dayMonth.format(utcDate(start)) };
	if (isSentinelStartDate(start) || start <= today) return { label: "Until", main: dayMonth.format(utcDate(end)) };
	const days = Math.round((utcDate(end) - utcDate(start)) / 86400000);
	if (days <= 3) {
		const [startDay, startMonth] = dayMonth.format(utcDate(start)).split(" ");
		const [endDay, endMonth] = dayMonth.format(utcDate(end)).split(" ");
		const main = startMonth === endMonth ? `${startDay}–${endDay} ${endMonth}` : `${startDay} ${startMonth} – ${endDay} ${endMonth}`;
		return { label: `${weekday(start)}–${weekday(end)}`, main };
	}
	return { label: "From", main: dayMonth.format(utcDate(start)), sub: `to ${dayMonth.format(utcDate(end))}` };
}

/** "Ends today" / "Ends tomorrow" / "3 days left" for long-running events close to closing. */
export function endingSoonLabel(event, today = singaporeDate()) {
	const range = eventDateRange(event?.daterange);
	if (!range) return "";
	const [start, end] = range;
	const day = 86400000;
	const daysLeft = Math.round((utcDate(end) - utcDate(today)) / day);
	const span = isSentinelStartDate(start) ? Infinity : Math.round((utcDate(end) - utcDate(start)) / day);
	if (span < 6 || daysLeft < 0 || daysLeft > 3) return "";
	if (daysLeft === 0) return "Ends today";
	if (daysLeft === 1) return "Ends tomorrow";
	return `${daysLeft} days left`;
}

// Official MRT/LRT line colours, keyed by station-code prefix.
const LINE_COLOURS = {
	NS: "#D42E12",
	EW: "#009645",
	CG: "#009645",
	NE: "#9900AA",
	CC: "#FA9E0D",
	CE: "#FA9E0D",
	DT: "#005EC4",
	TE: "#9D5B25",
	BP: "#748477",
	SK: "#748477",
	PG: "#748477",
	CR: "#97C616",
	JS: "#0099AA",
};

/** Parse "Bayfront (CE1 / DT16)" into { name: "Bayfront", codes: [{ code, colour }] }. */
export function parseMrt(value) {
	if (!value) return null;
	const text = String(value);
	const codes = [...text.matchAll(/\b([A-Z]{2})(\d{1,2})\b/g)]
		.map(([code, prefix]) => ({ code, colour: LINE_COLOURS[prefix] || null }))
		.filter((entry) => entry.colour);
	const name = text.replace(/\(.*?\)/g, "").replace(/\s+MRT\b/i, "").trim();
	return name ? { name, codes } : null;
}
