// 支线「没人来领的那个人」（哈克，荒丘这一带收尸的人）：两条收场，一条地方回声。
//
// 走法（都从开局走，不瞬移）：
//   一、跟他说话：今年一个月收了四个，有一个来了三个星期还没人领
//   二、给钱：他给那个人买一块石头，刻一道横，不刻名字 → 丘脚多一块没名字的石头
//   三、把「老柯也知道湖边那件事」告诉他：他不再怕那个梦，肯上丘去看 → 丘顶那面草是平的
//   四、丘顶站一拍：两个窝，并排，风一过草又伏回去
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

function travel(state, place, budget = 600) {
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

function pick(state, wanted) {
  const found = game.choices(state).choices.find(choice => choice.id === wanted || choice.label === wanted)
  if (!found) problem(`菜单里没有「${wanted}」，现在是：${menu(state).join(' / ')}`)
  return found
}

function choose(state, wanted) {
  const choice = pick(state, wanted)
  if (!choice) return null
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

function greet(state) {
  let current = game.objectMenu(state, 'char:grave_digger').state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) {
    problem(`跟哈克打招呼时没有词可选：${menu(current).join(' / ')}`)
    return { state: toWalk(current), text: '' }
  }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

/** 把「老柯也知道湖边那件事」说给他听 */
function tellAboutTheOldSoldier(state) {
  let current = game.objectMenu(state, 'char:grave_digger').state
  current = choose(current, '说话')
  current = choose(current, '说一下')
  const template = game.choices(current).choices.find(choice => String(choice.label ?? '').endsWith('知不知情'))
  if (!template) { problem(`跟哈克说话时没有「说知不知情」这一型：${menu(current).join(' / ')}`); return null }
  current = choose(current, template.label)
  current = choose(current, '老柯')
  if (!current) return null
  const word = game.choices(current).choices.find(choice => String(choice.label).includes('静湖'))
  if (!word) { problem(`说老柯知情时没有湖边那件事：${menu(current).join(' / ')}`); return null }
  return toWalk(game.select(current, word.id).state)
}

// ---------- 一、跟他说话 ----------
let below
{
  let state = travel(game.start(61).state, 'loc:barrow_below')
  if (where(state) !== 'loc:barrow_below') problem(`一：走不到丘底，停在 ${where(state)}`)
  else {
    const first = greet(state)
    below = first.state
    if (!has(below, 'digger_told_you_about_the_man(player)')) problem('一：跟他说话，他没有说那个没人来领的人')
    else if (!first.text.includes('领')) problem(`一：话里没有"等人来领"：${first.text.split('\n').slice(1).join(' ')}`)
    else say('一、他说：今年一个月收了四个，有一个来了三个星期还没人领。')
  }
}

// ---------- 二、给钱买石头 ----------
{
  let state = structuredClone(below)
  state = game.objectMenu(state, 'char:grave_digger').state
  const give = game.choices(state).choices.find(choice => String(choice.label) === '给东西')
  if (!give) problem('二：给不了他东西')
  else {
    state = game.select(state, give.id).state
    const coin = game.choices(state).choices.find(choice => String(choice.label).includes('铜币'))
    if (!coin) problem('二：手上没有铜币')
    else {
      state = toWalk(game.select(state, coin.id).state)
      if (!has(state, 'the_stranger_has_a_stone(player)')) problem('二：给了他钱，他没有给那个人买石头')
      else {
        const after = greet(state)
        if (!after.text.includes('横')) problem(`二：石头上那道横没说：${after.text.split('\n').slice(1).join(' ')}`)
        else say('二、给他钱：他给那个人立了一块没名字的石头，只刻一道横。')
      }
    }
  }
}

// ---------- 三、把老柯那句话告诉他，再上丘 ----------
{
  let state = structuredClone(below)
  state = tellAboutTheOldSoldier(state)
  if (!state) problem('三：这句话说不出口')
  else if (!has(state, 'he_went_up_the_hill(player)')) problem('三：知道老柯也晓得，他还是不敢上丘')
  else {
    const after = greet(state)
    if (!after.text.includes('草')) problem(`三：上过丘之后，他没有说那片草：${after.text.split('\n').slice(1).join(' ')}`)
    else {
      // 丘顶站一拍：两个窝
      let top = travel(after.state, 'loc:barrow_top')
      if (where(top) !== 'loc:barrow_top') problem(`四：走不到丘顶，停在 ${where(top)}`)
      else {
        if (game.choices(top).mode !== 'walk') top = toWalk(top)
        top = choose(top, 'wait')
        if (!has(top, 'you_saw_the_flat_grass_on_the_hill(player)')) problem('四：丘顶那面被压平的草没有出现')
        else say('三、把老柯那句话告诉他：他夜里上丘，看见两个窝，草压得很整齐。')
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n两条收场加一条地方回声都走得通：没人来领的人 / 没名字的石头 / 丘顶那面草。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
