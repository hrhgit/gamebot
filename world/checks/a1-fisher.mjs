// 小事件「那一网」（老塞，灰水河上的渔夫）：三档各走一遍 + 网没了之后的另外两条路。
//
// 走法（都从开局走）：
//   一、帮他拉上来，网是空的：他反而放心（顺手记下力气长了一点）
//   二、网没拉上来、滑回水里：他不怪你，明天还能再拉
//   三、网撕了、顺水走了：他蹲在那儿；给他钱，他去买绳子；小屋门口那根杆空了
//   四、网没了之后听他讲这张网：他说出那只靴子和那枚扔回河里的戒指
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
  let current = game.objectMenu(state, 'char:fisherman').state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) {
    problem(`跟老塞打招呼时没有词可选：${menu(current).join(' / ')}`)
    return { state: toWalk(current), text: '' }
  }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

/** 帮老塞拉网，掷骰定在某一档。 */
function pullNet(state, want) {
  const menuState = game.objectMenu(state, 'char:fisherman').state
  const hand = game.choices(menuState).choices.find(choice => String(choice.label) === '搭把手')
  if (!hand) { problem('老塞的菜单里没有「搭把手」'); return null }
  const inside = game.select(menuState, hand.id).state
  const action = game.choices(inside).choices.find(choice => String(choice.label).includes('拉上来'))
  if (!action) { problem(`「搭把手」之后没有「帮他把网拉上来」：${menu(inside).join(' / ')}`); return null }
  const answer = game.select(inside, action.id, { want })
  lines.push(`（掷出 ${answer.rolls?.[0]?.roll ?? '?'}，难度 ${answer.rolls?.[0]?.difficulty ?? '?'}：${want === 'success' ? '成' : want === 'partial' ? '勉强' : '没成'}）`)
  return toWalk(answer.state)
}

// ---------- 一、拉上来，网是空的 ----------
{
  let state = travel(game.start(5).state, 'loc:fisher_hut')
  if (where(state) !== 'loc:fisher_hut') problem('一：走不到渔夫棚')
  else {
    state = pullNet(state, 'success')
    if (!state) problem('一：拉网这一步没走成')
    else if (!has(state, 'pulled_the_net_for_the_old_man(player)')) problem('一：拉上来之后世界没有记下这件事')
    else {
      const after = greet(state)
      if (!after.text.includes('空')) problem(`一：拉上空网之后，他说的不是这件事：${after.text.split('\n').slice(1).join(' ')}`)
      const ring = greet(after.state)
      if (!has(ring.state, 'fisher_told_you_about_the_ring(player)')) problem('一：拉过空网之后，他没有讲那枚戒指')
      else if (!ring.text.includes('戒指')) problem(`一：戒指那段话里没有戒指：${ring.text.split('\n').slice(1).join(' ')}`)
      // 小屋门口那根杆上晾着网
      let watched = ring.state
      if (game.choices(watched).mode !== 'walk') watched = toWalk(watched)
      const waited = choose(watched, 'wait')
      if (!has(waited, 'you_saw_the_net_drying(player)')) problem('一：网没丢的时候，小屋门口没有晾着网')
      say('一、拉上来的是空网：他反而放心，还把那枚扔回河里的戒指说了出来。')
    }
  }
}

// ---------- 二、网滑回水里 ----------
{
  let state = travel(game.start(6).state, 'loc:fisher_hut')
  state = pullNet(state, 'partial')
  if (!state) problem('二：拉网这一步没走成')
  else if (!has(state, 'the_net_slipped_from_your_hands(player)')) problem('二：网滑回去，世界没有记下')
  else if (has(state, 'the_net_is_gone(char:fisherman)')) problem('二：勉强档把网算成丢了')
  else {
    const after = greet(state)
    if (!after.text.includes('明天')) problem(`二：网滑回去之后，他没有留一句"明天再来"：${after.text.split('\n').slice(1).join(' ')}`)
    say('二、网滑回水里：他不怪你，明天还能再拉。')
  }
}

// ---------- 三、网撕了 ----------
{
  let state = travel(game.start(7).state, 'loc:fisher_hut')
  state = pullNet(state, 'failure')
  if (!state) problem('三：拉网这一步没走成')
  else if (!has(state, 'the_net_is_gone(char:fisherman)')) problem('三：网撕了顺水走了，世界没有记下')
  else {
    const after = greet(state)
    if (!after.text.includes('网走了')) problem(`三：网没了之后，他没说网走了：${after.text.split('\n').slice(1).join(' ')}`)
    // 网没了：拉网的入口该消失
    const menuState = game.objectMenu(state, 'char:fisherman').state
    const hand = game.choices(menuState).choices.find(choice => String(choice.label) === '搭把手')
    if (hand) {
      const inside = game.select(menuState, hand.id).state
      const stillThere = game.choices(inside).choices.some(choice => String(choice.label).includes('拉上来'))
      if (stillThere) problem('三：网已经没了，菜单里还留着"帮他把拉上来"')
    }
    // 给他钱：他去买绳子
    let paid = game.objectMenu(after.state, 'char:fisherman').state
    const give = game.choices(paid).choices.find(choice => String(choice.label) === '给东西')
    if (!give) problem('三：给不了他东西')
    else {
      paid = game.select(paid, give.id).state
      const coin = game.choices(paid).choices.find(choice => String(choice.label).includes('铜币'))
      if (!coin) problem('三：手上没有铜币')
      else {
        paid = toWalk(game.select(paid, coin.id).state)
        if (!has(paid, 'he_bought_rope_with_your_money(player)')) problem('三：给他钱，他没有拿去买绳子')
        else say('三、网撕了：他说"网走了"，拉网入口消失；给他钱，他去买绳子。')
      }
      // 不过日子也能听见那张网的来历
      const listen = game.objectMenu(paid, 'char:fisherman').state
      const hand2 = game.choices(listen).choices.find(choice => String(choice.label) === '搭把手')
      if (hand2) {
        const inside = game.select(listen, hand2.id).state
        const tell = game.choices(inside).choices.find(choice => String(choice.label).includes('这张网'))
        if (!tell) problem('四：网没了之后，没有"听他讲这张网"这一项')
        else {
          const told = game.select(inside, tell.id)
          if (!has(told.state, 'you_heard_what_the_net_was_for(player)')) problem('四：听他说这张网，世界没有记下')
          else if (!String(told.text).includes('靴子')) problem(`四：他说这张网的来历，没提靴子：${String(told.text).split('\n')[0]}`)
          else say('四、网没了之后听他说：那只带脚的靴子，那枚扔回河里的戒指。')
        }
      }
      // 小屋门口那根杆空了
      let watched = paid
      if (where(watched) !== 'loc:fisher_hut') watched = travel(watched, 'loc:fisher_hut')
      if (game.choices(watched).mode !== 'walk') watched = toWalk(watched)
      const waited = choose(watched, 'wait')
      if (!has(waited, 'you_saw_the_empty_hook(player)')) problem('三：网没了，小屋门口的杆上看不出空着')
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n三档加一条"网没了之后"都走得通：拉上空网 / 拉滑了 / 网撕了 / 听他讲这张网。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
