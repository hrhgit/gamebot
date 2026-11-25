// 把数据里那些“触发已经被占着”的句子并进已有的规则。
//
// 背景：`characters.<id>.lines` 里每一条都带着 `line`（触发）和 `says`（他怎么说）。
// 有些触发上已经有手写的规则了（主线、或者别的生成器写的）——
// **同一句话只能被一条规则说**，所以不能再加一条同触发的规则（后一条必死）。
// 正确做法是 a2 说的那一招：**保留那条规则的 do/now/lead，把 text 换成数据里的这句。**
//
//   node tools/merge-remaining-lines.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const triggerOf = (line) => {
  if (typeof line !== 'string') return ''
  const trimmed = line.trim()
  if (!trimmed.startsWith('{')) return ''
  // 数据里的 `line` 常常是“他怎么答”（{answer:} / {tell:}），规则的触发是玩家问的那一句
  return /^\{(answer|tell):/.test(trimmed) ? trimmed.replace(/^\{(answer|tell):/, '{ask:') : trimmed
}

let merged = 0
let missing = 0

for (const [id, person] of Object.entries(examples.characters ?? {})) {
  if (!id.startsWith('char:')) continue
  for (const line of person.lines ?? []) {
    const trigger = triggerOf(line.line)
    const says = typeof line.says === 'string' ? line.says.trim() : ''
    if (!trigger || !says) continue
    const target = doc.rules.find(rule => rule.who === id
      && rule.when?.heard === trigger
      && !rule.id.startsWith('line_')
      && (rule.then ?? []).some(effect => typeof effect.text === 'string' && effect.text.trim() !== says))
    if (!target) { missing++; continue }
    const effect = (target.then ?? []).find(item => typeof item.text === 'string')
    if (!effect) { missing++; continue }
    effect.text = says
    merged++
  }
}

writeJsonAtomic(path, doc)
console.log(`并进已有规则：${merged} 处；没有可并的：${missing} 处。`)
