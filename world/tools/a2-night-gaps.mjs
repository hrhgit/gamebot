// 生成 `records/night-gaps.md`：哪些地方没有自己的夜景。
//
// 为什么要这个：引擎在没有夜景时只能给一句通用的「天黑着，看不清。近处的东西只剩个形状。」——
// 玩家夜里走到这些地方，看到的字一模一样。夜晚是半个行程，一地一句“看不清”会把城和野外抹平。
//
// 排序不是按地方顺序，是按**这一格夜里值不值得有话说**：
//   1. 有人在场的地方（夜里有人在，就该有灯有声音）
//   2. 有东西的地方（能看能拿的东西，夜里也得看得见）
//   3. 其它（路、桥、河滩——那些地方夜里本来就“什么都看不见”，通用那句反而对）
//
//   node tools/a2-night-gaps.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../', import.meta.url))

function loadWorld() {
  const world = { locations: {}, characters: {}, items: {} }
  for (const name of readdirSync(join(ROOT, 'data/world')).filter(file => file.endsWith('.json')).sort()) {
    const data = JSON.parse(readFileSync(join(ROOT, 'data/world', name), 'utf8'))
    for (const key of Object.keys(world)) Object.assign(world[key], data[key] ?? {})
  }
  return world
}

const world = loadWorld()
const hasNight = place => Boolean(place?.desc?.night ?? place?.night)

const people = Object.entries(world.characters).filter(([, person]) => !person.at)
  .reduce((map, [id, person]) => { (map[person.at ?? ''] ??= []).push(id); return map }, {})
const at = id => Object.values(world.characters).find(person => person.id === id)?.at

const rows = []
for (const [id, place] of Object.entries(world.locations)) {
  if (hasNight(place)) continue
  const peopleHere = Object.values(world.characters).filter(person => person.at === id).map(person => person.name)
  const itemsHere = Object.values(world.items).filter(item => item.at === id).map(item => item.name)
  rows.push({ id, name: place.name ?? id, peopleHere, itemsHere })
}

const score = row => (row.peopleHere.length ? 0 : row.itemsHere.length ? 1 : 2)
rows.sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))

const group = [
  ['有人的地方（夜里有人在，就该有灯、有声音）', rows.filter(row => row.peopleHere.length)],
  ['有东西的地方（夜里也得看得见能拿的东西）', rows.filter(row => !row.peopleHere.length && row.itemsHere.length)],
  ['路、桥、河滩——夜里本来就“什么都看不见”的', rows.filter(row => !row.peopleHere.length && !row.itemsHere.length)],
]

const lines = [
  '# 没有自己的夜景的地方',
  '',
  '> 这份表由 `node tools/a2-night-gaps.mjs` 生成，别手改。',
  '> 引擎在没有夜景时只能给一句通用的「天黑着，看不清。近处的东西只剩个形状。」——',
  '> 玩家夜里到这些地方，看见的是同一句。要补就补 `content/places.json` 的 `desc.night`。',
  '',
  `一共 ${Object.keys(world.locations).length} 个地方，${rows.length} 个没有夜景。`,
  '按“夜里值不值得有话说”排：先补有人、有东西的，剩下的路和桥可以就这样。',
  '',
]
for (const [title, list] of group) {
  if (!list.length) continue
  lines.push(`## ${title}（${list.length} 个）`, '')
  for (const row of list) {
    const what = [...row.peopleHere, ...row.itemsHere]
    lines.push(`- ${row.name}（\`${row.id}\`）${what.length ? `——这里有：${what.join('、')}` : ''}`)
  }
  lines.push('')
}

writeFileSync(join(ROOT, 'records/night-gaps.md'), lines.join('\n'), 'utf8')
console.log(`写了 records/night-gaps.md：${rows.length} 个地方没有夜景` +
  `（有人 ${group[0][1].length}、有东西 ${group[1][1].length}、其它 ${group[2][1].length}）`)
