<template>
  <section class="editor" aria-label="修改规则" @input="clearError">
    <header>
      <button v-if="editing || preview" class="square" aria-label="返回" :disabled="locked" @click="back">
        <ArrowLeft :size="19" />
      </button>
      <h2>{{ editing ? '编辑规则' : preview ? '挑选草稿' : '修改规则' }}</h2>
      <button class="square" aria-label="关闭修改规则" :disabled="busy" @click="emit('close')"><X :size="19" /></button>
    </header>

    <nav v-if="!editing && !preview" aria-label="修改方式">
      <button v-for="tab in modes" :key="tab" :aria-pressed="mode === tab" :disabled="locked" @click="switchMode(tab)">
        {{ tab }}<small v-if="tab === '已有规则'">{{ records.length }}</small>
      </button>
    </nav>

    <div v-if="mode === '已有规则' && !editing" class="existing">
      <p v-if="!records.length">还没有生效的规则。</p>
      <button v-for="item in records" :key="item.scope + item.index" class="record" @click="openRecord(item)">
        <component :is="icons[item.scope]" :size="18" />
        <span
          ><small>{{ item.row.对象 || '世界' }}</small
          ><strong>{{ item.row.名称 }}</strong></span
        >
        <ChevronRight :size="17" />
      </button>
    </div>
    <template v-else>
      <fieldset :disabled="locked">
        <template v-if="!preview">
          <div class="caption">生效范围</div>
          <div class="options" role="group" aria-label="生效范围">
            <button
              v-for="key in scopes"
              :key="key"
              :aria-pressed="form.scope === key"
              @click="
                form.scope = key;
                clearError();
              "
            >
              <component :is="icons[key]" :size="16" />{{ key.slice(0, 2) }}
            </button>
          </div>
          <template v-if="form.scope !== '世界规则'">
            <input
              v-model="form.targets[form.scope]"
              class="scope-input"
              :aria-label="targetLabel"
              :placeholder="targetLabel"
            />
            <div class="suggestions">
              <button
                v-for="name in suggestions"
                :key="name"
                :aria-pressed="target === name"
                @click="
                  form.targets[form.scope] = name;
                  clearError();
                "
              >
                {{ name }}
              </button>
            </div>
          </template>
        </template>
        <template v-if="mode === 'AI 起草' && !preview">
          <label class="caption" for="idea">想改变什么？<small>可留空</small></label>
          <textarea id="idea" v-model="hint" rows="2" placeholder="例如，让老照片里的人能听见我说话。" />
          <div class="caption">生成条数</div>
          <div class="quantity">
            <div class="options">
              <button v-for="n in [1, 3, 5]" :key="n" :aria-pressed="count === n" @click="count = n">{{ n }} 条</button>
            </div>
            <div class="stepper">
              <button aria-label="减少一条" :disabled="count <= 1" @click="count--"><Minus :size="16" /></button>
              <output aria-label="生成条数">{{ count }}</output>
              <button aria-label="增加一条" :disabled="count >= maxCount" @click="count++"><Plus :size="16" /></button>
            </div>
          </div>
        </template>
        <template v-else>
          <div v-if="preview" class="summary">
            <span
              >{{ preview.request.scope
              }}<strong v-if="preview.request.target"> · {{ preview.request.target }}</strong></span
            >
            <button class="link" @click="generate(preview.request)">
              <RefreshCw :size="14" />{{ preview.rows.length === 1 ? '换一条' : '换一批' }}
            </button>
          </div>
          <div v-if="preview && rows.length > 1" class="summary">
            已选 {{ selected.length }} / {{ rows.length }} 条
            <button class="link" @click="toggleAll">{{ allChecked ? '全不选' : '全选' }}</button>
          </div>
          <div v-for="(row, i) of rows" :key="i" class="entry" :class="{ unselected: !row.checked }">
            <div class="line">
              <label v-if="preview" class="tick"
                ><input v-model="row.checked" type="checkbox" :aria-label="'选中第 ' + (i + 1) + ' 条'"
              /></label>
              <input v-model="row.名称" class="name-input" :aria-label="'规则名称 ' + (i + 1)" placeholder="规则名称" />
              <button
                v-if="!preview && !editing && rows.length > 1"
                class="square"
                :aria-label="'移除第 ' + (i + 1) + ' 条'"
                @click="
                  rows.splice(i, 1);
                  clearError();
                "
              >
                <X :size="17" />
              </button>
            </div>
            <textarea
              v-model="row.内容"
              rows="2"
              class="content-input"
              :aria-label="'规则内容 ' + (i + 1)"
              placeholder="写下生效后会发生什么"
            />
          </div>
          <button
            v-if="mode === '自己写'"
            class="link"
            @click="
              manual.push(blank());
              clearError();
            "
          >
            <Plus :size="16" />再加一条
          </button>
        </template>
      </fieldset>
      <p v-if="saveError || error" class="error" role="alert">{{ saveError || error }}</p>
      <div v-if="generating" class="actions">
        <span role="status">正在起草 {{ count }} 条规则…</span><button class="link" @click="stop">停止</button>
      </div>
      <template v-else-if="mode === 'AI 起草' && !preview">
        <button class="primary" @click="generate({ scope: form.scope, target, count, hint: hint.trim() })">
          <Sparkles :size="17" />生成 {{ count }} 条规则
        </button>
        <button
          v-if="batch"
          class="link centered"
          @click="
            previewing = true;
            clearError();
          "
        >
          查看上次草稿
        </button>
      </template>
      <template v-else-if="confirmDelete && editing">
        <p>删除「{{ editing.row.名称 }}」？</p>
        <div class="actions">
          <button class="link" :disabled="busy" @click="confirmDelete = false">取消</button
          ><button class="danger" :disabled="busy" @click="save(true)">确认删除</button>
        </div>
      </template>
      <div v-else class="actions">
        <button
          v-if="editing"
          class="danger"
          :disabled="busy"
          @click="
            confirmDelete = true;
            clearError();
          "
        >
          <Trash2 :size="16" />删除
        </button>
        <button class="primary" :disabled="busy || !selected.length" @click="save(false)">
          <Check :size="18" />{{
            busy
              ? '保存中…'
              : editing
                ? '保存修改'
                : preview
                  ? '保存选中 ' + selected.length + ' 条'
                  : '保存 ' + rows.length + ' 条规则'
          }}
        </button>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, onBeforeUnmount } from 'vue';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Globe,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from '@lucide/vue';
import type { Schema } from '../../../schema';
import { draftRules, maxCount, type Rule, type RuleBook, type Scope, type Request } from '../rule-drafts';

const props = defineProps<{ data: Schema; existing: RuleBook; busy: boolean; saveError: string }>();
const emit = defineEmits<{ close: []; clearError: []; confirm: [drafts: RuleBook]; navigate: [] }>();
const scopes = ['世界规则', '区域规则', '个人规则'] as const;
const icons = { 世界规则: Globe, 区域规则: MapPin, 个人规则: UserRound };
const modes = ['AI 起草', '自己写', '已有规则'] as const;
type Mode = (typeof modes)[number];
type Entry = Rule & { checked: boolean };
type Existing = { scope: Scope; index: number; row: RuleBook[Scope][number] };
const mode = ref<Mode>('AI 起草');
const error = ref('');
const generating = ref(false);
const locked = computed(() => props.busy || generating.value);
const hint = ref('');
const count = ref(1);
const batch = ref<{ request: Request; rows: Entry[] }>();
const previewing = ref(false);
const preview = computed(() => (previewing.value ? batch.value : undefined));
const blank = (): Entry => ({ 名称: '', 内容: '', checked: true });
const manual = ref([blank()]);
const records = computed(() =>
  scopes.flatMap(scope => props.existing[scope].map((row, index) => ({ scope, row, index }))),
);
const editing = ref<Existing>();
const revision = ref(blank());
const confirmDelete = ref(false);
const rows = computed(() => preview.value?.rows ?? (editing.value ? [revision.value] : manual.value));
const selected = computed(() => rows.value.filter(row => row.checked));
const allChecked = computed(() => selected.value.length === rows.value.length);

function choices(scope: Scope) {
  if (scope === '世界规则') return [];
  const place = props.data.当前场景.地点;
  const hero = props.data.主角;
  const names =
    scope === '区域规则'
      ? [place.三级地点, place.二级区域, place.一级区域]
      : [hero.启用 ? hero.基础信息.姓名 : '', ...Object.keys(props.data.NPC序列)];
  return [...new Set([...names, ...props.existing[scope].map(x => x.对象)].filter(name => name && name !== '待生成'))];
}

function newForm(scope: Scope = '世界规则', name = '') {
  const targets = { 世界规则: '', 区域规则: choices('区域规则')[0] ?? '', 个人规则: choices('个人规则')[0] ?? '' };
  if (name) targets[scope] = name;
  return { scope, targets };
}
// 各入口分开保留草稿，切换到已有规则时不改变待生成的对象。
const forms = ref({ 'AI 起草': newForm(), 自己写: newForm(), 已有规则: newForm() });
const form = computed(() => forms.value[mode.value]);
const target = computed(() => form.value.targets[form.value.scope].trim());
const targetLabel = computed(() => (form.value.scope === '区域规则' ? '输入区域名' : '输入人名或物品名'));
const suggestions = computed(() => choices(form.value.scope).slice(0, 6));

function clearError() {
  error.value = '';
  if (props.saveError) emit('clearError');
}
function toggleAll() {
  const checked = !allChecked.value;
  for (const row of rows.value) row.checked = checked;
  clearError();
}
function switchMode(tab: Mode) {
  mode.value = tab;
  clearError();
}
function openRecord(item: Existing) {
  forms.value.已有规则 = newForm(item.scope, item.row.对象);
  editing.value = item;
  revision.value = { ...item.row, checked: true };
  emit('navigate');
}
function back() {
  clearError();
  editing.value = undefined;
  confirmDelete.value = false;
  previewing.value = false;
  emit('navigate');
}

let controller: AbortController | undefined;
function stop() {
  controller?.abort();
}
onBeforeUnmount(stop);
function validTarget() {
  if (form.value.scope !== '世界规则' && !target.value) error.value = '请' + targetLabel.value + '。';
  else if (/[/~.]/.test(target.value)) error.value = '生效对象的名称不能含有 / ~ . 字符。';
  return !error.value;
}
async function generate(request: Request) {
  if (locked.value) return;
  clearError();
  if (!preview.value && !validTarget()) return;
  controller = new AbortController();
  const { signal } = controller;
  generating.value = true;
  try {
    const next = await draftRules(props.data, request, props.existing, preview.value?.rows ?? [], signal);
    if (signal.aborted) return;
    emit('navigate');
    batch.value = { request, rows: next.map(row => ({ ...row, checked: true })) };
    previewing.value = true;
  } catch (reason) {
    if (!signal.aborted) error.value = reason instanceof Error ? reason.message : '起草出错，请重试。';
  } finally {
    generating.value = false;
    controller = undefined;
  }
}

function save(remove: boolean) {
  if (locked.value) return;
  clearError();
  const copy: RuleBook = {
    世界规则: [...props.existing.世界规则],
    区域规则: [...props.existing.区域规则],
    个人规则: [...props.existing.个人规则],
  };
  if (editing.value) copy[editing.value.scope].splice(editing.value.index, 1);
  if (!remove) {
    if (!preview.value && !validTarget()) return;
    const scope = preview.value?.request.scope ?? form.value.scope;
    const 对象 = preview.value?.request.target ?? target.value;
    for (const row of selected.value) {
      const 名称 = row.名称.trim(),
        内容 = row.内容.trim();
      if (!名称 || !内容) {
        error.value = `请补全第 ${rows.value.indexOf(row) + 1} 条规则的名称和内容。`;
        return;
      }
      copy[scope].push({ 对象, 名称, 内容 });
    }
  }
  emit('confirm', copy);
}
</script>

<style scoped>
.editor {
  padding: 0 var(--pad) var(--pad);
  max-width: 620px;
  margin: auto;
}
header,
.summary,
.line,
.quantity,
.actions,
button,
.stepper,
.tick {
  display: flex;
  align-items: center;
}
header {
  min-height: 54px;
  margin-inline: -9px;
}
h2 {
  margin: 0 auto 0 9px;
  font: 700 19px/1.3 var(--book);
}
button {
  min-height: 40px;
  gap: 5px;
  justify-content: center;
  border-radius: 7px;
  touch-action: manipulation;
}
button:not(:disabled):active {
  background: var(--tint);
  color: var(--accent);
}
button:disabled {
  cursor: default;
}
.square {
  width: 40px;
  flex: none;
  color: var(--muted);
}
nav,
.options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
nav {
  border-bottom: 1px solid var(--rule);
  margin-inline: calc(-1 * var(--pad));
  padding-inline: 6px;
}
nav button {
  min-height: 43px;
  border-radius: 0;
  color: var(--muted);
  font-size: 13px;
  gap: 3px;
}
nav button[aria-pressed='true'] {
  color: var(--accent);
  font-weight: 700;
  box-shadow: inset 0 -2px var(--accent);
}
small {
  font: 400 12px/1.5 sans-serif;
  color: var(--muted);
}
fieldset {
  border: none;
  margin: 0;
  padding: 0 0 14px;
  min-inline-size: 0;
}
.caption {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 13px;
  font-weight: bold;
  margin: 14px 0 6px;
}
.options {
  gap: 5px;
}
.options button,
.stepper,
.suggestions button {
  background: var(--field);
  border: 1px solid var(--rule);
  border-radius: 7px;
}
.options button[aria-pressed='true'],
.suggestions button[aria-pressed='true'] {
  color: var(--accent);
  background: var(--cinnabar-soft);
  border-color: var(--accent);
  font-weight: 700;
}
input:not([type='checkbox']),
textarea {
  display: block;
  border-radius: 7px;
  border: 1px solid var(--rule);
  background: var(--field);
  padding: 9px 10px;
  width: 100%;
  font-size: 15px;
  line-height: 1.5;
}
textarea {
  resize: vertical;
  field-sizing: content;
  min-height: 70px;
}
::placeholder {
  color: var(--muted);
  opacity: 0.88;
}
.scope-input {
  margin: 8px 0 0;
}
.suggestions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 6px;
}
.suggestions button {
  min-height: 34px;
  font-size: 13px;
  padding: 2px 8px;
}
.quantity,
.actions,
.summary {
  justify-content: space-between;
  gap: 10px;
}
.quantity .options,
.primary {
  flex: 1;
}
.quantity button {
  font-size: 13px;
  gap: 0;
}
.stepper {
  font-variant-numeric: tabular-nums;
}
.stepper button {
  width: 37px;
  min-height: 38px;
}
.stepper output {
  text-align: center;
  min-width: 26px;
  font-weight: bold;
}
.link,
.danger {
  color: var(--accent);
  font-size: 14px;
}
.centered {
  margin: 6px auto 0;
}
.danger {
  color: var(--error);
  padding: 0 7px;
}
.primary {
  background: var(--accent);
  color: var(--on-accent);
  width: 100%;
  min-height: 46px;
  font-weight: 700;
  font-size: 15px;
  gap: 7px;
}
.summary {
  border-top: 1px solid var(--rule);
  color: var(--muted);
  font-size: 13px;
}
.summary .link {
  flex: none;
}
.entry {
  margin: 12px 0 0;
}
.line {
  margin-bottom: 6px;
}
.name-input {
  font-weight: 700;
}
.tick {
  justify-content: flex-start;
  min-width: 36px;
  min-height: 42px;
  cursor: pointer;
}
.tick input {
  width: 20px;
  height: 20px;
  margin: 0 5px;
}
.unselected :is(.name-input, .content-input) {
  color: var(--muted);
  background: var(--tint);
}
.record {
  width: 100%;
  justify-content: flex-start;
  text-align: left;
  border-radius: 0;
  border-bottom: 1px solid var(--rule);
  padding: 10px 3px;
  gap: 12px;
  color: var(--muted);
}
.record span {
  flex: 1;
}
.record strong {
  display: block;
  font-size: 15px;
  color: var(--text);
}
.record:last-child {
  border: none;
}
.error {
  color: var(--error);
  margin: 0 0 10px;
}
@media (max-width: 275px) {
  .quantity {
    flex-wrap: wrap;
  }
  .quantity .options {
    min-width: 118px;
  }
  .options button {
    gap: 2px;
  }
  nav button {
    font-size: 12px;
  }
}
</style>
