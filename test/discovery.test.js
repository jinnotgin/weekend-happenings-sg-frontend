import assert from "node:assert/strict";
import test from "node:test";
import { dateKey, eventDateRange, mapPlaces, matchesCategories, matchesDates, matchesRadius, normalizeSearch, searchIndex, singaporeDate } from "../src/utils/discovery.js";

const event = {
	title: "Café & Craft",
	description: "A weekend festival",
	category: ["Family & Kids", "Markets"],
	daterange: ["04 Dec 2026", "06 Dec 2026"],
	locations: [
		{ name: "Far venue", approximate_gps: { lat: 1.44, lng: 103.8 } },
		{ venue_name: "Bugis Junction", approximate_nearest_mrt: "Bugis (EW12 / DT14)", approximate_gps: { lat: 1.299, lng: 103.856 } },
		{ name: "Unmapped" },
	],
};
test("calendar keys validate dates and use the Singapore day across UTC midnight", () => {
	assert.equal(singaporeDate(new Date("2026-12-04T16:01:00Z")), "2026-12-05");
	assert.equal(dateKey("5 Dec 2026"), "2026-12-05");
	assert.equal(dateKey("2026-02-29"), null);
	assert.equal(dateKey("2028-02-29"), "2028-02-29");
});
test("date filters include both boundaries and span multi-day events", () => {
	assert.equal(matchesDates(event, "2026-12-05", null), true);
	assert.equal(matchesDates(event, null, "2026-12-06"), true);
	assert.equal(matchesDates(event, "2026-12-06", "2026-12-08"), true);
	assert.equal(matchesDates(event, "2026-12-07", "2026-12-10"), false);
	assert.deepEqual(eventDateRange({ start: "2026-12-04", end: "2026-12-06" }), ["2026-12-04", "2026-12-06"]);
	assert.equal(matchesDates({}, "2026-12-06", null), false);
	assert.equal(matchesDates({}, null, null), true);
});
test("search covers title, accents, venue and MRT", () => {
	const indexed = searchIndex(event);
	for (const term of normalizeSearch("CAFÉ Bugis DT14").split(" ")) assert.ok(indexed.includes(term));
});
test("category filters match any selected category", () => {
	assert.equal(matchesCategories(event, ["Outdoor", "Markets"]), true);
	assert.equal(matchesCategories(event, ["Outdoor"]), false);
	assert.equal(matchesCategories(event, []), true);
});
test("radius checks all event locations and ignores missing coordinates", () => {
	assert.equal(matchesRadius(event, { lat: 1.3, lng: 103.855 }, 1), true);
	assert.equal(matchesRadius(event, { lat: 1.35, lng: 103.855 }, 1), false);
	assert.equal(matchesRadius({ locations: [{ approximate_gps: { lat: null, lng: null } }] }, { lat: 0, lng: 0 }, 1), false);
});
test("map lookup offers deduplicated geocoded places searchable by MRT", () => {
	const places = mapPlaces([event, event]);
	assert.equal(places.length, 2);
	assert.equal(places.find((place) => place.search.includes("dt14")).label, "Bugis Junction");
});
