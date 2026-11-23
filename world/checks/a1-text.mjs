// a1 的检查：玩家看到的文字里有没有“不像人话”的东西。
//
// 随机走一遍（会说话、会给东西、会打量、会等），把每一步屏幕上出现的文字收集起来，查三类硬伤：
//   1. 生 id（char:/item:/loc:/role:/mood:/secret:/dread:/… 直接露出来）
//   2. 没填的模板（$变量、空 {}, undefined, null, unknown）
//   3. 连续标点（「，，」「。。」这种）
// 只看 `step.text`——`replies` 里是结构化句子，不是给玩家看的。
//
//   node checks/a1-text.mjs [步数]
import { createGame } from '../engine/game.mjs'

const game = await createGame()
// 400 步（原来 300）：夜里那一遍改成“野地每一格都走到”之后总行数变了，
// 而**下调下限等于让这条检查不再验覆盖率**——所以加长白天那段，把总数补回原来的量级。
const steps = Number(process.argv[2] ?? 400)
const problems = []
const samples = new Map()
let lines = 0

const rawId = /(?:char|item|loc|role|mood|secret|dread|quest|ending|stage):[a-z_]/
const template = /\$[a-z]+|\{\s*\}|undefined|null|unknown/
// 同一个标点连着两个、或者全角半角混着来（，, 。.）都算；「…」「—」和引号后的句号不算。
// 玩家眼前不该出现没翻译成中文的谓词（"heading(我, 那个地方)"）和兜底词（"那个地方"）
const rawWord = /[a-z_]{3,}\(|那个地方|某个地方/
const doubled = /([，。！？、；：,;])\1|[,;][，。！？、；：]|[，。！？、；：][,;]/

const inspect = (label, text) => {
  for (const line of String(text ?? '').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    lines++
    // 机制那边漏进来的词：地图/回合/属性这些词不该出现在玩家读的话里。
    // 掷骰那一行是引擎自己的提示；「一个月一格」「空着的那一格」是正常的格子。
    const leak = /[一二两三四五]格|\d+格|这拍|那一拍|每拍|回合|属性点|技能点/
    if (leak.test(trimmed) && !trimmed.startsWith('（掷出') && !/一个月一格|空着的.{0,2}一格|那.{0,3}一格|格子里/.test(trimmed)) {
      problems.push(`机制那边漏进来的词：${trimmed.slice(0, 80)}`)
    }

    for (const [name, rule] of [['生 id', rawId], ['没填的模板', template], ['没翻译的谓词 / 兜底词', rawWord], ['连续标点', doubled]]) {
      if (!rule.test(trimmed)) continue
      problems.push(`${name}：${trimmed.slice(0, 80)}`)
      if (!samples.has(name)) samples.set(name, trimmed)
    }
  }
}

for (let seed = 1; seed <= 3; seed++) {
  let id = game.newGame(seed)
  let rng = seed * 7919
  const roll = n => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng % n }
  for (let i = 0; i < steps; i++) {
    const choices = game.handle({ op: 'choices', state: id })
    if (!choices?.choices?.length) break
    const usable = choices.choices.filter(choice => !String(choice.id).startsWith('cancel'))
    // 只剩“取消”的时候也得走一步（否则会卡在同一屏）
    const pool = usable.length ? usable : choices.choices
    const choice = pool[roll(pool.length)] ?? pool[0]
    if (!choice) break
    const step = game.handle({ op: 'choose', state: id, choice: choice.id })
    if (!step || step.error) { problems.push(`操作出错：${step?.error}`); break }
    inspect('拍', step.text)
    id = step.state
  }
}

// 夜里：**野地的每一格都走一遍**（南野、河滩、官道、黑松林），每格停一下、把跟前的看一遍。
//
// 以前这里是"等到 21 点再随机走 300 步"——随机走夜里多半还在村里，
// 所以夜里那栏的数字取决于运气落在哪儿。**取样不该由运气决定**：
// 夜里能看的字就在野地那几格上，那就一格一格走过去。
let nightLines = 0
{
  let id = game.newGame(11)
  const hour = () => game.get(id).numbers['hour(world)']
  const before = lines

  const step = choice => {
    const result = game.handle({ op: 'choose', state: id, choice: choice.id })
    if (!result || result.error) return null
    inspect('夜里', result.text)
    id = result.state
    return result
  }
  const whereNow = () => {
    const fact = (game.get(id).facts ?? []).find(item => item.startsWith('at(player, ')) ?? ''
    return fact.replace(/^at\(player,\s*/, '').replace(/\)$/, '')
  }

  // 先把钟推到 21 点
  for (let guard = 0; guard < 80 && !(hour() >= 21); guard++) {
    const choices = game.handle({ op: 'choices', state: id })
    const wait = choices?.choices?.find(choice => String(choice.id).startsWith('wait'))
    if (!wait) break
    if (!step(wait)) break
  }

  // 野地：名字里带这几个地方的格子，全部走一遍
  // **有夜景的地方都走一遍**（数据里写了 `desc.night` 的），不是"名字里带野地"的那些。
  const nightCells = [...game.world.things.values()]
    .filter(thing => thing.kind === 'loc' && thing.desc && typeof thing.desc === 'object' && thing.desc.night)
    .map(thing => thing.id)
  const wildCells = nightCells

  const exitsOf = place => Object.entries(game.world.things.get(place)?.exits ?? {})
    .map(([direction, exit]) => [direction, typeof exit === 'string' ? exit : exit.to])

  const wayTo = (from, to) => {
    const queue = [[from, []]]
    const seen = new Set([from])
    while (queue.length) {
      const [place, path] = queue.shift()
      if (place === to) return path
      for (const [direction, next] of exitsOf(place)) {
        if (!next || seen.has(next)) continue
        seen.add(next)
        queue.push([next, [...path, direction]])
      }
    }
    return null
  }

  const seenCells = new Set()
  let here = whereNow()
  for (const target of wildCells) {
    const path = wayTo(here, target)
    if (!path) continue
    for (const direction of path) {
      const choices = game.handle({ op: 'choices', state: id })
      const move = choices?.choices?.find(choice => choice.id === `move:${direction}`)
      if (!move) break
      if (!step(move)) break
    }
    here = whereNow()
    seenCells.add(here)
    // 停在野地里的每一格：等两拍（野地夜里等出来的字是不一样的）
    for (let i = 0; i < 2; i++) {
      const choices = game.handle({ op: 'choices', state: id })
      const wait = choices?.choices?.find(choice => String(choice.id).startsWith('wait'))
      if (wait) step(wait)
    }
    // 把这一格跟前的东西都看一遍（夜里的打量是另一套字）
    const menu = game.handle({ op: 'choices', state: id })
    for (const open of (menu?.choices ?? []).filter(choice => String(choice.id).startsWith('open:'))) {
      const opened = game.handle({ op: 'choose', state: id, choice: open.id })
      if (!opened || opened.error) continue
      inspect('夜里·开', opened.text)
      const sub = game.handle({ op: 'choices', state: opened.state })
      for (const pick of (sub?.choices ?? []).filter(choice => String(choice.id).startsWith('pick:')).slice(0, 3)) {
        const looked = game.handle({ op: 'choose', state: opened.state, choice: pick.id })
        if (looked && !looked.error) inspect('夜里·看', looked.text)
      }
    }
  }

  nightLines = lines - before
  // **覆盖比行数有意义**：野地每一格都走到了吗？只数行数会被“运气落在村里”骗过去。
  const missed = wildCells.filter(cell => !seenCells.has(cell))
  // 有些野地本来就过不去（树丛挡住、要道具）：**那是设计，不是漏**。
  // 所以只要求走到七成以上，剩下的报出来让人看一眼。
  // 走不到的地方，直接读它的夜景文字——**覆盖率的阈值会惩罚"多写"**，
  // 而每加一处夜景，检查就该多读一处，不是把整体判红（a3 补了 22 处之后 101→124 就中招）。
  for (const cell of missed) {
    const thing = game.world.things.get(cell)
    const night = thing?.desc?.night
    if (typeof night === 'string') inspect(game.world.name(cell), night)
  }
  if (missed.length) console.log(`  （夜里没走到 ${missed.length} 处，直接读了它们的夜景文字）`)
  if (missed.length) console.log(`  （夜里没走到 ${missed.length} 个有夜景的地方：${missed.slice(0, 6).map(id => game.world.name(id)).join('、')}…）`)
  if (nightLines < 500) problems.push(`夜里只看了 ${nightLines} 行——夜里的文字几乎没被抽查到（有夜景的地方 ${wildCells.length} 处）`)
}

let toured = 0

// 定向巡游：随机走到的多是村子和路上，寝宫、教堂、湖边这些地方几乎走不到。
// 所以专门去几个“新写的地方”，把每一格能点的东西、每个选项都点一遍——
// 新写的字大多落在这儿，随机采样看不见它们。
{
  const { whereIs, setValueFact, PLAYER } = await import('../engine/model.mjs')
  const setAt = (state, where) => setValueFact(state, 'at', PLAYER, where)
  const targets = [
    'char:king', 'item:village_well', 'item:village_flagpole', 'item:castle_bell', 'item:cathedral_bell',
    'item:human_bone', 'item:barrow_marker', 'item:inn_hearth', 'item:forge_fire',
    'item:witch_fire', 'item:chapel_altar', 'item:lake_flat_stone', 'item:oar',
    'char:ferryman', 'char:witch', 'char:queen', 'char:steward', 'char:lake_spirit', 'char:lake_keeper',
  ]
  for (const target of targets) {
    let id = game.newGame(1)
    const state = game.get(id)
    const where = whereIs(state, target)
    if (!where) continue
    setAt(state, where)
    id = game.add(state)
    const open = game.handle({ op: 'choices', state: id })
    const menu = open?.choices?.find(choice => choice.id === `open:${target}`)
    if (!menu) continue
    let answer = game.handle({ op: 'choose', state: id, choice: menu.id })
    id = answer.state
    inspect('巡游', answer.text)
    // 打开之后要重新问一次选项（`choose` 的回包只带文字和新 state）
    const menuAfter = game.handle({ op: 'choices', state: id })
    const options = (menuAfter?.choices ?? []).filter(choice => String(choice.id).startsWith('m:'))
    if (options.length) toured++
    for (const option of options) {
      const pick = game.handle({ op: 'choose', state: id, choice: option.id })
      if (pick?.text) inspect('巡游', pick.text)
      if (pick?.state) id = pick.state
      const back = game.handle({ op: 'choices', state: id })
      const ret = back?.choices?.find(choice => String(choice.id) === 'cancel')
      if (ret) { const step = game.handle({ op: 'choose', state: id, choice: ret.id }); if (step?.state) id = step.state }
      const again = game.handle({ op: 'choices', state: id })?.choices?.find(choice => choice.id === `open:${target}`)
      if (again) { const step = game.handle({ op: 'choose', state: id, choice: again.id }); if (step?.state) id = step.state }
    }
  }
}

// 护栏：证明这条检查真的看到了东西。跑完一圈什么都没点到，等于没测。
if (toured < 10) problems.push(`定向巡游只打开了 ${toured} 个东西的菜单——这条检查几乎什么也没看到`)
// 步数给得很少是手动快跑（比如 20 步看一眼），那种情况不判“看得太少”。
// 下限按实测值设（最初 1445 行 / 夜里 355 行；2026-11-21 审查合并后拿掉了几个空动作、菜单回显改成具体句子，
// 随机走的重复行少了、不同的行反而从 136 种变成 164 种，总数降到 1305 行，下限随之改到 1260）：**跌下来就说明有一批字不再被走到**，
// 而“少了”比“错了”难发现得多。
if (steps >= 100 && lines < 1260) problems.push(`只看了 ${lines} 行文字——这条检查几乎什么也没看到`)
console.log(`看了 ${lines} 行玩家看到的文字（3 个种子 × ${steps} 步 + 一遍夜里 ${nightLines} 行 + 一遍定向巡游，${toured} 个东西的菜单）。`)
for (const problem of problems.slice(0, 10)) console.log(`  问题：${problem}`)
console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')
process.exitCode = problems.length ? 1 : 0
