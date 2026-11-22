// Bounded search over numbered player choices. Snapshots are used for comparison
// and branching only. Every branch starts at a real opening and uses its menu.
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { open } from '../../kit/lib.mjs'

const { values } = parseArgs({ options: {
  world: { type: 'string', default: 'fix' },
  seed: { type: 'string', multiple: true, default: ['1', '7'] },
  limit: { type: 'string', default: '12500' },
  out: { type: 'string' },
} })
const limit = Number(values.limit)
const seeds = values.seed.map(Number)
if (!['fix', 'play'].includes(values.world) || !Number.isSafeInteger(limit) || limit < 1 ||
    seeds.some(seed => !Number.isSafeInteger(seed))) throw new Error('无效的 world、limit 或 seed')

const { game, model } = await open(values.world)
const { PLAYER, whereIs, thingsAt, heldBy } = model
const here = state => whereIs(state, PLAYER)
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0, 22)
const incidentalFacts = /^(?:been|met|night|idle|last_)/
const incidentalNumbers = /^(?:(?:hour|day|step)\(world\)|idle\(|visits\(|waited\()/
const mechanics = state => [
  state.stage, state.ending,
  state.facts.filter(fact => !incidentalFacts.test(fact)).sort(),
  Object.entries(state.numbers).filter(([key]) => !incidentalNumbers.test(key)).sort(),
]
// Local state groups keep repeated walks and partial dialogue drafts from
// crowding out new places. Neither a group nor an unvisited id proves reachability.
const signature = state => hash([
  here(state), state.stage, state.ending, state.facts.includes('night(world)'),
  state.ui, heldBy(state, PLAYER).sort(),
  thingsAt(state, here(state)).sort(),
  state.facts.filter(f => /^knows\(player,|^(?:blocking|open|locked|paid|allowed|lit|dozing)\(/.test(f)).sort(),
])
const locations = new Map()
const people = new Map()
const items = new Map()
const findings = new Map()
const samples = {}
const counts = { states: 0, expanded: 0, choices: 0, cancels: 0, timeComparisons: 0 }
const record = (map, name, log) => { if (!map.has(name)) map.set(name, log) }
const serial = map => Object.fromEntries(map)

function inspectChoice(node, choice, result, after, log) {
  const before = node.state
  const frame = before.ui?.frames?.at(-1)
  const target = frame?.target ?? here(before)
  const category = `${target} | ${choice.label}`
  const answer = game.choicesOf(after)
  if (answer.mode !== 'walk' && !answer.choices.some(option => option.kind !== 'cancel')) {
    record(findings, `cancel-only | ${category}`, { ...log, text: result.text })
  }
  if (result.step && choice.id !== 'wait' && !choice.id.startsWith('move:') && !result.said) {
    counts.timeComparisons++
    const firstLine = result.text.split('\n')[0].replace(/^你/, '').replace(/。$/, '')
    if ((!result.text || firstLine === choice.label) &&
        JSON.stringify(mechanics(before)) === JSON.stringify(mechanics(after)) &&
        JSON.stringify(game.choicesOf(before)) === JSON.stringify(answer)) {
      record(findings, `time-only | ${category}`, { ...log, text: result.text, step: after.step })
    }
  }
  if (/这个选项(?:现在没用|没)了|\[object Object\]/.test(result.text)) {
    record(findings, `bad-choice | ${category}`, { ...log, text: result.text })
  }
  if (choice.kind === 'cancel') {
    counts.cancels++
    const same = JSON.stringify(before.ui) === JSON.stringify(after.ui) && here(before) === here(after)
    if (same) record(findings, `cancel-cycle | ${category}`, { ...log, text: result.text })
  }
  if (node.picks.length < 65 && (choice.kind === 'pick' || /^p:/.test(choice.id))) {
    const key = `${target} | ${choice.id.startsWith('pick:') ? frame?.then + ' | ' : ''}${choice.label}`
    samples[key] ??= { ...log, text: result.text }
  }
  return answer
}

for (const seed of seeds) {
  const start = game.handle({ op: 'new', seed })
  const root = game.get(start.state)
  const buckets = [[], [], [], []]
  const seen = new Set()
  const seenLocations = new Set()
  const menuShapes = new Map()
  function queue(state, answer, picks, tier) {
    const log = { seed, picks }
    const position = here(state)
    record(locations, position, log)
    for (const id of [...thingsAt(state, position), ...heldBy(state, PLAYER)]) {
      if (id !== PLAYER && game.world.isCharacter(id)) record(people, id, log)
      if (game.world.things.get(id)?.kind === 'item') record(items, id, log)
    }
    const frame = state.ui?.frames?.at(-1)
    if (frame?.kind === 'contents') {
      for (const choice of answer.choices) {
        if (choice.id.startsWith('take:')) record(items, choice.id.slice(5), log)
      }
    }
    if (frame?.kind === 'strategies') record(people, frame.target, log)
    const key = signature(state)
    if (seen.has(key)) return
    seen.add(key)
    counts.states++
    if (picks.length > 95) return
    // Branch deeply into at most two examples of each local menu shape.
    if (answer.mode !== 'walk') {
      const shape = JSON.stringify([position, state.stage, state.ui, answer.choices.map(option => option.id)])
      const uses = menuShapes.get(shape) ?? 0
      if (uses >= 2) return
      menuShapes.set(shape, uses + 1)
    }
    if (answer.mode === 'walk' && !seenLocations.has(position)) {
      seenLocations.add(position)
      tier = 3
    }
    buckets[tier].push({ state, answer, picks })
  }
  queue(root, game.choicesOf(root), [], 0)
  let used = 0
  while (used < limit && buckets.some(bucket => bucket.length)) {
    // Interleave exploration of roads, object interactions and dialogue.
    const preferred = counts.expanded % 11 === 0 ? 2 : counts.expanded % 3 === 0 ? 1 : 0
    const index = buckets[3].length ? 3 : buckets[preferred].length ? preferred : buckets.findIndex(bucket => bucket.length)
    const node = buckets[index].shift()
    counts.expanded++
    let moved = false
    for (const [i, choice] of node.answer.choices.entries()) {
      if (used >= limit) break
      if (node.answer.mode === 'talk' && node.answer.slot.index >= 2 && i > 2 && i < node.answer.choices.length - 1) continue
      used++
      counts.choices++
      const picks = [...node.picks, i + 1]
      const log = { seed, picks }
      try {
        const result = game.choose(node.state, choice.id)
        const after = game.get(result.state)
        const answer = inspectChoice(node, choice, result, after, log)
        if (here(after) !== here(node.state)) moved = true
        const tier = answer.mode === 'talk' ? 2 : answer.mode === 'menu' ? 1 : 0
        queue(after, answer, picks, tier)
      } catch (error) {
        record(findings, `error | ${here(node.state)} | ${choice.label}`, { ...log, error: error.message })
      }
    }
    // Check the direct escape surface. A blocked route with wait/actions
    // available is only a candidate, since a later state may open a route.
    if (!moved && used < limit && node.answer.mode === 'walk' && node.answer.choices.some(choice => choice.id.startsWith('move:'))) {
      record(findings, `no-immediate-exit | ${here(node.state)}`, { seed, picks: node.picks })
    }
  }
}

const report = {
  world: values.world, seeds, limitPerSeed: limit, ...counts,
  coverage: { places: locations.size, characters: people.size, items: items.size },
  unvisited: {
    places: game.world.places.filter(place => !locations.has(place.id)).map(place => place.id),
    characters: [...game.world.things.values()].filter(item => item.id !== PLAYER && item.kind === 'char' && !people.has(item.id)).map(item => item.id),
    items: game.world.items.filter(item => !items.has(item.id)).map(item => item.id),
  },
  findings: serial(findings), locations: serial(locations), people: serial(people), items: serial(items), samples,
}
const json = JSON.stringify(report, null, 2)
if (values.out) writeFileSync(values.out, json + '\n', 'utf8')
else console.log(json)
console.log(JSON.stringify({ ...counts, ...report.coverage, findings: findings.size }))
