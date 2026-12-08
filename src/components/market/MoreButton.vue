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
            <svg viewBox="0 0 10 10" width="8" height="8"><path d="M2 3.5l3 3 3-3" /></svg>
        </span>
    </button>
</template>
<style scoped lang="scss">
.more {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 0;
    border: none;
    background: none;
    // спокійніший за золоті заголовки «Продає / Скуповує», щоб не сперечатися з ними
    color: rgba(248, 248, 248, 0.55);
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 13px;
    line-height: normal;
    transition: color 0.2s ease;
    white-space: nowrap;

    &__label {
        position: relative;

        // тонка лінія кольору тексту, що розтягується при наведенні
        &::after {
            content: '';
            position: absolute;
            left: 0;
            right: 0;
            bottom: -2px;
            height: 1px;
            background: linear-gradient(90deg, currentColor, rgba(248, 248, 248, 0));
            transform: scaleX(0.35);
            transform-origin: left;
            transition: transform 0.25s ease;
        }
    }

    &__icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 15px;
        height: 15px;
        border: 1px solid rgba(248, 248, 248, 0.25);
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
        color: #f8f8f8;

        .more__label::after { transform: scaleX(1); }

        .more__icon {
            border-color: rgba(248, 248, 248, 0.6);
            background: rgba(248, 248, 248, 0.08);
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
