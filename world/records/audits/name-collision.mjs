/*
 * 【副的】撞名交叉校验 —— 正式那支是 records/audits/a13-name-collision.mjs。
 *
 * 已被 a13-name-collision.mjs 取代，**只作交叉校验**（a9 定的）。
 * 保留的理由：三支脚本各给一个数（4 / 10 / 2）那次，正好暴露了「判据口径不同」这件事；
 * 删掉就再也没人知道口径差异存在。但**新人只跑正式那支**，有问题也报给 a13 那支的负责人。
 *
 * 与正式那支的口径差异（知道差异，才看得懂为什么数不一样）：
 *   · 我这支按「实体位置 ≠ 菜单所在处」判；a13 那支按「shown_when 里有没有认识条件」判；
 *   · name-shadow.mjs 是第三支，但它定位是**写作提醒**（加新物件时看它的名字会不会成为别人的普通词），不是撞名检查。
 *
 * 这支自己查什么：选项 label 里出现 manifest.names 里某条称呼（不属于我这片、也不在驿亭），
 *   且 shown_when 里没有 has/knows 能推出「认识」→ 记为「候选（需要人走一遍判断）」。
 *
 * 输出分两类（a9 的规矩）：机器可判的写「问题」；要人走一遍的写「候选」。本支目前只产出候选，exit 0。
 *
 * 用法：node records/audits/name-collision.mjs [作者，如 a8]
 * 只读；无论结果都 exit 0。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from '../../api.mjs'

const only = process.argv[2]
const respond = createApi().respond
const data = respond({ op: 'content' })
const names = data.names ?? []
const menus = data.menus ?? []

if (!menus.length) { console.log('扫了 0 个菜单 —— 未跑（世界没载入或 content 为空），不算通过。'); process.exit() }

// 实体位置与「菜单挂在哪」
const at = new Map()
const where = new Map()
const load = (file, j) => {
  for (const e of j.entities ?? []) { if (e.at !== undefined) at.set(e.id, e.at); if (e.menu) where.set(e.menu, e.at ?? ('@' + e.id)); if (e.menu && e.owner) where.set(e.menu + '#owner', e.owner) }
  for (const p of j.places ?? []) if (p.menu) where.set(p.menu, p.id)
  for (const e of j.entities ?? []) if (e.menu && e.owner) where.set(e.menu + '#owner', e.owner)
}
load('world.json', JSON.parse(readFileSync(new URL('../../content/world.json', import.meta.url), 'utf8')))
for (const f of readdirSync(new URL('../../content/parts/', import.meta.url)).filter(x => x.endsWith('.json'))) {
  load(f, JSON.parse(readFileSync(new URL('../../content/parts/' + f, import.meta.url), 'utf8')))
}

// a1 的三步判据：不是「标签含不含登记名」，而是「这一项出现时，玩家是否必然已经认识那个编号」
//   ① 标签含某登记名 → ② shown_when 里有没有 has / knows 能推出「认识」→ ③ 有就放过
const knowsLike = (cond, id) => {
  if (!cond || typeof cond !== 'object') return false
  if (Array.isArray(cond)) return cond.some(c => knowsLike(c, id))
  if (cond.has === id) return true
  if (cond.knows === id) return true
  for (const k of Object.keys(cond)) if (knowsLike(cond[k], id)) return true
  return false
}

let scanned = 0
const hits = []
for (const m of menus) {
  const owner = where.get(m.id + '#owner')
  if (only && owner !== only && m.owner !== only) continue
  for (const o of m.options ?? []) {
    const list = o.options ?? []
    if (list.length) { for (const c of list) { scanned++; check(m, c) } }
    else { scanned++; check(m, o) }
  }
}
function check (m, o) {
  const label = o.label ?? ''
  const menuAt = where.get(m.id)
  const hit = names.filter(n => n.label && label.includes(n.label) && at.has(n.id) && at.get(n.id) !== menuAt)
  if (!hit.length) return
  // ③ 条件里已经要求认识它（或读它所在处的事实）→ 放过
  const cleared = hit.filter(h => !knowsLike(o.shown_when, h.id))
  if (!cleared.length) return
  hits.push((m.file ?? '?').replace('content/parts/', '') + ' ' + m.id + '/' + o.id + ' 「' + label + '」 ← ' +
    cleared.map(h => h.id + '「' + h.label + '」@' + at.get(h.id)).join(', ') + '（菜单在 ' + (menuAt ?? '?') + '）')
}
// 机器能定的问题 / 只有人走一遍才能定的候选 —— 分开打印、分开计数（a9 那条）
const problems = []   // 机器可判：标签里的称呼在本片不存在、且条件里也没有认识它的路 —— 目前机器判不了，留空
console.log('扫了 ' + menus.length + ' 个菜单、' + scanned + ' 个选项。')
console.log('问题（机器可判）：' + problems.length + ' 条' + (problems.length ? '  ← 要改' : ''))
console.log('候选（需要人走一遍判断）：' + hits.length + ' 条' + (hits.length ? '  ← 先走一遍，别直接改' : ''))
if (!hits.length) console.log('没有候选：标签里没借用别人的登记称呼。')
for (const h of problems) console.log('  ✗ ' + h)
for (const h of hits) console.log('  · ' + h)
console.log('四步判据（a1 三步 + a13 的 ②.5）：① 标签含登记称呼 → ② shown_when 有 has/knows 推出认识 → **②.5 出现之前是否必经那个编号所在的区（到区即自动学名）** → ③ 前三条都不成立才要修。')
console.log('机器只做到 ②；②.5 和 ③ 要人走一遍。所以这里列的是**候选**，不是「问题」——问题会让人直接去改，候选会让人先走一遍。')
console.log('改法：换掉标签里那个通用词（别改 id、别动别人的分件）；或请登记那个名字的作者换成更具体的名字。')
process.exitCode = 0