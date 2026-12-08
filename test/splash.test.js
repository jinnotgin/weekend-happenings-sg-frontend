import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const indexHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
const indexCss = fs.readFileSync(path.join(rootDir, "src/assets/index.css"), "utf8");

function extractInlineSplashScripts(html) {
	const scripts = [];
	const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
	for (const match of html.matchAll(scriptPattern)) {
		const attrs = match[1] || "";
		const code = (match[2] || "").trim();
		if (!/\bsrc\s*=/.test(attrs) && code) {
			scripts.push({ attrs, code });
		}
	}
	const gateScript = scripts.find((s) => s.code.includes("splashSeen"));
	const readyScript = scripts.find((s) => s.code.includes("__splashReady"));
	assert.ok(gateScript, "index.html should contain the inline splashSeen gate script");
	assert.ok(readyScript, "index.html should contain the inline __splashReady script");
	return { gateScript, readyScript };
}

function createEventTarget() {
	const listeners = new Map();
	return {
		addEventListener(type, fn) {
			if (!listeners.has(type)) listeners.set(type, new Set());
			listeners.get(type).add(fn);
		},
		removeEventListener(type, fn) {
			listeners.get(type)?.delete(fn);
		},
		dispatch(type, event = {}) {
			for (const fn of [...(listeners.get(type) || [])]) {
				fn(event);
			}
		},
		listenerCount(type) {
			return listeners.get(type)?.size || 0;
		},
	};
}

function createSplashHarness({
	splashSeen = false,
	visibilityState = "visible",
	reducedMotion = false,
} = {}) {
	const { gateScript, readyScript } = extractInlineSplashScripts(indexHtml);

	const classes = new Set();
	const classList = {
		add: (name) => classes.add(name),
		remove: (name) => classes.delete(name),
		contains: (name) => classes.has(name),
	};

	const store = new Map();
	if (splashSeen) store.set("splashSeen", "1");

	const docTarget = createEventTarget();
	const wordTarget = createEventTarget();
	const splashEl = {
		querySelector: (selector) => (selector === ".word" ? wordTarget : null),
	};

	let now = 0;
	let nextTimerId = 1;
	const timers = new Map();
	const rafQueue = [];

	function fakeSetTimeout(fn, delay = 0) {
		const id = nextTimerId++;
		timers.set(id, { id, fireAt: now + Math.max(0, Number(delay) || 0), fn });
		return id;
	}

	function fakeClearTimeout(id) {
		timers.delete(id);
	}

	function advanceTimersBy(ms) {
		const target = now + ms;
		while (true) {
			let earliest = null;
			for (const timer of timers.values()) {
				if (timer.fireAt <= target && (!earliest || timer.fireAt < earliest.fireAt)) {
					earliest = timer;
				}
			}
			if (!earliest) break;
			timers.delete(earliest.id);
			now = earliest.fireAt;
			earliest.fn();
		}
		now = target;
	}

	function flushAnimationFrames() {
		const pending = rafQueue.splice(0);
		for (const cb of pending) cb(now);
	}

	const documentObj = {
		documentElement: { classList },
		visibilityState,
		getElementById: (id) => (id === "splash" ? splashEl : null),
		addEventListener: docTarget.addEventListener,
		removeEventListener: docTarget.removeEventListener,
	};

	const context = {
		Promise,
		document: documentObj,
		sessionStorage: {
			getItem: (key) => (store.has(key) ? store.get(key) : null),
			setItem: (key, value) => store.set(key, String(value)),
		},
		matchMedia: (query) => ({
			matches: query === "(prefers-reduced-motion: reduce)" ? reducedMotion : false,
		}),
		setTimeout: fakeSetTimeout,
		clearTimeout: fakeClearTimeout,
		requestAnimationFrame: (cb) => {
			rafQueue.push(cb);
			return rafQueue.length;
		},
	};
	context.window = context;
	vm.createContext(context);

	vm.runInContext(gateScript.code, context);
	vm.runInContext(readyScript.code, context);

	let resolved = false;
	Promise.resolve(context.__splashReady).then(() => {
		resolved = true;
	});

	async function isResolved() {
		await Promise.resolve();
		await Promise.resolve();
		return resolved;
	}

	function setVisibility(nextState) {
		documentObj.visibilityState = nextState;
		docTarget.dispatch("visibilitychange");
	}

	return {
		classList,
		store,
		wordTarget,
		docTarget,
		advanceTimersBy,
		flushAnimationFrames,
		isResolved,
		setVisibility,
		activeTimersCount: () => timers.size,
		pendingRafCount: () => rafQueue.length,
	};
}

test("index.css omits render-blocking Google Fonts @import while index.html keeps non-blocking link and noscript fallback", () => {
	assert.equal(
		/@import[^;]*fonts\.googleapis\.com/i.test(indexCss),
		false,
		"src/assets/index.css must not import fonts.googleapis.com"
	);
	assert.match(
		indexHtml,
		/<link[^>]+fonts\.googleapis\.com[^>]+media="print"[^>]+onload="this\.media='all'"/i
	);
	assert.match(
		indexHtml,
		/<noscript>\s*<link[^>]+fonts\.googleapis\.com[^>]*>\s*<\/noscript>/i
	);
});

test("foreground normal visit waits for splash-rise animationend plus 300ms hold and clears fallback timer", async () => {
	const h = createSplashHarness();
	assert.equal(h.classList.contains("no-splash"), false);
	assert.equal(h.classList.contains("splash-paused"), false);
	assert.equal(h.store.get("splashSeen"), "1");
	assert.equal(h.pendingRafCount(), 1);
	assert.equal(await h.isResolved(), false);

	h.flushAnimationFrames();
	assert.equal(h.activeTimersCount(), 1);

	// Non-wordmark animations (stamp/draw/pop) must be ignored.
	h.wordTarget.dispatch("animationend", { animationName: "splash-stamp" });
	h.advanceTimersBy(1000);
	assert.equal(await h.isResolved(), false);

	// Wordmark finishes rising -> starts 300ms hold and clears fallback timer.
	h.wordTarget.dispatch("animationend", { animationName: "splash-rise" });
	h.advanceTimersBy(299);
	assert.equal(await h.isResolved(), false);

	h.advanceTimersBy(1);
	assert.equal(await h.isResolved(), true);
	assert.equal(h.activeTimersCount(), 0);
});

test("repeat visit in same session adds .no-splash and resolves immediately", async () => {
	const h = createSplashHarness({ splashSeen: true });
	assert.equal(h.classList.contains("no-splash"), true);
	assert.equal(h.classList.contains("splash-paused"), false);
	assert.equal(h.activeTimersCount(), 0);
	assert.equal(await h.isResolved(), true);
});

test("prefers-reduced-motion clears .splash-paused and resolves immediately", async () => {
	const h = createSplashHarness({ visibilityState: "hidden", reducedMotion: true });
	assert.equal(h.classList.contains("splash-paused"), false);
	assert.equal(h.activeTimersCount(), 0);
	assert.equal(await h.isResolved(), true);
});

test("hidden tab pauses splash without starting fallback timer until visible, then waits for splash-rise + 300ms hold", async () => {
	const h = createSplashHarness({ visibilityState: "hidden" });
	assert.equal(h.classList.contains("splash-paused"), true);
	assert.equal(h.pendingRafCount(), 0);
	assert.equal(h.activeTimersCount(), 0);

	// Advancing time while hidden must not schedule or fire any fallback dismissal.
	h.advanceTimersBy(5000);
	assert.equal(await h.isResolved(), false);
	assert.equal(h.classList.contains("splash-paused"), true);

	// Tab becomes visible: unpauses animations and schedules rAF fallback.
	h.setVisibility("visible");
	assert.equal(h.classList.contains("splash-paused"), false);
	assert.equal(h.pendingRafCount(), 1);
	h.flushAnimationFrames();
	assert.equal(h.activeTimersCount(), 1);

	h.wordTarget.dispatch("animationend", { animationName: "splash-rise" });
	h.advanceTimersBy(299);
	assert.equal(await h.isResolved(), false);

	h.advanceTimersBy(1);
	assert.equal(await h.isResolved(), true);
	assert.equal(h.activeTimersCount(), 0);
});

test("fallback safety timer resolves __splashReady at 2200ms after first visible frame if animationend never fires", async () => {
	const h = createSplashHarness();
	assert.equal(h.pendingRafCount(), 1);
	h.flushAnimationFrames();
	assert.equal(h.activeTimersCount(), 1);

	h.advanceTimersBy(2199);
	assert.equal(await h.isResolved(), false);

	h.advanceTimersBy(1);
	assert.equal(await h.isResolved(), true);
	assert.equal(h.activeTimersCount(), 0);
});
