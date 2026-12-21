<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import VueFeather from "vue-feather";
import {
	installHintPlatform,
	isAndroid,
	isStandaloneDisplay,
	readInstallHintDismissed,
	rememberInstallHintDismissed,
	scrolledEnoughToEngage,
} from "@/utils/installHint.js";

// Lifts the card above the floating dock while it's on screen.
defineProps({ raised: { type: Boolean, default: false } });

// Wait for the scroll or tap to settle so the card doesn't land mid-gesture.
const SETTLE_MS = 600;

const visible = ref(false);
const platform = ref(null);
// Only ask once someone has shown interest: browsed a screen's worth, or opened/saved something.
const engaged = ref(false);
let deferredPrompt = null;
let showTimer;

const storage = () => {
	try {
		return window.localStorage;
	} catch {
		return null;
	}
};

// Dev-only preview: ?installHint=ios|ios-menu|prompt forces a variant and ignores dismissal.
let forcedPlatform = null;

function evaluate() {
	if (forcedPlatform) return (platform.value = forcedPlatform);
	platform.value = installHintPlatform({
		userAgent: navigator.userAgent,
		standalone: isStandaloneDisplay(window),
		maxTouchPoints: navigator.maxTouchPoints,
		hasPrompt: Boolean(deferredPrompt),
	});
	return platform.value;
}

function eligible() {
	return Boolean(evaluate()) && (forcedPlatform || !readInstallHintDismissed(storage()));
}

function scheduleShow() {
	clearTimeout(showTimer);
	if (visible.value || !engaged.value || !eligible()) return;
	showTimer = setTimeout(() => {
		// An event sheet is open: wait until it's closed rather than appearing behind it.
		if (document.querySelector("dialog[open]")) return scheduleShow();
		visible.value = true;
	}, SETTLE_MS);
}

function markEngaged() {
	if (!engaged.value) {
		engaged.value = true;
		stopWatchingEngagement();
	}
	scheduleShow();
}

function handleScroll() {
	if (scrolledEnoughToEngage(window.scrollY, window.innerHeight)) markEngaged();
}

// Opening an event or saving one counts as engagement; taps on page chrome don't.
function handleMainClick(event) {
	if (event.target.closest?.("#main button, #main a")) markEngaged();
}

function stopWatchingEngagement() {
	window.removeEventListener("scroll", handleScroll);
	document.removeEventListener("click", handleMainClick, true);
}

function handleBeforeInstallPrompt(event) {
	event.preventDefault();
	deferredPrompt = event;
	scheduleShow();
}

function handleInstalled() {
	rememberInstallHintDismissed(storage());
	visible.value = false;
}

function dismiss() {
	rememberInstallHintDismissed(storage());
	visible.value = false;
}

async function install() {
	if (!deferredPrompt) return;
	const promptEvent = deferredPrompt;
	deferredPrompt = null;
	visible.value = false;
	promptEvent.prompt();
	const { outcome } = await promptEvent.userChoice;
	// A "not now" from the browser dialog counts as a dismissal too.
	if (outcome) rememberInstallHintDismissed(storage());
}

const message = computed(() => {
	if (platform.value === "prompt") return "One tap from your home screen.";
	return null;
});

onMounted(() => {
	if (import.meta.env.DEV) forcedPlatform = new URLSearchParams(location.search).get("installHint");
	window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
	window.addEventListener("appinstalled", handleInstalled);
	// Nothing to offer here (desktop, already installed, dismissed): skip the listeners.
	// Android browsers fire beforeinstallprompt later, so they listen from the start.
	if (eligible() || isAndroid(navigator.userAgent)) {
		window.addEventListener("scroll", handleScroll, { passive: true });
		document.addEventListener("click", handleMainClick, true);
	}
});

onBeforeUnmount(() => {
	clearTimeout(showTimer);
	stopWatchingEngagement();
	window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
	window.removeEventListener("appinstalled", handleInstalled);
});
</script>

<template>
	<transition name="install-hint">
		<aside
			v-if="visible"
			aria-label="Install the app"
			class="install-hint pointer-events-none fixed inset-x-0 bottom-0 z-40 flex px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:justify-start sm:px-5 sm:pb-5"
			:class="{ 'is-raised': raised }"
		>
			<div
				class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-surface py-2.5 pl-2.5 pr-1.5 shadow-pop ring-1 ring-ink/10"
			>
				<img src="/apple-touch-icon.png?v=plum-1" alt="" width="40" height="40" class="h-10 w-10 shrink-0 rounded-[10px]" />
				<div class="min-w-0 flex-1 text-[13px] leading-snug">
					<p class="font-semibold text-ink">Get NowInSG as an app</p>
					<p v-if="message" class="text-ink-3">{{ message }}</p>
					<p v-else class="flex flex-wrap items-center gap-x-1 text-ink-3">
						<span>Tap</span>
						<template v-if="platform === 'ios-menu'">
							<span class="hint-key" role="img" aria-label="More"><VueFeather type="more-horizontal" aria-hidden="true" /></span>
							<span class="text-ink-3/70" aria-hidden="true">›</span>
						</template>
						<span class="hint-key" role="img" aria-label="Share"><VueFeather type="share" aria-hidden="true" /></span>
						<span class="text-ink-3/70" aria-hidden="true">›</span>
						<span class="whitespace-nowrap font-medium text-ink">Add to Home Screen</span>
					</p>
				</div>
				<button
					v-if="platform === 'prompt'"
					type="button"
					class="shrink-0 rounded-full bg-ink px-3.5 py-2 text-[13px] font-semibold text-surface transition-colors hover:bg-night-2"
					@click="install"
				>
					Install
				</button>
				<button
					type="button"
					aria-label="Dismiss"
					class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-sunken hover:text-ink"
					@click="dismiss"
				>
					<VueFeather type="x" class="h-4 w-4" aria-hidden="true" />
				</button>
			</div>
		</aside>
	</transition>
</template>

<style scoped>
.install-hint {
	transition: transform 0.25s cubic-bezier(0.25, 1, 0.5, 1);
}
/* Floating dock is ~52px tall; stack above it with a small gap. */
.install-hint.is-raised {
	transform: translateY(-3.75rem);
}

/* Both keys are icons in identical boxes, so they line up with each other and the text. */
.hint-key {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 1.375rem;
	height: 1.25rem;
	border-radius: 0.3rem;
	background: oklch(var(--sunken));
	color: oklch(var(--ink));
}
.hint-key :deep(svg) {
	width: 0.8125rem;
	height: 0.8125rem;
	stroke-width: 2.25;
}

.install-hint-enter-active,
.install-hint-leave-active {
	transition: opacity 0.25s cubic-bezier(0.25, 1, 0.5, 1), transform 0.3s cubic-bezier(0.25, 1, 0.5, 1);
}
.install-hint-enter-from,
.install-hint-leave-to {
	opacity: 0;
	transform: translateY(16px);
}
</style>
