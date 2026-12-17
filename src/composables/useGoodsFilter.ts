import { computed, ref, shallowRef, watch } from 'vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import {
    activeCount, emptyFilter, factsOf, hasFactsFilter, loadItemFilter, parseFilter,
    type FactsFile, type GoodsFilter, type ItemFacts,
} from '@/market/goodsFilter';

// Фільтри «Товарів» зберігаються в браузері гравця, як і обране
const STORAGE_KEY = 'market-goods-filter'

const read = () => {
    try {
        return parseFilter(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
    } catch {
        return emptyFilter()
    }
}

const filter = ref<GoodsFilter>(read())
const data = shallowRef<FactsFile | null>(null)
const dataFailed = ref(false)
const factsCache = new Map<number, ItemFacts>()

watch(filter, (value) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
        // приватний режим: фільтри діють до перезавантаження
    }
}, { deep: true })

/** Фільтри вкладки «Товари»: збережений фільтр і відомості про предмети (item-filter.json вантажиться, щойно знадобиться). */
export function useGoodsFilter() {
    const { catalog } = useItemCatalog()

    /** завантажити довідник (при відкритті вікна фільтрів або коли збережено умови до предметів) */
    const ensureData = async () => {
        if (data.value || !catalog.value) return
        const loaded = await loadItemFilter(catalog.value.v)
        dataFailed.value = !loaded
        if (loaded) {
            factsCache.clear()
            data.value = loaded
        }
    }

    watch([catalog, () => hasFactsFilter(filter.value)], ([file, needed]) => {
        if (file && needed) ensureData()
    }, { immediate: true })

    /** відомості про предмет; null — довідник ще не завантажено */
    const factsFor = (id: number): ItemFacts | null => {
        const file = data.value
        if (!file) return null
        let facts = factsCache.get(id)
        if (!facts) {
            facts = factsOf(file, id, catalog.value?.items[id]?.[2])
            factsCache.set(id, facts)
        }
        return facts
    }

    const count = computed(() => activeCount(filter.value))
    /** умови до предметів задано, а довідник ще не готовий: список поки не фільтруємо, щоб не показати «нічого не знайдено» */
    const factsPending = computed(() => hasFactsFilter(filter.value) && !data.value && !dataFailed.value)

    const reset = () => { filter.value = emptyFilter() }

    return { filter, count, data, dataFailed, factsPending, ensureData, factsFor, reset }
}
