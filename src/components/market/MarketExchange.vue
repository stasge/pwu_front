<!-- Вкладка «Обмін золота»: курс по днях і останні угоди. Хто міняв, не показується. -->
<script setup lang="ts">
import { computed } from 'vue';
import MarketBars, { type Bar } from '@/components/market/MarketBars.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useLivePart } from '@/composables/useLivePart';
import { useMarketStats } from '@/composables/useMarketStats';
import { amountClass, formatCompact, formatDay, formatPrice, formatTime } from '@/market/format';
import type { Fill } from '@/market/types';

const live = useLivePart<Fill>('exchange')
const { stats, error: statsError, load: loadStats } = useMarketStats()

const rateBars = computed<Bar[]>(() => (stats.value?.rate ?? []).map(day => ({
    label: formatDay(day.day),
    value: day.avg_price,
    tooltip: [`Курс: ${formatPrice(day.avg_price)} за 1 золото`, `Обміняно: ${formatPrice(day.volume)} золота`],
})))

const lastRate = computed(() => {
    const rate = stats.value?.rate ?? []
    return rate.length ? rate[rate.length - 1] : null
})
</script>
<template>
    <div class="exchange">
        <section class="m-panel">
            <h2 class="m-panel__title">Курс золота</h2>
            <p class="m-panel__hint">Середня ціна 1 золота в монетах за день, за останні 30 днів.</p>
            <div v-if="!stats" class="m-state">
                <template v-if="statsError">
                    <p>Не вдалося завантажити курс</p>
                    <button type="button" class="m-link" @click="loadStats">Спробувати ще раз</button>
                </template>
                <template v-else>Завантаження...</template>
            </div>
            <p v-else-if="!rateBars.length" class="m-state">За останні 30 днів обмінів не було</p>
            <template v-else>
                <p v-if="lastRate" class="exchange__last">
                    <span class="m-muted">Останній курс ({{ formatDay(lastRate.day) }})</span>
                    <b class="m-price"><img src="@/assets/images/gold-coin.png" alt=""><span :class="amountClass(lastRate.avg_price)">{{ formatPrice(lastRate.avg_price) }}</span></b>
                </p>
                <MarketBars :bars="rateBars" :label-every="5" :format-value="formatCompact" />
            </template>
        </section>

        <section class="m-panel">
            <div class="exchange__head">
                <h2 class="m-panel__title">Останні угоди</h2>
                <SyncBadge v-if="live.part.value" :age="live.age.value" :stale="live.isStale.value" :next-in="live.nextIn.value" :error="live.error.value" />
            </div>
            <div v-if="!live.part.value" class="m-state">
                <template v-if="live.error.value">
                    <p>Не вдалося завантажити угоди</p>
                    <button type="button" class="m-link" @click="live.load">Спробувати ще раз</button>
                </template>
                <template v-else>Завантаження...</template>
            </div>
            <p v-else-if="!live.part.value.list.length" class="m-state">Угод ще не було</p>
            <div v-else class="m-table fills">
                <div class="m-table__row m-table__row--head">
                    <p>Час</p>
                    <p>Золота</p>
                    <p class="m-table__price">Ціна за 1 золото</p>
                    <p>Сума</p>
                </div>
                <div v-for="(fill, index) of live.part.value.list" :key="`${fill.at}-${index}`" class="m-table__row">
                    <p class="m-table__main">{{ formatTime(fill.at) }}</p>
                    <p data-label="Золота:">{{ formatPrice(fill.volume) }}</p>
                    <p data-label="Ціна за 1 золото:" class="m-price"><img src="@/assets/images/gold-coin.png" alt=""><span :class="amountClass(fill.price)">{{ formatPrice(fill.price) }}</span></p>
                    <p data-label="Сума:" :title="formatPrice(fill.price * fill.volume)">{{ formatCompact(fill.price * fill.volume) }}</p>
                </div>
            </div>
        </section>
    </div>
</template>
<style scoped lang="scss">
.exchange {
    display: flex;
    flex-direction: column;
    gap: 20px;
    width: 100%;

    &__head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px 20px;
    }

    &__last {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 0 0 20px;
        font-family: "Candara", sans-serif;
        font-size: 14px;

        b {
            font-family: "VollkornSC", sans-serif;
            font-size: 30px;
            font-weight: 400;
            color: #f8f8f8;

            img { width: 24px; height: 24px; }
        }
    }
}

.fills .m-table__row {
    grid-template-columns: minmax(0, 1.2fr) 1fr 1.2fr 1fr;
}
</style>
