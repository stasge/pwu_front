<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import { RouterView } from 'vue-router'
import ConfirmPopup from 'primevue/confirmpopup';
import SupportChatIcon from './components/SupportChatIcon.vue';
import { isWinter } from './utils/winter';

// Поза сезоном код снігу не вантажиться; хто просить менше анімацій — без снігу
const SnowEffect = defineAsyncComponent(() => import('./components/SnowEffect.vue'));
const showSnow = isWinter && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<template>
     <SupportChatIcon />
    <SnowEffect v-if="showSnow" />
    <RouterView />
    <ConfirmPopup></ConfirmPopup>
</template>

<style scoped>
header {
  line-height: 1.5;
  max-height: 100vh;
}

.logo {
  display: block;
  margin: 0 auto 2rem;
}

nav {
  width: 100%;
  font-size: 75%; /* 12/16 */
  text-align: center;
  margin-top: 2rem;
}

nav a.router-link-exact-active {
  color: var(--color-text);
}

nav a.router-link-exact-active:hover {
  background-color: transparent;
}

nav a {
  display: inline-block;
  padding: 0 1rem;
  border-left: 1px solid var(--color-border);
}

nav a:first-of-type {
  border: 0;
}

@media (min-width: 1024px) {
  header {
    display: flex;
    place-items: center;
    padding-right: calc(var(--section-gap) / 2);
  }

  .logo {
    margin: 0 2rem 0 0;
  }

  header .wrapper {
    display: flex;
    place-items: flex-start;
    flex-wrap: wrap;
  }

  nav {
    text-align: left;
    margin-left: -1rem;
    font-size: 100%; /* 16/16 */

    padding: 1rem 0;
    margin-top: 1rem;
  }
}
</style>
