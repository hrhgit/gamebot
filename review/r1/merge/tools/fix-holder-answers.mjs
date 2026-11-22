// 修 “半截蜡烛在不知道手上” 这类回答。
//
// 玩家问“X 在谁手上？”时，第二个空是 `?`——而 `?` 在规则里会被绑成 `unknown`，
// 于是“是/不是”那两条规则拿它当一个人来回答，渲染出来就是“在不知道手上”。
//
// 判据：这些“是/不是”的回答**只对“问的是某个人”成立**——先确认 `$who` 真的是一个人。
//
//   node tools/fix-holder-answers.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../rules/talk_fallback.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let touched = 0
for (const rule of doc.rules ?? []) {
  if (!['ask_holder_yes', 'ask_holder_no', 'ask_holder_no_plain'].includes(rule.id)) continue
  const conditions = rule.if ?? []
  // `$who` 必须真的是一个人：他在某处（`?` 不满足这个）
  if (!conditions.some(condition => String(condition.fact ?? '').startsWith('at($who'))) {
    rule.if = [{ fact: 'at($who, $where)', meaning: '问的是某个人，不是“谁”' }, ...conditions]
    touched++
  }
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`“是/不是”的回答加了“他得是个人”的前提：${touched} 条`)
