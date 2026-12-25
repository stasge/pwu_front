<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Header from '@/components/Header.vue';
import Footer from '@/components/Footer.vue';
import Corners from '@/components/base/Corners.vue';
import MarketAuction from '@/components/market/MarketAuction.vue';
import MarketExchange from '@/components/market/MarketExchange.vue';
import MarketItems from '@/components/market/MarketItems.vue';
import MarketOwners from '@/components/market/MarketOwners.vue';
import MarketStats from '@/components/market/MarketStats.vue';
import MarketTraders from '@/components/market/MarketTraders.vue';
import TopItemsStrip from '@/components/market/TopItemsStrip.vue';
import { useScrollHint } from '@/composables/useScrollHint';
import { getMarketStatus } from '@/market/api';
import { formatPrice } from '@/market/format';
import type { MarketStatus } from '@/market/types';

type Tab = 'items' | 'stalls' | 'shops' | 'auction' | 'exchange' | 'traders' | 'stats'

const TABS: { id: Tab; label: string }[] = [
    { id: 'items', label: 'Товари' },
    { id: 'stalls', label: 'Коти' },
    { id: 'shops', label: 'Комісійні магазини' },
    { id: 'auction', label: 'Аукціон' },
    { id: 'exchange', label: 'Обмін золота' },
    { id: 'traders', label: 'Лідери ринку' },
    { id: 'stats', label: 'Статистика' },
]

const STATUS_REFRESH_MS = 30_000

const route = useRoute()
const router = useRouter()

// Вкладка живе в адресі, щоб посиланням можна було поділитися
const tab = computed<Tab>(() => TABS.find(t => t.id === route.query.tab)?.id ?? 'items')
const setTab = (id: Tab) => router.replace({ query: id === 'items' ? {} : { tab: id } })

// На телефоні вкладки гортаються вбік: активна завжди має бути на екрані
const tabsRef = ref<HTMLElement | null>(null)
/** золота смужка під активною вкладкою: позиція й ширина в пікселях смуги вкладок */
const ink = ref({ left: 0, width: 0, ready: false })
const placeInk = () => {
    const active = tabsRef.value?.querySelector<HTMLElement>('.active')
    if (!active) return
    const first = !ink.value.ready
    ink.value = { left: active.offsetLeft, width: active.offsetWidth, ready: ink.value.ready }
    // уперше ставимо без анімації, щоб смужка не виїжджала від лівого краю; далі — переїжджає
    // (setTimeout, а не requestAnimationFrame: у фоновій вкладці rAF не викликається і смужка лишилась би невидимою)
    if (first) setTimeout(() => { ink.value.ready = true }, 50)
}
const revealTab = () => nextTick(() => {
    placeInk()
    const active = tabsRef.value?.querySelector<HTMLElement>('.active')
    const box = tabsRef.value
    if (!active || !box) return
    const a = active.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    box.scrollLeft += a.left - b.left - (b.width - a.width) / 2
})
watch(tab, revealTab)
onMounted(() => {
    revealTab()
    // шрифт VollkornSC може довантажитись пізніше і змінити ширину вкладок
    document.fonts?.ready.then(placeInk)
    window.addEventListener('resize', placeInk)
})
onBeforeUnmount(() => window.removeEventListener('resize', placeInk))

const tabsHint = useScrollHint(tabsRef)
const scrollTabs = (direction: 1 | -1) => {
    tabsRef.value?.scrollBy({ left: direction * 160, behavior: 'smooth' })
}

// «Усі» біля найходовіших товарів: повний список у статистиці
const showAllTopItems = async () => {
    await setTab('stats')
    // секція з'являється після завантаження статистики — чекаємо на неї
    let tries = 0
    const scroll = () => {
        const el = document.getElementById('market-top-items')
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        else if (tries++ < 40) setTimeout(scroll, 100)
    }
    nextTick(scroll)
}

// Перехід із «Товарів» до конкретного кота або магазину
const focus = ref<{ stalls: number | null; shops: number | null }>({ stalls: null, shops: null })
// Пошук у «Товарах»: живе тут, щоб смуга найходовіших товарів могла відкрити предмет
// Початковий пошук — з адреси: /market?search={назва або ID предмета}, так на ринок веде база предметів
const linkQuery = computed(() => String([route.query.search].flat()[0] ?? '').trim())
const itemsQuery = ref(linkQuery.value)
watch(linkQuery, (query) => { if (query) itemsQuery.value = query })
// шукають уже щось інше — прибираємо пошук з адреси, щоб після оновлення сторінки він не повернувся
watch(itemsQuery, (query) => {
    if (linkQuery.value && query !== linkQuery.value) router.replace({ query: { ...route.query, search: undefined } })
})

// За посиланням із пошуком одразу показуємо результати, а не шапку ринку. Лічильники, найходовіші товари й сам список
// довантажуються і зсувають сторінку, тож кілька секунд тримаємо вкладки під хедером — доки гравець не почне діяти сам
const REVEAL_MS = 6000
const USER_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
const contentRef = ref<HTMLElement | null>(null)
const tabsWrapRef = ref<HTMLElement | null>(null)
let stopReveal = () => {}
const revealResults = () => {
    stopReveal()
    if (!contentRef.value || !linkQuery.value || tab.value !== 'items') return
    const observer = new ResizeObserver(() => tabsWrapRef.value?.scrollIntoView({ behavior: 'instant', block: 'start' }))
    const timer = setTimeout(() => stopReveal(), REVEAL_MS)
    stopReveal = () => {
        observer.disconnect()
        clearTimeout(timer)
        USER_EVENTS.forEach(name => window.removeEventListener(name, stopReveal))
        stopReveal = () => {}
    }
    USER_EVENTS.forEach(name => window.addEventListener(name, stopReveal, { passive: true }))
    // перший виклик спостерігача — одразу після розмітки
    observer.observe(contentRef.value)
}
onMounted(revealResults)
watch(linkQuery, revealResults)
onBeforeUnmount(() => stopReveal())

const pickTopItem = (name: string) => {
    itemsQuery.value = name
    setTab('items')
}

const openOwner = (kind: 'stalls' | 'shops', roleid: number) => {
    focus.value[kind] = roleid
    setTab(kind)
}

const status = ref<MarketStatus | null>(null)
let statusTimer: ReturnType<typeof setInterval> | undefined

const loadStatus = async () => {
    try {
        status.value = await getMarketStatus()
    } catch {
        // без лічильників сторінка працює як звичайно
    }
}

onMounted(() => {
    loadStatus()
    statusTimer = setInterval(() => {
        if (!document.hidden) loadStatus()
    }, STATUS_REFRESH_MS)
})
onBeforeUnmount(() => clearInterval(statusTimer))

const summary = computed(() => status.value && [
    { label: 'Котів відкрито', value: status.value.stalls.count, tab: 'stalls' as Tab },
    { label: 'Комісійних магазинів', value: status.value.shops.count, tab: 'shops' as Tab },
    { label: 'Лотів на аукціоні', value: status.value.auction.count, tab: 'auction' as Tab },
])
</script>
<template>
    <Header />
    <div class="market">
        <picture class="market__bg">
            <source media="(max-width: 767px)" srcset="@/assets/images/top-up/bg-mobile.png">
            <img src="@/assets/images/top-up/bg-desktop.png" alt="">
        </picture>

        <div ref="contentRef" class="market__content">
            <section class="market__hero">
                <h1 class="market__title">Ринок Valor</h1>
                <p class="market__subtitle">Коти, комісійні магазини, аукціон і обмін золота в одному місці: хто що продає, хто що скуповує і за скільки.</p>

                <div v-if="summary" class="market__summary">
                    <button v-for="tile of summary" :key="tile.label" type="button" class="market__tile" @click="setTab(tile.tab)">
                        <Corners />
                        <b>{{ formatPrice(tile.value) }}</b>
                        <span>{{ tile.label }}</span>
                    </button>
                </div>

                <TopItemsStrip @pick="pickTopItem" @show-all="showAllTopItems" />
            </section>

            <!-- На телефоні вкладки гортаються: стрілка з тінню праворуч показує, що там є ще -->
            <div ref="tabsWrapRef" class="market__tabs-wrap" :class="{ 'can-right': tabsHint.canRight.value }">
                <div ref="tabsRef" class="market__tabs" role="tablist">
                    <button
                        v-for="t of TABS"
                        :key="t.id"
                        type="button"
                        role="tab"
                        :aria-selected="tab === t.id"
                        :class="{ active: tab === t.id }"
                        @click="setTab(t.id)"
                    >{{ t.label }}</button>
                    <span
                        class="market__tabs-ink"
                        :class="{ 'market__tabs-ink--ready': ink.ready }"
                        :style="{ transform: `translateX(${ink.left}px)`, width: `${ink.width}px` }"
                        aria-hidden="true"
                    />
                </div>
                <button type="button" class="market__tabs-arrow market__tabs-arrow--right" tabindex="-1" aria-hidden="true" @click="scrollTabs(1)">
                    <svg viewBox="0 0 8 14" width="8" height="14"><path d="M1 1l6 6-6 6" /></svg>
                </button>
            </div>

            <MarketItems v-if="tab === 'items'" v-model:query="itemsQuery" @open-owner="openOwner" @open-auction="setTab('auction')" />
            <MarketOwners v-else-if="tab === 'stalls'" key="stalls" v-model:focus-roleid="focus.stalls" kind="stalls" />
            <MarketOwners v-else-if="tab === 'shops'" key="shops" v-model:focus-roleid="focus.shops" kind="shops" />
            <MarketAuction v-else-if="tab === 'auction'" />
            <MarketExchange v-else-if="tab === 'exchange'" />
            <MarketTraders v-else-if="tab === 'traders'" />
            <MarketStats v-else />
        </div>
    </div>
    <Footer />
</template>
<style lang="scss">
@import '@/market/market.scss';
</style>
<style scoped lang="scss">
$gold-gradient: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);

.market {
    position: relative;
    width: 100%;
    color: #f8f8f8;
    padding: 170px 0 120px;

    @media (max-width: 767px) {
        padding: 120px 0 60px;
    }

    &__bg {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 560px;
        pointer-events: none;

        img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: center top;
        }

        &::after {
            content: '';
            position: absolute;
            inset: auto 0 0;
            height: 120px;
            background: linear-gradient(180deg, rgba(10, 10, 10, 0) 0%, #0A0A0A 100%);
        }
    }

    &__content {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 30px;
        max-width: 1110px;
        margin: 0 auto;
        padding: 0 15px;

        @media (max-width: 767px) {
            gap: 20px;
        }
    }

    &__hero {
        display: flex;
        flex-direction: column;
        align-items: center;
        width: 100%;
        text-align: center;
    }

    &__title {
        margin: 0;
        font-size: 64px;
        font-weight: 400;
        line-height: 1;
        letter-spacing: -0.04em;
        background: $gold-gradient;
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;

        @media (max-width: 767px) {
            font-size: 40px;
        }
    }

    &__subtitle {
        max-width: 520px;
        margin: 14px 0 0;
        font-family: "MarketDigits", "Candara", sans-serif;
        font-size: 16px;
        line-height: 1.5;
        color: rgba(248, 248, 248, 0.8);
    }

    &__summary {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 12px;
        margin-top: 30px;
    }

    &__tile {
        position: relative;
        border: none;
        color: #f8f8f8;
        font-family: "VollkornSC", sans-serif;
        transition: background 0.2s ease;

        &:hover { background: rgba(40, 40, 40, 0.95); }

        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        min-width: 180px;
        padding: 16px 24px;
        border-radius: 5px;
        background: rgba(26, 26, 26, 0.9);

        b {
            font-size: 32px;
            font-weight: 400;
            line-height: 1;
        }

        span {
            font-family: "MarketDigits", "Candara", sans-serif;
            font-size: 14px;
            color: rgba(248, 248, 248, 0.6);
        }

        @media (max-width: 767px) {
            flex: 1 1 100px;
            min-width: 0;
            padding: 14px 8px;

            b { font-size: 24px; }
            span { font-size: 12px; }
        }
    }


    // Меню вкладок: без підкладки — тонка лінія на всю ширину, золотий градієнт
    // на активній вкладці й золота смужка з ромбом, що переїжджає під неї
    &__tabs-wrap {
        position: relative;
        align-self: stretch;
        max-width: 100%;
        // коли сторінку прокручено до результатів: хедер уже враховано в scroll-padding-top (main.scss),
        // а це — його рваний нижній край (.header-mask, 6vw), щоб він не закривав вкладки
        scroll-margin-top: clamp(20px, 6vw, 113px);
    }

    &__tabs {
        position: relative;
        display: flex;
        gap: 2px;
        overflow-x: auto;
        scrollbar-width: none;

        // лінія під усім меню — фоном самої смуги вкладок: фон прокручуваного блока стоїть на місці,
        // а нижній край у нього той самий, що й у золотої смужки (bottom: 0), тож вони збігаються до пікселя
        background: linear-gradient(90deg, rgba(251, 210, 152, 0) 0%, rgba(251, 210, 152, 0.25) 15%, rgba(251, 210, 152, 0.25) 85%, rgba(251, 210, 152, 0) 100%) left bottom / 100% 1px no-repeat;

        &::-webkit-scrollbar { display: none; }


        // по центру, коли влазить; якщо ні — гортається від першої вкладки (justify-content: center обрізав би ліві)
        > button:first-child { margin-left: auto; }
        > button:last-of-type { margin-right: auto; }

        button {
            position: relative;
            flex-shrink: 0;
            padding: 10px 16px 16px;
            border: none;
            background: none;
            color: rgba(248, 248, 248, 0.5);
            font-family: "VollkornSC", sans-serif;
            font-size: 18px;
            letter-spacing: -0.02em;
            white-space: nowrap;
            transition: color 0.2s ease;

            &:hover { color: rgba(248, 248, 248, 0.9); }

            &.active {
                background: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);
                background-clip: text;
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
            }

            &:focus-visible {
                outline: 2px solid rgba(251, 210, 152, 0.6);
                outline-offset: -4px;
                border-radius: 4px;
            }

            @media (max-width: 767px) {
                padding: 8px 12px 14px;
                font-size: 16px;
            }
        }
    }

    &__tabs-ink {
        position: absolute;
        left: 0;
        bottom: 0;
        height: 2px;
        border-radius: 2px;
        background: linear-gradient(90deg, rgba(251, 210, 152, 0) 0%, #fbd298 25%, #fadfae 50%, #fbd298 75%, rgba(251, 210, 152, 0) 100%);
        box-shadow: 0 0 10px rgba(251, 210, 152, 0.55);
        pointer-events: none;
        opacity: 0;

        // ромб посередині смужки
        &::after {
            content: '';
            position: absolute;
            left: 50%;
            top: 50%;
            width: 7px;
            height: 7px;
            background: #fbd298;
            box-shadow: 0 0 8px rgba(251, 210, 152, 0.8);
            transform: translate(-50%, -50%) rotate(45deg);
        }

        &--ready {
            opacity: 1;
            transition: transform 0.3s ease, width 0.3s ease;
        }

        @media (prefers-reduced-motion: reduce) {
            transition: none !important;
        }
    }

    // Стрілка праворуч, коли меню не вміщається і є що гортати
    &__tabs-arrow {
        position: absolute;
        top: 0;
        bottom: 1px;
        z-index: 2;
        display: none;
        width: 40px;
        padding: 0;
        border: none;
        color: #fbd298;

        svg {
            display: block;
            fill: none;
            stroke: currentColor;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
        }

        &--right {
            right: 0;
            justify-content: flex-end;
            padding-right: 4px;
            background: linear-gradient(270deg, #0a0a0a 40%, rgba(10, 10, 10, 0));
        }

        .can-right &--right {
            display: flex;
            align-items: center;
            animation: tabs-hint 1.6s ease-in-out 2;
        }
    }
}

@keyframes tabs-hint {
    0%, 100% { transform: translateX(0); }
    50% { transform: translateX(3px); }
}
</style>
