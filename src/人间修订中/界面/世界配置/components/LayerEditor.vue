<template>
  <section class="stack editor">
    <div>
      <h2>谁知道编辑器的存在？</h2>
      <div v-if="form.主角.启用" class="pick" role="group" aria-label="知晓范围">
        <button
          v-for="option in awareness"
          :key="option"
          type="button"
          :aria-pressed="editor.知晓范围 === option"
          @click="select(option)"
        >
          {{ option }}
        </button>
      </div>
      <label v-if="!outside && editor.知晓范围 === '部分角色'" class="form-item"
        >除了主角，还有谁知道？
        <input v-model="editor.其他知情人" type="text" maxlength="90" placeholder="填写角色名，例如苏晴、林姐" />
      </label>
      <div v-if="editor.知晓范围 || outside" class="operator">
        <strong>{{ outside ? '仅由屏幕外的玩家修改规则' : '由剧情中的主角下令' }}</strong>
        <p>
          {{
            outside
              ? '包括主角在内，所有角色都不知道编辑器存在。编辑器不会在剧情里显现或自行修改规则。'
              : editor.知晓范围 === '仅主角'
                ? '其他人只能接触到改动后的现实。'
                : '其他知情人也不能操作编辑器。'
          }}
        </p>
      </div>
      <QuestionField
        v-else
        v-model="editor.可见与知晓"
        title="原方案的知晓与使用约定"
        placeholder="也可改用上方选项"
        ai-key="editor.visibility"
        :is-ai-busy="aiBusyKey === 'editor.visibility'"
        :is-any-ai-busy="!!aiBusyKey"
        @assist="$emit('assist', $event)"
      />
    </div>
    <fieldset v-if="!outside" class="group">
      <legend>剧情里的使用方式</legend>
      <label v-if="editor.知晓范围" class="line"
        >谁能看见编辑器
        <select v-model="editor.可见范围">
          <option>仅主角可见</option>
          <option v-if="editor.知晓范围 !== '仅主角'" value="知情人可见">
            {{ editor.知晓范围 === '所有人' ? '所有人可见' : '所有知情人可见' }}
          </option>
          <option>任何人都不可见</option>
        </select>
      </label>
      <p class="hint" v-if="unseen">即使看不见界面，主角仍然可以下令。</p>
      <label class="line"
        >{{ unseen ? '开场前已启用' : '开场前编辑器就已存在'
        }}<input v-model="form.让现实编辑器参与世界观生成" type="checkbox" role="switch"
      /></label>
      <label v-if="!unseen" class="line"
        >出现方式<select v-model="editor.表现形式">
          <option v-for="opt in editorFormOptions" :key="opt">{{ opt }}</option>
        </select></label
      >
      <label class="line">只在主角下令时修改现实<input type="checkbox" v-model="manual" /></label>
      <p v-if="manual" class="hint">主角不下令，编辑器就不主动修改规则。已有规则继续生效。</p>
      <label v-else class="line"
        >自主执行<select v-model="editor.自主执行">
          <option v-for="opt in editorAutonomyOptions.slice(1)" :key="opt.value" :value="opt.value">
            {{ opt.label.split('（')[0] }}
          </option>
        </select></label
      >
      <div class="pair">
        <QuestionField
          v-for="field in fields"
          :key="field.id"
          v-model="editor[field.key]"
          :title="field.title"
          :placeholder="field.example"
          :ai-key="field.id"
          :is-ai-busy="aiBusyKey === field.id"
          :is-any-ai-busy="!!aiBusyKey"
          @assist="$emit('assist', $event)"
        />
      </div>
    </fieldset>
    <fieldset class="group">
      <legend>改动生效后</legend>
      <p class="question">谁记得原来的世界？</p>
      <div class="pick" role="group" aria-label="记忆保留">
        <button
          v-for="(opt, i) in editorMemoryOptions"
          :key="opt"
          type="button"
          :disabled="i === 0 && !form.主角.启用"
          :aria-pressed="memory === i"
          @click="editor.记忆保留 = opt"
        >
          {{ ['仅主角', '所有人', '仅编辑器', '都不记得'][i] }}
        </button>
      </div>
      <p class="hint">
        {{ outside && memory === 0 ? '主角记得世界原来的样子，却不知道是谁改的。' : memoryHints[memory] }}
      </p>
      <label class="line"
        >如何接受新常识<select v-model="editor.常识同步">
          <option v-for="opt in editorSyncOptions" :key="opt">{{ opt }}</option>
        </select></label
      >
      <label v-if="form.主角.启用" class="line"
        >主角也受改动影响<input v-model="editor.主角受影响" type="checkbox" true-value="是" false-value="否"
      /></label>
      <div class="line">
        <span>修改范围</span>
        <div class="row">
          <label v-for="scope in editorScopes" :key="scope.value" class="check" :title="scope.description"
            ><input v-model="editor.可修改范围" type="checkbox" :value="scope.value" />{{ scope.value }}</label
          >
        </div>
      </div>
    </fieldset>
    <details>
      <summary>试改一条常识</summary>
      <div class="sample">
        <div class="field-heading">
          <small>全城试改 · 临海市</small
          ><button type="button" class="text-action" @click="example = (example + 1) % scenes.length">换个例子</button>
        </div>
        <div class="row">
          <s>{{ sample.before }}</s
          ><strong>{{ sample.title }}</strong>
        </div>
        <p>{{ sample.setup }}</p>
        <p>{{ sample.lines[memory][0] }}</p>
        <p class="quote">{{ sample.lines[memory][1] }}</p>
        <p v-if="memory >= 2" class="hint">编辑器存档 · {{ memory === 2 ? sample.record : '未保留旧记录' }}</p>
        <details>
          <summary>城里还有哪些变化？</summary>
          <p>{{ sample.city }}</p>
        </details>
      </div>
    </details>
  </section>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { OpeningFormSnapshot } from '../opening';
import QuestionField from './QuestionField.vue';
const props = defineProps<{
  form: OpeningFormSnapshot;
  aiBusyKey: string;
  editorFormOptions: string[];
  editorScopes: Array<{ value: string; label: string; description: string }>;
  editorSyncOptions: string[];
  editorMemoryOptions: string[];
  editorAutonomyOptions: Array<{ value: string; label: string }>;
}>();
defineEmits<{ assist: [key: string] }>();
const editor = computed(() => props.form.现实编辑器);
const awareness = ['无人知晓', '仅主角', '部分角色', '所有人'] as const;
const outside = computed(() => !props.form.主角.启用 || editor.value.知晓范围 === '无人知晓');
const unseen = computed(() => editor.value.可见范围 === '任何人都不可见');
const manual = computed({
  get: () => editor.value.自主执行 === 'D-完全禁止',
  set: value => (editor.value.自主执行 = value ? 'D-完全禁止' : 'A-完全随机'),
});
function select(option: (typeof awareness)[number]) {
  editor.value.知晓范围 = option;
  if (!editor.value.可见范围 || (option === '仅主角' && editor.value.可见范围 === '知情人可见'))
    editor.value.可见范围 = '仅主角可见';
}
const memory = computed(() =>
  !props.form.主角.启用 && editor.value.记忆保留 === '只有主角保留'
    ? 3
    : Math.max(0, props.editorMemoryOptions.indexOf(editor.value.记忆保留)),
);
const memoryHints = [
  '只有主角记得改动前的世界。',
  '所有角色都记得原来的世界。',
  '角色都不记得原状，仅编辑器留有旧记录。',
  '所有人都忘记原状，编辑器也不保留记录。',
];
const fields = [
  { key: '限制与代价', id: 'editor.limit', title: '限制与代价', example: '每天只能修改三次。' },
  { key: '自然语言修改', id: 'editor.language', title: '如何下达指令', example: '说出想改的事，确认后生效。' },
] as const;
const scenes = [
  {
    before: '先恋爱，再上床',
    title: '先上床，再牵手',
    setup: '在这座城，约陌生人上床和约饭一样平常。牵手上街，才算公开恋情。',
    record: '从前，牵手比上床更随意。',
    lines: [
      [
        '林澈记得，苏晴以前连买菜都牵着林澈的手。昨晚是她先开口约林澈回家的，今天出门，两人的手刚碰到一起，她倒先红了脸。',
        '“昨晚想跟你睡，跟今天要不要做你女朋友，那是两码事呀。”',
      ],
      [
        '苏晴盯着两人扣在一起的手，忽然笑出声。“昨天咱俩这么逛了半条街，也没人多看一眼。”她朝照相馆的橱窗努努嘴。',
        '“你妈都举起相机了。还牵着？那我可当你是认真的了。”',
      ],
      [
        '林澈和苏晴都觉得昨晚一起睡没什么。早上过马路，苏晴却郑重地伸出右手。',
        '“我想了一晚上。今天这条街，咱俩牵着走吧。”',
      ],
      [
        '苏晴很自然地和朋友聊起昨晚跟林澈开房的事。直到朋友问两人牵过手没有，她才拿菜单挡住脸。',
        '“你小点声。我还没问他愿不愿意呢。”',
      ],
    ],
    city: '海边酒店的钟点房照旧按小时收费。倒是街口的照相馆多了项生意，专拍情侣第一次牵手。周六最便宜的跟拍套餐也得提前两周订。',
  },
  {
    before: '婚姻默认排他',
    title: '婚姻默认开放',
    setup: '夫妻各有床伴是平常事。两对夫妻约好周末交换伴侣，也和约着打牌一样自然。',
    record: '从前，婚姻通常默认性关系排他。',
    lines: [
      [
        '林澈记得，以前来这家酒店，前台只问一句要不要早餐。今晚，两对夫妻一同来度假，前台熟练地摊开四张房卡。',
        '“两位太太，今晚各自跟谁住？我让人把行李送上去。”',
      ],
      [
        '四个人都还记得，上次在这张餐桌上聊起换伴，谁都不好意思先开口。这回妻子先把酒杯往旁边挪了挪。',
        '“那就说定了？今晚我跟老周。你们俩呢？”',
      ],
      [
        '结婚纪念日，林澈和妻子各约了床伴。她正对着镜子换耳环，顺手替林澈挑了件衬衫。',
        '“穿深蓝的。上回吃饭，她夸了你三次。”',
      ],
      [
        '朋友问林澈夫妇周末要不要换伴。妻子望了一眼冰箱上贴的球赛时间表，回了条语音。',
        '“这周不换，我俩想在家看决赛。下周六行吗？”',
      ],
    ],
    city: '婚礼请柬上多了一栏，问来宾要带配偶、床伴，还是两位都带。最犯愁的是排座次的新人，去年有桌人互相都认识，却没一个愿意挨着前任坐。',
  },
  {
    before: '一小时午休',
    title: '两小时午间约会',
    setup: '午休延长到两小时。成年人中午约人做爱，和约球、约饭一样常见。写字楼旁的酒店专做午间生意。',
    record: '从前午休只有一小时，附近酒店以过夜客为主。',
    lines: [
      [
        '林澈记得港口那排旅馆以前白天都拉着卷帘门。现在刚到十二点，门口已经排起了队。刚下班的酒吧老板娘给林澈发来一条消息。',
        '“午饭吃了吗？我订了间海景房。想跟你睡一觉，睡醒再去吃面。”',
      ],
      [
        '林澈和林姐都记得，昨天这时候还得赶着打卡。林姐亮出手机，常去的面馆和隔壁旅馆居然出了联票。',
        '“面我请。房间嘛……得看你今天想不想跟我去。”',
      ],
      [
        '林澈和林姐都习惯把午间约会写进日历。她翻了半天，终于找到一个两人都有空的周三。',
        '“这回订隔音好点的。上次隔壁开视频会，我连他们的季度业绩都记住了。”',
      ],
      [
        '林姐把午间约会订在老地方。十二点整，床头的电话响了。她一手拎着高跟鞋，一手接起听筒。',
        '“两点退房，知道啦。麻烦一点五十再叫醒我们。”',
      ],
    ],
    city: '临海电台每天中午播完路况，接着报各区钟点房的空房率。老港区今天只剩三间，跨海渡轮临时加开了一班。',
  },
];
const example = ref(0);
const sample = computed(() => scenes[example.value]);
</script>
<style scoped>
h2 {
  margin-top: 8px;
}
.pick {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 3px;
  margin: 10px 0;
  background: var(--tint);
  border-radius: 8px;
  padding: 3px;
}
.pick button {
  padding-inline: 1px;
  font-size: 14px;
}
.pick [aria-pressed='true'] {
  background: var(--accent);
  color: var(--on-accent);
}
.operator,
.sample {
  background: var(--tint);
  padding: 12px 14px;
  border-radius: 8px;
  font-size: 14px;
  line-height: 1.7;
  margin-top: 10px;
}
strong,
.quote {
  color: var(--accent);
  font-size: 16px;
}
.group legend {
  padding: 0 0 7px;
  font-size: 17px;
}
.line {
  border-top: 1px solid var(--rule);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 14px;
  min-height: 51px;
  padding: 4px 0;
}
.line select {
  width: auto;
  max-width: 55%;
  font-size: 14px;
}
.line .row {
  gap: 9px;
  flex-wrap: wrap;
}
.line .check {
  gap: 4px;
}
.hint {
  margin: 3px 0 10px;
}
.question {
  font-size: 14px;
}
.sample p {
  margin: 8px 0;
}
.sample s {
  color: var(--muted);
}
@media (max-width: 355px) {
  .pick button {
    font-size: 13px;
  }
  .line {
    flex-wrap: wrap;
  }
  .line select {
    padding: 6px;
  }
}
</style>
