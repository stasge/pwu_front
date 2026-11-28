<script setup lang="ts">
import { DONATE_STATUS_LABELS, formatGold, type DonatePayment } from '@/models/donate';

defineProps<{ payments: DonatePayment[] }>()
defineEmits<{ refresh: [] }>()

const formatTime = (value: string | null) => {
    if (!value) return '—'
    const [date, time] = value.split(' ')
    const [y, m, d] = date.split('-')
    return `${d}.${m}.${y} ${time?.slice(0, 5) ?? ''}`
}
</script>
<template>
    <section class="donate-history">
        <div class="donate-history__header">
            <h2 class="donate-history__title">Мої платежі</h2>
            <button type="button" class="donate-history__refresh" title="Оновити" @click="$emit('refresh')">
                <i class="pi pi-refresh"></i>
            </button>
        </div>
        <div class="donate-history__table-wrap">
            <table class="donate-history__table">
                <thead>
                    <tr>
                        <th>Дата</th>
                        <th>Акаунт</th>
                        <th>Сума</th>
                        <th>Голда</th>
                        <th>Статус</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="payment in payments" :key="payment.id">
                        <td class="donate-history__muted">{{ formatTime(payment.time) }}</td>
                        <td>{{ payment.login ?? '—' }}</td>
                        <td>{{ payment.amount }} грн</td>
                        <td>
                            {{ formatGold(payment.gold) }}
                            <small v-if="payment.bonus_percent" class="donate-history__bonus">+{{ payment.bonus_percent }}%</small>
                        </td>
                        <td>
                            <span class="donate-status" :class="`donate-status--${payment.status}`">
                                {{ DONATE_STATUS_LABELS[payment.status] ?? payment.status }}
                            </span>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <p class="donate-history__note">
            «Голда» — уже з бонусом. Якщо сума не ділилася націло, остача додається до наступного платежу на той самий акаунт.
        </p>
    </section>
</template>
<style scoped lang="scss">
.donate-history {
    max-width: 1205px;
    margin: 0 auto clamp(40px, 6vw, 80px);
    color: #f8f8f8;

    &__header {
        display: flex;
        align-items: center;
        gap: 16px;
        margin-bottom: 20px;
    }

    &__title {
        margin: 0;
        font-weight: 400;
        font-size: clamp(24px, 2vw, 36px);
        letter-spacing: -0.07em;
        background: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    &__refresh {
        width: 34px;
        height: 34px;
        border: 1px solid rgba(248, 248, 248, 0.15);
        border-radius: 5px;
        background: rgba(248, 248, 248, 0.05);
        color: #fbd298;
        cursor: pointer;

        &:hover { background: rgba(248, 248, 248, 0.12); }
    }

    &__table-wrap {
        overflow-x: auto;
    }

    &__table {
        width: 100%;
        border-collapse: collapse;
        font-family: "Candara", sans-serif;
        font-size: 15px;

        th, td {
            padding: 10px 12px;
            border: 1px solid rgba(93, 119, 144, 0.15);
            background: rgba(23, 29, 43, 0.85);
            text-align: left;
            white-space: nowrap;
        }

        th {
            font-family: "VollkornSC", sans-serif;
            font-weight: 400;
            color: rgba(248, 248, 248, 0.7);
        }
    }

    &__muted {
        color: rgba(248, 248, 248, 0.6);
    }

    &__bonus {
        color: #00ffae;
    }

    &__note {
        margin: 12px 0 0;
        font-family: "Candara", sans-serif;
        font-size: 14px;
        color: rgba(248, 248, 248, 0.6);
    }
}

.donate-status {
    &--credited { color: #00ffae; }
    &--pending { color: #ffdc50; }
    &--review { color: #ffb74d; }
    &--rejected { color: #ff8a8a; }
}
</style>
