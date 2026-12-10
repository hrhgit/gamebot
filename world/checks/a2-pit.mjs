/*
 * a2 荒丘地洞：水洼照不出人、旧毯子和半截蜡烛、深处那块石板（读出来就是那笔旧约）。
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
  if (lineCount < 121) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥114）——' + (114 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (114 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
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
  const margin = selfLines.length - 121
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
const TO_PIT = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:barrow', 'go:loc:barrow_pit']

// 一：进洞，水洼照不出人
const water = play([...TO_PIT, 'open:loc:barrow_pit', 'look_water'])
if (water.error) fail('进洞这条路断了：' + water.error)
else if (!/没有映出你/.test(words(water.trail))) fail('水洼里照出人了')
else ok('水洼里映出墙和天光，唯独没有你')

// 二：旧毯子和半截蜡烛
const blanket = play([...TO_PIT, 'open:item:blanket', 'look_blanket'])
if (blanket.error) fail('毯子这条路断了：' + blanket.error)
else if (!/蜡烛/.test(words(blanket.trail))) fail('毯子底下没有那半截蜡烛')
else ok('墙缝里的旧毯子底下压着半截新烛芯的蜡烛（洞里还有别人住过）')

// 三：深处那块石板，读出来就是那笔旧约
const slab = play([...TO_PIT, 'go:loc:barrow_deep', 'open:item:slab', 'read_slab', 'read_again', 'touch_last_line'])
if (slab.error) fail('石板这条路断了：' + slab.error)
else {
  if (!changed(slab.trail, 'fact:slab_read')) fail('读过石板，没有 slab_read')
  else if (!changed(slab.trail, 'thing:covenant')) fail('读过石板，没有学到 covenant')
  else if (!/以一人之睡/.test(words(slab.trail))) fail('石板上没有那行约')
  else if (!/凿痕|划断/.test(words(slab.trail))) fail('最下面那行被凿断的字没有交代')
  else ok('石板：以一人之睡，易一国十年之雨；最下面那行被人凿断了')
}
// 四：前厅的「侧身挤进那条缝」是真的挤进去
const squeeze = play([...TO_PIT, 'open:loc:barrow_pit', 'keep_going'])
if (squeeze.error) fail('挤进缝这条路断了：' + squeeze.error)
else {
  const after = respond({ op: 'choices', state: squeeze.answer.state })
  const where = after.position?.places?.player ?? after.audit?.view?.places?.player
  if (where !== 'loc:barrow_deep') fail('点了「挤进缝」，人还在前厅')
  else ok('「侧身挤进那条缝」把人真的带进深处')
}
// 毯子：摊开以后才有那道折痕（该在）
const spread = play([...TO_PIT, 'open:item:blanket', 'spread_the_blanket'])
if (spread.error) fail('摊开毯子这条路断了：' + spread.error)
else {
  if (!changed(spread.trail, 'fact:blanket_spread')) fail('摊开毯子，blanket_spread 没写上')
  else if (!/三回的针脚都不一样/.test(words(spread.trail))) fail('摊开了，正文里没有那三圈不一样的针脚')
  else ok('毯子摊开：三圈针脚各不相同（机器缝／手缝得齐／歪且线粗），折痕在同一条线上')
}
if (__n.bad === 0 && process.exitCode !== 1) console.log('a2 地洞检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 地洞检查【未通过】：' + (__n.bad || 1) + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + (__n.bad || 1) + '）——出口码 ' + (process.exitCode ?? 1) + '，别把这一屏读成通过')