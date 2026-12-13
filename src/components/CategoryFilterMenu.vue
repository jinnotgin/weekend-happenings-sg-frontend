<script setup>
import VueFeather from "vue-feather";
import { categoryBadgeStyle, categoryMeta } from "@/utils/categories.js";

defineProps({
	categoryOptions: { type: Array, required: true },
	activeCategories: { type: Array, required: true },
	categoryCounts: { type: Object, required: true },
	activeTimeRangePhrase: { type: String, default: "" },
});

const emit = defineEmits(["toggle", "clear", "apply"]);
</script>

<template>
	<div class="w-[min(calc(100vw-24px),27rem)] rounded-2xl bg-surface p-3 text-ink shadow-pop ring-1 ring-line">
		<div class="mb-2.5 flex items-center justify-between gap-2 px-1">
			<p class="text-sm font-semibold">What are you in the mood for?</p>
			<span v-if="activeTimeRangePhrase" class="sr-only">Counts are for {{ activeTimeRangePhrase }}.</span>
			<button
				v-if="activeCategories.length"
				type="button"
				class="text-xs font-medium text-ink-2 underline underline-offset-4 hover:text-ink"
				@click="emit('clear')"
			>
				Clear
			</button>
		</div>
		<div class="-mx-1 grid max-h-[55vh] grid-cols-2 gap-1.5 overflow-y-auto p-1" role="group" aria-label="Event categories (any match)">
			<button
				v-for="category in categoryOptions"
				:key="category"
				type="button"
				class="flex min-h-[48px] items-center gap-2.5 rounded-xl px-2 text-left ring-1 transition-colors"
				:class="activeCategories.includes(category) ? 'bg-accent-soft text-accent-ink ring-accent/60' : 'ring-line hover:bg-sunken'"
				:aria-pressed="activeCategories.includes(category)"
				@click="emit('toggle', category)"
			>
				<span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" :style="categoryBadgeStyle(category)" aria-hidden="true">
					<VueFeather :type="categoryMeta(category).icon" class="h-4 w-4" />
				</span>
				<span class="min-w-0 flex-1 text-[13px] font-semibold leading-tight">{{ category }}</span>
				<VueFeather v-if="activeCategories.includes(category)" type="check" class="h-4 w-4 shrink-0" aria-hidden="true" />
				<span v-else class="text-[11px] tabular-nums text-ink-3">{{ categoryCounts.get?.(category) || 0 }}</span>
			</button>
		</div>
		<button
			type="button"
			class="mt-2.5 flex h-10 w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-surface hover:bg-night"
			@click="emit('apply')"
		>
			Apply filters
		</button>
	</div>
</template>
