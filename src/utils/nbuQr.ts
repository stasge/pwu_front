// Посилання для QR-коду кредитового переказу НБУ (формат 002), яке розуміють банківські застосунки.
// Структуру взято з QR, який згенерував ПриватБанк для рахунку ФОП (src/assets/images/privat-qr-code.png):
// https://bank.gov.ua/qr/<base64url від рядків, розділених \n, у Windows-1251>
//  1 BCD   2 версія 002   3 кодування (2 = Windows-1251)   4 UCT   5 (порожньо)
//  6 отримувач   7 IBAN   8 валюта й сума ("UAH" або "UAH100.00")   9 код отримувача
// 10, 11 (порожньо)   12 призначення платежу   13 (порожньо)

export interface NbuQrData {
    name: string
    iban: string
    code: string
    purpose?: string
    amount?: number // грн; без суми платник вводить її сам
}

// Windows-1251 для символів поза ASCII, які можуть трапитися в реквізитах
const CP1251_EXTRA: Record<string, number> = {
    'Ё': 0xA8, 'ё': 0xB8, 'Є': 0xAA, 'є': 0xBA, 'І': 0xB2, 'і': 0xB3, 'Ї': 0xAF, 'ї': 0xBF,
    'Ґ': 0xA5, 'ґ': 0xB4, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '«': 0xAB, '»': 0xBB,
    '–': 0x96, '—': 0x97, '№': 0xB9,
}

export function toCp1251(text: string): Uint8Array {
    const out: number[] = []
    for (const ch of text) {
        const c = ch.codePointAt(0)!
        if (c < 0x80) out.push(c)
        else if (c >= 0x0410 && c <= 0x044F) out.push(c - 0x0410 + 0xC0)
        else if (CP1251_EXTRA[ch] !== undefined) out.push(CP1251_EXTRA[ch])
        else out.push(0x3F) // '?'
    }
    return Uint8Array.from(out)
}

function base64Url(bytes: Uint8Array): string {
    let bin = ''
    bytes.forEach(b => { bin += String.fromCharCode(b) })
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_')
}

export function nbuQrLink(d: NbuQrData): string {
    const amount = d.amount && d.amount > 0 ? `UAH${d.amount.toFixed(2)}` : 'UAH'
    const lines = ['BCD', '002', '2', 'UCT', '', d.name, d.iban.replace(/\s/g, ''), amount, d.code, '', '', d.purpose ?? '', '']
    return 'https://bank.gov.ua/qr/' + base64Url(toCp1251(lines.join('\n')))
}
