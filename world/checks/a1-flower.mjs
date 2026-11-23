// 小事件「最后一枝花」（花女妮 → 广场那个孩子提姆）：一条跨两个人的小链子。
//
// 走法（都从开局走，不瞬移；两个人都可能走动，所以按实时位置追）：
//   一、先跟喷泉边的提姆说话、给他一枚铜板（花女听说你扔过铜板，才肯把花交出来）
//   二、跟花女妮说话：城堡不摆花了、生意没了、最后一枝不卖，是留给那个孩子的
//   三、再见她：她把花递给你，请你"就说是水里捞上来的"
//   四、把花交给提姆：他压在池沿一枚铜板下面
//   五、喷泉边站一拍：那枝白花还在，被铜板压着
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

function travel(state, place, budget = 800) {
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

/** 人都会走动：按实时位置追过去，直到屏上出现他的名字。 */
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

function greet(state, id, namePart) {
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

// ---------- 一、先给提姆一枚铜板 ----------
let afterTim
{
  let state = findPerson(game.start(161).state, 'char:city_child', '提姆')
  const first = greet(state, 'char:city_child', '提姆')
  let current = findPerson(first.state, 'char:city_child', '提姆')
  const inside = game.objectMenu(current, 'char:city_child').state
  const give = game.choices(inside).choices.find(choice => String(choice.label) === '给东西')
  if (!give) problem('一：给不了提姆东西')
  else {
    const picked = game.select(inside, give.id).state
    const coin = game.choices(picked).choices.find(choice => String(choice.label).includes('铜币'))
    if (!coin) problem('一：手上没有铜板')
    else {
      afterTim = toWalk(game.select(picked, coin.id).state)
      if (!has(afterTim, 'you_gave_tim_a_coin(player)')) problem('一：给了提姆铜板，世界没有记下')
      else say('一、先给提姆一枚铜板（花女后来听说你扔过）。')
    }
  }
}

// ---------- 二、三、花女妮 ----------
let ni
{
  let state = findPerson(afterTim, 'char:flower_girl', '妮')
  const first = greet(state, 'char:flower_girl', '妮')
  if (!has(first.state, 'ni_told_you_about_the_last_flower(player)')) problem('二：跟她说话，她没有说最后一枝花是留给谁的')
  else if (!first.text.includes('不卖')) problem(`二：她没有说这一枝不卖：${first.text.split('\n').slice(1).join(' ')}`)
  else say('二、妮说：城堡不摆花了，生意没了；最后一枝不卖，是留给喷泉边那个孩子的。')

  let current = findPerson(first.state, 'char:flower_girl', '妮')
  const second = greet(current, 'char:flower_girl', '妮')
  ni = second.state
  if (!has(ni, 'ni_asked_you_to_give_the_flower_to_tim(player)')) problem('三：给过提姆铜板之后再找她，她没有把花交出来')
  else if (!has(ni, 'holder(item:last_flower, player)')) problem('三：她说交给你，花却不在你手上')
  else if (!second.text.includes('水里')) problem(`三：她没有嘱咐"就说是水里捞上来的"：${second.text.split('\n').slice(1).join(' ')}`)
  else say('三、再见她：她把最后一枝花递给你，说"就说是水里捞上来的，小孩会信"。')
}

// ---------- 四、把花交给提姆 ----------
let afterGive
{
  let current = findPerson(ni, 'char:city_child', '提姆')
  const inside = game.objectMenu(current, 'char:city_child').state
  const give = game.choices(inside).choices.find(choice => String(choice.label) === '给东西')
  if (!give) problem('四：给不了提姆东西')
  else {
    const picked = game.select(inside, give.id).state
    const flower = game.choices(picked).choices.find(choice => String(choice.label).includes('最后一枝花'))
    if (!flower) problem(`四：手上没有那枝花：${menu(picked).join(' / ')}`)
    else {
      afterGive = toWalk(game.select(picked, flower.id).state)
      if (!has(afterGive, 'tim_kept_the_flower(player)')) problem('四：把花给了他，他没有留下它')
      else say('四、把花交给提姆：他没问哪来的，把花压在池沿一枚铜板下面——"这样风就吹不走了"。')

      // ---------- 五、喷泉边站一拍 ----------
      let wait = travel(afterGive, 'loc:city_fountain')
      if (where(wait) !== 'loc:city_fountain') problem('五：走不到广场喷泉')
      else {
        if (game.choices(wait).mode !== 'walk') wait = toWalk(wait)
        wait = choose(wait, 'wait')
        if (!has(wait, 'you_saw_the_flower_under_the_coin(player)')) problem('五：池沿上那枝花没有出现')
        else say('五、喷泉边站一拍：那枝白花还在，红线圈三圈，被一枚铜板压得很正。')
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n一条跨两个人的链子走通了：铜板 → 花 → 铜板压着花。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
