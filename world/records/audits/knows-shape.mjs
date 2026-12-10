/*
 * 扫「把知识当事实读」：{knows: X} 必须配 kind，{fact: X} 不许指向一个「知识」键。
 *
 * 由来（a23 / a11）：把 {knows:…, kind:"thing"} 写成 {fact:…}，静态断言只 grep 词
 * （JSON.stringify(...).includes('paper_stands')）→ 全绿，因为两类写法里都有那个词。
 * 所以这里按形状判，不 grep 词。
 *
 * 判据：
 *   问题 = 条件里写了 {knows: X} 却没有 kind（引擎会当事实查，永远不成立）
 *   候选 = {fact: X} 的 X 同时也是某个 learn 的目标（多半是「知识当事实读」，要人看一眼）
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'content/parts'
const files = readdirSync(dir).filter(name => name.endsWith('.json')).sort()
const worlds = files.map(file => ({ file, json: JSON.parse(readFileSync(join(dir, file), 'utf8')) }))

const learned = new Set(), known = new Set()
const walkAll = (node, visit) => {
  if (Array.isArray(node)) { node.forEach(child => walkAll(child, visit)); return }
  if (!node || typeof node !== 'object') return
  visit(node)
  for (const child of Object.values(node)) walkAll(child, visit)
}
for (const { json } of worlds) walkAll(json, node => {
  if (typeof node.learn === 'string') learned.add(node.learn)
  if (typeof node.knows === 'string') known.add(node.knows)
})

const problems = [], candidates = []
let conditions = 0, knowsShape = 0
for (const { file, json } of worlds) walkAll(json, node => {
  if (typeof node.knows === 'string') {
    knowsShape++
    if (typeof node.kind !== 'string') problems.push({ file, knows: node.knows, where: '缺 kind' })
    else if (node.kind === 'thing' || node.kind === 'name') known.add(node.knows)
  }
  if (typeof node.fact === 'string') {
    conditions++
    if (learned.has(node.fact)) candidates.push({ file, fact: node.fact, where: '这个键是 learn 的目标，却被当事实读' })
  }
})
console.log('扫了 ' + files.length + ' 个分件；knows 形状 ' + knowsShape + ' 处、fact 读 ' + conditions + ' 处；学到的键 ' + learned.size + ' 个')
console.log('问题（{knows} 缺 kind）：' + problems.length)
for (const row of problems) console.log('  ' + row.file + ' · ' + row.knows + ' · ' + row.where)
console.log('候选（{fact} 指向的是 learn 的目标，要人看一眼）：' + candidates.length)
for (const row of candidates.slice(0, 30)) console.log('  ' + row.file + ' · ' + row.fact + ' · ' + row.where)
if (problems.length) process.exitCode = 1
