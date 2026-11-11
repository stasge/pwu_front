import { computed, ref } from 'vue';

// Обрані предмети ринку зберігаються в браузері гравця (без входу в акаунт).
const STORAGE_KEY = 'market-favorites'

const read = (): number[] => {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
        return Array.isArray(raw) ? raw.filter((id): id is number => Number.isInteger(id) && id > 0) : []
    } catch {
        return []
    }
}

// Один список на всі компоненти сторінки
const ids = ref<number[]>(read())

const save = () => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(ids.value))
    } catch {
        // приватний режим або заблоковане сховище: обране працює до перезавантаження
    }
}

// Зміни з іншої вкладки браузера
if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) ids.value = read()
    })
}

/** Обрані предмети ринку: id у порядку додавання. */
export function useMarketFavorites() {
    const set = computed(() => new Set(ids.value))

    const isFavorite = (id: number) => set.value.has(id)

    const toggleFavorite = (id: number) => {
        ids.value = isFavorite(id) ? ids.value.filter(x => x !== id) : [...ids.value, id]
        save()
    }

    return { favoriteIds: ids, isFavorite, toggleFavorite }
}
