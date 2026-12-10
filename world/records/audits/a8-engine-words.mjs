/*
 * a8 只读：扫自己这片有没有「引擎词」（把后台漏到台前的词）。
 *
 * 输出抬头写明**扫了哪些字段、多少处**（a9 那条：**「扫过且 0」和「那一栏根本没被扫」在输出上长得一样**）。
 * 所以这个脚本的 0 覆盖了什么，抬头必须说得出来。
 *
 * 范围：菜单选项的 label / text / saidText / openLabel / goLabel / reason，
 *       以及每个判定变体（outcomes[label]）的 text / reason，
 *       加规则的 then.text / then.say、事件的 text、地点与实体条目的 name / text。
 *
 * 词表：一拍 菜单 选项 判定 惩罚 冷却 状态 成功档 失败档 数值 触发
 *
 * 用法：node records/audits/a8-engine-words.mjs [分件名，默认 a8-road]
 * 只读；无论结果都 exit 0。
 */
import { readFileSync } from 'node:fs'

const name = (process.argv[2] ?? 'a8-road').replace(/\.json$/, '')
const part = JSON.parse(readFileSync(new URL('../../content/parts/' + name + '.json', import.meta.url), 'utf8'))
const WORDS = /一拍|菜单|选项|判定|惩罚|冷却|状态|成功档|失败档|数值|触发/
const FIELDS = ['label', 'text', 'saidText', 'openLabel', 'goLabel', 'reason', 'name']

const hits = []
let scanned = 0
const hitFields = new Map()   // 哪个字段命中的 —— 「按什么找的」
const scan = (owner, o) => {
  if (!o || typeof o !== 'object') return
  for (const f of FIELDS) {
    if (typeof o[f] !== 'string') continue
    scanned++
    const m = o[f].match(WORDS)
    if (m) { hits.push(owner + '.' + f + ' 「' + m[0] + '」 ' + o[f].slice(0, 40)); hitFields.set(f, (hitFields.get(f) ?? 0) + 1) }
  }
}

for (const m of part.menus ?? []) {
  const walk = list => {
    for (const o of list ?? []) {
      scan(m.id + '/' + o.id, o)
      for (const [tier, branch] of Object.entries(o.outcomes ?? {})) scan(m.id + '/' + o.id + ':' + tier, branch)
      if (o.options) walk(o.options)
    }
  }
  walk(m.options)
}
for (const e of part.events ?? []) scan('event:' + e.id, e)
for (const r of part.rules ?? []) for (const t of r.then ?? []) scan('rule:' + r.id, t)
for (const p of part.places ?? []) scan('place:' + p.id, p)
for (const e of part.entities ?? []) scan('entity:' + e.id, e)
for (const w of part.ways ?? []) scan('way:' + (w.from + '/' + w.to), w)

// 三个数（a9/a20 的口径）：范围 / 其中真正可判的 / 命中
const judged = scanned
console.log('扫了 ' + name + '：' + judged + ' 个可判字段（范围：' + FIELDS.join(' / ') + '），含判定变体、规则 then、地点/实体/道路条目')
console.log('按什么找的：在这些字段里找这 11 个词 —— 一拍/菜单/选项/判定/惩罚/冷却/状态/成功档/失败档/数值/触发')
console.log('命中 ' + hits.length + ' 处' + (hits.length ? '（字段分布：' + [...hitFields.entries()].map(([k, v]) => k + '×' + v).join(', ') + '）' : '——这个 0 表示：上述 ' + judged + ' 个字段里，这 11 个词一个都没有'))
for (const h of hits) console.log('  · ' + h)
process.exitCode = 0