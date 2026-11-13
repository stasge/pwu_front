<!--
    Найходовіші товари за 30 днів у шапці ринку: завжди на виду, клік відкриває предмет у «Товарах».
    Картка: місце (1–3 — золото, срібло, бронза), іконка, назва, середня ціна й смужка продажів відносно лідера.
-->
<script setup lang="ts">
import { computed } from 'vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import MoreButton from '@/components/market/MoreButton.vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useMarketStats } from '@/composables/useMarketStats';
import { amountClass, formatPrice } from '@/market/format';

const LIMIT = 8

defineEmits<{
    (e: 'pick', name: string): void
    /** «Більше» — повний список у статистиці */
    (e: 'show-all'): void
}>()

const { stats, error } = useMarketStats()
const { itemName } = useItemCatalog()

// найходовіші — за кількістю проданих штук
const items = computed(() => {
    const top = [...(stats.value?.top_items ?? [])].sort((a, b) => b.sold - a.sold).slice(0, LIMIT)
    const leader = top[0]?.sold || 1
    return top.map((item, index) => ({
        ...item,
        place: index + 1,
        name: itemName(item.item_id),
        // смужка відносно лідера, щонайменше 4%, щоб її було видно
        share: Math.max(4, (item.sold / leader) * 100),
    }))
})
</script>
<template>
    <section v-if="!error" class="top-strip" aria-label="Найходовіші товари за 30 днів">
        <div class="top-strip__head">
            <h2 class="top-strip__title">
                <i class="top-strip__mark" aria-hidden="true" />
                Найходовіші товари
                <span>за 30 днів</span>
            </h2>
            <MoreButton
                v-if="stats && items.length"
                label="Більше"
                direction="right"
                aria-label="Усі найходовіші товари в статистиці"
                @click="$emit('show-all')"
            />
        </div>

        <MarketLoader v-if="!stats" text="Рахуємо..." compact class="top-strip__loader" />
        <p v-else-if="!items.length" class="top-strip__empty">Продажів ще не було</p>
        <ol v-else class="top-strip__list">
            <li v-for="item of items" :key="item.item_id">
                <button
                    type="button"
                    class="top-card"
                    :class="{ [`top-card--${item.place}`]: item.place <= 3 }"
                    :title="`${item.name}: продано ${formatPrice(item.sold)} шт. · відкрити в «Товарах»`"
                    @click="$emit('pick', item.name)"
                >
                    <span class="top-card__place" :aria-label="`${item.place} місце`">{{ item.place }}</span>
                    <span class="top-card__icon"><ItemIcon :id="item.item_id" :size="36" /></span>
                    <span class="top-card__body">
                        <span class="top-card__name">{{ item.name }}</span>
                        <span class="top-card__price m-price">
                            <img src="@/assets/icons/coins-icon.png" alt="">
                            <span :class="amountClass(item.avg_price)">{{ formatPrice(item.avg_price) }}</span>
                        </span>
                        <span class="top-card__sales">
                            <span class="top-card__bar" aria-hidden="true"><i :style="{ width: `${item.share}%` }" /></span>
                            <span class="top-card__sold">{{ formatPrice(item.sold) }} шт.</span>
                        </span>
                    </span>
                </button>
            </li>
        </ol>
    </section>
</template>
<style scoped lang="scss">
.top-strip {
    width: 100%;
    margin-top: 28px;

    &__head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 4px 16px;
        margin-bottom: 12px;
    }

    &__title {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
        font-size: 18px;
        font-weight: 400;
        letter-spacing: -0.02em;
        color: #f8f8f8;
        text-align: left;

        span {
            font-family: "Candara", sans-serif;
            font-size: 13px;
            color: rgba(248, 248, 248, 0.45);
        }
    }

    // ромб-позначка, як у заголовках «Продає / Скуповує»
    &__mark {
        width: 7px;
        height: 7px;
        background: #fbd298;
        box-shadow: 0 0 8px #fbd298;
        transform: rotate(45deg);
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

    // широкий екран — сітка 4×2; вузький — гортається вбік з прилипанням карток
    &__list {
        display: grid;
        // скільки колонок влазить при ширині картки від 240px (на всю ширину сторінки — 4)
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 10px;
        margin: 0;
        padding: 0;
        list-style: none;

        @media (max-width: 900px) {
            display: flex;
            overflow-x: auto;
            scroll-snap-type: x mandatory;
            scrollbar-width: none;

            &::-webkit-scrollbar { display: none; }

            li {
                flex: 0 0 230px;
                scroll-snap-align: start;
            }
        }
    }
}

.top-card {
    --accent: rgba(248, 248, 248, 0.35);

    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    height: 100%;
    padding: 12px 14px 12px 12px;
    overflow: hidden;
    border: 1px solid rgba(248, 248, 248, 0.08);
    border-radius: 8px;
    background: linear-gradient(135deg, rgba(36, 36, 36, 0.95) 0%, rgba(20, 20, 20, 0.95) 100%);
    color: #f8f8f8;
    text-align: left;
    transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;

    &:hover {
        border-color: rgba(251, 210, 152, 0.4);
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(251, 210, 152, 0.08);
        transform: translateY(-2px);
    }

    &:focus-visible {
        outline: 2px solid rgba(251, 210, 152, 0.6);
        outline-offset: 2px;
    }

    // перші три місця — золото, срібло, бронза: колір цифри й легке світіння зліва
    &--1 { --accent: #fbd298; }
    &--2 { --accent: #d8dde6; }
    &--3 { --accent: #d99a6c; }

    &--1,
    &--2,
    &--3 {
        &::before {
            content: '';
            position: absolute;
            inset: 0 auto 0 0;
            width: 3px;
            background: var(--accent);
            box-shadow: 0 0 12px var(--accent);
        }
    }

    &__place {
        flex-shrink: 0;
        width: 22px;
        color: var(--accent);
        font-family: "VollkornSC", sans-serif;
        font-size: 24px;
        line-height: 1;
        text-align: center;
    }

    &__icon {
        flex-shrink: 0;
        display: flex;
        padding: 2px;
        border: 1px solid rgba(251, 210, 152, 0.2);
        border-radius: 6px;
        background: rgba(0, 0, 0, 0.35);
    }

    &__body {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
        min-width: 0;
        font-family: "Candara", sans-serif;
    }

    // назва до двох рядків, далі три крапки
    &__name {
        display: -webkit-box;
        overflow: hidden;
        font-size: 14px;
        line-height: 1.2;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow-wrap: anywhere;
    }

    &__price {
        font-size: 14px;

        img { width: 14px; height: 14px; }
    }

    // смужка продажів відносно лідера і кількість поруч
    &__sales {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    &__bar {
        flex: 1;
        height: 3px;
        overflow: hidden;
        border-radius: 2px;
        background: rgba(248, 248, 248, 0.08);

        i {
            display: block;
            height: 100%;
            border-radius: 2px;
            background: linear-gradient(90deg, rgba(251, 210, 152, 0.5), #fbd298);
        }
    }

    &__sold {
        flex-shrink: 0;
        color: rgba(248, 248, 248, 0.5);
        font-size: 12px;
        font-variant-numeric: tabular-nums;
    }

    @media (prefers-reduced-motion: reduce) {
        transition: none;

        &:hover { transform: none; }
    }
}
</style>
