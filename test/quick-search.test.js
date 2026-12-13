import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { createServer } from "vite";
import vue from "@vitejs/plugin-vue";
import { createPinia, setActivePinia } from "pinia";
import { createSSRApp } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { renderToString } from "vue/server-renderer";
import {
	computeQuickCloseScrollTop,
	computeQuickFilterScrollTop,
	shouldAutoCloseQuickSearchOnScroll,
} from "../src/utils/quickSearch.js";

let server;
let App;
let DateFilterMenu;
let CategoryFilterMenu;
let useEventsStore;
let pinia;

before(async () => {
	globalThis.window = {
		localStorage: { getItem: () => null, setItem() {} },
		addEventListener() {},
		removeEventListener() {},
	};
	server = await createServer({
		configFile: false,
		plugins: [vue()],
		resolve: { alias: { "@": new URL("../src", import.meta.url).pathname } },
		server: { middlewareMode: true, hmr: false, ws: false },
		appType: "custom",
		optimizeDeps: { noDiscovery: true },
	});
	({ default: App } = await server.ssrLoadModule("/src/App.vue"));
	({ default: DateFilterMenu } = await server.ssrLoadModule("/src/components/DateFilterMenu.vue"));
	({ default: CategoryFilterMenu } = await server.ssrLoadModule("/src/components/CategoryFilterMenu.vue"));
	({ useEventsStore } = await server.ssrLoadModule("/src/stores/events.js"));
});

after(async () => {
	await server?.close();
	delete globalThis.window;
});

beforeEach(() => {
	pinia = createPinia();
	setActivePinia(pinia);
});

test("computeQuickFilterScrollTop jumps to top of #main below quick bar when scrolled past, without jittering on repeat edits", () => {
	const firstEdit = computeQuickFilterScrollTop({
		scrollY: 3500,
		mainTop: -3080,
		headerHeight: 64,
		quickBarHeight: 60,
	});
	assert.equal(firstEdit, 296);

	const secondEdit = computeQuickFilterScrollTop({
		scrollY: 296,
		mainTop: 124,
		headerHeight: 64,
		quickBarHeight: 60,
	});
	assert.equal(secondEdit, null);

	const alreadyAbove = computeQuickFilterScrollTop({
		scrollY: 100,
		mainTop: 320,
		headerHeight: 56,
		quickBarHeight: 104,
	});
	assert.equal(alreadyAbove, null);

	const clamped = computeQuickFilterScrollTop({
		scrollY: 40,
		mainTop: 60,
		headerHeight: 64,
		quickBarHeight: 60,
	});
	assert.equal(clamped, 0);
});

test("computeQuickCloseScrollTop preserves scroll on cancel, aligns tall lists, snaps short lists to top, and keeps deeper reading offset", () => {
	assert.equal(
		computeQuickCloseScrollTop({
			dirty: false,
			scrollY: 1800,
			mainTop: -1380,
			headerHeight: 64,
			scrollHeight: 3000,
			innerHeight: 800,
		}),
		null
	);

	assert.equal(
		computeQuickCloseScrollTop({
			dirty: true,
			scrollY: 296,
			mainTop: 124,
			headerHeight: 64,
			scrollHeight: 3000,
			innerHeight: 800,
		}),
		356
	);

	assert.equal(
		computeQuickCloseScrollTop({
			dirty: true,
			scrollY: 100,
			mainTop: 320,
			headerHeight: 64,
			scrollHeight: 900,
			innerHeight: 800,
		}),
		0
	);

	assert.equal(
		computeQuickCloseScrollTop({
			dirty: true,
			scrollY: 900,
			mainTop: -480,
			headerHeight: 64,
			scrollHeight: 3000,
			innerHeight: 800,
		}),
		null
	);
});

test("shouldAutoCloseQuickSearchOnScroll handles unfocused and focused manual upward scroll cleanly", () => {
	const base = {
		quickSearchOpen: true,
		isManualUpwardScroll: true,
		isInputFocused: false,
		hasOpenOverlay: false,
		filterBarTop: 64,
		headerHeight: 64,
		quickBarHeight: 60,
	};
	assert.equal(shouldAutoCloseQuickSearchOnScroll(base), true);
	assert.equal(shouldAutoCloseQuickSearchOnScroll({ ...base, quickSearchOpen: false }), false);
	assert.equal(shouldAutoCloseQuickSearchOnScroll({ ...base, isManualUpwardScroll: false }), false);
	assert.equal(shouldAutoCloseQuickSearchOnScroll({ ...base, isInputFocused: true }), false);
	assert.equal(shouldAutoCloseQuickSearchOnScroll({ ...base, isInputFocused: true, filterBarTop: 123 }), false);
	assert.equal(shouldAutoCloseQuickSearchOnScroll({ ...base, isInputFocused: true, filterBarTop: 124 }), true);
	assert.equal(shouldAutoCloseQuickSearchOnScroll({ ...base, hasOpenOverlay: true }), false);
	assert.equal(shouldAutoCloseQuickSearchOnScroll({ ...base, filterBarTop: 63 }), false);
});

async function renderRoute(path) {
	const events = useEventsStore();
	events.categories = ["Music & Nightlife", "Outdoor"];
	events.fetchEventsStatus = "success";
	const app = createSSRApp(App);
	app.use(pinia);
	app.component("VDropdown", {
		template: '<div><slot :shown="false" /><slot name="popper" :hide="() => {}" /></div>',
	});
	app.component("VMenu", {
		template: '<div><slot /><slot name="popper" /></div>',
	});
	const router = createRouter({
		history: createMemoryHistory(),
		routes: [
			{ path: "/", component: { template: "<div>explore</div>" } },
			{ path: "/saved", component: { template: "<div>saved</div>" } },
			{ path: "/about", component: { template: "<div>about</div>" } },
		],
	});
	app.use(router);
	await router.push(path);
	await router.isReady();
	return renderToString(app);
}

test("App SSR mounts quick search inert/hidden by default on Explore with 16px mobile inputs", async () => {
	const homeHtml = await renderRoute("/");
	const quickBarMatch = homeHtml.match(/<div[^>]*id="quick-search-bar"[^>]*>/);
	assert.ok(quickBarMatch, "expected #quick-search-bar to be mounted on /");
	assert.match(quickBarMatch[0], /\binert\b/);
	assert.match(quickBarMatch[0], /aria-hidden="true"/);

	const quickInputMatch = homeHtml.match(/<input[^>]*id="quick-event-search"[^>]*>/);
	assert.ok(quickInputMatch, "expected #quick-event-search to be mounted on /");
	assert.match(quickInputMatch[0], /tabindex="-1"/);
	assert.match(quickInputMatch[0], /enterkeyhint="search"/);
	assert.match(quickInputMatch[0], /\btext-base\b/);

	const heroInputMatch = homeHtml.match(/<input[^>]*id="event-search"[^>]*>/);
	assert.ok(heroInputMatch, "expected #event-search to be mounted on /");
	assert.match(heroInputMatch[0], /enterkeyhint="search"/);
	assert.match(heroInputMatch[0], /\btext-base\b/);

	const savedHtml = await renderRoute("/saved");
	assert.doesNotMatch(savedHtml, /id="quick-search-bar"/);

	const appSource = await readFile(new URL("../src/App.vue", import.meta.url), "utf8");
	assert.match(appSource, /:class="\{\s*'quick-search-main-floor':\s*quickSearchOpen\s*\}"/);
	assert.match(appSource, /v-if="showOverlayHeader && !quickSearchOpen"/);
	assert.match(appSource, /v-if="resultCount === null \|\| resultCount > 0"/);
	assert.match(appSource, />\s*0 results\s*</);
});

test("DateFilterMenu and CategoryFilterMenu render custom date 16px inputs and category states", async () => {
	const dateApp = createSSRApp(DateFilterMenu, {
		activeTimeRange: "custom",
		startDate: "2026-12-06",
		endDate: "2026-12-05",
		timeRangeOptions: {
			thisWeekend: "This weekend",
			custom: "Pick dates",
		},
	});
	const dateHtml = await renderToString(dateApp);
	const dateInputs = dateHtml.match(/<input[^>]*type="date"[^>]*>/g) || [];
	assert.equal(dateInputs.length, 2);
	for (const inputTag of dateInputs) {
		assert.match(inputTag, /\btext-base\b/);
	}
	assert.match(dateHtml, /Choose an end date on or after the start date\./);

	const categoryApp = createSSRApp(CategoryFilterMenu, {
		categoryOptions: ["Music & Nightlife", "Outdoor"],
		activeCategories: ["Music & Nightlife"],
		categoryCounts: new Map([
			["Music & Nightlife", 4],
			["Outdoor", 2],
		]),
		activeTimeRangePhrase: "this weekend",
	});
	const categoryHtml = await renderToString(categoryApp);
	assert.match(categoryHtml, /aria-pressed="true"/);
	assert.match(categoryHtml, /Clear/);
	assert.match(categoryHtml, /Apply filters/);
	assert.match(categoryHtml, />2</);
	assert.match(categoryHtml, /Counts are for this weekend\./);
});

test("AreaPicker place search input uses 16px mobile font size and enterkeyhint search", async () => {
	const source = await readFile(new URL("../src/components/AreaPicker.vue", import.meta.url), "utf8");
	const inputMatch = source.match(/<input[\s\S]*?id="map-place-search"[\s\S]*?\/>/);
	assert.ok(inputMatch, "expected #map-place-search in AreaPicker.vue");
	assert.match(inputMatch[0], /enterkeyhint="search"/);
	assert.match(inputMatch[0], /\btext-base\b/);
});

test("Explore shows the same loading message on startup and while applying filters", async () => {
	const { default: HomeView } = await server.ssrLoadModule("/src/views/HomeView.vue");
	const router = createRouter({
		history: createMemoryHistory(),
		routes: [{ path: "/", component: HomeView }],
	});
	await router.push("/");
	const events = useEventsStore(pinia);
	const render = () => renderToString(createSSRApp(HomeView).use(pinia).use(router));
	assert.match(await render(), /Loading events…/);
	events.fetchEventsStatus = "success";
	events.isFilterLoading = true;
	assert.match(await render(), /Loading events…/);
	events.isFilterLoading = false;
	assert.doesNotMatch(await render(), /Loading events…/);
});
