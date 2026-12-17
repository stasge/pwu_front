<!--
    Назва предмета, що веде на його сторінку в базі даних (db.valor.in.ua), у новій вкладці.
    Якщо предмета в базі немає — звичайна назва. Підказка екземпляра (ItemCopyTip) всередині:
    мишею клік іде за посиланням, дотик відкриває підказку з посиланням на базу внизу.
-->
<script setup lang="ts">
import { computed } from 'vue'
import { useItemCatalog } from '@/composables/useItemCatalog'

const props = defineProps<{ id: number }>()
const { dbUrl } = useItemCatalog()
const url = computed(() => dbUrl(props.id))
</script>
<template>
    <a v-if="url" :href="url" target="_blank" rel="noopener" class="db-name"><slot /></a>
    <slot v-else />
</template>
<style scoped lang="scss">
// підкреслення на самій назві (колір назви стоїть на ній, а не на посиланні): приглушене в кольорі
// назви; при наведенні назва плавно стає трохи прозорішою (як .m-link)
.db-name {
    color: inherit;
    text-decoration: none;
    cursor: pointer;
    transition: opacity 0.2s ease;

    > :deep(span) {
        text-decoration: underline;
        text-decoration-thickness: 1px;
        text-underline-offset: 3px;
        text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
    }

    :deep(.copy-tip__trigger) { cursor: pointer; }
    // пунктир підказки не потрібен: назва вже підкреслена
    :deep(.copy-tip__name) { text-decoration: none; }

    &:hover,
    &:focus-visible {
        opacity: 0.7;
    }
}
</style>
