// 支线「空仓」走一遍：三处对不上 → 把两件事摆到总管面前 → 三年的画押 → 三种收场。
//
// 这条检查不看规则文件长什么样，只看玩家真走的时候：
// 话说不说得出口（告诉/问/许诺这三层菜单里有没有那一格）、
// 摆到一起之后他认不认、三种收场是不是各改到了世界里、之后有没有别人提起。
//
// 六种走法，每种都从开局走（真走，不瞬移；关口上需要掷骰的地方按「必须成」走过去）：
//   一、揭发：肉铺 → 箍桶铺 → 大厅（先说肉，挨一句推回去；再说桶，他才摊开纸）→ 问年志
//            → 大教堂读旧年志 → 王后寝宫外告诉她 → 三种事实落地 → 三条回声
//   二、替他遮：同一路走到「摊开纸」，然后许诺替他自己看 → 他把那卷纸推进你怀里 → 贝恩那边的回声
//   三、不管他：只在箍桶铺问一次，走开，等到天黑再回来 → 门钉了、他按了手印、隔着门说话
//   四、失败路线：只摆一件就停手（他推回去、没认），仍然能走到「不管」那一档的收场
//   五、换一种说法：许诺挑「保证不拿」，告诉王后的不是塞维尔的事（她会自己接上）
//   六、问他「最近在担心什么」：他答的是三年前那一笔，不是把问句念回来（第 23 轮试玩报的）
//
// 退出码：0 全过；1 世界坏了；2 这条检查自己坏了。
import { openGame } from './kit/index.mjs'

const problems = []
const lines = []
const say = text => lines.push(text)
const problem = text => problems.push(text)
const check = (ok, message) => {
  if (!ok) problems.push(message)
  return ok
}

process.on('uncaughtException', error => {
  if (problems.length) for (const item of problems) console.log(`✗ ${item}`)
  console.log('这条检查自己坏了（不是世界坏了）：', error?.stack ?? error)
  process.exitCode = 2
})
process.on('unhandledRejection', error => {
  if (problems.length) for (const item of problems) console.log(`✗ ${item}`)
  console.log('这条检查自己坏了（不是世界坏了）：', error?.stack ?? error)
  process.exitCode = 2
})

const game = await openGame()
const where = state => game.view(state).location
const facts = state => game.view(state).facts
const has = (state, fact) => facts(state).includes(fact)

function travel(state, place, budget = 400) {
  let current = state
  for (let i = 0; i < budget; i++) {
    if (where(current) === place) return current
    const before = where(current)
    const trip = game.go(current, place)
    current = trip.state
    if (where(current) === place) return current
    if (trip.next) {
      const run = game.execute(current, trip.next, { want: 'success' })
      if (!run.state) return current
      current = run.state
      continue
    }
    // 走不过去时，先看这一格有没有“本地才有的那一下”（门房、渡船这类地方动作）。
    // 玩家在这种地方点的是它，检查也得点它，不然会以为路断了。
    if (where(current) === before) {
      const all = game.choices(current).choices
      const local = all.find(choice => /(^|["'])place(\.|["']|:)/.test(String(choice.id)))
      if (process.env.A2_GRANARY_TRACE) console.log(`  [trace] 停在 ${before}，本地动作：${local ? local.label : '（没有）'}`)
      if (!local) return current
      current = game.select(current, local.label).state
      continue
    }
  }
  return current
}

function pick(state, wanted) {
  const found = game.choices(state).choices.filter(choice => choice.label === wanted)
  if (!found.length) {
    problem(`菜单里没有「${wanted}」，现在是：${game.choices(state).choices.map(choice => choice.label).join(' / ')}`)
    return null
  }
  return found[0]
}

function choose(state, wanted, note = '') {
  const choice = pick(state, wanted)
  if (!choice) return null
  const answer = game.select(state, choice.id)
  if (note) say(`${note}${String(answer.text ?? '').split('\n')[0]}`)
  return answer.state
}

function menuOf(state, id) {
  try {
    return game.objectMenu(state, id).state
  } catch (error) {
    problem(`打不开 ${id}：${error.message}`)
    return null
  }
}

/** 走到某个人身边（他可能在走：恩德在铺子和市集西头之间来回）。 */
function goToPerson(state, id, tries = 6) {
  let current = state
  for (let i = 0; i < tries; i++) {
    if (game.view(current).people.some(person => person.id === id)) return current
    const place = game.locate(current, id)
    if (!place) return current
    current = travel(current, place)
  }
  return current
}

const talk = (state, who) => {
  const menu = menuOf(state, who)
  return menu ? choose(menu, '说话') : null
}

/** 问一个人一件内情：问一问 → 问对方知不知道这件内情 → 谁 → 哪一件。 */
function askSecret(state, who, personLabel, secretLabel) {
  let current = talk(state, who)
  for (const step of ['问一问', '问对方知不知道这件内情', personLabel, secretLabel]) {
    if (!current) return null
    current = choose(current, step)
  }
  return current
}

/** 告诉一个人「某人知不知情」：说一下 → 说他知不知情 → 谁 → 哪一件。 */
function tellSecret(state, who, pronoun, personLabel, secretLabel) {
  let current = talk(state, who)
  for (const step of ['说一下', `说${pronoun}知不知情`, personLabel, secretLabel]) {
    if (!current) return null
    current = choose(current, step)
  }
  return current
}

/** 许诺替他看看：许诺 → 答应替对方看看 → 谁。 */
function promiseToLook(state, who, personLabel) {
  let current = talk(state, who)
  for (const step of ['许诺', '答应替对方看看', personLabel]) {
    if (!current) return null
    current = choose(current, step)
  }
  return current
}

/** 问他最近在担心什么：问一问 → 问他最近在担心什么 → 谁 → 哪一件。 */
function askFear(state, who, personLabel, fearLabel) {
  let current = talk(state, who)
  for (const step of ['问一问', '问他最近在担心什么', personLabel, fearLabel]) {
    if (!current) return null
    current = choose(current, step)
  }
  return current
}

/** 点开一个人再打量他（回来的时候，这一下最稳：招呼只会打第一次）。 */
function lookAt(state, who) {
  let current = state
  for (let guard = 0; guard < 6; guard++) {
    const list = game.choices(current).choices
    if (list.some(entry => entry.id === `open:${who}`)) break
    const cancel = list.find(entry => entry.id === 'cancel' || entry.label === '取消')
    if (!cancel) break
    current = game.select(current, cancel.id).state
  }
  const menu = menuOf(current, who)
  return menu ? choose(menu, '打量') : null
}

/** 从一句话里取出他真说出口的那几行（去掉模板重复）。 */
const spoken = state => String(game.view(state).last ?? '')

/** 现在的时辰（世界从 08:00 起，一拍一小时）。 */
const hourOf = state => game.view(state).hour

/** 走开到别处，让世界往夜里走（每一拍一小时），走到 hour>=20 为止。 */
function waitUntilNight(state, stage = 'loc:city_wall_west') {
  // 在箍桶铺隔壁等天黑：最后一步是「走进铺子」，这样不会因为路上折腾把时辰走掉
  let current = travel(state, stage)
  for (let guard = 0; guard < 26; guard++) {
    const hour = hourOf(current)
    if (process.env.A2_GRANARY_TRACE) console.log(`  [trace] 等到夜里：现在 ${hour} 点，在 ${where(current)}`)
    if (hour >= 20) return current
    const wait = game.choices(current).choices.find(choice => choice.id === 'wait')
    if (!wait) { problem('在广场找不到「在这儿站一会儿」'); return current }
    current = game.select(current, 'wait').state
  }
  return current
}

// ---------- 入口：三处对不上 ----------
function gatherTwoThings(state) {
  let current = goToPerson(state, 'char:butcher')
  current = askSecret(current, 'char:butcher', '格蕾塔', '城堡照样每天要肉')
  if (!current || !check(has(current, 'heard_the_meat_from_the_butcher(player)'), '问屠夫「城堡照样每天要肉」，她没说')) return current
  say(`屠夫：${spoken(current)}`)

  current = goToPerson(current, 'char:cooper')
  current = current && askSecret(current, 'char:cooper', '恩德', '没人存粮了')
  if (!current || !check(has(current, 'heard_the_barrels_from_the_cooper(player)'), '问恩德「没人存粮了」，他没说')) return current
  say(`恩德：${spoken(current)}`)
  return current
}

// ---------- 一、揭发 ----------
{
  let state = gatherTwoThings(game.start(1).state)
  state = travel(state, 'loc:castle_hall')
  check(where(state) === 'loc:castle_hall', `走不到大厅（停在 ${where(state)}，这一格的选项：${game.choices(state).choices.map(choice => choice.label).join(' / ')}）`)

  // 手里有两样对不上，回来问他年志那三页：他把纸卷摊开一角
  state = state && askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
  if (!check(state !== null && has(state, 'steward_admitted_the_roll(player)'), '带着两处对不上回去问他年志，他仍然没有摊开那一卷')) {
    say('（没能走到认这一步）')
  } else {
    say(`他摊开了：${spoken(state)}`)
  }
  check(state !== null && has(state, 'you_saw_three_years_of_full(player)'), '他没让你看见「三年都是满」')
  check(state !== null && has(state, 'the_steward_says_the_numbers_were_copied_out(player)'), '摊开那一卷时，他没有说数目是教堂照他报的抄的')

  // 第二站：再问一次年志——他不再解释，把话推回玩家身上（要问的不是这个，是谁去说）
  state = state && askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(state !== null && /谁去说|不是我/.test(spoken(state)), '再问一次年志，他没有把话推给「谁去说」')
  if (state) say(`再问一次：${spoken(state)}`)

  state = state && travel(state, 'loc:cathedral')
  check(where(state) === 'loc:cathedral', `走不到大教堂（停在 ${where(state)}）`)
  if (state) {
    const book = menuOf(state, 'item:old_chronicle')
    const read = book && choose(book, '读上面的字')
    state = read
    check(state !== null && has(state, 'the_chronicle_disagrees_with_the_seals(player)'), '翻旧年志，没有看到正文和数目对不上')
    if (state) say(`年志：${spoken(state)}`)
  }

  // 修士指路：这话不该在教堂里说，门里头那位等了一个多月
  const hinted = state && askSecret(state, 'char:cathedral_monk', '伊尔玛', '缺了三个月的那本年志')
  check(hinted && /门里头|大厅/.test(spoken(hinted)), '读过旧年志之后问修士，他没有把话指到大厅／门里头')
  if (hinted) { say(`修士：${spoken(hinted)}`); state = hinted }

  // 收场一：告诉王后
  state = state && travel(state, 'loc:queen_chamber_door')
  check(where(state) === 'loc:queen_chamber_door', '走不到王后寝宫外')
  state = state && tellSecret(state, 'char:queen', '她', '塞维尔', '年志那三页去哪了')
  check(state !== null && has(state, 'the_granary_is_public(player)'), '告诉王后之后，这件事没有变成公开的')
  check(state !== null && has(state, 'steward_lost_the_hall(char:steward)'), '揭发之后，总管还坐在大厅里')
  check(state !== null && has(state, 'city_learns_the_granary_is_empty(player)'), '城里不知道没粮')
  check(state !== null && has(state, 'at(char:queen, loc:castle_hall)'), '她说了「跟我走一趟」，人却没有到大厅')
  if (state) say(`王后：${spoken(state)}`)

  // 大厅里两处应当当场看得见：她站在那儿，他桌上什么也不签
  if (state) {
    const hall = travel(state, 'loc:castle_hall')
    const stewardLine = askSecret(hall, 'char:steward', '塞维尔', '年志那三页去哪了')
    check(stewardLine && /今天不办|不签|重抄/.test(spoken(stewardLine)), '揭发之后回大厅问塞维尔，他没有说「今天不办我的事」')
    if (stewardLine) say(`大厅里的总管：${spoken(stewardLine)}`)
    const queenLine = askSecret(stewardLine ?? hall, 'char:queen', '伊瑟', '国王为什么不醒')
    check(queenLine && /纸说的/.test(spoken(queenLine)), '揭发之后在大厅问王后，她没有说是纸说的')
    if (queenLine) say(`大厅里的王后：${spoken(queenLine)}`)

    // 揭发之后再问他怕什么：那件事已经落在纸上了，他不怕问（也不能回到把问句念回来的兜底）
    const fearAfter = askFear(queenLine ?? hall, 'char:steward', '塞维尔', '账上有一笔对不上')
    check(fearAfter && /纸/.test(spoken(fearAfter)) && !/我怕账上有一笔对不上/.test(spoken(fearAfter)),
      `揭发之后再问塞维尔他怕什么，他的回答没有跟着局面变：${fearAfter ? spoken(fearAfter) : '（卡住）'}`)
    if (fearAfter) say(`揭发之后他怕什么：${spoken(fearAfter)}`)
  }

  // 揭发之后不能再替他遮：两种收场互斥
  if (state) {
    const tryShield = promiseToLook(travel(state, 'loc:castle_hall'), 'char:steward', '塞维尔')
    check(tryShield !== null && !has(tryShield, 'you_hold_his_three_years(player)'),
      '揭发之后还能把那卷纸收进怀里——两种收场不该同时成立')
  }

  // 回声（不在原地、不评价玩家）
  if (state) {
    const butcher = travel(state, 'loc:market_butcher')
    const line = askSecret(butcher, 'char:butcher', '格蕾塔', '城堡照样每天要肉')
    check(line && /箍桶|没粮|不信/.test(spoken(line)), '揭发之后回肉铺，屠夫没有提起这件事')
    const monk = travel(state, 'loc:cathedral')
    const line2 = askSecret(monk, 'char:cathedral_monk', '伊尔玛', '缺了三个月的那本年志')
    check(line2 && /重抄|报的数目/.test(spoken(line2)), '揭发之后回大教堂，修士没有提起重抄')
    const village = travel(state, 'loc:village_road_fork')
    const line3 = askSecret(village, 'char:child_ti', '小蒂', '告示上没写的字')
    check(line3 && /没粮/.test(spoken(line3)), '揭发之后回柳渡，小蒂没有听说城里没粮')
  }
}

// ---------- 二、替他遮 ----------
{
  let state = gatherTwoThings(game.start(1).state)
  state = travel(state, 'loc:castle_hall')
  state = askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
  if (!check(state !== null && has(state, 'steward_admitted_the_roll(player)'), '（遮）两处对不上摆回去，他没有认')) {
    say('（遮）没能走到认这一步')
  } else {
    state = promiseToLook(state, 'char:steward', '塞维尔')
    check(state !== null && has(state, 'steward_owes_you_over_granary(player)'), '许诺替他看，他没有把那卷纸给你')
    check(state !== null && has(state, 'you_hold_his_three_years(player)'), '三年的账没有落到你手上')
    check(state !== null && !has(state, 'the_granary_is_public(player)'), '遮了这一档，事情却已经公开了')
    if (state) say(`他推过来：${spoken(state)}`)

    if (state) {
      state = travel(state, 'loc:castle_stables')
      const line = askSecret(state, 'char:stable_hand', '贝恩', '马厩里空着的那一格')
      check(line && /总管|那一格/.test(spoken(line)), '遮了之后去马厩，贝恩没有提起总管自己来看过那一格')
    }
  }
}

// ---------- 三、不管他（世界自己往前走） ----------
{
  let state = goToPerson(game.start(1).state, 'char:cooper')
  state = askSecret(state, 'char:cooper', '恩德', '没人存粮了')
  check(has(state, 'heard_the_barrels_from_the_cooper(player)'), '（不管）没有先听到恩德的话')
  state = waitUntilNight(state)
  state = travel(state, 'loc:cooper')
  check(has(state, 'cooper_took_the_blame(player)'), '天黑之后回箍桶铺，门上没有钉条子（世界没有自己往前走）')
  check(has(state, 'the_granary_owed_its_due(char:cooper)'), '恩德被钉在铺子里，可是「这件事落了地」没有记下来')
  say(`钉了门的铺子：${spoken(state)}`)

  // 门钉上了：再问恩德一句（他可能已经走开，先找到人），他说的不是桶。
  const through = goToPerson(state, 'char:cooper')
  const told = askSecret(through, 'char:cooper', '恩德', '没人存粮了')
  check(told && /手印|卖|页|门/.test(spoken(told)), '钉了门之后再问恩德，他没有说那页纸上写的是什么')
  if (told) say(`钉门之后：${spoken(told)}`)

  if (told) {
    const hall = travel(told, 'loc:castle_hall')
    const line = askSecret(hall, 'char:steward', '塞维尔', '年志那三页去哪了')
    check(line && /签了字|不是我/.test(spoken(line)), '不管那一档之后回大厅，总管没有说那句「签了字」')
  }
}

// ---------- 四、失败路线：只拿到一件就回去问，他把你推回去，但世界照样收场 ----------
{
  let state = goToPerson(game.start(1).state, 'char:cooper')
  state = state && askSecret(state, 'char:cooper', '恩德', '没人存粮了')
  state = travel(state, 'loc:castle_hall')
  state = state && askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(state !== null && !has(state, 'steward_admitted_the_roll(player)'), '（失败路线）只拿到一件，他就认了——这一站不该这么快')
  say(`被推回去：${spoken(state)}`)

  // 这条路上他没认，但世界照样往前走：等到天黑，门还是钉上了
  state = waitUntilNight(state)
  state = travel(state, 'loc:cooper')
  check(has(state, 'cooper_took_the_blame(player)'), '（失败路线）走到头，世界没有收场——这条线会在“没认”这里断掉')
}

// ---------- 五、换一种说法：许诺「保证不拿」、说一件不是粮的事，也应该有人接 ----------
{
  let state = gatherTwoThings(game.start(1).state)
  state = travel(state, 'loc:castle_hall')
  state = state && askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(state !== null && has(state, 'steward_admitted_the_roll(player)'), '（换说法）两处对不上摆回去，他没有认')

  // 许诺「保证不拿」——玩家挑了一样手边的东西，他照样听成「你会替我拿着」
  if (state) {
    let asked = talk(state, 'char:steward')
    asked = asked && choose(asked, '许诺')
    asked = asked && choose(asked, '保证不拿')
    asked = asked && choose(asked, '铜币')
    check(asked && has(asked, 'you_hold_his_three_years(player)') && has(asked, 'steward_owes_you_over_granary(player)'),
      '（换说法）许诺「保证不拿」，他没有把那卷纸交出来')
    if (asked) say(`另一种许诺：${spoken(asked)}`)

    // 说的是国王的事（跟塞维尔无关）：她照样从你眼睛里看出来，跟你走一趟
    let her = asked && travel(asked, 'loc:queen_chamber_door')
    her = her && talk(her, 'char:queen')
    her = her && choose(her, '说一下')
    her = her && choose(her, '说谁睡着不醒')
    her = her && choose(her, '奥德里克')
    check(her !== null && has(her, 'the_granary_is_public(player)'), '（换说法）跟王后说的不是塞维尔的事，她没有把这件事拿到大厅去')
    if (her) say(`换一种说法告诉她：${spoken(her)}`)
  }
}

// ---------- 六、问「最近在担心什么」：他答的是自己那一笔账，不是把问句念回来 ----------
{
  const state = travel(game.start(1).state, 'loc:castle_hall')
  const first = askFear(state, 'char:steward', '塞维尔', '账上有一笔对不上')
  const said = first ? spoken(first) : ''
  check(!!first, '（担心）在大厅问塞维尔最近在担心什么，这一句说不出口')
  check(!/我怕账上有一笔对不上/.test(said), `（担心）他把问句原样念回来了：${said}`)
  check(/三年前|头一笔/.test(said), `（担心）他没有说出具体是哪一年、哪一笔：${said}`)
  check(first !== null && has(first, 'steward_told_you_which_year_is_short(player)'),
    '（担心）他说了那一笔，世界里没有记下来——第二次问还会再念一遍')
  if (first) say(`他担心的那一笔：${said}`)

  const again = first && askFear(first, 'char:steward', '塞维尔', '账上有一笔对不上')
  const twice = again ? spoken(again) : ''
  check(!!again && twice !== said, '（担心）再问一次，他一个字不差地把上一段重复了一遍')
  check(!!again && /说过一遍/.test(twice), `（担心）再问一次，他没有说「说过一遍」，而是：${twice}`)
  if (again) say(`再问一次：${twice}`)
}

// ---------- 输出 ----------
if (lines.length) {
  for (const line of lines) console.log(`· ${line}`)
}
if (problems.length) {
  console.log('')
  for (const item of problems) console.log(`✗ ${item}`)
  console.log(`\n${problems.length} 处不对。`)
  process.exitCode = 1
} else {
  console.log('\n三处对不上、三年的画押、三种收场、一条失败路线，连「他担心的是哪一笔」都问得出具体的答案。')
}
