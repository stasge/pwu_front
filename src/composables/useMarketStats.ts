import { onBeforeUnmount, onMounted, ref } from 'vue';
import { getMarketStats } from '@/market/api';
import type { MarketStats } from '@/market/types';

/** як часто перезапитувати статистику, поки сторінка відкрита (бекенд кешує так само) */
const REFRESH_MS = 60_000

// Один стан на всю сторінку: лідери ринку, статистика, курс золота й найходовіші товари беруть дані звідси
const stats = ref<MarketStats | null>(null)
let loadedAt = 0
let pending: Promise<void> | null = null
let users = 0
let timer: ReturnType<typeof setInterval> | undefined

const fetchStats = () => {
    pending ??= getMarketStats()
        .then((data) => {
            stats.value = data
            loadedAt = Date.now()
        })
        .finally(() => { pending = null })
    return pending
}

/** Зведена статистика ринку за 30 днів; оновлюється раз на хвилину, поки хоч один компонент її показує. */
export function useMarketStats() {
    const error = ref(false)

    const load = async () => {
        error.value = false
        try {
            await fetchStats()
        } catch {
            // фонове оновлення не ховає вже показані дані
            if (!stats.value) error.value = true
        }
    }

    onMounted(() => {
        users++
        // дані старші за хвилину (наприклад, після повернення на сторінку) — перезапитуємо
        if (!stats.value || Date.now() - loadedAt > REFRESH_MS) load()
        timer ??= setInterval(() => {
            if (!document.hidden) fetchStats().catch(() => {})
        }, REFRESH_MS)
    })

    onBeforeUnmount(() => {
        users--
        if (users <= 0) {
            clearInterval(timer)
            timer = undefined
        }
    })

    return { stats, error, load }
}
