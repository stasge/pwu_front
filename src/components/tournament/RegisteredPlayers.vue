<script setup lang="ts">
import { computed } from 'vue'
import { formatLabel, isTeamReg } from '@/tournament/logic'
import type { Category, TournamentData } from '@/tournament/types'

/** Зареєстровані гравці категорії — для глядачів */
const props = defineProps<{
    data: TournamentData
    cat: Category
}>()

const teamMode = computed(() => isTeamReg(props.data, props.cat))
const teams = computed(() => props.data.teams[props.cat] || [])
const players = computed(() => props.data.players[props.cat] || [])
const count = computed(() => (teamMode.value ? teams.value.length : players.value.length))
</script>
<template>
    <section class="tour-section">
        <div class="tour-section__head">
            <h2 class="tour-section__title">
                Зареєстровані {{ cat }} · {{ formatLabel(data, cat) }} · {{ teamMode ? 'команд' : 'гравців' }}: {{ count }}
            </h2>
        </div>

        <div v-if="teamMode && teams.length" class="teams-grid">
            <div v-for="(team, i) in teams" :key="team.id" class="team-card">
                <div class="team-card__header"><span>Команда {{ i + 1 }}</span></div>
                <ul class="team-card__list">
                    <li v-for="m in team.members" :key="m.id" class="team-card__item member-row">
                        <span>{{ m.nick }}</span>
                        <span v-if="m.class" class="member-row__meta">{{ m.class }} · <b>{{ m.level }}</b></span>
                    </li>
                </ul>
            </div>
        </div>

        <div v-else-if="!teamMode && players.length" class="data-table-scroll">
            <table class="data-table">
                <thead>
                    <tr><th>#</th><th>Нік</th><th>Клас</th><th>Рівень</th></tr>
                </thead>
                <tbody>
                    <tr v-for="(p, i) in players" :key="p.id">
                        <td>{{ i + 1 }}</td>
                        <td>{{ p.nick }}</td>
                        <td>{{ p.class }}</td>
                        <td>{{ p.level }}</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div v-else class="empty-state">Ще ніхто не зареєструвався</div>
    </section>
</template>
