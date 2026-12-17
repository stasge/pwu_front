<!--
    Посилання на предмет у базі даних сервера (db.valor.in.ua), у новій вкладці.
    Без label — лише іконка біля назви; якщо предмета в базі немає, нічого не показує.
-->
<script setup lang="ts">
import { computed } from 'vue'
import { useItemCatalog } from '@/composables/useItemCatalog'

const props = defineProps<{ id: number; label?: string }>()
const { dbUrl, itemName } = useItemCatalog()
const url = computed(() => dbUrl(props.id))
</script>
<template>
    <a
        v-if="url"
        :href="url"
        target="_blank"
        rel="noopener"
        class="db-link"
        :class="{ 'db-link--icon': !label }"
        :title="`${itemName(id)} у базі даних`"
        :aria-label="label ? undefined : `${itemName(id)} у базі даних`"
        @click.stop
    >
        <span v-if="label" class="db-link__label">{{ label }}</span>
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M9 2.5h4.5V7M13.5 2.5L7 9M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" />
        </svg>
    </a>
</template>
<style scoped lang="scss">
.db-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
    color: var(--m-gold, #fbd298);
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 14px;
    text-decoration: none;
    opacity: 0.85;
    transition: opacity 0.15s;

    svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    &:hover,
    &:focus-visible {
        opacity: 1;
    }

    &:hover .db-link__label {
        text-decoration: underline;
    }
}

.db-link--icon {
    // іконка йде одразу за назвою, як її останнє «слово»
    display: inline-block;
    padding: 4px;
    margin: -4px -4px -4px 2px;
    vertical-align: middle;
    line-height: 0;
    opacity: 0.6;
}
</style>
