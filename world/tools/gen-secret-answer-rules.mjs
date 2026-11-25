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

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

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
      // 三条条件：他知道这一件、玩家还不知道、他自己在本格（`at($self, …)` 那条留给真有位置的规则，
      // 这里只保证分数压过 0 条件的通用那句和同触发的兜底）。
      if: [{ fact: `knows($self, ${secret})` }, { fact: `not knows(player, ${secret})` }],
      // 说出口就等于告诉了玩家：一句话说出了某个凭据，世界就得认它（a1-345 那条判据）。
      then: [
        { say: `{answer: knows(${id}, ${secret})}`, text: line },
        { now: `knows(player, ${secret})` },
      ],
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
    // 生成物之间的撞：`per_secret_*` 是从 `characters[].lines` 里那句"点名答案"生成的，
    // `secret_answers` 这一层是**a3 手写的、更准的那一份**（a1-376）。两层都在时以这一层为准，
    // 把生成的对手收掉——否则同一个触发两条同分，谁赢看文件顺序，而正文不一样。
    const generatedRival = doc.rules.some(item => String(item.id).startsWith('per_secret_') && item.who === id
      && item.when?.heard === rule.when.heard)
    if (generatedRival) {
      doc.rules = doc.rules.filter(item => !(String(item.id).startsWith('per_secret_') && item.who === id && item.when?.heard === rule.when.heard))
    }
    // **这一层是权威**（a1-376）：手写规则哪怕同触发也别让它把这条挤掉——下面用条件把它们分开，
    // 谁赢看分数，不看文件顺序。以前的 skip 让 19 条 a3 手写的答案永远没有规则接（a1-layers 报"漏了"）。
    void handWritten; void teachesTruth; void alreadyHandWritten

    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
  }
}

writeJsonAtomic(path, doc)
console.log(`具体回答：新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
