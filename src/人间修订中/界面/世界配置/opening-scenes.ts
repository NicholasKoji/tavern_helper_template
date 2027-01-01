import { openingClues } from '../settings';
import { z } from 'zod';
import {
  filledSnapshot,
  isOpeningDateComplete,
  isOpeningLocationComplete,
  isOpeningTimeValid,
  type OpeningFormSnapshot,
} from './opening';

type Coordinates = Pick<OpeningFormSnapshot, '故事起始日期' | '开局'>;
export type OpeningScene = Coordinates & { 标题: string };
export type OpeningAction = 'direct' | 'pick' | 'custom' | 'write';

export function openingInputError({ 故事起始日期: date, 开局 }: Coordinates) {
  const { 年, 月, 日 } = date;
  const { 时, 分 } = 开局.时间;
  // 留空部分可以交给 AI。用闰年检查只填了月日的情况。
  if (
    !/^\d{0,4}$/.test(年) ||
    !/^\d{0,2}$/.test(月) ||
    !/^\d{0,2}$/.test(日) ||
    !isOpeningDateComplete({ 年: 年 || '2000', 月: 月 || '1', 日: 日 || '1' })
  )
    return '日期无效，请检查年月日，不确定的部分可以留空。';
  if (!isOpeningTimeValid({ 时: 时 || '0', 分: 分 || '0' })) return '请填 0–23 时、0–59 分，不确定的部分可以留空。';
  return '';
}

export function sceneComplete({ 故事起始日期, 开局 }: Coordinates) {
  return (
    isOpeningDateComplete(故事起始日期) &&
    isOpeningLocationComplete(开局.起始地点) &&
    !!开局.时间.时 &&
    !!开局.时间.分 &&
    isOpeningTimeValid(开局.时间) &&
    !!开局.初始情境.trim()
  );
}

const field = z.string().trim().min(1);
const numberPart = z.union([z.number().int(), z.string()]).transform(value => String(value).trim());
const draft = z.object({
  标题: field.max(80),
  年: numberPart,
  月: numberPart,
  日: numberPart,
  时: numberPart,
  分: numberPart,
  一级区域: field.max(160),
  二级区域: field.max(160),
  三级地点: field.max(160),
  在场角色: z.array(field).max(32),
  初始情境: field.max(2000),
});
const response = z.object({ 候选: z.array(draft).min(1).max(3) });
export function sceneSchema() {
  const keys = Object.keys(draft.shape);
  return {
    name: 'opening_scenes',
    description: '第一幕的时间、地点、在场配角和情境',
    strict: true,
    value: {
      type: 'object',
      additionalProperties: false,
      required: ['候选'],
      properties: {
        候选: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: keys,
            properties: Object.fromEntries(
              keys.map(key => [
                key,
                key === '在场角色' ? { type: 'array', items: { type: 'string' } } : { type: 'string' },
              ]),
            ),
          },
        },
      },
    },
  };
}

export function scenePrompt(snapshot: OpeningFormSnapshot, name: string, count: number, previous: OpeningScene[]) {
  const { 主角, 世界设定, 重要角色, 故事起始日期, 开局 } = snapshot;
  const cast = 重要角色
    .filter(person => person.姓名.trim())
    .map(({ 姓名, 身份, 关系定位, 当前状态, 性格主色 }) => ({ 姓名, 身份, 关系定位, 当前状态, 性格主色 }));
  const people = 开局.不安排配角 ? [] : 开局.在场角色.map(i => 重要角色[i]?.姓名).filter(Boolean);
  const context = filledSnapshot({
    世界设定,
    开场线索: openingClues(snapshot.构建设定),
    主角: 主角.启用
      ? { 姓名: name, 身份: 主角.身份与位置, 追求: 主角.追求, 补充设定: 主角.补充设定 }
      : '没有主角，玩家在故事外',
    重要角色: cast,
    玩家指定: { 故事起始日期, 时间: 开局.时间, 地点: 开局.起始地点, 情境: 开局.初始情境 },
  });
  return `为文字角色扮演设计 ${count} 个第一幕的起点。先想人物此刻在做什么，给玩家留下可以接话或行动的空间，不预定后续发展，不代替主角选择。
${count === 3 ? '三幕从不同的人物关系、活动或场合切入，要有实质区别，不能只改地点、时刻或措辞。' : '只设计一幕。'}
只使用人物此刻可知、可见的事实。不要用全知视角提前揭露秘密、指定未来遭遇或替未解现象补原因。沿用世界背景的时代和当地生活。尊重玩家写下的所有细节，保留已指定的时间地点，只补全空白。年月日为有效日期（年 1 到 9999），24 小时制，时分都要填，均为纯数字字符串。三级地点从大到小相互包含。
在场角色只列现场重要角色的原名，不列主角、路人或未登记人物。${开局.不安排配角 || !cast.length ? '不安排任何重要配角到场，返回空数组。' : people.length ? '只能且必须让这些配角在场：' + people.join('、') : '按情境选择，可以没有配角在场。'}
标题简短具体，初始情境用一两句描写眼前的事，别写成提问、任务、规则说明或完整正文。资料不足时自拟一个可信的小场景。
已知情况：${JSON.stringify(context ?? {})}
${previous.length ? '请避开上一批切入点：' + JSON.stringify(previous.map(s => s.开局.初始情境)) : ''}
只输出 JSON，字段格式：{"候选":[{"标题":"","年":"","月":"","日":"","时":"","分":"","一级区域":"","二级区域":"","三级地点":"","在场角色":[],"初始情境":""}]}`;
}

export function parseScenes(raw: unknown, snapshot: OpeningFormSnapshot, count: number): OpeningScene[] {
  const parsed = response.safeParse(raw);
  if (!parsed.success || parsed.data.候选.length !== count) throw new Error('AI 返回的开场不完整，请再试一次。');
  const { 故事起始日期: date, 开局: base, 重要角色: cast } = snapshot;
  const titles = new Set<string>();
  const ideas = new Set<string>();
  return parsed.data.候选.map(item => {
    if (titles.has(item.标题) || ideas.has(item.初始情境)) throw new Error('AI 给出了重复的开场，请换一批。');
    titles.add(item.标题);
    ideas.add(item.初始情境);
    const names = [...new Set(item.在场角色)];
    const indices = names.map(name => cast.findIndex(person => person.姓名.trim() === name));
    if (indices.includes(-1)) throw new Error('在场名单里有未登记的人物，请重新生成。');
    const fixed = base.不安排配角 ? [] : base.在场角色;
    if ((base.不安排配角 || fixed.length) && (indices.length !== fixed.length || fixed.some(i => !indices.includes(i))))
      throw new Error('这次开场与指定的在场人物不符，请重新生成。');
    const place = base.起始地点;
    const scene: OpeningScene = {
      标题: item.标题,
      故事起始日期: { 年: date.年 || item.年, 月: date.月 || item.月, 日: date.日 || item.日 },
      开局: {
        时间: { 时: base.时间.时 || item.时, 分: base.时间.分 || item.分 },
        起始地点: {
          一级区域: place.一级区域.trim() || item.一级区域,
          二级区域: place.二级区域.trim() || item.二级区域,
          三级地点: place.三级地点.trim() || item.三级地点,
        },
        在场角色: fixed.length ? [...fixed] : indices,
        不安排配角: !indices.length,
        初始情境: item.初始情境,
      },
    };
    if (!sceneComplete(scene) || openingInputError(scene)) throw new Error('AI 给出的日期或时间无效，请重新生成。');
    return scene;
  });
}

export function withOpeningScene(snapshot: OpeningFormSnapshot, scene?: OpeningScene): OpeningFormSnapshot {
  return scene ? { ...snapshot, 故事起始日期: scene.故事起始日期, 开局: scene.开局 } : snapshot;
}
