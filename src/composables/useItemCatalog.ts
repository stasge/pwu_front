import { ref } from 'vue';
import { getItemCatalog } from '@/market/api';
import type { ItemCatalogFile } from '@/market/types';

export interface IconSprite {
    url: string
    /** зсув плитки в пікселях аркуша */
    x: number
    y: number
    tile: [number, number]
    /** плиток у рядку аркуша */
    cols: number
}

/** кольори назв предметів за номером з item_color.txt клієнта — таблиця з elementclient.exe */
export const NAME_COLORS = ['#ffffff', '#8080ff', '#ffdc50', '#aa32ff', '#ff6000', '#ffffff', '#b0b0b0', '#00ffae', '#ff0000']

// Один файл на весь сайт: завантажується при першому використанні й лишається в пам'яті
const catalog = ref<ItemCatalogFile | null>(null)
let loading: Promise<void> | null = null

const load = () => {
    loading ??= getItemCatalog()
        .then((file) => { catalog.value = file })
        .catch(() => { /* без каталогу предмети показуються за id */ })
    return loading
}

/** Назви й іконки предметів з public/market-data/items.json. */
export function useItemCatalog() {
    load()

    const itemName = (id: number) => catalog.value?.items[id]?.[0] ?? `Предмет #${id}`

    /** колір назви як у грі; undefined — білий (звичайний колір тексту) */
    const itemColor = (id: number): string | undefined => {
        const index = catalog.value?.items[id]?.[2]
        const color = index ? NAME_COLORS[index] : undefined
        return color === '#ffffff' ? undefined : color
    }

    const itemIcon = (id: number): IconSprite | null => {
        const file = catalog.value
        const icon = file?.items[id]?.[1]
        if (!file || icon == null) return null
        const sheet = Math.floor(icon / file.perSheet)
        const cell = icon % file.perSheet
        return {
            url: `/market-data/icons/${sheet}.png?v=${file.v}`,
            x: (cell % file.cols) * file.tile[0],
            y: Math.floor(cell / file.cols) * file.tile[1],
            tile: file.tile,
            cols: file.cols,
        }
    }

    /** id предметів, у назві яких є запит (без урахування регістру) */
    const searchIds = (query: string) => {
        const q = query.trim().toLowerCase()
        const out = new Set<number>()
        if (!q || !catalog.value) return out
        for (const [id, [name]] of Object.entries(catalog.value.items)) {
            if (name.toLowerCase().includes(q)) out.add(Number(id))
        }
        return out
    }

    return { catalog, itemName, itemColor, itemIcon, searchIds }
}
