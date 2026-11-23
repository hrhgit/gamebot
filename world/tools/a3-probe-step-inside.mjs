import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:queen_chamber_door)', 'been(player, loc:queen_chamber_door)')
if (live.at) live.at.player = 'loc:queen_chamber_door'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const openDoor = () => {
  const door = menu().find(c => c.id === 'open:item:queen_door')
  if (!door) return null
  const out = game.handle({ op: 'choose', state, choice: door.id })
  if (out.state) state = out.state
  return out
}
openDoor()
console.log('没让开：' + menu().map(c => c.label).join(' / '))
game.get(state).facts.push('queen_lets_you_in(player)')
const wait = game.handle({ op: 'choose', state, choice: 'wait' })
if (wait.state) state = wait.state
openDoor()
console.log('让开之后：' + menu().map(c => c.label).join(' / '))
const step = menu().find(c => c.label === '推门进去')
if (!step) { console.log('没有这个动词'); process.exit(1) }
const out = game.handle({ op: 'choose', state, choice: step.id })
if (out.state) state = out.state
console.log('推门之后：' + String(out.text ?? '').split('\n').join(' / '))
console.log('脚下：' + game.get(state).facts.filter(f => f.startsWith('at(player,')).join(','))
