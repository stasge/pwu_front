<!-- Графік ціни предмета по днях (одна лінія) з перехрестям і підказкою. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatCompact, formatDay, formatPrice } from '@/market/format';
import type { ItemDailyPrice } from '@/market/types';

const props = defineProps<{ points: ItemDailyPrice[] }>()

const SOURCES = [
    { key: 'stall', label: 'Коти' },
    { key: 'shop', label: 'Комісійки' },
    { key: 'auction', label: 'Аукціон' },
] as const

const W = 600
const H = 120
const PAD = 8

const active = ref<number | null>(null)

const range = computed(() => {
    const prices = props.points.map(point => point.avg_price)
    const min = Math.min(...prices)
    const max = Math.max(...prices)
    // Рівна ціна малюється посередині, а не на нижній межі
    return min === max ? { min: min * 0.9, max: max * 1.1 } : { min, max }
})

const coords = computed(() => props.points.map((point, index) => ({
    x: props.points.length === 1 ? W / 2 : (index / (props.points.length - 1)) * W,
    y: PAD + (1 - (point.avg_price - range.value.min) / (range.value.max - range.value.min)) * (H - PAD * 2),
})))

const path = computed(() => coords.value.map((c, i) => `${i ? 'L' : 'M'}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' '))

const onMove = (event: MouseEvent) => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * W
    let nearest = 0
    coords.value.forEach((c, index) => {
        if (Math.abs(c.x - x) < Math.abs(coords.value[nearest].x - x)) nearest = index
    })
    active.value = nearest
}

const activePoint = computed(() => active.value == null ? null : {
    data: props.points[active.value],
    left: (coords.value[active.value].x / W) * 100,
    top: (coords.value[active.value].y / H) * 100,
})
</script>
<template>
    <div class="price-line">
        <div class="price-line__scale">
            <span>{{ formatCompact(range.max) }}</span>
            <span>{{ formatCompact(range.min) }}</span>
        </div>
        <div class="price-line__plot" @mousemove="onMove" @mouseleave="active = null">
            <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" role="img" aria-label="Ціна угод по днях">
                <line x1="0" :y1="PAD" :x2="W" :y2="PAD" class="price-line__grid" />
                <line x1="0" :y1="H - PAD" :x2="W" :y2="H - PAD" class="price-line__grid" />
                <path :d="path" class="price-line__path" />
            </svg>
            <template v-if="activePoint">
                <i class="price-line__cross" :style="{ left: `${activePoint.left}%` }" />
                <i class="price-line__dot" :style="{ left: `${activePoint.left}%`, top: `${activePoint.top}%` }" />
                <div
                    class="price-line__tooltip"
                    :class="{ 'price-line__tooltip--left': activePoint.left > 70, 'price-line__tooltip--right': activePoint.left < 30 }"
                    :style="{ left: `${activePoint.left}%` }"
                >
                    <b>{{ formatDay(activePoint.data.day) }}</b>
                    <span>Середня ціна: {{ formatPrice(activePoint.data.avg_price) }}</span>
                    <span>Продано: {{ formatPrice(activePoint.data.sold) }} шт.</span>
                    <template v-for="source of SOURCES" :key="source.key">
                        <span v-if="activePoint.data[source.key]" class="price-line__source">
                            {{ source.label }}: {{ formatPrice(activePoint.data[source.key]!.avg_price) }} × {{ formatPrice(activePoint.data[source.key]!.sold) }}
                        </span>
                    </template>
                </div>
            </template>
            <div class="price-line__days">
                <span>{{ formatDay(points[0].day) }}</span>
                <span>{{ formatDay(points[points.length - 1].day) }}</span>
            </div>
        </div>
    </div>
</template>
<style scoped lang="scss">
.price-line {
    display: flex;
    gap: 10px;
    font-family: "Candara", sans-serif;
    font-size: 12px;
    color: rgba(248, 248, 248, 0.55);

    &__scale {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 120px;
        padding: 2px 0;
        text-align: right;
        white-space: nowrap;
        line-height: 1;
    }

    &__plot {
        position: relative;
        flex: 1;
        min-width: 0;
    }

    svg {
        display: block;
        width: 100%;
        height: 120px;
    }

    &__grid {
        stroke: rgba(248, 248, 248, 0.08);
        vector-effect: non-scaling-stroke;
    }

    &__path {
        fill: none;
        stroke: #fbd298;
        stroke-width: 2;
        stroke-linejoin: round;
        stroke-linecap: round;
        vector-effect: non-scaling-stroke;
    }

    &__cross {
        position: absolute;
        top: 0;
        width: 1px;
        height: 120px;
        background: rgba(248, 248, 248, 0.25);
        pointer-events: none;
    }

    &__dot {
        position: absolute;
        width: 10px;
        height: 10px;
        border: 2px solid #1a1a1a;
        border-radius: 50%;
        background: #fbd298;
        transform: translate(-50%, -50%);
        pointer-events: none;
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

        &--left { transform: translate(-105%, 10%); }
        &--right { transform: translate(5%, 10%); }

        b { color: #fbd298; }
    }

    &__source {
        color: rgba(248, 248, 248, 0.65);
        font-size: 12px;
    }

    &__days {
        display: flex;
        justify-content: space-between;
        margin-top: 6px;
    }
}

// числа на осях і в підказці — VollkornSC, як і решта чисел ринку
.price-line__scale,
.price-line__days,
.price-line__tooltip {
    font-family: "VollkornSC", sans-serif;
}
</style>
