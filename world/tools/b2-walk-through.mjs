// 实际走法复走：全程一步一步走（路用引擎自己的地图算），不走传送。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, hasFact } from '../engine/model.mjs'

const game = await createGame()
let state = game.newGame(17)
const problems = []
const note = (ok, why) => { if (!ok) problems.push(why) }
const menu = () => game.handle({ op: 'choices', state }).choices ?? []
const click = id => { state = game.handle({ op: 'choose', state, choice: id }).state }
const label = text => menu().find(o => o.label === text)
const has = fact => hasFact(game.get(state), fact)
const at = who => {
  const one = game.get(state).facts.find(f => f.startsWith(`at(${who}, `))
  return one ? one.slice(`at(${who}, `.length, -1) : '（不在任何地方）'
}
const escape = () => { while (menu().some(o => o.id === 'cancel')) click('cancel') }
const send = place => { const fresh = game.get(state); setValueFact(fresh, 'at', PLAYER, place); state = game.add(fresh) }
const open = who => {
  const one = menu().find(o => String(o.id) === `open:${who}`)
  if (!one) { problems.push(`${who} 不在这儿：` + menu().map(o => o.label).join('/')); return false }
  click(one.id); return true
}

// 引擎的地图：id → 出口
const exitsOf = id => Object.entries(game.world.things.get(id)?.exits ?? {}).map(([dir, target]) => [dir, typeof target === 'string' ? target : target.to])
const route = (from, to) => {
  const queue = [[from, []]]; const seen = new Set([from])
  while (queue.length) {
    const [here, sofar] = queue.shift()
    if (here === to) return sofar
    for (const [dir, target] of exitsOf(here)) {
      if (!target || seen.has(target)) continue
      seen.add(target); queue.push([target, [...sofar, dir]])
    }
  }
  return null
}
const clearObstacle = () => {
  // 路上可能站着一个拦路的人：先打开他，点一样不是说话/给东西/打量的动作，再退出来
  const blocker = menu().find(o => String(o.id).startsWith('open:char:'))
  if (blocker) {
    click(blocker.id)
    const act = menu().find(o => String(o.id).startsWith('m:') && !['m:0', 'm:1', 'm:2'].includes(String(o.id)))
    if (act) click(act.id)
    escape()
    if (menu().some(o => String(o.id).startsWith('move:'))) return true
  }
  for (let tries = 0; tries < 4; tries++) {
    const one = menu().find(o => o.label.startsWith('付过桥费')) ?? menu().find(o => String(o.id) === 'm:1') ?? menu().find(o => String(o.id).startsWith('p:'))
    if (!one) break
    click(one.id)
    const item = menu().find(o => String(o.label).includes('铜币'))
    if (item) click(item.id)
  }
  escape()
}
const goTo = (placeId) => {
  const dirs = route(at('player'), placeId)
  if (!dirs) { problems.push('地图上走不到 ' + placeId); return false }
  for (const dir of dirs) {
    let one = menu().find(o => String(o.id) === `move:${dir}`)
    if (!one) { clearObstacle(); one = menu().find(o => String(o.id) === `move:${dir}`) }
    if (!one) { problems.push(`走不动：${dir}（这一屏 ${menu().map(o => o.label).join('/')}）`); return false }
    click(one.id)
  }
  return true
}

// 主线会把城堡门放行；这里从"玩家已经进了外庭"开始（进门那段是主线的活）
send('loc:castle_outer')
const enter = game.get(state); enter.facts.push('castle_gate_passed(player)'); state = game.add(enter)

open('char:captain')
const ask = menu().find(o => String(o.id) === 'm:3')
note(Boolean(ask), '洛德菜单里没有名册那一项')
if (ask) { click(ask.id); note(has('holder(item:roster_page, player)'), '**他嘴上给了名册，玩家手上却没有那页纸**'); escape() }

goTo('loc:pinewood_hollow')
note(at('char:deserter') === 'loc:pinewood_hollow', `走到洼地时他不在（在 ${at('char:deserter')}）`)
open('char:deserter')
for (let round = 0; round < 10 && !has('wals_trusts(player)'); round++) {
  const feed = label('把吃的放在他脚边，不看他')
  const sit = label('在离他三步的地方坐下来')
  if (feed) click(feed.id); else if (sit) click(sit.id); else break
  escape(); open('char:deserter')
}
note(has('wals_trusts(player)'), '喂面包 + 坐下之后他仍没信你')
const showPage = label('把这一页纸递给他看')
note(Boolean(showPage), '**手里有名册页，却没有「把这一页纸递给他看」**')
if (showPage) { click(showPage.id); note(has('wals_saw_his_name(player)'), '递了纸，他没看见那一行'); escape() }

goTo('loc:castle_outer')
open('char:captain')
const tell = label('说林子里住着一个人')
note(Boolean(tell), '**有信任、也去过林子，洛德却没有「说林子里住着一个人」**')
if (tell) { click(tell.id); escape() }
open('char:captain')
const point = label('把洼地指给他')
if (point) { click(point.id); escape() }
for (let beat = 0; beat < 14 && at('char:deserter') !== 'loc:castle_outer'; beat++) {
  const wait = menu().find(o => String(o.id) === 'wait')
  if (wait) click(wait.id); else break
}
note(at('char:deserter') === 'loc:castle_outer', `告发之后人没被带回来（在 ${at('char:deserter')}）`)
open('char:captain')
note(has('holder(item:captain_note, player)'), '**人被带回来了，队长却没把字条给玩家**')
escape()

goTo('loc:queen_chamber_door')
open('char:queen')
const giveEntry = label('给东西')
if (giveEntry) {
  click(giveEntry.id)
  const item = menu().find(o => String(o.label).includes('字条'))
  if (item) click(item.id)
  else problems.push('给东西里挑不到字条：' + menu().map(o => o.label).join('/'))
} else problems.push('王后那儿没有「给东西」')
escape()
note(has('queen_lets_you_in(player)'), '**把队长的字条给了门口，门还是没开**')
goTo('loc:king_chamber')
note(at('player') === 'loc:king_chamber', `门开了却进不去（玩家在 ${at('player')}）`)

console.log('=== 一步一步走完 ===')
console.log('名册页在手上：' + has('holder(item:roster_page, player)'))
console.log('他看见了那一行：' + has('wals_saw_his_name(player)'))
console.log('字条在手上：' + has('holder(item:captain_note, player)'))
console.log('王后放行：' + has('queen_lets_you_in(player)'))
console.log('玩家最后在：' + at('player'))
console.log(problems.length ? '\n问题：\n  · ' + problems.join('\n  · ') : '\n没有发现问题。')
