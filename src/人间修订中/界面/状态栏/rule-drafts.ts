import type { Schema } from '../../schema';
import { extractGenerateText, parseJsonLoose } from '../ai-helpers';
import { readRecentAssistantStoryBodies } from './npc-lore';

export type Scope = keyof Schema['生效规则'];
export type Rule = { 名称: string; 内容: string };
export type RuleBook = Record<Scope, (Rule & { 对象: string })[]>;
export type Request = { scope: Scope; target: string; count: number; hint: string };
export const maxCount = 10;

function suggestionSchema(count: number) {
  return {
    name: 'human_revision_rules',
    description: `起草恰好 ${count} 条新规则`,
    strict: true,
    value: {
      type: 'object',
      additionalProperties: false,
      required: ['规则列表'],
      properties: {
        规则列表: {
          type: 'array',
          minItems: count,
          maxItems: count,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['名称', '内容'],
            properties: { 名称: { type: 'string' }, 内容: { type: 'string' } },
          },
        },
      },
    },
  };
}

function promptFor(data: Schema, request: Request, avoid: string[]) {
  const { scope, target, count } = request;
  const where =
    scope === '世界规则'
      ? '在整个世界生效'
      : scope === '区域规则'
        ? `仅在「${target}」范围内生效`
        : `仅改变「${target}」本人或这个物品`;
  const cast = [...(data.主角.启用 ? [data.主角] : []), ...Object.values(data.NPC序列)];
  const context = {
    当前场景: data.当前场景,
    人物: cast.map(({ 基础信息: { 姓名, 身份 } }) => ({ 姓名, 身份 })),
    生效规则: data.生效规则,
    近期正文: readRecentAssistantStoryBodies().map(body => body.slice(-1200)),
  };
  return `为玩家的故事起草恰好 ${count} 条${scope}，${where}。数量和生效范围由界面指定。
${count === 1 ? '只写一个独立的改变，聚焦玩家提出的想法，不拆成多条，不附加其他设定。' : '每条各有一个具体变化，彼此相容，允许玩家只采用其中任意一条。不要拆分同一个句子凑数。'}
内容说明新常识如何改变人物的习惯或眼前的生活，用一句具体的话写清楚。避免修改已有规则、重复名称、额外的惩罚或无关限制。不写剧情续文。
玩家未提供方向时，从场景或人物中选一个有趣的切入点。以下是故事背景资料。
${JSON.stringify(context)}
${avoid.length ? '换一批不同的构思，避开这些草稿：' + JSON.stringify(avoid) : ''}
名称简短，不能含 / . ~ 。仅输出 JSON，格式为 {"规则列表":[{"名称":"…","内容":"…"}]}。`;
}

function parseRules(text: string, count: number, taken: Set<string>) {
  const decoded = parseJsonLoose(text) as { 规则列表?: unknown[] };
  if (!Array.isArray(decoded?.规则列表)) throw new Error('没有收到规则列表。');
  const rules: Rule[] = [];
  const names = new Set(taken);
  for (const candidate of decoded.规则列表) {
    const row = candidate as Partial<Rule> | null;
    if (typeof row?.名称 !== 'string' || typeof row.内容 !== 'string') continue;
    const 名称 = row.名称.trim(),
      内容 = row.内容.trim();
    if (!名称 || !内容 || names.has(名称) || /[/~.]/.test(名称)) continue;
    names.add(名称);
    rules.push({ 名称, 内容 });
    if (rules.length === count) return rules;
  }
  throw new Error(`需要 ${count} 条，只收到 ${rules.length} 条有效的新规则。请重试。`);
}

export async function draftRules(
  data: Schema,
  request: Request,
  existing: RuleBook,
  previous: Rule[],
  signal: AbortSignal,
) {
  const { scope, target, hint, count } = request;
  if (!Number.isInteger(count) || count < 1 || count > maxCount) throw new Error('请选择有效条数。');
  const taken = new Set(existing[scope].filter(x => x.对象 === target).map(x => x.名称));
  const prompt = promptFor(
    data,
    request,
    previous.map(x => x.名称),
  );
  const id = `human-revision-rule-suggest-${Date.now()}`;
  // 部分酒馆后端不支持严格 JSON Schema。重试时仍要求相同条数和范围。
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    const generation_id = `${id}-${attempt}`;
    const stop = () => {
      if (typeof stopGenerationById === 'function') stopGenerationById(generation_id);
    };
    signal.addEventListener('abort', stop, { once: true });
    try {
      const result = await generateRaw({
        user_input: hint || `请结合眼前的故事自由构思 ${count} 条。`,
        should_silence: true,
        generation_id,
        ordered_prompts: [{ role: 'system', content: prompt }, 'user_input'],
        ...(attempt === 0 ? { json_schema: suggestionSchema(count) } : {}),
      });
      signal.throwIfAborted();
      return parseRules(extractGenerateText(result), count, taken);
    } catch (error) {
      if (attempt || signal.aborted) throw error;
    } finally {
      signal.removeEventListener('abort', stop);
    }
  }
}
