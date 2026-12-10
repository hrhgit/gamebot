/*
 * a8 只读：递归扫本片的「写了什么」——不枚举字段（a9 定版的扫描器规范）。
 *
 * 判据：「枚举字段的扫描器，以后每加一栏就漏一次；递归整棵对象找那个键，不会。」
 * 今晚四个人各踩过一次：只扫 changes 漏 then、只扫 then[].changes 漏直接写在 then 项上的 now、
 * block 断言漏 reason、engine-words 漏 reason/openLabel/goLabel。
 *
 * 输出三个数（范围 / 真分母 / 命中），抬头写清「按什么找的」。
 *
 * 用法：node records/audits/a8-effects.mjs [分件名]
 * 只读；无论结果都 exit 0。
 */
import { readFileSync } from 'node:fs'

const name = (process.argv[2] ?? 'a8-road').replace(/\.json$/, '')
const part = JSON.parse(readFileSync(new URL('../../content/parts/' + name + '.json', import.meta.url), 'utf8'))

const keys = ['now', 'give', 'move', 'learn', 'add', 'compare', 'present']
const found = new Map([...keys, 'add(bonus)'].map(k => [k, new Map()]))
const touched = { nodes: 0 }

// 递归整棵对象：只要节点上出现这些键，就收下来
const walk = (node) => {
  if (!node || typeof node !== 'object') return
  touched.nodes++
  if (Array.isArray(node)) { for (const x of node) walk(x); return }
  for (const k of keys) {
    const v = node[k]
    // {add: 'coins', of: 'player', by: 1} 是后果；{add: 2} 是判定加值（check.bonus 里）——两者同键不同义，
    // 分开记，免得读者在后果清单里看到孤零零的「2」。
    if (k === 'add' && typeof v === 'number') {
      const map = found.get('add(bonus)')
      map.set(v, (map.get(v) ?? 0) + 1)
      continue
    }
    if (typeof v === 'string' || typeof v === 'number') {
      const map = found.get(k)
      map.set(v, (map.get(v) ?? 0) + 1)
    }
  }
  for (const k of Object.keys(node)) walk(node[k])
}
walk(part)

console.log('扫了 ' + name + '：递归遍历 ' + touched.nodes + ' 个节点（不枚举字段，整棵对象找键）')
console.log('按什么找的：' + keys.map(k => '{' + k + '}').join(' / '))
for (const k of keys) {
  const map = found.get(k)
  if (!map.size) { console.log('  ' + k.padEnd(9) + ' 0 种（这个 0 表示整棵树里没有 {this}）'); continue }
  const list = [...map.entries()].sort((a, b) => b[1] - a[1])
  console.log('  ' + k.padEnd(9) + ' ' + list.length + ' 种，共 ' + list.reduce((n, [, c]) => n + c, 0) + ' 次：' +
    list.slice(0, 6).map(([v, c]) => v + (c > 1 ? '×' + c : '')).join(', ') + (list.length > 6 ? ' …' : ''))
}
process.exitCode = 0
