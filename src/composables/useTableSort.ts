import { ref } from 'vue';

export type SortDir = 'asc' | 'desc'

export interface SortColumn<K extends string> {
    key: K
    label: string
    /** напрям при першому кліку: числа — від більшого, текст — за абеткою */
    first?: SortDir
}

/**
 * Сортування таблиці кліком по заголовку колонки.
 * Перший клік по колонці — її природний напрям, повторний — навпаки.
 */
export function useTableSort<K extends string>(columns: readonly SortColumn<K>[], initial: K, initialDir?: SortDir) {
    const firstDir = (k: K) => columns.find(c => c.key === k)?.first ?? 'desc'
    const key = ref(initial) as { value: K }
    const dir = ref<SortDir>(initialDir ?? firstDir(initial))

    const toggle = (k: K) => {
        if (key.value === k) {
            dir.value = dir.value === 'asc' ? 'desc' : 'asc'
        } else {
            key.value = k
            dir.value = firstDir(k)
        }
    }

    const set = (k: K, d: SortDir) => {
        key.value = k
        dir.value = d
    }

    /** відсортована копія; getters дають значення колонки для рядка */
    const apply = <T>(list: T[], getters: Record<K, (row: T) => number | string | null | undefined>) => {
        const get = getters[key.value]
        const sign = dir.value === 'asc' ? 1 : -1
        return [...list].sort((a, b) => {
            const x = get(a)
            const y = get(b)
            // порожні значення завжди в кінці
            if (x == null || (typeof x === 'number' && Number.isNaN(x))) return 1
            if (y == null || (typeof y === 'number' && Number.isNaN(y))) return -1
            if (typeof x === 'string' || typeof y === 'string') return sign * String(x).localeCompare(String(y), 'uk')
            return sign * (x - y)
        })
    }

    return { columns, key, dir, toggle, set, apply }
}
