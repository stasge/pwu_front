<!-- Вкладка «Товари»: що продають і скуповують просто зараз у котах, комісійних магазинах і на аукціоні, згруповано за предметом. -->
<script setup lang="ts">
import Corners from '@/components/base/Corners.vue';
import { computed, ref, watch } from 'vue';
import Pagination from '@/components/base/Pagination.vue';
import FavoriteStar from '@/components/market/FavoriteStar.vue';
import ItemCopyTip from '@/components/market/ItemCopyTip.vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import DbLink from '@/components/market/DbLink.vue';
import MarketFilters from '@/components/market/MarketFilters.vue';
import MoreButton from '@/components/market/MoreButton.vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import MarketSearch from '@/components/market/MarketSearch.vue';
import PriceLine from '@/components/market/PriceLine.vue';
import SortHead from '@/components/market/SortHead.vue';
import SourceIcon from '@/components/market/SourceIcon.vue';
import SortSelect from '@/components/market/SortSelect.vue';
import StallPlace from '@/components/market/StallPlace.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useGoodsFilter } from '@/composables/useGoodsFilter';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useItemRefine } from '@/composables/useItemRefine';
import { useLivePart } from '@/composables/useLivePart';
import { useMarketFavorites } from '@/composables/useMarketFavorites';
import { useTableSort } from '@/composables/useTableSort';
import { getItemStats } from '@/market/api';
import { amountClass, formatLeft, formatPrice, roleName } from '@/market/format';
import {
    CATEGORY_LABELS, CLASS_OPTIONS, COLOR_OPTIONS, GENDER_OPTIONS, emptyRange, hasCopyFilter, inRange, isRangeSet, matchFacts, matchOffer,
    type FilterGroup, type GoodsFilter, type Range,
} from '@/market/goodsFilter';
import type { Good, ItemCopy, ItemStats, Lot, Shop, Stall, StallSide } from '@/market/types';

const PAGE_SIZE = 15

type Source = 'stalls' | 'shops' | 'auction'

interface Offer {
    source: Source
    roleid: number
    owner: string
    /** вивіска кота / «Комісійний магазин» / «Лот аукціону» */
    title: string
    /** кіт (для координат), для магазину й аукціону null */
    stall: Stall | null
    /** лот аукціону; item для нього — той самий лот із ціною за 1 шт. */
    lot: Lot | null
    /** у лоту немає викупу: ціна — поточна ставка, її ще можуть перебити */
    bid: boolean
    item: Good
}

/**
 * Пропозиції одного власника (кіт або комісійка) на один предмет, зведені в рядок: кількість сумується, ціна — від і до.
 * Кожен лот аукціону — окремим рядком.
 */
interface OwnerOffer {
    key: string
    source: Source
    roleid: number
    owner: string
    title: string
    stall: Stall | null
    lot: Lot | null
    bid: boolean
    count: number
    minPrice: number
    maxPrice: number
    /** позиції з item_data — у кожної свої заточка, камені, аддони */
    copies: ItemCopy[]
}

interface ItemGroup {
    /** id предмета, а для екземпляра з підказкою — ще й власник і позиція: такі не зводяться разом */
    key: string
    item_id: number
    name: string
    /** по рядку на кожного власника в кожному джерелі */
    offers: OwnerOffer[]
    /** найкраща для гравця ціна: мінімальна на продажу, максимальна на скупці; ставки аукціону — лише якщо інших цін немає */
    best: number
    /** best — ставка аукціону (твердої ціни немає) */
    bidOnly?: boolean
    total: number
}

const emit = defineEmits<{
    (e: 'open-owner', tab: 'stalls' | 'shops', roleid: number): void
    (e: 'open-auction'): void
}>()

const stalls = useLivePart<Stall>('stalls')
const shops = useLivePart<Shop>('shops')
const auction = useLivePart<Lot>('auction')
const { itemName, searchIds } = useItemCatalog()
const { hasDetails, describeOf } = useItemRefine()
const goodsFilter = useGoodsFilter()
const { filter } = goodsFilter
const filtersOpen = ref(false)

/** усі екземпляри предмета з item_data в усіх власників — для підказки на назві рядка */
const groupCopies = (group: ItemGroup) => group.offers.flatMap(offer => offer.copies)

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
/** ключ розкритого рядка (ItemGroup.key) */
const openedKey = ref<string | null>(null)
/** id предмета розкритого рядка — для історії цін */
const openedId = computed(() => openedKey.value == null ? null : Number(openedKey.value.split('#')[0]))

const parts = [stalls, shops, auction]
const loaded = computed(() => parts.some(p => !!p.part.value))
const failed = computed(() => !loaded.value && parts.every(p => p.error.value))
// для позначки свіжості — найстаріший зі списків
const age = computed(() => {
    const ages = parts.map(p => p.age.value).filter((a): a is number => a != null)
    return ages.length ? Math.max(...ages) : null
})
const stale = computed(() => parts.some(p => p.isStale.value))
const cut = computed(() => parts.some(p => !!p.part.value?.more))
const nextIn = computed(() => Math.max(...parts.map(p => p.nextIn.value)))
const liveError = computed(() => parts.some(p => p.error.value))

/** секунд до кінця лоту зараз */
const lotLeft = (lot: Lot) => lot.left - auction.sinceSnapshot.value

const offers = computed<Offer[]>(() => [
    ...(stalls.part.value?.list ?? []).flatMap(stall => stall.items.map(item => ({
        source: 'stalls' as const,
        roleid: stall.roleid,
        owner: roleName(stall.name, stall.roleid),
        title: stall.title || 'Без вивіски',
        stall,
        lot: null,
        bid: false,
        item,
    }))),
    ...(shops.part.value?.list ?? []).flatMap(shop => shop.items.map(item => ({
        source: 'shops' as const,
        roleid: shop.roleid,
        owner: roleName(shop.name, shop.roleid),
        title: 'Комісійний магазин',
        stall: null,
        lot: null,
        bid: false,
        item,
    }))),
    // аукціон: ціна за весь лот -> за 1 шт.; без викупу — поточна ставка
    ...(auction.part.value?.list ?? []).filter(lot => lot.count > 0 && lotLeft(lot) > 0).map(lot => ({
        source: 'auction' as const,
        roleid: lot.seller,
        owner: roleName(lot.seller_name, lot.seller),
        title: 'Лот аукціону',
        stall: null,
        lot,
        bid: !lot.buyout,
        item: {
            side: 'sell' as const,
            pos: lot.id,
            item_id: lot.item_id,
            count: lot.count,
            price: Math.round((lot.buyout || lot.bid) / lot.count),
            item_data: lot.item_data,
        },
    })),
])

/** рядки списку з позицій, що підходять під умови фільтра до позицій (джерело, ціна, екземпляр) */
const buildGroups = (f: GoodsFilter) => {
    const byItem = new Map<string, ItemGroup>()
    const byCopy = hasCopyFilter(f)
    for (const offer of offers.value) {
        const { item } = offer
        if (item.side !== side.value) continue
        if (!matchOffer(offer.source, item.price, byCopy ? describeOf(item.item_id, item.item_data) : null, f)) continue
        // екземпляр із підказкою (своя заточка, камені) — окремим рядком
        const single = !!item.item_data && hasDetails({ item_id: item.item_id, item_data: item.item_data })
        const key = single ? `${item.item_id}#${offer.source}-${offer.roleid}-${item.pos}` : String(item.item_id)
        let group = byItem.get(key)
        if (!group) {
            group = { key, item_id: item.item_id, name: itemName(item.item_id), offers: [], best: Number.NaN, total: 0 }
            byItem.set(key, group)
        }
        // кілька позицій одного предмета в того самого власника — один рядок; лот аукціону — завжди окремо
        const ownerKey = offer.lot ? `auction-${offer.lot.id}` : `${offer.source}-${offer.roleid}`
        let owned = group.offers.find(o => o.key === ownerKey)
        if (!owned) {
            owned = {
                key: ownerKey,
                source: offer.source,
                roleid: offer.roleid,
                owner: offer.owner,
                title: offer.title,
                stall: offer.stall,
                lot: offer.lot,
                bid: offer.bid,
                count: 0,
                minPrice: item.price,
                maxPrice: item.price,
                copies: [],
            }
            group.offers.push(owned)
        }
        owned.count += item.count
        if (item.item_data) owned.copies.push({ item_id: item.item_id, item_data: item.item_data, price: item.price, count: item.count })
        owned.minPrice = Math.min(owned.minPrice, item.price)
        owned.maxPrice = Math.max(owned.maxPrice, item.price)
        group.total += item.count
        if (!offer.bid) {
            const best = Number.isNaN(group.best) ? item.price : group.best
            group.best = side.value === 'sell' ? Math.min(best, item.price) : Math.max(best, item.price)
        }
    }
    for (const group of byItem.values()) {
        // ставку показуємо, лише коли твердої ціни немає
        if (Number.isNaN(group.best)) {
            group.best = Math.min(...group.offers.map(o => o.minPrice))
            group.bidOnly = true
        }
        // продаж — від найдешевшого, скупка — від найдорожчого; ставки аукціону — після твердих цін
        group.offers.sort((a, b) => Number(a.bid) - Number(b.bid)
            || (side.value === 'sell' ? a.minPrice - b.minPrice : b.maxPrice - a.maxPrice))
    }
    return [...byItem.values()]
}

const groups = computed(() => buildGroups(filter.value))

/** для лічильників у вікні фільтрів: рядки за чернеткою */
const groupsFor = (f: GoodsFilter): FilterGroup[] => buildGroups(f)

/** чи підходить рядок під умови до предмета й кількості; поки довідник вантажиться — так */
const matchGroup = (group: ItemGroup) => {
    const f = filter.value
    if (group.offers.length && !inRange(group.total, f.total)) return false
    const facts = goodsFilter.factsFor(group.item_id)
    return !facts || matchFacts(facts, f)
}

const filtered = computed(() => {
    const query = search.value.trim()
    let list = groups.value
    if (onlyFavorites.value) {
        list = favoriteIds.value.flatMap((id) => {
            const found = groups.value.filter(group => group.item_id === id)
            return found.length ? found : [{ key: String(id), item_id: id, name: itemName(id), offers: [], best: Number.NaN, total: 0 }]
        })
    }
    list = list.filter(matchGroup)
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
    openedKey.value = null
})
watch(() => JSON.stringify(filter.value), () => {
    page.value = 1
    openedKey.value = null
})
watch(page, () => { openedKey.value = null })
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

const toggle = (key: string) => {
    openedKey.value = openedKey.value === key ? null : key
}
/** Enter і пробіл на самому рядку (не на посиланні в ньому) — як у кнопки */
const onRowKey = (e: KeyboardEvent, key: string) => {
    if (e.target !== e.currentTarget) return
    e.preventDefault()
    toggle(key)
}

// Пропозиції розкритого предмета: перші OFFERS_LIMIT, решта під «Показати ще»
const OFFERS_LIMIT = 5
const allOffers = ref(false)
watch(openedKey, () => { allOffers.value = false })
const shownOffers = (group: ItemGroup) => allOffers.value ? group.offers : group.offers.slice(0, OFFERS_LIMIT)

// ---- позначки застосованих фільтрів під панеллю: кожну можна зняти окремо
interface FilterChip { key: string; label: string; clear: () => void }

const nameList = (values: string[]) => values.join(', ')
const rangeText = (r: Range, unit = '') => {
    const f = (n: number) => `${formatPrice(n)}${unit}`
    if (r.min != null && r.max != null) return r.min === r.max ? f(r.min) : `${f(r.min)}–${f(r.max)}`
    return r.min != null ? `від ${f(r.min)}` : `до ${f(r.max!)}`
}

const filterChips = computed<FilterChip[]>(() => {
    const f = filter.value
    const chips: FilterChip[] = []
    const label = <K>(options: [K, string, ...unknown[]][], values: K[]) => values.map(v => options.find(o => o[0] === v)?.[1] ?? String(v))
    if (f.cats.length) chips.push({ key: 'cats', label: nameList(f.cats.map(c => CATEGORY_LABELS[c] ?? c)), clear: () => { f.cats = []; f.types = []; f.subs = [] } })
    if (f.types.length) chips.push({ key: 'types', label: nameList(f.types), clear: () => { f.types = []; f.subs = [] } })
    if (f.subs.length) chips.push({ key: 'subs', label: nameList(f.subs), clear: () => { f.subs = [] } })
    if (f.classes.length) chips.push({ key: 'classes', label: `Клас: ${nameList(label(CLASS_OPTIONS, f.classes))}`, clear: () => { f.classes = [] } })
    if (f.genders.length) chips.push({ key: 'genders', label: `Мода: ${nameList(label(GENDER_OPTIONS, f.genders)).toLowerCase()}`, clear: () => { f.genders = [] } })
    if (f.colors.length) chips.push({ key: 'colors', label: `Колір: ${nameList(label(COLOR_OPTIONS, f.colors)).toLowerCase()}`, clear: () => { f.colors = [] } })
    if (isRangeSet(f.level)) chips.push({ key: 'level', label: `Рівень ${rangeText(f.level)}`, clear: () => { f.level = emptyRange() } })
    if (isRangeSet(f.reqLevel)) chips.push({ key: 'reqLevel', label: `Потрібен рівень ${rangeText(f.reqLevel)}`, clear: () => { f.reqLevel = emptyRange() } })
    if (isRangeSet(f.price)) chips.push({ key: 'price', label: `Ціна ${rangeText(f.price)}`, clear: () => { f.price = emptyRange() } })
    if (isRangeSet(f.total)) chips.push({ key: 'total', label: `Кількість ${rangeText(f.total)}`, clear: () => { f.total = emptyRange() } })
    if (f.sources.length) chips.push({ key: 'sources', label: f.sources.map(x => ({ stalls: 'Коти', shops: 'Комісійні магазини', auction: 'Аукціон' })[x]).join(', '), clear: () => { f.sources = [] } })
    if (f.refine != null) chips.push({ key: 'refine', label: `Заточка від +${f.refine}`, clear: () => { f.refine = null } })
    if (f.sockets != null) chips.push({ key: 'sockets', label: `Осередків від ${f.sockets}`, clear: () => { f.sockets = null } })
    if (f.stones) chips.push({ key: 'stones', label: 'З каменями', clear: () => { f.stones = false } })
    if (f.bonuses != null) chips.push({ key: 'bonuses', label: `Властивостей від ${f.bonuses}`, clear: () => { f.bonuses = null } })
    return chips
})

const retry = () => {
    stalls.load()
    shops.load()
}
</script>
<template>
    <section class="m-panel">
        <Corners />
        <div class="m-toolbar">
            <MarketSearch v-model="search" placeholder="Назва або ID предмета" label="Пошук предмета" />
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
            <button
                type="button"
                class="fav-toggle filter-toggle"
                :class="{ 'fav-toggle--active': goodsFilter.count.value }"
                aria-haspopup="dialog"
                @click="filtersOpen = true"
            >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 5h18l-7 8.5V19l-4 2v-7.5z" /></svg>
                <span class="fav-toggle__label">Фільтри</span>
                <span v-if="goodsFilter.count.value" class="fav-toggle__count">{{ goodsFilter.count.value }}</span>
            </button>
            <SortSelect :columns="sort.columns" :sort-key="sort.key.value" :dir="sort.dir.value" @set="sort.set" />
            <SyncBadge v-if="loaded" :age="age" :stale="stale" :next-in="nextIn" :error="liveError" class="m-toolbar__sync" />
        </div>

        <div v-if="filterChips.length" class="filter-chips" aria-label="Застосовані фільтри">
            <button
                v-for="chip of filterChips" :key="chip.key" type="button" class="filter-chips__chip"
                :aria-label="`Прибрати фільтр: ${chip.label}`" @click="chip.clear()"
            >
                {{ chip.label }}
                <svg viewBox="0 0 24 24" width="10" height="10" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
            </button>
            <button type="button" class="m-link filter-chips__reset" @click="goodsFilter.reset()">Скинути фільтри</button>
            <span v-if="goodsFilter.factsPending.value" class="m-muted filter-chips__wait">Завантажуємо довідник предметів...</span>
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
            <template v-else-if="goodsFilter.count.value">
                <p>За цими фільтрами зараз нічого немає</p>
                <button type="button" class="m-link" @click="filtersOpen = true">Змінити фільтри</button>
            </template>
            <template v-else>
                {{ search.trim() ? 'Такого предмета зараз немає ні в котах, ні в комісійних магазинах, ні на аукціоні' : 'Зараз немає жодної пропозиції' }}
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
            <div v-for="group of visible" :key="group.key" class="items__group" :class="{ 'items__group--open': openedKey === group.key }">
                <div class="items__line">
                    <FavoriteStar :id="group.item_id" :name="group.name" class="items__star" />
                    <!-- div з роллю кнопки, а не button: під назвою розгорнутого рядка стоїть посилання на базу -->
                    <div
                        role="button"
                        tabindex="0"
                        class="items__row"
                        :aria-expanded="openedKey === group.key"
                        @click="toggle(group.key)"
                        @keydown.enter.space="onRowKey($event, group.key)"
                    >
                        <span class="items__name">
                            <ItemIcon :id="group.item_id" />
                            <span class="items__title">
                                <ItemCopyTip :id="group.item_id" :copies="groupCopies(group)" hover-only show-count>{{ group.name }}</ItemCopyTip>
                                <DbLink v-if="openedKey === group.key" :id="group.item_id" label="Предмет у базі даних" />
                            </span>
                        </span>
                        <template v-if="group.offers.length">
                            <span class="m-price" data-label="Ціна:">
                                <img src="@/assets/icons/coins-icon.png" alt=""><span :class="amountClass(group.best)">{{ formatPrice(group.best) }}</span>
                                <span v-if="group.bidOnly" class="bid-mark" title="Ставка на аукціоні: викупу немає, її ще можуть перебити">ставка</span>
                            </span>
                            <span data-label="Кількість:">{{ formatPrice(group.total) }}</span>
                            <span data-label="Пропозицій:">{{ group.offers.length }}</span>
                        </template>
                        <span v-else class="items__absent">{{ side === 'sell' ? 'Зараз ніхто не продає' : 'Зараз ніхто не скуповує' }}</span>
                    </div>
                </div>

                <div v-if="openedKey === group.key" class="items__details">
                    <p v-if="!group.offers.length" class="m-muted offers__none">Пропозицій зараз немає. Праворуч — ціни за останні 30 днів.</p>
                    <div v-else class="offers">
                        <div v-for="offer of shownOffers(group)" :key="offer.key" class="offers__row">
                            <div class="offers__stall">
                                <button v-if="offer.source === 'auction'" type="button" class="m-link" @click="emit('open-auction')">
                                    {{ offer.title }}
                                </button>
                                <button v-else type="button" class="m-link" @click="emit('open-owner', offer.source, offer.roleid)">
                                    {{ offer.title }}
                                </button>
                                <span class="m-muted">
                                    <SourceIcon :source="offer.source" :size="16" with-label class="offers__source" /><span class="offers__sep">·</span>
                                    {{ offer.owner }}<template v-if="offer.stall"> · <StallPlace :stall="offer.stall" /></template>
                                    <template v-if="offer.lot"> · ще {{ formatLeft(lotLeft(offer.lot)) }}</template>
                                    <template v-if="offer.lot && offer.lot.count > 1"> · {{ offer.bid ? 'ставка' : 'викуп' }} за лот {{ formatPrice(offer.lot.buyout || offer.lot.bid) }}</template>
                                </span>
                                <ItemCopyTip v-if="offer.copies.some(hasDetails)" :copies="offer.copies" show-count>{{ itemName(group.item_id) }}</ItemCopyTip>
                            </div>
                            <span class="offers__count">{{ formatPrice(offer.count) }} шт.</span>
                            <span class="m-price">
                                <img src="@/assets/icons/coins-icon.png" alt="">
                                <span :class="amountClass(offer.minPrice)">{{ formatPrice(offer.minPrice) }}</span>
                                <template v-if="offer.maxPrice !== offer.minPrice">
                                    <span class="offers__dash">–</span>
                                    <span :class="amountClass(offer.maxPrice)">{{ formatPrice(offer.maxPrice) }}</span>
                                </template>
                                <span v-if="offer.bid" class="bid-mark" title="Ставка на аукціоні: викупу немає, її ще можуть перебити">ставка</span>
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
        <MarketFilters v-model:open="filtersOpen" :side="side" :groups-for="groupsFor" />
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
        font-family: "MarketDigits", "Candara", sans-serif;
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

        .items__row[role="button"] {
            cursor: pointer;
            outline: none;

            &:focus-visible { box-shadow: inset 0 0 0 1px rgba(251, 210, 152, 0.5); }
        }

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

    &__title {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        min-width: 0;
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

// На телефоні пошук — окремим рядком на всю ширину, під ним «Продають / Скуповують» і зірочка «Обране» в один рядок
// (основа 60% лишає місце лише зірочці — сортування переходить на наступний рядок, і перемикач не стискається)
@media (max-width: 767px) {
    .side-switch {
        flex: 1 1 60%;
        min-width: 0;

        button {
            flex: 1 1 0;
            min-width: 0;
            padding: 0 6px;
            font-size: 15px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
    }

    .m-toolbar .m-search {
        flex: 1 1 100%;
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

.filter-toggle {
    svg { stroke-width: 1.5; }

    // на телефоні кнопка стоїть у рядку із сортуванням, і підпис уміщається
    @media (max-width: 767px) {
        &.fav-toggle .fav-toggle__label {
            position: static;
            width: auto;
            height: auto;
            overflow: visible;
            clip: auto;
        }
    }
}

.filter-chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    padding-top: 16px;
    font-family: "MarketDigits", "Candara", sans-serif;

    &__chip {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 30px;
        padding: 4px 12px;
        border: 1px solid rgba(251, 210, 152, 0.45);
        border-radius: 99px;
        background: rgba(251, 210, 152, 0.1);
        color: #fbd298;
        font-family: inherit;
        font-size: 14px;
        line-height: 1.15;
        text-align: left;
        transition: border-color 0.15s ease;

        svg {
            flex: none;
            fill: none;
            stroke: currentColor;
            stroke-width: 3;
            stroke-linecap: round;
            opacity: 0.75;
        }

        &:hover { border-color: #fbd298; }
    }

    &__reset { font-size: 13px; }

    &__wait { font-size: 13px; }
}

.bid-mark {
    padding: 1px 6px;
    border: 1px solid rgba(248, 248, 248, 0.25);
    border-radius: 4px;
    color: rgba(248, 248, 248, 0.6);
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 11px;
    line-height: 1.3;
    cursor: help;
}

.offers__none {
    margin: 0;
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 14px;
}

.offers {
    display: flex;
    flex-direction: column;
    align-self: start;
    font-family: "MarketDigits", "Candara", sans-serif;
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
    font-family: "MarketDigits", "Candara", sans-serif;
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
