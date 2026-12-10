/*
 * a27 · 薄地方候选表（只读）
 * 口径（a9 三条）：
 *   ① 只列「0 主屏 + 0 实体」或「≤3 选项 + ≤1 实体」的地方
 *   ② 每个注明归谁（分件 owner）、以及**可达性怎么来的**——按 a9 的定版：同 area 直连，跨 area 才要 way
 *   ③ 标出「已经在谁的大纲 missing 里被点过名」（有的话优先）
 * 分母：content/world.json + content/parts/*.json（共 N 个文件）——不只看 parts（a9 那条「分母自己划窄」踩过六次）
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createApi } from '../../api.mjs'

const root = process.cwd()
const parts = readdirSync(join(root, 'content/parts')).filter(n => n.endsWith('.json'))
  .map(n => ({ file: 'content/parts/' + n, json: JSON.parse(readFileSync(join(root, 'content/parts', n), 'utf8')) }))
parts.unshift({ file: 'content/world.json', json: JSON.parse(readFileSync(join(root, 'content/world.json'), 'utf8')) })

const placePart = new Map(), menuOf = new Map(), partOfMenu = new Map()
for (const p of parts) {
  for (const place of p.json.places ?? []) {
    placePart.set(place.id, p.json.owner ? p.json.owner : p.file)
    if (place.menu) menuOf.set(place.id, place.menu)
  }
  for (const m of p.json.menus ?? []) partOfMenu.set(m.id, { n: (m.options ?? []).length, owner: p.json.owner ?? p.file })
}
const entityPart = new Map()
for (const p of parts) for (const e of p.json.entities ?? []) entityPart.set(e.id, p.json.owner ?? p.file)

const outlines = readdirSync(join(root, 'records/outlines')).filter(n => n.endsWith('.json'))
  .map(n => { try { return { who: n.replace('.json', ''), json: JSON.parse(readFileSync(join(root, 'records/outlines', n), 'utf8')) } } catch { return null } }).filter(Boolean)

const api = createApi()
const map = api.respond({ op: 'map' })
const areaOf = new Map(map.places.map(p => [p.id, p.area]))
const areaSize = new Map()
for (const p of map.places) areaSize.set(p.area, (areaSize.get(p.area) ?? 0) + 1)
const waysIn = new Map()
for (const w of map.ways) {
  if (!waysIn.has(w.to)) waysIn.set(w.to, [])
  waysIn.get(w.to).push(w.from)
}
const view = api.respond({ op: 'choices', state: api.respond({ op: 'new', seed: 1 }).state })?.audit?.view ?? {}
const entitiesAt = new Map()
for (const [id, at] of Object.entries(view.places ?? {})) {
  if (id === 'player') continue
  if (!entitiesAt.has(at)) entitiesAt.set(at, [])
  entitiesAt.get(at).push(id)
}

const rows = []
for (const place of map.places) {
  const menu = menuOf.has(place.id) ? partOfMenu.get(menuOf.get(place.id)) : null
  const n = menu?.n ?? 0
  const ents = entitiesAt.get(place.id) ?? []
  if (!((n === 0 && ents.length === 0) || (n <= 3 && ents.length <= 1))) continue
  const mentioned = []
  for (const o of outlines) for (const b of o.json.blocks ?? []) {
    const text = (typeof b.missing === 'string' ? b.missing : '') + ' ' + (typeof b.progress === 'string' ? b.progress : '')
    if (text.includes(place.id)) mentioned.push(o.who + '·' + b.id)
  }
  const sameArea = map.places.filter(p => p.area === place.area && p.id !== place.id).map(p => p.id)
  const reach = sameArea.length ? '同区直连（' + sameArea.length + ' 个同伴：' + sameArea.slice(0, 3).join('、') + (sameArea.length > 3 ? '…' : '') + '）'
    : (waysIn.get(place.id) ?? []).length ? '只靠 way（' + waysIn.get(place.id).join('、') + '）' : '孤立'
  rows.push({ place, n, ents, owner: placePart.get(place.id), reach, mentioned })
}
rows.sort((a, b) => (a.n + a.ents.length) - (b.n + b.ents.length) || a.place.id.localeCompare(b.place.id))
// 两种薄要分开报（a27 2026-12-02 从自己的那格发现的）：
//   空房间   = 这一屏既没有地方菜单、也没有挂在这儿的实体 —— 玩家站上去只有出口
//   有实体   = 没地方菜单，但有实体挂在处 —— 玩家能进去，只是入口全在「去跟谁/跟什么说话」上
// 两者的修法不同：前者要「加一样能碰的东西」，后者要「加一句站在这儿看到的」。
const emptyRooms = rows.filter(r => r.n === 0 && r.ents.length === 0)
const entityOnly = rows.filter(r => r.n === 0 && r.ents.length > 0)
console.log('分母 = content/world.json + ' + (parts.length - 1) + ' 个分件（共 ' + parts.length + ' 文件）；全库 ' + map.places.length + ' 个地方；薄地方 ' + rows.length + ' 个')
console.log('  其中「空房间」（0 主屏 + 0 实体）：' + emptyRooms.length + ' 个 —— ' + emptyRooms.map(r => r.place.id).join('、'))
console.log('  其中「有实体没菜单」（0 主屏 + 有实体）：' + entityOnly.length + ' 个 —— ' + entityOnly.map(r => r.place.id).join('、'))
console.log('')
rows.forEach((r, i) => {
  console.log((i + 1) + '. ' + r.place.id + '　' + r.place.name + '　（' + r.place.area + '）')
  console.log('   主屏 ' + r.n + ' 项 · 实体 ' + r.ents.length + (r.ents.length ? '（' + r.ents.map(e => e + '/' + (entityPart.get(e) ?? '?')).join('、') + '）' : '') +
    ' · 归属 ' + (r.owner ?? '?') + ' · 可达 ' + r.reach)
  console.log(r.mentioned.length ? '   ★ 别人点名过：' + r.mentioned.join('；') : '   （没人在 missing 里点过）')
})