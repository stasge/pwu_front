// Автоматичні донати (pwu_back /api/user/donate, /api/admin/donate/*)

export interface DonateAccount {
    game_id: number
    login: string
    code: string // VALOR-XXXXXX
    remainder: string // грн, що перейдуть до наступного платежу
}

export type DonatePublicStatus = 'credited' | 'pending' | 'review' | 'rejected'

export interface DonatePayment {
    id: number
    time: string | null // час платежу в банку, yyyy-MM-dd HH:mm:ss
    amount: string // грн
    game_id: number | null
    login: string | null
    status: DonatePublicStatus
    gold: string | null // нараховано голди з бонусом
    bonus_percent: number | null
}

export interface DonateInfo {
    enabled: boolean
    uah_per_gold: string
    accounts: DonateAccount[]
    payments: DonatePayment[]
}

export const DONATE_STATUS_LABELS: Record<DonatePublicStatus, string> = {
    credited: 'Зараховано',
    pending: 'Зараховується',
    review: 'На перевірці',
    rejected: 'Відхилено',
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
    code: string | null
    gold: string | null
    bonus_percent: number | null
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

export const formatGold = (value: string | null) => {
    if (value == null) return '—'
    const n = Number(value)
    return Number.isInteger(n) ? String(n) : n.toFixed(2)
}
