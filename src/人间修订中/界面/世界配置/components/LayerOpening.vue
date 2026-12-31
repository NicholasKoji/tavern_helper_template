<template>
  <section aria-label="开场" class="opening" :aria-busy="busy">
    <div v-if="started" class="done">
      <Check :size="21" />
      <h2>第一幕已写入聊天</h2>
    </div>
    <div v-else-if="savePending" class="pending">
      <h2>{{ starting ? '正在保存第一幕…' : '开局保存尚未确认' }}</h2>
      <template v-if="!starting">
        <p class="hint">重试会保存当前聊天，检查第一幕和世界书，不会再次发送正文。</p>
        <button class="primary full" type="button" :disabled="busy" @click="$emit('confirmOpening')">
          <RefreshCw :size="16" />重试保存
        </button>
      </template>
    </div>

    <div v-else-if="scene && openingPreview && !openingPreviewStale" ref="result" class="preview" tabindex="-1">
      <div class="field-heading">
        <button type="button" :disabled="busy" class="text-action" @click="$emit('back')">
          <ChevronLeft :size="16" />{{ choices.length ? '重选一幕' : '返回设置' }}
        </button>
        <button type="button" :disabled="busy" @click="$emit('generate', 'write', scene)">
          <RefreshCw :size="15" />重写这一幕
        </button>
      </div>
      <h2>{{ scene.标题 }}</h2>
      <p class="scene-info">
        <span>{{ when(scene) }}</span> <span>{{ where(scene) }}</span>
      </p>
      <p v-if="who(scene)" class="scene-info">在场人物 · {{ who(scene) }}</p>
      <div class="preview-text">{{ openingPreview }}</div>
      <div class="revision">
        <input
          v-model="revisionNote"
          type="text"
          aria-label="修改意见"
          placeholder="想改哪里？"
          :disabled="busy"
          @keydown.enter.prevent="revise"
        />
        <button type="button" class="btn-line" :disabled="busy || !revisionNote.trim()" @click="revise()">
          按意见改写
        </button>
      </div>
      <button class="primary full" type="button" :disabled="busy" @click="$emit('confirmOpening')">
        <Check :size="18" />{{ starting ? '正在载入…' : '确认开局' }}
      </button>
    </div>

    <div v-else-if="choices.length" ref="result" class="choices" tabindex="-1">
      <div class="field-heading">
        <button type="button" :disabled="busy" class="text-action" @click="$emit('back')">
          <ChevronLeft :size="16" />返回设置
        </button>
        <button type="button" :disabled="busy" @click="generate('pick')"><RefreshCw :size="15" />换一批</button>
      </div>
      <h2>挑一幕，看看正文</h2>
      <button
        v-for="(item, index) in choices"
        :key="index"
        class="choice"
        type="button"
        :disabled="busy"
        @click="$emit('generate', 'write', item)"
      >
        <span class="choice-heading"
          ><strong>{{ item.标题 }}</strong
          ><ChevronRight :size="18"
        /></span>
        <span>{{ item.开局.初始情境 }}</span>
        <small>{{ when(item) }} · {{ item.开局.起始地点.三级地点 }}</small>
        <small v-if="item.开局.在场角色.length">在场配角 · {{ who(item, false) }}</small>
      </button>
    </div>

    <fieldset v-else :disabled="starting || openingGenerating">
      <p v-if="openingPreviewStale" class="warning">设定有变化，请按新设定生成开场。</p>
      <template v-if="!custom">
        <h2>故事从哪里开始？</h2>
        <button v-if="form.开局.初始情境.trim()" class="idea" type="button" @click="openCustom">
          <span>{{ form.开局.初始情境 }}</span
          ><Pencil :size="15" />
        </button>
        <button class="primary full direct" type="button" :disabled="busy" @click="generate('direct')">
          直接开场 <ArrowRight :size="18" />
        </button>
        <p class="hint note">AI 安排第一幕，写好后直接进入聊天。</p>
        <button class="route" type="button" :disabled="busy" aria-label="挑选开场" @click="generate('pick')">
          <Layers :size="21" /><span><strong>挑选开场</strong><small>先看三种情境，选一幕写成正文。</small></span
          ><ChevronRight :size="17" />
        </button>
        <button class="route" type="button" aria-label="自定义开场" @click="openCustom">
          <PenLine :size="21" /><span><strong>自定义开场</strong><small>写一句想法，先预览再开局。</small></span
          ><ChevronRight :size="17" />
        </button>
      </template>
      <template v-else>
        <button type="button" class="text-action" @click="custom = false">
          <ChevronLeft :size="16" />返回开场方式
        </button>
        <h2><label for="situation">你想从哪一幕开始？</label></h2>
        <textarea
          id="situation"
          ref="situation"
          v-model="form.开局.初始情境"
          maxlength="16000"
          rows="3"
          placeholder="比如，婚宴快散了，主角在电梯里撞见了本该坐在主桌的前任。"
        />
        <p class="hint">只写想到的部分就行，其他交给 AI。</p>
      </template>

      <button type="button" class="settings" :aria-expanded="expanded" @click="expanded = !expanded">
        <SlidersHorizontal :size="16" />详细设置 <small v-if="!expanded && !summary">时间、地点、在场人物</small>
        <ChevronDown :size="16" :class="{ up: expanded }" />
      </button>
      <p v-if="!expanded && summary" class="hint summary">{{ summary }}</p>
      <div v-show="expanded" class="details">
        <p class="hint">只填想指定的部分。三种开场方式都会沿用。</p>
        <div class="coordinates">
          <div>
            <div class="field-heading">
              <h3>日期与时间</h3>
              <button class="text-action" type="button" @click="today">今天</button>
            </div>
            <div class="date-grid">
              <label v-for="key in dateKeys" :key="key">
                <input
                  v-model.trim="form.故事起始日期[key]"
                  type="text"
                  inputmode="numeric"
                  :maxlength="key === '年' ? 4 : 2"
                  :placeholder="key === '年' ? '----' : '--'"
                  :aria-label="`开场日期${key}`"
                  :aria-invalid="invalid.startsWith('日期')"
                />
                <span>{{ key }}</span>
              </label>
            </div>
            <div class="time-grid">
              <label v-for="key in timeKeys" :key="key">
                <input
                  v-model.trim="form.开局.时间[key]"
                  inputmode="numeric"
                  type="text"
                  maxlength="2"
                  :placeholder="key === '时' ? '0–23' : '0–59'"
                  :aria-label="`开场时间${key}`"
                  :aria-invalid="!!invalid && !invalid.startsWith('日期')"
                />
                <span>{{ key }}</span>
              </label>
            </div>
            <p v-if="invalid" role="alert" class="error">{{ invalid }}</p>
          </div>
          <div>
            <div class="field-heading">
              <h3>地点</h3>
              <button
                class="ai-assist-btn location-ai-btn"
                type="button"
                :disabled="busy"
                @click="$emit('assist', 'opening.location')"
              >
                <Sparkles :size="15" />{{ aiBusyKey === 'opening.location' ? '生成中…' : 'AI 建议' }}
              </button>
            </div>
            <div class="location-grid">
              <label v-for="(key, index) in locationKeys" :key="key">
                <span>{{ locations[index].label }}</span>
                <input
                  v-model="form.开局.起始地点[key]"
                  type="text"
                  :aria-label="key"
                  :placeholder="locations[index].example"
                />
              </label>
            </div>
          </div>
        </div>
        <div v-if="namedCharacters.length" class="presence">
          <h3>在场人物 <small>不选则由 AI 安排</small></h3>
          <div class="row">
            <label v-for="person in namedCharacters" :key="person.index" class="check">
              <input
                v-model="form.开局.在场角色"
                type="checkbox"
                :value="person.index"
                @change="form.开局.不安排配角 = false"
              />{{ person.name }}
            </label>
            <label class="check">
              <input v-model="form.开局.不安排配角" type="checkbox" @change="form.开局.在场角色 = []" />{{ aloneLabel }}
            </label>
          </div>
        </div>
        <div class="actions">
          <button type="button" @click="clearDetails">清空详细设置</button>
          <button type="button" class="btn-soft" @click="expanded = false">收起</button>
        </div>
      </div>
      <button v-if="custom" class="primary full" type="button" :disabled="busy" @click="generate('custom')">
        生成预览 <ArrowRight :size="17" />
      </button>
    </fieldset>
  </section>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Pencil,
  PenLine,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
} from '@lucide/vue';
import type { OpeningFormSnapshot } from '../opening';
import { openingInputError, type OpeningScene, type OpeningAction } from '../opening-scenes';
const props = defineProps<{
  form: OpeningFormSnapshot;
  aiBusyKey: string;
  openingGenerating: boolean;
  openingPreview: string;
  openingPreviewStale: boolean;
  choices: OpeningScene[];
  scene?: OpeningScene;
  starting: boolean;
  started: boolean;
  savePending: boolean;
}>();
const emit = defineEmits<{
  assist: [key: string];
  generate: [action: OpeningAction, scene?: OpeningScene, note?: string];
  back: [];
  confirmOpening: [];
}>();
const dateKeys = ['年', '月', '日'] as const;
const timeKeys = ['时', '分'] as const;
const locationKeys = ['一级区域', '二级区域', '三级地点'] as const;
const locations = [
  { label: '区域', example: '临海市' },
  { label: '片区', example: '老港区' },
  { label: '场所', example: '蓝湾酒店' },
];
const expanded = ref(false);
const custom = ref(false);
const revisionNote = ref('');
const result = ref<HTMLElement>();
const situation = ref<HTMLTextAreaElement>();
const busy = computed(() => props.starting || props.openingGenerating || !!props.aiBusyKey);
const invalid = computed(() => openingInputError(props.form));
const aloneLabel = computed(() => (props.form.主角.启用 ? '仅主角出场' : '都不出场'));
const namedCharacters = computed(() =>
  props.form.重要角色.map((item, index) => ({ index, name: item.姓名.trim() })).filter(item => item.name),
);
const summary = computed(() => {
  const { 故事起始日期: date, 开局 } = props.form;
  const when = [
    ...dateKeys.map(key => date[key] && date[key] + key),
    ...timeKeys.map(key => 开局.时间[key] && 开局.时间[key] + key),
  ].join('');
  const who = 开局.不安排配角
    ? aloneLabel.value
    : 开局.在场角色
        .map(i => props.form.重要角色[i]?.姓名)
        .filter(Boolean)
        .join('、');
  return [when, ...Object.values(开局.起始地点), who].filter(Boolean).join(' · ');
});
function when(scene: OpeningScene) {
  const { 年, 月, 日 } = scene.故事起始日期;
  const { 时, 分 } = scene.开局.时间;
  return `${年}年${月}月${日}日 ${时.padStart(2, '0')}:${分.padStart(2, '0')}`;
}
function where(scene: OpeningScene) {
  return Object.values(scene.开局.起始地点).join(' / ');
}
function who(scene: OpeningScene, includeHero = true) {
  return [
    includeHero && props.form.主角.启用 ? '主角' : '',
    ...scene.开局.在场角色.map(i => props.form.重要角色[i]?.姓名),
  ]
    .filter(Boolean)
    .join('、');
}
function today() {
  const d = new Date();
  props.form.故事起始日期 = { 年: String(d.getFullYear()), 月: String(d.getMonth() + 1), 日: String(d.getDate()) };
}
function clearDetails() {
  props.form.故事起始日期 = { 年: '', 月: '', 日: '' };
  Object.assign(props.form.开局, {
    时间: { 时: '', 分: '' },
    起始地点: { 一级区域: '', 二级区域: '', 三级地点: '' },
    在场角色: [],
  });
  delete props.form.开局.不安排配角;
}
function openCustom() {
  custom.value = true;
  void nextTick(() => situation.value?.focus());
}
function generate(action: OpeningAction) {
  if (invalid.value) {
    expanded.value = true;
    void nextTick(() => document.querySelector<HTMLElement>('.coordinates [aria-invalid="true"]')?.focus());
    return;
  }
  emit('generate', action);
}
function revise(event?: KeyboardEvent) {
  if (!event?.isComposing && revisionNote.value.trim() && !busy.value && props.scene)
    emit('generate', 'write', props.scene, revisionNote.value.trim());
}
watch(
  () => props.openingPreview,
  () => {
    revisionNote.value = '';
  },
);
watch(
  [() => props.scene, () => props.choices, () => props.openingPreview],
  () => {
    if (!props.starting && !props.started && result.value) {
      result.value.focus({ preventScroll: true });
      result.value.scrollIntoView({ block: 'nearest' });
    }
  },
  { flush: 'post' },
);
</script>
<style scoped>
.opening {
  max-width: 680px;
  margin: 0 auto;
}
h2 {
  margin: 12px 0;
  font-size: 21px;
}
h3 small,
.settings small {
  font-weight: 400;
  font-size: 12px;
}
.full {
  width: 100%;
  margin-top: 12px;
  min-height: 48px;
}
.direct {
  margin-top: 6px;
}
.note {
  text-align: center;
  margin: 8px 0 16px;
}
.route,
.choice,
.settings,
.idea {
  display: flex;
  width: 100%;
  border-radius: 0;
  text-align: left;
  justify-content: flex-start;
  padding: 16px 2px;
  border-top: 1px solid var(--rule);
  color: var(--text);
  gap: 13px;
  line-height: 1.55;
  font-weight: 400;
}
.route > svg:first-child {
  color: var(--accent);
}
.route > svg:last-child,
.settings svg:last-child {
  color: var(--muted);
  margin-left: auto;
}
.route strong,
.choice strong {
  font-size: 17px;
}
.route small {
  display: block;
  margin-top: 2px;
}
.idea {
  padding: 10px 12px;
  justify-content: space-between;
  background: var(--tint);
  border: 0;
  border-radius: 6px;
  margin-bottom: 10px;
}
.idea span {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.settings {
  gap: 7px;
  font-weight: 600;
  padding: 13px 0;
  color: var(--muted);
}
.settings small {
  margin-left: auto;
}
.settings small + svg:last-child {
  margin-left: 0;
}
.up {
  transform: rotate(180deg);
}
.summary {
  margin: -4px 0 10px;
  color: var(--accent);
}
.details {
  padding-bottom: 8px;
}
.actions {
  border-top: 1px solid var(--rule);
  margin-top: 8px;
  padding-top: 8px;
  justify-content: space-between;
}
#situation {
  min-height: 98px;
  line-height: 1.75;
  padding: 10px 13px;
}
#situation + p {
  margin: 6px 0 16px;
}
.choices,
.preview {
  outline: 0;
}
.choice {
  flex-direction: column;
  align-items: stretch;
  gap: 5px;
  font-size: 15px;
  line-height: 1.75;
}
.choice-heading,
.done {
  display: flex;
  align-items: center;
  color: var(--accent);
  gap: 10px;
}
.choice-heading {
  justify-content: space-between;
}
.done {
  justify-content: center;
}
.choice small {
  line-height: 1.5;
}
.scene-info {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  color: var(--muted);
  font-size: 13px;
  margin-top: 4px;
}
.preview-text {
  margin: 14px 0 20px;
  padding-top: 14px;
  border-top: 1px solid var(--rule);
  white-space: pre-wrap;
  font-size: 17px;
  line-height: 1.95;
  font-family: var(--book);
}
.coordinates {
  display: grid;
  grid-template-columns: 1fr 1.18fr;
  gap: 20px;
  margin: 8px 0 14px;
}
.date-grid,
.time-grid,
.location-grid,
.revision {
  display: grid;
  grid-template-columns: 1.35fr 1fr 1fr;
  gap: 8px;
}
.time-grid,
.location-grid {
  grid-template-columns: 1fr 1fr;
}
.location-grid label:last-child {
  grid-column: 1/-1;
}
.time-grid,
.revision {
  margin-top: 8px;
}
.revision {
  grid-template-columns: 1fr auto;
}
label {
  position: relative;
}
.date-grid span,
.time-grid span,
.location-grid span {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 13px;
  color: var(--muted);
}
.date-grid input[type='text'],
.time-grid input[type='text'] {
  padding-inline: 4px 22px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.location-grid span {
  right: auto;
  left: 8px;
  font-size: 12px;
}
.location-grid input[type='text'] {
  padding-inline: 38px 5px;
}
.error {
  margin-top: 4px;
  font-size: 13px;
}
@media (max-width: 720px) {
  .coordinates {
    grid-template-columns: 1fr;
    gap: 5px;
  }
}
@media (max-width: 340px) {
  .route {
    gap: 9px;
  }
  .route small {
    font-size: 12px;
  }
  .settings {
    gap: 4px;
  }
}
</style>
