<!-- Вкладка «Аукціон»: відкриті лоти. Хто ставив, не показується. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Pagination from '@/components/base/Pagination.vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useLivePart } from '@/composables/useLivePart';
import { amountClass, formatLeft, formatPrice, roleName } from '@/market/format';
import type { Lot } from '@/market/types';

const PAGE_SIZE = 20

type Sort = 'ending' | 'cheap' | 'expensive' | 'name'

const live = useLivePart<Lot>('auction')
const { itemName, searchIds } = useItemCatalog()

const search = ref('')
const sort = ref<Sort>('ending')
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
    list = [...list]
    // ціна лоту для порівняння — викуп, а без нього поточна ставка
    const price = (lot: Lot) => lot.buyout || lot.bid
    switch (sort.value) {
        case 'cheap': return list.sort((a, b) => price(a) - price(b))
        case 'expensive': return list.sort((a, b) => price(b) - price(a))
        case 'name': return list.sort((a, b) => itemName(a.item_id).localeCompare(itemName(b.item_id), 'uk'))
        default: return list.sort((a, b) => a.left - b.left)
    }
})

const totalPages = computed(() => Math.ceil(filtered.value.length / PAGE_SIZE))
const visible = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

watch([search, sort], () => { page.value = 1 })
watch(totalPages, (total) => {
    if (page.value > Math.max(1, total)) page.value = Math.max(1, total)
})
</script>
<template>
    <section class="m-panel">
        <div class="m-toolbar">
            <input v-model="search" type="search" class="m-search" placeholder="Предмет або продавець" aria-label="Пошук лоту">
            <select v-model="sort" class="m-select" aria-label="Сортування">
                <option value="ending">Скоро завершаться</option>
                <option value="cheap">Спочатку дешевші</option>
                <option value="expensive">Спочатку дорожчі</option>
                <option value="name">За назвою</option>
            </select>
            <SyncBadge v-if="live.part.value" :age="live.age.value" :stale="live.isStale.value" :next-in="live.nextIn.value" :error="live.error.value" class="m-toolbar__sync" />
        </div>

        <div v-if="!live.part.value" class="m-state">
            <template v-if="live.error.value">
                <p>Не вдалося завантажити аукціон</p>
                <button type="button" class="m-link" @click="live.load">Спробувати ще раз</button>
            </template>
            <template v-else>Завантаження...</template>
        </div>
        <div v-else-if="!visible.length" class="m-state">
            {{ search.trim() ? 'Нічого не знайдено' : 'Зараз на аукціоні немає лотів' }}
        </div>
        <div v-else class="m-table lots">
            <div class="m-table__row m-table__row--head">
                <p>Предмет</p>
                <p>Кількість</p>
                <p class="m-table__price">Поточна ставка</p>
                <p class="m-table__price">Викуп</p>
                <p>Продавець</p>
                <p>Залишилось</p>
            </div>
            <div v-for="lot of visible" :key="lot.id" class="m-table__row">
                <p class="m-table__main"><ItemIcon :id="lot.item_id" /><span>{{ itemName(lot.item_id) }}</span></p>
                <p data-label="Кількість:">{{ formatPrice(lot.count) }}</p>
                <p data-label="Поточна ставка:" class="m-price">
                    <img src="@/assets/icons/coins-icon.png" alt=""><span :class="amountClass(lot.bid)">{{ formatPrice(lot.bid) }}</span>
                </p>
                <p data-label="Викуп:" class="m-price">
                    <template v-if="lot.buyout"><img src="@/assets/icons/coins-icon.png" alt=""><span :class="amountClass(lot.buyout)">{{ formatPrice(lot.buyout) }}</span></template>
                    <span v-else class="m-muted">—</span>
                </p>
                <p data-label="Продавець:" class="lots__seller">{{ roleName(lot.seller_name, lot.seller) }}</p>
                <p data-label="Залишилось:">{{ formatLeft(left(lot)) }}</p>
            </div>
        </div>

        <p class="m-note">Ціни вказано за весь лот.<template v-if="live.part.value?.more"> Показано лише перші 500 лотів.</template></p>
        <Pagination v-model:page="page" :total-pages="totalPages" class="m-pagination" />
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
