<template>
  <nav class="step-wizard-nav" aria-label="开场设定">
    <button
      v-for="item in pages"
      :key="item.id"
      type="button"
      class="step-item"
      :aria-current="layer === item.id ? 'page' : undefined"
      :disabled="busy"
      @click="$emit('select', item.id)"
    >
      <component :is="item.icon" :size="17" aria-hidden="true" />{{ item.name }}
    </button>
  </nav>
</template>
<script setup lang="ts">
import { BookOpen, Earth, UsersRound, SlidersHorizontal } from '@lucide/vue';
defineProps<{ layer: string; busy: boolean }>();
const pages = [
  { id: 'world', name: '世界', icon: Earth },
  { id: 'characters', name: '人物', icon: UsersRound },
  { id: 'editor', name: '编辑器', icon: SlidersHorizontal },
  { id: 'opening', name: '开场', icon: BookOpen },
] as const;
defineEmits<{ select: [id: (typeof pages)[number]['id']] }>();
</script>
<style scoped>
nav {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  border-bottom: 1px solid var(--rule);
  padding: 0 var(--pad);
}
.step-item {
  position: relative;
  border-radius: 0;
  font-size: 15px;
  padding: 4px 0;
  min-height: 50px;
}
.step-item[aria-current] {
  color: var(--accent);
  font-weight: 700;
}
.step-item[aria-current]::after {
  content: '';
  position: absolute;
  bottom: -1px;
  inset-inline: 14%;
  height: 3px;
  background: currentColor;
  border-radius: 2px;
}
@media (max-width: 380px) {
  .step-item svg {
    display: none;
  }
  .step-item {
    min-height: 46px;
  }
}
</style>
