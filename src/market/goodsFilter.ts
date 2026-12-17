// Фільтри вкладки «Товари». Дані про предмети (категорія, тип, класи, рівні, стать) — public/market-data/item-filter.json
// (scripts/market-data/build.cjs), про екземпляр (заточка, осередки, камені, сині властивості) — розбір item_data.
import { SERVER_CLASSES, type Described } from './itemdecode'

export type GoodsSource = 'stalls' | 'shops' | 'auction'

/** межі «від — до»; null — без межі */
export interface Range {
    min: number | null
    max: number | null
}

export interface GoodsFilter {
    /** категорії (ключі з item-filter.json) */
    cats: string[]
    /** типи й підтипи — назви з elements.data (Мечі, Парні мечі, Верх, Друїд…) */
    types: string[]
    subs: string[]
    /** біти класів (як у character_combo_id) */
    classes: number[]
    /** 1 — чоловіча, 2 — жіноча (мода) */
    genders: number[]
    /** номери кольорів назв (item_color.txt; 5 рахується як 0 — обидва білі) */
    colors: number[]
    /** рівень предмета */
    level: Range
    /** потрібний рівень персонажа */
    reqLevel: Range
    /** ціна за 1 шт. (на аукціоні — викуп або ставка, поділені на кількість у лоті) */
    price: Range
    /** скільки штук разом */
    total: Range
    /** порожньо — усі: коти, комісійні магазини, аукціон */
    sources: GoodsSource[]
    /** заточка від +N */
    refine: number | null
    /** осередків від N */
    sockets: number | null
    /** лише з каменями в осередках */
    stones: boolean
    /** властивостей (синіх, без каменів і заточки) від N */
    bonuses: number | null
}

export const emptyRange = (): Range => ({ min: null, max: null })

export const emptyFilter = (): GoodsFilter => ({
    cats: [],
    types: [],
    subs: [],
    classes: [],
    genders: [],
    colors: [],
    level: emptyRange(),
    reqLevel: emptyRange(),
    price: emptyRange(),
    total: emptyRange(),
    sources: [],
    refine: null,
    sockets: null,
    stones: false,
    bonuses: null,
})

export const CATEGORY_LABELS: Record<string, string> = {
    weapon: 'Зброя',
    armor: 'Броня',
    jewelry: 'Біжутерія',
    fashion: 'Мода',
    dye: 'Барвники',
    flyer: 'Політ',
    skill: 'Книги навичок',
    tract: 'Трактати',
    stone: 'Камені',
    refine: 'Заточка',
    medicine: 'Зілля',
    pharmacy: 'Аптека',
    charm: 'Амулети ЖС і МЕ',
    material: 'Матеріали',
    boss: 'Ресурси з данжів',
    reputation: 'Репутація',
    ammo: 'Боєприпаси',
    rune: 'Підсилювачі',
    pet: 'Вихованці',
    goblin: 'Джини',
    firework: 'Феєрверки',
    quest: 'Квестові',
    other: 'Інше',
}

/** класи сервера: [біт, назва] */
export const CLASS_OPTIONS = SERVER_CLASSES

export const GENDER_OPTIONS: [number, string][] = [[1, 'Чоловіча'], [2, 'Жіноча']]

/**
 * [номер кольору, назва, колір позначки] — кольори назв, за якими є сенс шукати. Позначка зеленого яскравіша
 * за бірюзовий колір назви з гри (#00ffae), щоб її було видно як зелену.
 */
export const COLOR_OPTIONS: [number, string, string][] = [
    [0, 'Білі', '#f8f8f8'],
    [1, 'Сині', '#8080ff'],
    [3, 'Фіол', '#aa32ff'],
    [2, 'Голд', '#ffdc50'],
    [7, 'Грін', '#2ee85a'],
    [4, 'Оранж', '#ff6000'],
]

interface ItemFilterFile {
    cats: string[]
    names: string[]
    /** id -> [категорія, тип + 1, підтип + 1, маска класів, рівень, потрібний рівень, стать + 1]; нулі в кінці обрізано */
    items: Record<string, number[]>
}

/** Що відомо про предмет для фільтрів. */
export interface ItemFacts {
    cat: string
    type: string | null
    sub: string | null
    /** маска класів; 0 — предмет не для класів (матеріали, ліки…) */
    mask: number
    level: number
    reqLevel: number
    gender: number
    color: number
}

let file: Promise<ItemFilterFile | null> | null = null

/** Завантажується один раз, коли фільтри вперше знадобились; v — версія каталогу з items.json. */
export const loadItemFilter = (v = '') => {
    file ??= fetch(`/market-data/item-filter.json?v=${v}`)
        .then(res => res.ok && res.headers.get('content-type')?.includes('json') ? res.json() as Promise<ItemFilterFile> : null)
        .catch(() => null)
        .then((loaded) => {
            if (!loaded) file = null
            return loaded
        })
    return file
}

export type FactsFile = ItemFilterFile

/** Відомості про предмет; color — номер кольору назви з каталогу. Невідомий предмет — категорія «Інше». */
export const factsOf = (data: ItemFilterFile, id: number, color: number | undefined): ItemFacts => {
    const row = data.items[id] ?? []
    const name = (ref: number | undefined) => ref ? data.names[ref - 1] ?? null : null
    return {
        cat: data.cats[row[0] ?? -1] ?? 'other',
        type: name(row[1]),
        sub: name(row[2]),
        mask: row[3] ?? 0,
        level: row[4] ?? 0,
        reqLevel: row[5] ?? 0,
        gender: row[6] ?? 0,
        color: !color || color === 5 ? 0 : color,
    }
}

/** рядок списку «Товарів», як його бачить фільтр */
export interface FilterGroup {
    item_id: number
    total: number
}

export const isRangeSet = (r: Range) => r.min != null || r.max != null
export const inRange = (value: number, r: Range) => (r.min == null || value >= r.min) && (r.max == null || value <= r.max)

/** вибір у списку з позначками */
export type FacetKey = 'cats' | 'types' | 'subs' | 'classes' | 'genders' | 'colors'

/** чи підходить предмет під фільтр (без ціни, джерела й екземпляра); skip — не зважати на один зі списків (для лічильників) */
export const matchFacts = (facts: ItemFacts, f: GoodsFilter, skip?: FacetKey) => {
    if (skip !== 'cats' && f.cats.length && !f.cats.includes(facts.cat)) return false
    if (skip !== 'types' && f.types.length && !(facts.type && f.types.includes(facts.type))) return false
    if (skip !== 'subs' && f.subs.length && !(facts.sub && f.subs.includes(facts.sub))) return false
    if (skip !== 'classes' && f.classes.length && !f.classes.some(bit => facts.mask & (1 << bit))) return false
    if (skip !== 'genders' && f.genders.length && !f.genders.includes(facts.gender)) return false
    if (skip !== 'colors' && f.colors.length && !f.colors.includes(facts.color)) return false
    if (!inRange(facts.level, f.level)) return false
    if (!inRange(facts.reqLevel, f.reqLevel)) return false
    return true
}

/** чи є умови до самого предмета (тоді потрібен item-filter.json) */
export const hasFactsFilter = (f: GoodsFilter) =>
    !!(f.cats.length || f.types.length || f.subs.length || f.classes.length || f.genders.length || f.colors.length)
    || isRangeSet(f.level) || isRangeSet(f.reqLevel)

/** чи є умови до екземпляра (заточка, осередки, камені, властивості) */
export const hasCopyFilter = (f: GoodsFilter) => f.refine != null || f.sockets != null || f.stones || f.bonuses != null

/** чи підходить окрема позиція: джерело, ціна, екземпляр (described — розбір item_data, null — немає даних) */
export const matchOffer = (source: GoodsSource, price: number, described: Described | null, f: GoodsFilter) => {
    if (f.sources.length && !f.sources.includes(source)) return false
    if (!inRange(price, f.price)) return false
    if (!hasCopyFilter(f)) return true
    // неповний розбір не показуємо: невідомо, чи справді є заточка й камені
    if (!described?.decoded || described.partial) return false
    if (f.refine != null && (described.refine ?? 0) < f.refine) return false
    if (f.sockets != null && (described.sockets ?? 0) < f.sockets) return false
    if (f.stones && !described.stones) return false
    if (f.bonuses != null && (described.bonuses ?? 0) < f.bonuses) return false
    return true
}

/** скільки умов задано — для позначки на кнопці «Фільтри» */
export const activeCount = (f: GoodsFilter) =>
    [f.cats.length, f.types.length, f.subs.length, f.classes.length, f.genders.length, f.colors.length, f.sources.length].filter(Boolean).length
    + [f.level, f.reqLevel, f.price, f.total].filter(isRangeSet).length
    + [f.refine, f.sockets, f.bonuses].filter(x => x != null).length
    + (f.stones ? 1 : 0)

const numOrNull = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null
const range = (x: unknown): Range => {
    const r = (x ?? {}) as Partial<Range>
    return { min: numOrNull(r.min), max: numOrNull(r.max) }
}
const list = <T>(x: unknown, ok: (v: unknown) => v is T): T[] => Array.isArray(x) ? x.filter(ok) : []
const isString = (v: unknown): v is string => typeof v === 'string'
const isInt = (v: unknown): v is number => Number.isInteger(v)

/** старі назви типів, збережені до перейменування в item-filter.json (FILTER_RENAMES у build.cjs) */
const RENAMED_TYPES: Record<string, string> = {
    "Походження п'яти елементів": 'Яшма',
    'Фізичний клас': 'Фіз. атака і захист',
    'Магічний клас': 'Маг. атака і захист',
    'Швидкісний клас': 'Влучність і ухилення',
    'Рівень ЖС': 'ЖС',
    'Рівень МЕ': 'МЕ',
    'Різне': 'Особливі',
    "Пов'язка": 'Зачіска',
    'Гроші дешевшають, ціни падають': 'ДК',
    'Жовтий матеріал': 'Форми/Матеріали для вмінь',
    'Таємничий матеріал': 'Матеріали для вмінь',
    'Медичні матеріали': 'Трава',
    'Основні матеріали': 'Сировина/Ресурси',
    'Нові матеріали для виробництва': 'Ресурси Міста Сліз Неба',
    'Напівготове обладнання': 'Заготовки',
    'Поліпшення сили атаки': 'Фіз атака',
    'Поліпшення магічної сили': 'Маг атака',
    'Поліпшення захисту': 'Фіз захист',
    'Поліпшення заслону': 'Маг захист',
    ...Object.fromEntries(Array.from({ length: 10 }, (_, k) => [`Спеціальні товари Рів.${k + 1}`, `Рівень ${k + 1}`])),
}

/** старі назви, змінені лише як тип (такий самий підтип в іншій категорії лишився): «Чоботи» моди */
const RENAMED_TYPES_ONLY: Record<string, string> = { 'Чоботи': 'Взуття' }

/** фільтр зі сховища браузера: усе незнайоме відкидається */
export const parseFilter = (raw: unknown): GoodsFilter => {
    const x = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    return {
        cats: list(x.cats, isString).filter(c => c in CATEGORY_LABELS),
        types: list(x.types, isString).map(t => RENAMED_TYPES[t] ?? RENAMED_TYPES_ONLY[t] ?? t),
        subs: list(x.subs, isString).map(t => RENAMED_TYPES[t] ?? t),
        classes: list(x.classes, isInt).filter(bit => CLASS_OPTIONS.some(([b]) => b === bit)),
        genders: list(x.genders, isInt).filter(g => g === 1 || g === 2),
        colors: list(x.colors, isInt).filter(c => COLOR_OPTIONS.some(([index]) => index === c)),
        level: range(x.level),
        reqLevel: range(x.reqLevel),
        price: range(x.price),
        total: range(x.total),
        sources: list(x.sources, (v): v is GoodsSource => v === 'stalls' || v === 'shops' || v === 'auction'),
        refine: numOrNull(x.refine),
        sockets: numOrNull(x.sockets),
        stones: x.stones === true,
        bonuses: numOrNull(x.bonuses),
    }
}

export const cloneFilter = (f: GoodsFilter): GoodsFilter => parseFilter(JSON.parse(JSON.stringify(f)))
