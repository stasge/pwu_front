import { fetchGet } from '@/utils/fetchApi'
import type { ItemCatalogFile, ItemStats, LivePart, LivePartName, MarketStats, MarketStatus } from './types'

/** Живий список (коти, комісійні магазини, аукціон, обмін золота); бекенд оновлює знімок кожні 15 с. */
export const getLivePart = async <T>(name: LivePartName): Promise<LivePart<T>> => (await fetchGet(`market/${name}`)).data

export const getMarketStatus = async (): Promise<MarketStatus> => (await fetchGet('market/status')).data

/** Статистика за `days` днів (кеш на бекенді 1 хв). */
export const getMarketStats = async (days = 30): Promise<MarketStats> => (await fetchGet('market/stats', { days })).data

/** Історія цін предмета (кеш на бекенді 1 хв). */
export const getItemStats = async (itemId: number, days = 30): Promise<ItemStats> =>
    (await fetchGet('market/item', { id: itemId, days })).data

/**
 * Назви й іконки предметів (статичний файл, генерується scripts/market-data/build.cjs). null — файлу ще немає.
 * Шлях без версії, тож браузер щоразу перепитує сервер (no-cache: незмінений файл — коротка відповідь 304),
 * інакше після оновлення каталогу ще довго показувались би старі назви й іконки (версія іконок — з цього файлу).
 */
export const getItemCatalog = async (): Promise<ItemCatalogFile | null> => {
    const res = await fetch('/market-data/items.json', { cache: 'no-cache' })
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return null
    return res.json()
}
