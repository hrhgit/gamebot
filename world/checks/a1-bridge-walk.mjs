// 石桥买路钱——**按玩家的走法**：从开局走到被挡住的桥南，再从那一屏付钱。
//
//   node checks/a1-bridge-walk.mjs
//
// 为什么单独一条（a1-bridge-toll 已经覆盖了"同格"那条）：试玩 48、50、51 三次撞到的都不是那条。
// 玩家是这样到的——往北走、被挡住；这时他在 `loc:bridge_span_s`，戈姆在 `loc:bridge_mid`，
// **不在同一格**。屏幕上给的是四条办法（付过桥费 / 猜谜语 / 讲道理 / 硬闯）。
// 选「付过桥费」如果只出「用哪一样？／戈姆走开了。」，那就付不了、也过不去。
//
// 判据：**检查里允许瞬移，玩家就永远走不到你验的那个状态。** 这条用 `openGame()` 真走，
// 不用 `setValueFact` 把人挪过去。
import { openGame } from './kit/index.mjs'

const game = await openGame()
const problems = []
const lines = []
const say = text => lines.push(text)
const problem = text => problems.push(text)
const where = state => game.view(state).location
const facts = state => game.view(state).facts ?? []
const menu = state => game.choices(state).choices

const pick = (state, test) => menu(state).find(choice => test(String(choice.label)))
const select = (state, id) => game.select(state, id).state

let state = game.start(381).state
if (!state) { console.log('开不了局'); process.exit(2) }

// 一、从开局走到"被挡住"的那一屏
{
  let reached = false
  for (let i = 0; i < 400; i++) {
    if (where(state) === 'loc:bridge_span_s' || where(state) === 'loc:bridge_mid') { reached = true; break }
    const trip = game.go(state, 'loc:bridge_mid')
    state = trip.state
    if (trip.next) { reached = true; break }
    if (where(state) === 'loc:bridge_span_s' || where(state) === 'loc:bridge_mid') { reached = true; break }
    if (trip.steps?.length) continue
    break
  }
  if (!reached) problem(`一：走不到桥南，停在 ${where(state)}`)
  else {
    const toll = pick(state, label => label.includes('付过桥费'))
    if (!toll) problem(`一：被挡住的那一屏没有「付过桥费」：${menu(state).map(choice => choice.label).join(' / ')}`)
    else {
      const before = facts(state).filter(fact => fact === 'holder(item:coin, player)').length
      say(`一、玩家走到 ${where(state)} 被挡住：那一屏有「付过桥费」（手上 ${before} 枚铜币）。`)
      // 二、点它，看有没有选钱物的菜单
      const answer = game.select(state, toll.id)
      const next = answer.state
      const picks = menu(next).map(choice => String(choice.label))
      if (!picks.some(label => label.includes('铜币'))) {
        problem(`二：被挡住时点「付过桥费」，选钱物的菜单是空的（屏幕上只有「${String(answer.text ?? '').replace(/\n/g, ' ')}」）——玩家付不了，也过不去`)
      } else {
        say('二、点「付过桥费」：出现选钱物的菜单。')
        const coin = menu(next).find(choice => String(choice.label).includes('铜币'))
        const paid = game.select(next, coin.id)
        const trollHas = facts(paid.state).some(fact => fact === 'holder(item:coin, char:bridge_troll)')
        const stillBlocking = facts(paid.state).some(fact => fact === 'blocking(char:bridge_troll)')
        if (!trollHas) problem('三：付了，戈姆那边没有多一枚——钱凭空没了')
        else if (stillBlocking) problem('三：钱付了，戈姆还挡着路')
        else say('三、付掉一枚：戈姆收下了，路开了。')
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n照玩家的走法：被挡住那一屏付得了钱，钱扣了，路开了。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
