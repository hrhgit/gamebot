import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').filter(Boolean).join(' / ')
}
choose(menu().find(c => c.id === 'open:char:child_ti').id)
choose(menu().find(c => c.label === '说话').id)
choose(menu().find(c => c.label === '问一问').id)
choose(menu().find(c => c.label === '问对方知不知道这件内情').id)
choose(menu().find(c => c.label === '小蒂').id)
console.log('内情：' + menu().map(c => c.label).join(' / '))
const flag = menu().find(c => c.label.includes('旗'))
console.log('旗：' + (flag ? choose(flag.id) : '没有这一条'))
