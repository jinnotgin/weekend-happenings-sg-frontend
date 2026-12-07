<script setup>
// The brand mark: an interchange roundel. `motion` animates it for loading states.
//   ride – the interchange dot travels along the line and back (looping)
//   draw – the line draws itself and the dot pops in (looping)
const props = defineProps({
	motion: { type: String, default: "none", validator: (v) => ["none", "ride", "draw"].includes(v) },
});

const LINE = "M7 21 L13 11 L19 21 L25 11";
// SMIL ignores CSS media queries, so check reduced motion here.
const reduceMotion =
	typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const riding = props.motion === "ride" && !reduceMotion;
</script>

<template>
	<svg viewBox="0 0 32 32" class="roundel" :class="`roundel--${motion}`" aria-hidden="true">
		<rect x="1" y="1" width="30" height="30" rx="9" fill="oklch(0.64 0.19 33)" />
		<path class="roundel__line" :d="LINE" />
		<circle v-if="riding" class="roundel__dot" cx="0" cy="0" r="2.6">
			<animateMotion
				dur="1.8s"
				repeatCount="indefinite"
				:path="LINE"
				keyPoints="0;1;0"
				keyTimes="0;0.5;1"
				calcMode="spline"
				keySplines="0.45 0 0.55 1;0.45 0 0.55 1"
			/>
		</circle>
		<circle v-else class="roundel__dot" cx="13" cy="11" r="2.6" />
	</svg>
</template>

<style scoped>
.roundel {
	overflow: visible;
}
.roundel__line {
	fill: none;
	stroke: oklch(0.96 0.025 85);
	stroke-width: 3.2;
	stroke-linecap: round;
	stroke-linejoin: round;
}
.roundel__dot {
	fill: oklch(0.27 0.05 168);
	stroke: oklch(0.96 0.025 85);
	stroke-width: 1.6;
}

.roundel--draw .roundel__line {
	stroke-dasharray: 35;
	animation: roundel-draw 2.2s cubic-bezier(0.65, 0, 0.35, 1) infinite;
}
.roundel--draw .roundel__dot {
	transform-origin: 13px 11px;
	animation: roundel-pop 2.2s cubic-bezier(0.34, 1.56, 0.64, 1) infinite;
}
@keyframes roundel-draw {
	0% { stroke-dashoffset: 35; }
	45%, 80% { stroke-dashoffset: 0; }
	100% { stroke-dashoffset: -35; }
}
@keyframes roundel-pop {
	0%, 18% { transform: scale(0); }
	32%, 80% { transform: scale(1); }
	92%, 100% { transform: scale(0); }
}

@media (prefers-reduced-motion: reduce) {
	.roundel--draw .roundel__line,
	.roundel--draw .roundel__dot {
		animation: none;
	}
}
</style>
