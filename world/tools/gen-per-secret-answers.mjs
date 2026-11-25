// 「问知不知道某件事（那件具体的事）」——内容里点名写了哪一件，就得有一条对着那一件的规则。
//
// 起因（a1-373）：`attach-voice-text.mjs` 以前把所有"点名"的句子挂到这个人**所有**写着
// 具体 secret 的规则上，后一句盖前一句。结果是：老周被问「三年收成」，答的是「井见底了」；
// 而且有些点名句子根本没有规则接（内容里写了、玩家一句也听不到）。
//
// 这个生成器只管一件事：**内容里点名的每一件，都有一条触发正是那一件的规则，正文正是那一句。**
// 它不改通用那条（`voice_*_know`），也不碰别的规则。
//
//   node tools/gen-per-secret-answers.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const slug = id => id.split(':')[1]
let added = 0
let updated = 0
// 内容里同一件写了两句（措辞不同）时只认第一句——后一句盖前一句正是 a1-373 那个 bug 的形状。
// 真有两句该说的话，那是内容的事：a3 应该合并成一句，或者拆成两个不同的事。
const seen = new Map()
let duplicated = 0
for (const [id, person] of Object.entries(examples.characters ?? {})) {
  if (!id.startsWith('char:')) continue
  for (const line of person.lines ?? []) {
    const line0 = String(line.line ?? '')
    if (!/^\{answer: knows\(char:/.test(line0)) continue
    const secret = /secret:[a-z_0-9]+/.exec(line0)?.[0]
    const says = String(line.says ?? '').trim()
    if (!secret || !says) continue
    // a3 手写的 `secret_answers` 层是更准的那一份：那里有的，这一层不生成（a1-376）。
    if (examples.secret_answers?.[id]?.[secret]) continue
    const key = `${id}|${secret}`
    if (seen.has(key)) { if (seen.get(key) !== says) duplicated++; continue }
    seen.set(key, says)
    const heard = `{ask: knows(${id}, ${secret})}`
    const rule = {
      id: `per_secret_${slug(id)}_${slug(secret)}`,
      meaning: `被问到「${secret}」这一件：${says.slice(0, 40)}`,
      who: id,
      when: { heard },
      if: [{ fact: `not knows(player, ${secret})` }],
      then: [
        { say: `{answer nod: knows(${id}, ${secret})}`, text: says },
        { now: `knows(player, ${secret})` },
      ],
    }
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) { doc.rules[index] = rule; updated++ }
    else { doc.rules.push(rule); added++ }
  }
}

// 同一个触发下不能有两条一样的规则（同分先写的赢，后一条永远不生效——a2-lint 会报）。
// 早期由 `gen-remaining-line-rules` 从同一句内容生成过 `line_<人>_know_<hash>`，这里把它们收掉。
let dropped = 0
const perSecretTriggers = new Set(doc.rules.filter(r => String(r.id).startsWith('per_secret_')).map(r => `${r.who}|${r.when?.heard}`))
doc.rules = doc.rules.filter(rule => {
  // 早期 `gen-remaining-line-rules` 从"形状"猜触发，猜出来的触发有时配上的是别的句子的正文
  // （小蒂被问夜里的东西，答的是告示那句）。这类 `line_*` 只要触发和 per_secret 撞上就收掉。
  if (!/^line_/.test(String(rule.id))) return true
  if (!perSecretTriggers.has(`${rule.who}|${rule.when?.heard}`)) return true
  dropped++
  return false
})

writeJsonAtomic(path, doc)
console.log(`点名答案：新增 ${added} 条，更新 ${updated} 条，收掉被顶掉的 ${dropped} 条，内容里同一件写了两句的 ${duplicated} 处（只认第一句），共 ${doc.rules.length} 条规则。`)
