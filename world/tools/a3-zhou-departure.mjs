// 老周会真的走：从他被人看见那一刻起算，天一亮就走；旗挂回去了，他多等一天；田保住了，他留下。
// 不写进 story_flag.json 之外的文件。先出草稿，再由 tools/a3-safe-rules.mjs 验过才放。
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))

const text = {
  morning: '（他直起腰，往院门那边抬了抬下巴。）天一亮就走。车明天得还，绳还得再捆一道。（他把脚边一小截绳子捡起来。）',
  cartGone: '（车不在了。地上还留着一道车辙，从院门口一直压到路口，压得很实。院门开着，里头空了。）',
  ti: '老周走了。（她往北边看了一眼。）锅也带走了。他说锅是借的，得还回去。',
  marta: '他昨天来还车钱。（她把铜板数了一遍，又数一遍。）一个不多，一个不少。他还问，今年村里还有没有人来收。（她顿了一下。）我说不知道。',
  road: '（车停在路边，他蹲在轮子旁边，手上有油。）往北。有个远亲，前年托人带过一封话。（他把手在裤子上擦了擦。）能不能住下，去了才知道。'
}

const newRules = [
  {
    id: 'zhou_says_he_goes_at_first_light',
    meaning: '第一次打量他：他把走的时候说清楚（这是这条线的钟开始走的地方）',
    who: 'char:leaving_man',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'at($self, loc:village_road_north)' },
      { fact: 'not told_zhou_light($self)' }
    ],
    then: [
      { say: '{tell: at($self, loc:village_road_north)}', to: 'player', text: text.morning },
      { now: 'told_zhou_light($self)' }
    ]
  },
  {
    id: 'zhou_waits_one_dawn_because_the_flag_is_back',
    meaning: '旗挂回去了：他说话的口气松了一点，答应多等一天（只一天）',
    who: 'char:leaving_man',
    when: { tick: true },
    if: [
      { fact: 'been(player, loc:village_road_north)' },
      { fact: 'hoisted_the_flag(player)' },
      { fact: 'not old_zhou_waited_a_dawn(player)' },
      { fact: 'not old_zhou_left_the_village(player)' },
      { fact: 'not old_zhou_stayed(player)' },
      { fact: 'not tax_ledger_kept_the_fields(player)' },
      { compare: 'hour', of: 'world', op: '=', to: 5 }
    ],
    then: [{ now: 'old_zhou_waited_a_dawn(player)' }]
  },
  {
    id: 'zhou_leaves_the_dawn_after_waiting',
    meaning: '多等的那一天到了：他还是走了（旗能拖一天，拖不住一季）',
    who: 'char:leaving_man',
    when: { tick: true },
    if: [
      { fact: 'been(player, loc:village_road_north)' },
      { fact: 'hoisted_the_flag(player)' },
      { fact: 'old_zhou_waited_a_dawn(player)' },
      { fact: 'not old_zhou_left_the_village(player)' },
      { fact: 'not old_zhou_stayed(player)' },
      { fact: 'not tax_ledger_kept_the_fields(player)' },
      { compare: 'hour', of: 'world', op: '=', to: 5 }
    ],
    then: [
      { do: '$self: move(to=loc:road_1)' },
      { now: 'old_zhou_left_the_village(player)' }
    ]
  },
  {
    id: 'zhou_leaves_with_the_pole_still_bare',
    meaning: '杆子空着：天一亮他就走了——没有人劝住他，也没有一块田留住他',
    who: 'char:leaving_man',
    when: { tick: true },
    if: [
      { fact: 'been(player, loc:village_road_north)' },
      { fact: 'not hoisted_the_flag(player)' },
      { fact: 'not old_zhou_left_the_village(player)' },
      { fact: 'not old_zhou_stayed(player)' },
      { fact: 'not tax_ledger_kept_the_fields(player)' },
      { compare: 'hour', of: 'world', op: '=', to: 5 }
    ],
    then: [
      { do: '$self: move(to=loc:road_1)' },
      { now: 'old_zhou_left_the_village(player)' }
    ]
  },
  {
    id: 'the_cart_is_gone_from_the_north_road',
    meaning: '走回来才看得见：车没了，只剩下车辙',
    who: 'loc:village_road_north',
    when: { tick: true },
    if: [
      { fact: 'old_zhou_left_the_village(player)' },
      { fact: 'at(player, loc:village_road_north)' },
      { fact: 'not you_saw_the_empty_north_road(player)' }
    ],
    then: [
      { say: '{tell: at(player, loc:village_road_north)}', to: 'player', narration: true, text: text.cartGone },
      { now: 'you_saw_the_empty_north_road(player)' }
    ]
  },
  {
    id: 'ti_says_the_leaving_man_took_the_pot',
    meaning: '小蒂的回声：她知道老周走了，也知道锅是借的',
    who: 'char:child_ti',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'old_zhou_left_the_village(player)' },
      { fact: 'at($self, loc:village_road_fork)' },
      { fact: 'not told_zhou_gone_ti($self)' }
    ],
    then: [
      { say: '{tell: at($self, loc:village_road_fork)}', to: 'player', text: text.ti },
      { now: 'told_zhou_gone_ti($self)' }
    ]
  },
  {
    id: 'marta_says_he_paid_for_the_cart',
    meaning: '玛尔塔的回声：他临走前来还了车钱，还问了一句收田的人',
    who: 'char:innkeeper',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'old_zhou_left_the_village(player)' },
      { fact: 'at($self, loc:inn)' },
      { fact: 'not told_zhou_gone_marta($self)' }
    ],
    then: [
      { say: '{tell: at($self, loc:inn)}', to: 'player', text: text.marta },
      { now: 'told_zhou_gone_marta($self)' }
    ]
  },
  {
    id: 'zhou_on_the_road_says_he_is_going_north',
    meaning: '官道上还遇得到他：他不是消失，是上路了',
    who: 'char:leaving_man',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'at($self, loc:road_1)' },
      { fact: 'not told_zhou_north($self)' }
    ],
    then: [
      { say: '{tell: at($self, loc:road_1)}', to: 'player', text: text.road },
      { now: 'told_zhou_north($self)' }
    ]
  }
]

const have = new Set(file.rules.map(rule => rule.id))
for (const rule of newRules) if (!have.has(rule.id)) file.rules.push(rule)
writeFileSync('tools/story_flag.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(`草稿已写：${file.rules.length} 条（新增 ${newRules.filter(rule => !have.has(rule.id)).length} 条）`)

