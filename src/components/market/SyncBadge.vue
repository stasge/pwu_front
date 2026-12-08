<!-- Свіжість живого списку: відлік до наступного оновлення або попередження, що синхронізація зупинилась. -->
<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
    /** вік даних у секундах, null — даних ще немає */
    age: number | null
    stale: boolean
    /** секунд до наступного оновлення */
    nextIn: number
    /** не вдалося оновити дані з сайту */
    error?: boolean
}>()

const text = computed(() => {
    if (props.age == null) return 'Даних поки немає'
    if (props.stale) {
        const since = new Date(Date.now() - props.age * 1000).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
        return `Дані застарілі: синхронізація зупинилась о ${since}`
    }
    return props.nextIn > 0 ? `Оновлення через ${props.nextIn} с` : 'Оновлюється…'
})
</script>
<template>
    <p class="sync" :class="{ 'sync--warn': stale || age == null || error }" role="status" aria-live="off">
        <i :class="{ 'sync__spin': !stale && age != null && nextIn === 0 }" />
        <span class="sync__text">
            <span>{{ text }}</span>
            <span v-if="!stale && age != null" class="sync__sizer" aria-hidden="true">Оновлення через 00 с</span>
        </span>
        <span v-if="error && !stale">· не вдалося оновити</span>
    </p>
</template>
<style scoped lang="scss">
.sync {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 13px;
    color: rgba(248, 248, 248, 0.6);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;

    i {
        flex-shrink: 0;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #aee961;
    }

    // під час запиту крапка стає маленьким спінером
    i.sync__spin {
        border: 2px solid rgba(174, 233, 97, 0.25);
        border-top-color: #aee961;
        background: none;
        animation: sync-spin 0.8s linear infinite;
    }

    // Відлік змінює ширину тексту щосекунди. Невидимий найдовший варіант у тій самій клітинці
    // тримає ширину сталою (незалежно від шрифту), тож бейдж, притиснутий праворуч, не стрибає.
    &__text {
        display: inline-grid;

        > * { grid-area: 1 / 1; }
    }

    &__sizer { visibility: hidden; }

    &--warn {
        color: #fbd298;
        white-space: normal;

        i { background: #fbd298; }
    }
}

@keyframes sync-spin {
    to { transform: rotate(360deg); }
}
</style>
