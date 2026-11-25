import type { Stall } from './types'

const priceFormat = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 })
const compactFormat = new Intl.NumberFormat('uk-UA', { notation: 'compact', maximumFractionDigits: 1 })

/** 1250000 → "1 250 000" */
export const formatPrice = (value: number) => priceFormat.format(value)

/** 1250000 → "1,3 млн" */
export const formatCompact = (value: number) => compactFormat.format(value)

/**
 * Колір суми монет, як у грі: до 1 млн білий, до 10 млн золотистий,
 * до 100 млн темно-помаранчевий, від 100 млн салатовий (класи в market.scss).
 */
/** ті самі кольори, що й у класів m-amount (market.scss) — для місць поза сторінкою ринку (підказка) */
export const amountColor = (value: number) => {
    if (value >= 100_000_000) return '#5ed83c'
    if (value >= 10_000_000) return '#f05a0a'
    if (value >= 1_000_000) return '#f0c848'
    return '#f8f8f8'
}

export const amountClass = (value: number) => {
    if (value >= 100_000_000) return 'm-amount m-amount--100m'
    if (value >= 10_000_000) return 'm-amount m-amount--10m'
    if (value >= 1_000_000) return 'm-amount m-amount--1m'
    return 'm-amount'
}

/** "2026-11-05" → "05.11" */
export const formatDay = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`

export const formatDuration = (minutes: number) => {
    if (minutes < 60) return `${Math.round(minutes)} хв`
    const hours = Math.floor(minutes / 60)
    if (hours >= 48) return `${Math.round(hours / 24)} дн`
    const rest = Math.round(minutes % 60)
    return rest ? `${hours} год ${rest} хв` : `${hours} год`
}

/** Секунди до кінця → "2 год 15 хв" / "завершено" */
export const formatLeft = (seconds: number) => seconds <= 0 ? 'завершено' : formatDuration(seconds / 60)

export const formatTime = (unixSeconds: number) => new Date(unixSeconds * 1000).toLocaleString('uk-UA', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
})

export const roleName = (name: string | null | undefined, roleid: number) => name || `Персонаж #${roleid}`

// Назви процесів карт (instance.txt PWAdmin, як в адмін-панелі). Процес не зі списку показується за id.
const MAP_NAMES: Record<string, string> = {
    gs01: 'Світ',
    is01: 'Місто привидів',
    is02: 'Таємний прохід',
    is05: 'Грот вогняних скель',
    is06: 'Лігво скажених вовків',
    is07: 'Печера лютих',
    is08: 'Зала обману',
    is09: 'Брама безумства',
    is10: 'Таємні морозні угіддя',
    is11: 'Долина лиха',
    is12: 'Руїни джунглів',
    is13: 'Печера садистської втіхи',
    is14: 'Брама привидів',
    is15: 'Стародавня столиця Лоулань',
    is16: 'Едем',
    is17: 'Сірчана безодня',
    is18: 'Храм дракона',
    is19: 'Піратський острів',
    is20: 'Зміїний острів',
    is21: 'Мудрець (Небеса)',
    is22: 'Демон (Пекло)',
    is23: 'Престол мук',
    is24: 'Абаддон',
    is25: 'Мандрівне місто',
    is26: "Проклята в'язниця",
    is27: 'Місячна галявина',
    is28: 'Долина взаємності',
    is29: 'Морозне місто',
    is31: 'Сутінковий храм',
    is32: 'Куб долі',
    is33: 'Кара богині Тяньню',
    is34: 'Весільна церква',
    is35: 'База гільдії',
    is37: 'Морай',
    is38: 'Долина фенікса',
    is39: 'Нескінченний всесвіт',
    is40: 'Підземелля Морай',
    is41: 'Нескінченний всесвіт (супер)',
    is42: 'Ущелина бога війни',
    is43: "П'ять імператорів",
    is47: 'Долина заходу сонця',
    is48: 'Палац віконниць',
    is49: 'Притулок дракона',
    is61: 'Небесна долина',
    is62: 'Початок',
    is63: 'Первісний світ',
    is64: 'Зала пробудження',
    is66: 'Палац текучого срібла',
}

export const mapName = (map: string) => MAP_NAMES[map] ?? map

/**
 * Де стоїть кіт. В основному світі — координати, як їх показує мінікарта гри
 * ((x + 4000) / 10, (z + 5500) / 10; x/z у базі — ігрові одиниці). В інстансах — назва локації.
 */
export const stallPlace = (stall: Pick<Stall, 'map' | 'x' | 'z'>) => stallCoords(stall) ?? mapName(stall.map)

/** Координати кота в основному світі ("583 657"), null — кіт в інстансі. */
export const stallCoords = (stall: Pick<Stall, 'map' | 'x' | 'z'>) => {
    if (stall.map !== 'gs01') return null
    return `${Math.round((stall.x + 4000) / 10)} ${Math.round((stall.z + 5500) / 10)}`
}
