<template>
  <section aria-label="世界设定" class="world">
    <div v-if="entries.length || turns.length" class="field-heading" ref="top">
      <button
        type="button"
        class="notebook"
        :aria-expanded="bookOpen"
        :disabled="busy || !!editing"
        @click="toggleBook"
      >
        <BookOpen :size="17" />世界草稿 · {{ entries.length }} <ChevronDown :size="15" :class="{ up: bookOpen }" />
      </button>
      <button v-if="turns.length" type="button" :disabled="busy || !!editing" @click="undo">
        <Undo2 :size="15" />撤回上轮
      </button>
    </div>

    <div v-if="bookOpen" class="book">
      <p class="hint">这些设定会用于人物和开场。对话与备选方向不会写入故事。</p>
      <article v-for="(entry, i) in entries" :key="i">
        <template v-if="editing?.index === i">
          <label class="form-item">标题<input v-model="editing.标题" type="text" maxlength="80" /></label>
          <label class="form-item">设定<textarea v-model="editing.内容" rows="3" maxlength="16000" /></label>
          <p v-if="editError" class="error" role="alert">{{ editError }}</p>
          <div class="actions">
            <button type="button" class="danger" @click="finishEdit(true)">移除</button>
            <button type="button" @click="editing = null">取消</button>
            <button type="button" class="btn-soft" @click="finishEdit(false)">改好</button>
          </div>
        </template>
        <template v-else>
          <div class="field-heading">
            <h3>{{ entry.标题 }}</h3>
            <button
              type="button"
              class="btn-icon"
              :disabled="!!editing"
              :aria-label="'编辑' + entry.标题"
              @click="editing = { index: i, ...entry }"
            >
              <Pencil :size="16" />
            </button>
          </div>
          <p>{{ entry.内容 }}</p>
        </template>
      </article>
      <button v-if="!editing" class="btn-line send" type="button" @click="bookOpen = false">
        继续聊 <ArrowDown :size="16" />
      </button>
    </div>

    <template v-else>
      <details v-if="previous.length" :key="turns.length">
        <summary>
          <MessagesSquare :size="16" />之前的对话 <small>{{ previous.length }} 轮</small>
        </summary>
        <article v-for="(item, i) in previous" :key="i" class="past">
          <p class="player">{{ item.玩家 }}</p>
          <p>{{ item.回应 }}</p>
          <p v-if="item.追问">{{ item.追问 }}</p>
        </article>
      </details>

      <div v-if="latest" class="current" aria-live="polite">
        <p class="player">{{ latest.message }}</p>
        <div v-if="latest.reply" class="answer">
          <Sparkles :size="17" aria-hidden="true" />
          <p>{{ latest.reply.回应 }}</p>
        </div>
        <div v-if="latest.changes.length" class="changes">
          <article v-for="(item, i) in latest.changes" :key="i">
            <h3>
              {{ item.标题 }} <small>{{ item.操作 === '删除' ? '已移除' : item.操作 }}</small>
            </h3>
            <p v-if="item.内容">{{ item.内容 }}</p>
          </article>
        </div>
        <div v-if="latest.reply" class="follow">
          <h3 v-if="latest.reply.追问">{{ latest.reply.追问 }}</h3>
          <button
            v-for="(option, i) in latest.reply.方向"
            :key="i"
            type="button"
            class="direction"
            :disabled="busy"
            @click="send(option)"
          >
            {{ option }}<ArrowUpRight :size="16" />
          </button>
        </div>
      </div>
      <div v-else-if="entries.length" class="resume">
        <h3>{{ entries[0].标题 }}</h3>
        <p>{{ entries[0].内容 }}</p>
      </div>
      <div v-else class="intro">
        <h2>你先想到了什么？</h2>
        <p class="hint">从一个人、一座城，或一段往事聊起。</p>
      </div>

      <div class="composer">
        <label v-if="latest || entries.length" for="world-idea" class="field-title">接着聊，或换个话题</label>
        <textarea
          id="world-idea"
          ref="input"
          v-model="idea"
          :disabled="busy"
          :rows="latest || entries.length ? 2 : 3"
          maxlength="16000"
          aria-label="你的世界灵感"
          :placeholder="latest || entries.length ? '说说你的想法，想改哪里也行。' : samples[sample]"
          @keydown.ctrl.enter.prevent="send()"
        />
        <div class="field-heading">
          <button v-if="idea.trim()" type="button" :disabled="busy" @click="recordIdea">
            <PenLine :size="15" />直接记入草稿
          </button>
          <button v-else-if="!latest && !entries.length" type="button" :disabled="busy" @click="trySample">
            <Dices :size="16" />试试这句
          </button>
          <span v-else class="hint">不必按顺序回答</span>
          <button
            v-if="!idea.trim() && !latest && !entries.length"
            type="button"
            :disabled="busy"
            @click="sample = (sample + 1) % samples.length"
          >
            <RefreshCw :size="14" />换一句
          </button>
        </div>
        <p v-if="error" class="warning" role="alert">{{ error }}</p>
        <button class="primary send" type="button" :disabled="busy" :aria-busy="waiting" @click="send()">
          <Sparkles :size="17" />{{
            waiting ? '正在构思…' : idea.trim() ? '发给 AI' : latest || entries.length ? '让 AI 接着想' : '让 AI 先想'
          }}<ArrowRight :size="16" />
        </button>
        <p v-if="waiting" class="hint note" role="status">AI 正在整理这轮想法，原有设定会保留。</p>
        <p v-else-if="idea.trim()" class="hint note">发送或记入草稿后，想法才会用于开场。</p>
        <p v-else-if="!latest && !entries.length" class="hint note">留空也能开始。AI 每次只问一个问题。</p>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Dices,
  MessagesSquare,
  Pencil,
  PenLine,
  RefreshCw,
  Sparkles,
  Undo2,
} from '@lucide/vue';
import type { reviseWorld, WorldEntry, WorldExchange, WorldReply } from '../world-building';

const props = defineProps<{
  busy: boolean;
  ask: (message: string, recent: WorldExchange[]) => Promise<ReturnType<typeof reviseWorld>>;
}>();
const entries = defineModel<WorldEntry[]>({ required: true });
const emit = defineEmits<{ draft: [text: string] }>();
const samples = [
  '她大学毕业后，回到海边小城接手了母亲的照相馆。',
  '两国停战十年，边城又成了商路上最热闹的地方。',
  '王都的魔法学院今年第一次招收平民学生。',
  '火星上第一批在当地出生的孩子，快到上大学的年纪了。',
];
const sample = ref(0);
const idea = ref('');
const error = ref('');
const waiting = ref(false);
const top = ref<HTMLElement>();
const input = ref<HTMLTextAreaElement>();
const bookOpen = ref(false);
const editing = ref<(WorldEntry & { index: number }) | null>(null);
const editError = computed(() => {
  const value = editing.value;
  if (!value) return '';
  if (!value.标题.trim() || !value.内容.trim()) return '请填好标题和设定，或移除这一条。';
  return entries.value.some((e, i) => i !== value.index && e.标题 === value.标题.trim())
    ? '这个标题已用过，请换个标题。'
    : '';
});

type Turn = {
  message: string;
  reply?: WorldReply;
  changes: WorldReply['改动'];
  before: WorldEntry[];
  input: string;
};
// 对话和撤回记录仅在本次编辑期间保留。世界条目按轮替换，先前版本不会被后续编辑改写。
const turns = shallowRef<Turn[]>([]);
const latest = computed(() => turns.value.at(-1));
const previous = computed(() => turns.value.slice(0, -1).flatMap(exchange));
function exchange(turn: Turn): WorldExchange[] {
  if (!turn.reply) return [];
  const { 回应, 追问, 方向 } = turn.reply;
  return [{ 玩家: turn.message, 回应, 追问, 方向 }];
}
watch([idea, editing], () => emit('draft', editing.value ? '编辑中' : idea.value));
function revealTop() {
  void nextTick(() => top.value?.scrollIntoView({ block: 'nearest' }));
}
function trySample() {
  idea.value = samples[sample.value];
  input.value?.focus();
}
function toggleBook() {
  if (editing.value) return;
  bookOpen.value = !bookOpen.value;
}
function commit(turn: Omit<Turn, 'before'>, next: WorldEntry[]) {
  turns.value = [...turns.value, { ...turn, before: entries.value }];
  if (turn.changes.length) entries.value = next;
  error.value = '';
  bookOpen.value = false;
  revealTop();
}
function undo() {
  const turn = latest.value;
  if (!turn || props.busy) return;
  if (turn.changes.length) entries.value = turn.before;
  turns.value = turns.value.slice(0, -1);
  if (!idea.value.trim()) idea.value = turn.input;
  error.value = '';
  bookOpen.value = false;
  revealTop();
}
function finishEdit(remove: boolean) {
  const item = editing.value;
  if (!item || (!remove && editError.value)) return;
  const next = entries.value.slice();
  const entry = { 标题: remove ? next[item.index].标题 : item.标题.trim(), 内容: remove ? '' : item.内容.trim() };
  if (remove) next.splice(item.index, 1);
  else next[item.index] = entry;
  editing.value = null;
  commit(
    {
      message: remove ? '已移除一条设定' : '已修改草稿',
      input: '',
      changes: [{ ...entry, 操作: remove ? '删除' : '改写', 编号: item.index + 1 }],
    },
    next,
  );
}
function recordIdea() {
  const text = idea.value.trim();
  if (!text || props.busy) return;
  let i = 1;
  while (entries.value.some(item => item.标题 === '随记 ' + i)) i++;
  const entry = { 标题: '随记 ' + i, 内容: text };
  commit({ message: '已记入世界草稿', changes: [{ ...entry, 操作: '新增', 编号: 0 }], input: idea.value }, [
    ...entries.value,
    entry,
  ]);
  idea.value = '';
}
async function send(option?: string) {
  if (props.busy || waiting.value) return;
  const message =
    option ||
    idea.value.trim() ||
    (entries.value.length || latest.value
      ? '顺着这里的情况，再聊一点背景。'
      : '我还没想好，先帮我构思一个世界背景吧。');
  waiting.value = true;
  error.value = '';
  try {
    const result = await props.ask(message, turns.value.slice(-6).flatMap(exchange));
    commit(
      { message, reply: result.reply, changes: result.reply.改动, input: option ? '' : idea.value },
      result.entries,
    );
    if (!option) idea.value = '';
  } catch (e) {
    error.value = e instanceof Error ? e.message : '生成失败，请再试一次。';
    if (option && !idea.value) idea.value = option;
  } finally {
    waiting.value = false;
  }
}
</script>

<style scoped>
.world {
  max-width: 680px;
  margin-inline: auto;
}
.world p {
  white-space: pre-wrap;
  line-height: 1.7;
}
.world button:not(.primary, .btn-line, .btn-soft, .btn-icon, .direction) {
  padding-inline: 3px;
  font-size: 13px;
}
.intro {
  padding: 12px 0 16px;
}
.intro h2 {
  font-size: 22px;
  line-height: 1.5;
  letter-spacing: 0.01em;
}
.intro p {
  margin-top: 4px;
  font-size: 14px;
}
.notebook {
  color: var(--accent);
}
.up {
  transform: rotate(180deg);
}
.book {
  border-top: 1px solid var(--rule);
  padding-top: 12px;
}
.book article {
  padding: 8px 0 16px;
}
.book article + article,
.past + .past {
  border-top: 1px solid var(--rule);
}
.book .form-item {
  margin: 8px 0;
}
.book .danger {
  margin-right: auto;
}
.past {
  font-size: 14px;
  color: var(--muted);
  padding-block: 8px;
}
.current {
  padding: 6px 0 18px;
}
.player {
  width: fit-content;
  max-width: 92%;
  margin: 0 0 12px auto;
  border-radius: 12px 12px 2px 12px;
  background: var(--tint);
  padding: 8px 13px;
}
.answer {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.answer svg {
  color: var(--accent);
  margin-top: 4px;
  flex: none;
}
.changes {
  padding-block: 6px;
}
.changes article {
  padding: 10px 0;
}
.changes article + article {
  border-top: 1px dashed var(--rule);
}
.changes article h3 {
  color: var(--accent);
  margin-bottom: 3px;
}
.changes article small {
  font-weight: 400;
  margin-left: 6px;
  font-size: 12px;
}
.follow {
  display: grid;
  gap: 8px;
}
.follow h3 {
  margin: 3px 0;
}
.direction {
  width: 100%;
  padding: 10px 12px;
  color: var(--text);
  text-align: left;
  justify-content: space-between;
  border: 1px solid var(--control);
  background: var(--field);
  font-size: 15px;
  font-weight: 500;
}
.direction svg {
  color: var(--accent);
}
.resume {
  padding: 12px 0 18px;
}
.resume p {
  margin-top: 5px;
}
.composer label {
  display: block;
  margin-bottom: 7px;
}
#world-idea {
  line-height: 1.7;
  padding: 13px;
  min-height: 85px;
}
.intro + .composer #world-idea {
  min-height: 116px;
}
.send {
  width: 100%;
  min-height: 48px;
}
.note {
  text-align: center;
  margin-top: 8px;
}
.warning {
  margin-bottom: 10px;
}
@media (max-width: 390px) {
  .intro {
    padding: 10px 0 13px;
  }
  .intro h2 {
    font-size: 20px;
  }
  .intro p {
    font-size: 13px;
  }
}
</style>
