import { readFileSync, readdirSync } from 'node:fs'

// a6-gate-check.mjs <part> <leafId>
// 加完一个叶子立刻跑：核对它 shown_when 里每个 fact 键，全库有没有人 now 写。
// 有了它，今晚那个坑（门与写两个名字）就不必等 a1/maintainer 在面板上替我看见。

const PART = process.argv[2]
const LEAF = process.argv[3]
if (!PART || !LEAF) {
  console.error('用法: node records/notes/a6-gate-check.mjs <a6-watch|a6-field> <leafId>')
  process.exit(2)
}

function collectWriters() {
  const writers = new Set()
  const learnWriters = new Set()
  const files = readdirSync('content/parts').filter(f => f.endsWith('.json'))
  for (const f of files) {
    const j = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
    const walk = (node) => {
      if (Array.isArray(node)) { for (const x of node) walk(x); return }
      if (!node || typeof node !== 'object') return
      if (typeof node.now === 'string') writers.add(node.now)
      if (typeof node.set === 'string') writers.add(node.set)
      if (node.learn !== undefined) {
        const l = node.learn
        if (typeof l === 'string') learnWriters.add(l)
        else if (Array.isArray(l)) for (const x of l) if (typeof x === 'string') learnWriters.add(x)
        else if (l && typeof l === 'object') { if (typeof l.fact === 'string') writers.add(l.fact); if (typeof l.name === 'string') learnWriters.add(l.name) }
      }
      for (const k of Object.keys(node)) walk(node[k])
    }
    walk(j)
  }
  return { writers, learnWriters }
}

function collectFactReads(node, out) {
  if (Array.isArray(node)) { for (const x of node) collectFactReads(x, out); return }
  if (!node || typeof node !== 'object') return
  if (typeof node.fact === 'string') out.add(node.fact)
  if (typeof node.knows === 'string') out.add(node.knows)
  for (const k of Object.keys(node)) collectFactReads(node[k], out)
}

const j = JSON.parse(readFileSync('content/parts/' + PART + '.json', 'utf8'))
let leaf = null
const find = (nodes) => {
  for (const x of nodes || []) {
    if (Array.isArray(x.options)) { find(x.options); continue }
    if (x.id === LEAF) { leaf = x; return }
  }
}
for (const m of j.menus || []) { if (leaf) break; find(m.options) }

if (!leaf) { console.error('✗ 找不到叶子 ' + LEAF + '（在 ' + PART + '.json 里）'); process.exit(41) }

const { writers, learnWriters } = collectWriters()
const reads = new Set()
collectFactReads(leaf.shown_when || {}, reads)

// 它自己写的键不算孤儿
const selfWrites = new Set()
const collectNow = (n) => {
  if (Array.isArray(n)) { for (const x of n) collectNow(x); return }
  if (!n || typeof n !== 'object') return
  if (typeof n.now === 'string') selfWrites.add(n.now)
  if (typeof n.set === 'string') selfWrites.add(n.set)
  for (const k of Object.keys(n)) collectNow(n[k])
}
collectNow(leaf.changes || [])
for (const [k, v] of Object.entries(leaf.outcomes || {})) collectNow(v.changes || [])

const bad = []
for (const r of reads) {
  if (selfWrites.has(r)) continue
  if (writers.has(r) || learnWriters.has(r)) continue
  bad.push(r)
}

if (bad.length === 0) {
  console.log('✓ ' + LEAF + ' 的门全部有写者（读 ' + reads.size + ' 个键）')
  if (reads.size) console.log('  读的是: ' + [...reads].join(', '))
  process.exit(0)
}

console.error('✗ ' + LEAF + ' 的门读了【全库没人写】的键：')
for (const r of bad) {
  console.error('    ' + r)
  // 找相近的名字，帮他改
  const near = [...writers, ...learnWriters].filter(w => w !== r && (w.includes(r) || r.includes(w)))
  if (near.length) console.error('      相近的写者: ' + near.slice(0, 5).join(', '))
}
process.exit(1)