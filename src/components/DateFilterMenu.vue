<script setup>
import VueFeather from "vue-feather";
import { formatRangeLabel, presetDateRange } from "@/utils/discovery.js";

defineProps({
	activeTimeRange: { type: String, required: true },
	startDate: { type: String, default: "" },
	endDate: { type: String, default: "" },
	timeRangeOptions: { type: Object, required: true },
});

const emit = defineEmits(["select-range", "update:startDate", "update:endDate", "close"]);

const rangeHint = (key) =>
	key === "anyTime" || key === "custom" ? "" : formatRangeLabel(presetDateRange(key));
</script>

<template>
	<div class="w-[min(calc(100vw-24px),21rem)] rounded-2xl bg-surface p-1.5 text-ink shadow-pop ring-1 ring-line">
		<button
			v-for="(label, key) in timeRangeOptions"
			v-show="key !== 'custom'"
			:key="key"
			type="button"
			class="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm transition-colors hover:bg-sunken"
			:class="activeTimeRange === key ? 'bg-accent-soft font-semibold text-accent-ink hover:bg-accent-soft' : 'text-ink'"
			@click="emit('select-range', key); emit('close')"
		>
			<span>{{ label }}</span>
			<span class="text-xs font-normal text-ink-3">{{ rangeHint(key) }}</span>
		</button>
		<div class="mt-1 border-t border-line pt-1.5">
			<button
				type="button"
				class="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left text-sm transition-colors hover:bg-sunken"
				:class="activeTimeRange === 'custom' ? 'font-semibold text-accent-ink' : 'text-ink'"
				@click="emit('select-range', 'custom')"
			>
				<VueFeather type="edit-3" class="h-4 w-4" aria-hidden="true" />
				Pick your own dates
			</button>
			<div v-if="activeTimeRange === 'custom'" class="grid grid-cols-2 gap-2 px-2 pb-2 pt-1">
				<label class="grid gap-1 text-xs font-medium text-ink-2">
					From
					<input
						:value="startDate"
						type="date"
						class="h-10 w-full rounded-lg bg-paper px-2 text-base text-ink ring-1 ring-line focus:outline-hidden focus:ring-2 focus:ring-accent sm:text-sm"
						@input="emit('update:startDate', $event.target.value)"
					/>
				</label>
				<label class="grid gap-1 text-xs font-medium text-ink-2">
					To (optional)
					<input
						:value="endDate"
						:min="startDate || undefined"
						type="date"
						class="h-10 w-full rounded-lg bg-paper px-2 text-base text-ink ring-1 ring-line focus:outline-hidden focus:ring-2 focus:ring-accent sm:text-sm"
						@input="emit('update:endDate', $event.target.value)"
					/>
				</label>
				<p v-if="startDate && endDate && endDate < startDate" role="alert" class="col-span-2 text-xs font-medium text-danger">
					Choose an end date on or after the start date.
				</p>
			</div>
		</div>
	</div>
</template>
