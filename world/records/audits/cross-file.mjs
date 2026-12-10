/*
 * 扫「一个键有没有跨出自己那片」：谁写的键，有没有被**别的分件**（或引擎的函数条件）读到。
 *
 * 为什么值得看：一条键写完只有自己那屏读，玩家离开这一片以后，这件事就不再有任何痕迹——
 * 世界看起来是「一片一片互不相干」。同类检查（dead-option / idle-events）看的是单个动作和单个人，
 * 这一支看的是**片与片之间**。
 *
 * 口径（三条，都要守住）：
 *   1) 只在键名恰好是 fact / knows 时取值（结构遍历），不要用子串匹配——
 *      选项 id 常常和键同名（a4 实测：ask_qian_north_after 含 qian_north_after）；
 *   2) 同一份分件里自己读自己**不算**回响，必须跨到别处分件或引擎的函数条件；
 *   3) 0% 不等于错。独立支线本来就允许自给自足，「独立」和「没人接着写」要人来分辨，
 *      脚本只给数字，不下结论。
 *
 * 用法：
 *   node records/audits/cross-file.mjs            按分件列出跨出去的比例（升序）
 *   node records/audits/cross-file.mjs --keys     逐个列出没有跨出去读的键
 *   node records/audits/cross-file.mjs --json     结构化
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const wantJson = args.includes('--json')
const wantKeys = args.includes('--keys')
const root = process.cwd()
const partsDir = join(root, 'content/parts')

const parts = readdirSync(partsDir).filter(f => f.endsWith('.json')).map(f => ({
  short: f.replace('.json', ''),
  owner: f.split('-')[0].replace('.json', ''),
  json: JSON.parse(readFileSync(join(partsDir, f), 'utf8')),
}))
parts.push({ short: 'world', owner: 'maintainer', json: JSON.parse(readFileSync(join(root, 'content/world.json'), 'utf8')) })

const writers = new Map()
const readers = new Map()
const addTo = (map, key, file) => { if (!map.has(key)) map.set(key, new Set()); map.get(key).add(file) }
const keyOf = (ns, value) => ns + ':' + String(value).replace(/^not /, '').trim()

function scanEffects(node, file) {
  if (Array.isArray(node)) { node.forEach(x => scanEffects(x, file)); return }
  if (!node || typeof node !== 'object') return
  for (const [k, v] of Object.entries(node)) {
    if (k === 'now' && typeof v === 'string') addTo(writers, keyOf('fact', v), file)
    if (k === 'learn' && typeof v === 'string') addTo(writers, keyOf(node.kind === 'name' ? 'name' : 'thing', v), file)
    scanEffects(v, file)
  }
}
function scanConditions(node, file) {
  if (Array.isArray(node)) { node.forEach(x => scanConditions(x, file)); return }
  if (!node || typeof node !== 'object') return
  for (const [k, v] of Object.entries(node)) {
    if (k === 'fact' && typeof v === 'string') addTo(readers, keyOf('fact', v), file)
    if (k === 'knows' && typeof v === 'string') addTo(readers, keyOf(node.kind === 'name' ? 'name' : 'thing', v), file)
    scanConditions(v, file)
  }
}
for (const part of parts) { scanEffects(part.json, part.short); scanConditions(part.json, part.short) }

// 引擎的函数条件也声明它读哪些键（manifest.readers），那些读者记作 engine
try {
  const { loadWorld } = await import('../../engine/data.mjs')
  for (const reader of loadWorld().manifest.readers) {
    for (const key of (reader.reads ?? [])) {
      if (key.startsWith('fact:') || key.startsWith('thing:') || key.startsWith('name:')) addTo(readers, key, 'engine:' + reader.id)
    }
  }
} catch { /* 引擎不可用时只按内容判 */ }

const rows = []
for (const [key, files] of writers) {
  const readersOf = readers.get(key)
  if (!readersOf) continue
  const cross = [...readersOf].filter(file => !files.has(file))
  rows.push({ key, writers: [...files], cross })
}

const byPart = new Map()
for (const row of rows) for (const writer of row.writers) {
  if (!byPart.has(writer)) byPart.set(writer, { keys: 0, cross: 0, list: [] })
  const entry = byPart.get(writer)
  entry.keys++
  if (row.cross.length) entry.cross++
  else entry.list.push(row.key)
}

if (wantJson) {
  console.log(JSON.stringify([...byPart].map(([file, entry]) => ({ file, ...entry })), null, 1))
  process.exit(0)
}

const sorted = [...byPart].sort((a, b) => (a[1].cross / a[1].keys) - (b[1].cross / b[1].keys) || a[0].localeCompare(b[0]))
const silent = sorted.filter(([, entry]) => entry.cross === 0)
console.log('有读者的键 ' + rows.length + ' 个，其中被别的分件或引擎读到的 ' + rows.filter(r => r.cross.length).length + ' 个')
console.log('')
console.log('没有任何键跨出去的分件：' + silent.length + ' 个')
for (const [file, entry] of silent) console.log('  ' + file.padEnd(18) + entry.keys + ' 个键' + (wantKeys ? '：' + entry.list.join(', ') : ''))
console.log('')
console.log('比例最低的 15 个分件：')
for (const [file, entry] of sorted.slice(0, 15)) {
  console.log('  ' + file.padEnd(18) + String(entry.cross).padStart(3) + '/' + String(entry.keys).padStart(3) + '  ' + Math.round(100 * entry.cross / entry.keys) + '%')
}
console.log('')
console.log('提醒：0% 不等于错。独立支线本来就允许自给自足——要分的是「设计上独立」和「没人接着写」。')
