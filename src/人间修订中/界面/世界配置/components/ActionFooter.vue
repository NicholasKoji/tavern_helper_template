<template>
  <footer>
    <button
      v-if="next && layer !== 'world'"
      class="primary"
      type="button"
      :disabled="busy"
      @click="$emit('next', next.id)"
    >
      下一步 · {{ next.label }} <ArrowRight :size="17" />
    </button>
    <div class="row" :class="{ 'world-actions': layer === 'world' }">
      <button
        v-if="layer === 'characters' && hasNpcs"
        type="button"
        :disabled="busy"
        @click="$emit('complete')"
      >
        <Sparkles :size="15" />{{ completing ? '补全中…' : layer === 'characters' ? 'AI 补全人物空项' : 'AI 补全本页' }}
      </button>
      <button type="button" :disabled="busy" :title="planName" @click="$emit('save')">
        <Bookmark :size="15" />{{ planName ? '更新方案' : '保存方案' }}
      </button>
      <button
        v-if="next && layer === 'world'"
        type="button"
        :disabled="busy"
        class="text-action"
        @click="$emit('next', next.id)"
      >
        去人物 <ArrowRight :size="16" />
      </button>
    </div>
    <small v-if="planName">当前方案 · {{ planName }}</small>
  </footer>
</template>
<script setup lang="ts">
import { ArrowRight, Bookmark, Sparkles } from '@lucide/vue';
import { computed } from 'vue';
const targets = {
  world: { id: 'characters', label: '人物' },
  characters: { id: 'editor', label: '编辑器' },
  editor: { id: 'opening', label: '开场' },
  opening: null,
} as const;
const props = defineProps<{
  busy: boolean;
  completing: boolean;
  hasNpcs: boolean;
  layer: keyof typeof targets;
  planName: string;
}>();
const next = computed(() => targets[props.layer]);
defineEmits<{ next: [id: 'characters' | 'editor' | 'opening']; complete: []; save: [] }>();
</script>
<style scoped>
footer {
  text-align: center;
  margin-top: 10px;
}
.row {
  justify-content: center;
  gap: 4px 16px;
}
.world-actions {
  justify-content: space-between;
  border-top: 1px solid var(--rule);
  padding-top: 5px;
}
.row button {
  font-size: 13px;
  padding-inline: 3px;
}
.primary {
  width: 100%;
  margin: 10px 0 2px;
}
</style>
