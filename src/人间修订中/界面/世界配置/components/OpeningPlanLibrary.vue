<template>
  <section aria-labelledby="plans">
    <div class="field-heading">
      <h2 id="plans">方案库</h2>
      <button class="btn-icon" type="button" aria-label="返回编辑" @click="emit('close')"><X :size="18" /></button>
    </div>
    <p class="hint">保存在当前浏览器。换设备时可导出文件再导入。</p>
    <div class="row tools">
      <button type="button" class="btn-soft" @click="emit('save')"><Bookmark :size="16" />保存为新方案</button>
      <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="onFileChange" />
      <button type="button" @click="openFilePicker"><Upload :size="16" />导入</button>
    </div>
    <p v-if="!plans.length" class="hint">还没有方案。保存后可以在这里重新使用。</p>
    <article v-for="plan in plans" :key="plan.id">
      <div class="field-heading">
        <h3>{{ plan.名称 }} <small v-if="plan.id === currentPlanId">当前</small></h3>
        <time class="hint" :datetime="plan.updatedAt">{{ formatUpdatedAt(plan.updatedAt) }}</time>
      </div>
      <p>{{ plan.摘要 }}</p>
      <div class="row">
        <button type="button" class="btn-line" @click="emit('apply', plan)">套用</button>
        <button
          type="button"
          class="btn-icon"
          :aria-label="`导出方案 ${plan.名称}`"
          title="导出 JSON"
          @click="emit('export', plan)"
        >
          <Download :size="17" />
        </button>
        <button
          type="button"
          class="btn-icon danger"
          :aria-label="`删除方案 ${plan.名称}`"
          title="删除"
          @click="emit('delete', plan)"
        >
          <Trash2 :size="17" />
        </button>
      </div>
      <div v-if="plan.id === currentPlanId" class="row">
        <button class="text-action" type="button" @click="emit('update')">更新当前方案</button>
        <button type="button" @click="emit('saveAs')">另存副本</button>
      </div>
    </article>
  </section>
</template>
<script setup lang="ts">
import { ref } from 'vue';
import { X, Bookmark, Download, Trash2, Upload } from '@lucide/vue';
import type { OpeningPlan } from '../opening-plans';

defineProps<{
  plans: readonly OpeningPlan[];
  currentPlanId: string | null;
}>();

const emit = defineEmits<{
  (event: 'apply', plan: OpeningPlan): void;
  (event: 'save' | 'update' | 'saveAs' | 'close'): void;
  (event: 'export', plan: OpeningPlan): void;
  (event: 'delete', plan: OpeningPlan): void;
  (event: 'import', file: File): void;
}>();

const fileInput = ref<HTMLInputElement | null>(null);

function openFilePicker() {
  fileInput.value?.click();
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) emit('import', file);
}

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '时间未知';
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
</script>

<style scoped>
.tools {
  margin: 10px 0 16px;
}
article {
  border-top: 1px solid var(--rule);
  padding: 10px 0;
}
article p {
  font-size: 14px;
  color: var(--muted);
  margin-bottom: 10px;
}
small {
  color: var(--accent);
}
.danger {
  margin-left: auto;
}
</style>
