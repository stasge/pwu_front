<!--
    Посилання-кнопка ринку: «Більше», «Показати ще 5», «Згорнути».
    direction: down — розгортає список (стрілка повертається, коли expanded); right — веде кудись далі.
-->
<script setup lang="ts">
withDefaults(defineProps<{ label: string; direction?: 'down' | 'right'; expanded?: boolean }>(), {
    direction: 'down',
    expanded: false,
})
</script>
<template>
    <button
        type="button"
        class="more"
        :class="[`more--${direction}`, { 'more--expanded': expanded }]"
        :aria-expanded="direction === 'down' ? expanded : undefined"
    >
        <span class="more__label">{{ label }}</span>
        <span class="more__icon" aria-hidden="true">
            <svg viewBox="0 0 10 10" width="10" height="10"><path d="M2 3.5l3 3 3-3" /></svg>
        </span>
    </button>
</template>
<style scoped lang="scss">
.more {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 0;
    border: none;
    background: none;
    color: #fbd298;
    font-family: "VollkornSC", sans-serif;
    font-size: 14px;
    line-height: normal;
    letter-spacing: 0.02em;
    white-space: nowrap;

    &__label {
        position: relative;

        // тонка золота лінія, що розтягується при наведенні
        &::after {
            content: '';
            position: absolute;
            left: 0;
            right: 0;
            bottom: -2px;
            height: 1px;
            background: linear-gradient(90deg, #fbd298, rgba(251, 210, 152, 0));
            transform: scaleX(0.35);
            transform-origin: left;
            transition: transform 0.25s ease;
        }
    }

    &__icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        border: 1px solid rgba(251, 210, 152, 0.35);
        border-radius: 50%;
        transition: transform 0.25s ease, background 0.2s ease, border-color 0.2s ease;

        svg {
            fill: none;
            stroke: currentColor;
            stroke-width: 1.6;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
    }

    &--right .more__icon { transform: rotate(-90deg); }
    &--expanded .more__icon { transform: rotate(180deg); }

    &:hover {
        .more__label::after { transform: scaleX(1); }

        .more__icon {
            border-color: rgba(251, 210, 152, 0.8);
            background: rgba(251, 210, 152, 0.12);
        }
    }

    &--right:hover .more__icon { transform: rotate(-90deg) translateY(2px); }

    &:focus-visible {
        outline: 2px solid rgba(251, 210, 152, 0.6);
        outline-offset: 3px;
        border-radius: 4px;
    }

    @media (prefers-reduced-motion: reduce) {
        &__label::after,
        &__icon { transition: none; }
    }
}
</style>
