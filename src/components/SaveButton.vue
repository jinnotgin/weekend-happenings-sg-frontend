<script setup>
import { computed } from "vue";
import VueFeather from "vue-feather";
import { useSavedEventsStore } from "@/stores/savedEvents.js";

const props = defineProps({ event: { type: Object, required: true } });
const savedEvents = useSavedEventsStore();
const isSaved = computed(() => savedEvents.isSaved(props.event.id));
const canSave = computed(() => typeof props.event.id === "string" && Boolean(props.event.id.trim()));
const label = computed(() => canSave.value ? (isSaved.value ? "Saved" : "Save") : "Save unavailable");
const handleClick = (event) => {
	event.stopPropagation();
	event.preventDefault();
	if (canSave.value) savedEvents.toggle(props.event);
};
</script>

<template>
	<button type="button"
		class="flex min-h-[44px] min-w-[76px] items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#8ec5ff]/60"
		:class="isSaved
			? 'bg-[#ffe066] text-[#1f1b2c] hover:bg-[#ffe066]/70'
			: 'bg-white text-[#1f1b2c] hover:bg-[#ffe066]/60'
			" :disabled="!canSave" :aria-pressed="isSaved ? 'true' : 'false'" :aria-label="label" :title="label" @click="handleClick">
		<vue-feather type="star" class="h-4 w-4" :fill="isSaved ? 'currentColor' : 'none'" aria-hidden="true" />
		<span>{{ isSaved ? "Saved" : "Save" }}</span>
	</button>
</template>
