/*
 * 扫「空动作」：玩家点了、走了一拍、世界什么都没变的选项。
 *
 * 判据（比「只写不读的记号」更严，只抓玩家真点了那一下）：
 *   一个选项的后果里**只有** {"now": 键}，而且这些键全库没有任何条件读它
 *   —— 既不给东西、不移动人、不推进阶段/结局、不记行为。
 * 这种选项点了等于白点，玩家会觉得「按了没反应」。
 *
 * 读键必须按 JSON 结构取（只在键名恰好是 fact / knows 时取值），**不要用子串匹配**：
 * a4 实测过，"qian_north_after" 这样的选项 id 里就含键名，按子串判会把没人读的键判成有人读，静默漏掉。
 *
 * 与 records/checks.md 第 13 项「内容读写」的区别：那一项按记号算，
 * 会把「写了一个没人读的键、但同时给了东西或移动了人」的选项也算进去，
 * 那些不算空动作（它们确实改变了世界）。这里只看玩家动作本身。
 *
 * 用法：
 *   node records/audits/dead-option.mjs            按作者分组打印
 *   node records/audits/dead-option.mjs --json     结构化结果
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const wantJson = args.includes('--json')
const root = process.cwd()
const partsDir = join(root, 'content/parts')

const parts = readdirSync(partsDir).filter(f => f.endsWith('.json')).map(f => ({
  file: 'content/parts/' + f,
  owner: f.split('-')[0].replace('.json', ''),
  json: JSON.parse(readFileSync(join(partsDir, f), 'utf8')),
}))
parts.push({ file: 'content/world.json', owner: 'maintainer', json: JSON.parse(readFileSync(join(root, 'content/world.json'), 'utf8')) })

const readKey = (ns, value) => ns + ':' + String(value).replace(/^not /, '').trim()
const reads = new Set()

function scanReads(node) {
  if (Array.isArray(node)) { node.forEach(scanReads); return }
  if (!node || typeof node !== 'object') return
  for (const [k, v] of Object.entries(node)) {
    if (k === 'fact' && typeof v === 'string') reads.add(readKey('fact', v))
    if (k === 'knows' && typeof v === 'string') reads.add(readKey(node.kind === 'name' ? 'name' : 'thing', v))
    scanReads(v)
  }
}
for (const p of parts) scanReads(p.json)
// 函数条件声明的读键也算读
try {
  const { loadWorld } = await import('../../engine/data.mjs')
  for (const reader of loadWorld().manifest.readers) for (const key of (reader.reads ?? [])) {
    const i = key.indexOf(':')
    if (i > 0) reads.add(key)
  }
} catch { /* 引擎不可用时只按内容判 */ }

const writesOf = option => [
  ...(option.changes ?? []),
  ...Object.values(option.outcomes ?? {}).flatMap(row => row.changes ?? []),
]

const rows = []
function walkMenus(node, owner, file) {
  if (Array.isArray(node)) { node.forEach(x => walkMenus(x, owner, file)); return }
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node.options)) {
    for (const option of node.options) {
      const changes = writesOf(option)
      if (!changes.length) continue                        // 什么都没写，别的地方会报
      if (changes.some(c => typeof c.now !== 'string')) continue   // 还给东西/移动/阶段/结局：不是空动作
      const facts = changes.map(c => c.now)
      if (facts.some(f => reads.has(readKey('fact', f)))) continue // 有键是真被读的：有后果
      rows.push({ menu: node.id, option: option.id, label: option.label, owner, file, writes: facts })
    }
  }
  for (const v of Object.values(node)) walkMenus(v, owner, file)
}
for (const p of parts) walkMenus(p.json, p.owner, p.file)

if (wantJson) {
  console.log(JSON.stringify({ scanned: parts.length, dead: rows }, null, 2))
} else {
  // a9 的规矩：机器能判的写「问题」并 exit 非零；要人判的写「候选」并 exit 0。
  // 「空动作」是机器能判的（后果里只有 now、且这些键全库无人读），所以这里是「问题」。
  console.log('扫了 ' + parts.length + ' 个内容文件（问题：空动作）')
  console.log('问题 ' + rows.length + ' 个' + (rows.length ? '：' : '。'))
  const byOwner = new Map()
  for (const row of rows) { if (!byOwner.has(row.owner)) byOwner.set(row.owner, []); byOwner.get(row.owner).push(row) }
  for (const [owner, list] of byOwner) {
    console.log('')
    console.log('【' + owner + '】' + list.length + ' 个')
    for (const row of list) console.log('  ' + row.menu + ' · ' + row.option + '（' + row.label + '）只写 ' + row.writes.join(',') + '，全库没有条件读它')
  }
  if (rows.length) {
    console.log('')
    console.log('修法：给它一个能承重的后果（后面某处读这个键，最好玩家看得见差别），或把这一项并进旁边那项。')
    process.exitCode = 1
  }
}