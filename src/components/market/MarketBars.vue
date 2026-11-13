<!-- Стовпчикова діаграма однієї серії з підказкою при наведенні. -->
<script setup lang="ts">
import { computed, ref } from 'vue';

export interface Bar {
    /** підпис під стовпчиком */
    label: string
    value: number
    /** рядки підказки */
    tooltip: string[]
}

const props = defineProps<{
    bars: Bar[]
    /** підписувати кожен N-й стовпчик */
    labelEvery?: number
    /** підпис максимуму на осі */
    formatValue: (value: number) => string
}>()

const active = ref<number | null>(null)
const max = computed(() => Math.max(1, ...props.bars.map(bar => bar.value)))
const tooltipLeft = computed(() => active.value == null ? 0 : ((active.value + 0.5) / props.bars.length) * 100)
</script>
<template>
    <div class="bars" @mouseleave="active = null">
        <div class="bars__scale">
            <span>{{ formatValue(max) }}</span>
            <span>{{ formatValue(max / 2) }}</span>
            <span>0</span>
        </div>
        <div class="bars__plot">
            <div class="bars__grid"><i /><i /><i /></div>
            <div class="bars__columns">
                <button
                    v-for="(bar, index) of bars"
                    :key="bar.label"
                    type="button"
                    class="bars__column"
                    :class="{ 'bars__column--active': active === index }"
                    :aria-label="`${bar.label}: ${bar.tooltip.join(', ')}`"
                    @mouseenter="active = index"
                    @focus="active = index"
                    @blur="active = null"
                >
                    <span class="bars__bar" :style="{ height: `${(bar.value / max) * 100}%` }" />
                </button>
            </div>
            <div
                v-if="active != null"
                class="bars__tooltip"
                :class="{ 'bars__tooltip--left': tooltipLeft > 75, 'bars__tooltip--right': tooltipLeft < 25 }"
                :style="{ left: `${tooltipLeft}%` }"
            >
                <b>{{ bars[active].label }}</b>
                <span v-for="line of bars[active].tooltip" :key="line">{{ line }}</span>
            </div>
            <div class="bars__labels">
                <span v-for="(bar, index) of bars" :key="bar.label">
                    <template v-if="index % (labelEvery ?? 1) === 0">{{ bar.label }}</template>
                </span>
            </div>
        </div>
    </div>
</template>
<style scoped lang="scss">
.bars {
    display: flex;
    gap: 10px;
    font-family: "Candara", sans-serif;
    font-size: 12px;
    color: rgba(248, 248, 248, 0.55);

    &__scale {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 180px;
        text-align: right;
        white-space: nowrap;
        line-height: 1;
    }

    &__plot {
        position: relative;
        flex: 1;
        min-width: 0;
    }

    &__grid {
        position: absolute;
        inset: 0 0 auto;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 180px;
        pointer-events: none;

        i {
            height: 1px;
            background: rgba(248, 248, 248, 0.08);
        }
    }

    &__columns {
        position: relative;
        display: flex;
        height: 180px;
    }

    &__column {
        flex: 1;
        display: flex;
        align-items: flex-end;
        min-width: 0;
        height: 100%;
        padding: 0 1px;
        border: none;
        outline: none;
        background: none;

        &--active {
            background: rgba(248, 248, 248, 0.06);

            .bars__bar { background: #fff1d6; }
        }
    }

    &__bar {
        width: 100%;
        max-width: 28px;
        min-height: 2px;
        margin: 0 auto;
        border-radius: 4px 4px 0 0;
        background: #fbd298;
        transition: background 0.15s ease;
    }

    &__labels {
        display: flex;
        margin-top: 8px;

        span {
            flex: 1;
            min-width: 0;
            // Підпис ширший за стовпчик виступає в обидва боки й не стискає сусідів
            display: flex;
            justify-content: center;
            white-space: nowrap;
        }
    }

    &__tooltip {
        position: absolute;
        top: 0;
        z-index: 2;
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 8px 12px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        background: rgba(20, 20, 20, 0.97);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
        color: #f8f8f8;
        font-size: 13px;
        white-space: nowrap;
        pointer-events: none;
        transform: translate(-50%, -110%);

        &--left { transform: translate(-100%, -110%); }
        &--right { transform: translate(0, -110%); }

        b { font-weight: 700; color: #fbd298; }
    }
}

// числа на осях і в підказці — VollkornSC, як і решта чисел ринку
.bars__scale,
.bars__labels,
.bars__tooltip {
    font-family: "VollkornSC", sans-serif;
}
</style>
