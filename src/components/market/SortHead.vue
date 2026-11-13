<!-- Заголовок колонки, що сортує таблицю. -->
<script setup lang="ts">
import type { SortDir } from '@/composables/useTableSort';

defineProps<{ label: string; active: boolean; dir: SortDir }>()
defineEmits<{ (e: 'toggle'): void }>()
</script>
<template>
    <button
        type="button"
        class="sort-head"
        :class="{ 'sort-head--active': active }"
        :aria-label="`Сортувати: ${label}`"
        @click="$emit('toggle')"
    >
        <span>{{ label }}</span>
        <svg viewBox="0 0 10 12" width="8" height="10" aria-hidden="true">
            <path class="sort-head__up" :class="{ on: active && dir === 'asc' }" d="M5 0l4 5H1z" />
            <path class="sort-head__down" :class="{ on: active && dir === 'desc' }" d="M5 12L1 7h8z" />
        </svg>
    </button>
</template>
<style scoped lang="scss">
.sort-head {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: inherit;
    letter-spacing: inherit;
    transition: color 0.2s ease;

    &:hover { color: #f8f8f8; }

    &--active { color: #fbd298; }

    svg { flex-shrink: 0; }

    path {
        fill: rgba(248, 248, 248, 0.25);

        &.on { fill: #fbd298; }
    }

    &:focus-visible {
        outline: 2px solid rgba(251, 210, 152, 0.6);
        outline-offset: 2px;
        border-radius: 2px;
    }
}
</style>
