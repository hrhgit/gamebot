// 小事件「数到三百」（城堡小厨娘蓟）：总管夜里在楼梯口站多久，她数过；给她的钱她攒着走。
//
// 走法（从开局走，不瞬移；后巷翻墙进城堡）：
//   一、到厨房跟她说话：总管夜里从小门进来，在楼梯口站着；她数到三百，他才走
//   二、给她一枚铜板：她塞进灶台后面的罐子——"攒够了，我就走"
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
const has = (state, fact) => game.view(state).facts.includes(fact)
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

function enterCastle(state, place) {
  let current = travel(state, 'loc:cathedral_lane')
  for (let i = 0; i < 8 && where(current) !== 'loc:castle_outer'; i++) {
    const choice = game.choices(current).choices.find(item => String(item.label) === '翻墙过去')
    if (!choice) break
    const run = game.select(current, choice.id, { want: 'success' })
    if (!run.state) break
    current = toWalk(run.state)
  }
  if (where(current) !== 'loc:castle_outer') { problem(`进不了城堡，停在 ${where(current)}`); return current }
  return travel(current, place)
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

// ---------- 一、她数过那三百 ----------
let talked
{
  const state = enterCastle(game.start(241).state, 'loc:castle_kitchen')
  if (where(state) !== 'loc:castle_kitchen') problem(`一：走不到厨房，停在 ${where(state)}`)
  else {
    const first = greet(state, '蓟')
    talked = first.state
    if (!has(talked, 'the_kitchen_girl_told_you_about_the_stepping(player)')) problem(`一：她没有说总管夜里在楼梯口站着；她这一屏说的是「${String(first.text ?? '').replace(/\n/g, ' / ').slice(0, 120)}」`)
    else if (!first.text.includes('三百')) problem(`一：她没有说数到三百：${first.text.split('\n').slice(1).join(' ')}`)
    else say('一、蓟说：总管夜里从小门进来，在楼梯口站着；她数过，数到三百他才走。')

    // ---------- 二、给她的钱她攒着 ----------
    let current = game.objectMenu(talked, 'char:kitchen_girl').state
    const give = game.choices(current).choices.find(choice => String(choice.label) === '给东西')
    if (!give) problem('二：给不了她东西')
    else {
      current = game.select(current, give.id).state
      const coin = game.choices(current).choices.find(choice => String(choice.label).includes('铜币'))
      if (!coin) problem('二：手上没有铜板')
      else {
        const after = toWalk(game.select(current, coin.id).state)
        if (!has(after, 'the_kitchen_girl_is_saving_to_leave(player)')) problem('二：给了她铜板，她没有说那钱是攒着走的')
        else say('二、给她一枚铜板：她塞进灶台后面的罐子——"这个我不花。攒着。攒够了，我就走。"')
      }
    }
  }
}

// ---------- 三、厨房那口大锅：烧干过一回 ----------
{
  let state = enterCastle(game.start(95).state, 'loc:castle_kitchen')
  if (where(state) !== 'loc:castle_kitchen') problem(`三：走不到城堡厨房，停在 ${where(state)}`)
  else {
    state = toWalk(state)
    const pot = game.choices(state).choices.find(choice => String(choice.label) === '厨房的大锅')
    if (!pot) problem(`三：厨房里点不到那口锅：${menu(state).join(' / ')}`)
    else {
      const opened = game.select(state, pot.id).state
      const look = game.choices(opened).choices.find(choice => String(choice.label) === '打量')
      if (!look) problem(`三：锅不能打量：${menu(opened).join(' / ')}`)
      else {
        const answer = game.select(opened, look.id)
        state = toWalk(answer.state)
        if (!has(state, 'you_looked_at_the_kitchen_pot(player)')) problem('三：打量那口锅，世界没有记下')
        else if (!String(answer.text ?? '').includes('烧干')) problem(`三：那一拍没写出锅底那层糊：${String(answer.text ?? '').split('\n').slice(1).join(' ')}`)
        else {
          say('三、城堡厨房那口锅：锅沿缺口磨圆了，锅底那层黑是烧干过留下的；锅里的汤是清的，只有根菜。')
          const talk = greet(state, '蓟')
          if (!has(talk.state, 'thistle_said_when_the_pot_boiled_dry(char:kitchen_girl)')) problem('四：看过锅再去问她，她没说锅烧干过')
          else if (!talk.text.includes('没有东西下锅')) problem(`四：她说了，却没说到「那阵子没有东西下锅」：${talk.text.split('\n').slice(1).join(' ')}`)
          else say('四、蓟：锅比她大；它烧干过一回——不是没人添水，是那阵子没有东西下锅。她一夜添了七回水：「清汤也能熬，只要别让它空着烧。」')
        }
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n两句话都走到了：数到三百那些人 / 攒着走的钱。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
