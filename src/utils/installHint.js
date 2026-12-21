export const INSTALL_HINT_STORAGE_KEY = "nowinsg:install-hint-dismissed";

/**
 * Decides which "add to home screen" guidance fits this browser. Phones and tablets only:
 * desktop browsers never get the hint, even when they offer an install prompt.
 * Returns "prompt" (Android browser fired beforeinstallprompt), "ios" (Safari, share sheet),
 * "ios-menu" (iOS 26+ Safari, share sits behind the ••• button) or null.
 */
export function installHintPlatform({ userAgent = "", standalone = false, maxTouchPoints = 0, hasPrompt = false } = {}) {
	if (standalone) return null;
	if (hasPrompt) return isAndroid(userAgent) ? "prompt" : null;

	// iPadOS reports a Mac user agent, so fall back to touch support.
	const isIOS = /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
	if (!isIOS) return null;
	// Other iOS browsers bury the option in different places; only guide Safari.
	if (!/Safari/.test(userAgent) || /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(userAgent)) return null;

	const version = Number.parseInt(userAgent.match(/Version\/(\d+)\./)?.[1], 10);
	return version >= 26 ? "ios-menu" : "ios";
}

export function isAndroid(userAgent = "") {
	return /Android/i.test(userAgent);
}

/** True once the reader has scrolled about one screen down the feed. */
export function scrolledEnoughToEngage(scrollY, viewportHeight) {
	return viewportHeight > 0 && scrollY >= viewportHeight;
}

export function isStandaloneDisplay(win = globalThis.window) {
	if (!win) return false;
	return win.navigator?.standalone === true || win.matchMedia?.("(display-mode: standalone)").matches === true;
}

export function readInstallHintDismissed(storage) {
	try {
		return storage?.getItem(INSTALL_HINT_STORAGE_KEY) === "1";
	} catch {
		return false;
	}
}

export function rememberInstallHintDismissed(storage) {
	try {
		storage?.setItem(INSTALL_HINT_STORAGE_KEY, "1");
	} catch {
		// Private mode or blocked storage: the hint just reappears next visit.
	}
}
