// Розбір байтів конкретного екземпляра предмета (item_data). decodeEquip / decodeFashion — порт itemdecode.js з адмінки
// (байти читаються так само); describe складає підказку у вигляді, як у грі.
// Усе, що не дочитано до останнього байта, позначається partial, і вікно показує «Дані прочитано не повністю».
import TYPES_JSON from './addon-types.json'; // id аддона -> тип (з item_ext_prop.txt клієнта)

const TYPES = TYPES_JSON as Record<string, number>

// type -> [Ukrainian format, English format]; %+d is the signed value. Types that are not listed show as "(id) name value".
const L = (ua: string, en: string): [string, string] => [ua, en];
const LABEL: Record<number, [string, string]> = {
  0: L('Фізична атака %+d', 'Physical attack %+d'), 1: L('Максимальна фізична атака %+d', 'Max physical attack %+d'), 2: L('Фізична атака %+d%%', 'Physical attack %+d%%'),
  3: L('Магічна атака %+d', 'Magic attack %+d'), 4: L('Максимальна магічна атака %+d', 'Max magic attack %+d'), 5: L('Магічна атака %+d%%', 'Magic attack %+d%%'),
  // значення — скорочення часу, гра пише його з мінусом («Час активації -6%», як у текстах аддонів 332–335)
  11: L('Час активації -%d%%', 'Cast time -%d%%'), 12: L('Захист %+d', 'Defence %+d'), 13: L('Фізичний захист спорядження %+d%%', 'Equipment physical defence %+d%%'),
  15: L('Захист від металу %+d', 'Metal defence %+d'), 17: L('Захист від дерева %+d', 'Wood defence %+d'), 19: L('Захист від води %+d', 'Water defence %+d'),
  21: L('Захист від вогню %+d', 'Fire defence %+d'), 23: L('Захист від землі %+d', 'Earth defence %+d'), 14: L('Захист від стихій %+d', 'All elements defence %+d'),
  35: L('Здоров\'я %+d', 'Health %+d'), 36: L('Мана %+d', 'Mana %+d'), 37: L('Максимальне здоров\'я %+d%%', 'Max health %+d%%'), 38: L('Максимальна мана %+d%%', 'Max mana %+d%%'),
  39: L('Відновлення здоров\'я %+d', 'Health recovery %+d'), 40: L('Відновлення мани %+d', 'Mana recovery %+d'),
  41: L('Сила %+d', 'Strength %+d'), 42: L('Спритність %+d', 'Agility %+d'), 43: L('Інтелект %+d', 'Intellect %+d'), 44: L('Статура %+d', 'Stamina %+d'),
  45: L('Імовірність завдання критичного удару %+d%%', 'Critical hit chance %+d%%'), 46: L('Влучність %+d', 'Accuracy %+d'), 47: L('Влучність %+d%%', 'Accuracy %+d%%'),
  49: L('Швидкість руху %+d%%', 'Move speed %+d%%'), 50: L('Ухилення %+d', 'Dodge %+d'), 51: L('Ухилення %+d%%', 'Dodge %+d%%'), 52: L('Міцність %+d', 'Durability %+d'),
  53: L('Міцність %+d%%', 'Durability %+d%%'), 54: L('Зменшення фізичної шкоди %+d%%', 'Physical damage reduction %+d%%'), 58: L('Досвід %+d%%', 'Experience %+d%%'),
  59: L('Показник атаки: %+d', 'Attack level %+d'), 60: L('Показник захисту: %+d', 'Defence level %+d'), 61: L('Захист від стихій: %+d%%', 'Elements defence %+d%%'),
  90: L('Рівень \'Полювання на демонів\' %+d', 'Demon hunting level %+d'), 91: L('Рівень \'Упокорення демонів\' %+d', 'Demon taming level %+d'),
  93: L('Максимальне здоров\'я %+d', 'Max health %+d'), 95: L('Сила %+d', 'Strength %+d'), 96: L('Спритність %+d', 'Agility %+d'), 97: L('Інтелект %+d', 'Intellect %+d'),
  98: L('Статура %+d', 'Stamina %+d'), 99: L('Максимальна мана %+d', 'Max mana %+d'),
  // refine bonuses (the client prints them after "Refine +N")
  200: L('Фізична атака %+d', 'Physical attack %+d'), 201: L('Магічна атака %+d', 'Magic attack %+d'), 202: L('Фізичний захист %+d', 'Physical defence %+d'),
  203: L('Захист від металу %+d', 'Metal defence %+d'), 204: L('Захист від дерева %+d', 'Wood defence %+d'), 205: L('Захист від води %+d', 'Water defence %+d'),
  206: L('Захист від вогню %+d', 'Fire defence %+d'), 207: L('Захист від землі %+d', 'Earth defence %+d'), 208: L('Здоров\'я %+d', 'Health %+d'), 209: L('Ухилення %+d', 'Dodge %+d'),
  210: L('Захист від стихій %+d', 'All elements defence %+d'), 211: L('Фізична атака & Магічна атака %+d', 'Physical attack & magic attack %+d'),
  212: L('Фізичний & магічний захист %+d', 'Physical & magic defence %+d'),
};
// the "range" variants (random rolls) read like the plain type
const ALIAS: Record<number, number> = { 70: 59, 71: 60, 72: 45, 73: 35, 74: 36, 75: 47, 76: 12, 78: 54, 80: 11, 82: 40, 83: 13, 84: 61, 85: 39, 86: 50, 87: 1, 88: 4, 94: 93 };
const label = (type: number | undefined) => type == null ? null : LABEL[type] ?? LABEL[ALIAS[type]] ?? null;

// класи сервера українською (біт у масці -> назва), як у таблиці лідерів; інших класів на сервері немає
export const SERVER_CLASSES: [number, string][] = [[0, 'Воїн'], [1, 'Чарівник'], [3, 'Друїд'], [4, 'Перевертень'], [6, 'Лучник'], [7, 'Жрець']];

export type EquipKind = 'weapon' | 'armor' | 'decoration'

export interface Addon { id: number; stone: boolean; refine: boolean; param: number; level?: number }

export interface Equip {
    kind: EquipKind
    reqLevel: number; str: number; agi: number; ene: number
    durCur: number; durMax: number
    creator: string
    stones: number[]
    sockets?: number
    addons: Addon[]
    partial: boolean
    itemLevel?: number; physMin?: number; physMax?: number; magMin?: number; magMax?: number; speedTicks?: number; range?: number
    defence?: number; dodge?: number; mana?: number; health?: number; elements?: number[]
}

export interface Fashion { kind: 'fashion'; reqLevel: number; colour: number; mask: number }

class Short extends RangeError {}

const utf16le = (b: Uint8Array) => {
    let s = ''
    for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b[i] | (b[i + 1] << 8))
    return s
}

/** Спорядження. null — байтів замало, щоб це взагалі було ним. */
export function decodeEquip(kind: EquipKind, b: Uint8Array): Equip | null {
    if (b.length < 28) return null
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
    const o: Equip = {
        kind, reqLevel: dv.getUint16(0, true), str: dv.getUint16(4, true), agi: dv.getUint16(6, true), ene: dv.getUint16(10, true),
        durCur: dv.getInt32(12, true), durMax: dv.getInt32(16, true), creator: '', stones: [], addons: [], partial: false,
    }
    const nameLen = b[23]
    let p = 24 + nameLen
    if (p > b.length) return null
    o.creator = utf16le(b.subarray(24, p))
    const ints = (n: number) => {
        if (p + 4 * n > b.length) throw new Short('short')
        const v: number[] = []
        for (let i = 0; i < n; i++, p += 4) v.push(dv.getInt32(p, true))
        return v
    }
    try {
        if (kind === 'weapon') {
            const at = p
            const v = ints(11)
            Object.assign(o, { itemLevel: v[2], physMin: v[4], physMax: v[5], magMin: v[6], magMax: v[7], speedTicks: v[8], range: dv.getFloat32(at + 36, true) })
        } else {
            const v = ints(9)
            Object.assign(o, { defence: v[0], dodge: v[1], mana: v[2], health: v[3], elements: v.slice(4) })
        }
        o.stones = ints(ints(1)[0] & 0xFFFF) // молодші 16 біт — кількість каменів у гніздах, далі їхні id
        o.sockets = o.stones.length
        const count = ints(1)[0]
        for (let i = 0; i < count && i < 64; i++) {
            const v = ints(1)[0] >>> 0
            const refine = !!(v & 0x4000)
            const params = ints(refine ? 2 : 1)
            o.addons.push({ id: v & 0x1FFF, stone: !!(v & 0x8000), refine, param: params[0], level: params[1] })
        }
        if (p !== b.length) o.partial = true
    } catch (e) {
        if (!(e instanceof Short)) throw e
        o.partial = true
    }
    return o
}

/** Мода: необхідний рівень, колір і його маска. */
export function decodeFashion(b: Uint8Array): Fashion | null {
    if (b.length < 12) return null
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
    return { kind: 'fashion', reqLevel: dv.getInt32(0, true), colour: dv.getUint16(4, true), mask: dv.getUint16(10, true) }
}

export const KIND: Record<string, EquipKind | 'fashion'> = { WEAPON_ESSENCE: 'weapon', ARMOR_ESSENCE: 'armor', DECORATION_ESSENCE: 'decoration', FASHION_ESSENCE: 'fashion' }

const fmt = (f: string, v: number) => f.replace('%+d', (v >= 0 ? '+' : '') + v).replace('%d', String(v)).replace('%%', '%')

/** Як Buffer.from(hex, 'hex'): пари цифр до першого невалідного символу. */
export function hexBytes(hex: string): Uint8Array {
    const n = Math.floor(hex.length / 2)
    const out = new Uint8Array(n)
    let i = 0
    for (; i < n; i++) {
        const byte = parseInt(hex.substr(i * 2, 2), 16)
        if (!/^[0-9a-fA-F]{2}$/.test(hex.substr(i * 2, 2)) || Number.isNaN(byte)) break
        out[i] = byte
    }
    return out.subarray(0, i)
}

export interface Line { ua: string; en: string; c?: string }

export interface DescribeContext {
    name: string
    /** токен списку elements.data (WEAPON_ESSENCE…) */
    token: string
    template(field: string): string | null
    stone(id: number): { name: string; weapon: string; armor: string } | null
    addonName(id: number): string | null
    /** назва підтипу (Накидка, Меч містика…) */
    subType?: string | null
    /** рівень предмета з шаблону */
    level?: number
    /** вимоги шаблону: сила, спритність, інтелект — коли в даних екземпляра 0 */
    req?: { str: number; agi: number; ene: number }
    /** дистанційна зброя: дистанція крихкості (0 — немає) */
    shortRange?: number
    /** тип боєприпасів (Стріла…) */
    ammo?: string | null
    /** рядок аддона, як його показує гра (за id аддона; для аддона-вміння — назва й опис вміння); немає — null */
    addonText?(id: number): string | null
    /** колір назви: з item_color.txt клієнта, а якщо там немає або 0 — fixed_props шаблону (рахує yarn market-data) */
    color?: string | null
}

export interface Described {
    lines: Line[]
    decoded: boolean
    partial?: boolean
    refine?: number
    /** осередків під камені; каменів у них; синіх властивостей (без каменів і заточки) — для фільтрів ринку */
    sockets?: number
    stones?: number
    bonuses?: number
    /** колір назви предмета */
    nameColor?: string
    /** творець — рядок іде після ціни, як у грі */
    creator?: string
}

// кольори підказки гри
/** типи аддонів заточки (з прапорцем 0x4000 у даних): лише вони — «+N» */
const REFINE_TYPES = new Set([200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212])
/** аддон-вміння: param — id вміння, другий параметр — рівень */
const SKILL_TYPE = 55

/**
 * Текст аддона з довідника пише діапазон випадкового значення («+35~45%»); якщо аддон з одним параметром
 * і той потрапляє в єдиний діапазон тексту — показуємо саме його, як гра. Інакше текст як є.
 */
function withValue(text: string, a: Addon) {
    const ranges = [...text.matchAll(/(\d+)~(\d+)(%?)/g)]
    if (ranges.length !== 1 || a.level != null) return text
    const [whole, lo, hi, percent] = ranges[0]
    const v = paramValue(a.param, !!percent)
    return Number(lo) <= v && v <= Number(hi) ? text.replace(`${lo}~${hi}`, String(v)) : text
}

/**
 * Частина аддонів зберігає параметр як float (у довіднику й у даних екземпляра однаково): 0.5 у бітах = 1056964608.
 * Такі значення від 0x30000000 за модулем — цілих параметрів такого розміру в аддонах немає. Для підписів із «%»
 * float — частка (0.5 → 50), інакше саме число (дальність +1, швидкість скакуна 1.5). Цілі параметри — як є.
 */
function paramValue(param: number, percent: boolean) {
    if (Math.abs(param) < 0x30000000) return param
    const dv = new DataView(new ArrayBuffer(4))
    dv.setInt32(0, param, true)
    const f = dv.getFloat32(0, true)
    return percent ? Math.round(f * 100) : Number(f.toFixed(2))
}

export const TIP = { white: '#ffffff', addon: '#8080ff', stone: '#80ffff', price: '#ff6000', creator: '#6cfb4b', muted: '#b0b0b0' }

interface Stats { phys: [number, number]; mag: [number, number]; defence: number; dodge: number; hp: number; mp: number; el: number[] }

const zero = (): Stats => ({ phys: [0, 0], mag: [0, 0], defence: 0, dodge: 0, hp: 0, mp: 0, el: [0, 0, 0, 0, 0] })

/** Внесок аддона (за типом) у базові характеристики. */
function apply(s: Stats, type: number | undefined, v: number) {
    if (type == null) return
    const t = ALIAS[type] ?? type
    const both = (r: [number, number]) => { r[0] += v; r[1] += v }
    const allEl = () => { for (let i = 0; i < 5; i++) s.el[i] += v }
    switch (t) {
        case 0: case 200: both(s.phys); break
        case 1: s.phys[1] += v; break
        case 3: case 201: both(s.mag); break
        case 4: s.mag[1] += v; break
        case 211: both(s.phys); both(s.mag); break
        case 12: case 202: s.defence += v; break
        case 212: s.defence += v; allEl(); break
        case 14: case 210: allEl(); break
        case 15: case 203: s.el[0] += v; break
        case 17: case 204: s.el[1] += v; break
        case 19: case 205: s.el[2] += v; break
        case 21: case 206: s.el[3] += v; break
        case 23: case 207: s.el[4] += v; break
        case 35: case 93: case 208: s.hp += v; break
        case 36: case 99: s.mp += v; break
        case 50: case 209: s.dodge += v; break
    }
}

/**
 * Рядки підказки так, як їх показує гра: назва (осередки, +заточка), підтип, рівень, характеристики, вимоги,
 * аддони, камені; творець окремо. Збережені в item_data характеристики вже містять аддони й камені, а заточку — ні:
 * гра показує базу без аддонів (вони йдуть окремими рядками) і з заточкою.
 */
export function describe(ctx: DescribeContext, hex: string): Described {
    const data = hexBytes(hex)
    const kind = KIND[ctx.token]
    const lines: Line[] = []
    const add = (text: string, c: string = TIP.white) => lines.push({ ua: text, en: text, c })
    const nameColor = ctx.color ?? TIP.white
    if (!kind || !data.length) return { lines, decoded: false }
    const level = ctx.level || 0
    if (kind === 'fashion') {
        const f = decodeFashion(data)
        if (!f) return { lines, decoded: false }
        add(ctx.name, nameColor)
        if (ctx.subType) add(ctx.subType)
        if (level) add(`Рівень ${level}`)
        if (f.reqLevel) add(`Необхідний рівень: ${f.reqLevel}`)
        return { lines, decoded: true, nameColor }
    }
    const e = decodeEquip(kind, data)
    if (!e) return { lines, decoded: false }

    // прапорець 0x4000 означає два параметри; заточка — лише аддони типів заточки, решта (напр. вміння на зброї) — звичайні властивості
    const isRefine = (a: Addon) => a.refine && REFINE_TYPES.has(TYPES[a.id])
    const regular = e.addons.filter(x => !x.stone && !isRefine(x))
    const refine = Math.max(0, ...e.addons.filter(isRefine).map(x => x.level ?? 0))
    const sockets = e.sockets ? ` (осередків: ${e.sockets})` : ''
    add(`${ctx.name}${sockets}${refine ? ` +${refine}` : ''}`, nameColor)
    if (ctx.subType) add(ctx.subType)
    if (level || e.itemLevel) add(`Рівень ${level || e.itemLevel}`)

    // збережене -> база без аддонів і каменів -> плюс заточка
    const stored = zero()
    if (kind === 'weapon') {
        stored.phys = [e.physMin ?? 0, e.physMax ?? 0]
        stored.mag = [e.magMin ?? 0, e.magMax ?? 0]
    } else if (kind === 'armor') {
        Object.assign(stored, { defence: e.defence ?? 0, dodge: e.dodge ?? 0, mp: e.mana ?? 0, hp: e.health ?? 0 })
        stored.el = [...(e.elements ?? [0, 0, 0, 0, 0])]
    } else {
        // біжутерія: фіз. атака, маг. атака, захист, ухилення, стихії (порядок полів шаблону DECORATION_ESSENCE)
        stored.phys = [e.defence ?? 0, e.defence ?? 0]
        stored.mag = [e.dodge ?? 0, e.dodge ?? 0]
        Object.assign(stored, { defence: e.mana ?? 0, dodge: e.health ?? 0 })
        stored.el = [...(e.elements ?? [0, 0, 0, 0, 0])]
    }
    const extra = zero()
    for (const a of e.addons) if (!isRefine(a)) apply(extra, TYPES[a.id], a.param)
    const minus = (v: number, d: number) => (v - d >= 0 ? v - d : v)
    const base: Stats = {
        phys: [minus(stored.phys[0], extra.phys[0]), minus(stored.phys[1], extra.phys[1])],
        mag: [minus(stored.mag[0], extra.mag[0]), minus(stored.mag[1], extra.mag[1])],
        defence: minus(stored.defence, extra.defence),
        dodge: minus(stored.dodge, extra.dodge),
        hp: minus(stored.hp, extra.hp),
        mp: minus(stored.mp, extra.mp),
        el: stored.el.map((v, i) => minus(v, extra.el[i])),
    }
    if (!e.partial) for (const a of e.addons) if (isRefine(a)) apply(base, TYPES[a.id], a.param)

    const range = (r: [number, number]) => (r[0] === r[1] ? `+${r[1]}` : `${r[0]}-${r[1]}`)
    if (kind === 'weapon') {
        if (e.speedTicks! > 0) add(`Швидкість атаки (раз на секунду) ${(20 / e.speedTicks!).toFixed(2)}`)
        if (e.range) add(`Дальність ${e.range.toFixed(2)}`)
        if (ctx.shortRange) add(`Дистанція крихкості ${ctx.shortRange.toFixed(2)}`)
        if (base.phys[1]) add(`Фізична атака ${base.phys[0]}-${base.phys[1]}`)
        if (base.mag[1]) add(`Магічна атака ${base.mag[0]}-${base.mag[1]}`)
    } else {
        if (base.phys[1]) add(`Фізична атака ${range(base.phys)}`)
        if (base.mag[1]) add(`Магічна атака ${range(base.mag)}`)
        if (base.defence) add(`Захист +${base.defence}`)
        if (base.dodge) add(`Ухилення +${base.dodge}`)
        if (base.hp) add(`Здоров'я +${base.hp}`)
        if (base.mp) add(`Мана +${base.mp}`)
        const el = ['металу', 'дерева', 'води', 'вогню', 'землі']
        base.el.forEach((v, i) => { if (v) add(`Захист від ${el[i]} +${v}`) })
    }
    if (e.durMax) add(`Міцність ${Math.floor(e.durCur / 100)}/${Math.floor(e.durMax / 100)}`)
    if (kind === 'weapon' && ctx.ammo) add(`Тип боєприпасів ${ctx.ammo}`)
    const mask = Number(ctx.template('character_combo_id'))
    const classes = SERVER_CLASSES.filter(([bit]) => mask & (1 << bit)).map(([, name]) => name)
    if (classes.length) add(`Обмеження за класом: ${classes.join(' ')}`)
    if (e.reqLevel) add(`Необхідний рівень: ${e.reqLevel}`)
    // у частини предметів вимога є лише в шаблоні (напр. спритність лука), гра показує її
    const str = e.str || ctx.req?.str || 0
    const agi = e.agi || ctx.req?.agi || 0
    const ene = e.ene || ctx.req?.ene || 0
    if (str) add(`Необхідна сила: ${str}`)
    if (agi) add(`Необхідна спритність: ${agi}`)
    if (ene) add(`Необхідний інтелект: ${ene}`)

    const text = (a: Addon) => {
        const known = ctx.addonText?.(a.id) ?? null
        if (TYPES[a.id] === SKILL_TYPE) return known ?? `Вміння #${a.param}`
        const lab = label(TYPES[a.id])
        if (lab) return fmt(lab[0], paramValue(a.param, lab[0].includes('%%')))
        if (known) return withValue(known, a)
        return `${ctx.addonName(a.id) ?? ''} ${paramValue(a.param, false)}`.trim()
    }
    for (const a of regular) add(text(a), TIP.addon)
    const stoneAddons = e.addons.filter(x => x.stone)
    e.stones.forEach((id, i) => {
        if (!id) return
        const s = ctx.stone(id)
        const d = s ? (kind === 'weapon' ? s.weapon : s.armor) : ''
        const desc = d || (stoneAddons[i] ? text(stoneAddons[i]) : '')
        const line = `${s?.name ?? ''} ${desc}`.trim()
        if (line) add(line, TIP.stone)
    })
    if (e.partial) add('Дані прочитано не повністю', TIP.muted)
    return {
        lines, decoded: true, partial: e.partial, refine, nameColor, creator: e.creator || undefined,
        sockets: e.sockets ?? 0, stones: e.stones.filter(Boolean).length, bonuses: regular.length,
    }
}
