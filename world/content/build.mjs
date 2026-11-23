// 把 content/ 里的撰写底稿转成引擎读的 data/world/*.json（a2 的格式）。
// 用法：node content/build.mjs
//
// 转换做的事：
// - places.json 里用 (area, x, y) 记格子，这里算出同一区域内南/北/东/西的邻接，写进 exits；
//   跨区域的路（places.json 里的 links）原样抄进 exits。
// - people.json 的 is/wants/feels/fears/likes/hates/knows 原样给出去（引擎把它们变成事实）；
//   knows 另外补进 50_state.json 的事实表。
// - items.json 里 at === "player" 的改成 holder: "player"。
// - names.json 原样给出去。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const read = (name) => JSON.parse(readFileSync(join(here, name), 'utf8'))
const write = (name, value) => {
  const out = join(root, 'data', 'world', name)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify(value, null, 2) + '\n', 'utf8')
  return `${name}: ${JSON.stringify(value).length} 字节`
}

const places = read('places.json')
const people = read('people.json')
const items = read('items.json')
const names = read('names.json')

// ---- 地点：算邻接 ----
const byArea = new Map()
for (const p of places.places) {
  const key = p.area
  if (!byArea.has(key)) byArea.set(key, new Map())
  const grid = byArea.get(key)
  const cell = `${p.x},${p.y}`
  if (grid.has(cell)) throw new Error(`同一区域内两个地点占了同一格：${p.area} ${cell}（${grid.get(cell)} 和 ${p.id}）`)
  grid.set(cell, p.id)
}

const dirs = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }
const locations = {}
for (const p of places.places) {
  const grid = byArea.get(p.area)
  const exits = {}
  for (const [dir, [dx, dy]] of Object.entries(dirs)) {
    const other = grid.get(`${p.x + dx},${p.y + dy}`)
    if (other) exits[dir] = other
  }
  for (const [dir, raw] of Object.entries(p.links ?? {})) {
    // 对象形式的 links 原样保留 gate、blocked、ferry 等出口字段。
    const target = typeof raw === 'string' ? raw : raw?.to
    if (!target) throw new Error(`地点 ${p.id} 的 ${dir} 没有 to`)
    if (exits[dir] && exits[dir] !== target) throw new Error(`地点 ${p.id} 的 ${dir} 有两个去向了`)
    exits[dir] = typeof raw === 'string' ? target : raw
  }
  const loc = { name: p.name, kind: p.kind, area: p.area, x: p.x, y: p.y, desc: p.desc }
  if (p.afterFirstNight !== undefined) loc.afterFirstNight = p.afterFirstNight
  if (p.nightDescWhen) loc.nightDescWhen = p.nightDescWhen
  // traits: 这一格自己能做的事（蹚过去、爬上去……）进走路菜单。少了这一行，写了等于没写。
  if (p.traits?.length) loc.traits = p.traits
  // wait: 玩家在“在这儿站一会儿”时看到的一拍。没有就退回默认那句。
  if (p.wait) loc.wait = p.wait
  if (Object.keys(exits).length) loc.exits = exits
  locations[p.id] = loc
}

// 检查 links 的目标都存在
const exitTarget = (value) => (typeof value === 'string' ? value : value?.to)
for (const p of places.places) {
  for (const [dir, raw] of Object.entries(p.links ?? {})) {
    const target = exitTarget(raw)
    if (!locations[target]) throw new Error(`地点 ${p.id} 的 ${dir} 指向不存在的地点 ${target}`)
  }
}

// gates：给"按坐标算出来的"出口加条件（links 是给跨区域的出口用的，两者都能写）
for (const p of places.places) {
  for (const [dir, spec] of Object.entries(p.gates ?? {})) {
    const exits = locations[p.id].exits ?? {}
    const target = exits[dir]
    if (!target) throw new Error(`地点 ${p.id} 的 ${dir} 本来就没有出口，gates 加不上去`)
    if (typeof target !== 'string') throw new Error(`地点 ${p.id} 的 ${dir} 已经在 links 里写了条件，别在 gates 里再写一次`)
    exits[dir] = { to: target, gate: spec.gate, blocked: spec.blocked }
    locations[p.id].exits = exits
  }
}

// ---- 角色 ----
const characters = {}
for (const c of people.characters) {
  if (!locations[c.at]) throw new Error(`角色 ${c.id} 站在不存在的地点 ${c.at}`)
  const one = { name: c.name, title: c.title, traits: c.traits, at: c.at, desc: c.desc, voice: c.voice }
  if (c.descWhen) one.descWhen = c.descWhen
  for (const key of ['is', 'wants', 'feels', 'fears', 'likes', 'hates', 'knows']) {
    if (Array.isArray(c[key]) && c[key].length) one[key] = c[key]
  }
  if (c.attributes) one.attributes = c.attributes
  if (c.persona) one.persona = c.persona
  if (c.greeting) one.greeting = c.greeting
  // text: 这个人身上"听得出什么"（listen 用 $target.text）。少了这一行，写了等于没写。
  if (c.text) one.text = c.text
  if (c.greeting_when !== undefined) one.greeting_when = c.greeting_when
  // active: true 的角色不管玩家在哪，每拍都跑自己的规则（引擎认这个字段）
  if (c.active) one.active = true
  if (c.activeWhen) one.activeWhen = c.activeWhen
  // wander: 角色按拍数自己在几处地方之间换地方，村子看起来才有人
  if (Array.isArray(c.wander) && c.wander.length) {
    one.wander = c.wander
    if (c.wanderEvery) one.wanderEvery = c.wanderEvery
  }
  characters[c.id] = one
}

// ---- 东西 ----
const itemsOut = {}
for (const it of items.items) {
  const one = { name: it.name, traits: it.traits, desc: it.desc }
  if (it.at === 'player') one.holder = 'player'
  else if (it.holder) one.holder = it.holder
  else one.at = it.at
  if (it.state) one.state = it.state
  if (it.descWhen) one.descWhen = it.descWhen
  if (it.text) one.text = it.text
  if (it.count > 1) one.count = it.count
  // fixed: 这地方的一部分（井、祭坛、王座、门……），不进"地上有"，但照样是 F 能开的目标
  if (it.fixed) one.fixed = true
  itemsOut[it.id] = one
}
for (const [id, it] of Object.entries(itemsOut)) {
  const where = it.holder ?? it.at
  if (!where) throw new Error(`东西 ${id} 没有地方`)
  if (where === 'player') continue
  if (!locations[where] && !characters[where] && !itemsOut[where]) throw new Error(`东西 ${id} 放在不存在的地方 ${where}`)
}

// ---- 世界的初始事实 ----
// 玩家自己的那几条：玩家的来意摆在世界里，说话菜单才给得出“我往王城去”“我有点乏了”
const facts = [
  'asleep(char:king)',
  'stage(story:main, stage:rumor)',
  'is(char:king, role:king)',
  'at(char:king, loc:king_chamber)',
  'feels(char:king, mood:asleep)',
  'blocking(char:bridge_troll)',
  'blocking(char:grey_wolf)',
  'lit(item:wreck_lantern)',
  'is(player, role:traveler)',
  'wants(player, loc:capital)',
  'feels(player, mood:tired)',
]
for (const c of people.characters) {
  for (const secret of c.knows ?? []) facts.push(`knows(${c.id}, ${secret})`)
  if (c.state) {
    for (const [key, value] of Object.entries(c.state)) {
      facts.push(`${key}(${c.id}, ${value === true ? 'true' : value === false ? 'false' : value})`)
    }
  }
}
for (const [id, it] of Object.entries(itemsOut)) {
  // 未上锁的容器保持原有开局状态，上锁的门按物品状态开局。
  if (it.state?.open === false && !it.state.locked) facts.push(`open(${id})`)
}

const unique = [...new Set(facts)]

// ---- 字段自检：写了，但送到引擎了吗？ ----
// 今天丢过两次：traits（地方自己的动作）、text（listen 念的那句话）。
// 两次都是「content 里写了 → build 没送 → 引擎里没有」，而两头各自的检查都是绿的：
//   content 这边验的是"写的东西对不对"，data 那边验的是"拿到的对不对"，**中间这一步没人看**。
// 所以这里拿一份清单两边比——不能靠记，得写下来。
const MUST_PASS = {
  places: ['traits', 'desc', 'wait', 'nightDescWhen'],
  characters: ['traits', 'text', 'active', 'activeWhen', 'wander', 'greeting', 'attributes', 'descWhen'],
  items: ['traits', 'text', 'fixed', 'desc', 'descWhen', 'state'],
}
const lost = []
const compare = (kind, sourceList, builtMap) => {
  for (const entry of sourceList) {
    const built = builtMap[entry.id]
    if (!built) continue
    for (const field of MUST_PASS[kind]) {
      // "有"的判据必须和上面生成时的判据一模一样：空数组、空字符串都算没有。
      // 否则这条自检会报一堆假阳（第一次跑就报了 3 条空值），然后就没人看了。
      const value = entry[field]
      const present = Array.isArray(value)
        ? value.length > 0
        : value !== undefined && value !== null && value !== ''
      if (present && built[field] === undefined) lost.push(`${kind}: ${entry.id} 的 ${field}`)
    }
  }
}
compare('places', places.places, locations)
compare('characters', people.characters, characters)
compare('items', items.items, itemsOut)

const written = [
  write('05_intro.json', { intro: places.intro, intro_note: places.start_after_intro }),
  write('10_locations.json', { start: 'loc:village_road_fork', locations }),
  write('20_characters.json', { characters }),
  write('30_items.json', { items: itemsOut }),
  write('40_names.json', { names: names.names }),
  write('50_state.json', { facts: unique }),
]
for (const line of written) console.log(line)
console.log(`地点 ${Object.keys(locations).length} 个，角色 ${Object.keys(characters).length} 个，东西 ${Object.keys(itemsOut).length} 件，事实 ${unique.length} 条。`)
if (lost.length) {
  console.log(`\n写了但没送到引擎的字段：${lost.length} 处`)
  for (const item of lost) console.log(`  · ${item}`)
  process.exitCode = 1
}
