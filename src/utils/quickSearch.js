/**
 * Scroll target while the quick-search bar is open and filters/search change.
 * Jumps up to the top of `#main` (right below the header + quick bar) when the
 * user is scrolled past it, and returns `null` when already at or above it.
 */
export function computeQuickFilterScrollTop({ scrollY, mainTop, headerHeight, quickBarHeight }) {
	const targetY = Math.max(0, Math.round(scrollY + mainTop - (headerHeight + quickBarHeight)));
	return scrollY > targetY ? targetY : null;
}

/**
 * Scroll alignment when closing or submitting the quick-search bar.
 * Cancelling without edits (`!dirty`) or already reading deeper results keeps
 * the user's scroll offset; short lists snap cleanly back to the top.
 */
export function computeQuickCloseScrollTop({
	dirty,
	scrollY,
	mainTop,
	headerHeight,
	scrollHeight,
	innerHeight,
}) {
	if (!dirty) return null;
	const alignedTop = Math.max(0, Math.round(scrollY + mainTop - headerHeight));
	if (scrollY > alignedTop + 24) return null;
	const maxScroll = Math.max(0, scrollHeight - innerHeight);
	return maxScroll >= alignedTop ? alignedTop : 0;
}

/**
 * Whether a manual upward scroll should dismiss the docked quick-search bar
 * once the hero filter bar scrolls back into view below the sticky header.
 */
export function shouldAutoCloseQuickSearchOnScroll({
	quickSearchOpen,
	isManualUpwardScroll,
	isInputFocused,
	hasOpenOverlay,
	filterBarTop,
	headerHeight,
	quickBarHeight = 0,
}) {
	if (!quickSearchOpen || !isManualUpwardScroll || hasOpenOverlay) {
		return false;
	}
	if (!isInputFocused) {
		return filterBarTop >= headerHeight;
	}
	return quickBarHeight > 0 && filterBarTop >= headerHeight + quickBarHeight;
}
