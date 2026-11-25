// 把口吻数据里“自带触发句却没有任何规则”的那些句子接上。
//
// `characters.<id>.lines` 每一条常常自带 `line`（这句话的触发形状），比如
// `{"shape":"被请求（把印给我）","line":"{request: ...}","says":"印不是能给人的东西……"}`。
// 按 shape 逐个接的生成器会漏掉**带括号后缀的 shape**（被请求（…）、问知不知道某件事（…））——
// 它们写了、有触发句、却没有任何规则会说。
//
// 规则：**只有这句话在该角色名下还没有任何规则说的时候，才补一条**（按 `text` 比对）。
// 已有的（主线、手写、别的生成器）一句不动；所以重复跑也不会长出新规则。
//
//   node tools/gen-remaining-line-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const saidBy = new Map() // who → Set(text)
for (const rule of doc.rules) {
  const set = saidBy.get(rule.who) ?? new Set()
  for (const effect of rule.then ?? []) if (typeof effect.text === 'string') set.add(effect.text.trim())
  saidBy.set(rule.who, set)
}

let added = 0
let skipped = 0

for (const [id, person] of Object.entries(examples.characters ?? {})) {
  if (!id.startsWith('char:')) continue
  const said = saidBy.get(id) ?? new Set()
  for (const line of person.lines ?? []) {
    const trigger = typeof line.line === 'string' ? line.line.trim() : ''
    const says = typeof line.says === 'string' ? line.says.trim() : ''
    if (!trigger || !says || !trigger.startsWith('{')) continue
    if (said.has(says)) { skipped++; continue }
    const shape = String(line.shape ?? '')
    const slug = shape.replace(/[（(].*?[）)]/g, '').trim()
    const names = { 问在哪: 'where', 问想要什么: 'wants', 问是什么身份: 'role', 问怕什么: 'fear', 问知不知道某件事: 'know', 被请求: 'request', 被威胁: 'threatened', 被夸奖: 'praise', 告辞: 'farewell', 被招呼: 'greet' }
    const kind = names[slug] ?? (slug.replace(/[^\p{L}\p{N}]/gu, '') || 'says')
    // `refuse` 的主语必须是说话的人；数据里这两条写的是“玩家拒绝”，其实意思是“玩家请求、他拒绝”。
    // 翻译成：触发 = 玩家请求，回话 = 他拒绝。
    let heard = trigger
    let reply = trigger
    // 数据里的 `line` 常常是“他怎么答”的形状（{answer: …} / {tell: …}）。
    // 但规则的触发是**玩家问的那一句**——把它换成 {ask: …}（同一件事，问的人换成玩家）。
    if (/^\{(answer|tell):/.test(trigger)) heard = trigger.replace(/^\{(answer|tell):/, '{ask:')
    if (/^\{(refuse|agree):\s*player:/.test(trigger)) {
      heard = trigger.replace(/^\{(refuse|agree):\s*player:/, (m, kind) => kind === 'agree' ? '{request: $self:' : '{request: $self:')
      reply = trigger.replace(/^\{(refuse|agree):\s*player:/, '{$1: $self:')
    }
    // `?` 只能出现在 tell/ask/request 这些“有空可填”的句型里；greet / farewell / thank
    // 是“你先开口”的那一下，解析器直接拒（`句型 greet 里不能用"?"`）。
    // 数据里有人抄了 `{greet: at(player, ?)}`，生成出来就是四条死规则——这里统一换成变量。
    if (/^\{(greet|farewell|thank)\b/.test(heard) && heard.includes('?')) {
      heard = heard.replace(/at\(\s*player\s*,\s*\?\s*\)/g, 'at(player, $place)').replace(/\?/g, '$what')
    }
    const rule = {
      id: `line_${id.split(':')[1]}_${kind}_${slug ? '' : 'x'}${Math.abs(hash(says)) % 1000}`,
      meaning: `${shape}：${says}`,
      who: id,
      when: { heard },
      then: [{ say: reply, text: says }],
    }
    // 「问知不知道某件事」的回答里要是把那条内情说出来了，世界就得认这个账——
    // 否则玩家听过、又拿它去问别人时会被当成空手（a1-345 那条判据）。
    const told = kind === 'know' ? /\{ask: knows\(char:[a-z_]+,\s*(secret:[a-z_]+)\)\}/.exec(heard) : null
    if (told) {
      rule.if = [{ fact: `not knows(player, ${told[1]})` }]
      rule.then.push({ now: `knows(player, ${told[1]})` })
    }
    // 注意：要先算出真正的触发句（把 {answer:…} 翻成 {ask:…}）再去判“有人占了吗”，
    // 否则拿原始 trigger 去比，永远比不中——补出来的规则和手写那条同触发同条件数，后一条必死。
    const heardFirst = /^\{(answer|tell):/.test(trigger) ? trigger.replace(/^\{(answer|tell):/, '{ask:') : trigger
    if (doc.rules.some(item => item.who === id && item.when?.heard === heardFirst)) { skipped++; continue }
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) doc.rules[index] = rule
    else doc.rules.push(rule)
    said.add(says)
    added++
  }
}

function hash(text) {
  let value = 0
  for (const char of text) value = (value * 31 + char.codePointAt(0)) % 100000
  return value
}

writeJsonAtomic(path, doc)
console.log(`补漏的句子：新增 ${added} 条，跳过 ${skipped} 条（这句已经有人说），共 ${doc.rules.length} 条规则。`)
