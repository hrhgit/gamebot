// 支线「空仓」走一遍：三处对不上 → 把两件事摆到总管面前 → 三年的画押 → 三种收场。
//
// 这条检查不看规则文件长什么样，只看玩家真走的时候：
// 话说不说得出口（告诉/问/许诺这三层菜单里有没有那一格）、
// 摆到一起之后他认不认、三种收场是不是各改到了世界里、之后有没有别人提起。
//
// 九种走法，每种都从开局走（真走，不瞬移；关口上需要掷骰的地方按「必须成」走过去）：
//   一、揭发：肉铺 → 箍桶铺 → 大厅（先说肉，挨一句推回去；再说桶，他才摊开纸）→ 问年志
//            → 大教堂读旧年志 → 王后寝宫外告诉她 → 三种事实落地 → 三条回声
//   二、替他遮：同一路走到「摊开纸」，然后许诺替他看着一样东西（答应替对方看看那样东西 → 排班表）
//            → 他把那卷纸推进你怀里 → 马厩的回声
//            + 遮了之后那一卷在你怀里：再问年志、去大教堂、回箍桶铺，三处各认得它一次
//   三、不管他：只在箍桶铺问一次，走开，等到天黑再回来 → 门钉了、他按了手印、隔着门说话
//   四、失败路线：只摆一件就停手（他推回去、没认），仍然能走到「不管」那一档的收场
//   五、换一种说法：许诺挑「保证不拿」，告诉王后的不是塞维尔的事（她会自己接上）
//   六、问他「最近在担心什么」：他答的是三年前那一笔，不是把问句念回来（第 23 轮试玩报的）
//   七、收印：站到天黑 → 上塔梯 → 值夜室拿王印 → 回大厅交给他 → 他先认印、再说清拿印做的第一件事，然后才落结局
//   八、揭发之后再给他印：他不接（被架空了，收了也只是一个名字）、印推回来、结局不落；把印给王后，那条原路还在
//   九、三样东西各问一句 + 空着手就问：四种回答各不相同（第 34 轮 lint 抓到的死规则：马厩那句一次都不会响）；
//        外加「肉+马」凑齐那一局，验揭示压过推回话；再从「你最近在担心什么」问到同样两句话，世界也要认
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

class TopicUnavailable extends Error {}
function checkRoute(run) {
  try {
    run()
  } catch (error) {
    if (!(error instanceof TopicUnavailable)) throw error
    problem(`路线缺少点名前的线索 · ${error.message}`)
  }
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
    const choice = game.choices(current).choices.find(option => option.label === step)
    if (!choice) throw new TopicUnavailable(`${personLabel} · ${where(current)} · 问不到「${secretLabel}」（缺「${step}」）`)
    current = game.select(current, choice.id).state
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

/** 许诺替他看着一样东西（a1 改过句型：向人的「答应替对方看看」收窄成"那样东西"）：许诺 → 答应替对方看看那样东西 → 哪一样。 */
function promiseToLook(state, who, thingLabel = '排班表') {
  let current = talk(state, who)
  for (const step of ['许诺', '答应替对方看看那样东西', thingLabel]) {
    if (!current) return null
    current = choose(current, step)
  }
  return current
}

/** 问他最近在担心什么：说话 → 问一问 → 问[他/她]最近在担心什么 → 谁 → 哪一件。 */
function askFear(state, who, personLabel, fearLabel) {
  let current = talk(state, who)
  current = current && choose(current, '问一问')
  if (!current) return null
  const ask = game.choices(current).choices.find(choice => /最近在担心什么/.test(choice.label))
  if (!ask) {
    problem(`没有「问…最近在担心什么」这一项，现在是：${game.choices(current).choices.map(choice => choice.label).join(' / ')}`)
    return null
  }
  current = game.select(current, ask.id).state
  for (const step of [personLabel, fearLabel]) {
    if (!current) return null
    current = choose(current, step)
  }
  return current
}

/** 问他最近在担心什么（默认问法）：说话 → 问一问 → 问[他/她]最近在担心什么 → 谁 → 第一项（「直接问「什么」」）。
 *  b3 抓到的：点名某一项才会走到我的规则；默认那项发出去的是 `?`，我的 `when` 必须接得住它。 */
function askFearDefault(state, who, personLabel) {
  let current = talk(state, who)
  current = current && choose(current, '问一问')
  if (!current) return null
  const ask = game.choices(current).choices.find(choice => /最近在担心什么/.test(choice.label))
  if (!ask) {
    problem(`没有「问…最近在担心什么」这一项，现在是：${game.choices(current).choices.map(choice => choice.label).join(' / ')}`)
    return null
  }
  current = game.select(current, ask.id).state
  current = current && choose(current, personLabel)
  if (!current) return null
  const first = game.choices(current).choices.find(choice => choice.label !== '取消')
  return first ? game.select(current, first.id).state : null
}

/** 问一个人想要什么：问一问 → 问某人想要什么 → 谁 → 直接问「什么」。 */
function askWant(state, who, personLabel) {
  let current = talk(state, who)
  for (const step of ['问一问', '问某人想要什么', personLabel, '直接问「什么」']) {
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
  current = askFearDefault(current, 'char:butcher', '格蕾塔')
  if (!current || !check(has(current, 'heard_the_meat_from_the_butcher(player)'), '问屠夫「城堡照样每天要肉」，她没说')) return current
  say(`屠夫：${spoken(current)}`)

  current = goToPerson(current, 'char:cooper')
  current = current && askFearDefault(current, 'char:cooper', '恩德')
  if (!current || !check(has(current, 'heard_the_barrels_from_the_cooper(player)'), '问恩德「没人存粮了」，他没说')) return current
  say(`恩德：${spoken(current)}`)
  return current
}

// ---------- 一、揭发 ----------
checkRoute(() => {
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
  check(state !== null && has(state, 'knows(player, secret:chronicle_gone)'), '那一卷摊开之后，世界没记下「你知道年志缺了这件事」')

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

  // 默认问法问王后「想要什么」（菜单第一项）：她该说「你手上没有纸……他只让人看一角」——
  // 这一条同样栽过"点名才响、默认不响"的跟头（b7-32），所以这里测的是默认那一项
  const queenWant = state && askWant(state, 'char:queen', '伊瑟')
  check(queenWant !== null && /没有纸|看了一角/.test(spoken(queenWant)),
    `（王后·默认问法）问王后想要什么，她说的不是「你手上没有纸」那段：${queenWant ? spoken(queenWant) : '（卡住）'}`)
  if (queenWant) { say(`问王后想要什么：${spoken(queenWant).split('\n').slice(-1)[0]}`); state = queenWant }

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
    const queenLine = askSecret(stewardLine ?? hall, 'char:queen', '伊瑟', '国王睡下前的交代')
    check(queenLine && /纸说的/.test(spoken(queenLine)), '揭发之后在大厅问王后，她没有说是纸说的')
    if (queenLine) say(`大厅里的王后：${spoken(queenLine)}`)

    // 阿德里安的纸有了结果：揭发之后问他想要什么（默认问法），他得说出「没人会签我那张纸了」
    check(queenLine !== null && has(queenLine, 'the_nobles_paper_will_not_be_signed(char:noble)'),
      '（阿德里安）揭发之后，他那张纸的处境没有记下来（the_nobles_paper_will_not_be_signed）')
    const nobleAfter = queenLine && askWant(queenLine, 'char:noble', '阿德里安')
    check(nobleAfter && /没人会签|三个星期/.test(spoken(nobleAfter)),
      `（阿德里安）揭发之后问他想要什么，他没说出那张纸再没人能签：${nobleAfter ? spoken(nobleAfter) : '（卡住）'}`)
    if (nobleAfter) say(`大厅里的阿德里安：${spoken(nobleAfter)}`)

    // 揭发之后再问他怕什么：那件事已经落在纸上了，他不怕问（也不能回到把问句念回来的兜底）
    const fearAfter = askFear(queenLine ?? hall, 'char:steward', '塞维尔', '账上有一笔对不上')
    check(fearAfter && /纸/.test(spoken(fearAfter)) && !/我怕账上有一笔对不上/.test(spoken(fearAfter)),
      `揭发之后再问塞维尔他怕什么，他的回答没有跟着局面变：${fearAfter ? spoken(fearAfter) : '（卡住）'}`)
    if (fearAfter) say(`揭发之后他怕什么：${spoken(fearAfter)}`)
  }

  // 揭发之后不能再替他遮：两种收场互斥
  if (state) {
    const tryShield = promiseToLook(travel(state, 'loc:castle_hall'), 'char:steward')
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
})

// ---------- 二、替他遮 ----------
checkRoute(() => {
  let state = gatherTwoThings(game.start(1).state)
  state = travel(state, 'loc:castle_hall')
  state = askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
  if (!check(state !== null && has(state, 'steward_admitted_the_roll(player)'), '（遮）两处对不上摆回去，他没有认')) {
    say('（遮）没能走到认这一步')
  } else {
    state = promiseToLook(state, 'char:steward')
    check(state !== null && has(state, 'steward_owes_you_over_granary(player)'), '许诺替他看，他没有把那卷纸给你')
    check(state !== null && has(state, 'you_hold_his_three_years(player)'), '三年的账没有落到你手上')
    check(state !== null && !has(state, 'the_granary_is_public(player)'), '遮了这一档，事情却已经公开了')
    if (state) say(`他推过来：${spoken(state)}`)

    // 遮了之后，这一卷在你怀里，世界上有三处人认得它（问年志 / 大教堂 / 箍桶铺各一句）
    if (state) {
      const again = askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
      check(again && /不在我这儿|只有你一个人知道/.test(spoken(again)),
        `（遮·之后）拿着那一卷再问年志，他还是像没事人一样：${again ? spoken(again) : '（卡住）'}`)
      check(again && !has(again, 'the_granary_is_public(player)'), '（遮·之后）问一句年志，事情就公开了')
      if (again) say(`遮了之后再问年志：${spoken(again)}`)
      state = again ?? state
    }

    if (state) {
      const church = askSecret(travel(state, 'loc:cathedral'), 'char:cathedral_monk', '伊尔玛', '缺了三个月的那本年志')
      check(church && /原本|缺的/.test(spoken(church)),
        `（遮·之后）带着那一卷去大教堂，修士没有认出这是原本：${church ? spoken(church) : '（卡住）'}`)
      if (church) say(`遮了之后的大教堂：${spoken(church)}`)
      state = church ?? state
    }

    if (state) {
      const barrel = askSecret(goToPerson(state, 'char:cooper'), 'char:cooper', '恩德', '没人存粮了')
      check(barrel && /卷法|别在我这儿打开/.test(spoken(barrel)),
        `（遮·之后）带着那一卷回箍桶铺，恩德没有从卷法上认出它：${barrel ? spoken(barrel) : '（卡住）'}`)
      check(barrel && !has(barrel, 'cooper_took_the_blame(player)'), '（遮·之后）替人遮了，铺子还是被钉上了')
      if (barrel) say(`遮了之后的箍桶铺：${spoken(barrel)}`)
      state = barrel ?? state
    }

    if (state) {
      state = travel(state, 'loc:castle_stables')
      const line = askSecret(state, 'char:stable_hand', '贝恩', '马厩里空着的那一格')
      check(line && /总管|那一格/.test(spoken(line)), '遮了之后去马厩，贝恩没有提起总管自己来看过那一格')
      if (line) say(`遮了之后的马厩：${spoken(line)}`)
    }
  }
})

// ---------- 三、不管他（世界自己往前走） ----------
checkRoute(() => {
  let state = goToPerson(game.start(1).state, 'char:cooper')
  state = askSecret(state, 'char:cooper', '恩德', '没人存粮了')
  check(has(state, 'heard_the_barrels_from_the_cooper(player)'), '（不管）没有先听到恩德的话')
  // 人在别处等到天黑：铺子那头的门不会自己钉上——「不管」是玩家回去才看见的（谁说话，谁得跟你同处一格）
  state = waitUntilNight(state, 'loc:cathedral')
  const away = state
  check(away && !has(away, 'cooper_took_the_blame(player)'),
    '（不管·不在场）人在大教堂，城南铺子的门却自己钉上了——这条 tick 规则跑到别的格子里开口了')
  if (away) say(`在大教堂等到 ${hourOf(away)} 点：铺子那边还是原来的样子`)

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
})

// ---------- 四、失败路线：只拿到一件就回去问，他把你推回去，但世界照样收场 ----------
checkRoute(() => {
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
})

// ---------- 五、换一种说法：许诺「保证不拿」、说一件不是粮的事，也应该有人接 ----------
checkRoute(() => {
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

    // 说的是马厩里空着的那一格（贝恩确实知道这件事，跟塞维尔无关，也不是「国王还睡着」那句——那一句 b4 给王后写了专门的回答）：
    // 她照样从你眼睛里看出来，跟你走一趟
    let her = asked && travel(asked, 'loc:queen_chamber_door')
    her = her && tellSecret(her, 'char:queen', '她', '贝恩', '没人存粮了')
    check(her !== null && has(her, 'the_granary_is_public(player)'), '（换说法）跟王后说的不是塞维尔的事，她没有把这件事拿到大厅去')
    if (her) say(`换一种说法告诉她：${spoken(her)}`)
  }
})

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

  // 听过他怕什么，世界要记下；而且这记性在别处有一张嘴：大厅角落的阿德里安会提起
  check(again !== null && has(again, 'heard_what_they_fear(char:steward, dread:loose_ends)'),
    '（担心）他把那一笔说出来了，世界却没记下「你听过他怕什么」')
  const witness = again && askFear(again, 'char:noble', '阿德里安', '那张纸作废')
  check(witness && /你问过他怕什么|他跟你说了/.test(spoken(witness)),
    `（担心）听过总管怕什么之后问阿德里安怕什么，他没有把这件事接上：${witness ? spoken(witness) : '（卡住）'}`)
  if (witness) say(`阿德里安：${spoken(witness)}`)

  // 阿德里安那条也要接默认问法（不点名，只问「你怕什么」）
  const witnessPlain = again && askFearDefault(again, 'char:noble', '阿德里安')
  check(witnessPlain && /你问过他怕什么|他跟你说了/.test(spoken(witnessPlain)),
    `（担心·默认问法）问阿德里安怕什么，他没有把总管那件事接上：${witnessPlain ? spoken(witnessPlain) : '（卡住）'}`)
  if (witnessPlain) say(`阿德里安·默认问法：${spoken(witnessPlain).split('\\n').slice(-1)[0]}`)
}

// ---------- 六之二、默认问法：不点名、直接问「你怕什么」，也得是我写的那一段 ----------
// b3 抓到的：菜单第二项「账上有一笔对不上」是点名；第一项「直接问「什么」」发出去的是 `?`——
// 玩家的默认动作。点名能问出来、默认问不出来，就是"藏在默认选项后面"的兜底。
{
  const state = travel(game.start(1).state, 'loc:castle_hall')
  const plain = askFearDefault(state, 'char:steward', '塞维尔')
  const said = plain ? spoken(plain) : ''
  check(!!plain, '（默认问法）在大厅问塞维尔「你怕什么」，这一句说不出口')
  check(/三年前|头一笔/.test(said), `（默认问法）他答的不是那一笔，是通用那句：${said}`)
  check(!/我怕拖|拖到开春/.test(said), `（默认问法）兜底又回来了（他念的是「我怕拖」）：${said}`)
  check(plain !== null && has(plain, 'steward_told_you_which_year_is_short(player)'),
    '（默认问法）他说了那一笔，世界里没记下——第二次问还会再念')
  if (plain) say(`默认问法：${said.split('\n').slice(-1)[0]}`)
}

// ---------- 七、收印：把王印交给塞维尔，先写清「谁认印、他做什么」，再落结局（review r3 第 47 行） ----------
{
  let state = travel(game.start(1).state, 'loc:castle_hall')
  // 塔梯那道门白天锁着，夜里才开：在大厅站到天黑（走够拍数，不塞时辰）
  for (let guard = 0; guard < 26 && hourOf(state) < 20; guard++) {
    const wait = game.choices(state).choices.find(choice => choice.id === 'wait')
    if (!wait) { problem('（收印）在大厅找不到「在这儿站一会儿」'); break }
    state = game.select(state, 'wait').state
  }
  check(hourOf(state) >= 20, `（收印）没有走到夜里（现在 ${hourOf(state)} 点），塔梯那道门上不去`)

  state = travel(state, 'loc:castle_tower_stairs')
  const up = game.choices(state).choices.find(choice => /往北/.test(choice.label))
  check(!!up, '（收印）塔梯没有往北那一步')
  if (up) state = game.select(state, up.id).state
  check(where(state) === 'loc:night_room', `（收印）往北没有进值夜室，到了 ${where(state)}`)

  state = state && menuOf(state, 'item:royal_seal')
  state = state && choose(state, '拿起')
  check(state !== null && has(state, 'holder(item:royal_seal, player)'), '（收印）值夜室的王印拿不起来')

  state = travel(state, 'loc:castle_hall')
  state = state && menuOf(state, 'char:steward')
  state = state && choose(state, '给东西')
  state = state && choose(state, '王印')
  const said = state ? spoken(state) : ''
  check(/印是真的/.test(said), `（收印）交印那一刻没有交代「谁认印」：${said}`)
  check(/下面都是我的字/.test(said), `（收印）他没有把自己三年的字和这枚印接上——印是怎么变成名义的，玩家看不到：${said}`)
  check(/南门/.test(said) && /落款/.test(said), `（收印）没有交代他拿印做的第一件事（南门/落款换人）：${said}`)
  check(/楼上睡|替他管着/.test(said), `（收印）没有交代王上那一边怎么收：${said}`)
  check(state !== null && has(state, 'ending(story:main, ending:new_ruler)'), '（收印）印交出去了，结局没有落下')
  if (state) say(`收印：${said.replace(/\n/g, ' ')}`)
}

// ---------- 八、揭发之后他也接不了印：印推回来，王后那条路还在（支线的代价落到主线上） ----------
checkRoute(() => {
  let state = gatherTwoThings(game.start(1).state)
  state = state && travel(state, 'loc:castle_hall')
  state = state && askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
  state = state && travel(state, 'loc:cathedral')
  const book = state && menuOf(state, 'item:old_chronicle')
  state = book && choose(book, '读上面的字')
  state = state && travel(state, 'loc:queen_chamber_door')
  state = state && tellSecret(state, 'char:queen', '她', '塞维尔', '年志那三页去哪了')
  check(state !== null && has(state, 'steward_lost_the_hall(char:steward)'), '（收印·揭发后）这一段没能先走到揭发')

  // 等天黑，上塔梯取印（和第七段同一段真路）
  state = state && travel(state, 'loc:castle_hall')
  for (let guard = 0; guard < 26 && state && hourOf(state) < 20; guard++) {
    const wait = game.choices(state).choices.find(choice => choice.id === 'wait')
    if (!wait) break
    state = game.select(state, 'wait').state
  }
  state = state && travel(state, 'loc:castle_tower_stairs')
  const up = state && game.choices(state).choices.find(choice => /往北/.test(choice.label))
  if (up) state = game.select(state, up.id).state
  state = state && menuOf(state, 'item:royal_seal')
  state = state && choose(state, '拿起')
  check(state !== null && has(state, 'holder(item:royal_seal, player)'), '（收印·揭发后）王印没拿到')

  // 递给他：不接，印推回来，结局不落
  state = state && travel(state, 'loc:castle_hall')
  state = state && menuOf(state, 'char:steward')
  state = state && choose(state, '给东西')
  state = state && choose(state, '王印')
  const refused = state ? spoken(state) : ''
  check(/名字|不在厅里/.test(refused), `（收印·揭发后）揭发之后他还是把印收下了：${refused}`)
  check(state !== null && !has(state, 'ending(story:main, ending:new_ruler)'),
    '（收印·揭发后）揭发之后他还是靠这枚印当了摄政——支线说的「少一个能落印的人」没有落到世界上')
  check(state !== null && has(state, 'holder(item:royal_seal, player)'), '（收印·揭发后）他把印推回来了，印却不在玩家手上')
  if (state) say(`揭发之后给他印：${refused}`)

  // 王后那条原路还在：她人就在厅里
  state = state && menuOf(state, 'char:queen')
  state = state && choose(state, '给东西')
  state = state && choose(state, '王印')
  check(state !== null && has(state, 'ending(story:main, ending:new_ruler)'),
    '（收印·揭发后）揭发之后把印给王后，结局也没有落——这条线会把主线的王印路走死')
  if (state) say(`揭发之后把印给她：${spoken(state)}`)
})

// ---------- 九、三样东西各问一句，外加空着手就问：四种回答各不相同 ----------
// 第 34 轮 a2-lint 报的：马厩那条 `if` 和箍桶那条一字不差、分数也一样，排在后面，一次都不会响。
// 现在四条各自守住一种「手上有什么」，这里一种一种问过去。
checkRoute(() => {
  // 一、什么都没拿：他不否认，也不解释，让你先去城里跑一趟
  let empty = travel(game.start(1).state, 'loc:castle_hall')
  empty = empty && askSecret(empty, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(empty !== null && /凭据/.test(spoken(empty)) && /卖肉的、箍桶的、喂马的/.test(spoken(empty)),
    `（空手）什么都没拿就去问年志，他没有让玩家先去城里：${empty ? spoken(empty) : '（卡住）'}`)
  check(empty !== null && !has(empty, 'steward_admitted_the_roll(player)'), '（空手）什么都没拿，他就把那一卷摊开了')
  const emptyAgain = empty && askSecret(empty, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(emptyAgain !== null && /第二遍了/.test(spoken(emptyAgain)),
    `（空手·第二遍）同一句问第二遍，他还是原话——试玩 50 报的就是这个：${emptyAgain ? spoken(emptyAgain) : '（卡住）'}`)
  if (emptyAgain) say(`空手再问一遍：${spoken(emptyAgain).split('\n')[0]}`)
  if (empty) say(`空手去问：${spoken(empty)}`)

  // 二、只有肉铺那一处：他推回去，还差一样
  let meat = goToPerson(game.start(1).state, 'char:butcher')
  meat = meat && askSecret(meat, 'char:butcher', '格蕾塔', '城堡照样每天要肉')
  meat = meat && travel(meat, 'loc:castle_hall')
  meat = meat && askSecret(meat, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(meat !== null && /那三页跟你没关系/.test(spoken(meat)) && /箍桶的、喂马的，各有一本/.test(spoken(meat)),
    `（只有肉）只拿到肉铺那一处就问年志，他没有把话推回去，也没说是谁的账对得上（试玩 46 卡在这）：${meat ? spoken(meat) : '（卡住）'}`)
  check(meat !== null && !has(meat, 'steward_admitted_the_roll(player)'), '（只有肉）只摆了一件，他就认了')
  if (meat) say(`只有肉：${spoken(meat)}`)

  // 被推回来会留下痕迹：大厅角落那个贵族会说总管今天已经问过他「你是什么人」（站一的失败档）
  check(meat !== null && has(meat, 'the_steward_asked_about_you(player)'), '（只有肉）被推回来，世界没有记下「他记着你」')
  const noble = meat && askWant(meat, 'char:noble', '塞维尔')
  check(noble && /总管今天问过我|你是什么人/.test(spoken(noble)),
    `（只有肉）被推回来之后问阿德里安「总管想要什么」，他没有说出总管已经在打听你：${noble ? spoken(noble) : '（卡住）'}`)
  if (noble) say(`阿德里安：${spoken(noble)}`)

  // 三、只有箍桶匠那一处：他问你要的是桶，还是年志
  let barrels = goToPerson(game.start(1).state, 'char:cooper')
  barrels = barrels && askSecret(barrels, 'char:cooper', '恩德', '没人存粮了')
  barrels = barrels && travel(barrels, 'loc:castle_hall')
  barrels = barrels && askSecret(barrels, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(barrels !== null && /桶匠一年来一次/.test(spoken(barrels)),
    `（只有桶）只拿到箍桶铺那一处就问年志，他没有提起桶匠：${barrels ? spoken(barrels) : '（卡住）'}`)
  check(barrels !== null && !has(barrels, 'steward_admitted_the_roll(player)'), '（只有桶）只摆了一件，他就认了')
  if (barrels) say(`只有桶：${spoken(barrels)}`)

  // 四、只有马厩那一处：他笑一下，让你去问马厩的册子（这一句以前是死的）
  let stall = goToPerson(game.start(1).state, 'char:stable_hand')
  stall = stall && askSecret(stall, 'char:stable_hand', '贝恩', '马厩里空着的那一格')
  stall = stall && travel(stall, 'loc:castle_hall')
  stall = stall && askSecret(stall, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(stall !== null && /马厩的册子/.test(spoken(stall)),
    `（只有马）只拿到马厩那一处就问年志，他没有把话指到马厩的册子：${stall ? spoken(stall) : '（卡住）'}`)
  check(stall !== null && !has(stall, 'steward_admitted_the_roll(player)'), '（只有马）只摆了一件，他就认了')
  if (stall) say(`只有马：${spoken(stall)}`)

  // 五、肉 + 马两件凑齐：推回话不能再抢在「他摊开那一卷」前面（排序：3 条 if 的揭示 > 2 条 if 的推回）
  let pair = goToPerson(game.start(1).state, 'char:butcher')
  pair = pair && askSecret(pair, 'char:butcher', '格蕾塔', '城堡照样每天要肉')
  pair = pair && goToPerson(pair, 'char:stable_hand')
  pair = pair && askSecret(pair, 'char:stable_hand', '贝恩', '马厩里空着的那一格')
  pair = pair && travel(pair, 'loc:castle_hall')
  pair = pair && askSecret(pair, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(pair !== null && has(pair, 'steward_admitted_the_roll(player)'),
    `（肉+马）两件都拿齐了，他还是只把你推回去——推回话抢在了摊纸前面：${pair ? spoken(pair) : '（卡住）'}`)
  check(pair !== null && has(pair, 'you_saw_three_years_of_full(player)'), '（肉+马）他认了，却没让你看见三年都是「满」')
  if (pair) say(`肉 + 马：${spoken(pair)}`)

  // 随便应一句（哪怕应的是殿里别的东西），他也把卷给你——试玩 48 的玩家以为必须点中"那卷纸"，停在这里
  const anyPromise = pair && promiseToLook(pair, 'char:steward', '王座')
  check(anyPromise !== null && has(anyPromise, 'you_hold_his_three_years(player)'),
    '（应一句）应的是殿里别的东西，他就没把卷给出来——玩家会以为必须选中那卷纸（试玩 48 卡在这）')
  if (anyPromise) say(`应一句别的东西：${spoken(anyPromise).split('\n')[0]}`)

  // 六、问「你最近在担心什么」听到的也是同一句话：世界要认（试玩 45 的玩家就是这么听到的）
  let fear = goToPerson(game.start(1).state, 'char:butcher')
  fear = fear && askFear(fear, 'char:butcher', '格蕾塔', '继续给那些人送肉')
  check(fear !== null && has(fear, 'heard_the_meat_from_the_butcher(player)'),
    '（从怕的事问）格蕾塔说了城堡照样要肉，世界却没记下——玩家听过了、回去问年志还被当空手')
  if (fear) say(`问她怕什么：${spoken(fear).split('\n')[0]}`)

  fear = fear && goToPerson(fear, 'char:cooper')
  fear = fear && askFear(fear, 'char:cooper', '恩德', '日子空得连桶都不用装')
  check(fear !== null && has(fear, 'heard_the_barrels_from_the_cooper(player)'),
    '（从怕的事问）恩德说了没人存粮，世界却没记下')
  if (fear) say(`问他怕什么：${spoken(fear).split('\n')[0]}`)

  // 两处都是从「怕什么」问到的，回去问年志，他应该认得（不然这条路等于堵死）
  fear = fear && travel(fear, 'loc:castle_hall')
  fear = fear && askSecret(fear, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(fear !== null && has(fear, 'steward_admitted_the_roll(player)'),
    `（从怕的事问）两处都问到了，回去问年志他却不认：${fear ? spoken(fear) : '（卡住）'}`)
  if (fear) say(`从「怕什么」问到两处之后：${spoken(fear).split('\n')[0]}`)

  // 默认问法（不点名，只问「你怕什么」）也要认：玩家第一眼看到的就是这一项
  let plain = goToPerson(game.start(1).state, 'char:butcher')
  plain = plain && askFearDefault(plain, 'char:butcher', '格蕾塔')
  check(plain !== null && has(plain, 'heard_the_meat_from_the_butcher(player)'),
    `（从怕的事问·默认）不点名只问「你怕什么」，世界没认那句肉铺线索：${plain ? spoken(plain) : '（卡住）'}`)
  if (plain) say(`默认问法问她怕什么：${spoken(plain).split('\n').slice(-1)[0]}`)
})

// ---------- 十、门里那位不出来：把事告诉莉，她真的带进去（门口那句「跟我说也一样」不是空话） ----------
checkRoute(() => {
  let state = gatherTwoThings(game.start(1).state)
  state = state && travel(state, 'loc:castle_hall')
  state = state && askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(state !== null && has(state, 'you_saw_three_years_of_full(player)'), '（莉）这一段没能先走到「看过那一卷」')
  state = state && travel(state, 'loc:queen_chamber_door')
  const told = state && tellSecret(state, 'char:maid', '她', '塞维尔', '年志那三页去哪了')
  check(told !== null && has(told, 'the_granary_is_public(player)'),
    `（莉）把事告诉莉，她没有带进去——门口那句「跟我说也一样」就成了空话：${told ? spoken(told) : '（卡住）'}`)
  check(told !== null && has(told, 'steward_lost_the_hall(char:steward)'), '（莉）她带进去了，总管却还坐在厅里')
  check(told !== null && has(told, 'at(char:queen, loc:castle_hall)'), '（莉）王后没有走到大厅——这条入口只改了一半')
  if (told) say(`告诉莉：${spoken(told)}`)
})

// ---------- 十之二、敲王后的门：玩家最自然的动作（试玩 51 就是敲门），莉在门边把事接过去 ----------
checkRoute(() => {
  let state = gatherTwoThings(game.start(1).state)
  state = state && travel(state, 'loc:castle_hall')
  state = state && askSecret(state, 'char:steward', '塞维尔', '年志那三页去哪了')
  check(state !== null && has(state, 'you_saw_three_years_of_full(player)'), '（敲门）这一段没能先走到「看过那一卷」')
  state = state && travel(state, 'loc:queen_chamber_door')
  const door = state && menuOf(state, 'item:queen_door')
  const knock = door && choose(door, '敲一敲门')
  check(knock !== null && has(knock, 'the_granary_is_public(player)'),
    `（敲门）看过那一卷之后敲王后的门，莉没有把那件事接过去——门口那句「跟我说也一样」在敲门的动作上不成立：${knock ? spoken(knock) : '（卡住）'}`)
  check(knock !== null && has(knock, 'at(char:queen, loc:castle_hall)'), '（敲门）她把话带进去了，王后却没有走到大厅')
  if (knock) say(`敲王后的门：${spoken(knock)}`)
})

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
  console.log('\n三处对不上、三年的画押、三种收场、一条失败路线，连「他担心的是哪一笔」都问得出具体的答案；交印那一刻，他先认印、再说清拿印做的第一件事，然后才落结局；揭发之后他就不接这枚印了——王后那条路还在；三样东西各问一句、空着手也有一句，四句话都不一样；遮了之后那一卷在你怀里，塞维尔自己、大教堂和箍桶铺各认得它一次。')
}
