<!-- Вкладка «Лідери ринку»: хто заробив у котах і комісійних магазинах найбільше монет за 30 днів. -->
<script setup lang="ts">
import Corners from '@/components/base/Corners.vue';
import { computed } from 'vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import SortHead from '@/components/market/SortHead.vue';
import SortSelect from '@/components/market/SortSelect.vue';
import { useMarketStats } from '@/composables/useMarketStats';
import { useTableSort } from '@/composables/useTableSort';
import { amountClass, formatPrice, roleName } from '@/market/format';
import medal1 from '@/assets/images/leaderboard-1st.svg';
import medal2 from '@/assets/images/leaderboard-2nd.svg';
import medal3 from '@/assets/images/leaderboard-3rd.svg';

const MEDALS = [medal1, medal2, medal3]

const { stats, error, load } = useMarketStats()

const sort = useTableSort([
    { key: 'place', label: '№', first: 'asc' },
    { key: 'name', label: 'Торговець', first: 'asc' },
    { key: 'items', label: 'Продано, шт.' },
    { key: 'gold', label: 'Заробив монет' },
    { key: 'share', label: 'Частка обігу' },
] as const, 'place')
const col = (key: typeof sort.columns[number]['key']) => sort.columns.find(c => c.key === key)!

const traders = computed(() => {
    if (!stats.value) return []
    const total = stats.value.totals.gold || 1
    const leader = stats.value.top_traders[0]?.gold || 1
    // місце рахується за заробітком і не змінюється від сортування таблиці
    const ranked = stats.value.top_traders.map((trader, index) => ({
        ...trader,
        place: index + 1,
        displayName: roleName(trader.name, trader.roleid),
        share: (trader.gold / total) * 100,
        // Смужка відносно лідера, щоб різниця між місцями була помітна
        bar: (trader.gold / leader) * 100,
    }))
    return sort.apply(ranked, {
        place: t => t.place,
        name: t => t.displayName,
        items: t => t.items,
        gold: t => t.gold,
        share: t => t.share,
    })
})

const formatShare = (share: number) => `${share < 0.1 ? '<0,1' : share.toFixed(1).replace('.', ',')}%`
</script>
<template>
    <section class="m-panel">
        <Corners />
        <h2 class="m-panel__title">Лідери ринку</h2>
        <p class="m-panel__hint">Хто заробив найбільше монет за останні 30 днів. Враховуються продажі в котах і комісійних магазинах.</p>

        <div v-if="!stats" class="m-state">
            <template v-if="error">
                <p>Не вдалося завантажити лідерів ринку</p>
                <button type="button" class="m-link" @click="load">Спробувати ще раз</button>
            </template>
            <MarketLoader v-else text="Рахуємо лідерів..." />
        </div>
        <div v-else-if="!traders.length" class="m-state">За останні 30 днів продажів не було</div>
        <div v-else class="rating">
            <SortSelect :columns="sort.columns" :sort-key="sort.key.value" :dir="sort.dir.value" class="rating__sort" @set="sort.set" />
            <div class="rating__row rating__row--head">
                <p v-for="key of (['place', 'name', 'items', 'gold', 'share'] as const)" :key="key" :class="{ 'rating__gold-head': key === 'gold' }">
                    <SortHead :label="col(key).label" :active="sort.key.value === key" :dir="sort.dir.value" @toggle="sort.toggle(key)" />
                </p>
            </div>
            <div v-for="trader of traders" :key="trader.roleid" class="rating__row" :class="{ 'rating__row--top': trader.place <= 3 }">
                <p class="rating__place">
                    <img v-if="trader.place <= 3" :src="MEDALS[trader.place - 1]" :alt="`${trader.place} місце`">
                    <template v-else>{{ trader.place }}</template>
                </p>
                <p class="rating__name">{{ trader.displayName }}</p>
                <p data-label="Продано, шт.:">{{ formatPrice(trader.items) }}</p>
                <p data-label="Заробив монет:" class="m-price">
                    <img src="@/assets/icons/coins-icon.png" alt=""><span :class="amountClass(trader.gold)">{{ formatPrice(trader.gold) }}</span>
                </p>
                <p data-label="Частка обігу:" class="rating__share">
                    <span class="rating__bar" aria-hidden="true"><i :style="{ width: `${trader.bar}%` }" /></span>
                    <span>{{ formatShare(trader.share) }}</span>
                </p>
            </div>
        </div>
    </section>
</template>
<style scoped lang="scss">
.rating__sort {
    margin-bottom: 10px;
}

.rating {
    margin-top: 10px;
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 15px;
    font-variant-numeric: tabular-nums;

    &__row {
        display: grid;
        grid-template-columns: 50px minmax(0, 1.6fr) 1fr 1.1fr 1.4fr;
        align-items: center;
        gap: 10px;
        min-height: 54px;
        padding: 6px 20px;
        border-radius: 10px;
        text-align: right;

        &:nth-child(even) { background: rgba(0, 0, 0, 0.4); }

        p {
            margin: 0;
            min-width: 0;
            white-space: nowrap;
        }

        > .m-price { justify-content: flex-start; }
        .rating__gold-head { text-align: left; }
        // «Продано, шт.» — ліворуч, як і суми поруч
        > p:nth-child(3) { text-align: left; }

        &--head {
            min-height: 44px;
            font-family: "VollkornSC", sans-serif;
            font-size: 16px;
            color: rgba(248, 248, 248, 0.55);

            p:nth-child(2) { text-align: left; }
        }

        &--top .rating__name {
            font-family: "VollkornSC", sans-serif;
            font-size: 18px;
            color: #fbd298;
        }
    }

    &__place {
        display: flex;
        justify-content: center;
        color: rgba(248, 248, 248, 0.7);

        img { width: 30px; height: 30px; }
    }

    &__name {
        text-align: left;
        font-size: 16px;
        white-space: normal !important;
        overflow-wrap: anywhere;
    }

    &__share {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;

        span:last-child { min-width: 44px; }
    }

    &__bar {
        flex: 1;
        max-width: 120px;
        height: 6px;
        border-radius: 3px;
        background: rgba(248, 248, 248, 0.08);
        overflow: hidden;

        i {
            display: block;
            height: 100%;
            border-radius: 3px;
            background: #fbd298;
        }
    }

    @media (max-width: 767px) {
        &__row {
            grid-template-columns: 36px minmax(0, 1fr);
            gap: 8px 12px;
            padding: 14px;

            &--head { display: none; }

            > [data-label] {
                grid-column: 2;
                display: flex;
                justify-content: space-between;

                &::before {
                    content: attr(data-label);
                    color: rgba(248, 248, 248, 0.4);
                }
            }

            > .m-price img { margin-left: auto; }
        }

        &__share {
            gap: 10px;

            &::before { flex-shrink: 0; }
        }

        &__bar { max-width: none; }
    }
}
</style>
