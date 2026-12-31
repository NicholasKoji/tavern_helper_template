<template>
  <div ref="top" class="casting">
    <template v-if="!draft">
      <label for="cast-idea">想加入什么样的人？<small>选填</small></label>
      <textarea
        id="cast-idea"
        v-model="idea"
        rows="2"
        :disabled="busy"
        maxlength="4000"
        placeholder="比如，给照相馆找个合伙人，和主角还不认识。"
        @keydown.ctrl.enter.prevent="generate"
      />
      <button class="btn-soft generate" type="button" :disabled="busy || !remaining" @click="generate">
        <Sparkles :size="16" />{{ waiting ? '正在构思人物…' : idea.trim() ? '按描述生成人物' : 'AI 推荐三位人物' }}
      </button>
      <p v-if="!remaining" class="hint">人物名单已满，最多可加入 32 人。</p>
      <p v-else-if="!waiting" class="hint">
        {{ idea.trim() ? '先预览档案，选定后加入。' : '留空时，根据世界背景和已有角色推荐。' }}
      </p>
    </template>
    <template v-else>
      <div class="field-heading">
        <h3>{{ idea.trim() ? '人物预览' : '推荐人选' }}</h3>
        <button type="button" class="text-action" :disabled="busy" @click="generate">
          <RefreshCw :size="14" />{{ waiting ? '构思中…' : idea.trim() ? '重新生成' : '换一批' }}
        </button>
      </div>
      <p v-if="idea.trim()" class="hint original">{{ idea }}</p>
      <p v-else class="hint">可以多选。两人都选中，才会写入他们之间的关系。</p>
      <p v-if="stale" class="warning" role="alert">世界或人物资料已修改，请重新生成。</p>
      <fieldset :key="round" :disabled="busy">
        <article v-for="p in draft.人物" :key="p.姓名" :class="{ selected: chosen.includes(p.姓名) }">
          <label class="candidate">
            <input v-model="chosen" type="checkbox" :value="p.姓名" :aria-label="'选择' + p.姓名" />
            <span
              ><strong>{{ p.姓名 }}</strong
              ><small>{{ p.年龄 }} 岁 · {{ p.性别 }}</small></span
            >
            <span class="job">{{ p.身份 }}</span>
            <span class="relation">{{ p.关系定位 }}</span>
          </label>
          <details>
            <summary>查看档案</summary>
            <dl>
              <template v-for="(v, k) in display(p)" :key="k">
                <dt>{{ k }}</dt>
                <dd>{{ v }}</dd>
              </template>
            </dl>
          </details>
        </article>
      </fieldset>
      <div v-if="draft.同批关系.length" class="ties">
        <h4><Link2 :size="16" />人物之间</h4>
        <p v-for="(link, i) in draft.同批关系" :key="i" :class="{ included: includesBoth(link) }">
          <small>{{ includesBoth(link) ? '将写入' : '未选齐' }}</small
          >{{ link.关系 }}
        </p>
      </div>
      <p v-if="chosen.length > remaining" class="warning">名单还可加入 {{ remaining }} 人。</p>
      <div class="actions">
        <button type="button" :disabled="busy" @click="discard">返回</button>
        <button
          type="button"
          class="primary"
          :disabled="busy || stale || !chosen.length || chosen.length > remaining"
          @click="accept"
        >
          <Check :size="16" />{{ idea.trim() ? '加入人物' : '加入所选 · ' + chosen.length }}
        </button>
      </div>
    </template>
    <p v-if="error" class="warning" role="alert">{{ error }}</p>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { Sparkles, RefreshCw, Check, Link2 } from '@lucide/vue';
import { selectCast, type CastContext, type CastDraft } from '../character-creation';
import type { OpeningCharacterSnapshot } from '../opening';
const props = defineProps<{
  busy: boolean;
  remaining: number;
  generateCast: (idea: string, previous: string[]) => Promise<CastDraft>;
  castContext: CastContext;
}>();
const emit = defineEmits<{
  accept: [people: OpeningCharacterSnapshot[]];
  draft: [pending: boolean];
  preview: [showing: boolean];
}>();
const idea = ref('');
const draft = shallowRef<CastDraft>();
const chosen = ref<string[]>([]);
const error = ref('');
const waiting = ref(false);
const top = ref<HTMLElement>();
const source = ref('');
const round = ref(0);
const stale = computed(() => !!draft.value && source.value !== JSON.stringify(props.castContext));
watch([idea, draft], () => {
  emit('draft', !!idea.value.trim() || !!draft.value);
  emit('preview', !!draft.value);
});
function includesBoth(link: CastDraft['同批关系'][number]) {
  return chosen.value.includes(link.甲) && chosen.value.includes(link.乙);
}
function display(p: CastDraft['人物'][number]) {
  return {
    性格: p.性格主色 + ' · ' + p.性格与声音,
    当前状态: p.当前状态,
    当前想法: p.当前想法,
    外貌: [p.身高, p.体型, p.面容气质, p.身体特征, p.罩杯 === '不适用' ? '' : p.罩杯 + ' 罩杯']
      .filter(Boolean)
      .join(' · '),
    穿着: Object.entries(p.穿着)
      .map(([k, v]) => k + ' · ' + v)
      .join('\n'),
    好感度: String(p.好感度),
  };
}
async function generate() {
  if (props.busy || waiting.value || !props.remaining) return;
  const previous = idea.value.trim() ? [] : (draft.value?.人物.map(p => p.姓名 + ' · ' + p.身份) ?? []);
  const baseline = JSON.stringify(props.castContext);
  waiting.value = true;
  error.value = '';
  try {
    const result = await props.generateCast(idea.value.trim(), previous);
    draft.value = result;
    round.value++;
    chosen.value = result.人物.length === 1 ? [result.人物[0].姓名] : [];
    source.value = baseline;
    await nextTick();
    top.value?.scrollIntoView({ block: 'start' });
  } catch (e) {
    error.value = e instanceof Error ? e.message : '没有生成成功，请重试。';
  } finally {
    waiting.value = false;
  }
}
function discard() {
  draft.value = undefined;
  error.value = '';
  chosen.value = [];
}
function accept() {
  if (!draft.value || stale.value || props.busy || !chosen.value.length || chosen.value.length > props.remaining)
    return;
  try {
    const people = selectCast(draft.value, chosen.value);
    emit('accept', people);
    discard();
    idea.value = '';
  } catch (e) {
    error.value = e instanceof Error ? e.message : '无法加入人物。';
  }
}
</script>
<style scoped>
.casting {
  display: grid;
  gap: 9px;
  padding-top: 12px;
}
.casting > label {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
}
small {
  font-weight: 400;
}
.generate {
  width: 100%;
  font-size: 15px;
}
.casting > .hint {
  text-wrap: pretty;
}
.original {
  white-space: pre-wrap;
}
fieldset {
  display: grid;
  gap: 8px;
}
article {
  border: 1px solid var(--rule);
  border-radius: 9px;
  padding: 0 12px;
  background: var(--field);
}
article.selected {
  background: var(--wash);
  border-color: var(--accent);
}
.candidate {
  padding-top: 12px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 3px 10px;
  align-items: center;
}
.candidate strong {
  font-size: 17px;
  margin-right: 10px;
}
.candidate .job,
.candidate .relation {
  grid-column: 2;
}
.job {
  font-weight: 600;
  color: var(--accent);
  font-size: 14px;
}
.relation,
.ties p,
dl {
  font-size: 14px;
}
details {
  border: 0;
  padding-left: 28px;
}
summary {
  min-height: 44px;
  font-weight: 500;
  color: var(--muted);
  font-size: 13px;
}
dl {
  display: grid;
  gap: 4px;
  margin: 0;
}
dt {
  color: var(--muted);
  font-weight: 600;
  font-size: 13px;
}
dd {
  margin: 0 0 6px;
  white-space: pre-line;
}
.ties {
  padding: 8px 0;
  display: grid;
  gap: 6px;
}
.ties h4 {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 15px;
}
.ties p {
  color: var(--muted);
}
.ties p.included {
  color: var(--text);
}
.included small {
  color: var(--accent);
  font-weight: 600;
}
.ties small {
  margin-right: 9px;
}
.actions .primary {
  flex: auto;
}
</style>
