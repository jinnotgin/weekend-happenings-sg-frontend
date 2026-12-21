import assert from "node:assert/strict";
import { test } from "node:test";
import {
	INSTALL_HINT_STORAGE_KEY,
	installHintPlatform,
	readInstallHintDismissed,
	rememberInstallHintDismissed,
	scrolledEnoughToEngage,
} from "../src/utils/installHint.js";

const iphone = (v) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v}.0 Mobile/15E148 Safari/604.1`;

test("guides iOS Safari via the share sheet, behind ••• from Safari 26", () => {
	assert.equal(installHintPlatform({ userAgent: iphone(18) }), "ios");
	assert.equal(installHintPlatform({ userAgent: iphone(26) }), "ios-menu");
});

test("treats touch Macs as iPad", () => {
	const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
	assert.equal(installHintPlatform({ userAgent: ua, maxTouchPoints: 5 }), "ios");
	assert.equal(installHintPlatform({ userAgent: ua, maxTouchPoints: 0 }), null);
});

test("skips installed apps, other iOS browsers and browsers with no install path", () => {
	assert.equal(installHintPlatform({ userAgent: iphone(18), standalone: true }), null);
	assert.equal(installHintPlatform({ userAgent: iphone(18).replace("Version/18.0", "CriOS/130.0") }), null);
	assert.equal(installHintPlatform({ userAgent: "Mozilla/5.0 (X11; Linux x86_64) Firefox/130.0" }), null);
});

test("offers the native prompt on Android, never on desktop", () => {
	assert.equal(installHintPlatform({ userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/130.0 Mobile Safari/537.36", hasPrompt: true }), "prompt");
	const desktop = [
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
		"Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
	];
	for (const userAgent of desktop) assert.equal(installHintPlatform({ userAgent, hasPrompt: true }), null);
	// Desktop Safari (Mac with no touch) stays out too.
	assert.equal(installHintPlatform({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15" }), null);
});

test("remembers a dismissal and survives blocked storage", () => {
	const store = new Map();
	const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
	assert.equal(readInstallHintDismissed(storage), false);
	rememberInstallHintDismissed(storage);
	assert.equal(store.get(INSTALL_HINT_STORAGE_KEY), "1");
	assert.equal(readInstallHintDismissed(storage), true);

	const blocked = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
	assert.equal(readInstallHintDismissed(blocked), false);
	assert.doesNotThrow(() => rememberInstallHintDismissed(blocked));
});

test("counts about one screen of scrolling as engagement", () => {
	assert.equal(scrolledEnoughToEngage(0, 844), false);
	assert.equal(scrolledEnoughToEngage(600, 844), false);
	assert.equal(scrolledEnoughToEngage(844, 844), true);
	assert.equal(scrolledEnoughToEngage(500, 0), false);
});
