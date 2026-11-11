<!-- Вкладка «Товари»: що продають і скуповують просто зараз у котах і комісійних магазинах, згруповано за предметом. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Pagination from '@/components/base/Pagination.vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import PriceLine from '@/components/market/PriceLine.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useLivePart } from '@/composables/useLivePart';
import { getItemStats } from '@/market/api';
import { formatPrice, roleName, stallPlace } from '@/market/format';
import type { Good, ItemStats, Shop, Stall, StallSide } from '@/market/types';

const PAGE_SIZE = 15

type Sort = 'name' | 'cheap' | 'expensive' | 'offers'
type Source = 'stalls' | 'shops'

interface Offer {
    source: Source
    roleid: number
    owner: string
    /** вивіска кота / «Комісійний магазин» */
    title: string
    /** координати кота, для магазину порожньо */
    place: string
    item: Good
}

interface ItemGroup {
    item_id: number
    name: string
    offers: Offer[]
    /** найкраща для гравця ціна: мінімальна на продажу, максимальна на скупці */
    best: number
    total: number
}

const emit = defineEmits<{ (e: 'open-owner', tab: Source, roleid: number): void }>()

const stalls = useLivePart<Stall>('stalls')
const shops = useLivePart<Shop>('shops')
const { itemName, searchIds } = useItemCatalog()

const side = ref<StallSide>('sell')
const search = ref('')
const sort = ref<Sort>('name')
const page = ref(1)
const openedId = ref<number | null>(null)

const loaded = computed(() => !!stalls.part.value || !!shops.part.value)
const failed = computed(() => !loaded.value && stalls.error.value && shops.error.value)
// для позначки свіжості — найстаріший із двох списків
const age = computed(() => {
    const ages = [stalls.age.value, shops.age.value].filter((a): a is number => a != null)
    return ages.length ? Math.max(...ages) : null
})
const stale = computed(() => stalls.isStale.value || shops.isStale.value)
const cut = computed(() => !!stalls.part.value?.more || !!shops.part.value?.more)

const offers = computed<Offer[]>(() => [
    ...(stalls.part.value?.list ?? []).flatMap(stall => stall.items.map(item => ({
        source: 'stalls' as const,
        roleid: stall.roleid,
        owner: roleName(stall.name, stall.roleid),
        title: stall.title || 'Без вивіски',
        place: stallPlace(stall),
        item,
    }))),
    ...(shops.part.value?.list ?? []).flatMap(shop => shop.items.map(item => ({
        source: 'shops' as const,
        roleid: shop.roleid,
        owner: roleName(shop.name, shop.roleid),
        title: 'Комісійний магазин',
        place: '',
        item,
    }))),
])

const groups = computed(() => {
    const byItem = new Map<number, ItemGroup>()
    for (const offer of offers.value) {
        const { item } = offer
        if (item.side !== side.value) continue
        let group = byItem.get(item.item_id)
        if (!group) {
            group = { item_id: item.item_id, name: itemName(item.item_id), offers: [], best: item.price, total: 0 }
            byItem.set(item.item_id, group)
        }
        group.offers.push(offer)
        group.total += item.count
        group.best = side.value === 'sell' ? Math.min(group.best, item.price) : Math.max(group.best, item.price)
    }
    for (const group of byItem.values()) {
        group.offers.sort((a, b) => side.value === 'sell' ? a.item.price - b.item.price : b.item.price - a.item.price)
    }
    return [...byItem.values()]
})

const filtered = computed(() => {
    const query = search.value.trim()
    let list = groups.value
    if (query) {
        const ids = searchIds(query)
        const lower = query.toLowerCase()
        list = list.filter(group => ids.has(group.item_id) || String(group.item_id) === query || group.name.toLowerCase().includes(lower))
    }
    list = [...list]
    switch (sort.value) {
        case 'cheap': return list.sort((a, b) => a.best - b.best)
        case 'expensive': return list.sort((a, b) => b.best - a.best)
        case 'offers': return list.sort((a, b) => b.offers.length - a.offers.length)
        default: return list.sort((a, b) => a.name.localeCompare(b.name, 'uk'))
    }
})

const totalPages = computed(() => Math.ceil(filtered.value.length / PAGE_SIZE))
const visible = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

watch([side, search, sort], () => {
    page.value = 1
    openedId.value = null
})
watch(page, () => { openedId.value = null })
// після автооновлення сторінок може стати менше
watch(totalPages, (total) => {
    if (page.value > Math.max(1, total)) page.value = Math.max(1, total)
})

// Історія цін розкритого предмета
const stats = ref<ItemStats | null>(null)
const statsLoading = ref(false)
const statsError = ref(false)
const statsCache = new Map<number, ItemStats>()

watch(openedId, async (id) => {
    stats.value = id == null ? null : statsCache.get(id) ?? null
    statsError.value = false
    if (id == null || stats.value) return
    statsLoading.value = true
    try {
        const loaded = await getItemStats(id)
        statsCache.set(id, loaded)
        if (openedId.value === id) stats.value = loaded
    } catch {
        if (openedId.value === id) statsError.value = true
    } finally {
        if (openedId.value === id) statsLoading.value = false
    }
})

const toggle = (id: number) => {
    openedId.value = openedId.value === id ? null : id
}

const retry = () => {
    stalls.load()
    shops.load()
}
</script>
<template>
    <section class="m-panel">
        <div class="m-toolbar">
            <div class="m-switch" role="group" aria-label="Тип пропозицій">
                <button type="button" :class="{ active: side === 'sell' }" @click="side = 'sell'">Продають</button>
                <button type="button" :class="{ active: side === 'buy' }" @click="side = 'buy'">Скуповують</button>
            </div>
            <input v-model="search" type="search" class="m-search" placeholder="Назва або ID предмета" aria-label="Пошук предмета">
            <select v-model="sort" class="m-select" aria-label="Сортування">
                <option value="name">За назвою</option>
                <option value="cheap">Спочатку дешевші</option>
                <option value="expensive">Спочатку дорожчі</option>
                <option value="offers">Більше пропозицій</option>
            </select>
            <SyncBadge v-if="loaded" :age="age" :stale="stale" :next-in="Math.max(stalls.nextIn.value, shops.nextIn.value)" :error="stalls.error.value || shops.error.value" class="m-toolbar__sync" />
        </div>

        <div v-if="!loaded" class="m-state">
            <template v-if="failed">
                <p>Не вдалося завантажити пропозиції</p>
                <button type="button" class="m-link" @click="retry">Спробувати ще раз</button>
            </template>
            <template v-else>Завантаження...</template>
        </div>
        <div v-else-if="!visible.length" class="m-state">
            {{ search.trim() ? 'Такого предмета зараз немає ні в котах, ні в комісійних магазинах' : 'Зараз немає жодної пропозиції' }}
        </div>
        <div v-else class="items">
            <div class="items__row items__row--head">
                <p>Предмет</p>
                <p class="items__price-head">{{ side === 'sell' ? 'Ціна від' : 'Ціна до' }}</p>
                <p>Кількість</p>
                <p>Пропозицій</p>
            </div>
            <div v-for="group of visible" :key="group.item_id" class="items__group" :class="{ 'items__group--open': openedId === group.item_id }">
                <button type="button" class="items__row" :aria-expanded="openedId === group.item_id" @click="toggle(group.item_id)">
                    <span class="items__name">
                        <ItemIcon :id="group.item_id" />
                        <span>{{ group.name }}</span>
                    </span>
                    <span class="m-price" data-label="Ціна:">
                        <img src="@/assets/icons/coins-icon.jpg" alt="">{{ formatPrice(group.best) }}
                    </span>
                    <span data-label="Кількість:">{{ formatPrice(group.total) }}</span>
                    <span data-label="Пропозицій:">{{ group.offers.length }}</span>
                </button>

                <div v-if="openedId === group.item_id" class="items__details">
                    <div class="offers">
                        <div v-for="offer of group.offers" :key="`${offer.source}-${offer.roleid}-${offer.item.pos}`" class="offers__row">
                            <div class="offers__stall">
                                <button type="button" class="m-link" @click="emit('open-owner', offer.source, offer.roleid)">
                                    {{ offer.title }}
                                </button>
                                <span class="m-muted">
                                    <span class="m-source" :class="`m-source--${offer.source}`">{{ offer.source === 'stalls' ? 'кіт' : 'комісійка' }}</span>
                                    {{ offer.owner }}<template v-if="offer.place"> · {{ offer.place }}</template>
                                </span>
                            </div>
                            <span class="offers__count">{{ formatPrice(offer.item.count) }} шт.</span>
                            <span class="m-price">
                                <img src="@/assets/icons/coins-icon.jpg" alt="">{{ formatPrice(offer.item.price) }}
                            </span>
                        </div>
                    </div>

                    <div class="history">
                        <h3 class="history__title">Ціна продажів за 30 днів</h3>
                        <p v-if="statsLoading" class="m-muted">Завантаження...</p>
                        <p v-else-if="statsError" class="m-muted">Не вдалося завантажити історію цін.</p>
                        <template v-else-if="stats?.daily.length">
                            <div class="history__figures">
                                <p v-if="stats.sold_price != null">
                                    <span class="m-muted">Купують у середньому за</span>
                                    <b>{{ formatPrice(stats.sold_price) }}</b>
                                </p>
                                <p v-if="stats.ask_price != null">
                                    <span class="m-muted">Просять у котах у середньому</span>
                                    <b>{{ formatPrice(stats.ask_price) }}</b>
                                </p>
                            </div>
                            <PriceLine :points="stats.daily" />
                        </template>
                        <p v-else class="m-muted">За останні 30 днів цей предмет не продавали.</p>
                    </div>
                </div>
            </div>
        </div>

        <p v-if="cut" class="m-note">Показано лише перші 500 котів і 500 магазинів.</p>
        <Pagination v-model:page="page" :total-pages="totalPages" class="m-pagination" />
    </section>
</template>
<style scoped lang="scss">
.items {
    margin-top: 10px;

    &__row {
        display: grid;
        grid-template-columns: minmax(0, 2.4fr) 1.2fr 1fr 0.7fr;
        align-items: center;
        gap: 10px;
        width: 100%;
        min-height: 54px;
        padding: 8px 20px;
        border: none;
        border-radius: 10px;
        background: none;
        color: #f8f8f8;
        font-family: "Candara", sans-serif;
        font-size: 15px;
        text-align: right;
        font-variant-numeric: tabular-nums;

        > :first-child { text-align: left; }
        // ціни вирівняні ліворуч, щоб розряди стояли одне під одним
        > .m-price { justify-content: flex-start; }
        .items__price-head { text-align: left; }

        &--head {
            min-height: 44px;
            font-family: "VollkornSC", sans-serif;
            font-size: 16px;
            color: rgba(248, 248, 248, 0.55);

            p { margin: 0; }
        }
    }

    &__group {
        border-radius: 10px;

        &:nth-child(odd) { background: rgba(0, 0, 0, 0.4); }

        > .items__row:hover { background: rgba(248, 248, 248, 0.05); }

        &--open {
            background: rgba(251, 210, 152, 0.06) !important;
            outline: 1px solid rgba(251, 210, 152, 0.2);
        }
    }

    &__name {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        font-size: 16px;

        span:last-child { overflow-wrap: anywhere; }
    }

    &__details {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 30px;
        padding: 10px 20px 24px;
    }

    @media (max-width: 767px) {
        &__row {
            grid-template-columns: 1fr;
            gap: 8px;
            padding: 14px;
            text-align: left;

            &--head { display: none; }

            > [data-label] {
                display: flex;
                justify-content: space-between;

                &::before {
                    content: attr(data-label);
                    color: rgba(248, 248, 248, 0.4);
                }
            }

            > .m-price {
                justify-content: space-between;

                img { margin-left: auto; }
            }
        }

        &__details {
            grid-template-columns: 1fr;
            gap: 24px;
            padding: 4px 14px 20px;
        }
    }
}

.offers {
    display: flex;
    flex-direction: column;
    align-self: start;
    max-height: 280px;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: rgba(248, 248, 248, 0.35) transparent;
    font-family: "Candara", sans-serif;
    font-size: 14px;

    &__row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto auto;
        align-items: center;
        gap: 16px;
        padding: 10px 6px 10px 0;
        border-bottom: 1px solid rgba(248, 248, 248, 0.08);

        &:last-child { border-bottom: none; }
    }

    &__stall {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        min-width: 0;
        font-size: 13px;
    }

    &__count {
        white-space: nowrap;
        color: rgba(248, 248, 248, 0.8);
    }
}

.history {
    min-width: 0;
    font-family: "Candara", sans-serif;
    font-size: 14px;

    &__title {
        margin: 0 0 12px;
        font-family: "VollkornSC", sans-serif;
        font-size: 16px;
        font-weight: 400;
        color: #f8f8f8;
    }

    &__figures {
        display: flex;
        flex-wrap: wrap;
        gap: 10px 30px;
        margin-bottom: 16px;

        p {
            display: flex;
            flex-direction: column;
            gap: 2px;
            margin: 0;
        }

        b {
            font-size: 20px;
            font-weight: 400;
            color: #f8f8f8;
            font-variant-numeric: tabular-nums;
        }
    }
}
</style>
