<!-- Назва предмета з item_data: при наведенні (на телефоні — по дотику) підказка з заточкою, каменями, аддонами, творцем. -->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import { useItemCatalog } from '@/composables/useItemCatalog';
import { useItemRefine } from '@/composables/useItemRefine';
import { amountColor } from '@/market/format';
import { TIP } from '@/market/itemdecode';
import type { ItemCopy } from '@/market/types';

const props = defineProps<{
    copies: ItemCopy[]
    /** id предмета — для кольору назви, коли екземплярів немає */
    id?: number
    /** лише наведення мишею: дотик і клік ідуть батькові (назва всередині кнопки рядка) */
    hoverOnly?: boolean
    /** дописати «×N», коли екземплярів кілька */
    showCount?: boolean
}>()

/** скільки екземплярів показувати в одній підказці */
const LIMIT = 4

const { failed, describeOf, refineRange } = useItemRefine()

const open = ref(false)
const trigger = ref<HTMLElement | null>(null)
const tip = ref<HTMLElement | null>(null)
const pos = ref({ left: 0, top: 0 })

/** лише екземпляри, які справді розібрано; без них — звичайна назва без підказки */
const described = computed(() => props.copies
    .map(copy => ({ copy, d: describeOf(copy.item_id, copy.item_data) }))
    .filter((e): e is { copy: ItemCopy; d: NonNullable<typeof e.d> } => !!e.d?.decoded)
    .sort((a, b) => (a.copy.price ?? 0) - (b.copy.price ?? 0)))

const active = computed(() => described.value.length > 0)
const refine = computed(() => refineRange(described.value.map(e => e.copy)))
const { itemColor, dbUrl } = useItemCatalog()
/** сторінка предмета в базі — посилання внизу підказки, коли її відкрито дотиком чи клавішею */
const db = computed(() => {
    const id = props.id ?? props.copies[0]?.item_id
    return id == null ? null : dbUrl(id)
})
/** як відкрито: наведенням (тоді підказку не натиснути) чи дотиком/клавішею */
const byTap = ref(false)
/** колір назви як у грі: для розібраного екземпляра — з його опису (враховує властивості), інакше з item_color.txt */
const color = computed(() => {
    const own = described.value[0]?.d.nameColor
    if (own) return own.toLowerCase() === TIP.white ? undefined : own
    const id = props.id ?? props.copies[0]?.item_id
    return id == null ? undefined : itemColor(id)
})
/** ціна як у грі: 1,900,000 */
const gamePrice = (v: number) => v.toLocaleString('en-US')
const shown = computed(() => described.value.slice(0, LIMIT))
const hidden = computed(() => Math.max(0, described.value.length - LIMIT))

/** під назвою; якщо внизу не влазить — над нею; по горизонталі в межах екрана */
const place = () => {
    const t = trigger.value?.getBoundingClientRect()
    const box = tip.value
    if (!t || !box) return
    const gap = 8
    const w = box.offsetWidth
    const h = box.offsetHeight
    const left = Math.min(Math.max(gap, t.left), window.innerWidth - w - gap)
    let top = t.bottom + gap
    if (top + h > window.innerHeight - gap && t.top - gap - h > gap) top = t.top - gap - h
    pos.value = { left, top: Math.max(gap, top) }
}

const show = async (tap = false) => {
    byTap.value = tap
    if (open.value || !active.value) return
    open.value = true
    window.addEventListener('scroll', hide, { capture: true, passive: true })
    window.addEventListener('resize', hide)
    document.addEventListener('pointerdown', outside, true)
    await nextTick()
    place()
}

function hide() {
    if (!open.value) return
    open.value = false
    window.removeEventListener('scroll', hide, { capture: true })
    window.removeEventListener('resize', hide)
    document.removeEventListener('pointerdown', outside, true)
}

function outside(e: PointerEvent) {
    const target = e.target as Node
    if (!trigger.value?.contains(target) && !tip.value?.contains(target)) hide()
}

/** натиск на посилання в підказці забирає фокус з назви — тоді не ховати, доки посилання не спрацює */
let pressingTip = false
const onTipDown = () => { pressingTip = true }
const onBlur = () => {
    if (pressingTip) { pressingTip = false; return }
    hide()
}

/** назва всередині посилання на базу (DbName): мишею клік веде за посиланням, дотик відкриває підказку */
let pointer = ''
const onDown = (e: PointerEvent) => { pointer = e.pointerType }

// миша — наведення; дотик — перемикання по кліку (крім hoverOnly)
const onEnter = (e: PointerEvent) => { if (e.pointerType === 'mouse') show() }
const onLeave = (e: PointerEvent) => { if (e.pointerType === 'mouse') hide() }
const onClick = (e: Event) => {
    if (props.hoverOnly) return
    const inLink = !!trigger.value?.closest('a')
    if (inLink && e.type === 'click' && pointer === 'mouse') return
    e.stopPropagation()
    if (inLink) e.preventDefault()
    open.value && byTap.value ? hide() : (hide(), show(true))
}

onBeforeUnmount(hide)
</script>

<template>
    <span v-if="!active" :style="color ? { color } : undefined"><slot /></span>
    <span
        v-else
        ref="trigger"
        class="copy-tip__trigger"
        :tabindex="hoverOnly ? undefined : 0"
        :aria-expanded="open"
        :style="color ? { color } : undefined"
        @pointerenter="onEnter"
        @pointerleave="onLeave"
        @click="onClick"
        @keydown.enter.prevent="onClick"
        @keydown.space.prevent="onClick"
        @keydown.esc="hide"
        @blur="onBlur"
        @pointerdown="onDown"
    ><span class="copy-tip__name"><slot /></span><span v-if="refine" class="copy-tip__refine">{{ refine }}</span><span v-if="showCount && described.length > 1" class="copy-tip__count">×{{ described.length }}</span></span>
    <Teleport to="body">
        <div v-if="open" ref="tip" class="copy-tip" role="tooltip" @pointerdown="onTipDown" :style="{ left: `${pos.left}px`, top: `${pos.top}px` }">
            <p v-if="failed" class="copy-tip__muted">Не вдалося завантажити довідник предметів.</p>
            <template v-else>
                <section v-for="(entry, i) of shown" :key="i" class="copy-tip__card">
                    <ul class="copy-tip__lines">
                        <li v-for="(line, j) of entry.d.lines" :key="j" :style="line.c ? { color: line.c } : undefined">{{ line.ua }}</li>
                        <li v-if="entry.copy.price != null">
                            Ціна: <img src="@/assets/icons/coins-icon.png" alt="" class="copy-tip__coin"><span :style="{ color: amountColor(entry.copy.price) }">{{ gamePrice(entry.copy.price) }}</span><template v-if="(entry.copy.count ?? 1) > 1"> × {{ gamePrice(entry.copy.count!) }}</template>
                        </li>
                        <li v-if="entry.d.creator" :style="{ color: TIP.creator }">Творець: {{ entry.d.creator }}</li>
                    </ul>
                </section>
                <p v-if="hidden" class="copy-tip__muted">І ще {{ hidden }}</p>
                <a v-if="byTap && db" :href="db" target="_blank" rel="noopener" class="copy-tip__db" @click="hide">Предмет у базі даних ↗</a>
            </template>
        </div>
    </Teleport>
</template>

<style scoped lang="scss">
.copy-tip__trigger {
    overflow-wrap: anywhere;
    cursor: help;
    outline: none;

    &:focus-visible { box-shadow: 0 0 0 2px rgba(248, 248, 248, 0.3); }
}

.copy-tip__name {
    text-decoration: underline dashed;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
}

.copy-tip__refine {
    margin-left: 5px;
    font-weight: 700;
    white-space: nowrap;
}

.copy-tip__count {
    margin-left: 6px;
    color: rgba(248, 248, 248, 0.55);
    white-space: nowrap;
}

// вікно підказки як у грі: темна напівпрозора плашка, тонка світла рамка, дрібний шрифт із тінню
.copy-tip {
    position: fixed;
    z-index: 10000;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: max-content;
    max-width: min(520px, calc(100vw - 16px));
    max-height: calc(100vh - 16px);
    overflow: hidden;
    padding: 6px 9px;
    border: 1px solid rgba(200, 200, 200, 0.7);
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.82);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
    font-family: Tahoma, Verdana, "Segoe UI", sans-serif;
    font-size: 13px;
    font-weight: 700;
    line-height: 19px;
    color: #fff;
    text-align: left;
    text-shadow: 1px 1px 0 #000;
    pointer-events: none;
}

.copy-tip__card + .copy-tip__card {
    padding-top: 8px;
    border-top: 1px solid rgba(200, 200, 200, 0.25);
}

.copy-tip__lines {
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-wrap: anywhere;
}

// іконка монет перед ціною, як на ринку (19×19 png, злегка заокруглені кути)
.copy-tip__coin {
    width: 1.15em;
    height: 1.15em;
    margin-right: 4px;
    border-radius: 4px;
    vertical-align: -0.2em;
}

.copy-tip__db {
    align-self: flex-start;
    padding: 4px 0 2px;
    color: #fbd298;
    text-decoration: underline;
    text-underline-offset: 3px;
    pointer-events: auto;
}

.copy-tip__muted {
    margin: 0;
    color: #b0b0b0;
}
</style>
