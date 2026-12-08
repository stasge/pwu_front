<script setup lang="ts">
// Поле пошуку на ринку: лупа зліва, ледь золотиста рамка (щоб відрізнялось від кнопок поруч)
// і червоний хрестик, коли щось вписано, — одразу видно, що список відфільтровано.
import { ref } from 'vue';

defineProps<{ placeholder?: string; label?: string }>()
const model = defineModel<string>({ default: '' })
const input = ref<HTMLInputElement | null>(null)

const clear = () => {
    model.value = ''
    input.value?.focus()
}
</script>

<template>
    <div class="m-search" :class="{ 'm-search--filled': !!model }">
        <svg class="m-search__icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M15.5 15.5L21 21" />
        </svg>
        <input
            ref="input"
            v-model="model"
            type="search"
            class="m-search__input"
            :placeholder="placeholder"
            :aria-label="label ?? placeholder"
            @keydown.esc="model && clear()"
        >
        <button v-if="model" type="button" class="m-search__clear" aria-label="Очистити пошук" title="Очистити пошук" @click="clear">
            <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
    </div>
</template>

<style scoped lang="scss">
.m-search {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1 1 240px;
    min-width: 0;
    height: 40px;
    border: 1px solid rgba(251, 210, 152, 0.22);
    border-radius: 5px;
    background: rgba(251, 210, 152, 0.04);
    transition: border-color 0.15s, background-color 0.15s;

    &:focus-within {
        border-color: rgba(251, 210, 152, 0.6);
        background: rgba(251, 210, 152, 0.06);
    }

    &__icon {
        flex: none;
        margin-left: 13px;
        fill: none;
        stroke: rgba(251, 210, 152, 0.65);
        stroke-width: 2;
        stroke-linecap: round;
    }

    &__input {
        flex: 1 1 auto;
        min-width: 0;
        height: 100%;
        padding: 0 10px;
        border: none;
        outline: none;
        background: none;
        color: var(--m-text, #f8f8f8);
        font-family: "MarketDigits", "Candara", sans-serif;
        font-size: 16px;

        &::placeholder { color: var(--m-muted, rgba(248, 248, 248, 0.55)); }
        // свій хрестик замість системного (у Firefox системного немає зовсім)
        &::-webkit-search-cancel-button { display: none; }
    }

    &__clear {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        margin-right: 7px;
        padding: 0;
        border: none;
        border-radius: 50%;
        background: #d93a2e;
        box-shadow: 0 0 8px rgba(255, 70, 55, 0.45);
        cursor: pointer;
        transition: background-color 0.15s, box-shadow 0.15s;

        svg {
            fill: none;
            stroke: #ffffff;
            stroke-width: 3;
            stroke-linecap: round;
        }

        &:hover,
        &:focus-visible {
            outline: none;
            background: #f04a3c;
            box-shadow: 0 0 12px rgba(255, 70, 55, 0.7);
        }
    }
}
</style>
