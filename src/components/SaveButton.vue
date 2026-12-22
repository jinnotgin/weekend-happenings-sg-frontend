<script setup>
import { computed } from "vue";
import VueFeather from "vue-feather";
import posthog from "posthog-js";
import { useSavedEventsStore } from "@/stores/savedEvents.js";
import { savedGroup } from "@/utils/discovery.js";

const props = defineProps({ compact: Boolean, event: { type: Object, required: true } });
const savedEvents = useSavedEventsStore();
const isSaved = computed(() => savedEvents.isSaved(props.event.id));
const canSave = computed(() =>
	typeof props.event.id === "string" && Boolean(props.event.id.trim()) &&
	savedGroup(props.event, savedEvents.today) !== null
);
const label = computed(() => canSave.value ? (isSaved.value ? "Saved" : "Save") : "Save unavailable");
const handleClick = (event) => {
	event.stopPropagation();
	event.preventDefault();
	if (!canSave.value) return;
	const wasSaved = isSaved.value;
	savedEvents.toggle(props.event);
	if (isSaved.value === wasSaved) return;
	posthog.capture(wasSaved ? "event_unsaved" : "event_saved", {
		event_id: props.event.id,
		categories: props.event.category,
		saved_count: savedEvents.count,
		compact: props.compact,
	});
};
</script>

<template>
	<!-- ::after halo extends the 40px button to a 48px touch target -->
	<button
		type="button"
		class="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-card ring-1 transition-[scale,background-color,color] duration-200 ease-out-quart after:absolute after:-inset-1 after:rounded-full after:content-[''] hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
		:class="compact
			? (isSaved ? 'bg-[#ffe17a] text-ink ring-transparent' : 'bg-transparent text-ink-2 shadow-none ring-transparent hover:bg-surface')
			: isSaved
			? 'bg-accent text-surface ring-accent'
			: 'bg-surface/95 text-ink ring-ink/10 hover:text-accent-ink'"
		:disabled="!canSave"
		:aria-pressed="isSaved ? 'true' : 'false'"
		:aria-label="label"
		:aria-description="event.title"
		:title="label"
		@click="handleClick"
	>
		<vue-feather type="star" class="h-[18px] w-[18px]" stroke-width="2.25" :fill="isSaved ? 'currentColor' : 'none'" aria-hidden="true" />
	</button>
</template>
