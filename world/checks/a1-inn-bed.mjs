// 客栈后堂那张床：床板上一道一道的划痕，是老柯数日子数出来的。
//
//   node checks/a1-inn-bed.mjs
//
// 一、在客栈后堂打量那张床：划痕分几截、前深后浅，最近一截停在三十七道，第三十八道只有个刀尖的印子。
// 二、跟老柯说话：他说那是数日子的，划到三十七就没再划——「再往下数，就不是数日子，是等日子」。
//
// 判据：**一个人不说自己在数什么，只留下一排道道。** 玩家得先看见那排道道，
// 才有资格问出口；没看见就问，他也不会讲。（所以第二段的条件是"你数过了"。）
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
const back = state => {
  for (let i = 0; i < 8 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}

let state = game.newGame(341)
const fresh = game.get(state)
setValueFact(fresh, 'at', PLAYER, 'loc:inn_back')
fresh.ui = { mode: 'walk' }
state = game.add(fresh)

// 一、数那排道道
{
  const bed = choices(state).find(choice => String(choice.label).includes('床'))
  if (!bed) throw new Error(`后堂屏上没有那张床：${choices(state).map(choice => choice.label).join(' / ')}`)
  let current = choose(state, bed.id).state
  const look = choices(current).find(choice => String(choice.label) === '打量')
  if (!look) throw new Error(`那张床打不开也打量不了：${choices(current).map(choice => choice.label).join(' / ')}`)
  const answer = choose(current, look.id)
  state = back(answer.state)
  if (!has(state, 'you_counted_the_marks_on_the_bed(player)')) problems.push('一：打量了那张床，世界没有记下"他数过那排道道"')
  if (!/三十七/.test(answer.text ?? '')) problems.push('一：那段描写里没有「三十七」这道坎')
  else console.log('一、床板上那排道道：前深后浅、分了几截，最近一截停在三十七道，第三十八道只有个刀尖的印子。')
}

// 二、他没看见就问不出来
{
  let cold = game.newGame(342)
  const view = game.get(cold)
  setValueFact(view, 'at', PLAYER, 'loc:inn_back')
  view.ui = { mode: 'walk' }
  cold = game.add(view)
  let current = choose(cold, 'open:char:old_soldier').state
  for (const step of ['说话', 't:greet']) current = choose(current, step).state
  const template = choices(current).find(choice => String(choice.id).startsWith('p:'))
  if (template) current = choose(current, template.id).state
  const word = choices(current).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
  const answer = choose(current, word.id)
  if (has(back(answer.state), 'old_soldier_said_what_he_counted(char:old_soldier)')) problems.push('二：还没看过那排道道，他就自己讲了——先看见才有资格问')
}

// 三、数过之后问
{
  let current = choose(state, 'open:char:old_soldier').state
  for (const step of ['说话', 't:greet']) current = choose(current, step).state
  const template = choices(current).find(choice => String(choice.id).startsWith('p:'))
  if (template) current = choose(current, template.id).state
  const word = choices(current).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
  const answer = choose(current, word.id)
  state = back(answer.state)
  if (!has(state, 'old_soldier_said_what_he_counted(char:old_soldier)')) problems.push('三：数过那排道道再跟他说话，他没有讲那是数日子的')
  else if (!answer.text.includes('等日子')) problems.push(`三：他讲了，却没说出「再往下数，就不是数日子，是等日子」：${answer.text.split('\n').slice(1).join(' ')}`)
  else console.log('三、老柯：那是数日子的——王上睡下去那一夜划第一道，划到三十七就没再划。「再往下数，就不是数日子，是等日子。」')
}

if (problems.length) {
  console.log('\n还有这些没做到：')
  for (const item of problems) console.log(' -', item)
  process.exit(1)
}
console.log('\n一张床、一排道道：三十七这个数在世界里出现了两次，两个人各数了一遍。')
