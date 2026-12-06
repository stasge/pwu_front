import { ref } from 'vue'
import { fetchPost } from '@/utils/fetchApi'
import { formatGold } from '@/models/donate'

interface GameBalance {
    game_id: number
    gold: string // "9220.68"
}

/**
 * Поточний баланс голди ігрових акаунтів користувача (POST user/donate/balance).
 * Сервер читає його з гри й кешує ~30 с; голда, що ще в черзі гри, сюди не входить.
 */
// Один запит на всю сторінку: профіль і вікно поповнення можуть попросити баланс одночасно,
// а сервер на другий паралельний запит того самого гравця відповідає 429.
let inflight: Promise<GameBalance[]> | null = null

const requestBalances = (): Promise<GameBalance[]> => {
    if (!inflight) {
        inflight = (async () => {
            for (let i = 0; ; i++) {
                try {
                    const res = await fetchPost('user/donate/balance', {})
                    return (res?.data?.balances ?? []) as GameBalance[]
                } catch (e: any) {
                    // 429: цей гравець уже питає баланс з іншої вкладки — трохи чекаємо й повторюємо
                    if (e?.response?.status !== 429 || i >= 4) throw e
                    await new Promise(r => setTimeout(r, 700))
                }
            }
        })().finally(() => { inflight = null })
    }
    return inflight
}

export function useGameBalances() {
    const balances = ref(new Map<number, string>())
    const loaded = ref(false)
    const failed = ref(false)
    let requestSeq = 0

    const load = async () => {
        const seq = ++requestSeq
        try {
            const list = await requestBalances()
            if (seq !== requestSeq) return
            balances.value = new Map(list.map(b => [b.game_id, b.gold]))
            failed.value = false
        } catch {
            if (seq !== requestSeq) return
            failed.value = true
        } finally {
            if (seq === requestSeq) loaded.value = true
        }
    }

    /** «9220,68 гол.», «…» поки вантажиться, «—» якщо гра не відповіла. */
    const balanceText = (gameId: number) => {
        const gold = balances.value.get(gameId)
        if (gold != null) return `${formatGold(gold)} гол.`
        return loaded.value ? '—' : '…'
    }

    return { balances, loaded, failed, load, balanceText }
}
