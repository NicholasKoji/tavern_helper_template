<template>
  <section
    ref="modalElement"
    class="ai-modal-overlay workspace stack"
    role="dialog"
    aria-modal="true"
    aria-labelledby="ai-preview-title"
    tabindex="-1"
    @keydown.esc="$emit('close')"
  >
    <div class="heading">
      <h2 id="ai-preview-title">{{ aiPreview.title }}</h2>
      <button type="button" class="btn-icon" aria-label="关闭预览" @click="$emit('close')"><X :size="18" /></button>
    </div>
    <p v-if="isStale" class="modal-stale-alert warning" role="alert">设定已变更，请重新生成建议。</p>
    <p v-if="!hasValues" class="warning" role="alert">没有可采用的内容，可以重新生成。</p>
    <p v-if="aiPreview.summary">{{ aiPreview.summary }}</p>
    <div v-if="personPreview" class="person-preview">
      <div v-for="key in visibleKeys" :key="key" class="fact">
        <small>{{ labelFor(key) }}</small>
        <p>{{ aiPreview.values[key] }}</p>
      </div>
    </div>
    <details v-if="personPreview && hasValues">
      <summary>
        查看和编辑全部字段 <small>{{ Object.keys(aiPreview.values).length }} 项</small>
      </summary>
      <div class="values-grid pair">
        <label v-for="(_, key) in aiPreview.values" :key="key" class="form-item">
          {{ labelFor(String(key)) }}
          <textarea v-model="aiPreview.values[key]" rows="2" />
        </label>
      </div>
    </details>
    <div v-else class="values-grid stack">
      <label v-for="(val, key) in aiPreview.values" :key="key" class="form-item">
        {{ labelFor(String(key)) }}
        <span v-if="aiPreview.kind === 'private-status'">{{ val }}</span>
        <textarea v-else v-model="aiPreview.values[key]" :rows="aiPreview.target === 'opening.location' ? 1 : 3" />
      </label>
    </div>
    <details v-if="aiPreview.rationale || aiPreview.constraints?.length">
      <summary>生成依据</summary>
      <p>{{ aiPreview.rationale }}</p>
      <ul v-if="aiPreview.constraints?.length">
        <li v-for="(item, i) in aiPreview.constraints" :key="i">{{ item }}</li>
      </ul>
    </details>
    <p v-if="error" role="alert" class="warning">{{ error }}</p>
    <footer class="actions">
      <button type="button" :disabled="isAnyAiBusy" @click="$emit('regenerate')">
        <RefreshCw :size="15" />重新生成
      </button>
      <button type="button" @click="$emit('close')">取消</button>
      <button class="primary" type="button" :disabled="isAnyAiBusy || isStale || !hasValues" @click="$emit('apply')">
        <Check :size="16" />采用此建议
      </button>
    </footer>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { Check, RefreshCw, X } from '@lucide/vue';

const props = defineProps<{
  aiPreview: {
    title: string;
    values: Record<string, string>;
    target: string;
    kind?: string;
    summary: string;
    rationale: string;
    constraints: string[];
  };
  labelFor: (key: string) => string;
  error: string;
  isStale: boolean;
  isAnyAiBusy: boolean;
}>();

defineEmits<{
  (e: 'close'): void;
  (e: 'apply'): void;
  (e: 'regenerate'): void;
}>();

const modalElement = ref<HTMLElement | null>(null);

const hasValues = computed(() => props.aiPreview && Object.keys(props.aiPreview.values || {}).length > 0);
const personPreview = computed(
  () => props.aiPreview.target === 'protagonist' || /^character:\d+$/.test(props.aiPreview.target),
);
const visibleKeys = computed(() =>
  ['身份与位置', '身份', '追求', '关系定位', '性格主色', '当前状态'].filter(k => props.aiPreview.values[k]),
);

const trigger = document.activeElement as HTMLElement | null;
onMounted(() => {
  modalElement.value?.focus({ preventScroll: true });
  modalElement.value?.querySelector('h2')?.scrollIntoView({ block: 'nearest' });
});
onUnmounted(() => trigger?.focus());
</script>

<style scoped>
section {
  outline: none;
}
.person-preview {
  display: grid;
  gap: 10px;
}
.fact {
  display: grid;
  grid-template-columns: 5em minmax(0, 1fr);
  gap: 8px;
}
.fact small {
  color: var(--accent);
  font-weight: 600;
  align-self: start;
  padding-top: 2px;
}
.heading {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
}
h2 {
  color: var(--accent);
}
.actions button:first-child {
  margin-right: auto;
}
@media (max-width: 390px) {
  .actions .primary {
    width: 100%;
  }
}
</style>
