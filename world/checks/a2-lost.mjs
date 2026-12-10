/*
 * a2 沼泽里走丢的人：三天打转，拉不拉得出来；巴托从来不数搭车的人。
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
// 自锚①：写在文件开头——截断砍的是尾部，写在末尾的锚会一起被砍掉。
// 阈值 = 当前行数 − 最小可整块删掉的单元 + 1；具体数字只在失败时打出来（不在注释里复述）。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lineCount = own.split('\n').length
  if (lineCount < 136) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥129）——' + (129 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (129 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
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
  const margin = selfLines.length - 136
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
    if (screen.error) return { trail, error: 'choices：' + screen.error }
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
const words = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? ''), ...(a.voices ?? []).map(v => v.text ?? '')]).join(' ')
const TO_TREE = ['go:loc:marsh_edge', 'go:loc:marsh_tree']

// 一：问他怎么进来的
const talk = play([...TO_TREE, 'open:char:lost', 'look_lost', 'ask_caravan', 'ask_shoe'])
if (talk.error) fail('枯树这条路断了：' + talk.error)
else {
  if (!/三天/.test(words(talk.trail))) fail('他没有说三天')
  else if (!/不是我孩子/.test(words(talk.trail))) fail('那只孩子的鞋他没有交代')
  else ok('枯树底下：跟着车队走的，夜里解手回来火就没了，三天打转')
}

// 二：拉住他，走出来
const out = play([...TO_TREE, 'open:char:lost', 'look_lost', 'ask_caravan', 'lead_out@success', 'back', 'go:loc:witch_hut', 'go:loc:marsh_edge'])
if (out.error) fail('拉他出来这条路断了：' + out.error)
else {
  if (!changed(out.trail, 'fact:lost_saved')) fail('拉出来了，lost_saved 没写上')
  else if (!changed(out.trail, 'place:player')) fail('玩家没有被带到沼泽边缘')
  else if (!/火光/.test(words(out.trail))) fail('他站住说「那边有火光」那下没了')
  else ok('拉住他的袖子：他说看见火光，你没停，泥慢慢变硬，走出来了')
  const again = respond({ op: 'choices', state: out.answer.state })
  if ((again.choices ?? []).some(row => row.id === 'go:char:lost' || row.id === 'open:char:lost')) fail('他道别以后还留在沼泽边缘')
}

// 三：拉不动
const stuck = play([...TO_TREE, 'open:char:lost', 'look_lost', 'ask_caravan', 'lead_out@partial'])
if (stuck.error) fail('拉不动这一档断了：' + stuck.error)
else if (!changed(stuck.trail, 'fact:lost_closer')) fail('只拉近一段却没有记下 lost_closer')
else ok('只拉近了十几步：他抽手退回去，「我信不过这条路」，而且不再让你拉第二次')
  const again = respond({ op: 'choices', state: stuck.answer.state })
  if ((again.choices ?? []).some(row => row.id === 'lead_out')) fail('拉不动以后还能再拉一次（这条只给一次机会）')

// 四：巴托不数搭车的人
const barto = play(['go:loc:liudu_inn', 'open:char:laoke', 'back', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto'])
if (barto.error) fail('回车队这条路断了：' + barto.error)
else {
  const talkToBarto = play(['go:loc:marsh_edge', 'go:loc:marsh_tree', 'open:char:lost', 'look_lost', 'back',
    'go:loc:marsh_edge', 'go:loc:liudu_gate', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
    'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'back', 'open:char:barto'])
  if (talkToBarto.error) fail('见过他再回车队这条路断了：' + talkToBarto.error)
  else if (!/我没数人/.test(words(talkToBarto.trail))) fail('巴托没有说「我没数人」')
  else ok('见过泥里那个人再回车队，巴托：「我没数人。搭车的一个都没数。」')
}
// 该在：见过泥里那个人以后，lead_out「拉他出来」必须在
const shouldLead = play(['go:loc:marsh_edge', 'go:loc:marsh_tree', 'open:char:lost', 'look_lost', 'ask_caravan'])
if (shouldLead.error) fail('走到枯树这条路断了：' + shouldLead.error)
else {
  const ids = respond({ op: 'choices', state: shouldLead.answer.state }).choices.map(r => r.id)
  if (!ids.includes('lead_out')) fail('跟他问过话、还没拉过，却没有 lead_out（该在的不在）')
  else ok('看过他、问过话 → lead_out「拉他出来」在（该在的断言）')
}
// 还不该在：还没走到枯树、没见着他时，他的菜单根本不该出现
const beforeMet = play(['go:loc:marsh_edge'])
if (beforeMet.error) fail('到沼泽边缘这条路断了：' + beforeMet.error)
else {
  const ids = respond({ op: 'choices', state: beforeMet.answer.state }).choices.map(r => r.id)
  if (ids.includes('open:char:lost')) fail('还没走到枯树，泥里那个人就先挂在边缘这一屏（还不该在的出现了）')
  else ok('还在沼泽边缘 → 枯树下那个人不在这一屏（还不该在的断言）')
}
if (__n.bad === 0 && process.exitCode !== 1) console.log('a2 走丢的人检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 走丢的人检查【未通过】：' + (__n.bad || 1) + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + (__n.bad || 1) + '）——出口码 ' + (process.exitCode ?? 1) + '，别把这一屏读成通过')