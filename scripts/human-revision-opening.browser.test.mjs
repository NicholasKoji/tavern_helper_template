import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc';
import * as sass from 'sass';

// Local regression harness. Real Vue components; Tavern APIs and AI are mocked.
// Run: PLAYWRIGHT_MODULE=<installed playwright> node scripts/human-revision-opening.browser.test.mjs
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve('src/人间修订中/界面/世界配置');
const statusRoot = path.join(root, '..', '状态栏');
const modules = {};
let counter = 0;
const styles = [];
function collect(filename) {
  if (modules[filename]) return filename;
  const record = (modules[filename] = { source: '', dependencies: {} });
  let source = fs.readFileSync(filename, 'utf8');
  if (filename.endsWith('.vue')) {
    const id = `data-v-opening-test-${counter++}`;
    // Static artwork can consist entirely of a template and scoped styles.
    if (!source.includes('<script')) source += '<script setup lang="ts">defineOptions({});</script>';
    const { descriptor } = parse(source, { filename });
    source = compileScript(descriptor, { id, inlineTemplate: true }).content;
    for (const style of descriptor.styles) {
      const css = style.lang === 'scss' ? sass.compileString(style.content).css : style.content;
      const result = compileStyle({ source: css, filename, id, scoped: style.scoped });
      assert.deepEqual(result.errors, []);
      styles.push(result.code);
    }
    record.scopeId = id;
  }
  record.source = /\.(vue|ts)$/.test(filename)
    ? ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      }).outputText
    : source;
  for (const match of record.source.matchAll(/require\(["']([^"']+)["']\)/g)) {
    const specifier = match[1].replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    if (['vue', 'pinia', 'yaml'].includes(specifier)) {
      record.dependencies[specifier] = specifier;
      continue;
    }
    if (specifier.endsWith('?url')) {
      record.dependencies[specifier] = 'asset';
      continue;
    }
    if (filename === path.join(statusRoot, 'App.vue') && specifier === './store') {
      record.dependencies[specifier] = 'status-store';
      continue;
    }
    if (filename === path.join(root, 'App.vue') && specifier === './store') {
      record.dependencies[specifier] = 'mock-store';
      continue;
    }
    const resolver = createRequire(filename);
    let resolved;
    try {
      resolved = resolver.resolve(specifier);
    } catch {
      resolved = resolver.resolve(specifier + '.ts');
    }
    record.dependencies[specifier] = collect(resolved);
  }
  return filename;
}
const entry = collect(path.join(root, 'App.vue'));
styles.unshift(
  fs.readFileSync(path.join(root, 'theme-tokens.css'), 'utf8'),
  fs.readFileSync(path.join(root, 'global.css'), 'utf8').replace(/@import[^;]+;/g, ''),
);
const openingStyleCount = styles.length;
const statusEntry = collect(path.join(statusRoot, 'App.vue'));
const statusStyles = [
  styles[0],
  fs.readFileSync(path.join(statusRoot, 'global.css'), 'utf8').replace(/@import[^;]+;/g, ''),
  ...styles.slice(0, openingStyleCount).filter(style => style.includes('.s-compose')),
  ...styles.splice(openingStyleCount),
];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', error => {
  errors.push(error.message);
  console.error(error.message);
});
await page.route('http://opening.test/**', route =>
  route.fulfill({ contentType: 'text/html', body: '<div id="app"></div>' }),
);
await page.goto('http://opening.test/');
await page.addScriptTag({ path: require.resolve('vue/dist/vue.global.js') });
const openingCss = await page.addStyleTag({ content: styles.join('\n') });
try {
  await page.evaluate(
    ({ modules, entry, statusEntry }) => {
      const state = Vue.ref({
        当前场景: {
          地点: { 一级区域: '', 二级区域: '', 三级地点: '' },
          日期: { 年: null, 月: null, 日: null },
          时间: { 时: null, 分: null },
        },
        主角: {
          启用: true,
          基础信息: { 姓名: '测试玩家', 性别: '', 年龄: -1, 身份: '', 目标: '' },
          外貌: {},
          性格: {},
          补充设定: '',
          穿着: {},
          私密状态: {},
        },
        NPC序列: {},
        现实编辑器: {},
      });
      const cache = {};
      const mocks = {
        vue: Vue,
        yaml: {}, // 此处只测档案展示，不执行世界书正文转换。
        pinia: { storeToRefs: value => value },
        asset: '',
        'mock-store': { useDataStore: () => ({ data: state }) },
        'status-store': {
          useDataStore: () => ({
            get data() {
              return state.value;
            },
          }),
        },
      };
      function load(id) {
        if (id in mocks) return mocks[id];
        if (cache[id]) return cache[id].exports;
        const module = (cache[id] = { exports: {} });
        const record = modules[id];
        new Function('require', 'module', 'exports', record.source)(
          specifier => load(record.dependencies[specifier]),
          module,
          module.exports,
        );
        if (record.scopeId) module.exports.default.__scopeId = record.scopeId;
        return module.exports;
      }
      window.__chatId = 'test';
      window.__messages = [];
      window.__entries = [];
      window.SillyTavern = {
        name1: '测试玩家',
        eventTypes: {},
        getCurrentChatId: () => window.__chatId,
        uuidv4: () => 'local-test',
        saveChat: async () => {
          window.__saved = true;
        },
      };
      window.__book = null;
      window.getWorldbookNames = () => (window.__book ? [window.__book] : []);
      window.getChatWorldbookName = () => window.__book;
      window.getOrCreateChatWorldbook = async () => (window.__book = '测试会话');
      window.setChatLorebook = async name => {
        window.__book = name;
      };
      window.deleteWorldbook = async () => {
        window.__entries = [];
        return true;
      };
      window.getWorldbook = async () => window.__entries;
      window.updateWorldbookWith = async (name, updater) => {
        if (name !== window.__book) throw new Error('写错聊天');
        window.__entries = await updater(window.__entries);
        return window.__entries;
      };
      window.createOrReplaceWorldbook = async (_, entries) => {
        window.__entries = entries;
        return true;
      };
      window.getChatMessages = () =>
        window.__messages.map(item => ({
          ...item,
          extra: window.__hideMarker ? {} : { send_date: 'test', extra: item.extra },
        }));
      window.createChatMessages = async items =>
        window.__messages.push(...items.map(item => ({ ...item, message_id: 1 })));
      window.Mvu = {
        getMvuData: () => ({ stat_data: state.value }),
        parseMessage: async message => ({
          stat_data: Object.fromEntries(
            JSON.parse(message.match(/<JSONPatch>([\s\S]+?)<\/JSONPatch>/)[1]).map(op => [op.path.slice(1), op.value]),
          ),
        }),
      };
      window.getPersona = () => ({ name: '江晚', description: '外地读完大学，接手母亲的老照相馆。' });
      window.eventOn = () => ({ stop() {} });
      window.getCurrentMessageId = () => 0;
      window.__requests = [];
      window.generate = async options => {
        window.__requests.push(options);
        const text = options.user_input.includes('下雨了')
          ? '雨落在遮阳篷上。'
          : options.user_input.includes('底片袋')
            ? '门上的铜铃只响了半声。\n\n方芸把一个磨得发白的牛皮纸袋推到柜台中央，手却没松开。\n\n“你妈当年说，这一卷洗出来，得等我自己来拿。”'
            : '测试开场正文';
        return `<thinking>隐藏内容</thinking><game>${text}</game><options>选择</options><comment>留言</comment><UpdateVariable>额外变量</UpdateVariable><StatusPlaceHolderImpl/>`;
      };
      window.generateRaw = async options => {
        window.__requests.push(options);
        if (window.__delay)
          await new Promise(resolve => {
            window.__resolveAi = resolve;
          });
        if (options.generation_id.startsWith('human-revision-setting-')) {
          if (options.user_input === '失败测试') return '格式错误';
          if (options.user_input === '取消测试')
            await new Promise(resolve => {
              window.__finishSetting = resolve;
            });
          if (options.user_input === '兼容测试' && options.json_schema) throw new Error('不支持结构化输出');
          return JSON.stringify({
            名称: '山谷',
            简介: '山中的村庄',
            知情边界: '只有村民知道上次来客',
            开场线索: '雨后山道湿滑',
            回应: '保留来客迷路的原因未知。',
            改动: options.user_input.includes('改成年初')
              ? [{ 操作: '改写', 编号: 2, 标题: '历史', 内容: '1986年初曾有来客。' }]
              : [
                  { 操作: '新增', 编号: 0, 标题: '来客', 内容: '每四十年有一名旅人误入。' },
                  { 操作: '新增', 编号: 0, 标题: '历史', 内容: '1986年曾有来客。' },
                ],
          });
        }
        if (options.generation_id.startsWith('human-revision-private-status-')) {
          const parts = options.json_schema.value.properties.可采用.properties.私密状态.required;
          const status = Object.fromEntries(
            parts.map(part => [part, { 外观描述: '外观测试数据'.repeat(12), 当前状态: '状态测试数据'.repeat(12) }]),
          );
          return JSON.stringify({ 可采用: { 私密状态: status } });
        }
        if (options.generation_id.startsWith('human-revision-scenes-')) {
          const prompt = options.ordered_prompts[0].content;
          const pick = prompt.includes('设计 3 个');
          const names = window.__finalCast ?? (prompt.includes('只能且必须让这些配角在场：林澈') ? ['林澈'] : []);
          const base = {
            年: '1998',
            月: '5',
            日: '7',
            时: '9',
            分: '30',
            一级区域: '临海市',
            二级区域: '老厂区',
            三级地点: '照相馆',
          };
          return JSON.stringify({
            候选: pick
              ? [
                  {
                    ...base,
                    标题: '没人来取的底片',
                    初始情境: '方芸拿着一只发黄的底片袋进了照相馆。她说，二十年前就付过钱了。',
                    在场角色: ['方芸'],
                  },
                  {
                    ...base,
                    标题: '最后一张合影',
                    时: '16',
                    分: '15',
                    三级地点: '老厂大门',
                    初始情境: '厂牌明早就拆。许舟借来了三脚架，等来的人却比说好的少了一半。',
                    在场角色: ['许舟'],
                  },
                  {
                    ...base,
                    标题: '借一晚暗房',
                    时: '21',
                    分: '40',
                    初始情境: '卷帘门刚落下一半，门缝里递进来一张名片。余雯想借暗房用一晚，价钱随便开。',
                    在场角色: ['余雯'],
                  },
                ]
              : [{ ...base, 标题: '散场之后', 初始情境: '宾客已经散去，有人在门边等车。', 在场角色: names }],
          });
        }
        if (options.generation_id.startsWith('human-revision-protagonist-') && options.json_schema) {
          window.__protagonistFields = options.json_schema.value.properties.可采用.required;
          return JSON.stringify({ 结论: '只给了说明', 可采用: {} });
        }
        if (options.generation_id.startsWith('human-revision-protagonist-'))
          return JSON.stringify({
            结论: '回到老城的第二年，她开始学着独立经营照相馆。',
            理由: '酒馆人设',
            可执行约束: [],
            可采用: {
              性别: '女',
              年龄: '26',
              身份与位置: '照相馆店主',
              追求: '把母亲留下的老底片修好，交还给原来的客人。',
              性格主色: '细心',
              上装: '白衬衣',
              当前状态: '刚刚接手照相馆',
            },
          });
        if (options.generation_id.startsWith('human-revision-cast-')) {
          const person = (姓名, 年龄, 性别, 身份, 关系定位) => ({
            姓名,
            年龄,
            性别,
            身份,
            关系定位,
            好感度: 0,
            性格主色: '直爽',
            性格与声音: '说话快，喜欢打比方。',
            当前状态: '在为月底的房租发愁。',
            当前想法: '这两天得再接一单。',
            身高: '172 cm',
            体型: '瘦削',
            面容气质: '眉骨很高，常带笑意。',
            身体特征: '掌心有老茧。',
            罩杯: '不适用',
            穿着: { 上装: '白衬衫', 下装: '牛仔裤', 内衣: '棉质', 袜子: '白袜', 鞋子: '布鞋', 配饰: '无' },
          });
          if (options.user_input.includes('重名'))
            return JSON.stringify({ 人物: [person('许舟', '31', '男', '师傅', '住在码头旁。')], 同批关系: [] });
          if (options.user_input.includes('合伙人'))
            return JSON.stringify({
              人物: [person('余雯', '29', '女', '暗房技师', '许舟的表姐，想找人合开照相馆，尚未认识主角。')],
              同批关系: [],
            });
          return JSON.stringify({
            人物: [
              person('许舟', '31', '男', '修船师傅', '在老码头接活，附近的渔户都认他的手艺。'),
              person('方芸', '36', '女', '五金店老板', '替船厂老工友代购零件，习惯记账。'),
              person('周野', '24', '男', '渡船售票员', '每天替过海上班的街坊捎报纸。'),
            ],
            同批关系: [
              { 甲: '许舟', 乙: '方芸', 关系: '许舟还欠方芸两箱螺丝的钱。' },
              { 甲: '方芸', 乙: '周野', 关系: '方芸和周野是邻居。' },
            ],
          });
        }
        if (options.generation_id.startsWith('human-revision-world-')) {
          const ask = options.user_input;
          if (ask === '先聊聊这里的年轻人')
            return JSON.stringify({
              回应: '和她一起长大的那批人里，留在老城的也有好几种活法。',
              改动: [
                {
                  操作: '新增',
                  编号: 0,
                  标题: '回乡的同学',
                  内容: '她的同学有的跟着父辈进了新厂，有的合租了旧厂门口的铺面，给附近的渔船修发动机。',
                },
              ],
              追问: '她跟哪一拨人更熟？',
              方向: ['她常去修理铺串门', '她的发小在新厂当学徒'],
            });
          const past = ask === '新厂搬去了海湾对岸';
          return JSON.stringify({
            回应: past
              ? '这样一来，住在老城和去新厂上班，就成了两件事。'
              : '看看谁会来照相吧。顺着老客人的相册，能聊到这座城的来历。',
            改动: past
              ? [
                  {
                    操作: '新增',
                    编号: 0,
                    标题: '船厂搬迁',
                    内容: '四十年前，造船厂从内陆招来一批技术工，在港边给他们安了家。去年新厂搬到海湾对岸，老城的早班渡船又挤了起来。',
                  },
                ]
              : [
                  {
                    操作: '新增',
                    编号: 0,
                    标题: '船厂家属区',
                    内容: '她大学毕业回乡，接手了母亲在船厂家属区开的照相馆。当年来店里拍结婚照的工人，如今带着孙辈来拍全家福。',
                  },
                ],
            追问: past ? '老厂那块地如今怎么用？' : '这几年，靠船厂吃饭的人家过得怎么样？',
            方向: past ? ['建起了海鲜市场', '改成了技校'] : ['新厂搬去了海湾对岸', '船厂接了不少海外订单'],
          });
        }
        if (options.generation_id.startsWith('human-revision-location-'))
          return JSON.stringify({
            结论: '地点建议',
            理由: '',
            可执行约束: [],
            可采用: window.__badLocation
              ? { 'opening.location.1': '临海市' }
              : {
                  'opening.location.1': '试图替换原地点',
                  'opening.location.2': '老港区',
                  'opening.location.3': '灯塔街咖啡馆',
                },
          });
        const prompt = options.ordered_prompts.map(item => item.content || '').join('\n');
        const target = prompt.match(/目标字段 ID：([^\n]+)/)?.[1];
        return JSON.stringify({
          结论: '测试建议',
          理由: '',
          可执行约束: [],
          可采用: { [target]: '仅当前字段的建议', 'society.economy': '越界内容应丢弃' },
        });
      };
      const app = Vue.createApp(load(entry).default);
      app.mount('#app');
      window.__mountStatus = () => {
        window.getLastMessageId = () => 1;
        app.unmount();
        state.value = window.__messages[0].data.stat_data;
        window.__status = state.value;
        window.toastr = {
          success() {},
          error(text) {
            throw new Error(text);
          },
        };
        window.Mvu.parseMessage = async message => {
          window.__changes = JSON.parse(message.match(/<JSONPatch>([\s\S]+?)<\/JSONPatch>/)[1]);
          return { stat_data: state.value };
        };
        window.Mvu.replaceMvuData = async () => true;
        Vue.createApp(load(statusEntry).default).mount('#app');
      };
    },
    { modules, entry, statusEntry },
  );
  const button = name => page.getByRole('button', { name, exact: true });
  const visit = name => page.locator('nav').getByRole('button', { name, exact: true }).click();
  const world = page.locator('section[aria-label="世界设定"]');
  await page.getByRole('heading', { name: '你先想到了什么？' }).waitFor();
  assert.equal(await page.locator('.step-item').count(), 4);
  assert.deepEqual(await page.locator('nav button').allTextContents(), ['世界', '人物', '编辑器', '开场']);
  assert.equal(await page.locator('nav [aria-current]').textContent(), '世界');
  assert.equal(await world.locator('textarea').count(), 1);
  assert.equal(await world.locator('.question-card').count(), 0);
  assert.equal(await page.getByText(/叙事偏好|叙事视角|体验倾向|文风|节奏/).count(), 0);
  if (process.env.OPENING_SCREENSHOT) {
    for (const width of [860, 288]) {
      await page.setViewportSize({ width, height: 900 });
      await page
        .locator('main')
        .screenshot({ path: process.env.OPENING_SCREENSHOT.replace('.png', '-' + width + '.png') });
    }
  }
  await visit('开场');
  const sceneCapture = async key => {
    if (process.env.OPENING_SCREENSHOT)
      await page
        .locator('main')
        .screenshot({ path: process.env.OPENING_SCREENSHOT.replace('.png', '-scene-' + key + '.png') });
  };
  const details = page.locator('.opening .settings');
  assert.equal(await page.locator('.opening input:visible').count(), 0);
  await sceneCapture('start');
  await button('自定义开场').click();
  await details.click();
  await page.getByLabel('开场日期月', { exact: true }).fill('2');
  await page.getByLabel('开场日期日', { exact: true }).fill('30');
  await button('生成预览').click();
  assert.equal(await page.evaluate(() => window.__requests.length), 0);
  await page.locator('.opening [role=alert]').waitFor();
  await button('清空详细设置').click();
  await page.locator('.time-grid input').first().fill('19');
  await page.locator('#situation').fill('从散场后开始，等车时再遇。');
  await button('生成预览').click();
  await page.locator('.preview-text').waitFor();
  assert.equal(await button('确认开局').isEnabled(), true);
  assert.match(await page.locator('.scene-info').first().textContent(), /19:30/);
  assert.match(await page.evaluate(() => window.__requests.at(-1).user_input), /从散场后开始/);
  assert.equal(await page.evaluate(() => window.__messages.length), 0);
  await button('返回设置').click();
  assert.equal(await page.locator('.time-grid input').last().inputValue(), '');
  await button('清空详细设置').click();
  await page.locator('#situation').fill('');
  await button('收起').click();
  await button('返回开场方式').click();
  await visit('世界');
  const idea = page.getByRole('textbox', { name: '你的世界灵感' });
  await button('让 AI 先想').click();
  await world.getByText('船厂家属区', { exact: false }).first().waitFor();
  const originalWorld = await page.evaluate(() => window.__requests.at(-1));
  assert.deepEqual(
    originalWorld.ordered_prompts.map(item => item.role ?? item),
    ['system', 'user_input'],
  );
  assert.doesNotMatch(JSON.stringify(originalWorld), /现实编辑器|七号渡口|卖早点|初始情境|主角受影响|私密状态/);
  await button('撤回上轮').click();
  // Both editor settings must yield the same world prompt, even with a custom editor and a filled first scene.
  await visit('编辑器');
  const editor = page.locator('.editor');
  assert.equal(await editor.getByRole('switch').count(), 0);
  await editor.getByRole('group', { name: '知晓范围' }).getByText('部分角色').click();
  await editor.getByLabel('除了主角，还有谁知道？').fill('苏晴');
  await editor.getByLabel('谁能看见编辑器').selectOption('任何人都不可见');
  assert.equal(await editor.getByLabel('出现方式').count(), 0);
  await editor.getByRole('group', { name: '知晓范围' }).getByText('仅主角').click();
  await editor.getByLabel('谁能看见编辑器').selectOption('仅主角可见');
  await page.getByRole('switch').check();
  await page.locator('[id="editor.limit"]').fill('仅在海上可用');
  await visit('世界');
  await button('试试这句').click();
  assert.match(await idea.inputValue(), /照相馆/);
  await button('发给 AI').click();
  await button('新厂搬去了海湾对岸').waitFor();
  assert.deepEqual(await page.evaluate(() => window.__requests.at(-1).ordered_prompts), originalWorld.ordered_prompts);
  if (process.env.OPENING_SCREENSHOT)
    await page.locator('main').screenshot({ path: process.env.OPENING_SCREENSHOT.replace('.png', '-dialogue.png') });
  await button('新厂搬去了海湾对岸').click();
  await button('改成了技校').waitFor();
  if (process.env.OPENING_SCREENSHOT)
    await page.locator('main').screenshot({ path: process.env.OPENING_SCREENSHOT.replace('.png', '-past.png') });
  const follow = await page.evaluate(() => window.__requests.at(-1));
  assert.equal(follow.json_schema.name, 'world_conversation');
  assert.match(follow.ordered_prompts[0].content, /船厂家属区/);
  assert.match(follow.ordered_prompts[0].content, /靠船厂吃饭/);
  assert.doesNotMatch(
    JSON.stringify(follow),
    /编辑器|常识同步|仅在海上可用|开局|七号渡口|人间修订中|叙事约束|怪谈|世界规则/,
  );
  await idea.fill('先聊聊这里的年轻人');
  await button('发给 AI').click();
  await button('她常去修理铺串门').waitFor();
  const changedTopic = await page.evaluate(() => window.__requests.at(-1));
  assert.match(changedTopic.ordered_prompts[0].content, /船厂家属区.*船厂搬迁/);
  assert.equal(await page.getByRole('button', { name: /世界草稿.*3/ }).count(), 1);
  if (process.env.OPENING_SCREENSHOT)
    await page.locator('main').screenshot({ path: process.env.OPENING_SCREENSHOT.replace('.png', '-topic.png') });
  await button('撤回上轮').click();
  assert.equal(await idea.inputValue(), '先聊聊这里的年轻人');
  await idea.fill('再加一条船厂家属区');
  await button('发给 AI').click();
  await world.getByRole('alert').waitFor();
  assert.equal(await idea.inputValue(), '再加一条船厂家属区');
  await button('直接记入草稿').click();
  await button('撤回上轮').click();
  assert.equal(await idea.inputValue(), '再加一条船厂家属区');
  await idea.fill('');
  await page.getByRole('button', { name: /世界草稿.*2/ }).click();
  await button('编辑船厂家属区').click();
  await world.getByLabel('设定', { exact: true }).fill('她接手了母亲在船厂家属区开的照相馆。');
  await button('改好').click();
  const beforeNav = await page.evaluate(() => window.__requests.length);
  await button('去人物').click();
  const capturePeople = async key => {
    if (process.env.OPENING_SCREENSHOT)
      await page
        .locator('main')
        .screenshot({ path: process.env.OPENING_SCREENSHOT.replace('.png', '-' + key + '.png') });
  };
  const people = page.locator('section[aria-label="人物设定"]');
  await capturePeople('first');
  await button('根据人设生成').click();
  await page.getByRole('dialog').waitFor();
  assert.ok((await page.evaluate(() => window.__protagonistFields)).includes('身份与位置'));
  assert.match(await page.evaluate(() => window.__requests.at(-1).ordered_prompts[1].content), /外地读完大学/);
  await button('采用此建议').click();
  assert.match(await people.locator('.hero').innerText(), /江晚[\s\S]*照相馆店主/);
  assert.match(await people.locator('.hero').innerText(), /把母亲留下的老底片/);
  await capturePeople('hero');
  await button('AI 推荐三位人物').click();
  await button('换一批').waitFor();
  const castReq = await page.evaluate(() => window.__requests.at(-1));
  assert.equal(castReq.json_schema.name, 'character_cast');
  assert.match(castReq.ordered_prompts[0].content, /船厂家属区.*江晚.*照相馆店主/);
  assert.doesNotMatch(castReq.ordered_prompts[0].content, /仅在海上可用|七号渡口|常识同步/);
  assert.equal(await people.locator('.member').count(), 0);
  await page.getByLabel('选择许舟').check();
  await page.getByLabel('选择方芸').check();
  assert.equal(await people.locator('.included').count(), 1);
  await capturePeople('recommend');
  await button('加入所选 · 2').click();
  assert.equal(await people.locator('.member').count(), 2);
  await button('编辑许舟').click();
  assert.match(await page.getByLabel('人物关系').inputValue(), /两箱螺丝/);
  await button('完成').click();
  const newIdea = people.locator('#cast-idea');
  await newIdea.fill('重名测试');
  await button('按描述生成人物').click();
  await people.getByRole('alert').waitFor();
  assert.equal(await newIdea.inputValue(), '重名测试');
  await newIdea.fill('给照相馆找个合伙人，和主角还不认识。');
  await button('按描述生成人物').click();
  await button('加入人物').waitFor();
  assert.match(await page.evaluate(() => window.__requests.at(-1).ordered_prompts[0].content), /许舟.*方芸/);
  assert.equal(await people.locator('.member').count(), 2);
  await capturePeople('custom');
  await button('加入人物').click();
  assert.equal(await people.locator('.member').count(), 3);
  await capturePeople('roster');
  await button('手动添加').click();
  await page.getByLabel('姓名', { exact: true }).fill('林澈');
  await visit('开场');
  assert.equal(await button('确认开局').count(), 0);
  await visit('编辑器');
  assert.equal(await page.getByRole('switch').isChecked(), true);
  assert.equal(await page.evaluate(() => window.__requests.length), beforeNav + 5);
  const workshop = page.locator('section[aria-label="现实设定"]');
  const input = workshop.locator('.s-compose textarea');
  await workshop.getByRole('button', { name: '新增' }).click();
  await input.fill('山村每四十年会有旅人误入。上一位在1986年来过。');
  await button('AI 整理').click();
  await button('保存到开局').waitFor();
  await input.fill('把日期改成年初');
  await button('AI 整理').click();
  const editRequest = await page.evaluate(() => window.__requests.at(-1));
  assert.equal(editRequest.json_schema.name, 'reality_setting');
  assert.match(editRequest.ordered_prompts[0].content, /1986年曾有来客/);
  await button('历史').click();
  assert.match(await workshop.getByLabel('条目正文').inputValue(), /年初/);
  await button('撤回整理').click();
  assert.equal(await input.inputValue(), '把日期改成年初');
  await button('AI 整理').click();
  const download = page.waitForEvent('download');
  await workshop.getByRole('button', { name: '导出' }).click();
  const exported = await (await download).path();
  assert.equal(JSON.parse(fs.readFileSync(exported, 'utf8')).设定.起点, '');
  await button('保存到开局').click();
  assert.equal(await page.evaluate(() => window.__book), null);
  await button('下一步 · 开场').click();
  await button('挑选开场').click();
  await page.locator('.choice').first().waitFor();
  assert.equal(await page.locator('.choice').count(), 3);
  const brainstorm = await page.evaluate(() => window.__requests.at(-1));
  assert.equal(brainstorm.json_schema.name, 'opening_scenes');
  assert.match(brainstorm.ordered_prompts[0].content, /雨后山道湿滑/);
  assert.doesNotMatch(JSON.stringify(brainstorm), /1986年初|山谷|村民知道/);
  assert.match(brainstorm.ordered_prompts[0].content, /船厂搬迁.*方芸/);
  await sceneCapture('choices');
  await button('换一批').click();
  assert.match(await page.evaluate(() => window.__requests.at(-1).ordered_prompts[0].content), /避开上一批.*底片袋/);
  await page.locator('.choice').first().click();
  await page.locator('.preview-text').waitFor();
  const selected = await page.evaluate(() => window.__requests.at(-1).user_input);
  assert.match(selected, /底片袋/);
  assert.doesNotMatch(selected, /名片|三脚架/);
  await sceneCapture('preview');
  await button('重选一幕').click();
  await page.locator('.choice').nth(1).click();
  await page.locator('.preview-text').waitFor();
  assert.match(await page.evaluate(() => window.__requests.at(-1).user_input), /三脚架/);
  assert.equal(await page.evaluate(() => window.__messages.length), 0);
  await button('重选一幕').click();
  await button('返回设置').click();
  await button('自定义开场').click();
  await sceneCapture('custom');
  await details.click();
  await page.getByRole('checkbox', { name: '仅主角出场' }).check();
  await page.getByRole('checkbox', { name: '林澈', exact: true }).check();
  assert.equal(await page.getByRole('checkbox', { name: '仅主角出场' }).isChecked(), false);
  await sceneCapture('details');
  // One composite suggestion: preserve known locations, preview/edit/cancel, atomic adoption.
  assert.equal(await page.locator('.location-ai-btn').count(), 1);
  assert.equal(await page.locator('.location-grid button').count(), 0);
  await page.locator('.location-grid input').first().fill('玩家指定城市');
  await page.locator('.location-ai-btn').click();
  await page.locator('.values-grid textarea').first().waitFor();
  assert.equal(await page.locator('.values-grid textarea').count(), 3);
  assert.equal(await page.locator('.values-grid textarea').first().inputValue(), '玩家指定城市');
  assert.equal(await page.locator('.location-grid input').nth(1).inputValue(), '');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  assert.equal(await page.locator('.location-grid input').nth(2).inputValue(), '');
  await page.locator('.location-ai-btn').click();
  await page.locator('.values-grid textarea').nth(2).fill('玩家修改的咖啡馆');
  await page.getByRole('button', { name: '采用此建议' }).click();
  assert.deepEqual(await page.locator('.location-grid input').evaluateAll(inputs => inputs.map(i => i.value)), [
    '玩家指定城市',
    '老港区',
    '玩家修改的咖啡馆',
  ]);
  for (const input of await page.locator('.location-grid input').all()) await input.fill('');
  await page.evaluate(() => {
    window.__badLocation = true;
  });
  await page.locator('.location-ai-btn').click();
  await page.getByText('地点建议还不完整，请再试一次。', { exact: true }).waitFor();
  assert.equal(await page.locator('.ai-modal-overlay').count(), 0);
  assert.deepEqual(await page.locator('.location-grid input').evaluateAll(inputs => inputs.map(i => i.value)), [
    '',
    '',
    '',
  ]);
  await page.evaluate(() => {
    window.__badLocation = false;
  });
  await page.evaluate(() => {
    window.__delay = true;
    window.__resolveAi = null;
  });
  await page.locator('.location-ai-btn').click();
  await page.waitForFunction(() => Boolean(window.__resolveAi));
  await page.locator('.location-grid input').first().fill('后来填写的城市');
  await page.evaluate(() => {
    window.__delay = false;
    window.__resolveAi();
  });
  await page.locator('.modal-stale-alert').waitFor();
  assert.equal(await page.getByRole('button', { name: '采用此建议' }).isDisabled(), true);
  await page.getByRole('button', { name: '重新生成', exact: true }).click();
  await page.locator('.values-grid textarea').first().waitFor();
  assert.equal(await page.locator('.values-grid textarea').first().inputValue(), '后来填写的城市');
  await page.locator('.values-grid textarea').nth(2).fill('');
  await page.getByRole('button', { name: '采用此建议' }).click();
  assert.equal(await page.locator('.ai-modal-overlay').count(), 1);
  assert.equal(await page.locator('.location-grid input').nth(1).inputValue(), '');
  await page.getByRole('button', { name: '取消', exact: true }).click();

  await page.getByRole('textbox', { name: '开场日期年', exact: true }).fill('1995');
  await page.getByRole('textbox', { name: '开场日期月', exact: true }).fill('6');
  await page.getByRole('textbox', { name: '开场日期日', exact: true }).fill('8');
  const locations = ['城市 / A', '北区·沿河', '楼内 > 房间'];
  for (let i = 0; i < 3; i++) await page.locator('.location-grid input').nth(i).fill(locations[i]);
  await button('生成预览').click();
  await page.locator('.preview-text').waitFor();
  const request = await page.evaluate(() => window.__requests.at(-1));
  assert.equal(request.preset_name, 'in_use');
  assert.deepEqual(request.overrides.chat_history.prompts, []);
  assert.equal(request.overrides.chat_history.with_depth_entries, false);
  assert.equal(await page.locator('.preview-text').innerText(), '测试开场正文');
  const prompt = request.user_input;
  assert.match(prompt, /雨后山道湿滑/);
  assert.doesNotMatch(prompt, /1986年初|山谷|村民知道/);
  assert.match(prompt, /许舟还欠方芸两箱螺丝的钱/);
  assert.doesNotMatch(prompt, /周野|重名测试/);
  assert.match(prompt, /仅在海上可用/);
  assert.match(prompt, /开场前现实编辑器就已存在/);
  assert.doesNotMatch(prompt, /900~1500|叙事视角|文风|体验倾向|节奏/);
  for (const value of locations) assert.ok(prompt.includes(value));
  assert.ok(!prompt.includes('"社会生活"'));
  assert.match(prompt, /她接手了母亲在船厂家属区开的照相馆/);
  assert.match(prompt, /船厂搬迁/);
  assert.doesNotMatch(prompt, /船厂接了不少海外订单|先聊聊这里的年轻人|改成了技校|回乡的同学|再加一条船厂家属区/);
  assert.ok(!prompt.includes('"叙事偏好"'));
  assert.ok(!prompt.includes('"localId"'));
  await page.getByLabel('修改意见').fill('下雨了');
  await button('按意见改写').click();
  const rewrite = await page.evaluate(() => window.__requests.at(-1));
  assert.equal(rewrite.preset_name, 'in_use');
  assert.match(rewrite.user_input, /上一版开场正文】\n测试开场正文/);
  assert.match(rewrite.user_input, /下雨了/);
  await page.getByLabel('修改意见').fill('把镜头移到门外');
  await button('按意见改写').click();
  assert.match(await page.evaluate(() => window.__requests.at(-1).user_input), /上一版开场正文】\n雨落在遮阳篷上。/);
  // Saving/restoring never needs a real Tavern write.
  page.once('dialog', dialog => dialog.accept('开场浏览器测试'));
  await page.getByRole('button', { name: '保存方案' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('人间修订中:开场配置方案库:v6')));
  assert.equal(saved.plans[0].schemaVersion, 6);
  assert.match(saved.plans[0].表单快照.构建设定[0].条目[1].内容, /1986年初/);
  assert.equal(saved.plans[0].表单快照.世界设定.length, 2);
  const cast = saved.plans[0].表单快照.重要角色;
  assert.deepEqual(
    cast.map(p => p.姓名),
    ['许舟', '方芸', '余雯', '林澈'],
  );
  assert.match(cast[0].当前想法, /再接一单/);
  assert.match(cast[1].关系定位, /螺丝/);
  assert.doesNotMatch(cast[1].关系定位, /周野/);
  assert.match(cast[2].关系定位, /尚未认识主角/);
  assert.equal(cast[0].穿着.上装, '白衬衫');
  assert.ok(!('当前状态' in saved.plans[0].表单快照.主角));
  assert.ok(!('叙事偏好' in saved.plans[0].表单快照));
  assert.deepEqual(Object.values(saved.plans[0].表单快照.开局.起始地点), locations);
  assert.deepEqual(saved.plans[0].表单快照.开局.时间, { 时: '9', 分: '30' });
  assert.deepEqual(saved.plans[0].表单快照.开局.在场角色, [3]);
  await button('返回设置').click();
  await page.locator('.location-grid input').nth(2).fill('临时改动');
  await page.getByRole('button', { name: /方案库/ }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: '套用', exact: true }).click();
  await button('直接开场').waitFor();
  await details.click();
  assert.equal(await page.getByRole('checkbox', { name: '林澈' }).isChecked(), true);
  assert.equal(saved.plans[0].表单快照.让现实编辑器参与世界观生成, true);
  assert.equal(await page.locator('.location-grid input').nth(2).inputValue(), locations[2]);
  // Narrow Tavern frames must fit every tab without horizontal scrolling.
  for (const width of [1280, 760, 390, 320, 288]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['世界', '人物', '编辑器', '开场']) {
      await visit(name);
      if (name === '世界') {
        assert.equal(await world.locator('.current').count(), 0);
        assert.equal(await page.getByRole('button', { name: /世界草稿.*2/ }).count(), 1);
      }
      if (name === '人物') {
        await button('编辑林澈').click();
        assert.equal(await page.getByLabel('姓名', { exact: true }).inputValue(), '林澈');
        for (const summary of await page.locator('.profile summary').all()) await summary.click();
      }
      if (name === '开场') assert.equal(await page.locator('.opening summary').count(), 0);
      const layout = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        nav: document.querySelector('nav').scrollWidth,
        row: new Set([...document.querySelectorAll('nav button')].map(el => el.offsetTop)).size,
        active: document.querySelector('nav [aria-current]').textContent,
      }));
      assert.equal(layout.row, 1);
      assert.equal(layout.active, name);
      assert.ok(layout.width <= width && layout.nav <= width, `${name} overflow at ${width} ${JSON.stringify(layout)}`);
    }
  }
  for (const id of ['neon', 'terminal', 'astrolabe', 'archive']) {
    await button('设置与主题偏好').click();
    await page.locator('input[value="' + id + '"]').click();
    assert.equal(await page.locator('main').getAttribute('data-theme'), id);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 288);
  }
  await button('清空详细设置').click();
  await button('自定义开场').click();
  await page.locator('#situation').fill('');
  await button('返回开场方式').click();
  await button('收起').click();
  await page.evaluate(() => {
    window.__delay = true;
    window.__resolveAi = null;
  });
  await button('直接开场').click();
  await page.waitForFunction(() => Boolean(window.__resolveAi));
  assert.equal(await button('直接开场').isDisabled(), true);
  await page.evaluate(() => {
    window.__chatId = 'other';
    window.__delay = false;
    window.__resolveAi();
  });
  await page.getByText(/聊天或设定已变化/).waitFor();
  assert.equal(await page.evaluate(() => window.__messages.length), 0);
  await page.evaluate(() => {
    window.__chatId = 'test';
    window.__hideMarker = true;
    window.__finalCast = ['许舟', '方芸', '林澈'];
  });
  await button('直接开场').click();
  await button('重试保存').waitFor();
  assert.deepEqual(await page.evaluate(() => [window.__book, window.__entries.length, window.__messages.length]), [
    '测试会话',
    4,
    1,
  ]);
  await page.evaluate(() => {
    window.__hideMarker = false;
  });
  await button('重试保存').click();
  await page.getByText('第一幕已写入聊天').waitFor();
  const written = await page.evaluate(() => ({
    messages: window.__messages,
    entries: window.__entries,
    saved: window.__saved,
  }));
  assert.equal(written.saved, true);
  assert.equal(written.entries.length, 4);
  assert.match(written.entries[3].content, /1986年初/);
  assert.doesNotMatch(JSON.stringify(written.messages), /生效规则|1986年初|山谷/);
  assert.equal(written.messages.length, 1);
  assert.match(written.messages[0].message, /^测试开场正文\n\n<UpdateVariable>/);
  assert.deepEqual(written.messages[0].data.stat_data.当前场景, {
    地点: { 一级区域: '临海市', 二级区域: '老厂区', 三级地点: '照相馆' },
    日期: { 年: 1998, 月: 5, 日: 7 },
    时间: { 时: 9, 分: 30 },
  });
  assert.equal(await button('确认开局').count(), 0);
  const data = written.messages[0].data.stat_data;
  assert.ok(!('当前状态' in data.主角) && !('最近反馈' in data.现实编辑器));
  assert.deepEqual(
    [data.主角, ...Object.values(data.NPC序列)].map(p => Object.keys(p.私密状态).length),
    [9, 2, 9, 0, 0],
  );
  assert.equal(
    await page.evaluate(
      () => window.__requests.filter(r => r.generation_id.startsWith('human-revision-private-status-')).length,
    ),
    3,
  );
  await openingCss.evaluate(node => node.remove());
  await page.addStyleTag({ content: statusStyles.join('\n') });
  await page.evaluate(() => window.__mountStatus());
  const bar = page.locator('.status-shell');
  await bar.waitFor();
  const captureStatus = async key => {
    if (process.env.STATUS_SCREENSHOT)
      await bar.screenshot({ path: process.env.STATUS_SCREENSHOT.replace('.png', '-' + key + '.png') });
  };
  assert.doesNotMatch(await bar.innerText(), /摘要|最近反馈|主角状态/);
  const firstGroup = bar.locator('.s-item').first();
  await firstGroup.waitFor();
  assert.match(await bar.innerText(), /山谷/);
  await button('收起状态栏').click();
  assert.equal(await bar.locator('nav').isVisible(), false);
  await button('展开状态栏').click();
  await firstGroup.click();
  await page.setViewportSize({ width: 390, height: 900 });
  await button('历史').click();
  await captureStatus('编辑');
  await workshop.getByLabel('设定名称').fill('洞天');
  await workshop.getByLabel('启用这组设定').uncheck();
  await button('写入聊天世界书').click();
  await firstGroup.waitFor();
  assert.match(await firstGroup.innerText(), /已暂停/);
  assert.equal(await page.evaluate(() => window.__entries.filter(e => !e.enabled).length), 2);
  await button('构建设定').click();
  await input.fill('取消测试');
  await button('AI 整理').click();
  await button('停止').click();
  await page.evaluate(() => window.__finishSetting());
  assert.equal(await input.inputValue(), '取消测试');
  await input.fill('失败测试');
  await button('AI 整理').click();
  await workshop.getByRole('alert').waitFor();
  assert.equal(await input.inputValue(), '失败测试');
  await input.fill('兼容测试');
  await button('AI 整理').click();
  await button('撤回整理').click();
  assert.deepEqual(await page.evaluate(() => window.__requests.slice(-2).map(o => !!o.json_schema)), [true, false]);
  await input.fill('今晚渡口加开一班船。');
  await captureStatus('新增');
  await button('保留原文').click();
  await page.setViewportSize({ width: 288, height: 900 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 288);
  await button('写入聊天世界书').click();
  await bar.locator('.s-item').nth(1).waitFor();
  assert.match(await page.evaluate(() => window.__entries[4].content), /第 1 楼之后.*[\s\S]*今晚渡口加开一班船/);
  await firstGroup.click();
  await workshop.getByLabel('启用这组设定').check();
  await button('写入聊天世界书').click();
  await firstGroup.waitFor();
  assert.match(await firstGroup.innerText(), /洞天/);
  assert.equal(await page.evaluate(() => window.__entries.every(e => e.enabled)), true);
  await bar.locator('.s-item').nth(1).click();
  await button('删除整组').click();
  await button('确认删除').click();
  await firstGroup.waitFor();
  assert.equal(await bar.locator('.s-item').count(), 1);
  await workshop.getByLabel('导入设定文件').setInputFiles(exported);
  await workshop.getByLabel('设定名称').waitFor();
  assert.equal(await workshop.getByLabel('设定名称').inputValue(), '山谷');
  await button('返回设定列表').click();
  await button('放弃修改').click();
  await firstGroup.waitFor();
  assert.equal(await page.evaluate(() => window.__entries.length), 4);
  assert.deepEqual(await page.evaluate(() => window.__entries.slice(0, 2)), written.entries.slice(0, 2));
  assert.equal(await page.evaluate(() => window.__changes), undefined);
  for (const width of [288, 320, 390, 760, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [label, key] of [
      ['总览', 'overview'],
      ['主角', 'hero'],
      ['NPC', 'npc'],
    ]) {
      await bar.locator('.page-tabs button').filter({ hasText: label }).click();
      if (width === 390) await captureStatus(key);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        key + ' overflow at ' + width,
      );
    }
    assert.equal(await bar.getByText('关系定位', { exact: true }).count(), 1);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.getByLabel('切换 NPC').selectOption('方芸');
  await button('外貌').click();
  await bar.getByText('面容气质').waitFor();
  await button('穿着').click();
  await bar.getByText('白衬衫').waitFor();
  await bar.locator('.profile-tabs button').last().click();
  await page.setViewportSize({ width: 288, height: 900 });
  const parts = bar.locator('.part-strip button');
  assert.equal(await parts.count(), 9);
  assert.equal(await parts.evaluateAll(nodes => new Set(nodes.map(n => n.offsetTop)).size), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 288);
  await parts.nth(2).click();
  assert.equal(await parts.nth(2).getAttribute('aria-pressed'), 'true');
  await captureStatus('parts');
  assert.equal(await bar.locator('dd').count(), 2);
  await page.getByLabel('切换 NPC').selectOption('许舟');
  await bar.locator('.profile-tabs button').last().click();
  assert.equal(await parts.count(), 2);
  await page.getByLabel('切换 NPC').selectOption('余雯');
  await bar.locator('.profile-tabs button').last().click();
  await bar.getByText('这一层还没有私密状态记录。').waitFor();
  await page.getByLabel('切换主题').selectOption('astrolabe');
  assert.equal(await bar.getAttribute('data-theme'), 'astrolabe');
  await button('主角').click();
  await captureStatus('night');
  await bar.locator('.profile-tabs button').last().click();
  assert.equal(await parts.count(), 9);
  assert.deepEqual(errors, []);
  console.log('Status UI: PASS (opening profiles, chat settings, tabs, theme, NPC switch, 288–1280px)');
  console.log(
    'Opening UI: PASS (world, people, direct start, choices, custom, revision, locations, save/restore, four themes, 288–1280px)',
  );
} finally {
  await browser.close();
}
