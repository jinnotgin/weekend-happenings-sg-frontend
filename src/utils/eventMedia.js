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
	const selected = external(event.link);
	const tickets = external(event.links?.tickets) || (event.links?.kind === "tickets" ? selected : null);
	const ticketSelected = event.links?.kind === "tickets" || (tickets && tickets === selected);
	const official = external(event.links?.official);
	const link = ticketSelected ? (official !== tickets && official !== selected ? official : null) : selected;
	const socials = (Array.isArray(event.socials) ? event.socials : [])
		.filter((item) => item?.platform && external(item.url) && external(item.url) !== link && external(item.url) !== tickets)
		.map((item) => ({ ...item, url: external(item.url) }));
	return {
		images,
		link,
		socials,
		thumbnail: asset(event.thumbnail) || images[0]?.cover || images[0]?.large || null,
		links: {
			kind: ticketSelected ? (link ? "official" : null) : event.links?.kind,
			tickets,
		},
	};
}

export function actionLabel(kind) {
	return (
		{
			editorial: "Read article",
			social: "View announcement",
			details: "View event details",
			venue: "Visit venue website",
		}[kind] || "Visit event website"
	);
}
