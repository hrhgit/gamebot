// 「车是我借的」——老周的世界自己走：跟他说过话之后，三天之内没再发生什么，他就赶着车走了。
//
// 走法（从开局走，不瞬移）：
//   一、到村道北口跟他说话：车是借的、明天要还、今天走
//   二、玩家走开（在别处站几拍，让他自己数日子）
//   三、回村道北口：板车不在了，地上留着两道车辙往北去
//   四、他此刻在路上（`loc:road_2`），不在原来的地方了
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

// ---------- 零、没跟他说过话，他不会自己走 ----------
{
  let state = game.start(271).state
  state = travel(state, 'loc:village_road_fork')
  for (let i = 0; i < 6; i++) {
    if (game.choices(state).mode !== 'walk') state = toWalk(state)
    state = choose(state, 'wait')
    if (!state) break
  }
  if (has(state, 'zhou_left_with_the_cart(player)')) problem('零：还没跟他说过话，他就走了（离开没有前置）')
  else {
    const spot = facts(state).find(fact => String(fact).startsWith('at(char:leaving_man, '))
    if (!spot || spot !== 'at(char:leaving_man, loc:village_road_north)') problem(`零：没说过话他就不在村道北口了：${spot ?? '没有位置'}`)
    else say('零、没跟他说过话：玩家在岔口站了六拍，他还在村道北口——离开有前置。')
  }
}

// ---------- 一、跟他说话 ----------
let told
{
  let state = findPerson(game.start(271).state, 'char:leaving_man', '老周')
  const first = greet(state, '老周')
  told = first.state
  if (!has(told, 'zhou_told_you_about_the_cart(player)')) problem('一：他没有说车是借的、今天要走')
  else say('一、老周说：车是借的，明天就得还；今天走。')
}

// ---------- 二、玩家走开，让他自己数日子 ----------
{
  let state = travel(told, 'loc:village_road_fork')
  for (let i = 0; i < 6 && !has(state, 'zhou_left_with_the_cart(player)'); i++) {
    if (game.choices(state).mode !== 'walk') state = toWalk(state)
    state = choose(state, 'wait')
    if (!state) break
  }
  if (!has(state, 'zhou_left_with_the_cart(player)')) problem('二：玩家走开六拍，他还没有自己走')
  else {
    say('二、玩家在岔口站了几拍：他数着自己的日子，第三天就走了。')
    // ---------- 三、回村道北口 ----------
    let back = travel(state, 'loc:village_road_north')
    if (where(back) !== 'loc:village_road_north') problem(`三：走不回村道北口，停在 ${where(back)}`)
    else {
      if (game.choices(back).mode !== 'walk') back = toWalk(back)
      const before = facts(back)
      back = choose(back, 'wait')
      if (!has(back, 'you_saw_the_wheel_ruts(player)')) problem('三：板车不在了，地上却没有车辙')
      else say('三、回村道北口：板车不在了，地上两道车辙往北去。')
      if (menu(back).some(label => String(label).includes('老周'))) problem('四：他还没走，还站在原来的地方')
      else {
        const spot = facts(back).find(fact => String(fact).startsWith('at(char:leaving_man, '))
        if (!spot || spot !== 'at(char:leaving_man, loc:road_2)') problem(`四：他走了，可不在北去的路上：${spot ?? '没有位置'}`)
        else {
          say('四、他此刻在北边的路上（loc:road_2）。')
          // ---------- 五、在路上再见他一面 ----------
          const road = findPerson(back, 'char:leaving_man', '老周')
          const goodbye = greet(road, '老周')
          if (!has(goodbye.state, 'said_goodbye_to_zhou(player)')) problem('五：到路上找他，他没有说那句再见')
          else if (!goodbye.text.includes('水囊')) problem(`五：他没有把水囊递过来：${goodbye.text.split('\n').slice(1).join(' ')}`)
          else say('五、在北边的路上再见他：他坐在车辕上歇脚，把水囊递过来——“前面那段路没水”。')
        }
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n世界自己走了：三天后他赶着车往北去了，村口只留车辙；玩家往北走，还能在路上再见他一面。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
