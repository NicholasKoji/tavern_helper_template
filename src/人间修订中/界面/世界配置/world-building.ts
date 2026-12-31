import { z } from 'zod';

export const worldEntrySchema = z
  .object({
    标题: z.string().trim().min(1).max(80),
    内容: z.string().trim().min(1).max(16000),
  })
  .strict();
export type WorldEntry = z.infer<typeof worldEntrySchema>;
export type WorldExchange = { 玩家: string; 回应: string; 追问: string; 方向: string[] };

const replySchema = z.object({
  回应: z.string().trim().min(1).max(1200),
  改动: z
    .array(
      z.object({
        操作: z.enum(['新增', '改写', '删除']),
        编号: z.number().int().nonnegative(),
        标题: z.string().trim().max(80),
        内容: z.string().trim().max(16000),
      }),
    )
    .max(12),
  追问: z.string().trim().max(400),
  方向: z.array(z.string().trim().min(1).max(200)).max(4),
});
export type WorldReply = z.infer<typeof replySchema>;

export function worldReplySchema() {
  return {
    name: 'world_conversation',
    description: '本轮交谈、世界背景草稿的变化和可以接着聊的方向',
    strict: true,
    value: {
      type: 'object',
      additionalProperties: false,
      properties: {
        回应: { type: 'string' },
        改动: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              操作: { type: 'string', enum: ['新增', '改写', '删除'] },
              编号: { type: 'integer' },
              标题: { type: 'string' },
              内容: { type: 'string' },
            },
            required: ['操作', '编号', '标题', '内容'],
          },
        },
        追问: { type: 'string' },
        方向: { type: 'array', items: { type: 'string' } },
      },
      required: ['回应', '改动', '追问', '方向'],
    },
  };
}

export function buildWorldPrompt(entries: WorldEntry[], exchanges: WorldExchange[], people: Record<string, unknown>) {
  return `你和玩家一起构思故事发生的世界。你们在聊这里的人过着怎样的生活，眼下的局面又是怎样形成的。即使主角从未来过，故事还没开始，这个世界也有自己的过去和正在发生的事。

顺着玩家最近的一句话聊。玩家可以从一个人的性格和处境说起，也可以直接聊一段历史、一个地方或几个国家之间的关系。允许随时跳开、改口、只问问题。没有起点时，主动提出一个有时代和地域感的背景，让玩家能想象自己生活在其中。

挑一个和这句话关系最深的细节往外想一层。一个人的选择，可能与家人的期望、当地的生计或他的出身有关。一座城的兴衰，可以从两代人做的不同工作看出来。想得更远时，可以追溯地理、技术、文化和各方利益怎样塑造了今天。按题材和谈话的尺度取舍，别依次填栏目。

沿用玩家喜欢的题材。即使是奇幻或科幻，也把其中的事物当作当地人熟悉的生活条件，写出它们对不同人的实际影响。默认用自然、平实的陈述，给出可理解的来龙去脉。普通细节本身就值得写，不必刻意制造反常、埋伏笔或让玩家猜谜。玩家主动提出的特殊设定照常保留。

- 回应像朋友聊天，简短说出你想到的联系。草稿写能独立读懂的背景事实，不写给玩家的指令。保留玩家给出的信息，通常每轮新增或改写 1–3 条，每条一两句，用具体事物自然命名。只讨论可能性时改动可以为空。
- 最新明确的改口优先，意思不清就问清楚。草稿优先于旧对话，只有玩家明确要求才删除。追问与未选方向不算事实。把未来留给玩家，不预写剧情、开场或结局。
- 只追问一个与这段背景有关的具体问题，给两句可以直接回答它的不同想法，每句尽量不超过 20 字。提问可以转向别的人、地方或时代，不暗设答案，不要求玩家补齐资料。
【世界草稿，编号从 1 开始】
${JSON.stringify(entries.map((entry, i) => ({ 编号: i + 1, ...entry })))}
【最近对话，仅用于理解指代，未选方向不算事实】
${JSON.stringify(exchanges.slice(-5))}
【已有的人物背景，仅供参考】
${JSON.stringify(people)}
只返回 JSON 对象，含“回应”(字符串)、“改动”(数组)、“追问”(字符串)、“方向”(字符串数组)。改动数组中的每项必须含“操作”(新增、改写或删除)、“编号”(新增填 0，改写或删除填草稿中已有编号，每个已有编号只能改一次)、“标题”和“内容”(删除时都填空字符串，改写时给出完整新值)。`;
}

// 编号只属于本次输入快照。先校验所有操作，避免中间删除造成后续编号错位。
export function reviseWorld(entries: WorldEntry[], raw: unknown) {
  const result = replySchema.safeParse(raw);
  if (!result.success) throw new Error('AI 没有给出完整的构思，请再试一次。');
  const reply = result.data;
  const replacements = new Map<number, WorldEntry | null>();
  const added: WorldEntry[] = [];
  for (const change of reply.改动) {
    const { 操作, 编号, 标题, 内容 } = change;
    if (操作 !== '新增' && (!entries[编号 - 1] || replacements.has(编号)))
      throw new Error('AI 没有指明要改哪条设定。草稿保持原样。');
    if (操作 === '删除') {
      change.标题 = entries[编号 - 1].标题;
      change.内容 = '';
      replacements.set(编号, null);
    } else {
      if (!标题 || !内容) throw new Error('AI 返回了一条不完整的设定，请再试一次。');
      if (操作 === '新增') {
        if (编号 !== 0) throw new Error('新设定和旧编号冲突，请再试一次。');
        added.push({ 标题, 内容 });
      } else replacements.set(编号, { 标题, 内容 });
    }
  }
  const next = entries
    .flatMap((entry, i) => (replacements.has(i + 1) ? (replacements.get(i + 1) ?? []) : entry))
    .concat(added);
  if (new Set(next.map(entry => entry.标题)).size !== next.length)
    throw new Error('有两条设定重名了，请换个说法再试。');
  return { reply, entries: next };
}
