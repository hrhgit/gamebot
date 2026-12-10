/*
 * 按地方报「厚薄」：这个地方自己那屏有几个选项、那儿有几个实体。
 *
 * 为什么要有这一份：a21 接手柳渡·广场那块时，翻遍大纲花了一个多小时才确认
 * 「广场只有一句读物、没有第二项」。这张表一眼就能看出哪里是「有地方、没生活」。
 *
 * 四条口径（不写清会误判，a21 前四版在这里各栽过一次）：
 *   1) **`map.ways` 不是走动图。** 区内去任何地方、去找任何人都是菜单里的 go，
 *      引擎按「同一 area + 可达」筛，不看 ways。按 ways 算可达性会得出
 *      「82 个地方里只有 16 个走得到」这种假结论。
 *   2) **`manifest` 里没有 `places`。** 只有 menus / rules / events / names / blocks /
 *      characters / initial / main。想数「这个地点在内容里被提了几次」，得去读分件。
 *   3) **实体要连 `entities.at` 一起数。** 只在菜单条件里数，会把「一屋子人」的地方报成 0。
 *   4) **一屏几项要分两层报**：地点主屏的选项数，和它名下人物/物件的菜单选项数。
 *      验收时说的「一屏几项」是前者，不是把后者的叶子全加进来。
 *
 * 用法：
 *   node records/audits/place-thickness.mjs            按「最薄」在前列表
 *   node records/audits/place-thickness.mjs --thin 5   只看最薄的 5 个
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createApi } from '../../api.mjs'

const args = process.argv.slice(2)
const thinIndex = args.indexOf('--thin')
const thinLimit = thinIndex >= 0 ? Number(args[thinIndex + 1]) : 0

const api = createApi()
const map = api.respond({ op: 'map' })
const opening = api.respond({ op: 'new', seed: 1 })
if (map.error || opening.error) {
  console.error('读不到地图或开局：' + (map.error ?? opening.error))
  process.exit(1)
}
const view = api.respond({ op: 'choices', state: opening.state })?.audit?.view ?? {}

// 分件里收集：每个地点挂的菜单、每个菜单的选项数
const partDir = join(process.cwd(), 'content/parts')
const parts = readdirSync(partDir).filter(name => name.endsWith('.json'))
  .map(name => ({ name, json: JSON.parse(readFileSync(join(partDir, name), 'utf8')) }))
parts.push({ name: 'world.json', json: JSON.parse(readFileSync(join(process.cwd(), 'content/world.json'), 'utf8')) })
const optionCount = new Map()
const ownerOf = new Map()
for (const part of parts) {
  for (const menu of part.json.menus ?? []) {
    optionCount.set(menu.id, (menu.options ?? []).length)
    ownerOf.set(menu.id, part.name)
  }
}
const menuOfPlace = new Map()
for (const part of parts) for (const place of part.json.places ?? []) if (place.menu) menuOfPlace.set(place.id, place.menu)

const entitiesAt = new Map()
for (const [id, place] of Object.entries(view.places ?? {})) {
  if (id === 'player') continue
  if (!entitiesAt.has(place)) entitiesAt.set(place, [])
  entitiesAt.get(place).push(id)
}
const entityMenu = new Map()
for (const part of parts) for (const entity of part.json.entities ?? []) if (entity.menu) entityMenu.set(entity.id, entity.menu)

const rows = map.places.map(place => {
  const list = (entitiesAt.get(place.id) ?? []).filter(id => id !== 'player')
  const menu = menuOfPlace.get(place.id)
  const peopleMenus = list.map(id => entityMenu.get(id)).filter(Boolean)
  const peopleOptions = peopleMenus.reduce((sum, id) => sum + (optionCount.get(id) ?? 0), 0)
  return {
    id: place.id, name: place.name, area: place.area,
    own: menu ? (optionCount.get(menu) ?? 0) : 0,
    hasMenu: Boolean(menu),
    entities: list.length,
    people: list.filter(id => id.startsWith('char:')).length,
    peopleOptions,
    names: list.map(id => id.replace(/^(char|item):/, '')),
  }
})

rows.sort((a, b) => (a.own - b.own) || (a.entities - b.entities) || a.name.localeCompare(b.name))
const shown = thinLimit > 0 ? rows.slice(0, thinLimit) : rows

console.log('范围 全库 ' + map.places.length + ' 个地方 · 口径 ways 不是走动图、一屏几项按两层报')
for (const row of shown) {
  console.log(String(row.own).padStart(3) + ' 项主屏' + (row.hasMenu ? '' : '（没挂菜单）')
    + ' · ' + String(row.entities).padStart(2) + ' 个实体（人 ' + row.people + '，他们的菜单共 ' + row.peopleOptions + ' 项）'
    + ' · ' + row.name + ' [' + row.id + '] · ' + row.area
    + (row.names.length ? ' · ' + row.names.join(', ') : ''))
}
const bare = rows.filter(row => row.entities === 0)
console.log('· 扫了 ' + rows.length + ' 个地方；「没有人也没有东西」的 ' + bare.length + ' 个：'
  + (bare.map(row => row.name).join('、') || '无'))
