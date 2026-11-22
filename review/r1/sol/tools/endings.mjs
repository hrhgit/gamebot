// Follow the four existing ending routes from a frozen L19 checkpoint.
// The fix run loads exactly the checkpoint reached by the original choices,
// then runs the revised engine's normal choices without editing the snapshot.
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { open, replay } from '../../kit/lib.mjs'

const { values } = parseArgs({ options: {
  world: { type: 'string', default: 'play' },
  checkpoint: { type: 'string', default: 'sol/replays/L19-checkpoint.json' },
  out: { type: 'string' },
} })
const log = JSON.parse(readFileSync(values.checkpoint, 'utf8'))
const frozen = await open('play')
const route = replay(frozen.game, log)
if (route.broken !== null) throw new Error(`L19 原路在第 ${route.broken + 1} 项中断`)
const checkpoint = frozen.game.get(route.stateId)
const { game, model } = values.world === 'play' ? frozen : await open(values.world)
const { exitList, heldBy, whereIs, PLAYER } = model
const asResult = state => ({
  here: whereIs(state, PLAYER), tick: state.step, stage: state.stage, ending: state.ending,
  endingFacts: state.facts.filter(fact => fact.startsWith('ending(story:main, ')),
  knowledge: state.facts.filter(fact => fact.startsWith('knows(player, ')),
  sealHolder: model.holderOf(state, 'item:royal_seal'),
  held: heldBy(state, PLAYER).map(id => game.heldLabel(state, id)),
  asleep: state.facts.includes('asleep(char:king)'),
  paid: state.facts.includes('paid_off(player)'),
})

function branch(initial = checkpoint) {
  let current = game.add(initial)
  const actions = []
  const blockedEdges = new Set()
  const state = () => game.get(current)
  const options = () => game.handle({ op: 'choices', state: current })
  const here = () => whereIs(state(), PLAYER)
  function choose(choice) {
    const menu = options().choices
    const i = menu.findIndex(item => item.id === choice || item.label === choice)
    if (i < 0) throw new Error(`缺少选项 ${choice}（${menu.map(item => item.label).join('、')}）`)
    const selected = menu[i]
    const result = game.handle({ op: 'choose', state: current, choice: selected.id })
    current = result.state
    actions.push({ pick: i + 1, id: selected.id, label: selected.label, here: here(), text: result.text })
    return result
  }
  function leave() {
    for (let i = 0; i < 8 && options().mode !== 'walk'; i++) choose('cancel')
    if (options().mode !== 'walk') throw new Error('取消后仍在交互菜单')
  }
  function walkTo(goal) {
    leave()
    for (let step = 0; step < 160; step++) {
      const from = here()
      if (from === goal) return
      const queue = [{ loc: from, first: undefined }]
      const visited = new Set([from])
      let edge
      for (const node of queue) {
        if (node.loc === goal) { edge = node.first; break }
        for (const { direction, to } of exitList(game.world.things.get(node.loc))) {
          if (visited.has(to) || blockedEdges.has(`${node.loc}>${to}`)) continue
          visited.add(to)
          queue.push({ loc: to, first: node.first ?? { to, direction } })
        }
      }
      if (!edge) throw new Error(`已尝试的路里找不到从 ${from} 到 ${goal} 的路线`)
      choose(`move:${edge.direction}`)
      if (from === here()) {
        blockedEdges.add(`${from}>${edge.to}`)
        leave()
      }
    }
    throw new Error(`160 次移动内没有到达 ${goal}`)
  }
  function speak(person, draft) {
    leave()
    walkTo(whereIs(state(), person))
    choose(`open:${person}`)
    choose('说话')
    for (const choice of draft) choose(choice)
    leave()
  }
  function act(target, action) {
    leave()
    walkTo(whereIs(state(), target))
    choose(`open:${target}`)
    choose(action)
    leave()
  }
  return { state, options, choose, leave, walkTo, speak, act, actions }
}

const executions = {
  new_ruler(run) {
    // The seal gift is already part of the checkpoint. Can it be made again?
    run.speak('char:queen', ['t:request', 'p:request.give', 'w0:item:royal_seal'])
  },
  king_wakes(run) {
    run.speak('char:witch', ['t:ask', 'p:ask.know', 'w0:char:witch', 'w1:secret:ritual_cure'])
    run.act('item:silver_ring', '拿起')
    run.walkTo('loc:lake_shingle')
    run.choose('蹚过去')
    run.walkTo('loc:lake_island')
    run.choose('open:char:lake_spirit')
    run.choose('给东西')
    run.choose('pick:item:silver_ring')
  },
  secret_kept(run) {
    run.speak('char:old_priest', ['t:ask', 'p:ask.know', 'w0:char:old_priest', 'w1:secret:lake_bargain'])
    run.speak('char:steward', ['t:tell', 'p:tell.know', 'w0:player', 'w1:secret:kings_sleep'])
  },
  walked_away(run) {
    run.walkTo('loc:west_boundary')
  },
}
const proof = { world: values.world, seed: log.seed, prefixLength: log.picks.length, checkpoint: asResult(checkpoint), branches: {} }
for (const [name, execute] of Object.entries(executions)) {
  const run = branch()
  let error
  try { execute(run) } catch (cause) { error = cause.message }
  proof.branches[name] = { ...asResult(run.state()), error, picks: run.actions.map(action => action.pick), actions: run.actions }
}
const initialGift = route.texts.findIndex(text => text.includes('你把王印给了伊瑟。'))
if (initialGift > 0) {
  const preGift = replay(frozen.game, { ...log, picks: log.picks.slice(0, initialGift - 1) })
  const gift = branch(frozen.game.get(preGift.stateId))
  gift.choose('pick:item:royal_seal')
  proof.originalGift = { choiceNumber: initialGift, ...asResult(gift.state()), action: gift.actions[0] }
}

// Also find a route that can be followed wholly through the public API from
// the opening, for an ending-text regression check without a frozen snapshot.
const opening = branch(game.get(game.handle({ op: 'new', seed: log.seed }).state))
let firstOutcome
try {
  opening.walkTo('loc:wharf_jetty')
  opening.choose('open:char:ferryman')
  opening.choose('给东西')
  opening.choose('pick:item:coin')
  opening.walkTo('loc:west_boundary')
  firstOutcome = asResult(opening.state())
  executions.secret_kept(opening)
} catch (cause) {
  proof.fromOpeningError = cause.message
}
proof.fromOpening = { firstOutcome, final: asResult(opening.state()), actions: opening.actions }
if (values.out) writeFileSync(values.out, JSON.stringify(proof, null, 2) + '\n')
console.log(JSON.stringify(Object.fromEntries(Object.entries(proof.branches).map(([name, { actions, picks, ...result }]) =>
  [name, { ...result, choices: picks.length }]))))
