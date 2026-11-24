// 看一眼就能看到的话，只说一次。
//
//   node tools/gen-once-guards.mjs            # 直接改文件
//   node tools/gen-once-guards.mjs --dry      # 只看要改哪些
//
// 为什么要有这个生成器（a2 的压力审计抓到的：连点三次读到同一段）：
//   `saw: "player: look(on=…)"` 这类"玩家看了一眼"的规则，如果没有任何条件，
//   玩家连点三次就得到同一句话三次。世界不会因为你看第二眼而少一点东西，
//   但**同一句话说三遍**是这套设计最容易被看穿的地方。
//
// 判据：**观察是重复的，观察带出来的结论不是。** 第一次看，他开口；第二次看，
// 他不说了（或者只说一句更短的——那种要人写，生成器不管）。
//
// 只处理这一种形状（不碰任何有条件、有分支的规则）：
//   when.saw 的主语是 player，动词是 look / look_up / look_clothes / read，
//   而且 if 为空。
// 会在 then 末尾加 `now: 我说过了(<id>)`，在 if 里加 `not 我说过了(<id>)`。
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

const dry = process.argv.includes('--dry')
const WATCH = new Set(['look', 'look_up', 'look_clothes', 'read'])
// 事实的写法必须是「名字(谁)」——`heard_it_once:xxx` 这种会被解析器拒掉（a1-341）。
const onceFact = id => `heard_it_once_${String(id).replace(/[^a-zA-Z0-9_]/g, '_')}(player)`

const changes = []
for (const name of readdirSync(new URL('../rules', import.meta.url))) {
  if (!name.endsWith('.json')) continue
  const path = new URL(`../rules/${name}`, import.meta.url)
  const doc = JSON.parse(readFileSync(path, 'utf8'))
  let touched = false
  for (const rule of doc.rules ?? []) {
    const saw = String(rule.when?.saw ?? '').trim()
    const match = /^(player|\$who):\s*([a-z_]+)\(/.exec(saw)
    if (!match) continue
    // $who 在玩家自己动手时绑的就是 player（$who: look(on=)：你看了一眼他）。give 这类不在 WATCH 里，不会被收。
    if (!WATCH.has(match[2])) continue
    if ((rule.if ?? []).length > 0) continue
    if (!Array.isArray(rule.then) || !rule.then.length) continue
    if (rule.then.some(step => String(step.now ?? '').includes(onceFact(rule.id)))) continue
    rule.if = [{ fact: `not ${onceFact(rule.id)}` }]
    rule.then.push({ now: onceFact(rule.id) })
    changes.push(`${name} · ${rule.id}（${saw}）`)
    touched = true
  }
  if (touched && !dry) writeFileSync(path, `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
}

console.log(`要加一次性锁的规则：${changes.length} 条${dry ? '（只看，没有写）' : ''}`)
for (const change of changes) console.log(`  · ${change}`)
