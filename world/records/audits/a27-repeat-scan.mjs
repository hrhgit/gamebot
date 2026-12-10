/*
 * a27 · 只读扫：全库「可重复 + 正值累积」的候选
 *   判据（a9 第四层定版 + a7 的持有闸 + a1 的父菜单闸）
 *
 * 「闸不一定在这一项自己的 shown_when 里」——a1 在 a1-queen.give_her_note 的现场提出的：
 *   ① 父菜单的入口项上（open_coat 有 not coat_note_out，关的是整个 menu:coat）
 *   ② 「持有」这个前提上（has X + give X to ≠player）
 *   ③ 「资源有限」这个事实上（coins 有限）
 *   这三种都不是「写了闸」，是「结构上不可能第二次」，而纯结构扫描都会报成候选。
 *
 * 覆盖到第几层：① not ② not knows ③ 父菜单入口闸（本版新增）④ compare ⑤ 正值才叫刷取 ⑥ 持有闸
 *   **扫不到**：闸在运行时才成立的（例如某条规则改了状态、某个事件把门关上）
 * 所以这个数是候选，不是结论：只会多报，不会漏报。
 *
 * 分母：content/world.json + content/parts/*.json。读不出来的单列、不计入。
 * 用法：node records/audits/a27-repeat-scan.mjs
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const files = [{ name: 'content/world.json', json: JSON.parse(readFileSync(join(root, 'content/world.json'), 'utf8')) }]
for (const n of readdirSync(join(root, 'content/parts')).filter(n => n.endsWith('.json'))) {
  try { files.push({ name: 'content/parts/' + n, json: JSON.parse(readFileSync(join(root, 'content/parts', n), 'utf8')) }) }
  catch (e) { console.error('读不了（跳过，不计入分母）：' + n + ' · ' + e.message) }
}

// 收集：哪些菜单、哪些选项
const menuOwner = new Map()
const menuOptions = new Map()
for (const { name, json } of files) {
  for (const menu of json.menus ?? []) {
    menuOwner.set(menu.id, { owner: json.owner ?? '（未署名）', file: name })
    menuOptions.set(menu.id, menu.options ?? [])
  }
}

// 一个选项里「写了的键」
const written = o => [...JSON.stringify(o.changes ?? []).matchAll(/"now"\s*:\s*"([a-zA-Z_]+)"/g)].map(m => m[1])

// ⑥ 持有闸：has X 且 give X 给别人
function holderGate(o) {
  const held = new Set()
  const walk = n => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) { n.forEach(walk); return }
    if (typeof n.has === 'string') held.add(n.has)
    Object.values(n).forEach(walk)
  }
  walk(o.shown_when ?? {})
  for (const c of o.changes ?? []) if (typeof c.give === 'string' && held.has(c.give) && (c.to ?? 'player') !== 'player') return c.give
  return null
}

// ③ 父菜单入口闸：如果有别的菜单里有一项 menu: <本菜单>，而它的 shown_when 里 not 掉了本项写的某个键
function parentGate(menuId, o) {
  const keys = written(o)
  for (const [otherId, rows] of menuOptions) {
    if (otherId === menuId) continue
    for (const row of rows) {
      if (row.menu !== menuId) continue
      const gate = JSON.stringify(row.shown_when ?? {})
      for (const k of keys) if (gate.includes('not') && gate.includes(k)) return { via: otherId + '.' + row.id, key: k }
    }
  }
  return null
}

let options = 0
let byHolder = 0
let byParent = 0
let byNeeds = 0
const candidates = []
for (const { name, json } of files) {
  for (const menu of json.menus ?? []) {
    for (const o of menu.options ?? []) {
      options++
      if (!(o.changes ?? []).some(c => typeof c.by === 'number' && c.by > 0)) continue
      const gate = JSON.stringify(o.shown_when ?? {})
      if (/"not"/.test(gate) || /"compare"/.test(gate)) continue
      // ⑦ 资源闸：needs 里挂着 compare（钱/物不够就点不了）——a1 说的「资源有限」这一类。
      //   它不写 in shown_when，所以前六层都看不见它；而它确实是「结构上不可能一直点」。
      if (/"compare"/.test(JSON.stringify(o.needs ?? {}))) { byNeeds++; continue }
      if (holderGate(o)) { byHolder++; continue }
      const parent = parentGate(menu.id, o)
      if (parent) { byParent++; continue }
      candidates.push({ owner: json.owner ?? '（未署名）', file: name, menu: menu.id, option: o.id, label: o.label,
        changes: (o.changes ?? []).filter(c => typeof c.by === 'number').map(c => c.add + ':' + c.by).join(',') })
    }
  }
}

console.log('分母：' + files.length + ' 个文件 / ' + options + ' 个菜单选项（读不出来的已单列，不计入）')
console.log('七层：① not ② not knows ③ 父菜单入口闸 ④ compare(shown_when) ⑤ 正值才叫刷取 ⑥ 持有闸 ⑦ 资源闸(needs)；**扫不到**：运行时才成立的闸')
console.log('按「持有闸」放过 ' + byHolder + ' 处，按「父菜单入口闸」放过 ' + byParent + ' 处，按「资源闸（needs 里的 compare）」放过 ' + byNeeds + ' 处')
console.log('候选（可重复 + 正值累积，七层都没有解释）：' + candidates.length + ' 处')
for (const c of candidates) console.log('  【' + c.owner + '】' + c.file + ' · ' + c.menu + '.' + c.option + '「' + c.label + '」  ' + c.changes)
console.log('')
console.log('提醒：运行时才成立的闸这一层扫不到，所以这是候选不是结论；④ 只认「有 compare」，不判上下限。')