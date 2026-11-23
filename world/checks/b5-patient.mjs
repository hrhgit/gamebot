// 支线「药市的一天」：三种收场和一条失败路线，都从开局**按玩家的走法**走过去。
//
//   一、好了：掀开布看一眼 → 把孩子抱到御医面前（判定成功）→ 药到手 → 过一夜 → 孩子醒了
//   二、只挨过今晚：掀开布 → 去苔丝那儿付半副的钱 → 她自己送去 → 烧退了，但孩子落咳
//   三、她走了：看过孩子之后谁也没把药带来，六天过去，墙角的位子空了
//   四、失败路线：抱过去被让开（判定失败）→ 仍然能去买半副 → 支线照样收场
//
// 判据只看玩家看得见的结果 + 世界事实上可查的收场；不瞬移（`game.go` 走真路）。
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
const view = state => game.view(state)
const where = state => view(state).location
const facts = state => view(state).facts
const has = (state, fact) => facts(state).includes(fact)
const list = state => game.choices(state).choices

/** 真走路：一直走到那个地方，路上遇到闸门就用「成功」那一档过去。`out` 收集这一路上玩家读到的字。 */
function travel(state, place, out = [], budget = 400) {
  let current = state
  for (let i = 0; i < budget; i++) {
    if (where(current) === place) return current
    const trip = game.go(current, place)
    out.push(...(trip.lines ?? []))
    current = trip.state
    if (where(current) === place) return current
    if (trip.next) {
      const run = game.execute(current, trip.next, { want: 'success' })
      if (!run.state) return current
      out.push(String(run.text ?? ''))
      current = run.state
      continue
    }
    if (!trip.steps.length) return current
  }
  return current
}

const label = (state, wanted) => {
  const found = list(state).filter(choice => choice.label === wanted)
  if (!found.length) {
    problem(`菜单里没有「${wanted}」，现在是：${list(state).map(choice => choice.label).join(' / ')}`)
    return null
  }
  return found[0]
}

function choose(state, wanted) {
  const choice = label(state, wanted)
  if (!choice) return null
  return game.select(state, choice.id).state
}

/** 点开一样东西/一个人的菜单。 */
const menuOf = (state, id) => game.objectMenu(state, id).state

/** 站若干拍，收集这一段里玩家读到的字。 */
function wait(state, ticks) {
  let current = state
  const texts = []
  for (let i = 0; i < ticks; i++) {
    const waitChoice = list(current).find(choice => choice.id === 'wait' || choice.label === '在这儿站一会儿')
    if (!waitChoice) break
    const answer = game.select(current, waitChoice.id)
    current = answer.state
    texts.push(String(answer.text ?? ''))
  }
  return { state: current, text: texts.join('\n') }
}

/** 动作做完以后可能还留在菜单里：一路取消，回到走路。 */
function leaveMenu(state) {
  let current = state
  for (let guard = 0; guard < 6; guard++) {
    if (list(current).some(choice => choice.id === 'wait' || choice.label === '在这儿站一会儿')) return current
    const cancel = list(current).find(choice => choice.kind === 'cancel' || choice.id === 'cancel')
    if (!cancel) return current
    current = game.select(current, cancel.id).state
  }
  return current
}

// ---------------------------------------------------------------- 二、只挨过今晚（半副药）
{
  let state = travel(game.start(3).state, 'loc:herb_market')
  if (where(state) !== 'loc:herb_market') problem('走不到药市：往银冠城的那条路断了')
  else {
    state = choose(menuOf(state, 'char:patient'), '看看孩子')
    if (!state) problem('抱孩子的人那儿没有「看看孩子」')
    else if (!has(state, 'knows(player, secret:herb_running_out)')) {
      problem('看过孩子之后，玩家仍然不知道药不够——她该把四天、三枚铜板说出来')
    } else {
      state = travel(state, 'loc:market_west')
      state = choose(menuOf(state, 'char:herb_woman'), '给东西')
      if (state) {
        const coin = list(state).find(choice => String(choice.label).includes('铜币'))
        state = coin ? game.select(state, coin.id).state : null
      }
      if (!state) problem('给不了苔丝铜板：她那儿没有「给东西」或者手上没有铜板')
      else {
        if (!has(state, 'taesi_took_the_errand(player)')) problem('给了铜板，苔丝没有答应把药送过去')
        const waited = wait(leaveMenu(state), 4)
        state = waited.state
        const text = waited.text
        // 她身上是 active：人不在药市的时候，墙角那几句话一个字都不该传到集市西头。
        const leaked = ['出汗了', '他叫小豆', '那把药末顶到这儿了', '把一个纸包塞给她'].find(part => text.includes(part))
        if (leaked) problem(`玩家在集市西头，却收到了她在药市墙角说的话（active 漏声）：「${leaked}」`)
        if (!has(state, 'the_mother_has_the_herb(player)')) {
          problem(`半副药没有送到（玩家不在药市的时候也该送到）：${text.split('\n').slice(-2).join(' / ').slice(0, 80)}`)
        } else if (!has(state, 'child_fever_broke(player)')) {
          problem('药到了，烧却没退——这一档的收场没有推进')
        } else if (!has(state, 'child_barely_lives(player)')) {
          problem('半副药只该救到「落咳」这一档，世界没有走到 child_barely_lives')
        } else {
          say('二：半副药送到、烧退了、孩子落下咳嗽——救了一半')
        }
      }
    }
  }
}

// ---------------------------------------------------------------- 一、好了（御医）
{
  let state = travel(game.start(3).state, 'loc:herb_market')
  if (where(state) !== 'loc:herb_market') problem('走不到药市（收场一）')
  else {
    state = choose(menuOf(state, 'char:patient'), '看看孩子')
    if (!state) problem('收场一：打不开「看看孩子」')
    else {
      const menu = menuOf(state, 'char:patient')
      const spec = game.option(menu, '把孩子抱到御医面前')
      const run = game.execute(menu, spec, { want: 'success' })
      state = run.state
      if (!has(state, 'healer_gave_the_powder(player)')) {
        problem('判定成功之后御医没有给药（healer_gave_the_powder 没设上）')
      } else {
        const waited = wait(leaveMenu(state), 4)
        state = waited.state
        if (!has(state, 'child_recovered(player)')) {
          problem(`御医给了药，孩子却没有好起来：${waited.text.split('\n').slice(-2).join(' / ').slice(0, 90)}`)
        } else {
          say('一：御医蹲下来看了孩子、把药给了；过一夜孩子醒了，还问玩家饿不饿')
        }
        if (!has(state, 'likes(char:royal_healer, player)')) {
          problem('御医救了孩子，可他并不因此记得玩家的情（likes(char:royal_healer, player) 没设上）')
        }
      }
    }
  }
}

// ---------------------------------------------------------------- 三、她走了（谁也不来）
{
  let state = travel(game.start(3).state, 'loc:herb_market')
  if (where(state) !== 'loc:herb_market') problem('走不到药市（收场三）')
  else {
    const before = where(state)
    state = choose(menuOf(state, 'char:patient'), '看看孩子')
    if (!state) problem('收场三：打不开「看看孩子」')
    else {
      // 她只在**你走了**的时候数：先离开药市，在别处待够，再回来。
      state = travel(state, 'loc:market_east')
      const waited = wait(state, 12)
      state = waited.state
      if (waited.text.includes('墙角空了')) problem('玩家还在市集东头，就收到了药市墙角的旁白（active 漏声）')
      const back = []
      state = travel(state, 'loc:herb_market', back)
      const afterReturn = wait(state, 1)
      state = afterReturn.state
      const backText = [...back, afterReturn.text].join('\n')
      if (!has(state, 'saw_the_empty_corner(player)') || !backText.includes('墙角空了')) {
        problem(`回到药市没有看见空掉的那个墙角（玩家读到的最后两行：${backText.split('\n').slice(-2).join(' / ').slice(0, 90)}）`)
      } else if (!has(state, 'the_mother_moved_on(player)')) {
        problem(`看过孩子、离开又等够之后，她还在原地——「没做什么也会有结果」这一档没有发生`)
      } else if (where(state) !== before) {
        problem('她走了，可是玩家被挪了地方（收场三不该动玩家）')
      } else if (!has(state, 'at(char:patient, loc:cathedral_lane)')) {
        problem('她离开了墙角，却没有去别的地方——世界没有接住这一步')
      } else {
        say('三：你走开、再回来，墙角空了——她抱着孩子去了教堂巷')
      }
    }
  }
}

// ---------------------------------------------------------------- 四、失败路线（被让开，但仍然收场）
{
  let state = travel(game.start(3).state, 'loc:herb_market')
  if (where(state) !== 'loc:herb_market') problem('走不到药市（失败路线）')
  else {
    state = choose(menuOf(state, 'char:patient'), '看看孩子')
    if (!state) problem('失败路线：打不开「看看孩子」')
    else {
      const menu = menuOf(state, 'char:patient')
      const spec = game.option(menu, '把孩子抱到御医面前')
      const run = game.execute(menu, spec, { want: 'failure' })
      state = run.state
      if (!has(state, 'healer_slipped_past(player)')) problem('判定失败之后，世界没有记下「他让开了」')
      // 失败之后玩家还能走另一条：苔丝那儿买半副。
      state = travel(state, 'loc:market_west')
      state = choose(menuOf(state, 'char:herb_woman'), '给东西')
      if (state) {
        const coin = list(state).find(choice => String(choice.label).includes('铜币'))
        state = coin ? game.select(state, coin.id).state : null
      }
      if (!state) problem('失败路线走不下去：苔丝那儿买不到药')
      else {
        const waited = wait(leaveMenu(state), 4)
        state = waited.state
        if (!has(state, 'the_mother_has_the_herb(player)')) {
          problem('被御医让开之后，另一条路（苔丝）也断了——这就是卡死')
        } else if (!has(state, 'child_barely_lives(player)')) {
          problem('失败路线的收场没有落地（既没救活也没落咳）')
        } else {
          say('四：御医让开了，苔丝那条半副药仍然走到了收场')
        }
      }
    }
  }
}

for (const text of lines) console.log(`· ${text}`)
for (const text of problems) console.log(`- ${text}`)
console.log(problems.length ? `${problems.length} 个问题。` : '三种收场与失败路线都走得通。')
process.exitCode = problems.length ? 1 : 0
