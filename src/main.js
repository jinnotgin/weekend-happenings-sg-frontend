import "./assets/index.css";

import { createApp } from "vue";
import { createPinia } from "pinia";

import App from "./App.vue";
import router from "./router";

import FloatingVue from "floating-vue";
import "floating-vue/dist/style.css";

import posthog from "posthog-js";

// Leave a missing token unset and the client uninitialized rather than passing an empty or placeholder key.
const posthogToken = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN?.trim();

if (posthogToken) {
	const posthogHost = import.meta.env.VITE_POSTHOG_HOST?.trim();
	posthog.init(posthogToken, {
		...(posthogHost ? { api_host: posthogHost } : {}),
		// api_host is a reverse proxy, so links and the toolbar need the real PostHog app URL.
		ui_host: "https://us.posthog.com",
		defaults: "2026-08-30",
		logs: {
			serviceName: "weekend-happenings-sg-frontend",
			environment: import.meta.env.MODE,
		},
	});
} else if (import.meta.env.DEV) {
	console.error(
		"VITE_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_POSTHOG_PROJECT_TOKEN is configured",
	);
}

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(FloatingVue);
FloatingVue.options.themes.tooltip.delay.hide = 200;

app.config.errorHandler = (err) => {
	// Report uncaught Vue errors to PostHog, and keep them visible in the console.
	posthog.captureException(err);
	console.error(err);
};

app.mount("#app");

// Let the splash intro (index.html) finish playing after first paint before fading it out.
const splash = document.getElementById("splash");
if (splash && document.documentElement.classList.contains("no-splash")) {
	splash.remove();
} else if (splash) {
	Promise.resolve(window.__splashReady).then(() => {
		splash.classList.add("is-done");
		setTimeout(() => splash.remove(), 400);
	});
}
