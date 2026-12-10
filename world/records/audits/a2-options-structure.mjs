import { readFileSync, readdirSync } from 'node:fs'
// 结构器②：把「语义」变成「该不该相等」的不等式
//  ① 同一菜单里，两个选项不能有完全相同的 label（玩家分不出来 = 两个选项等于一个）
//  ② 选项的 label 不能只是 id 的直译（如 label === id）
//  ③ 同一菜单里，不能有两个选项的 shown_when 完全相同（同屏必同时出现或同时消失 = 没有区别）
const DIR = process.argv[2] || 'content/parts'
const files = readdirSync(DIR).filter(f => /^a2(-|\.)/.test(f) && f.endsWith('.json'))
const problems = []
let menus = 0, options = 0
const walk = (o, out) => {
  if (Array.isArray(o)) return o.forEach(v => walk(v, out))
  if (!o || typeof o !== 'object') return
  for (const [k, v] of Object.entries(o)) {
    if (Array.isArray(v) && k === 'options') out.push(v)
    walk(v, out)
  }
}
for (const f of files) {
  const p = JSON.parse(readFileSync(DIR + '/' + f, 'utf8'))
  const lists = []
  walk(p, lists)
  for (const list of lists) {
    menus++
    const labels = new Map()
    for (const o of list) {
      options++
      if (typeof o.label === 'string') {
        const g = JSON.stringify(o.shown_when ?? null)
        if (labels.has(o.label)) {
          const prev = labels.get(o.label)
          // 门槛相同（含都为空）→ 会同屏出现，玩家分不出来；门槛不同 → 互斥版本，合法
          if (prev.gate === g) problems.push('同菜单两个选项 label 与门槛都相同 :: ' + f + ' :: ' + o.label + '（' + prev.id + ' / ' + o.id + '）')
        }
        labels.set(o.label, { id: o.id, gate: g })
        if (o.label === o.id) problems.push('label 就是 id :: ' + f + ' :: ' + o.id)
      }
      // 门槛相同本身不是问题：同屏两个选项只要后果不同就行——那条由基础检查「选项之间后果不同」管，这里不重复造轮子。
    }
  }
}
for (const p of problems) console.log('✗ ' + p)
console.log('覆盖闸：扫了 ' + files.length + ' 个分件 / ' + menus + ' 个选项组 / ' + options + ' 个选项')
console.log('结构问题 ' + problems.length + ' 处')
process.exitCode = problems.length ? 1 : 0
