<!-- Лоадер для запитів ринку: спінер і підпис. compact — маленький, у рядок. -->
<script setup lang="ts">
withDefaults(defineProps<{ text?: string; compact?: boolean }>(), { text: 'Завантаження...', compact: false })
</script>
<template>
    <div class="loader" :class="{ 'loader--compact': compact }" role="status" aria-live="polite">
        <span class="loader__spin" aria-hidden="true" />
        <span class="loader__text">{{ text }}</span>
    </div>
</template>
<style scoped lang="scss">
.loader {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding: 30px 0 10px;
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 16px;
    color: rgba(248, 248, 248, 0.7);

    &__spin {
        width: 36px;
        height: 36px;
        border: 3px solid rgba(251, 210, 152, 0.18);
        border-top-color: #fbd298;
        border-radius: 50%;
        animation: market-spin 0.8s linear infinite;
    }

    &--compact {
        flex-direction: row;
        gap: 8px;
        padding: 0;
        font-size: 13px;

        .loader__spin {
            width: 14px;
            height: 14px;
            border-width: 2px;
        }
    }
}

@keyframes market-spin {
    to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
    .loader__spin { animation-duration: 2.4s; }
}
</style>
