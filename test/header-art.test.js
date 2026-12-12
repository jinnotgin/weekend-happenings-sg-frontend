import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { headerArtNames, headerIllustration, nextHeaderArt } from "../src/utils/categories.js";

test("each category has a distinct drawing and every drawing has an SVG", () => {
	assert.equal(headerArtNames.length, 13);
	assert.equal(new Set(headerArtNames).size, headerArtNames.length);
	for (const name of headerArtNames) {
		assert.ok(existsSync(new URL(`../src/assets/weekend-${name}.svg`, import.meta.url)), name);
	}
});

test("All Categories rotates without immediate repeats and unknown categories use the general artwork", () => {
	for (const previous of headerArtNames) {
		const next = nextHeaderArt(previous, "gig");
		assert.notEqual(next, "gig");
		assert.ok(headerArtNames.includes(next));
		assert.notEqual(next, previous);
		assert.equal(headerIllustration([], next), next);
		assert.equal(headerIllustration(["New category"], next), next);
	}
});

test("the latest selected category sets the illustration until removed", () => {
	const selected = ["Outdoor", "Music & Nightlife"];
	assert.equal(headerIllustration(selected), "gig");
	selected.pop();
	assert.equal(headerIllustration(selected), "sun");
	selected.push("Food & Drink");
	assert.equal(headerIllustration(selected), "kopi");
	selected.push("Arts & Culture");
	assert.equal(headerIllustration(selected), "palette");
});
