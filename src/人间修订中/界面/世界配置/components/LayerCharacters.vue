<template>
  <section ref="top" aria-label="人物设定" class="people">
    <div v-show="!editing">
      <div v-show="!previewing" class="hero">
        <div class="field-heading">
          <div class="identity">
            <span>主角</span>
            <h2>{{ protagonistName || '酒馆人设' }}</h2>
          </div>
          <label class="check"
            ><input v-model="form.主角.启用" type="checkbox" role="switch" :disabled="!!aiBusyKey" />主角入场</label
          >
        </div>
        <template v-if="form.主角.启用">
          <p v-if="heroInfo" class="job">{{ heroInfo }}</p>
          <p v-if="form.主角.追求" class="motivation">{{ form.主角.追求 }}</p>
          <p v-else-if="form.主角.性格主色" class="motivation">{{ form.主角.性格主色 }}</p>
          <p v-else-if="!heroInfo" class="hint">沿用当前酒馆人设，结合世界背景整理档案。</p>
          <div class="profile-actions">
            <button type="button" class="btn-soft" :disabled="!!aiBusyKey" @click="$emit('assistProtagonist')">
              <Sparkles :size="16" />{{ aiBusyKey === 'protagonist' ? '生成中…' : '根据人设生成' }}
            </button>
            <button type="button" :disabled="!!aiBusyKey" @click="edit('')"><Pencil :size="15" />编辑档案</button>
          </div>
        </template>
        <p v-else class="hint">主角暂不入场，档案会保留在草稿里。</p>
      </div>
      <div v-show="!previewing" ref="roster" class="roster">
        <div class="field-heading">
          <h3>
            其他人物 <small v-if="form.重要角色.length">{{ form.重要角色.length }} 位</small>
          </h3>
          <button type="button" class="text-action" :disabled="!!aiBusyKey || form.重要角色.length >= 32" @click="add">
            <Plus :size="16" />手动添加
          </button>
        </div>
        <button
          v-for="(p, i) in form.重要角色"
          :key="p.localId"
          type="button"
          class="member"
          :disabled="!!aiBusyKey"
          :aria-label="'编辑' + (p.姓名 || '人物 ' + (i + 1))"
          @click="edit(p.localId)"
        >
          <span class="member-heading"
            ><strong>{{ p.姓名 || '未命名人物 ' + (i + 1) }}</strong
            ><small>{{ brief(p) }}</small></span
          >
          <span v-if="p.关系定位" class="relation">{{ p.关系定位 }}</span>
          <ChevronRight :size="17" />
        </button>
        <p v-if="nameError" class="error" role="alert">{{ nameError }}</p>
      </div>
    </div>
    <div v-show="!editing">
      <CastSuggestions
        :remaining="32 - form.重要角色.length"
        :busy="!!aiBusyKey"
        :generate-cast="generateCast"
        :cast-context="castContext"
        @draft="$emit('draft', $event)"
        @preview="previewing = $event"
        @accept="addCast"
      />
    </div>
    <div v-if="editing" :key="target">
      <div class="field-heading edit-heading">
        <button type="button" :disabled="!!aiBusyKey" @click="finish"><ChevronLeft :size="16" />人物</button>
        <h3>{{ npc ? npc.姓名 || '新人物' : protagonistName || '主角' }}</h3>
        <button type="button" class="text-action" :disabled="!!aiBusyKey" @click="finish">完成</button>
      </div>
      <fieldset :disabled="!!aiBusyKey">
        <div class="field-heading">
          <span class="hint">{{ npc ? '人物档案' : '主角 · 当前酒馆人设' }}</span>
          <button v-if="npc" type="button" class="ai-assist-btn" @click="$emit('assistCharacter', index)">
            <Sparkles :size="15" />{{ aiBusyKey === target ? '补全中…' : 'AI 补全人物' }}
          </button>
          <button v-else type="button" class="ai-assist-btn" @click="$emit('assistProtagonist')">
            <Sparkles :size="15" />根据人设生成
          </button>
        </div>
        <div class="profile">
          <div class="stack">
            <label v-if="npc" class="form-item"
              >姓名<input v-model="npc.姓名" type="text" placeholder="填写姓名后可安排入场"
            /></label>
            <p v-if="npc && nameError" class="error" role="alert">{{ nameError }}</p>
            <div class="basics">
              <label class="form-item">性别<input v-model="person.性别" type="text" placeholder="可留空" /></label>
              <label class="form-item"
                >年龄<input
                  :value="person.年龄"
                  type="text"
                  inputmode="numeric"
                  placeholder="可留空"
                  @input="onAgeInput"
              /></label>
            </div>
            <div v-if="npc" class="pair">
              <label class="form-item">身份<input v-model="npc.身份" type="text" placeholder="中学语文老师" /></label>
              <label class="form-item"
                >人物关系<textarea v-model="npc.关系定位" rows="2" placeholder="和谁相识？怎么认识的？" />
              </label>
            </div>
            <div v-else class="pair">
              <label class="form-item"
                >身份<input v-model="form.主角.身份与位置" type="text" placeholder="旧书店店主"
              /></label>
              <label class="form-item"
                >目标<input v-model="form.主角.追求" type="text" placeholder="把店里空着的二楼改成阅览室"
              /></label>
            </div>
            <label v-if="npc" class="form-item"
              >好感度 · {{ npc.好感度 }}
              <input v-model.number="npc.好感度" type="range" min="0" max="100" step="1" />
            </label>
          </div>
          <details v-if="npc">
            <summary><NotebookPen :size="16" />近况与心事</summary>
            <div class="pair">
              <label class="form-item">当前状态<textarea v-model="npc.当前状态" rows="2" /></label>
              <label class="form-item">当前想法<textarea v-model="npc.当前想法" rows="2" /></label>
            </div>
          </details>
          <details>
            <summary><MessageCircle :size="16" />性格与言行</summary>
            <div class="pair">
              <label class="form-item"
                >性格底色<input v-model="person.性格主色" type="text" placeholder="平时温和，偶尔执拗"
              /></label>
              <label class="form-item"
                >说话与行为<input v-model="person.性格与声音" type="text" placeholder="习惯先听完再表态"
              /></label>
              <label v-if="!npc" class="form-item"
                >补充设定<textarea v-model="form.主角.补充设定" rows="2" placeholder="背景、经历或其他细节" />
              </label>
            </div>
          </details>
          <details>
            <summary><Eye :size="16" />外貌 <small v-if="hasAppearance">已填写</small></summary>
            <div class="pair">
              <label v-for="key in features" :key="key" class="form-item"
                >{{ key }}
                <input v-model="appearance[key]" type="text" />
              </label>
              <label v-if="npc" class="form-item"
                >罩杯<select v-model="npc.罩杯">
                  <option v-for="cup in cupOptions" :key="cup">{{ cup }}</option>
                </select></label
              >
            </div>
          </details>
          <details>
            <summary><Shirt :size="16" />穿着 <small v-if="hasClothing">已填写</small></summary>
            <div class="pair">
              <label v-for="(_, key) in person.穿着" :key="key" class="form-item"
                >{{ key }}
                <input v-model="person.穿着[key]" type="text" />
              </label>
            </div>
          </details>
          <PrivateStatusPanel
            title="私密状态"
            :status="person.私密状态"
            :gender="person.性别"
            :is-busy="aiBusyKey === privateTarget"
            :is-any-ai-busy="!!aiBusyKey"
            :disabled="!!privateHint"
            :disabled-message="privateHint"
            @generate="$emit('assistPrivateStatus', privateTarget)"
            @clear="$emit('clearPrivateStatus', privateTarget)"
          />
        </div>

        <div class="actions">
          <button v-if="npc" type="button" class="danger" @click="remove"><Trash2 :size="15" />移除人物</button>
          <button type="button" class="btn-soft" @click="finish">返回人物名单</button>
        </div>
      </fieldset>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, defineComponent, h, ref, nextTick, watch, type PropType } from 'vue';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  MessageCircle,
  NotebookPen,
  Pencil,
  Plus,
  Shirt,
  Sparkles,
  Trash2,
} from '@lucide/vue';
import { classifyPrivateStatusGender, sortPrivateStatusEntries } from '../../private-status';
import { parseAge } from '../opening';
import type {
  OpeningFormSnapshot,
  OpeningCharacterSnapshot,
  PrivateStatusSnapshot as PrivateStatusDraft,
} from '../opening';
import CastSuggestions from './CastSuggestions.vue';
import type { CastContext, CastDraft } from '../character-creation';
const props = defineProps<{
  active: boolean;
  castContext: CastContext;
  generateCast: (idea: string, previous: string[]) => Promise<CastDraft>;
  form: Omit<OpeningFormSnapshot, '重要角色'> & { 重要角色: (OpeningCharacterSnapshot & { localId: string })[] };
  aiBusyKey: string;
  protagonistName: string;
}>();
const emit = defineEmits<{
  assistProtagonist: [];
  assistCharacter: [index: number];
  assistPrivateStatus: [target: string];
  clearPrivateStatus: [target: string];
  addCharacter: [];
  acceptCast: [people: OpeningCharacterSnapshot[]];
  editing: [value: boolean];
  draft: [value: boolean];
  removeCharacter: [index: number];
}>();
const selected = ref<string | null>(null);
const previewing = ref(false);
const editing = computed(() => selected.value !== null);
const top = ref<HTMLElement>();
const roster = ref<HTMLElement>();
const brief = (p: OpeningCharacterSnapshot) =>
  [p.年龄 ? p.年龄 + ' 岁' : '', p.性别, p.身份].filter(Boolean).join(' · ');
const heroInfo = computed(() => {
  const p = props.form.主角;
  return [p.年龄 ? p.年龄 + ' 岁' : '', p.性别, p.身份与位置].filter(Boolean).join(' · ');
});
const nameError = computed(() => {
  const names = props.form.重要角色.map(p => p.姓名.trim()).filter(Boolean);
  const duplicate = names.find((name, i) => names.indexOf(name) !== i);
  return duplicate ? '有两位人物叫“' + duplicate + '”，请为其中一位改名。' : '';
});
watch([editing, previewing], () => emit('editing', editing.value || previewing.value));
watch(
  () => props.active,
  active => {
    if (!active) selected.value = null;
  },
);
function edit(id: string) {
  selected.value = id;
  void nextTick(() => top.value?.scrollIntoView({ block: 'nearest' }));
}
function finish() {
  const back = selected.value ? roster : top;
  selected.value = null;
  void nextTick(() => back.value?.scrollIntoView({ block: 'nearest' }));
}
function addCast(people: OpeningCharacterSnapshot[]) {
  emit('acceptCast', people);
  void nextTick(() => roster.value?.scrollIntoView({ block: 'start' }));
}
const index = computed(() => props.form.重要角色.findIndex(item => item.localId === selected.value));
const npc = computed(() => (index.value < 0 ? undefined : props.form.重要角色[index.value]));
const person = computed(() => npc.value ?? props.form.主角);
const target = computed(() => (npc.value ? 'character:' + index.value : 'protagonist'));
const privateTarget = computed(() => target.value + '.private-status');
const features = ['身高', '体型', '面容气质', '身体特征'] as const;
const cupOptions = ['不适用', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];
const appearance = computed(() => npc.value ?? props.form.主角.外貌);
const hasAppearance = computed(
  () => features.some(key => appearance.value[key]) || (npc.value && npc.value.罩杯 !== '不适用'),
);
const hasClothing = computed(() =>
  Object.entries(person.value.穿着).some(([key, value]) => value && (key !== '配饰' || value !== '无')),
);
const privateHint = computed(() => {
  if (npc.value && !npc.value.姓名.trim()) return '请先填写人物姓名。';
  if (parseAge(person.value.年龄) < 18) return '仅为年龄明确的成年人物生成私密状态。';
  return classifyPrivateStatusGender(person.value.性别) === null ? '请先填写性别（女或男）。' : '';
});
function add() {
  emit('addCharacter');
  const person = props.form.重要角色.at(-1);
  if (person) edit(person.localId);
}
function remove() {
  emit('removeCharacter', index.value);
  if (!npc.value) finish();
}
function onAgeInput(e: Event) {
  const input = e.target as HTMLInputElement;
  const num = parseInt(input.value.replace(/\D/g, ''), 10);
  input.value = Number.isFinite(num) && num > 0 ? String(num) : '';
  person.value.年龄 = input.value;
}
const PrivateStatusPanel = defineComponent({
  name: 'PrivateStatusPanel',
  props: {
    title: { type: String, required: true },
    status: { type: Object as PropType<PrivateStatusDraft>, required: true },
    gender: { type: String, default: '' },
    isBusy: { type: Boolean, default: false },
    isAnyAiBusy: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    disabledMessage: { type: String, default: '' },
  },
  emits: ['generate', 'clear'],
  setup(panelProps, { emit }) {
    const entries = computed(() => sortPrivateStatusEntries(panelProps.status, panelProps.gender));
    return () =>
      h('details', { class: 'appearance-panel private-status-panel' }, [
        h('summary', { class: 'appearance-summary private-status-summary' }, [
          h('span', { class: 'summary-title' }, [h(Eye, { size: 14 }), h('span', panelProps.title)]),
          h('span', { class: 'summary-status' }, entries.value.length ? `${entries.value.length} 项` : '暂无记录'),
        ]),
        h('div', { class: 'private-status-body' }, [
          h('div', { class: 'private-status-actions' }, [
            h(
              'button',
              {
                class: ['private-status-btn', { 'is-busy': panelProps.isBusy }],
                type: 'button',
                disabled: panelProps.disabled || panelProps.isAnyAiBusy,
                title: panelProps.disabledMessage || '提前生成并预览档案',
                onClick: () => emit('generate'),
              },
              [h(Sparkles, { size: 13 }), h('span', panelProps.isBusy ? '生成中…' : 'AI 生成私密状态')],
            ),
            entries.value.length
              ? h(
                  'button',
                  {
                    class: 'private-status-clear',
                    type: 'button',
                    disabled: panelProps.isAnyAiBusy,
                    onClick: () => emit('clear'),
                  },
                  '清空',
                )
              : null,
          ]),
          panelProps.disabledMessage
            ? h('p', { class: 'private-status-disabled-hint' }, panelProps.disabledMessage)
            : h(
                'p',
                { class: 'private-status-hint' },
                '可提前生成并编辑。开局时，AI 会补齐已确认成年的主角和在场人物的空项。',
              ),
          entries.value.length
            ? h(
                'div',
                { class: 'private-status-list' },
                entries.value.map(([part, detail]) =>
                  h('div', { key: part, class: 'private-status-entry' }, [
                    h('div', { class: 'private-status-part' }, part),
                    h('label', { class: 'form-item' }, [
                      h('span', { class: 'form-label' }, '外观描述'),
                      h('textarea', {
                        value: detail.外观描述,
                        class: 'dossier-textarea private-status-textarea',
                        rows: 2,
                        onInput: (event: Event) => (detail.外观描述 = (event.target as HTMLTextAreaElement).value),
                      }),
                    ]),
                    h('label', { class: 'form-item' }, [
                      h('span', { class: 'form-label' }, '当前状态'),
                      h('textarea', {
                        value: detail.当前状态,
                        class: 'dossier-textarea private-status-textarea',
                        rows: 2,
                        onInput: (event: Event) => (detail.当前状态 = (event.target as HTMLTextAreaElement).value),
                      }),
                    ]),
                  ]),
                ),
              )
            : null,
        ]),
      ]);
  },
});
</script>
<style scoped>
.people {
  max-width: 680px;
  margin-inline: auto;
}
.hero {
  padding: 2px 0 16px;
  border-bottom: 1px solid var(--rule);
}
.identity {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
.identity span {
  font-size: 13px;
  color: var(--accent);
  font-weight: 700;
}
.hero .job {
  font-weight: 600;
  font-size: 15px;
}
.motivation {
  font-size: 14px;
  line-height: 1.6;
  color: var(--muted);
  margin-top: 5px;
  white-space: pre-wrap;
}
.profile-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 12px;
}
.profile-actions .btn-soft {
  flex: 1;
}
.roster {
  padding-top: 9px;
}
.roster h3 small {
  margin-left: 4px;
  font-weight: 400;
}
.member {
  display: grid;
  grid-template-columns: 1fr auto;
  text-align: left;
  width: 100%;
  border-top: 1px solid var(--rule);
  padding: 12px 0;
  gap: 4px 8px;
  border-radius: 0;
}
.member-heading {
  grid-column: 1;
  display: flex;
  align-items: baseline;
  gap: 2px 9px;
  flex-wrap: wrap;
  color: var(--text);
}
.member-heading strong {
  font-size: 16px;
}
.member-heading small,
.member .relation {
  font-weight: 400;
}
.member .relation {
  grid-column: 1;
  white-space: pre-line;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.6;
}
.member svg {
  grid-column: 2;
  grid-row: 1/3;
  align-self: center;
}
.edit-heading {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 6px;
}
.edit-heading h3 {
  text-align: center;
}
.basics {
  display: grid;
  gap: 10px;
}
.basics {
  grid-template-columns: 1fr 1fr;
  margin: 0;
}
.stack {
  margin: 6px 0 20px;
}
input[type='range'] {
  width: 100%;
  height: 32px;
}
:deep(.summary-title),
:deep(.private-status-actions) {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
:deep(.summary-status),
:deep(.private-status-body p) {
  font-size: 13px;
  color: var(--muted);
  font-weight: 400;
}
:deep(.private-status-entry) {
  display: grid;
  gap: 8px;
  margin-top: 16px;
}
:deep(.private-status-btn) {
  color: var(--accent);
}
</style>
