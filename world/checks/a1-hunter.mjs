// 支线「林口那几头狼」（图恩，黑松林的猎人）：两件事只有一件能成，加一条"都不做"和一条失败路线。
//
// 走法（都从开局走，不瞬移）：
//   一、跟他说话：鹿走了、兔子病了、狼饿到林口来了
//   二、给他火把：他夜里自己出去蹲 → 两夜后回来，狼没来，白的东西来了
//   三、跟他在林口下套子（脑子活，难度 8）：四夜之后套住一头，村口挂起半张狼皮
//   四、都不做（玩家走开、在别处站着）：八夜之后狼进了柳渡，村东头少两只羊
//   五、套子下到鹿道上（失败档）：他收起来，但给回头的路——"你那有火把吗"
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

function travel(state, place, budget = 500) {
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
  let current = game.objectMenu(state, 'char:hunter').state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) {
    problem(`跟图恩打招呼时没有词可选：${menu(current).join(' / ')}`)
    return { state: toWalk(current), text: '' }
  }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

function giveTorch(state) {
  let current = state
  if (!has(current, 'holder(item:torch, player)')) {
    // 火把就在营地地上——先拿起来，再给他
    const torchItem = game.objectMenu(current, 'item:torch')
    if (!torchItem) { problem('营地里点不到那支火把'); return null }
    const take = game.choices(torchItem.state).choices.find(choice => String(choice.label).includes('拿起'))
    if (!take) { problem(`火把拿不起来：${menu(torchItem.state).join(' / ')}`); return null }
    current = toWalk(game.select(torchItem.state, take.id).state)
  }
  current = game.objectMenu(current, 'char:hunter').state
  current = choose(current, '给东西')
  const torch = game.choices(current).choices.find(choice => String(choice.label).includes('火把'))
  if (!torch) { problem('手上没有火把可以给他'); return null }
  return toWalk(game.select(current, torch.id).state)
}

function waitHere(state, times) {
  let current = state
  for (let i = 0; i < times; i++) {
    if (game.choices(current).mode !== 'walk') current = toWalk(current)
    current = choose(current, 'wait')
    if (!current) break
  }
  return current
}

/** 在林子口下套子，掷骰定在某一档。 */
function setSnares(state, want) {
  const menuState = game.objectMenu(state, 'char:hunter').state
  const hand = game.choices(menuState).choices.find(choice => String(choice.label) === '跟他搭把手')
  if (!hand) { problem('图恩的菜单里没有「跟他搭把手」'); return null }
  const inside = game.select(menuState, hand.id).state
  const action = game.choices(inside).choices.find(choice => String(choice.label).includes('套子'))
  if (!action) { problem(`「跟他搭把手」之后没有下套子这一项：${menu(inside).join(' / ')}`); return null }
  const answer = game.select(inside, action.id, { want })
  if (answer.text) lines.push(`（${String(answer.text).split('\n')[1] ?? String(answer.text).split('\n')[0]}）`)
  return toWalk(answer.state)
}

// ---------- 一、跟他说话 ----------
let camp
{
  let state = travel(game.start(41).state, 'loc:pinewood_camp')
  if (where(state) !== 'loc:pinewood_camp') problem(`一：走不到猎人营地，停在 ${where(state)}`)
  else {
    const first = greet(state)
    camp = first.state
    if (!has(camp, 'hunter_told_you_about_the_wolves(player)')) problem('一：跟他说话，他没有说狼已经到林口了')
    else if (!first.text.includes('狼')) problem(`一：话里没有狼：${first.text.split('\n').slice(1).join(' ')}`)
    else say('一、他告诉你：鹿全往南跑了，兔子病了，狼饿得敢到林口来。')
  }
}

// ---------- 二、给他火把 ----------
{
  let state = structuredClone(camp)
  state = travel(state, 'loc:pinewood_camp')
  state = giveTorch(state)
  if (!state) problem('二：给火把这一步没走成')
  else if (!has(state, 'he_went_out_with_the_torch(player)')) problem('二：给了火把，他没有夜里出去蹲')
  else {
    state = waitHere(state, 3)
    if (!has(state, 'hunter_came_back_from_the_wood_mouth(player)')) problem('二：两夜过去，他没有从林口回来')
    else {
      const after = greet(state)
      if (!has(after.state, 'hunter_told_you_what_he_saw(player)')) problem('二：他回来了，却没说夜里看见的东西')
      else if (!after.text.includes('河')) problem(`二：他没有说那东西往河那边去：${after.text.split('\n').slice(1).join(' ')}`)
      else say('二、给他火把：狼没来，可林子边上有东西白的、不落地、往河边去了。')
    }
  }
}

// ---------- 三、下套子 ----------
{
  let state = structuredClone(camp)
  state = travel(state, 'loc:pinewood_camp')
  state = setSnares(state, 'success')
  if (!state) problem('三：下套子这一步没走成')
  else if (!has(state, 'the_player_set_the_snares_with_him(player)')) problem('三：套子下成了，世界没有记下')
  else {
    state = waitHere(state, 5)
    if (!has(state, 'a_wolf_was_caught(player)')) problem('三：四夜过去，套子没有套住狼')
    else {
      const after = greet(state)
      if (!has(after.state, 'hunter_told_you_about_the_wolf_caught(player)')) problem('三：套住狼之后，他没有说这件事')
      else if (!after.text.includes('皮')) problem(`三：他没有提那半张狼皮：${after.text.split('\n').slice(1).join(' ')}`)
      else say('三、跟他在林口下套子：四夜之后套住一头，村口挂起半张狼皮。')
    }
  }
}

// ---------- 四、都不做（而且人不在林子口）----------
{
  let state = structuredClone(camp)
  state = travel(state, 'loc:inn')
  if (where(state) !== 'loc:inn') problem('四：走不到客栈')
  state = waitHere(state, 9)
  if (!has(state, 'wolves_came_to_the_village(player)')) problem('四：玩家不在林子口时，狼没有自己进村')
  else {
    const back = travel(state, 'loc:pinewood_camp')
    const after = greet(back)
    if (!has(after.state, 'hunter_told_you_about_the_sheep(player)')) problem('四：狼进了村，他却没有提那两只羊')
    else if (!after.text.includes('羊')) problem(`四：他没有说少了两只羊：${after.text.split('\n').slice(1).join(' ')}`)
    else say('四、都不做：八夜之后狼从别的路进了柳渡，村东头少了两只羊。')
  }
}

// ---------- 五、套子下到鹿道上（失败档）----------
{
  let state = structuredClone(camp)
  state = travel(state, 'loc:pinewood_camp')
  state = setSnares(state, 'failure')
  if (!state) problem('五：下套子这一步没走成')
  else if (!has(state, 'the_snares_went_in_the_wrong_place(player)')) problem('五：下错了地方，世界没有记下')
  else if (has(state, 'the_player_set_the_snares_with_him(player)')) problem('五：失败档把套子算成下成了')
  else {
    const after = greet(state)
    if (!after.text.includes('火把')) problem(`五：失败之后他没有给回头的路（火把）：${after.text.split('\n').slice(1).join(' ')}`)
    else say('五、套子下到鹿道上：他收起来，但留了一条路——"你那有火把吗"。')
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n四条走法都走得通：火把那一路 / 套子那一路 / 都不做 / 失败之后还有火把。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
