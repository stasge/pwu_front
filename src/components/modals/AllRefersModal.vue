<script setup lang='ts'>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useToast } from 'vue-toastification';
import { useAsyncCallWrapper } from '@/composables/useAsyncCallWrapper';
import { useUserStore } from '@/stores/userStore';
import { fetchPost } from '@/utils/fetchApi';
import { ukPlural } from '@/utils/dateUtils';
import type { RefNameLVLModel } from '@/models/user';
import {
    REFERRAL_MAX_STEP,
    REFERRAL_TIERS,
    cultivationLevel,
    cultivationName,
    referralCultivation,
    referralStep,
    type ReferralTier,
} from '@/data/referralRewards';
import chestClosedImg from '@/assets/images/chest-closed.png';
import chestOpenedImg from '@/assets/images/chest-opened.png';
import chestEmptyImg from '@/assets/images/chest-empty.png';

// «Мої реферали» у кабінеті: список запрошених із прогресом до трьох скринь і, в тому ж вікні, сама скриня —
// що всередині та кому з персонажів її надіслати. Оформлення — як у RoleActivityModal і TopUpModal.
type ChestState = 'closed' | 'ready' | 'taken'
type View = 'list' | 'chest' | 'sent'

interface RewardRole {
    id: number
    name: string
    level: number
}
interface RewardAccount {
    id: number
    username: string
    roles: RewardRole[]
}

const toast = useToast()
const userStore = useUserStore()
const { wrapAsyncCall } = useAsyncCallWrapper()

const showed = ref(false)
const view = ref<View>('list')

const CHEST_IMAGES: Record<ChestState, string> = { closed: chestClosedImg, ready: chestOpenedImg, taken: chestEmptyImg }

const chestState = (r: RefNameLVLModel, tier: ReferralTier): ChestState => {
    const value = r[tier.field]
    return value === 2 ? 'taken' : value === 1 ? 'ready' : 'closed'
}

// ---------- Список ----------
const rows = computed(() => (userStore.user?.refers ?? []).map(r => {
    const step = referralStep(r)
    const next = REFERRAL_TIERS.find(t => t.step > step)
    const chests = REFERRAL_TIERS.map(tier => ({ tier, state: chestState(r, tier) }))
    const ready = chests.filter(c => c.state === 'ready').length
    const left = next ? next.step - step : 0
    return {
        refer: r,
        step,
        chests,
        ready,
        percent: (step / REFERRAL_MAX_STEP) * 100,
        cultivation: cultivationName(referralCultivation(r)),
        level: cultivationLevel(step),
        hint: next
            ? `До скрині ${next.level} – ще ${left} ${ukPlural(left, 'ступінь', 'ступені', 'ступенів')}`
            : 'Найвищий ступінь',
    }
}).sort((a, b) => Number(b.ready > 0) - Number(a.ready > 0) || b.step - a.step))

const readyCount = computed(() => rows.value.reduce((sum, r) => sum + r.ready, 0))
const takenCount = computed(() => rows.value.reduce((sum, r) => sum + r.chests.filter(c => c.state === 'taken').length, 0))

const copyCode = () => {
    navigator.clipboard.writeText(userStore.user?.my_ref ?? '')
        .then(() => toast.success('Реферальний код скопійовано'))
        .catch(() => toast.error('Не вдалося скопіювати'))
}

// Повернення зі скрині — на те саме місце списку
const listBody = ref<HTMLElement | null>(null)
let listScroll = 0

const backToList = async () => {
    view.value = 'list'
    await nextTick()
    if (listBody.value) listBody.value.scrollTop = listScroll
}

// ---------- Скриня ----------
const chestTier = ref<ReferralTier>(REFERRAL_TIERS[0])
/** null — скриню відкрили з прикладу в порожньому списку. */
const chestRefer = ref<RefNameLVLModel | null>(null)
const accounts = ref<RewardAccount[]>([])
const selectedRole = ref<RewardRole | null>(null)
const sending = ref(false)

const currentState = computed<ChestState>(() => chestRefer.value ? chestState(chestRefer.value, chestTier.value) : 'closed')
const accountsWithRoles = computed(() => accounts.value.filter(a => a.roles.length))

const chestTitle = computed(() => view.value === 'sent' ? 'Скриню надіслано' : `Скриня ${chestTier.value.level}`)
const chestSub = computed(() => {
    if (view.value === 'sent') return `Персонаж ${selectedRole.value?.name ?? ''}`
    return chestRefer.value ? `За реферала ${chestRefer.value.name}` : chestTier.value.cultivation
})

const showChest = (tier: ReferralTier, refer: RefNameLVLModel | null) => {
    listScroll = listBody.value?.scrollTop ?? 0
    chestTier.value = tier
    chestRefer.value = refer
    accounts.value = []
    selectedRole.value = null
    view.value = 'chest'
}

/** «Bad request» бек відповідає, коли скриню вже забрали або культивацію ще не підтверджено. */
const onChestError = (e: any) => {
    if (e?.data?.msg !== 'Bad request') return false
    toast.error('Цю скриню зараз не можна забрати. Оновіть сторінку й спробуйте ще раз.')
    return true
}

const openChest = async (tier: ReferralTier, refer: RefNameLVLModel) => {
    if (chestState(refer, tier) !== 'ready') {
        showChest(tier, refer)
        return
    }
    await wrapAsyncCall(async () => {
        const res = await fetchPost('user/checkRef', { id_ref: refer.id, lvl: tier.step })
        if (!Array.isArray(res?.data)) return
        showChest(tier, refer)
        accounts.value = res.data.map((acc: any) => ({
            id: acc.id,
            username: acc.username,
            roles: (acc.roles ?? []).map((r: any) => ({ id: r.id, name: r.name, level: r.level ?? 0 })),
        }))
        const roles = accounts.value.flatMap(a => a.roles)
        if (roles.length === 1) selectedRole.value = roles[0]
    }, onChestError)
}

const sendChest = async () => {
    if (sending.value || !selectedRole.value || !chestRefer.value) return
    sending.value = true
    try {
        await wrapAsyncCall(async () => {
            await fetchPost('user/useRef', {
                id_ref: chestRefer.value?.id,
                lvl: chestTier.value.step,
                id_role: selectedRole.value?.id,
            })
            view.value = 'sent'
            userStore.loadUser()
        }, onChestError)
    } finally {
        sending.value = false
    }
}

// ---------- Вікно ----------
const showDia = () => {
    view.value = 'list'
    showed.value = true
}
const close = () => { showed.value = false }

const onKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
}

watch(showed, value => {
    if (value) document.addEventListener('keydown', onKeydown)
    else document.removeEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))

defineExpose({ showDia })
</script>
<template>
    <Teleport to="body">
        <Transition name="rf-fade">
            <div v-if="showed" class="rf-mask" @click.self="close">
                <div class="rf" role="dialog" aria-modal="true" aria-label="Мої реферали">
                    <div class="rf__corner rf__corner--top-left"></div>
                    <div class="rf__corner rf__corner--top-right"></div>
                    <div class="rf__corner rf__corner--bottom-left"></div>
                    <div class="rf__corner rf__corner--bottom-right"></div>

                    <button type="button" class="rf__close" aria-label="Закрити" @click="close">
                        <i class="pi pi-times"></i>
                    </button>

                    <!-- Список рефералів -->
                    <template v-if="view === 'list'">
                        <div class="rf__head">
                            <h2 class="rf__name">Мої реферали</h2>
                            <p class="rf__sub">Друг росте в культивації – ви обоє отримуєте по скрині, кожен свою</p>
                            <button v-if="userStore.user?.my_ref" type="button" class="rf__code" aria-label="Скопіювати реферальний код" @click="copyCode">
                                <span>Ваш код</span>
                                <b>{{ userStore.user.my_ref }}</b>
                                <i class="pi pi-copy"></i>
                            </button>
                        </div>

                        <div v-if="rows.length" class="rf__stats">
                            <div class="rf__stat">
                                <span class="rf__stat-label">Запрошено</span>
                                <span class="rf__stat-value">{{ rows.length }}</span>
                            </div>
                            <div class="rf__stat" :class="{ 'rf__stat--ready': readyCount }">
                                <span class="rf__stat-label">Можна забрати</span>
                                <span class="rf__stat-value">{{ readyCount }}</span>
                            </div>
                            <div class="rf__stat">
                                <span class="rf__stat-label">Отримано скринь</span>
                                <span class="rf__stat-value">{{ takenCount }}</span>
                            </div>
                        </div>

                        <div class="rf__divider"></div>

                        <div ref="listBody" class="rf__body">
                            <template v-if="rows.length">
                                <ul class="rf__list">
                                    <li v-for="row in rows" :key="row.refer.id" class="rf-row" :class="{ 'rf-row--ready': row.ready }">
                                        <div class="rf-row__top">
                                            <span class="rf-row__name">{{ row.refer.name }}</span>
                                            <span class="rf-row__cult">{{ row.cultivation }} · {{ row.level }}</span>
                                        </div>
                                        <p class="rf-row__hint">{{ row.hint }}</p>

                                        <div class="rf-track">
                                            <div
                                                class="rf-track__line"
                                                role="progressbar"
                                                aria-valuemin="0"
                                                :aria-valuemax="REFERRAL_MAX_STEP"
                                                :aria-valuenow="row.step"
                                                :aria-label="`Культивація: ${row.cultivation}`"
                                            >
                                                <span class="rf-track__fill" :style="{ width: row.percent + '%' }"></span>
                                            </div>
                                            <span
                                                v-for="n in REFERRAL_MAX_STEP - 1"
                                                v-show="n % 3"
                                                :key="n"
                                                class="rf-track__tick"
                                                :class="{ 'is-passed': row.step >= n }"
                                                :style="{ left: (n / REFERRAL_MAX_STEP) * 100 + '%' }"
                                            ></span>
                                            <button
                                                v-for="chest in row.chests"
                                                :key="chest.tier.step"
                                                type="button"
                                                class="rf-chest"
                                                :class="`rf-chest--${chest.state}`"
                                                :style="{ left: (chest.tier.step / REFERRAL_MAX_STEP) * 100 + '%' }"
                                                :aria-label="`Скриня ${chest.tier.level}: ${{ closed: 'ще закрита', ready: 'забрати нагороду', taken: 'отримано' }[chest.state]}`"
                                                @click="openChest(chest.tier, row.refer)"
                                            >
                                                <span class="rf-chest__disc">
                                                    <img :src="CHEST_IMAGES[chest.state]" alt="">
                                                    <span v-if="chest.state === 'taken'" class="rf-chest__mark"><i class="pi pi-check"></i></span>
                                                    <span v-else-if="chest.state === 'closed'" class="rf-chest__mark rf-chest__mark--lock"><i class="pi pi-lock"></i></span>
                                                </span>
                                                <span class="rf-chest__label">{{ chest.state === 'ready' ? 'Забрати' : chest.tier.level }}</span>
                                            </button>
                                        </div>
                                    </li>
                                </ul>
                                <p class="rf__note">Натисніть на скриню, щоб побачити, що отримаєте ви, а що – друг.</p>
                            </template>

                            <!-- Ще нікого не запрошено -->
                            <template v-else>
                                <ol class="rf-steps">
                                    <li><span>1</span><p>Поділіться своїм кодом із другом</p></li>
                                    <li><span>2</span><p>Друг вводить його під час реєстрації на сайті</p></li>
                                    <li><span>3</span><p>За кожну культивацію нижче ви обоє отримуєте по скрині, кожен свою</p></li>
                                </ol>
                                <div class="rf-tiers">
                                    <button v-for="tier in REFERRAL_TIERS" :key="tier.step" type="button" class="rf-tier" @click="showChest(tier, null)">
                                        <img :src="chestClosedImg" alt="">
                                        <b>{{ tier.level }}</b>
                                        <span>{{ tier.cultivation }}</span>
                                    </button>
                                </div>
                                <p class="rf__note">Натисніть на скриню, щоб побачити, що отримаєте ви, а що – друг.</p>
                            </template>
                        </div>
                    </template>

                    <!-- Скриня: вміст і вибір персонажа -->
                    <template v-else>
                        <div class="rf-hero" :class="`rf-hero--${view === 'sent' ? 'ready' : currentState}`">
                            <span class="rf-hero__chest">
                                <img :src="view === 'sent' ? chestOpenedImg : CHEST_IMAGES[currentState]" alt="">
                            </span>
                            <div class="rf-hero__info">
                                <h2 class="rf__name">{{ chestTitle }}</h2>
                                <p class="rf__sub">{{ chestSub }}</p>
                                <button type="button" class="rf__back" @click="backToList">
                                    <i class="pi pi-arrow-left"></i> До списку
                                </button>
                            </div>
                        </div>

                        <div class="rf__divider"></div>

                        <div class="rf__body">
                            <p v-if="view === 'sent'" class="rf__state rf__state--ok">
                                <i class="pi pi-envelope"></i> Скриня надійде на ігрову пошту протягом кількох хвилин.
                            </p>
                            <p v-else-if="currentState === 'taken'" class="rf__state rf__state--ok">
                                <i class="pi pi-check"></i> Цю скриню ви вже отримали.
                            </p>
                            <p v-else-if="currentState === 'closed'" class="rf__state">
                                <i class="pi pi-lock"></i> Відкриється, коли реферал досягне культивації «{{ chestTier.cultivation }}» ({{ chestTier.level }}).
                            </p>

                            <section class="rf__section">
                                <h3 class="rf__section-title">Ваша скриня</h3>
                                <ul class="rf-loot">
                                    <li v-for="item in chestTier.items" :key="item.name">
                                        <span class="rf-loot__icon">
                                            <img v-if="item.icon" :src="item.icon" alt="">
                                            <i v-else class="pi pi-crown"></i>
                                        </span>
                                        <span class="rf-loot__name">{{ item.name }}</span>
                                        <span class="rf-loot__amount">×{{ item.amount }}</span>
                                    </li>
                                </ul>
                            </section>

                            <section v-if="view === 'chest' && currentState === 'ready'" class="rf__section">
                                <h3 class="rf__section-title">Кому надіслати</h3>
                                <p v-if="!accountsWithRoles.length" class="rf__state">
                                    На ваших ігрових акаунтах ще немає персонажів. Створіть персонажа в грі й поверніться по скриню.
                                </p>
                                <div v-for="acc in accountsWithRoles" :key="acc.id" class="rf-acc" role="radiogroup" :aria-label="`Персонажі акаунта ${acc.username}`">
                                    <span class="rf-acc__name"><i class="pi pi-user"></i> {{ acc.username }}</span>
                                    <div class="rf-acc__roles">
                                        <button
                                            v-for="role in acc.roles"
                                            :key="role.id"
                                            type="button"
                                            role="radio"
                                            class="rf-role"
                                            :class="{ 'is-selected': selectedRole?.id === role.id }"
                                            :aria-checked="selectedRole?.id === role.id"
                                            @click="selectedRole = role"
                                        >
                                            <span class="rf-role__name">{{ role.name }}</span>
                                            <span v-if="role.level" class="rf-role__lvl">{{ role.level }} рів.</span>
                                        </button>
                                    </div>
                                </div>
                            </section>

                            <section v-if="view === 'chest'" class="rf__section">
                                <h3 class="rf__section-title">Скриня друга</h3>
                                <ul class="rf-loot">
                                    <li v-for="item in chestTier.friendItems" :key="item.name">
                                        <span class="rf-loot__icon">
                                            <img v-if="item.icon" :src="item.icon" alt="">
                                            <i v-else class="pi pi-crown"></i>
                                        </span>
                                        <span class="rf-loot__name">{{ item.name }}</span>
                                        <span class="rf-loot__amount">×{{ item.amount }}</span>
                                    </li>
                                </ul>
                                <p class="rf__note rf__note--left">Приходить другові на ігрову пошту сама, щойно його персонаж виконає квест на культивацію «{{ chestTier.cultivation }}» ({{ chestTier.level }}).</p>
                            </section>
                        </div>

                        <div v-if="view === 'sent'" class="rf__foot">
                            <button type="button" class="fantasy-btn small" @click="backToList"><span>Чудово</span></button>
                        </div>
                        <div v-else-if="currentState === 'ready' && accountsWithRoles.length" class="rf__foot">
                            <button type="button" class="fantasy-btn small" :disabled="sending || !selectedRole" @click="sendChest">
                                <span>{{ selectedRole ? 'Надіслати скриню' : 'Оберіть персонажа' }}</span>
                            </button>
                        </div>
                    </template>
                </div>
            </div>
        </Transition>
    </Teleport>
</template>

<style scoped lang='scss'>
$gold: #fbd298;
$green: #AEE961;

@mixin gold-text {
    background: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
}

@mixin candara($size) {
    font-family: "Candara", sans-serif;
    font-size: $size;
    font-variant-numeric: lining-nums;
}

// Кнопка чату підтримки (z-index 9999) на телефоні лягає на скрині — поки вікно відкрите, ховаємо її
:global(body:has(.rf-mask) .support-chat-icon-container) {
    visibility: hidden;
}

.rf-mask {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(0, 0, 0, 0.75);
    backdrop-filter: blur(3px);
}

.rf {
    position: relative;
    width: min(620px, 100%);
    max-height: calc(100vh - 32px);
    max-height: calc(100dvh - 32px);
    display: flex;
    flex-direction: column;
    padding: 30px;
    color: #f8f8f8;
    background:
        radial-gradient(120% 60% at 0% 0%, rgba(251, 210, 152, 0.12) 0%, transparent 60%),
        #111;
    border: 1px solid rgba(250, 250, 250, 0.08);
    border-radius: 5px;
    box-shadow: 0 30px 80px rgba(0, 0, 0, 0.8);

    @media (max-width: 767px) {
        padding: 22px 16px;
    }

    &__corner {
        position: absolute;
        width: 10px;
        height: 10px;
        background: url('@/assets/images/profile-corner.svg') no-repeat center / contain;
        z-index: 1;
        pointer-events: none;

        &--top-left { top: -1px; left: -1px; }
        &--top-right { top: -1px; right: -1px; transform: rotate(90deg); }
        &--bottom-left { bottom: -1px; left: -1px; transform: rotate(-90deg); }
        &--bottom-right { bottom: -1px; right: -1px; transform: rotate(180deg); }
    }

    &__close {
        position: absolute;
        top: 16px;
        right: 16px;
        z-index: 2;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 1px solid rgba(250, 250, 250, 0.12);
        background: rgba(0, 0, 0, 0.4);
        color: rgba(248, 248, 248, 0.7);
        display: flex;
        align-items: center;
        justify-content: center;
        transition: color 0.2s ease, border-color 0.2s ease;

        &:hover {
            color: $gold;
            border-color: rgba(251, 210, 152, 0.5);
        }
    }

    &__head {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;
        padding-right: 40px;
    }

    &__name {
        @include gold-text;
        margin: 0;
        font-size: clamp(24px, 4vw, 32px);
        font-weight: 400;
        line-height: 1.1;
        letter-spacing: -0.05em;
        overflow-wrap: anywhere;
    }

    &__sub {
        @include candara(14px);
        margin: 0;
        color: rgba(248, 248, 248, 0.6);
        overflow-wrap: anywhere;
    }

    &__code {
        @include candara(14px);
        margin-top: 6px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 14px;
        border: 1px solid rgba(251, 210, 152, 0.35);
        border-radius: 16px;
        background: rgba(251, 210, 152, 0.1);
        color: rgba(248, 248, 248, 0.7);
        transition: background 0.2s ease, border-color 0.2s ease;

        b {
            color: $gold;
            letter-spacing: 0.04em;
        }

        i { font-size: 13px; color: $gold; }

        &:hover {
            background: rgba(251, 210, 152, 0.18);
            border-color: $gold;
        }
    }

    &__stats {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 10px;
        margin-top: 20px;

        @media (max-width: 767px) { gap: 6px; }
    }

    &__stat {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 6px;
        padding: 12px 14px;
        background: rgba(0, 0, 0, 0.4);
        border: 1px solid rgba(250, 250, 250, 0.06);
        border-radius: 5px;
        transition: border-color 0.2s ease;

        @media (max-width: 767px) { padding: 10px; }

        &--ready {
            border-color: rgba(251, 210, 152, 0.45);
            background: rgba(251, 210, 152, 0.08);

            .rf__stat-value { color: $gold; }
        }
    }

    &__stat-label {
        @include candara(12px);
        color: rgba(248, 248, 248, 0.6);
    }

    &__stat-value {
        font-size: 22px;
        line-height: 1;
    }

    &__divider {
        flex-shrink: 0;
        height: 1px;
        margin: 20px 0 18px;
        background: linear-gradient(90deg, transparent 0%, rgba(251, 210, 152, 0.35) 50%, transparent 100%);
    }

    &__body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 18px;
        padding-right: 6px;
        margin-right: -6px;

        &::-webkit-scrollbar { width: 4px; }
        &::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.4); border-radius: 4px; }
        &::-webkit-scrollbar-thumb { background: rgba(251, 210, 152, 0.5); border-radius: 4px; }
    }

    &__list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    &__note {
        @include candara(13px);
        margin: 0;
        text-align: center;
        color: rgba(248, 248, 248, 0.5);

        &--left { text-align: left; }
    }

    &__back {
        @include candara(13px);
        margin-top: 6px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border: 1px solid rgba(250, 250, 250, 0.15);
        border-radius: 14px;
        background: rgba(0, 0, 0, 0.3);
        color: rgba(248, 248, 248, 0.75);
        transition: color 0.2s ease, border-color 0.2s ease;

        i { font-size: 11px; }

        &:hover {
            color: $gold;
            border-color: rgba(251, 210, 152, 0.5);
        }
    }

    &__state {
        @include candara(15px);
        margin: 0;
        line-height: 1.45;
        padding: 12px 14px;
        border-radius: 5px;
        background: rgba(250, 250, 250, 0.05);
        color: rgba(248, 248, 248, 0.8);

        i { margin-right: 6px; font-size: 13px; color: $gold; }

        &--ok {
            background: rgba(174, 233, 97, 0.08);
            color: $green;

            i { color: inherit; }
        }
    }

    &__section {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    &__section-title {
        margin: 0;
        font-size: 16px;
        font-weight: 400;
        color: $gold;
    }

    &__foot {
        flex-shrink: 0;
        display: flex;
        justify-content: center;
        padding-top: 20px;

        .fantasy-btn:disabled { opacity: 0.5; }
    }
}

// ---------- Реферал у списку ----------
.rf-row {
    padding: 14px 16px 12px;
    background: rgba(250, 250, 250, 0.04);
    border: 1px solid rgba(250, 250, 250, 0.06);
    border-radius: 5px;

    @media (max-width: 767px) { padding: 12px 12px 10px; }

    &--ready {
        border-color: rgba(251, 210, 152, 0.35);
        background: linear-gradient(180deg, rgba(251, 210, 152, 0.09) 0%, rgba(251, 210, 152, 0.03) 100%);
    }

    &__top {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 2px 12px;

        // довге ім'я на телефоні не ламаємо посеред слова: культивація переходить під нього
        @media (max-width: 767px) { flex-wrap: wrap; }
    }

    &__name {
        min-width: 0;
        font-size: 18px;
        letter-spacing: -0.02em;
        overflow-wrap: anywhere;
    }

    &__cult {
        @include candara(14px);
        flex-shrink: 0;
        color: $gold;
    }

    &__hint {
        @include candara(13px);
        margin: 2px 0 0;
        color: rgba(248, 248, 248, 0.55);
    }
}

// Одна шкала на всі 9 ступенів культивації: скрині стоять на 3-му, 6-му й 9-му
.rf-track {
    --disc: 56px;

    position: relative;
    height: calc(var(--disc) + 26px);
    // остання скриня стоїть у кінці шкали, тому справа лишаємо половину її ширини
    margin: 12px calc(var(--disc) / 2 + 4px) 0 4px;

    @media (max-width: 767px) { --disc: 48px; }

    &__line {
        position: absolute;
        left: 0;
        right: 0;
        top: calc(var(--disc) / 2 - 4px);
        height: 8px;
        border-radius: 4px;
        background: rgba(248, 248, 248, 0.1);
        box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.6);
    }

    &__fill {
        position: absolute;
        inset: 0 auto 0 0;
        border-radius: inherit;
        background: linear-gradient(90deg, #e26f0f 0%, $gold 100%);
        box-shadow: 0 0 10px rgba(251, 210, 152, 0.35);
        transition: width 0.6s ease;
    }

    &__tick {
        position: absolute;
        top: calc(var(--disc) / 2 - 2px);
        width: 4px;
        height: 4px;
        margin-left: -2px;
        border-radius: 50%;
        background: rgba(248, 248, 248, 0.35);

        &.is-passed { background: rgba(17, 17, 17, 0.6); }
    }
}

.rf-chest {
    position: absolute;
    top: 0;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    padding: 0;
    border: none;
    background: none;
    color: inherit;

    &__disc {
        position: relative;
        width: var(--disc);
        height: var(--disc);
        border-radius: 50%;
        border: 2px solid rgba(248, 248, 248, 0.18);
        background: radial-gradient(circle at 50% 40%, #2a2620 0%, #151310 75%);
        display: flex;
        align-items: center;
        justify-content: center;
        transition: border-color 0.2s ease, box-shadow 0.2s ease;

        img {
            width: 74%;
            height: auto;
            transition: transform 0.2s ease;
        }
    }

    &:hover &__disc,
    &:focus-visible &__disc {
        border-color: rgba(251, 210, 152, 0.7);

        img { transform: translateY(-1px) scale(1.07); }
    }

    &__label {
        @include candara(13px);
        line-height: 1.2;
        white-space: nowrap;
        color: rgba(248, 248, 248, 0.6);
    }

    &__mark {
        position: absolute;
        right: -4px;
        bottom: -2px;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        border: 2px solid #171614;
        background: $green;
        color: #111;
        display: flex;
        align-items: center;
        justify-content: center;

        i { font-size: 9px; font-weight: 700; }

        &--lock {
            background: #4a4640;
            color: rgba(248, 248, 248, 0.8);
        }
    }

    &--closed &__disc img { filter: saturate(0.45) brightness(0.75); }

    &--taken {
        .rf-chest__disc {
            border-color: rgba(174, 233, 97, 0.5);

            img { filter: brightness(0.8); }
        }

        .rf-chest__label { color: $green; }
    }

    &--ready {
        z-index: 1;

        .rf-chest__disc {
            border-color: $gold;
            background: radial-gradient(circle at 50% 45%, #7a5524 0%, #1d1812 80%);
            animation: rf-glow 1.6s ease-in-out infinite alternate;
        }

        .rf-chest__label {
            padding: 2px 10px;
            border-radius: 10px;
            font-weight: 700;
            background: $gold;
            color: #1a1207;
        }

        &:hover .rf-chest__label { background: #ffe3bb; }
    }
}

@keyframes rf-glow {
    from { box-shadow: 0 0 6px rgba(251, 210, 152, 0.3); }
    to { box-shadow: 0 0 22px rgba(251, 210, 152, 0.65); }
}

// ---------- Порожній список ----------
.rf-steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;

    li {
        display: flex;
        align-items: center;
        gap: 12px;
    }

    span {
        flex-shrink: 0;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        border: 1px solid rgba(251, 210, 152, 0.45);
        color: $gold;
        font-size: 15px;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    p {
        @include candara(16px);
        margin: 0;
        line-height: 1.35;
    }
}

.rf-tiers {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;

    @media (max-width: 767px) { gap: 6px; }
}

.rf-tier {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 14px 8px;
    border: 1px solid rgba(251, 210, 152, 0.2);
    border-radius: 5px;
    background: radial-gradient(circle at 50% 30%, rgba(251, 210, 152, 0.14) 0%, rgba(0, 0, 0, 0.35) 70%);
    color: #f8f8f8;
    font-family: inherit;
    transition: border-color 0.2s ease;

    img { width: 72px; height: auto; transition: transform 0.2s ease; }
    b { font-size: 20px; font-weight: 400; color: $gold; }

    span {
        @include candara(13px);
        line-height: 1.25;
        color: rgba(248, 248, 248, 0.65);
    }

    &:hover {
        border-color: rgba(251, 210, 152, 0.7);

        img { transform: translateY(-2px) scale(1.05); }
    }
}

// ---------- Скриня ----------
.rf-hero {
    display: flex;
    align-items: center;
    gap: 20px;
    padding-right: 40px;

    @media (max-width: 767px) { gap: 14px; }

    &__chest {
        position: relative;
        flex-shrink: 0;
        width: 112px;
        height: 112px;
        display: flex;
        align-items: center;
        justify-content: center;

        @media (max-width: 767px) {
            width: 88px;
            height: 88px;
        }

        img {
            position: relative;
            width: 100%;
            height: auto;
            filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.6));
        }
    }

    &__info {
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
    }

    &--closed &__chest img { filter: saturate(0.6) brightness(0.85) drop-shadow(0 6px 8px rgba(0, 0, 0, 0.6)); }

    // Промені за скринею, яку можна забрати
    &--ready &__chest::before {
        content: '';
        position: absolute;
        inset: -14px;
        border-radius: 50%;
        background: repeating-conic-gradient(rgba(251, 210, 152, 0.3) 0deg 12deg, transparent 12deg 30deg);
        mask: radial-gradient(circle, #000 25%, transparent 70%);
        -webkit-mask: radial-gradient(circle, #000 25%, transparent 70%);
        animation: rf-rays 24s linear infinite;
    }
}

@keyframes rf-rays {
    to { transform: rotate(360deg); }
}

.rf-loot {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;

    @media (max-width: 520px) { grid-template-columns: 1fr; }

    li {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 12px 8px 8px;
        background: rgba(0, 0, 0, 0.35);
        border: 1px solid rgba(250, 250, 250, 0.06);
        border-radius: 5px;
    }

    &__icon {
        flex-shrink: 0;
        width: 34px;
        height: 34px;
        border: 1px solid rgba(251, 210, 152, 0.3);
        border-radius: 3px;
        background: #0b0b0b;
        display: flex;
        align-items: center;
        justify-content: center;

        img { width: 32px; height: 32px; }
        i { font-size: 16px; color: #d9a6ff; }
    }

    &__name {
        @include candara(15px);
        flex: 1;
        min-width: 0;
        line-height: 1.2;
    }

    &__amount {
        @include candara(16px);
        font-weight: 700;
        color: $gold;
    }
}

.rf-acc {
    display: flex;
    flex-direction: column;
    gap: 8px;

    & + & { margin-top: 6px; }

    &__name {
        @include candara(13px);
        color: rgba(248, 248, 248, 0.6);

        i { font-size: 11px; }
    }

    &__roles {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
        gap: 8px;

        @media (max-width: 420px) { grid-template-columns: 1fr; }
    }
}

.rf-role {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    border: 1px solid rgba(250, 250, 250, 0.12);
    border-radius: 5px;
    background: rgba(250, 250, 250, 0.04);
    color: #f8f8f8;
    font-family: inherit;
    text-align: left;
    transition: border-color 0.2s ease, background 0.2s ease;

    &__name {
        min-width: 0;
        font-size: 16px;
        letter-spacing: -0.02em;
        overflow-wrap: anywhere;
    }

    &__lvl {
        @include candara(13px);
        flex-shrink: 0;
        color: rgba(248, 248, 248, 0.55);
    }

    &:hover { border-color: rgba(251, 210, 152, 0.5); }

    &.is-selected {
        border-color: $gold;
        background: rgba(251, 210, 152, 0.14);

        .rf-role__lvl { color: $gold; }
    }
}

.rf :is(button):focus-visible {
    outline: 2px solid $gold;
    outline-offset: 2px;
}

.rf-fade-enter-active,
.rf-fade-leave-active {
    transition: opacity 0.2s ease;

    .rf { transition: transform 0.2s ease; }
}

.rf-fade-enter-from,
.rf-fade-leave-to {
    opacity: 0;

    .rf { transform: translateY(12px) scale(0.98); }
}

@media (prefers-reduced-motion: reduce) {
    .rf-chest--ready .rf-chest__disc,
    .rf-hero--ready .rf-hero__chest::before { animation: none; }
}
</style>
