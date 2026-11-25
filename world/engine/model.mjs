// 世界模型：把 data/world 的内容整理成“东西”（人、物品、地方），
// 再把一份世界状态建起来：事实、数、记忆、玩家在哪儿、菜单/对话开到哪一级。
//
// 世界状态就是 rules/base.json 的 world_example 那个形状，再加几样引擎自己要记的：
//   { seed, step, dice, facts: [字符串], numbers: {"名字(谁)": 数}, memory: {谁: [...]},
//     ui: {mode, ...}, stage, idle, seen: {...} }

export const PLAYER = 'player'

const BOOLEAN_FACTS = new Set(['open', 'locked', 'blocking', 'dozing', 'dead', 'asleep', 'found', 'lit', 'awake'])
const VALUE_FACTS = new Set(['at', 'holder'])

// ---------- 事实 ----------

export const hasFact = (state, text) => state.facts.includes(text)

export function addFact(state, text) {
  if (!state.facts.includes(text)) state.facts.push(text)
}

export function removeFact(state, text) {
  if (state.facts.includes(text)) state.facts = state.facts.filter(fact => fact !== text)
}

/** 把一类“只有一个值”的事实（at、holder）改成新值。 */
export function setValueFact(state, name, id, value) {
  const prefix = `${name}(${id}, `
  state.facts = state.facts.filter(fact => !fact.startsWith(prefix))
  if (value !== null && value !== undefined) state.facts.push(`${prefix}${value})`)
}

export function valueFact(state, name, id) {
  const prefix = `${name}(${id}, `
  const found = state.facts.find(fact => fact.startsWith(prefix))
  return found ? found.slice(prefix.length, -1) : null
}

/** 开/关一类真假事实（open、locked、blocking……）。 */
export function setFlag(state, name, id, on) {
  const text = `${name}(${id})`
  if (on) addFact(state, text)
  else removeFact(state, text)
}

export const whereIs = (state, id) => valueFact(state, 'at', id)
export const holderOf = (state, id) => valueFact(state, 'holder', id)

/** 一条出口通向哪里。出口可以写成字符串，也可以写成 { to, gate, blocked }。 */
export function exitTarget(place, direction) {
  const raw = place?.exits?.[direction]
  if (!raw) return null
  return typeof raw === 'string' ? raw : raw.to ?? null
}

export function exitList(place) {
  return Object.keys(place?.exits ?? {})
    .map(direction => ({ direction, to: exitTarget(place, direction) }))
    .filter(exit => exit.to)
}

/** 在某处的所有东西（人、物品都算）。 */
export function thingsAt(state, location) {
  const found = []
  for (const fact of state.facts) {
    if (!fact.startsWith('at(')) continue
    const inner = fact.slice(3, -1)
    const at = inner.lastIndexOf(', ')
    if (at < 0) continue
    if (inner.slice(at + 2) === location) found.push(inner.slice(0, at))
  }
  return found
}

export function heldBy(state, who) {
  const suffix = `, ${who})`
  return state.facts
    .filter(fact => fact.startsWith('holder(') && fact.endsWith(suffix))
    .map(fact => fact.slice('holder('.length, -suffix.length))
}

/**
 * 某个人手上有几“个”这样东西。叠在一起的东西（铜币三枚）不是一件，
 * 给出去一次只该走一个——所以数量记在 `held(id, who)` 里，没记就退回数据里的 count。
 */
export function heldCount(state, id, who) {
  const key = `held(${id}, ${who})`
  if (typeof state.numbers[key] === 'number') return state.numbers[key]
  return 0
}

/** 一样东西总共几个（数据里的 count，没写就是 1）。 */
export function totalCount(world, id) {
  return Number(world.things.get(id)?.count ?? 1) || 1
}

// ---------- 世界 ----------

/**
 * 把 data、behaviors、numbers 整理成一份不变的世界内容。
 * things 里每一项：{ id, kind: 'char'|'item'|'loc', name, desc, traits, exits, ... }
 */
export function makeWorld(parts) {
  const { data, behaviors, numbers, grammar, story } = parts
  const things = new Map()

  for (const [id, place] of Object.entries(data.locations ?? {})) {
    // 数据里地方自己的 kind（road、village……）存成 placeKind，引擎的 kind 只区分 loc/char/item。
    things.set(id, { ...place, id, kind: 'loc', placeKind: place.kind, name: place.name ?? id, desc: place.desc ?? '', traits: place.traits ?? [], exits: place.exits ?? {}, tags: place.tags ?? [] })
  }
  for (const [id, person] of Object.entries(data.characters ?? {})) {
    things.set(id, { ...person, id, kind: 'char', name: person.name ?? id, desc: person.desc ?? '', traits: person.traits ?? ['person'] })
  }
  for (const [id, item] of Object.entries(data.items ?? {})) {
    things.set(id, { ...item, id, kind: 'item', name: item.name ?? id, desc: item.desc ?? '', traits: item.traits ?? [] })
  }
  things.set(PLAYER, { id: PLAYER, kind: 'char', name: data.player?.name ?? '你', desc: data.player?.desc ?? '一个路过的旅人', traits: ['person'], ...data.player })

  const list = [...things.values()]
  return {
    grammar, numbers, story, behaviors, data,
    things,
    people: list.filter(thing => thing.kind === 'char'),
    items: list.filter(thing => thing.kind === 'item'),
    places: list.filter(thing => thing.kind === 'loc'),
    /** 中文名。别人问起来、菜单上显示的都是它。不认识的 id 也尽量给个中文。 */
    name: id => (id === PLAYER
      ? (data.player?.name ?? '你')
      : things.get(id)?.name ?? data.names?.[id] ?? defaultWord(id)),
    /** role:/mood:/secret: 这类词的中文，data.names 里给。 */
    word: id => {
      // 是世界里的人/地方/东西，就用它的中文名（名字表里有的话优先用名字表）。
      const value = data.names?.[id]
      if (typeof value === 'object' && value !== null) return value.name ?? things.get(id)?.name ?? defaultWord(id)
      return value ?? things.get(id)?.name ?? defaultWord(id)
    },
    /**
     * 这个词能不能直接接在“觉得”后面。数据里可以写
     *   "mood:watchful": { "name": "盯着", "use": "verb" }
     * 明确指定；不写就按词形猜（带“着/了/在/把”的多半是动词短语）。
     */
    wordUse: id => {
      const value = data.names?.[id]
      if (typeof value === 'object' && value !== null && value.use) return value.use
      const word = typeof value === 'object' && value !== null ? value.name : value
      return /[着了把在]/.test(String(word ?? '')) ? 'verb' : 'adjective'
    },
    /** 主线阶段的中文名。 */
    stageName: id => story?.stages?.find(stage => stage.id === id)?.name ?? id,
    traits: id => things.get(id)?.traits ?? [],
    hasTrait: (id, trait) => (things.get(id)?.traits ?? []).includes(trait),
    // isPerson：能说话、能按规则反应的人（睡着的人、动物、鬼不算）。
    isPerson: id => id === PLAYER || (things.get(id)?.traits ?? []).includes('person'),
    // isCharacter：只要是个人（哪怕睡着、哪怕不会说话），界面上就不该把他列成“地上的东西”。
    isCharacter: id => id === PLAYER || things.get(id)?.kind === 'char',
    thingsWithTrait: trait => list.filter(thing => (thing.traits ?? []).includes(trait)),
  }
}

function defaultWord(id) {
  const [category, ...rest] = String(id).split(':')
  const name = rest.join(':')
  if (!name) return id
  return name.replace(/_/g, ' ')
}

/** 把角色的这些设定变成事实。 */
function seedFacts(world, state) {
  const add = text => addFact(state, text)
  const asList = value => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value])

  for (const person of world.people) {
    if (person.id === PLAYER) continue
    if (person.at) add(`at(${person.id}, ${person.at})`)
    for (const role of asList(person.is)) add(`is(${person.id}, ${role})`)
    for (const want of asList(person.wants)) add(`wants(${person.id}, ${want})`)
    for (const mood of asList(person.feels)) add(`feels(${person.id}, ${mood})`)
    // 怕的是“一件会发生的事”，不是心情：数据里写 `fears: ["dread:xxx"]`。
    for (const dread of asList(person.fears)) add(`fears(${person.id}, ${dread})`)
    for (const liked of asList(person.likes)) add(`likes(${person.id}, ${liked})`)
    for (const hated of asList(person.hates)) add(`not likes(${person.id}, ${hated})`)
    for (const secret of asList(person.knows)) add(`knows(${person.id}, ${secret})`)
    for (const fact of asList(person.facts)) add(fact)
  }

  for (const item of world.items) {
    if (item.holder) {
      add(`holder(${item.id}, ${item.holder})`)
      // 叠着的东西（铜币×3）要记住这个人手上有几个。
      const count = Number(item.count ?? 1) || 1
      if (count > 1) state.numbers[`held(${item.id}, ${item.holder})`] = count
    } else if (item.at) add(`at(${item.id}, ${item.at})`)
    const flags = item.state ?? {}
    for (const [name, value] of Object.entries(flags)) {
      if (BOOLEAN_FACTS.has(name)) {
        if (value) add(`${name}(${item.id})`)
      } else if (name === 'key' && value) {
        add(`key(${value}, ${item.id})`)
      }
    }
    for (const fact of asList(item.facts)) add(fact)
  }

  const playerRole = world.data.player?.is ?? 'role:traveler'
  for (const role of asList(playerRole)) add(`is(${PLAYER}, ${role})`)
  const startPlace = world.data.start ?? world.places[0]?.id
  add(`at(${PLAYER}, ${startPlace})`)
  add(`been(${PLAYER}, ${startPlace})`)
  state.numbers[`visits(${startPlace})`] = 1

  // 世界一开始就成立的事实（data/world 里 50_state.json 这类文件给的）。
  for (const fact of asList(world.data.facts)) {
    const text = String(fact).trim()
    if (!text) continue
    if (text.startsWith('not ')) removeFact(state, text.slice(4))
    else add(text)
  }
}

function seedNumbers(world, state) {
  const attributes = world.numbers.attributes ?? {}
  const resources = world.numbers.resources ?? {}
  const put = (who, values) => {
    for (const [name, value] of Object.entries(values ?? {})) state.numbers[`${name}(${who})`] = value
  }
  put(PLAYER, world.data.player?.attributes ?? world.numbers.example_person?.attributes)
  const playerHealth = world.data.player?.health ?? resources.health?.max ?? 10
  state.numbers[`health(${PLAYER})`] = playerHealth

  for (const person of world.people) {
    if (person.id === PLAYER) continue
    const values = {}
    for (const name of Object.keys(attributes)) values[name] = person.attributes?.[name] ?? 1
    put(person.id, values)
    state.numbers[`health(${person.id})`] = person.health ?? resources.health?.max ?? 10
  }
  for (const number of world.story?.state?.numbers ?? []) {
    state.numbers[`${number.name}(${number.of ?? 'story:main'})`] = 0
  }
  if (!state.numbers['idle(story:main)'] && state.numbers['idle(story:main)'] !== 0) state.numbers['idle(story:main)'] = 0
  // 世界的钟：开局是第一天早上八点。
  state.numbers['hour(world)'] = 8
  state.numbers['day(world)'] = 1
}

export function number(state, key) {
  const value = state.numbers[key]
  return typeof value === 'number' ? value : 0
}

/**
 * 一样东西（通常是一个地方）现在该显示哪段描写。
 * desc 可以是一句话或一个对象：
 *   { "first": "第一次看见的", "after": "后来再来看到的", "history": "来得多了，才知道的来历" }
 * 第 1 次读 first，第 2 次读 after，第 3 次起读 history（没写就退回 after）。
 */
// 没写夜景的地方，天黑时读这一句。它是“这一格没写夜景”的通知，不是哪一格的内容。
const NIGHT_FALLBACK = '天黑着，看不清。近处的东西只剩个形状。'

/**
 * 一样东西的**第二层**字（`text`）：只有第一次看不清、第二次才看清的那一段。
 *
 * 它和 `desc` 是同一件东西的两层，所以**同一道 `descWhen` 闸门要管两层**——
 * 不然会出现“人被带走了，第一层'她不在湖边'已经不出，第二层还在说'湖边有水声'”（b1 报的）。
 * 闸门关着的时候两层都是空，调用方退到名字/兜底句。
 */
export function textOf(state, thing) {
  if (!thing || typeof thing.text !== 'string') return ''
  if (typeof thing.descWhen === 'string' && thing.descWhen) {
    const negated = thing.descWhen.startsWith('not ')
    const fact = negated ? thing.descWhen.slice(4) : thing.descWhen
    if (hasFact(state, fact) === negated) return ''
  }
  return thing.text
}

export function descOf(state, thing) {
  if (!thing) return ''
  if (typeof thing.descWhen === 'string' && thing.descWhen) {
    const negated = thing.descWhen.startsWith('not ')
    const fact = negated ? thing.descWhen.slice(4) : thing.descWhen
    if (hasFact(state, fact) === negated) return ''
  }
  const desc = thing.desc
  if (!desc) return ''
  // 只认字符串。字段写错了（`desc.first` 写成对象、或者 desc 写成别的形状）时
  // 宁可少一句，也不要让玩家看见 “[object Object]”。
  const text = value => (typeof value === 'string' ? value : '')
  if (typeof desc === 'string') {
    // 描写写成一句话的地方：夜里也一样要“承认自己黑”，不然它会是主路上唯一一格白天的字。
    if (thing.kind === 'loc' && hasFact(state, 'night(world)')) return NIGHT_FALLBACK
    return desc
  }
  if (typeof desc !== 'object') return ''
  const hour = number(state, 'hour(world)')
  if (hour >= 19 && hour <= 20 && text(desc.dusk)) return desc.dusk
  // 夜里：这一段要是写了 `night`，就用它——**天黑的时候，白天的一切都该让位**。
  // 夜不是另一种访问次数，是另一种光，所以它排在 first/after/history 之前。
  if (hasFact(state, 'night(world)')) {
    const nightText = text(desc.night)
    if (nightText && (!thing.nightDescWhen || hasFact(state, thing.nightDescWhen))) return nightText
    // 这一格没写夜景：给一句兜底，让它承认自己黑，而不是假装没黑。
    // 只对“地方”生效——人和东西该是什么样还是什么样（半夜打量一个人，不会变成一片黑）。
    if (thing.kind === 'loc') return text(desc.night_default) || NIGHT_FALLBACK
  }
  // 有些日景只在第一晚前成立，例如夜里已经被拿走的东西。
  if (number(state, 'day(world)') > 1 && text(thing.afterFirstNight)) return thing.afterFirstNight
  const visits = number(state, `visits(${thing.id})`)
  if (visits >= 3) return text(desc.history) || text(desc.after) || text(desc.first)
  return (visits >= 2 ? text(desc.after) : text(desc.first)) || text(desc.after) || text(desc.first)
}

/** 玩家到了某个地方：记一次来过的次数。 */
export function arrive(state, placeId) {
  const key = `visits(${placeId})`
  state.numbers[key] = (state.numbers[key] ?? 0) + 1
  return state.numbers[key]
}

export function attribute(state, who, name) {
  return number(state, `${name}(${who})`)
}

/** 开一局。 */
export function createState(world, seed = 1) {
  const state = {
    seed: seed >>> 0,
    step: 0,
    dice: (seed >>> 0) || 1,
    facts: [],
    numbers: {},
    memory: {},
    ui: { mode: 'walk' },
    stage: world.story?.stages?.[0]?.id ?? 'rumor',
    idle: 0,
    last: '',
    ending: null,
    known: [],
    knownNames: {},
  }
  seedFacts(world, state)
  seedNumbers(world, state)
  const startStage = state.stage
  addFact(state, `stage(story:main, stage:${startStage})`)
  for (const person of world.people) if (person.id !== PLAYER) state.memory[person.id] = []
  state.memory[PLAYER] = []
  return state
}

/**
 * 玩家“说得出口”的范围：眼前的东西优先，然后是这一带的（同一个 area），
 * 最后是这一带通向的地方。世界有一百多个地点，说话的空不能把整张地图都摆出来。
 */
export function scopeOf(state, world) {
  const here = whereIs(state, PLAYER)
  const area = world.things.get(here)?.area
  const exits = exitList(world.things.get(here)).map(exit => exit.to)
  const hereThings = thingsAt(state, here).filter(id => id !== PLAYER)
  const held = heldBy(state, PLAYER)

  const order = ids => {
    const seen = new Set()
    return ids.filter(id => id && !seen.has(id) && seen.add(id))
  }
  const nearPlaces = order([here, ...exits])
  const areaPlaces = world.places.filter(place => place.area === area && !nearPlaces.includes(place.id)).map(place => place.id)

  const persons = order([
    ...hereThings.filter(id => world.isCharacter(id)),
    ...world.people.filter(person => person.id !== PLAYER && person.at && world.things.get(person.at)?.area === area).map(person => person.id),
  ])
  const items = order([
    ...held,
    ...hereThings.filter(id => !world.isCharacter(id)),
    ...world.items.filter(item => item.at && world.things.get(item.at)?.area === area).map(item => item.id),
  ])
  const places = order([...nearPlaces, ...areaPlaces])
  return { persons, items, places, here, area }
}

// ---------- 规则要用的世界视图 ----------

/** 规则、对话模块要看的“现在”：事实、数、记忆、性质。 */
export function worldView(state, traits) {
  return { traits, facts: state.facts, numbers: state.numbers, memory: state.memory, step: state.step }
}
