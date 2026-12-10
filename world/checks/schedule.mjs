import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getChoices, play, start } from '../engine/simulation.mjs'

const grammar = JSON.parse(readFileSync(new URL('../grammar/base.json', import.meta.url), 'utf8'))
const gate = 'loc:gate'
const market = 'loc:market'
const clerk = 'char:clerk'
const gateReady = { fact: 'gate_ready' }
const world = {
  world: {}, grammar, traits: {},
  stageOrder: new Map([['opening', 0], ['travel', 1], ['resolution', 2]]),
  view: {
    stage: 'opening',
    facts: [], numbers: {}, holders: {}, places: { player: gate, [clerk]: gate },
    knownNames: [], knownThings: [], memory: {},
  },
  places: new Map([[gate, { id: gate, name: '城门', area: '城外', menu: 'menu:gate' }],
    [market, { id: market, name: '市集', area: '城内' }]]),
  entities: new Map([[clerk, { id: clerk, name: '文书' }]]),
  menuById: new Map([['menu:gate', { options: [] }]]),
  ways: [
    { from: gate, to: market, how: 'walk', length: 4, changes: [{ now: 'gate_ready' }, { stage: 'resolution' }] },
    { from: market, to: gate, how: 'walk', length: 5, changes: [{ stage: 'travel' }] },
  ],
  manifest: {
    names: [], rules: [], events: [
      { id: 'gate_narration', character: 'player', at: 0, text_at: gate, text: '城门上的旗子卷了起来。', then: [] },
      { id: 'ring_at_start', character: 'player', at: 0, every: 9, text_at: market,
        text: '市集的钟响了一声。', then: [{ add: 'bells', by: 1 }] },
      { id: 'repeat', character: clerk, at: 2, every: 3, if: gateReady, then: [{ add: 'visits', by: 1 }] },
      { id: 'only_once', character: clerk, at: 2, if: gateReady, text_at: market,
        text: '市集收到一封信。', then: [{ add: 'letters', by: 1 }] },
    ],
  },
}

function select(state, id) {
  const entry = getChoices(world, state, {}).find(row => row.choice.id === id)
  assert(entry, '选择必须在局面中可见：' + id)
  const result = play(world, state, entry, {}, {})
  assert(!result.error, result.error)
  return result
}

const opening = start(world, 1, {})
assert.deepEqual(opening.log.contentIds, ['gate_narration', 'ring_at_start'])
assert.deepEqual(opening.log.text, ['城门上的旗子卷了起来。'])
const menu = select(opening.state, 'open:' + gate)
const back = select(menu.state, 'back')
assert.equal(back.state.time, 0)
assert.deepEqual(back.log.contentIds, [])

const trip = select(back.state, 'go:' + market)
assert.equal(trip.state.time, 4)
assert.equal(trip.state.view.stage, 'resolution')
assert.deepEqual(trip.log.contentIds, ['only_once'])
assert(trip.log.text.includes('市集收到一封信。'))
assert.equal(trip.state.view.numbers['letters(player)'], 1)
assert.equal(trip.state.view.numbers['visits(player)'], undefined)

const home = select(trip.state, 'go:' + gate)
assert.equal(home.state.time, 9)
assert.equal(home.state.view.stage, 'resolution')
assert.deepEqual(home.log.contentIds, ['repeat', 'repeat', 'ring_at_start'])
assert.equal(home.state.view.numbers['visits(player)'], 2)
assert.equal(home.state.view.numbers['letters(player)'], 1)
assert.equal(home.state.view.numbers['bells(player)'], 2)
assert(!home.log.text.includes('市集的钟响了一声。'))
assert.deepEqual(home.log.direct, [{ move: 'player', to: gate }])
assert.deepEqual(select(trip.state, 'go:' + gate), home)
console.log('定时事件通过：第 0 拍、长途跨过多个时点、跳过不满足条件的周期、一次性延后、地点旁白、阶段推进和重放。')
