<script setup lang="ts">
import { computed, ref } from 'vue';
import { useToast } from 'vue-toastification';
import Modal from '@/components/base/modal.vue';
import DonateHistory from '@/components/donate/DonateHistory.vue';
import { fetchPost } from '@/utils/fetchApi';
import { DONATE_PURPOSE_PREFIX, DONATE_REQUISITES, type DonateInfo } from '@/models/donate';

// Поповнення одного ігрового акаунта: реквізити, призначення з його кодом VALOR-XXXXXX та історія платежів
const toast = useToast()
const showed = ref(false)
const loading = ref(false)
const error = ref(false)
const info = ref<DonateInfo | null>(null)
const gameId = ref<number | null>(null)
const login = ref('')

const account = computed(() => info.value?.accounts.find(a => a.game_id === gameId.value) ?? null)
const purpose = computed(() => account.value ? `${DONATE_PURPOSE_PREFIX} ${account.value.code}` : '')
const payments = computed(() => info.value?.payments.filter(p => p.game_id === gameId.value) ?? [])
const hasRemainder = computed(() => Number(account.value?.remainder ?? 0) > 0)
const uahPerGold = computed(() => (info.value?.uah_per_gold ?? '3').replace(/\.00$/, ''))

const load = async () => {
    loading.value = true
    error.value = false
    try {
        const resp = await fetchPost('user/donate', {})
        info.value = resp?.data ?? null
    } catch {
        error.value = true
    } finally {
        loading.value = false
    }
}

const showDia = (id: number, username: string) => {
    gameId.value = id
    login.value = username
    showed.value = true
    load()
}

const copy = (text: string) => {
    navigator.clipboard.writeText(text)
        .then(() => toast.success('Cкопійовано в буфер обміну!'))
        .catch(() => toast.error('Не вдалося скопіювати'))
}

defineExpose({ showDia })
</script>
<template>
    <Modal v-model:showed="showed">
        <template #header>
            <h2 class="modal__title">Поповнення · {{ login }}</h2>
        </template>
        <template #body>
            <div class="top-up">
                <p v-if="loading && !info" class="top-up__muted">Завантаження…</p>
                <p v-else-if="error" class="top-up__error">Не вдалося завантажити дані. Спробуйте трохи згодом.</p>
                <p v-else-if="info && !account" class="top-up__error">Для цього акаунта поповнення недоступне.</p>
                <template v-else-if="account">
                    <div class="top-up__requisites">
                        <div v-for="item in DONATE_REQUISITES" :key="item.label" class="top-up__row">
                            <span class="top-up__label">{{ item.label }}</span>
                            <span class="top-up__value">{{ item.value }}</span>
                            <button type="button" class="top-up__copy" title="Скопіювати" @click="copy(item.value)">
                                <img src="@/assets/images/copy-icon.svg" alt="Copy">
                            </button>
                        </div>
                        <div class="top-up__row top-up__row--purpose">
                            <span class="top-up__label">Призначення платежу</span>
                            <span class="top-up__value top-up__value--accent">{{ purpose }}</span>
                            <button type="button" class="top-up__copy" title="Скопіювати" @click="copy(purpose)">
                                <img src="@/assets/images/copy-icon.svg" alt="Copy">
                            </button>
                        </div>
                    </div>

                    <div class="top-up__notes">
                        <p>
                            Код <b>{{ account.code }}</b> обов’язково має бути в призначенні платежу: за ним голда надійде саме на акаунт {{ account.login }}.
                            Курс: {{ uahPerGold }} грн = 1 золота монета, у бонусні періоди — з бонусом.
                        </p>
                        <p v-if="info?.enabled">Голда зараховується автоматично, щойно платіж надійде на рахунок (зазвичай за кілька хвилин).</p>
                        <p v-else>Автоматичне зарахування тимчасово вимкнене: платіж з кодом буде зараховано, щойно його ввімкнуть.</p>
                        <p v-if="hasRemainder">Залишок {{ account.remainder }} грн з попередніх платежів додасться до наступного.</p>
                        <p class="top-up__muted">
                            Якщо голда не надійшла протягом доби, напишіть у підтримку на сайті або в discord — Oleksandr (volvan_007), додавши квитанцію.
                        </p>
                    </div>

                    <div class="top-up__history">
                        <div class="top-up__history-header">
                            <h3>Платежі на цей акаунт</h3>
                            <button type="button" class="top-up__refresh" title="Оновити" @click="load"><i class="pi pi-refresh"></i></button>
                        </div>
                        <DonateHistory v-if="payments.length" :payments="payments" />
                        <p v-else class="top-up__muted">Платежів ще не було.</p>
                    </div>
                </template>
            </div>
        </template>
    </Modal>
</template>
<style scoped lang="scss">
.top-up {
    width: min(680px, 84vw);
    max-height: 68vh;
    overflow-y: auto;
    color: #f8f8f8;
    font-family: "Candara", sans-serif;
    font-size: 15px;

    p { margin: 0; }

    &__requisites {
        display: flex;
        flex-direction: column;
        border: 1px solid rgba(93, 119, 144, 0.25);
        border-radius: 5px;
        overflow: hidden;
    }

    &__row {
        display: grid;
        grid-template-columns: 190px 1fr 32px;
        align-items: center;
        gap: 10px;
        padding: 9px 12px;
        background: rgba(0, 0, 0, 0.35);

        &:nth-child(even) { background: rgba(0, 0, 0, 0.15); }

        &--purpose { background: rgba(251, 210, 152, 0.08) !important; }

        @media (max-width: 600px) {
            grid-template-columns: 1fr 32px;

            .top-up__label { grid-column: 1 / -1; }
        }
    }

    &__label {
        color: rgba(248, 248, 248, 0.6);
        font-size: 14px;
    }

    &__value {
        word-break: break-all;
        letter-spacing: 0.01em;

        &--accent { color: #fbd298; }
    }

    &__copy {
        width: 32px;
        height: 32px;
        border: none;
        background: none;
        cursor: pointer;

        img { width: 18px; height: 18px; }
        &:hover { opacity: 0.7; }
    }

    &__notes {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin: 16px 0 20px;
        line-height: 150%;

        b {
            color: #fbd298;
            font-weight: 400;
            letter-spacing: 0.04em;
        }
    }

    &__history-header {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 10px;

        h3 {
            margin: 0;
            font-family: "VollkornSC", sans-serif;
            font-weight: 400;
            font-size: 18px;
        }
    }

    &__refresh {
        width: 30px;
        height: 30px;
        border: 1px solid rgba(248, 248, 248, 0.15);
        border-radius: 5px;
        background: rgba(248, 248, 248, 0.05);
        color: #fbd298;
        cursor: pointer;
    }

    &__muted { color: rgba(248, 248, 248, 0.6); }
    &__error { color: #ff8a8a; }
}
</style>
