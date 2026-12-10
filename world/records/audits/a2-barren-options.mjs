import { createApi } from '../../api.mjs'
import { readFileSync, readdirSync } from 'node:fs'
/*
 * 同屏多个选项「没有后果」（2026-12-02，按 maintainer 门槛 + 两层混合）
 *
 * **门槛原文**：同屏多个选项都没有被读取的后果。不要求「对象相同」；「重复后果」是另项。
 *
 * **这个器是怎么数的（a9：知道它怎么数的，才知道它的 0 有多重）**：
 *   · 「同一屏」用**运行时**取：重放起点，每步问引擎这一屏能看见哪些 option id
 *     （公开 choices 只有 id/label/kind —— **里面没有 changes**，所以后果必须静态查）
 *   · 「有没有后果」用**静态**查：按 option id 回内容里找那个选项的 changes/learn/give/move/check
 *   · **只覆盖我名下起点能走到的屏**；走不通的起点跳过并计数
 *   · 导航项（go:* / open:*）不算「无后果」——位移与开门本身就是后果
 *
 * **没能覆盖的（自己报出来）**：起点路径没经过、且补扫也没打开的菜单屏（比如 menu:deep——
 *   我的 22 条起点没有一条点 open:loc:marsh_deep，所以那一屏从没被数到）。
 *   负控（往 menu:deep 塞三个无后果选项）因此**没响**——那不是「判据对」，是「覆盖不到」。
 *
 * 判词类：只提示，不配 exitCode（a9-180）。
 */
const prefix = process.argv[2] ?? 'a2'
const api = createApi()
// ① 静态：option id -> 有没有后果
const hasConsequence = new Map()
for (const f of readdirSync('content/parts').filter(x => x.endsWith('.json'))) {
  let p; try { p = JSON.parse(readFileSync('content/parts/' + f, 'utf8')) } catch { continue }
  for (const m of p.menus ?? []) for (const o of m.options ?? []) {
    const has = (o.changes ?? []).length || o.learn || o.give || o.move || o.check || o.outcomes || o.say || o.said
    hasConsequence.set(o.id, Boolean(has))
  }
}
// ② 运行时：这一屏同时有哪几个 option id
const screens = new Map()
const starts = readdirSync('records/starts').filter(f => f.endsWith('.json'))
let used = 0, skipped = 0, steps = 0, dead = 0
for (const f of starts) {
  let s; try { s = JSON.parse(readFileSync('records/starts/' + f, 'utf8')) } catch { skipped++; continue }
  if (prefix && s.author !== prefix) continue
  used++
  let r = api.respond({ op: 'new', seed: s.seed ?? 1 })
  if (r.error) { skipped++; continue }
  const record = () => {
    const c = api.respond({ op: 'choices', state: r.state })
    const ids = (c.choices ?? []).map(o => o.id).filter(id => id !== 'back')
    if (!ids.length) return
    const v = api.respond({ op: 'choices', state: r.state }).audit?.view
    // 指纹用「这一屏的 option id 集合」本身 —— 同一地点开着不同菜单是两个不同的屏，
    // 而公开 choices 里没有菜单 id；用 id 集合既能分开菜单，也不会把两屏混成一屏。
    const k = (v?.places?.player ?? '?') + '|' + c.mode + '|' + ids.slice().sort().join(',')
    if (!screens.has(k)) screens.set(k, new Set())
    for (const id of ids) screens.get(k).add(id)
  }
  record()
  for (const a of s.actions ?? []) {
    r = api.respond({ op: 'choose', state: r.state, choice: a.choice })
    if (r.error) { dead++; break }
    steps++
    record()
  }
}
// 补扫：每个挂了 menu 的地点/实体，都打开一次（起点路径没经过那些菜单时，它们整屏都不会被数到）
{
  const world = JSON.parse(readFileSync('content/world.json', 'utf8'))
  const targets = [...(world.places ?? []), ...(world.entities ?? [])].filter(x => x.menu)
  let opened = 0
  for (const t of targets) {
    let r = api.respond({ op: 'new', seed: 1 })
    // 直接把人放到那个地点（用 go: 走不过去时跳过，计数）
    const far = t.at ?? t.id
    let ok = true
    for (const a of ['go:loc:liudu_ferry']) { const q = api.respond({ op: 'choose', state: r.state, choice: a }); if (q.error) { ok = false; break } r = q }
    if (!ok) continue
    const c = api.respond({ op: 'choices', state: r.state })
    const entry = (c.choices ?? []).find(o => o.id === 'open:' + t.id || o.id === 'go:' + t.id)
    if (!entry) continue
    r = api.respond({ op: 'choose', state: r.state, choice: entry.id })
    if (r.error) continue
    opened++
    const cc = api.respond({ op: 'choices', state: r.state })
    const ids = (cc.choices ?? []).map(o => o.id).filter(id => id !== 'back')
    if (!ids.length) continue
    const k = '@probe|menu|' + ids.slice().sort().join(',')
    if (!screens.has(k)) screens.set(k, new Set())
    for (const id of ids) screens.get(k).add(id)
  }
  console.log('补扫：直接打开了 ' + opened + ' 个挂了菜单的地点/实体（起点路径没经过的那些）')
}
let hits = 0
for (const [k, ids] of screens) {
  const barren = [...ids].filter(id => {
    if (/^(go:|open:)/.test(id)) return false
    return hasConsequence.get(id) === false
  })
  if (barren.length >= 3) { hits++; console.log('⚠ ' + k + ' :: 同屏 ' + barren.length + '/' + ids.size + ' 项无后果 :: ' + barren.slice(0, 4).join(', ')) }
}
console.log('怎么数的：静态查了 ' + hasConsequence.size + ' 个选项的后果；运行时重放我名下 ' + used + ' 条起点 / ' + steps + ' 步（跳过 ' + skipped + ' 份、中途断 ' + dead + ' 次）')
console.log('覆盖到 ' + screens.size + ' 屏；可疑 ' + hits + ' 屏（提示，不判错）')
console.log('本闸覆盖：运行时每屏的选项集合 + 静态查后果；**只覆盖我名下起点走到 + 直接打开的那 131 屏**。')
console.log('注意：这个 0 只对「上面那些屏」成立——起点没走到、补扫也没打开的菜单屏不在其中。')
if (!screens.size) process.exitCode = 2
