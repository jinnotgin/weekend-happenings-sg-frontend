<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { photoAxis } from "../utils/photoGesture.js";

const props = defineProps({
	photos: { type: Array, required: true },
	index: { type: Number, required: true },
});
const emit = defineEmits(["move"]);
const offset = ref(0);
// Warm only the adjacent slides once the detail sheet or fullscreen viewer opens.
const ready = ref(false);
onMounted(() => {
	ready.value = true;
});
const neighbourSide = ref(1);
const settling = ref(false);
let gesture;
let dragged = false;
let step = 0;
let timer;

// Keep the incoming image element mounted when it becomes the current photo.
const slides = computed(() => {
	const count = props.photos.length;
	const sides = [0];
	if (ready.value && count > 1) {
		sides.push(neighbourSide.value);
		if (count > 2) sides.push(-neighbourSide.value);
	}
	return sides.map(side => ({
		side,
		position: count ? (props.index + side + count) % count : 0,
	}));
});

function reset() {
	clearTimeout(timer);
	gesture = null;
	settling.value = false;
	offset.value = 0;
}
watch(() => props.photos, reset);
watch(() => props.index, () => {
	if (settling.value) reset();
});
onBeforeUnmount(reset);

function begin(ev) {
	// Touch events let us claim a horizontal swipe before it reaches the sheet.
	// Keep pointer capture for mouse and pen drags.
	if (ev.pointerType === "touch") return;
	if (ev.touches ? ev.touches.length !== 1 : !ev.isPrimary) {
		reset();
		return;
	}
	dragged = false;
	if ((!ev.touches && ev.button !== 0) || props.photos.length < 2) return;
	// A new swipe can start before the previous animation ends.
	if (settling.value) finish();
	const point = ev.touches ? ev.touches[0] : ev;
	gesture = {
		id: ev.pointerId, x: point.clientX, y: point.clientY, width: ev.currentTarget.clientWidth,
		lastX: point.clientX, lastTime: ev.timeStamp, velocity: 0,
	};
}
function drag(ev) {
	const g = gesture;
	if (!g || g.id !== ev.pointerId) return;
	if (ev.touches && ev.touches.length !== 1) return reset();
	const point = ev.touches ? ev.touches[0] : ev;
	const dx = point.clientX - g.x;
	if (!dragged) {
		const axis = photoAxis(dx, point.clientY - g.y);
		if (!axis) {
			if (ev.touches) ev.stopPropagation();
			return;
		}
		if (axis === "vertical") {
			gesture = null;
			return;
		}
		dragged = true;
		if (!ev.touches) ev.currentTarget.setPointerCapture(g.id);
	}
	if (ev.touches) {
		ev.stopPropagation();
		if (ev.cancelable) ev.preventDefault();
	}
	if (dx) neighbourSide.value = -Math.sign(dx);
	offset.value = Math.max(-g.width, Math.min(g.width, dx));
	const elapsed = ev.timeStamp - g.lastTime;
	if (elapsed >= 16) {
		g.velocity = (point.clientX - g.lastX) / elapsed;
		g.lastTime = ev.timeStamp;
		g.lastX = point.clientX;
	}
}
function finish() {
	if (!settling.value) return;
	reset();
	if (step) emit("move", step);
}
function release(ev) {
	const g = gesture;
	if (!g || g.id !== ev.pointerId) return;
	gesture = null;
	if (!dragged) return;
	const dx = offset.value;
	const flick = ev.timeStamp - g.lastTime < 90 && g.velocity * Math.sign(dx) > 0.5 && Math.abs(dx) > 16;
	const completed = ev.type === "pointerup" || ev.type === "touchend";
	step = completed && (Math.abs(dx) > g.width * 0.22 || flick) ? -Math.sign(dx) : 0;
	settling.value = true;
	if (dx === -step * g.width || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
		finish();
		return;
	}
	offset.value = -step * g.width;
	timer = setTimeout(finish, 280);
}
function suppressDragClick(ev) {
	if (dragged && ev.detail) {
		ev.preventDefault();
		ev.stopPropagation();
	}
}
</script>

<template>
	<span
		class="relative block h-full w-full select-none overflow-hidden"
		style="touch-action: pan-y pinch-zoom"
		@touchstart.passive="begin"
		@touchmove="drag"
		@touchend="release"
		@touchcancel="release"
		@pointerdown="begin"
		@pointermove="drag"
		@pointerup="release"
		@pointercancel="release"
		@lostpointercapture.self="release"
		@pointerleave="!dragged && release($event)"
		@click.capture="suppressDragClick"
		@dragstart.prevent
	>
		<span
			class="absolute inset-0"
			:style="{
				transform: 'translate3d(' + offset + 'px,0,0)',
				transition: settling ? 'transform 220ms ease-out' : 'none',
			}"
			@transitionend.self="finish"
		>
			<span
				v-for="{ side, position } in slides"
				:key="position"
				class="absolute inset-y-0 w-full overflow-hidden"
				:aria-hidden="side !== 0"
				:style="{ left: side * 100 + '%' }"
			>
				<slot :position="position" :active="side === 0" />
			</span>
		</span>
	</span>
</template>
