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
const steps = Number(process.argv[2] ?? 300)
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

// 夜里再看一遍：白天和夜里是两套文字（43 格夜景、10 个人的夜间招呼）。
// 随机走只走白天，所以这里先把钟推到 21 点，再走一遍——夜里的话没人随机采样过。
let nightLines = 0
{
  let id = game.newGame(11)
  let rng = 7919 * 11
  const roll = n => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng % n }
  const hour = () => game.get(id).numbers['hour(world)']
  const before = lines
  for (let guard = 0; guard < 80 && !(hour() >= 21); guard++) {
    const choices = game.handle({ op: 'choices', state: id })
    const wait = choices?.choices?.find(choice => String(choice.id).startsWith('wait'))
    if (!wait) break
    const step = game.handle({ op: 'choose', state: id, choice: wait.id })
    if (!step || step.error) break
    inspect('等', step.text)
    id = step.state
  }
  for (let i = 0; i < steps; i++) {
    const choices = game.handle({ op: 'choices', state: id })
    if (!choices?.choices?.length) break
    const usable = choices.choices.filter(choice => !String(choice.id).startsWith('cancel'))
    const pool = usable.length ? usable : choices.choices
    const choice = pool[roll(pool.length)] ?? pool[0]
    if (!choice) break
    const step = game.handle({ op: 'choose', state: id, choice: choice.id })
    if (!step || step.error) break
    inspect('夜里', step.text)
    id = step.state
  }
  nightLines = lines - before
  // 夜里那一段也得真的看到东西，不然“夜里没人查”
  if (steps >= 100 && nightLines < 300) problems.push(`夜里只看了 ${nightLines} 行——夜里的文字几乎没被抽查到`)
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
