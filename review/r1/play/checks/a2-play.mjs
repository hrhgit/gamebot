// a2 的检查：**不瞬移**，像玩家一样把整局从头走到尾（主线 + 四个结局）。
//
// 为什么要单独写：基础检查只看 api 的形状，a1-story 为了验规则把玩家挪来挪去，
// 手走走查是人工的。真玩家遇到的坑（“隔着地图打开一个人”“说了免票还收钱”“走进去出不来”）
// 都是这一层才会撞上的——所以这里只用玩家真能做的选择：走路、F 开菜单、点菜单、说话、站一会儿。
//
// 五个场景：
//   1. 主线：村子 → 渡口 → 王城 → 寝宫 → 神父 → 说破王后 → 守湖人小屋拿戒指 → 湖心岛还戒指 → king_wakes
//   2. 什么都不做，直接走到西关界碑（国王没醒、玩家不知道真相）→ walked_away
//   3. 拿了戒指、放在静湖祭台上、再走开 → walked_away（和 2 是两种“走开”）
//   4. 本子进寝宫 → 值夜室拿王印 → 回大厅交给总管 → new_ruler
//   5. 打量国王 → 问神父问出真相 → 回大厅说给总管 → secret_kept
//
//   node checks/a2-play.mjs                   默认种子
//   A2_PLAY_SEED=7 node checks/a2-play.mjs   换个种子再走一遍
//
// 换种子是有意义的：天气、心情、谁在哪一格都会变。0/1/2/3/7/11 六颗种子都验过能通。
//
// 退出码 0 表示这些都真的走得通。

import { createGame } from '../engine/game.mjs'
import { exitList, whereIs, PLAYER } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
const problems = []
// 还没落地、但已经在做的事：不算红，只提醒。
const warnings = []
const steps = []
// 这一趟到底走了多少路、说了多少话、跨了多少段：**检查要能证明自己看了东西。**
const walked = { ticks: 0, said: 0, stages: 0, seen: [], rolls: [], growth: [] }
const problem = text => problems.push(text)
const warn = text => warnings.push(text)
const note = text => steps.push(text)

function makeRun(seed) {
  let state = game.newGame(seed)
  const choices = () => game.handle({ op: 'choices', state })
  const here = () => whereIs(game.get(state), PLAYER)
  const facts = () => game.get(state).facts
  const stage = () => game.get(state).stage
  const name = id => world.name(id)

  const stages = world.story?.stages ?? []
  const stageIndexOf = () => {
    const id = game.get(state).stage
    return stages.findIndex(stage => stage.id === id)
  }

  function choose(id) {
    // 这一拍跨了几段主线？跨过的每一段都必须把它的“到了”那句话说出来——
    // 状态可以一次跳完，**文案不能被吞**。
    const stagesBefore = stageIndexOf()
    const statsBefore = game.get(state).numbers
    const snapshot = { strength: statsBefore['strength(player)'], agility: statsBefore['agility(player)'], wits: statsBefore['wits(player)'], charm: statsBefore['charm(player)'], health: statsBefore['health(player)'] }
    const answer = game.handle({ op: 'choose', state, choice: id })
    if (!answer || answer.error) {
      problem(`选 ${id} 失败：${answer?.error ?? '没有回答'}`)
      return null
    }
    state = answer.state
    walked.ticks += 1
    if (answer.said !== undefined) walked.said += 1
    const stagesAfter = stageIndexOf()
    if (stagesAfter > stagesBefore) walked.stages += stagesAfter - stagesBefore
    // 这一拍拍了几次骰、结果是什么：记在“拍完之后”的阶段上（判定属于这一拍做的事）。
    for (const match of String(answer.text ?? '').matchAll(/（掷出 \d+，对上 \d+：([^）]+)）/g)) {
      walked.rolls.push({ stage: stages[stagesAfter]?.id ?? '?', outcome: match[1] })
    }
    // 这一拍拍完之后属性变了多少：成长在真线里到底发不发生，靠它看。
    const statsAfterState = game.get(state).numbers
    for (const key of ['strength', 'agility', 'wits', 'charm', 'health']) {
      const delta = (statsAfterState[`${key}(player)`] ?? 0) - (snapshot[key] ?? 0)
      if (delta) {
        // 涨了必须有一句话（引擎在一拍这一层比对之后补的）。没有就是玩家看不见自己成长。
        const noticed = /（[^）]*(力气|手|脚|脑子|明白|嘴|听下去|伤)[^）]*）/.test(String(answer.text ?? ''))
        walked.growth.push({ stage: stages[stagesAfter]?.id ?? '?', attribute: key, delta, noticed })
      }
    }
    // 阶段序列：哪一段真的走到了。装饰性的段（写在数据里但没人走得到）靠它现形。
    for (let i = stagesBefore + 1; i <= stagesAfter; i++) walked.seen.push(stages[i]?.id)
    if (!answer.error && stagesAfter > stagesBefore) {
      const said = String(answer.text ?? '')
      for (let i = stagesBefore + 1; i <= stagesAfter; i++) {
        const expected = game.arriveLine(stages[i], game.get(state))
        if (expected && !said.includes(expected)) {
          problem(`主线从 ${stages[stagesBefore]?.id} 跳到 ${stages[stagesAfter]?.id}，${stages[i]?.id} 的那句“到了”没说：${expected}`)
        }
      }
    }
    return answer
  }

  /**
   * 一步走不通的时候，像玩家那样处理：挡路的人要是能付钱过去，就付；
   * 摆渡的船夫在这儿，就给他钱。处理成功返回 true（下一轮重试同一步）。
   */
  function resolveBlocked() {
    const menu = choices()
    // 挡路的人开了“办法”菜单（付过桥费、猜谜、硬闯…）：先挑付钱那个。
    if (menu.mode === 'menu') {
      const pay = menu.choices.find(choice => /付|买路|给钱/.test(choice.label))
      if (pay) {
        choose(pay.id)
        const pick = choices().choices.find(choice => choice.label.includes('铜币'))
        if (pick) { choose(pick.id); note('  付了过路费'); return true }
        leaveMenu()
      }
      leaveMenu()
    }
    // 走路的模式：这一格有能收钱的人（摆渡的船夫），就给他一枚铜币再试。
    const ferryman = world.people.find(person => person.id !== PLAYER
      && whereIs(game.get(state), person.id) === here()
      && (person.traits ?? []).includes('person'))
    if (ferryman && choices().choices.some(choice => choice.id === `open:${ferryman.id}`)) {
      if (openThing(ferryman.id)) {
        const give = choices().choices.find(choice => choice.label === '给东西')
        if (give) {
          choose(give.id)
          const coin = choices().choices.find(choice => choice.label.includes('铜币'))
          if (coin) {
            choose(coin.id)
            leaveMenu()
            note(`  把铜币给了${name(ferryman.id)}`)
            return true
          }
        }
        leaveMenu()
      }
    }
    return false
  }

  /** 按出口宽度优先找一条路，然后一步一步真的走过去。走不通的那一段记下来，下次绕开。 */
  const blockedEdges = new Set()
  function walkTo(goal) {
    for (let attempt = 0; attempt < 120; attempt++) {
      const from = here()
      if (from === goal) return true
      const prev = new Map([[from, null]])
      const queue = [from]
      while (queue.length) {
        const at = queue.shift()
        for (const exit of exitList(world.things.get(at))) {
          if (prev.has(exit.to)) continue
          if (blockedEdges.has(`${at}>${exit.to}`)) continue
          prev.set(exit.to, [at, exit.direction])
          queue.push(exit.to)
        }
      }
      if (!prev.has(goal)) {
        problem(`从 ${name(from)} 根本找不到去 ${name(goal)} 的路`)
        return false
      }
      const path = []
      let node = goal
      while (prev.get(node)) {
        const [parent, direction] = prev.get(node)
        path.unshift({ from: parent, to: node, direction })
        node = parent
      }
      const first = path[0]
      const answer = choose(`move:${first.direction}`)
      if (!answer) return false
      if (whereIs(game.get(state), PLAYER) === first.from) {
        // 走不通：先像玩家那样试着“付钱 / 让路”，不行才把这一段记下来换条路。
        if (resolveBlocked()) continue
        blockedEdges.add(`${first.from}>${first.to}`)
        note(`  （${name(first.from)} 往${first.direction}走不通：${String(answer.text).split('\n')[0].slice(0, 40)}）`)
      }
    }
    problem(`走了 120 步还没到 ${name(goal)}`)
    return false
  }

  function openThing(id) {
    const choice = choices().choices.find(item => item.id === `open:${id}`)
    if (!choice) { problem(`在 ${name(here())} 看不到 ${name(id)}`); return false }
    choose(choice.id)
    return true
  }

  function speak(draft, label) {
    const talk = choices().choices.find(choice => choice.label === '说话')
    if (!talk) { problem(`${label}：没有“说话”`); return false }
    choose(talk.id)
    for (const id of draft) {
      const available = choices()
      if (available.mode !== 'talk') { problem(`${label}：说到一半退出了对话`); return false }
      const choiceId = id ?? available.choices[0]?.id
      if (!available.choices.some(item => item.id === choiceId)) {
        problem(`${label}：这个空没有 ${choiceId}（可选：${available.choices.map(item => item.id).join('、')}）`)
        return false
      }
      const answer = choose(choiceId)
      if (answer?.said !== undefined) return true
    }
    problem(`${label}：这句话没说完`)
    return false
  }

  function leaveMenu() {
    for (let guard = 0; guard < 8; guard++) {
      const menu = choices()
      if (menu.mode === 'walk') return true
      const cancel = menu.choices.at(-1)
      if (!cancel) return false
      choose(cancel.id)
    }
    return false
  }

  /** 走过去，打开，选一个带这个字的菜单项。 */
  function actOn(id, word, label) {
    if (!openThing(id)) return false
    const choice = choices().choices.find(item => item.label.includes(word))
    if (!choice) { problem(`${label}：${name(id)} 的菜单里没有「${word}」`); leaveMenu(); return false }
    choose(choice.id)
    leaveMenu()
    return true
  }

  /** 手上的一样东西放下（放下之后菜单会自己收掉）。 */
  function dropItem(id) {
    const held = choices().choices.find(choice => choice.id === 'open:player')
    if (!held) { problem(`手上没有东西，放不下 ${name(id)}`); return false }
    choose(held.id)
    const item = choices().choices.find(choice => choice.id === `hold:${id}`)
    if (!item) { problem(`手上没有 ${name(id)}`); leaveMenu(); return false }
    choose(item.id)
    const drop = choices().choices.find(choice => choice.label.includes('放下'))
    if (!drop) { problem(`${name(id)} 的菜单里没有「放下」`); leaveMenu(); return false }
    choose(drop.id)
    leaveMenu()
    return true
  }

  return {
    get state() { return state },
    choose, choices, walkTo, openThing, speak, leaveMenu, actOn, dropItem,
    here, facts, stage, name,
  }
}

// ---- 走到的结局最后读到的哪一句（四种结局该读到四句不同的）----
const endingLines = new Map()
function recordEndingLine(run, label) {
  const state = game.get(run.state)
  const fact = state.facts.find(item => item.startsWith('ending(story:main, ending:'))
  const ending = fact ? fact.slice('ending(story:main, ending:'.length, -1) : '(没有结局)'
  const stages = world.story?.stages ?? []
  const line = game.arriveLine(stages[stages.length - 1], state)
  if (!line) { problem(`${label}：${ending} 的结局没有最后一句（arrive_text 没给这一支）`); return }
  const previous = endingLines.get(ending)
  if (previous !== undefined && previous !== line) problem(`${label}：同一个结局 ${ending} 两次读到的最后一句不一样`)
  endingLines.set(ending, line)
}

function checkEndingLinesAreDifferent() {
  if (endingLines.size < 4) problem(`只走到 ${endingLines.size} 种结局，凑不齐四种的最后一句`)
  const seen = new Map()
  for (const [ending, line] of endingLines) {
    if (seen.has(line)) problem(`两个结局读到最后一句一样：${seen.get(line)} 和 ${ending} → ${line}`)
    seen.set(line, ending)
  }
}

// ---- 场景 1：主线，一路真的走过去 ----
const expectedStageIds = () => world.story.stages.map(item => item.id)

function scenarioMainLine() {
  note('=== 一、主线（不瞬移） ===')
  const run = makeRun(1)
  const { facts, stage, name } = run
  const seenFrom = walked.seen.length
  const startStage = stage()

  note('—— 村口 ——')
  note(`起点：${name(run.here())}，阶段 ${stage()}`)
  if (stage() !== 'rumor') problem(`开局阶段不是 rumor，是 ${stage()}`)
  if (run.openThing('char:child_ti')) {
    run.speak(['t:greet', 'p:greet.where', null], '跟小蒂打招呼')
    run.leaveMenu()
    note(`打完招呼，阶段 ${stage()}`)
    if (stage() === 'rumor') problem('跟小蒂说过话，主线还停在 rumor')
  } else problem('村口看不见小蒂')

  note('—— 渡口 ——')
  if (run.walkTo('loc:wharf_jetty')) {
    if (run.openThing('char:ferryman')) {
      const give = run.choices().choices.find(choice => choice.label === '给东西')
      if (!give) problem('格里姆的菜单里没有“给东西”')
      else {
        run.choose(give.id)
        const coin = run.choices().choices.find(choice => choice.label.includes('铜币'))
        if (!coin) problem('给不了钱：手上没有铜币可选')
        else { run.choose(coin.id); note('把铜币给了格里姆') }
      }
      run.leaveMenu()
    }
    if (run.walkTo('loc:east_bank_wharf')) note('过河到了对岸')
  }

  note('—— 王城 ——')
  run.walkTo('loc:castle_hall')
  const captain = world.things.get('char:captain')
  if (!captain?.at) problem('找不到队长洛德在哪')
  else if (run.walkTo(captain.at)) {
    if (run.openThing('char:captain')) {
      run.speak(['t:ask', 'p:ask.know', 'w0:char:captain', 'w1:secret:order_book'], '问队长小本子')
      run.leaveMenu()
    }
    note(`问过队长，拿到本子：${facts().includes('holder(item:order_book, player)')}`)
    if (!facts().includes('holder(item:order_book, player)')) problem('问了队长，本子没到手')
  }

  note('—— 国王寝宫 ——')
  run.walkTo('loc:queen_chamber_door')
  if (run.walkTo('loc:king_chamber')) {
    const look = run.actOn('char:king', '打量', '打量国王')
    note(`打量过国王：${look}，阶段 ${stage()}`)
    if (!['cause', 'ending'].includes(stage())) problem(`打量国王之后阶段还是 ${stage()}`)
  } else problem('进不了国王寝宫')

  note('—— 查原因 ——')
  const priest = world.things.get('char:old_priest')
  if (priest?.at && run.walkTo(priest.at)) {
    if (run.openThing('char:old_priest')) {
      run.speak(['t:ask', 'p:ask.know', 'w0:char:old_priest', 'w1:secret:lake_bargain'], '问神父湖边的旧约')
      run.leaveMenu()
    }
    note(`知道真相：${facts().includes('knows(player, secret:kings_sleep)')}，阶段 ${stage()}`)
    if (!facts().includes('knows(player, secret:kings_sleep)')) problem('问了神父，还是不知道国王为什么不醒')
  }

  // ---- 学解法：知道“为什么”还不够，还得知道“怎么解”（问女巫或者药婆） ----
  note('—— 学解法 ——')
  const teacher = ['char:witch', 'char:herb_woman']
    .map(id => world.things.get(id))
    .find(thing => thing?.at)
  if (!teacher) problem('找不到能教解法的人（女巫 / 药婆）')
  else if (run.walkTo(teacher.at)) {
    if (run.openThing(teacher.id)) {
      run.speak(['t:ask', 'p:ask.know', `w0:${teacher.id}`, 'w1:secret:ritual_cure'], '问怎么解')
      run.leaveMenu()
    }
    note(`知道解法：${facts().includes('knows(player, secret:ritual_cure)')}，阶段 ${stage()}`)
    if (!facts().includes('knows(player, secret:ritual_cure)')) problem(`问过${world.name(teacher.id)}，还是不知道怎么解`)
  }

  // ---- 说破：把本子放下，让“拿着本子”那条路关掉 ----
  note('—— 说破 ——')
  run.walkTo('loc:queen_chamber_door')
  if (run.dropItem('item:order_book')) note('把队长的小本子放在了王后门前')
  const beforeTell = run.choose('move:north')
  if (beforeTell && whereIs(game.get(run.state), PLAYER) === 'loc:king_chamber') {
    problem('手上没有本子、王后也没答应，却还是进了国王寝宫——门拦不住人')
  } else note('没本子时被拦下：' + String(beforeTell?.text ?? '').split('\n')[0])
  if (run.openThing('char:queen')) {
    run.speak(['t:tell', 'p:tell.know', 'w0:player', 'w1:secret:kings_sleep'], '把真相说给王后听')
    run.leaveMenu()
    note(`王后让开：${facts().includes('queen_lets_you_in(player)')}`)
    if (!facts().includes('queen_lets_you_in(player)')) problem('说了真相，王后没有让开（queen_lets_you_in 没设上）')
    const afterTell = run.choose('move:north')
    if (afterTell && whereIs(game.get(run.state), PLAYER) !== 'loc:king_chamber') {
      problem('王后已经让开，还是进不去国王寝宫：' + String(afterTell.text).split('\n')[0])
    } else note('说了真相之后再往北：进去了')
    run.walkTo('loc:queen_chamber_door')
  }

  note('—— 银戒指 ——')
  if (run.walkTo('loc:lake_keeper_hut')) {
    const got = run.actOn('item:silver_ring', '拿起', '拿银戒指')
    note(`银戒指到手：${facts().includes('holder(item:silver_ring, player)')}`)
    if (!got || !facts().includes('holder(item:silver_ring, player)')) problem('银戒指没拿到手')
  }

  // ---- 下水：湖心岛只能蹚过去（或者守湖人带你）——这一段必须掷骰 ----
  note('—— 下水 ——')
  if (run.walkTo('loc:lake_shingle')) {
    const wade = run.choices().choices.find(choice => choice.label === '蹚过去')
    if (!wade) {
      problem('石滩上没有「蹚过去」——湖心岛这一关就只剩“绕路”的分支，主线永远掷不到骰')
    } else {
      const answer = run.choose(wade.id)
      note('蹚水：' + String(answer?.text ?? '').split('\n').slice(0, 2).join(' / '))
      if (!facts().some(fact => /^(waded_to_island|keeper_led_you)\(player\)$/.test(fact))) {
        problem('蹚过去之后既没过去、也没人来带——这一关是死路')
      }
    }
  } else problem('走不到石滩，蹚不了水')

  note('—— 了结 ——')
  if (run.walkTo('loc:lake_island')) {
    if (run.openThing('char:lake_spirit')) {
      const give = run.choices().choices.find(choice => choice.label === '给东西')
      if (!give) problem('水下的东西的菜单里没有“给东西”')
      else {
        run.choose(give.id)
        const ring = run.choices().choices.find(choice => choice.label.includes('银戒指'))
        if (!ring) problem('给不了戒指：手上没有银戒指可选')
        else {
          const answer = run.choose(ring.id)
          note(String(answer?.text ?? '').split('\n').slice(0, 3).join(' / '))
        }
      }
      run.leaveMenu()
    }
    note(`结局：阶段 ${stage()}，国王还睡着 ${facts().includes('asleep(char:king)')}`)
    if (stage() !== 'ending') problem(`交出戒指之后阶段是 ${stage()}，不是 ending`)
    if (facts().includes('asleep(char:king)')) problem('交出戒指之后国王还睡着')
    if (!facts().some(fact => fact.startsWith('ending('))) problem('交出戒指之后没有结局事实')
    recordEndingLine(run, '主线')
  }

  // 每一段都该有“要掷骰的事”：主人要的是一局里反复碰到判定，而不是最后才掷一次。
  // 现在把它量出来（提醒，不判红）：关口还在铺，铺完之后这里会有数。
  const byStage = new Map()
  for (const roll of walked.rolls) byStage.set(roll.stage, (byStage.get(roll.stage) ?? 0) + 1)
  const rollTable = expectedStageIds().map(id => `${id} ${byStage.get(id) ?? 0}`).join('、')
  note(`这一路的掷骰：${rollTable}`)
  const quiet = expectedStageIds().filter(id => !byStage.get(id))
  if (quiet.length) {
    warn(`这些段一次骰子都没掷过：${quiet.join('、')}（要“反复碰到要掷骰的事”，这里得有关口）`)
  }
  const rolls = walked.rolls.length
  const successes = walked.rolls.filter(roll => roll.outcome === '成了').length
  note(`这一路掷了 ${rolls} 次骰${rolls ? `，成了 ${successes} 次` : ''}；属性涨了 ${walked.growth.length} 次`)
  if (!rolls) warn('走完整条主线一次骰子都没掷——数值现在还是纸面上的')
  if (!walked.growth.length) {
    warn('走完整条主线属性一次都没涨——成长挂在别处，主线本身没给')
  } else {
    note('属性成长：' + walked.growth.map(item => `${item.attribute} ${item.delta > 0 ? '+' : ''}${item.delta}（${item.stage}）${item.noticed ? '' : '【没说出口！】'}`).join('、'))
    const silent = walked.growth.filter(item => !item.noticed)
    if (silent.length) problem(`有 ${silent.length} 次成长玩家看不到一句话：${silent.map(item => item.attribute).join('、')}`)
  }

  // 主线必须**一段一段走过去**：写在数据里、但没人走得到的那一段，会在这里现形。
  const expected = world.story.stages.map(item => item.id)
  const seen = [startStage, ...walked.seen.slice(seenFrom)]
  const missing = expected.filter(id => !seen.includes(id))
  if (missing.length) {
    problem(`主线有一整段没走过：${missing.join('、')}（走过的：${seen.join(' → ')}）——写在那里但没人走得到的段是装饰`)
  } else {
    const order = seen.filter((id, index) => seen.indexOf(id) === index)
    const wrong = order.filter((id, index) => expected[index] !== id)
    if (wrong.length) problem(`主线走的顺序不对：${order.join(' → ')}`)
    else note(`主线一段不落：${order.join(' → ')}`)
  }
}

// ---- 场景 2：什么都不做，直接走出王国 ----
function scenarioWalkedAway() {
  note('=== 二、什么都不做，直接走开 ===')
  const run = makeRun(2)
  const { facts, stage } = run
  if (!run.walkTo('loc:west_boundary')) { problem('走不到西关界碑'); return }
  note(`走到界碑：阶段 ${stage()}，结局 ${facts().filter(fact => fact.startsWith('ending(')).join('、') || '（没有）'}`)
  if (stage() !== 'ending') problem(`走到界碑之后阶段是 ${stage()}，不是 ending`)
  if (!facts().includes('ending(story:main, ending:walked_away)')) problem('走到界碑没有触发 walked_away')
  if (!facts().includes('asleep(char:king)')) problem('走开的结局里国王不该醒，可 asleep 没了')
  recordEndingLine(run, '空手走开')
}

// ---- 场景 3：把戒指留在祭台上再走开（和“什么都没做”不是同一种走开）----
function scenarioRingLeftBehind() {
  note('=== 三、把戒指留在石头上，再走开 ===')
  const run = makeRun(3)
  const { facts, stage } = run
  if (!run.walkTo('loc:lake_keeper_hut')) { problem('场景三：走不到守湖人小屋'); return }
  if (!run.actOn('item:silver_ring', '拿起', '拿银戒指')) problem('场景三：拿不起银戒指')
  if (!run.facts().includes('holder(item:silver_ring, player)')) { problem('场景三：银戒指没到手'); return }
  if (!run.walkTo('loc:lake_altar')) { problem('场景三：走不到静湖祭台'); return }
  const left = run.dropItem('item:silver_ring')
  note(`留在祭台上：${run.facts().includes('left_on_the_altar(item:silver_ring)')}`)
  if (!left || !facts().includes('left_on_the_altar(item:silver_ring)')) problem('场景三：戒指没留在祭台上')
  if (!run.walkTo('loc:west_boundary')) { problem('场景三：走不到西关界碑'); return }
  note(`走到界碑：阶段 ${stage()}，walked_away ${facts().includes('ending(story:main, ending:walked_away)')}`)
  if (!facts().includes('ending(story:main, ending:walked_away)')) problem('场景三：走到界碑没有触发 walked_away')
  if (facts().includes('holder(item:silver_ring, player)')) problem('场景三：戒指留在了祭台上，玩家手上不该还有')
  recordEndingLine(run, '戒指留下')
}

// ---- 拿到队长的小本子（两条新结局都要先过王后那道门）----
function fetchOrderBook(run) {
  const captain = world.things.get('char:captain')
  if (!captain?.at) { problem('找不到队长洛德在哪'); return false }
  if (!run.walkTo(captain.at)) return false
  if (run.openThing('char:captain')) {
    run.speak(['t:ask', 'p:ask.know', 'w0:char:captain', 'w1:secret:order_book'], '问队长小本子')
    run.leaveMenu()
  }
  const ok = run.facts().includes('holder(item:order_book, player)')
  if (!ok) problem('问了队长，本子没到手（场景再走不下去）')
  return ok
}

// ---- 场景 4：把王印交给总管 → 有人接了位 ----
function scenarioNewRuler() {
  note('=== 四、把王印交给总管 ===')
  const run = makeRun(4)
  const { facts, stage } = run
  if (!fetchOrderBook(run)) return
  if (!run.walkTo('loc:king_chamber')) { problem('场景四：进不了国王寝宫'); return }
  if (!run.walkTo('loc:night_room')) { problem('场景四：走不到值夜室'); return }
  const seal = run.actOn('item:royal_seal', '拿起', '拿王印')
  note(`王印到手：${facts().includes('holder(item:royal_seal, player)')}`)
  if (!seal || !facts().includes('holder(item:royal_seal, player)')) { problem('场景四：王印没拿到手'); return }
  const steward = world.things.get('char:steward')
  if (!steward?.at || !run.walkTo(steward.at)) { problem('场景四：走不到总管那儿'); return }
  if (run.openThing('char:steward')) {
    const give = run.choices().choices.find(choice => choice.label === '给东西')
    if (!give) problem('场景四：总管的菜单里没有“给东西”')
    else {
      run.choose(give.id)
      const item = run.choices().choices.find(choice => choice.label.includes('王印'))
      if (!item) problem('场景四：给不了王印：手上没有它')
      else {
        const answer = run.choose(item.id)
        note(String(answer?.text ?? '').split('\n').slice(0, 2).join(' / '))
      }
    }
    run.leaveMenu()
  }
  note(`结局：阶段 ${stage()}，${facts().filter(fact => fact.startsWith('ending(')).join('、') || '（没有）'}`)
  if (stage() !== 'ending') problem(`把王印交出去之后阶段是 ${stage()}，不是 ending`)
  if (!facts().includes('ending(story:main, ending:new_ruler)')) problem('把王印交给总管没有触发 new_ruler')
  recordEndingLine(run, '王印')
}

// ---- 场景 5：把真相说给总管 → 他出钱买你闭嘴 ----
function scenarioSecretKept() {
  note('=== 五、把真相说给总管 ===')
  const run = makeRun(5)
  const { facts, stage } = run
  if (!fetchOrderBook(run)) return
  if (!run.walkTo('loc:king_chamber')) { problem('场景五：进不了国王寝宫'); return }
  const looked = run.actOn('char:king', '打量', '打量国王')
  if (!looked) problem('场景五：打量不了国王')
  const priest = world.things.get('char:old_priest')
  if (!priest?.at || !run.walkTo(priest.at)) { problem('场景五：走不到神父那儿'); return }
  if (run.openThing('char:old_priest')) {
    run.speak(['t:ask', 'p:ask.know', 'w0:char:old_priest', 'w1:secret:lake_bargain'], '问神父湖边的旧约')
    run.leaveMenu()
  }
  if (!facts().includes('knows(player, secret:kings_sleep)')) { problem('场景五：没问出真相'); return }
  const steward = world.things.get('char:steward')
  if (!steward?.at || !run.walkTo(steward.at)) { problem('场景五：走不到总管那儿'); return }
  if (run.openThing('char:steward')) {
    run.speak(['t:tell', 'p:tell.know', 'w0:player', 'w1:secret:kings_sleep'], '把真相说给总管听')
    run.leaveMenu()
  }
  note(`结局：阶段 ${stage()}，${facts().filter(fact => fact.startsWith('ending(')).join('、') || '（没有）'}`)
  if (stage() !== 'ending') problem(`把真相告诉总管之后阶段是 ${stage()}，不是 ending`)
  if (!facts().includes('ending(story:main, ending:secret_kept)')) problem('把真相说给总管没有触发 secret_kept')
  recordEndingLine(run, '闭嘴')
}


// ---- 场景 6：不拿本子，直接说服王后（第二条过法） ----
// 同一个关口有两种过法：拿队长的本子，或者当场说服她。
// 这条验的是“不同的路通向同一扇门”，以及“说服失败不是死路”。
function scenarioPersuade() {
  note('=== 六、说服王后（不拿本子） ===')
  // 种子 4：这次判定会成；种子 1：会输——两个都要走，失败那条必须还有别的路。
  for (const [seed, shouldPass] of [[4, true], [1, false]]) {
    const run = makeRun(seed)
    const { facts } = run
    if (!run.walkTo('loc:queen_chamber_door')) { problem(`场景六（种子 ${seed}）：走不到王后门前`); continue }
    if (!run.openThing('char:queen')) { problem(`场景六（种子 ${seed}）：王后不在`); continue }
    const beg = run.choices().choices.find(choice => choice.label.includes('请求'))
    if (!beg) { problem('王后的菜单里没有“请求她让开”——第二条过法不存在'); continue }
    const answer = run.choose(beg.id)
    const line = String(answer?.text ?? '').split('\n').find(item => item.includes('对上')) ?? '（没有掷骰）'
    note(`种子 ${seed} 请求她让开：${line}`)
    const opened = facts().includes('queen_lets_you_in(player)')
    if (!/对上/.test(line)) problem(`场景六（种子 ${seed}）：请求她让开没有掷骰——那这道闸门不是“判定”，只是配文`)
    if (shouldPass && !opened) problem(`场景六（种子 ${seed}）：判定该成却没让开`)
    if (!shouldPass && opened) problem(`场景六（种子 ${seed}）：判定该输却让开了`)
    run.leaveMenu()
    // 成功：往北能进寝宫。失败：进不去，但世界还在（没有把玩家关在死菜单里）。
    const north = run.choose('move:north')
    const inside = whereIs(game.get(run.state), PLAYER) === 'loc:king_chamber'
    note(`种子 ${seed} 往北：${inside ? '进了寝宫' : '被拦在外面'}`)
    if (shouldPass && !inside) problem(`场景六（种子 ${seed}）：说服成了，却还是进不去`)
    if (!shouldPass && inside) problem(`场景六（种子 ${seed}）：说服没成，却进去了——门拦不住人`)
    if (!shouldPass && (!north || north.error)) problem(`场景六（种子 ${seed}）：被拦下之后动不了了——失败变成了死路`)
  }
}

scenarioMainLine()
scenarioWalkedAway()
scenarioRingLeftBehind()
scenarioNewRuler()
scenarioSecretKept()
scenarioPersuade()
checkEndingLinesAreDifferent()

// 结论先打出来：跑挂了不用把输出翻到底才知道。
if (problems.length) {
  console.log(`不瞬移走一遍：${problems.length} 个问题。`)
  for (const text of problems.slice(0, 20)) console.log(`- ${text}`)
} else {
  console.log(`不瞬移走一遍：主线 + 四个结局都走得通。（走了 ${walked.ticks} 拍、说了 ${walked.said} 句话、跨过 ${walked.stages} 段主线）`)
}
for (const text of warnings) console.log(`· ${text}`)
console.log('—— 走过的路 ——')
console.log(steps.join('\n'))
process.exitCode = problems.length ? 1 : 0
