import { z } from 'zod';
import { settingListSchema } from '../settings';
import type { OpeningFormSnapshot } from './opening';
import { worldEntrySchema } from './world-building';

export const OPENING_PLAN_SCHEMA_VERSION = 6 as const;
export const OPENING_PLAN_STORAGE_KEY = '人间修订中:开场配置方案库:v6';
export const V5_OPENING_PLAN_STORAGE_KEY = '人间修订中:开场配置方案库:v5';
export const V4_OPENING_PLAN_STORAGE_KEY = '人间修订中:开场配置方案库:v4';
export const V3_OPENING_PLAN_STORAGE_KEY = '人间修订中:开场配置方案库:v3';
export const LEGACY_OPENING_PLAN_STORAGE_KEY = '人间修订中:开场配置方案库:v1';
export const PREVIOUS_OPENING_PLAN_STORAGE_KEY = '人间修订中:开场配置方案库:v2';
export const OPENING_PLAN_STORAGE_KEYS = [
  OPENING_PLAN_STORAGE_KEY,
  V5_OPENING_PLAN_STORAGE_KEY,
  V4_OPENING_PLAN_STORAGE_KEY,
  V3_OPENING_PLAN_STORAGE_KEY,
  PREVIOUS_OPENING_PLAN_STORAGE_KEY,
  LEGACY_OPENING_PLAN_STORAGE_KEY,
];
const MAX_PLANS = 100;
const MAX_TEXT_LENGTH = 16000;

const textField = z.string().max(MAX_TEXT_LENGTH);
const dateYearField = z.string().regex(/^\d{0,4}$/, '年份只能包含 0-4 位数字');
const datePartField = z.string().regex(/^\d{0,2}$/, '月份和日期只能包含 0-2 位数字');
const clothingSchema = z
  .object({
    上装: textField,
    下装: textField,
    内衣: textField,
    袜子: textField,
    鞋子: textField,
    配饰: textField,
  })
  .strict();
const privateStatusSchema = z
  .record(
    z.string().max(80),
    z
      .object({
        外观描述: textField,
        当前状态: textField,
      })
      .strict(),
  )
  .refine(value => Object.keys(value).length <= 64, '动态部位数量不能超过 64 个');

const openingDateSchema = z.object({ 年: dateYearField, 月: datePartField, 日: datePartField }).strict();

const openingCharacterSchema = z
  .object({
    姓名: textField,
    性别: textField,
    年龄: textField,
    身高: textField,
    体型: textField,
    面容气质: textField,
    身体特征: textField,
    身份: textField,
    关系定位: textField,
    当前状态: textField.optional(),
    当前想法: textField.optional(),
    好感度: z.number().int().min(0).max(100),
    罩杯: textField,
    性格主色: textField,
    性格与声音: textField,
    穿着: clothingSchema,
    私密状态: privateStatusSchema,
  })
  .strict();

export const openingFormSnapshotSchema = z
  .object({
    让现实编辑器参与世界观生成: z.boolean(),
    故事起始日期: openingDateSchema,
    构建设定: settingListSchema.default([]),
    世界设定: z
      .array(worldEntrySchema)
      .refine(entries => new Set(entries.map(entry => entry.标题)).size === entries.length, '世界设定不能重名'),
    主角: z
      .object({
        启用: z.boolean(),
        性别: textField,
        年龄: textField,
        外貌: z
          .object({
            身高: textField,
            体型: textField,
            面容气质: textField,
            身体特征: textField,
          })
          .strict(),
        身份与位置: textField,
        追求: textField,
        性格主色: textField,
        性格与声音: textField,
        补充设定: textField,
        当前状态: textField.optional(), // 兼容旧方案，读取后丢弃
        穿着: clothingSchema,
        私密状态: privateStatusSchema,
      })
      .strict()
      .transform(({ 当前状态: _removed, ...protagonist }) => protagonist),
    重要角色: z.array(openingCharacterSchema).max(32),
    开局: z
      .object({
        起始地点: z.object({ 一级区域: textField, 二级区域: textField, 三级地点: textField }).strict(),
        时间: z.object({ 时: datePartField, 分: datePartField }).strict(),
        在场角色: z.array(z.number().int().min(0).max(31)).max(32),
        不安排配角: z.boolean().optional(),
        初始情境: textField,
      })
      .strict(),
    现实编辑器: z
      .object({
        知晓范围: z.enum(['无人知晓', '仅主角', '部分角色', '所有人']).optional(),
        其他知情人: textField.optional(),
        可见范围: z.enum(['仅主角可见', '知情人可见', '任何人都不可见']).optional(),
        表现形式: textField,
        可见与知晓: textField,
        常识同步: textField,
        记忆保留: textField,
        主角受影响: textField,
        自主执行: textField,
        限制与代价: textField,
        自然语言修改: textField,
      })
      .strict(),
  })
  .strict();

const isoDate = z.string().refine(value => !Number.isNaN(Date.parse(value)), '必须是可解析的日期时间');

export const openingPlanSchema = z
  .object({
    schemaVersion: z.literal(OPENING_PLAN_SCHEMA_VERSION),
    id: z.string().min(1).max(128),
    名称: z.string().trim().min(1, '方案名称不能为空').max(80),
    createdAt: isoDate,
    updatedAt: isoDate,
    摘要: z.string().max(240),
    表单快照: openingFormSnapshotSchema,
  })
  .strict();

const openingPlanLibrarySchema = z
  .object({
    schemaVersion: z.literal(OPENING_PLAN_SCHEMA_VERSION),
    plans: z.array(openingPlanSchema).max(MAX_PLANS),
  })
  .strict();

export type OpeningPlan = z.infer<typeof openingPlanSchema>;
export type OpeningPlanLibrary = z.infer<typeof openingPlanLibrarySchema>;

type RecordLike = Record<string, unknown>;
type Migration = (value: RecordLike) => RecordLike;

function asText(value: unknown): string {
  return String(value ?? '').trim();
}

function emptyClothing() {
  return { 上装: '', 下装: '', 内衣: '', 袜子: '', 鞋子: '', 配饰: '无' };
}

function mergeLegacySupplement(protagonist: RecordLike): string {
  return [asText(protagonist.处境与压力), asText(protagonist.补充设定)].filter(Boolean).join('\n');
}

function migrateOpeningFormSnapshotV1(value: unknown): RecordLike {
  const source = asRecord(value, 'v1 表单快照');
  const oldProtagonist = asRecord(source.主角, 'v1 主角');
  const oldCharacters = Array.isArray(source.重要角色) ? source.重要角色 : [];
  return {
    让现实编辑器参与世界观生成: Boolean(source.让现实编辑器参与世界观生成),
    故事起始日期: { 年: '', 月: '', 日: '' },
    体验与叙事方向: source.体验与叙事方向 ?? {},
    世界与故事骨架: source.世界与故事骨架 ?? {},
    主角: {
      启用: Boolean(oldProtagonist.启用),
      性别: oldProtagonist.性别 ?? '',
      年龄: oldProtagonist.年龄 ?? '',
      外貌: oldProtagonist.外貌 ?? {},
      身份与位置: oldProtagonist.身份与位置 ?? '',
      追求: oldProtagonist.追求 ?? '',
      性格主色: '',
      性格与声音: oldProtagonist.性格与声音 ?? '',
      补充设定: mergeLegacySupplement(oldProtagonist),
      穿着: emptyClothing(),
      私密状态: {},
    },
    重要角色: oldCharacters.map(character => {
      const oldCharacter =
        character && typeof character === 'object' && !Array.isArray(character) ? (character as RecordLike) : {};
      return {
        姓名: oldCharacter.姓名 ?? '',
        性别: oldCharacter.性别 ?? '',
        年龄: oldCharacter.年龄 ?? '',
        身高: oldCharacter.身高 ?? '',
        体型: oldCharacter.体型 ?? '',
        面容气质: oldCharacter.面容气质 ?? '',
        身体特征: oldCharacter.身体特征 ?? '',
        身份: '',
        关系定位: oldCharacter.关系定位 ?? '',
        好感度: 0,
        罩杯: '不适用',
        性格主色: '',
        性格与声音: oldCharacter.性格与声音 ?? '',
        穿着: emptyClothing(),
        私密状态: {},
      };
    }),
    世界落地与开场准备: source.世界落地与开场准备 ?? {},
    现实编辑器: source.现实编辑器 ?? {},
  };
}

function migrateOpeningPlanV1(value: RecordLike): RecordLike {
  return {
    ...value,
    schemaVersion: 2,
    表单快照: migrateOpeningFormSnapshotV1(value.表单快照),
  };
}

function asRecord(value: unknown, label: string): RecordLike {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}必须是 JSON 对象`);
  return value as RecordLike;
}

/**
 * 所有方案版本迁移集中在这里。新增 schemaVersion 时只扩展这张表，
 * 不把旧字段兼容逻辑散落到 UI 或 localStorage 读写路径。
 */
function migrateOpeningPlanV2(value: RecordLike): RecordLike {
  const old = asRecord(value.表单快照, 'v2 表单快照');
  const world = asRecord(old.世界与故事骨架, '旧世界骨架');
  const grounding = asRecord(old.世界落地与开场准备, '旧开场');
  const narrative = asRecord(old.体验与叙事方向, '旧叙事');
  const protagonist = asRecord(old.主角, '主角');
  const merge = (...values: unknown[]) => [...new Set(values.map(asText).filter(Boolean))].join('\n');
  const sections = {
    世界基础: {
      世界概况: asText(world.时代与舞台),
      底层规律: merge(world.世界规则, grounding.必要规则),
      地理生态与资源: '',
      居民与族群: '',
      技术与特殊力量: '',
    },
    社会生活: {
      权力与制度: '',
      经济与基础设施: '',
      文化信仰与价值观: '',
      日常生活: merge(world.社会后果, grounding.日常秩序),
    },
    历史与现状: { 关键历史: '', 当下局势: asText(world.核心矛盾与推进), 主要势力与关系: asText(grounding.组织势力) },
  };
  // 分隔只用于旧文件迁移；新版签发逐字段写入，绝不再次拆分名称。
  const parts = asText(grounding.起始地点)
    .split(/\s*(?:\/|／|>|＞|｜|·)\s*/)
    .filter(Boolean);
  const location =
    parts.length > 3
      ? [parts[0], parts[1], parts.slice(2).join(' / ')]
      : [...Array(3 - parts.length).fill(''), ...parts];
  return {
    ...value,
    schemaVersion: 3,
    表单快照: {
      让现实编辑器参与世界观生成: old.让现实编辑器参与世界观生成,
      故事起始日期: old.故事起始日期,
      ...sections,
      主角: { ...protagonist, 补充设定: merge(protagonist.补充设定, narrative.主角处境) },
      重要角色: old.重要角色,
      开局: {
        起始地点: { 一级区域: location[0], 二级区域: location[1], 三级地点: location[2] },
        时间: { 时: '', 分: '' },
        在场角色: [],
        初始情境: asText(grounding.当前矛盾与开场),
      },
      现实编辑器: old.现实编辑器,
    },
  };
}

function migrateOpeningPlanV3(value: RecordLike): RecordLike {
  const { 叙事偏好: _obsolete, ...snapshot } = asRecord(value.表单快照, 'v3 表单快照');
  return { ...value, schemaVersion: 4, 表单快照: snapshot };
}

// 旧版十二道题只用于读入存档，保留原题名和答案，不替玩家补齐留白。
const legacyWorldSchema = z.object({
  世界基础: z
    .object({
      世界概况: textField,
      底层规律: textField,
      地理生态与资源: textField,
      居民与族群: textField,
      技术与特殊力量: textField,
    })
    .strict(),
  社会生活: z
    .object({ 权力与制度: textField, 经济与基础设施: textField, 文化信仰与价值观: textField, 日常生活: textField })
    .strict(),
  历史与现状: z.object({ 关键历史: textField, 当下局势: textField, 主要势力与关系: textField }).strict(),
});
function migrateOpeningPlanV4(value: RecordLike): RecordLike {
  const old = asRecord(value.表单快照, 'v4 表单快照');
  const { 世界基础, 社会生活, 历史与现状, ...other } = old;
  const sections = legacyWorldSchema.parse({ 世界基础, 社会生活, 历史与现状 });
  const 世界设定 = Object.values(sections).flatMap(group =>
    Object.entries(group)
      .filter(([, content]) => content.trim())
      .map(([标题, 内容]) => ({ 标题, 内容 })),
  );
  return { ...value, schemaVersion: 5, 表单快照: { ...other, 世界设定 } };
}

const openingPlanMigrations: Record<number, Migration> = {
  1: migrateOpeningPlanV1,
  2: migrateOpeningPlanV2,
  3: migrateOpeningPlanV3,
  4: migrateOpeningPlanV4,
  5(value) {
    const snapshot = asRecord(value.表单快照, 'v5 表单快照');
    const { 可修改范围: _scope, ...editor } = asRecord(snapshot.现实编辑器, 'v5 编辑器');
    return {
      ...value,
      schemaVersion: 6,
      表单快照: { ...snapshot, 现实编辑器: editor, 构建设定: snapshot.构建设定 ?? [] },
    };
  },
};
const openingPlanLibraryMigrations: Record<number, Migration> = {
  1: migratePlanLibrary,
  2: migratePlanLibrary,
  3: migratePlanLibrary,
  4: migratePlanLibrary,
  5: migratePlanLibrary,
};

function migratePlanLibrary(value: RecordLike): RecordLike {
  if (!Array.isArray(value.plans)) throw new Error('方案库缺少方案列表');
  return { ...value, schemaVersion: OPENING_PLAN_SCHEMA_VERSION, plans: value.plans.map(migrateOpeningPlanPayload) };
}

function migrateVersioned(value: unknown, label: string, migrations: Record<number, Migration>): RecordLike {
  let record = asRecord(value, label);
  let version = record.schemaVersion;
  if (typeof version !== 'number') throw new Error(`${label}缺少 schemaVersion`);
  if (version > OPENING_PLAN_SCHEMA_VERSION) throw new Error(`${label}的 schemaVersion=${version} 暂不支持`);
  while (version < OPENING_PLAN_SCHEMA_VERSION) {
    const migrate = migrations[version];
    if (!migrate) throw new Error(`${label}的 schemaVersion=${version} 暂不支持`);
    record = migrate(record);
    version = record.schemaVersion;
    if (typeof version !== 'number' || version <= 0) throw new Error(`${label}迁移后缺少有效 schemaVersion`);
  }
  return record;
}

export function migrateOpeningPlanPayload(value: unknown): unknown {
  return migrateVersioned(value, '方案文件', openingPlanMigrations);
}

export function migrateOpeningPlanLibraryPayload(value: unknown): unknown {
  return migrateVersioned(value, '方案库', openingPlanLibraryMigrations);
}

export function parseOpeningFormSnapshot(value: unknown): OpeningFormSnapshot {
  return openingFormSnapshotSchema.parse(value) as OpeningFormSnapshot;
}

export function parseOpeningPlan(value: unknown): OpeningPlan {
  return openingPlanSchema.parse(migrateOpeningPlanPayload(value));
}

export function parseOpeningPlanJson(json: string): OpeningPlan {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error('文件不是有效的 JSON');
  }
  return parseOpeningPlan(value);
}

export function serializeOpeningPlan(value: OpeningPlan): string {
  return JSON.stringify(parseOpeningPlan(value), null, 2);
}

export function normalizeOpeningPlanName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function findOpeningPlanByName(plans: readonly OpeningPlan[], name: string): OpeningPlan | undefined {
  const normalized = normalizeOpeningPlanName(name);
  return plans.find(plan => normalizeOpeningPlanName(plan.名称) === normalized);
}

export function findOpeningPlanById(plans: readonly OpeningPlan[], id: string): OpeningPlan | undefined {
  return plans.find(plan => plan.id === id);
}

function createOpeningPlanId(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  } catch {
    // 某些受限 iframe 只提供 localStorage，不提供 randomUUID，继续使用本地回退值。
  }
  return `opening-plan-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createOpeningPlan(
  name: string,
  summary: string,
  snapshot: OpeningFormSnapshot,
  now = new Date(),
): OpeningPlan {
  const normalizedName = normalizeOpeningPlanName(name);
  const timestamp = now.toISOString();
  return parseOpeningPlan({
    schemaVersion: OPENING_PLAN_SCHEMA_VERSION,
    id: createOpeningPlanId(),
    名称: normalizedName,
    createdAt: timestamp,
    updatedAt: timestamp,
    摘要: summary.trim(),
    表单快照: parseOpeningFormSnapshot(snapshot),
  });
}

export function cloneOpeningPlanWithNewId(plan: OpeningPlan): OpeningPlan {
  return parseOpeningPlan({ ...plan, id: createOpeningPlanId() });
}

function getBrowserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function parseOpeningPlanLibraryPayload(value: unknown): OpeningPlan[] {
  const migrated = migrateOpeningPlanLibraryPayload(value);
  return openingPlanLibrarySchema.parse(migrated).plans;
}

function writeOpeningPlanLibraryPayload(storage: Storage, plans: readonly OpeningPlan[]): OpeningPlan[] {
  const validatedPlans = plans.map(parseOpeningPlan);
  const payload = openingPlanLibrarySchema.parse({
    schemaVersion: OPENING_PLAN_SCHEMA_VERSION,
    plans: validatedPlans,
  });
  storage.setItem(OPENING_PLAN_STORAGE_KEY, JSON.stringify(payload));
  return validatedPlans;
}

export function readOpeningPlans(storage: Storage | null = getBrowserStorage()): OpeningPlan[] {
  if (!storage) return [];
  for (const key of OPENING_PLAN_STORAGE_KEYS) {
    const raw = storage.getItem(key);
    if (!raw) continue;
    try {
      // 读取旧库只在内存中转换，玩家主动保存时才写入新库，保留旧版原件。
      return parseOpeningPlanLibraryPayload(JSON.parse(raw));
    } catch (error) {
      console.warn(`[人间修订中·世界配置] 本地方案库读取失败：${key}`, error);
    }
  }
  return [];
}

export function writeOpeningPlans(
  plans: readonly OpeningPlan[],
  storage: Storage | null = getBrowserStorage(),
): OpeningPlan[] {
  if (!storage) throw new Error('当前环境无法使用人间修订中的本地方案库');
  return writeOpeningPlanLibraryPayload(storage, plans);
}

export function formatOpeningPlanError(error: unknown): string {
  if (error instanceof z.ZodError) {
    const firstIssues = error.issues.slice(0, 3).map(issue => {
      const path = issue.path.length ? issue.path.join('.') : '根对象';
      return `${path}：${issue.message}`;
    });
    return firstIssues.join('；');
  }
  return error instanceof Error ? error.message : String(error);
}
