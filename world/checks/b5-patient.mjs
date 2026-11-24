// 支线「药市的一天」：三种收场、一条失败路线、以及 r3 试玩报回来的几处别扭，都从开局**按玩家的走法**走过去。
//
//   一、好了：掀开布看一眼 → 把孩子抱到御医面前（判定成功，当场拿到药、被告知天亮才退烧）
//         → 过一夜（守着墙角）→ 退烧、孩子醒了 → 退烧后再问她要什么、怕什么，给她吃的
//   二、只挨过今晚：掀开布 → 去苔丝那儿付半副的钱 → 她自己送去 → 烧退了，但孩子落咳
//   三、她走了：看过孩子之后谁也没把药带来，十天过去，墙角的位子空了
//   四、失败路线：抱过去被让开（判定失败）→ 仍然能去买半副 → 支线照样收场
//   五、静心的干草药：标签写着「静心」，她说清这是安神的、不退烧，也替代不了御医的药
//   六、给药以后睡过去：清早给药、当夜在客栈睡到第二天早上，拂晓没有被跳过
//
// 判据只看玩家看得见的结果 + 世界事实上可查的收场；不瞬移（`game.go` 走真路）。
// 第五、六条为了造出「傍晚」「能睡的床」，会直接摆时间/事实——这是检查里造局面，不是给玩家的路。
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

const menuOf = (state, id) => game.objectMenu(state, id).state
const find = (state, regex) => list(state).filter(choice => regex.test(String(choice.label)))[0]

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
  for (let guard = 0; guard < 8; guard++) {
    if (list(current).some(choice => choice.id === 'wait' || choice.label === '在这儿站一会儿')) return current
    const cancel = list(current).find(choice => choice.kind === 'cancel' || choice.id === 'cancel' || choice.label === '取消')
    if (!cancel) return current
    current = game.select(current, cancel.id).state
  }
  return current
}

/** 在她面前问一句：问一问 → 句型 → 人 → 具体那一格。 */
function ask(state, shape, term) {
  let current = menuOf(state, 'char:patient')
  const talk = find(current, /^说话$/)
  if (!talk) return { state, text: '' }
  current = game.select(current, talk.id).state
  current = choose(current, '问一问')
  if (!current) return { state, text: '' }
  const shapeChoice = find(current, shape)
  if (!shapeChoice) return { state: current, text: '' }
  current = game.select(current, shapeChoice.id).state
  const person = find(current, /^一个抱着孩子的人$/)
  if (!person) return { state: current, text: '' }
  current = game.select(current, person.id).state
  const termChoice = find(current, term)
  if (!termChoice) return { state: current, text: '' }
  const answer = game.select(current, termChoice.id)
  return { state: answer.state, text: String(answer.text ?? '') }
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
        const waited = wait(leaveMenu(state), 26)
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
      const said = String(run.text ?? '')
      if (!has(state, 'healer_gave_the_powder(player)')) {
        problem('判定成功之后御医没有给药（healer_gave_the_powder 没设上）')
      } else if (!said.includes('一天三次') || !said.includes('天亮')) {
        problem(`成功送诊当拍没有把「药给了、天亮才退」说出来：${said.split('\n').slice(-2).join(' / ').slice(0, 100)}`)
      } else {
        const untilDawn = (5 - view(state).hour + 24) % 24
        const premature = untilDawn > 0 && has(state, 'child_fever_broke(player)')
        const beforeDawn = wait(leaveMenu(state), Math.max(0, untilDawn - 1))
        if (premature || (untilDawn > 0 && has(beforeDawn.state, 'child_fever_broke(player)'))) {
          problem('收场一：天还没亮，孩子就已经退烧')
        }
        if (untilDawn > 0 && beforeDawn.text.includes('出汗了')) problem('收场一：天还没亮，就播了退烧那句')
        const dawn = wait(beforeDawn.state, 1)
        if (!has(dawn.state, 'child_fever_broke(player)')) {
          problem(`收场一：到了拂晓烧还没退（玩家读到的最后两行：${dawn.text.split('\n').slice(-2).join(' / ').slice(0, 90)}）`)
        } else if (!dawn.text.includes('出汗了')) {
          problem('收场一：玩家守在墙角，退烧这一拍却没有那句「出汗了」')
        } else {
          const wake = wait(dawn.state, 1)
          state = wake.state
          if (!has(state, 'child_recovered(player)')) {
            problem('收场一：烧退了，孩子却没有醒')
          } else if (!wake.text.includes('他叫小豆')) {
            problem('收场一：孩子醒了，她却没有说出孩子的名字')
          } else {
            say('一：御医蹲下来看了孩子、把药给了并说明天亮才退；过一夜孩子醒了，还问玩家饿不饿')
          }
          if (!has(state, 'likes(char:royal_healer, player)')) {
            problem('御医救了孩子，可他并不因此记得玩家的情（likes(char:royal_healer, player) 没设上）')
          }

          // 退烧以后：她要的东西、怕的东西、和一口吃的，都该换成眼下的事。
          const wants = ask(state, /想要什么/, /干草药/)
          if (wants.text.includes('买不起') || wants.text.includes('三枚铜板')) {
            problem(`收场一：退烧以后她还在说没钱买退烧药：${wants.text.split('\n').slice(-1)[0].slice(0, 80)}`)
          } else if (!wants.text.includes('干衣裳')) {
            problem(`收场一：退了烧，被问想要什么，她没有说出眼下要的东西：${wants.text.split('\n').slice(-1)[0].slice(0, 90)}`)
          } else {
            say('一·退烧后：药不用了——她要说的是干衣裳，不是退烧药')
          }
          state = leaveMenu(wants.state)

          // 不点名词、直接问「你想要什么」（菜单第一格）：听见的得是同一件事，
          // 不能落到通用那句「他想要什么，我可不清楚」上。
          const plainly = ask(state, /想要什么/, /^直接问「什么」$/)
          if (!plainly.text.includes('干衣裳')) {
            problem(`收场一：直接问「你想要什么」，她没有说出眼下的东西（通用那句？）：${plainly.text.split('\n').slice(-1)[0].slice(0, 90)}`)
          } else if (plainly.text.includes('买不起')) {
            problem(`收场一：直接问「你想要什么」，她还在说买不起药：${plainly.text.split('\n').slice(-1)[0].slice(0, 90)}`)
          } else {
            say('一·退烧后：不点名词直接问「什么」，答的还是干衣裳那件事（没落到通用那句）')
          }
          state = leaveMenu(plainly.state)

          const worry = ask(state, /现在怎么样/, /^担心$/)
          if (!worry.text.includes('欠下') && !worry.text.includes('冬天')) {
            problem(`收场一：退烧后问她担不担心，她只确认了心情，没有说出现在担心什么：${worry.text.split('\n').slice(-1)[0].slice(0, 90)}`)
          } else {
            say('一·退烧后：她担心的换成了欠下的东西和冷下来的天')
          }
          state = leaveMenu(worry.state)

          const fear = ask(state, /担心什么/, /今天也白等/)
          if (!fear.text.includes('不怕')) {
            problem(`收场一：退烧后问她「怕今天也白等吗」，她还在答怕：${fear.text.split('\n').slice(-1)[0].slice(0, 90)}`)
          }
          state = leaveMenu(fear.state)

          const gift = choose(menuOf(state, 'char:patient'), '给东西')
          const bread = gift ? list(gift).find(choice => /面包/.test(String(choice.label))) : null
          if (!bread) problem('收场一：给不了她面包')
          else {
            const given = game.select(gift, bread.id).text
            if (!String(given).includes('药钱') && !String(given).includes('回去')) {
              problem(`收场一：孩子好了以后再给她吃的，她只说了吃的够几天：${String(given).split('\n').slice(-1)[0].slice(0, 90)}`)
            } else {
              say('一·退烧后：接过面包说的是欠下的药钱和要回去的地方')
            }
          }
          state = leaveMenu(state)

          // 好了以后还看得见孩子，而且不该再把发烧那段念一遍。
          const after = menuOf(state, 'char:patient')
          const look = find(after, /看看孩子/)
          if (!look) problem('收场一：孩子好了以后就看不见他了（菜单里没有「看看孩子」）')
          else {
            const lookRun = game.execute(after, game.option(after, look.label))
            const lookText = String(lookRun.text ?? '')
            if (!lookText.includes('睁着眼')) problem(`收场一：好了以后再看孩子，没有看见他醒着：${lookText.split('\n').slice(0, 2).join(' / ').slice(0, 90)}`)
            if (lookText.includes('四天了')) problem('收场一：孩子好了以后再看一眼，又把「烧了四天」那段念了一遍')
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------- 五、静心的干草药
{
  let state = travel(game.start(3).state, 'loc:herb_market')
  if (where(state) !== 'loc:herb_market') problem('走不到药市（静心草药）')
  else {
    const herbMenu = menuOf(state, 'item:dried_herb')
    const take = find(herbMenu, /^拿起$/)
    if (!take) problem('药市地上那束干草药拿不起来')
    else {
      state = game.select(herbMenu, take.id).state
      const give = choose(menuOf(state, 'char:patient'), '给东西')
      const pickHerb = give ? list(give).find(choice => /干草药/.test(String(choice.label))) : null
      if (!pickHerb) problem('她那儿没有「给东西 → 干草药」')
      else {
        const answer = game.select(give, pickHerb.id)
        state = answer.state
        const text = String(answer.text ?? '')
        if (!text.includes('安神') || !text.includes('不是退烧')) {
          problem(`把标签写「静心」的草药给她，她没说清这药治不治烧：${text.split('\n').slice(-1)[0].slice(0, 100)}`)
        } else if (has(state, 'the_mother_has_the_herb(player)')) {
          problem('静心草药不能退烧，却被记成了「药到手了」——这条慢路会被跳过')
        } else if (!has(state, 'holder(item:dried_herb, char:patient)')) {
          problem('她把静心草药收下了，东西却不在她手上')
        } else {
          say('五：她把「静心」认出来——安神的，不退烧，真药得去市集西头那杆秤那儿找')
        }
      }
    }
  }
}

// ---------------------------------------------------------------- 六、给药以后睡过去
{
  let state = travel(game.start(3).state, 'loc:herb_market')
  if (where(state) !== 'loc:herb_market') problem('走不到药市（睡过去）')
  else {
    // 把时间摆到清早 06:00（step 22 → hour 6）：走到客栈要十几个钟头，到了还是同一天晚上——
    // 睡下去才会跨过 05:00，正好试「拂晓不能被睡过去跳过」。
    state = structuredClone(state)
    state.data.step = 22
    state = choose(menuOf(state, 'char:patient'), '看看孩子')
    if (!state) problem('收场六：打不开「看看孩子」')
    else {
      const menu = menuOf(state, 'char:patient')
      const run = game.execute(menu, game.option(menu, '把孩子抱到御医面前'), { want: 'success' })
      state = leaveMenu(run.state)
      if (!has(state, 'the_mother_has_the_herb(player)')) problem('收场六：御医没给药')
      state = travel(state, 'loc:inn_back')
      state = structuredClone(state)
      if (!facts(state).includes('can_rest_at(char:innkeeper, player)')) {
        state.data.facts.push('can_rest_at(char:innkeeper, player)')
      }
      if (has(state, 'child_fever_broke(player)')) {
        problem('收场六：还没睡，孩子就先退烧了')
      }
      const bed = menuOf(state, 'item:inn_bed')
      const rest = find(bed, /睡一觉/)
      if (!rest) problem('收场六：客栈后堂那张床睡不下去')
      else {
        const slept = game.select(bed, rest.id)
        state = leaveMenu(slept.state)
        // 后堂那一拍上她还在药市：客栈先记下「这一夜过去了」，她的退烧落在下一拍。
        const after = wait(state, 1)
        state = after.state
        if (!has(state, 'child_fever_broke(player)')) problem('收场六：睡了一整夜，孩子的烧却没退（拂晓被跳过了）')
        else say('六：清早给药、当夜睡过去，天亮时烧退了')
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
        const waited = wait(leaveMenu(state), 26)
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
console.log(problems.length ? `${problems.length} 个问题。` : '三种收场、失败路线、静心草药和睡过去那一夜都走得通。')
process.exitCode = problems.length ? 1 : 0
