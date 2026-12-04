import { ref } from 'vue'
import { fetchPost } from '@/utils/fetchApi'
import { formatGoldWord } from '@/models/donate'

interface GameBalance {
    game_id: number
    gold: string // "9220.68"
}

/**
 * Поточний баланс голди ігрових акаунтів користувача (POST user/donate/balance).
 * Сервер читає його з гри й кешує ~30 с; голда, що ще в черзі гри, сюди не входить.
 */
export function useGameBalances() {
    const balances = ref(new Map<number, string>())
    const loaded = ref(false)
    const failed = ref(false)
    let requestSeq = 0

    const load = async () => {
        const seq = ++requestSeq
        try {
            const res = await fetchPost('user/donate/balance', {})
            if (seq !== requestSeq) return
            const list: GameBalance[] = res?.data?.balances ?? []
            balances.value = new Map(list.map(b => [b.game_id, b.gold]))
            failed.value = false
        } catch {
            if (seq !== requestSeq) return
            failed.value = true
        } finally {
            if (seq === requestSeq) loaded.value = true
        }
    }

    /** «9 220,68 голди», «…» поки вантажиться, «—» якщо гра не відповіла. */
    const balanceText = (gameId: number) => {
        const gold = balances.value.get(gameId)
        if (gold != null) return formatGoldWord(gold)
        return loaded.value ? '—' : '…'
    }

    return { balances, loaded, failed, load, balanceText }
}
