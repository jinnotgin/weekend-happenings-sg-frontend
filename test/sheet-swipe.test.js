import assert from "node:assert/strict";
import { test } from "node:test";
import { createSheetSwipe } from "../src/utils/sheetSwipe.js";

function setup(t, { desktop = false, scrollTop = 0, header = false } = {}) {
	t.mock.timers.enable({ apis: ["setTimeout"] });
	globalThis.window = { matchMedia: (query) => ({ matches: desktop && query.includes("min-width") }) };
	t.after(() => { delete globalThis.window; });
	const styles = new Map();
	const sheet = {
		offsetHeight: 600, scrollTop, open: true,
		classList: { add() {}, remove() {} },
		style: {
			setProperty: (key, value) => styles.set(key, value),
			removeProperty: (key) => styles.delete(key),
		},
		close() { this.open = false; },
	};
	const swipe = createSheetSwipe();
	function touch(timeStamp, clientY, clientX = 0) {
		return {
			currentTarget: sheet, target: { closest: (selector) => header && selector === "[data-sheet-header]" },
			touches: [{ clientX, clientY }], timeStamp, cancelable: true,
			preventDefault() { this.prevented = true; },
		};
	}
	swipe.start(touch(0, 0));
	return {
		sheet, styles, swipe,
		move(y, time, x) {
			const event = touch(time, y, x);
			swipe.move(event);
			return Boolean(event.prevented);
		},
		release(timeStamp) {
			swipe.end({ timeStamp });
			t.mock.timers.tick(250);
			return sheet.open;
		},
	};
}

test("quarter-height header drag dismisses even from scrolled content", (t) => {
	const drag = setup(t, { scrollTop: 250, header: true });
	assert.ok(drag.move(150, 300));
	assert.equal(drag.styles.get("--pull"), "150px");
	assert.ok(drag.styles.get("--shade") < 0.55);
	assert.equal(drag.release(400), false);
});

test("a short downward flick dismisses despite a delayed touchend", (t) => {
	const drag = setup(t);
	drag.move(12, 15);
	drag.move(65, 75);
	assert.equal(drag.release(130), false);
});

test("holding a short pull snaps back and restores the backdrop", (t) => {
	const drag = setup(t);
	drag.move(70, 45);
	assert.equal(drag.release(300), true);
	assert.equal(drag.styles.size, 0);
});

test("cancelled touches restore the sheet without dismissing", (t) => {
	const drag = setup(t);
	drag.move(200, 100);
	drag.swipe.cancel();
	assert.equal(drag.styles.size, 0);
	assert.equal(drag.release(120), true);
});

for (const [label, options, y, x] of [
	["desktop", { desktop: true }, 170, 0],
	["scrolled content", { scrollTop: 50 }, 170, 0],
	["upward scroll", {}, -20, 0],
	["horizontal movement", {}, 10, 50],
]) {
	test(`${label} stays with the browser for the entire gesture`, (t) => {
		const drag = setup(t, options);
		assert.equal(drag.move(y, 50, x), false);
		assert.equal(drag.move(250, 100), false);
		assert.equal(drag.release(110), true);
	});
}
