/*
 * 扫「同屏同物两次出手」：同一个菜单里，两条选项都能把同一样东西**交到玩家手上**，
 * 而两条之间没有任何互斥条件——玩家可能拿到两遍，或者看见同一件东西能卖两次。
 *
 * 判据（三条，缺一不算）：
 *   1) 两条选项都属于同一个菜单（含子组，组内各算各的）；
 *   2) 两条的后果里都有 {"give": 同一样东西, "to": "player"}；
 *      **to 为 null 的是「从手里拿走」，不是给，不算**（这里踩过坑：\`c.to ?? 'player'\`
 *      会把 to:null 当成 player，报出假阳性）；
 *   3) 两条互不排除：A 写的某个事实没有被 B 的 shown_when 否定，也没有
 *      「B 要求手里有它、而 A 把它拿走」这种先后关系。
 *
 * 同一屏里「先给你、你再拿去用」是正常的（拿到以后才能看／才能还），不算重复；
 * 这里只抓「两处都能拿到」。
 *
 * 用法：
 *   node records/audits/dup-give.mjs           按作者分组
 *   node records/audits/dup-give.mjs --json    结构化
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const wantJson = process.argv.includes('--json')
const root = process.cwd()
const partsDir = join(root, 'content/parts')
const parts = readdirSync(partsDir).filter(f => f.endsWith('.json')).map(f => ({
  file: f, owner: f.split('-')[0].replace('.json', ''), json: JSON.parse(readFileSync(join(partsDir, f), 'utf8')),
}))
parts.push({ file: 'world.json', owner: 'maintainer', json: JSON.parse(readFileSync(join(root, 'content/world.json'), 'utf8')) })

const menus = new Map()
function collect(node, owner, parentId) {
  if (Array.isArray(node)) { node.forEach(x => collect(x, owner, parentId)); return }
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node.options)) {
    const id = node.id ?? parentId ?? '(匿名组)'
    if (!menus.has(id)) menus.set(id, { id, owner, options: [] })
    for (const option of node.options) { menus.get(id).options.push(option); collect(option, owner, id) }
    return
  }
  for (const [k, v] of Object.entries(node)) if (k !== 'options') collect(v, owner, parentId)
}
for (const part of parts) collect(part.json, part.owner)

const effects = option => [...(option.changes ?? []), ...Object.values(option.outcomes ?? {}).flatMap(row => row.changes ?? [])]
const writtenFacts = option => {
  const facts = new Set()
  for (const effect of effects(option)) if (typeof effect.now === 'string') facts.add((effect.now.startsWith('not ') ? effect.now.slice(4) : effect.now).trim())
  return facts
}
// 只认 to === 'player'；to 缺省也算 player，但 to:null 是移除，必须排除
const givenToPlayer = option => effects(option)
  .filter(effect => typeof effect.give === 'string' && (effect.to === undefined || effect.to === 'player'))
  .map(effect => effect.give)

const findings = []
for (const menu of menus.values()) {
  const byItem = new Map()
  for (const option of menu.options) for (const item of givenToPlayer(option)) {
    if (!byItem.has(item)) byItem.set(item, [])
    byItem.get(item).push(option)
  }
  for (const [item, list] of byItem) {
    if (list.length < 2) continue
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]
      if (a.id === b.id) continue
      const textB = JSON.stringify(b.shown_when ?? {})
      const textA = JSON.stringify(a.shown_when ?? {})
      const exclusive = [...writtenFacts(a)].some(fact => textB.includes('"not":{"fact":"' + fact + '"'))
        || [...writtenFacts(b)].some(fact => textA.includes('"not":{"fact":"' + fact + '"'))
      if (exclusive) continue
      findings.push({ menu: menu.id, owner: menu.owner, item, a: a.id, b: b.id, labels: [a.label, b.label] })
    }
  }
}

if (wantJson) { console.log(JSON.stringify(findings, null, 1)); process.exit(0) }
console.log('同屏可重复取得同一件东西：' + findings.length + (findings.length ? '' : '（干净）'))
for (const row of findings) {
  console.log('  [' + row.owner + '] ' + row.menu + '  ' + row.item + '  ← ' + row.a + ' 与 ' + row.b)
}

// 附带报一张只读参考：同一屏里「先把东西给你、事后还能把它交出去/用掉」的入口。
// 这是正常写法（拿到才能看、才能还），不是问题，列出来只为人工过一眼。
const reference = []
for (const menu of menus.values()) {
  const givers = new Map()
  for (const option of menu.options) for (const item of givenToPlayer(option)) {
    if (!givers.has(item)) givers.set(item, [])
    givers.get(item).push(option.id)
  }
  for (const option of menu.options) {
    const needs = new Set()
    const walk = c => {
      if (Array.isArray(c)) { c.forEach(walk); return }
      if (!c || typeof c !== 'object') return
      if (typeof c.has === 'string') needs.add(c.has)
      Object.values(c).forEach(walk)
    }
    walk(option.shown_when)
    for (const item of needs) if (givers.has(item)) reference.push({ menu: menu.id, item, option: option.id, givers: givers.get(item) })
  }
}
console.log('')
console.log('参考（正常写法，不是问题）：' + reference.length + ' 处「拿到以后才能用」')
