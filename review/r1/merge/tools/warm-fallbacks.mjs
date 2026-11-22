// 兜底不能只把玩家的话念回去——那读起来像在查数据库。
//
// 现在最常见的兜底是：`{ask: $what}`（把你说的话原样念成问句）。
// 一个人会这么做（“你说你把铜币给了我？”），但**每个角色、每次都是这么一句**，就成了系统的声音。
//
// 做法：念回去之后**再补半句**——念回去表示“我听见了”，补的那半句表示“我是个人”。
//
//   node tools/warm-fallbacks.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../rules/talk_fallback.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const TAILS = {
  talk_tell_acknowledged: '……你是这个意思？',
  talk_threaten_back: '（他看了你一眼。）这话我记下了。',
  talk_proposal_considered: '（他没有马上答。）让我想想。',
  talk_bargain_weighed: '（他把手里的东西放下。）这个数，我得算算。',
  talk_promise_heard: '……你说的。（他重复了一遍。）',
  talk_refuses_by_default: '（他摇头。）这个不行。',
}

let fixed = 0
for (const rule of doc.rules ?? []) {
  const tail = TAILS[rule.id]
  if (!tail) continue
  const first = (rule.then ?? [])[0]
  if (!first || typeof first.say !== 'string') continue
  // 已经有 second 的就跳过（别叠）
  if ((rule.then ?? []).length > 1) continue
  rule.then = [
    { ...first, to: first.to ?? '$speaker' },
    { say: '{answer nod: $what}', to: '$speaker', text: tail },
  ]
  fixed++
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`给兜底补了半句人话：${fixed} 条`)
