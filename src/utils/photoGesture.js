// Ignore small changes in direction at touch-down. Favour the carousel on
// diagonals, leaving clearly vertical motion to scrolling or sheet dismissal.
export function photoAxis(dx, dy) {
	const x = Math.abs(dx);
	const y = Math.abs(dy);
	if (x >= 8 && x >= y * 0.75) return "horizontal";
	if (y >= 14) return "vertical";
	return null;
}
