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

    return { catalog, itemName, itemIcon, searchIds }
}
