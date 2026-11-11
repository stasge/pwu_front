<!-- Вкладка «Рейтинг торговців»: хто заробив у котах і комісійних магазинах найбільше монет за 30 днів. -->
<script setup lang="ts">
import { computed } from 'vue';
import { useMarketStats } from '@/composables/useMarketStats';
import { amountClass, formatPrice, roleName } from '@/market/format';
import medal1 from '@/assets/images/leaderboard-1st.svg';
import medal2 from '@/assets/images/leaderboard-2nd.svg';
import medal3 from '@/assets/images/leaderboard-3rd.svg';

const MEDALS = [medal1, medal2, medal3]

const { stats, error, load } = useMarketStats()

const traders = computed(() => {
    if (!stats.value) return []
    const total = stats.value.totals.gold || 1
    const leader = stats.value.top_traders[0]?.gold || 1
    return stats.value.top_traders.map(trader => ({
        ...trader,
        share: (trader.gold / total) * 100,
        // Смужка відносно лідера, щоб різниця між місцями була помітна
        bar: (trader.gold / leader) * 100,
    }))
})

const formatShare = (share: number) => `${share < 0.1 ? '<0,1' : share.toFixed(1).replace('.', ',')}%`
</script>
<template>
    <section class="m-panel">
        <h2 class="m-panel__title">Рейтинг торговців</h2>
        <p class="m-panel__hint">Хто заробив найбільше монет за останні 30 днів. Враховуються продажі в котах і комісійних магазинах.</p>

        <div v-if="!stats" class="m-state">
            <template v-if="error">
                <p>Не вдалося завантажити рейтинг</p>
                <button type="button" class="m-link" @click="load">Спробувати ще раз</button>
            </template>
            <template v-else>Завантаження...</template>
        </div>
        <div v-else-if="!traders.length" class="m-state">За останні 30 днів продажів не було</div>
        <div v-else class="rating">
            <div class="rating__row rating__row--head">
                <p>№</p>
                <p>Торговець</p>
                <p>Продано, шт.</p>
                <p class="rating__gold-head">Заробив монет</p>
                <p>Частка обігу</p>
            </div>
            <div v-for="(trader, index) of traders" :key="trader.roleid" class="rating__row" :class="{ 'rating__row--top': index < 3 }">
                <p class="rating__place">
                    <img v-if="index < 3" :src="MEDALS[index]" :alt="`${index + 1} місце`">
                    <template v-else>{{ index + 1 }}</template>
                </p>
                <p class="rating__name">{{ roleName(trader.name, trader.roleid) }}</p>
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
.rating {
    margin-top: 10px;
    font-family: "Candara", sans-serif;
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
