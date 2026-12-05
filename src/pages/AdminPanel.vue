<script setup lang="ts">
import { useAsyncCallWrapper } from '@/composables/useAsyncCallWrapper';
import { computed, ref, onMounted, watch } from 'vue';
import { fetchPost } from '@/utils/fetchApi';
import Pagination from '@/components/base/Pagination.vue';
import type { User } from '@/models/user';
import { useUserStore } from '@/stores/userStore';
import { format } from 'date-fns';
import AdminNav from '@/components/admin/AdminNav.vue';
import { useRoute, useRouter } from 'vue-router';
const { wrapAsyncCall } = useAsyncCallWrapper();

const users = ref<User[]>([]);
const userStore = useUserStore();

const route = useRoute();
const router = useRouter();

const page = ref(Math.max(1, Number(route.query.page) || 1));
const limit = ref(Math.min(100, Math.max(5, Number(route.query.limit) || 20)));
const total = ref(0);
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / limit.value)));

const searchUsername = ref('');
// застосований пошук: сторінки гортають його результати, доки фільтр не скинуто
const activeSearch = ref('');

const load = async () => {
    const body = { page: page.value, limit: limit.value };
    const resp = await wrapAsyncCall(() => activeSearch.value
        ? fetchPost('admin/searchUsers', { ...body, username: activeSearch.value })
        : fetchPost('admin/getUsers', body));
    const usersData = resp?.data;
    if (usersData) {
        total.value = usersData.total;
        users.value = usersData.users;
    }
};

const showFirstPage = () => {
    if (page.value !== 1) page.value = 1; // watch(page) завантажить
    else load();
};

const searchUsers = () => {
    const term = searchUsername.value.trim();
    if (!term) return;
    activeSearch.value = term;
    showFirstPage();
};

const reset = () => {
    if (!searchUsername.value && !activeSearch.value) return;
    searchUsername.value = '';
    activeSearch.value = '';
    showFirstPage();
};

const banUser = async (userId: number) => {
    await wrapAsyncCall(async () => {
        await fetchPost('admin/setBan', { id_user: userId });
        load();
    }, null, 'Користувача було заблоковано на форумі');
};
const unbanUser = async (userId: number) => {
    await wrapAsyncCall(async () => {
        await fetchPost('admin/setUnBan', { id_user: userId });
        load();
    }, null, 'Користувача було розблоковано');
};
const fullBanUser = async (userId: number) => {
    await wrapAsyncCall(async () => {
        await fetchPost('admin/setFullBan', { id_user: userId });
        load();
    }, null, 'Користувача було повністю заблоковано');
};

watch(page, () => {
    router.replace({ query: { ...route.query, page: page.value } });
    load();
});

onMounted(load);

</script>
<template>
    <div class="admin-users">
        <AdminNav />

        <div class="admin-users__header">
            <h1 class="admin-users__title">Користувачі</h1>
            <form class="admin-users__search" @submit.prevent="searchUsers">
                <input v-model="searchUsername" type="text" placeholder="Пошук за ім'ям" aria-label="Пошук користувача">
                <button type="submit" class="admin-users__icon-btn" v-tooltip.top="'Пошук'" aria-label="Пошук"><i class="pi pi-search"></i></button>
                <button type="button" class="admin-users__icon-btn" v-tooltip.top="'Скинути фільтр'" aria-label="Скинути фільтр" @click="reset"><i class="pi pi-times"></i></button>
            </form>
        </div>

        <div class="admin-users__table-wrap">
            <table class="admin-users__table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>ID</th>
                        <th>Email</th>
                        <th>Ім'я</th>
                        <th>Роль</th>
                        <th>Дата реєстрації</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="(u, i) in users" :key="u.id">
                        <td class="admin-users__muted">{{ (page - 1) * limit + i + 1 }}</td>
                        <td>{{ u.id }}</td>
                        <td class="admin-users__email">{{ u.email }}</td>
                        <td>{{ u.username }}</td>
                        <td :class="{ 'admin-users__banned': [6, 7, 8].includes(u.role) }">{{ userStore.getRoleName(u.role) }}</td>
                        <td class="admin-users__nowrap admin-users__muted">{{ format(u.created_at, 'dd.MM.yyyy HH:mm') }}</td>
                        <td>
                            <div class="admin-users__actions">
                                <button v-if="[6, 7, 8].includes(u.role)" class="ok" v-tooltip.top="'Розблокувати користувача'"
                                    aria-label="Розблокувати" @click="unbanUser(u.id)"><i class="pi pi-unlock"></i></button>
                                <button v-if="u.role !== 6" class="warn" v-tooltip.top="'Заблокувати на форумі'"
                                    aria-label="Заблокувати на форумі" @click="banUser(u.id)"><i class="pi pi-ban"></i></button>
                                <button v-if="u.role !== 8" class="danger" v-tooltip.top="'Повне блокування'"
                                    aria-label="Повне блокування" @click="fullBanUser(u.id)"><i class="pi pi-times"></i></button>
                            </div>
                        </td>
                    </tr>
                    <tr v-if="!users.length">
                        <td colspan="7" class="admin-users__empty">Немає результатів пошуку.</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <Pagination v-model:page="page" :total-pages="totalPages" class="mt-5" />
    </div>
</template>

<style scoped lang="scss">
.admin-users {
    width: 95%;
    max-width: 1400px;
    color: #f8f8f8;

    &__header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 20px;
        margin-bottom: 20px;
    }

    &__title {
        margin: 0;
        font-size: clamp(26px, 3vw, 40px);
        font-weight: 400;
        letter-spacing: -0.05em;
    }

    &__search {
        display: flex;
        align-items: center;
        gap: 8px;

        input {
            width: 280px;
            max-width: 60vw;
            padding: 8px 12px;
            border: 1px solid rgba(248, 248, 248, 0.15);
            border-radius: 5px;
            background: rgba(0, 0, 0, 0.45);
            color: #f8f8f8;
            font-family: "Candara", sans-serif;
            font-size: 15px;

            &::placeholder { color: rgba(248, 248, 248, 0.45); }
            &:focus { outline: none; border-color: #fbd298; }
        }
    }

    &__icon-btn,
    &__actions button {
        width: 36px;
        height: 36px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(248, 248, 248, 0.15);
        border-radius: 5px;
        background: rgba(248, 248, 248, 0.05);
        color: #fbd298;
        cursor: pointer;
        transition: background 0.2s ease, border-color 0.2s ease;

        &:hover {
            background: rgba(251, 210, 152, 0.1);
            border-color: currentColor;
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
        font-size: 15px;

        th, td {
            padding: 10px 12px;
            border: 1px solid rgba(248, 248, 248, 0.18);
            background: rgba(0, 0, 0, 0.15);
            text-align: left;
            vertical-align: middle;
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

        tbody tr:hover td { background: rgba(251, 210, 152, 0.05); }
    }

    &__email {
        word-break: break-all;
    }

    &__nowrap {
        white-space: nowrap;
    }

    &__muted {
        color: rgba(248, 248, 248, 0.6);
    }

    &__banned {
        color: #ff8a8a;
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

            &.ok { color: #00ffae; }
            &.warn { color: #ffb74d; }
            &.danger { color: #ff8a8a; }
        }
    }
}
</style>
