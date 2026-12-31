<template>
  <article>
    <div class="section-head">
      <label v-if="npcNames?.length" class="name-picker">
        <span>{{ selectedName }}</span
        ><ChevronDown :size="17" />
        <select
          aria-label="切换 NPC"
          :value="selectedName"
          @change="$emit('select', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="name in npcNames" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <h2 v-else>{{ basic.姓名 || '主角' }}</h2>
      <span v-if="'好感度' in basic" class="affinity"><Heart :size="14" />好感度 {{ basic.好感度 }}</span>
    </div>
    <p v-if="intro" class="intro">{{ intro }}</p>
    <nav aria-label="人物档案" class="profile-tabs">
      <button
        v-for="item in sections"
        :key="item"
        type="button"
        :aria-pressed="section === item"
        @click="section = item"
      >
        {{ item }}<small v-if="item === '私密状态'">{{ parts.length }}</small>
      </button>
    </nav>
    <template v-if="section === '私密状态'">
      <div
        v-if="selectedPart"
        class="part-strip"
        role="group"
        aria-label="选择部位"
        :style="{ '--parts': Math.min(parts.length, 9) }"
      >
        <button
          v-for="[part] in parts"
          :key="part"
          type="button"
          :aria-label="part"
          :aria-pressed="selectedPart[0] === part"
          :title="part"
          @click="partName = part"
        >
          <PartIcon :name="part" /><span>{{ part }}</span>
        </button>
      </div>
      <p v-else class="empty">这一层还没有私密状态记录。</p>
    </template>
    <dl v-if="fields.length" :class="{ 'part-details': section === '私密状态' }">
      <div v-for="[label, text] in fields" :key="label">
        <dt>{{ label }}</dt>
        <dd>{{ text }}</dd>
      </div>
    </dl>
    <p v-else-if="section !== '私密状态'" class="empty">这一层还没有{{ section }}记录。</p>
    <footer v-if="$slots.default && section === '资料'"><slot /></footer>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { ChevronDown, Heart } from '@lucide/vue';
import type { Schema } from '../../../schema';
import PartIcon from './PartIcon.vue';
import { sortPrivateStatusEntries } from '../../private-status';

const props = defineProps<{
  person: Schema['主角'] | Schema['NPC序列'][string];
  npcNames?: string[];
  selectedName?: string;
}>();
defineEmits<{ select: [name: string] }>();

const sections = ['资料', '外貌', '穿着', '私密状态'] as const;
const section = ref<(typeof sections)[number]>('资料');
const basic = computed(() => props.person.基础信息);
const intro = computed(() => {
  const { 性别, 年龄, 身份 } = basic.value;
  return [性别, 年龄 >= 0 ? 年龄 + ' 岁' : '', 身份].filter(Boolean).join(' · ');
});
const parts = computed(() =>
  sortPrivateStatusEntries(props.person.私密状态, basic.value.性别).filter(
    ([, detail]) => detail.外观描述.trim() || detail.当前状态.trim(),
  ),
);
const partName = ref('');
const selectedPart = computed(() => parts.value.find(([name]) => name === partName.value) ?? parts.value[0]);
const fields = computed(() => {
  const person = props.person;
  let entries: Record<string, string>;
  switch (section.value) {
    case '外貌':
      entries = person.外貌;
      break;
    case '穿着':
      entries = person.穿着;
      break;
    case '私密状态':
      entries = selectedPart.value?.[1] ?? {};
      break;
    default:
      entries =
        '启用' in person
          ? {
              目标: person.基础信息.目标,
              性格底色: person.性格.底色,
              性格主色: person.性格.主色调,
              编辑器关系:
                person.基础信息.与编辑器关系 === '按本会话现实编辑器设定进入' ? '' : person.基础信息.与编辑器关系,
              补充设定: person.补充设定,
            }
          : {
              关系定位: person.基础信息.关系定位,
              当前状态: person.当前状态,
              当前想法: person.当前想法,
              性格底色: person.性格.底色,
              性格主色: person.性格.主色调,
            };
  }
  return Object.entries(entries).filter(([key, value]) => value?.trim() && !(key === '罩杯' && value === '不适用'));
});
</script>

<style scoped>
.name-picker {
  display: flex;
  position: relative;
  gap: 7px;
  align-items: center;
  min-height: 38px;
}
.name-picker {
  font: 700 21px/1.3 var(--book);
  color: var(--text);
}
.name-picker svg {
  color: var(--accent);
}
.affinity {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  white-space: nowrap;
  color: var(--accent);
}
.intro {
  margin: 1px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.profile-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr minmax(max-content, 1.5fr);
  margin: 14px 0 10px;
  padding: 3px;
  gap: 2px;
  border-radius: 9px;
  background: var(--tint);
}
.profile-tabs button {
  min-height: 37px;
  font-size: 13px;
  color: var(--muted);
  border-radius: 6px;
  padding: 0 5px;
}
.profile-tabs button[aria-pressed='true'] {
  color: var(--accent);
  background: var(--field);
  font-weight: 650;
  box-shadow: 0 1px 3px #1c233518;
}
.profile-tabs small {
  font-size: 11px;
  margin-left: 4px;
}
.part-strip {
  display: grid;
  grid-template-columns: repeat(var(--parts), minmax(0, 1fr));
  max-width: calc(var(--parts) * 62px);
  margin: 0 calc(4px - var(--pad)) 6px;
}
.part-strip button {
  display: grid;
  place-items: center;
  align-content: center;
  gap: 4px;
  min-height: 58px;
  padding: 5px 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.25;
  border-radius: 7px;
  touch-action: manipulation;
}
.part-strip button[aria-pressed='true'] {
  color: var(--accent);
  font-weight: 700;
  background: var(--cinnabar-soft);
  box-shadow: inset 0 -2px currentColor;
}
.part-details div {
  display: block;
}
.part-details dt {
  color: var(--accent);
  font-weight: 600;
  margin-bottom: 4px;
}
.part-details dd {
  line-height: 1.76;
}
dl,
dd {
  margin: 0;
}
dl div {
  display: grid;
  grid-template-columns: 5em 1fr;
  align-items: baseline;
  gap: 8px;
  padding: 8px 0;
}
dl div + div {
  border-top: 1px solid color-mix(in srgb, var(--rule) 60%, transparent);
}
dt {
  font-size: 13px;
  color: var(--muted);
}
dd {
  white-space: pre-wrap;
  line-height: 1.7;
}
footer {
  display: flex;
  justify-content: flex-end;
  border-top: 1px solid var(--rule);
  margin-top: 6px;
  padding-top: 4px;
}
</style>
