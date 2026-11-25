// 旁白里的第三人称：谁在说，就得用谁的那个字。
//
// r5 试玩（Ifb5b3323 / Ied6d79dc）：小蒂回绝青蛙的问话时被写成「（他没有接你这句话。）」，
// 青铜桥的巨魔被写成「他用一块石头磨一根木棒」。这两个不是笔误，是**同一段旁白被复制给了所有人**：
// 「不知道」的第二遍、夜里打招呼、被打量时手上的动作——模板只有一份，人称就得在这里统一收。
//
// 表在 grammar/talk.json 的 pronouns（说话菜单的「请{ta}做件事」用的是同一张表）。
// 各分支别再自己写一份人称：新写旁白时，正文第一个字是「他」而说话的人在她/它表里，
// checks/a1-pronoun.mjs 会红（要么改这里，要么在检查里写清「这个他指的是谁」）。
//
//   node tools/gen-self-pronoun.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const talk = JSON.parse(readFileSync(new URL('../grammar/talk.json', import.meta.url), 'utf8'))
const she = new Set(talk.pronouns?.she ?? [])
const it = new Set(talk.pronouns?.it ?? [])
const pron = id => it.has(id) ? '它' : she.has(id) ? '她' : '他'

// 这几族旁白的第一个「他」说的就是说话的人自己：
// 被问第二次时的反应、夜里的招呼、被打量时手上的动作、威胁时的起身、告辞时的回头。
const FAMILIES = [
  /^does_not_know_.+_in_own_words_again$/,
  /^night_greeting_bridge_troll_/,
  /^troll_laughs_at_threats$/,
  /^hands_bridge_troll_when_looked_at$/,
  /^farewell_bridge_troll_in_own_words$/,
]
// 整段都是这个人在动，正文里每一个「他」都是他自己（不是别人）。
const ALL_IN_TEXT = new Set(['frog_asks_for_the_reed_whistle', 'read_reaction_butcher_scale'])

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))
let fixed = 0
for (const rule of doc.rules ?? []) {
  const who = String(rule.who ?? '')
  if (!who.startsWith('char:')) continue
  const p = pron(who)
  if (p === '他') continue
  const family = FAMILIES.some(re => re.test(String(rule.id)))
  const all = ALL_IN_TEXT.has(String(rule.id))
  if (!family && !all) continue
  for (const step of rule.then ?? []) {
    const text = String(step.text ?? '')
    if (!text.includes('他')) continue
    const next = all
      ? text.split('他').join(p)
      : text.replace(/^([（(]?)他/, (_, open) => open + p)
    if (next !== text) { step.text = next; fixed++ }
  }
}
writeJsonAtomic(path, doc)
console.log(`旁白人称：改了 ${fixed} 处（${doc.rules.length} 条规则）。`)
