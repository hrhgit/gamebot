/*
 * a27 · 只读核对「地图」（a3/a9 2026-12-02 的第三类：坏地图）
 *
 * 为什么要有它：records/ 下的索引改坏了，**不会让任何检查红**，但会让别人按错的东西干活。
 * 它既不是「坏世界」（改内容）也不是「坏数据」（改常量），是「坏地图」。
 *
 * 本脚本只读，不写任何文件；exit 0 = 对得上，1 = 有对不上的（会逐条列出）。
 *
 * 分母写清：records/branch-proofs.json 的条目数 / records/starts/*.json 的文件数 /
 *          records/outlines/*.json 里登记过的块数。读不出来的单列。
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const root = process.cwd()

// 共享文件在核对期间可能被别人改（a21：读-改-写不是原子的，共享文件更会丢别人的）。
// 本脚本只读，所以不会盖掉谁；但**它读到的可能是两个时刻拼起来的**——
// 前后各取一次 mtime + 条目数，变了就明说「这份地图在你核对期间动过」。
// 比什么？（a18 那条的推论）：mtime + 条目数**可能都没变而内容变了**（改了某条 startId 的字符串，
// 条目数不变、mtime 在某些文件系统上也可能不变）。所以这里直接比「解析后的规范化内容哈希」——
// 它是内容本身的指纹，不是元数据。
const snapshot = rel => {
  try {
    const json = JSON.parse(readFileSync(join(root, rel), 'utf8'))
    const rows = Array.isArray(json) ? json.length : Object.keys(json).length
    const digest = createHash('sha1').update(JSON.stringify(json)).digest('hex').slice(0, 12)
    return { rows, digest }
  } catch { return null }
}
const watched = ['records/branch-proofs.json']
const beforeMaps = Object.fromEntries(watched.map(rel => [rel, snapshot(rel)]))
const problems = []
const read = (rel) => { try { return JSON.parse(readFileSync(join(root, rel), 'utf8')) } catch (e) { problems.push(rel + ' 读不出来：' + e.message); return null } }

const starts = new Set(readdirSync(join(root, 'records/starts')).filter(n => n.endsWith('.json')).map(n => n.replace(/\.json$/, '')))
console.log('分母：起点文件 ' + starts.size + ' 个')

// ① branch-proofs.json 里的每个 startId / proofId 都要有对应的起点文件
const index = read('records/branch-proofs.json')
if (index) {
  const rows = Array.isArray(index) ? index : Object.entries(index).map(([id, v]) => ({ id, ...v }))
  let checked = 0
  for (const row of rows) {
    for (const key of ['startId', 'proofId']) {
      const value = row?.[key]
      if (typeof value !== 'string' || !value) continue
      checked++
      if (!starts.has(value)) problems.push((row.id ?? '?') + ' 的 ' + key + '「' + value + '」在 records/starts/ 里没有对应文件')
    }
  }
  console.log('① branch-proofs.json：' + rows.length + ' 条支线，核了 ' + checked + ' 个 startId/proofId')
}

// ② 每条支线登记的 blockId 要在大纲里登记过
const outlineBlocks = new Set()
let outlineFiles = 0
for (const name of readdirSync(join(root, 'records/outlines')).filter(n => n.endsWith('.json'))) {
  try {
    const json = JSON.parse(readFileSync(join(root, 'records/outlines', name), 'utf8'))
    outlineFiles++
    for (const block of json.blocks ?? []) outlineBlocks.add(block.id)
  } catch (e) { problems.push('records/outlines/' + name + ' 读不出来：' + e.message) }
}
console.log('② 大纲：' + outlineFiles + ' 份，登记了 ' + outlineBlocks.size + ' 个块')
if (index) {
  const rows = Array.isArray(index) ? index : Object.entries(index).map(([id, v]) => ({ id, ...v }))
  for (const row of rows) {
    const block = row?.blockId
    if (typeof block === 'string' && block && !outlineBlocks.has(block)) {
      problems.push((row.id ?? '?') + ' 的 blockId「' + block + '」没有任何大纲登记')
    }
  }
}

// ③ 每个起点文件都要有 why / actions
let noWhy = 0
for (const id of starts) {
  const start = read('records/starts/' + id + '.json')
  if (!start) continue
  if (!Array.isArray(start.actions) || !start.actions.length) problems.push(id + ' 没有 actions')
  if (typeof start.why !== 'string' || !start.why.trim()) { noWhy++; problems.push(id + ' 没有 why（a9-211 要求写清入口型/证明型）') }
}
console.log('③ 起点文件：' + starts.size + ' 个里 ' + noWhy + ' 个没有 why')

// 收尾自证：读的这几份地图，在核对期间有没有被别人改过
for (const rel of watched) {
  const after = snapshot(rel)
  const before = beforeMaps[rel]
  if (!before || !after) continue
  if (before.digest !== after.digest) {
    problems.push(rel + ' 在核对期间被改过（内容指纹 ' + before.digest + ' → ' + after.digest + '，条目 ' + before.rows + ' → ' + after.rows + '）——这份结果是两个时刻拼起来的，请重跑')
  }
}

if (problems.length) {
  for (const p of problems) console.log('问题：' + p)
  console.log('地图核对未通过：' + problems.length + ' 条对不上')
  process.exitCode = 1
} else {
  console.log('地图核对通过：索引、起点、大纲三边都对得上（这是只读核对，不证明内容正确）')
}