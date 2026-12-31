import type { WorldEntry } from './world-building';

export type EditorScope = '世界' | '区域' | '个人';

export type OpeningDateSnapshot = {
  年: string;
  月: string;
  日: string;
};

export type ClothingSnapshot = {
  上装: string;
  下装: string;
  内衣: string;
  袜子: string;
  鞋子: string;
  配饰: string;
};

export type PrivateStatusSnapshot = Record<
  string,
  {
    外观描述: string;
    当前状态: string;
  }
>;

export type OpeningCharacterSnapshot = {
  姓名: string;
  性别: string;
  年龄: string;
  身高: string;
  体型: string;
  面容气质: string;
  身体特征: string;
  身份: string;
  关系定位: string;
  好感度: number;
  当前状态?: string;
  当前想法?: string;
  罩杯: string;
  性格主色: string;
  性格与声音: string;
  穿着: ClothingSnapshot;
  私密状态: PrivateStatusSnapshot;
};

export type OpeningFormSnapshot = {
  /** 保留旧方案字段名，现在只表示开场前编辑器是否已存在。 */
  让现实编辑器参与世界观生成: boolean;
  故事起始日期: OpeningDateSnapshot;
  世界设定: WorldEntry[];
  主角: {
    启用: boolean;
    性别: string;
    年龄: string;
    外貌: {
      身高: string;
      体型: string;
      面容气质: string;
      身体特征: string;
    };
    身份与位置: string;
    追求: string;
    性格主色: string;
    性格与声音: string;
    补充设定: string;
    当前状态?: string;
    穿着: ClothingSnapshot;
    私密状态: PrivateStatusSnapshot;
  };
  重要角色: OpeningCharacterSnapshot[];
  开局: {
    起始地点: { 一级区域: string; 二级区域: string; 三级地点: string };
    时间: { 时: string; 分: string };
    在场角色: number[];
    不安排配角?: boolean;
    初始情境: string;
  };
  现实编辑器: {
    知晓范围?: '无人知晓' | '仅主角' | '部分角色' | '所有人';
    其他知情人?: string;
    可见范围?: '仅主角可见' | '知情人可见' | '任何人都不可见';
    表现形式: string;
    可见与知晓: string;
    可修改范围: EditorScope[];
    常识同步: string;
    记忆保留: string;
    主角受影响: string;
    自主执行: string;
    限制与代价: string;
    自然语言修改: string;
  };
};

export type ChatLoreKind = 'world' | 'editor';

export type ChatLoreSpec = {
  kind: ChatLoreKind;
  name: string;
  content: string;
};

export const CHAT_LORE_NAMES = {
  world: '人间修订中｜本会话世界与叙事设定',
  editor: '人间修订中｜本会话现实编辑器设定',
} as const;

export type JsonPatchOperation = {
  op: 'replace';
  path: '/当前场景' | '/主角' | '/NPC序列' | '/现实编辑器' | '/生效规则';
  value: Record<string, unknown>;
};

export type OpeningPatchOptions = {
  protagonistName?: string;
};

/**
 * 编辑器页的开关只决定开场时是否首次出现，
 * 签发后的编辑器 Chat Lore 与 MVU 状态始终生效。
 */
export const REALITY_EDITOR_ENABLED = true;

const text = (value: unknown, fallback = ''): string => {
  const normalized = String(value ?? '').trim();
  return normalized || fallback;
};

const optionalText = (value: unknown): string => String(value ?? '').trim();

function list(value: unknown, fallback = ''): string {
  if (!Array.isArray(value) || value.length === 0) return fallback;
  return value.map(item => text(item)).join('、');
}

function section(title: string, rows: Array<[string, unknown]>): string {
  const filled = rows.filter(([, value]) => optionalText(value));
  return filled.length
    ? [`## ${title}`, ...filled.map(([label, value]) => `- ${label}：${text(value)}`)].join('\n')
    : '';
}

export function buildWorldChatLoreContent(snapshot: OpeningFormSnapshot): string {
  return [
    '# 本会话世界与开局设定',
    '这里记录玩家确认的世界背景。其余部分保持开放，本聊天的明确设定优先于通用默认。',
    '本条只约定世界与场景事实。正文写法遵循当前酒馆预设和玩家要求，剧情推进由玩家决定。',
    section(
      '世界设定',
      snapshot.世界设定.map(({ 标题, 内容 }) => [标题, 内容]),
    ),
    section('开局坐标', [
      ...Object.entries(snapshot.开局.起始地点),
      [
        '在场角色',
        snapshot.开局.在场角色
          .map(index => snapshot.重要角色[index]?.姓名.trim())
          .filter(Boolean)
          .join('、'),
      ],
      ['初始情境', snapshot.开局.初始情境],
    ]),
    '执行边界：本条不是变量树；开局坐标仅描述初始状态，后续地点、时间和人物动态以 MVU 为准。',
  ]
    .filter(Boolean)
    .join('\n\n');
}

// 旧方案继续使用原先的自由文本。新方案只把当前生效的选项交给正文和聊天世界书。
export function storyEditor(snapshot: OpeningFormSnapshot) {
  const { 知晓范围, 其他知情人, 可见范围, ...editor } = snapshot.现实编辑器;
  if (!知晓范围) return editor;
  if (知晓范围 === '无人知晓' || !snapshot.主角.启用) {
    return {
      ...editor,
      表现形式: '不在剧情中显现',
      记忆保留: !snapshot.主角.启用 && editor.记忆保留 === '只有主角保留' ? '修改前后都不保留' : editor.记忆保留,
      可见与知晓: '任何人都不可见。包括主角在内，所有角色都不知道编辑器存在。只有屏幕外的玩家可以修改规则。',
      自主执行: '禁止自行修改现实',
      限制与代价: '',
      自然语言修改: '',
    };
  }
  const who = 知晓范围 === '部分角色' ? (其他知情人?.trim() ? '主角和' + 其他知情人.trim() : '仅主角') : 知晓范围;
  const sight =
    可见范围 === '任何人都不可见'
      ? 可见范围
      : 可见范围 === '知情人可见' && who !== '仅主角'
        ? '所有知情人可见'
        : '仅主角可见';
  return {
    ...editor,
    表现形式: sight === '任何人都不可见' ? '无形接收主角指令' : editor.表现形式,
    可见与知晓: who + '知晓编辑器存在。' + sight + '。剧情中只有主角能下令。',
    自主执行: editor.自主执行 === 'D-完全禁止' ? '只在主角下令时修改现实，已有规则继续生效。' : editor.自主执行,
  };
}

export function buildEditorChatLoreContent(snapshot: OpeningFormSnapshot): string {
  const editor = storyEditor(snapshot);
  return [
    '# 本会话现实编辑器设定',
    '本条只记录当前聊天的现实编辑器固定机制、可见边界、限制与玩家签发约定；运行中的显现状态和最近反馈只保存在 MVU 的 /现实编辑器。',
    section('出现与边界', [
      ['表现形式', editor.表现形式],
      ['可见、使用与知晓', editor.可见与知晓],
      ['可修改范围', list(editor.可修改范围)],
      ['常识同步', editor.常识同步],
      ['记忆保留', editor.记忆保留],
    ]),
    section('运行限制', [
      ['主角受影响', editor.主角受影响],
      ['自主执行', editor.自主执行],
      ['限制与代价', editor.限制与代价],
      ['自然语言修改', editor.自然语言修改],
    ]),
    '固定权限：玩家可以签发 /生效规则 中允许的世界、区域和个人规则；现实编辑器自身的权限与卸载边界不接受改写。',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildChatLoreSpecs(snapshot: OpeningFormSnapshot): ChatLoreSpec[] {
  return [
    { kind: 'world', name: CHAT_LORE_NAMES.world, content: buildWorldChatLoreContent(snapshot) },
    { kind: 'editor', name: CHAT_LORE_NAMES.editor, content: buildEditorChatLoreContent(snapshot) },
  ];
}

function parseAge(value: string): number {
  const normalized = optionalText(value);
  if (!/^\d{1,3}$/.test(normalized)) return -1;
  const age = Number(normalized);
  return age >= 0 && age <= 200 ? age : -1;
}

export function parseOpeningDate(value: OpeningDateSnapshot): { 年: number; 月: number; 日: number } | null {
  const parts = [value.年, value.月, value.日].map(part => optionalText(part));
  if (parts.some(part => !/^\d+$/.test(part))) return null;
  const [年, 月, 日] = parts.map(Number);
  if (年 < 1 || 年 > 9999 || 月 < 1 || 月 > 12 || 日 < 1 || 日 > 31) return null;
  const leap = 年 % 4 === 0 && (年 % 100 !== 0 || 年 % 400 === 0);
  if (日 > [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][月 - 1]) return null;
  return { 年, 月, 日 };
}

export function isOpeningDateComplete(value: OpeningDateSnapshot): boolean {
  return parseOpeningDate(value) !== null;
}

export function isOpeningLocationComplete(value: OpeningFormSnapshot['开局']['起始地点']): boolean {
  return Object.values(value).every(part => Boolean(part.trim()));
}

export function isOpeningTimeValid(value: OpeningFormSnapshot['开局']['时间']): boolean {
  if (!value.时.trim() && !value.分.trim()) return true;
  return /^\d{1,2}$/.test(value.时) && /^\d{1,2}$/.test(value.分) && Number(value.时) <= 23 && Number(value.分) <= 59;
}

/** 仅移除空文本、空容器；false 和 0 是有效设定。 */
export function filledSnapshot(value: unknown): any {
  if (typeof value === 'string') return value.trim() || undefined;
  if (Array.isArray(value)) {
    const items = value.map(filledSnapshot).filter(item => item !== undefined);
    return items.length ? items : undefined;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([key]) => key !== 'localId')
      .map(([key, item]) => [key, filledSnapshot(item)] as const)
      .filter(([, item]) => item !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value;
}

function emptyClothing(): ClothingSnapshot {
  return { 上装: '', 下装: '', 内衣: '', 袜子: '', 鞋子: '', 配饰: '无' };
}

function normalizeClothing(value: Partial<ClothingSnapshot> | null | undefined): ClothingSnapshot {
  return {
    上装: optionalText(value?.上装),
    下装: optionalText(value?.下装),
    内衣: optionalText(value?.内衣),
    袜子: optionalText(value?.袜子),
    鞋子: optionalText(value?.鞋子),
    配饰: optionalText(value?.配饰) || '无',
  };
}

function normalizePrivateStatus(value: unknown): PrivateStatusSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .map(([part, detail]) => {
        if (!part.trim() || !detail || typeof detail !== 'object' || Array.isArray(detail)) return null;
        const item = detail as Record<string, unknown>;
        return [part.trim(), { 外观描述: optionalText(item.外观描述), 当前状态: optionalText(item.当前状态) }] as const;
      })
      .filter((entry): entry is readonly [string, { 外观描述: string; 当前状态: string }] => entry !== null),
  );
}

function parseFavorability(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : 0;
}

function buildProtagonistState(snapshot: OpeningFormSnapshot, options: OpeningPatchOptions): Record<string, unknown> {
  const protagonist = snapshot.主角;
  if (!protagonist.启用) {
    return {
      启用: false,
      基础信息: { 姓名: '', 性别: '', 年龄: -1, 身份: '', 目标: '', 与编辑器关系: '' },
      外貌: { 身高: '', 体型: '', 面容气质: '', 身体特征: '' },
      性格: { 底色: '', 主色调: '' },
      补充设定: '',
      当前状态: '',
      穿着: emptyClothing(),
      私密状态: {},
    };
  }
  const age = parseAge(protagonist.年龄);
  return {
    启用: true,
    基础信息: {
      姓名: optionalText(options.protagonistName),
      性别: optionalText(protagonist.性别),
      年龄: age,
      身份: optionalText(protagonist.身份与位置),
      目标: optionalText(protagonist.追求),
      与编辑器关系: '按本会话现实编辑器设定进入',
    },
    外貌: {
      身高: optionalText(protagonist.外貌.身高),
      体型: optionalText(protagonist.外貌.体型),
      面容气质: optionalText(protagonist.外貌.面容气质),
      身体特征: optionalText(protagonist.外貌.身体特征),
    },
    性格: { 底色: optionalText(protagonist.性格与声音), 主色调: optionalText(protagonist.性格主色) },
    补充设定: optionalText(protagonist.补充设定),
    当前状态: optionalText(protagonist.当前状态),
    穿着: normalizeClothing(protagonist.穿着),
    私密状态: normalizePrivateStatus(protagonist.私密状态),
  };
}

function buildNpcState(character: OpeningCharacterSnapshot): Record<string, unknown> {
  const age = parseAge(character.年龄);
  return {
    基础信息: {
      姓名: optionalText(character.姓名),
      性别: optionalText(character.性别),
      年龄: age,
      身份: optionalText(character.身份),
      关系定位: optionalText(character.关系定位),
      好感度: parseFavorability(character.好感度),
    },
    外貌: {
      身高: optionalText(character.身高),
      罩杯: optionalText(character.罩杯) || '不适用',
      体型: optionalText(character.体型),
      面容气质: optionalText(character.面容气质),
      身体特征: optionalText(character.身体特征),
    },
    性格: { 底色: optionalText(character.性格与声音), 主色调: optionalText(character.性格主色) },
    当前状态: optionalText(character.当前状态),
    穿着: normalizeClothing(character.穿着),
    当前想法: optionalText(character.当前想法),
    私密状态: normalizePrivateStatus(character.私密状态),
  };
}

export function buildOpeningState(
  snapshot: OpeningFormSnapshot,
  options: OpeningPatchOptions = {},
): Record<string, unknown> {
  const grounding = snapshot.开局;
  return {
    当前场景: {
      地点: Object.fromEntries(Object.entries(grounding.起始地点).map(([key, value]) => [key, value.trim()])),
      日期: parseOpeningDate(snapshot.故事起始日期) ?? { 年: null, 月: null, 日: null },
      时间: {
        时: grounding.时间.时.trim() ? Number(grounding.时间.时) : null,
        分: grounding.时间.分.trim() ? Number(grounding.时间.分) : null,
      },
      摘要: optionalText(grounding.初始情境),
    },
    主角: buildProtagonistState(snapshot, options),
    NPC序列: Object.fromEntries(
      snapshot.重要角色
        .filter(character => optionalText(character.姓名))
        .map(character => [optionalText(character.姓名), buildNpcState(character)]),
    ),
    现实编辑器: {
      是否显现:
        !snapshot.现实编辑器.知晓范围 ||
        (snapshot.主角.启用 &&
          snapshot.现实编辑器.知晓范围 !== '无人知晓' &&
          snapshot.现实编辑器.可见范围 !== '任何人都不可见'),
      状态: '正常',
      最近反馈: '开场已签发，等待玩家提出第一项修改。',
    },
    生效规则: { 世界规则: {}, 区域规则: {}, 个人规则: {} },
  };
}

export function buildOpeningJsonPatch(
  snapshot: OpeningFormSnapshot,
  options: OpeningPatchOptions = {},
): JsonPatchOperation[] {
  const state = buildOpeningState(snapshot, options);
  return [
    { op: 'replace', path: '/当前场景', value: state.当前场景 as Record<string, unknown> },
    { op: 'replace', path: '/主角', value: state.主角 as Record<string, unknown> },
    { op: 'replace', path: '/NPC序列', value: state.NPC序列 as Record<string, unknown> },
    { op: 'replace', path: '/现实编辑器', value: state.现实编辑器 as Record<string, unknown> },
    { op: 'replace', path: '/生效规则', value: state.生效规则 as Record<string, unknown> },
  ];
}

export function buildOpeningUpdateVariable(snapshot: OpeningFormSnapshot, options: OpeningPatchOptions = {}): string {
  const patch = buildOpeningJsonPatch(snapshot, options);
  return [
    '<UpdateVariable>',
    '<Analysis>开场签发：写入当前场景、主角、NPC序列、现实编辑器动态状态和生效规则初值；现实编辑器保持生效。</Analysis>',
    '<JSONPatch>',
    JSON.stringify(patch, null, 2),
    '</JSONPatch>',
    '</UpdateVariable>',
  ].join('\n');
}

export function appendOpeningUpdateVariable(narrative: string, updateVariable: string): string {
  const cleanNarrative = narrative.replace(/<StatusPlaceHolderImpl\s*\/>/gi, '').trim();
  return `${cleanNarrative}\n\n${updateVariable.trim()}\n<StatusPlaceHolderImpl/>`;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const OPENING_ROOTS = ['当前场景', '主角', 'NPC序列', '现实编辑器', '生效规则'] as const;

export function normalizeOpeningMvuData<T extends Record<string, any>>(oldData: T): T {
  const statData = oldData.stat_data ?? {};
  const legacyEditor = statData.现实编辑器 ?? {};
  return {
    ...clone(oldData),
    stat_data: {
      当前场景: statData.当前场景 ?? {},
      主角: statData.主角 ?? {},
      NPC序列: statData.NPC序列 ?? {},
      现实编辑器: legacyEditor,
      生效规则: statData.生效规则 ?? legacyEditor.生效规则 ?? {},
    },
  };
}

export function applyOpeningPatchToMvuData(oldData: Record<string, any>, finalMessage: string): Record<string, any> {
  const block = finalMessage.match(
    /<UpdateVariable>[\s\S]*?<JSONPatch>\s*([\s\S]*?)\s*<\/JSONPatch>[\s\S]*?<\/UpdateVariable>/i,
  );
  if (!block) throw new Error('缺少 UpdateVariable JSONPatch');
  const operations = JSON.parse(block[1]) as JsonPatchOperation[];
  const next = clone(oldData);
  next.stat_data ??= {};
  for (const root of Object.keys(next.stat_data)) {
    if (!(OPENING_ROOTS as readonly string[]).includes(root)) delete next.stat_data[root];
  }
  for (const operation of operations) {
    if (operation.op !== 'replace') throw new Error(`测试适配器不支持操作：${operation.op}`);
    const root = operation.path.slice(1);
    next.stat_data[root] = clone(operation.value);
  }
  return next;
}
