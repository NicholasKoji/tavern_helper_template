<template>
  <section class="settings" :class="{ live: inChat }" aria-label="现实设定">
    <template v-if="!draft">
      <header class="s-head">
        <h2>{{ inChat ? '现实编辑器' : '构建设定' }}</h2>
        <button v-if="inChat" class="s-icon" aria-label="刷新设定" :disabled="loading" @click="refresh">
          <RefreshCw :size="16" />
        </button>
        <button class="s-text" :disabled="loading || !!loadError" @click="start()">
          <Plus :size="17" />{{ inChat ? '构建设定' : '新增' }}
        </button>
      </header>
      <p v-if="loadError" class="s-error" role="alert">{{ loadError }}</p>
      <p v-else-if="loading && !groups.length" class="s-dim">正在读取聊天世界书…</p>
      <template v-else>
        <p v-if="!groups.length" class="s-dim">
          {{
            inChat
              ? '还没有设定。写下一句话，或讲一整段来龙去脉。'
              : '可以是一条常识，也可以是一座城的历史、风俗和秘密。'
          }}
        </p>
        <button v-for="group in groups" :key="group.id" class="s-item" @click="start(group)">
          <BookOpen :size="19" />
          <span
            ><strong>{{ group.名称 }}</strong
            ><span v-if="group.简介" class="s-intro">{{ group.简介 }}</span>
            <small>{{ group.启用 ? group.生效方式 : '已暂停' }} · {{ group.条目.length }} 项</small></span
          >
          <ChevronRight :size="17" />
        </button>
      </template>
      <div class="s-line">
        <small>{{ inChat ? '整段聊天共用，不随楼层回退' : '确认开场后写入聊天世界书' }}</small>
        <button :disabled="!!loadError || loading" @click="file?.click()" class="s-text">导入</button>
        <input
          ref="file"
          type="file"
          hidden
          accept=".json,application/json"
          aria-label="导入设定文件"
          @change="importGroup"
        />
      </div>
      <p v-if="error" role="alert" class="s-error">{{ error }}</p>
    </template>

    <template v-else>
      <header class="s-head">
        <button class="s-icon" :disabled="saving" aria-label="返回设定列表" @click="cancel">
          <ArrowLeft :size="19" />
        </button>
        <h2>{{ existing ? '编辑设定' : '构建设定' }}</h2>
        <button v-if="draft.条目.length" class="s-text" :disabled="locked" @click="exportGroup">
          <Download :size="15" />导出
        </button>
      </header>
      <div v-if="confirm" ref="confirmation" class="s-confirm" role="alert">
        <p>{{ confirm === 'discard' ? '放弃这次尚未保存的修改？' : '删除「' + draft.名称 + '」和它的全部条目？' }}</p>
        <div class="s-line">
          <button :disabled="saving" class="s-text" @click="confirm = ''">取消</button>
          <button class="s-danger" :disabled="saving" @click="confirm === 'discard' ? discard() : save(true)">
            {{ confirm === 'discard' ? '放弃修改' : '确认删除' }}
          </button>
        </div>
      </div>
      <fieldset :disabled="locked || !!confirm">
        <div class="s-switch" role="group" aria-label="生效方式">
          <button
            v-for="mode in modes"
            :key="mode"
            :aria-pressed="draft.生效方式 === mode"
            @click="draft.生效方式 = mode"
          >
            {{ mode }}
          </button>
        </div>
        <p class="s-dim">
          {{
            draft.生效方式 === '原本如此'
              ? '这里向来如此，角色按各自的经历认识它。'
              : inChat
                ? existing?.生效方式 === '从现在改变' && existing.启用
                  ? '生效起点为' + (existing.起点 || '第一幕') + '，此前经历保留。'
                  : '从这段聊天的最新进度起改变，过去的经历保留。'
                : '变化从第一幕开始，按编辑器的记忆设置处理。'
          }}
        </p>
        <template v-if="draft.条目.length || existing">
          <input class="s-title" v-model="draft.名称" maxlength="80" aria-label="设定名称" placeholder="设定名称" />
          <p v-if="draft.简介" class="s-dim">{{ draft.简介 }}</p>
          <details class="s-limits">
            <summary><Eye :size="16" />谁知道这些事？<ChevronDown :size="15" /></summary>
            <label
              >知情边界<textarea v-model="draft.知情边界" rows="3" placeholder="当地人知道什么？哪些事主角还没发现？" />
            </label>
            <label
              >开场可用的线索<textarea v-model="draft.开场线索" rows="2" placeholder="只写第一幕可以透露的事" />
            </label>
            <small>填了知情边界，开场只读上面的线索。两栏都空时，开场可用全部正文。</small>
            <label>列表简介<input v-model="draft.简介" maxlength="360" /></label>
          </details>
          <p v-if="!inChat" class="s-dim s-clue">
            {{
              draft.启用
                ? draft.开场线索.trim()
                  ? '开场只可用 · ' + draft.开场线索
                  : draft.知情边界.trim()
                    ? '开场暂不透露这组设定'
                    : '开场可用全部正文。想保留秘密，可展开上方选项。'
                : '已暂停，开场不会使用这组设定。'
            }}
          </p>
          <div class="s-line">
            <strong>设定内容 · {{ draft.条目.length }}</strong
            ><button class="s-text" @click="append('')"><Plus :size="16" />加一项</button>
          </div>
          <div v-for="row in draft.条目" :key="row.id" class="s-topic">
            <button
              class="s-topic-title"
              :aria-label="row.标题 || '未命名条目'"
              :aria-expanded="expanded === row.id"
              @click="expanded = expanded === row.id ? '' : row.id"
            >
              <span class="s-snippet"
                >{{ row.标题 || '未命名条目' }}
                <span v-if="row.内容 && expanded !== row.id" class="s-intro">{{ row.内容 }}</span></span
              >
              <ChevronDown :size="16" />
            </button>
            <div v-if="expanded === row.id" class="s-topic-body">
              <input v-model="row.标题" aria-label="条目标题" placeholder="条目标题" maxlength="80" />
              <textarea v-model="row.内容" rows="4" aria-label="条目正文" placeholder="写下具体的设定" />
              <button class="s-danger" @click="removeTopic(row.id)">移除这项</button>
            </div>
          </div>
          <p v-if="removed.length" class="s-error">待移除 · {{ removed.join('、') }}</p>
        </template>
        <div v-if="undo" class="s-line">
          <p class="s-dim">{{ reply }}</p>
          <button class="s-text" @click="revert">撤回整理</button>
        </div>
        <label class="s-compose"
          >{{ draft.条目.length ? '继续补充，或说说哪里要改' : '想让这个世界有什么不同？' }}
          <textarea
            ref="input"
            v-model="idea"
            :rows="draft.条目.length ? 3 : 5"
            maxlength="32000"
            :placeholder="
              draft.条目.length
                ? '直接说想法，AI 会保留没提到的部分。'
                : '例如，山里有座村庄。每隔四十年，才会有一位迷路的旅人误入……'
            "
          />
        </label>
        <div v-if="!thinking" class="s-buttons">
          <button class="s-text" :disabled="!idea.trim()" @click="append(idea)">保留原文</button>
          <button class="s-ai" :disabled="!idea.trim()" @click="organize"><Sparkles :size="16" />AI 整理</button>
        </div>
        <template v-if="draft.条目.length || existing">
          <div class="s-line s-enabled">
            <label><input v-model="draft.启用" type="checkbox" />启用这组设定</label>
            <button v-if="existing" class="s-danger" @click="askDelete">删除整组</button>
          </div>
          <small>{{
            inChat ? '保存后影响整段聊天，翻回旧楼不会恢复旧版。' : '先存入开局草稿，确认开场后才会生效。'
          }}</small>
        </template>
      </fieldset>
      <div v-if="thinking" class="s-line">
        <span role="status">正在整理…</span><button class="s-text" @click="stopThinking">停止</button>
      </div>
      <p role="alert" v-if="error" class="s-error">{{ error }}</p>
      <button class="s-save" v-if="!confirm && (draft.条目.length || existing)" :disabled="locked" @click="save(false)">
        <Check :size="17" />{{ saving ? '保存中…' : inChat ? '写入聊天世界书' : '保存到开局' }}
      </button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, nextTick, onMounted, onBeforeUnmount } from 'vue';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Sparkles,
} from '@lucide/vue';
import { blankSetting, copySetting, newId, organizeSetting, settingSchema, type Setting } from './settings';
import { loadSettings, saveSetting, type ChatSettings } from './setting-lore';
const props = defineProps<{ modelValue?: Setting[]; context?: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: Setting[]]; editing: [flag: boolean]; navigate: [] }>();
const modes = ['原本如此', '从现在改变'] as const;
const inChat = props.modelValue === undefined;
const view = shallowRef<ChatSettings>();
const groups = computed(() => props.modelValue ?? view.value?.groups ?? []);
const draft = ref<Setting>(),
  undo = ref<{ before: Setting; idea: string }>();
const existing = computed(() => groups.value.find(v => v.id === draft.value?.id));
const error = ref(''),
  loadError = ref(''),
  expanded = ref(''),
  reply = ref(''),
  idea = ref(''),
  confirm = ref(''),
  initial = ref('');
const file = ref<HTMLInputElement>(),
  input = ref<HTMLTextAreaElement>(),
  confirmation = ref<HTMLDivElement>();
const loading = ref(inChat),
  saving = ref(false),
  thinking = ref(false);
const locked = computed(() => thinking.value || saving.value);
const removed = computed(
  () => existing.value?.条目.filter(e => !draft.value?.条目.some(d => e.id === d.id)).map(e => e.标题) ?? [],
);
let controller: AbortController | undefined;
let channel: BroadcastChannel | undefined;
let sequence = 0;
function message(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
async function refresh() {
  if (!inChat || draft.value) return;
  const seq = ++sequence;
  loading.value = true;
  try {
    const next = await loadSettings();
    if (seq === sequence) {
      view.value = next;
      loadError.value = '';
    }
  } catch (e) {
    if (seq === sequence) loadError.value = '读取失败。' + message(e);
  } finally {
    if (seq === sequence) loading.value = false;
  }
}
onMounted(() => {
  if (!inChat) return;
  void refresh();
  try {
    channel = new BroadcastChannel('human-revision-settings');
    channel.onmessage = e => {
      if (e.data === view.value?.chat) void refresh();
    };
  } catch {
    /* 隔离的 iframe 可通过刷新按钮重新读取 */
  }
});
onBeforeUnmount(() => {
  controller?.abort();
  channel?.close();
});

function start(value?: Setting) {
  if (loading.value || loadError.value) return;
  draft.value = value ? copySetting(value) : blankSetting(inChat);
  initial.value = JSON.stringify(draft.value);
  expanded.value = value?.条目.length === 1 ? value.条目[0].id : '';
  error.value = '';
  emit('editing', true);
  emit('navigate');
}
function close() {
  controller?.abort();
  ++sequence;
  draft.value = undefined;
  error.value = idea.value = confirm.value = reply.value = '';
  undo.value = undefined;
  thinking.value = false;
  emit('editing', false);
  emit('navigate');
}
function askDelete() {
  confirm.value = 'delete';
  void nextTick(() => confirmation.value?.scrollIntoView({ block: 'nearest' }));
}
function stopThinking() {
  controller?.abort();
  controller = undefined;
  thinking.value = false;
}
function cancel() {
  stopThinking();
  if (idea.value.trim() || JSON.stringify(draft.value) !== initial.value) {
    confirm.value = 'discard';
    return;
  }
  discard();
}
function discard() {
  close();
  void refresh();
}
function append(content: string) {
  const g = draft.value!;
  const first = content
    .trim()
    .split(/\r?\n|[。！？]/)[0]
    .slice(0, 22);
  if (!g.名称.trim()) g.名称 = first || '新设定';
  const name = first || '补充';
  let 标题 = name,
    i = 2;
  while (g.条目.some(x => x.标题 === 标题)) 标题 = name + ' ' + i++;
  const row = { id: newId(), 标题, 内容: content };
  g.条目.push(row);
  expanded.value = row.id;
  if (content) idea.value = '';
  error.value = '';
  emit('navigate');
}
function removeTopic(id: string) {
  draft.value!.条目 = draft.value!.条目.filter(r => r.id !== id);
  expanded.value = '';
}
async function organize() {
  if (!draft.value || locked.value || !idea.value.trim()) return;
  const run = new AbortController();
  controller = run;
  thinking.value = true;
  const before = copySetting(draft.value);
  error.value = '';
  try {
    const others = groups.value
      .filter(g => g.启用 && g.id !== before.id)
      .map(g => ({ 名称: g.名称, 简介: g.简介 || g.条目.map(v => v.标题).join('、') }));
    const context = [
      view.value?.background,
      props.context,
      others.length ? '另有设定（只供参考）' + JSON.stringify(others) : '',
    ]
      .filter(Boolean)
      .join('\n');
    const result = await organizeSetting(before, idea.value, context, reply.value, run.signal);
    if (run.signal.aborted || controller !== run) return;
    undo.value = { before, idea: idea.value };
    draft.value = result.group;
    reply.value = result.reply || '已整理为草稿，可继续调整。';
    expanded.value = result.group.条目.length === 1 ? result.group.条目[0].id : '';
    idea.value = '';
    emit('navigate');
  } catch (e) {
    if (!run.signal.aborted) error.value = message(e);
  } finally {
    if (controller === run) {
      thinking.value = false;
      controller = undefined;
    }
  }
}
function revert() {
  if (!undo.value) return;
  draft.value = undo.value.before;
  idea.value = [undo.value.idea, idea.value].filter(Boolean).join('\n');
  reply.value = error.value = expanded.value = '';
  undo.value = undefined;
  emit('navigate');
}
function validated(): Setting {
  if (idea.value.trim()) {
    void nextTick(() => input.value?.focus());
    throw new Error('还有未处理的想法。请先点「保留原文」或「AI 整理」。');
  }
  const result = settingSchema.safeParse(draft.value);
  if (!result.success) throw new Error('请填好设定名称，每项都要有标题和正文，标题不能重复。');
  const group = result.data;
  if (groups.value.some(g => g.id !== group.id && g.名称 === group.名称)) throw new Error('已有同名设定，请换个名字。');
  return group;
}

async function save(remove: boolean) {
  if (!draft.value || locked.value) return;
  error.value = '';
  saving.value = true;
  try {
    const group = remove ? existing.value! : validated();
    if (inChat) {
      if (!view.value) throw new Error('请刷新后再保存。');
      if (!remove) {
        group.起点 =
          group.生效方式 === '原本如此'
            ? ''
            : existing.value?.生效方式 === group.生效方式 && existing.value.启用
              ? existing.value.起点
              : `第 ${getLastMessageId()} 楼之后`;
      }
      view.value = await saveSetting(view.value, group, remove);
      channel?.postMessage(view.value.chat);
      toastr.success(remove ? '设定已删除' : '已保存到当前聊天世界书');
    } else {
      const next = groups.value.filter(g => g.id !== group.id);
      if (!remove) next.splice(existing.value ? groups.value.indexOf(existing.value) : next.length, 0, group);
      emit('update:modelValue', next);
    }
    close();
  } catch (e) {
    error.value = message(e);
    confirm.value = '';
  } finally {
    saving.value = false;
  }
}

function exportGroup() {
  try {
    const group = validated();
    const output = URL.createObjectURL(
      new Blob([JSON.stringify({ 格式: '人间修订中·设定·1', 设定: { ...group, 起点: '' } }, null, 2)], {
        type: 'application/json',
      }),
    );
    const a = document.createElement('a');
    a.href = output;
    a.download = group.名称 + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(output), 10000);
  } catch (e) {
    error.value = message(e);
  }
}
async function importGroup(event: Event) {
  const field = event.target as HTMLInputElement;
  const source = field.files?.[0];
  field.value = '';
  if (!source) return;
  try {
    if (source.size > 4 * 1024 * 1024) throw new Error();
    const data = JSON.parse(await source.text());
    if (data.格式 !== '人间修订中·设定·1') throw new Error();
    const value = settingSchema.parse(data.设定);
    if (draft.value || loading.value) return;
    start();
    if (draft.value) draft.value = { ...value, id: newId(), 起点: '' };
  } catch {
    error.value = '请选择由构建设定导出的 JSON 文件。';
  }
}
</script>
<style scoped>
.settings {
  --wash: color-mix(in srgb, var(--accent) 9%, var(--page));
  overflow-wrap: anywhere;
  min-width: 0;
  color: var(--text);
  font-size: 14px;
  text-align: start;
}
.settings:not(.live) {
  border-bottom: 1px solid var(--rule);
  padding-bottom: 10px;
  margin-bottom: 20px;
}
.s-head,
.s-line,
.s-buttons,
.s-topic-title,
.s-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.settings h2 {
  flex: 1;
  margin: 0;
  font: 700 20px/1.35 var(--book);
}
.s-head {
  min-height: 46px;
  margin-bottom: 6px;
}
.settings button,
.settings summary {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 5px;
  color: var(--accent);
  min-height: 42px;
  padding: 0 5px;
  border: 0;
  background: none;
  border-radius: 7px;
  font-weight: 600;
  font-size: 14px;
  touch-action: manipulation;
  cursor: pointer;
}
.settings button:disabled {
  opacity: 0.5;
  cursor: default;
}
.settings .s-icon {
  width: 37px;
  color: var(--muted);
  padding: 0;
}
.settings .s-text {
  flex-shrink: 0;
}
.settings :is(button, summary):active:not(:disabled) {
  background: var(--wash);
}
.settings svg {
  flex-shrink: 0;
}
.settings small,
.settings .s-dim {
  font-size: 13px;
  color: var(--muted);
  line-height: 1.6;
  margin: 3px 0 6px;
}
.settings small {
  display: block;
  font-size: 12px;
}
.settings .s-item {
  width: 100%;
  gap: 11px;
  border-top: 1px solid var(--rule);
  padding: 13px 2px;
  border-radius: 0;
  text-align: left;
  font-weight: 400;
}
.s-item > span {
  flex: 1;
}
.s-item strong {
  display: block;
  color: var(--text);
  font-size: 16px;
}
.s-item small {
  margin: 3px 0 0;
}
.s-intro {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  color: var(--muted);
  font-size: 13px;
}
.s-snippet {
  min-width: 0;
  padding: 7px 0;
}
.s-snippet .s-intro {
  margin-top: 3px;
  font-weight: 400;
  -webkit-line-clamp: 1;
}
.settings fieldset {
  min-width: 0;
  border: none;
  padding: 0;
  margin: 0;
}
.s-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  background: var(--tint);
  border-radius: 9px;
  padding: 3px;
  margin: 6px 0 9px;
}
.settings .s-switch button[aria-pressed='false'] {
  color: var(--muted);
  font-weight: 400;
}
.settings .s-switch button[aria-pressed='true'] {
  background: var(--field);
  box-shadow: 0 1px 3px #1c233518;
}
.settings label {
  display: block;
  font-size: 14px;
  font-weight: 600;
  margin: 9px 0 5px;
}
.settings label.s-compose {
  margin: 18px 0 10px;
}
.settings :is(textarea, input:not([type])) {
  display: block;
  width: 100%;
  padding: 10px;
  border: 1px solid var(--rule);
  border-radius: 8px;
  background: var(--field);
  color: var(--text);
  font-family: inherit;
  font-size: 15px;
  font-weight: 400;
  line-height: 1.6;
  min-height: 43px;
  margin-top: 6px;
}
.settings textarea {
  resize: vertical;
  field-sizing: content;
}
.settings .s-compose textarea {
  min-height: 90px;
  max-height: 340px;
}
.settings .s-topic-body textarea {
  min-height: 105px;
  max-height: 420px;
}
.settings input.s-title {
  font-size: 17px;
  font-weight: 700;
  margin: 15px 0 5px;
}
.s-limits {
  border-bottom: 1px solid var(--rule);
  margin-bottom: 7px;
  padding: 4px 0;
}
.settings summary,
.settings .s-topic-title {
  justify-content: flex-start;
  width: 100%;
  padding: 4px 0;
}
.settings summary {
  font-size: 13px;
}
.settings summary::-webkit-details-marker {
  display: none;
}
.settings summary svg:last-child,
.s-topic-title svg {
  margin-left: auto;
}
.s-limits[open] summary svg:last-child,
.s-topic-title[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.s-topic {
  border-bottom: 1px solid var(--rule);
}
.settings .s-topic-title {
  color: var(--text);
  font-size: 15px;
  font-weight: 500;
  text-align: left;
}
.s-topic-body {
  padding: 0 0 6px;
}
.settings .s-danger,
.settings .s-error {
  color: var(--error);
  font-size: 13px;
}
.s-confirm {
  padding: 10px 12px 0;
  margin-bottom: 6px;
  background: var(--wash);
  border-radius: 8px;
}
.settings .s-save,
.settings .s-ai {
  background: var(--accent);
  color: var(--on-accent);
  min-height: 45px;
}
.settings .s-buttons .s-ai {
  flex: 1;
}
.settings .s-buttons .s-text {
  padding-inline: 10px;
}
.settings .s-save {
  width: 100%;
  margin: 8px 0;
}
.s-enabled {
  border-top: 1px solid var(--rule);
  margin-top: 15px;
  padding-top: 8px;
}
.settings .s-enabled label {
  display: flex;
  gap: 7px;
  align-items: center;
  margin: 0;
  font-weight: 400;
  min-height: 40px;
}
.s-enabled input {
  width: 17px;
  height: 17px;
  margin: 0;
}
</style>
