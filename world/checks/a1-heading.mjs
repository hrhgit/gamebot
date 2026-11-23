// 洛德的许诺：他说「你要往哪儿去，说一句，我记下来」——那就得真的记。
//
//   node checks/a1-heading.mjs
//
// 世界里本来就有「打招呼 → 说自己往哪儿去」（`heading(player, 地方)`），但一直没有规则接。
// 这条检查走两拍：说一次，他记下；再见一次，他核对（记下的东西要有人翻）。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const game = await createGame()
const problems = []
const choices = state => game.handle({ op: 'choices', state }).choices ?? []
const choose = (state, idOrLabel) => {
  const list = choices(state)
  const choice = list.find(item => item.id === idOrLabel) ?? list.find(item => item.label === idOrLabel)
  if (!choice) throw new Error(`这一屏没有「${idOrLabel}」：${list.map(item => item.label).join(' | ')}`)
  const answer = game.handle({ op: 'choose', state, choice: choice.id })
  if (!answer || answer.error) throw new Error(`${idOrLabel}: ${answer?.error}`)
  return answer
}
const facts = state => game.get(state).facts ?? []
const has = (state, fact) => facts(state).some(item => item.includes(fact))

let state = game.newGame(5)
const fresh = game.get(state)
setValueFact(fresh, 'at', PLAYER, 'loc:castle_outer')
fresh.ui = { mode: 'walk' }
state = game.add(fresh)

// 说一次：跟洛德说自己要往哪儿去
let answer = choose(state, 'open:char:captain')
state = answer.state
answer = choose(state, 'm:0')
state = answer.state
answer = choose(state, 't:greet')
state = answer.state
const heading = choices(state).find(choice => choice.label.includes('往哪儿去'))
if (!heading) problems.push('跟洛德说话时没有「说自己往哪儿去」这个说法')
else {
  answer = choose(state, heading.id)
  state = answer.state
  const place = choices(state).find(choice => String(choice.id).startsWith('w0:loc:'))
  if (!place) problems.push('「说自己往哪儿去」展开后没有地方可选')
  else {
    answer = choose(state, place.id)
    if (!has(answer.state, 'captain_wrote_down_your_heading')) problems.push('说完要去哪儿，洛德没有记下来')
    if (!String(answer.text ?? '').includes('记下')) problems.push('洛德没有说「记下了」——玩家看不出他真记了')
    state = answer.state
  }
}

// 再见一次：他用自己的本子核对
{
  for (let i = 0; i < 4 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  let again = choose(state, 'open:char:captain')
  state = again.state
  again = choose(state, 'm:0')
  state = again.state
  again = choose(state, 't:greet')
  state = again.state
  const template = choices(state).find(choice => String(choice.id).startsWith('p:greet.where'))
  if (template) {
    again = choose(state, template.id)
    state = again.state
    const place = choices(state).find(choice => String(choice.id).startsWith('w0:'))
    if (place) {
      again = choose(state, place.id)
      if (!has(again.state, 'captain_checked_back_with_you')) problems.push('他记过之后再见，没有提起本子上那行字')
      if (!String(again.text ?? '').includes('本子')) problems.push('他核对时那句里没有本子——玩家不知道他在核对什么')
    }
  }
}

console.log(problems.length ? `问题 ${problems.length} 条：` : '洛德记下你要去的地方，下次再见会核对——两拍都走通。')
for (const problem of problems) console.log(`  · ${problem}`)
process.exitCode = problems.length ? 1 : 0
