<template>
  <section aria-label="现实编辑器">
    <div class="section-head">
      <h2>
        生效规则 <small v-if="rows.length">{{ rows.length }}</small>
      </h2>
      <button class="edit" type="button" @click="$emit('edit')"><PenLine :size="15" />修改规则</button>
    </div>
    <div v-if="rows.length" class="rules">
      <details v-for="row in rows" :key="row.key" name="rule">
        <summary>
          <span>{{ row.scope }}</span>
          <strong>{{ row.name }}</strong>
          <ChevronDown :size="16" />
        </summary>
        <p>{{ row.content }}</p>
      </details>
    </div>
    <p v-else class="empty">还没有生效的规则。</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ChevronDown, PenLine } from '@lucide/vue';
import type { Schema } from '../../../schema';

const props = defineProps<{ rules: Schema['生效规则'] }>();
defineEmits<{ edit: [] }>();
const rows = computed(() => {
  function list(scope: string, rules: Record<string, string>) {
    return Object.entries(rules).map(([name, content]) => ({
      key: JSON.stringify([scope, name]),
      scope,
      name,
      content,
    }));
  }
  return [
    ...list('世界', props.rules.世界规则),
    ...Object.entries(props.rules.区域规则).flatMap(([area, rules]) => list('区域 · ' + area, rules)),
    ...Object.entries(props.rules.个人规则).flatMap(([name, rules]) => list('个人 · ' + name, rules)),
  ];
});
</script>

<style scoped>
.edit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 13px;
  color: var(--on-accent);
  background: var(--accent);
  border-radius: 7px;
  font-weight: 600;
  font-size: 13px;
}
.rules {
  margin-top: 10px;
}
details {
  border-top: 1px solid var(--rule);
}
summary {
  cursor: pointer;
  list-style: none;
  min-height: 46px;
  padding: 7px 0;
  display: flex;
  gap: 10px;
  align-items: center;
}
summary::-webkit-details-marker {
  display: none;
}
summary span {
  color: var(--accent);
  font-size: 12px;
  max-width: 50%;
  text-wrap: balance;
}
summary strong {
  flex: 1;
  font-weight: 600;
}
summary svg {
  color: var(--muted);
}
details[open] svg {
  transform: rotate(180deg);
}
p {
  margin: 0 0 12px;
  white-space: pre-wrap;
  line-height: 1.75;
}
</style>
