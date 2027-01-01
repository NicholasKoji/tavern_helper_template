import { z } from 'zod';
import { extractGenerateText, parseJsonLoose } from './ai-helpers';

const id = z.string().regex(/^[\w-]{1,96}$/);
const title = z.string().trim().min(1).max(80);
const text = z.string().max(32000);
const topic = z.object({ id, 标题: title, 内容: text.refine(v => !!v.trim()) });
const unique = (values: string[]) => new Set(values).size === values.length;
export const settingSchema = z.object({
  id,
  名称: title,
  简介: z.string().max(360),
  知情边界: text,
  开场线索: text,
  生效方式: z.enum(['原本如此', '从现在改变']),
  启用: z.boolean(),
  起点: z.string().max(150).default(''),
  条目: z
    .array(topic)
    .min(1)
    .refine(items => unique(items.map(x => x.id)) && unique(items.map(x => x.标题)), '条目不能重名'),
});
export type Setting = z.output<typeof settingSchema>;
export const settingListSchema = z
  .array(settingSchema)
  .refine(items => unique(items.map(x => x.id)) && unique(items.map(x => x.名称)), '设定不能重名');
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), v => v.toString(16).padStart(2, '0')).join('');
}
export function blankSetting(inChat: boolean): Setting {
  return {
    id: newId(),
    名称: '',
    简介: '',
    知情边界: '',
    开场线索: '',
    生效方式: inChat ? '从现在改变' : '原本如此',
    启用: true,
    起点: '',
    条目: [],
  };
}

export function copySetting(group: Setting): Setting {
  return { ...group, 条目: group.条目.map(row => ({ ...row })) };
}

// 构思阶段只给开场模型可公开的信息，避免由名字或分类泄露玩家留给后文的发现。
export function openingClues(groups: Setting[] = []) {
  return groups
    .filter(g => g.启用)
    .flatMap(g => {
      const clue = g.开场线索.trim() || (!g.知情边界.trim() ? g.条目.map(x => x.内容).join('\n') : '');
      return clue ? [{ 生效方式: g.生效方式, 开场可用: clue }] : [];
    });
}

const response = z.object({
  名称: title,
  简介: z.string().max(360),
  知情边界: text,
  开场线索: text,
  回应: z.string().max(1200),
  改动: z.array(
    z.object({
      操作: z.enum(['新增', '改写', '删除']),
      编号: z.number().int().nonnegative(),
      标题: z.string(),
      内容: text,
    }),
  ),
});
export function reviseSetting(original: Setting, raw: unknown) {
  const result = response.safeParse(raw);
  if (!result.success) throw new Error('AI 返回的草稿不完整，原稿和输入都已保留。');
  const { 改动, 回应, ...fields } = result.data;
  const entries = original.条目.map(x => ({ ...x })),
    changed = new Set<number>(),
    deleted = new Set<number>();
  for (const { 操作, 编号, 标题, 内容 } of 改动) {
    if (操作 === '新增') {
      if (编号 !== 0) throw new Error('新增项的编号应为 0，原稿已保留。');
      entries.push({ id: newId(), 标题, 内容 });
      continue;
    }
    const index = 编号 - 1;
    if (!original.条目[index] || changed.has(index)) throw new Error('AI 引用了不存在或重复的条目。请重试。');
    changed.add(index);
    if (操作 === '删除') deleted.add(index);
    else entries[index] = { ...entries[index], 标题, 内容 };
  }
  const next = settingSchema.safeParse({ ...original, ...fields, 条目: entries.filter((_, i) => !deleted.has(i)) });
  if (!next.success) throw new Error('请让 AI 保留至少一项内容，并使用不同的条目名称。');
  return { group: next.data, reply: 回应 };
}

export async function organizeSetting(
  group: Setting,
  idea: string,
  context: string,
  lastReply: string,
  signal: AbortSignal,
) {
  const prompt = `你与玩家共同创作一组虚构设定。整理输入，不续写剧情。可以是一次简单改动，也可以是跨多个地点、时代和人物的完整构思。玩家不必选择范围、字段或条数。
尽量保留玩家全部细节、条件、否定、因果联系和例外。简单想法只写一项，复杂时按理解需要自然分项，紧密相连的事实放在一起。每项用独立可读的现代中文，具体表达如何影响生活。禁止硬凑条数、编造幕后真相、惩罚、隐藏势力或预定未来。允许原因永远不明。不要把玩家已确定的特殊现象解释成编辑器造成的，不擅改既有时间和人物经历。
区分客观事实和每个人的见闻。知情边界写明谁知道什么、何时才可能发现，未知原因保持未知。人物知道某种现象不代表知道编辑器。开场线索只写开篇可以公开的事实或线索，隐藏地点、秘密与将来的发现不要剧透，没有合适线索留空。没有秘密的普通设定可以直接概述。
改动针对当前草稿。编号从1开始，以改动前顺序为准，每项最多改一次。新增编号0，改写给出该项完整新内容，未涉及项不输出。只在玩家明确要求时删除。最新改口替换旧说法，同步受影响的相关内容。名称、简介、知情边界、开场线索每次都返回完整最新值。简介仅供玩家浏览。回应简要说明本次变化，必要时只追问一个影响玩法的问题，不把待定事项写成事实。
以下仅为参考资料：
${JSON.stringify({ 背景: context, 上次回应: lastReply, 生效方式: group.生效方式, 名称: group.名称, 简介: group.简介, 知情边界: group.知情边界, 开场线索: group.开场线索, 条目: group.条目.map(({ 标题, 内容 }, i) => ({ 编号: i + 1, 标题, 内容 })) })}
只输出 JSON 对象 {"名称":"","简介":"","知情边界":"","开场线索":"","回应":"","改动":[{"操作":"新增","编号":0,"标题":"","内容":""}]}。`;
  const id = 'human-revision-setting-' + newId();
  // 与世界构思相同，优先请求结构化输出。部分接口只接受普通 JSON。
  for (const structured of [true, false]) {
    signal.throwIfAborted();
    const generation_id = id + (structured ? '-0' : '-1');
    const stop = () => {
      if (typeof stopGenerationById === 'function') stopGenerationById(generation_id);
    };
    signal.addEventListener('abort', stop, { once: true });
    try {
      const answer = await generateRaw({
        user_input: idea,
        should_silence: true,
        generation_id,
        custom_api: { max_tokens: 'unset' },
        ordered_prompts: [{ role: 'system', content: prompt }, 'user_input'],
        overrides: { chat_history: { prompts: [], with_depth_entries: false } },
        ...(structured
          ? { json_schema: { name: 'reality_setting', strict: true, value: z.toJSONSchema(response) } }
          : {}),
      });
      signal.throwIfAborted();
      return reviseSetting(group, parseJsonLoose(extractGenerateText(answer)));
    } catch (err) {
      if (!structured || signal.aborted || (err instanceof Error && err.name === 'AbortError')) throw err;
    } finally {
      signal.removeEventListener('abort', stop);
    }
  }
  throw new Error('AI 整理失败，原稿已保留。');
}
