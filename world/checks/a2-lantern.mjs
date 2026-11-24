// 支线「舱口那盏灯」：守着 / 拿走 / 不管 三种收场，外加一条“拿走之后回头也守不成”的失败路线。
//
// 三种收场都从开局按玩家的走法走到沼泽·沉船（不瞬移）：
//   一、守着：打量灯（手印）→ 等到夜里 → 再看一眼（油是今晚添的）→ 等（脚步）→ 等（一只小手）
//       → 伸手把灯罩扶正（守的那一下）→ 等（孩子自己上来）→ 渡口的女人听见数数
//   二、拿走：打量灯 → 拿起灯 → 走开再回来 → 舱口一直黑着 → 莫尔佳知道你把灯拿走了
//   三、不管：打量两次之后不再伸手，就在船边等 —— 八拍之后油尽灯灭，孩子没有上来 → 莫尔佳知道灯灭了
//   四、失败路线：先拿走灯，再回来想守着 —— 舱口黑着，孩子不上来；灯也不在沉船上了
//   五、守到孩子上来之后又拿走：他把灯丢了——水里不数数了，渡口的女人察觉到了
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

// ---- 说明和检查对得上吗（b1 的习惯：说明里那张表要能反向当检查的索引）----
// 依据文件 `records/branch-notes/a2-lantern.md`：里面每个 `lantern_*` 规则名，都得
//   ① 在 `rules/branch_lantern.json` 里真的存在（改名/删掉之后说明不会变成骗人的）；
//   ② 在这条检查里被断言过（写进检查但有那条规则说明验的人走不到、反过来也一样）。
// 这条判据来自 b1 的教训：**只活在说明里的变化，和只活在检查里的变化，在体感上都等于不存在。**
{
  const { readFileSync, readdirSync } = await import('node:fs')
  const notePath = new URL('../records/branch-notes/a2-lantern.md', import.meta.url)
  const rulesPath = new URL('../rules/branch_lantern.json', import.meta.url)
  // 读自己这份源码：断言里点名规则、或者断言它落的那个事实，两种情况都算“验过”。
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const note = readFileSync(notePath, 'utf8')
  const ruleIds = new Set(JSON.parse(readFileSync(rulesPath, 'utf8')).map(rule => rule.id))
  const named = [...new Set([...note.matchAll(/`(lantern_[a-z0-9_]+)`/g)].map(match => match[1]))]
  const rules = JSON.parse(readFileSync(rulesPath, 'utf8'))
  for (const id of named) {
    const rule = rules.find(item => item.id === id)
    if (!rule) { problem(`说明里提到的 ${id} 在 rules/branch_lantern.json 里已经没有了（改了名还是删了？）`); continue }
    // 断言的形式有两种：点名这条规则，或者断言它落的那个事实（检查里多半断言的是事实）。
    const facts = (rule.then ?? []).map(effect => String(effect.now ?? '')).filter(Boolean).map(text => text.replace(/^not /, ''))
    if (source.includes(id)) continue
    if (facts.some(fact => source.includes(fact))) continue
    problem(`说明里提到 ${id}，但这条检查既没点名它、也没断言它落的那些事实（${facts.join(' / ') || '它不落事实'}）——只写在说明里等于没人验`)
  }
  // 光断言“点名的都还在”是不够的：**表被整段删掉也是绿的**（b1 指出）。
  // 所以再钉三件：那一节还在、四种收场都有行、点名的规则不少于 8 条。
  // 这一节到下一个 `## ` 标题为止：说明后面还有别的表格（比如城里那三处），不能一起算进这张表。
  const section = (note.split('## 收场之后回来看什么')[1] ?? '').split(/\r?\n## /)[0]
  if (!section) problem('说明里没有「收场之后回来看什么」那一节——收场后的变化就没人能看见了')
  else {
    // 只认第一列是四种收场之一的行：旁边另起一张表不归这一节管（b1 的收紧果实）。
    const endings = ['守着', '拿走', '不管', '放回去']
    const rows = section.split('\n').map(line => line.trim())
      .filter(line => line.startsWith('|') && line.endsWith('|'))
      .filter(line => !/^\|[-: ]+\|/.test(line))
      .filter(line => {
        const first = line.split('|')[1] ?? ''
        return endings.some(word => first.includes(word))
      })
    if (rows.length < 4) problem(`「收场之后回来看什么」只有 ${rows.length} 行（四种收场各该有一行）`)
    // **按行判**，不按总量判：一行堆十个名字、别的行写「（待补）」，总数照样过（b1 的收紧）。
    for (const row of rows) {
      if (!/`lantern_[a-z0-9_]+`/.test(row)) problem(`说明的表格里有一行没写规则名：${row.slice(0, 60)}`)
    }
    for (const word of ['守着', '拿走', '不管', '放回去']) {
      const named = rows.filter(row => row.includes(word) && /`lantern_[a-z0-9_]+`/.test(row))
      if (!named.length) problem(`「${word}」那一行没有写规则名（或这个收场整行缺了）`)
    }
  }
  if (named.length < 8) problem(`说明里只点名了 ${named.length} 条规则——少于此数说明那张表被删空过`)
  say(`说明与检查：说明里点名 ${named.length} 条规则，都在规则文件和这条检查里`)
}
const game = await openGame()
const where = state => game.view(state).location
const hour = state => game.view(state).hour
const facts = state => game.view(state).facts
const has = (state, fact) => facts(state).includes(fact)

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

function backToWalk(state) {
  let current = state
  for (let i = 0; i < 6; i++) {
    const cancel = game.choices(current).choices.find(choice => choice.action === 'cancel')
    if (!cancel) break
    current = game.select(current, cancel.id).state
  }
  return current
}

function menuOf(state, id) {
  try {
    return game.objectMenu(backToWalk(state), id).state
  } catch (error) {
    problem(`打不开 ${id}：${error.message}（模式 ${state?.data?.ui?.mode}，选项：${game.choices(state).choices.map(choice => `${choice.label}[${choice.type ?? choice.action ?? ''}]`).join(' / ')}）`)
    return null
  }
}

function option(state, wanted, label) {
  const choices = game.choices(state).choices
  const found = choices.filter(choice => (wanted.action ? choice.action === wanted.action : true) &&
    (label ? choice.label === label : true))
  if (found.length === 1) return found[0]
  problem(`菜单里找不到「${label ?? wanted.action}」，现在是：${choices.map(choice => `${choice.label}[${choice.action ?? ''}]`).join(' / ')}`)
  return null
}

function choose(state, wanted, label, settings) {
  const found = option(state, wanted, label)
  if (!found) return null
  return game.select(state, found.id, settings).state
}

/** 打量那盏灯（自由动作，不花时间）。 */
function lookLamp(state, tag) {
  const menu = menuOf(state, 'item:wreck_lantern')
  if (!menu) return state
  const looked = choose(menu, { action: 'look' }, '打量')
  if (!looked) return backToWalk(state)
  return looked
}

/** 守灯那一下：走玩家真正能选的菜单项（不是靠“再打量一次”）。 */
function tendLamp(state, tag) {
  const menu = menuOf(state, LAMP)
  if (!menu) return state
  const done = choose(menu, { action: 'tend_lamp' }, '把灯罩扶正')
  if (!done) {
    problem(`${tag}：灯的菜单里没有「把灯罩扶正」——守灯没有明确动作`)
    return backToWalk(state)
  }
  return done
}

/** 把灯放下（挂回舱口）。 */
function dropLamp(state, tag) {
  const menu = menuOf(state, LAMP)
  if (!menu) return state
  const dropped = choose(menu, { action: 'drop' }, '放下')
  if (!dropped) {
    problem(`${tag}：灯放不下来`)
    return backToWalk(state)
  }
  return dropped
}

/** 在沉船边等一拍。 */
function waitOnce(state) {
  const next = choose(backToWalk(state), { action: 'wait' }, '在这儿站一会儿')
  return next ?? state
}

/** 一直等到晚上八点以后（只在还没开始留意那盏灯的时候用）。 */
function waitUntilNight(state, budget = 30) {
  let current = backToWalk(state)
  for (let i = 0; i < budget; i++) {
    if (hour(current) >= 20) return current
    const next = choose(current, { action: 'wait' }, '在这儿站一会儿')
    if (!next) return current
    current = next
  }
  return current
}

/** 跟一个人打招呼（规则挂在「听到一句招呼」上，要把那句招呼说完）。 */
function talk(state, who) {
  let current = backToWalk(state)
  const menu = menuOf(current, who)
  if (!menu) return current
  current = choose(menu, { action: 'talk' }, '说话') ?? current
  current = choose(current, { action: 'talk' }, '打招呼') ?? current
  for (let i = 0; i < 6; i++) {
    const slot = game.choices(current).choices.find(choice => choice.action === 'talk')
    if (!slot) break
    const answer = game.select(current, slot.id)
    current = answer.state
    if (answer.advanced) break
  }
  return backToWalk(current)
}

/** 一直等到某件事发生（最多几拍）。 */
function waitForFact(state, fact, budget = 30) {
  let current = backToWalk(state)
  for (let i = 0; i < budget; i++) {
    if (has(current, fact)) return current
    const next = choose(current, { action: 'wait' }, '在这儿站一会儿')
    if (!next) return current
    current = next
  }
  return current
}

/** 找到一个人（她会走动，所以每一拍都按她现在的位置重算路）。 */
function findPerson(state, who, budget = 600) {
  let current = state
  for (let i = 0; i < budget; i++) {
    const trip = game.find(current, who)
    current = trip.state
    if (trip.next) {
      const run = game.execute(current, trip.next, { want: 'success' })
      if (!run.state) return current
      current = run.state
      continue
    }
    if (game.view(current).people.some(person => person.id === who)) return current
    if (!trip.steps.length) return current
  }
  return current
}

const WRECK = 'loc:swamp_wreck'
const LAMP = 'item:wreck_lantern'

// ---------- 零、入口：两条线索能不能在玩家本来就会走到的地方听到 ----------
{
  // 0a：不跟任何人说话，只在岔口等一拍——路口的传闻也该响（试玩 17 的玩家 2 就是没停下来问）。
  let quiet = game.start(9).state
  quiet = waitOnce(quiet)
  if (!has(quiet, 'you_heard_about_the_lamp_from_the_village(player)')) problem('入口：在岔口等到一拍，也没听见南边沼泽有灯的说法')
  else say('入口零：在岔口站了一会儿，听说昨儿夜里客栈有人讲南边沼泽有灯（有来源，不是没主语的传言）。')

  // 0b：小蒂与老塞各自的入口（刚开局就会碰到的人）。
  let state = game.start(5).state
  if (!game.view(state).people.some(person => person.id === 'char:child_ti')) problem('入口：开局岔口没有小蒂')
  else {
    // 她第一句先问“你是来干什么的”（主线靠那句推进），灯的事要再跟她说一句才说得出来。
    state = talk(state, 'char:child_ti')
    state = talk(state, 'char:child_ti')
    if (!has(state, 'you_heard_about_the_lamp_from_the_village(player)')) problem('入口：跟小蒂说过话，没听见沼泽里那盏灯')
    else say('入口一：小蒂（或那个客栈里听来的说法）说南边沼泽里有灯，天亮才灭——顺着南野那条路走。')
  }
  state = findPerson(state, 'char:fisherman')
  if (!game.view(state).people.some(person => person.id === 'char:fisherman')) problem('入口：找不到渔夫老塞')
  else {
    state = talk(state, 'char:fisherman')
    if (!has(state, 'you_heard_about_the_lamp_from_the_water(player)')) problem('入口：跟老塞说过话，他没提河上那点灯')
    else say('入口二：老塞说沼泽最里头夜里有一点亮，挂在一截船壳子上。')
  }
}

// ---------- 一、守着 ----------
{
  let state = travel(game.start(1).state, WRECK)
  if (where(state) !== WRECK) problem('一：走不到沼泽·沉船')
  else {
    state = lookLamp(state, '一')
    if (!has(state, 'you_saw_the_small_handprints(player)')) problem('一：打量那盏灯，灯罩上的小手印没有被看出来')
    else say('一：灯罩上有几个很小的手印。')

    // 先把时间挪到夜里，再留意油——不然油灯会在白天先烧掉。
    state = waitUntilNight(state)
    if (hour(state) < 20) problem(`一：等了半天也没到夜里（现在是 ${hour(state)} 点）`)
    state = lookLamp(state, '一')
    if (!has(state, 'you_noticed_the_oil_is_fresh(player)')) problem('一：再看一眼，没看出油是今晚添的')
    else say('一：油罐里是满的，罐口有新泥——今天有人来过。')

    state = waitOnce(state)
    if (!has(state, 'someone_came_back_to_the_lamp(player)')) problem('一：夜里在船边等，没有人回来添油')
    else say('一：船那边有脚步，灯晃了一下，油罐被挪了半尺。')

    state = waitOnce(state)
    if (!has(state, 'you_saw_who_comes_back(player)')) problem('一：等下去仍然没有看清那只手')
    else say('一：一只手从船沿下面伸上来扶正灯罩，手腕上有一道绳勒过的红。')

    state = tendLamp(state, '一')
    if (!has(state, 'you_tended_the_lamp(player)')) problem('一：伸手把灯罩扶正、油罐挪到灯底下，这件事没有被记下来')
    else say('一：你把灯罩扶正，把油罐挪到灯底下。')

    // 孩子要等到下一个夜里才上来；灯已经守住了，油不会烧完，可以一直等。
    state = waitForFact(state, 'the_child_came_up(player)', 26)
    if (!has(state, 'the_child_came_up(player)')) problem('一：守着灯等下去，孩子没有上来')
    else say('一：他自己爬上来，坐在舱口边上，数到七，说了一句「我娘在渡口坐着」，又滑回水里。')
    state = lookLamp(state, '一')
    if (!has(state, 'someone_keeps_the_lamp_lit(player)')) problem('一：孩子上来之后，灯没有人添了')
    else say('一：油罐里的油比你头一回看见时多了一层，你没有添过油。')
    // 守住之后的第二夜：他又上来，留下一小截打了两个结的绳子。
    state = waitForFact(state, 'you_saw_him_again(player)', 30)
    if (!has(state, 'you_saw_him_again(player)')) problem('一：守着灯再等一夜，他没有再上来')
    else say('一：他又上来，坐得久一点，把一小截打了两个结的绳子放在船板上。')
    state = lookLamp(state, '一')
    if (!has(state, 'you_found_the_knotted_cord(player)')) problem('一：灯底下那截打了两个结的绳子没有被看见')
    else say('一：灯底下多了一小截绳子，打了两个结。')

    // 回声：渡口那个每天等船的女人，夜里听见水上有数数的声音。
    // 她每天在渡口待一阵就走，所以要按她此刻的位置找过去，不能死等某一格。
    state = findPerson(state, 'char:waiting_woman')
    if (!game.view(state).people.some(person => person.id === 'char:waiting_woman')) problem('一：找不到那个每天等船的女人')
    else {
      state = talk(state, 'char:waiting_woman')
      state = talk(state, 'char:waiting_woman')
      state = talk(state, 'char:waiting_woman')
      const echoes = [
        ['she_heard_counting_on_the_water(player)', '一：渡口的女人没有提起夜里水上数数的声音'],
        ['she_heard_about_the_knots(player)', '一：她没认出那截打了两个结的绳子'],
        ['she_told_you_about_the_boat(player)', '一：那条不点灯的船她没提'],
      ]
      let missing = false
      for (const [fact, text] of echoes) {
        if (!has(state, fact)) {
          problem(text)
          missing = true
        }
      }
      if (!missing) say('一：她先听见数数，又看见包袱上的两个结，最后说起那条不点灯的船。')
      // 她已经走了（step >= 20，她自己的时间到了）：渡口要告诉玩家她在河滩，别让玩家对着空渡口找。
      if (has(state, 'gave_up(char:waiting_woman)')) {
        state = travel(state, 'loc:east_bank_wharf')
        if (where(state) === 'loc:east_bank_wharf') {
          state = waitOnce(state)
          if (!has(state, 'you_heard_where_she_went(player)')) problem('一：她已经走了，渡口却没说她在哪儿')
          else say('一：渡口空着——有人说她往上游走了，在河滩坐着。')
        }
      }
      // 第二处回声：客栈里也有人说夜里有个孩子在数数。
      state = findPerson(state, 'char:innkeeper')
      if (game.view(state).people.some(person => person.id === 'char:innkeeper')) {
        state = talk(state, 'char:innkeeper')
        if (!has(state, 'marta_told_you_about_the_counting(player)')) problem('一：客栈里没有人提起夜里有个孩子在数数')
        else say('一：客栈里有人说夜里有个小孩子在数数，数到七就停。')
      }
      // 第三处回声（跨线）：渔夫捞上来的东西里有一只小孩的鞋。
      state = findPerson(state, 'char:fisherman')
      if (game.view(state).people.some(person => person.id === 'char:fisherman')) {
        state = talk(state, 'char:fisherman')
        if (!has(state, 'he_told_you_about_the_small_boot(player)')) problem('一：渔夫没有提起他捞上来的那只小鞋')
        else say('一：老塞说捞上来一只小孩的鞋，搁在船板底下。')
      }
      // 孩子上来过之后，她不认也不否认“是不是孩子的娘”，只说自己在等什么。
      state = findPerson(state, 'char:waiting_woman')
      if (game.view(state).people.some(person => person.id === 'char:waiting_woman')) {
        state = waitOnce(state)
        if (!has(state, 'she_said_what_she_waits_for(player)')) problem('一：孩子上来过之后在渡口等一拍，她没说“我等船，等了三年”')
        else say('一：她只说“夜里冷。坐着更冷……我等船。等了三年。”')
      }
    }
  }
}

// ---------- 二、拿走 ----------
{
  let state = travel(game.start(2).state, WRECK)
  if (where(state) !== WRECK) problem('二：走不到沼泽·沉船')
  else {
    state = lookLamp(state, '二')
    const menu = menuOf(state, LAMP)
    state = choose(menu, { action: 'take' }, '拿起') ?? state
    if (!has(state, 'you_took_the_wreck_lamp(player)')) problem('二：那盏灯拿不起来')
    if (!has(state, 'the_wreck_has_been_dark_since(player)')) problem('二：灯拿走了，舱口却还亮着')
    else say('二：灯在你手里；走了十几步回头，舱口是黑的。')

    state = travel(state, 'loc:swamp_float')
    state = travel(state, WRECK)
    const darkHold = 'you_came_back_to_the_dark_hold(player)'
    if (has(state, darkHold)) problem('二：刚回到沉船就写成已经等到天快亮')
    state = waitForFact(state, darkHold, 24)
    if (!has(state, darkHold) || hour(state) !== 5) problem('二：回到沉船等到拂晓时没有看到舱口的回声')
    else say('二：拂晓时舱口一直黑着，等不到脚步。')

    state = travel(state, 'loc:witch_hut')
    if (where(state) !== 'loc:witch_hut') problem('二：走不到巫婆屋')
    else {
      state = talk(state, 'char:witch')
      if (!has(state, 'morja_knows_you_took_the_lamp(player)')) problem('二：莫尔佳没看出灯被你拿走了')
      else say('二：莫尔佳看了一眼你的手：灯挪了地方，回来的人就得从头摸一遍。')
    }
  }
}

// ---------- 三、不管 ----------
{
  let state = travel(game.start(3).state, WRECK)
  if (where(state) !== WRECK) problem('三：走不到沼泽·沉船')
  else {
    state = lookLamp(state, '三')
    state = waitUntilNight(state)
    state = lookLamp(state, '三')
    if (!has(state, 'you_noticed_the_oil_is_fresh(player)')) problem('三：没看出油是今晚添的')
    else {
      // 同一处打量第三遍：世界不会再为它变，所以这一遍不花时间，也不该替世界走钟
      // （引擎 a2-72：`free` 的动作不跑 tick 规则——夜里的计数、脚步、手都会拦在这一条上）。
      const beforeThirdLook = game.view(state).time
      state = lookLamp(state, '三')
      if (game.view(state).time !== beforeThirdLook) problem('三：同一处打量第三遍又走了一拍——重复的看应该不花时间')
      // 看过两次之后不再伸手：一直在船边等，油会自己烧完。
      for (let i = 0; i < 32 && !has(state, 'the_oil_ran_out(player)'); i++) state = waitOnce(state)
      if (!has(state, 'the_oil_ran_out(player)')) problem('三：在船边等了十六拍，灯还没有烧完——没人管的灯不会自己走')
      else say('三：灯忽然亮了一下，又暗下去；灯芯矮到碗底，油罐空了。')
      if (has(state, 'the_child_came_up(player)')) problem('三：没有伸手守灯，孩子却也上来了')
      if (has(state, 'you_tended_the_lamp(player)')) problem('三：这一路没有伸手，却记下了“守灯”')
      if (!has(state, 'the_counting_started_over(player)')) problem('三：不管这一路没有一句“数数又从头开始”——等待是空的')
      if (!has(state, 'the_oil_is_going(player)')) problem('三：油快烧完的时候没有一句“油罐见底”——最后一段等待还是空的')
      // 油尽之后再打量：不能再说“灯还亮着”或“又扶正了”（试玩 13 撞到的矛盾）。
      state = lookLamp(state, '三')
      if (!has(state, 'you_saw_the_lamp_gone_out(player)')) problem('三：油尽之后打量灯，没有一句“灯真的灭了”')
      else say('三：油尽之后再看，灯罩还温着，灯芯矮在碗底。')
    }

    state = travel(state, 'loc:witch_hut')
    if (where(state) !== 'loc:witch_hut') problem('三：走不到巫婆屋')
    else {
      state = talk(state, 'char:witch')
      if (!has(state, 'morja_knows_the_light_went_out(player)')) problem('三：灯灭了，莫尔佳那边没有一句话')
      else say('三：莫尔佳说，油是有数的，喂的人不来了就烧干了。')
    }
  }
}

// ---------- 四、失败路线：先拿走，再回来想守 ----------
{
  let state = travel(game.start(4).state, WRECK)
  if (where(state) !== WRECK) problem('四：走不到沼泽·沉船')
  else {
    state = lookLamp(state, '四')
    const menu = menuOf(state, LAMP)
    state = choose(menu, { action: 'take' }, '拿起') ?? state
    if (!has(state, 'holder(item:wreck_lantern, player)')) problem('四：灯没有拿到手上')

    // 回来想守着：舱口黑着，等一夜也不会有孩子上来。
    state = waitUntilNight(state)
    for (let i = 0; i < 6; i++) state = waitOnce(state)
    if (has(state, 'the_child_came_up(player)')) problem('四：灯已经被拿走，孩子却还是上来了')
    if (has(state, 'the_oil_ran_out(player)')) problem('四：灯都拿走了，沉船边还烧干了油')
    if (!has(state, 'the_wreck_has_been_dark_since(player)')) problem('四：拿走灯之后，舱口没有黑')
    else say('四：灯在手上，舱口黑着；在船边等，等不到那只手。')

    // 这条路仍然能跟莫尔佳说上话——不是死路。
    state = travel(state, 'loc:witch_hut')
    if (where(state) === 'loc:witch_hut') {
      state = talk(state, 'char:witch')
      if (!has(state, 'morja_knows_you_took_the_lamp(player)')) problem('四：拿走灯之后，莫尔佳那边也没有反应')
      else say('四：拿走灯之后仍然能听莫尔佳把话说完。')
    }
  }
}

// ---------- 五、守到孩子上来之后又拿走：第四种收场 ----------
{
  let state = travel(game.start(6).state, WRECK)
  if (where(state) !== WRECK) problem('五：走不到沼泽·沉船')
  else {
    state = lookLamp(state, '五')
    state = waitUntilNight(state)
    state = lookLamp(state, '五')
    if (!has(state, 'you_noticed_the_oil_is_fresh(player)')) problem('五：没看出油是今晚添的')
    state = waitForFact(state, 'someone_came_back_to_the_lamp(player)', 30)
    state = waitForFact(state, 'you_saw_who_comes_back(player)', 30)
    if (!has(state, 'you_saw_who_comes_back(player)')) problem('五：没有等到那只手')
    // 守灯要**真的伸手**（菜单里那一项）：以前这里靠“再打量一次”把灯扶正，
    // 后来引擎那边查出来那是让玩家没选过的动作发生（打量 ≠ 伸手），那条规则已经删了。
    state = tendLamp(state, '五')
    if (!has(state, 'you_tended_the_lamp(player)')) problem('五：守灯那一下没有被记下来')
    state = waitForFact(state, 'the_child_came_up(player)', 30)
    if (!has(state, 'the_child_came_up(player)')) problem('五：孩子没有上来，第四种收场走不到')
    else {
      const menu = menuOf(state, LAMP)
      state = choose(menu, { action: 'take' }, '拿起') ?? state
      if (!has(state, 'he_lost_the_light_you_kept(player)')) problem('五：守过之后拿走灯，世界没有记下“他把灯丢了”')
      else say('五：孩子上来过之后又把灯拿走——水里数数的声音停了。')
      if (!has(state, 'holder(item:wreck_lantern, player)')) problem('五：灯没有拿到手上')
    }

    state = travel(state, 'loc:witch_hut')
    if (where(state) === 'loc:witch_hut') {
      state = talk(state, 'char:witch')
      if (!has(state, 'morja_knows_what_taking_it_cost(player)')) problem('五：莫尔佳没有说“他会再摸回来，只是会更慢”')
      else say('五：莫尔佳说他会再摸回来，只是会更慢——哪天把灯放回去。')
    }

    state = findPerson(state, 'char:waiting_woman')
    if (game.view(state).people.some(person => person.id === 'char:waiting_woman')) {
      // 先只是打量她（不打招呼）：试玩 17 的玩家问她“你是谁”，greet 版永远不响。
      const menu = menuOf(state, 'char:waiting_woman')
      if (menu) state = choose(menu, { action: 'look' }, '打量') ?? state
      if (!has(state, 'she_heard_counting_on_the_water(player)')) problem('五：只是打量她，她没说她听见了数数')
      else say('五：打量她，她说昨天夜里水上有数数的声音。')
      state = talk(state, 'char:waiting_woman')
      state = talk(state, 'char:waiting_woman')
      if (!has(state, 'she_noticed_the_quiet(player)')) problem('五：渡口的女人没有发现夜里不再数数了')
      else say('五：渡口的女人说昨天夜里一声数数也没有。')
    }

    // 把灯放回去：东西还回去，做过的事不被抹掉——留给下一个走到这里的人。
    state = travel(state, WRECK)
    if (where(state) !== WRECK) problem('五：走不回沉船，灯放不回去')
    else {
      state = dropLamp(state, '五')
      if (!has(state, 'you_put_the_lamp_back(player)')) problem('五：把灯放回舱口，世界没有记下来')
      else say('五：你把灯挂回舱口——水里没有再数数，那一点亮留给下一个人。')
      // 放回去之后**回来还得看得见**：夜里再来，灯被扶正、油罐挪回灯底下、罐口有新泥。
      // 只写“收场那一拍”的话，玩家走开就看不见自己改了什么（b1 在湖线上踩过同一个坑）。
      state = waitUntilNight(state)
      state = waitOnce(state)
      if (!has(state, 'you_came_back_to_a_lamp_that_someone_tends(player)')) problem('五：放回去之后夜里再来，舱口的灯没有任何变化')
      else say('五：夜里再来，灯还亮着，灯罩扶正、油罐挪回灯底下，罐口又蹭了新泥。')
      // 人也看得见：她要是还在（她会被时间带走），会说河上又有亮光了。
      state = findPerson(state, 'char:waiting_woman')
      if (game.view(state).people.some(person => person.id === 'char:waiting_woman')) {
        state = waitOnce(state)
        if (!has(state, 'she_saw_the_light_again(player)')) problem('五：她还在，却没有说河上又有亮光了')
        else say('五：她说河上又有亮光了，前天夜里开始的。')
      } else say('五：她已经不在渡口了，这一句这局没条件验。')
      state = findPerson(state, 'char:witch')
      if (game.view(state).people.some(person => person.id === 'char:witch')) {
        state = talk(state, 'char:witch')
        if (!has(state, 'morja_knows_you_put_it_back(player)')) problem('五：把灯放回去之后，莫尔佳那边没有话')
        else say('五：莫尔佳说灯是给回来的人认地方的，他这一夜没认出来，下一个人会。')
      }
    }
  }
}

// ---------- 六、只看一眼就去等（试玩 15：两个玩家都只看了一眼，“油”成了暗门）----------
{
  let state = travel(game.start(7).state, WRECK)
  if (where(state) !== WRECK) problem('六：走不到沼泽·沉船')
  else {
    state = lookLamp(state, '六')
    if (!has(state, 'you_saw_the_small_handprints(player)')) problem('六：第一眼没看出手印')
    state = waitUntilNight(state)
    state = waitForFact(state, 'someone_came_back_to_the_lamp(player)', 30)
    if (!has(state, 'someone_came_back_to_the_lamp(player)')) problem('六：只看了一眼就去等，夜里没有人回来——第二眼的“油”成了暗门')
    else say('六：只看了一眼就在夜里等，脚步还是来了。')
    state = waitForFact(state, 'you_saw_who_comes_back(player)', 30)
    if (!has(state, 'you_saw_who_comes_back(player)')) problem('六：等下去也没有看清那只手')
    else say('六：只看一眼也能等到那只手。')
  }
}

// ---------- 七、拿走又放回去，夜里照样有人回来（试玩 15：玩家拿了又放下，之后什么也没有）----------
{
  let state = travel(game.start(8).state, WRECK)
  if (where(state) !== WRECK) problem('七：走不到沼泽·沉船')
  else {
    state = lookLamp(state, '七')
    const menu = menuOf(state, LAMP)
    state = choose(menu, { action: 'take' }, '拿起') ?? state
    if (!has(state, 'holder(item:wreck_lantern, player)')) problem('七：灯没拿到手上')
    state = dropLamp(state, '七')
    if (!has(state, 'at(item:wreck_lantern, loc:swamp_wreck)')) problem('七：灯放不回沉船')
    state = waitUntilNight(state)
    state = waitForFact(state, 'someone_came_back_to_the_lamp(player)', 30)
    if (!has(state, 'someone_came_back_to_the_lamp(player)')) problem('七：拿走又放回去，夜里再也没人回来——灯回来了，路没回来')
    else say('七：拿走又放回去，夜里脚步照样来了。')
  }
}

// ---------- 八、不先打量灯，直接守到夜里（试玩 26：玩家把两夜等掉了，才去打量灯）----------
{
  let state = travel(game.start(10).state, WRECK)
  if (where(state) !== WRECK) problem('八：走不到沼泽·沉船')
  else {
    state = waitUntilNight(state)
    state = waitForFact(state, 'someone_came_back_to_the_lamp(player)', 30)
    if (!has(state, 'someone_came_back_to_the_lamp(player)')) problem('八：没打量灯就守到夜里，脚步没有来——入口又变成了“先看一眼”')
    else say('八：没打量灯，直接在夜里等，脚步也来了。')
    state = waitForFact(state, 'you_saw_who_comes_back(player)', 30)
    if (!has(state, 'you_saw_who_comes_back(player)')) problem('八：等下去也没看清那只手')
    else say('八：没打量灯也等到了那只手。')
  }
}

console.log('支线「舱口那盏灯」：')
for (const line of lines) console.log(`  · ${line}`)
if (problems.length) {
  console.log('\n问题：')
  for (const item of problems) console.log(`  · ${item}`)
  process.exitCode = 1
} else {
  console.log('\n守着、拿走、不管、守住又拿走四种收场与失败路线都走得通。')
}


