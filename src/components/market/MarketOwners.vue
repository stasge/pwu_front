<!-- Вкладки «Коти» і «Комісійні магазини»: картки відкритих зараз котів або магазинів з їхніми позиціями. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Pagination from '@/components/base/Pagination.vue';
import ItemIcon from '@/components/market/ItemIcon.vue';
import StallPlace from '@/components/market/StallPlace.vue';
import SyncBadge from '@/components/market/SyncBadge.vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useLivePart } from '@/composables/useLivePart';
import { amountClass, formatLeft, formatPrice, roleName } from '@/market/format';
import type { Good, Shop, Stall, StallSide } from '@/market/types';

const PAGE_SIZE = 12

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
}

const live = useLivePart<Stall | Shop>(props.kind)
const { itemName } = useItemCatalog()

const search = ref('')
const page = ref(1)

const cards = computed<Card[]>(() => (live.part.value?.list ?? []).map((owner) => {
    if (props.kind === 'stalls') {
        const stall = owner as Stall
        return {
            roleid: stall.roleid,
            title: stall.title || 'Без вивіски',
            subtitle: roleName(stall.name, stall.roleid),
            stall,
            items: stall.items,
        }
    }
    const shop = owner as Shop
    return {
        roleid: shop.roleid,
        title: roleName(shop.name, shop.roleid),
        subtitle: `Закриється через ${formatLeft(shop.left - live.sinceSnapshot.value)}`,
        items: shop.items,
    }
}))

const filtered = computed(() => {
    if (props.focusRoleid != null) return cards.value.filter(card => card.roleid === props.focusRoleid)

    const query = search.value.trim().toLowerCase()
    if (!query) return cards.value
    return cards.value.filter(card =>
        card.title.toLowerCase().includes(query)
        || card.subtitle.toLowerCase().includes(query)
        || card.items.some(item => itemName(item.item_id).toLowerCase().includes(query)))
})

const totalPages = computed(() => Math.ceil(filtered.value.length / PAGE_SIZE))
const visible = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

watch([search, () => props.focusRoleid], () => { page.value = 1 })
watch(totalPages, (total) => {
    if (page.value > Math.max(1, total)) page.value = Math.max(1, total)
})

const itemsOf = (card: Card, side: StallSide) => card.items.filter(item => item.side === side).sort((a, b) => a.pos - b.pos)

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
        <div class="m-toolbar">
            <template v-if="focusRoleid != null">
                <span class="owners__focus">Показано одного {{ noun.one }}</span>
                <button type="button" class="m-link" @click="emit('update:focusRoleid', null)">Показати всіх</button>
            </template>
            <input v-else v-model="search" type="search" class="m-search" :placeholder="noun.placeholder" aria-label="Пошук">
            <SyncBadge v-if="live.part.value" :age="live.age.value" :stale="live.isStale.value" :next-in="live.nextIn.value" :error="live.error.value" class="m-toolbar__sync" />
        </div>

        <div v-if="!live.part.value" class="m-state">
            <template v-if="live.error.value">
                <p>Не вдалося завантажити дані</p>
                <button type="button" class="m-link" @click="live.load">Спробувати ще раз</button>
            </template>
            <template v-else>Завантаження...</template>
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
                    <div v-if="itemsOf(card, side).length" class="owner__side">
                        <span class="m-side" :class="`m-side--${side}`">{{ label }}</span>
                        <ul>
                            <li v-for="item of itemsOf(card, side)" :key="item.pos">
                                <ItemIcon :id="item.item_id" :size="24" />
                                <span class="owner__item">{{ itemName(item.item_id) }}</span>
                                <span class="m-muted">×{{ formatPrice(item.count) }}</span>
                                <span class="m-price">
                                    <img src="@/assets/icons/coins-icon.png" alt=""><span :class="amountClass(item.price)">{{ formatPrice(item.price) }}</span>
                                </span>
                            </li>
                        </ul>
                    </div>
                </template>
                <p v-if="!card.items.length" class="m-muted">Позицій немає</p>
            </article>
        </div>

        <p v-if="live.part.value?.more" class="m-note">Показано лише перші 500.</p>
        <Pagination v-model:page="page" :total-pages="totalPages" class="m-pagination" />
    </section>
</template>
<style scoped lang="scss">
.owners {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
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
    font-family: "Candara", sans-serif;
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
