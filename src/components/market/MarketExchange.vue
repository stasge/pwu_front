<!-- Вкладка «Обмін золота»: курс по днях і останні угоди. Хто міняв, не показується. -->
<script setup lang="ts">
import Corners from '@/components/base/Corners.vue';
import { computed } from 'vue';
import MarketBars, { type Bar } from '@/components/market/MarketBars.vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import SortHead from '@/components/market/SortHead.vue';
import SortSelect from '@/components/market/SortSelect.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useLivePart } from '@/composables/useLivePart';
import { useMarketStats } from '@/composables/useMarketStats';
import { useTableSort } from '@/composables/useTableSort';
import { amountClass, formatCompact, formatDay, formatPrice, formatTime } from '@/market/format';
import type { Fill } from '@/market/types';

const live = useLivePart<Fill>('exchange')
const { stats, error: statsError, load: loadStats } = useMarketStats()

const rateBars = computed<Bar[]>(() => (stats.value?.rate ?? []).map(day => ({
    label: formatDay(day.day),
    value: day.avg_price,
    tooltip: [`Курс: ${formatPrice(day.avg_price)} за 1 золото`, `Обміняно: ${formatPrice(day.volume)} золота`],
})))

const sort = useTableSort([
    { key: 'at', label: 'Час' },
    { key: 'volume', label: 'Золота' },
    { key: 'price', label: 'Ціна за 1 золото', first: 'asc' },
    { key: 'sum', label: 'Сума' },
] as const, 'at')
const col = (key: typeof sort.columns[number]['key']) => sort.columns.find(c => c.key === key)!

const fills = computed(() => sort.apply(live.part.value?.list ?? [], {
    at: fill => fill.at,
    volume: fill => fill.volume,
    price: fill => fill.price,
    sum: fill => fill.price * fill.volume,
}))

const lastRate = computed(() => {
    const rate = stats.value?.rate ?? []
    return rate.length ? rate[rate.length - 1] : null
})
</script>
<template>
    <div class="exchange">
        <section class="m-panel">
            <Corners />
            <h2 class="m-panel__title">Курс золота</h2>
            <p class="m-panel__hint">Середня ціна 1 золота в монетах за день, за останні 30 днів.</p>
            <div v-if="!stats" class="m-state">
                <template v-if="statsError">
                    <p>Не вдалося завантажити курс</p>
                    <button type="button" class="m-link" @click="loadStats">Спробувати ще раз</button>
                </template>
                <MarketLoader v-else text="Рахуємо курс..." />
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

            <Corners />
            <div class="exchange__head">
                <h2 class="m-panel__title">Останні угоди</h2>
                <SyncBadge v-if="live.part.value" :age="live.age.value" :stale="live.isStale.value" :next-in="live.nextIn.value" :error="live.error.value" />
            </div>
            <div v-if="!live.part.value" class="m-state">
                <template v-if="live.error.value">
                    <p>Не вдалося завантажити угоди</p>
                    <button type="button" class="m-link" @click="live.load">Спробувати ще раз</button>
                </template>
                <MarketLoader v-else text="Завантажуємо угоди..." />
            </div>
            <p v-else-if="!live.part.value.list.length" class="m-state">Угод ще не було</p>
            <div v-else class="m-table fills">
                <SortSelect :columns="sort.columns" :sort-key="sort.key.value" :dir="sort.dir.value" @set="sort.set" />
                <div class="m-table__row m-table__row--head">
                    <p v-for="key of (['at', 'volume', 'price', 'sum'] as const)" :key="key" :class="{ 'm-table__price': key === 'price' }">
                        <SortHead :label="col(key).label" :active="sort.key.value === key" :dir="sort.dir.value" @toggle="sort.toggle(key)" />
                    </p>
                </div>
                <div v-for="(fill, index) of fills" :key="`${fill.at}-${index}`" class="m-table__row">
                    <p class="m-table__main m-num">{{ formatTime(fill.at) }}</p>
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
