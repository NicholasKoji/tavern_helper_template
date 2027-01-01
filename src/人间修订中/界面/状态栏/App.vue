<template>
  <main
    class="studio status-shell"
    data-status-bar="human-revision-status-v3"
    :data-theme="themeId"
    @click.capture="rememberPosition"
    @change.capture="rememberPosition"
  >
    <template v-if="!npcLorePreview">
      <header v-if="!editingSettings" class="scene">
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
        <nav v-if="!editingSettings" class="page-tabs" aria-label="状态栏">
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
          <SettingWorkshop
            v-if="activeTab === 'overview'"
            :context="settingContext"
            @editing="editingSettings = $event"
            @navigate="rememberPosition()"
          />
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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { BookOpen, ChevronDown, ChevronUp, MapPin, Palette } from '@lucide/vue';
import { onThemeChange, readSavedTheme, saveTheme, themeOptions, type ThemeId } from '../theme';
import SettingWorkshop from '../SettingWorkshop.vue';
import {
  cloneNpcSnapshot,
  commitNpcLorePreview,
  createNpcLorePreview,
  isManagedNpcLoreEntry,
  NpcLoreConflictError,
  type NpcLorePreview,
} from './npc-lore';
import { useDataStore } from './store';

import PersonProfile from './components/PersonProfile.vue';
import NpcLorePreviewModal from './components/NpcLorePreviewModal.vue';

type TabId = 'overview' | 'protagonist' | 'npc';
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

const editingSettings = ref(false);
const settingContext = computed(() =>
  JSON.stringify({
    场景: data.value.当前场景,
    主角: data.value.主角.启用 ? data.value.主角.基础信息.姓名 : '',
    人物: npcEntries.value.map(([n]) => n),
  }),
);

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

watch([editingSettings, npcLorePreview], () => rememberPosition());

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
