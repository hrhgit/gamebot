// 「被请求」这条兜底腔调里的 `$what` 必须有值。
//
// 起因（a1-374）：`voice_*_request` 生成时写的是 `when: {heard: '{request: $what}'}` +
// `then: [{say: '{refuse nod: $what}'}]`，两边用的是同一个变量。但有些人的「被请求」那一句
// 在内容里点明了是哪一件事（「被请求（打东西）」「被请求（让我进去）」），于是 `when` 被换成了
// 具体的那一句，**`say` 还留着 `$what`**——引擎拿不到值，这句话会被静默丢掉（或者变成空串）。
// a2-lint 的"say 用了没绑定的变量"报的就是这 11 条。
//
// 这里把 `say` 里的 `$what` 换成 `when` 里那件事本身（`$speaker: take(thing=item:iron_ingot)`）。
// 只在 `when` 是 `{request: …}` 且不含 `$what` 时动手，所以可以反复跑。
//
//   node tools/fix-request-say.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let fixed = 0
for (const rule of doc.rules ?? []) {
  const heard = String(rule.when?.heard ?? '')
  const match = /^\{request:\s*(.+)\}$/.exec(heard.trim())
  if (!match) continue
  const subject = match[1].trim()
  if (!subject || subject.includes('$what')) continue
  for (const step of rule.then ?? []) {
    if (typeof step.say !== 'string' || !step.say.includes('$what')) continue
    step.say = step.say.split('$what').join(subject)
    fixed++
  }
}
writeJsonAtomic(path, doc)
console.log(`「被请求」里的 $what：补上 ${fixed} 处。`)
