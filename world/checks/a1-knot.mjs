// 小线「桥栏上那个结」（老柯认结）：一次观察、一句"这不是本地打法"。
//
// 走法（都从开局走，不瞬移；老柯会走动，按实时位置追）：
//   一、到石桥桥栏，打量那段绳头：绳子是旧的，结是新的
//   二、找老柯说话：柳渡人系活结；这个是死结，是水上人的打法——"这村里现在的水上人，只剩摆渡那一个了"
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

// ---------- 一、桥栏那段绳头 ----------
let seen
{
  let state = travel(game.start(181).state, 'loc:bridge_rail')
  if (where(state) !== 'loc:bridge_rail') problem(`一：走不到石桥桥栏，停在 ${where(state)}`)
  else {
    const open = game.choices(state).choices.find(choice => String(choice.label).includes('绳头'))
    if (!open) problem(`一：桥上找不到那段绳头：${menu(state).join(' / ')}`)
    else {
      const inside = game.select(state, open.id).state
      const look = game.choices(inside).choices.find(choice => String(choice.label) === '打量')
      if (!look) problem('一：绳头不能打量')
      else {
        seen = toWalk(game.select(inside, look.id).state)
        // 再看一次那一屏，把绳头拿起来（渡口那两段要求它在你手上）
        const again = game.choices(seen).choices.find(choice => String(choice.label).includes('绳头'))
        if (!again) problem(`一：桥栏上找不到那段绳头了：${menu(seen).join(' / ')}`)
        else {
          const screen = game.select(seen, again.id).state
          const take = game.choices(screen).choices.find(choice => String(choice.label) === '拿起')
          if (!take) problem(`一：绳头拿不起来：${menu(screen).join(' / ')}`)
          else seen = toWalk(game.select(screen, take.id).state)
        }
        if (!has(seen, 'holder(item:rope_end, player)')) problem('一：那截绳头没有拿在手上')
        if (!has(seen, 'you_saw_the_knot_was_new(player)')) problem('一：打量那段绳头，没有看出结是新的')
        else say('一、桥栏上那段绳头：绳子是旧的，结是新的——结心还紧着，没有泡松。')
      }
    }
  }
}

// ---------- 二、老柯认结 ----------
let knot
{
  const found = findPerson(seen, 'char:old_soldier', '老柯')
  const answer = greet(found, '老柯')
  if (!has(answer.state, 'heard_what_the_knot_means(player)')) problem('二：他没说那个结是谁打的')
  else if (!answer.text.includes('驮子')) problem(`二：他没有认出行军驮子的系法：${answer.text.split('\n').slice(1).join(' ')}`)
  else if (!answer.text.includes('一拉就开')) problem(`二：他没有说村里人系绳子一拉就开：${answer.text.split('\n').slice(1).join(' ')}`)
  else say('二、老柯说：这个结他见过，行军驮子才这么系；后来水边的人也学，久了分不清谁跟谁学的。')
  knot = answer.state
}

// ---------- 三、摆渡的认结 ----------
{
  let state = travel(knot, 'loc:wharf_jetty')
  if (where(state) !== 'loc:wharf_jetty') problem(`三：走不到渡口，停在 ${where(state)}`)
  else {
    const first = greet(state, '格里姆')
    if (!has(first.state, 'ferryman_said_the_knot_was_his(player)')) problem(`三：拿着那截绳头去找摆渡的，他没有认；手上有没有绳头=${has(first.state, 'holder(item:rope_end, player)')}；他说了：${first.text.split('\n').slice(1).join(' ').slice(0, 80)}`)
    else if (!first.text.includes('我系的')) problem(`三：他没有说"就这一句"：${first.text.split('\n').slice(1).join(' ')}`)
    else {
      say('三、摆渡的自己说起桥栏上那个结："那个结，是我系的。就这一句。"——他不再说第二句。')
      // 再问就只有沉默或别的话——他不再说第二句（这一拍故意不写"放下去过什么"）
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n一条小线走通了：桥栏上的新结 → 老柯认得不是本地打法 → 摆渡的只认一句，不说是哪一个结。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
