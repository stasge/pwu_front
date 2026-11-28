<script setup lang="ts">
import { DONATE_STATUS_LABELS, formatGold, type DonatePayment } from '@/models/donate';

defineProps<{ payments: DonatePayment[] }>()

const formatTime = (value: string | null) => {
    if (!value) return '—'
    const [date, time] = value.split(' ')
    const [y, m, d] = date.split('-')
    return `${d}.${m}.${y} ${time?.slice(0, 5) ?? ''}`
}
</script>
<template>
    <div class="donate-history">
        <table class="donate-history__table">
            <thead>
                <tr>
                    <th>Дата</th>
                    <th>Сума</th>
                    <th>Голда</th>
                    <th>Статус</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="payment in payments" :key="payment.id">
                    <td class="donate-history__muted">{{ formatTime(payment.time) }}</td>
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
        <p class="donate-history__note">
            «Голда» — уже з бонусом. Якщо сума не ділилася націло, остача додається до наступного платежу на цей акаунт.
        </p>
    </div>
</template>
<style scoped lang="scss">
.donate-history {
    overflow-x: auto;

    &__table {
        width: 100%;
        border-collapse: collapse;
        font-family: "Candara", sans-serif;
        font-size: 14px;

        th, td {
            padding: 8px 10px;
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

    &__muted { color: rgba(248, 248, 248, 0.6); }
    &__bonus { color: #00ffae; }

    &__note {
        margin: 8px 0 0;
        font-family: "Candara", sans-serif;
        font-size: 13px;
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
