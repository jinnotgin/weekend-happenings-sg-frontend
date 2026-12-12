<script setup>
import { reactive } from "vue";
import VueFeather from "vue-feather";
import { categoryArtStyle, categoryMeta } from "@/utils/categories.js";
import { dateStub } from "@/utils/discovery.js";

defineProps({
	picks: { type: Array, default: () => [] },
});

const broken = reactive({});

const key = (event, i) => event.id || `${event.title}-${i}`;

// Back-left, back-right, then the front card in the middle.
const SLOTS = [
	// hx: how far each card shifts when the pointer enters the stack. The fan opens leftwards only,
	// into the open space beside the headline, so the right card never moves towards the page edge.
	{ left: "0rem", top: "1.25rem", rotate: "-7deg", hx: "-4.25rem", z: 1 },
	{ left: "15.5rem", top: "0.75rem", rotate: "6deg", hx: "0rem", z: 1 },
	{ left: "7.75rem", top: "2rem", rotate: "-1.5deg", hx: "-1.75rem", z: 2 },
];
const order = (picks) => {
	// Show the strongest pick at the front.
	const [first, second, third] = picks;
	return [second, third, first].filter(Boolean);
};
const slotFor = (count, i) => (count === 1 ? SLOTS[2] : count === 2 ? [SLOTS[0], SLOTS[1]][i] : SLOTS[i]);
const stubText = (event) => {
	const stub = dateStub(event);
	return stub ? [stub.label, stub.main, stub.sub].filter(Boolean).join(" ") : "";
};
</script>

<template>
	<ul class="stack relative h-62 w-106" aria-label="Top picks">
		<li
			v-for="(event, i) in order(picks)"
			:key="key(event, i)"
			class="postcard absolute w-44"
			:style="{
				left: slotFor(order(picks).length, i).left,
				top: slotFor(order(picks).length, i).top,
				zIndex: slotFor(order(picks).length, i).z,
				'--z': slotFor(order(picks).length, i).z,
				'--r': slotFor(order(picks).length, i).rotate,
				'--hx': slotFor(order(picks).length, i).hx,
				animationDelay: `${i * 90}ms`,
			}"
		>
			<component
				:is="event.link ? 'a' : 'div'"
				:href="event.link || undefined"
				:target="event.link ? '_blank' : undefined"
				:rel="event.link ? 'noopener' : undefined"
				class="block rounded-2xl bg-cream p-2 pb-0 text-ink shadow-[0_18px_40px_-12px_rgb(0_0_0/0.55)]"
			>
				<div class="aspect-[4/3.4] overflow-hidden rounded-xl bg-sunken">
					<img
						v-if="!broken[key(event, i)]"
						:src="event.thumbnail"
						:srcset="event.images?.[0]?.small ? event.images[0].small + ' 480w, ' + event.thumbnail + ' 960w' : undefined"
						sizes="160px"
						alt=""
						class="h-full w-full object-cover"
						loading="lazy"
						@error="broken[key(event, i)] = true"
					/>
					<div
						v-else
						class="flex h-full w-full items-center justify-center"
						:style="categoryArtStyle(event.category?.[0])"
						aria-hidden="true"
					><VueFeather :type="categoryMeta(event.category?.[0]).icon" class="h-10 w-10" stroke-width="1.5" /></div>
				</div>
				<div class="px-1 pb-2.5 pt-2">
					<p class="line-clamp-1 font-display text-[13px] font-bold leading-tight">{{ event.title }}</p>
					<p v-if="stubText(event)" class="mt-0.5 text-[11px] font-semibold text-accent-ink">{{ stubText(event) }}</p>
				</div>
			</component>
		</li>
	</ul>
</template>

<style scoped>
.postcard {
	transform: rotate(var(--r));
	transition: transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1);
	animation: deal 600ms cubic-bezier(0.25, 1, 0.5, 1) backwards;
}
/* Fan the stack apart on approach, then lift whichever card is pointed at. */
/* :has(:focus-visible) rather than :focus-within, so a clicked card doesn't stay fanned after the new tab closes. */
.stack:hover .postcard,
.stack:has(:focus-visible) .postcard {
	transform: translateX(var(--hx)) rotate(var(--r));
}
.stack .postcard:hover,
.stack .postcard:has(:focus-visible) {
	transform: translate(var(--hx), -0.5rem) rotate(0deg) scale(1.04);
	z-index: 5 !important;
}
@keyframes deal {
	from {
		opacity: 0;
		transform: translateY(24px) rotate(0deg);
	}
	to {
		opacity: 1;
		transform: rotate(var(--r));
	}
}
</style>
