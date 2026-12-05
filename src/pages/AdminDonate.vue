<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useAsyncCallWrapper } from '@/composables/useAsyncCallWrapper';
import { fetchPost } from '@/utils/fetchApi';
import { donateExportCsv, downloadText, type DonateExportRow } from '@/utils/donateExport';
import { useToast } from 'vue-toastification';
import Modal from '@/components/base/modal.vue';
import Pagination from '@/components/base/Pagination.vue';
import AdminNav from '@/components/admin/AdminNav.vue';
import {
    DONATE_ADMIN_STATUS_LABELS,
    formatGold,
    type DonateAdminList,
    type DonateAdminPayment,
    type DonateAdminStatus,
    type DonateClanTotals,
} from '@/models/donate';

type Filter = 'open' | 'all' | DonateAdminStatus

const FILTERS: { value: Filter, label: string }[] = [
    { value: 'open', label: 'Потребують уваги' },
    { value: 'unmatched', label: 'Не зіставлені' },
    { value: 'failed', label: 'Помилки' },
    { value: 'pending', label: 'Очікують' },
    { value: 'credited', label: 'Зараховані' },
    { value: 'rejected', label: 'Відхилені' },
    { value: 'all', label: 'Усі' },
]

const { wrapAsyncCall } = useAsyncCallWrapper()
const toast = useToast()

const filter = ref<Filter>('open')
const page = ref(1)
const list = ref<DonateAdminList | null>(null)
const loaded = ref(false)

const action = ref<{ kind: 'assign' | 'reject', payment: DonateAdminPayment } | null>(null)
const actionShowed = computed({
    get: () => !!action.value,
    set: (v: boolean) => { if (!v) action.value = null },
})
const target = ref('')
const note = ref('')

const counts = computed(() => list.value?.counts ?? {})
const hasNextPage = computed(() => (list.value?.payments.length ?? 0) >= (list.value?.page_size ?? 50))
const totalPages = computed(() => page.value + (hasNextPage.value ? 1 : 0))

const load = async () => {
    const resp = await wrapAsyncCall(() => fetchPost('admin/donate/list', { filter: filter.value, page: page.value }))
    list.value = resp?.data ?? null
    loaded.value = true
}

const openAction = (kind: 'assign' | 'reject', payment: DonateAdminPayment) => {
    target.value = ''
    note.value = ''
    action.value = { kind, payment }
}

const submitAction = async () => {
    if (!action.value) return
    const { kind, payment } = action.value
    let body: Record<string, unknown>
    if (kind === 'assign') {
        const value = target.value.trim()
        if (!value) return
        body = /^\d+$/.test(value) ? { id: payment.id, role_id: Number(value) } : { id: payment.id, code: value }
    } else {
        body = { id: payment.id, note: note.value.trim() }
    }
    const resp = await wrapAsyncCall(
        () => fetchPost(`admin/donate/${kind}`, body),
        null,
        kind === 'assign' ? 'Платіж передано на зарахування' : 'Платіж відхилено',
    )
    if (resp) {
        action.value = null
        load()
    }
}

const canResolve = (p: DonateAdminPayment) => p.status === 'unmatched' || p.status === 'failed'

watch(filter, () => {
    if (page.value !== 1) page.value = 1
    else load()
})
watch(page, load)
// Експорт платежів поточного фільтра за місяць (порожній місяць — увесь час)
const listMonth = ref(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`)
const filterLabel = (f: Filter) => FILTERS.find(x => x.value === f)?.label ?? f

const exportFiltered = async () => {
    const month = listMonth.value
    if (month && !/^\d{4}-\d{2}$/.test(month)) return
    const resp = await wrapAsyncCall(() => fetchPost('admin/donate/export', { month, filter: filter.value }))
    if (!resp) return
    const rows: DonateExportRow[] = resp.data?.payments ?? []
    if (!rows.length) {
        toast.info('Таких платежів немає')
        return
    }
    if (resp.data?.truncated) toast.warning(`У файлі лише перші ${rows.length} платежів — оберіть місяць`)
    downloadText(donateExportCsv(rows, true), `Автодонати — ${filterLabel(filter.value)} — ${month || 'увесь час'}.csv`)
}

// Клановий облік: зараховані платежі місяця за кланом персонажа (для кланового кешбеку)
const now = new Date()
const clanMonth = ref(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
const clans = ref<DonateClanTotals | null>(null)

const loadClans = async () => {
    if (!/^\d{4}-\d{2}$/.test(clanMonth.value)) return
    const resp = await wrapAsyncCall(() => fetchPost('admin/donate/clans', { month: clanMonth.value }))
    clans.value = resp?.data ?? null
}

// Експорт зарахованих автоплатежів місяця в CSV (колонки як у ручній таблиці підтримки)
const exportMonth = async () => {
    if (!/^\d{4}-\d{2}$/.test(clanMonth.value)) return
    const resp = await wrapAsyncCall(() => fetchPost('admin/donate/export', { month: clanMonth.value }))
    const rows: DonateExportRow[] = resp?.data?.payments ?? []
    if (!resp) return
    if (!rows.length) {
        toast.info('За цей місяць зарахованих автоплатежів немає')
        return
    }
    downloadText(donateExportCsv(rows), `Автодонати ${clanMonth.value}.csv`)
}

watch(clanMonth, loadClans)
onMounted(() => {
    load()
    loadClans()
})
</script>
<template>
    <div class="admin-donate">
        <AdminNav />

        <div class="admin-donate__header">
            <h1 class="admin-donate__title">Автоматичні донати</h1>
            <button class="fantasy-btn small thin" @click="load"><span>Оновити</span></button>
        </div>

        <div v-if="list" class="admin-donate__status">
            <span>Опитування банку: <b :class="list.enabled ? 'ok' : 'off'">{{ list.enabled ? 'увімкнено' : 'вимкнено' }}</b></span>
            <span v-if="list.last_poll">Остання успішна перевірка: {{ list.last_poll }}</span>
            <span v-if="list.last_error" class="error">Помилка: {{ list.last_error }}</span>
        </div>

        <div class="admin-donate__filters">
            <button
                v-for="f in FILTERS"
                :key="f.value"
                type="button"
                :class="{ active: filter === f.value }"
                @click="filter = f.value"
            >
                {{ f.label }}
                <small v-if="f.value !== 'open' && f.value !== 'all' && counts[f.value]">{{ counts[f.value] }}</small>
            </button>
        </div>

        <div class="admin-donate__export">
            <label class="admin-donate__month">
                Місяць
                <input v-model="listMonth" type="month" title="Порожнє поле — увесь час">
            </label>
            <button v-if="listMonth" type="button" class="admin-donate__link" @click="listMonth = ''">увесь час</button>
            <button class="fantasy-btn small thin" @click="exportFiltered">
                <span>Експорт CSV: {{ filterLabel(filter) }}</span>
            </button>
        </div>

        <div class="admin-donate__table-wrap">
            <table class="admin-donate__table">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Час</th>
                        <th>Сума</th>
                        <th>Платник</th>
                        <th>Призначення</th>
                        <th>Статус</th>
                        <th>Персонаж / клан</th>
                        <th>Голда</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="p in list?.payments ?? []" :key="p.id">
                        <td>{{ p.id }}</td>
                        <td class="admin-donate__muted">{{ p.time ?? '—' }}</td>
                        <td class="admin-donate__nowrap">{{ p.amount }} {{ p.currency }}</td>
                        <td>
                            {{ p.payer_name || '—' }}
                            <div v-if="p.payer_acc" class="admin-donate__muted admin-donate__small">{{ p.payer_acc }}</div>
                        </td>
                        <td class="admin-donate__purpose">{{ p.purpose || '—' }}</td>
                        <td>
                            <span class="donate-status" :class="`donate-status--${p.status}`">{{ DONATE_ADMIN_STATUS_LABELS[p.status] ?? p.status }}</span>
                            <div v-if="p.note" class="admin-donate__muted admin-donate__small">{{ p.note }}</div>
                            <div v-if="p.status === 'credited' && !p.delivered_at" class="admin-donate__muted admin-donate__small">у черзі гри</div>
                            <div v-if="p.attempts > 1" class="admin-donate__muted admin-donate__small">спроб: {{ p.attempts }}</div>
                        </td>
                        <td class="admin-donate__nowrap">
                            <template v-if="p.role_id">{{ p.role_name || 'персонаж' }} <span class="admin-donate__muted">#{{ p.role_id }}</span></template>
                            <div v-if="p.game_id" class="admin-donate__muted admin-donate__small">акаунт #{{ p.game_id }}<template v-if="p.code"> · {{ p.code }}</template></div>
                            <div v-if="p.faction_id" class="admin-donate__small admin-donate__clan">клан {{ p.faction_name || '' }} #{{ p.faction_id }}</div>
                            <template v-if="!p.role_id && !p.code">—</template>
                        </td>
                        <td class="admin-donate__nowrap">
                            {{ formatGold(p.gold) }}
                            <small v-if="p.bonus_percent" class="admin-donate__bonus">+{{ p.bonus_percent }}%</small>
                        </td>
                        <td>
                            <div v-if="canResolve(p)" class="admin-donate__actions">
                                <button title="Зарахувати на акаунт" @click="openAction('assign', p)"><i class="pi pi-check"></i></button>
                                <button title="Відхилити" class="danger" @click="openAction('reject', p)"><i class="pi pi-times"></i></button>
                            </div>
                        </td>
                    </tr>
                    <tr v-if="loaded && !list?.payments.length">
                        <td colspan="9" class="admin-donate__empty">Платежів немає</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <Pagination v-model:page="page" :total-pages="totalPages" class="mt-5" />

        <section class="admin-donate__clans">
            <div class="admin-donate__header">
                <h2 class="admin-donate__subtitle">Клановий облік</h2>
                <div class="admin-donate__month-tools">
                    <label class="admin-donate__month">
                        Місяць
                        <input v-model="clanMonth" type="month">
                    </label>
                    <button class="fantasy-btn small thin" @click="exportMonth"><span>Експорт CSV</span></button>
                </div>
            </div>
            <p class="admin-donate__muted admin-donate__small">
                Зараховані платежі за місяць (за датою платежу в банку), згруповані за кланом персонажа на момент зарахування.
                Експорт — кожен автоплатіж окремим рядком з колонками як у ручній таблиці (Логін, Статус «авто», Клан, Голд (сума) без бонусу),
                щоб звірити дублі й порахувати кешбек.
            </p>
            <div class="admin-donate__table-wrap">
                <table class="admin-donate__table">
                    <thead>
                        <tr>
                            <th>Клан</th>
                            <th>Платежів</th>
                            <th>Сума</th>
                            <th>Голда (без бонусу)</th>
                            <th>Голда (з бонусом)</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="c in clans?.clans ?? []" :key="c.faction_id">
                            <td>
                                <template v-if="c.faction_id">{{ c.faction_name || 'без назви' }} <span class="admin-donate__muted">#{{ c.faction_id }}</span></template>
                                <span v-else class="admin-donate__muted">Без клану</span>
                            </td>
                            <td>{{ c.payments }}</td>
                            <td class="admin-donate__nowrap">{{ c.amount }} грн</td>
                            <td class="admin-donate__nowrap">{{ formatGold(c.gold_base) }}</td>
                            <td class="admin-donate__nowrap">{{ formatGold(c.gold) }}</td>
                        </tr>
                        <tr v-if="clans && !clans.clans.length">
                            <td colspan="5" class="admin-donate__empty">За цей місяць зарахувань немає</td>
                        </tr>
                        <tr v-else-if="clans" class="admin-donate__total">
                            <td>Усього</td>
                            <td>{{ clans.total_payments }}</td>
                            <td class="admin-donate__nowrap">{{ clans.total_amount }} грн</td>
                            <td class="admin-donate__nowrap">{{ formatGold(clans.total_gold_base) }}</td>
                            <td class="admin-donate__nowrap">{{ formatGold(clans.total_gold) }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>

        <Modal v-model:showed="actionShowed">
            <template #header>
                <h2 class="modal__title">{{ action?.kind === 'assign' ? 'Зарахувати платіж' : 'Відхилити платіж' }}</h2>
            </template>
            <template #body>
                <form v-if="action" class="admin-donate__form" @submit.prevent="submitAction">
                    <p>
                        Платіж #{{ action.payment.id }}: <b>{{ action.payment.amount }} {{ action.payment.currency }}</b>
                        від {{ action.payment.payer_name || 'невідомого платника' }}
                    </p>
                    <p class="admin-donate__muted">{{ action.payment.purpose || 'без призначення' }}</p>
                    <template v-if="action.kind === 'assign'">
                        <label for="donate-target">Код персонажа (VALOR-XXXXXX) або ID персонажа з кодом</label>
                        <input id="donate-target" v-model="target" type="text" placeholder="VALOR-ABC234 або 3329" autocomplete="off">
                        <p class="admin-donate__muted admin-donate__small">
                            Голду буде нараховано на акаунт персонажа за звичайним курсом (решта — сріблом) з бонусом на дату платежу; клан персонажа піде в клановий облік.
                        </p>
                    </template>
                    <template v-else>
                        <label for="donate-note">Причина (видно лише в адмінці)</label>
                        <input id="donate-note" v-model="note" type="text" maxlength="500" placeholder="Напр.: повернуто платнику">
                    </template>
                    <button type="submit" class="fantasy-btn small thin" :disabled="action.kind === 'assign' && !target.trim()">
                        <span>{{ action.kind === 'assign' ? 'Зарахувати' : 'Відхилити' }}</span>
                    </button>
                </form>
            </template>
        </Modal>
    </div>
</template>
<style scoped lang="scss">
.admin-donate {
    width: 95%;
    max-width: 1400px;
    color: #f8f8f8;

    &__header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 20px;
        margin-bottom: 16px;
    }

    &__title {
        margin: 0;
        font-size: clamp(26px, 3vw, 40px);
        font-weight: 400;
        letter-spacing: -0.05em;
    }

    &__status {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 24px;
        margin-bottom: 16px;
        font-family: "Candara", sans-serif;
        font-size: 15px;
        color: rgba(248, 248, 248, 0.75);

        b { font-weight: 400; }
        .ok { color: #00ffae; }
        .off, .error { color: #ff8a8a; }
    }

    &__filters {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 20px;

        button {
            padding: 6px 12px;
            border: 1px solid rgba(248, 248, 248, 0.15);
            border-radius: 5px;
            background: rgba(0, 0, 0, 0.35);
            color: #f8f8f8;
            font-family: "Candara", sans-serif;
            font-size: 14px;
            cursor: pointer;

            small {
                margin-left: 4px;
                color: rgba(248, 248, 248, 0.55);
            }

            &.active {
                border-color: #fbd298;
                color: #fbd298;
            }
        }
    }

    &__table-wrap {
        overflow-x: auto;
    }

    &__table {
        width: 100%;
        border-collapse: collapse;
        color: rgba(248, 248, 248, 0.95);
        font-family: "Candara", sans-serif;
        font-size: 14px;

        th, td {
            padding: 10px;
            border: 1px solid rgba(248, 248, 248, 0.18);
            background: rgba(0, 0, 0, 0.15);
            text-align: left;
            vertical-align: top;
        }

        th {
            font-family: "VollkornSC", sans-serif;
            font-weight: 400;
            font-size: 15px;
            background: rgba(251, 210, 152, 0.12);
            color: #fbd298;
            letter-spacing: -0.03em;
            white-space: nowrap;
        }
    }

    &__purpose {
        min-width: 220px;
        max-width: 360px;
        word-break: break-word;
    }

    &__nowrap {
        white-space: nowrap;
    }

    &__muted {
        color: rgba(248, 248, 248, 0.6);
    }

    &__small {
        font-size: 12px;
        margin-top: 2px;
    }

    &__bonus {
        color: #00ffae;
    }

    &__clan {
        color: #fbd298;
    }

    &__clans {
        margin-top: 50px;
    }

    &__subtitle {
        margin: 0;
        font-size: clamp(22px, 2.4vw, 30px);
        font-weight: 400;
        letter-spacing: -0.05em;
    }

    &__export {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 12px 18px;
        margin-bottom: 16px;
    }

    &__link {
        padding: 0;
        border: none;
        background: none;
        font: inherit;
        font-size: 14px;
        color: #fbd298;
        text-decoration: underline;
        cursor: pointer;
    }

    &__month-tools {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 24px;
    }

    &__month {
        display: flex;
        align-items: center;
        gap: 10px;
        font-family: "Candara", sans-serif;
        font-size: 15px;
        color: rgba(248, 248, 248, 0.75);

        input {
            padding: 6px 10px;
            border: 1px solid rgba(248, 248, 248, 0.15);
            border-radius: 5px;
            background: rgba(0, 0, 0, 0.45);
            color: #f8f8f8;
            color-scheme: dark;
            font-family: "Candara", sans-serif;
            font-size: 15px;
        }
    }

    &__total td {
        color: #fbd298;
        font-weight: 700;
    }

    &__empty {
        text-align: center !important;
        padding: 30px !important;
        color: rgba(248, 248, 248, 0.6);
    }

    &__actions {
        display: flex;
        gap: 6px;
        justify-content: flex-end;

        button {
            width: 34px;
            height: 34px;
            border: 1px solid rgba(248, 248, 248, 0.15);
            border-radius: 5px;
            background: rgba(248, 248, 248, 0.05);
            color: #00ffae;
            cursor: pointer;

            &:hover { background: rgba(248, 248, 248, 0.12); }
            &.danger { color: #ff8a8a; }
        }
    }

    &__form {
        display: flex;
        flex-direction: column;
        gap: 10px;
        width: min(520px, 80vw);
        font-family: "Candara", sans-serif;
        font-size: 15px;

        p { margin: 0; }

        input {
            padding: 9px 12px;
            border: 1px solid rgba(248, 248, 248, 0.15);
            border-radius: 5px;
            background: rgba(0, 0, 0, 0.45);
            color: #f8f8f8;
            font-family: "Candara", sans-serif;
            font-size: 15px;
            outline: none;
        }

        button {
            align-self: center;
            margin-top: 8px;
        }
    }
}

.donate-status {
    &--credited { color: #00ffae; }
    &--pending { color: #ffdc50; }
    &--unmatched { color: #ffb74d; }
    &--failed { color: #ff8a8a; }
    &--rejected { color: rgba(248, 248, 248, 0.5); }
}
</style>
