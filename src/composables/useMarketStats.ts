import { onMounted, ref } from 'vue';
import { getMarketStats } from '@/market/api';
import type { MarketStats } from '@/market/types';

// Один запит на кілька вкладок: статистика й рейтинг торговців беруть дані звідси
let cache: MarketStats | null = null
let pending: Promise<MarketStats> | null = null

/** Зведена статистика ринку за 30 днів. */
export function useMarketStats() {
    const stats = ref<MarketStats | null>(cache)
    const error = ref(false)

    const load = async () => {
        error.value = false
        try {
            pending ??= getMarketStats()
            cache = await pending
            stats.value = cache
        } catch {
            error.value = true
        } finally {
            pending = null
        }
    }

    onMounted(() => {
        if (!cache) load()
    })

    return { stats, error, load }
}
