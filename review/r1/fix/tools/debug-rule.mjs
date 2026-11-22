// 临时验证：结局之后，熟人说话会不会变。
import { createGame } from '../engine/game.mjs'
import { PLAYER, addFact, createState, worldView } from '../engine/model.mjs'
import { choose } from '../engine/rules.mjs'

const game = await createGame()
const state = createState(game.world, 1)
state.facts = state.facts.filter(fact => !fact.startsWith('stage(story:main'))
addFact(state, 'stage(story:main, stage:ending)')
addFact(state, 'ending(story:main, ending:king_wakes)')
state.numbers['stage_index(story:main)'] = 4
const traits = Object.fromEntries([...game.world.people, ...game.world.items, ...game.world.places].map(thing => [thing.id, thing.traits ?? []]))
const world = worldView(state, traits)

const lines = ['{greet: at(player, loc:wharf_jetty)}', '{greet: is(player, role:traveler)}']
for (const self of ['char:ferryman', 'char:smith', 'char:butcher', 'char:dog']) {
  for (const line of lines) {
    const result = choose(game.compiled.rules, self, { kind: 'heard', by: PLAYER, line }, world, game.world.grammar)
    console.log(self, line, '→', result?.id, JSON.stringify(result?.then?.[0]))
  }
}
const after = game.compiled.rules.filter(rule => rule.id.startsWith('after_king_wakes'))
console.log('编译进去的 after_king_wakes 规则：', after.map(rule => rule.id).join(', ') || '（没有）')
console.log('相关事实：', state.facts.filter(fact => fact.includes('ending(') || fact.includes('stage(')).join(' / '))
