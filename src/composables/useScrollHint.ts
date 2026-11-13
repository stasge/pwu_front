import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';

/**
 * Чи є що гортати вбік у контейнері: canLeft / canRight для тіней-підказок по краях.
 * Оновлюється при прокрутці, зміні розміру та вмісту.
 */
export function useScrollHint(el: Ref<HTMLElement | null>) {
    const canLeft = ref(false)
    const canRight = ref(false)

    const update = () => {
        const box = el.value
        if (!box) return
        canLeft.value = box.scrollLeft > 2
        canRight.value = box.scrollLeft + box.clientWidth < box.scrollWidth - 2
    }

    let resize: ResizeObserver | undefined
    let mutations: MutationObserver | undefined

    const attach = (box: HTMLElement | null, old?: HTMLElement | null) => {
        old?.removeEventListener('scroll', update)
        resize?.disconnect()
        mutations?.disconnect()
        if (!box) return
        box.addEventListener('scroll', update, { passive: true })
        resize = new ResizeObserver(update)
        resize.observe(box)
        mutations = new MutationObserver(update)
        mutations.observe(box, { childList: true, subtree: true })
        update()
    }

    onMounted(() => attach(el.value))
    watch(el, (box, old) => attach(box, old))
    onBeforeUnmount(() => attach(null, el.value))

    return { canLeft, canRight, update }
}
