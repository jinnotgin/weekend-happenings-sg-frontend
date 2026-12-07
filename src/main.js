import "./assets/index.css";

import { createApp } from "vue";
import { createPinia } from "pinia";

import App from "./App.vue";
import router from "./router";

import FloatingVue from "floating-vue";
import "floating-vue/dist/style.css";

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(FloatingVue);
FloatingVue.options.themes.tooltip.delay.hide = 200;

app.mount("#app");

// Let the splash intro (index.html) finish before fading it out; skip the wait for reduced motion.
const splash = document.getElementById("splash");
if (splash && document.documentElement.classList.contains("no-splash")) {
	splash.remove();
} else if (splash) {
	const introMs = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1400;
	setTimeout(() => {
		splash.classList.add("is-done");
		setTimeout(() => splash.remove(), 400);
	}, Math.max(0, introMs - performance.now()));
}
