<!-- Вкладка «Статистика»: обіг, активність і топи за останні 30 днів. -->
<script setup lang="ts">
import Corners from '@/components/base/Corners.vue';
import { computed } from 'vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import DbLink from '@/components/market/DbLink.vue';
import MarketBars, { type Bar } from '@/components/market/MarketBars.vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import SortHead from '@/components/market/SortHead.vue';
import SortSelect from '@/components/market/SortSelect.vue';
import { useMarketStats } from '@/composables/useMarketStats';
import { useTableSort } from '@/composables/useTableSort';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { formatCompact, formatDay, formatDuration, formatPrice } from '@/market/format';

const { itemName, itemColor } = useItemCatalog()

const { stats, error, load } = useMarketStats()

const dailyBars = computed<Bar[]>(() => (stats.value?.daily ?? []).map(day => ({
    label: formatDay(day.day),
    value: day.gold,
    tooltip: [`Обіг: ${formatPrice(day.gold)}`, `Торговців: ${day.traders}`],
})))

const sort = useTableSort([
    { key: 'name', label: 'Предмет', first: 'asc' },
    { key: 'sold', label: 'Продано, шт.' },
    { key: 'gold', label: 'Монет' },
    { key: 'minutes', label: 'Продається за', first: 'asc' },
] as const, 'sold')
const col = (key: typeof sort.columns[number]['key']) => sort.columns.find(c => c.key === key)!

const topItems = computed(() => sort.apply(stats.value?.top_items ?? [], {
    name: item => itemName(item.item_id),
    sold: item => item.sold,
    gold: item => item.gold,
    minutes: item => item.avg_minutes,
}))

const hourlyBars = computed<Bar[]>(() => (stats.value?.hourly ?? []).map(hour => ({
    label: `${String(hour.hour).padStart(2, '0')}:00`,
    value: hour.trades,
    tooltip: [`Угод: ${formatPrice(hour.trades)}`, `Обіг: ${formatPrice(hour.gold)}`],
})))
</script>
<template>
    <div v-if="!stats" class="m-panel">
        <Corners />
        <div class="m-state">
            <template v-if="error">
                <p>Не вдалося завантажити статистику</p>
                <button type="button" class="m-link" @click="load">Спробувати ще раз</button>
            </template>
            <MarketLoader v-else text="Рахуємо статистику..." />
        </div>
    </div>
    <div v-else class="stats">
        <section class="stats__tiles">
            <div class="m-panel stats__tile">
                <Corners />
                <span class="m-muted">Обіг монет за 30 днів</span>
                <b :title="formatPrice(stats.totals.gold)">{{ formatCompact(stats.totals.gold) }}</b>
            </div>
            <div class="m-panel stats__tile">
                <Corners />
                <span class="m-muted">Угод</span>
                <b>{{ formatPrice(stats.totals.trades) }}</b>
            </div>
            <div class="m-panel stats__tile">
                <Corners />
                <span class="m-muted">Торговців із продажами</span>
                <b>{{ formatPrice(stats.totals.traders) }}</b>
            </div>
        </section>

        <section class="m-panel">

            <Corners />
            <h2 class="m-panel__title">Обіг монет по днях</h2>
            <p class="m-panel__hint">Скільки монет пройшло через коти й комісійні магазини за день.</p>
            <MarketBars :bars="dailyBars" :label-every="5" :format-value="formatCompact" />
        </section>

        <section class="m-panel">

            <Corners />
            <h2 class="m-panel__title">Активність по годинах</h2>
            <p class="m-panel__hint">Кількість угод за годинами доби, разом за 30 днів.</p>
            <MarketBars :bars="hourlyBars" :label-every="3" :format-value="formatCompact" />
        </section>

        <section id="market-top-items" class="m-panel stats__top-items">

            <Corners />
            <h2 class="m-panel__title">Найходовіші товари</h2>
            <p class="m-panel__hint">Продажі в котах і комісійних магазинах за 30 днів; натисніть заголовок колонки, щоб змінити сортування. Час до продажу — від відкриття кота чи виставлення товару в комісійку.</p>
            <SortSelect :columns="sort.columns" :sort-key="sort.key.value" :dir="sort.dir.value" @set="sort.set" />
            <div class="top">
                <div class="top__row top__row--head">
                    <p v-for="key of (['name', 'sold', 'gold', 'minutes'] as const)" :key="key">
                        <SortHead :label="col(key).label" :active="sort.key.value === key" :dir="sort.dir.value" @toggle="sort.toggle(key)" />
                    </p>
                </div>
                <div v-for="item of topItems" :key="item.item_id" class="top__row">
                    <p class="top__item"><ItemIcon :id="item.item_id" /><span :style="{ color: itemColor(item.item_id) }">{{ itemName(item.item_id) }}<DbLink :id="item.item_id" /></span></p>
                    <p data-label="Продано, шт.:">{{ formatPrice(item.sold) }}</p>
                    <p data-label="Монет:" :title="formatPrice(item.gold)">{{ formatCompact(item.gold) }}</p>
                    <p data-label="Продається за:">{{ item.avg_minutes != null ? formatDuration(item.avg_minutes) : '—' }}</p>
                </div>
            </div>
        </section>
    </div>
</template>
<style scoped lang="scss">
.stats {
    display: flex;
    flex-direction: column;
    gap: 20px;
    width: 100%;

    &__tiles {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 20px;
    }

    &__tile {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 24px 30px !important;
        font-family: "MarketDigits", "Candara", sans-serif;
        font-size: 14px;

        b {
            font-family: "VollkornSC", sans-serif;
            font-size: 36px;
            font-weight: 400;
            line-height: 1;
            letter-spacing: -0.03em;
            color: #f8f8f8;
        }
    }

}

.top {
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 15px;
    font-variant-numeric: tabular-nums;

    &__row {
        display: grid;
        grid-template-columns: minmax(0, 2.4fr) 1fr 1fr 1fr;
        align-items: center;
        gap: 10px;
        min-height: 46px;
        padding: 6px 14px;
        border-radius: 10px;
        text-align: right;

        &:nth-child(even) { background: rgba(0, 0, 0, 0.4); }

        p {
            margin: 0;
            min-width: 0;
            white-space: nowrap;
        }

        // Переноситися може лише назва предмета
        p:first-child {
            text-align: left;
            white-space: normal;
            overflow-wrap: anywhere;
        }

        &--head {
            min-height: 36px;
            color: rgba(248, 248, 248, 0.55);
            font-size: 13px;
        }
    }

    &__item {
        display: flex;
        align-items: center;
        gap: 10px;
    }

    @media (max-width: 767px) {
        &__row {
            grid-template-columns: 1fr;
            gap: 8px;
            padding: 14px;

            &--head { display: none; }

            > [data-label] {
                display: flex;
                justify-content: space-between;

                &::before {
                    content: attr(data-label);
                    color: rgba(248, 248, 248, 0.4);
                }
            }
        }
    }
}
</style>
