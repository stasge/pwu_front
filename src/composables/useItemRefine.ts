import { ref, watch } from 'vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import type { Described } from '@/market/itemdecode';
import { describeCopy, loadItemInfo, type ItemInfoFile } from '@/market/itemCopy';
import type { ItemCopy } from '@/market/types';

// Довідник для розбору item_data — спільний на всю сторінку, вантажиться, щойно відома версія каталогу
const info = ref<ItemInfoFile | null>(null)
const failed = ref(false)
const cache = new Map<string, Described>()

/** Розбір екземплярів для назв на ринку: чи є що показати в підказці і яка заточка. */
export function useItemRefine() {
    const { catalog, itemName } = useItemCatalog()
    watch(catalog, async (file) => {
        if (!file || info.value) return
        info.value = await loadItemInfo(file.v)
        failed.value = !info.value
    }, { immediate: true })

    /** опис екземпляра; null — довідник ще не завантажено або даних немає */
    const describeOf = (id: number, hex: string | undefined): Described | null => {
        const file = info.value
        if (!file || !hex) return null
        const key = `${id}:${hex}`
        let d = cache.get(key)
        if (!d) {
            d = describeCopy(file, id, itemName(id), hex)
            cache.set(key, d)
        }
        return d
    }

    /** чи є для екземпляра що показати (розібраний предмет спорядження чи моди) */
    const hasDetails = (copy: ItemCopy) => !!describeOf(copy.item_id, copy.item_data)?.decoded

    /** рівень заточки (+N); 0 — немає, не розібрано або розібрано не повністю (неточне не показуємо) */
    const refineOf = (id: number, hex: string | undefined) => {
        const d = describeOf(id, hex)
        return d?.decoded && !d.partial ? d.refine ?? 0 : 0
    }

    /** заточка кількох екземплярів: «+7» або «+5…+7»; порожньо, якщо заточених немає */
    const refineRange = (copies: ItemCopy[]) => {
        const levels = copies.map(c => refineOf(c.item_id, c.item_data)).filter(Boolean)
        if (!levels.length) return ''
        const min = Math.min(...levels)
        const max = Math.max(...levels)
        return min === max ? `+${max}` : `+${min}…+${max}`
    }

    return { info, failed, describeOf, hasDetails, refineOf, refineRange }
}
