// Дані ринку з pwu_back (/api/market/*). Поля повторюють відповіді pwdatabase (MarketDB.java),
// які формуються з таблиць stalls / stall_* (коти), pshops / pshop_* (комісійні магазини),
// auction_lots (аукціон) і exchange_* (обмін золота) у базі pw.

export type StallSide = 'sell' | 'buy'

/** Позиція в коті або комісійному магазині. */
export interface Good {
    side: StallSide
    /** порядок позиції, з 0 */
    pos: number
    item_id: number
    /** скільки ще лишилось продати / скільки ще хоче купити */
    count: number
    /** ціна за 1 шт., у монетах */
    price: number
    /** байти конкретного екземпляра (заточка, камені, бонуси, майстер) у hex; "" — звичайний предмет або скупка */
    item_data: string
}

/** Кіт (лавка гравця). */
export interface Stall {
    roleid: number
    /** процес gs: gs01 — основний світ, is… — інстанси */
    map: string
    world: number
    name: string
    title: string
    x: number
    y: number
    z: number
    items: Good[]
}

/** Комісійний магазин. */
export interface Shop {
    roleid: number
    name: string
    /** секунд до закриття на момент знімка */
    left: number
    items: Good[]
}

/** Лот аукціону. */
export interface Lot {
    id: number
    seller: number
    seller_name: string | null
    item_id: number
    /** байти конкретного екземпляра у hex; "" — немає */
    item_data: string
    count: number
    /** поточна ставка за весь лот */
    bid: number
    /** ціна викупу за весь лот, 0 = без викупу */
    buyout: number
    /** секунд до завершення на момент знімка */
    left: number
}

/** Угода обміну золота. */
export interface Fill {
    /** з якої заявки угода: на продаж чи на купівлю золота (старий бек не віддає — тоді за знаком ціни) */
    side?: 'sell' | 'buy'
    /** ціна за 1 золото, у монетах (старий бек віддає від'ємну для заявок на купівлю) */
    price: number
    /** скільки золота */
    volume: number
    /** unix-секунди */
    at: number
}

/** Відкрита заявка обміну золота. Чия вона, бек не віддає й сайт не показує. */
export interface ExchangeOrder {
    side: 'sell' | 'buy'
    /** ціна за 1 золото, у монетах */
    price: number
    /** скільки золота лишилось */
    volume: number
    /** скільки золота було у заявці спочатку */
    start_volume: number
    /** unix-секунди, коли виставлено */
    at: number
}

/** Один живий список. */
export interface LivePart<T> {
    /** секунд від останнього проходу синхронізації; null — даних ще немає */
    age: number | null
    /** скільки секунд тому бекенд узяв знімок (на стільки вже зменшились `left`) */
    elapsed: number
    list: T[]
    /** список обрізано на 500 рядках */
    more: boolean
}

/** Обмін золота: list — останні угоди, orders — відкриті заявки (старий бек їх не віддає) */
export type ExchangeLivePart = LivePart<Fill> & { orders?: ExchangeOrder[] }

export type LivePartName = 'stalls' | 'shops' | 'auction' | 'exchange'

export interface PartStatus {
    age: number | null
    count: number
}

export type MarketStatus = Record<LivePartName, PartStatus>

export interface TopTrader {
    roleid: number
    /** null — ім'я не вдалося знайти */
    name: string | null
    items: number
    gold: number
}

export interface TopItem {
    item_id: number
    sold: number
    gold: number
    avg_price: number
    /** середній час від відкриття кота / сесії комісійки до продажу, хв; null — невідомо */
    avg_minutes: number | null
}

export interface HourlyActivity {
    hour: number
    trades: number
    gold: number
}

export interface DailyEconomy {
    /** YYYY-MM-DD */
    day: string
    gold: number
    traders: number
}

export interface GoldRate {
    day: string
    /** середня ціна 1 золота в монетах */
    avg_price: number
    volume: number
}

/** Статистика за `days` днів: продажі котів і комісійних магазинів, курс золота. */
export interface MarketStats {
    days: number
    totals: { gold: number; trades: number; traders: number }
    top_traders: TopTrader[]
    top_items: TopItem[]
    hourly: HourlyActivity[]
    daily: DailyEconomy[]
    rate: GoldRate[]
}

export interface SourcePrice {
    avg_price: number
    sold: number
}

export interface ItemDailyPrice {
    day: string
    /** середньозважена ціна з усіх джерел */
    avg_price: number
    sold: number
    stall?: SourcePrice
    shop?: SourcePrice
    auction?: SourcePrice
}

export interface ItemStats {
    item_id: number
    days: number
    daily: ItemDailyPrice[]
    /** середня запитувана ціна в котах і комісійках, null — немає даних */
    ask_price: number | null
    /** середня ціна всіх продажів, null — немає даних */
    sold_price: number | null
}

/** public/market-data/items.json (scripts/market-data/build.cjs) */
/** Екземпляр предмета для вікна «Деталі»: item_data + ціна й кількість позиції, якщо є. */
export interface ItemCopy {
    item_id: number
    item_data: string
    price?: number
    count?: number
}

export interface ItemCatalogFile {
    v: string
    tile: [number, number]
    cols: number
    perSheet: number
    /** id -> [назва, номер іконки, номер кольору назви з item_color.txt (немає — білий)] */
    items: Record<string, [string, number | null, number?]>
    /** діапазони id [від, до] предметів, що мають сторінку на db.valor.in.ua */
    db?: [number, number][]
}
