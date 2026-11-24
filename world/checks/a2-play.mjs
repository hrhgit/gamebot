// 不瞬移，把整局当玩家走一遍。
//
// 它验的是“玩家真的走得到、世界真的会回应”，不是“数据格式对不对”（那是 a2-lint 的事）。
// 每一趟走完会报：走了几拍、掷了几次骰（三档分布、过去率、每段平均难度）、属性涨了几次且有没有说出口。
//
// 命令行：
//   node checks/a2-play.mjs              跑全部场景
//   A2_PLAY_SEED=3 node checks/a2-play.mjs   把主线那趟换个种子

// 这条检查自己挂掉（语法错、变量名错）的时候要说清楚：**是脚本坏了，不是世界坏了。**
// 否则跑出来只有一个 ReferenceError，下一个人会去翻 world.mjs。
process.on('uncaughtException', error => {
  console.log('这条检查自己坏了（不是世界坏了）：' + (error?.message ?? error))
  console.log(String(error?.stack ?? '').split('\n').slice(0, 4).join('\n'))
  process.exit(2)
})

import { createGame } from '../engine/game.mjs'
import { exitList, whereIs, heldBy, PLAYER } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
const stages = world.story?.stages ?? []
const stageIds = stages.map(stage => stage.id)

const problems = []
const warnings = []
const steps = []
const problem = text => problems.push(text)
const warn = text => warnings.push(text)
const note = text => steps.push(text)

// 一路上的读数（所有场景共用一份，主线的数字在场景一里结算）
const walked = { ticks: 0, said: 0, stages: 0, seen: [], rolls: [], growth: [] }
const endingLines = new Map()

const stageIndexOf = state => stageIds.indexOf(game.get(state).stage)
const GROWABLE = ['strength', 'agility', 'wits', 'charm']

// ---------- 一个会走路的玩家 ----------

// **一颗种子通过不等于这一类通过**（a1 说的）：整份走查默认用写死的几颗种子，
// 而骰子只在那些种子上被试过。设 `A2_PLAY_SHIFT=3` 就让所有场景一起错位 3 颗，
// 用来回答“这些路线是真的通，还是这几颗骰子给的运气”。
const SEED_SHIFT = Number(process.env.A2_PLAY_SHIFT ?? 0)

function makeRun(seed) {
  let state = game.newGame(seed + SEED_SHIFT)
  const stats = () => {
    const numbers = game.get(state).numbers
    const snapshot = {}
    for (const key of GROWABLE) snapshot[key] = numbers[`${key}(player)`]
    snapshot.health = numbers['health(player)']
    return snapshot
  }

  const here = () => whereIs(game.get(state), PLAYER)
  const name = id => world.name(id)
  const facts = () => game.get(state).facts
  const stage = () => game.get(state).stage
  const choices = () => game.handle({ op: 'choices', state })

  /** 选一个。所有读数都在这里记：这一拍跨了几段、掷了几次骰、属性涨没涨。 */
  function choose(id) {
    // 记“动手之前”的位置和选项：判断“这是同一个关口再试一次”要靠它。
    const at = here()
    const stagesBefore = stageIndexOf(state)
    const before = stats()
    const answer = game.handle({ op: 'choose', state, choice: id })
    if (!answer || answer.error) {
      // 光说“unknown-choice”没法查：把**当场的菜单**一起打出来——是没恢复走路、还是那条出口现在不让人走。
      const now = choices()
      problem(`选 ${id} 失败：${answer?.error ?? '没有回答'}（在 ${name(here())}，菜单 ${now.mode}：${now.choices.map(choice => choice.label).join(' / ')}）`)
      return null
    }
    state = answer.state
    walked.ticks += 1
    walked.last = state
    if (answer.said !== undefined) walked.said += 1
    const stagesAfter = stageIndexOf(state)
    if (stagesAfter > stagesBefore) walked.stages += stagesAfter - stagesBefore
    for (let index = stagesBefore + 1; index <= stagesAfter; index++) walked.seen.push(stageIds[index])

    const text = String(answer.text ?? '')
    // 跨过的每一段都要把它的“到了”那句话说了（文案不能被吞）。
    if (stagesAfter > stagesBefore) {
      for (let index = stagesBefore + 1; index <= stagesAfter; index++) {
        const expected = game.arriveLine(stages[index], game.get(state))
        if (expected && !text.includes(expected)) {
          problem(`主线从 ${stageIds[stagesBefore]} 跳到 ${stageIds[stagesAfter]}，${stageIds[index]} 的那句“到了”没说：${expected}`)
        }
      }
    }
    // 掷骰记在“动手之前”的那一段——这一拍可能把阶段往前推了。
    for (const match of text.matchAll(/（掷出 \d+，难度 (\d+?)：([^）]+)）/g)) {
      const roll = { stage: stageIds[stagesBefore] ?? '?', difficulty: Number(match[1]), outcome: match[2], choice: String(id), at }
      // 同一个动作、同一个地方、紧接着又掷了一次——那是重试，不是第二个关口。
      const previous = walked.rolls.at(-1)
      roll.retry = Boolean(previous && previous.choice === roll.choice && previous.at === roll.at)
      walked.rolls.push(roll)
    }
    // 属性涨了没有；涨了必须说一句话——而且必须是**那一句**，不是“随便一句括号”。
    // （以前这里用“有一个不是掷骰的括号”就算说过了，于是“（天黑了。）”能替成长作证。）
    const after = stats()
    for (const key of [...GROWABLE, 'health']) {
      const delta = (after[key] ?? 0) - (before[key] ?? 0)
      if (!delta) continue
      const expected = game.growthLines({ ...after, [key]: before[key] }, after)
      const noticed = expected.length ? expected.every(line => text.includes(line)) : true
      walked.growth.push({ stage: stageIds[stagesBefore] ?? '?', attribute: key, delta, noticed })
    }
    return answer
  }

  function leaveMenu() {
    for (let guard = 0; guard < 4 && choices().mode !== 'walk'; guard++) {
      const cancel = choices().choices.at(-1)
      if (!cancel || String(cancel.id) !== 'cancel') return
      choose(cancel.id)
    }
  }

  function openThing(id) {
    const choice = choices().choices.find(item => item.id === `open:${id}`)
    if (choice) { choose(choice.id); return true }
    // 拿在手上的东西在“你手上”那一层里。
    const held = choices().choices.find(item => item.id === `hold:${id}`)
    if (held) { choose(held.id); return true }
    const bag = choices().choices.find(item => item.id === `open:${PLAYER}`)
    if (bag) {
      choose(bag.id)
      const inside = choices().choices.find(item => item.id === `hold:${id}`)
      if (inside) { choose(inside.id); return true }
      leaveMenu()
    }
    problem(`在 ${name(here())} 看不到 ${name(id)}`)
    return false
  }

  /** 对一样东西做一件事（label 里包含给的词）。 */
  function actOn(id, labelPart, label) {
    if (!openThing(id)) return false
    // 先找**整词**；没有整词才退到“包含”，而且撞上两个就不许挑——那不是定位，是猜。
    // （「打量他」是「打量他的穿着」的前缀，所以只靠“包含”永远是有歧义的。）
    const all = choices().choices
    const exact = all.filter(item => String(item.label) === labelPart)
    const matches = exact.length ? exact : all.filter(item => String(item.label).includes(labelPart))
    if (matches.length > 1) {
      problem(`${label}：${name(id)} 上有 ${matches.length} 个选项都像「${labelPart}」（${matches.map(item => item.label).join('、')}）——这不是定位，是猜`)
      leaveMenu()
      return false
    }
    const choice = matches[0]
    if (!choice) { problem(`${label}：${name(id)} 上没有「${labelPart}」`); leaveMenu(); return false }
    const answer = choose(choice.id)
    leaveMenu()
    return Boolean(answer)
  }

  /** 说一句话：draft 是每一空要选的 id，null 表示挑第一个。 */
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
    return false
  }

  function dropItem(id) {
    if (!heldBy(game.get(state), PLAYER).includes(id)) return false
    if (!openThing(id)) return false
    const drop = choices().choices.find(choice => choice.label === '放下')
    if (!drop) { leaveMenu(); return false }
    choose(drop.id)
    leaveMenu()
    return true
  }

  /** 被挡住的时候，先像玩家那样处理：付钱、试这一格的动作、换个时辰再来。 */
  const blockedEdges = new Set()
  const triedPlaces = new Map()
  const nightTried = new Set()
  const detourTried = new Set()
  let detouring = false
  let detourBudget = 3

  const isNight = () => game.get(state).facts.includes('night(world)')

  function tryPlaceActions() {
    let done = 0
    for (let guard = 0; guard < 4; guard++) {
      if (choices().mode !== 'walk') return done
      const key = item => `${here()}:${item.id}`
      const action = choices().choices.find(item => String(item.id).startsWith('place:') && (triedPlaces.get(key(item)) ?? 0) < 2)
      if (!action) return done
      triedPlaces.set(key(action), (triedPlaces.get(key(action)) ?? 0) + 1)
      // 记“试的时候在哪儿”，不是“试完之后在哪儿”：翻墙会把人挪走，写反了会让人以为城堡里也能翻。
      const at = here()
      const answer = choose(action.id)
      const moved = here() !== at ? `，之后在${name(here())}` : ''
      note(`  （在${name(at)}试了「${action.label}」${String(answer?.text ?? '').split('\n').find(line => line.includes('难度')) ?? ''}${moved}）`)
      for (let inner = 0; inner < 3 && choices().mode !== 'walk'; inner++) leaveMenu()
      done += 1
    }
    return done
  }

  function waitForNight() {
    const at = here()
    if (nightTried.has(at)) return false
    nightTried.add(at)
    if (isNight()) return false
    for (let guard = 0; guard < 16; guard++) {
      choose('wait')
      if (isNight()) { note(`  （在${name(at)}等到天黑，再走一次）`); return true }
    }
    return false
  }

  function hasAnotherWay(goal, from, to) {
    const seen = new Set([from])
    const queue = [from]
    while (queue.length) {
      const at = queue.shift()
      if (at === goal) return true
      for (const exit of exitList(world.things.get(at))) {
        if (seen.has(exit.to) || blockedEdges.has(`${at}>${exit.to}`)) continue
        if (at === from && exit.to === to) continue
        seen.add(exit.to)
        queue.push(exit.to)
      }
    }
    return false
  }

  function resolveBlocked() {
    const menu = choices()
    if (menu.mode === 'menu') {
      const pay = menu.choices.find(choice => /付|买路|给钱/.test(choice.label))
      if (pay) {
        choose(pay.id)
        const coin = choices().choices.find(choice => choice.label.includes('铜币'))
        if (coin) { choose(coin.id); note('  付了过路费'); return true }
        leaveMenu()
      }
      leaveMenu()
    }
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

  /** 绕到附近有动作的格子试一次（门口进不去的时候，玩家会去旁边看看）。 */
  function tryNeighbourActions() {
    if (detouring) return false
    const base = here()
    if (!world.things.get(base)) return false
    const prev = new Map([[base, null]])
    const queue = [base]
    let target = null
    while (queue.length && !target) {
      const at = queue.shift()
      let depth = 0
      for (let node = at; prev.get(node); node = prev.get(node)[0]) depth += 1
      if (depth > 8) continue
      if (at !== base && !detourTried.has(at)) {
        const place = world.things.get(at)
        const hasAction = (place?.traits ?? []).some(trait => (world.behaviors.traits?.[trait]?.menu ?? []).some(entry => entry.does))
        if (hasAction) target = at
      }
      for (const exit of exitList(world.things.get(at))) {
        if (prev.has(exit.to)) continue
        prev.set(exit.to, [at, exit.direction])
        queue.push(exit.to)
      }
    }
    if (!target) return false
    detourTried.add(target)
    detouring = true
    const ok = walkTo(target)
    if (ok) tryPlaceActions()
    if (ok && here() !== base) walkTo(base)
    detouring = false
    if (ok) note(`  （绕到${name(target)}试了那儿的动作）`)
    return ok
  }

  /** 找一条路走过去。走不通的边记下来，下次绕开。 */
  function walkTo(goal) {
    let budget = detourBudget
    // 到了目的地只试一遍那儿的动作：有的动作会把人挪走（蹚水上岛、翻墙），挪走了就走回来，不再试第二遍。
    let arrived = false
    for (let attempt = 0; attempt < 160; attempt++) {
      const from = here()
      if (from === goal) {
        if (arrived) return true
        arrived = true
        tryPlaceActions()
        if (here() === goal) return true
        continue
      }
      const prev = new Map([[from, null]])
      const queue = [from]
      while (queue.length) {
        const at = queue.shift()
        for (const exit of exitList(world.things.get(at))) {
          if (prev.has(exit.to) || blockedEdges.has(`${at}>${exit.to}`)) continue
          prev.set(exit.to, [at, exit.direction])
          queue.push(exit.to)
        }
      }
      if (!prev.has(goal)) {
        if (budget > 0) { budget -= 1; if (tryNeighbourActions()) continue }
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
      if (here() === first.from) {
        if (tryPlaceActions()) continue
        if (resolveBlocked()) continue
        if (tryNeighbourActions()) continue
        if (hasAnotherWay(goal, first.from, first.to)) {
          blockedEdges.add(`${first.from}>${first.to}`)
          note(`  （${name(first.from)} 往${first.direction}走不通，换一条路）`)
          continue
        }
        if (waitForNight()) continue
        blockedEdges.add(`${first.from}>${first.to}`)
        note(`  （${name(first.from)} 往${first.direction}走不通：${String(answer.text).split('\n')[0].slice(0, 40)}）`)
      }
    }
    problem(`走了 160 步还没到 ${name(goal)}`)
    return false
  }

  return { choose, choices, leaveMenu, openThing, actOn, speak, dropItem, walkTo, here, name, facts, stage, state: () => state }
}

// ---------- 场景 ----------

function recordEndingLine(run, label) {
  const ending = run.facts().find(fact => fact.startsWith('ending(story:main, ending:')) ?? '（没有结局事实）'
  // 最后那一句从故事里取（arriveLine），不是从“再站一会儿”的输出里取——
  // 站一会儿只会给你一句闲话，而那句话每个结局都一样，比了等于没比。
  const last = stages.at(-1)
  const line = String(game.arriveLine(last, game.get(run.state())) ?? '').trim()
  if (!line) problem(`结局 ${label}：最后一句是空的——四个结局必须各有一句话`)
  // 按“哪一个结局”记，不按场景记：两个走开的场景通向同一个 ending，那一句本来就该一样。
  if (!endingLines.has(ending)) endingLines.set(ending, line)
  note(`结局 ${label}：${ending}｜最后一句：${line.slice(0, 44)}`)
}

function checkEndingLinesAreDifferent()

// 走完整局，说话菜单不该有一次退回引擎自带的模块。
// 退回是**静默降级**：菜单还在，只是词少了一半——看起来和“词池被截”一模一样
// （a1 打错一个变量名，花了很久才意识到不是截断）。引擎现在会 `console.warn` 并计数，这里断言它是 0。
{
  const fellBack = Number(game.get(walked.last)?.talkFellBack ?? 0)
  if (fellBack) problem(`说话菜单退回引擎自带的模块 ${fellBack} 次（外部说话模块抛错了，看引擎打的 [talk] 警告）`)
} {
  const lines = [...endingLines.entries()].filter(([, line]) => line)
  const seen = new Map()
  for (const [label, line] of lines) {
    if (seen.has(line)) problem(`结局「${label}」和「${seen.get(line)}」的最后一句一模一样：${line.slice(0, 40)}`)
    else seen.set(line, label)
  }
  if (lines.length < 4) warn(`只记到 ${lines.length} 个结局的最后一句（四个结局应该各有一句）`)
}

// ---- 场景 1：主线，一路真的走过去 ----
function scenarioMainLine() {
  note('=== 一、主线（不瞬移） ===')
  const run = makeRun(Number(process.env.A2_PLAY_SEED) || 1)
  const seenFrom = walked.seen.length
  const startStage = run.stage()
  const { facts, stage, name } = run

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
    const ferryman = world.things.get('char:ferryman')
    if (ferryman?.at && run.walkTo(ferryman.at)) {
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
    }
    run.walkTo('loc:east_bank_wharf')
    note(`过河到了对岸：阶段 ${stage()}`)
  } else problem('走不到渡口')

  note('—— 王城 ——')
  run.walkTo('loc:castle_hall')
  const captain = world.things.get('char:captain')
  if (!captain?.at) problem('找不到队长在哪')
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
    const looked = run.actOn('char:king', '打量他', '打量国王')
    note(`打量过国王：${looked}，阶段 ${stage()}`)
    // 故事里的阶段链是 castle → credential → cause：打量国王只把玩家推进「凭据」，
    // 还要再拿到三样凭据之一才进「查原因」。打量完就要求 cause 是这条断言以前写错了。
    if (!['credential', 'cause', 'ending'].includes(stage())) problem(`打量国王之后阶段还是 ${stage()}`)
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
    // 凭据拿到之后阶段得往前走：一直停在 credential 说明主线自己的阶段链断了。
    if (!['cause', 'method', 'witness', 'ending'].includes(stage())) problem(`拿到凭据、知道真相之后阶段还停在 ${stage()}`)
  }

  note('—— 学解法 ——')
  const teacher = ['char:witch', 'char:herb_woman'].map(id => world.things.get(id)).find(thing => thing?.at)
  if (!teacher) problem('找不到能教解法的人（女巫 / 药婆）')
  else if (run.walkTo(teacher.at)) {
    if (run.openThing(teacher.id)) {
      run.speak(['t:ask', 'p:ask.know', `w0:${teacher.id}`, 'w1:secret:ritual_cure'], '问怎么解')
      run.leaveMenu()
    }
    // 问不出来就求她：**失败档不收解法了**（她只派活），成功或勉强才教。
    // 这条走查以前是靠“求她”的失败档白拿解法的，失败档收紧之后才露出来——不是世界坏了，是走查把运气当成了路。
    // 「求她先开口」这一项挂在**她这一格**上（走路菜单里就看得见），不在她本人的菜单里：
    // 以前这里先 openThing 再找，找不到就 break、菜单留在身上没退出来，后面所有 move 都变成 unknown-choice。
    for (let attempt = 0; attempt < 3 && !facts().includes('knows(player, secret:ritual_cure)'); attempt++) {
      run.leaveMenu()
      const beg = run.choices().choices.find(choice => String(choice.label).includes('求她先开口'))
      if (!beg) break
      const answer = run.choose(beg.id)
      const roll = String(answer?.text ?? '').split('\n').find(line => line.includes('难度')) ?? '（没有掷骰）'
      note(`  求她先开口：${roll.replace(/[（）]/g, '')}`)
      run.leaveMenu()
    }
    run.leaveMenu()
    // 运气用完了就走她把活派下来的那条：挖出旧壕里那截人骨、交给她、再问一次。
    // `witch_pays_her_debt_after_the_task_is_done` 不掷骰——这是「失败也有路」在那道关口的样子。
    if (!facts().includes('knows(player, secret:ritual_cure)') && facts().includes('witch_set_you_a_task(player)')) {
      note('  她派了活：去旧壕把那截骨头挖出来')
      if (run.walkTo('loc:barrow_trench')) {
        for (let tries = 0; tries < 8 && !facts().includes('holder(item:human_bone, player)'); tries++) {
          const action = run.choices().choices.find(choice => String(choice.label).includes('抽'))
          if (!action) break
          run.choose(action.id)
          const cancel = run.choices().choices.find(choice => choice.kind === 'cancel')
          if (cancel) run.choose(cancel.id)
        }
        note(`  人骨到手：${facts().includes('holder(item:human_bone, player)')}`)
      }
      if (facts().includes('holder(item:human_bone, player)') && run.walkTo(teacher.at)) {
        if (run.openThing(teacher.id)) {
          const give = run.choices().choices.find(choice => String(choice.label).includes('给东西'))
          if (give) {
            run.choose(give.id)
            const bone = run.choices().choices.find(choice => String(choice.label).includes('人骨'))
            if (bone) run.choose(bone.id)
          }
          run.leaveMenu()
        }
        if (run.openThing(teacher.id)) {
          run.speak(['t:ask', 'p:ask.know', `w0:${teacher.id}`, 'w1:secret:ritual_cure'], '活办完了再问怎么解')
          run.leaveMenu()
        }
      }
    }
    note(`知道解法：${facts().includes('knows(player, secret:ritual_cure)')}，阶段 ${stage()}`)
    if (!facts().includes('knows(player, secret:ritual_cure)')) problem(`问过${name(teacher.id)}、求过、也办完她的活，还是不知道怎么解`)
  }

  note('—— 说破 ——')
  run.walkTo('loc:queen_chamber_door')
  if (run.dropItem('item:order_book')) note('把队长的小本子放在了王后门前')
  const blocked = run.choose('move:north')
  if (blocked && whereIs(game.get(run.state()), PLAYER) === 'loc:king_chamber') {
    problem('手上没有本子、王后也没答应，却还是进了国王寝宫——门拦不住人')
  } else note('没本子时被拦下：' + String(blocked?.text ?? '').split('\n')[0])
  if (run.openThing('char:queen')) {
    run.speak(['t:tell', 'p:tell.know', 'w0:player', 'w1:secret:kings_sleep'], '把真相说给王后听')
    run.leaveMenu()
    note(`王后让开：${facts().includes('queen_lets_you_in(player)')}`)
    if (!facts().includes('queen_lets_you_in(player)')) problem('说了真相，王后没有让开（queen_lets_you_in 没设上）')
    run.walkTo('loc:queen_chamber_door')
  }

  note('—— 银戒指 ——')
  if (run.walkTo('loc:lake_keeper_hut')) {
    const got = run.actOn('item:silver_ring', '拿起', '拿银戒指')
    note(`银戒指到手：${facts().includes('holder(item:silver_ring, player)')}`)
    if (!got || !facts().includes('holder(item:silver_ring, player)')) problem('银戒指没拿到手')
  }

  note('—— 下水 ——')
  if (run.walkTo('loc:lake_shingle')) {
    const waded = facts().some(fact => /^(waded_to_island|keeper_led_you)\(player\)$/.test(fact))
    note(`蹚过水：${waded}`)
    if (!waded) problem('到了石滩，既没蹚过去也没人带你过去——这一关是死路')
  } else problem('走不到石滩')

  note('—— 了结 ——')
  if (run.walkTo('loc:lake_island')) {
    if (run.openThing('char:lake_spirit')) {
      const give = run.choices().choices.find(choice => choice.label === '给东西')
      if (!give) problem('水下的东西的菜单里没有“给东西”')
      else {
        run.choose(give.id)
        const ring = run.choices().choices.find(choice => choice.label.includes('银戒指'))
        if (!ring) problem('给不了戒指：手上没有银戒指可选')
        else note(String(run.choose(ring.id)?.text ?? '').split('\n').slice(0, 2).join(' / '))
      }
      run.leaveMenu()
    }
    note(`结局：阶段 ${stage()}，国王还睡着 ${facts().includes('asleep(char:king)')}`)
    if (stage() !== 'ending') problem(`交出戒指之后阶段是 ${stage()}，不是 ending`)
    if (!facts().some(fact => fact.startsWith('ending('))) problem('交出戒指之后没有结局事实')
    recordEndingLine(run, '主线')
  }

  // ---- 读数结算 ----
  const byStage = new Map()
  for (const roll of walked.rolls) byStage.set(roll.stage, (byStage.get(roll.stage) ?? 0) + 1)
  const ids = stageIds
  const shouldRoll = ids.slice(1, ids.length - 1)
  const quiet = shouldRoll.filter(id => !byStage.get(id))
  // 一个关口只算一次，记在它**第一次**出现的那一段（重试跨了阶段时别重复计）。
  const challengesByStage = new Map()
  const seenChallenges = new Set()
  for (const roll of walked.rolls) {
    const key = `${roll.choice}@${roll.at}`
    if (seenChallenges.has(key)) continue
    seenChallenges.add(key)
    challengesByStage.set(roll.stage, (challengesByStage.get(roll.stage) ?? 0) + 1)
  }
  note(`这一路的掷骰（次数/关口）：${ids.map(id => `${id} ${byStage.get(id) ?? 0}/${challengesByStage.get(id) ?? 0}`).join('、')}`)
  if (quiet.length) warn(`路上这几段一次骰子都没掷过：${quiet.join('、')}（“路上反复碰到要掷骰的事”指的就是它们）`)

  const rolls = walked.rolls.length
  const successes = walked.rolls.filter(roll => roll.outcome === '成了').length
  const partials = walked.rolls.filter(roll => roll.outcome === '勉强').length
  const fails = walked.rolls.filter(roll => roll.outcome === '没成').length
  const through = successes + partials
  // “掷了几次”不等于“遇到几个难关”：同一个关口失败后再试一次，也是两次骰。
  const retries = walked.rolls.filter(roll => roll.retry).length
  const challenges = new Set(walked.rolls.map(roll => `${roll.choice}@${roll.at}`))
  note(`这一路掷了 ${rolls} 次骰（其中重试 ${retries} 次，实际碰到 ${challenges.size} 个关口）：成 ${successes}、勉强 ${partials}、没成 ${fails}`
    + `（过去 ${through}/${rolls}${rolls ? `，${Math.round(through / rolls * 100)}%` : ''}）；属性涨了 ${walked.growth.length} 次`)
  if (!rolls) warn('走完整条主线一次骰子都没掷——数值现在还是纸面上的')
  if (rolls) {
    // 全败：几乎不可能是运气（10 次都输，说明难度远高于属性）——这是真问题。
    if (!successes) problem(`这条路上 ${rolls} 次骰一次都没成——难度对玩家太高，判定变成了惩罚`)
    // 全成：**单颗种子可能是运气**（70% 的过关率下，10 连胜也有约 3% 的概率）。
    // 所以只提醒，不判红——但要提醒，因为连着几颗种子都全成就是难度太低。
    else if (!fails) warn(`这颗种子上 ${rolls} 次骰一次都没败——可能是运气，也可能难度太低；换几颗种子看看（A2_PLAY_SEED=2）`)
  }

  // 每段的平均难度：主人要“难度随主线往后升高”，这就是它的读数。
  const difficultyByStage = new Map()
  for (const roll of walked.rolls) {
    if (!roll.difficulty) continue
    const list = difficultyByStage.get(roll.stage) ?? []
    list.push(roll.difficulty)
    difficultyByStage.set(roll.stage, list)
  }
  if (difficultyByStage.size) {
    note('每段的难度：' + [...difficultyByStage.entries()]
      .map(([id, list]) => `${id} ${(list.reduce((sum, value) => sum + value, 0) / list.length).toFixed(1)}`)
      .join('、'))
  }

  if (!walked.growth.length) {
    warn('走完整条主线属性一次都没涨——成长挂在别处，主线本身没给')
  } else {
    note('属性成长：' + walked.growth.map(item => `${item.attribute} ${item.delta > 0 ? '+' : ''}${item.delta}（${item.stage}）${item.noticed ? '' : '【没说出口！】'}`).join('、'))
    const silent = walked.growth.filter(item => !item.noticed)
    if (silent.length) problem(`有 ${silent.length} 次成长玩家看不到一句话：${silent.map(item => item.attribute).join('、')}`)
  }

  // 主线必须一段一段走过去：写在数据里、但没人走得到的那一段会在这里现形。
  const seen = [startStage, ...walked.seen.slice(seenFrom)]
  const missing = stageIds.filter(id => !seen.includes(id))
  if (missing.length) problem(`主线有一整段没走过：${missing.join('、')}（走过的：${seen.join(' → ')}）——写在那里但没人走得到的段是装饰`)
  else {
    const order = seen.filter((id, index) => seen.indexOf(id) === index)
    const wrong = order.filter((id, index) => stageIds[index] !== id)
    if (wrong.length) problem(`主线走的顺序不对：${order.join(' → ')}`)
    else note(`主线一段不落：${order.join(' → ')}`)
  }
}

// ---- 场景 2：什么都不做，直接走出王国 ----
function scenarioWalkedAway() {
  note('=== 二、什么都不做，直接走开 ===')
  const run = makeRun(2)
  if (!run.walkTo('loc:west_boundary')) { problem('走不到西关界碑'); return }
  note(`走到界碑：阶段 ${run.stage()}，结局 ${run.facts().filter(fact => fact.startsWith('ending(')).join('、') || '（没有）'}`)
  if (run.stage() !== 'ending') problem(`走到界碑之后阶段是 ${run.stage()}，不是 ending`)
  if (!run.facts().includes('ending(story:main, ending:walked_away)')) problem('走到界碑没有触发 walked_away')
  if (!run.facts().includes('asleep(char:king)')) problem('走开的结局里国王不该醒，可 asleep 没了')
  recordEndingLine(run, '空手走开')
}

// ---- 场景 3：把戒指留在祭台上，再走开 ----
function scenarioRingLeftBehind() {
  note('=== 三、把戒指留在石头上，再走开 ===')
  const run = makeRun(3)
  if (!run.walkTo('loc:lake_keeper_hut')) { problem('场景三：走不到守湖人小屋'); return }
  if (!run.actOn('item:silver_ring', '拿起', '拿银戒指')) { problem('场景三：拿不起戒指'); return }
  if (!run.walkTo('loc:lake_altar')) { problem('场景三：走不到祭台'); return }
  if (!run.openThing('item:silver_ring')) { problem('场景三：打不开戒指'); return }
  const put = run.choices().choices.find(choice => choice.label === '放下')
  if (put) { run.choose(put.id); run.leaveMenu() }
  note(`留在祭台上：${run.facts().some(fact => /^at\(item:silver_ring, loc:lake_altar\)$/.test(fact))}`)
  run.walkTo('loc:west_boundary')
  note(`走到界碑：阶段 ${run.stage()}，walked_away ${run.facts().includes('ending(story:main, ending:walked_away)')}`)
  if (run.stage() !== 'ending') problem(`场景三：走到界碑之后阶段是 ${run.stage()}，不是 ending`)
  recordEndingLine(run, '戒指留在祭台')
}

// ---- 拿本子（场景四、五共用） ----
function fetchOrderBook(run) {
  run.walkTo('loc:castle_hall')
  const captain = world.things.get('char:captain')
  if (!captain?.at) { problem('找不到队长'); return false }
  if (!run.walkTo(captain.at)) { problem('走不到队长那儿'); return false }
  if (run.openThing('char:captain')) {
    run.speak(['t:ask', 'p:ask.know', 'w0:char:captain', 'w1:secret:order_book'], '问队长小本子')
    run.leaveMenu()
  }
  return run.facts().includes('holder(item:order_book, player)')
}

// ---- 场景 4：把王印交给总管 → 有人接了位 ----
function scenarioNewRuler() {
  note('=== 四、把王印交给总管 ===')
  const run = makeRun(4)
  // 塔梯往北那道门：夜里才开，或者手里有队长的小本子。白天走这条路就先去把本子要来
  // （真实玩家还有“等到夜里”这条路；这里用本子，和场景五同一条走法）。
  if (!fetchOrderBook(run)) return
  const seal = world.things.get('item:royal_seal')
  if (!seal?.at) { problem('场景四：找不到王印在哪'); return }
  if (!run.walkTo(seal.at)) { problem('场景四：走不到王印那儿'); return }
  if (!run.actOn('item:royal_seal', '拿起', '拿王印')) { problem('场景四：拿不起王印'); return }
  note(`王印到手：${run.facts().includes('holder(item:royal_seal, player)')}`)
  const steward = world.things.get('char:steward')
  if (!steward?.at || !run.walkTo(steward.at)) { problem('场景四：走不到总管那儿'); return }
  if (run.openThing('char:steward')) {
    const give = run.choices().choices.find(choice => choice.label === '给东西')
    if (give) {
      run.choose(give.id)
      const sealChoice = run.choices().choices.find(choice => choice.label.includes(world.name('item:royal_seal')))
      if (sealChoice) { run.choose(sealChoice.id); note(String(run.choose('wait')?.text ?? '').trim().slice(0, 60)) }
    }
    run.leaveMenu()
  }
  note(`结局：阶段 ${run.stage()}，${run.facts().filter(fact => fact.startsWith('ending(')).join('、') || '（没有）'}`)
  if (run.stage() !== 'ending') problem(`把王印交出去之后阶段是 ${run.stage()}，不是 ending`)
  if (!run.facts().includes('ending(story:main, ending:new_ruler)')) problem('把王印交给总管没有触发 new_ruler')
  recordEndingLine(run, '王印')
}

// ---- 场景 5：把真相说给总管 ----
function scenarioSecretKept() {
  note('=== 五、把真相说给总管 ===')
  const run = makeRun(5)
  if (!fetchOrderBook(run)) return
  if (!run.walkTo('loc:king_chamber')) { problem('场景五：进不了国王寝宫'); return }
  if (!run.actOn('char:king', '打量他', '打量国王')) problem('场景五：打量不了国王')
  const priest = world.things.get('char:old_priest')
  if (!priest?.at || !run.walkTo(priest.at)) { problem('场景五：走不到神父那儿'); return }
  if (run.openThing('char:old_priest')) {
    run.speak(['t:ask', 'p:ask.know', 'w0:char:old_priest', 'w1:secret:lake_bargain'], '问神父湖边的旧约')
    run.leaveMenu()
  }
  if (!run.facts().includes('knows(player, secret:kings_sleep)')) { problem('场景五：没问出真相'); return }
  const steward = world.things.get('char:steward')
  if (!steward?.at || !run.walkTo(steward.at)) { problem('场景五：走不到总管那儿'); return }
  if (run.openThing('char:steward')) {
    run.speak(['t:tell', 'p:tell.know', 'w0:player', 'w1:secret:kings_sleep'], '把真相说给总管听')
    run.leaveMenu()
  }
  note(`结局：阶段 ${run.stage()}，${run.facts().filter(fact => fact.startsWith('ending(')).join('、') || '（没有）'}`)
  if (run.stage() !== 'ending') problem(`把真相说给总管之后阶段是 ${run.stage()}，不是 ending`)
  if (!run.facts().includes('ending(story:main, ending:secret_kept)')) problem('把真相说给总管没有触发 secret_kept')
  recordEndingLine(run, '真相换钱')
}

// ---- 场景 6：不拿本子，直接说服王后（第二条过法） ----
// 不锁种子：世界每加一次掷骰，同一颗种子的结果就会变。
// 也不验“门开没开”：有的门三种结果都放你进去，只是代价不同。所以验“世界因此不同”。
function scenarioPersuade() {
  note('=== 六、说服王后（不拿本子） ===')
  const outcomes = { pass: 0, partial: 0, fail: 0, silent: 0 }
  const signatures = new Map()
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const run = makeRun(seed)
    if (!run.walkTo('loc:queen_chamber_door')) { problem(`场景六（种子 ${seed}）：走不到王后门前`); continue }
    if (!run.openThing('char:queen')) { problem(`场景六（种子 ${seed}）：看不到王后`); continue }
    const beg = run.choices().choices.find(choice => String(choice.label).includes('请求'))
    if (!beg) { problem('王后的菜单里没有“请求她让开”——第二条过法不存在'); return }
    const answer = run.choose(beg.id)
    const line = String(answer?.text ?? '').split('\n').find(item => item.includes('难度')) ?? ''
    if (!/难度/.test(line)) { outcomes.silent += 1; problem(`场景六（种子 ${seed}）：请求她让开没有掷骰——这道闸门不是判定，是配文`); continue }
    const outcome = /成了/.test(line) ? 'pass' : /勉强/.test(line) ? 'partial' : 'fail'
    outcomes[outcome] += 1
    // 勉强这一档：她答应「再谈一次」。**第二次不该再掷骰，也不该再播「再等一等」**——
    // 修复合进来时这里出过「先说再等一等、再放行」的两句矛盾（主人点名的最后一条）。
    if (outcome === 'partial') {
      run.leaveMenu()
      if (!run.openThing('char:queen')) problem(`场景六（种子 ${seed}）：勉强之后打不开王后`)
      else {
        const menu = run.choices().choices.map(choice => String(choice.label))
        if (menu.some(label => label.includes('请求她让开'))) {
          problem(`场景六（种子 ${seed}）：勉强之后还能再「请求她让开」——第二次还会再掷一次骰`)
        }
        const again = run.choices().choices.find(choice => String(choice.label).includes('提起她答应过'))
        if (!again) problem(`场景六（种子 ${seed}）：勉强之后没有「提起她答应过的那一次」——再谈的入口不存在`)
        else {
          const second = run.choose(again.id)
          const secondText = String(second?.text ?? '')
          if (/难度/.test(secondText)) problem(`场景六（种子 ${seed}）：第二次求情还在掷骰——这次应该直接放行`)
          if (/再等一等/.test(secondText)) problem(`场景六（种子 ${seed}）：第二次求情又播了「再等一等」——玩家会以为还要再等`)
          if (!run.facts().includes('queen_lets_you_in(player)')) problem(`场景六（种子 ${seed}）：提起她答应过的那一次，门没有开`)
          note(`种子 ${seed}：第二次提起那次约定 → ${/难度/.test(secondText) ? '又掷了骰' : '没掷骰'}，门${run.facts().includes('queen_lets_you_in(player)') ? '开了' : '没开'}`)
        }
      }
      run.leaveMenu()
    }
    const signature = run.facts()
      .filter(fact => /^(queen_lets_you_in|seen_by_guards|admitted_by_force|owes_a_favor|refused_at)/.test(fact))
      .sort().join('+') || '（什么也没变）'
    signatures.set(signature, (signatures.get(signature) ?? 0) + 1)
    run.leaveMenu()
    const north = run.choose('move:north')
    const inside = whereIs(game.get(run.state()), PLAYER) === 'loc:king_chamber'
    note(`种子 ${seed}：${line.replace(/（|）/g, '')} → ${inside ? '进去了' : '被拦在外面'}｜后果：${signature}`)
    if (!inside && (!north || north.error)) problem(`场景六（种子 ${seed}）：没进去而且动不了了——失败变成了死路`)
  }
  note(`八颗种子：成 ${outcomes.pass}、勉强 ${outcomes.partial}、不成 ${outcomes.fail}；后果 ${signatures.size} 种`)
  if (signatures.size < 2) {
    problem(`八颗种子只留下了 ${signatures.size} 种后果（${[...signatures.keys()].join(' / ')}）——掷不掷都一样，这道门是配文`)
  }
}

// ---- 场景 7：不问神父，拿御医的记录 —— “支线就是往下走的另一条路” ----
function scenarioAlternativeCause() {
  note('=== 七、不问神父：拿御医的记录 ===')
  const run = makeRun(1)
  const water = world.things.get('item:lake_water')
  if (!water?.at) { problem('找不到静湖的水'); return }
  if (!run.walkTo(water.at)) { problem('场景七：走不到水那儿'); return }
  if (!run.actOn('item:lake_water', '拿起', '拿水')) { problem('场景七：拿不起水'); return }
  if (!run.facts().includes('holder(item:lake_water, player)')) { problem('场景七：水没到手'); return }
  const healer = world.things.get('char:royal_healer')
  if (!healer?.at || !run.walkTo(healer.at)) { problem('场景七：走不到御医那儿'); return }
  if (!run.openThing('char:royal_healer')) { problem('场景七：看不到御医'); return }
  const give = run.choices().choices.find(choice => choice.label === '给东西')
  if (!give) { problem('场景七：御医的菜单里没有“给东西”'); return }
  run.choose(give.id)
  const which = run.choices().choices.find(choice => choice.label.includes(world.name('item:lake_water')))
  if (!which) { problem('场景七：给不了水'); return }
  run.choose(which.id)
  run.leaveMenu()
  note(`记录到手：${run.facts().includes('holder(item:healer_notes, player)')}`)
  if (!run.facts().includes('holder(item:healer_notes, player)')) { problem('场景七：给了水，记录没到手'); return }
  if (!run.openThing('item:healer_notes')) { problem('场景七：打不开记录'); return }
  const read = run.choices().choices.find(choice => /读|看/.test(choice.label))
  if (!read) { problem('场景七：记录上不能读'); return }
  run.choose(read.id)
  run.leaveMenu()
  note(`读完记录：知道原因 ${run.facts().includes('knows(player, secret:kings_sleep)')}，阶段 ${run.stage()}`)
  if (!run.facts().includes('knows(player, secret:kings_sleep)')) {
    problem('场景七：读完了记录，还是不知道国王为什么不醒——这条路是装饰')
  }
}

// ---- 场景 8：从后巷翻墙进城堡 —— “第二条从外面进来的路” ----
function scenarioWallClimb() {
  note('=== 八、从后巷翻墙进城堡 ===')
  const lane = world.things.get('loc:cathedral_lane')
  const trait = (lane?.traits ?? []).find(traitName => (world.behaviors.traits?.[traitName]?.menu ?? []).some(entry => entry.does))
  if (!trait) { problem('教堂后巷没有挂着“能翻墙”的性质——第二条进来的路不存在'); return }
  let gotIn = false
  let tried = 0
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const run = makeRun(seed)
    if (!run.walkTo('loc:cathedral_lane')) { problem(`场景八（种子 ${seed}）：走不到教堂后巷`); continue }
    tried += 1
    // 到了后巷，走查会自己试这一格的动作（翻墙）——所以人可能已经进去了。
    if (whereIs(game.get(run.state()), PLAYER) === 'loc:castle_outer') {
      note(`种子 ${seed}：到后巷之后自己翻了墙，已经在 ${world.name('loc:castle_outer')}`)
      gotIn = true
      continue
    }
    const climb = run.choices().choices.find(choice => String(choice.id).startsWith('place:')
      && (world.behaviors.traits?.[trait]?.menu ?? []).some(entry => entry.label === choice.label))
    if (!climb) { problem('教堂后巷的菜单里没有翻墙这一项'); return }
    const answer = run.choose(climb.id)
    const line = String(answer?.text ?? '').split('\n').find(item => item.includes('难度')) ?? '（没有掷骰）'
    const now = whereIs(game.get(run.state()), PLAYER)
    note(`种子 ${seed}：${line.replace(/（|）/g, '')} → 现在在 ${world.name(now)}`)
    if (!/难度/.test(line)) problem('翻墙没有掷骰——那它不是判定')
    if (now === 'loc:castle_outer') gotIn = true
    else if (now !== 'loc:cathedral_lane') problem(`翻墙之后到了一个奇怪的地方：${world.name(now)}`)
  }
  if (tried && !gotIn) problem('试了六颗种子都没翻进去——这条路对现在的属性来说是堵的')
}

// ---------- 跑 ----------

// ---- 场景 9：第五个结局 —— 照着规矩做，把契约断了 ----
// 正规的路（a1 定的）：女巫（给骨头 → 知道规矩）→ 路上捡一根骨头 → 水下石阶「照着规矩做」→ ending。
// 以前只有一条绕路（回旧壕把锅里那根再“抽”回来），那条已经被 a1 堵上了——所以这里走的是正规那条。
function scenarioCancelTheBargain() {
  note('=== 九、把契约断了（第五个结局）===')
  const run = makeRun(6)
  const { facts, stage, name } = run
  // 1. 旧壕：把里面那截骨头抽出来（这一格的动作会自己被试）
  if (!run.walkTo('loc:barrow_trench')) { problem('场景九：走不到荒丘·旧壕'); return }
  let tries = 0
  while (!facts().includes('holder(item:human_bone, player)') && tries < 8) {
    const action = run.choices().choices.find(choice => String(choice.label).includes('抽'))
    if (!action) break
    run.choose(action.id)
    tries += 1
    const cancel = run.choices().choices.find(choice => choice.kind === 'cancel')
    if (cancel) run.choose(cancel.id)
  }
  note(`人骨到手：${facts().includes('holder(item:human_bone, player)')}（试了 ${tries} 次）`)
  if (!facts().includes('holder(item:human_bone, player)')) { problem('场景九：抽不出人骨'); return }

  // 2. 女巫：把骨头给她 → 知道规矩
  const witch = world.things.get('char:witch')
  if (!witch?.at || !run.walkTo(witch.at)) { problem('场景九：走不到女巫那儿'); return }
  if (!run.openThing('char:witch')) { problem('场景九：看不到女巫'); return }
  const give = run.choices().choices.find(choice => choice.label === '给东西')
  if (!give) { problem('场景九：女巫的菜单里没有“给东西”'); return }
  run.choose(give.id)
  const boneChoice = run.choices().choices.find(choice => String(choice.label).includes('人骨'))
  if (!boneChoice) { problem('场景九：给不了人骨'); leaveAll(run); return }
  run.choose(boneChoice.id)
  leaveAll(run)
  note(`知道规矩：${facts().includes('knows(player, secret:contract_terms)')}`)
  if (!facts().includes('knows(player, secret:contract_terms)')) { problem('场景九：给了骨头，还是不知道规矩'); return }

  // 3. 路上捡一根普通骨头（骨哨本来只是坟头上一件可拿的东西，这条让它有用）
  const plainBone = world.things.get('item:bone')
  if (!plainBone?.at || !run.walkTo(plainBone.at)) { problem('场景九：走不到那根骨头那儿'); return }
  if (!run.actOn('item:bone', '拿起', '捡那根骨头')) { problem('场景九：捡不起那根骨头'); return }
  note(`普通骨头到手：${facts().includes('holder(item:bone, player)')}`)
  if (!facts().includes('holder(item:bone, player)')) { problem('场景九：捡不起那根骨头'); return }

  // 4. 水下石阶：照着规矩做
  if (!run.walkTo('loc:lake_east_shore')) { problem('场景九：走不到静湖·东岸'); return }
  const south = run.choices().choices.find(choice => choice.id === 'move:south')
  if (!south) { problem('场景九：东岸没有往南的路'); return }
  run.choose(south.id)
  if (run.here() !== 'loc:lake_steps') { problem(`场景九：往南走到了 ${name(run.here())}，不是水下石阶`); return }
  leaveAll(run)
  const doIt = run.choices().choices.find(choice => String(choice.label).includes('照着规矩'))
  if (!doIt) { problem('场景九：拿着骨头、知道规矩，「照着规矩做」还是没有出现'); return }
  const answer = run.choose(doIt.id)
  note(String(answer?.text ?? '').split('\n')[0].slice(0, 50))
  note(`结局：${facts().filter(fact => fact.startsWith('ending(')).join('、') || '（没有）'}`)
  if (!facts().includes('ending(story:main, ending:the_bargain_cancelled)')) {
    problem('场景九：照着规矩做完了，没有触发 the_bargain_cancelled')
    return
  }
  if (stage() !== 'ending') problem(`场景九：契约断了，阶段还是 ${stage()}`)
  recordEndingLine(run, '断约')
}

// 把菜单一层层退回到走路
function leaveAll(run) {
  for (let guard = 0; guard < 6; guard++) {
    if (run.choices().mode === 'walk') return
    const cancel = run.choices().choices.find(choice => choice.kind === 'cancel')
    if (!cancel) return
    run.choose(cancel.id)
  }
}


scenarioMainLine()
scenarioWalkedAway()
scenarioRingLeftBehind()
scenarioNewRuler()
scenarioSecretKept()
scenarioPersuade()
scenarioAlternativeCause()
scenarioWallClimb()
scenarioCancelTheBargain()
checkEndingLinesAreDifferent()

// 结论先打出来：跑挂了不用把输出翻到底才知道。
if (problems.length) {
  console.log(`不瞬移走一遍：${problems.length} 个问题。`)
  for (const text of problems.slice(0, 20)) console.log(`- ${text}`)
} else {
  console.log(`不瞬移走一遍：主线 + 五个结局都走得通。（走了 ${walked.ticks} 拍、说了 ${walked.said} 句话、跨过 ${walked.stages} 段主线）`)
}
for (const text of warnings) console.log(`· ${text}`)
console.log('—— 走过的路 ——')
console.log(steps.join('\n'))
process.exitCode = problems.length ? 1 : 0
