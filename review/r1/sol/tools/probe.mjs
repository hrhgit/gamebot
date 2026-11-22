// Targeted replays for the known issues. Search uses only actual choices.
import { writeFileSync } from 'node:fs'
import { open } from '../../kit/lib.mjs'

const world = process.argv[2] ?? 'fix'
const pass = process.argv[3] ?? 'before'
const { game, model, drawMap } = await open(world)
const { PLAYER, whereIs, heldBy, heldCount } = model
const start = () => ({ state: game.get(game.handle({ op: 'new', seed: 1 }).state), picks: [], text: '' })
const scene = run => game.choicesOf(run.state)
const match = (choice, key) => key instanceof RegExp ? key.test(choice.label) : choice.id === key || choice.label === key
function pick(run, key) {
  const choices = scene(run).choices
  const index = choices.findIndex(choice => match(choice, key))
  if (index < 0) throw new Error('无选项 ' + key + '，现有：' + choices.map(c => c.label).join('、'))
  const answer = game.choose(run.state, choices[index].id)
  return { state: game.get(answer.state), picks: [...run.picks, index + 1], text: answer.text, action: choices[index].label, step: answer.step }
}
const chain = (run, ...keys) => keys.reduce(pick, run)
const available = (run, key) => scene(run).choices.some(choice => match(choice, key))
const first = run => pick(run, scene(run).choices.find(choice => choice.kind !== 'cancel').id)
function reach(run, goal) {
  const queue = [run]
  const seen = new Set()
  while (queue.length && seen.size < 3500) {
    const next = queue.shift()
    const here = whereIs(next.state, PLAYER)
    const answer = scene(next)
    if (answer.mode === 'walk' && here === goal) return next
    const key = JSON.stringify([here, next.state.stage, next.state.numbers['hour(world)'], next.state.ui])
    if (seen.has(key)) continue
    seen.add(key)
    for (const choice of answer.choices) {
      if (choice.id.startsWith('move:') || choice.id === 'wait') queue.push(pick(next, choice.id))
    }
  }
  throw new Error('走不到 ' + goal)
}
function report(name, run) {
  const log = { seed: 1, picks: run.picks }
  writeFileSync(`sol/replays/${pass}-${name}.json`, JSON.stringify(log) + '\n')
  console.log(JSON.stringify({ name, ...log, text: run.text, step: run.step, tick: run.state.step,
    time: game.timeWord(run.state), here: whereIs(run.state, PLAYER),
    description: model.descOf(run.state, game.world.things.get(whereIs(run.state, PLAYER))),
    held: heldBy(run.state, PLAYER).map(id => game.heldLabel(run.state, id)),
    choices: scene(run).choices.map(c => [c.id, c.label]),
    ...(name === 'map' ? { map: drawMap(run.state, game.world) } : {}),
  }))
}
function audit(name, run) {
  try { report(name, run()) } catch (error) { console.log(JSON.stringify({ name, unavailable: error.message })) }
}
const child = () => pick(start(), 'open:char:child_ti')
const talk = (...keys) => chain(child(), '说话', ...keys)
const chapel = () => reach(start(), 'loc:chapel_altar')
audit('gift', () => chain(child(), '给东西', 'pick:item:coin'))
audit('refusal', () => chain(chapel(), 'open:char:old_priest', '给东西', 'pick:item:coin'))
audit('hatch', () => chain(chapel(), 'open:item:chapel_hatch', '看里面'))
audit('where', () => talk('t:ask', 'p:ask.where', 'w0:char:child_ti'))
audit('where-open', () => talk('t:ask', 'p:ask.where', 'w0:char:child_ti', 'w1:?'))
audit('insult', () => {
  const run = talk('t:insult', 'p:insult.b', 'w0:char:child_ti')
  return available(run, 'w1:mood:angry') ? pick(run, 'w1:mood:angry') : first(run)
})
audit('force', () => {
  const run = talk('t:threaten', 'p:threaten.force')
  return available(run, 'w0:item:coin') ? pick(run, 'w0:item:coin') : first(run)
})
audit('well', () => {
  const run = chain(reach(start(), 'loc:square_well'), 'open:item:village_well')
  return available(run, '打一桶水') ? pick(run, '打一桶水') : run
})
audit('count', () => chain(start(), 'open:player', 'hold:item:coin', '数一数'))
audit('fire', () => chain(reach(start(), 'loc:forge_hearth'), 'open:item:forge_fire', '烤烤手'))
audit('candle', () => chain(reach(chain(reach(start(), 'loc:chapel'), 'open:item:candle', '拿起'), 'loc:chapel_altar'), 'open:item:chapel_altar', /点.*蜡烛/))
audit('road', () => chain(start(), 'move:east', 'move:east', 'move:east', 'move:south', 'move:south'))
audit('dawn', () => pick(Array.from({ length: 21 }).reduce(run => pick(run, 'wait'), start()), 'move:north'))
audit('map', () => Array.from({ length: 12 }).reduce(run => pick(run, 'wait'), start()))
audit('pipe-next-day', () => reach(Array.from({ length: 22 }).reduce(run => pick(run, 'wait'), start()), 'loc:east_lane_south'))
audit('inventory', () => pick(start(), 'open:player'))
audit('pet', () => chain(reach(start(), 'loc:wharf'), 'open:char:dog', /摸/))
audit('pet-frog', () => chain(reach(start(), 'loc:swamp_mire'), 'open:char:swamp_frog', /摸/))
audit('promise', () => {
  const run = talk('t:promise', 'p:promise.give')
  return available(run, 'w0:item:bread') ? pick(run, 'w0:item:bread') : first(run)
})
audit('confirm', () => {
  let run = chain(chapel(), 'open:char:old_priest', '说话', 't:request')
  while (scene(run).mode === 'talk') run = pick(run, scene(run).choices[0].id)
  return run
})
const torch = () => chain(reach(start(), 'loc:pinewood_camp'), 'open:item:torch', '拿起')
const wolf = () => {
  const run = reach(torch(), 'loc:pinewood_1')
  return chain(run, 'move:south', '举起火把吓退它')
}
audit('wolf', () => wolf())
audit('wolf-revisit', () => pick(wolf(), 'move:south'))
audit('wolf-give', () => {
  const run = pick(wolf(), 'move:south')
  return available(run, 'open:char:grey_wolf')
    ? chain(run, 'open:char:grey_wolf', '给东西', 'pick:item:torch') : run
})
audit('wolf-bait', () => chain(reach(start(), 'loc:pinewood_1'), 'move:south', '扔点吃的引开它'))
audit('wolf-back', () => chain(reach(start(), 'loc:pinewood_1'), 'move:south', '不转身，慢慢退开'))

function rowing() {
  const run = reach(start(), 'loc:wharf_jetty')
  let next = chain(run, 'open:item:ferry_boat', '自己划过去')
  while (!/你划过去了|但你过去了/.test(next.text) && next.picks.length < run.picks.length + 9) next = pick(next, '自己划过去')
  return next
}
audit('rowing', rowing)
audit('wade', () => {
  let run = rowing()
  if (scene(run).mode !== 'walk') run = pick(run, 'cancel')
  if (whereIs(run.state, PLAYER) === 'loc:wharf_jetty') run = pick(run, 'move:east')
  run = chain(reach(run, 'loc:lake_shingle'), '蹚过去')
  for (let trial = 1; trial < 8 && !/踏上干地|蹚过去了/.test(run.text); trial++) run = pick(run, '蹚过去')
  return run
})
audit('fee', () => chain(reach(start(), 'loc:wharf_jetty'), 'open:char:ferryman', '给东西', 'pick:item:coin', 'cancel', 'move:east'))
audit('net', () => {
  const hut = reach(start(), 'loc:fisher_hut')
  let run = chain(hut, 'open:item:fishing_net', '拿起')
  for (let i = 0; i < 20 && !available(run, 'open:char:fisherman'); i++) run = pick(run, 'wait')
  return chain(run, 'open:char:fisherman', '给东西', 'pick:item:fishing_net',
    '说话', 't:ask', 'p:ask.want', 'w0:char:fisherman', 'w1:item:fishing_net')
})
