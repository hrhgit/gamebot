// 「把秘密卖个好价钱」：价由你知道多少决定，钱要看得见。
//
//   node checks/a1-secret-price.mjs
//
// 一、只知道「王上为什么睡」：原来的那条接住——三枚铜币，落 secret_kept，没有 paid_well。
// 二、还知道「湖边那笔账」：他自己重新掂量，说得出口的价钱不一样——十二枚铜币，
//     落 paid_well，结局照旧是 secret_kept（触发条件一个字没改）。
// 三、拿了钱之后再跟他打招呼：他提醒你「花的时候分开花」，只说一次。
//
// 判据：**钱要真的进背包**，不能只是嘴上说"我出得多"。数字在物品栏里看得见。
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
const facts = state => game.get(state).facts ?? []
const has = (state, fact) => facts(state).some(item => item.includes(fact))
const coins = state => (game.get(state).numbers ?? {})['held(item:coin, player)'] ?? 0
const back = state => {
  for (let i = 0; i < 8 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}
const setup = (seed, ...texts) => {
  let state = game.newGame(seed)
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, 'loc:castle_hall')
  fresh.ui = { mode: 'walk' }
  for (const text of texts) addFact(fresh, text)
  return game.add(fresh)
}
const tellKnow = (state, secret) => {
  let answer = choose(state, 'open:char:steward'); state = answer.state
  for (const step of ['说话', '说一下', 'p:tell.know', 'w0:player', `w1:${secret}`]) {
    answer = choose(state, step)
    state = answer.state
  }
  return { state: back(answer.state), text: answer.text ?? '' }
}
const greet = state => {
  let answer = choose(state, 'open:char:steward'); state = answer.state
  for (const step of ['说话', 't:greet']) {
    answer = choose(state, step)
    state = answer.state
  }
  const template = choices(state).find(choice => String(choice.id).startsWith('p:'))
  if (template) state = choose(state, template.id).state
  const word = choices(state).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
  answer = choose(state, word.id)
  return { state: back(answer.state), text: answer.text ?? '' }
}

// 一、只知道真相
{
  let state = setup(211, 'knows(player, secret:kings_sleep)')
  const before = coins(state)
  const step = tellKnow(state, 'secret:kings_sleep')
  state = step.state
  const paid = coins(state) - before
  if (!has(state, 'ending(story:main, ending:secret_kept)')) problems.push('只知道真相，卖给他以后没有落到 secret_kept')
  if (paid !== 3) problems.push(`只知道真相时他付了 ${paid} 枚铜币，原来那条是三枚——别把普通那条改了`)
  if (has(state, 'paid_well(player)')) problems.push('只知道真相也被当成"卖了好价钱"')
  console.log(`一、只知道真相：${paid} 枚铜币，结局 secret_kept`)
}

// 二、还知道湖边那笔账
{
  let state = setup(212, 'knows(player, secret:kings_sleep)', 'knows(player, secret:lake_bargain)')
  const before = coins(state)
  const step = tellKnow(state, 'secret:kings_sleep')
  state = step.state
  const paid = coins(state) - before
  if (!has(state, 'paid_well(player)')) problems.push('还知道湖边那笔账，价钱没有变化（没有落 paid_well）')
  if (paid <= 3) problems.push(`还知道湖边那笔账，他付了 ${paid} 枚铜币，不比普通那条多——价钱只是嘴上说说`)
  if (!step.text.includes('湖边') && !step.text.includes('另一条')) problems.push('谈价那一拍，他没有说明白自己在买第二条')
  if (!has(state, 'ending(story:main, ending:secret_kept)')) problems.push('谈完价没有落下 secret_kept——结局触发条件被动了')
  console.log(`二、还知道湖边：${paid} 枚铜币，结局 secret_kept`)

  // 三、拿了钱之后再打招呼：他提醒一次
  const first = greet(state)
  state = first.state
  if (!first.text.includes('分开花') && !first.text.includes('哪儿来')) problems.push('拿了大钱之后再见他，他没有提醒钱该怎么花')
  const second = greet(state)
  state = second.state
  if (second.text.includes('分开花')) problems.push('他把提醒说了两遍')
  console.log('三、拿钱之后的提醒：只说一次')
}

if (problems.length) {
  console.log('\n还有这些没做到：')
  for (const item of problems) console.log(' -', item)
  process.exit(1)
}
console.log('\n卖真相这条路：价随你知道多少变，钱真的进背包。')
