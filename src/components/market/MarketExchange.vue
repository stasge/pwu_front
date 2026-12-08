<!-- Вкладка «Обмін золота»: курс по днях і останні угоди. Хто міняв, не показується. -->
<script setup lang="ts">
import Corners from '@/components/base/Corners.vue';
import { computed, ref } from 'vue';
import MarketBars, { type Bar } from '@/components/market/MarketBars.vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import SortHead from '@/components/market/SortHead.vue';
import SortSelect from '@/components/market/SortSelect.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useLivePart } from '@/composables/useLivePart';
import { useMarketStats } from '@/composables/useMarketStats';
import { useTableSort } from '@/composables/useTableSort';
import { amountClass, formatCompact, formatDay, formatPrice, formatTime } from '@/market/format';
import MoreButton from '@/components/market/MoreButton.vue';
import type { ExchangeLivePart, ExchangeOrder, Fill } from '@/market/types';

const live = useLivePart<Fill>('exchange')

/** скільки заявок кожного боку видно одразу; решта — під «Показати ще» */
const ORDER_LIMIT = 10

// відкриті заявки: undefined — бек ще не віддає (блок не показуємо)
const orders = computed(() => (live.part.value as ExchangeLivePart | null)?.orders)
const expanded = ref<Record<ExchangeOrder['side'], boolean>>({ sell: false, buy: false })

// продаж — від найдешевшої, купівля — від найдорожчої: найкращі ціни зверху
const book = computed(() => (['sell', 'buy'] as const).map(side => {
    const all = (orders.value ?? [])
        .filter(order => order.side === side)
        .sort((a, b) => side === 'sell' ? a.price - b.price : b.price - a.price)
    return {
        side,
        label: side === 'sell' ? 'Продаж' : 'Купівля',
        all,
        shown: expanded.value[side] ? all : all.slice(0, ORDER_LIMIT),
        hidden: expanded.value[side] ? 0 : Math.max(0, all.length - ORDER_LIMIT),
    }
}))

const bestSell = computed(() => book.value[0].all[0]?.price ?? null)
const bestBuy = computed(() => book.value[1].all[0]?.price ?? null)
const { stats, error: statsError, load: loadStats } = useMarketStats()

const rateBars = computed<Bar[]>(() => (stats.value?.rate ?? []).map(day => ({
    label: formatDay(day.day),
    value: day.avg_price,
    tooltip: [`Середній курс за день: ${formatPrice(day.avg_price)}`, `Обміняно: ${formatPrice(day.volume)} золота`],
})))

const sort = useTableSort([
    { key: 'side', label: 'Угода', first: 'asc' },
    { key: 'at', label: 'Час' },
    { key: 'volume', label: 'Золота' },
    { key: 'price', label: 'Ціна за 1 золото', first: 'asc' },
    { key: 'sum', label: 'Сума' },
] as const, 'at')
const col = (key: typeof sort.columns[number]['key']) => sort.columns.find(c => c.key === key)!

const sideLabel = (side: string) => side === 'buy' ? 'Купівля' : 'Продаж'

// сторона й ціна за модулем: старий бек не віддає side, а ціну заявок на купівлю дає від'ємною
const normalized = computed(() => (live.part.value?.list ?? []).map(fill => ({
    ...fill,
    side: fill.side ?? (fill.price < 0 ? 'buy' : 'sell'),
    price: Math.abs(fill.price),
})))

const fills = computed(() => sort.apply(normalized.value, {
    at: fill => fill.at,
    side: fill => sideLabel(fill.side),
    volume: fill => fill.volume,
    price: fill => fill.price,
    sum: fill => fill.price * fill.volume,
}))

/** скільки угод видно одразу (бек віддає 50 останніх); решта — під «Показати ще» */
const FILL_LIMIT = 10
const fillsExpanded = ref(false)
const shownFills = computed(() => fillsExpanded.value ? fills.value : fills.value.slice(0, FILL_LIMIT))
const hiddenFills = computed(() => fills.value.length - shownFills.value.length)

const lastRate = computed(() => {
    const rate = stats.value?.rate ?? []
    return rate.length ? rate[rate.length - 1] : null
})

/** останній день із угодами — сьогодні (за місцевою датою): тоді курс ще змінюватиметься до кінця дня */
const lastRateIsToday = computed(() => {
    if (!lastRate.value) return false
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    return lastRate.value.day === today
})
</script>
<template>
    <div class="exchange">
        <section class="m-panel">
            <Corners />
            <h2 class="m-panel__title">Курс золота</h2>
            <p class="m-panel__hint">Кожен стовпчик — середній курс за один день: скільки монет у середньому платили за 1 золото в усіх обмінах того дня (більші угоди важать більше). Показано останні 30 днів.</p>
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
                    <span class="m-muted">{{ lastRateIsToday ? `Середній курс за сьогодні, ${formatDay(lastRate.day)}` : `Середній курс за ${formatDay(lastRate.day)}` }}</span>
                    <b class="m-price"><img src="@/assets/images/gold-coin.png" alt=""><span :class="amountClass(lastRate.avg_price)">{{ formatPrice(lastRate.avg_price) }}</span></b>
                    <span class="m-muted exchange__last-note">
                        за 1 золото, обміняно {{ formatPrice(lastRate.volume) }} золота{{ lastRateIsToday ? ' — день ще триває, курс зміниться' : '' }}
                    </span>
                </p>
                <MarketBars :bars="rateBars" :label-every="5" :format-value="formatCompact" />
            </template>
        </section>

        <section v-if="orders" class="m-panel">
            <Corners />
            <div class="exchange__head">
                <h2 class="m-panel__title">Поточні заявки</h2>
                <SyncBadge v-if="live.part.value" :age="live.age.value" :stale="live.isStale.value" :next-in="live.nextIn.value" :error="live.error.value" />
            </div>
            <p class="m-panel__hint">Заявки на обмін, які зараз виставлені в грі.</p>
            <p v-if="!orders.length" class="m-state">Зараз заявок немає</p>
            <template v-else>
                <div class="book-best">
                    <p>
                        <span class="m-muted">Найдешевший продаж</span>
                        <b class="m-price"><img src="@/assets/images/gold-coin.png" alt=""><span>{{ bestSell != null ? formatPrice(bestSell) : '—' }}</span></b>
                    </p>
                    <p>
                        <span class="m-muted">Найдорожча купівля</span>
                        <b class="m-price"><img src="@/assets/images/gold-coin.png" alt=""><span>{{ bestBuy != null ? formatPrice(bestBuy) : '—' }}</span></b>
                    </p>
                    <p v-if="bestSell != null && bestBuy != null">
                        <span class="m-muted">Різниця</span>
                        <b>{{ formatPrice(bestSell - bestBuy) }}</b>
                    </p>
                </div>
                <div class="book">
                    <div v-for="column of book" :key="column.side" class="book__side">
                        <div class="m-side" :class="`m-side--${column.side}`">
                            <i class="m-side__mark" aria-hidden="true" />
                            {{ column.label }}
                            <span class="m-side__count" :aria-label="`заявок: ${column.all.length}`">{{ column.all.length }}</span>
                        </div>
                        <p v-if="!column.all.length" class="book__empty m-muted">Заявок немає</p>
                        <template v-else>
                            <div class="book__row book__row--head">
                                <p>Ціна за 1 золото</p>
                                <p>Золота</p>
                                <p>Сума</p>
                            </div>
                            <div v-for="(order, index) of column.shown" :key="`${order.at}-${order.price}-${index}`" class="book__row" :class="{ 'book__row--alt': index % 2 === 0 }" :title="`Виставлено ${formatTime(order.at)}`">
                                <p class="m-price"><img src="@/assets/images/gold-coin.png" alt=""><span :class="amountClass(order.price)">{{ formatPrice(order.price) }}</span></p>
                                <p>{{ formatPrice(order.volume) }}<span v-if="order.start_volume > order.volume" class="book__start"> з {{ formatPrice(order.start_volume) }}</span></p>
                                <p :title="formatPrice(order.price * order.volume)">{{ formatCompact(order.price * order.volume) }}</p>
                            </div>
                            <MoreButton
                                v-if="column.all.length > ORDER_LIMIT"
                                class="book__more"
                                :label="column.hidden ? `Показати ще ${column.hidden}` : 'Згорнути'"
                                :expanded="expanded[column.side]"
                                @click="expanded[column.side] = !expanded[column.side]"
                            />
                        </template>
                    </div>
                </div>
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
                    <p v-for="key of (['side', 'at', 'volume', 'price', 'sum'] as const)" :key="key" :class="{ 'm-table__price': key === 'price' }">
                        <SortHead :label="col(key).label" :active="sort.key.value === key" :dir="sort.dir.value" @toggle="sort.toggle(key)" />
                    </p>
                </div>
                <div v-for="(fill, index) of shownFills" :key="`${fill.at}-${index}`" class="m-table__row">
                    <p data-label="Угода:"><span class="fills__side" :class="{ 'fills__side--buy': fill.side === 'buy' }"><i></i>{{ sideLabel(fill.side) }}</span></p>
                    <p class="m-table__main">{{ formatTime(fill.at) }}</p>
                    <p data-label="Золота:">{{ formatPrice(fill.volume) }}</p>
                    <p data-label="Ціна за 1 золото:" class="m-price"><img src="@/assets/images/gold-coin.png" alt=""><span :class="amountClass(fill.price)">{{ formatPrice(fill.price) }}</span></p>
                    <p data-label="Сума:" :title="formatPrice(fill.price * fill.volume)">{{ formatCompact(fill.price * fill.volume) }}</p>
                </div>
            </div>
            <MoreButton
                v-if="live.part.value?.list.length && fills.length > FILL_LIMIT"
                class="fills__more"
                :label="hiddenFills ? `Показати ще ${hiddenFills}` : 'Згорнути'"
                :expanded="fillsExpanded"
                @click="fillsExpanded = !fillsExpanded"
            />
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
        font-family: "MarketDigits", "Candara", sans-serif;
        font-size: 14px;

        b {
            font-family: "VollkornSC", sans-serif;
            font-size: 30px;
            font-weight: 400;
            color: #f8f8f8;

            img { width: 24px; height: 24px; }
        }
    }

    &__last-note { font-size: 13px; }
}

.fills .m-table__row {
    grid-template-columns: 0.9fr minmax(0, 1.2fr) 1fr 1.2fr 1fr;
}

// найкращі ціни над заявками: підпис зверху, число під ним
.book-best {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 40px;
    margin: 0 0 24px;
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 14px;

    p {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 0;
    }

    b {
        font-family: "VollkornSC", sans-serif;
        font-size: 20px;
        font-weight: 400;
        color: #f8f8f8;

        img { width: 20px; height: 20px; }
    }
}

// продаж і купівля поруч; на телефоні — одне під одним
.book {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 40px;

    @media (max-width: 767px) {
        grid-template-columns: minmax(0, 1fr);
    }

    &__side {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;

        > .m-side { margin-bottom: 6px; }
    }

    &__row {
        display: grid;
        grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 0.8fr);
        align-items: center;
        gap: 10px;
        min-height: 38px;
        padding: 4px 14px;
        border-radius: 8px;
        font-family: "MarketDigits", "Candara", sans-serif;
        font-size: 15px;
        font-variant-numeric: tabular-nums;

        &--alt { background: rgba(0, 0, 0, 0.4); }

        > p {
            margin: 0;
            min-width: 0;
            white-space: nowrap;
        }

        &--head {
            min-height: 30px;
            font-family: "VollkornSC", sans-serif;
            font-size: 13px;
            color: var(--m-muted);
        }
    }

    &__start { color: var(--m-muted); }

    &__empty {
        margin: 0;
        padding: 10px 14px;
        font-family: "MarketDigits", "Candara", sans-serif;
        font-size: 14px;
    }

    &__more { align-self: flex-start; margin: 6px 14px 0; }
}

.fills__more { margin: 12px 20px 0; }

// на телефоні заголовок картки — час, «Угода» під ним
@media (max-width: 767px) {
    .fills .m-table__main { order: -1; }
}

// ромб і підпис, як у «Продає / Скуповує»: золото — продаж, бірюза — купівля
.fills__side {
    --side: var(--m-sell);

    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--side);
    font-family: "VollkornSC", sans-serif;
    font-size: 12px;
    letter-spacing: 0.02em;
    white-space: nowrap;

    i {
        width: 5px;
        height: 5px;
        background: var(--side);
        box-shadow: 0 0 6px var(--side);
        transform: rotate(45deg);
    }

    &--buy { --side: var(--m-buy); }
}
</style>
