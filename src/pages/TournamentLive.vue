<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTournamentLive } from '@/composables/useTournamentLive'
import { useUserStore } from '@/stores/userStore'
import { CATEGORIES, categoryFinished, formatLabel, getPlayers } from '@/tournament/logic'
import type { Category } from '@/tournament/types'
import CategoryBoard from '@/components/tournament/CategoryBoard.vue'
import RegisteredPlayers from '@/components/tournament/RegisteredPlayers.vue'
import '@/tournament/theme.scss'

const REFRESH_MS = 5000

const userStore = useUserStore()
const { status, data, updatedAt, loaded } = useTournamentLive(REFRESH_MS)

const tourFormed = (c: Category) => {
    const tour = data.value?.tournaments[c]
    return !!tour && (tour.groups.length > 0 || !!tour.bracket)
}
const registeredCount = (c: Category) => (data.value ? getPlayers(data.value, c).length : 0)

/** Глядачам — категорії зі сформованим турніром або з уже зареєстрованими гравцями */
const activeCategories = computed(() => CATEGORIES.filter((c) => tourFormed(c) || registeredCount(c) > 0))

const selected = ref<Category | null>(null)
const cat = computed<Category | null>(() =>
    selected.value && activeCategories.value.includes(selected.value) ? selected.value : activeCategories.value[0] ?? null
)

/** Вкладка: групи/сітка або список зареєстрованих. До формування турніру — лише реєстрація */
const view = ref<'tournament' | 'players'>('tournament')
const activeView = computed(() => (cat.value && tourFormed(cat.value) ? view.value : 'players'))

const catLabel = (c: Category) => (c === '90-98' ? '90–98' : c)
const catHint = (c: Category) => {
    if (!data.value) return ''
    if (categoryFinished(data.value.tournaments[c])) return '🏆 завершено'
    return tourFormed(c) ? formatLabel(data.value, c) : 'реєстрація'
}

const updatedLabel = computed(() => {
    if (!updatedAt.value) return ''
    const date = new Date(updatedAt.value.replace(' ', 'T'))
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
})
</script>
<template>
    <div class="pvp tournament-live">
        <h1 class="pvp__title">PvP Турнір</h1>

        <div v-if="data && status !== 'draft'" class="tournament-live__meta">
            <span v-if="status === 'live'" class="live-badge"><span class="live-badge__dot"></span>LIVE</span>
            <span v-else class="live-badge live-badge--finished">Завершено</span>
            <span v-if="updatedLabel" class="tournament-live__updated">оновлено о {{ updatedLabel }}</span>
            <router-link v-if="userStore.isAdmin" :to="{ name: 'admin-tournament' }" class="ghost-btn ghost-btn--accent">Керування</router-link>
        </div>

        <div v-if="loaded && (!data || status === 'draft')" class="empty-state tournament-live__empty">
            Зараз турнірів немає. Слідкуй за новинами — анонс з'явиться на головній.
        </div>

        <template v-else-if="data && cat">
            <nav v-if="activeCategories.length > 1" class="app-nav" aria-label="Категорії">
                <button
                    v-for="c in activeCategories"
                    :key="c"
                    type="button"
                    class="app-nav__btn"
                    :class="{ 'is-active': cat === c }"
                    @click="selected = c"
                >{{ catLabel(c) }} <small>{{ catHint(c) }}</small></button>
            </nav>
            <nav v-if="tourFormed(cat)" class="app-nav" aria-label="Розділи">
                <button
                    type="button"
                    class="app-nav__btn"
                    :class="{ 'is-active': activeView === 'tournament' }"
                    @click="view = 'tournament'"
                >Турнір</button>
                <button
                    type="button"
                    class="app-nav__btn"
                    :class="{ 'is-active': activeView === 'players' }"
                    @click="view = 'players'"
                >Зареєстровані <small>{{ registeredCount(cat) }}</small></button>
            </nav>
            <CategoryBoard v-if="activeView === 'tournament'" :key="cat" :data="data" :cat="cat" />
            <RegisteredPlayers v-else :key="`reg-${cat}`" :data="data" :cat="cat" />
        </template>

        <div v-else-if="data" class="empty-state tournament-live__empty">Реєстрація триває — турнір скоро почнеться.</div>
    </div>
</template>
<style scoped lang="scss">
.tournament-live {
    width: 100%;
    max-width: 1200px;

    &__meta {
        display: flex;
        justify-content: center;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        margin: -4px 0 20px;
    }

    &__updated {
        font-family: 'Candara', sans-serif;
        font-size: 13px;
        color: rgba(248, 248, 248, 0.55);
    }

    &__empty {
        margin: 40px auto;
        max-width: 560px;
        font-size: 16px;
    }
}
</style>
