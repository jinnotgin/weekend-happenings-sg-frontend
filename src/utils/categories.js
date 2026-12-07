// Visual identity per category: a hue for tinted chips and an emoji for quick scanning.
const KNOWN = {
	"Music & Nightlife": { hue: 300, emoji: "🎶" },
	"Arts & Culture": { hue: 20, emoji: "🎨" },
	"Family & Kids": { hue: 85, emoji: "🧸" },
	"Festive Celebrations": { hue: 150, emoji: "🎄" },
	Outdoor: { hue: 135, emoji: "🌿" },
	"Shopping & Markets": { hue: 55, emoji: "🛍️" },
	"Exhibitions & Fairs": { hue: 250, emoji: "🖼️" },
	"Theatre & Performance": { hue: 345, emoji: "🎭" },
	"Food & Drink": { hue: 40, emoji: "🍜" },
	"Sports & Fitness": { hue: 200, emoji: "🏃" },
	"Workshops & Talks": { hue: 275, emoji: "💡" },
};

function hashHue(name) {
	let hash = 0;
	for (const char of String(name)) hash = (hash * 31 + char.codePointAt(0)) % 360;
	return hash;
}

export function categoryMeta(name) {
	return KNOWN[name] || { hue: hashHue(name), emoji: "✨" };
}

/** Inline style for a tinted category tag. */
export function categoryTagStyle(name) {
	const { hue } = categoryMeta(name);
	return {
		backgroundColor: `oklch(0.95 0.04 ${hue})`,
		color: `oklch(0.42 0.1 ${hue})`,
	};
}

/** Inline style for an image placeholder when an event has no usable photo. */
export function categoryArtStyle(name) {
	const { hue } = categoryMeta(name);
	return {
		backgroundColor: `oklch(0.9 0.06 ${hue})`,
		backgroundImage: `radial-gradient(circle at 78% 22%, oklch(0.95 0.05 ${(hue + 40) % 360}) 0, transparent 55%), radial-gradient(circle at 15% 90%, oklch(0.82 0.09 ${hue}) 0, transparent 60%)`,
	};
}
