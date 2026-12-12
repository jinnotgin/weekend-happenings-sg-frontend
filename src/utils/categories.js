// Visual identity per category: a Feather icon for meaning, and a colour that matches it.
// Colours follow what the icon shows (sun = gold, gift = festive red, coffee = brown) where there's an
// obvious association; the rest are spaced around the wheel so neighbours in the grid stay distinct.
// `l`/`c` tune lightness and chroma where a hue reads muddy at the default (yellow turns olive when dark).
const KNOWN = {
	"Shopping & Markets": { hue: 355, c: 0.14, l: 0.58, icon: "shopping-bag", illustration: "market" },
	"Festive Celebrations": { hue: 27, c: 0.16, icon: "gift", illustration: "lanterns" },
	"Food & Drink": { hue: 55, c: 0.09, l: 0.5, icon: "coffee", illustration: "kopi" },
	Outdoor: { hue: 85, c: 0.15, l: 0.66, icon: "sun", illustration: "sun" },
	"Sports & Fitness": { hue: 150, icon: "activity", illustration: "trainer" },
	"Arts & Culture": { hue: 185, icon: "pen-tool", illustration: "palette" },
	"Family & Kids": { hue: 225, icon: "smile", illustration: "wheel" },
	"Exhibitions & Fairs": { hue: 255, icon: "image", illustration: "gallery" },
	"Workshops & Talks": { hue: 278, icon: "book-open", illustration: "notebook" },
	"Music & Nightlife": { hue: 302, icon: "music", illustration: "gig" },
	"Theatre & Performance": { hue: 328, icon: "film", illustration: "masks" },
};

function hashHue(name) {
	let hash = 0;
	for (const char of String(name)) hash = (hash * 31 + char.codePointAt(0)) % 360;
	return hash;
}

export function categoryMeta(name) {
	return KNOWN[name] || { hue: hashHue(name), icon: "tag" };
}

export const headerArtNames = [...Object.values(KNOWN).map(({ illustration }) => illustration), "shophouses", "doodle"];

export function nextHeaderArt(previous, leaving) {
	const choices = headerArtNames.filter((name) => name !== previous && name !== leaving);
	return choices[Math.floor(Math.random() * choices.length)];
}

// Categories are appended on selection, so removing one restores the previous artwork.
export function headerIllustration(categories, generalArt) {
	return categoryMeta(categories.at(-1)).illustration ?? generalArt;
}

/** Colour for a category's icon: the only place the category hue shows in lists. */
export function categoryIconStyle(name) {
	const { hue, l = 0.55, c = 0.13 } = categoryMeta(name);
	return { color: `oklch(${l} ${c} ${hue})` };
}

/** Soft square behind a category icon (filter tiles). */
export function categoryBadgeStyle(name) {
	const { hue, l = 0.52, c = 0.13 } = categoryMeta(name);
	return { backgroundColor: `oklch(0.955 ${Math.min(0.045, c / 3)} ${hue})`, color: `oklch(${l - 0.03} ${c} ${hue})` };
}

/** Inline style for an image placeholder when an event has no usable photo. */
export function categoryArtStyle(name) {
	const { hue } = categoryMeta(name);
	return {
		color: `oklch(0.45 0.1 ${hue} / 0.55)`,
		backgroundColor: `oklch(0.9 0.05 ${hue})`,
		backgroundImage: `radial-gradient(circle at 78% 22%, oklch(0.95 0.04 ${(hue + 40) % 360}) 0, transparent 55%), radial-gradient(circle at 15% 90%, oklch(0.83 0.07 ${hue}) 0, transparent 60%)`,
	};
}
