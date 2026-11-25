// Опис конкретного екземпляра предмета (item_data) для вікна «Деталі»: дані з public/market-data/item-info.json + itemdecode.
import { NAME_COLORS } from '@/composables/useItemCatalog'
import { describe, type Described } from '@/market/itemdecode'

interface ItemInfoFile {
    /**
     * id предмета -> [w|a|d|f, маска класів, підтип (індекс у subs, -1 — немає), рівень, вимоги: сила, спритність, інтелект,
     * дистанція крихкості, тип боєприпасів (індекс у subs)]; нулі в кінці обрізано. Лише зброя, броня, біжутерія, мода.
     */
    kinds: Record<string, [string, number, ...number[]]>
    /** назви підтипів і типів боєприпасів (Накидка, Меч містика, Стріла…) */
    subs?: string[]
    /** id предмета -> номер кольору назви з item_color.txt клієнта */
    colors?: Record<string, number>
    /** id каменя -> [назва, опис для зброї, опис для броні] */
    stones: Record<string, [string, string, string]>
    /** id аддона -> назва з elements.data (код на кшталт A_A24) */
    addons: Record<string, string>
    /** id аддона -> рядок, як його показує гра (scripts/market-data/text/addons.ts; для вмінь — назва вміння) */
    addonTexts?: Record<string, string>
}


/** колір назви предмета; null — невідомий (немає item_color.txt) */
export const nameColorOf = (file: ItemInfoFile, id: number) => {
    const index = file.colors?.[id]
    return index == null ? null : NAME_COLORS[index] ?? null
}

const TOKEN: Record<string, string> = { w: 'WEAPON_ESSENCE', a: 'ARMOR_ESSENCE', d: 'DECORATION_ESSENCE', f: 'FASHION_ESSENCE' }

let info: Promise<ItemInfoFile | null> | null = null

/** Завантажується один раз, при першому відкритті вікна; v — версія з items.json, щоб не брати застарілий кеш. */
export const loadItemInfo = (v = '') => {
    info ??= fetch(`/market-data/item-info.json?v=${v}`)
        .then(res => res.ok && res.headers.get('content-type')?.includes('json') ? res.json() as Promise<ItemInfoFile> : null)
        .catch(() => null)
        .then((file) => {
            if (!file) info = null // спробувати ще раз при наступному відкритті
            return file
        })
    return info
}

const text = (file: ItemInfoFile, index: number | undefined) => index != null && index >= 0 ? file.subs?.[index] ?? null : null

/** Рядки опису екземпляра; без даних або для предмета, що не розбирається, — decoded: false. */
export function describeCopy(file: ItemInfoFile, id: number, name: string, hex: string): Described {
    const kind = file.kinds[id]
    if (!kind || !hex) return { lines: [], decoded: false }
    return describe({
        name,
        token: TOKEN[kind[0]] ?? '',
        template: field => field === 'character_combo_id' ? String(kind[1] ?? 0) : null,
        stone: (sid) => {
            const s = file.stones[sid]
            return s ? { name: s[0], weapon: s[1], armor: s[2] } : null
        },
        addonName: aid => file.addons[aid] ?? null,
        addonText: aid => file.addonTexts?.[aid] ?? null,
        subType: text(file, kind[2]),
        level: kind[3] ?? 0,
        req: { str: kind[4] ?? 0, agi: kind[5] ?? 0, ene: kind[6] ?? 0 },
        shortRange: kind[7] ?? 0,
        ammo: text(file, kind[8]),
        color: nameColorOf(file, id),
    }, hex)
}

export type { ItemInfoFile }
