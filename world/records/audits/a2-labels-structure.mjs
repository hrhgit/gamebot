import { readFileSync } from 'node:fs'
// 结构版标签检查：不判词，判「结构对不对得上」
//  ① 我名下的实体/地点，openLabel 与 goLabel 不能为空串；
//  ② openLabel 不能等于 goLabel（就地打开与走过去是两件事，标签不该一样）；
//  ③ 标签里不能出现引擎占位符（%s / {id} 之类——那是模板没填）。
const w = JSON.parse(readFileSync('content/world.json', 'utf8'))
const MINE = /^(char:alma|char:se|char:loko|char:laoke|char:ghost|char:hake|char:barto|char:troll|char:wo|char:tun|char:morga|char:frog|char:lost|loc:liudu|loc:marsh|loc:barrow|loc:pine|loc:caravan|loc:stone_bridge|loc:east|loc:road_north)/
const rows = []
for (const e of [...(w.entities ?? []), ...(w.places ?? [])]) if (MINE.test(e.id)) rows.push(e)
const problems = []
for (const e of rows) {
  const o = e.openLabel, g = e.goLabel
  if ('openLabel' in e && !String(o ?? '').trim()) problems.push('空标签 :: ' + e.id + '.openLabel')
  if ('goLabel' in e && !String(g ?? '').trim()) problems.push('空标签 :: ' + e.id + '.goLabel')
  if (o && g && o === g) problems.push('两个标签一样 :: ' + e.id + ' :: ' + o)
  for (const [k, v] of [['openLabel', o], ['goLabel', g], ['name', e.name]]) {
    if (typeof v === 'string' && /%[sd]|\{[a-z_]+\}/.test(v)) problems.push('模板没填 :: ' + e.id + '.' + k)
  }
}
// 闸：这条断言有没有在工作（a3/a8：一侧根本不存在时，!== 永远为真）
for (const p of problems) console.log('✗ ' + p)
const withOpen = rows.filter(e => e.openLabel).length
const withGo = rows.filter(e => e.goLabel).length
const both = rows.filter(e => e.openLabel && e.goLabel).length

let vacuous = 0
if (!both) { vacuous = 1; console.log('✗ 恒真·等于没写：「两标签相同」这条在 ' + rows.length + ' 条里没有一条同时有 openLabel 和 goLabel') }
console.log('覆盖闸：' + rows.length + ' 条实体与地点；有 openLabel 的 ' + withOpen + ' 条、有 goLabel 的 ' + withGo + ' 条、两个都有的 ' + both + ' 条')
const hasOpenField = rows.filter(e => 'openLabel' in e).length
const hasGoField = rows.filter(e => 'goLabel' in e).length
console.log('        （「openLabel 非空」只对有该字段的 ' + hasOpenField + ' 条可判；「goLabel 非空」对 ' + hasGoField + ' 条；「两标签相同」对 ' + both + ' 条）')
console.log('结构问题 ' + problems.length + ' 处')
process.exitCode = (problems.length || vacuous) ? 1 : 0
