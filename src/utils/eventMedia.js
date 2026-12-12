function external(value) {
	try {
		const url = new URL(value);
		return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
	} catch {
		return null;
	}
}

export function normalizeMedia(event, base) {
	const asset = (name) =>
		typeof name === "string" && /^[\w-]+\.(?:webp|jpe?g|png|gif|avif)$/i.test(name)
			? base + "/" + name
			: null;
	const images = (Array.isArray(event.images) ? event.images : [])
		.filter((image) => asset(image?.large))
		.slice(0, 5)
		.map((image) => ({
			...image,
			large: asset(image.large),
			small: asset(image.small),
			cover: asset(image.cover),
			source: external(image.source),
		}));
	const link = external(event.link);
	const socials = (Array.isArray(event.socials) ? event.socials : [])
		.filter((item) => item?.platform && external(item.url) && external(item.url) !== link)
		.map((item) => ({ ...item, url: external(item.url) }));
	return {
		images,
		link,
		socials,
		thumbnail: asset(event.thumbnail) || images[0]?.cover || images[0]?.large || null,
		links: {
			kind: event.links?.kind,
			tickets: external(event.links?.tickets),
			venue: external(event.links?.venue),
		},
	};
}

export function actionLabel(kind) {
	return (
		{
			tickets: "Get tickets",
			editorial: "Read event coverage",
			social: "View announcement",
			details: "View event details",
			venue: "Visit venue website",
		}[kind] || "Visit event website"
	);
}
