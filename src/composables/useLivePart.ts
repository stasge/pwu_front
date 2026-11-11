import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { getLivePart } from '@/market/api';
import type { LivePart, LivePartName } from '@/market/types';

const REFRESH_MS = 15_000
/** синхронізація йде кожні 5–15 с; старші дані вважаються застарілими */
const STALE_SECONDS = 60

/**
 * Один живий список ринку з автооновленням, поки сторінка відкрита й видима.
 * `now` тікає щосекунди, щоб «залишилось» і «оновлено N с тому» рахувались без нових запитів.
 */
export function useLivePart<T>(name: LivePartName) {
    const part = ref<LivePart<T> | null>(null)
    const error = ref(false)
    const receivedAt = ref(0)
    const now = ref(Date.now())
    let refreshTimer: ReturnType<typeof setInterval> | undefined
    let clockTimer: ReturnType<typeof setInterval> | undefined

    const load = async () => {
        try {
            part.value = await getLivePart<T>(name) as LivePart<T>
            receivedAt.value = Date.now()
            error.value = false
        } catch {
            // фонове оновлення не ховає вже показані дані
            error.value = true
        }
    }

    /** секунд, що минули від знімка до цієї миті (для `left`) */
    const sinceSnapshot = computed(() =>
        part.value ? part.value.elapsed + Math.max(0, (now.value - receivedAt.value) / 1000) : 0)

    /** вік даних синхронізації просто зараз, null — даних немає */
    const age = computed(() => {
        if (part.value?.age == null) return null
        return part.value.age + Math.max(0, (now.value - receivedAt.value) / 1000)
    })

    const isStale = computed(() => age.value != null && age.value > STALE_SECONDS)

    onMounted(() => {
        load()
        refreshTimer = setInterval(() => {
            if (!document.hidden) load()
        }, REFRESH_MS)
        clockTimer = setInterval(() => { now.value = Date.now() }, 1000)
    })

    onBeforeUnmount(() => {
        clearInterval(refreshTimer)
        clearInterval(clockTimer)
    })

    return { part, error, age, isStale, sinceSnapshot, now, load }
}
