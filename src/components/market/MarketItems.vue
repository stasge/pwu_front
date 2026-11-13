<!-- Вкладка «Товари»: що продають і скуповують просто зараз у котах і комісійних магазинах, згруповано за предметом. -->
<script setup lang="ts">
import Corners from '@/components/base/Corners.vue';
import { computed, ref, watch } from 'vue';
import Pagination from '@/components/base/Pagination.vue';
import FavoriteStar from '@/components/market/FavoriteStar.vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import MoreButton from '@/components/market/MoreButton.vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import PriceLine from '@/components/market/PriceLine.vue';
import SortHead from '@/components/market/SortHead.vue';
import SourceIcon from '@/components/market/SourceIcon.vue';
import SortSelect from '@/components/market/SortSelect.vue';
import StallPlace from '@/components/market/StallPlace.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useLivePart } from '@/composables/useLivePart';
import { useMarketFavorites } from '@/composables/useMarketFavorites';
import { useTableSort } from '@/composables/useTableSort';
import { getItemStats } from '@/market/api';
import { amountClass, formatPrice, roleName } from '@/market/format';
import type { Good, ItemStats, Shop, Stall, StallSide } from '@/market/types';

const PAGE_SIZE = 15

type Source = 'stalls' | 'shops'

interface Offer {
    source: Source
    roleid: number
    owner: string
    /** вивіска кота / «Комісійний магазин» */
    title: string
    /** кіт (для координат), для магазину null */
    stall: Stall | null
    item: Good
}

/** Пропозиції одного власника (кіт або комісійка) на один предмет, зведені в рядок: кількість сумується, ціна — від і до. */
interface OwnerOffer {
    source: Source
    roleid: number
    owner: string
    title: string
    stall: Stall | null
    count: number
    minPrice: number
    maxPrice: number
}

interface ItemGroup {
    item_id: number
    name: string
    /** по рядку на кожного власника в кожному джерелі */
    offers: OwnerOffer[]
    /** найкраща для гравця ціна: мінімальна на продажу, максимальна на скупці */
    best: number
    total: number
}

const emit = defineEmits<{ (e: 'open-owner', tab: Source, roleid: number): void }>()

const stalls = useLivePart<Stall>('stalls')
const shops = useLivePart<Shop>('shops')
const { itemName, searchIds } = useItemCatalog()

const { favoriteIds } = useMarketFavorites()

const side = ref<StallSide>('sell')
/** показувати лише обрані предмети, навіть ті, яких зараз ніхто не пропонує */
const onlyFavorites = ref(false)
/** пошук; батьківська сторінка може його задати (клік по найходовішому товару) */
const search = defineModel<string>('query', { default: '' })
const sort = useTableSort([
    { key: 'name', label: 'Предмет', first: 'asc' },
    { key: 'price', label: 'Ціна', first: 'asc' },
    { key: 'total', label: 'Кількість' },
    { key: 'offers', label: 'Пропозицій' },
] as const, 'name')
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
        stall,
        item,
    }))),
    ...(shops.part.value?.list ?? []).flatMap(shop => shop.items.map(item => ({
        source: 'shops' as const,
        roleid: shop.roleid,
        owner: roleName(shop.name, shop.roleid),
        title: 'Комісійний магазин',
        stall: null,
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
        // кілька позицій одного предмета в того самого власника — один рядок
        let owned = group.offers.find(o => o.source === offer.source && o.roleid === offer.roleid)
        if (!owned) {
            owned = {
                source: offer.source,
                roleid: offer.roleid,
                owner: offer.owner,
                title: offer.title,
                stall: offer.stall,
                count: 0,
                minPrice: item.price,
                maxPrice: item.price,
            }
            group.offers.push(owned)
        }
        owned.count += item.count
        owned.minPrice = Math.min(owned.minPrice, item.price)
        owned.maxPrice = Math.max(owned.maxPrice, item.price)
        group.total += item.count
        group.best = side.value === 'sell' ? Math.min(group.best, item.price) : Math.max(group.best, item.price)
    }
    for (const group of byItem.values()) {
        // продаж — від найдешевшого, скупка — від найдорожчого
        group.offers.sort((a, b) => side.value === 'sell' ? a.minPrice - b.minPrice : b.maxPrice - a.maxPrice)
    }
    return [...byItem.values()]
})

const filtered = computed(() => {
    const query = search.value.trim()
    let list = groups.value
    if (onlyFavorites.value) {
        const byId = new Map(groups.value.map(group => [group.item_id, group]))
        list = favoriteIds.value.map(id => byId.get(id)
            ?? { item_id: id, name: itemName(id), offers: [], best: Number.NaN, total: 0 })
    }
    if (query) {
        const ids = searchIds(query)
        const lower = query.toLowerCase()
        list = list.filter(group => ids.has(group.item_id) || String(group.item_id) === query || group.name.toLowerCase().includes(lower))
    }
    const sorted = sort.apply(list, {
        name: group => group.name,
        price: group => group.best,
        total: group => group.total,
        offers: group => group.offers.length,
    })
    // предмети без пропозицій (лише в обраному) завжди в кінці
    return [...sorted.filter(group => group.offers.length), ...sorted.filter(group => !group.offers.length)]
})

const totalPages = computed(() => Math.ceil(filtered.value.length / PAGE_SIZE))
const visible = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

watch([side, search, () => sort.key.value, () => sort.dir.value, onlyFavorites], () => {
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

// Пропозиції розкритого предмета: перші OFFERS_LIMIT, решта під «Показати ще»
const OFFERS_LIMIT = 5
const allOffers = ref(false)
watch(openedId, () => { allOffers.value = false })
const shownOffers = (group: ItemGroup) => allOffers.value ? group.offers : group.offers.slice(0, OFFERS_LIMIT)

const retry = () => {
    stalls.load()
    shops.load()
}
</script>
<template>
    <section class="m-panel">
        <Corners />
        <div class="m-toolbar">
            <div class="m-switch side-switch" role="group" aria-label="Тип пропозицій">
                <button type="button" :class="{ active: side === 'sell' }" @click="side = 'sell'">Продають</button>
                <button type="button" :class="{ active: side === 'buy' }" @click="side = 'buy'">Скуповують</button>
            </div>
            <button
                type="button"
                class="fav-toggle"
                :class="{ 'fav-toggle--active': onlyFavorites }"
                :aria-pressed="onlyFavorites"
                @click="onlyFavorites = !onlyFavorites"
            >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z" /></svg>
                <!-- на телефоні лише іконка, щоб кнопка вмістилась у рядок із «Продають / Скуповують» -->
                <span class="fav-toggle__label">Обране</span>
                <span v-if="favoriteIds.length" class="fav-toggle__count">{{ favoriteIds.length }}</span>
            </button>
            <input v-model="search" type="search" class="m-search" placeholder="Назва або ID предмета" aria-label="Пошук предмета">
            <SortSelect :columns="sort.columns" :sort-key="sort.key.value" :dir="sort.dir.value" @set="sort.set" />
            <SyncBadge v-if="loaded" :age="age" :stale="stale" :next-in="Math.max(stalls.nextIn.value, shops.nextIn.value)" :error="stalls.error.value || shops.error.value" class="m-toolbar__sync" />
        </div>

        <div v-if="!loaded" class="m-state">
            <template v-if="failed">
                <p>Не вдалося завантажити пропозиції</p>
                <button type="button" class="m-link" @click="retry">Спробувати ще раз</button>
            </template>
            <MarketLoader v-else text="Завантажуємо пропозиції..." />
        </div>
        <div v-else-if="!visible.length" class="m-state">
            <template v-if="onlyFavorites && !favoriteIds.length">
                Обраних предметів ще немає. Натисніть зірочку біля предмета, щоб стежити за ним тут.
            </template>
            <template v-else>
                {{ search.trim() ? 'Такого предмета зараз немає ні в котах, ні в комісійних магазинах' : 'Зараз немає жодної пропозиції' }}
            </template>
        </div>
        <div v-else class="items">
            <div class="items__row items__row--head">
                <p class="items__head-name">
                    <SortHead label="Предмет" :active="sort.key.value === 'name'" :dir="sort.dir.value" @toggle="sort.toggle('name')" />
                </p>
                <p class="items__price-head">
                    <SortHead :label="side === 'sell' ? 'Ціна від' : 'Ціна до'" :active="sort.key.value === 'price'" :dir="sort.dir.value" @toggle="sort.toggle('price')" />
                </p>
                <p><SortHead label="Кількість" :active="sort.key.value === 'total'" :dir="sort.dir.value" @toggle="sort.toggle('total')" /></p>
                <p><SortHead label="Пропозицій" :active="sort.key.value === 'offers'" :dir="sort.dir.value" @toggle="sort.toggle('offers')" /></p>
            </div>
            <div v-for="group of visible" :key="group.item_id" class="items__group" :class="{ 'items__group--open': openedId === group.item_id }">
                <div class="items__line">
                    <FavoriteStar :id="group.item_id" :name="group.name" class="items__star" />
                    <button type="button" class="items__row" :aria-expanded="openedId === group.item_id" @click="toggle(group.item_id)">
                        <span class="items__name">
                            <ItemIcon :id="group.item_id" />
                            <span>{{ group.name }}</span>
                        </span>
                        <template v-if="group.offers.length">
                            <span class="m-price" data-label="Ціна:">
                                <img src="@/assets/icons/coins-icon.png" alt=""><span :class="amountClass(group.best)">{{ formatPrice(group.best) }}</span>
                            </span>
                            <span data-label="Кількість:">{{ formatPrice(group.total) }}</span>
                            <span data-label="Пропозицій:">{{ group.offers.length }}</span>
                        </template>
                        <span v-else class="items__absent">{{ side === 'sell' ? 'Зараз ніхто не продає' : 'Зараз ніхто не скуповує' }}</span>
                    </button>
                </div>

                <div v-if="openedId === group.item_id" class="items__details">
                    <p v-if="!group.offers.length" class="m-muted offers__none">Пропозицій зараз немає. Праворуч — ціни за останні 30 днів.</p>
                    <div v-else class="offers">
                        <div v-for="offer of shownOffers(group)" :key="`${offer.source}-${offer.roleid}`" class="offers__row">
                            <div class="offers__stall">
                                <button type="button" class="m-link" @click="emit('open-owner', offer.source, offer.roleid)">
                                    {{ offer.title }}
                                </button>
                                <span class="m-muted">
                                    <SourceIcon :source="offer.source" :size="16" with-label class="offers__source" /><span class="offers__sep">·</span>
                                    {{ offer.owner }}<template v-if="offer.stall"> · <StallPlace :stall="offer.stall" /></template>
                                </span>
                            </div>
                            <span class="offers__count">{{ formatPrice(offer.count) }} шт.</span>
                            <span class="m-price">
                                <img src="@/assets/icons/coins-icon.png" alt="">
                                <span :class="amountClass(offer.minPrice)">{{ formatPrice(offer.minPrice) }}</span>
                                <template v-if="offer.maxPrice !== offer.minPrice">
                                    <span class="offers__dash">–</span>
                                    <span :class="amountClass(offer.maxPrice)">{{ formatPrice(offer.maxPrice) }}</span>
                                </template>
                            </span>
                        </div>
                        <MoreButton
                            v-if="group.offers.length > OFFERS_LIMIT"
                            class="offers__more"
                            :label="allOffers ? 'Згорнути' : `Показати ще ${group.offers.length - OFFERS_LIMIT}`"
                            :expanded="allOffers"
                            @click="allOffers = !allOffers"
                        />
                    </div>

                    <div class="history">
                        <h3 class="history__title">Ціна продажів за 30 днів</h3>
                        <MarketLoader v-if="statsLoading" text="Завантажуємо історію цін..." compact />
                        <p v-else-if="statsError" class="m-muted">Не вдалося завантажити історію цін.</p>
                        <template v-else-if="stats?.daily.length">
                            <div class="history__figures">
                                <p v-if="stats.sold_price != null">
                                    <span class="m-muted">Купують у середньому за</span>
                                    <b :class="amountClass(stats.sold_price)">{{ formatPrice(stats.sold_price) }}</b>
                                </p>
                                <p v-if="stats.ask_price != null">
                                    <span class="m-muted">Просять у середньому</span>
                                    <b :class="amountClass(stats.ask_price)">{{ formatPrice(stats.ask_price) }}</b>
                                </p>
                            </div>
                            <PriceLine :points="stats.daily" />
                        </template>
                        <p v-else class="m-muted">За останні 30 днів цей предмет не продавали.</p>
                    </div>
                </div>
            </div>
        </div>

        <p v-if="filtered.length" class="m-count">
            Показано {{ (page - 1) * PAGE_SIZE + 1 }}–{{ Math.min(page * PAGE_SIZE, filtered.length) }} з {{ filtered.length }}
        </p>
        <p v-if="cut" class="m-note">Показано лише перші 500 котів і 500 магазинів.</p>
        <Pagination v-model:page="page" :total-pages="totalPages" class="m-pagination" />
    </section>
</template>
<style scoped lang="scss">
.items {
    margin-top: 10px;

    // зірочка ліворуч від рядка; у заголовку на її місці відступ
    &__line {
        position: relative;
        display: flex;
        align-items: center;

        .items__row { flex: 1; min-width: 0; padding-left: 4px; }
    }

    &__star {
        margin-left: 10px;
    }

    &__head-name {
        padding-left: 42px;
    }

    &__absent {
        grid-column: 2 / -1;
        text-align: left;
        color: rgba(248, 248, 248, 0.45);
        font-size: 14px;
    }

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

        &__line .items__row { padding-left: 14px; padding-right: 44px; }

        &__star {
            position: absolute;
            top: 10px;
            right: 8px;
            margin: 0;
            z-index: 1;
        }

        &__head-name { padding-left: 0; }

        &__absent { grid-column: auto; }

        &__details {
            grid-template-columns: 1fr;
            gap: 24px;
            padding: 4px 14px 20px;
        }
    }
}

// На телефоні «Продають / Скуповують» і зірочка «Обране» — в один рядок
@media (max-width: 767px) {
    .side-switch {
        flex: 1 1 0;
        min-width: 0;

        button {
            flex: 1 1 0;
            min-width: 0;
            padding: 0 6px;
            font-size: 15px;
        }
    }
}

.fav-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 40px;
    padding: 0 14px;

    @media (max-width: 767px) {
        flex-shrink: 0;
        padding: 0 11px;

        .fav-toggle__label {
            // лишається для читалок екрана, візуально прихована
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip: rect(0 0 0 0);
            white-space: nowrap;
        }
    }
    border: 1px solid rgba(248, 248, 248, 0.1);
    border-radius: 5px;
    background: rgba(0, 0, 0, 0.4);
    color: rgba(248, 248, 248, 0.7);
    font-family: "VollkornSC", sans-serif;
    font-size: 16px;
    transition: color 0.2s ease, border-color 0.2s ease;

    svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.6;
        stroke-linejoin: round;
    }

    &:hover { color: #f8f8f8; }

    &--active {
        border-color: rgba(251, 210, 152, 0.5);
        color: #fbd298;

        svg { fill: #fbd298; }
    }

    &__count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        border-radius: 99px;
        background: rgba(251, 210, 152, 0.15);
        color: #fbd298;
        font-family: "VollkornSC", sans-serif;
        font-size: 12px;
        text-align: center;
        line-height: normal;
    }
}

.offers__none {
    margin: 0;
    font-family: "Candara", sans-serif;
    font-size: 14px;
}

.offers {
    display: flex;
    flex-direction: column;
    align-self: start;
    font-family: "Candara", sans-serif;
    font-size: 14px;

    &__more {
        align-self: flex-start;
        margin-top: 10px;
    }

    &__source {
        transform: translateY(-1px);
    }

    &__sep {
        margin: 0 4px;
    }

    &__dash {
        color: rgba(248, 248, 248, 0.45);
    }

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
