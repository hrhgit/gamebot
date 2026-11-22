// 一次走一步的试玩驱动。每次运行都从头重放日志里的选择，然后做新选择，打印结果和当前场景。
//   node turn.mjs <日志文件>                 开局，或只看当前场景
//   node turn.mjs <日志文件> 3               选第 3 项
//   node turn.mjs <日志文件> 3 1 2           连着选几项
//   node turn.mjs <日志文件> --replay        把整条路从头到尾的文字都打出来
//   加 --world fix 表示在修改过的那份上走（默认 play，冻结的那份）；在 fix 上走不会改日志文件
import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { attrs, open, readLog, replay } from './lib.mjs'

const args = process.argv.slice(2)
const take = flag => { const at = args.indexOf(flag); if (at < 0) return null; return args.splice(at, 2)[1] }
const has = flag => { const at = args.indexOf(flag); if (at < 0) return false; args.splice(at, 1); return true }
const worldName = take('--world') ?? 'play'
const seed = Number(take('--seed')) || 1
const whole = has('--replay')
const logPath = args.shift()
if (!logPath) { console.log('用法：node turn.mjs <日志文件> [编号...] [--replay] [--world play|fix]'); process.exit(1) }

const { game, model, drawMap } = await open(worldName)
const { whereIs, thingsAt, heldBy, exitList, descOf, PLAYER } = model
const log = readLog(logPath, seed)
const done = replay(game, log)
if (done.broken !== null) {
  console.log(`这条路在第 ${done.broken + 1} 次选择处走不下去了（选的是第 ${log.picks[done.broken]} 项）${done.error ? '：' + done.error : ''}。`)
  process.exit(2)
}
let stateId = done.stateId
const choicesNow = () => game.handle({ op: 'choices', state: stateId })
// 严格模式（log.json 里 strict 为 true）：每次只能选一项，而且要带上屏幕最后一行给出的“这一屏的编号”，
// 证明是看过这一屏才选的。没看就连着选，编号对不上，会被拒绝。
const screenCode = () => createHash('sha1').update(`${log.picks.length}|${choicesNow().choices.map(choice => choice.id).join(',')}`).digest('hex').slice(0, 4)
if (log.strict && args.length > 0) {
  if (args.length !== 2) { console.log('这一局每次只能选一项，写法是：node ../../kit/turn.mjs log.json <编号> <这一屏的编号>。先不带参数运行一次看看当前这一屏。'); process.exit(1) }
  if (args[1] !== screenCode()) { console.log(`这一屏的编号不对（你给的是 ${args[1]}）。先不带参数运行一次，看清当前这一屏再选。`); process.exit(1) }
  args.pop()
}

const out = []
if (whole) out.push(...done.texts, '')
else if (log.picks.length === 0 && args.length === 0) out.push(done.texts[0], '')
for (const raw of args) {
  const pick = Number(raw)
  const answer = choicesNow()
  if (!Number.isInteger(pick) || pick < 1 || pick > answer.choices.length) { out.push(`没有第 ${raw} 项。`); break }
  out.push(`> 你选了：${answer.choices[pick - 1].label}`)
  const result = game.handle({ op: 'choose', state: stateId, choice: answer.choices[pick - 1].id })
  if (result.error) { out.push(`出错：${result.error}`); break }
  stateId = result.state
  log.picks.push(pick)
  if (result.text) out.push(result.text)
  out.push('')
}
if (worldName === 'play') writeFileSync(logPath, JSON.stringify(log))

const state = game.get(stateId)
const here = whereIs(state, PLAYER)
const place = game.world.things.get(here)
out.push(`—— ${place?.name ?? here} · 第 ${state.step} 拍 · 已选 ${log.picks.length} 次 ——`, descOf(state, place))
const characters = thingsAt(state, here).filter(id => id !== PLAYER && game.world.isCharacter(id))
const people = characters.filter(id => game.world.isPerson(id))
const others = characters.filter(id => !game.world.isPerson(id))
const objects = thingsAt(state, here).filter(id => id !== PLAYER && !game.world.isCharacter(id) && !game.world.things.get(id)?.fixed)
if (people.length) out.push(`人：${people.map(id => game.world.name(id)).join('、')}`)
if (others.length) out.push(`${people.length ? '还有' : '这儿有'}：${others.map(id => game.world.name(id)).join('、')}`)
if (objects.length) out.push(`东西：${objects.map(id => game.world.name(id)).join('、')}`)
const held = heldBy(state, PLAYER)
if (held.length) out.push(`你手上：${held.map(id => game.heldLabel(state, id)).join('、')}`)
const exits = exitList(place).map(exit => `${game.render.directionText(exit.direction)}：${game.world.name(exit.to)}`)
if (exits.length) out.push(`路：${exits.join('　')}`)
out.push(`生命 ${state.numbers['health(player)'] ?? 10} · ${game.timeWord(state)}`)
out.push(`（审查用，玩家看不到这一行）阶段 ${state.stage} · ${attrs(state)}${state.ending ? ' · 已到结局 ' + JSON.stringify(state.ending) : ''}`)
const map = drawMap(state, game.world)
if (map.length) out.push('', ...map.map(row => `  ${row}`))
const answer = choicesNow()
if (answer.mode === 'talk') out.push(`【现在填：${answer.slot.name}】`)
if (answer.mode === 'menu') out.push('【菜单】')
answer.choices.forEach((choice, index) => out.push(`  ${String(index + 1).padStart(2)}. ${choice.label}`))
if (log.strict) out.push(`这一屏的编号：${screenCode()}（选的时候写：node ../../kit/turn.mjs log.json <选项> ${screenCode()}）`)
console.log(out.join('\n'))
