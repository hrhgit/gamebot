/*
 * 事件侧：定时事件写 closures.fact 时，event.block ?? file.block 必须等于那条支线块。
 * 与选项侧同一判据、同一「不枚举字段」原则：递归整棵 event 找 now。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'content/parts'
const files = readdirSync(dir).filter(name => name.endsWith('.json')).sort()
const worlds = files.map(file => ({ file, json: JSON.parse(readFileSync(join(dir, file), 'utf8')) }))

const owner = new Map()
for (const { json } of worlds) for (const block of json.blocks ?? []) for (const closure of block.closures ?? []) {
  if (typeof closure?.fact === 'string') owner.set(closure.fact, block.id)
}

const factsIn = node => {
  const found = new Set()
  const walk = value => {
    if (Array.isArray(value)) { value.forEach(walk); return }
    if (!value || typeof value !== 'object') return
    if (typeof value.now === 'string' && owner.has(value.now)) found.add(value.now)
    for (const child of Object.values(value)) walk(child)
  }
  walk(node)
  return [...found]
}

let events = 0, writers = 0
const problems = [], candidates = []
for (const { file, json } of worlds) {
  for (const event of json.events ?? []) {
    events++
    const writes = factsIn(event)
    if (!writes.length) continue
    writers++
    const effective = event.block ?? json.block ?? null
    for (const fact of writes) {
      const want = owner.get(fact)
      if (!effective) candidates.push({ file, event: event.id, fact, want })
      else if (effective !== want) problems.push({ file, event: event.id, fact, want, effective })
    }
  }
}
console.log('扫了 ' + files.length + ' 个分件、' + events + ' 个定时事件；其中写支线收场的 ' + writers + ' 个（找法：递归整棵 event 找 now，不枚举字段）')
console.log('问题（事件的有效 block 不等于事实所属的支线块）：' + problems.length)
for (const row of problems) console.log('  ' + row.file + ' · ' + row.event + ' 写 ' + row.fact + ' → 应属 ' + row.want + '，实际 ' + row.effective)
console.log('候选（一条 block 都没有，无从判）：' + candidates.length)
for (const row of candidates) console.log('  ' + row.file + ' · ' + row.event + ' 写 ' + row.fact + ' → 应属 ' + row.want)
if (problems.length) process.exitCode = 1
