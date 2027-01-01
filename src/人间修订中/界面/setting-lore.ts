import { z } from 'zod';
import { settingSchema, settingListSchema, type Setting } from './settings';

type Entry = TypeFest.PartialDeep<WorldbookEntry>;
const label = '人间修订中｜设定｜';
const tagSchema = z.object({
  managed: z.literal('setting'),
  schema: z.literal(1),
  group: z.string(),
  item: z.string(),
  index: z.number().int().nonnegative(),
  title: z.string(),
  info: settingSchema.omit({ 条目: true }).optional(),
});
function metadata(entry: Entry) {
  const mark = entry.extra?.human_revision;
  if (mark?.managed !== 'setting') return null;
  const tag = tagSchema.safeParse(mark);
  if (!tag.success) throw new Error('这份设定的数据格式无法识别，已保留世界书原文。');
  return tag.data;
}
type Tagged = { entry: Entry; tag: z.output<typeof tagSchema> };
function heading(group: Setting, title: string, index: number) {
  const lines = [`【${group.名称} · ${title}】`];
  if (index === 0) {
    lines.push(
      group.生效方式 === '原本如此'
        ? '原本如此。自然延续，勿发布改写公告。'
        : `从现在改变。生效起点为${group.起点 || '第一幕'}，此前经历不倒写。`,
    );
    if (group.知情边界) lines.push('本组知情边界：' + group.知情边界);
  }
  return lines.join('\n') + '\n';
}

// 每项一条，正文只从世界书内容读取。分组信息随首项保存，保留原 uid 与外部扩展字段。
export function readSettings(entries: Entry[]): Setting[] {
  const groups = new Map<string, Tagged[]>();
  for (const entry of entries) {
    const tag = metadata(entry);
    if (!tag) continue;
    if (!groups.has(tag.group)) groups.set(tag.group, []);
    groups.get(tag.group)!.push({ entry, tag });
  }
  const result: Setting[] = [];
  for (const items of groups.values()) {
    items.sort((a, b) => a.tag.index - b.tag.index);
    const info = items[0].tag.info;
    if (!info || items.some(({ tag }, i) => tag.index !== i || tag.group !== info.id))
      throw new Error('设定分组不完整，先在聊天世界书中检查对应条目。');
    const group: Setting = { ...info, 启用: items.every(({ entry }) => entry.enabled !== false), 条目: [] };
    for (const { entry, tag } of items) {
      const prefix = heading(group, tag.title, tag.index);
      const content = entry.content ?? '';
      if (!content.startsWith(prefix))
        throw new Error(`「${info.名称}」的条目标题或知情边界已在世界书中变更，请先核对。`);
      group.条目.push({ id: tag.item, 标题: tag.title, 内容: content.slice(prefix.length) });
    }
    result.push(group);
  }
  return settingListSchema.parse(result);
}

export function mergeSettings(entries: Entry[], groups: Setting[], remove?: string): Entry[] {
  const replace = new Set(groups.map(g => g.id));
  if (remove) replace.add(remove);
  const kept: Entry[] = [],
    old = new Map<string, Entry>(),
    positions = new Map<string, number>();
  for (const entry of entries) {
    const tag = metadata(entry);
    if (tag && replace.has(tag.group)) {
      old.set(tag.group + ':' + tag.item, entry);
      if (!positions.has(tag.group)) positions.set(tag.group, kept.length);
    } else kept.push(entry);
  }
  // 从后向前插入，更新已有分组时保留玩家看到的顺序。
  const ordered = groups
    .map(group => ({ group, at: positions.get(group.id) ?? kept.length }))
    .sort((a, b) => a.at - b.at);
  for (const { group, at } of ordered.reverse()) {
    const { 条目, ...info } = group;
    const replacement: Entry[] = [];
    条目.forEach((row, index) => {
      const prev = old.get(group.id + ':' + row.id);
      const entry: Entry = {
        ...(prev ?? {}),
        name: label + group.名称 + '｜' + row.标题,
        enabled: group.启用,
        strategy: {
          type: 'constant',
          keys: [],
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global',
        },
        position: { type: 'after_character_definition', role: 'system', depth: 0, order: 14731 + index },
        probability: 100,
        recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
        content: heading(group, row.标题, index) + row.内容,
        extra: {
          ...prev?.extra,
          human_revision: {
            managed: 'setting',
            schema: 1,
            group: group.id,
            item: row.id,
            index,
            title: row.标题,
            ...(index === 0 ? { info } : {}),
          },
        },
      };
      replacement.push(entry);
    });
    kept.splice(at, 0, ...replacement);
  }
  return kept;
}
export function groupsMatch(entries: Entry[], expected: Setting[]) {
  const actual = readSettings(entries);
  return expected.every(
    g => JSON.stringify(actual.find(v => v.id === g.id)) === JSON.stringify(settingSchema.parse(g)),
  );
}

export type ChatSettings = { chat: string; book: string | null; groups: Setting[]; background: string };
function ensureCurrent(chat: string, book: string | null) {
  if (!chat || SillyTavern.getCurrentChatId() !== chat || getChatWorldbookName('current') !== book)
    throw new Error('聊天或世界书绑定已变化，未继续写入。请返回后重新打开。');
}
function toView(chat: string, book: string | null, entries: WorldbookEntry[]): ChatSettings {
  ensureCurrent(chat, book);
  const background = entries.find(e => e.extra?.human_revision?.kind === 'world' && e.enabled)?.content ?? '';
  return { chat, book, groups: readSettings(entries), background };
}
export async function loadSettings(): Promise<ChatSettings> {
  const chat = SillyTavern.getCurrentChatId(),
    book = getChatWorldbookName('current');
  if (!chat) throw new Error('请先打开聊天。');
  return toView(chat, book, book ? await getWorldbook(book) : []);
}

export async function saveSetting(view: ChatSettings, group: Setting, remove = false): Promise<ChatSettings> {
  const { chat } = view;
  ensureCurrent(chat, view.book);
  const book = view.book ?? (await getOrCreateChatWorldbook('current'));
  ensureCurrent(chat, book);
  const target = (items: Setting[]) => items.find(item => item.id === group.id);
  const before = target(view.groups);
  if (remove && !before) throw new Error('没有找到要删除的设定。');
  await updateWorldbookWith(
    book,
    entries => {
      ensureCurrent(chat, book);
      const latest = readSettings(entries);
      if (JSON.stringify(target(latest)) !== JSON.stringify(before))
        throw new Error('这组设定已在别处修改。请返回刷新后再编辑。');
      if (!remove && latest.some(item => item.id !== group.id && item.名称 === group.名称))
        throw new Error('这份聊天已经有同名设定，请换个名字。');
      return mergeSettings(entries, remove ? [] : [group], group.id);
    },
    { render: 'immediate' },
  );
  // 等待酒馆的延迟保存，再核对绑定和本组内容。不拿过期快照覆盖其他人的写入。
  await new Promise(ok => setTimeout(ok, 1250));
  const entries = await getWorldbook(book);
  const result = toView(chat, book, entries);
  if (remove ? target(result.groups) : !groupsMatch(entries, [group]))
    throw new Error('未能确认保存结果，请先刷新查看。');
  return result;
}
