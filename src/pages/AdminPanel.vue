<script setup lang="ts">
import { useAsyncCallWrapper } from '@/composables/useAsyncCallWrapper';
import { ref, onMounted } from 'vue';
import { fetchPost } from '@/utils/fetchApi';
import Paginator from 'primevue/paginator';
import type { User } from '@/models/user';
import { useUserStore } from '@/stores/userStore';
import { format } from 'date-fns';
import AdminNav from '@/components/admin/AdminNav.vue';
import { useRoute, useRouter } from 'vue-router';
const { wrapAsyncCall } = useAsyncCallWrapper();

const users = ref<User[]>([]);
const userStore = useUserStore();

const page = ref(1);
const limit = ref(10);
const total = ref(0);
const ifSearch = ref(false);

const route = useRoute();
const router = useRouter();

const getUsers = async () => {
    const { data: usersData } = await wrapAsyncCall(() =>
        fetchPost('admin/getUsers', { page: page.value, limit: limit.value })
    );
    if (usersData) {
        total.value = usersData.total;
        users.value = usersData.users;
    }
};

const searchUsername = ref('');

const searchUsers = async () => {
    if (searchUsername.value === '') {
        return;
    }
    page.value = 1;
    ifSearch.value = true;
    const { data: usersData } = await wrapAsyncCall(() =>
        fetchPost('admin/searchUsers', {
            username: searchUsername.value,
            page: page.value,
            limit: limit.value
        })
    );
    if (usersData) {
        total.value = usersData.total;
        users.value = usersData.users;
    }
};

const banUser = async (userId: number) => {
    await wrapAsyncCall(async () => {
        await fetchPost('admin/setBan', { id_user: userId });
        getUsers();
    }, null, 'Користувача було заблоковано на форумі');
};
const unbanUser = async (userId: number) => {
    await wrapAsyncCall(async () => {
        await fetchPost('admin/setUnBan', { id_user: userId });
        getUsers();
    }, null, 'Користувача було розблоковано');
};
const fullBanUser = async (userId: number) => {
    await wrapAsyncCall(async () => {
        await fetchPost('admin/setFullBan', { id_user: userId });
        getUsers();
    }, null, 'Користувача було повністю заблоковано');
};

const reset = () => {
    if (searchUsername.value === '') {
        return;
    }
    searchUsername.value = '';
    getUsers();
};

const syncQueryWithPagination = () => {
    router.replace({
        query: {
            ...route.query,
            page: page.value,
            limit: limit.value,
        },
    });
};

const onPageChange = (event: { page: number, rows: number }) => {
    page.value = event.page + 1;
    limit.value = event.rows;
    if (ifSearch.value) {
        ifSearch.value = false;
    } else {
        getUsers();
    }
    syncQueryWithPagination();
};

onMounted(() => {
    // Встановлюємо значення з query при завантаженні
    if (route.query.page) page.value = +route.query.page;
    if (route.query.limit) limit.value = +route.query.limit;
    getUsers();
});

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

        <Paginator
            v-if="total > limit"
            :rows="limit"
            :totalRecords="total"
            :rowsPerPageOptions="[5, 10, 20, 30]"
            class="mt-4"
            @page="onPageChange"
        />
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
