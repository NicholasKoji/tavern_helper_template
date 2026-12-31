<template>
  <main
    class="studio status-shell"
    data-status-bar="human-revision-status-v2"
    :data-theme="themeId"
    @click.capture="rememberPosition"
    @change.capture="rememberPosition"
  >
    <template v-if="!ruleEditorOpen && !npcLorePreview">
      <header class="scene">
        <button
          class="scene-info"
          type="button"
          :aria-expanded="!isCollapsed"
          aria-controls="status-drawer"
          @click="toggleCollapse"
        >
          <span class="when">
            <svg class="horizon" viewBox="0 0 40 32" aria-hidden="true">
              <circle cx="20" cy="13" r="10" fill="var(--sun)" />
              <path fill="var(--page)" d="M0 17q9-4 20 0t20 0v15H0z" />
              <path
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                d="M2 17q8-3 18 0t18 0M6 22q6-2 14 0t14 0M12 27q4-1 8 0t8 0"
              />
            </svg>
            <strong>{{ formatTime }}</strong>
            <span>{{ formatDate }}</span>
          </span>
          <span class="where"><MapPin :size="14" aria-hidden="true" />{{ formatLocation }}</span>
        </button>
        <label class="icon-action">
          <Palette :size="17" aria-hidden="true" />
          <select
            aria-label="切换主题"
            :value="themeId"
            @change="setTheme(($event.target as HTMLSelectElement).value as ThemeId)"
          >
            <option v-for="item in themeOptions" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </label>
        <button
          class="icon-action"
          type="button"
          :aria-expanded="!isCollapsed"
          aria-controls="status-drawer"
          :aria-label="isCollapsed ? '展开状态栏' : '收起状态栏'"
          @click="toggleCollapse"
        >
          <ChevronDown v-if="isCollapsed" :size="18" /><ChevronUp v-else :size="18" />
        </button>
      </header>

      <div v-show="!isCollapsed" id="status-drawer">
        <nav class="page-tabs" aria-label="状态栏">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            :aria-pressed="activeTab === tab.id"
            @click="activeTab = tab.id"
          >
            {{ tab.label }}<small v-if="tab.id === 'npc'">{{ npcEntries.length }}</small>
          </button>
        </nav>
        <div class="page">
          <OverviewPanel v-if="activeTab === 'overview'" :rules="data.生效规则" @edit="openRuleEditor" />
          <template v-else-if="activeTab === 'protagonist'">
            <PersonProfile v-if="data.主角.启用" key="protagonist" :person="data.主角" />
            <p v-else class="empty">本次故事未启用主角。</p>
          </template>
          <PersonProfile
            v-else-if="selectedNpc"
            :key="'npc:' + selectedNpcName"
            :person="selectedNpc"
            :npc-names="npcEntries.map(([name]) => name)"
            :selected-name="selectedNpcName"
            @select="selectedNpcName = $event"
          >
            <button
              type="button"
              class="lore-action"
              :disabled="npcLoreBusy"
              @click="openNpcLorePreview({ name: selectedNpcName, npc: selectedNpc })"
            >
              <BookOpen :size="14" />{{
                npcLoreBusy ? '整理中…' : selectedNpcLoreManaged ? '更新世界书' : '写入世界书'
              }}
            </button>
          </PersonProfile>
          <p v-else class="empty">这一层还没有 NPC 档案。</p>
        </div>
      </div>
    </template>

    <RuleEditorModal
      v-if="ruleEditorOpen"
      :data="data"
      :existing="ruleEditorState"
      :busy="busy"
      :save-error="editorError"
      @close="closeRuleEditor"
      @clear-error="editorError = ''"
      @confirm="confirmRules"
      @navigate="rememberPosition()"
    />

    <NpcLorePreviewModal
      v-if="npcLorePreview"
      :preview="npcLorePreview"
      :busy="npcLoreBusy"
      :error="npcLoreError"
      @cancel="closeNpcLorePreview"
      @regenerate="regenerateNpcLore"
      @confirm="confirmNpcLore"
    />
  </main>
  <div class="sr-only" aria-live="polite">{{ announcer }}</div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { BookOpen, ChevronDown, ChevronUp, MapPin, Palette } from '@lucide/vue';
import { onThemeChange, readSavedTheme, saveTheme, themeOptions, type ThemeId } from '../theme';
import type { RuleBook } from './rule-drafts';
import {
  cloneNpcSnapshot,
  commitNpcLorePreview,
  createNpcLorePreview,
  isManagedNpcLoreEntry,
  NpcLoreConflictError,
  type NpcLorePreview,
} from './npc-lore';
import { useDataStore } from './store';

import OverviewPanel from './components/OverviewPanel.vue';
import PersonProfile from './components/PersonProfile.vue';
import RuleEditorModal from './components/RuleEditorModal.vue';
import NpcLorePreviewModal from './components/NpcLorePreviewModal.vue';

type TabId = 'overview' | 'protagonist' | 'npc';
type RulePatchOp = { op: 'insert' | 'replace' | 'remove'; path: string; value?: string | Record<string, string> };

const store = useDataStore();
const data = computed(() => store.data);
const scene = computed(() => data.value.当前场景);
// 每层各自保留浏览位置，翻看旧楼时不切换其他楼层的标签或人物。
const activeTab = ref<TabId>('overview');
const selectedNpcName = ref('');
const announcer = ref('');
const themeId = ref<ThemeId>(readSavedTheme());

let removeThemeListener: (() => void) | undefined;

function setTheme(theme: ThemeId) {
  themeId.value = theme;
  saveTheme(theme);
}

const npcEntries = computed(() => Object.entries(data.value.NPC序列 ?? {}));
const selectedNpc = computed(() => (selectedNpcName.value ? data.value.NPC序列[selectedNpcName.value] : undefined));
const managedNpcLoreNames = ref<string[]>([]);
const npcLorePreview = ref<NpcLorePreview | null>(null);
const npcLoreBusy = ref(false);
const npcLoreError = ref('');
const selectedNpcLoreManaged = computed(() => managedNpcLoreNames.value.includes(selectedNpcName.value));

const tabs = [
  { id: 'overview', label: '总览' },
  { id: 'protagonist', label: '主角' },
  { id: 'npc', label: 'NPC' },
] as const;
const isCollapsed = ref(false);

function toggleCollapse() {
  isCollapsed.value = !isCollapsed.value;
  announcer.value = isCollapsed.value ? '已收起详细档案' : '已展开详细档案';
}

const formatDate = computed(() => {
  const date = scene.value.日期;
  if (date.年 == null && date.月 == null && date.日 == null) return '待生成';
  return `${date.年 ?? '--'}年${date.月 ?? '--'}月${date.日 ?? '--'}日`;
});

const formatTime = computed(() => {
  const time = scene.value.时间;
  if (time.时 == null && time.分 == null) return '待生成';
  const hour = time.时 == null ? '--' : String(time.时).padStart(2, '0');
  const minute = time.分 == null ? '--' : String(time.分).padStart(2, '0');
  return `${hour}:${minute}`;
});

const formatLocation = computed(() => {
  const place = scene.value.地点;
  const parts = [place.一级区域, place.二级区域, place.三级地点];
  if (parts.every(value => !value || value === '待生成')) return '待生成';
  return parts.filter(value => value && value !== '待生成').join(' / ');
});

watch(
  npcEntries,
  entries => {
    if (!entries.length) {
      selectedNpcName.value = '';
      return;
    }
    if (!selectedNpcName.value || !data.value.NPC序列[selectedNpcName.value]) {
      selectedNpcName.value = entries[0][0];
    }
  },
  { immediate: true },
);

async function refreshNpcLoreManagedNames(): Promise<void> {
  const worldbookName = getChatWorldbookName('current');
  if (!worldbookName) {
    managedNpcLoreNames.value = [];
    return;
  }
  try {
    const entries = await getWorldbook(worldbookName);
    managedNpcLoreNames.value = entries
      .filter(entry => isManagedNpcLoreEntry(entry))
      .map(entry => {
        const metadata = entry.extra?.human_revision;
        return typeof metadata?.npcKey === 'string' ? metadata.npcKey : entry.name;
      });
  } catch (error) {
    console.warn('[人间修订中·状态栏] 读取 NPC Chat Lore 状态失败', error);
    managedNpcLoreNames.value = [];
  }
}

async function openNpcLorePreview(payload: { name: string; npc: unknown }): Promise<void> {
  if (npcLoreBusy.value) return;
  const targetName = payload.name.trim();
  if (!targetName) return;
  const npcSnapshot = cloneNpcSnapshot(payload.npc);
  npcLoreBusy.value = true;
  npcLoreError.value = '';
  try {
    npcLorePreview.value = await createNpcLorePreview(targetName, npcSnapshot);
    announcer.value = `已生成 ${targetName} 的世界书草稿，等待确认。`;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    npcLoreError.value = `整理失败：${message}`;
    toastr.error(message, 'NPC 档案整理失败');
  } finally {
    npcLoreBusy.value = false;
  }
}

function closeNpcLorePreview(): void {
  if (npcLoreBusy.value) return;
  npcLorePreview.value = null;
  npcLoreError.value = '';
}

function regenerateNpcLore(): void {
  const preview = npcLorePreview.value;
  if (!preview || npcLoreBusy.value) return;
  void openNpcLorePreview({ name: preview.targetName, npc: preview.npcSnapshot });
}

async function confirmNpcLore(finalContent: string): Promise<void> {
  const preview = npcLorePreview.value;
  if (!preview || npcLoreBusy.value) return;
  npcLoreBusy.value = true;
  npcLoreError.value = '';
  try {
    await commitNpcLorePreview(preview, finalContent);
    managedNpcLoreNames.value = Array.from(new Set([...managedNpcLoreNames.value, preview.targetName]));
    npcLorePreview.value = null;
    announcer.value = `已将 ${preview.targetName} 的最终文本写入当前聊天世界书。`;
    toastr.success(`已写入 NPC「${preview.targetName}」世界书条目`, 'NPC 档案');
    await refreshNpcLoreManagedNames();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof NpcLoreConflictError && npcLorePreview.value) {
      npcLorePreview.value = {
        ...npcLorePreview.value,
        conflictingEntries: error.conflictingEntries.map(entry => ({ name: entry.name, content: entry.content })),
      };
    }
    npcLoreError.value = message;
    toastr.error(message, 'NPC 世界书写入失败');
  } finally {
    npcLoreBusy.value = false;
  }
}

// 规则修订模块状态
const ruleEditorOpen = ref(false);
const busy = ref(false);
const editorError = ref('');
let rulesAtOpen = '';
const ruleEditorState = reactive<RuleBook>({
  世界规则: [],
  区域规则: [],
  个人规则: [],
});

function toScopedDrafts(record: Record<string, Record<string, string>>) {
  return Object.entries(record).flatMap(([target, rules]) =>
    Object.entries(rules).map(([名称, 内容]) => ({ 对象: target, 名称, 内容 })),
  );
}

function openRuleEditor() {
  editorError.value = '';
  const rules = data.value.生效规则;
  rulesAtOpen = JSON.stringify(rules);
  ruleEditorState.世界规则 = Object.entries(rules.世界规则 ?? {}).map(([名称, 内容]) => ({ 对象: '', 名称, 内容 }));
  ruleEditorState.区域规则 = toScopedDrafts(rules.区域规则 ?? {});
  ruleEditorState.个人规则 = toScopedDrafts(rules.个人规则 ?? {});
  ruleEditorOpen.value = true;
}

function closeRuleEditor() {
  if (busy.value) return;
  ruleEditorOpen.value = false;
  editorError.value = '';
}

function assertSafePathSegment(value: string, label: string, errors: string[]) {
  if (/[/~.]/.test(value)) {
    errors.push(`${label}「${value}」不能包含 / ~ . 字符`);
  }
}

function buildRuleDiff(drafts: RuleBook): { error: string; ops: RulePatchOp[] } {
  const rules = data.value.生效规则;
  const current = {
    世界规则: rules.世界规则 ?? {},
    区域规则: rules.区域规则 ?? {},
    个人规则: rules.个人规则 ?? {},
  };
  const ops: RulePatchOp[] = [];
  const errors: string[] = [];

  const worldNames = new Set<string>();
  for (const row of drafts.世界规则) {
    const name = row.名称.trim();
    if (!name) {
      errors.push('世界规则存在未命名的规则');
      continue;
    }
    assertSafePathSegment(name, '规则名', errors);
    if (worldNames.has(name)) {
      errors.push(`世界规则规则名重复：${name}`);
      continue;
    }
    worldNames.add(name);
    const content = row.内容.trim() || '已生效';
    const path = `/生效规则/世界规则/${name}`;
    if (current.世界规则[name] === undefined) {
      ops.push({ op: 'insert', path, value: content });
    } else if (current.世界规则[name] !== content) {
      ops.push({ op: 'replace', path, value: content });
    }
  }
  for (const name of Object.keys(current.世界规则)) {
    if (!worldNames.has(name)) {
      ops.push({ op: 'remove', path: `/生效规则/世界规则/${name}` });
    }
  }

  const handleScoped = (groupKey: '区域规则' | '个人规则') => {
    const scopeLabel = groupKey === '区域规则' ? '区域名' : '对象名';
    const seenKeys = new Set<string>();
    const newTargets = new Set<string>();
    for (const row of drafts[groupKey]) {
      const target = row.对象?.trim() ?? '';
      const name = row.名称.trim();
      if (!target) {
        errors.push(`${groupKey}存在未填写${scopeLabel}的行`);
        continue;
      }
      if (!name) {
        errors.push(`${groupKey}「${target}」存在未命名的规则`);
        continue;
      }
      assertSafePathSegment(target, scopeLabel, errors);
      assertSafePathSegment(name, '规则名', errors);
      const mapKey = `${target}\u0000${name}`;
      if (seenKeys.has(mapKey)) {
        errors.push(`${groupKey}重复：${target} / ${name}`);
        continue;
      }
      seenKeys.add(mapKey);
      const content = row.内容.trim() || '已生效';
      const path = `/生效规则/${groupKey}/${target}/${name}`;
      if (!Object.hasOwn(current[groupKey], target) && !newTargets.has(target)) {
        ops.push({ op: 'insert', path: `/生效规则/${groupKey}/${target}`, value: {} });
        newTargets.add(target);
      }
      const oldContent = current[groupKey][target]?.[name];
      if (oldContent === undefined) {
        ops.push({ op: 'insert', path, value: content });
      } else if (oldContent !== content) {
        ops.push({ op: 'replace', path, value: content });
      }
    }
    for (const [target, ruleMap] of Object.entries(current[groupKey] ?? {})) {
      for (const name of Object.keys(ruleMap)) {
        if (!seenKeys.has(`${target}\u0000${name}`)) {
          ops.push({ op: 'remove', path: `/生效规则/${groupKey}/${target}/${name}` });
        }
      }
    }
  };

  handleScoped('区域规则');
  handleScoped('个人规则');

  return { error: errors.join('；'), ops };
}

async function confirmRules(drafts: RuleBook) {
  if (busy.value) return;
  if (JSON.stringify(data.value.生效规则) !== rulesAtOpen) {
    editorError.value = '这层规则刚刚发生变化，请关闭编辑页后重新打开。';
    return;
  }
  const { error, ops } = buildRuleDiff(drafts);
  if (error) {
    editorError.value = error;
    return;
  }
  if (!ops.length) {
    editorError.value = '没有检测到任何规则变更';
    return;
  }

  busy.value = true;
  editorError.value = '';
  try {
    const patchMessage = `<UpdateVariable>\n<Analysis>现实编辑器持有者签发规则修订。</Analysis>\n<JSONPatch>\n${JSON.stringify(ops, null, 2)}\n</JSONPatch>\n</UpdateVariable>`;
    const oldData = Mvu.getMvuData({ type: 'message', message_id: getCurrentMessageId() });
    const newData = await Mvu.parseMessage(patchMessage, oldData);
    await Mvu.replaceMvuData(newData, { type: 'message', message_id: getCurrentMessageId() });

    ruleEditorOpen.value = false;
    toastr.success('生效规则已更新');
  } catch (error) {
    console.error('[人间修订中·状态栏] 规则修订失败', error);
    editorError.value = error instanceof Error ? error.message : String(error);
  } finally {
    busy.value = false;
  }
}

// 酒馆会在最后一楼变高时自动滚到底部。只校正用户刚切换的界面，
// 不改变其他楼层的位置，也不在变量后台更新、初始加载时滚动。
let pendingPosition: { top: number; time: number } | undefined;

function rememberPosition(event?: Event) {
  const target = event?.target as Element | undefined;
  if (target && !target.closest('button, summary, select')) return;
  const frame = window.frameElement;
  const chat = frame?.closest<HTMLElement>('#chat');
  if (!frame || !chat) return;
  const box = frame.getBoundingClientRect();
  const viewport = chat.getBoundingClientRect();
  if (box.bottom <= viewport.top || box.top >= viewport.bottom) return;
  // 在档案内切换部位时让图标栏留在原处，打开完整编辑页时从页首读起。
  const top = target ? Math.min(box.top, viewport.top + 5) : viewport.top + 5;
  pendingPosition = { top, time: performance.now() };
}

function restorePosition() {
  const anchor = pendingPosition;
  pendingPosition = undefined;
  if (!anchor || performance.now() - anchor.time > 500) return;
  requestAnimationFrame(() => {
    const frame = window.frameElement;
    const chat = frame?.closest<HTMLElement>('#chat');
    if (!frame || !chat) return;
    const offset = frame.getBoundingClientRect().top - anchor.top;
    if (offset < -2) chat.scrollTop += offset;
  });
}

watch([ruleEditorOpen, npcLorePreview], () => rememberPosition());

onMounted(() => {
  window.addEventListener('resize', restorePosition);
  removeThemeListener = onThemeChange(theme => (themeId.value = theme));
});

watch([activeTab, isCollapsed], ([tab, collapsed]) => {
  if (tab === 'npc' && !collapsed) void refreshNpcLoreManagedNames();
});

onUnmounted(() => {
  window.removeEventListener('resize', restorePosition);
  removeThemeListener?.();
});
</script>
