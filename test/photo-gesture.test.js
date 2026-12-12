import assert from "node:assert/strict";
import test from "node:test";
import { photoAxis } from "../src/utils/photoGesture.js";

test("a little vertical drift does not reject a sideways photo swipe", () => {
	for (const direction of [-1, 1]) {
		assert.equal(photoAxis(4 * direction, 7), null);
		assert.equal(photoAxis(5 * direction, -7), null);
		assert.equal(photoAxis(10 * direction, 12), "horizontal");
		assert.equal(photoAxis(145 * direction, -80), "horizontal");
	}
});

test("vertical pulls and upward scrolling stay available over photos", () => {
	assert.equal(photoAxis(0, 0), null);
	assert.equal(photoAxis(5, 18), "vertical");
	assert.equal(photoAxis(-8, -24), "vertical");
});
