// **消息在变**：同一个人，玩家在哪一段撞上他，他说的话就不一样。
//
// 判据（a3 定的）：**哪一句由 `stage_index` 决定，不由 `step`**——
// 因为"消息变新"的原因是故事往前走，不是时间过去；站着 60 拍不该听到后面阶段的话。
//
// 一个人只说一次（`not told_news($self)` 保留）：分层不是"一遍一遍说"，
// 是"你什么时候撞上他，他说的就不同"。
//
//   node tools/gen-news-by-stage.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 每一层：从哪个阶段开始说、说什么。文案是 a3 出的。
const LAYERS = [
  {
    who: 'char:child_ti',
    id: 'news_child_ti_after_the_road',
    from: 1,
    text: '你还没走啊？街上都在说，城里封了一层。',
  },
  {
    who: 'char:child_ti',
    id: 'news_child_ti_after_the_castle',
    from: 2,
    text: '……你是从城堡那边回来的吧？他们说你进去过。',
  },
  {
    who: 'char:ferryman',
    id: 'news_ferryman_after_the_road',
    from: 1,
    text: '今天船还是不让走。昨天有人从城里来，说城门只开一半。',
  },
  {
    who: 'char:ferryman',
    id: 'news_ferryman_after_the_cause',
    from: 3,
    text: '你要过就过吧。……我听说了，神父那天晚上在湖边。',
  },
  {
    who: 'char:innkeeper',
    id: 'news_innkeeper_after_the_castle',
    from: 2,
    text: '城里封了一层。来喝酒的人都不说这件事。',
  },
  {
    who: 'char:innkeeper',
    id: 'news_innkeeper_after_the_cause',
    from: 3,
    text: '你问的那些，我不敢答。……去问神父吧。他知道。',
  },
]

let added = 0
for (const layer of LAYERS) {
  const rule = {
    id: layer.id,
    meaning: `到第 ${layer.from} 阶段以后，${layer.who.split(':')[1]} 见人说的那一句变新了（一个人只说一次）`,
    who: layer.who,
    when: { heard: '{greet: $what}' },
    if: [
      { compare: 'stage_index', of: 'story:main', op: '>=', to: layer.from },
      { fact: `not told_stage($self, stage:${layer.id.split('_after_the_')[1]})` },
    ],
    then: [
      { say: '{greet nod: $what}', to: 'player', text: layer.text },
      { now: `told_stage($self, stage:${layer.id.split('_after_the_')[1]})` },
    ],
  }
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`消息分层：${added} 条新规则（共 ${doc.rules.length} 条）`)
