// 石桥上的买路钱：付得起就得让付，付完路要开。
//
//   node checks/a1-bridge-toll.mjs
//
// 这条路是**主线从柳渡进城**的常规走法（不是支线专用）。试玩 48 和 50 两位玩家都报同一件事：
// 「点了『付过桥费』，屏幕上只有一句『用哪一样？』，没出现选钱物的菜单，再走还是被挡」。
// 所以这条检查要钉死三件事——缺一件，这条路就只剩"硬闯/猜谜"两种走法：
//   一、手上有铜币时，「付过桥费」点下去要出**选钱物的菜单**（不是空提示）；
//   二、选了铜币：手上少一枚、戈姆那边多一枚；
//   三、付完之后 `blocking(char:bridge_troll)` 不在了，往北能走。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const game = await createGame()
const problems = []
const lines = []
const say = text => lines.push(text)
const problem = text => problems.push(text)
const choices = state => game.handle({ op: 'choices', state }).choices ?? []
const choose = (state, idOrLabel) => {
  const list = choices(state)
  const choice = list.find(item => item.id === idOrLabel) ?? list.find(item => item.label === idOrLabel)
  if (!choice) return null
  const answer = game.handle({ op: 'choose', state, choice: choice.id })
  if (answer?.error) throw new Error(answer.error)
  return answer
}
const facts = state => game.get(state).facts ?? []
// **`holder` 是「有没有」，`held` 才是「有几个」**（a3 核的）。
// 拿 holder 数数量，手上有 3 枚的人付掉 1 枚会被判成「没扣」——而引擎的语义是对的。
const count = (state, who) => game.get(state).numbers?.[`held(item:coin, ${who})`] ?? 0

let state = game.newGame(371)
{
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, 'loc:bridge_mid')
  fresh.ui = { mode: 'walk' }
  state = game.add(fresh)
}

const before = count(state, 'player')
if (before < 1) problem(`开局手上没有铜币（${before} 枚）——这条检查没法往下走`)

// 一、走到菜单：打开戈姆 → 对付 → 点「付过桥费」
{
  const troll = choose(state, 'open:char:bridge_troll')
  if (!troll) problem('一：桥上屏上没有戈姆')
  else {
    state = troll.state
    const fight = choose(state, 'm:0')
    if (!fight) problem(`一：戈姆的菜单里没有「对付」：${choices(state).map(item => item.label).join(' / ')}`)
    else {
      state = fight.state
      const toll = choices(state).find(item => String(item.label).includes('付过桥费'))
      if (!toll) problem(`一：手里有 ${before} 枚铜币，却没有「付过桥费」这一项`)
      else {
        const answer = choose(state, toll.id)
        state = answer.state
        const picks = choices(state).map(item => String(item.label))
        if (!picks.some(label => label.includes('铜币'))) {
          problem(`一：点了「付过桥费」，选钱物的菜单里没有铜币（屏幕上只有「${answer.text ?? ''}」，下一屏是：${picks.join(' / ')}）`)
        } else {
          say(`一、手上有 ${before} 枚铜币：点「付过桥费」→ 出现选钱物的菜单（${picks.filter(label => label !== '取消').join('、')}）。`)
          // 二、三、选铜币
          const coin = choices(state).find(item => String(item.label).includes('铜币'))
          const paid = choose(state, coin.id)
          state = paid.state
          const after = count(state, 'player')
          const trollHas = count(state, 'char:bridge_troll')
          if (after !== before - 1) problem(`二：付了一枚，手上应该剩 ${before - 1} 枚，现在是 ${after} 枚`)
          else if (trollHas < 1) problem('二：手上少了一枚，戈姆那边没有多一枚——钱凭空没了')
          else say(`二、付出去一枚：手上 ${before} → ${after}，戈姆那边 ${trollHas} 枚。`)
          if (facts(state).some(fact => fact === 'blocking(char:bridge_troll)')) problem('三：钱付了，戈姆还挡着路')
          else if (!facts(state).some(fact => fact === 'at(char:bridge_troll, loc:bridge_mid)' || fact.startsWith('at(char:bridge_troll, '))) problem('三：钱付了、路开了，可戈姆不见了（他是让开，不是消失）')
          else say('三、付完路开了：`blocking` 不在了，戈姆还在桥上——他是让开。')
        }
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n买路钱这条走通了：有选项、钱真的扣、路真的开。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
