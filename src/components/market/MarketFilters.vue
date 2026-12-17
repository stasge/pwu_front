<!--
    Вікно фільтрів вкладки «Товари». Зміни застосовуються кнопкою «Показати N»; поруч із кожним варіантом — скільки
    товарів з ним зараз є (з урахуванням решти умов). На телефоні вікно на весь екран, кнопки внизу завжди видно.
-->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import MarketLoader from '@/components/market/MarketLoader.vue';
import { useGoodsFilter } from '@/composables/useGoodsFilter';
import {
    CATEGORY_LABELS, CLASS_OPTIONS, COLOR_OPTIONS, GENDER_OPTIONS, cloneFilter, emptyFilter, inRange, matchFacts,
    type FacetKey, type FilterGroup, type GoodsFilter, type GoodsSource, type ItemFacts, type Range,
} from '@/market/goodsFilter';
import type { StallSide } from '@/market/types';

const props = defineProps<{
    side: StallSide
    /** рядки «Товарів» за умовами до позицій (джерело, ціна, екземпляр) з чернетки фільтра */
    groupsFor: (f: GoodsFilter) => FilterGroup[]
}>()
const open = defineModel<boolean>('open', { required: true })

const { filter, data, dataFailed, ensureData, factsFor } = useGoodsFilter()

const draft = ref<GoodsFilter>(emptyFilter())
const dialog = ref<HTMLElement | null>(null)

const close = () => { open.value = false }
const apply = () => {
    filter.value = cloneFilter(draft.value)
    close()
}
const resetDraft = () => { draft.value = emptyFilter() }

const onKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
}

watch(open, async (value) => {
    if (value) {
        draft.value = cloneFilter(filter.value)
        ensureData()
        document.addEventListener('keydown', onKeydown)
        document.body.style.overflow = 'hidden'
        await nextTick()
        dialog.value?.focus()
    } else {
        document.removeEventListener('keydown', onKeydown)
        document.body.style.overflow = ''
    }
}, { immediate: true })

onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown)
    document.body.style.overflow = ''
})

// ---- лічильники
interface Row { group: FilterGroup; facts: ItemFacts }

const rows = computed<Row[]>(() => {
    if (!open.value || !data.value) return []
    return props.groupsFor(draft.value).map(group => ({ group, facts: factsFor(group.item_id)! }))
})

const passes = (row: Row, skip?: FacetKey) => matchFacts(row.facts, draft.value, skip) && inRange(row.group.total, draft.value.total)

/** скільки рядків знайдеться з поточною чернеткою */
const resultCount = computed(() => rows.value.filter(row => passes(row)).length)

/** лічильник варіантів одного списку: скільки рядків з кожним значенням за решти умов */
const countBy = <K>(skip: FacetKey, keys: (facts: ItemFacts) => K[]) => {
    const counts = new Map<K, number>()
    for (const row of rows.value) {
        if (!passes(row, skip)) continue
        for (const key of keys(row.facts)) counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
}

interface Option<K> { value: K; label: string; count: number; color?: string }

/** варіанти, яких зараз немає, ховаємо (крім уже вибраних) */
const visible = <K>(options: Option<K>[], selected: K[]) => options.filter(o => o.count > 0 || selected.includes(o.value))

const catOptions = computed(() => {
    const counts = countBy('cats', f => [f.cat])
    return visible(Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label, count: counts.get(value) ?? 0 })), draft.value.cats)
})

const byName = (a: Option<string>, b: Option<string>) => a.label.localeCompare(b.label, 'uk')

const typeOptions = computed(() => {
    if (!draft.value.cats.length) return []
    const counts = countBy('types', f => f.type ? [f.type] : [])
    const names = new Set([...counts.keys(), ...draft.value.types])
    return [...names].map(value => ({ value, label: value, count: counts.get(value) ?? 0 })).sort(byName)
})

const subOptions = computed(() => {
    if (!draft.value.types.length) return []
    const counts = countBy('subs', f => f.sub ? [f.sub] : [])
    const names = new Set([...counts.keys(), ...draft.value.subs])
    const options = [...names].map(value => ({ value, label: value, count: counts.get(value) ?? 0 })).sort(byName)
    // один підтип нічого не уточнює
    return options.length > 1 || draft.value.subs.length ? options : []
})

const classOptions = computed(() => {
    const counts = countBy('classes', f => CLASS_OPTIONS.filter(([bit]) => f.mask & (1 << bit)).map(([bit]) => bit))
    return CLASS_OPTIONS.map(([value, label]) => ({ value, label, count: counts.get(value) ?? 0 }))
})

const genderOptions = computed(() => {
    const counts = countBy('genders', f => f.gender ? [f.gender] : [])
    return visible(GENDER_OPTIONS.map(([value, label]) => ({ value, label, count: counts.get(value) ?? 0 })), draft.value.genders)
})

const colorOptions = computed(() => {
    const counts = countBy('colors', f => [f.color])
    // кольорів мало: показуємо всі, яких зараз немає — неактивні
    return COLOR_OPTIONS.map(([value, label, color]) => ({ value, label, color, count: counts.get(value) ?? 0 }))
})

// ---- зміна чернетки
const toggle = <K>(key: FacetKey, value: K) => {
    const list = draft.value[key] as K[]
    const next = list.includes(value) ? list.filter(x => x !== value) : [...list, value]
    ;(draft.value as Record<FacetKey, unknown[]>)[key] = next
    // типи залежать від категорій, підтипи — від типів: невидимий вибір не має діяти непомітно
    if (key === 'cats' && !next.length) { draft.value.types = []; draft.value.subs = [] }
    if (key === 'types' && !next.length) draft.value.subs = []
}

const toggleSource = (source: GoodsSource) => {
    const list = draft.value.sources
    draft.value.sources = list.includes(source) ? list.filter(x => x !== source) : [...list, source]
}

const setRange = (range: Range, edge: 'min' | 'max', text: string) => {
    const digits = text.replace(/\D/g, '')
    range[edge] = digits ? Number(digits) : null
}

const REFINE_STEPS = [1, 3, 5, 7, 9, 10, 11, 12]
const SOCKET_STEPS = [1, 2, 3, 4]
// випадкових властивостей за шаблонами: зброя до 5 (рідко), броня до 4, біжутерія до 3; на ринку зараз не більше 3
const BONUS_STEPS = [1, 2, 3, 4]

const setStep = (key: 'refine' | 'sockets' | 'bonuses', value: number | null) => {
    draft.value[key] = draft.value[key] === value ? null : value
}

const sideWord = computed(() => props.side === 'sell' ? 'Ціна продажу' : 'Ціна скупки')

const countLabel = computed(() => {
    const n = resultCount.value
    const mod10 = n % 10
    const mod100 = n % 100
    const word = mod10 === 1 && mod100 !== 11 ? 'товар' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'товари' : 'товарів'
    return `${n} ${word}`
})
</script>
<template>
    <Teleport to="body">
        <Transition name="mf-fade">
            <div v-if="open" class="mf-mask" @click.self="close">
                <div ref="dialog" class="mf" role="dialog" aria-modal="true" aria-labelledby="mf-title" tabindex="-1">
                    <span class="mf__corner mf__corner--tl"></span>
                    <span class="mf__corner mf__corner--tr"></span>
                    <span class="mf__corner mf__corner--bl"></span>
                    <span class="mf__corner mf__corner--br"></span>

                    <header class="mf__head">
                        <h2 id="mf-title" class="mf__title">Фільтри товарів</h2>
                        <button type="button" class="mf__close" aria-label="Закрити" @click="close">
                            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
                        </button>
                    </header>

                    <div class="mf__body">
                        <div class="mf__col">
                            <MarketLoader v-if="!data && !dataFailed" text="Завантажуємо довідник предметів..." compact />
                            <p v-else-if="!data" class="mf__muted">
                                Не вдалося завантажити довідник предметів: категорії, класи й рівні зараз недоступні.
                            </p>
                            <template v-else>
                                <section class="mf__section">
                                    <h3 class="mf__label">Категорія</h3>
                                    <div class="mf__chips">
                                        <button
                                            v-for="o of catOptions" :key="o.value" type="button" class="mf-chip"
                                            :class="{ 'mf-chip--on': draft.cats.includes(o.value) }" :aria-pressed="draft.cats.includes(o.value)"
                                            @click="toggle('cats', o.value)"
                                        >
                                            {{ o.label }}<span class="mf-chip__count">{{ o.count }}</span>
                                        </button>
                                    </div>
                                    <p v-if="!catOptions.length" class="mf__muted">Немає товарів за цими умовами.</p>
                                </section>

                                <section v-if="typeOptions.length" class="mf__section">
                                    <h3 class="mf__label">Тип</h3>
                                    <div class="mf__chips">
                                        <button
                                            v-for="o of typeOptions" :key="o.value" type="button" class="mf-chip"
                                            :class="{ 'mf-chip--on': draft.types.includes(o.value) }" :aria-pressed="draft.types.includes(o.value)"
                                            @click="toggle('types', o.value)"
                                        >
                                            {{ o.label }}<span class="mf-chip__count">{{ o.count }}</span>
                                        </button>
                                    </div>
                                </section>

                                <section v-if="subOptions.length" class="mf__section">
                                    <h3 class="mf__label">Підтип</h3>
                                    <div class="mf__chips">
                                        <button
                                            v-for="o of subOptions" :key="o.value" type="button" class="mf-chip"
                                            :class="{ 'mf-chip--on': draft.subs.includes(o.value) }" :aria-pressed="draft.subs.includes(o.value)"
                                            @click="toggle('subs', o.value)"
                                        >
                                            {{ o.label }}<span class="mf-chip__count">{{ o.count }}</span>
                                        </button>
                                    </div>
                                </section>

                                <section class="mf__section">
                                    <h3 class="mf__label">Для класу</h3>
                                    <p class="mf__hint">Спорядження, мода, засоби польоту й книги навичок, якими може користуватися клас</p>
                                    <div class="mf__chips">
                                        <button
                                            v-for="o of classOptions" :key="o.value" type="button" class="mf-chip"
                                            :class="{ 'mf-chip--on': draft.classes.includes(o.value) }" :aria-pressed="draft.classes.includes(o.value)"
                                            :disabled="!o.count && !draft.classes.includes(o.value)"
                                            @click="toggle('classes', o.value)"
                                        >
                                            {{ o.label }}<span class="mf-chip__count">{{ o.count }}</span>
                                        </button>
                                    </div>
                                </section>

                                <section v-if="genderOptions.length" class="mf__section">
                                    <h3 class="mf__label">Мода для персонажа</h3>
                                    <div class="mf__chips">
                                        <button
                                            v-for="o of genderOptions" :key="o.value" type="button" class="mf-chip"
                                            :class="{ 'mf-chip--on': draft.genders.includes(o.value) }" :aria-pressed="draft.genders.includes(o.value)"
                                            @click="toggle('genders', o.value)"
                                        >
                                            {{ o.label }}<span class="mf-chip__count">{{ o.count }}</span>
                                        </button>
                                    </div>
                                </section>

                                <section class="mf__section">
                                    <h3 class="mf__label">Колір назви</h3>
                                    <div class="mf__chips">
                                        <button
                                            v-for="o of colorOptions" :key="o.value" type="button" class="mf-chip"
                                            :class="{ 'mf-chip--on': draft.colors.includes(o.value) }" :aria-pressed="draft.colors.includes(o.value)"
                                            :disabled="!o.count && !draft.colors.includes(o.value)"
                                            @click="toggle('colors', o.value)"
                                        >
                                            <span class="mf-chip__dot" :style="{ background: o.color }"></span>{{ o.label }}<span class="mf-chip__count">{{ o.count }}</span>
                                        </button>
                                    </div>
                                </section>

                                <section class="mf__section">
                                    <h3 class="mf__label">Рівень предмета</h3>
                                    <div class="mf-range">
                                        <input class="mf-input" inputmode="numeric" placeholder="від" aria-label="Рівень предмета від"
                                            :value="draft.level.min ?? ''" @input="setRange(draft.level, 'min', ($event.target as HTMLInputElement).value)">
                                        <span class="mf-range__dash">—</span>
                                        <input class="mf-input" inputmode="numeric" placeholder="до" aria-label="Рівень предмета до"
                                            :value="draft.level.max ?? ''" @input="setRange(draft.level, 'max', ($event.target as HTMLInputElement).value)">
                                    </div>
                                </section>

                                <section class="mf__section">
                                    <h3 class="mf__label">Потрібний рівень персонажа</h3>
                                    <div class="mf-range">
                                        <input class="mf-input" inputmode="numeric" placeholder="від" aria-label="Потрібний рівень персонажа від"
                                            :value="draft.reqLevel.min ?? ''" @input="setRange(draft.reqLevel, 'min', ($event.target as HTMLInputElement).value)">
                                        <span class="mf-range__dash">—</span>
                                        <input class="mf-input" inputmode="numeric" placeholder="до" aria-label="Потрібний рівень персонажа до"
                                            :value="draft.reqLevel.max ?? ''" @input="setRange(draft.reqLevel, 'max', ($event.target as HTMLInputElement).value)">
                                    </div>
                                    <p class="mf__hint">Предмети без вимог до рівня рахуються як 0</p>
                                </section>
                            </template>
                        </div>

                        <div class="mf__col">
                            <section class="mf__section">
                                <h3 class="mf__label">{{ sideWord }} за 1 шт.</h3>
                                <div class="mf-range">
                                    <input class="mf-input" inputmode="numeric" placeholder="від" aria-label="Ціна від"
                                        :value="draft.price.min ?? ''" @input="setRange(draft.price, 'min', ($event.target as HTMLInputElement).value)">
                                    <span class="mf-range__dash">—</span>
                                    <input class="mf-input" inputmode="numeric" placeholder="до" aria-label="Ціна до"
                                        :value="draft.price.max ?? ''" @input="setRange(draft.price, 'max', ($event.target as HTMLInputElement).value)">
                                </div>
                            </section>

                            <section class="mf__section">
                                <h3 class="mf__label">Кількість у продажу</h3>
                                <div class="mf-range">
                                    <input class="mf-input" inputmode="numeric" placeholder="від" aria-label="Кількість від"
                                        :value="draft.total.min ?? ''" @input="setRange(draft.total, 'min', ($event.target as HTMLInputElement).value)">
                                    <span class="mf-range__dash">—</span>
                                    <input class="mf-input" inputmode="numeric" placeholder="до" aria-label="Кількість до"
                                        :value="draft.total.max ?? ''" @input="setRange(draft.total, 'max', ($event.target as HTMLInputElement).value)">
                                </div>
                            </section>

                            <section class="mf__section">
                                <h3 class="mf__label">Де</h3>
                                <div class="mf__chips">
                                    <button type="button" class="mf-chip" :class="{ 'mf-chip--on': draft.sources.includes('stalls') }"
                                        :aria-pressed="draft.sources.includes('stalls')" @click="toggleSource('stalls')">Коти</button>
                                    <button type="button" class="mf-chip" :class="{ 'mf-chip--on': draft.sources.includes('shops') }"
                                        :aria-pressed="draft.sources.includes('shops')" @click="toggleSource('shops')">Комісійні магазини</button>
                                    <button v-if="side === 'sell'" type="button" class="mf-chip" :class="{ 'mf-chip--on': draft.sources.includes('auction') }"
                                        :aria-pressed="draft.sources.includes('auction')" @click="toggleSource('auction')">Аукціон</button>
                                </div>
                            </section>

                            <div class="mf__group">
                                <h3 class="mf__group-title">Екземпляр</h3>
                                <p class="mf__hint">Лише предмети, які продають з даними екземпляра (заточка, камені, властивості)</p>

                                <section class="mf__section">
                                    <h3 class="mf__label">Заточка від</h3>
                                    <div class="mf__chips">
                                        <button v-for="n of REFINE_STEPS" :key="n" type="button" class="mf-chip mf-chip--step"
                                            :class="{ 'mf-chip--on': draft.refine === n }" :aria-pressed="draft.refine === n" @click="setStep('refine', n)">+{{ n }}</button>
                                    </div>
                                </section>

                                <section class="mf__section">
                                    <h3 class="mf__label">Осередків від</h3>
                                    <div class="mf__chips">
                                        <button v-for="n of SOCKET_STEPS" :key="n" type="button" class="mf-chip mf-chip--step"
                                            :class="{ 'mf-chip--on': draft.sockets === n }" :aria-pressed="draft.sockets === n" @click="setStep('sockets', n)">{{ n }}</button>
                                    </div>
                                    <label class="mf-check">
                                        <input v-model="draft.stones" type="checkbox">
                                        <span class="mf-check__box" aria-hidden="true"></span>
                                        Лише з каменями в осередках
                                    </label>
                                </section>

                                <section class="mf__section">
                                    <h3 class="mf__label">Властивостей від</h3>
                                    <div class="mf__chips">
                                        <button v-for="n of BONUS_STEPS" :key="n" type="button" class="mf-chip mf-chip--step"
                                            :class="{ 'mf-chip--on': draft.bonuses === n }" :aria-pressed="draft.bonuses === n" @click="setStep('bonuses', n)">{{ n }}</button>
                                    </div>
                                </section>
                            </div>
                        </div>
                    </div>

                    <footer class="mf__foot">
                        <button type="button" class="mf__reset" @click="resetDraft">Скинути все</button>
                        <button type="button" class="mf__apply" @click="apply">
                            <template v-if="data">Показати {{ countLabel }}</template>
                            <template v-else>Застосувати</template>
                        </button>
                    </footer>
                </div>
            </div>
        </Transition>
    </Teleport>
</template>
<style scoped lang="scss">
.mf-mask {
    position: fixed;
    inset: 0;
    // над плаваючою кнопкою підтримки (9999), яка інакше закриває «Показати» на телефоні
    z-index: 10000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(0, 0, 0, 0.75);
    backdrop-filter: blur(3px);

    @media (max-width: 767px) {
        padding: 0;
    }
}

.mf {
    --gold: #fbd298;
    --muted: rgba(248, 248, 248, 0.55);
    --line: rgba(248, 248, 248, 0.1);

    position: relative;
    display: flex;
    flex-direction: column;
    width: min(920px, 100%);
    max-height: calc(100vh - 32px);
    color: #f8f8f8;
    background:
        radial-gradient(120% 50% at 0% 0%, rgba(251, 210, 152, 0.1) 0%, transparent 60%),
        #111;
    border: 1px solid rgba(250, 250, 250, 0.08);
    border-radius: 5px;
    box-shadow: 0 30px 80px rgba(0, 0, 0, 0.8);
    outline: none;

    @media (max-width: 767px) {
        width: 100%;
        height: 100%;
        max-height: none;
        // висота з урахуванням панелей браузера на телефоні
        height: 100dvh;
        border: none;
        border-radius: 0;
    }

    // кутики як у профілі й вікні активності
    &__corner {
        position: absolute;
        width: 10px;
        height: 10px;
        background: url('@/assets/images/profile-corner.svg') no-repeat center / contain;
        z-index: 1;
        pointer-events: none;

        &--tl { top: -1px; left: -1px; }
        &--tr { top: -1px; right: -1px; transform: rotate(90deg); }
        &--bl { bottom: -1px; left: -1px; transform: rotate(-90deg); }
        &--br { bottom: -1px; right: -1px; transform: rotate(180deg); }

        @media (max-width: 767px) {
            &--tl, &--tr { top: 0; }
            &--bl, &--br { bottom: 0; }
            &--tl, &--bl { left: 0; }
            &--tr, &--br { right: 0; }
        }
    }

    &__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 24px 30px 18px;
        border-bottom: 1px solid var(--line);

        @media (max-width: 767px) {
            padding: 16px 16px 14px;
        }
    }

    &__title {
        margin: 0;
        font-family: "VollkornSC", sans-serif;
        font-size: 24px;
        font-weight: 400;
        letter-spacing: -0.02em;

        @media (max-width: 767px) { font-size: 20px; }
    }

    &__close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        padding: 0;
        border: 1px solid var(--line);
        border-radius: 50%;
        background: rgba(0, 0, 0, 0.4);
        color: rgba(248, 248, 248, 0.75);
        transition: color 0.2s ease, border-color 0.2s ease;

        svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }

        &:hover { color: var(--gold); border-color: rgba(251, 210, 152, 0.5); }
    }

    &__body {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
        gap: 0 36px;
        padding: 6px 30px 10px;
        overflow-y: auto;
        overscroll-behavior: contain;
        // тонкий золотий скрол, як у вікні активності; відступ праворуч, щоб він не лип до рамки
        margin-right: 8px;
        padding-right: 22px;

        // Firefox; Chrome при цих властивостях ігнорує ::-webkit-scrollbar і малює стандартний скрол зі стрілками
        @supports not selector(::-webkit-scrollbar) {
            scrollbar-width: thin;
            scrollbar-color: rgba(251, 210, 152, 0.5) rgba(0, 0, 0, 0.4);
        }

        &::-webkit-scrollbar { width: 4px; }
        &::-webkit-scrollbar-track { margin: 10px 0; border-radius: 4px; background: rgba(0, 0, 0, 0.4); }
        &::-webkit-scrollbar-thumb {
            border-radius: 4px;
            background: rgba(251, 210, 152, 0.5);

            &:hover { background: rgba(251, 210, 152, 0.8); }
        }

        @media (max-width: 767px) {
            grid-template-columns: 1fr;
            margin-right: 4px;
            padding: 4px 12px 16px 16px;
        }
    }

    &__col {
        min-width: 0;
    }

    &__section {
        padding: 16px 0 4px;
    }

    &__label {
        margin: 0 0 10px;
        font-family: "VollkornSC", sans-serif;
        font-size: 15px;
        font-weight: 400;
        color: var(--gold);
    }

    &__group {
        margin-top: 18px;
        padding: 4px 16px 14px;
        border: 1px solid var(--line);
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.25);

        .mf__hint { margin-top: 0; }
    }

    &__group-title {
        margin: 12px 0 4px;
        font-family: "VollkornSC", sans-serif;
        font-size: 17px;
        font-weight: 400;
    }

    &__hint,
    &__muted {
        margin: 8px 0 0;
        font-family: "MarketDigits", "Candara", sans-serif;
        font-size: 13px;
        line-height: 1.3;
        color: var(--muted);
    }

    &__hint { margin: -4px 0 10px; }

    &__section > .mf__hint:last-child { margin: 8px 0 0; }

    &__chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    &__foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 16px 30px 22px;
        border-top: 1px solid var(--line);

        @media (max-width: 767px) {
            padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
        }
    }

    &__reset {
        padding: 0;
        border: none;
        border-bottom: 1px solid rgba(248, 248, 248, 0.4);
        background: none;
        color: rgba(248, 248, 248, 0.8);
        font-family: "MarketDigits", "Candara", sans-serif;
        font-size: 15px;
        white-space: nowrap;

        &:hover { opacity: 0.7; }
    }

    &__apply {
        min-width: 220px;
        height: 46px;
        padding: 0 24px;
        border: 1px solid rgba(251, 210, 152, 0.6);
        border-radius: 5px;
        background: linear-gradient(180deg, rgba(251, 210, 152, 0.25) 0%, rgba(251, 210, 152, 0.12) 100%);
        color: var(--gold);
        font-family: "VollkornSC", sans-serif;
        font-size: 17px;
        transition: background 0.2s ease;

        &:hover { background: rgba(251, 210, 152, 0.3); }

        @media (max-width: 767px) {
            flex: 1;
            min-width: 0;
        }
    }
}

.mf-chip {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 34px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: 99px;
    background: rgba(0, 0, 0, 0.4);
    color: rgba(248, 248, 248, 0.8);
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 14px;
    line-height: 1.1;
    text-align: left;
    transition: color 0.15s ease, border-color 0.15s ease, background 0.15s ease;

    &:hover:not(:disabled) { color: #f8f8f8; border-color: rgba(251, 210, 152, 0.35); }

    &:disabled {
        opacity: 0.35;
        cursor: default;
    }

    &__count {
        color: var(--muted);
        font-size: 12px;
    }

    &__dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        box-shadow: 0 0 6px currentColor;
    }

    &--step {
        min-width: 46px;
        justify-content: center;
    }

    &--on {
        border-color: rgba(251, 210, 152, 0.7);
        background: rgba(251, 210, 152, 0.14);
        color: var(--gold);

        .mf-chip__count { color: rgba(251, 210, 152, 0.7); }
    }
}

.mf-range {
    display: flex;
    align-items: center;
    gap: 10px;

    &__dash { color: var(--muted); }
}

.mf-input {
    flex: 1 1 0;
    min-width: 0;
    width: 100%;
    height: 40px;
    padding: 0 12px;
    border: 1px solid rgba(251, 210, 152, 0.22);
    border-radius: 5px;
    outline: none;
    background: rgba(251, 210, 152, 0.04);
    color: #f8f8f8;
    font-family: "MarketDigits", "Candara", sans-serif;
    // 16px — щоб iPhone не збільшував сторінку при фокусі
    font-size: 16px;

    &::placeholder { color: var(--muted); }
    &:focus { border-color: rgba(251, 210, 152, 0.6); }
}

.mf-check {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-top: 12px;
    font-family: "MarketDigits", "Candara", sans-serif;
    font-size: 14px;
    color: rgba(248, 248, 248, 0.85);
    cursor: pointer;

    input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
    }

    &__box {
        flex: none;
        width: 20px;
        height: 20px;
        border: 1px solid rgba(251, 210, 152, 0.4);
        border-radius: 4px;
        background: rgba(0, 0, 0, 0.4);
        transition: background 0.15s ease;
    }

    input:checked + &__box {
        border-color: var(--gold);
        background: var(--gold) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M5 10.5l3.2 3L15 6.5' fill='none' stroke='%23111' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat center / 16px;
    }

    input:focus-visible + &__box { outline: 2px solid rgba(251, 210, 152, 0.6); outline-offset: 2px; }
}

.mf-fade-enter-active,
.mf-fade-leave-active { transition: opacity 0.2s ease; }
.mf-fade-enter-from,
.mf-fade-leave-to { opacity: 0; }
</style>
