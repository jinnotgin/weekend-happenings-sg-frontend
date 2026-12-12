// A gesture belongs either to native scrolling or to the sheet for its entire lifetime.
export function createSheetSwipe() {
	let gesture = null;
	let closing = null;

	function reset() {
		gesture = null;
		clearTimeout(closing);
		closing = null;
	}

	function start(event) {
		if (closing !== null) return;
		if (event.touches.length !== 1) return cancel();
		const sheet = event.currentTarget;
		if (window.matchMedia("(min-width: 48rem)").matches || event.target.closest("button:not([data-sheet-photo]), input, select, textarea")) return;
		if (sheet.scrollTop > 0 && !event.target.closest("[data-sheet-header]")) return;
		const { clientX: x, clientY: y } = event.touches[0];
		gesture = { sheet, x, y, height: sheet.offsetHeight, distance: 0, dragging: false, samples: [[event.timeStamp, 0]] };
	}

	function move(event) {
		if (!gesture) return;
		if (!event.cancelable || event.touches.length !== 1) return cancel();
		const { sheet, x, y, height, samples } = gesture;
		const touch = event.touches[0];
		const dy = touch.clientY - y;
		if (!gesture.dragging) {
			if (dy <= 0 || Math.abs(touch.clientX - x) >= dy) return cancel();
			gesture.dragging = true;
			sheet.classList.add("dragging");
		}
		event.preventDefault();
		const distance = Math.max(0, dy);
		gesture.distance = distance;
		samples.push([event.timeStamp, distance]);
		while (samples.length > 1 && samples[0][0] < event.timeStamp - 100) samples.shift();
		sheet.style.setProperty("--pull", distance + "px");
		sheet.style.setProperty("--shade", 0.55 * Math.max(0, 1 - distance / height));
	}

	function cancel() {
		if (gesture?.dragging) restore(gesture.sheet);
		gesture = null;
	}

	function restore(sheet) {
		sheet.classList.remove("dragging");
		sheet.style.removeProperty("--pull");
		sheet.style.removeProperty("--shade");
	}

	function end(event) {
		if (!gesture?.dragging) return cancel();
		const { sheet, height, distance, samples } = gesture;
		const [time, position] = samples[0];
		// Measure motion between samples. Touchend can arrive a frame or two late.
		const lastMove = samples.at(-1)[0];
		const elapsed = lastMove - time;
		const flick = distance >= 36 && event.timeStamp - lastMove <= 80 &&
			elapsed > 0 && (distance - position) / elapsed >= 0.65;
		if (distance < height * 0.25 && !flick) return cancel();

		gesture = null;
		sheet.classList.remove("dragging");
		sheet.style.setProperty("--pull", "100%");
		sheet.style.setProperty("--shade", 0);
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		closing = setTimeout(() => sheet.close(), reduced ? 0 : 200);
	}

	function close(event) {
		reset();
		restore(event.currentTarget);
	}

	return { start, move, end, cancel, close, reset };
}
