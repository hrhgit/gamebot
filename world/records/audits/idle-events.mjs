/*
 * 扫「没有以这个人为 character 的定时事件的人」。
 *
 * 口径（维护者 2026-11-28 收窄）：这张表只说一件事——**世界里没有一条定时事件把这个人当行动者**。
 * 它不查、也不该被读成「这个人不会动」：本实现里 player 的事件、别的角色的事件、tick 规则、
 * 以及别处事件写入后打开的出现条件，都可能改这个人的处境或让他换一种说法露面
 * （金鹿那三人就由 regent_sealed / granary_exposed 驱动出不同版本）。
 * 所以要读的是「空的整片」：一整片地方一个人都没有自己的时钟，这片地方就只可能等玩家来推。
 *
 * **已知盲区（a11 报的，2026-11-30）**：`character` 字段记的是「谁的行动」，不是「谁被写动了」。
 * 实例：金鹿那位「最里面那张桌子」的人（char:corner_table），他的定时事件是 `character: player`
 * + `text_at: loc:golden_deer`，旁白里写的是**他**起身走到门口又回来（golden_deer_man_at_door @26/13）——
 * 他确实会自己动，但按 character 聚合列不出他。
 * **判据：人有没有自己动，看旁白里动的是谁，不看 `character` 字段。**
 *
 * 为什么按人物聚合而不是按分件：同一个人可能写在两三份分件里（菜单、规则、事件各一处），
 * 按文件数会漏；反过来一个分件里没有事件，不代表这片地方没人会动——那个人可能住在别处的分件里。
 *
 * 用法：
 *   node records/audits/idle-events.mjs            按片区列出没有自己事件的人
 *   node records/audits/idle-events.mjs --strict   只看「有事件、但事件写的东西没有任何条件读」的人
 *   node records/audits/idle-events.mjs --json     结构化结果（**全体都返回**，带 deadEvents 字段；
 *                                                  --json 优先，单独 --strict 才做筛选）
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const strict = args.includes('--strict')
const wantJson = args.includes('--json')
const root = process.cwd()
const partsDir = join(root, 'content/parts')

const parts = readdirSync(partsDir).filter(f => f.endsWith('.json')).map(f => ({
  file: 'content/parts/' + f,
  owner: f.split('-')[0].replace('.json', ''),
  json: JSON.parse(readFileSync(join(partsDir, f), 'utf8')),
}))
parts.push({ file: 'content/world.json', owner: 'maintainer', json: JSON.parse(readFileSync(join(root, 'content/world.json'), 'utf8')) })

// 地点 → 区，用来把人按片分组
const areaOf = new Map()
for (const part of parts) for (const place of (part.json.places ?? [])) areaOf.set(place.id, place.area ?? '(无区)')

const people = new Map()          // char -> { at, files:Set, events:[], rules:0 }
const events = new Map()          // eventId -> { char, writes:[], hasText }
const ensure = id => { if (!people.has(id)) people.set(id, { at: undefined, files: new Set(), events: [], rules: 0 }); return people.get(id) }

function walk(node, part, kind) {
  if (Array.isArray(node)) { node.forEach(x => walk(x, part, kind)); return }
  if (!node || typeof node !== 'object') return
  if (kind === 'entities' && typeof node.id === 'string' && node.id.startsWith('char:')) {
    const row = ensure(node.id)
    row.at = node.at ?? row.at
    row.files.add(part.file)
  }
  if (kind === 'events' && typeof node.character === 'string' && node.character.startsWith('char:')) {
    const row = ensure(node.character)
    row.files.add(part.file)
    row.events.push(node.id ?? '(无编号事件)')
    const writes = []
    const acts = []
    const collect = n => {
      if (Array.isArray(n)) { n.forEach(collect); return }
      if (!n || typeof n !== 'object') return
      for (const [k, v] of Object.entries(n)) {
        if (k === 'now' && typeof v === 'string') writes.push('fact:' + (v.startsWith('not ') ? v.slice(4) : v).trim())
        if (k === 'learn' && typeof v === 'string') writes.push((n.kind === 'name' ? 'name:' : 'thing:') + v.trim())
        // 真动作：改位置、改持有、推进阶段或结局——这些都有别的东西在读
        if (['move', 'give', 'stage', 'ending'].includes(k)) acts.push(k)
        collect(v)
      }
    }
    collect(node.then)
    events.set(node.id ?? '(无编号事件)' + row.events.length, {
      char: node.character, writes: [...new Set(writes)], acts: [...new Set(acts)],
      hasText: Boolean(node.text), at: node.at, every: node.every,
    })
  }
  if (kind === 'rules' && typeof node.who === 'string' && node.who.startsWith('char:')) ensure(node.who).rules++
  for (const [k, v] of Object.entries(node)) walk(v, part, ['entities', 'characters', 'events', 'rules'].includes(k) ? k : kind)
}
for (const part of parts) walk(part.json, part, null)

// 世界的读
const reads = new Set()
const addReads = node => {
  if (Array.isArray(node)) { node.forEach(addReads); return }
  if (!node || typeof node !== 'object') return
  for (const [k, v] of Object.entries(node)) {
    if (k === 'fact' && typeof v === 'string') reads.add('fact:' + v.replace(/^not /, '').trim())
    if (k === 'knows' && typeof v === 'string') reads.add((node.kind === 'name' ? 'name:' : 'thing:') + v.trim())
    addReads(v)
  }
}
for (const part of parts) addReads(part.json)
try {
  const { loadWorld } = await import('../../engine/data.mjs')
  for (const reader of loadWorld().manifest.readers) for (const key of (reader.reads ?? [])) if (key.includes(':')) reads.add(key)
} catch { /* 引擎不可用就只按内容判 */ }

const rows = [...people].map(([id, row]) => {
  // 只写旁白、或主要动作是 move / give / 阶段的事件不算「死」：
  // 它们改的是位置、持有或阶段，而那些都有别的东西在读。
  const dead = row.events.filter(eventId => {
    const event = events.get(eventId)
    if (!event || !event.writes.length) return false
    if (event.acts.length) return false      // 已经挪了人、给了东西或推进了阶段：写的键只是记账
    return event.writes.every(key => !reads.has(key))
  })
  return {
    id, at: row.at, area: areaOf.get(row.at) ?? '(无区)', files: [...row.files].map(f => f.replace('content/parts/', '').replace('.json', '')),
    owner: '', events: row.events, rules: row.rules, deadEvents: dead,
  }
})
// 负责人：取人物实体所在分件的 owner
const ownerOfFile = new Map(parts.map(p => [p.file.replace('content/parts/', '').replace('.json', ''), p.owner]))
for (const row of rows) row.owner = row.files.map(f => ownerOfFile.get(f) ?? f)[0]

rows.sort((a, b) => a.area.localeCompare(b.area) || a.id.localeCompare(b.id))
if (wantJson) { console.log(JSON.stringify(rows, null, 1)); process.exit(0) }

if (strict) {
  const bad = rows.filter(r => r.deadEvents.length)
  console.log('有定时事件、但事件写的东西没有任何条件读的人物：' + bad.length)
  for (const r of bad) console.log('  [' + r.owner + '] ' + r.id + ' @' + r.at + '  事件 ' + r.deadEvents.join(','))
  process.exit(0)
}

const byArea = new Map()
for (const row of rows) { if (!byArea.has(row.area)) byArea.set(row.area, []); byArea.get(row.area).push(row) }
console.log('人物 ' + rows.length + '：以自己为行动者的定时事件 ' + rows.filter(r => r.events.length).length + ' 人，一条都没有 ' + rows.filter(r => !r.events.length).length + ' 人')
console.log('（这张表只说「没有一条定时事件把这个人当行动者」；player 事件、别人的事件、tick 规则都可能有他的一版。没有事件不等于坏——站岗的守卫本来就该站着。要看的是一整片地方都空的那种。）')
for (const [area, list] of [...byArea].sort()) {
  const idle = list.filter(r => !r.events.length)
  if (!idle.length) continue
  console.log('')
  console.log('【' + area + '】' + idle.length + '/' + list.length + ' 人没有自己的定时事件')
  for (const row of idle) console.log('  [' + row.owner + '] ' + row.id.padEnd(22) + (row.rules ? '规则 ' + row.rules + ' 条' : '也没有规则'))
}