// 只验一件事：被王后赶开过一次（queen_had_you_watched）之后，门前还有没有能再敲的动词。
// 掷不出失败，就直接把事实塞进**当前**状态（`game.get(state)` 拿到的是活的那个，必须每次重新拿）。
import { createGame } from '../engine/game.mjs'

const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state

const here = () => game.get(state)
const put = (fact) => {
  const live = here()
  if (!live.facts.includes(fact)) live.facts.push(fact)
}
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])

// 挪到王后门前（探针专用）
{
  const live = here()
  live.facts = live.facts.filter(fact => !fact.startsWith('at(player,'))
  live.facts.push('at(player, loc:queen_chamber_door)')
  live.facts.push('been(player, loc:queen_chamber_door)')
  if (live.at) live.at.player = 'loc:queen_chamber_door'
}

function doorMenu(label) {
  const open = menu().find(choice => choice.id === 'open:char:queen')
  if (!open) { console.log(`${label}：门前没有王后——${menu().map(c => c.label).join(' / ')}`); return }
  const opened = game.handle({ op: 'choose', state, choice: open.id })
  if (opened.state) state = opened.state
  console.log(`${label}：${menu().map(c => c.label).join(' / ')}`)
  const cancel = menu().find(choice => choice.id === 'cancel')
  if (cancel) {
    const out = game.handle({ op: 'choose', state, choice: cancel.id })
    if (out.state) state = out.state
  }
}

doorMenu('刚站到门前')
put('queen_had_you_watched(player)')
const wait = game.handle({ op: 'choose', state, choice: 'wait' })
if (wait.state) state = wait.state
doorMenu('被赶开过一次之后')
// 点一下新动词，确认它真能出手
{
  const open = menu().find(choice => choice.id === 'open:char:queen')
  const opened = game.handle({ op: 'choose', state, choice: open.id })
  if (opened.state) state = opened.state
  const item = menu().find(choice => choice.label === '再敲一次这道门')
  if (!item) { console.log('点不到：菜单里没有这一项'); process.exit(1) }
  const out = game.handle({ op: 'choose', state, choice: item.id })
  if (out.state) state = out.state
  console.log('点过之后：' + String(out.text ?? '').split('\n').join(' / '))
  const cancel = menu().find(choice => choice.id === 'cancel')
  if (cancel) { const c = game.handle({ op: 'choose', state, choice: cancel.id }); if (c.state) state = c.state }
}
put('queen_will_hear_you_again(player)')
const wait2 = game.handle({ op: 'choose', state, choice: 'wait' })
if (wait2.state) state = wait2.state
doorMenu('她答应过再听一次之后')
