// 把 a3 写的 `secret_answers`（问某一件**具体**的事，他答哪一块）接进规则。
//
// 和上一层 `does_not_know` 相对：那一层管“他不知道”，这一层管“他知道，而且答的是这一件”。
// 以前每人只有一句通用的“问知不知道”，玩家围着同一个人问三件事会得到三遍同一句——
// 那不是在撒谎，是在教玩家“别问了”。
//
// 同一个事实在不同人嘴里是不同的一块：神父说“我没拦”、御医说“脉平得跟钟一样”、
// 鬼兵说“走得很快，不像去睡觉的人”。拼起来才是完整的那一夜。
//
//   node tools/gen-secret-answer-rules.mjs

import { readFileSync, writeFileSync } from 'node:fs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const layer = examples.secret_answers ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
let updated = 0
for (const [id, answers] of Object.entries(layer)) {
  if (!id.startsWith('char:') || typeof answers !== 'object' || !answers) continue
  const short = id.split(':')[1]
  for (const [secret, line] of Object.entries(answers)) {
    if (!secret.startsWith('secret:') || typeof line !== 'string' || !line.trim()) continue
    const rule = {
      id: `knows_${short}_about_${secret.split(':')[1]}`,
      meaning: `被问到 ${secret}：${line}`,
      who: id,
      // 秘密写死在模式里（比通用那句更具体），只说这一件
      // 名字和秘密都写死：和手写的那几条一样具体（否则它们的模式更具体，会先赢）
      when: { heard: `{ask: knows(${id}, ${secret})}` },
      if: [{ fact: `knows($self, ${secret})` }],
      then: [{ say: `{answer: knows(${id}, ${secret})}`, text: line }],
    }
    // 已经有手写的、同样（谁 × 哪件）的规则（多半是主线那几条，还改世界）时，不再生成一条同分的。
    // 同一个人、同一件秘密上，如果已经有一条“说了就懂”（now knows(player, …)）的手写规则，
    // 就不要再生成一条同分的兜底：两条每一拍都同时成立，字还可能一样，只有效果不同——
    // 谁赢只看文件顺序，而玩家分不出这两次有区别。
    // 同一个人 + 同一件秘密上已经有手写的规则（不管带不带条件），就别再生成一条同分的。
    // 之前只挡“说了就懂”那种，结果 神父那条“第一次挡回去”和生成的这条撞在一起。
    const alreadyHandWritten = doc.rules.some(item => item.id !== rule.id && item.who === id
      && item.when?.heard === rule.when.heard)
    const teachesTruth = doc.rules.some(item => item.id !== rule.id && item.who === id
      && item.when?.heard === rule.when.heard
      && (item.then ?? []).some(effect => /knows\(player,/.test(String(effect.now ?? ''))))
    const handWritten = doc.rules.some(item => item.id !== rule.id && item.who === id
      && item.when?.heard === rule.when.heard && (item.if ?? []).length === 0)
    if (handWritten || teachesTruth || alreadyHandWritten) { doc.rules = doc.rules.filter(item => item.id !== rule.id); continue }

    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
  }
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`具体回答：新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
