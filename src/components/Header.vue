<script setup lang="ts">
import { useUserStore } from '@/stores/userStore';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import Login from '@/components/modals/login.vue';
import Register from '@/components/modals/register.vue';
import RecoverPass from '@/components/modals/RecoverPass.vue';
import RecoverPassCode from '@/components/modals/RecoverPassCode.vue';
import { useAsyncCallWrapper } from '@/composables/useAsyncCallWrapper';
import { fetchGet } from '@/utils/fetchApi';
import { isWinter } from '@/utils/winter';
import { usePollsStore } from '@/stores/pollsStore';

const POLLS_UNREAD_REFRESH_MS = 2 * 60 * 1000

const userStore = useUserStore()
const pollsStore = usePollsStore()
const route = useRoute()
let pollsUnreadTimer: ReturnType<typeof setInterval> | undefined

const pollsUnreadLabel = computed(() => pollsStore.unreadCount > 99 ? '99+' : String(pollsStore.unreadCount))

// Лічильник нових голосувань — тільки для авторизованого користувача
watch(() => userStore.user?.id, (id) => {
    clearInterval(pollsUnreadTimer)
    if (!id) {
        pollsStore.reset()
        return
    }
    pollsStore.loadUnreadCount()
    pollsUnreadTimer = setInterval(() => pollsStore.loadUnreadCount(), POLLS_UNREAD_REFRESH_MS)
}, { immediate: true })

const isBurgerOpen = ref(false)
const isToolsOpen = ref(false)
const toolsDropdownRef = ref<HTMLElement | null>(null)

// Розділ, якому належить поточна сторінка: золотий пункт головного меню з орнаментом
// або яскравіший пункт верхнього рядка
type Section = 'home' | 'about' | 'leaders' | 'support' | 'forum' | 'market' | 'tools'
const SECTION_ROUTES: Record<Section, string[]> = {
    home: ['home'],
    about: ['about-server'],
    leaders: ['leaderboard'],
    support: ['support-project'],
    forum: ['forum', 'themes', 'theme-creation', 'separate-theme'],
    market: ['market'],
    tools: ['tract-calculator', 'tract-calculator-result'],
}
const activeSection = computed<Section | null>(() => {
    const name = route.name as string
    return (Object.keys(SECTION_ROUTES) as Section[]).find(s => SECTION_ROUTES[s].includes(name)) ?? null
})

// Головне меню (другий рядок)
const MAIN_NAV: { section: Section; label: string; to: string }[] = [
    { section: 'home', label: 'Головна', to: 'home' },
    { section: 'about', label: 'Про сервер', to: 'about-server' },
    { section: 'leaders', label: 'Таблиця лідерів', to: 'leaderboard' },
    { section: 'support', label: 'Підтримати проєкт', to: 'support-project' },
]

const loginRef = ref<InstanceType<typeof Login> | null>(null)
const registerRef = ref<InstanceType<typeof Register> | null>(null)
const recoverRef = ref<InstanceType<typeof RecoverPass> | null>(null)
const recoverPassCodeRef = ref<InstanceType<typeof RecoverPassCode> | null>(null)

const { wrapAsyncCall } = useAsyncCallWrapper()
const serverStatusCode = ref<{ online: boolean; count_online: number } | null>(null)
const accountsCount = ref<number | null>(null)

const isServerOnline = computed(() => {
    return !!(serverStatusCode.value?.online && serverStatusCode.value?.count_online)
})

function formatStatNumber(value: number): string {
    return new Intl.NumberFormat('uk-UA').format(value).replace(/ /g, ' ')
}

const formattedAccountsCount = computed(() => {
    return accountsCount.value != null ? formatStatNumber(accountsCount.value) : '–'
})

const formattedOnlineCount = computed(() => {
    if (!serverStatusCode.value) return '–'
    if (isServerOnline.value) return formatStatNumber(serverStatusCode.value!.count_online)
    return 0
})

onMounted(async () => {
    document.addEventListener('click', handleClickOutside)
    await userStore.getOnline()
    await wrapAsyncCall(async () => {
        const { data } = await fetchGet('online')
        serverStatusCode.value = data
    })
    await wrapAsyncCall(async () => {
        const { data } = await fetchGet('allGameUsers')
        accountsCount.value = data
    })
})

onUnmounted(() => {
    document.removeEventListener('click', handleClickOutside)
    setBodyScrollLocked(false)
    clearInterval(pollsUnreadTimer)
})

function toggleBurger() {
    isBurgerOpen.value = !isBurgerOpen.value
}

function closeBurger() {
    isBurgerOpen.value = false
}

function setBodyScrollLocked(locked: boolean) {
    document.documentElement.classList.toggle('overflow-hidden', locked)
    document.body.classList.toggle('overflow-hidden', locked)
}

watch(isBurgerOpen, (open) => {
    setBodyScrollLocked(open)
})

// Перехід на іншу сторінку закриває меню
watch(() => route.fullPath, () => {
    isToolsOpen.value = false
    isBurgerOpen.value = false
})

function toggleTools(event: MouseEvent) {
    event.stopPropagation()
    isToolsOpen.value = !isToolsOpen.value
}

function handleClickOutside(event: MouseEvent) {
    if (toolsDropdownRef.value && !toolsDropdownRef.value.contains(event.target as Node)) {
        isToolsOpen.value = false
    }
}

function openLogin() {
    closeBurger()
    loginRef.value?.showDia()
}

function openRegister() {
    closeBurger()
    registerRef.value?.showDia()
}
</script>

<template>
    <header class="header">
        <!-- Верхній рядок: розділи з іконками, статистика сервера, соцмережі -->
        <div class="header-top">
            <nav class="header-top__links" aria-label="Розділи">
                <router-link :to="{ name: 'forum' }" class="header-top__link" :class="{ 'header-top__link--active': activeSection === 'forum' }">
                    <img src="@/assets/icons/header/top-forum.svg" alt="" class="header-top__icon"><span class="hdr-text">Форум</span>
                </router-link>
                <img src="@/assets/icons/header/header-dot.svg" alt="" class="header-dot">
                <router-link :to="{ name: 'market' }" class="header-top__link" :class="{ 'header-top__link--active': activeSection === 'market' }">
                    <img src="@/assets/icons/header/top-bazar.svg" alt="" class="header-top__icon"><span class="hdr-text">Ринок Valor</span>
                </router-link>
                <img src="@/assets/icons/header/header-dot.svg" alt="" class="header-dot">
                <a href="https://db.valor.in.ua/" target="_blank" rel="noopener noreferrer" class="header-top__link">
                    <img src="@/assets/icons/header/top-database.svg" alt="" class="header-top__icon"><span class="hdr-text">База даних</span>
                </a>
                <img src="@/assets/icons/header/header-dot.svg" alt="" class="header-dot">
                <div ref="toolsDropdownRef" class="header-tools" :class="{ 'header-tools--open': isToolsOpen }">
                    <button
                        type="button"
                        class="header-top__link"
                        :class="{ 'header-top__link--active': activeSection === 'tools' }"
                        :aria-expanded="isToolsOpen"
                        @click="toggleTools"
                    >
                        <img src="@/assets/icons/header/top-tools.svg" alt="" class="header-top__icon"><span class="hdr-text">Інструменти</span>
                        <img src="@/assets/icons/header/top-chevron.svg" alt="" class="header-tools__chevron">
                    </button>
                    <Transition name="header-dropdown">
                        <div v-show="isToolsOpen" class="header-tools__menu">
                            <router-link :to="{ name: 'tract-calculator' }" class="header-tools__item" @click="isToolsOpen = false">
                                <img src="@/assets/icons/book-icon.svg" alt="" class="header-tools__item-icon">
                                <span class="hdr-text">Калькулятор трактатів</span>
                            </router-link>
                            <a
                                href="https://db.valor.in.ua/pet-skills"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="header-tools__item"
                                @click="isToolsOpen = false"
                            >
                                <img src="@/assets/icons/pet-skills-icon.svg" alt="" class="header-tools__item-icon">
                                <span class="hdr-text">Вміння вихованців</span>
                            </a>
                        </div>
                    </Transition>
                </div>
            </nav>

            <div class="header-top__right">
                <div class="header-stat">
                    <span class="header-stat__label hdr-text">Акаунтів</span>
                    <img src="@/assets/icons/header/top-accounts.svg" alt="" class="header-stat__icon">
                    <span class="header-stat__value hdr-text">{{ formattedAccountsCount }}</span>
                </div>
                <div class="header-stat">
                    <span class="header-stat__label hdr-text">Онлайн</span>
                    <span class="header-stat__online" aria-hidden="true">
                        <img v-if="isServerOnline" src="@/assets/icons/online-indicator.png" alt="">
                        <img v-else src="@/assets/icons/offline-indicator.png" alt="">
                    </span>
                    <span class="header-stat__value hdr-text" :class="{ 'header-stat__value--offline': !isServerOnline && serverStatusCode }">
                        {{ formattedOnlineCount }}
                    </span>
                </div>
                <img src="@/assets/icons/header/header-dot.svg" alt="" class="header-dot header-top__desktop">
                <a href="https://discord.gg/3Ma5DaMUzQ" target="_blank" rel="noopener noreferrer" class="header-social header-top__desktop" aria-label="Discord">
                    <img src="@/assets/icons/header/top-discord.svg" alt="">
                </a>
                <a href="https://t.me/+ezWwek1xldA3NzA6" target="_blank" rel="noopener noreferrer" class="header-social header-top__desktop" aria-label="Telegram">
                    <img src="@/assets/icons/header/top-telegram.svg" alt="">
                </a>
            </div>
        </div>

        <!-- Головний рядок: логотип і меню ліворуч, реєстрація і вхід праворуч -->
        <div class="header-main">
            <div class="header-main__left">
                <router-link :to="{ name: 'home' }" class="header-main__logo" aria-label="Valor – на головну">
                    <img src="@/assets/images/header-logo-valor.png" alt="Valor">
                    <img v-if="isWinter" class="header-main__logo-hat" src="@/assets/images/santa-hat.svg" alt="">
                </router-link>

                <nav class="header-nav" aria-label="Головне меню">
                    <router-link
                        v-for="item of MAIN_NAV"
                        :key="item.section"
                        :to="{ name: item.to }"
                        class="header-nav__item"
                        :class="{ 'header-nav__item--active': activeSection === item.section }"
                    >
                        <span class="header-nav__text hdr-text">{{ item.label }}</span>
                        <span class="header-nav__ornament header-nav__ornament--top" aria-hidden="true"><i /><b /><i /></span>
                        <span class="header-nav__ornament header-nav__ornament--bottom" aria-hidden="true"><i /><b /><i /></span>
                    </router-link>
                </nav>
            </div>

            <div class="header-auth">
                <template v-if="!userStore.isLoggedIn">
                    <button type="button" class="header-auth__register" @click="registerRef?.showDia()"><span class="hdr-text">Реєстрація</span></button>
                    <button type="button" class="header-pill" @click="loginRef?.showDia()">
                        <span class="hdr-text">Вхід</span>
                        <img src="@/assets/icons/header/top-login.svg" alt="" class="header-pill__arrow">
                    </button>
                </template>
                <router-link
                    v-else
                    :to="{ name: 'profile' }"
                    class="header-pill"
                    :title="pollsStore.unreadCount > 0 ? `Нових голосувань: ${pollsStore.unreadCount}` : undefined"
                >
                    <span class="hdr-text">Кабінет</span>
                    <img src="@/assets/icons/header/top-login.svg" alt="" class="header-pill__arrow">
                    <span v-if="pollsStore.unreadCount > 0" class="header-polls-badge">{{ pollsUnreadLabel }}</span>
                </router-link>
            </div>

            <button type="button" class="header-burger" :aria-expanded="isBurgerOpen" aria-label="Меню" @click="toggleBurger">
                <span
                    v-if="userStore.isLoggedIn && pollsStore.unreadCount > 0 && !isBurgerOpen"
                    class="header-polls-badge header-polls-badge--burger"
                >{{ pollsUnreadLabel }}</span>
                <img src="@/assets/images/burger-icon.svg" alt="" class="header-burger__icon" :class="{ 'header-burger__icon--hidden': isBurgerOpen }">
                <img src="@/assets/images/burger-icon-close.svg" alt="" class="header-burger__icon" :class="{ 'header-burger__icon--hidden': !isBurgerOpen }">
            </button>
        </div>

        <img class="header-mask" src="@/assets/images/header-mask.png" alt="">

        <!-- Мобільне меню -->
        <div class="header-burger-content" :class="{ 'header-burger-content--open': isBurgerOpen }">
            <nav class="header-burger-menu" aria-label="Меню">
                <router-link
                    v-for="item of MAIN_NAV"
                    :key="item.section"
                    :to="{ name: item.to }"
                    class="header-burger-link"
                    :class="{ 'header-burger-link--active': activeSection === item.section }"
                >{{ item.label }}</router-link>

                <div class="header-burger-divider" />

                <router-link :to="{ name: 'forum' }" class="header-burger-sublink" :class="{ 'header-burger-sublink--active': activeSection === 'forum' }">
                    <img src="@/assets/icons/header/top-forum.svg" alt=""><span class="hdr-text">Форум</span>
                </router-link>
                <router-link :to="{ name: 'market' }" class="header-burger-sublink" :class="{ 'header-burger-sublink--active': activeSection === 'market' }">
                    <img src="@/assets/icons/header/top-bazar.svg" alt=""><span class="hdr-text">Ринок Valor</span>
                </router-link>
                <a href="https://db.valor.in.ua/" target="_blank" rel="noopener noreferrer" class="header-burger-sublink" @click="closeBurger">
                    <img src="@/assets/icons/header/top-database.svg" alt=""><span class="hdr-text">База даних</span>
                </a>
                <router-link :to="{ name: 'tract-calculator' }" class="header-burger-sublink" :class="{ 'header-burger-sublink--active': activeSection === 'tools' }">
                    <img src="@/assets/icons/header/top-tools.svg" alt=""><span class="hdr-text">Калькулятор трактатів</span>
                </router-link>
                <a href="https://db.valor.in.ua/pet-skills" target="_blank" rel="noopener noreferrer" class="header-burger-sublink" @click="closeBurger">
                    <img src="@/assets/icons/header/top-tools.svg" alt=""><span class="hdr-text">Вміння вихованців</span>
                </a>

                <div class="header-burger-divider" />

                <div v-if="!userStore.isLoggedIn" class="header-burger-auth">
                    <button type="button" class="header-auth__register" @click="openRegister"><span class="hdr-text">Реєстрація</span></button>
                    <button type="button" class="header-pill" @click="openLogin">
                        <span class="hdr-text">Вхід</span>
                        <img src="@/assets/icons/header/top-login.svg" alt="" class="header-pill__arrow">
                    </button>
                </div>
                <template v-else>
                    <router-link :to="{ name: 'profile' }" class="header-pill">
                        <span class="hdr-text">Особистий кабінет</span>
                        <img src="@/assets/icons/header/top-login.svg" alt="" class="header-pill__arrow">
                    </router-link>
                    <router-link v-if="pollsStore.unreadCount > 0" :to="{ name: 'polls' }" class="header-burger-polls">
                        Нові голосування
                        <span class="header-polls-badge header-polls-badge--inline">{{ pollsUnreadLabel }}</span>
                    </router-link>
                </template>

                <div class="header-burger-socials">
                    <a href="https://discord.gg/3Ma5DaMUzQ" target="_blank" rel="noopener noreferrer" aria-label="Discord" @click="closeBurger">
                        <img src="@/assets/icons/header/top-discord.svg" alt="">
                    </a>
                    <a href="https://t.me/+ezWwek1xldA3NzA6" target="_blank" rel="noopener noreferrer" aria-label="Telegram" @click="closeBurger">
                        <img src="@/assets/icons/header/top-telegram.svg" alt="">
                    </a>
                </div>
            </nav>
        </div>
    </header>

    <!-- Modal Components -->
    <Login ref="loginRef" @openRegistration="registerRef?.showDia" @openRecoverPass="recoverRef?.showDia"/>
    <Register ref="registerRef" @openLogin="loginRef?.showDia" />
    <RecoverPass ref="recoverRef" @openLogin="loginRef?.showDia" @openRecoverPassCode="recoverPassCodeRef?.showDia"/>
    <RecoverPassCode ref="recoverPassCodeRef" />
</template>

<style scoped lang="scss">
// Макет: Figma «Valor Server PW», сторінка Home → Header.
// Шрифт — Vollkorn SC: верхній рядок SemiBold 10/12 px, меню Regular 16 px з трекінгом −0.02em (−0.32 px).
$text: #f8f8f8;
$gold-text: linear-gradient(180deg, #f8f8f8 0%, #fadfae 65.94%, #fbd298 94.2%);
$burger-from: 1080px;
// вміст хедера, як і раніше: не ширше 1390 px по центру, з боковим відступом 2vw (від 10 до 50 px)
$side-padding: max(clamp(10px, 2vw, 50px), calc((100% - 1390px) / 2));

.header {
    position: fixed;
    top: 0;
    left: 0;
    z-index: 100;
    width: 100%;
    background: #0a0a0a;
    color: $text;
    font-family: "VollkornSC", serif;
}

// Великі літери Vollkorn SC сидять вище середини рядка на 0.0825em
// (висхідна 952, низхідна 441, висота великих 676 одиниць з 1000): опускаємо текст,
// щоб він стояв по центру поруч з іконками й усередині кнопок і рамок
.hdr-text {
    position: relative;
    top: 0.0825em;
}

.header-dot {
    display: block;
    width: 2px;
    height: 2px;
    flex-shrink: 0;
}

// ---------------------------------------------------------------- верхній рядок

.header-top {
    position: relative;
    z-index: 102;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    height: 34px;
    padding: 0 $side-padding 1px;

    @media (max-width: $burger-from) {
        padding: 0 20px 1px;
    }
    background: #0a0a0a;
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: 0.02em;
    text-transform: uppercase;

    // лінія під рядком: світла по краях, зникає до центру
    &::after {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 1px;
        background: linear-gradient(90deg,
            rgba(252, 239, 213, 0.2) 0%, rgba(252, 239, 213, 0.2) 26%,
            rgba(252, 239, 213, 0) 50%,
            rgba(252, 239, 213, 0.2) 74%, rgba(252, 239, 213, 0.2) 100%);
        pointer-events: none;
    }

    &__links {
        display: flex;
        align-items: center;
        gap: 20px;
        white-space: nowrap;

        @media (max-width: $burger-from) {
            display: none;
        }
    }

    &__link {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 0;
        border: none;
        background: none;
        color: $text;
        font: inherit;
        letter-spacing: inherit;
        text-transform: inherit;
        text-decoration: none;
        white-space: nowrap;
        cursor: pointer;
        opacity: 0.8;
        transition: opacity 0.2s ease;

        &:hover,
        &--active {
            opacity: 1;
        }
    }

    &__icon {
        display: block;
        width: 12px;
        height: 12px;
        flex-shrink: 0;
    }

    &__right {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 25px;
        margin-left: auto;
        white-space: nowrap;

        @media (max-width: $burger-from) {
            gap: 16px;
            width: 100%;
            justify-content: space-between;
        }
    }

    // на телефоні соцмережі — у бургер-меню
    &__desktop {
        @media (max-width: $burger-from) {
            display: none !important;
        }
    }
}

.header-tools {
    position: relative;

    &__chevron {
        display: block;
        width: 10px;
        height: 10px;
        transition: transform 0.25s ease;
    }

    &--open &__chevron {
        transform: rotate(180deg);
    }

    &--open > .header-top__link {
        opacity: 1;
    }

    &__menu {
        position: absolute;
        top: calc(100% + 14px);
        left: -15px;
        z-index: 110;
        display: flex;
        flex-direction: column;
        gap: 15px;
        width: max-content;
        padding: 15px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 15px;
        backdrop-filter: blur(70px);
        -webkit-backdrop-filter: blur(70px);
        background:
            linear-gradient(rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.1)),
            rgba(0, 0, 0, 0.8);
        text-transform: none;
        transform-origin: top center;
    }

    &__item {
        display: flex;
        align-items: center;
        gap: 10px;
        color: $text;
        font-size: 14px;
        font-weight: 400;
        line-height: 1.2;
        letter-spacing: normal;
        text-decoration: none;
        white-space: nowrap;
        transition: opacity 0.2s ease;

        &:hover {
            opacity: 0.7;
        }
    }

    &__item-icon {
        width: 18px;
        height: 15px;
        flex-shrink: 0;
    }
}

.header-stat {
    display: flex;
    align-items: center;
    gap: 5px;

    &__label {
        opacity: 0.8;
    }

    &__icon {
        display: block;
        width: 12px;
        height: 12px;
    }

    // індикатор 60×60 разом із сяйвом, по центру квадрата 12×12, як у макеті
    &__online {
        position: relative;
        width: 12px;
        height: 12px;
        flex-shrink: 0;

        img {
            position: absolute;
            inset: -200%;
            width: 500%;
            height: 500%;
            max-width: none;
            pointer-events: none;
        }
    }

    &__value {
        font-size: 12px;

        &--offline {
            color: #e57373;
        }
    }
}

.header-social {
    display: flex;
    align-items: center;
    transition: opacity 0.2s ease;

    &:hover {
        opacity: 0.7;
    }

    img {
        display: block;
    }
}

// ---------------------------------------------------------------- головний рядок

.header-main {
    position: relative;
    z-index: 101;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding: 20px $side-padding;
    background: #0a0a0a;

    @media (max-width: $burger-from) {
        padding: 8px 20px;
    }

    &__left {
        display: flex;
        align-items: center;
        gap: clamp(28px, 4.2vw, 60px);
    }

    &__logo {
        position: relative;
        display: block;
        flex-shrink: 0;

        img {
            display: block;
            width: 150px;
            height: 32px;

            @media (max-width: $burger-from) {
                width: 120px;
                height: auto;
            }
        }

        // Зимова шапка на літері «O»; у відсотках, щоб трималася місця за обох розмірів лого
        .header-main__logo-hat {
            position: absolute;
            top: -38%;
            left: 51.5%;
            width: 18%;
            height: auto;
            pointer-events: none;
        }
    }
}

.header-nav {
    display: flex;
    align-items: center;
    gap: clamp(28px, 3.5vw, 50px);

    @media (max-width: $burger-from) {
        display: none;
    }

    &__item {
        position: relative;
        display: flex;
        align-items: center;
        color: $text;
        font-size: 16px;
        line-height: 18px;
        letter-spacing: -0.02em;
        text-transform: uppercase;
        text-decoration: none;
        white-space: nowrap;
        transition: opacity 0.2s ease;

        &:hover {
            opacity: 0.7;
        }

        &--active {
            &:hover {
                opacity: 1;
            }

            .header-nav__text {
                background: $gold-text;
                -webkit-background-clip: text;
                background-clip: text;
                color: transparent;
            }

            .header-nav__ornament {
                display: flex;
            }
        }
    }

    // Рамка навколо активного пункту: орнамент з макета знизу і його дзеркальна копія зверху
    // (завитки по краях, тонка золота смужка між ними). Ширина — 108 px, як у макеті, або ширше під довгий підпис.
    &__ornament {
        position: absolute;
        left: 50%;
        display: none;
        align-items: flex-end;
        width: max(108px, calc(100% + 28px));
        height: 13px;
        transform: translateX(-50%);
        pointer-events: none;

        &--bottom {
            top: calc(50% + 4.5px);
        }

        &--top {
            top: calc(50% - 17.5px);
            transform: translateX(-50%) scaleY(-1);
        }

        i {
            flex-shrink: 0;
            width: 12px;
            height: 100%;
            background: url("@/assets/icons/header/nav-active-sm.svg") no-repeat;
            background-size: 108px 13px;

            &:first-child { background-position: left top; }
            &:last-child { background-position: right top; }
        }

        b {
            flex: 1;
            height: 1px;
            background: #fbd298;
        }
    }
}

// реєстрація і вхід праворуч у головному рядку
.header-auth {
    display: flex;
    align-items: center;
    gap: 25px;

    @media (max-width: $burger-from) {
        display: none;
    }

    &__register {
        padding: 0;
        border: none;
        background: none;
        color: $text;
        font-family: inherit;
        font-size: 16px;
        line-height: 1;
        letter-spacing: -0.02em;
        text-transform: uppercase;
        white-space: nowrap;
        cursor: pointer;
        opacity: 0.7;
        transition: opacity 0.2s ease;

        &:hover {
            opacity: 1;
        }
    }
}

.header-pill {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    height: 31px;
    padding: 0 15px;
    border: none;
    border-radius: 51px;
    background: rgba(250, 250, 250, 0.1);
    color: $text;
    font-family: inherit;
    font-size: 16px;
    line-height: 1;
    letter-spacing: -0.02em;
    text-transform: uppercase;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.2s ease;

    &:hover {
        background: rgba(250, 250, 250, 0.18);
    }

    // іконка «Back» з макета, віддзеркалена (вказує вправо)
    &__arrow {
        display: block;
        width: 12px;
        height: 12px;
        transform: scaleX(-1);
    }
}

// м'яке затінення під хедером
.header-mask {
    position: absolute;
    top: 95%;
    left: 0;
    z-index: 100;
    width: 100%;
    height: clamp(50px, 6vw, 113px);
    pointer-events: none;
}

// ---------------------------------------------------------------- бургер

.header-burger {
    position: relative;
    z-index: 1002;
    display: none;
    width: 40px;
    height: 40px;
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;

    @media (max-width: $burger-from) {
        display: block;
    }

    &__icon {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        transition: opacity 0.3s ease;

        &--hidden {
            opacity: 0;
        }
    }
}

.header-burger-content {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    z-index: 1001;
    height: 0;
    overflow: hidden;
    overscroll-behavior: contain;
    background: #0a0a0a;
    transition: height 0.3s ease-out;
    -webkit-overflow-scrolling: touch;

    &--open {
        height: calc(100dvh - 100%);
        overflow-y: auto;
        scrollbar-width: thin;
        scrollbar-color: rgba(248, 248, 248, 0.35) transparent;
    }
}

.header-burger-menu {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
    max-width: 400px;
    margin: 0 auto;
    padding: 28px 20px calc(28px + env(safe-area-inset-bottom, 0px));
}

.header-burger-link {
    color: $text;
    font-size: 20px;
    letter-spacing: -0.02em;
    text-transform: uppercase;
    text-decoration: none;

    &--active {
        background: $gold-text;
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
    }
}

.header-burger-sublink {
    display: flex;
    align-items: center;
    gap: 6px;
    color: $text;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    text-decoration: none;
    opacity: 0.8;

    img {
        display: block;
        width: 14px;
        height: 14px;
    }

    &--active {
        color: #fbd298;
        opacity: 1;
    }
}

.header-burger-divider {
    width: 100%;
    height: 1px;
    background: linear-gradient(90deg, rgba(252, 239, 213, 0), rgba(252, 239, 213, 0.25), rgba(252, 239, 213, 0));
}

.header-burger-auth {
    display: flex;
    align-items: center;
    gap: 25px;
}

.header-burger-polls {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #fbd298;
    font-family: "Candara", sans-serif;
    font-size: 16px;
    text-decoration: none;
}

.header-burger-socials {
    display: flex;
    align-items: center;
    gap: 36px;

    img {
        display: block;
        height: 24px;
        width: auto;
    }
}

// ---------------------------------------------------------------- лічильник нових голосувань

.header-polls-badge {
    position: absolute;
    top: -7px;
    right: -9px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 99px;
    background: #e53935;
    color: #fff;
    font-family: "Candara", sans-serif;
    font-size: 11px;
    font-weight: 700;
    line-height: 18px;
    letter-spacing: normal;
    text-align: center;
    pointer-events: none;
    animation: header-polls-pulse 1.6s infinite;

    &--burger {
        top: -2px;
        right: -4px;
        z-index: 3;
    }

    &--inline {
        position: static;
        animation: none;
    }
}

@keyframes header-polls-pulse {
    0% { box-shadow: 0 0 0 0 rgba(229, 57, 53, 0.7); }
    70% { box-shadow: 0 0 0 8px rgba(229, 57, 53, 0); }
    100% { box-shadow: 0 0 0 0 rgba(229, 57, 53, 0); }
}

.header-dropdown-enter-active,
.header-dropdown-leave-active {
    transition: opacity 0.25s ease, transform 0.25s ease;
}

.header-dropdown-enter-from,
.header-dropdown-leave-to {
    opacity: 0;
    transform: translateY(-8px) scale(0.98);
}
</style>
