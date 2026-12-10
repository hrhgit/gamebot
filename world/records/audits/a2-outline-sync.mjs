import { readFileSync, readdirSync } from 'node:fs'
/*
 * 大纲 ↔ 内容 的双向对照（只管 a2 自己那一片）
 *
 * 队伍检查里「大纲和内容的对应」是全库的，它超时的时候本地这一项就没人看。
 * 这里只做一件事：我内容里声明的每一个块，在我的大纲里登记了吗；反过来呢。
 *
 * 判据是双向我都要 0：
 *   内容有、大纲没有 → 大纲漏登记（这种情况检查会报「未登记到大纲」）
 *   大纲有、内容没有 → 大纲里挂着不存在的块（更隐蔽：没人会去查一个不报错的项）
 */
const outline = JSON.parse(readFileSync('records/outlines/a2.json', 'utf8'))
const outlineIds = new Set((outline.blocks ?? []).map(b => b.id))
const contentIds = new Set()
const myMenus = new Set()
for (const f of readdirSync('content/parts').filter(x => /^a2(-|\.)/.test(x))) {
  const p = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
  for (const b of p.blocks ?? []) contentIds.add(b.id)
  for (const m of p.menus ?? []) myMenus.add(m.id)
}
// a18 那条：按「我分了哪几类」建清单会漏掉不在分类里的。
// 真值集要加上「内容实际用到的实体与地点」——凡是挂着我的菜单的地点/实体，都算我这一片的。
const world = JSON.parse(readFileSync('content/world.json', 'utf8'))
// a9-82「文件位置 ≠ 归属」：菜单是我的、地点是共用的，那种地点不建块（理由写进支线的 missing）。
// 判法：这个地点在别人的分件里也被提到 ≥10 次 → 共用地点，不列为我这一片的块。
const otherParts = readdirSync('content/parts').filter(x => !/^a2(-|\.)/.test(x)).map(x => readFileSync('content/parts/' + x, 'utf8'))
for (const p of world.places ?? []) {
  if (!(p.menu && myMenus.has(p.menu))) continue
  const uses = otherParts.reduce((n, t) => n + (t.split(p.id).length - 1), 0)
  if (uses >= 10) continue   // 共用地点：我只写了菜单，不建块
  contentIds.add(p.id)
}
// 物品（item:*）不进大纲——块只接受 place|character|branch|ending（maintainer 口径：
// 不新增「每个物品必有大纲块」的规则）。所以这里只加非 item 的实体。
for (const e of world.entities ?? []) if (e.menu && myMenus.has(e.menu) && !/^item:/.test(e.id)) contentIds.add(e.id)
const inContentNotOutline = [...contentIds].filter(id => !outlineIds.has(id))
const inOutlineNotContent = [...outlineIds].filter(id => !contentIds.has(id))
console.log('内容块 ' + contentIds.size + ' / 大纲块 ' + outlineIds.size)
for (const id of inContentNotOutline) console.log('✗ 大纲漏登记：' + id)
for (const id of inOutlineNotContent) console.log('✗ 大纲挂着不存在的块：' + id)
// 分母闸（a22）：两边都非零，否则「0 缺口」是空集合给的
if (!contentIds.size || !outlineIds.size) { console.log('✗ 分母为零：内容块 ' + contentIds.size + ' / 大纲块 ' + outlineIds.size + '——「0 缺口」不算数'); process.exitCode = 2 }
else console.log('缺口：内容有/大纲无 ' + inContentNotOutline.length + ' 处；大纲有/内容无 ' + inOutlineNotContent.length + ' 处')
process.exitCode = (inContentNotOutline.length || inOutlineNotContent.length) ? 1 : (process.exitCode ?? 0)
