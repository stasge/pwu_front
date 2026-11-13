<!-- Де стоїть кіт: координати з кнопкою «копіювати» (основний світ) або назва локації (інстанси). -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { mapName, stallCoords } from '@/market/format';
import type { Stall } from '@/market/types';

const props = defineProps<{ stall: Pick<Stall, 'map' | 'x' | 'z'> }>()

const coords = computed(() => stallCoords(props.stall))
const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

const copy = async () => {
    if (!coords.value) return
    try {
        await navigator.clipboard.writeText(coords.value)
    } catch {
        // старі браузери / без https: через тимчасове поле
        const area = document.createElement('textarea')
        area.value = coords.value
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        document.execCommand('copy')
        area.remove()
    }
    copied.value = true
    clearTimeout(timer)
    timer = setTimeout(() => { copied.value = false }, 1500)
}
</script>
<template>
    <span v-if="coords" class="place">
        <span class="place__coords">
            <svg viewBox="0 0 12 14" width="9" height="11" aria-hidden="true">
                <path d="M6 13s4.5-4.2 4.5-7.5a4.5 4.5 0 0 0-9 0C1.5 8.8 6 13 6 13z" />
                <circle cx="6" cy="5.5" r="1.6" />
            </svg>
            {{ coords }}
        </span>
        <button
            type="button"
            class="place__copy"
            :class="{ 'place__copy--done': copied }"
            :title="copied ? 'Скопійовано' : 'Копіювати координати'"
            :aria-label="copied ? 'Координати скопійовано' : `Копіювати координати ${coords}`"
            @click.stop="copy"
        >
            <svg v-if="!copied" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <rect x="8" y="8" width="12" height="12" rx="2" />
                <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
            </svg>
            <svg v-else viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
        </button>
    </span>
    <span v-else>{{ mapName(stall.map) }}</span>
</template>
<style scoped lang="scss">
.place {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;

    // координати виділені: світло-золотий текст на легкій підкладці з міткою на мапі
    &__coords {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 1px 7px;
        border: 1px solid rgba(251, 210, 152, 0.25);
        border-radius: 4px;
        background: rgba(251, 210, 152, 0.1);
        color: #fadfae;
        font-family: "VollkornSC", sans-serif;
        font-variant-numeric: tabular-nums;
        line-height: normal;

        // червоний маркер локації, як мітка на мапі
        svg {
            flex-shrink: 0;

            path { fill: #e5484d; }
            circle { fill: #2a1414; }
        }
    }

    &__copy {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        padding: 0;
        border: none;
        border-radius: 4px;
        background: none;
        transition: background 0.2s ease;

        svg {
            fill: none;
            stroke: rgba(248, 248, 248, 0.55);
            stroke-width: 1.8;
            stroke-linecap: round;
            stroke-linejoin: round;
        }

        &:hover {
            background: rgba(248, 248, 248, 0.08);

            svg { stroke: #fbd298; }
        }

        &--done svg { stroke: #aee961 !important; }
    }
}
</style>
