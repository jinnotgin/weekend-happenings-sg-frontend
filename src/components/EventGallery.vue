<script setup>
import { computed, nextTick, ref, watch } from "vue";
import VueFeather from "vue-feather";

const props = defineProps({ event: { type: Object, required: true } });
const dialog = ref(null);
const open = ref(false);
const index = ref(0);
const failed = ref(new Set());
const images = computed(() => (props.event.images || []).filter((pic) => !failed.value.has(pic.large)));
const current = computed(() => images.value[index.value]);
const multiple = computed(() => images.value.length > 1);
const cover = computed(() => {
	const path =
		index.value === 0 &&
		(!current.value || current.value === props.event.images?.[0]) &&
		!failed.value.has(props.event.thumbnail)
			? props.event.thumbnail
			: null;
	return path || current.value?.large;
});
const srcset = computed(() => {
	const pic = current.value;
	return pic?.small && pic.cover === cover.value && !failed.value.has(pic.small)
		? pic.small + " 480w, " + pic.cover + " 960w"
		: undefined;
});

watch(
	() => [props.event.thumbnail, props.event.images],
	() => {
		index.value = 0;
		failed.value = new Set();
		dialog.value?.close();
	},
);
function broken(ev) {
	failed.value.add(ev.target.currentSrc || ev.target.src);
	if (!images.value.length) dialog.value?.close();
	if (index.value >= images.value.length) index.value = 0;
}
function move(step) {
	const count = images.value.length;
	if (count) index.value = (index.value + step + count) % count;
}
let start;
let swiped = false;
function cancelSwipe() {
	start = null;
	swiped = false;
}
function begin(ev) {
	start = ev.touches.length === 1 ? ev.touches[0] : null;
	swiped = false;
}
function end(ev) {
	if (!start || !multiple.value) return;
	const dx = ev.changedTouches[0].clientX - start.clientX;
	const dy = ev.changedTouches[0].clientY - start.clientY;
	if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
		move(dx < 0 ? 1 : -1);
		swiped = true;
	}
	start = null;
}
async function expand(ev) {
	if (swiped && ev.detail) {
		swiped = false;
		return;
	}
	open.value = true;
	await nextTick();
	dialog.value?.showModal();
}
</script>

<template>
	<div
		class="group relative h-full w-full"
		@keydown.left.prevent="move(-1)"
		@keydown.right.prevent="move(1)"
		@touchstart.passive="begin"
		@touchend.passive="end" @touchcancel.passive="cancelSwipe"
	>
		<component
			v-if="cover"
			:is="current ? 'button' : event.link ? 'a' : 'div'"
			:href="!current ? event.link : undefined"
			:target="!current && event.link ? '_blank' : undefined"
			:aria-label="current ? 'Open photos of ' + event.title : event.title"
			rel="noopener"
			class="block h-full w-full touch-pan-y"
			:aria-haspopup="current ? 'dialog' : undefined"
			@click="current && expand($event)"
		>
			<img
				:key="cover"
				:src="cover"
				:srcset="srcset"
				sizes="(max-width: 640px) 100vw, 480px"
				:alt="current?.alt || ''"
				loading="lazy"
				decoding="async"
				@error="broken"
				class="h-full w-full object-cover transition-transform duration-700 ease-out-quart hover:scale-[1.04]"
			/>
			<span
				v-if="multiple"
				class="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white"
			>
				<VueFeather type="image" class="size-3.5" aria-hidden="true" />{{ index + 1 }} / {{ images.length }}
			</span>
		</component>
		<slot v-else />
		<template v-if="multiple">
			<button
				v-for="step in [-1, 1]"
				:key="step"
				:aria-label="step < 0 ? 'Previous photo' : 'Next photo'"
				class="absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white transition-opacity pointer-fine:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
				:class="step < 0 ? 'left-2' : 'right-2'"
				@click="move(step)"
			>
				<VueFeather :type="step < 0 ? 'chevron-left' : 'chevron-right'" aria-hidden="true" />
			</button>
		</template>
	</div>
	<Teleport to="body">
		<dialog
			ref="dialog"
			:aria-label="event.title + ' photos'"
			@close="open = false"
			@keydown.left.prevent="move(-1)"
			@keydown.right.prevent="move(1)"
			class="m-auto h-dvh max-h-none w-screen max-w-none bg-black/95 text-white backdrop:bg-black"
		>
			<div v-if="open && current" class="flex h-full flex-col gap-3 p-4 sm:p-6">
				<div class="flex items-center justify-between gap-3">
					<h2 class="line-clamp-2 font-display text-lg font-bold">{{ event.title }}</h2>
					<button
						autofocus
						aria-label="Close photos"
						class="grid size-11 shrink-0 place-items-center rounded-full bg-white/15"
						@click="dialog.close()"
					>
						<VueFeather type="x" aria-hidden="true" />
					</button>
				</div>
				<div class="relative min-h-0 flex-1 touch-pan-y" @touchstart.passive="begin" @touchend.passive="end" @touchcancel.passive="cancelSwipe">
					<img
						:key="current.large"
						:src="current.large"
						:alt="current.alt || event.title"
						class="h-full w-full object-contain"
						@error="broken"
					/>
					<template v-if="multiple">
						<button
							v-for="step in [-1, 1]"
							:key="step"
							:aria-label="step < 0 ? 'Previous photo' : 'Next photo'"
							class="absolute top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-black/65"
							:class="step < 0 ? 'left-0' : 'right-0'"
							@click="move(step)"
						>
							<VueFeather :type="step < 0 ? 'chevron-left' : 'chevron-right'" aria-hidden="true" />
						</button>
					</template>
				</div>
				<div class="mx-auto max-w-2xl text-center text-sm" aria-live="polite">
					<p>{{ index + 1 }} / {{ images.length }} &nbsp; {{ current.alt }}</p>
					<a
						v-if="current.source"
						:href="current.source"
						target="_blank"
						rel="noopener"
						class="inline-block py-2 underline"
						>Image source</a
					>
				</div>
			</div>
		</dialog>
	</Teleport>
</template>
<style scoped>
:global(body:has(dialog[open])) {
	overflow: hidden;
}
</style>
