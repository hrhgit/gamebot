/*
 * a2 老柯：酒到第三杯他才说。买酒、坐着等添酒、三杯以后那句白东西。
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
  if (lineCount < 189) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥182）——' + (182 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (182 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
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
  const margin = selfLines.length - 189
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
function playFrom(startId, route) {
  const start = JSON.parse(readFileSync('records/starts/' + startId + '.json', 'utf8'))
  let answer = respond({ op: 'new', seed: start.seed ?? 1 })
  const trail = []
  for (const act of start.actions ?? []) {
    const next = respond({ op: 'choose', state: answer.state, choice: act.choice, ...(act.outcome && { outcome: act.outcome }) })
    if (next.error) return { trail, error: '起点 ' + startId + ' 第 ' + (trail.length + 1) + ' 步：' + next.error }
    trail.push(next)
    answer = next
  }
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    const found = screen.choices?.find(row => row.id === choice)
    if (!found) return { trail, error: '到不了「' + choice + '」，当时有：' + (screen.choices ?? []).map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail }
}
const changed = (trail, key) => trail.some(step => (step.changes ?? []).some(line => line.startsWith(key)))
const words = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? ''), ...(a.voices ?? []).map(v => v.text ?? '')]).join(' ')
const AT_INN = ['go:loc:liudu_inn', 'open:char:laoke']

// 一：一杯都没喝的时候，问不出那一仗
const sober = play([...AT_INN])
if (sober.error) fail('到不了老柯：' + sober.error)
else {
  const ids = respond({ op: 'choices', state: sober.answer.state }).choices.map(r => r.id)
  if (ids.includes('ask_war')) fail('一口酒没喝，他就在讲那一仗')
  else ok('没喝酒的时候，他只坐着，不讲那一仗')
}

// 二：买酒，第一杯以后讲荒丘；第二杯以后讲那一夜
const drunk = play([...AT_INN, 'buy_drink', 'ask_war', 'buy_drink', 'ask_same'])
if (drunk.error) fail('买酒这条路断了：' + drunk.error)
else {
  if (!changed(drunk.trail, 'number:coins(player)')) fail('买酒没有花钱')
  else if (!changed(drunk.trail, 'number:cups(char:laoke)')) fail('买了酒，杯子却没有加')
  else if (!/荒丘/.test(words(drunk.trail))) fail('第一杯以后没有说荒丘')
  else if (!/水边|第二天下雨/.test(words(drunk.trail))) fail('第二杯以后没有说那一夜')
  else ok('两杯酒：荒丘那一仗，和打完以后跟着他去水边的那一夜')
}

// 三：第三杯（有人给他添的）以后，才说那个白的
const waitRoute = [...AT_INN, 'buy_drink', 'ask_war', 'buy_drink', 'ask_same']
for (let i = 0; i < 8; i++) waitRoute.push('sit_with_him')
const white = play([...waitRoute, 'ask_white'])
if (white.error) fail('等到三杯这条路断了：' + white.error)
else {
  if (!changed(white.trail, 'thing:white_thing_followed')) fail('三杯以后那个白东西没有落下')
  else if (!/脚不沾地/.test(words(white.trail))) fail('他说的白东西不对')
  else if (!/二十一年/.test(words(white.trail))) fail('举杯那一下没有说二十一年')
  else ok('坐到有人给他添酒，第三杯以后才说那个白的')
}

// 四：没花钱，等添酒也能到第三杯（不必非掏钱）
const free = [...AT_INN]
for (let i = 0; i < 12; i++) free.push('sit_with_him')
const refill = play(free)
if (refill.error) fail('干坐着这条路断了：' + refill.error)
else if (!changed(refill.trail, 'number:cups(char:laoke)')) fail('坐着等到十二拍，没有人给他添酒')
else ok('不花钱，坐着等也会有人给他添酒——酒不是买来的那一样')
// 五：听过洛可那首歌的人回来，老柯会认出那首歌
const songRoute = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'open:char:loko', 'pay_song', 'back', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success',
  ...AT_INN, 'buy_drink']
for (let i = 0; i < 8; i++) songRoute.push('sit_with_him')
const song = play(songRoute)
if (song.error) fail('听过歌再回来这条路断了：' + song.error)
else if (!/碗都端不稳|王跪湖边/.test(words(song.trail))) fail('听过那首歌，老柯却没有认出来')
else ok('听过洛可那首歌再回来，老柯会说他头一回听见时碗都端不稳')
// 六：告诉他荒丘上还有人站岗——他自己去一趟
const barrowRoute = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:barrow', 'open:char:ghost', 'count', 'count', 'count', 'count', 'count', 'back',
  'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success',
  'go:loc:liudu_inn', 'open:char:laoke', 'tell_sentry',
  'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success', 'go:loc:road_north', 'go:loc:barrow',
  'go:loc:road_north', 'go:loc:barrow']
const sentry = play(barrowRoute)
if (sentry.error) fail('带老柯去荒丘这条路断了：' + sentry.error)
else {
  if (!/换岗的来了/.test(words(sentry.trail))) fail('老柯没有站到那个影子前面说「换岗的来了」')
  else if (!changed(sentry.trail, 'fact:laoke_came_back')) fail('老柯没有自己回去（laoke_came_back 没写上）')
  else ok('告诉他荒丘上还有人站岗：他自己走一趟，站到影子前面说「换岗的来了」，再回去喝酒')
}
// 七：告诉他以后玩家留在柳渡——他自己去荒丘，等到天黑再自己回来
const stayRoute = [...barrowRoute.slice(0, 20), 'open:loc:liudu_inn']
for (let i = 0; i < 30; i++) stayRoute.push('sit')
const waited = play(stayRoute)
if (waited.error) fail('留在柳渡这条路断了：' + waited.error)
else {
  if (!changed(waited.trail, 'fact:laoke_at_barrow')) fail('玩家没跟去，老柯就没去荒丘')
  else if (!changed(waited.trail, 'fact:laoke_gave_up')) fail('玩家没去，老柯就一直站在坡上没回来')
  else ok('玩家留在柳渡：老柯自己去了荒丘，站到天快黑，再自己一瘸一拐回来')
}
// 八：见面那拍立刻走开，老柯也得自己回去（不能停在坡上）
const fleeRoute = [...barrowRoute.slice(0, 25), 'go:loc:road_north']
for (let i = 0; i < 16; i++) fleeRoute.push('go:loc:caravan_camp', 'go:loc:road_north')
const fled = play(fleeRoute)
if (fled.error) fail('见完面立刻走开这条路断了：' + fled.error)
else if (!changed(fled.trail, 'fact:laoke_came_back') && !changed(fled.trail, 'fact:laoke_gave_up')) fail('见完面立刻走开，老柯就停在荒丘不回来了')
else ok('见面那拍立刻走开：他自己从荒丘走回来（不会停在坡上）')
// 九：雨停以后，他先听见的是雨声没了
const dry = playFrom('flat-return', ['go:loc:lake_north', 'way_lake_west', 'open:loc:east_landing', 'wade_back',
  'go:loc:liudu_gate', 'go:loc:liudu_inn', 'open:char:laoke', 'sit_with_him'])
if (dry.error) fail('雨停以后回客栈这条路断了：' + dry.error)
else if (!/那年的雨也是这么停的/.test(words(dry.trail))) fail('雨停以后老柯没有那句')
else ok('雨停以后回客栈：他先把雨声停下来这件事说出来——「那年的雨也是这么停的。停了以后，什么都还是那样」')
if (__n.bad === 0 && process.exitCode !== 1) console.log('a2 老柯检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 老柯检查【未通过】：' + (__n.bad || 1) + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + (__n.bad || 1) + '）——出口码 ' + (process.exitCode ?? 1) + '，别把这一屏读成通过')