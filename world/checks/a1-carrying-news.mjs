// 「把村里的事讲给人听」算一次长进：嘴 +1 一次、脑子 +1 一次，涨的时候看得见。
//
//   node checks/a1-carrying-news.mjs
//
// 一、只查出一件事就说给布兰听：过一拍，嘴 +1，屏幕上有那句「念珠」。
// 二、同一件事再说一遍：不再涨（`grew(player, once: …)` 的锁）。
// 三、三件都查明白了再说：嘴不再重复给，脑子 +1，屏幕上有「同一件事」。
//
// 判据：**涨的必须是"做了什么"，不是"点了多少次"。** 同一件事讲第二遍不涨；三件凑齐才给脑子。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, addFact } from '../engine/model.mjs'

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
const numbers = state => game.get(state).numbers ?? {}
const attr = (state, name) => numbers(state)[`${name}(player)`] ?? 0
const setup = (seed, ...facts) => {
  let state = game.newGame(seed)
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, 'loc:chapel_altar')
  fresh.ui = { mode: 'walk' }
  for (const text of facts) addFact(fresh, text)
  return game.add(fresh)
}
// 讲完那一拍 + 之后两拍的文字都收进来：动作本身没有 event，成长规则挂在 tick 上，
// 旁白落在**动作那一拍**的同一段文字里（引擎把规则的 say 接在这一拍后面）。
const tellVillage = state => choose(state, '把村里这几天的事说给他听')
const waitOnce = state => choose(state, '在这儿站一会儿')
const collect = (state, first = '', count = 2) => {
  const lines = first ? [first] : []
  for (let i = 0; i < count; i++) {
    const step = waitOnce(state)
    state = step.state
    lines.push(step.text ?? '')
  }
  return { state, text: lines.join('\\n') }
}

// 一、只查出一件
{
  let state = setup(221, 'knows(player, secret:village_notice_lies)')
  const charm = attr(state, 'charm')
  const told = tellVillage(state)
  state = told.state
  const step = collect(state, told.text)
  state = step.state
  if (attr(state, 'charm') !== charm + 1) problems.push(`把村里的事讲给他听，嘴没有涨（${charm} → ${attr(state, 'charm')}）`)
  if (!/念珠/.test(step.text ?? '')) problems.push('嘴涨了，但屏幕上没有那句看得见的话')
  console.log(`一、讲一次：嘴 ${charm} → ${attr(state, 'charm')}`)

  // 二、同一件事再说一遍
  const again = tellVillage(state)
  state = collect(again.state, again.text).state
  if (attr(state, 'charm') !== charm + 1) problems.push('同一件事讲第二遍，嘴又涨了——`once` 的锁没生效')
  console.log(`二、再说一遍：嘴还是 ${attr(state, 'charm')}`)
}

// 三、三件都查明白了
{
  let state = setup(222, 'knows(player, secret:flag_taken)', 'knows(player, secret:village_notice_lies)', 'knows(player, secret:flag_other_version)')
  const charm = attr(state, 'charm')
  const wits = attr(state, 'wits')
  const told = tellVillage(state)
  state = told.state
  const step = collect(state, told.text)
  state = step.state
  if (attr(state, 'wits') !== wits + 1) problems.push(`三件都清楚、也说给他听了，脑子没有涨（${wits} → ${attr(state, 'wits')}）`)
  if (attr(state, 'charm') !== charm + 1) problems.push(`三件都清楚这一档，嘴没有跟着涨一次（${charm} → ${attr(state, 'charm')}）`)
  if (!/同一件事/.test(step.text ?? '')) problems.push('脑子涨了，但屏幕上没有那句「同一件事」')
  console.log(`三、三件齐了：嘴 ${charm} → ${attr(state, 'charm')}，脑子 ${wits} → ${attr(state, 'wits')}`)
}

// 四、只查出一件的人，脑子不该涨
{
  let state = setup(223, 'knows(player, secret:village_notice_lies)')
  const wits = attr(state, 'wits')
  const told = tellVillage(state)
  state = collect(told.state, told.text).state
  if (attr(state, 'wits') !== wits) problems.push('只查出一件事的人，脑子也涨了——三件凑齐那个条件没起作用')
  console.log(`四、只查出一件：脑子还是 ${attr(state, 'wits')}`)
}

if (problems.length) {
  console.log('\n还有这些没做到：')
  for (const item of problems) console.log(' -', item)
  process.exit(1)
}
console.log('\n把村里的事讲出去：嘴涨一次、脑子在三件凑齐时涨一次，都看得见。')
