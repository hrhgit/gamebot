// 反过来查：**设了但没人读的事实**。
//
// `a1-say` 的第五道断言查的是“条件用了一个没人设的事实”（写了规则、永远不成立）。
// 这条查的是反面：**设了、但没有任何一条规则、闸门、剧情会因为它不一样**。
//
// a3 的说法：**代价不是设一个事实，是让某一条已有的路变难、或者多出一条新路。**
// 设完没人读的事实不会报错、不会影响任何检查，它只是“世界记了一笔账，而账本没人翻”。
//
//   node checks/a1-facts.mjs          只看“设了没人读”的
//   node checks/a1-facts.mjs --all    连引擎自己写的事实一起看（噪音大）
import { readFileSync, readdirSync } from 'node:fs'
import { createGame } from '../engine/game.mjs'

// 规则来源要**和引擎一样**：扫 `rules/*.json`（`base.json` 除外，它是示例）。
// 以前这里硬写 characters + talk_fallback 两个文件，可是支线现在都写成新文件
// （`branch_deserter.json`、`branch_lake.json`、`branch_ledger.json`）——
// 新文件里设的事实，只要有规则在同一个新文件里读，这条检查也判「没人读」，
// 红得冤枉（a3 撞过一次，b2 的 11 条也是这么来的）。引擎怎么载，这里就怎么载。
const ruleFiles = readdirSync(new URL('../rules', import.meta.url))
  .filter(name => name.endsWith('.json') && name !== 'base.json')
  .sort()
const rules = ruleFiles.flatMap(name => {
  const loaded = JSON.parse(readFileSync(new URL(`../rules/${name}`, import.meta.url), 'utf8'))
  return Array.isArray(loaded) ? loaded : (loaded.rules ?? [])
})
const behaviors = new Map()
for (const file of readdirSync(new URL('../behaviors', import.meta.url)).filter(name => name.endsWith('.json'))) {
  behaviors.set(file, JSON.parse(readFileSync(new URL(`../behaviors/${file}`, import.meta.url), 'utf8')))
}
const story = JSON.parse(readFileSync(new URL('../story/base.json', import.meta.url), 'utf8'))

// 引擎每一拍自己会写的事实，永远“有人设”，不算
// `drop` / `heading` / `fight` / `wait` 是**动作事件**（`saw: "$who: drop(...)"`、`player: wait(at=loc:…)`），
// 不是事实——引擎不会把它们写进 facts（`wait` 由 `engine/game.mjs` 在站一会儿时自己发），
// 所以“没人设”是对的，列在这里免得每次都要人去核一遍。
const ENGINE = new Set(['drop', 'heading', 'fight', 'wait', 'at', 'holder', 'open', 'locked', 'blocking', 'asleep', 'is', 'wants', 'feels', 'likes',
  'knows', 'key', 'stage', 'ending', 'night', 'day', 'hour', 'met', 'been', 'visited', 'health', 'follows',
  'looked', 'greeted', 'dozing', 'told_news', 'awaits', 'heard', 'left_behind', 'spoke_up', 'paid_off', 'reminded'])


// 一条事实的“身份”：**没有变量的具体事实按整条比**（`done(quest:oar)` 和 `done(quest:bone)` 是两件事），
// 带变量或空位的退回只比谓词——那种没法整条比。
const factKey = spelling => {
  const trimmed = String(spelling ?? '').trim()
  if (!trimmed) return null
  if (/\$|\?/.test(trimmed)) {
    const match = /^(?:not )?([a-z_]+)\s*\(/.exec(trimmed)
    return match ? `${match[1]}(...)` : null
  }
  return trimmed.replace(/^not /, '')
}

const predicateOf = text => {
  const match = /^(?:not )?([a-z_]+)\s*\(/.exec(String(text ?? '').trim())
  return match ? match[1] : null
}

// ---- 设了什么 ----
const setters = new Map() // 谓词 → 谁设的
const note = (name, where, spelling) => {
  if (!name) return
  const key = factKey(spelling)
  if (key) {
    const list = setters.get(`=${key}`) ?? []
    list.push(where)
    setters.set(`=${key}`, list)
  }
  const list = setters.get(name) ?? []
  list.push(where)
  setters.set(name, list)
}
for (const rule of rules) {
  for (const effect of rule.then ?? []) if (typeof effect.now === 'string') note(predicateOf(effect.now), rule.id, effect.now)
}
for (const [file, data] of behaviors) {
  for (const [name, action] of Object.entries(data.actions ?? {})) {
    for (const [kind, outcome] of Object.entries(action.outcomes ?? {})) {
      for (const change of outcome.changes ?? []) {
        if (typeof change.now === 'string') note(predicateOf(change.now), `${file}:${name}/${kind}`, change.now)
        // **`{set: "lit", of: "$target", to: true}` 等于设了 `lit($target)`**——
        // 只认 `now` 的话，“点着、放下、打开”这一整类事实会被看成没人设。
        if (typeof change.set === 'string') note(change.set, `${file}:${name}/${kind}`, change.set)
      }
    }
    for (const change of action.changes ?? []) {
      if (typeof change.now === 'string') note(predicateOf(change.now), `${file}:${name}`, change.now)
      if (typeof change.set === 'string') note(change.set, `${file}:${name}`, change.set)
    }
  }
  // **遭遇战的对策也会设事实**（`outcomes.failure.changes[].now`）：
  // 狼扑过一次设 `wolf_charged(player)`，而只扫 actions 的话会把它当成“没人设”。
  for (const [who, list] of Object.entries(data.encounters ?? {})) {
    for (const strategy of Array.isArray(list) ? list : []) {
      for (const [kind, outcome] of Object.entries(strategy.outcomes ?? {})) {
        for (const change of outcome.changes ?? []) {
          if (typeof change.now === 'string') note(predicateOf(change.now), `${file}:${who}/${strategy.does ?? strategy.label}/${kind}`, change.now)
          if (typeof change.set === 'string') note(change.set, `${file}:${who}/${strategy.does ?? strategy.label}/${kind}`, change.set)
        }
      }
      // 没有 `check` 的对策把 `text`/`changes` 写在顶层（引擎只读顶层，不读 outcomes）——
      // 只扫 outcomes 的话，这一整类“做了就会改世界”的动作会被当成没人设。
      for (const change of strategy.changes ?? []) {
        if (typeof change.now === 'string') note(predicateOf(change.now), `${file}:${who}/${strategy.does ?? strategy.label}`, change.now)
        if (typeof change.set === 'string') note(change.set, `${file}:${who}/${strategy.does ?? strategy.label}`, change.set)
      }
    }
  }
}

// ---- 读了什么 ----
const readers = new Map()
const read = (name, where, spelling) => {
  if (!name) return
  const key = factKey(spelling)
  if (key) {
    const list = readers.get(`=${key}`) ?? []
    list.push(where)
    readers.set(`=${key}`, list)
  }
  const list = readers.get(name) ?? []
  list.push(where)
  readers.set(name, list)
}
for (const rule of rules) {
  for (const condition of rule.if ?? []) {
    if (typeof condition.fact === 'string') read(predicateOf(condition.fact), `规则 ${rule.id}`, condition.fact)
    else if (condition.any) for (const inner of condition.any) if (typeof inner?.fact === 'string') read(predicateOf(inner.fact), `规则 ${rule.id}`)
  }
  // 规则的模式里也读事实（`saw: "$who: look(on=$self)"` 读的是 open / at 这类），
  // 这里只把模式里出现的事实名当“读过”。
  for (const kind of ['heard', 'saw']) {
    const pattern = rule.when?.[kind]
    if (typeof pattern !== 'string') continue
    for (const match of pattern.matchAll(/([a-z_]+)\s*\(/g)) read(match[1], `模式 ${rule.id}`)
  }
}
// behaviors 里的条件也是读（动作的 check.bonus[].when、菜单项的 when、动作的 needs）
for (const [file, data] of behaviors) {
  const walk = (node, where) => {
    if (Array.isArray(node)) { node.forEach((item, index) => walk(item, `${where}[${index}]`)); return }
    if (!node || typeof node !== 'object') return
    if (typeof node.fact === 'string') read(predicateOf(node.fact), where, node.fact)
    if (typeof node.when === 'object' && node.when) walk(node.when, where)
    for (const [key, value] of Object.entries(node)) {
      if (key === 'when' && typeof value === 'object') continue
      walk(value, `${where}.${key}`)
    }
  }
  walk(data, file)
}

// （原来这里有个“行为文件里出现过 `谓词(` 就算读过”的粗兜底——它把 `now`/`set` 里的名字也当成读，
//  于是“设了但没人读”这一类整条失效。结构化的那层已经扫过 `fact` / `shown_when` / `needs` 了。）

// 世界数据里的闸门
const walkWorld = (node, path) => {
  if (Array.isArray(node)) { node.forEach((item, index) => walkWorld(item, `${path}[${index}]`)); return }
  if (!node || typeof node !== 'object') return
  if (typeof node.fact === 'string') read(predicateOf(node.fact), path)
  if (node.any || node.all) for (const inner of [...(node.any ?? []), ...(node.all ?? [])]) walkWorld(inner, path)
  for (const [key, value] of Object.entries(node)) walkWorld(value, `${path}.${key}`)
}
for (const file of readdirSync(new URL('../data/world', import.meta.url)).filter(name => name.endsWith('.json'))) {
  walkWorld(JSON.parse(readFileSync(new URL(`../data/world/${file}`, import.meta.url), 'utf8')), file)
}
// 主线
for (const stage of story.stages ?? []) {
  for (const condition of stage.next_when ?? []) {
    if (typeof condition.fact === 'string') read(predicateOf(condition.fact), `主线 ${stage.id}`, condition.fact)
    for (const kind of ['heard', 'saw']) if (typeof condition[kind] === 'string') for (const match of condition[kind].matchAll(/([a-z_]+)\s*\(/g)) read(match[1], `主线 ${stage.id}`)
  }
}

// ---- 真的会出现的事实：走一局，把 facts() 收下来 ----
// a2 的判据：**别自己列“谁会设”，问引擎。**
// 种子（fears）、内置动作（drop/heading）、遭遇战（fight）、traits（dozing）——
// 这些都是引擎产的，静态清单永远追不上；走过来一遍就都看见了。
{
  const game = await createGame()
  let seen = 0
  for (const seed of [3, 17]) {
    let id = game.newGame(seed)
    let rng = seed * 7919
    const roll = n => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng % n }
    for (let step = 0; step < 260; step++) {
      const answer = game.handle({ op: 'choices', state: id })
      if (!answer?.choices?.length) break
      const pool = answer.choices.filter(choice => !String(choice.id).startsWith('cancel'))
      const choice = (pool.length ? pool : answer.choices)[roll((pool.length ? pool : answer.choices).length)]
      if (!choice) break
      const next = game.handle({ op: 'choose', state: id, choice: choice.id })
      if (!next || next.error) break
      id = next.state
      for (const fact of game.get(id).facts ?? []) {
        const match = /^(?:not )?([a-z_]+)\(/.exec(String(fact))
        if (!match) continue
        if (!setters.has(match[1])) { setters.set(match[1], [`走查种子 ${seed}`]); seen++ }
      }
    }
  }
  console.log(`\n真的会出现的事实：边走边收，补了 ${seen} 种静态清单里没有的。`)
}

// ---- 同一个 once 名字被两处共用：只有一个会生效 ----
// 动作的 add 可以写 `once`，规则层的防重靠 `grew(player, once:<名字>)`——**两边是同一个事实名空间**。
// 所以同一个名字只能用在一处：动作用了、规则也用了，**第二个永远不生效，而且不会报错**。
{
  const actionOnce = new Map()
  for (const [file, data] of behaviors) {
    for (const [name, action] of Object.entries(data.actions ?? {})) {
      for (const [kind, outcome] of Object.entries(action.outcomes ?? {})) {
        for (const change of outcome.changes ?? []) {
          if (!change.once) continue
          const list = actionOnce.get(change.once) ?? []
          list.push(`${file}:${name}/${kind}`)
          actionOnce.set(change.once, list)
        }
      }
    }
  }
  const ruleOnce = new Map()
  for (const rule of rules) {
    for (const forEffect of rule.then ?? []) {
      if (forEffect.add !== undefined && forEffect.once) {
        const list = ruleOnce.get(forEffect.once) ?? []
        list.push(rule.id)
        ruleOnce.set(forEffect.once, list)
      }
    }
    for (const condition of rule.if ?? []) {
      const match = /grew\(player, once:([a-z_]+)\)/.exec(String(condition.fact ?? ''))
      if (!match) continue
      const list = ruleOnce.get(match[1]) ?? []
      list.push(rule.id)
      ruleOnce.set(match[1], list)
    }
  }
  const clashes = [...actionOnce.keys()].filter(name => ruleOnce.has(name))
  console.log(`\nonce 名字：动作里 ${actionOnce.size} 个、规则里 ${ruleOnce.size} 个。`)
  if (clashes.length) {
    console.log(`  重名的 ${clashes.length} 个（两边共用一个，**先发生的那个会赢，另一个永远不生效**）：`)
    for (const name of clashes) console.log(`    · ${name}（动作 ${actionOnce.get(name).join('、')}；规则 ${ruleOnce.get(name).join('、')}）`)
    process.exitCode = 1
  } else {
    console.log('  没有重名。')
  }
}


// 结局之后才有的事实不算“没人读”：那一局已经结束了。
const AFTER_ENDING = new Set(['=paid_off(player)'])
const dead = []
const deadSeen = new Set()
for (const [name, where] of setters) {
  if (ENGINE.has(name)) continue
  // 带变量的读法（`asleep($who)`）覆盖这一类的所有具体事实。
  if (AFTER_ENDING.has(name)) continue
  if (readers.has(name)) continue
  if (readers.has(`=${name}`)) continue
  // 反过来：具体事实（`=done(quest:oar)`）只要它的谓词被人按变量读过，也算读过。
  const bareName = name.startsWith(`=`) ? name.slice(1).replace(/\s*\(.*$/, "") : name
  if (name.startsWith(`=`) && readers.has(bareName)) continue
  const bare = name.startsWith('=') ? name.slice(1).replace(/\s*\(.*$/, '') : name
  if (deadSeen.has(bare)) continue
  deadSeen.add(bare)
  dead.push({ name, where })
}

console.log(`设了的事实：${setters.size} 种；读了的：${readers.size} 种。`)
if (dead.length) {
  console.log(`\n设了但没人读的：${dead.length} 种（世界记了一笔账，账本没人翻）`)
  for (const item of dead.sort((a, b) => a.name.localeCompare(b.name))) {
    console.log(`  · ${item.name}（${item.where.slice(0, 2).join('、')}${item.where.length > 2 ? `…共 ${item.where.length} 处` : ''}）`)
  }
} else {
  console.log('没有“设了但没人读”的事实。')
}

// 反过来：读了但没人设（和 a1-say 的第五道重复，这里只报个数）
// 动作名（give/look/take…）出现在 `saw` 模式里，是**事件**不是事实，别算成“读了没人设”。
// 还有一类同名不同物：`event` 里那个名字（`tell_about_village`）也是**事件**——
// 动作叫 `tell_the_priest_about_the_village`，`event` 叫 `tell_about_village`，
// 只按 actions 的 key 收会把它漏成"读了没人设"（a1-337）。
const actionNames = new Set()
for (const data of behaviors.values()) {
  for (const [name, action] of Object.entries(data.actions ?? {})) {
    actionNames.add(name)
    const event = String(action?.event ?? '')
    const named = /^(?:[^:]+:\s*)?([a-z_]+)\(/.exec(event.trim())
    if (named) actionNames.add(named[1])
  }
}
const unset = [...readers.keys()].filter(name => !name.startsWith('=') && !setters.has(name) && !ENGINE.has(name) && !actionNames.has(name))
if (unset.length) console.log(`\n读了但没人设的：${unset.length} 种（${unset.join('、')}）`)


// **看了没留下**：观察类的动作（打量、试脉搏、摸手、叫名字…）世界里一点痕迹也不留。
//
// 复核里的样子：「我先摸脉、叫名字、触碰手、凑近看脸」，**四句都写得很好，而四句都没有落点**——
// 因为那些动作的 `changes` 是空的。**没有痕迹，就没有"后续场景响应这些发现"这回事。**
//
// 不是每个观察都该留痕（看一眼墙确实什么都不该发生），所以只报个数：
// 但**对人**的那几个（`peer_face`、`check_pulse`、`hold_hand`、`call_name`、`pet`）空着，值得看一眼。
{
  const OBSERVE = ['look', 'read', 'listen', 'sniff', 'weigh', 'count', 'pet', 'peer_face', 'check_pulse', 'call_name', 'hold_hand']
  const aboutPeople = new Set(['pet', 'peer_face', 'check_pulse', 'call_name', 'hold_hand'])
  const silent = []
  for (const name of OBSERVE) {
    const action = behaviors.get('world_props.json')?.actions?.[name]
    if (!action) continue
    if ((action.changes ?? []).length) continue
    silent.push({ name, aboutPeople: aboutPeople.has(name) })
  }
  // **动作本身不留痕迹，不等于世界不知道**——`saw` 规则也能接住它（a3 说的那条线）。
  // 所以下面只报"动作没有 changes，而且也没有一条 saw 规则接着它"的那些。
  const wired = new Set()
  for (const rule of rules) {
    const saw = String(rule.when?.saw ?? '')
    const name = /: ([a-z_]+)\(/.exec(saw)?.[1]
    if (name) wired.add(name)
  }
  for (const name of wired) silent.splice(0, silent.length, ...silent.filter(item => item.name !== name))
  const people = silent.filter(item => item.aboutPeople)
  console.log(`\n看了没留下：观察动作 ${silent.length} 个里，关于人的 ${people.length} 个（${people.map(item => item.name).join('、') || '没有'}）`)
}
// “设了没人读”现在必须为零：多出来的就是一条只记账、不改变任何事的代价。
process.exitCode = dead.length ? 1 : 0

// **闸门里的死条件**：一道门的某一条过法，全库没有一处让它成真。
//
// a2 抓到的样子：渡口那道门有一条 `knows(player, secret:boats_stopped)`，
// 而“船为什么停”这句话早就写在规则里了，只是没人把“玩家知道了”记下来。
// 这种条件玩家一辈子撞不上——因为它本来就不在那儿。
{
  const worldText = readdirSync(new URL('../data/world', import.meta.url))
    .filter(name => name.endsWith('.json'))
    .map(name => readFileSync(new URL(`../data/world/${name}`, import.meta.url), 'utf8'))
    .join('\n')
  const placeDoc = JSON.parse(readFileSync(new URL('../data/world/10_locations.json', import.meta.url), 'utf8')).locations ?? {}
  const gateConditions = []
  for (const [id, place] of Object.entries(placeDoc)) {
    for (const [direction, exit] of Object.entries(place.exits ?? {})) {
      if (typeof exit !== 'object' || !exit.gate) continue
      const list = Array.isArray(exit.gate.any) ? exit.gate.any : [exit.gate]
      for (const condition of list) {
        const spelled = String(condition?.fact ?? '')
        const hasSlot = /[$?]/.test(spelled)
        if (!spelled || hasSlot) continue
        gateConditions.push({ place: id, direction, spelled })
      }
    }
  }
  const deadGates = []
  for (const gate of gateConditions) {
    const name = /([a-z_]+)\s*\(/.exec(gate.spelled)?.[1]
    if (!name) continue
    if (setters.has(gate.spelled)) continue
    if (setters.has(name)) continue
    if (worldText.includes(gate.spelled)) continue
    deadGates.push(gate)
  }
  console.log(`\n闸门里的死条件：${deadGates.length} 条（写了这条过法，而全库没有一处让它成真）`)
  for (const gate of deadGates.slice(0, 8)) console.log(`  · ${gate.place} 往${gate.direction}：${gate.spelled}`)
}

// “设了没人读”现在必须为零：多出来的就是一条只记账、不改变任何事的代价。
process.exitCode = dead.length ? 1 : 0
