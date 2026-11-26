<!-- Іконка предмета з аркуша public/market-data/icons; без каталогу — плитка з першою літерою назви. -->
<script setup lang="ts">
import { computed } from 'vue';
import { useItemCatalog } from '@/composables/useItemCatalog';

const props = withDefaults(defineProps<{ id: number; size?: number }>(), { size: 32 })

const { itemName, itemIcon } = useItemCatalog()

const style = computed(() => {
    const icon = itemIcon(props.id)
    if (!icon) return null
    const scale = props.size / icon.tile[0]
    return {
        backgroundImage: `url(${icon.url})`,
        backgroundPosition: `${-icon.x * scale}px ${-icon.y * scale}px`,
        // аркуш завжди cols плиток завширшки, висота підлаштовується пропорційно
        backgroundSize: `${icon.cols * props.size}px auto`,
    }
})
</script>
<template>
    <span
        class="item-icon"
        :class="{ 'item-icon--empty': !style }"
        :style="[{ width: `${size}px`, height: `${size}px` }, style ?? {}]"
        aria-hidden="true"
    >{{ style ? '' : itemName(id).replace(/^Предмет #/, '#').charAt(0) }}</span>
</template>
<style scoped lang="scss">
.item-icon {
    display: inline-block;
    flex-shrink: 0;
    border-radius: 4px;
    background-repeat: no-repeat;
    image-rendering: auto;

    &--empty {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(251, 210, 152, 0.25);
        background: rgba(251, 210, 152, 0.08);
        color: #fbd298;
        font-size: 15px;
        line-height: 1;
    }
}
</style>
