// Автоматичні донати (pwu_back /api/user/donate, /api/user/donate/code, /api/admin/donate/*)
import { ukPlural } from '@/utils/dateUtils'

// bank — платіж надійшов, банк ще його проводить; review — надійшов, перевіряє адміністратор;
// pending — надійшов, голда зараховується; credited — зараховано; rejected — відхилено
export type DonatePublicStatus = 'bank' | 'review' | 'pending' | 'credited' | 'rejected'

export interface DonatePayment {
    id: number // від'ємний — платіж, який банк ще проводить (його ще немає в базі сайту)
    time: string | null // час платежу в банку, yyyy-MM-dd HH:mm:ss
    amount: string // грн
    game_id: number | null
    role_id: number | null
    role_name: string | null
    status: DonatePublicStatus
    gold: string | null // нараховано голди з бонусом; дробова частина — срібло магазину
    bonus_percent: number | null
    faction_name: string | null
}

export interface DonateInfo {
    enabled: boolean
    uah_per_gold: string
    payments: DonatePayment[]
}

export interface DonateRoleCode {
    game_id: number
    role_id: number
    role_name: string
    code: string // VALOR-XXXXXX
}

export const DONATE_STATUS_LABELS: Record<DonatePublicStatus, string> = {
    bank: 'Надійшов, очікує підтвердження',
    review: 'Надійшов, очікує підтвердження',
    pending: 'Надійшов, голда зараховується',
    credited: 'Голду зараховано',
    rejected: 'Відхилено',
}

// Стан платежу, за яким стежить гравець після «Я оплатив»: waiting — платіж ще не надійшов
export type DonateTrackStatus = 'waiting' | DonatePublicStatus

export const DONATE_TRACK_LABELS: Record<DonateTrackStatus, string> = {
    waiting: 'Платіж ще не надійшов',
    ...DONATE_STATUS_LABELS,
    rejected: 'Платіж відхилено',
}

// Етапи на картці: надходження → підтвердження → зарахування → зараховано
export const DONATE_TRACK_STEP: Record<DonateTrackStatus, number> = {
    waiting: 0,
    bank: 1,
    review: 1,
    pending: 2,
    credited: 3,
    rejected: 1,
}

export const DONATE_TRACK_STEPS = ['Надходження', 'Підтвердження', 'Зарахування', 'Зараховано']

// Відстеження «Я оплатив» у браузері гравця: персонаж, коли натиснуто, і платежі, які вже були завершені
// на той момент (їх не показуємо як новий платіж). Без годинника сервера: новий платіж — будь-який інший.
export interface DonateTrack {
    role_id: number
    game_id: number
    role_name: string
    account: string
    code: string
    since: number // Date.now() у момент «Я оплатив»
    baseline: number[] // id зарахованих і відхилених платежів персонажа на той момент
}

export type DonateAdminStatus = 'pending' | 'credited' | 'unmatched' | 'failed' | 'rejected'

export interface DonateAdminPayment {
    id: number
    time: string | null
    amount: string
    currency: string | null
    purpose: string | null
    payer_name: string | null
    payer_acc: string | null
    status: DonateAdminStatus
    game_id: number | null
    role_id: number | null
    role_name: string | null
    code: string | null
    gold: string | null
    bonus_percent: number | null
    faction_id: number | null
    faction_name: string | null
    note: string | null
    attempts: number
    bank_key: string
}

export interface DonateAdminList {
    enabled: boolean
    last_poll: string | null
    last_error: string | null
    counts: Partial<Record<DonateAdminStatus, number>>
    page: number
    page_size: number
    payments: DonateAdminPayment[]
}

export interface DonateClanTotal {
    faction_id: number // 0 — персонажі без клану
    faction_name: string | null
    payments: number
    amount: string // грн
    gold: string // з бонусом
}

export interface DonateClanTotals {
    month: string // yyyy-MM
    clans: DonateClanTotal[]
    total_payments: number
    total_amount: string
    total_gold: string
}

export const DONATE_ADMIN_STATUS_LABELS: Record<DonateAdminStatus, string> = {
    pending: 'Очікує зарахування',
    credited: 'Зараховано',
    unmatched: 'Не зіставлено',
    failed: 'Помилка',
    rejected: 'Відхилено',
}

export const DONATE_PURPOSE_PREFIX = 'НА РОЗВИТОК СЕРВЕРУ'

// Реквізити — ті самі, що на сторінці «Підтримати проєкт»
export const DONATE_REQUISITES: { label: string, value: string }[] = [
    { label: 'Отримувач', value: 'ФОП Тимошенко Дарина Юріївна' },
    { label: 'Рахунок (IBAN)', value: 'UA923052990000026000040719633' },
    { label: 'Код отримувача', value: '3657408504' },
    { label: 'Банк', value: 'АТ КБ "ПРИВАТБАНК"' },
]

// "33.33" -> "33,33", "10.00" -> "10": голда з копійками-сріблом (1 голда = 100 срібла магазину)
export const formatGold = (value: string | null) => {
    if (value == null) return '—'
    const cents = Math.round(Number(value) * 100)
    const gold = Math.floor(cents / 100)
    const silver = cents % 100
    return silver ? `${gold},${String(silver).padStart(2, '0')}` : String(gold)
}

// "100.00" -> "100", "10.50" -> "10,50": сума платежу в гривнях
export const formatUah = (value: string | null | undefined) =>
    value == null ? '—' : value.replace(/\.00$/, '').replace('.', ',')

// "3.33" -> "3,33 голди", "1.00" -> "1 голда", "5.00" -> "5 голд" (дробові числа — завжди «голди»)
export const formatGoldWord = (value: string | null) => {
    if (value == null) return '—'
    const cents = Math.round(Number(value) * 100)
    const word = cents % 100 ? 'голди' : ukPlural(cents / 100, 'голда', 'голди', 'голд')
    return `${formatGold(value)} ${word}`
}
