import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:inn)', 'knows(player, secret:flag_taken)', 'told_flag_other_version(char:innkeeper)')
if (live.at) live.at.player = 'loc:inn'
const look = () => {
  const menu = game.handle({ op: 'choices', state }).choices ?? []
  const open = menu.find(c => c.id === 'open:char:innkeeper')
  if (!open) return '（她不在）'
  const o = game.handle({ op: 'choose', state, choice: open.id })
  if (o.state) state = o.state
  const m2 = game.handle({ op: 'choices', state }).choices ?? []
  const lookItem = m2.find(c => c.label === '打量')
  if (!lookItem) return '（没有打量）'
  const o2 = game.handle({ op: 'choose', state, choice: lookItem.id })
  if (o2.state) state = o2.state
  const cancel = (game.handle({ op: 'choices', state }).choices ?? []).find(c => c.id === 'cancel')
  if (cancel) { const c = game.handle({ op: 'choose', state, choice: cancel.id }); if (c.state) state = c.state }
  return String(o2.text ?? '').split('\n').filter(Boolean).join(' / ')
}
for (let i = 1; i <= 3; i++) {
  console.log(`第 ${i} 眼：` + (look() || '（没有字）'))
  const wish = game.get(state).facts.filter(f => f.startsWith('told_flag_the_cart') || f.startsWith('hands_told'))
  console.log('   锁：' + (wish.join(',') || '没设'))
}

