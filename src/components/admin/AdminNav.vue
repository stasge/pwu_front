<script setup lang="ts">
// Навігація між сторінками адмінки. У .fantasy-btn декоративні краї (::before/::after) виступають
// на 12–15 px з кожного боку, тому відступ між кнопками більший за ці краї — інакше кнопки злипаються.
const LINKS = [
    { name: 'admin-panel', label: 'Користувачі' },
    { name: 'admin-donate', label: 'Донати' },
    { name: 'admin-polls', label: 'Опитування' },
    { name: 'admin-tournament', label: 'Турнір' },
]
</script>

<template>
    <nav class="admin-nav" aria-label="Розділи адмінки">
        <router-link
            v-for="l in LINKS"
            :key="l.name"
            :to="{ name: l.name }"
            class="fantasy-btn small thin admin-nav__link"
            exact-active-class="is-active"
        >
            <span>{{ l.label }}</span>
        </router-link>
    </nav>
</template>

<style scoped lang="scss">
.admin-nav {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 14px 44px;
    padding: 0 16px;
    // хедер вищий за старий і його нижній край накриває верх кнопок
    margin: 32px 0 36px;

    &__link {
        min-width: 150px;
        padding-left: 14px;
        padding-right: 14px;
        text-decoration: none;
        opacity: 0.75;
        transition: opacity 0.2s ease;

        &:hover { opacity: 1; }

        &.is-active {
            opacity: 1;
            pointer-events: none;
            filter: drop-shadow(0 0 6px rgba(251, 210, 152, 0.45));
        }
    }

    @media (max-width: 600px) {
        gap: 12px 34px;

        &__link { min-width: 0; }
    }
}
</style>
