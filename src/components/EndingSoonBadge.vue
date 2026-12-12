<script setup>
import { computed } from "vue";
import VueFeather from "vue-feather";
import { endingSoonLabel } from "@/utils/discovery.js";

const props = defineProps({ event: { type: Object, required: true } });
const label = computed(() => endingSoonLabel(props.event));
</script>

<template>
	<span v-if="label" class="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold leading-4 text-accent-ink">
		<VueFeather type="clock" class="size-3" aria-hidden="true" />
		{{ label }}
	</span>
</template>
