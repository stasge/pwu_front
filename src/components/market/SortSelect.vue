<!-- Сортування на телефоні, де заголовків таблиці не видно: той самий стан, що й у SortHead. -->
<script setup lang="ts" generic="K extends string">
import { computed } from 'vue';
import type { SortColumn, SortDir } from '@/composables/useTableSort';

const props = withDefaults(defineProps<{
    columns: readonly SortColumn<K>[]
    sortKey: K
    dir: SortDir
    /** false — показувати й на десктопі (там, де немає заголовків таблиці) */
    mobileOnly?: boolean
}>(), { mobileOnly: true })
const emit = defineEmits<{ (e: 'set', key: K, dir: SortDir): void }>()

const value = computed({
    get: () => `${props.sortKey}:${props.dir}`,
    set: (v: string) => {
        const [k, d] = v.split(':')
        emit('set', k as K, d as SortDir)
    },
})
</script>
<template>
    <select v-model="value" class="m-select" :class="{ 'm-mobile-only': mobileOnly }" aria-label="Сортування">
        <template v-for="col of columns" :key="col.key">
            <option :value="`${col.key}:${col.first ?? 'desc'}`">{{ col.label }} {{ (col.first ?? 'desc') === 'asc' ? '↑' : '↓' }}</option>
            <option :value="`${col.key}:${(col.first ?? 'desc') === 'asc' ? 'desc' : 'asc'}`">{{ col.label }} {{ (col.first ?? 'desc') === 'asc' ? '↓' : '↑' }}</option>
        </template>
    </select>
</template>
