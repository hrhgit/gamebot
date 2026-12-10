import { readFileSync, readdirSync } from 'node:fs'
import { conditionReads, effectWrite } from '../content/model.mjs'
import { check as checkRules } from '../rules/match.mjs'

const root = new URL('../', import.meta.url)
function json(file) {
  const text = readFileSync(new URL(file, root), 'utf8').replace(/^\uFEFF/, '')
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new SyntaxError(`${file} 不是合法 JSON：${error.message}`, { cause: error })
  }
}
const list = (dir) => {
  try {
    return readdirSync(new URL(dir + '/', root), { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
      .map(entry => dir + '/' + entry.name).sort()
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

function index(rows, kind) {
  const result = new Map()
  for (const row of rows) {
    if (typeof row.id !== 'string' || !row.id.trim()) {
      throw new Error(kind + '缺少有效编号：' + row.id + (row.file ? '（' + row.file + '）' : ''))
    }
    const previous = result.get(row.id)
    if (previous) {
      const sources = [previous.file, row.file].filter(Boolean)
      throw new Error(kind + '的编号重复：' + row.id + (sources.length ? '（' + sources.join('、') + '）' : ''))
    }
    result.set(row.id, row)
  }
  return result
}

function menuIndex(roots) {
  const rows = []
  function add(menu) {
    rows.push(menu)
    const options = index(menu.options, '菜单 ' + menu.id + ' 里的选项' + (menu.file ? '（' + menu.file + '）' : ''))
    if (options.has('back')) throw new Error('back 是取消菜单的保留编号')
    for (const option of options.values()) {
      if (option.options) add({ id: option.menu, options: option.options, file: menu.file })
    }
  }
  roots.forEach(add)
  const menus = index(rows, '菜单')
  for (const { options } of rows) for (const { id, menu } of options) {
    if (menu !== undefined && !menus.has(menu)) throw new Error(id + ' 指向不存在的菜单 ' + menu)
  }
  return menus
}

function initialState(world, numbers, entities, stage) {
  const init = world.initial ?? {}
  return {
    facts: [],
    numbers: {
      ...Object.fromEntries(Object.entries(numbers.example_person.attributes).map(([id, value]) => [id + '(player)', value])),
      'health(player)': numbers.example_person.health,
      'collapse(player)': 0,
      ...init.numbers,
    },
    holders: { ...init.holders },
    places: {
      ...Object.fromEntries(entities.filter(row => row.at).map(({ id, at }) => [id, at])),
      ...init.places, player: world.start,
    },
    knownNames: [...new Set(init.knownNames)],
    knownThings: [...new Set(init.knownThings)],
    memory: init.memory ?? {},
    stage,
    ending: null,
  }
}

function initialKeys(view, entities, places) {
  const known = [...view.knownNames, ...entities.keys(), ...places.keys()]
  return [...new Set([
    ...view.facts.map(fact => effectWrite({ now: fact })),
    ...Object.keys(view.numbers).map(key => 'number:' + key),
    ...Object.entries(view.holders).filter(([, holder]) => holder != null).map(([id]) => 'holder:' + id),
    ...Object.keys(view.places).map(id => 'place:' + id),
    ...known.map(id => 'name:' + id),
    ...view.knownThings.map(id => 'thing:' + id),
    ...Object.entries(view.memory).flatMap(([who, entries]) => entries.map(entry => 'memory:' + who + '|' + (entry.saw ?? entry.said))),
  ])]
}

export function loadWorld() {
  const world = json('content/world.json')
  const story = json('records/story.json')
  const grammar = json('grammar/base.json')
  const numbers = json('numbers/base.json')
  const sources = [{ file: 'content/world.json', data: world }, ...list('content/parts').map(file => ({ file, data: json(file) }))]
  const collect = key => sources.flatMap(({ file, data }) => (data[key] ?? []).map(row => ({
    file, owner: data.owner ?? 'maintainer', ...row,
  })))
  const places = index(collect('places'), '地点')
  for (const place of places.values()) {
    const { recovery } = place
    if (recovery !== undefined && recovery !== true
        && (typeof recovery?.text !== 'string' || !recovery.text.trim()
          || (recovery.local !== undefined && typeof recovery.local !== 'boolean'))) {
      throw new Error(place.id + ' 的 recovery 须为 true 或含有非空 text 的对象，local 须为布尔值')
    }
  }
  const entities = index(collect('entities'), '对象')
  const stages = index(story.stages, '阶段')
  const stageOrder = new Map(story.stages.map(({ id }, order) => [id, order]))
  const endings = index(story.endings, '结局')
  const stage = world.stage ?? story.stages[0]?.id
  if (!places.has(world.start)) throw new Error('开局地点没有登记：' + world.start)
  if (!stages.has(stage)) throw new Error('开局阶段没有登记：' + stage)

  const menus = collect('menus')
  const menuById = menuIndex(menus)
  for (const row of [...places.values(), ...entities.values()]) {
    if (row.goLabel != null && (typeof row.goLabel !== 'string' || !row.goLabel.trim())) {
      throw new Error(row.file + ' · ' + row.id + ' 的 goLabel 须为非空字符串')
    }
    if (row.menu !== undefined && !menuById.has(row.menu)) throw new Error(row.id + ' 指向不存在的菜单 ' + row.menu)
    if (row.at !== undefined && !places.has(row.at)) throw new Error(row.id + ' 所在地点没有登记：' + row.at)
    const place = places.get(row.id), entity = entities.get(row.id)
    if (place && entity) throw new Error('地点与对象共用编号：' + row.id + '（' + place.file + '、' + entity.file + '）')
  }
  const ways = collect('ways')
  for (const way of ways) {
    if (!places.has(way.from) || !places.has(way.to)) throw new Error('道路两头都要是已登记的地点')
    if (way.length !== undefined && (!Number.isSafeInteger(way.length) || way.length < 1)) throw new Error('道路的 length 要是正整数')
  }
  const rules = collect('rules')
  index(rules, '规则')
  const events = collect('events').sort((a, b) => a.at - b.at)
  index(events, '定时事件')
  for (const event of events) {
    if (event.character !== 'player' &&
        (typeof event.character !== 'string' || !event.character.startsWith('char:') || !entities.has(event.character))) {
      throw new Error(event.file + ' · 定时事件 ' + event.id + ' 的 character 须为 player 或已登记的角色')
    }
    if (!Number.isSafeInteger(event.at) || event.at < 0) throw new Error(event.id + ' 的 at 要是非负整数')
    if (event.every !== undefined && (!Number.isSafeInteger(event.every) || event.every < 1)) {
      throw new Error(event.id + ' 的 every 要是正整数')
    }
    if (event.text_at !== undefined && !places.has(event.text_at)) {
      throw new Error(event.id + ' 的 text_at 要是已登记的地点')
    }
  }
  const names = [...index(collect('names'), '名字').values()].map(({ id, label }) => ({ id, label }))
  const blocks = collect('blocks')
  index(blocks, '内容块')
  const view = initialState(world, numbers, [...entities.values()], stage)
  const readers = collect('readers')
  readers.push({ id: 'world_navigation', file: 'engine/simulation.mjs', owner: 'maintainer',
    reads: ['place:player', ...[...entities.keys()].map(id => 'place:' + id), 'holder:*'] })
  readers.push({ id: 'player_recovery', file: 'engine/simulation.mjs', owner: 'maintainer',
    reads: ['number:health(player)', 'number:coins(player)'] })
  for (const row of [...places.values(), ...entities.values(), ...ways]) {
    const id = row.id ?? row.from + '/' + row.to
    const reads = [...new Set(['shown_when', 'needs'].flatMap(field => {
      try { return conditionReads(row[field]) }
      catch (cause) { throw new Error(row.file + ' · ' + id + ' · ' + field + '：' + cause.message, { cause }) }
    }))]
    if (reads.length) readers.push({ id: 'navigation:' + id, file: row.file, owner: row.owner, reads,
      ...(row.how === undefined || row.how === 'walk' ? { kind: 'navigation', shown_when: row.shown_when } : {}) })
  }
  const manifest = {
    version: 1, menus, rules, events, names, readers, blocks,
    characters: story.characters, initial: initialKeys({ ...view, facts: world.initial?.facts ?? [] }, entities, places),
    main: { stages: story.stages, endings: story.endings, truth: story.truth },
  }
  const map = {
    start: world.start,
    places: [...places.values()].map(({ id, name, area }) => ({ id, name, area })),
    ways: ways.map(({ from, to, dir, how, length, bend }) => ({ from, to, dir, how,
      ...(length !== undefined && { length }), ...(bend !== undefined && { bend }),
    })),
  }
  return {
    world, grammar, numbers, places, entities, stages, stageOrder, endings, menuById, ways, view, manifest, map,
    traits: Object.fromEntries([...entities].map(([id, row]) => [id, row.traits ?? []])),
    ruleReport: { rules: rules.map(rule => ({ id: rule.id, problems: checkRules([rule], grammar) })) },
  }
}
