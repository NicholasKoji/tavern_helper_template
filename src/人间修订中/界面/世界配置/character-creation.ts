import { z } from 'zod';
import type { OpeningCharacterSnapshot, OpeningFormSnapshot } from './opening';
import { filledSnapshot } from './opening';

const text = z.string().trim().min(1).max(2000);
const cupSizes = ['不适用', 'A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
const clothing = z.object({ 上装: text, 下装: text, 内衣: text, 袜子: text, 鞋子: text, 配饰: text });
const profile = z.object({
  姓名: text.max(80),
  性别: text,
  年龄: z.coerce
    .string()
    .trim()
    .regex(/^\d{1,3}岁?$/)
    .transform(s => String(parseInt(s, 10)))
    .refine(s => Number(s) > 0 && Number(s) <= 200),
  身份: text,
  关系定位: text,
  好感度: z.coerce.number().int().min(0).max(100),
  性格主色: text,
  性格与声音: text,
  当前状态: text,
  当前想法: text,
  身高: text,
  体型: text,
  面容气质: text,
  身体特征: text,
  罩杯: z.enum(cupSizes),
  穿着: clothing,
});
const bond = z.object({ 甲: text, 乙: text, 关系: text });
const reply = z.object({ 人物: z.array(profile).min(1).max(3), 同批关系: z.array(bond).max(3) });
export type CastDraft = z.infer<typeof reply>;

function objectFields(shape: Record<string, unknown>, overrides: Record<string, unknown> = {}) {
  return {
    type: 'object',
    additionalProperties: false,
    properties: Object.fromEntries(Object.keys(shape).map(key => [key, overrides[key] ?? { type: 'string' }])),
    required: Object.keys(shape),
  };
}
const personSchema = objectFields(profile.shape, {
  好感度: { type: 'integer' },
  罩杯: { type: 'string', enum: [...cupSizes] },
  穿着: objectFields(clothing.shape),
});
export function castSchema() {
  return {
    name: 'character_cast',
    strict: true,
    description: '人物档案和可独立取舍的人物关系',
    value: objectFields(reply.shape, {
      人物: { type: 'array', items: personSchema },
      同批关系: { type: 'array', items: objectFields(bond.shape) },
    }),
  };
}

export const relationGuidance =
  '关系定位写清此人与谁有什么往来以及缘由。可以是旧识、亲人、生意伙伴、邻居或同行，也可以与主角素不相识。优先考虑人物之间的真实联系，别让所有人都围着主角转。';

export function castContext(snapshot: OpeningFormSnapshot, name: string) {
  const hero = snapshot.主角;
  return {
    世界背景: snapshot.世界设定,
    主角: hero.启用
      ? (filledSnapshot({
          姓名: name,
          性别: hero.性别,
          年龄: hero.年龄,
          身份: hero.身份与位置,
          追求: hero.追求,
          性格: hero.性格主色,
          言行: hero.性格与声音,
          补充: hero.补充设定,
        }) ?? {})
      : null,
    已有人物: snapshot.重要角色.map(({ 姓名, 性别, 年龄, 身份, 关系定位, 性格主色, 性格与声音, 当前状态 }) => ({
      姓名,
      性别,
      年龄,
      身份,
      关系定位,
      性格主色,
      性格与声音,
      当前状态,
    })),
  };
}
export type CastContext = ReturnType<typeof castContext>;

export function castPrompt(context: CastContext, count: number, custom: boolean, previous: string[]) {
  return `你在为一个虚构世界创作可以直接加入人物名单的配角。本轮生成 ${count} 位不同人物。
${custom ? '尊重玩家指定的姓名、身份、关系和细节，补全未指定的部分。' : '根据世界背景和已有人物，推荐职业、年龄、生活处境各异的人。优先从背景里出现过的人、地点或行业自然延伸，不要添加同名人物。'}
每个人都有自己的生活、动机和心事，身份写简洁，性格与声音用具体的言行体现。不扩写世界背景，不预写剧情，不安排谁在第一幕出场。资料稀少时从普通人的日常构思；已有题材优先。
${relationGuidance}
${context.主角 === null ? '本次没有主角，不给人物安排与主角的关系，好感度填 0。' : '根据交情填写对主角的好感度，无交集填 0。'}
候选可以单独选用。每份档案只写本人和已经存在的人物或社会关系，任何字段都不要引用这一批的其他候选。多位候选之间的具体联系只放在“同批关系”中，甲、乙用双方姓名，关系用包含双方姓名的第三人称短句。不牵强配对。若只有一人则同批关系为 []。
年龄为数字字符串，范围 1 到 200；好感度为 0 到 100 的整数；罩杯选不适用或 A 至 G，不适用或未明确时填不适用。穿着各项如实填，没有的填无。当前状态写眼下处境，当前想法写一句本人的内心话，不推测第一幕现场。不生成私密状态。
只返回 JSON 对象。人物是数组，每人字段为 ${Object.keys(profile.shape).join('、')}。穿着是对象，字段为 ${Object.keys(clothing.shape).join('、')}。同批关系是数组，字段为甲、乙、关系。除好感度和穿着外字段均为非空字符串。
【已确定的资料】
${JSON.stringify(context)}
${previous.length ? '换一批，避开上一批的名字和构思：' + JSON.stringify(previous) : ''}`;
}

export function parseCast(raw: unknown, context: CastContext, count: number): CastDraft {
  const parsed = reply.safeParse(raw);
  if (!parsed.success || parsed.data.人物.length !== count)
    throw new Error('人物档案没有生成完整，请重试。已有档案未改动。');
  const draft = parsed.data;
  const taken = new Set([context.主角?.姓名, ...context.已有人物.map(c => c.姓名.trim())]);
  const batch = new Set<string>();
  for (const person of draft.人物) {
    if (taken.has(person.姓名) || batch.has(person.姓名))
      throw new Error('“' + person.姓名 + '”已在名单中，请换个名字或重新生成。');
    if (!context.主角) person.好感度 = 0;
    batch.add(person.姓名);
  }
  for (const link of draft.同批关系) {
    if (!batch.has(link.甲) || !batch.has(link.乙) || link.甲 === link.乙)
      throw new Error('人物关系没有对应到本批人选，请重新生成。');
  }
  return draft;
}

// 只把两端都选中的关系写回原有“关系定位”。候选信息不进入表单和 MVU。
export function selectCast(draft: CastDraft, selected: string[]): OpeningCharacterSnapshot[] {
  const names = new Set(selected);
  const rest = draft.人物.filter(p => !names.has(p.姓名));
  return draft.人物
    .filter(p => names.has(p.姓名))
    .map(person => {
      const relations = draft.同批关系.filter(
        b => names.has(b.甲) && names.has(b.乙) && (b.甲 === person.姓名 || b.乙 === person.姓名),
      );
      const next = {
        ...person,
        穿着: { ...person.穿着 },
        私密状态: {},
        关系定位: [person.关系定位, ...relations.map(b => b.关系)].join('\n'),
      };
      const mentioned = rest.find(other => other.姓名.length > 1 && JSON.stringify(next).includes(other.姓名));
      if (mentioned) throw new Error(person.姓名 + '的档案里还提到了' + mentioned.姓名 + '，可一起选中或重新生成。');
      return next;
    });
}
