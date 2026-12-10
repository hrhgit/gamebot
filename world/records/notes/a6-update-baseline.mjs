// 改完 a6 的分件内容以后跑一次：基线自动跟上去，不用手数。
// （a14：基线数本身会过期——改了内容没更新基线，比对就成了假红或假绿。）
//
// a6-258：**这个工具原来只更新 a6-watch.json，而 a6-field.json 根本不在它更新的范围里** ——
//   于是「我改了 field 的内容、也跑了基线工具、它说『已更新』」这三件事都是真的，
//   而 field 的基线一动没动。屏幕上那句 `✓ 基线已更新` 只保证了它管的那一份。
//   所以改成两份都更新，并且**每次都说清它更新了哪几份**。
import { readFileSync, writeFileSync } from 'node:fs'

const PARTS = ['content/parts/a6-watch.json', 'content/parts/a6-field.json']
const basePath = 'records/notes/a6-baseline.json'
const base = JSON.parse(readFileSync(basePath, 'utf8'))

for (const p of PARTS) {
  const j = JSON.parse(readFileSync(p, 'utf8'))
  let leaves = 0
  for (const m of j.menus || []) {
    const walk = o => { for (const x of o || []) { if (Array.isArray(x.options)) { walk(x.options); continue } leaves++ } }
    walk(m.options)
  }
  base[p] = {
    ...(base[p] || {}),
    menus: j.menus.length, leaves,
    entities: (j.entities || []).length, events: (j.events || []).length, rules: (j.rules || []).length,
    places: (j.places || []).length, ways: (j.ways || []).length, blocks: (j.blocks || []).length,
  }
  console.log(p + '：菜单 ' + j.menus.length + ' | 叶子 ' + leaves)
}
writeFileSync(basePath, JSON.stringify(base, null, 2) + String.fromCharCode(10))
console.log('基线已更新：' + PARTS.length + ' 份（' + PARTS.join('、') + '）')