// CSV автоплатежів за місяць для кланового кешбеку та звірки з ручною таблицею.
// Перші колонки — як у ручній таблиці підтримки: «Логін», «Статус», «Клан», «Голд (сума)», «Нік діскорд»,
// тож рядки можна вставити прямо в неї, а інструмент «Кешбек кланів» відкриває файл без змін.
// Дублі з ручними записами звіряються за логіном і голдою (номер документа є не в усіх ручних записах).
// «Голд (сума)» — без бонусу періоду, як у ручній таблиці (1200 грн = 400).
// Роздільник «;», десяткова кома і BOM — щоб Excel з українськими налаштуваннями відкривав файл одразу.

export interface DonateExportRow {
    num_doc: string | null
    time: string | null // yyyy-MM-dd HH:mm:ss
    amount: string
    currency: string | null
    gold: string // без бонусу періоду
    gold_bonus: string | null // зараховано з бонусом
    bonus_percent: number | null
    faction_id: number | null
    faction_name: string | null
    login: string | null
    game_id: number | null
    role_id: number | null
    role_name: string | null
    code: string | null
    payer_name: string | null
    purpose: string | null
    bank_key: string
}

export const DONATE_EXPORT_STATUS = 'авто'

const HEADER = [
    'Логін', 'Статус', 'Клан', 'Голд (сума)', 'Нік діскорд',
    'Персонаж', 'Дата', 'Сума, грн', 'Голд з бонусом', 'Бонус %', 'Платник', 'Призначення',
    'Номер документа', 'ID акаунта', 'ID персонажа', 'ID клану', 'Код', 'Референс банку',
]

// "400.00" -> "400", "33.33" -> "33,33"
const num = (v: string | number | null | undefined) => {
    if (v == null || v === '') return ''
    const s = String(v)
    return s.replace(/\.0+$/, '').replace('.', ',')
}

// "2026-11-28 23:35:00" -> "28.11.2026 23:35", як у виписці
const bankDate = (v: string | null) => {
    if (!v) return ''
    const [d, t] = v.split(' ')
    const [y, m, day] = d.split('-')
    return `${day}.${m}.${y} ${t?.slice(0, 5) ?? ''}`.trim()
}

const cell = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// Текст, який вписує платник або гравець (призначення, ім'я платника, нік, назва клану), Excel виконав би
// як формулу, якщо він починається з = + - @ (CSV-ін'єкція). Такий текст починаємо з апострофа.
const text = (v: string | null | undefined) => {
    const s = v ?? ''
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
}

export function donateExportCsv(rows: DonateExportRow[]): string {
    const lines = [HEADER.map(cell).join(';')]
    for (const r of rows) {
        lines.push([
            r.login ?? '',
            DONATE_EXPORT_STATUS,
            r.faction_id ? text(r.faction_name) : '',
            num(r.gold),
            '',
            text(r.role_name),
            bankDate(r.time),
            num(r.amount),
            num(r.gold_bonus),
            num(r.bonus_percent),
            text(r.payer_name),
            text(r.purpose),
            r.num_doc ?? '',
            r.game_id ?? '',
            r.role_id ?? '',
            r.faction_id || '',
            r.code ?? '',
            r.bank_key,
        ].map(cell).join(';'))
    }
    return '﻿' + lines.join('\r\n') + '\r\n'
}

export function downloadText(text: string, fileName: string, type = 'text/csv;charset=utf-8') {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}
