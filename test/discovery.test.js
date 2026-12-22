import assert from "node:assert/strict";
import test from "node:test";
import {
	compareSavedEvents,
	dateKey,
	dateStub,
	listingDateLabel,
	endingSoonLabel,
	eventDateRange,
	formatEventDate,
	isSentinelStartDate,
	mapPlaces,
	matchesCategories,
	matchesDates,
	matchesRadius,
	normalizeSearch,
	savedGroup,
	searchIndex,
	singaporeDate,
} from "../src/utils/discovery.js";

const event = {
	title: "Café & Craft",
	description: "A weekend festival",
	category: ["Family & Kids", "Markets"],
	daterange: ["04 Dec 2026", "06 Dec 2026"],
	locations: [
		{ name: "Far venue", approximate_gps: { lat: 1.44, lng: 103.8 } },
		{
			venue_name: "Bugis Junction",
			approximate_nearest_mrt: "Bugis (EW12 / DT14)",
			approximate_gps: { lat: 1.299, lng: 103.856 },
		},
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
	assert.deepEqual(eventDateRange({ start: "2026-12-04", end: "2026-12-06" }), [
		"2026-12-04",
		"2026-12-06",
	]);
	assert.equal(matchesDates({}, "2026-12-06", null), false);
	assert.equal(matchesDates({}, null, null), true);
});

test("formatEventDate prefers datetime and shields sentinel 1970 dates", () => {
	assert.equal(
		formatEventDate({ datetime: "Until 03 Jan 2027", daterange: ["01 Jan 1970", "03 Jan 2027"] }),
		"Until 03 Jan 2027"
	);
	assert.equal(isSentinelStartDate("1970-01-01"), true);
	assert.equal(isSentinelStartDate("2026-12-05"), false);
	const fallbackUntil = formatEventDate({ daterange: ["01 Jan 1970", "03 Jan 2027"] });
	assert.match(fallbackUntil, /^Until 3 Jan 2027$/);
	assert.doesNotMatch(fallbackUntil, /1970/);
});

test("search covers title, accents, venue and MRT", () => {
	const indexed = searchIndex(event);
	for (const term of normalizeSearch("CAFÉ Bugis DT14").split(" ")) {
		assert.ok(indexed.includes(term));
	}
});

test("category filters match any selected category", () => {
	assert.equal(matchesCategories(event, ["Outdoor", "Markets"]), true);
	assert.equal(matchesCategories(event, ["Outdoor"]), false);
	assert.equal(matchesCategories(event, []), true);
});

test("radius checks all event locations and ignores missing coordinates", () => {
	assert.equal(matchesRadius(event, { lat: 1.3, lng: 103.855 }, 1), true);
	assert.equal(matchesRadius(event, { lat: 1.35, lng: 103.855 }, 1), false);
	assert.equal(
		matchesRadius({ locations: [{ approximate_gps: { lat: null, lng: null } }] }, { lat: 0, lng: 0 }, 1),
		false
	);
});

test("map lookup offers deduplicated geocoded places searchable by MRT", () => {
	const places = mapPlaces([event, event]);
	assert.equal(places.length, 2);
	assert.equal(places.find((place) => place.search.includes("dt14")).label, "Bugis Junction");
});

test("savedGroup and compareSavedEvents group cleanly without floating 1970 ongoing events above earlier starts", () => {
	const today = "2026-12-06";
	const past = { title: "Past", daterange: ["01 Dec 2026", "04 Dec 2026"] };
	const ongoingEarlyStart = { title: "Weekend Fair", daterange: ["05 Dec 2026", "10 Dec 2026"] };
	const sentinelUntil = { title: "Until Jan Event", daterange: ["01 Jan 1970", "03 Jan 2027"] };
	const tbd = { title: "TBD", daterange: null };

	assert.equal(savedGroup(past, today), null);
	assert.equal(savedGroup(sentinelUntil, today), "Upcoming");
	assert.equal(savedGroup(tbd, today), "Dates to confirm");

	const ordered = [tbd, sentinelUntil, ongoingEarlyStart].sort((a, b) =>
		compareSavedEvents(a, b, today)
	);
	assert.deepEqual(
		ordered.map((item) => item.title),
		["Weekend Fair", "Until Jan Event", "TBD"]
	);
});

test("listing date and countdown are separate labels", () => {
	const event = { daterange: ["01 Dec 2026", "13 Dec 2026"] };
	assert.equal(listingDateLabel(event, "2026-12-09"), "1–13 Dec");
	assert.equal(listingDateLabel(event, "2026-12-10"), "13 Dec");
	assert.equal(endingSoonLabel(event, "2026-12-10"), "3 days left");
	assert.equal(listingDateLabel(event, "2026-12-12"), "13 Dec");
	assert.equal(endingSoonLabel(event, "2026-12-12"), "Ends tomorrow");
	assert.equal(listingDateLabel(event, "2026-12-13"), "13 Dec");
	assert.equal(endingSoonLabel(event, "2026-12-13"), "Ends today");
});

test("single dates and ranges lead with the calendar date, end-only listings say Until", () => {
	const label = (...daterange) => listingDateLabel({daterange}, "2026-12-12");
	assert.equal(label("12 Dec 2026", "12 Dec 2026"), "12 Dec · Sat");
	assert.equal(label("19 Dec 2026", "20 Dec 2026"), "19–20 Dec");
	assert.equal(label("01 Jan 1970", "24 Dec 2026"), "Until 24 Dec");
	assert.match(label("27 Oct 2026", "19 Sep 2027"), /^27 Oct 2026.*2027$/);
});

test("a start date with no end is matched by date filters and labelled From", () => {
	const event = { daterange: ["15 Jan 2027", null] };
	assert.equal(matchesDates(event, "2027-01-16", "2027-01-17"), true);
	assert.equal(matchesDates(event, "2027-01-15", "2027-01-15"), true);
	assert.equal(matchesDates(event, "2027-01-09", "2027-01-10"), false);
	assert.equal(formatEventDate(event), "From 15 Jan 2027");
	assert.equal(listingDateLabel(event, "2026-12-22"), "From 15 Jan");
	assert.deepEqual(dateStub(event, "2026-12-22"), { label: "From", main: "15 Jan" });
	assert.deepEqual(dateStub(event, "2027-02-01"), { label: "Since", main: "15 Jan" });
	assert.equal(endingSoonLabel(event, "2027-02-01"), "");
	assert.equal(savedGroup(event, "2026-12-22"), "Upcoming");
	assert.equal(eventDateRange(["15 Jan 2027", "not a date"]), null);
	assert.equal(eventDateRange([null, null]), null);
});
