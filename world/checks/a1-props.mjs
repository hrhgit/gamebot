// 东西本身完不完整：**能读的有没有字、能拿的有没有描写、每样有没有名字。**
//
// 这些洞不会让任何别的检查变红——世界数据里每一样都“格式合法”，
// 只是玩家点「读上面的字」时什么也不出来，或者捡起一样东西时只看到一个名字。
//
//   node checks/a1-props.mjs
import { readFileSync, readdirSync } from 'node:fs'

const items = JSON.parse(readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items
const locations = JSON.parse(readFileSync(new URL('../data/world/10_locations.json', import.meta.url), 'utf8')).locations ?? {}
const people = JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}

const problems = []
let checked = 0

const descOf = thing => {
  const desc = thing.desc
  if (typeof desc === 'string') return desc.trim()
  if (desc && typeof desc === 'object') return String(desc.first ?? '').trim()
  return ''
}

for (const [id, thing] of Object.entries(items)) {
  checked++
  const traits = thing.traits ?? []
  const name = String(thing.name ?? '').trim()
  if (!name) problems.push(`${id} 没有名字——菜单上会出现一个空按钮`)
  if (!descOf(thing)) problems.push(`${name || id} 没有描写——玩家打量它的时候只有名字`)
  if (traits.includes('readable') && typeof thing.text !== 'string') {
    problems.push(`${name || id} 是 readable，但没有 text——点「读上面的字」什么也不会出来`)
  }
  if (traits.includes('portable') && !descOf(thing)) {
    problems.push(`${name || id} 能拿起来，但捡起来之后没有任何描写`)
  }
}

for (const [id, place] of Object.entries(locations)) {
  checked++
  const traits = place.traits ?? []
  if (!String(place.name ?? '').trim()) problems.push(`${id} 没有名字`)
  if (traits.includes('readable') && typeof place.text !== 'string') {
    problems.push(`${place.name || id} 是 readable，但没有 text`)
  }
}


// **菜单里有这个动作，东西身上就得有那句话。**
//
// `listen` 的事：`actions.listen.show = "$target.text"`——点「听它在说什么」，
// 引擎去念目标的 `text`；而目标没写 text 的时候，玩家只看到“你安静下来听。”
// 然后就回到原菜单（复核里连着记了 5 次）。
//
// 判据：某个特质的菜单里挂了带 `show: "$target.字段"` 的动作，
// 那么**带这个特质的人/东西/地方，身上必须有那个字段**。
{
  const fieldOf = show => {
    const match = /^\$target\.([a-z_]+)$/.exec(String(show ?? '').trim())
    return match ? match[1] : null
  }
  let pairs = 0
  for (const file of readdirSync(new URL('../behaviors', import.meta.url)).filter(name => name.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(new URL(`../behaviors/${file}`, import.meta.url), 'utf8'))
    for (const [trait, info] of Object.entries(data.traits ?? {})) {
      for (const entry of info.menu ?? []) {
        // 引擎认 `requires_text: true`：目标身上没字，这一项**根本不会出现在菜单里**——那不是洞。
        if (entry.requires_text) continue
        const action = data.actions?.[entry.does]
        const field = fieldOf(action?.show)
        if (!field) continue
        pairs++
        for (const bucket of [items, locations, people]) {
          for (const [id, thing] of Object.entries(bucket ?? {})) {
            if (!(thing.traits ?? []).includes(trait)) continue
            if (typeof thing[field] === 'string' && thing[field].trim()) continue
            problems.push(`${thing.name ?? id} 有 trait:${trait}（菜单里有「${entry.label}」），但没有 ${field}——点下去什么也不会出来`)
          }
        }
      }
    }
  }
  if (!pairs) console.log('（没有任何菜单项靠目标身上的字段说话——这一条可以删了）')
}
console.log(`查了 ${checked} 样东西/地方（${Object.keys(items).length} 件东西、${Object.keys(locations).length} 个地方）。`)
for (const problem of problems.slice(0, 12)) console.log(`  问题：${problem}`)
console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')
process.exitCode = problems.length ? 1 : 0


// **再打量一眼是空的**：东西有 `desc` 而没有 `text`。
//
// 引擎的规矩：第一次看报 `desc`，**之后再打量只报 `text`**（那是"第二层"）。
// 所以没有 `text` 的东西，第二次打量只会得到「你看了看X。」——
// 而复核里被点名的正是这一串（铜币、干草药、骨头、穿着……）。
//
// 这不是错（有些东西看一次就够），所以只报个数、不分红；但**值得第二次打量的是哪几类**要看得见：
// `valuable`（钱）、`herb`（药）、`weapon`/`tool`（手上的器具）、`medicine`、`grave`（案发现场的东西）。
{
  const itemsDoc = JSON.parse(readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items ?? {}
  const worthSecond = new Set(['valuable', 'herb', 'medicine', 'weapon', 'tool', 'grave'])
  const blank = []
  for (const [id, item] of Object.entries(itemsDoc)) {
    if (!item.desc || item.text) continue
    const traits = Array.isArray(item.traits) ? item.traits : []
    if (!traits.some(trait => worthSecond.has(trait))) continue
    blank.push({ id, name: item.name ?? id, traits: traits.filter(trait => worthSecond.has(trait)) })
  }
  console.log(`\n再打量一眼是空的（值得看一眼的那几类）：${blank.length} 样`)
  for (const item of blank.slice(0, 10)) console.log(`  · ${item.name}（${item.traits.join('、')}）`)
}


// **手上的数量与清单一致**：走路菜单里「你手上（N 件）」的 N，要等于点进去之后清单的件数和。
//
// 环境的基础检查（`checks/base.mjs` 的「物品数量与转交」）就读这一行的数字。
// 而 a2 今天为了听玩家那句「哪四件？」，把它改成光秃秃的「你手上」——
// 于是那一项**整片红了**（`NaN === 4` 永远是 false）。
//
// **所以这个数字是接口，不是文案。** 这一条在本地把它盯住，别等环境那边红。
//
// 判据：随机走一段，每一个走路菜单都验一次——**标签里的件数 = 清单里每一项的件数之和**。
// （铜币×3 算三件：标签数的是"件"，不是"行"。）
{
  const game = await (await import('../engine/game.mjs')).createGame()
  const model = await import('../engine/model.mjs')
  const bad = []
  let checked = 0
  for (const seed of [1, 7, 13]) {
    let state = game.newGame(seed)
    let rng = seed * 7919
    const roll = n => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng % n }
    for (let step = 0; step < 120; step++) {
      const surface = game.handle({ op: 'choices', state }).choices ?? []
      if (!surface.length) break
      const opener = surface.find(choice => choice.id === 'open:player')
      if (opener) {
        const heading = Number(/（(\d+) 件）/.exec(String(opener.label))?.[1])
        const opened = game.handle({ op: 'choose', state, choice: opener.id })
        const listed = (game.handle({ op: 'choices', state: opened.state }).choices ?? [])
          .filter(choice => String(choice.id) !== 'cancel')
        const sum = listed.reduce((total, choice) => total + Number(/×(\d+)$/.exec(String(choice.label))?.[1] ?? 1), 0)
        checked++
        if (heading !== sum) bad.push(`种子 ${seed} 第 ${step} 步：「${opener.label}」而清单是 ${sum} 件（${listed.map(choice => choice.label).join('、')}）`)
        game.handle({ op: 'choose', state: opened.state, choice: 'cancel' })
      }
      const pool = surface.filter(choice => !String(choice.id).startsWith('cancel'))
      if (!pool.length) break
      const next = game.handle({ op: 'choose', state, choice: pool[roll(pool.length)].id })
      if (!next || next.error) break
      state = next.state
      for (let back = 0; back < 6; back++) {
        const now = game.handle({ op: 'choices', state }).choices ?? []
        if (now.some(choice => String(choice.id).startsWith('move:'))) break
        const cancel = now.find(choice => String(choice.id) === 'cancel')
        if (!cancel) break
        state = game.handle({ op: 'choose', state, choice: 'cancel' }).state
      }
    }
  }
  void model
  console.log(`\n手上的数量与清单一致：查了 ${checked} 次；不一致的 ${bad.length} 次`)
  for (const line of bad.slice(0, 5)) console.log(`  · ${line}`)
  if (bad.length) process.exitCode = 1
}


// **每一级菜单都有取消**：DIRECTION 的原话——
// 「每一级菜单都自带一项“取消”：回到上一级，在第一级就关掉菜单。」
//
// 判据：只要 `mode` 不是 `walk`（也就是说玩家正站在某一级菜单里），
// 选项里就必须有一个 `cancel`。**没有取消，玩家就卡在那一屏里了。**
{
  const game = await (await import('../engine/game.mjs')).createGame()
  let checked = 0
  const missing = []
  for (const seed of [1, 2, 3]) {
    let state = game.newGame(seed)
    let rng = seed * 7919
    const roll = n => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng % n }
    for (let step = 0; step < 150; step++) {
      const answer = game.handle({ op: 'choices', state })
      const choices = answer.choices ?? []
      if (!choices.length) break
      if (answer.mode !== 'walk') {
        checked++
        if (!choices.some(choice => String(choice.id) === 'cancel')) missing.push(`${answer.mode}：${choices.map(choice => choice.label).slice(0, 3).join('、')}`)
      }
      const pool = choices.filter(choice => !String(choice.id).startsWith('cancel'))
      const list = pool.length ? pool : choices
      const next = game.handle({ op: 'choose', state, choice: list[roll(list.length)].id })
      if (!next || next.error) break
      state = next.state
    }
  }
  console.log(`\n每一级菜单都有取消：查了 ${checked} 级；缺取消的 ${missing.length} 级`)
  for (const line of missing.slice(0, 5)) console.log(`  · ${line}`)
  if (missing.length) process.exitCode = 1
}
