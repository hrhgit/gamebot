// 让 a3 那几条“设了没人读”的代价真的有人读。
//
// 每一处都按 a3 的建议做成“下一次见面他说的是另一句”，而且要**有后果**，
// 不只换一句话：欠船钱 → 下次他先问；再求王后 → 她真的让开半步；被莉看见 → 走廊里多一个人。
//
//   node tools/wire-cost-facts.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rules = [
  // 1. 欠渡船一个人情：下次开口先问那件事，钱照收不收另说
  {
    id: 'ferryman_asks_about_the_favour_he_is_owed',
    meaning: '上次他让你白坐船，这次他先开口要那件事',
    who: 'char:ferryman',
    when: { heard: '{request: $what}' },
    if: [{ fact: 'owes_ferryman(player)' }, { fact: 'not ferries_free(player)' }],
    then: [
      { say: '{greet nod: $what}', to: 'player', text: '「上次那件事，你打算什么时候还？」他先把话说了。「你今天要过河，还是先还我。」' },
    ],
  },
  // 2. 被他挡回去过一次：下次先问钱，再谈别的
  {
    id: 'ferryman_asks_for_the_coin_first',
    meaning: '上次他把你挡回去，这次他第一句就是要钱',
    who: 'char:ferryman',
    when: { heard: '{greet: $what}' },
    if: [
      { fact: 'asked_and_refused(player)' },
      { fact: 'not ferries_free(player)' },
      { fact: 'not done(quest:bone)' },
    ],
    then: [
      { say: '{greet nod: $what}', to: 'player', text: '他没有回礼。「钱带来了？」' },
    ],
  },
  // 3. 第一次勉强时记下约定，下一次求她时放行。
  {
    id: 'queen_remembers_the_first_plea',
    meaning: '第一次求情勉强时记下再听一次的约定',
    who: 'char:queen',
    when: { saw: 'player: beg_queen(on=$self, result=outcome:partial)' },
    if: [{ fact: 'not queen_will_hear_you_again(player)' }],
    then: [{ now: 'queen_will_hear_you_again(player)' }],
  },
  {
    id: 'queen_gives_way_the_second_time',
    meaning: '上次她说“再等一等”，这次她让开了',
    who: 'char:queen',
    when: { saw: 'player: beg_queen(on=$self)' },
    if: [
      { fact: 'queen_will_hear_you_again(player)' },
      { fact: 'not queen_lets_you_in(player)' },
    ],
    then: [
      { say: '{tell: queen_lets_you_in($self)}', to: 'player', narration: true, text: '她听完，没有再让你等。「进来吧。」她侧身让开半步。' },
      { now: 'queen_lets_you_in(player)' },
    ],
  },
  // 4. 被莉看见过：她记得你的脸
  {
    id: 'queen_remembers_that_li_saw_you',
    meaning: '上次她叫了莉，这次她提醒你别再让她看见',
    who: 'char:queen',
    when: { heard: '{greet: $what}' },
    if: [
      { fact: 'queen_had_you_watched(player)' },
      { fact: 'not queen_lets_you_in(player)' },
      { fact: 'not told_li_saw_you(char:queen)' },
    ],
    then: [
      { say: '{greet nod: $what}', to: 'player', text: '「莉现在记得你的脸。」她没有让开。「换个法子来说服我，或者别再让她看见你。」' },
      { now: 'told_li_saw_you(char:queen)' },
    ],
  },
  // 5. 下水被湖底察觉：守湖人提前知道
  {
    id: 'lake_keeper_knows_the_lake_felt_you',
    meaning: '你蹚水时被湖底察觉，守湖人说它昨天晚上就知道了',
    who: 'char:lake_keeper',
    when: { heard: '{greet: $what}' },
    if: [{ fact: 'lake_noticed_you(player)' }],
    then: [
      { say: '{greet nod: $what}', to: 'player', text: '「你别下水了。」他说得很快。「它昨天晚上就知道你来了——水底下有动静，我知道那是什么意思。」' },
    ],
  },
]

let added = 0
let replaced = 0
for (const rule of rules) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; replaced++ } else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`代价有人读了：新增 ${added} 条、更新 ${replaced} 条，共 ${doc.rules.length} 条规则。`)
