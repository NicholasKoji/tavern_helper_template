<template>
  <div class="question-card">
    <div class="field-heading">
      <label class="field-title" :for="aiKey">{{ title }}</label>
      <button
        v-if="aiKey"
        type="button"
        class="ai-assist-btn"
        :disabled="isAnyAiBusy"
        :aria-busy="isAiBusy"
        @click="$emit('assist', aiKey)"
      >
        <Sparkles :size="15" />{{ isAiBusy ? '生成中…' : 'AI 建议' }}
      </button>
    </div>
    <textarea :id="aiKey" v-model="value" :placeholder="placeholder" rows="2" />
  </div>
</template>
<script setup lang="ts">
import { Sparkles } from '@lucide/vue';
defineProps<{ title: string; placeholder: string; aiKey: string; isAiBusy: boolean; isAnyAiBusy: boolean }>();
const value = defineModel<string>({ required: true });
defineEmits<{ assist: [key: string] }>();
</script>
