<!-- Вкладка «Аукціон»: відкриті лоти. Хто ставив, не показується. -->
<script setup lang="ts">
import Corners from '@/components/base/Corners.vue';
import { computed, ref, watch } from 'vue';
import Pagination from '@/components/base/Pagination.vue';
import ItemCopyTip from '@/components/market/ItemCopyTip.vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import DbName from '@/components/market/DbName.vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import MarketSearch from '@/components/market/MarketSearch.vue';
import SortHead from '@/components/market/SortHead.vue';
import SortSelect from '@/components/market/SortSelect.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useLivePart } from '@/composables/useLivePart';
import { useTableSort } from '@/composables/useTableSort';
import { amountClass, formatLeft, formatPrice, roleName } from '@/market/format';
import type { Lot } from '@/market/types';

const PAGE_SIZE = 20

const live = useLivePart<Lot>('auction')
const { itemName, searchIds } = useItemCatalog()

const sort = useTableSort([
    { key: 'name', label: 'Предмет', first: 'asc' },
    { key: 'count', label: 'Кількість' },
    { key: 'bid', label: 'Поточна ставка', first: 'asc' },
    { key: 'buyout', label: 'Викуп', first: 'asc' },
    { key: 'seller', label: 'Продавець', first: 'asc' },
    { key: 'left', label: 'Залишилось', first: 'asc' },
] as const, 'left')
const col = (key: typeof sort.columns[number]['key']) => sort.columns.find(c => c.key === key)!

const search = ref('')
const page = ref(1)

const left = (lot: Lot) => lot.left - live.sinceSnapshot.value

const filtered = computed(() => {
    let list = (live.part.value?.list ?? []).filter(lot => left(lot) > 0)
    const query = search.value.trim()
    if (query) {
        const ids = searchIds(query)
        const lower = query.toLowerCase()
        list = list.filter(lot => ids.has(lot.item_id) || String(lot.item_id) === query
            || itemName(lot.item_id).toLowerCase().includes(lower)
            || (lot.seller_name ?? '').toLowerCase().includes(lower))
    }
    return sort.apply(list, {
        name: lot => itemName(lot.item_id),
        count: lot => lot.count,
        bid: lot => lot.bid,
        // лоти без викупу — в кінці
        buyout: lot => lot.buyout || null,
        seller: lot => roleName(lot.seller_name, lot.seller),
        left: lot => lot.left,
    })
})

const totalPages = computed(() => Math.ceil(filtered.value.length / PAGE_SIZE))
const visible = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

watch([search, () => sort.key.value, () => sort.dir.value], () => { page.value = 1 })
watch(totalPages, (total) => {
    if (page.value > Math.max(1, total)) page.value = Math.max(1, total)
})
</script>
<template>
    <section class="m-panel">
        <Corners />
        <div class="m-toolbar">
            <MarketSearch v-model="search" placeholder="Предмет або продавець" label="Пошук лоту" />
            <SortSelect :columns="sort.columns" :sort-key="sort.key.value" :dir="sort.dir.value" @set="sort.set" />
            <SyncBadge
                v-if="live.part.value"
                :age="live.age.value"
                :stale="live.isStale.value"
                :next-in="live.nextIn.value"
                :error="live.error.value"
                class="m-toolbar__sync"
            />
        </div>

        <div v-if="!live.part.value" class="m-state">
            <template v-if="live.error.value">
                <p>Не вдалося завантажити аукціон</p>
                <button type="button" class="m-link" @click="live.load">Спробувати ще раз</button>
            </template>
            <MarketLoader v-else text="Завантажуємо лоти..." />
        </div>
        <div v-else-if="!visible.length" class="m-state">
            {{ search.trim() ? 'Нічого не знайдено' : 'Зараз на аукціоні немає лотів' }}
        </div>
        <div v-else class="m-table lots">
            <div class="m-table__row m-table__row--head">
                <p v-for="key of (['name', 'count', 'bid', 'buyout', 'seller', 'left'] as const)" :key="key" :class="{ 'm-table__price': key === 'bid' || key === 'buyout' }">
                    <SortHead :label="col(key).label" :active="sort.key.value === key" :dir="sort.dir.value" @toggle="sort.toggle(key)" />
                </p>
            </div>
            <div v-for="lot of visible" :key="lot.id" class="m-table__row">
                <p class="m-table__main">
                    <ItemIcon :id="lot.item_id" />
                    <DbName :id="lot.item_id"><ItemCopyTip :id="lot.item_id" :copies="lot.item_data ? [{ item_id: lot.item_id, item_data: lot.item_data, price: lot.buyout || lot.bid, count: lot.count }] : []">{{ itemName(lot.item_id) }}</ItemCopyTip></DbName>
                </p>
                <p data-label="Кількість:">{{ formatPrice(lot.count) }}</p>
                <p data-label="Поточна ставка:" class="m-price">
                    <img src="@/assets/icons/coins-icon.png" alt=""><span :class="amountClass(lot.bid)">{{ formatPrice(lot.bid) }}</span>
                </p>
                <p data-label="Викуп:" class="m-price">
                    <template v-if="lot.buyout"><img src="@/assets/icons/coins-icon.png" alt=""><span :class="amountClass(lot.buyout)">{{ formatPrice(lot.buyout) }}</span></template>
                    <span v-else class="m-muted">–</span>
                </p>
                <p data-label="Продавець:" class="lots__seller">{{ roleName(lot.seller_name, lot.seller) }}</p>
                <p data-label="Залишилось:">{{ formatLeft(left(lot)) }}</p>
            </div>
        </div>

        <p v-if="filtered.length" class="m-count">
            Показано {{ (page - 1) * PAGE_SIZE + 1 }}–{{ Math.min(page * PAGE_SIZE, filtered.length) }} з {{ filtered.length }}
        </p>
        <Pagination v-model:page="page" :total-pages="totalPages" class="m-pagination" />
        <p class="m-note">Ціни вказано за весь лот.<template v-if="live.part.value?.more"> Показано лише перші 500 лотів.</template></p>
    </section>
</template>
<style scoped lang="scss">
.lots .m-table__row {
    grid-template-columns: minmax(0, 2.2fr) 0.7fr 1.1fr 1.1fr 1.1fr 0.9fr;
}

.lots__seller {
    overflow: hidden;
    text-overflow: ellipsis;
}
</style>
