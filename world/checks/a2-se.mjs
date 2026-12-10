/*
 * a2 老塞：问水能提前知道浅滩可走；帮拉网会听见那枚扔回去的戒指。
 */
import { createApi } from '../api.mjs'

// a9 ①/a17：早退用 throw（进程自然退出、stdout 必 flush），但别让栈吵到读的人——
// 只吞我自己抛的哨兵，其他异常照常抛（那才是真 bug）。
let __summaryPrinted = false
const __a2stop = tag => Object.assign(new Error(tag), { __a2stop: true })
process.on('uncaughtException', e => {
  // a9 第十种：崩在文件中间时，兜底必须还打得出来。
  // 原来这里是 `throw e`（把非哨兵异常重新抛出），而重新抛出会绕过 exit 事件——
  // 结果是屏幕上只有 node 的栈，没有一句「本检查未通过」。
  const stop = e && e.__a2stop
  if (!stop) console.error('✗ 意外异常（不是断言失败，是程序自己的错）：' + (e && e.stack ? String(e.stack).split('\n').slice(0, 3).join(' / ') : e))
  if (!__summaryPrinted) { __summaryPrinted = true; console.error('✗ 本检查未通过（' + (stop ? '早退' : '中途崩了') + '）——上面的 ✗ / 异常是真的，别把这一屏读成通过') }
  process.exit(process.exitCode ?? 1)
})

// a3 那条：崩栈（未捕获异常）也走不到末行——exit 事件是唯一「不管怎么退出都会跑」的地方
process.on('exit', code => {
  // 用 stderr：a21 实测 process.exit 会丢掉 stdout 缓冲里还没 flush 的那句
  if (code !== 0 && !__summaryPrinted) console.error('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / 异常是真的，别把这一屏读成通过')
})
import { readFileSync } from 'node:fs'
import { readStart } from './lib/starts.mjs'
// 自锚①：写在文件开头——截断砍的是尾部，写在末尾的锚会一起被砍掉。
// 阈值 = 当前行数 − 最小可整块删掉的单元 + 1；具体数字只在失败时打出来（不在注释里复述）。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lineCount = own.split('\n').length
  if (lineCount < 157) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥150）——' + (150 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (150 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
__summaryPrinted = true; console.log('✗ 本检查未通过：自锚失效——出口码 1，别把这一屏读成通过')
process.exitCode = 1
throw __a2stop('a2-stop')
  }

// 锚自己也看着自己：余量必须小于「最小可整块删掉的单元」（两条路线之间最近的距离）。
{
  const selfLines = readFileSync(new URL(import.meta.url), 'utf8').split('\n')
  const starts = selfLines.map((l, i) => (/^const \w+ = (play|playFrom)\(/.test(l) ? i : -1)).filter(i => i >= 0)
  const gaps = []
  for (let i = 1; i < starts.length; i++) { const g = starts[i] - starts[i - 1]; if (g >= 3) gaps.push(g) }
  const minGap = gaps.length ? Math.min(...gaps) : 5
  const margin = selfLines.length - 157
  if (margin < minGap && process.env.A2_ANCHOR) console.log('自锚：' + selfLines.length + ' 行；下限 ' + (selfLines.length - margin) + '；余量 ' + margin + ' < 最小可删块 ' + minGap)
  if (margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' 行 ≥ 最小可删块 ' + minGap + ' 行——请把下限提到 ' + (selfLines.length - minGap + 1) + ' 行')
__summaryPrinted = true; console.log('✗ 本检查未通过：自锚失效——出口码 1，别把这一屏读成通过')
process.exitCode = 1
throw __a2stop('a2-stop')
  }
}

}

const { respond } = createApi()
const fail = m => { __n.bad += 1; console.error('✗ ' + m); process.exitCode = 1 }
const __n = { ok: 0, bad: 0 }
const ok = m => { __n.ok += 1; console.log('✓ ' + m) }
function play(route) {
  const firstOpen = respond({ op: 'new', seed: 1 })
  if (firstOpen.error) { console.error('✗ 开局就载入失败：' + firstOpen.error); (() => { __summaryPrinted = true; console.log('✗ 本检查未通过：世界载入失败——出口码 1') })(); process.exitCode = 1; throw __a2stop('a2-stop') }
  let answer = respond({ op: 'new', seed: 1 })
  const trail = []
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    const found = screen.choices.find(row => row.id === choice)
    if (!found) return { trail, error: '到不了「' + choice + '」，当时有：' + screen.choices.map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail }
}
const changed = (trail, key) => trail.some(step => (step.changes ?? []).some(line => line.startsWith(key)))
function playFrom(startId, route) {
  const start = readStart(process.cwd(), startId)
  let answer = respond({ op: 'new', seed: start.seed })
  const trail = []
  for (const act of start.actions) {
    const next = respond({ op: 'choose', state: answer.state, choice: act.choice, ...(act.outcome && { outcome: act.outcome }) })
    if (next.error) return { trail, error: '起点 ' + startId + '：' + next.error }
    trail.push(next); answer = next
  }
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    if (!screen.choices?.some(row => row.id === choice)) return { trail, error: '到不了「' + choice + '」，当时有：' + (screen.choices ?? []).map(r => r.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next); answer = next
  }
  return { answer, trail }
}
const words = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? ''), ...(a.voices ?? []).map(v => v.text ?? '')]).join(' ')

const ford = play(['go:loc:liudu_shallow', 'open:char:se', 'ask_ford'])
if (ford.error) fail('问水这条路断了：' + ford.error)
else {
  if (!changed(ford.trail, 'fact:ford_known')) fail('问了他水有多深，却没有学到浅滩能走')
  const back = respond({ op: 'choose', state: ford.answer.state, choice: 'back' })
  const opened = respond({ op: 'choose', state: back.state, choice: 'open:loc:liudu_shallow' })
  const screen = respond({ op: 'choices', state: opened.state })
  if (!screen.choices.some(row => row.id === 'wade')) fail('知道水浅了，涉水那一项还是不出现')
  else ok('问一问渔夫，就能知道浅滩只到腰，不用自己下去试')
}

const net = play(['go:loc:liudu_shallow', 'open:char:se', 'help_net@success'])
if (net.error) fail('拉网这条路断了：' + net.error)
else if (!/戒指/.test(words(net.trail))) fail('帮他把网拉上来，没有听见那枚戒指')
else ok('帮他把网拉上来，他说出捞到过一枚素银戒指又扔回去')

const torn = play(['go:loc:liudu_shallow', 'open:char:se', 'help_net@failure'])
if (torn.error) fail('拉网失败这一档断了：' + torn.error)
else {
  if (changed(torn.trail, 'fact:se_net_done')) fail('网沉回去了，却当成帮成了')
  else if (!changed(torn.trail, 'number:health(player)')) fail('拉网失败没有代价')
  else ok('拉网失败：网沉回去，掉了一点血，还能再来或者走人')
}
// 四：认铜舀子——河沙不是沼泽泥，它下过河
const ladle = play(['go:loc:marsh_edge', 'go:loc:wreck', 'open:item:wreck_hold', 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'back',
  'go:loc:marsh_edge', 'go:loc:liudu_gate', 'go:loc:liudu_shallow', 'open:char:se', 'ask_ladle'])
if (ladle.error) fail('给他看铜舀子这条路断了：' + ladle.error)
else if (!/河沙/.test(words(ladle.trail))) fail('老塞没有说斗底那层是河沙')
else ok('老塞看铜舀子：铜的、这河上没几条船用得起、斗底是河沙不是沼泽泥——它下过河')
// 五：鱼梁被拆以后，河滩上有人提这件事
const weir = playFrom('weir-down', ['go:loc:liudu_shallow', 'open:char:se', 'se_on_weir_down'])
if (weir.error) fail('鱼梁被拆那件事传不到老塞这儿：' + weir.error)
else {
  if (!/浅不浅是水的事/.test(words(weir.trail))) fail('老塞没有那句话')
  else if (!/三十年鱼/.test(words(weir.trail))) fail('他没有说这是经验，不是水情')
  else ok('鱼梁拆了：老塞先问是谁拆的，听完不接话，把网往肩上一搭，说「浅不浅是水的事，停不停是人的事」——他凭三十年打鱼，不算水位')
}
// 六（该在）：站在浅滩、老塞在该出现，且他的菜单能打开
const presence = play(['go:loc:liudu_shallow'])
if (presence.error) fail('到浅滩这条路断了：' + presence.error)
else {
  const ids = respond({ op: 'choices', state: presence.answer.state }).choices.map(r => r.id)
  if (!ids.includes('open:char:se')) fail('站在浅滩，老塞却不在了（该在的断言）')
  else {
    const menu = respond({ op: 'choose', state: presence.answer.state, choice: 'open:char:se' })
    if (menu.error) fail('老塞的菜单打不开：' + menu.error)
    else ok('站在浅滩 → 老塞在，菜单打得开（该在的断言）')
  }
}
// 七（还不该在）：还没拆鱼梁时，老塞不该知道那件事
const beforeWeir = play(['go:loc:liudu_shallow', 'open:char:se'])
if (beforeWeir.error) fail('到浅滩这条路断了：' + beforeWeir.error)
else {
  const ids = respond({ op: 'choices', state: beforeWeir.answer.state }).choices.map(r => r.id)
  if (ids.includes('se_on_weir_down')) fail('鱼梁还没拆，老塞就先知道了（还不该在的出现了）')
  else ok('鱼梁还立着 → 老塞不会提它（还不该在的断言）')
}
if (__n.bad === 0 && process.exitCode !== 1) console.log('a2 老塞检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 老塞检查【未通过】：' + (__n.bad || 1) + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + (__n.bad || 1) + '）——出口码 ' + (process.exitCode ?? 1) + '，别把这一屏读成通过')