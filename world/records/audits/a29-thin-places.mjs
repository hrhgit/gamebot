/*
 * 按「跨区 way 数 ÷ 交互项数」排全库地点，找出「人流大而内容薄」的交叉口。
 * 用途：补薄时先补玩家真会经过的地方，不补冷门角落。
 * 用法：node records/audits/a29-thin-places.mjs [--top N]
 * 只读：content/world.json + content/parts/*.json（不是只读 parts——少一处就会漏 rank）。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : process.cwd()
const topFlag = process.argv.indexOf('--top')
const top = topFlag > 0 ? Number(process.argv[topFlag + 1]) : 20

const world = JSON.parse(readFileSync(join(root, 'content/world.json'), 'utf8'))
const parts = readdirSync(join(root, 'content/parts'))
  .filter(file => file.endsWith('.json'))
  .map(file => ({ file, data: JSON.parse(readFileSync(join(root, 'content/parts', file), 'utf8')) }))
const collect = key => [{ file: 'content/world.json', data: world }, ...parts].flatMap(({ data }) => data[key] ?? [])

const places = collect('places')
const ways = collect('ways')
const menus = collect('menus')
const entities = collect('entities')
const placeById = new Map(places.map(place => [place.id, place]))
const menuById = new Map(menus.map(menu => [menu.id, menu]))

const crossDegree = new Map()
for (const way of ways) {
  const from = placeById.get(way.from)
  const to = placeById.get(way.to)
  if (!from || !to || from.area === to.area) continue
  for (const id of [from.id, to.id]) crossDegree.set(id, (crossDegree.get(id) ?? 0) + 1)
}

const rows = places.map(place => {
  const own = place.menu && menuById.get(place.menu)
  const here = entities.filter(entity => entity.at === place.id)
  const options = (own?.options?.length ?? 0) +
    here.reduce((sum, entity) => sum + (entity.menu && menuById.get(entity.menu) ? menuById.get(entity.menu).options.length : 0), 0)
  const degree = crossDegree.get(place.id) ?? 0
  return { id: place.id, name: place.name, area: place.area, degree, options, entities: here.length }
})

// 排序：跨区路多的、交互项少的，排前面。没有跨区路的地点（只有一个入口）不出表。
const ranked = rows
  .filter(row => row.degree > 0)
  .sort((a, b) => (b.degree - b.options) - (a.degree - a.options))
  .slice(0, top)

console.log('分母：' + places.length + ' 个地点 · ' + ways.length + ' 条路 · ' + menus.length + ' 个菜单 · ' + entities.length + ' 个实体')
console.log('按「跨区路数 − 交互项数」排前 ' + ranked.length + ' 个：')
for (const row of ranked) {
  console.log('  ' + String(row.degree).padStart(2) + ' 路  ' + String(row.options).padStart(3) + ' 项  ' +
    String(row.entities).padStart(2) + ' 实体  ' + row.id.padEnd(26) + (row.name ?? '') + '  [' + (row.area ?? '') + ']')
}
console.log('\n读法：路多而项少的一行，就是「玩家一定会经过、但没有多少可做」的地方。')
console.log('注意：这是静态数，不是「同屏」——同一菜单里的互斥版本在这里算成多项。判薄还要实走。')
