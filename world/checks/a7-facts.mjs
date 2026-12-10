/*
 * 我自己的静默失效扫描：fact 读到的键必须全库有人写；learn 过的键不能被当 fact 读。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// 用 exit 事件兜底：任何退出路径（含 assert 抛错、未捕获异常）都打这一句（a3 的做法）
process.on('exit', code => {
  if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / 报错是真的，别把这一屏读成通过')
})


const dir = 'content/parts'
const mine = ['a7-market.json', 'a7-river.json', 'a7-lane.json', 'a7-chapel.json', 'a7-south.json']
const files = readdirSync(dir).filter(file => file.endsWith('.json'))
const written = new Set(), learned = new Set()
const walk = (node, visit) => {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) { node.forEach(row => walk(row, visit)); return }
  visit(node)
  Object.values(node).forEach(row => walk(row, visit))
}
for (const file of files) {
  const data = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  walk(data, node => {
    for (const key of ['now', 'set', 'add']) if (typeof node[key] === 'string' && !/^\s*not\s+/.test(node[key])) written.add(node[key].trim())
    if (typeof node.learn === 'string') learned.add(node.learn)
  })
}
const initial = JSON.parse(readFileSync('content/world.json', 'utf8')).initial ?? {}
for (const fact of initial.facts ?? []) written.add(fact)
for (const key of Object.keys(initial.numbers ?? {})) written.add(key)
for (const key of Object.keys(initial.holders ?? {})) written.add(key)
const known = new Set([...(initial.knownThings ?? []), ...(initial.knownNames ?? [])])
for (const thing of learned) known.add(thing)

const problems = []
for (const file of mine) {
  const data = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  walk(data, node => {
    if (typeof node.fact === 'string') {
      const key = node.fact.trim()
      if (learned.has(key) && !written.has(key)) problems.push(file + '：learn 过的 ' + key + ' 被当 fact 读（且没有 now/set 写过）')
      else if (!written.has(key) && !known.has(key)) problems.push(file + '：fact:' + key + ' 全库没有写入者')
    }
    if (typeof node.knows === 'string' && (node.kind ?? 'fact') === 'thing' && !known.has(node.knows)) problems.push(file + '：knows:' + node.knows + ' 全库没有来源')
  })
}
if (problems.length) {
  for (const row of problems) console.error('✗ ' + row)
  process.exitCode = 1
} else console.log('a7 记键检查通过：我的五个分件里 fact 读都有来源，没有把 learn 当 fact 读。')