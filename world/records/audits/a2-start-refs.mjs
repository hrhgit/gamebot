import { readFileSync, readdirSync } from 'node:fs'
/*
 * 起点引用完整性：records/starts/*.json 里每一步点的东西，现在还存不存在。
 *
 * 触发：a3 加了 6 条 way 又撤回，我照着改了 4 条起点 → 他一撤我全断，
 * 而报错是「已不可选」，看起来像路线坏了，其实是「引用不存在的东西」。
 *
 * 判据（a9）：撤回一条共用结构（way / place / 菜单项 / id）之前，先 grep 全库有没有人引用它——
 * 引用可能在别人的 records/starts/*.json 里，那里不报错、只在重放时才断。
 *
 * 这个器做的是同一件事的另一半：撤完之后，扫一遍谁还引用着它。
 */
const dir = process.argv[2] ?? 'content/parts'
const prefix = process.argv[3] ?? 'a2'
const world = JSON.parse(readFileSync('content/world.json', 'utf8'))
const wayIds = new Set(), placeIds = new Set(), entityIds = new Set(), menuIds = new Set(), optionIds = new Set()
const eat = (p) => {
  for (const x of p.ways ?? []) if (x.id) wayIds.add(x.id)
  for (const x of p.places ?? []) placeIds.add(x.id)
  for (const x of p.entities ?? []) entityIds.add(x.id)
  for (const m of p.menus ?? []) { menuIds.add(m.id); for (const o of m.options ?? []) optionIds.add(o.id) }
}
eat(world)
for (const f of readdirSync('content/parts').filter(x => x.endsWith('.json'))) {
  try { eat(JSON.parse(readFileSync('content/parts/' + f, 'utf8'))) } catch {}
}
const problems = []
let steps = 0
for (const f of readdirSync('records/starts').filter(x => x.endsWith('.json'))) {
  let s
  try { s = JSON.parse(readFileSync('records/starts/' + f, 'utf8')) } catch { continue }
  if (prefix && s.author !== prefix) continue
  for (const a of s.actions ?? []) {
    steps++
    const c = a.choice ?? ''
    if (/^way_/.test(c) && !wayIds.has(c)) problems.push(f + ' :: way 不存在 ' + c)
    else if (/^go:loc:/.test(c) && !placeIds.has(c.slice(3))) problems.push(f + ' :: 地点不存在 ' + c.slice(3))
    else if (/^go:(char|item):/.test(c) && !entityIds.has(c.slice(3))) problems.push(f + ' :: 实体不存在 ' + c.slice(3))
    else if (/^open:(loc|char|item):/.test(c) && !(placeIds.has(c.slice(5)) || entityIds.has(c.slice(5)))) problems.push(f + ' :: 打开的东西不存在 ' + c.slice(5))
    else if (/^open:menu:/.test(c) && !menuIds.has(c.slice(5))) problems.push(f + ' :: 菜单不存在 ' + c.slice(5))
  }
}
for (const w of problems) console.log('✗ ' + w)
// 分母闸（a22）：一个起点都没读到时「0 问题」不算数
if (!steps) { console.log('✗ 分母为零：读到 0 步——「0 问题」不算数'); process.exitCode = 2 }
else { console.log('本闸覆盖：起点里五类引用（way / go / open）现在存不存在；**不覆盖**「引用存在但走不通」。')
console.log('扫了 ' + steps + ' 步；引用问题 ' + problems.length + ' 处'); process.exitCode = problems.length ? 1 : 0 }
