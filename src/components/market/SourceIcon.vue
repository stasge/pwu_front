<!-- Звідки пропозиція: котик — кіт (лавка гравця у світі), лавка з навісом — комісійний магазин, молоток — аукціон. -->
<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(defineProps<{
    source: 'stalls' | 'shops' | 'auction'
    size?: number
    /** підпис поруч з іконкою: «Кіт» / «Комісійка» / «Аукціон» */
    withLabel?: boolean
}>(), { size: 18, withLabel: false })

const LABELS = { stalls: 'Кіт', shops: 'Комісійка', auction: 'Аукціон' }
const TITLES = { stalls: 'Кіт', shops: 'Комісійний магазин', auction: 'Аукціон' }

const label = computed(() => LABELS[props.source])

const title = computed(() => TITLES[props.source])
</script>
<template>
    <span class="source" :class="`source--${source}`" :title="title" role="img" :aria-label="title">
        <!-- котик: голова з вушками, очі й носик -->
        <svg v-if="source === 'stalls'" viewBox="0 0 24 24" :width="size" :height="size">
            <path class="fill" d="M4 3.5l4.2 3.6a10 10 0 0 1 7.6 0L20 3.5v9.2c0 4.6-3.6 7.8-8 7.8s-8-3.2-8-7.8z" />
            <circle class="eye" cx="9" cy="12.2" r="1.25" />
            <circle class="eye" cx="15" cy="12.2" r="1.25" />
            <path class="eye" d="M11 15.2h2l-1 1.1z" />
        </svg>
        <!-- молоток аукціону на підставці -->
        <svg v-else-if="source === 'auction'" viewBox="0 0 24 24" :width="size" :height="size">
            <path class="fill" d="M12.6 2.2l5.7 5.7-2.1 2.1-1.1-1.1-4.2 4.2 1.1 1.1-2.1 2.1-5.7-5.7 2.1-2.1 1.1 1.1 4.2-4.2-1.1-1.1z" />
            <path class="fill" d="M14.6 12.3l1.4-1.4 6.4 6.4a1 1 0 0 1 0 1.4l-.1.1a1 1 0 0 1-1.4 0z" />
            <path class="fill" d="M3 19.5h10V22H3z" />
        </svg>
        <!-- лавка з навісом -->
        <svg v-else viewBox="0 0 24 24" :width="size" :height="size">
            <path class="fill" d="M3 4h18l1 5.2a2.6 2.6 0 0 1-5 .6 2.6 2.6 0 0 1-5 0 2.6 2.6 0 0 1-5 0 2.6 2.6 0 0 1-5-.6z" />
            <path class="fill" d="M4.5 12.3a4 4 0 0 0 2.5.4 4.6 4.6 0 0 0 5 0 4.6 4.6 0 0 0 5 0 4 4 0 0 0 2.5-.4V20h-5v-4.5h-5V20h-5z" />
        </svg>
        <span v-if="withLabel" class="source__label" aria-hidden="true">{{ label }}</span>
    </span>
</template>
<style scoped lang="scss">
.source {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    gap: 4px;
    vertical-align: middle;

    &__label {
        font-family: "MarketDigits", "Candara", sans-serif;
        font-size: 13px;
        line-height: normal;
    }

    .fill { fill: currentColor; }
    .eye { fill: #141414; }

    &--stalls { color: #fbd298; }
    &--shops { color: #c3b6ff; }
    &--auction { color: #7fd6cf; }
}
</style>
