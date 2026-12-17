<!-- Вкладки «Коти» і «Комісійні магазини»: картки відкритих зараз котів або магазинів з їхніми позиціями. -->
<script setup lang="ts">
import Corners from '@/components/base/Corners.vue';
import { computed, ref, watch } from 'vue';
import Pagination from '@/components/base/Pagination.vue';
import ItemCopyTip from '@/components/market/ItemCopyTip.vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import DbName from '@/components/market/DbName.vue';
import MarketSearch from '@/components/market/MarketSearch.vue';
import MoreButton from '@/components/market/MoreButton.vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import SortSelect from '@/components/market/SortSelect.vue';
import StallPlace from '@/components/market/StallPlace.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useLivePart } from '@/composables/useLivePart';
import { useTableSort } from '@/composables/useTableSort';
import { amountClass, formatLeft, formatPrice, roleName } from '@/market/format';
import type { Good, Shop, Stall, StallSide } from '@/market/types';

const PAGE_SIZE = 12
/** скільки позицій «Продає» і «Скуповує» видно одразу; решта — під «Показати ще» */
const SIDE_LIMIT = 3

const props = defineProps<{
    kind: 'stalls' | 'shops'
    /** показати лише цього власника (перехід із вкладки «Товари») */
    focusRoleid: number | null
}>()

const emit = defineEmits<{ (e: 'update:focusRoleid', roleid: number | null): void }>()

interface Card {
    roleid: number
    title: string
    subtitle: string
    /** кіт: координати з кнопкою копіювання після subtitle */
    stall?: Stall
    items: Good[]
    /** для пошуку й сортування */
    owner: string
    /** секунд до закриття магазину (для котів 0) */
    left: number
}

const live = useLivePart<Stall | Shop>(props.kind)
const { itemName } = useItemCatalog()

const search = ref('')
const page = ref(1)
/** розгорнуті списки карток, ключ "roleid:side" */
const expanded = ref(new Set<string>())

const sort = useTableSort(props.kind === 'stalls'
    ? [
        { key: 'title', label: 'Вивіска', first: 'asc' },
        { key: 'owner', label: 'Торговець', first: 'asc' },
        { key: 'items', label: 'Кількість позицій' },
    ] as const
    : [
        { key: 'title', label: 'Власник', first: 'asc' },
        { key: 'left', label: 'Час до закриття', first: 'asc' },
        { key: 'items', label: 'Кількість позицій' },
    ] as const, 'title')

const cards = computed<Card[]>(() => (live.part.value?.list ?? []).map((owner) => {
    if (props.kind === 'stalls') {
        const stall = owner as Stall
        return {
            roleid: stall.roleid,
            title: stall.title || 'Без вивіски',
            subtitle: roleName(stall.name, stall.roleid),
            stall,
            items: sortGoods(stall.items),
            owner: roleName(stall.name, stall.roleid),
            left: 0,
        }
    }
    const shop = owner as Shop
    return {
        roleid: shop.roleid,
        title: roleName(shop.name, shop.roleid),
        subtitle: `Закриється через ${formatLeft(shop.left - live.sinceSnapshot.value)}`,
        items: sortGoods(shop.items),
        owner: roleName(shop.name, shop.roleid),
        left: shop.left,
    }
}))

const filtered = computed(() => {
    if (props.focusRoleid != null) return cards.value.filter(card => card.roleid === props.focusRoleid)

    const query = search.value.trim().toLowerCase()
    const list = query
        ? cards.value.filter(card =>
            card.title.toLowerCase().includes(query)
            || card.owner.toLowerCase().includes(query)
            || card.items.some(item => itemName(item.item_id).toLowerCase().includes(query)))
        : cards.value
    return sort.apply(list, {
        title: card => card.title,
        owner: card => card.owner,
        left: card => card.left,
        items: card => card.items.length,
    })
})

const totalPages = computed(() => Math.ceil(filtered.value.length / PAGE_SIZE))
const visible = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

watch([search, () => props.focusRoleid, () => sort.key.value, () => sort.dir.value], () => { page.value = 1 })
watch(totalPages, (total) => {
    if (page.value > Math.max(1, total)) page.value = Math.max(1, total)
})

/** спершу продаж, потім скупка, кожне в порядку лавки */
function sortGoods(items: Good[]) {
    return [...items].sort((a, b) => (a.side === b.side ? a.pos - b.pos : a.side === 'sell' ? -1 : 1))
}

// «Продає» і «Скуповує» видно завжди, у кожному — перші SIDE_LIMIT позицій, решта під «Показати ще»
const sideKey = (card: Card, side: StallSide) => `${card.roleid}:${side}`
const allOf = (card: Card, side: StallSide) => card.items.filter(item => item.side === side)
const isExpanded = (card: Card, side: StallSide) => expanded.value.has(sideKey(card, side)) || props.focusRoleid === card.roleid
const itemsOf = (card: Card, side: StallSide) => isExpanded(card, side) ? allOf(card, side) : allOf(card, side).slice(0, SIDE_LIMIT)
const hiddenCount = (card: Card, side: StallSide) => allOf(card, side).length - itemsOf(card, side).length

const toggleSide = (card: Card, side: StallSide) => {
    const next = new Set(expanded.value)
    const key = sideKey(card, side)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    expanded.value = next
}

const SIDES: { side: StallSide; label: string }[] = [
    { side: 'sell', label: 'Продає' },
    { side: 'buy', label: 'Скуповує' },
]

const noun = computed(() => props.kind === 'stalls'
    ? { one: 'кота', none: 'Зараз немає відкритих котів', gone: 'Цього кота вже закрили', placeholder: "Вивіска, ім'я торговця або предмет" }
    : { one: 'магазин', none: 'Зараз немає відкритих комісійних магазинів', gone: 'Цей магазин уже закрився', placeholder: "Ім'я власника або предмет" })
</script>
<template>
    <section class="m-panel">
        <Corners />
        <div class="m-toolbar">
            <template v-if="focusRoleid != null">
                <span class="owners__focus">Показано одного {{ noun.one }}</span>
                <button type="button" class="m-link" @click="emit('update:focusRoleid', null)">Показати всіх</button>
            </template>
            <template v-else>
                <MarketSearch v-model="search" :placeholder="noun.placeholder" label="Пошук" />
                <SortSelect :columns="sort.columns" :sort-key="sort.key.value" :dir="sort.dir.value" :mobile-only="false" @set="sort.set" />
            </template>
            <SyncBadge v-if="live.part.value" :age="live.age.value" :stale="live.isStale.value" :next-in="live.nextIn.value" :error="live.error.value" class="m-toolbar__sync" />
        </div>

        <div v-if="!live.part.value" class="m-state">
            <template v-if="live.error.value">
                <p>Не вдалося завантажити дані</p>
                <button type="button" class="m-link" @click="live.load">Спробувати ще раз</button>
            </template>
            <MarketLoader v-else :text="kind === 'stalls' ? 'Завантажуємо котів...' : 'Завантажуємо магазини...'" />
        </div>
        <div v-else-if="!visible.length" class="m-state">
            {{ focusRoleid != null ? noun.gone : search.trim() ? 'Нічого не знайдено' : noun.none }}
        </div>
        <div v-else class="owners">
            <article v-for="card of visible" :key="card.roleid" class="owner">
                <header>
                    <h3 class="owner__title">{{ card.title }}</h3>
                    <p class="owner__subtitle">{{ card.subtitle }}<template v-if="card.stall"> · <StallPlace :stall="card.stall" /></template></p>
                </header>
                <template v-for="{ side, label } of SIDES" :key="side">
                    <div v-if="allOf(card, side).length" class="owner__side">
                        <div class="m-side" :class="`m-side--${side}`">
                            <i class="m-side__mark" aria-hidden="true" />
                            <span>{{ label }}</span>
                            <span class="m-side__count" :aria-label="`позицій: ${allOf(card, side).length}`">{{ allOf(card, side).length }}</span>
                        </div>
                        <ul>
                            <li v-for="item of itemsOf(card, side)" :key="item.pos">
                                <ItemIcon :id="item.item_id" :size="24" />
                                <span class="owner__item"><DbName :id="item.item_id"><ItemCopyTip :id="item.item_id" :copies="item.item_data ? [{ item_id: item.item_id, item_data: item.item_data, price: item.price, count: item.count }] : []">{{ itemName(item.item_id) }}</ItemCopyTip></DbName></span>
                                <span class="m-muted">×{{ formatPrice(item.count) }}</span>
                                <span class="m-price">
                                    <img src="@/assets/icons/coins-icon.png" alt=""><span :class="amountClass(item.price)">{{ formatPrice(item.price) }}</span>
                                </span>
                            </li>
                        </ul>
                        <MoreButton
                            v-if="allOf(card, side).length > SIDE_LIMIT && focusRoleid !== card.roleid"
                            :label="hiddenCount(card, side) ? `Показати ще ${hiddenCount(card, side)}` : 'Згорнути'"
                            :expanded="isExpanded(card, side)"
                            @click="toggleSide(card, side)"
                        />
                    </div>
                </template>
                <p v-if="!card.items.length" class="m-muted">Позицій немає</p>
            </article>
        </div>

        <p v-if="filtered.length" class="m-count">
            Показано {{ (page - 1) * PAGE_SIZE + 1 }}–{{ Math.min(page * PAGE_SIZE, filtered.length) }} з {{ filtered.length }}
        </p>
        <p v-if="live.part.value?.more" class="m-note">Показано лише перші 500.</p>
        <Pagination v-model:page="page" :total-pages="totalPages" class="m-pagination" />
    </section>
</template>
<style scoped lang="scss">
.owners {
    display: grid;
    // дві широкі картки в ряд, на телефоні одна
    grid-template-columns: repeat(2, minmax(0, 1fr));

    @media (max-width: 767px) {
        grid-template-columns: 1fr;
    }
    gap: 16px;
    margin-top: 20px;

    &__focus {
        font-size: 16px;
        color: #fbd298;
    }
}

.owner {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
    padding: 18px;
    border: 1px solid rgba(248, 248, 248, 0.08);
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.4);
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 14px;
    color: #f8f8f8;

    &__title {
        margin: 0 0 4px;
        font-family: "VollkornSC", sans-serif;
        font-size: 18px;
        font-weight: 400;
        line-height: 1.2;
        overflow-wrap: anywhere;
    }

    &__subtitle {
        margin: 0;
        color: rgba(248, 248, 248, 0.55);
    }

    &__side {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;

        // Спільні колонки на весь список (subgrid), щоб кількість і ціни стояли рівно праворуч;
        // мінімальна ширина однакова для «Продає» і «Скуповує» в одній картці
        ul {
            display: grid;
            grid-template-columns: auto minmax(0, 1fr) minmax(44px, auto) minmax(96px, auto);
            column-gap: 10px;
            width: 100%;
            list-style: none;

            // на телефоні кількість і ціна без запасу ширини: решту рядка займає назва
            @media (max-width: 767px) {
                grid-template-columns: auto minmax(0, 1fr) auto auto;
                column-gap: 8px;
            }
        }

        li {
            display: grid;
            grid-column: 1 / -1;
            grid-template-columns: subgrid;
            align-items: center;
            padding: 6px 0;
            border-bottom: 1px solid rgba(248, 248, 248, 0.06);

            &:last-child { border-bottom: none; }

            > .m-muted { text-align: right; }
            // монетки в одну колонку, ціни починаються з одного місця
            > .m-price { justify-content: flex-start; }
        }
    }

    &__item {
        overflow-wrap: anywhere;
    }


    p { margin: 0; }
}
</style>
