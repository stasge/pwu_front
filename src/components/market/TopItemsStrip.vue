<!-- Найходовіші товари за 30 днів у шапці ринку: завжди на виду, клік відкриває предмет у «Товарах». -->
<script setup lang="ts">
import { computed } from 'vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useMarketStats } from '@/composables/useMarketStats';
import { amountClass, formatPrice } from '@/market/format';

const LIMIT = 8

defineEmits<{
    (e: 'pick', name: string): void
    /** «Усі» — повний список у статистиці */
    (e: 'show-all'): void
}>()

const { stats, error } = useMarketStats()
const { itemName } = useItemCatalog()

// найходовіші — за кількістю проданих штук
const items = computed(() => [...(stats.value?.top_items ?? [])]
    .sort((a, b) => b.sold - a.sold)
    .slice(0, LIMIT))
</script>
<template>
    <section v-if="!error" class="top-strip" aria-label="Найходовіші товари за 30 днів">
        <div class="top-strip__head">
            <h2 class="top-strip__title">Найходовіші товари <span>за 30 днів</span></h2>
            <button v-if="stats && items.length" type="button" class="top-strip__all" aria-label="Усі найходовіші товари в статистиці" @click="$emit('show-all')">
                Більше <span aria-hidden="true">→</span>
            </button>
        </div>
        <MarketLoader v-if="!stats" text="Рахуємо..." compact class="top-strip__loader" />
        <p v-else-if="!items.length" class="top-strip__empty">Продажів ще не було</p>
        <ul v-else class="top-strip__list">
            <li v-for="item of items" :key="item.item_id">
                <button
                    type="button"
                    class="top-strip__item"
                    :title="`Продано ${formatPrice(item.sold)} шт. · відкрити в «Товарах»`"
                    @click="$emit('pick', itemName(item.item_id))"
                >
                    <ItemIcon :id="item.item_id" :size="28" />
                    <span class="top-strip__text">
                        <span class="top-strip__name">{{ itemName(item.item_id) }}</span>
                        <span class="top-strip__price">
                            <img src="@/assets/icons/coins-icon.png" alt="">
                            <span :class="amountClass(item.avg_price)">{{ formatPrice(item.avg_price) }}</span>
                            <span class="top-strip__sold">· {{ formatPrice(item.sold) }} шт.</span>
                        </span>
                    </span>
                </button>
            </li>
        </ul>
    </section>
</template>
<style scoped lang="scss">
.top-strip {
    width: 100%;
    margin-top: 24px;

    &__head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 4px 16px;
        margin-bottom: 10px;
    }

    &__all {
        padding: 0;
        border: none;
        border-bottom: 1px dashed rgba(251, 210, 152, 0.5);
        background: none;
        color: #fbd298;
        font-family: "Candara", sans-serif;
        font-size: 14px;
        white-space: nowrap;
        transition: opacity 0.2s ease;

        &:hover { opacity: 0.75; }
    }

    &__title {
        margin: 0;
        font-size: 16px;
        font-weight: 400;
        letter-spacing: -0.02em;
        color: rgba(248, 248, 248, 0.85);
        text-align: left;

        span {
            font-family: "Candara", sans-serif;
            font-size: 13px;
            color: rgba(248, 248, 248, 0.45);
        }
    }

    &__loader {
        justify-content: flex-start;
    }

    &__empty {
        margin: 0;
        font-family: "Candara", sans-serif;
        font-size: 14px;
        color: rgba(248, 248, 248, 0.5);
        text-align: left;
    }

    // на широкому екрані — сітка, на вузькому — прокрутка вбік
    &__list {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
        list-style: none;

        @media (max-width: 900px) {
            display: flex;
            overflow-x: auto;
            scrollbar-width: none;

            &::-webkit-scrollbar { display: none; }

            li { flex: 0 0 220px; }
        }
    }

    &__item {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        height: 100%;
        padding: 8px 12px;
        border: 1px solid rgba(248, 248, 248, 0.08);
        border-radius: 8px;
        background: rgba(26, 26, 26, 0.9);
        color: #f8f8f8;
        text-align: left;
        transition: border-color 0.2s ease, background 0.2s ease;

        &:hover {
            border-color: rgba(251, 210, 152, 0.35);
            background: rgba(40, 40, 40, 0.95);
        }
    }

    &__text {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        font-family: "Candara", sans-serif;
    }

    &__name {
        overflow: hidden;
        font-size: 14px;
        white-space: nowrap;
        text-overflow: ellipsis;
    }

    &__price {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;

        img { width: 13px; height: 13px; border-radius: 3px; }
    }

    &__sold {
        color: rgba(248, 248, 248, 0.45);
    }
}
</style>
