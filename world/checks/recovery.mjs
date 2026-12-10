import assert from 'node:assert/strict'
import { openGame, openPosition, walk } from './kit/index.mjs'
import { readStart } from './lib/starts.mjs'

const api = await openGame()
const opening = await openPosition(api, 1)
const view = position => position.menu.audit.view
const stat = (position, name) => view(position).numbers[name + '(player)']
const run = async (position, actions) => (await walk(api, position, actions)).position

function assertRecovery(before, after, destination) {
  assert.equal(view(after).places.player, destination)
  assert.equal(after.menu.mode, 'walk')
  assert.equal(after.menu.position.ending, null)
  assert.equal(stat(after, 'health'), 5)
  assert.equal(stat(after, 'collapse'), 1)
  assert.equal(stat(after, 'coins'), Math.max(stat(before, 'coins') - 1, 0))
  assert.match(after.record.text, /生命恢复到 5 点/)
  assert(after.record.changes.includes('number:collapse(player) = 1'))
  assert(!after.audit.changes.some(effect => effect.set === 'health' || effect.move === 'player'))
}

const step = { choice: 'step_forward', outcome: 'failure' }
const marsh = await run(opening, ['go:loc:marsh_edge', 'go:loc:marsh_deep', 'open:loc:marsh_deep',
  'look_bubbles', step, step, step])
assert.equal(stat(marsh, 'health'), 1)
assert.equal(stat(marsh, 'collapse'), 0)
const rescued = await run(marsh, [step])
assertRecovery(marsh, rescued, 'loc:marsh_edge')
assert.match(rescued.record.text, /泥刚才唱得很快/)
assert.deepEqual(view(await run(marsh, [step])), view(rescued))
assert.equal(stat(marsh, 'health'), 1)

const repeatFall = ['go:loc:marsh_deep', 'open:loc:marsh_deep', step, step]
const spent = await run(rescued, repeatFall)
assert.equal(stat(spent, 'coins'), 0)
const penniless = await run(spent, repeatFall)
assert.equal(stat(penniless, 'coins'), 0)
assert.equal(stat(penniless, 'collapse'), 3)
assert.doesNotMatch(penniless.record.text, /少了一枚铜板/)

const east = await run(opening, ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford',
  { choice: 'wade', outcome: 'partial' }, 'open:loc:east_landing'])
const back = { choice: 'wade_back', outcome: 'failure' }
const cold = await run(east, Array(7).fill(back))
assert.equal(stat(cold, 'health'), 1)
assertRecovery(cold, await run(cold, [back]), 'loc:road_north')
const wellRoute = readStart(api.root, 'well-water')
const descend = wellRoute.actions.findIndex(action => action.choice === 'descend')
assert(descend >= 0)
const aboveWell = await run(await openPosition(api, wellRoute.seed), wellRoute.actions.slice(0, descend))
const fall = { choice: 'descend', outcome: 'failure' }
const weary = await run(aboveWell, Array(stat(aboveWell, 'health') - 1).fill(fall))
const atWell = await run(weary, [fall])
assertRecovery(weary, atWell, 'loc:liudu_well')
assert.match(atWell.record.text, /你在井沿上醒过来/)

console.log('生命归零：沼泽醒在边缘并听到老呱，河东醒在官道，井台只在原地倒下时播放专用旁白。')