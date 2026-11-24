// 小事件「一封往南的信」（卡尔，报信人）：面包 → 托付 → 玩家自己去看马厩 → 回来他说怎么走。
//
// 走法（都从开局走，不瞬移；他会沿路走，所以按他实时位置追）：
//   一、跟他说话：信该骑马送，马厩空了一格，没人换马也没人问路引
//   二、给他面包：他说出信是从城堡出来的，并托玩家北上看一眼马厩那一格
//   三、真的走进马厩、站一拍：空的那一格（笼头少了一副）
//   四、回到他面前：他决定走着送，把信缝进衣襟
//   五、柳渡客栈的玛尔塔听说那个报信的走着往南去了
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

/** 眼前是一场遭遇（石桥上坐着戈姆这类）：按引擎给的遭遇菜单走一步。 */
function passEncounter(state) {
  const way = game.choices(state).choices.find(choice =>
    /过桥|给它|猜它的谜语|跟它讲道理|趁它打盹|硬闯|划过去|带我过去/.test(String(choice.label)))
  if (!way) return null
  let run = game.select(state, way.id)
  // 付过桥费这类要先从手上挑一样（「用哪一样？」），挑完才算走完这一步。
  for (let i = 0; i < 3 && game.choices(run.state).mode !== 'walk'; i++) {
    const pick = game.choices(run.state).choices.find(choice => choice.type === 'pick' || choice.type === 'take')
    if (!pick) break
    run = game.select(run.state, pick.id)
  }
  return run.state ?? null
}

function travel(state, place, budget = 800) {
  // 从菜单里出发走不动：`game.go` 只在走路那一屏给得出下一步，所以先退回走路。
  let current = toWalk(state)
  // 地图上走到跟前才发现过不去的口子（银冠堡厨房门上那把锁、被人挡住的桥心）。
  // 找到一条就记下来，重新找路时绕开它——`go` 只认地图上的连通，不认闸门。
  const shut = new Set()
  const detour = () => new Set(game.locations.map(spot => spot.id).filter(id => !shut.has(id)))
  let idle = 0
  for (let i = 0; i < budget; i++) {
    if (where(current) === place) return current
    const standing = where(current)
    const trip = game.go(current, place, shut.size ? { allowed: detour() } : undefined)
    current = trip.state
    if (where(current) === place) return current
    if (trip.next) {
      const run = game.execute(current, trip.next, { want: 'success' })
      if (!run.state) return current
      current = run.state
      continue
    }
    if (where(current) !== standing) { idle = 0; continue }
    // 人没挪窝，三种情形分开处理。
    // 一、迎面是一场遭遇：按遭遇菜单走一步（付钱、硬闯、讲理）。付了钱人也不挪窝，
    //     但局面变了，所以这里只要求 state 变了，不要求地点变了。
    if (game.view(current).encounterTarget) {
      const passed = passEncounter(current)
      if (passed) { current = passed; idle = 0; continue }
    }
    // 二、挡住的是地图上的一道口子（锁着的门）：记下来，重新找一条绕开它的路。
    //     以前这里没有这一步，`go` 每次都还指那扇锁着的门，于是原地转到 800 步用完。
    //     判断用 `go` 自己会走的第一条边（和它同一套 allowed）+ `exitReady`（闸门过不过得去）。
    const plan = game.route(standing, place, shut.size ? detour() : undefined)
    const edge = plan?.[0] && game.exits(standing).find(item => item.id === plan[0].id)
    if (edge && !shut.has(edge.id) && !game.exitReady(current, edge.dir)) {
      shut.add(edge.id)
      idle = 0
      continue
    }
    // 三、这一屏没有可走的路：停在这里，让调用者去问「为什么」。
    if (!trip.steps.length) return current
    if (++idle > 4) return current
  }
  return current
}

/** 从城里进城堡：走后巷翻墙（不瞬移），再走去马厩。 */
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

/** 卡尔会沿路走：每次重新看他此刻在哪一格，走过去，直到屏上有他。 */
function findCarl(state) {
  let current = state
  for (let i = 0; i < 6; i++) {
    const spot = facts(current).find(fact => String(fact).startsWith('at(char:message_runner, '))
    const place = spot ? spot.slice('at(char:message_runner, '.length).replace(')', '') : null
    if (!place) { problem('世界里没有卡尔的位置'); return current }
    current = travel(current, place)
    if (menu(current).some(label => String(label).includes('卡尔'))) return current
  }
  problem('走了几趟都没追上卡尔（他一直沿路走）')
  return current
}

function greet(state) {
  let current = toWalk(state)
  const open = game.choices(current).choices.find(choice => String(choice.label).includes('卡尔'))
  if (!open) { problem('屏上没有卡尔'); return { state: current, text: '' } }
  current = game.select(current, open.id).state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) { problem(`跟卡尔打招呼时没有词可选：${menu(current).join(' / ')}`); return { state: toWalk(current), text: '' } }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

// ---------- 一、跟他说话 ----------
let carl
{
  let state = findCarl(game.start(121).state)
  const first = greet(state)
  carl = first.state
  if (!has(carl, 'carl_told_you_about_the_letter(player)')) problem('一：跟他说话，他没有说那封信和马厩')
  else if (!first.text.includes('路引')) problem(`一：他没有说"没人问路引"：${first.text.split('\n').slice(1).join(' ')}`)
  else say('一、他说：信该骑马送，马厩空了一格，跑了三天没人换马也没人问路引。')
}

// ---------- 二、给他面包 ----------
{
  let state = structuredClone(carl)
  state = findCarl(state)
  const inside = game.objectMenu(state, 'char:message_runner').state
  const give = game.choices(inside).choices.find(choice => String(choice.label) === '给东西')
  if (!give) problem('二：给不了他东西')
  else {
    const picked = game.select(inside, give.id).state
    const bread = game.choices(picked).choices.find(choice => String(choice.label).includes('面包'))
    if (!bread) problem('二：手上没有面包')
    else {
      state = toWalk(game.select(picked, bread.id).state)
      if (!has(state, 'carl_asked_you_about_the_stables(player)')) problem('二：给了他面包，他没有托我去看马厩')
      else say('二、给他面包：信是从城堡里递出来的；他托我去北边看一眼马厩那一格。')

      // ---------- 三、真的去马厩 ----------
      let stable = enterCastle(state, 'loc:castle_stables')
      if (where(stable) !== 'loc:castle_stables') problem(`三：走不到马厩，停在 ${where(stable)}`)
      else {
        if (game.choices(stable).mode !== 'walk') stable = toWalk(stable)
        stable = choose(stable, 'wait')
        if (!has(stable, 'you_saw_the_empty_stall(player)')) problem('三：站在马厩里，没有看见空的那一格')
        else say('三、马厩：没有马，那一格的柱子上少了一副笼头，钉子还在。')

        // ---------- 四、回到他面前 ----------
        let back = findCarl(stable)
        const second = greet(back)
        if (!has(second.state, 'carl_sewed_the_letter_into_his_coat(player)')) problem('四：我跟他说了马厩的事，他没有决定怎么走')
        else if (!second.text.includes('缝')) problem(`四：他没有把信缝进衣襟：${second.text.split('\n').slice(1).join(' ')}`)
        else say('四、回到他面前：他决定走着送，把信缝进衣襟——"怕的是路上没人拦"。')

        // ---------- 五、客栈那边的回声 ----------
        let inn = travel(second.state, 'loc:inn')
        if (where(inn) !== 'loc:inn') problem('五：走不到柳渡客栈')
        else {
          if (game.choices(inn).mode !== 'walk') inn = toWalk(inn)
          inn = choose(inn, 'wait')
          if (!has(inn, 'heard_about_the_runner(char:innkeeper)')) problem('五：客栈里没有听说那个报信的走着走了')
          else say('五、柳渡客栈站一拍：有人说早上那个报信的走着往南去了，问了天黑前能不能到南边路口。')
        }
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n一条路走通了：面包 → 托付 → 马厩空着那一格 → 他走着送。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
