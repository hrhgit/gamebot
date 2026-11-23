// 小事件「喷泉里那枚铜板」（提姆，城里的孩子）：一次给与、一句许愿、一处地方回声。
//
// 走法（都从开局走，不瞬移）：
//   一、跟他说话：喷泉里的愿、国王睡着之后没人扔钱、他许的是"城门别关那么早"
//   二、给他一枚铜板：他替你扔进水里、替你许一个
//   三、给过之后再问他：他把替你许的那个愿说漏了一半（"反正不是钱"）
//   四、喷泉边站一拍：池底只有新扔的那一枚还亮着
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

function travel(state, place, budget = 700) {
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
  let current = toWalk(state)
  current = game.objectMenu(current, 'char:city_child').state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) {
    problem(`跟提姆打招呼时没有词可选：${menu(current).join(' / ')}`)
    return { state: toWalk(current), text: '' }
  }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

// ---------- 一、跟他说话 ----------
let fountain
{
  // 提姆是会走动的：每次重新看他在哪一格，走过去；到了就看他有没有在屏上
  let state = game.start(91).state
  let reached = false
  for (let i = 0; i < 6 && !reached; i++) {
    const spot = facts(state).find(fact => String(fact).startsWith('at(char:city_child, '))
    const place = spot ? spot.slice('at(char:city_child, '.length).replace(')', '') : null
    if (!place) break
    state = travel(state, place)
    reached = menu(state).some(label => String(label).includes('提姆'))
  }
  if (!reached) problem('一：走到他那一格，屏上没有他（他一直在走）')
  if (true) {
    const first = greet(state)
    fountain = first.state
    if (!has(fountain, 'tim_told_you_about_his_wish(player)')) problem('一：跟他说话，他没有说喷泉许愿的事')
    else if (!first.text.includes('城门')) problem(`一：他没有说许的愿是城门别关那么早：${first.text.split('\n').slice(1).join(' ')}`)
    else say('一、他说：以前谁扔铜板谁许愿，现在没人扔了；他扔了，许的是城门别关那么早。')
  }
}

// ---------- 二、给他一枚铜板 ----------
let afterCoin
{
  let state = fountain
  state = game.objectMenu(state, 'char:city_child').state
  const give = game.choices(state).choices.find(choice => String(choice.label) === '给东西')
  if (!give) problem('二：给不了他东西')
  else {
    state = game.select(state, give.id).state
    const coin = game.choices(state).choices.find(choice => String(choice.label).includes('铜币'))
    if (!coin) problem('二：手上没有铜板')
    else {
      state = toWalk(game.select(state, coin.id).state)
      if (!has(state, 'you_gave_tim_a_coin(player)')) problem('二：给了他铜板，世界没有记下')
      else {
        const after = greet(state)
        if (!after.text.includes('不是钱')) problem(`二：给过之后再问他，他没有把替你许的愿说漏：${after.text.split('\n').slice(1).join(' ')}`)
        say('二、给他铜板：他替你扔进水里、替你许了一个；再问，他只说"反正不是钱"。')
        afterCoin = after.state
        // ---------- 三、走到喷泉边站一拍 ----------
        let wait = travel(after.state, 'loc:city_fountain')
        if (where(wait) !== 'loc:city_fountain') problem('三：走不到广场喷泉')
        if (game.choices(wait).mode !== 'walk') wait = toWalk(wait)
        wait = choose(wait, 'wait')
        if (!has(wait, 'you_saw_the_new_coin_in_the_fountain(player)')) problem('三：池底那枚新铜板没有出现')
        else say('三、喷泉边站一拍：池底的铜板都发暗，只有新扔的那一枚还亮着。')
      }
    }
  }
}

// ---------- 四、夜里南门：那个晚回来的男人 ----------
{
  let state = travel(afterCoin, 'loc:city_gate_south')
  if (where(state) !== 'loc:city_gate_south') problem('四：走不到南门')
  else {
    if (game.choices(state).mode !== 'walk') state = toWalk(state)
    // 等到天黑（引擎一天 24 拍、开局八点；最多等 20 拍）
    for (let i = 0; i < 20 && !has(state, 'you_saw_the_man_who_was_late(player)'); i++) {
      if (game.choices(state).mode !== 'walk') state = toWalk(state)
      state = choose(state, 'wait')
      if (!state) break
    }
    if (!has(state, 'you_saw_the_man_who_was_late(player)')) problem('四：天黑了，门口没有等到那个走得很急的男人')
    else {
      if (game.choices(state).mode !== 'walk') state = toWalk(state)
      state = choose(state, 'wait')
      if (!has(state, 'tim_father_heard_about_the_coin(player)')) problem('四：给过铜板的人夜里在门口，那个男人没有问起孩子')
      else say('四、夜里南门：一个男人从北边来，门已关了；他回头问"你就是那个往喷泉里扔了铜板的人？"')
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n四段都走得通：喷泉许愿 / 替他扔铜板 / 池底那枚新铜板 / 夜里门外的父亲。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
