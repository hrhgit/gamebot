// 厨房后面那扇小铁门：锁着时东边过不去；拿到生锈的钥匙开了锁，就能从城·东南角楼那边进出。
import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const facts = () => game.get(state).facts
const here = () => (facts().find(f => f.startsWith('at(player,')) ?? '').replace('at(player, ', '').replace(')', '')
const jump = (to) => {
  const live = game.get(state)
  live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
  live.facts.push(`at(player, ${to})`, `been(player, ${to})`)
  if (live.at) live.at.player = to
}
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const pick = (re) => menu().find(c => re.test(String(c.label)))
const choose = (c) => {
  const r = game.handle({ op: 'choose', state, choice: c.id })
  if (r.state) state = r.state
  return r
}
const say = (out) => console.log(String(out.text ?? '').split('\n').join(' / '))
let bad = 0
const fail = (msg) => { console.log('✗ ' + msg); bad++ }

// 1. 锁着的时候：厨房门这一格能看见东边，但过不去
jump('loc:castle_kitchen_door')
const outLocked = pick(/往东走/)
if (!outLocked) fail('厨房门这一格没有往东走（看不到出口）')
else {
  const r = choose(outLocked)
  say(r)
  if (here() !== 'loc:castle_kitchen_door') fail('门锁着，人却出去了')
  if (!/锁着|锁眼/.test(String(r.text ?? ''))) fail('挡回来的话里没说自己过不去')
}

// 2. 去铁匠铺拿生锈的钥匙
jump('loc:forge')
const keyItem = menu().find(c => c.id === 'open:item:rusty_key')
if (!keyItem) fail('铁匠铺里没有那把钥匙')
else {
  choose(keyItem)
  const take = pick(/^拿起$/)
  if (!take) fail('钥匙打开了却没有拿起')
  else choose(take)
}
if (!facts().includes('holder(item:rusty_key, player)')) fail('没拿到生锈的钥匙')

// 3. 厨房门这边：打开侧门 → 用钥匙开锁
jump('loc:castle_kitchen_door')
const door = menu().find(c => c.id === 'open:item:lock')
if (!door) fail('厨房门这一格没有「城堡侧门」')
else {
  choose(door)
  const unlock = pick(/用钥匙开锁/)
  if (!unlock) fail('侧门没有「用钥匙开锁」：' + menu().map(c => c.label).join(' / '))
  else {
    choose(unlock)
    const keyChoice = pick(/生锈的钥匙/) ?? pick(/钥匙/)
    if (!keyChoice) fail('拿钥匙这一步没有钥匙可选：' + menu().map(c => c.label).join(' / '))
    else { const r = choose(keyChoice); say(r) }
  }
}
if (facts().includes('locked(item:lock)')) fail('开了锁，事实还是 locked')

// 3b. 从侧门的子菜单退出来
const cancel = pick(/^取消$/)
if (cancel) choose(cancel)

// 4. 现在东边应该走得出去
const outE2 = pick(/往东走/)
if (!outE2) fail('开了锁，厨房门还是没有往东走')
else {
  const r = choose(outE2)
  say(r)
  if (here() !== 'loc:city_corner_se') fail('东边开了，人却没出去（现在在 ' + here() + '）')
}

console.log(bad ? `${bad} 处不对` : '厨房小铁门：锁着挡住、开了能过，两头都走通了')
process.exit(bad ? 1 : 0)
