<script setup>
import { computed, nextTick, ref, watch } from "vue";
import PhotoStrip from "./PhotoStrip.vue";
import VueFeather from "vue-feather";

const props = defineProps({ event: { type: Object, required: true } });
const dialog = ref(null);
const open = ref(false);
const index = ref(0);
const failed = ref(new Set());
const images = computed(() => (props.event.images || []).filter((pic) => !failed.value.has(pic.large)));
const current = computed(() => images.value[index.value]);
const multiple = computed(() => images.value.length > 1);
const availableSteps = computed(() => [-1, 1].filter(step => {
	const target = index.value + step;
	return target >= 0 && target < images.value.length;
}));
function coverAt(position) {
	const pic = images.value[position];
	if (position === 0 && (!pic || pic === props.event.images?.[0]) && !failed.value.has(props.event.thumbnail)) {
		return props.event.thumbnail || pic?.large;
	}
	return pic?.large;
}
function srcsetAt(position) {
	const pic = images.value[position];
	return pic?.small && pic.cover === coverAt(position) && !failed.value.has(pic.small)
		? pic.small + " 480w, " + pic.cover + " 960w"
		: undefined;
}

watch(
	() => [props.event.thumbnail, props.event.images],
	() => {
		index.value = 0;
		failed.value = new Set();
		dialog.value?.close();
	},
);
function broken(ev) {
	const selected = current.value;
	failed.value.add(ev.target.currentSrc || ev.target.src);
	if (!images.value.length) dialog.value?.close();
	const remainingIndex = images.value.indexOf(selected);
	if (remainingIndex >= 0) index.value = remainingIndex;
	else if (index.value >= images.value.length) index.value = 0;
}
function move(step) {
	const count = images.value.length;
	if (count) index.value = (index.value + step + count) % count;
}
async function expand() {
	open.value = true;
	await nextTick();
	dialog.value?.showModal();
}
</script>

<template>
	<div
		class="relative h-full w-full"
		@keydown.left.prevent="move(-1)"
		@keydown.right.prevent="move(1)"
	>
		<component
			v-if="coverAt(index)"
			data-sheet-photo
			:is="current ? 'button' : event.link ? 'a' : 'div'"
			:href="!current ? event.link : undefined"
			:target="!current && event.link ? '_blank' : undefined"
			:aria-label="current ? 'Open photos of ' + event.title : event.title"
			rel="noopener"
			class="block h-full w-full"
			:aria-haspopup="current ? 'dialog' : undefined"
			@click="current && expand()"
		>
			<PhotoStrip :photos="images" :index="index" @move="move" v-slot="{ position, active }">
				<img
					:key="coverAt(position)"
					:src="coverAt(position)"
					:srcset="srcsetAt(position)"
					sizes="(max-width: 640px) 100vw, 480px"
					:alt="images[position]?.alt || ''"
					:fetchpriority="active ? 'auto' : 'low'"
					decoding="async"
					@error="broken"
					class="h-full w-full object-cover"
				/>
			</PhotoStrip>
			<span
				v-if="multiple"
				aria-hidden="true"
				class="pointer-events-none absolute bottom-3 inset-x-0 flex justify-center items-center gap-1.5"
			>
				<span
					v-for="n in images.length"
					:key="n"
					class="rounded-full shadow-[0_1px_3px_rgb(0_0_0/0.38)]"
					:class="n === index + 1 ? 'size-2 bg-white' : 'size-1.5 bg-white/60'"
				/>
			</span>
		</component>
		<slot v-else />
		<template v-if="multiple">
			<button
				v-for="step in availableSteps"
				:key="step"
				type="button"
				:aria-label="step < 0 ? 'Previous photo' : 'Next photo'"
				class="absolute top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/75 md:grid"
				:class="step < 0 ? 'left-3' : 'right-3'"
				@click="move(step)"
			>
				<VueFeather :type="step < 0 ? 'chevron-left' : 'chevron-right'" aria-hidden="true" />
			</button>
		</template>
		<span v-if="multiple" class="sr-only" aria-live="polite">Photo {{ index + 1 }} of {{ images.length }}</span>
	</div>
	<Teleport to="body">
		<dialog
			ref="dialog"
			:aria-label="event.title + ' photos'"
			@close="open = false"
			@keydown.left.prevent="move(-1)"
			@keydown.right.prevent="move(1)"
			class="m-auto h-dvh max-h-none w-screen max-w-none bg-black/95 text-white outline-none backdrop:bg-black"
		>
			<div v-if="open && current" class="flex h-full flex-col gap-3 p-4 sm:p-6">
				<div class="flex items-center justify-between gap-3">
					<h2 tabindex="-1" autofocus class="line-clamp-2 font-display text-lg font-bold outline-none">{{ event.title }}</h2>
					<button
						aria-label="Close photos"
						class="grid size-11 shrink-0 place-items-center rounded-full bg-white/15"
						@click="dialog.close()"
					>
						<VueFeather type="x" aria-hidden="true" />
					</button>
				</div>
				<div class="relative min-h-0 flex-1">
					<PhotoStrip :photos="images" :index="index" @move="move" v-slot="{ position, active }">
						<img
							:src="images[position].large"
							:fetchpriority="active ? 'auto' : 'low'"
							:alt="images[position].alt || event.title"
							class="h-full w-full object-contain"
							@error="broken"
						/>
					</PhotoStrip>
				</div>
				<div class="mx-auto w-full max-w-2xl text-center text-sm">
					<div class="grid grid-cols-[2.75rem_1fr_2.75rem] items-center gap-2">
						<template v-if="multiple">
							<button
								v-for="step in availableSteps"
								:key="step"
								:aria-label="step < 0 ? 'Previous photo' : 'Next photo'"
								class="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/15"
								:class="step < 0 ? 'col-start-1 row-start-1' : 'col-start-3 row-start-1'"
								@click="move(step)"
							>
								<VueFeather :type="step < 0 ? 'chevron-left' : 'chevron-right'" aria-hidden="true" />
							</button>
						</template>
						<p class="col-start-2 row-start-1" aria-live="polite">{{ index + 1 }} / {{ images.length }}</p>
					</div>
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
