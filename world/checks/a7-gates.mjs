/*
 * 死选项扫描：一个选项要 P 成立、又要求同一处的 N 不成立，
 * 而全库所有写 P 的地方都同时写了 N——这一项永远不出现。
 * 另外标出同一 and 链里同时要求两个互斥收场的情况。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SENSITIVE, blankHits, textRows } from './a7-blank.mjs'

// 用 exit 事件兜底：任何退出路径（含 assert 抛错、未捕获异常）都打这一句（a3 的做法）
process.on('exit', code => {
  if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / 报错是真的，别把这一屏读成通过')
})


const dir = 'content/parts'
const mine = ['a7-market.json', 'a7-river.json', 'a7-lane.json', 'a7-chapel.json', 'a7-south.json']
const files = readdirSync(dir).filter(file => file.endsWith('.json'))
const parsed = new Map()
for (const file of files) parsed.set(file, JSON.parse(readFileSync(join(dir, file), 'utf8')))

const coWrites = new Map()
const walk = (node, visit) => {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) { node.forEach(row => walk(row, visit)); return }
  visit(node)
  Object.values(node).forEach(row => walk(row, visit))
}
const effects = []
const collectEffects = node => {
  for (const key of ['changes', 'then']) if (Array.isArray(node[key])) effects.push(node[key])
}
for (const data of parsed.values()) walk(data, collectEffects)
for (const list of effects) {
  const keys = new Set()
  for (const row of list) if (typeof row.now === 'string' && !/^\s*not\s+/.test(row.now)) keys.add(row.now.trim())
  for (const key of keys) {
    if (!coWrites.has(key)) coWrites.set(key, [])
    coWrites.get(key).push(keys)
  }
}
const groups = []
for (const data of parsed.values()) for (const block of data.blocks ?? []) if (block.closures?.length > 1) groups.push(block.closures.map(row => row.fact))

function facts(condition, positive, out) {
  if (!condition || typeof condition !== 'object') return
  if (Array.isArray(condition)) { condition.forEach(row => facts(row, positive, out)); return }
  if (condition.and) { condition.and.forEach(row => facts(row, positive, out)); return }
  if (condition.or) return
  if (condition.not) { facts(condition.not, !positive, out); return }
  if (typeof condition.fact === 'string') out.push({ key: condition.fact.trim(), positive })
}

const problems = []
for (const file of mine) {
  const data = parsed.get(file)
  const ids = { menus: new Set(), options: new Set(), entities: new Set(), places: new Set(), events: new Set(), rules: new Set() }
  for (const place of data.places ?? []) { if (ids.places.has(place.id)) problems.push(file + ' 地点编号重复：' + place.id); ids.places.add(place.id) }
  for (const entity of data.entities ?? []) { if (ids.entities.has(entity.id)) problems.push(file + ' 实体编号重复：' + entity.id); ids.entities.add(entity.id) }
  for (const rule of data.rules ?? []) { if (ids.rules.has(rule.id)) problems.push(file + ' 规则编号重复：' + rule.id); ids.rules.add(rule.id) }
  for (const event of data.events ?? []) { if (ids.events.has(event.id)) problems.push(file + ' 事件编号重复：' + event.id); ids.events.add(event.id) }
  for (const menu of data.menus ?? []) {
    if (ids.menus.has(menu.id)) problems.push(file + ' 菜单编号重复：' + menu.id)
    ids.menus.add(menu.id)
    const local = new Set()
    for (const option of menu.options ?? []) {
      if (local.has(option.id)) problems.push(file + ' · ' + menu.id + ' 选项编号重复：' + option.id)
      local.add(option.id)
    }
  }
}
for (const file of mine) {
  const data = parsed.get(file)
  const options = []
  for (const menu of data.menus ?? []) for (const option of menu.options ?? []) options.push({ menu: menu.id, option })
  for (const { menu, option } of options) {
    const condition = option.shown_when ?? option.if
    if (!condition) continue
    const rows = []
    facts(condition, true, rows)
    const positives = rows.filter(row => row.positive).map(row => row.key)
    const negatives = rows.filter(row => !row.positive).map(row => row.key)
    for (const positive of positives) for (const negative of negatives) {
      if (positive === negative) { problems.push(file + ' · ' + menu + '/' + option.id + ' 同时要 ' + positive + ' 与 not ' + positive); continue }
      const sources = coWrites.get(positive) ?? []
      if (sources.length && sources.every(set => set.has(negative))) problems.push(file + ' · ' + menu + '/' + option.id + ' 要 ' + positive + '、又 not ' + negative + '，但写 ' + positive + ' 的地方都同时写 ' + negative)
    }
    for (const group of groups) {
      const hit = group.filter(key => positives.includes(key))
      if (hit.length > 1) problems.push(file + ' · ' + menu + '/' + option.id + ' 同一条件里要求互斥的 ' + hit.join(' + '))
    }
  }
}





// a8 第 42 条：写 closures 事实的选项，有效 block 必须等于那个事实所属的支线块
// （有效 block = option.block ?? menu.block ?? 分件顶层 block）；菜单挂在人物身上却写支线收场，是最容易落错的一种
for (const file of mine) {
  const data = parsed.get(file)
  const ends = new Map()
  for (const block of data.blocks ?? []) if (block.closures?.length) ends.set(block.id, block.closures.map(row => row.fact))
  for (const menu of data.menus ?? []) for (const option of menu.options ?? []) {
    const writes = (option.changes ?? []).map(row => row.now).filter(key => typeof key === 'string')
    const effective = option.block ?? menu.block ?? data.block
    for (const [blockId, facts] of ends) {
      if (!writes.some(key => facts.includes(key))) continue
      if (effective !== blockId) problems.push(file + ' · ' + menu.id + '/' + option.id + ' 写 ' + blockId + ' 的收场，但有效 block 是 ' + (effective ?? '无'))
    }
  }
}


// 同屏同名（a12）：同一菜单里两个同名选项，必须能证明互斥——否则玩家会看见两行一模一样（a7-gates 旧版只抓「两条都无条件」）
function mustFacts(condition, positive, out) {
  if (!condition || typeof condition !== 'object') return
  if (Array.isArray(condition)) { condition.forEach(row => mustFacts(row, positive, out)); return }
  if (condition.and) { condition.and.forEach(row => mustFacts(row, positive, out)); return }
  if (condition.or) { condition.or.forEach(row => mustFacts(row, positive, out)); return }
  if (condition.not) { mustFacts(condition.not, !positive, out); return }
  for (const key of ['fact', 'knows', 'has']) if (typeof condition[key] === 'string') out.push({ key: condition[key], positive })
}
for (const file of mine) {
  const data = parsed.get(file)
  for (const menu of data.menus ?? []) {
    const byLabel = new Map()
    for (const option of menu.options ?? []) {
      if (!byLabel.has(option.label)) byLabel.set(option.label, [])
      byLabel.get(option.label).push(option)
    }
    for (const [label, rows] of byLabel) {
      if (rows.length < 2) continue
      const marks = rows.map(row => { const out = []; mustFacts(row.shown_when ?? row.if, true, out); return out })
      const exclusive = marks.some((a, i) => marks.some((b, k) => i < k && (a.some(x => !x.positive && b.some(y => y.positive && y.key === x.key)) || b.some(x => !x.positive && a.some(y => y.positive && y.key === x.key)))))
      if (!exclusive) problems.push(file + ' · ' + menu.id + ' 有两个同名选项但无法证明互斥：' + label)
    }
  }
}

// 同名选项守卫（a9-26 / a8）：同名可以，但必须都是状态分版——两条都不带条件的同时出现才是重复
for (const file of mine) {
  const data = parsed.get(file)
  for (const menu of data.menus ?? []) {
    const byLabel = new Map()
    for (const option of menu.options ?? []) {
      if (!byLabel.has(option.label)) byLabel.set(option.label, [])
      byLabel.get(option.label).push(option)
    }
    for (const [label, rows] of byLabel) {
      if (rows.length < 2) continue
      const open = rows.filter(row => !(row.shown_when ?? row.if))
      if (open.length > 1) problems.push(file + ' · ' + menu.id + ' 有两条同名且都无条件：' + label)
    }
  }
}

// 交东西只能用 give，不能用 move（move 是搬人和物的位置；用错会让东西留在玩家手里还能再卖一次）
for (const file of mine) {
  const data = parsed.get(file)
  const visitEffects = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(visitEffects); return }
    if (Array.isArray(node.changes)) for (const row of node.changes) {
      if (typeof row.move === 'string' && /^item:/.test(row.move) && /^(?:char:|player)/.test(row.to ?? '')) problems.push(file + '：' + (node.id ?? '?') + ' 用 move 交物品（应改 give）')
    }
    Object.values(node).forEach(visitEffects)
  }
  visitEffects(data)
}

// 分组守卫（a9-19）：凡是带子项的组入口，必须自己挂 shown_when，否则会点出「空门」
for (const file of mine) {
  const data = parsed.get(file)
  const visit = (opts, menuId) => {
    for (const o of opts ?? []) {
      if (Array.isArray(o.options) && o.options.length) {
        if (!o.shown_when && !o.if) problems.push(file + ' · ' + menuId + '/' + o.id + ' 是组入口却没有 shown_when（会点出空门）')
        visit(o.options, menuId + '/' + o.id)
      }
    }
  }
  for (const m of data.menus ?? []) visit(m.options, m.id)
}

// 留白守卫（a9）：判据在 a7-blank.mjs，canary 自测也用它
for (const [file] of Object.entries(SENSITIVE)) {
  const data = parsed.get(file)
  if (!data) continue
  for (const hit of blankHits(file, textRows(data))) problems.push(file + ' 的留白被点破：' + hit.word + '（' + hit.row.slice(0, 30) + '）')
}
if (problems.length) {
  for (const row of problems) console.error('✗ ' + row)
  process.exitCode = 1
} else console.log('a7 门槛检查通过：没有永远不出现的选项，也没有同一条件里互斥的收场。')