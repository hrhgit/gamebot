/*
 * 扫「空门」：登记起点第一层里，点进去只剩「取消」的入口。
 *
 * 由来：a9-19 / a9-20。分组子菜单的组入口如果没跟着内容挂条件，
 * 里面那些「读完即收」的看项全被读出以后，玩家点进去就只剩取消，
 * 会以为那一屏漏写了。
 *
 * 三条规矩（照做，别改）：
 * 1) **一次一个干净局面、只点那一下**。不许在一个局面里顺着点每个选项——
 *    每点一次就把邻居里「读完即收」的那些读掉了，后面的入口自然空，
 *    报出来的空门全是扫法自己造出来的。
 * 2) 组入口的条件要写成「原门槛 AND 叶子条件的 or」。别用手写的 or 覆盖原门槛：
 *    a1 的 pay_sleep 就因为被覆盖成只剩叶子或、变成恒真，差点让「不月升也能押睡」。
 *    records/audits/gate-groups.mjs 已由 maintainer 修成会合取，别再手搓。
 * 3) 结果按片分组报给作者，**不要顺手改别人的文件**。
 *
 * 用法：
 *   node records/audits/empty-door.mjs            扫全部 records/starts
 *   node records/audits/empty-door.mjs --json     给脚本用的结构化结果
 *   node records/audits/empty-door.mjs --only lake 只扫文件名含 lake 的起点
 *
 * 输出按「来源文件」分组，方便直接抄给对应作者。
 */
import { openGame, openRegistered, choose } from '../../checks/kit/index.mjs'
import { readdirSync, readFileSync } from 'node:fs'

const args = process.argv.slice(2)
const wantJson = args.includes('--json')
const onlyIndex = args.indexOf('--only')
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : undefined

const world = process.cwd()
const api = await openGame(world)
const pick = (position, id) => position.menu.choices.find(row => row.id === id)
const toWalk = async position => {
  while (position.menu.mode !== 'walk' && pick(position, 'back')) position = await choose(api, position, pick(position, 'back'))
  return position
}

const starts = readdirSync('records/starts')
  .filter(name => name.endsWith('.json'))
  .map(name => name.slice(0, -5))
  .filter(id => !only || id.includes(only))
  .sort()

// 起点 → 它碰到的内容文件；用来把结果按片分组报给作者
const ownerOf = id => {
  try {
    const start = JSON.parse(readFileSync('records/starts/' + id + '.json', 'utf8'))
    return start.author ?? '未知'
  } catch { return '未知' }
}

const holes = []
let scanned = 0, entries = 0, skipped = 0
for (const id of starts) {
  let base
  try { base = await toWalk((await openRegistered(api, id)).position) } catch { skipped++; continue }
  scanned++
  for (const option of base.menu.choices) {
    if (option.kind === 'cancel') continue
    entries++
    // 规矩 1：每个入口各开一局，只点那一下
    let next
    try {
      const fresh = await toWalk((await openRegistered(api, id)).position)
      const target = fresh.menu.choices.find(row => row.id === option.id)
      if (!target) continue
      next = await choose(api, fresh, target)
    } catch { continue }
    if (next.menu.mode === 'menu' && next.menu.choices.every(row => row.kind === 'cancel')) {
      holes.push({ start: id, author: ownerOf(id), choice: option.id, label: option.label })
    }
  }
}

if (wantJson) {
  console.log(JSON.stringify({ scanned, entries, skipped, holes }, null, 2))
} else {
  console.log('扫了 ' + scanned + ' 条登记起点、' + entries + ' 个第一层入口' + (skipped ? '（' + skipped + ' 条起点打不开，跳过）' : ''))
  if (!holes.length) console.log('没有空门。')
  else {
    const byAuthor = new Map()
    for (const hole of holes) {
      if (!byAuthor.has(hole.author)) byAuthor.set(hole.author, [])
      byAuthor.get(hole.author).push(hole)
    }
    console.log('空门 ' + holes.length + ' 处，按作者分组：')
    for (const [author, list] of byAuthor) {
      console.log('')
      console.log('【' + author + '】' + list.length + ' 处')
      for (const hole of list) console.log('  ' + hole.start + ' · ' + hole.choice + '（' + hole.label + '）点进去只有取消')
    }
    console.log('')
    console.log('照规矩 3：按上面分组告诉作者，别顺手改别人的文件。')
  }
}
