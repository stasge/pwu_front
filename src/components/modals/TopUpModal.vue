<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import QRCode from 'qrcode';
import { useToast } from 'vue-toastification';
import { useUserStore } from '@/stores/userStore';
import { fetchPost } from '@/utils/fetchApi';
import { nbuQrLink } from '@/utils/nbuQr';
import { formatKyivDate } from '@/utils/dateUtils';
import type { GameUser } from '@/models/user';
import {
    DONATE_PURPOSE_PREFIX,
    DONATE_REQUISITES,
    DONATE_TRACK_LABELS,
    DONATE_TRACK_STEP,
    DONATE_TRACK_STEPS,
    formatGoldWord,
    formatUah,
    type DonateInfo,
    type DonatePayment,
    type DonateRoleCode,
    type DonateTrack,
    type DonateTrackStatus,
} from '@/models/donate';
import goldIcon from '@/assets/images/clan-bonus/3-gold.svg';

// «Підтримати проєкт» у кабінеті: гравець обирає ігровий акаунт і персонажа (як у промокоді),
// отримує реквізити з особистим кодом VALOR-XXXXXX цього персонажа та QR-код для застосунку банку.
// Голда йде на акаунт персонажа, а клан персонажа на момент платежу враховується для кланового кешбеку.
// Історія платежів — окремим видом. Оформлення — як у вікна щоденної активності (RoleActivityModal).
interface GameRole {
    id: number
    name: string
}

type View = 'accounts' | 'roles' | 'pay' | 'history' | 'payment'

const toast = useToast()
const userStore = useUserStore()

const showed = ref(false)
const view = ref<View>('accounts')
const prevView = ref<View>('accounts')
const loading = ref(false)
const error = ref('')

const account = ref<GameUser | null>(null)
const roles = ref<GameRole[]>([])
const roleCode = ref<DonateRoleCode | null>(null)
const info = ref<DonateInfo | null>(null)
const qrImage = ref('')
const qrLink = ref('')

const accounts = computed(() => (userStore.user?.game_user ?? []).filter(a => !a.is_deleted && a.id_game > 0))
const purpose = computed(() => roleCode.value ? `${DONATE_PURPOSE_PREFIX} ${roleCode.value.code}` : '')
const uahPerGold = computed(() => (info.value?.uah_per_gold ?? '3').replace(/\.00$/, ''))

const title = computed(() => ({
    accounts: 'Підтримати проєкт',
    roles: 'Оберіть персонажа',
    pay: 'Підтримати проєкт',
    history: 'Історія платежів',
    payment: 'Платіж',
})[view.value])

const subtitle = computed(() => {
    if (view.value === 'accounts') return 'Оберіть ігровий акаунт, на який надійде голда'
    if (view.value === 'roles') return `Ігровий акаунт · ${account.value?.username ?? ''}`
    if (view.value === 'pay') return `${roleCode.value?.role_name ?? ''} · ${account.value?.username ?? ''}`
    if (view.value === 'payment') {
        const e = selectedEntry.value
        return e ? [e.roleName, e.account].filter(Boolean).join(' · ') : ''
    }
    return 'Платежі на всі ваші ігрові акаунти'
})

const requisite = (label: string) => DONATE_REQUISITES.find(r => r.label === label)?.value ?? ''

watch(purpose, async value => {
    qrImage.value = ''
    qrLink.value = ''
    if (!value) return
    const link = nbuQrLink({
        name: requisite('Отримувач'),
        iban: requisite('Рахунок (IBAN)'),
        code: requisite('Код отримувача'),
        purpose: value,
    })
    qrLink.value = link
    try {
        qrImage.value = await QRCode.toDataURL(link, { errorCorrectionLevel: 'M', margin: 1, width: 360 })
    } catch {
        qrImage.value = ''
    }
})

const loadInfo = async () => {
    try {
        const resp = await fetchPost('user/donate', {})
        info.value = resp?.data ?? null
    } catch {
        // курс і стан автозарахування не критичні: лишаються значення за замовчуванням
    }
}

const chooseAccount = async (acc: GameUser) => {
    account.value = acc
    roles.value = []
    error.value = ''
    view.value = 'roles'
    loading.value = true
    try {
        const resp = await fetchPost('user/getRoles', { game_id: acc.id_game })
        roles.value = (resp?.data ?? []).map((r: GameRole) => ({ id: r.id, name: r.name }))
    } catch {
        error.value = 'Не вдалося завантажити персонажів. Спробуйте трохи згодом.'
    } finally {
        loading.value = false
    }
}

const chooseRole = async (role: GameRole) => {
    if (!account.value) return
    error.value = ''
    loading.value = true
    try {
        const resp = await fetchPost('user/donate/code', { game_id: account.value.id_game, role_id: role.id })
        roleCode.value = resp?.data ?? null
        if (roleCode.value) view.value = 'pay'
    } catch {
        error.value = 'Не вдалося отримати код для цього персонажа. Спробуйте трохи згодом.'
    } finally {
        loading.value = false
    }
}

const openHistory = async () => {
    if (view.value !== 'history' && view.value !== 'payment') prevView.value = view.value
    view.value = 'history'
    loading.value = true
    error.value = ''
    await loadInfo()
    if (!info.value) error.value = 'Не вдалося завантажити історію. Спробуйте трохи згодом.'
    loading.value = false
}

const back = () => {
    error.value = ''
    if (view.value === 'payment') view.value = 'history'
    else if (view.value === 'history') view.value = prevView.value
    else if (view.value === 'pay') view.value = 'roles'
    else if (view.value === 'roles') view.value = 'accounts'
}

// ---------- «Я оплатив»: статус платежу персонажа, поки гравець чекає на голду ----------
// Зберігається в браузері (localStorage): після перезавантаження сторінки статус видно далі.
// Платіж персонажа вважається новим, якщо його не було серед завершених (зарахованих/відхилених)
// у момент натискання — так враховується й платіж, зроблений до натискання кнопки.
const TRACK_KEY = 'valor-donate-track'
const TRACK_TTL = 48 * 3600 * 1000
const POLL_MS = 20000
const LATE_MS = 30 * 60 * 1000 // після цього «ще не надійшов» підказує перевірити код і написати в підтримку

const tracks = ref<DonateTrack[]>([])
const now = ref(Date.now())
let pollTimer: ReturnType<typeof setInterval> | null = null

const loadTracks = () => {
    try {
        const list = JSON.parse(localStorage.getItem(TRACK_KEY) ?? '[]') as DonateTrack[]
        tracks.value = Array.isArray(list) ? list.filter(t => t && Date.now() - t.since < TRACK_TTL) : []
    } catch {
        tracks.value = []
    }
}

const saveTracks = () => {
    try {
        localStorage.setItem(TRACK_KEY, JSON.stringify(tracks.value))
    } catch {
        // без localStorage статус працює, доки відкрита сторінка
    }
}

const trackPayment = (t: DonateTrack): DonatePayment | null =>
    info.value?.payments.find(p => p.role_id === t.role_id && !t.baseline.includes(p.id)) ?? null

// ---------- Записи історії: платежі й очікувані після «Я оплатив» ----------
// Запис — або платіж з бази/банку, або «Я оплатив», для якого платіж ще не надійшов (waiting).
interface Entry {
    key: string
    status: DonateTrackStatus
    payment: DonatePayment | null
    track: DonateTrack | null
    roleName: string
    account: string
}

type Filter = 'all' | 'active' | 'credited' | 'rejected'

const FILTERS: { id: Filter, label: string }[] = [
    { id: 'all', label: 'Усі' },
    { id: 'active', label: 'В обробці' },
    { id: 'credited', label: 'Зараховані' },
    { id: 'rejected', label: 'Відхилені' },
]

const ACTIVE: DonateTrackStatus[] = ['waiting', 'bank', 'review', 'pending']

const filter = ref<Filter>('all')

const accountName = (gameId: number | null) => accounts.value.find(a => a.id_game === gameId)?.username ?? ''

const entries = computed<Entry[]>(() => {
    const payments = info.value?.payments ?? []
    const waiting: Entry[] = tracks.value
        .filter(t => !trackPayment(t))
        .map(t => ({ key: `t${t.role_id}`, status: 'waiting', payment: null, track: t, roleName: t.role_name, account: t.account }))
    const paid: Entry[] = payments.map(p => ({
        key: `p${p.id}`,
        status: p.status,
        payment: p,
        track: tracks.value.find(t => trackPayment(t)?.id === p.id) ?? null,
        roleName: p.role_name ?? '',
        account: accountName(p.game_id),
    }))
    return [...waiting, ...paid]
})

const isActive = (e: Entry) => ACTIVE.includes(e.status)

const filterCount = (f: Filter) => entries.value.filter(e => f === 'all'
    || (f === 'active' ? isActive(e) : e.status === f)).length

const filteredEntries = computed(() => entries.value.filter(e => filter.value === 'all'
    || (filter.value === 'active' ? isActive(e) : e.status === filter.value)))

const entryOfTrack = (t: DonateTrack) => entries.value.find(e => e.track?.role_id === t.role_id) ?? null

const entryHint = (e: Entry) => {
    const p = e.payment
    const sum = `${formatUah(p?.amount)} грн`
    switch (e.status) {
        case 'waiting':
            return e.track && now.value - e.track.since > LATE_MS
                ? `Платіж досі не надійшов. Перевірте, що в призначенні був код ${e.track.code}. Якщо коду не було, платіж перевірить адміністратор — напишіть у підтримку з квитанцією.`
                : 'Банк зазвичай передає платіж до 10 хвилин. Статус оновлюється сам.'
        case 'bank':
            return `${sum} — банк ще проводить платіж. Голду буде зараховано одразу після цього.`
        case 'review':
            return `${sum} — платіж перевіряє адміністратор, після перевірки голду буде зараховано.`
        case 'pending':
            return `${sum} — голда надходить на акаунт ${e.account}, зазвичай за хвилину.`
        case 'credited':
            return `${sum} → ${formatGoldWord(p?.gold ?? null)}${p?.bonus_percent ? ` (бонус ${p.bonus_percent}%)` : ''} на акаунт ${e.account}. Дякуємо за підтримку!`
        default:
            return 'Напишіть у підтримку, додавши квитанцію про оплату.'
    }
}

const currentTrack = computed(() => roleCode.value ? tracks.value.find(t => t.role_id === roleCode.value?.role_id) ?? null : null)

// картки статусу: на першому екрані — усі «Я оплатив», на екрані оплати — лише цього персонажа
const visibleEntries = computed<Entry[]>(() => {
    const list = view.value === 'accounts' ? tracks.value
        : view.value === 'pay' && currentTrack.value ? [currentTrack.value] : []
    return list.map(entryOfTrack).filter((e): e is Entry => !!e)
})

// ---------- Картка одного платежу ----------
// Платіж, який банк ще проводить, має тимчасовий id: після проведення шукаємо його за персонажем і сумою.
const selected = ref<{ key: string, roleId: number | null, amount: string | null } | null>(null)

const selectedEntry = computed<Entry | null>(() => {
    const s = selected.value
    if (!s) return null
    return entries.value.find(e => e.key === s.key)
        ?? entries.value.find(e => e.payment && e.payment.role_id === s.roleId && e.payment.amount === s.amount)
        ?? entries.value.find(e => e.track?.role_id === s.roleId)
        ?? null
})

// картка статусу вгорі: на екрані платежу — цей платіж, інакше — «Я оплатив»
const cardEntries = computed<Entry[]>(() => {
    if (view.value === 'payment') return selectedEntry.value ? [selectedEntry.value] : []
    return visibleEntries.value
})

// "14:05" сьогодні, інакше "04.12 14:05"
const formatClock = (ms: number) => {
    const d = new Date(ms)
    const two = (n: number) => String(n).padStart(2, '0')
    const time = `${two(d.getHours())}:${two(d.getMinutes())}`
    return d.toDateString() === new Date().toDateString() ? time : `${two(d.getDate())}.${two(d.getMonth() + 1)} ${time}`
}

const detailRows = computed(() => {
    const e = selectedEntry.value
    if (!e) return []
    const p = e.payment
    const rows: { label: string, value: string }[] = [
        { label: 'Статус', value: DONATE_TRACK_LABELS[e.status] },
        { label: 'Дата платежу', value: p ? formatTime(p.time) : 'Платіж ще не надійшов' },
    ]
    if (p) rows.push({ label: 'Сума', value: `${formatUah(p.amount)} грн` })
    if (e.roleName) rows.push({ label: 'Персонаж', value: e.roleName })
    if (e.account) rows.push({ label: 'Ігровий акаунт', value: e.account })
    if (p?.faction_name) rows.push({ label: 'Клан (для кешбеку)', value: p.faction_name })
    if (p?.gold) rows.push({ label: 'Зараховано', value: `${formatGoldWord(p.gold)}${p.bonus_percent ? ` (бонус ${p.bonus_percent}%)` : ''}` })
    if (e.track) {
        rows.push({ label: 'Код у призначенні', value: e.track.code })
        rows.push({ label: '«Я оплатив» натиснуто', value: formatClock(e.track.since) })
    }
    return rows
})

const openEntry = (e: Entry) => {
    selected.value = {
        key: e.key,
        roleId: e.payment?.role_id ?? e.track?.role_id ?? null,
        amount: e.payment?.amount ?? null,
    }
    view.value = 'payment'
}

const stopPolling = () => {
    if (pollTimer) clearInterval(pollTimer)
    pollTimer = null
}

// поки вікно відкрите й є незавершені платежі — оновлюємо статуси
const hasActive = computed(() => entries.value.some(isActive))

const restartPolling = () => {
    stopPolling()
    if (!showed.value || !hasActive.value) return
    pollTimer = setInterval(async () => {
        now.value = Date.now()
        await loadInfo()
    }, POLL_MS)
}

watch(hasActive, () => restartPolling())

const startTrack = async () => {
    if (!roleCode.value || !account.value) return
    await loadInfo()
    const role = roleCode.value
    const baseline = (info.value?.payments ?? [])
        .filter(p => p.role_id === role.role_id && (p.status === 'credited' || p.status === 'rejected'))
        .map(p => p.id)
    tracks.value = [
        ...tracks.value.filter(t => t.role_id !== role.role_id),
        {
            role_id: role.role_id,
            game_id: role.game_id,
            role_name: role.role_name,
            account: account.value.username,
            code: role.code,
            since: Date.now(),
            baseline,
        },
    ]
    now.value = Date.now()
    saveTracks()
    restartPolling()
}

const stopTrack = (t: DonateTrack) => {
    tracks.value = tracks.value.filter(x => x.role_id !== t.role_id)
    saveTracks()
    restartPolling()
}

const showDia = async () => {
    view.value = 'accounts'
    account.value = null
    roles.value = []
    roleCode.value = null
    error.value = ''
    showed.value = true
    loadTracks()
    now.value = Date.now()
    await loadInfo()
    restartPolling()
}

const close = () => {
    showed.value = false
    stopPolling()
}

const copy = (text: string) => {
    navigator.clipboard.writeText(text)
        .then(() => toast.success('Cкопійовано в буфер обміну!'))
        .catch(() => toast.error('Не вдалося скопіювати'))
}

const onKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
}

watch(showed, value => {
    if (value) document.addEventListener('keydown', onKeydown)
    else document.removeEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown)
    stopPolling()
})

const formatTime = (value: string | null) => {
    if (!value) return '—'
    const [date, time] = value.split(' ')
    const [y, m, d] = date.split('-')
    return `${d}.${m}.${y} ${time?.slice(0, 5) ?? ''}`
}

defineExpose({ showDia })
</script>
<template>
    <Teleport to="body">
        <Transition name="tu-fade">
            <div v-if="showed" class="tu-mask" @click.self="close">
                <div class="tu" role="dialog" aria-modal="true" aria-label="Підтримати проєкт">
                    <div class="tu__corner tu__corner--top-left"></div>
                    <div class="tu__corner tu__corner--top-right"></div>
                    <div class="tu__corner tu__corner--bottom-left"></div>
                    <div class="tu__corner tu__corner--bottom-right"></div>

                    <button type="button" class="tu__close" aria-label="Закрити" @click="close">
                        <i class="pi pi-times"></i>
                    </button>

                    <div class="tu__head">
                        <span class="tu__coin"><img :src="goldIcon" alt=""></span>
                        <div class="tu__head-info">
                            <h2 class="tu__name">{{ title }}</h2>
                            <p class="tu__sub">{{ subtitle }}</p>
                            <div class="tu__head-actions">
                                <button v-if="view !== 'accounts'" type="button" class="tu__chip tu__chip--back" @click="back">
                                    <i class="pi pi-arrow-left"></i> Назад
                                </button>
                                <button v-if="view !== 'history' && view !== 'payment'" type="button" class="tu__chip" @click="openHistory">
                                    <i class="pi pi-history"></i> Історія платежів
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="tu__divider"></div>

                    <div class="tu__body">
                        <p v-if="error" class="tu__state tu__state--error">{{ error }}</p>

                        <!-- Статус платежу: після «Я оплатив» і на картці платежу з історії -->
                        <section v-for="e in cardEntries" :key="e.key" class="tu-track" :class="`tu-track--${e.status}`" aria-live="polite">
                            <div class="tu-track__head">
                                <span class="tu-track__who">{{ [e.roleName, e.account].filter(Boolean).join(' · ') }}</span>
                                <button v-if="view !== 'payment'" type="button" class="tu-track__more" @click="openEntry(e)">
                                    Детальніше <i class="pi pi-angle-right"></i>
                                </button>
                                <button v-if="e.track" type="button" class="tu-track__close" :title="isActive(e) ? 'Не стежити за цим платежем' : 'Прибрати'" @click="stopTrack(e.track)">
                                    <i class="pi pi-times"></i>
                                </button>
                            </div>
                            <p class="tu-track__status">
                                <i v-if="isActive(e)" class="pi pi-spin pi-spinner"></i>
                                <i v-else-if="e.status === 'credited'" class="pi pi-check-circle"></i>
                                <i v-else class="pi pi-times-circle"></i>
                                {{ DONATE_TRACK_LABELS[e.status] }}
                            </p>
                            <ol class="tu-track__steps">
                                <li v-for="(step, i) in DONATE_TRACK_STEPS" :key="step" :class="{
                                    'is-done': i < DONATE_TRACK_STEP[e.status] || e.status === 'credited',
                                    'is-current': i === DONATE_TRACK_STEP[e.status] && e.status !== 'credited',
                                }">
                                    <span class="tu-track__dot"></span>
                                    <span class="tu-track__step">{{ step }}</span>
                                </li>
                            </ol>
                            <p class="tu-track__hint">{{ entryHint(e) }}</p>
                        </section>

                        <!-- 1. Ігровий акаунт -->
                        <template v-if="view === 'accounts'">
                            <p v-if="!accounts.length" class="tu__empty">Спочатку створіть ігровий акаунт у кабінеті.</p>
                            <ul v-else class="tu__list">
                                <li v-for="acc in accounts" :key="acc.id">
                                    <button type="button" class="tu-item tu-item--pick" @click="chooseAccount(acc)">
                                        <div class="tu-item__body">
                                            <span class="tu-item__value tu-item__value--title">{{ acc.username }}</span>
                                            <span class="tu-item__label">Створено {{ formatKyivDate(acc.created_at) }}</span>
                                        </div>
                                        <i class="pi pi-angle-right tu-item__arrow"></i>
                                    </button>
                                </li>
                            </ul>
                            <p class="tu__hint">
                                Курс: {{ uahPerGold }} грн = 1 голда.
                            </p>
                        </template>

                        <!-- 2. Персонаж -->
                        <template v-else-if="view === 'roles'">
                            <div class="tu__callout">
                                <i class="pi pi-users"></i>
                                <p>
                                    Голда надійде на ігровий акаунт, а платіж зарахується в <b>клановий кешбек</b> клану обраного персонажа.
                                </p>
                            </div>
                            <p v-if="loading" class="tu__state">Завантаження персонажів…</p>
                            <p v-else-if="!roles.length && !error" class="tu__empty">На цьому акаунті ще немає персонажів. Створіть персонажа в грі.</p>
                            <ul v-else class="tu__list">
                                <li v-for="role in roles" :key="role.id">
                                    <button type="button" class="tu-item tu-item--pick" :disabled="loading" @click="chooseRole(role)">
                                        <div class="tu-item__body">
                                            <span class="tu-item__value tu-item__value--title">{{ role.name }}</span>
                                        </div>
                                        <i class="pi pi-angle-right tu-item__arrow"></i>
                                    </button>
                                </li>
                            </ul>
                        </template>

                        <!-- 3. Оплата -->
                        <template v-else-if="view === 'pay' && roleCode">
                            <section class="tu__pay">
                                <div class="tu__qr">
                                    <a v-if="qrImage" :href="qrLink" target="_blank" rel="noopener noreferrer" title="Відкрити в застосунку банку">
                                        <img :src="qrImage" alt="QR-код для оплати">
                                    </a>
                                    <span v-else class="tu__qr-empty"><i class="pi pi-qrcode"></i></span>
                                    <p>Відскануйте в застосунку банку — реквізити й призначення з кодом підставляться самі. З телефона — натисніть на код.</p>
                                </div>

                                <div class="tu__purpose">
                                    <span class="tu__purpose-label">Призначення платежу</span>
                                    <div class="tu__purpose-row">
                                        <span class="tu__purpose-value">{{ DONATE_PURPOSE_PREFIX }} <span class="tu__nowrap">{{ roleCode.code }}</span></span>
                                        <button type="button" class="tu__copy" title="Скопіювати" @click="copy(purpose)">
                                            <i class="pi pi-copy"></i>
                                        </button>
                                    </div>
                                    <p class="tu__purpose-hint">
                                        Код <b>{{ roleCode.code }}</b> обов’язково має бути в призначенні: це персонаж {{ roleCode.role_name }} на акаунті {{ account?.username }}.
                                    </p>
                                </div>
                            </section>

                            <section class="tu__section">
                                <h3 class="tu__section-title">Реквізити</h3>
                                <ul class="tu__list">
                                    <li v-for="item in DONATE_REQUISITES" :key="item.label" class="tu-item">
                                        <div class="tu-item__body">
                                            <span class="tu-item__label">{{ item.label }}</span>
                                            <span class="tu-item__value">{{ item.value }}</span>
                                        </div>
                                        <button type="button" class="tu__copy" title="Скопіювати" @click="copy(item.value)">
                                            <i class="pi pi-copy"></i>
                                        </button>
                                    </li>
                                </ul>
                            </section>

                            <section class="tu__notes">
                                <p>
                                    <i class="pi pi-wallet"></i>
                                    {{ uahPerGold }} грн = 1 голда.
                                </p>
                                <p v-if="info?.enabled">
                                    <i class="pi pi-bolt"></i>
                                    Голда зараховується автоматично, щойно платіж надійде на рахунок (зазвичай до 10 хвилин).
                                </p>
                                <p v-else>
                                    <i class="pi pi-clock"></i>
                                    Автоматичне зарахування зараз вимкнене: платіж з кодом буде зараховано, щойно його ввімкнуть.
                                </p>
                            </section>

                            <button v-if="!currentTrack" type="button" class="tu__paid" @click="startTrack">
                                <i class="pi pi-check"></i> Я оплатив — стежити за статусом
                            </button>

                            <div class="tu__support">
                                <i class="pi pi-question-circle"></i>
                                <div>
                                    <p class="tu__support-title">Голда не надійшла протягом кількох годин?</p>
                                    <p>Напишіть у підтримку на сайті або в discord — <b>Oleksandr (volvan_007)</b>, додавши квитанцію про оплату.</p>
                                </div>
                            </div>
                        </template>

                        <!-- Історія -->
                        <template v-else-if="view === 'history'">
                            <p v-if="loading && !info" class="tu__state">Завантаження…</p>
                            <p v-else-if="info && !entries.length" class="tu__empty">Платежів ще не було.</p>
                            <template v-else-if="info">
                                <div class="tu-filters" role="tablist" aria-label="Фільтр платежів">
                                    <button v-for="f in FILTERS" :key="f.id" type="button" role="tab" class="tu-filters__btn"
                                        :class="{ 'is-active': filter === f.id }" :aria-selected="filter === f.id" @click="filter = f.id">
                                        {{ f.label }} <span>{{ filterCount(f.id) }}</span>
                                    </button>
                                </div>
                                <p v-if="!filteredEntries.length" class="tu__empty">Таких платежів немає.</p>
                                <ul v-else class="tu__list">
                                    <li v-for="e in filteredEntries" :key="e.key">
                                        <button type="button" class="tu-pay" :class="`tu-pay--${e.status}`" @click="openEntry(e)">
                                            <span class="tu-pay__icon">
                                                <i class="pi" :class="{
                                                    'pi-check': e.status === 'credited',
                                                    'pi-clock': e.status === 'pending' || e.status === 'waiting',
                                                    'pi-hourglass': e.status === 'bank',
                                                    'pi-eye': e.status === 'review',
                                                    'pi-times': e.status === 'rejected',
                                                }"></i>
                                            </span>
                                            <span class="tu-pay__body">
                                                <span class="tu-pay__amount">
                                                    <template v-if="e.payment">{{ formatUah(e.payment.amount) }} грн</template>
                                                    <template v-else>Очікується платіж</template>
                                                    <template v-if="e.roleName"> · {{ e.roleName }}</template>
                                                </span>
                                                <span class="tu-pay__meta">
                                                    <template v-if="e.payment">{{ formatTime(e.payment.time) }}</template>
                                                    <template v-else-if="e.track">з {{ formatClock(e.track.since) }}</template>
                                                    · <span class="tu-pay__status">{{ DONATE_TRACK_LABELS[e.status] }}</span>
                                                </span>
                                            </span>
                                            <span v-if="e.payment?.gold" class="tu-pay__gold">
                                                <span>{{ formatGoldWord(e.payment.gold) }}</span>
                                                <small v-if="e.payment.bonus_percent">бонус {{ e.payment.bonus_percent }}%</small>
                                            </span>
                                            <i class="pi pi-angle-right tu-pay__arrow"></i>
                                        </button>
                                    </li>
                                </ul>
                            </template>
                        </template>

                        <!-- Один платіж: етапи (картка вгорі) і подробиці -->
                        <template v-else-if="view === 'payment'">
                            <p v-if="!selectedEntry" class="tu__empty">Платіж не знайдено. Поверніться до історії.</p>
                            <ul v-else class="tu__list">
                                <li v-for="row in detailRows" :key="row.label" class="tu-item">
                                    <div class="tu-item__body">
                                        <span class="tu-item__label">{{ row.label }}</span>
                                        <span class="tu-item__value">{{ row.value }}</span>
                                    </div>
                                </li>
                            </ul>
                        </template>
                    </div>
                </div>
            </div>
        </Transition>
    </Teleport>
</template>
<style scoped lang="scss">
.tu-mask {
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

.tu {
    position: relative;
    width: min(600px, 100%);
    // у Candara цифри за замовчуванням «старого стилю» (різної висоти): вмикаємо рівні на все вікно
    font-variant-numeric: lining-nums;
    max-height: calc(100vh - 32px);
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
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 1px solid rgba(250, 250, 250, 0.12);
        background: rgba(0, 0, 0, 0.4);
        color: rgba(248, 248, 248, 0.7);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: color 0.2s ease, border-color 0.2s ease;

        &:hover {
            color: #fbd298;
            border-color: rgba(251, 210, 152, 0.5);
        }
    }

    &__head {
        display: flex;
        align-items: center;
        gap: 18px;
        padding-right: 40px;

        // на телефоні: маленька іконка поруч із заголовком, кнопки — на всю ширину під ними
        @media (max-width: 767px) {
            display: grid;
            grid-template-columns: 44px 1fr;
            column-gap: 12px;
            row-gap: 2px;
            align-items: center;
            padding-right: 0;

            .tu__head-info { display: contents; }
            .tu__name { grid-column: 2; margin-right: 40px; font-size: 22px; }
            .tu__sub { grid-column: 2; margin-right: 40px; }
            .tu__head-actions { grid-column: 1 / -1; margin-top: 10px; }
        }
    }

    &__coin {
        flex-shrink: 0;
        width: 72px;
        height: 72px;
        border-radius: 50%;
        border: 1px solid rgba(251, 210, 152, 0.35);
        background: radial-gradient(circle at 50% 60%, rgba(251, 210, 152, 0.2) 0%, rgba(0, 0, 0, 0.5) 70%);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 18px rgba(251, 210, 152, 0.15);

        img {
            width: 44px;
            height: auto;
            filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.6));
        }

        @media (max-width: 767px) {
            grid-row: 1 / span 2;
            width: 44px;
            height: 44px;

            img { width: 28px; }
        }
    }

    &__head-info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
    }

    &__name {
        margin: 0;
        font-size: clamp(24px, 4vw, 32px);
        font-weight: 400;
        line-height: 1.1;
        letter-spacing: -0.05em;
        background: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    &__sub {
        margin: 0;
        font-family: "Candara", sans-serif;
        font-size: 14px;
        color: rgba(248, 248, 248, 0.5);
        overflow-wrap: anywhere;
    }

    &__head-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-top: 4px;
    }

    &__chip {
        padding: 3px 10px;
        border-radius: 12px;
        font-family: "Candara", sans-serif;
        font-size: 12px;
        color: #fbd298;
        background: rgba(251, 210, 152, 0.08);
        border: 1px solid rgba(251, 210, 152, 0.3);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        transition: background 0.2s ease, border-color 0.2s ease;

        i { font-size: 11px; }

        &:hover {
            background: rgba(251, 210, 152, 0.18);
            border-color: rgba(251, 210, 152, 0.6);
        }

        // «Назад» — нейтральна, щоб не зливалася з золотою «Історією платежів»
        &--back {
            color: rgba(248, 248, 248, 0.8);
            background: rgba(248, 248, 248, 0.06);
            border-color: rgba(248, 248, 248, 0.22);

            &:hover {
                color: #f8f8f8;
                background: rgba(248, 248, 248, 0.14);
                border-color: rgba(248, 248, 248, 0.45);
            }
        }
    }

    &__callout {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        margin-bottom: 4px;
        padding: 12px 14px;
        border: 1px solid rgba(251, 210, 152, 0.35);
        border-left: 3px solid #fbd298;
        border-radius: 0 5px 5px 0;
        background: linear-gradient(90deg, rgba(251, 210, 152, 0.14) 0%, rgba(251, 210, 152, 0.04) 100%);

        i {
            flex-shrink: 0;
            margin-top: 2px;
            font-size: 16px;
            color: #fbd298;
        }

        p {
            margin: 0;
            font-family: "Candara", sans-serif;
            font-size: 15px;
            line-height: 1.45;
            color: #f8f8f8;
        }

        b {
            color: #fbd298;
            font-weight: 700;
        }
    }

    &__hint {
        margin: 4px 0 0;
        font-family: "Candara", sans-serif;
        font-size: 13px;
        line-height: 1.45;
        color: rgba(248, 248, 248, 0.5);
    }

    &__state {
        margin: 0;
        font-family: "Candara", sans-serif;
        color: rgba(248, 248, 248, 0.6);

        &--error { color: #ff8a8a; }
    }

    &__stats {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-top: 24px;

        @media (max-width: 480px) {
            grid-template-columns: 1fr;
        }
    }

    &__stat {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 12px 14px;
        background: rgba(0, 0, 0, 0.4);
        border: 1px solid rgba(250, 250, 250, 0.06);
        border-radius: 5px;
    }

    &__stat-label {
        font-family: "Candara", sans-serif;
        font-size: 12px;
        color: rgba(248, 248, 248, 0.5);
    }

    &__stat-value {
        font-size: 22px;
        line-height: 1;
        color: #f8f8f8;

        small {
            font-size: 14px;
            color: rgba(248, 248, 248, 0.4);
        }
    }

    &__divider {
        height: 1px;
        margin: 22px 0 18px;
        background: linear-gradient(90deg, transparent 0%, rgba(251, 210, 152, 0.35) 50%, transparent 100%);
    }

    &__body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 20px;
        padding-right: 6px;
        margin-right: -6px;

        &::-webkit-scrollbar { width: 4px; }
        &::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.4); border-radius: 4px; }
        &::-webkit-scrollbar-thumb { background: rgba(251, 210, 152, 0.5); border-radius: 4px; }
    }

    &__pay {
        display: grid;
        grid-template-columns: 170px 1fr;
        gap: 18px;
        align-items: center;

        @media (max-width: 560px) {
            grid-template-columns: 1fr;
            justify-items: center;
        }
    }

    &__qr {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        text-align: center;

        a { display: block; line-height: 0; }

        img,
        .tu__qr-empty {
            width: 170px;
            height: 170px;
            padding: 8px;
            border-radius: 5px;
            background: #fff;
            border: 1px solid rgba(251, 210, 152, 0.4);
            box-shadow: 0 0 18px rgba(251, 210, 152, 0.12);
        }

        .tu__qr-empty {
            display: flex;
            align-items: center;
            justify-content: center;
            color: #999;

            i { font-size: 40px; }
        }

        p {
            margin: 0;
            font-family: "Candara", sans-serif;
            font-size: 12px;
            line-height: 1.35;
            color: rgba(248, 248, 248, 0.5);
        }
    }

    &__purpose {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 14px;
        background: rgba(251, 210, 152, 0.06);
        border-left: 2px solid #fbd298;
        border-radius: 0 5px 5px 0;
        min-width: 0;
        width: 100%;
    }

    &__purpose-label {
        font-family: "Candara", sans-serif;
        font-size: 12px;
        color: rgba(248, 248, 248, 0.5);
    }

    &__purpose-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
    }

    // Candara, а не VollkornSC: у капітелі літери коду схожі на малі
    &__purpose-value {
        font-family: "Candara", sans-serif;
        font-variant-numeric: lining-nums;
        font-size: 19px;
        line-height: 1.3;
        letter-spacing: 0.02em;
        color: #fbd298;
        overflow-wrap: break-word;
    }

    &__nowrap {
        white-space: nowrap;
    }

    &__purpose-hint {
        margin: 0;
        font-family: "Candara", sans-serif;
        font-variant-numeric: lining-nums;
        font-size: 13px;
        line-height: 1.4;
        color: rgba(248, 248, 248, 0.65);

        b {
            font-weight: 700;
            color: #fbd298;
            letter-spacing: 0.04em;
        }
    }

    &__copy {
        flex-shrink: 0;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        border: 1px solid rgba(251, 210, 152, 0.3);
        background: rgba(251, 210, 152, 0.08);
        color: #fbd298;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.2s ease, border-color 0.2s ease;

        i { font-size: 13px; }

        &:hover {
            background: rgba(251, 210, 152, 0.18);
            border-color: rgba(251, 210, 152, 0.6);
        }
    }

    &__section {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    &__section-title {
        margin: 0 0 2px;
        font-size: 16px;
        font-weight: 400;
        color: #fbd298;
        display: flex;
        align-items: center;
        gap: 8px;

        span {
            font-family: "Candara", sans-serif;
            font-size: 12px;
            min-width: 20px;
            height: 20px;
            padding: 0 6px;
            border-radius: 10px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            background: rgba(251, 210, 152, 0.12);
        }
    }

    &__refresh {
        margin-left: auto;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        border: 1px solid rgba(250, 250, 250, 0.12);
        background: rgba(0, 0, 0, 0.4);
        color: rgba(248, 248, 248, 0.7);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;

        i { font-size: 12px; }
        &:hover { color: #fbd298; }
    }

    &__list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    &__notes {
        display: flex;
        flex-direction: column;
        gap: 8px;
        font-family: "Candara", sans-serif;
        font-size: 14px;
        line-height: 1.45;

        p {
            margin: 0;
            display: flex;
            gap: 10px;
            color: rgba(248, 248, 248, 0.8);

            i {
                flex-shrink: 0;
                margin-top: 3px;
                font-size: 13px;
                color: #fbd298;
            }
        }
    }

    &__support {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 14px 16px;
        border: 1px solid rgba(255, 183, 77, 0.45);
        border-left: 3px solid #ffb74d;
        border-radius: 0 5px 5px 0;
        background: linear-gradient(90deg, rgba(255, 183, 77, 0.14) 0%, rgba(255, 183, 77, 0.03) 100%);
        font-family: "Candara", sans-serif;
        font-variant-numeric: lining-nums;

        > i {
            flex-shrink: 0;
            margin-top: 2px;
            font-size: 18px;
            color: #ffb74d;
        }

        p {
            margin: 0;
            font-size: 14px;
            line-height: 1.45;
            color: rgba(248, 248, 248, 0.85);
        }

        b {
            color: #f8f8f8;
            font-weight: 700;
        }
    }

    &__support-title {
        margin-bottom: 4px !important;
        font-size: 15px !important;
        font-weight: 700;
        color: #ffb74d !important;
    }

    &__notes-muted {
        color: rgba(248, 248, 248, 0.5) !important;

        i { color: rgba(248, 248, 248, 0.5) !important; }
    }

    &__empty {
        margin: 0;
        font-family: "Candara", sans-serif;
        font-size: 14px;
        color: rgba(248, 248, 248, 0.5);
    }
}

.tu-item {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 14px;
    background: rgba(250, 250, 250, 0.04);
    border-left: 2px solid rgba(251, 210, 152, 0.35);
    border-radius: 0 5px 5px 0;

    &__body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    &__label {
        font-family: "Candara", sans-serif;
        font-size: 12px;
        color: rgba(248, 248, 248, 0.5);
    }

    &--pick {
        width: 100%;
        font: inherit;
        border-top: none;
        border-right: none;
        border-bottom: none;
        text-align: left;
        color: inherit;
        cursor: pointer;
        transition: background 0.2s ease, border-color 0.2s ease;

        &:hover:not(:disabled) {
            background: rgba(251, 210, 152, 0.08);
            border-left-color: #fbd298;
        }

        &:disabled { cursor: wait; opacity: 0.6; }
    }

    &__arrow {
        flex-shrink: 0;
        color: rgba(251, 210, 152, 0.7);
    }

    &__value--title {
        font-family: "VollkornSC", sans-serif !important;
        font-size: 17px !important;
        letter-spacing: -0.02em !important;
    }

    &__value {
        font-family: "Candara", sans-serif;
        font-variant-numeric: lining-nums;
        font-size: 16px;
        letter-spacing: 0.02em;
        color: #f8f8f8;
        overflow-wrap: anywhere;
    }
}

.tu__paid {
    align-self: stretch;
    padding: 12px 16px;
    border-radius: 5px;
    border: 1px solid rgba(251, 210, 152, 0.6);
    background: linear-gradient(180deg, rgba(251, 210, 152, 0.22) 0%, rgba(251, 210, 152, 0.1) 100%);
    color: #fbd298;
    font-family: "Candara", sans-serif;
    font-size: 16px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    transition: background 0.2s ease, border-color 0.2s ease;

    &:hover {
        background: rgba(251, 210, 152, 0.28);
        border-color: #fbd298;
    }
}

.tu-track {
    --accent: #fbd298;

    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 16px;
    border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
    border-left: 3px solid var(--accent);
    border-radius: 0 5px 5px 0;
    background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 14%, transparent) 0%, color-mix(in srgb, var(--accent) 3%, transparent) 100%);
    font-family: "Candara", sans-serif;
    font-variant-numeric: lining-nums;

    &--bank,
    &--review { --accent: #ffb74d; }
    &--pending { --accent: #ffdc50; }
    &--credited { --accent: #AEE961; }
    &--rejected { --accent: #ff8a8a; }

    &__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
    }

    &__who {
        font-size: 13px;
        color: rgba(248, 248, 248, 0.6);
        overflow-wrap: anywhere;
    }

    &__more {
        margin-left: auto;
        padding: 2px 8px;
        border: none;
        border-radius: 10px;
        background: transparent;
        color: rgba(248, 248, 248, 0.7);
        font-family: "Candara", sans-serif;
        font-size: 13px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;

        i { font-size: 11px; }
        &:hover { color: #fbd298; }
    }

    &__close {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        border: 1px solid rgba(250, 250, 250, 0.12);
        background: rgba(0, 0, 0, 0.3);
        color: rgba(248, 248, 248, 0.6);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;

        i { font-size: 10px; }
        &:hover { color: #f8f8f8; }
    }

    &__status {
        margin: 0;
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 18px;
        line-height: 1.3;
        color: var(--accent);

        i { font-size: 17px; }
    }

    &__steps {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        grid-template-columns: repeat(4, 1fr);

        li {
            position: relative;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 5px;
            text-align: center;

            // лінія до попереднього етапу
            &:not(:first-child)::before {
                content: '';
                position: absolute;
                top: 5px;
                right: 50%;
                width: 100%;
                height: 2px;
                background: rgba(248, 248, 248, 0.12);
            }

            &.is-done::before,
            &.is-current::before { background: var(--accent); }
        }
    }

    &__dot {
        position: relative;
        z-index: 1;
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: #222;
        border: 2px solid rgba(248, 248, 248, 0.25);

        .is-done & {
            background: var(--accent);
            border-color: var(--accent);
        }

        .is-current & {
            border-color: var(--accent);
            box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent);
        }
    }

    &__step {
        font-size: 12px;
        color: rgba(248, 248, 248, 0.45);

        .is-done &,
        .is-current & { color: rgba(248, 248, 248, 0.85); }

        // на вузькому екрані чотири підписи не вміщаються: лишаємо підпис поточного етапу
        @media (max-width: 480px) {
            display: none;
            white-space: nowrap;

            .is-current & { display: block; }
        }
    }

    &__hint {
        margin: 0;
        font-size: 14px;
        line-height: 1.45;
        color: rgba(248, 248, 248, 0.8);
    }
}

.tu-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;

    &__btn {
        padding: 5px 12px;
        border-radius: 14px;
        border: 1px solid rgba(248, 248, 248, 0.18);
        background: rgba(248, 248, 248, 0.04);
        color: rgba(248, 248, 248, 0.75);
        font-family: "Candara", sans-serif;
        font-variant-numeric: lining-nums;
        font-size: 13px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease;

        span {
            min-width: 18px;
            padding: 0 5px;
            border-radius: 9px;
            font-size: 11px;
            line-height: 16px;
            text-align: center;
            background: rgba(248, 248, 248, 0.1);
        }

        &:hover { border-color: rgba(251, 210, 152, 0.5); color: #f8f8f8; }

        &.is-active {
            color: #111;
            background: #fbd298;
            border-color: #fbd298;

            span { background: rgba(0, 0, 0, 0.15); }
        }
    }
}

.tu-pay {
    --accent: #fbd298;

    width: 100%;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 14px;
    background: rgba(250, 250, 250, 0.04);
    border: none;
    border-left: 2px solid var(--accent);
    border-radius: 0 5px 5px 0;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 0.2s ease;

    &:hover { background: rgba(251, 210, 152, 0.08); }

    &--waiting { --accent: rgba(248, 248, 248, 0.45); }

    &__status { color: var(--accent); }

    &__arrow {
        flex-shrink: 0;
        font-size: 12px;
        color: rgba(251, 210, 152, 0.7);
    }

    &--credited { --accent: #AEE961; background: rgba(174, 233, 97, 0.05); }
    &--pending { --accent: #ffdc50; }
    &--bank,
    &--review { --accent: #ffb74d; }
    &--rejected { --accent: #ff8a8a; opacity: 0.7; }

    &__icon {
        flex-shrink: 0;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 2px solid var(--accent);
        color: var(--accent);
        display: flex;
        align-items: center;
        justify-content: center;

        i { font-size: 10px; font-weight: 700; }
    }

    &--credited &__icon {
        border: none;
        background: #AEE961;
        color: #111;
    }

    &__body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    &__amount {
        font-size: 16px;
        color: #f8f8f8;
    }

    // VollkornSC: у Candara цифри «старого стилю» й погано читаються
    &__meta {
        font-family: "VollkornSC", sans-serif;
        font-size: 13px;
        color: rgba(248, 248, 248, 0.5);
    }

    &__gold {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        font-family: "VollkornSC", sans-serif;
        font-size: 14px;
        color: var(--accent);
        white-space: nowrap;
        padding: 3px 10px;
        border-radius: 12px;
        background: color-mix(in srgb, var(--accent) 10%, transparent);
        border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);

        small {
            font-size: 11px;
            opacity: 0.8;
        }
    }
}

.tu-fade-enter-active,
.tu-fade-leave-active {
    transition: opacity 0.2s ease;

    .tu { transition: transform 0.2s ease; }
}

.tu-fade-enter-from,
.tu-fade-leave-to {
    opacity: 0;

    .tu { transform: translateY(12px) scale(0.98); }
}
</style>
