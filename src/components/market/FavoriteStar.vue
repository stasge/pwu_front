<!-- Зірочка «в обране» для предмета ринку. -->
<script setup lang="ts">
import { computed } from 'vue';
import { useMarketFavorites } from '@/composables/useMarketFavorites';

const props = defineProps<{ id: number; name: string }>()

const { isFavorite, toggleFavorite } = useMarketFavorites()
const active = computed(() => isFavorite(props.id))
</script>
<template>
    <button
        type="button"
        class="star"
        :class="{ 'star--active': active }"
        :aria-pressed="active"
        :aria-label="active ? `Прибрати «${name}» з обраного` : `Додати «${name}» в обране`"
        :title="active ? 'Прибрати з обраного' : 'Додати в обране'"
        @click.stop="toggleFavorite(id)"
    >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z" />
        </svg>
    </button>
</template>
<style scoped lang="scss">
.star {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 32px;
    height: 32px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: none;
    transition: background 0.2s ease;

    svg {
        fill: none;
        stroke: rgba(248, 248, 248, 0.4);
        stroke-width: 1.6;
        stroke-linejoin: round;
        transition: fill 0.2s ease, stroke 0.2s ease;
    }

    &:hover {
        background: rgba(248, 248, 248, 0.06);

        svg { stroke: #fbd298; }
    }

    &--active svg {
        fill: #fbd298;
        stroke: #fbd298;
    }

    &:focus-visible {
        outline: 2px solid rgba(251, 210, 152, 0.6);
    }
}
</style>
