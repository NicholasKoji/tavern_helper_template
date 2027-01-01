import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import lodash from 'lodash';
import YAML from 'yaml';
import {
  applyOpeningPatchToMvuData,
  appendOpeningUpdateVariable,
  buildChatLoreSpecs,
  buildOpeningJsonPatch,
  REALITY_EDITOR_ENABLED,
  buildOpeningState,
  buildOpeningUpdateVariable,
  normalizeOpeningMvuData,
  parseAge,
  type OpeningFormSnapshot,
} from '../src/人间修订中/界面/世界配置/opening';
import {
  openingInputError,
  parseScenes,
  sceneComplete,
  withOpeningScene,
} from '../src/人间修订中/界面/世界配置/opening-scenes';
import {
  commitCurrentChatLore,
  rollbackChatLoreMutation,
  verifyChatLoreMutation,
  upsertChatLoreEntries,
} from '../src/人间修订中/界面/世界配置/chat-lore';

import {
  createOpeningPlan,
  parseOpeningPlanJson,
  serializeOpeningPlan,
  readOpeningPlans,
  writeOpeningPlans,
  V5_OPENING_PLAN_STORAGE_KEY,
  V4_OPENING_PLAN_STORAGE_KEY,
  V3_OPENING_PLAN_STORAGE_KEY,
  OPENING_PLAN_STORAGE_KEY,
  PREVIOUS_OPENING_PLAN_STORAGE_KEY,
  LEGACY_OPENING_PLAN_STORAGE_KEY,
  parseOpeningPlan,
} from '../src/人间修订中/界面/世界配置/opening-plans';

import { privateStatusPartsForGender } from '../src/人间修订中/界面/private-status';
import { reviseWorld } from '../src/人间修订中/界面/世界配置/world-building';
import { castContext, parseCast, selectCast } from '../src/人间修订中/界面/世界配置/character-creation';

import { blankSetting, openingClues, reviseSetting } from '../src/人间修订中/界面/settings';
import {
  mergeSettings,
  readSettings,
  groupsMatch,
  loadSettings,
  saveSetting,
} from '../src/人间修订中/界面/setting-lore';

const legacySnapshot = {
  让现实编辑器参与世界观生成: true,
  体验与叙事方向: {
    故事体验: '在一座会记住每次选择的城市里调查失踪案',
    主角处境: '刚接手一间濒临停业的旧书店',
    冲突与成长: '在真相和安稳生活之间作出选择',
    叙事视角: '第三人称限定',
    文风: '细腻写实',
  },
  世界与故事骨架: {
    世界规则: '城市的公共记录会在午夜自动重排',
    时代与舞台: '近未来沿海城市',
    社会后果: '人们习惯在日落前核对身份记录',
    核心矛盾与推进: '失踪者的记录仍在持续更新',
  },
  主角: {
    启用: true,
    性别: '女',
    年龄: '28',
    外貌: { 身高: '168cm', 体型: '清瘦', 面容气质: '眼神疲惫', 身体特征: '左手有旧墨渍' },
    身份与位置: '旧书店店主',
    追求: '找到失踪的姐姐',
    处境与压力: '店铺即将被收回',
    性格与声音: '谨慎、擅长观察细节',
    补充设定: '不轻易向陌生人求助',
  },
  重要角色: [
    {
      姓名: '林澈',
      性别: '男',
      年龄: '31',
      身高: '182cm',
      体型: '修长',
      面容气质: '说话很慢',
      身体特征: '右眉有疤',
      关系定位: '档案馆调查员',
      欲望与压力: '想保护自己的调查资格',
      性格与声音: '克制、直白',
      当前关联: '带来一份异常档案',
    },
  ],
  世界落地与开场准备: {
    起始地点: '东港 / 旧城区 / 雾灯旧书店',
    日常秩序: '所有人出门前都核对记录',
    组织势力: '市政档案馆和旧城区商会',
    必要规则: '午夜后不得修改纸质档案',
    当前矛盾与开场: '姐姐的失踪记录在店门口更新为明天',
  },
  现实编辑器: {
    表现形式: '悬浮面板',
    可见与知晓: '只有玩家与主角可见',
    可修改范围: ['世界', '区域'],
    常识同步: '渐进同步',
    记忆保留: '只有主角保留',
    主角受影响: '是',
    自主执行: 'D-完全禁止',
    限制与代价: '每次修改都要留下可追溯的反馈',
    自然语言修改: '玩家说出明确目标后才提出规则草案',
  },
};

const snapshot: OpeningFormSnapshot = parseOpeningPlan({
  schemaVersion: 1,
  id: 'legacy-test',
  名称: '旧方案',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  摘要: '',
  表单快照: legacySnapshot,
}).表单快照;

// Opening form contracts: blanks, structured locations, selection/time and migration.
const sparse = structuredClone(snapshot);
sparse.世界设定 = [];
sparse.开局.初始情境 = '';
sparse.开局.起始地点 = { 一级区域: ' A / B ', 二级区域: ' 东区·北侧 ', 三级地点: ' 房间 > 里间 ' };
sparse.开局.时间 = { 时: '0', 分: '05' };
sparse.开局.在场角色 = [0];
const sparseLore = buildChatLoreSpecs(sparse)[0].content;
assert.doesNotMatch(sparseLore, /未填写|未设定|## 世界基础|## 社会生活|## 历史与现状|## 叙事偏好/);
assert.match(sparseLore, /在场角色：林澈/);
const sparseState = buildOpeningState(sparse) as any;
assert.deepEqual(sparseState.当前场景.地点, { 一级区域: 'A / B', 二级区域: '东区·北侧', 三级地点: '房间 > 里间' });
assert.deepEqual(sparseState.当前场景.时间, { 时: 0, 分: 5 });
assert.ok(!('摘要' in sparseState.当前场景));
assert.ok(!('最近反馈' in sparseState.现实编辑器));
const plan = createOpeningPlan('开场回读', '', sparse, new Date('2026-01-01T00:00:00Z'));
assert.equal(plan.schemaVersion, 6);
assert.deepEqual(snapshot.构建设定, []);
assert.ok(!('可修改范围' in snapshot.现实编辑器));
const { 构建设定: _groups, ...oldSnapshot } = sparse;
const v5Plan = {
  ...plan,
  schemaVersion: 5,
  表单快照: { ...oldSnapshot, 现实编辑器: { ...sparse.现实编辑器, 可修改范围: ['区域'] } },
};
assert.deepEqual(parseOpeningPlan(v5Plan), plan);
assert.ok(!('叙事偏好' in snapshot));
assert.ok(snapshot.主角.补充设定.includes(legacySnapshot.体验与叙事方向.主角处境));
const { 世界设定: _world, ...base } = sparse;
const oldFields = {
  世界基础: { 世界概况: '', 底层规律: '', 地理生态与资源: '', 居民与族群: '', 技术与特殊力量: '' },
  社会生活: { 权力与制度: '', 经济与基础设施: '', 文化信仰与价值观: '', 日常生活: '' },
  历史与现状: { 关键历史: '', 当下局势: '', 主要势力与关系: '' },
};
const v4Plan = {
  ...plan,
  schemaVersion: 4,
  表单快照: {
    ...base,
    ...oldFields,
    世界基础: { ...oldFields.世界基础, 世界概况: '海边小镇', 底层规律: '无' },
    历史与现状: { ...oldFields.历史与现状, 关键历史: '旧渡口停航' },
  },
};
const converted = parseOpeningPlan(v4Plan);
assert.deepEqual(converted.表单快照.世界设定, [
  { 标题: '世界概况', 内容: '海边小镇' },
  { 标题: '底层规律', 内容: '无' },
  { 标题: '关键历史', 内容: '旧渡口停航' },
]);
const v3Plan = {
  ...plan,
  schemaVersion: 3,
  表单快照: {
    ...base,
    ...oldFields,
    叙事偏好: { 叙事视角: '第一人称', 文风: '旧文风', 节奏: '旧节奏', 体验倾向: '旧倾向' },
  },
};
assert.deepEqual(parseOpeningPlanJson(JSON.stringify(v3Plan)), plan);
assert.doesNotMatch(
  buildChatLoreSpecs(parseOpeningPlan(v3Plan).表单快照)[0].content,
  /叙事偏好|第一人称|旧文风|旧节奏|旧倾向/,
);
assert.deepEqual(parseOpeningPlanJson(serializeOpeningPlan(plan)), plan);
const v2Snapshot = {
  ...legacySnapshot,
  主角: snapshot.主角,
  重要角色: snapshot.重要角色,
  故事起始日期: { 年: '1995', 月: '6', 日: '8' },
};
const v2Plan = { ...plan, schemaVersion: 2, 表单快照: v2Snapshot };
const migrated = parseOpeningPlan(v2Plan);
assert.deepEqual(migrated.表单快照.故事起始日期, v2Snapshot.故事起始日期);
assert.equal(
  migrated.表单快照.世界设定.find(e => e.标题 === '世界概况')?.内容,
  legacySnapshot.世界与故事骨架.时代与舞台,
);
assert.deepEqual(migrated.表单快照.开局.起始地点, { 一级区域: '东港', 二级区域: '旧城区', 三级地点: '雾灯旧书店' });
assert.deepEqual(migrated.表单快照.现实编辑器, snapshot.现实编辑器);
assert.deepEqual(migrated.表单快照.重要角色, snapshot.重要角色);
assert.equal('体验与叙事方向' in migrated.表单快照, false);
for (const [key, version, payload] of [
  [V5_OPENING_PLAN_STORAGE_KEY, 5, v5Plan],
  [V4_OPENING_PLAN_STORAGE_KEY, 4, v4Plan],
  [V3_OPENING_PLAN_STORAGE_KEY, 3, v3Plan],
  [PREVIOUS_OPENING_PLAN_STORAGE_KEY, 2, v2Plan],
  [LEGACY_OPENING_PLAN_STORAGE_KEY, 1, { ...plan, schemaVersion: 1, 表单快照: legacySnapshot }],
] as const) {
  const entries = new Map<string, string>([[key, JSON.stringify({ schemaVersion: version, plans: [payload] })]]);
  const storage = {
    getItem: (name: string) => entries.get(name) ?? null,
    setItem: (name: string, value: string) => entries.set(name, value),
  } as Storage;
  const loaded = readOpeningPlans(storage);
  assert.equal(loaded[0].schemaVersion, 6);
  assert.ok(!('叙事偏好' in loaded[0].表单快照));
  assert.equal(entries.has(OPENING_PLAN_STORAGE_KEY), false, 'opening a preview leaves storage alone');
  writeOpeningPlans(loaded, storage);
  assert.doesNotMatch(entries.get(OPENING_PLAN_STORAGE_KEY)!, /叙事偏好|旧文风|旧节奏|旧倾向/);
  assert.equal(
    entries.get(key),
    JSON.stringify({ schemaVersion: version, plans: [payload] }),
    'preserve the old library',
  );
}
assert.throws(() => parseOpeningPlan({ ...plan, schemaVersion: 99 }));
const original = converted.表单快照.世界设定;
const turn = {
  回应: '从港口说起。',
  追问: '以前呢？',
  方向: ['先聊学校', '以前有船'],
  改动: [
    { 操作: '删除', 编号: 1, 标题: '', 内容: '' },
    { 操作: '改写', 编号: 3, 标题: '旧渡口', 内容: '二十年前停航' },
    { 操作: '新增', 编号: 0, 标题: '退潮课', 内容: '每个孩子都能看懂潮汐。' },
  ],
};
const revised = reviseWorld(original, turn);
assert.deepEqual(
  revised.entries.map(e => e.标题),
  ['底层规律', '旧渡口', '退潮课'],
);
assert.throws(() => reviseWorld(original, { ...turn, 改动: [...turn.改动, turn.改动[1]] }));
assert.throws(() => reviseWorld(original, { ...turn, 改动: [{ ...turn.改动[0], 编号: 17 }] }));
assert.equal(original[0].标题, '世界概况');
const worldPlan = createOpeningPlan('测试世界', '', { ...sparse, 世界设定: revised.entries });
const lore = buildChatLoreSpecs(parseOpeningPlanJson(serializeOpeningPlan(worldPlan)).表单快照)[0].content;
assert.match(lore, /退潮课：每个孩子都能看懂潮汐/);
assert.doesNotMatch(lore, /先聊学校|以前呢|海边小镇/);
console.log('World edits, lore and v1-v5 plan migration: PASS');

const noHero = castContext({ ...snapshot, 主角: { ...snapshot.主角, 启用: false } }, '不要带入');
assert.equal(noHero.主角, null);
const candidate = (姓名: string) => ({
  姓名,
  年龄: '34岁',
  性别: '男',
  身份: '木工',
  关系定位: '替街坊修家具',
  好感度: 26,
  性格主色: '沉稳',
  性格与声音: '说话不紧不慢',
  当前状态: '在等货款',
  当前想法: '得先把账本找出来',
  身高: '176cm',
  体型: '健壮',
  面容气质: '短发',
  身体特征: '掌心粗糙',
  罩杯: '不适用',
  穿着: { 上装: '棉衫', 下装: '工装裤', 内衣: '棉质', 袜子: '白袜', 鞋子: '皮鞋', 配饰: '无' },
});
const castData = {
  人物: [candidate('赵青'), candidate('黄浩'), candidate('林星')],
  同批关系: [{ 甲: '赵青', 乙: '黄浩', 关系: '黄浩是赵青的徒弟。' }],
};
const batch = parseCast(castData, noHero, 3);
assert.equal(batch.人物[0].好感度, 0);
assert.equal(selectCast(batch, ['赵青'])[0].关系定位, '替街坊修家具');
assert.throws(() => parseCast({ ...castData, 人物: [candidate('林澈')] }, noHero, 1));
assert.throws(() => parseCast({ ...castData, 人物: [{}] }, noHero, 1));
assert.throws(() => parseCast({ ...castData, 同批关系: [{ 甲: '不存在', 乙: '赵青', 关系: '邻居' }] }, noHero, 3));
const chosen = selectCast(batch, ['赵青', '黄浩']);
const withCast = createOpeningPlan('旧街', '', {
  ...snapshot,
  主角: { ...snapshot.主角, 启用: true },
  重要角色: chosen,
});
const castState = buildOpeningState(parseOpeningPlanJson(serializeOpeningPlan(withCast)).表单快照) as any;
assert.deepEqual(Object.keys(castState.NPC序列), ['赵青', '黄浩']);
assert.ok(!('当前状态' in castState.主角));
const legacyCast = structuredClone(withCast);
Object.assign(legacyCast.表单快照.主角, { 当前状态: '刚回老街' });
assert.ok(!('当前状态' in parseOpeningPlan(legacyCast).表单快照.主角));
for (const npc of Object.values(castState.NPC序列) as any[]) {
  assert.equal(npc.基础信息.年龄, 34);
  assert.match(npc.基础信息.关系定位, /黄浩是赵青的徒弟/);
  assert.equal(npc.当前状态, '在等货款');
  assert.equal(npc.当前想法, '得先把账本找出来');
  assert.equal(npc.性格.底色, '说话不紧不慢');
  assert.equal(npc.穿着.上装, '棉衫');
  assert.equal(npc.外貌.身高, '176cm');
  assert.deepEqual(npc.私密状态, {});
}
console.log('Character choices, relationships and plan to MVU: PASS');

const partial = structuredClone(withCast.表单快照);
partial.故事起始日期 = { 年: '1996', 月: '', 日: '' };
partial.开局 = {
  时间: { 时: '0', 分: '' },
  起始地点: { 一级区域: '', 二级区域: '', 三级地点: '店里' },
  在场角色: [],
  初始情境: '老街重逢',
};
const sceneDraft = {
  标题: '那批货',
  年: '2024',
  月: 2,
  日: '29',
  时: '14',
  分: '05',
  一级区域: '南川市',
  二级区域: '西街',
  三级地点: '小店',
  在场角色: ['黄浩'],
  初始情境: '黄浩站在柜台后，把货单推过来。',
};
const [selected] = parseScenes({ 候选: [sceneDraft] }, partial, 1);
const resolved = withOpeningScene(partial, selected);
assert.equal(sceneComplete(resolved), true);
assert.equal(partial.开局.初始情境, '老街重逢');
assert.deepEqual(resolved.开局.在场角色, [1]);
assert.deepEqual(buildOpeningState(resolved).当前场景, {
  日期: { 年: 1996, 月: 2, 日: 29 },
  时间: { 时: 0, 分: 5 },
  地点: { 一级区域: '南川市', 二级区域: '西街', 三级地点: '店里' },
});
assert.match(buildChatLoreSpecs(resolved)[0].content, /在场角色：黄浩/);
assert.throws(() => parseScenes({ 候选: [sceneDraft] }, partial, 3));
assert.throws(() => parseScenes({ 候选: [{ ...sceneDraft, 在场角色: ['陌生人'] }] }, partial, 1), /未登记/);
partial.开局.不安排配角 = true;
assert.throws(() => parseScenes({ 候选: [sceneDraft] }, partial, 1), /指定的在场人物/);
partial.故事起始日期 = { 年: '1900', 月: '2', 日: '29' };
assert.match(openingInputError(partial), /日期/);
assert.throws(() => parseScenes({ 候选: [{ ...sceneDraft, 在场角色: [] }] }, partial, 1), /日期/);
console.log('Opening scene selection, partial constraints, calendar and MVU: PASS');

const specs = buildChatLoreSpecs(snapshot);
assert.deepEqual(
  specs.map(spec => spec.name),
  ['人间修订中｜本会话世界与叙事设定', '人间修订中｜本会话现实编辑器设定'],
);
assert.match(specs[0].content, /近未来沿海城市/);
assert.match(specs[1].content, /每次修改都要留下可追溯的反馈/);

const closedSnapshot: OpeningFormSnapshot = {
  ...snapshot,
  让现实编辑器参与世界观生成: false,
};
const closedSpecs = buildChatLoreSpecs(closedSnapshot);
assert.equal(closedSpecs.length, 2);
assert.equal(closedSpecs[0].name, '人间修订中｜本会话世界与叙事设定');
assert.equal(closedSpecs[1].name, '人间修订中｜本会话现实编辑器设定');
assert.doesNotMatch(closedSpecs[0].content, /现实编辑器/);
assert.match(closedSpecs[1].content, /每次修改都要留下可追溯的反馈/);
assert.equal(REALITY_EDITOR_ENABLED, true);
assert.equal(buildOpeningState(closedSnapshot, { protagonistName: '玩家' }).现实编辑器.是否显现, true);
assert.equal(buildOpeningState(closedSnapshot, { protagonistName: '玩家' }).现实编辑器.状态, '正常');
assert.match(buildOpeningUpdateVariable(closedSnapshot), /设定由聊天世界书保存/);

const entries = upsertChatLoreEntries([], specs);
assert.equal(entries.length, 2);
assert.ok(entries.every(entry => entry.enabled && entry.probability === 100));
assert.ok(entries.every(entry => entry.strategy.type === 'constant' && entry.strategy.keys.length === 0));
assert.ok(entries.every(entry => entry.position.type === 'after_character_definition'));
assert.ok(entries.every(entry => entry.position.order === 14730));
assert.ok(entries.every(entry => entry.uid === undefined));
assert.deepEqual(
  entries.map(entry => entry.extra?.human_revision?.kind),
  ['world', 'editor'],
);
const disabledEntries = upsertChatLoreEntries(entries, [specs[0]]);
assert.deepEqual(
  disabledEntries.map(entry => entry.name),
  ['人间修订中｜本会话世界与叙事设定'],
);
const preservedUidEntries = upsertChatLoreEntries([{ ...entries[0], uid: 731 }], [specs[0]]);
assert.equal(preservedUidEntries[0].uid, 731);

const patch = buildOpeningJsonPatch(snapshot, { protagonistName: '玩家' });
assert.deepEqual(
  patch.map(operation => operation.path),
  ['/当前场景', '/主角', '/NPC序列', '/现实编辑器'],
);
assert.ok(patch.every(operation => operation.op === 'replace'));
const updateVariable = buildOpeningUpdateVariable(snapshot, { protagonistName: '玩家' });
assert.match(updateVariable, /<UpdateVariable>/);
assert.match(updateVariable, /<JSONPatch>/);
assert.ok(updateVariable.includes(JSON.stringify(patch, null, 2)));

const finalMessage = appendOpeningUpdateVariable('开场正文\\n<StatusPlaceHolderImpl/>', updateVariable);
assert.ok(finalMessage.indexOf('开场正文') < finalMessage.indexOf('<UpdateVariable>'));
assert.ok(finalMessage.endsWith('<StatusPlaceHolderImpl/>'));

// 模型漏掉占位符时，只补完整回复的显示层，原有占位符与首楼不重复渲染。
const regexes = YAML.parse(fs.readFileSync(path.resolve(__dirname, '../src/人间修订中/index.yaml'), 'utf8')).扩展字段
  .正则;
const fallback = regexes.find((item: any) => item.正则名称 === '[界面]补全状态栏占位');
assert.deepEqual(fallback.来源, { 用户输入: false, AI输出: true });
assert.deepEqual(fallback.作用于, { 仅格式显示: true, 仅格式提示词: false });
assert.ok(regexes.indexOf(fallback) < regexes.findIndex((item: any) => item.正则名称 === '[折叠]完整变量更新'));
const re = fallback.查找表达式;
const fillStatus = (msg: string) =>
  msg.replace(new RegExp(re.slice(1, re.lastIndexOf('/')), re.slice(re.lastIndexOf('/') + 1)), fallback.替换为);
for (const msg of ['<game>山路</game>', '桥头\n<UpdateVariable>[]</UpdateVariable>']) {
  assert.equal(fillStatus(msg), msg + '\n\n<StatusPlaceHolderImpl/>');
  assert.equal(fillStatus(fillStatus(msg)), fillStatus(msg));
}
for (const msg of ['<game>未完成', '<WorldConfigurator/>', finalMessage]) assert.equal(fillStatus(msg), msg);

const openingSource = fs.readFileSync(path.resolve(__dirname, '../src/人间修订中/界面/世界配置/opening.ts'), 'utf8');
assert.equal(/\bnew Date\s*\(/.test(openingSource), false);
const openingState = buildOpeningState(snapshot, { protagonistName: '玩家' });
assert.deepEqual(openingState.当前场景.日期, { 年: null, 月: null, 日: null });
assert.deepEqual(openingState.当前场景.时间, { 时: null, 分: null });

const worldConfigSource = fs.readFileSync(path.resolve(__dirname, '../src/人间修订中/界面/世界配置/App.vue'), 'utf8');
assert.match(
  worldConfigSource,
  /const updateVariable = buildOpeningUpdateVariable\(snapshot,\s*\{\s*protagonistName:\s*protagonistName\.value\s*\}\);/s,
);
const productionPersonaName = '生产路径当前人设';
const productionUpdateVariable = buildOpeningUpdateVariable(snapshot, {
  protagonistName: productionPersonaName,
});
assert.match(productionUpdateVariable, new RegExp(`姓名\\": \\"${productionPersonaName}\\"`));

const oldData = {
  initialized_lorebooks: { 旧世界书: [] },
  stat_data: {
    世界配置: { 世界观描述: '旧值' },
    当前场景: { 摘要: '旧摘要' },
    主角: { 启用: false, 当前状态: '旧状态' },
    NPC序列: {},
    现实编辑器: { 状态: '待机', 最近反馈: '旧反馈', 生效规则: { 世界规则: { 旧规则: '旧值' } } },
  },
};
const normalized = normalizeOpeningMvuData(oldData);
assert.ok(!('摘要' in normalized.stat_data.当前场景));
assert.ok(!('当前状态' in normalized.stat_data.主角));
assert.ok(!('最近反馈' in normalized.stat_data.现实编辑器));
const next = applyOpeningPatchToMvuData(normalized, finalMessage);
assert.deepEqual(Object.keys(next.stat_data).sort(), ['NPC序列', '主角', '当前场景', '现实编辑器']);
assert.deepEqual(next.stat_data, buildOpeningState(snapshot, { protagonistName: '玩家' }));
assert.equal(next.stat_data.当前场景.地点.三级地点, '雾灯旧书店');
assert.equal(next.stat_data.主角.基础信息.姓名, '玩家');
assert.equal(next.stat_data.NPC序列.林澈.基础信息.姓名, '林澈');
assert.equal(next.stat_data.现实编辑器.是否显现, true);
assert.ok(!('生效规则' in next.stat_data));
const idea = {
  名称: '山村',
  简介: '山中聚落',
  知情边界: '村民知道上次来客，旅人不知。',
  开场线索: '山路岔道',
  回应: '保留成因未知。',
};
const village = reviseSetting(blankSetting(false), {
  ...idea,
  改动: [
    { 操作: '新增', 编号: 0, 标题: '来客', 内容: '路过的旅人误入。' },
    { 操作: '新增', 编号: 0, 标题: '历史', 内容: '最近访客在1986年。' },
  ],
}).group;
const changed = reviseSetting(village, {
  ...idea,
  改动: [{ 操作: '改写', 编号: 1, 标题: '来客', 内容: '旅人徒步迷路后误入。' }],
}).group;
assert.deepEqual(village.条目[1], changed.条目[1]);
assert.equal(changed.条目[0].id, village.条目[0].id);
assert.equal(village.条目[0].内容, '路过的旅人误入。');
assert.throws(
  () => reviseSetting(village, { ...idea, 改动: [{ 操作: '删除', 编号: 5, 标题: '', 内容: '' }] }),
  /不存在/,
);
assert.deepEqual(openingClues([village]), [{ 生效方式: '原本如此', 开场可用: '山路岔道' }]);
assert.deepEqual(
  openingClues([
    { ...village, 开场线索: '' },
    { ...village, 启用: false },
  ]),
  [],
);
assert.equal(
  openingClues([{ ...village, 开场线索: '', 知情边界: '' }])[0].开场可用,
  village.条目.map(row => row.内容).join('\n'),
);
const other = { ...changed, id: 'other', 名称: '渡口', 启用: false };
const previous = mergeSettings([{ uid: 1, name: '自建' }], [village, other]);
previous[1].uid = 999;
previous[1].extra!.custom = '外部信息';
const refreshed = mergeSettings(previous, [changed]);
assert.equal(refreshed[1].uid, 999);
assert.equal(refreshed[1].extra!.custom, '外部信息');
assert.deepEqual(readSettings(refreshed), [changed, other]);
assert.ok(groupsMatch(refreshed, [other, changed]));
assert.deepEqual(mergeSettings(refreshed, [], changed.id), [previous[0], ...previous.slice(3)]);
assert.throws(() => readSettings(refreshed.slice(2)), /不完整/);
assert.deepEqual(
  parseOpeningPlan(structuredClone({ ...plan, 表单快照: { ...sparse, 构建设定: [changed] } })).表单快照.构建设定,
  [changed],
);
assert.doesNotMatch(buildOpeningUpdateVariable({ ...snapshot, 构建设定: [village] }), /山村|最近访客/);

async function testChatLoreTransactionRollback() {
  const runtime = globalThis as Record<string, any>;
  const worldbooks = new Map<string, Array<Record<string, any>>>();
  const unbindArguments: Array<string | null> = [];
  let currentChatWorldbook: string | null = null;
  let nextUid = 400;

  let chatId = 'test-chat';
  runtime.SillyTavern = { getCurrentChatId: () => chatId };
  runtime.getChatWorldbookName = () => currentChatWorldbook;
  runtime.getWorldbookNames = () => [...worldbooks.keys()];
  runtime.getOrCreateChatWorldbook = async () => {
    if (currentChatWorldbook && worldbooks.has(currentChatWorldbook)) return currentChatWorldbook;
    const name = '人间修订中·测试当前聊天世界书';
    if (!worldbooks.has(name)) worldbooks.set(name, []);
    currentChatWorldbook = name;
    return name;
  };
  runtime.getWorldbook = async (name: string) => JSON.parse(JSON.stringify(worldbooks.get(name) ?? []));
  runtime.createOrReplaceWorldbook = async (name: string, incoming: Array<Record<string, any>> = []) => {
    worldbooks.set(
      name,
      incoming.map(entry => ({ ...entry, uid: entry.uid === undefined ? nextUid++ : entry.uid })),
    );
    return true;
  };
  runtime.setChatLorebook = async (name: string | null) => {
    unbindArguments.push(name);
    currentChatWorldbook = name;
  };
  runtime.deleteWorldbook = async (name: string) => worldbooks.delete(name);

  const create = runtime.getOrCreateChatWorldbook;
  runtime.getOrCreateChatWorldbook = async () => {
    worldbooks.set('另一会话新建的世界书', []);
    throw new Error('simulated create failure');
  };
  await assert.rejects(() => commitCurrentChatLore(snapshot), /simulated create failure/);
  assert.equal(worldbooks.has('另一会话新建的世界书'), true);
  runtime.getOrCreateChatWorldbook = create;
  const mutation = await commitCurrentChatLore({ ...snapshot, 构建设定: [village] });
  const createdEntries = worldbooks.get(mutation.worldbookName) ?? [];
  assert.equal(mutation.originalWorldbookName, null);
  assert.equal(mutation.worldbookCreated, true);
  assert.equal(createdEntries.length, 4);
  const view = await loadSettings();
  runtime.updateWorldbookWith = async (name: string, updater: any) =>
    runtime.createOrReplaceWorldbook(name, await updater(await runtime.getWorldbook(name)));
  assert.deepEqual(view.groups, [village]);
  createdEntries[3].content += ' 后续修改';
  await assert.rejects(() => saveSetting(view, changed), /别处修改/);
  createdEntries[3].content = createdEntries[3].content.replace(' 后续修改', '');
  chatId = 'other-chat';
  await assert.rejects(() => saveSetting(view, changed), /绑定已变化/);
  chatId = 'test-chat';
  assert.ok(createdEntries.every(entry => Number.isInteger(entry.uid) && entry.uid >= 400));
  assert.ok(createdEntries.every(entry => entry.uid !== -1));
  const verified = await verifyChatLoreMutation(mutation);
  assert.equal(verified.binding, mutation.worldbookName);
  assert.equal(verified.managedEntries.length, 2);
  assert.deepEqual(
    verified.managedEntries.map(entry => entry.extra?.human_revision?.kind),
    ['world', 'editor'],
  );

  chatId = 'other-chat';
  await assert.rejects(() => rollbackChatLoreMutation(mutation), /聊天已切换/);
  chatId = 'test-chat';
  assert.equal(currentChatWorldbook, mutation.worldbookName);
  createdEntries.push({ uid: 999, name: '后来增加的条目' });
  await assert.rejects(() => rollbackChatLoreMutation(mutation), /其他内容/);
  assert.equal(worldbooks.has(mutation.worldbookName), true);
  assert.equal(currentChatWorldbook, mutation.worldbookName);
  createdEntries.pop();
  try {
    throw new Error('simulated message creation failure');
  } catch {
    await rollbackChatLoreMutation(mutation);
  }
  assert.equal(unbindArguments.at(-1), null);
  assert.equal(currentChatWorldbook, null);
  assert.equal(worldbooks.has(mutation.worldbookName), false);

  const failedDeleteName = '人间修订中·测试删除失败世界书';
  worldbooks.set(failedDeleteName, [{ uid: 501, name: '残留条目' }]);
  currentChatWorldbook = failedDeleteName;
  const failedDeleteMutation = {
    worldbookName: failedDeleteName,
    originalWorldbookName: null,
    originalEntries: [],
    beforeEntries: [],
    worldbookCreated: true,
  };
  const deleteWorldbookBeforeFailure = runtime.deleteWorldbook;
  runtime.deleteWorldbook = async () => false;
  await assert.rejects(
    () => rollbackChatLoreMutation(failedDeleteMutation),
    /deleteWorldbook 返回 false，世界书仍在运行时列表中/,
  );
  assert.equal(currentChatWorldbook, null);
  assert.equal(worldbooks.has(failedDeleteName), true);
  runtime.deleteWorldbook = deleteWorldbookBeforeFailure;
  worldbooks.delete(failedDeleteName);

  const failedWriteCreateOrReplace = runtime.createOrReplaceWorldbook;
  currentChatWorldbook = null;
  runtime.createOrReplaceWorldbook = async (name: string) => {
    worldbooks.set(name, []);
    return true;
  };
  await assert.rejects(() => commitCurrentChatLore(snapshot), /Chat Lore 写后校验失败/);
  assert.equal(currentChatWorldbook, null);
  assert.equal(worldbooks.has('人间修订中·测试当前聊天世界书'), false);
  runtime.createOrReplaceWorldbook = failedWriteCreateOrReplace;

  const originalWorldbookName = '人间修订中·测试原有聊天世界书';
  const originalEntries = [{ uid: 77, name: '原有条目', content: '原始内容' }];
  worldbooks.set(originalWorldbookName, JSON.parse(JSON.stringify(originalEntries)));
  currentChatWorldbook = originalWorldbookName;
  const existingMutation = await commitCurrentChatLore(snapshot);
  assert.equal(existingMutation.originalWorldbookName, originalWorldbookName);
  assert.equal(existingMutation.worldbookCreated, false);
  assert.equal((worldbooks.get(originalWorldbookName) ?? []).length, 3);
  await rollbackChatLoreMutation(existingMutation);
  assert.equal(currentChatWorldbook, originalWorldbookName);
  assert.deepEqual(worldbooks.get(originalWorldbookName), originalEntries);

  const appSource = fs.readFileSync(path.resolve(__dirname, '../src/人间修订中/界面/世界配置/App.vue'), 'utf8');
  assert.match(appSource, /getChatMessages\('0-\{\{lastMessageId\}\}'\)/);
  assert.match(appSource, /await SillyTavern\.saveChat\(\);/);
  assert.match(appSource, /新消息写后回读已确认/);
  // Render immediately. Missing readback is not grounds to delete a published opening.
  assert.match(
    appSource,
    /await createChatMessages\(\s*\[\{ role: 'assistant', message, data: parsed, extra: \{ human_revision_opening_id: openingId \} \}\],\s*\{ refresh: 'affected' \},?\s*\);/,
  );
  assert.doesNotMatch(appSource, /await deleteChatMessages\(/);
  assert.doesNotMatch(appSource, /const afterMessageId = getLastMessageId\(\)/);
}

// Execute the real confirmation flow: rendered-message listeners may update both
// MVU data and the UpdateVariable block before createChatMessages returns.
async function testOpeningRenderedUpdate() {
  const helpers = worldConfigSource.slice(
    worldConfigSource.indexOf('function openingMessages()'),
    worldConfigSource.indexOf('function setTheme('),
  );
  const confirm = worldConfigSource.slice(
    worldConfigSource.indexOf('async function completeOpeningProfiles('),
    worldConfigSource.indexOf('onMounted(() =>'),
  );
  const fillBlanks = worldConfigSource.slice(
    worldConfigSource.indexOf('function fillPrivateBlanks('),
    worldConfigSource.indexOf('function applyAiPreview('),
  );
  for (const scenario of [
    'unchanged',
    'profile-error',
    'variables',
    'text',
    'save-update',
    'swipe-extra',
    'host-extra',
    'listener-error',
    'missing-data',
    'missing-marker',
    'save-error',
    'write-error',
  ] as const) {
    const messages: any[] = [];
    let loreExists = false;
    let rollbackCount = 0;
    let saved = false;
    let recover = false;
    let sends = 0;
    const raw: any[] = [];
    let status = '';
    const testSnapshot = structuredClone(resolved);
    const [first, second] = privateStatusPartsForGender('男')!;
    Object.assign(testSnapshot.主角, {
      启用: true,
      年龄: '28',
      性别: '男',
      私密状态: {
        [first]: { 外观描述: '手填', 当前状态: '' },
        [second]: { 外观描述: '已有外观', 当前状态: '已有状态' },
      },
    });
    testSnapshot.重要角色[1].年龄 = ''; // 年龄未知，不推断
    let profileCalls = 0;
    const parsed = { stat_data: buildOpeningState(snapshot), initialized_lorebooks: {} };
    const context = vm.createContext({
      console: { info() {}, error() {}, warn() {} },
      _: lodash,
      OPENING_READBACK_CHECKS: 1,
      HUMAN_REVISION_BUILD_MARKER: 'test',
      setTimeout: (callback: () => void) => callback(),
      openingPreview: { value: '测试开场正文' },
      openingPreviewStale: { value: false },
      openingStarted: { value: false },
      pendingOpening: { value: undefined },
      openingChatId: { value: 'test-chat' },
      starting: { value: false },
      protagonistName: { value: '玩家' },
      sceneComplete,
      resolvedOpeningSnapshot: () => testSnapshot,
      parseAge,
      privateStatusPartsForGender,
      generatePrivateProfile: async (_target: string, _info: unknown, parts: string[]) => {
        profileCalls++;
        assert.deepEqual(Array.from(parts), [first]);
        if (scenario === 'profile-error') throw new Error('simulated generation failure');
        return { privateStatus: { [first]: { 外观描述: '生成', 当前状态: '补齐' } } };
      },
      normalizeOpeningMvuData,
      getCurrentMessageId: () => 0,
      // 酒馆助手在存在 swipe_info 时，把当前版本的整条信息当作 extra 返回。
      getChatMessages: () =>
        messages.map(message => {
          if (scenario === 'swipe-extra') return { ...message, extra: { send_date: 'test', extra: message.extra } };
          if (scenario === 'host-extra' || (scenario === 'missing-marker' && !recover))
            return { ...message, extra: {} };
          if (scenario === 'missing-data' && !recover) return { ...message, data: {} };
          return message;
        }),
      buildOpeningUpdateVariable,
      appendOpeningUpdateVariable,
      Mvu: { getMvuData: () => parsed, parseMessage: async () => parsed },
      setStatus: (text: string) => (status = text),
      commitCurrentChatLore: async () => {
        loreExists = true;
        return { worldbookName: '测试聊天世界书' };
      },
      verifyChatLoreMutation: async () => ({ binding: '测试聊天世界书', managedEntries: [{}, {}] }),
      rollbackChatLoreMutation: async () => {
        loreExists = false;
        rollbackCount += 1;
      },
      createChatMessages: async (incoming: any[], options: { refresh: string }) => {
        assert.equal(options.refresh, 'affected', 'opening must render immediately');
        if (scenario === 'write-error') throw new Error('simulated message write failure');
        const message = structuredClone({ ...incoming[0], message_id: 1 });
        if (scenario === 'variables') {
          message.data.stat_data.当前场景.时间.分 = 17;
          message.data.initialized_lorebooks = { 新聊天世界书: ['已初始化'] };
        }
        if (scenario === 'text') message.message = '测试开场正文\n<UpdateVariable>更新后的补丁</UpdateVariable>';
        sends++;
        if (scenario === 'host-extra') raw[1] = { extra: message.extra, swipe_id: 0, swipe_info: [{}] };
        messages.push(message);
        // Another listener may append a message; latest ID alone is not identity.
        messages.push({ message_id: 2, role: 'assistant', message: '其他并发消息', data: parsed, extra: {} });
        if (scenario === 'listener-error') throw new Error('listener failed after insert');
      },
      SillyTavern: {
        chat: raw,
        uuidv4: () => `opening-${scenario}`,
        getCurrentChatId: () => 'test-chat',
        saveChat: async () => {
          if (scenario === 'save-error' && !recover) throw new Error('simulated save failure');
          saved = true;
          if (scenario === 'save-update' && messages[0]?.message_id === 1) {
            messages[0].data.stat_data.当前场景.时间.分 = 18;
          }
        },
      },
    });
    const source = ts.transpileModule(`${helpers}\n${fillBlanks}\n${confirm}`, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    vm.runInContext(source, context);
    await vm.runInContext('confirmOpening()', context);
    const shouldSucceed = scenario !== 'write-error';
    assert.equal(loreExists, shouldSucceed, `${scenario}: worldbook retention`);
    assert.equal(rollbackCount, shouldSucceed ? 0 : 1, `${scenario}: rollback count`);
    if (['missing-data', 'missing-marker', 'save-error'].includes(scenario)) {
      assert.equal(context.openingStarted.value, false);
      assert.ok(context.pendingOpening.value);
      assert.match(status, /已保留世界书/);
      recover = true;
      await vm.runInContext('confirmOpening()', context);
      assert.equal(sends, 1);
      assert.equal(rollbackCount, 0);
      assert.equal(messages.length, 2);
    }
    assert.equal(profileCalls, 1);
    assert.equal(testSnapshot.主角.私密状态[first].外观描述, '手填');
    assert.equal(testSnapshot.主角.私密状态[first].当前状态, scenario === 'profile-error' ? '' : '补齐');
    if (scenario === 'profile-error') assert.match(status, /未补齐/);
    assert.equal(context.starting.value, false);
    assert.equal(context.openingStarted.value, shouldSucceed);
    if (shouldSucceed) {
      assert.equal(saved, true);
      assert.match(status, /开局已载入/);
      assert.equal(messages[0].message_id, 1);
      if (scenario === 'variables') assert.equal(messages[0].data.stat_data.当前场景.时间.分, 17);
    } else {
      assert.match(status, /签发失败/);
      assert.ok(messages.every(message => message.message_id !== 1));
    }
  }
  console.log('opening render/update/rollback regression: PASS');
}

testOpeningRenderedUpdate()
  .then(testChatLoreTransactionRollback)
  .then(() => console.log('human-revision opening tests: PASS'))
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
