// 小事件「最后那张桌子」（金鹿客栈的伙计奇普）：那张桌子、那只永远满着的杯子。
//
// 走法（从开局走，不瞬移）：
//   一、进城到金鹿客栈，找奇普说话：最里面那张桌子的人，只要一壶水，从早坐到晚
//   二、给他一枚铜板：他说那个人只问过一句话——南边路口有没有人查
//
// 退出码：0 全过；1 世界坏了；2 这条检查自己坏了。
import { openGame } from './kit/index.mjs'

const problems = []
const lines = []
const say = text => lines.push(text)
const problem = text => problems.push(text)

process.on('uncaughtException', error => {
  console.log('这条检查自己坏了（不是世界坏了）：', error?.stack ?? error)
  process.exitCode = 2
})
process.on('unhandledRejection', error => {
  console.log('这条检查自己坏了（不是世界坏了）：', error?.stack ?? error)
  process.exitCode = 2
})

const game = await openGame()
const where = state => game.view(state).location
const facts = state => game.view(state).facts
const has = (state, fact) => facts(state).includes(fact)
const menu = state => game.choices(state).choices.map(choice => String(choice.label))

function travel(state, place, budget = 900) {
  let current = state
  for (let i = 0; i < budget; i++) {
    if (where(current) === place) return current
    const trip = game.go(current, place)
    current = trip.state
    if (where(current) === place) return current
    if (trip.next) {
      const run = game.execute(current, trip.next, { want: 'success' })
      if (!run.state) return current
      current = run.state
      continue
    }
    if (!trip.steps.length) return current
  }
  return current
}

function choose(state, wanted) {
  const choice = game.choices(state).choices.find(item => item.id === wanted || String(item.label) === wanted)
  if (!choice) { problem(`菜单里没有「${wanted}」，现在是：${menu(state).join(' / ')}`); return null }
  return game.select(state, choice.id).state
}

function toWalk(state) {
  let current = state
  for (let i = 0; i < 10 && game.choices(current).mode !== 'walk'; i++) current = choose(current, '取消')
  return current
}

function firstWord(state) {
  return game.choices(state).choices.find(choice => {
    const id = String(choice.id ?? '')
    return id.startsWith('["word"') && id.includes('"w0:')
  })
}

function findPerson(state, id, namePart) {
  let current = state
  for (let i = 0; i < 6; i++) {
    const spot = facts(current).find(fact => String(fact).startsWith(`at(${id}, `))
    const place = spot ? spot.slice(`at(${id}, `.length).replace(')', '') : null
    if (!place) { problem(`世界里没有 ${id} 的位置`); return current }
    current = travel(current, place)
    if (menu(current).some(label => String(label).includes(namePart))) return current
  }
  problem(`走了几趟都没追上 ${namePart}`)
  return current
}

function greet(state, namePart) {
  let current = toWalk(state)
  const open = game.choices(current).choices.find(choice => String(choice.label).includes(namePart))
  if (!open) { problem(`屏上没有 ${namePart}`); return { state: current, text: '' } }
  current = game.select(current, open.id).state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) { problem(`跟 ${namePart} 打招呼时没有词可选：${menu(current).join(' / ')}`); return { state: toWalk(current), text: '' } }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

// ---------- 一、他说那张桌子 ----------
let told
{
  let state = findPerson(game.start(311).state, 'char:tavern_boy', '奇普')
  const first = greet(state, '奇普')
  told = first.state
  if (!has(told, 'chip_told_you_about_the_back_table(player)')) problem('一：他没有说最里面那张桌子')
  else if (!first.text.includes('满')) problem(`一：他没有说杯子是满的：${first.text.split('\n').slice(1).join(' ')}`)
  else say('一、奇普说：最里面那张桌子的人只要一壶水，从早坐到晚；他走了以后杯子永远是满的。')

  // ---------- 二、给他一枚铜板 ----------
  let current = game.objectMenu(told, 'char:tavern_boy').state
  const give = game.choices(current).choices.find(choice => String(choice.label) === '给东西')
  if (!give) problem('二：给不了他东西')
  else {
    current = game.select(current, give.id).state
    const coin = game.choices(current).choices.find(choice => String(choice.label).includes('铜币'))
    if (!coin) problem('二：手上没有铜板')
    else {
      const after = toWalk(game.select(current, coin.id).state)
      if (!has(after, 'chip_told_you_what_the_man_asked(player)')) problem('二：给了他铜板，他没有说那个人问过的话')
      else say('二、给他铜板：那个人只问过一句——"南边路口有没有人查"。')
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n两段都走到了：那张桌子 / 那只满着的杯子。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
