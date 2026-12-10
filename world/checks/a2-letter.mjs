/*
 * a2 半张烧焦的信：给玛尔塔、留着、烧掉，三条收场各走一遍。
 * 给出去，巴托的车尾票作废，她柜台上只剩一只碗；烧掉，巴托欠你一个人情，票还在。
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
  if (lineCount < 228) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥221）——' + (221 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (221 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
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
  const margin = selfLines.length - 228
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
const READ = ['go:loc:liudu_chapel', 'open:item:letter_half', 'read', 'back']

// 一：把半张信给她
const give = play([...READ, 'go:loc:liudu_inn', 'open:loc:liudu_inn', 'give_half'])
if (give.error) fail('把信给她这条路断了：' + give.error)
else {
  if (!changed(give.trail, 'fact:letter_given')) fail('把信交给她，没有留下 letter_given')
  else if (!/过了桥/.test(words(give.trail))) fail('她读了信，却没有说出「过了桥」')
  else if (!/一只碗/.test(words(give.trail))) fail('信给她以后，柜台上的碗没有变化')
  else ok('把半张信给她 → 她说「过了桥」→ 柜台上只剩一只碗')
}

// 二：留着不给
const keep = play([...READ, 'go:loc:liudu_inn', 'open:loc:liudu_inn', 'keep_it', 'back'])
if (keep.error) fail('留着这条路断了：' + keep.error)
else {
  if (!changed(keep.trail, 'fact:letter_kept')) fail('把信收起来，没有留下 letter_kept')
  else if (changed(keep.trail, 'fact:letter_given')) fail('收起来了却被当成给出去了')
  else ok('把信收进怀里 → letter_kept，她还在多摆一只碗')
}

// 三：从巴托那儿要出剩下半张，当面烧掉
const burnRoute = [...READ, 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_letter', 'deal_letter@success', 'burn_letter', 'back']
for (let i = 0; i < 5; i++) burnRoute.push('go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'back')
const burn = play(burnRoute)
if (burn.error) fail('烧信这条路断了：' + burn.error)
else {
  if (!changed(burn.trail, 'fact:letter_burned')) fail('烧掉了，没有留下 letter_burned')
  else if (!changed(burn.trail, 'fact:barto_owes_you')) fail('烧掉了，巴托没有欠你人情')
  else if (!/从来就没写过/.test(words(burn.trail))) fail('烧掉以后巴托没有那句')
  else if (!/车尾给你留着/.test(words(burn.trail))) fail('烧掉以后车尾的票没有回来')
  else if (!/白的|脚不沾地/.test(words(burn.trail))) fail('烧掉以后，他没有说出桥那夜看见了什么（来硬的好处只剩一张票）')
  else ok('要出剩下半张、当面烧掉 → 巴托欠你人情，车尾的票还在')
}

// 四：两半都对上再给她
const both = play([...READ, 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_letter', 'deal_letter@success', 'back',
  'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success',
  'go:loc:liudu_inn', 'open:loc:liudu_inn', 'give_both'])
if (both.error) fail('两半一起给她这条路断了：' + both.error)
else {
  if (!changed(both.trail, 'fact:letter_complete')) fail('两半都对上了，没有留下 letter_complete')
  else if (!/巴托烧的/.test(words(both.trail))) fail('两半对上以后她没有说那句')
  else ok('把两半拼给她 → 她说「巴托烧的」，信的问题收在她那里')
}
// 五：三条收场互斥——烧了以后不能再给，给了以后不能再要/烧，留了以后不能再给
const afterBurn = play([...READ, 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_letter', 'deal_letter@success', 'burn_letter', 'back',
  'open:char:barto'])
if (afterBurn.error) fail('烧掉以后回巴托那儿断了：' + afterBurn.error)
else {
  const ids = respond({ op: 'choices', state: afterBurn.answer.state }).choices.map(r => r.id)
  if (ids.includes('deal_letter') || ids.includes('ask_letter')) fail('烧掉了，巴托还肯再谈那张纸')
  else ok('烧掉以后，巴托不再谈那封信')
}
const reopened = play([...READ, 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_letter', 'deal_letter@success', 'burn_letter', 'back',
  'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success', 'go:loc:liudu_inn', 'open:loc:liudu_inn'])
if (reopened.error) fail('烧掉以后回客栈断了：' + reopened.error)
else {
  const ids = respond({ op: 'choices', state: reopened.answer.state }).choices.map(r => r.id)
  if (ids.includes('give_half') || ids.includes('give_both')) fail('信都烧了，客栈还能把它给玛尔塔')
  else ok('烧掉以后，客栈不再有给信的入口（收场不会被后一个选项改写）')
}
// 六（该在）：读过信、还没给出去时，give_half 必须在
const shouldGive = play([...READ, 'go:loc:liudu_inn', 'open:loc:liudu_inn'])
if (shouldGive.error) fail('读过信去客栈这条路断了：' + shouldGive.error)
else {
  const ids = respond({ op: 'choices', state: shouldGive.answer.state }).choices.map(r => r.id)
  if (!ids.includes('give_half')) fail('读了信、还没给出去，客栈却没有 give_half（该在的不在 = 与「不该在」同等严重）')
  else ok('读过信、还没给出去 → give_half「把半张信给她」在（该在的断言）')
}
const keptThen = play([...READ, 'go:loc:liudu_inn', 'open:loc:liudu_inn', 'keep_it'])
if (keptThen.error) fail('留着以后断了：' + keptThen.error)
else {
  const ids = respond({ op: 'choices', state: keptThen.answer.state }).choices.map(r => r.id)
  if (ids.includes('give_half') || ids.includes('give_both')) fail('收进怀里了，同一屏还能再给她')
  else ok('把信收起来以后，给信那一屏关上了')
}
// 八：收场之后不能再被别的选项撤掉——给信以后车尾收不回，留了以后不能再烧
const seat = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'ask_ride', 'back',
  'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success',
  'go:loc:liudu_chapel', 'open:item:letter_half', 'read', 'back', 'go:loc:liudu_inn', 'open:loc:liudu_inn', 'give_half', 'back',
  'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'tell_ford@success', 'back', 'open:char:barto'])
if (seat.error) fail('给信以后回巴托那儿断了：' + seat.error)
else {
  const ids = respond({ op: 'choices', state: seat.answer.state }).choices.map(r => r.id)
  if (ids.includes('ask_after')) fail('给了信、座位收回了，他还说车尾空着')
  else ok('给了信以后，巴托不会再许诺车尾（座位收不回来）')
}
const keepThenBurn = play([...READ, 'go:loc:liudu_inn', 'open:loc:liudu_inn', 'keep_it', 'back',
  'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto'])
if (keepThenBurn.error) fail('留了以后去巴托那儿断了：' + keepThenBurn.error)
else {
  const ids = respond({ op: 'choices', state: keepThenBurn.answer.state }).choices.map(r => r.id)
  if (ids.includes('ask_letter') || ids.includes('deal_letter') || ids.includes('burn_letter')) fail('信收进怀里了，还能去巴托那儿要出剩下半张烧掉')
  else ok('把信收起来以后，巴托那条也谈不成了')
}
// 六：不用过河也能凑齐两半——南街灰堆里那另一半
const ash = play([...READ, 'go:loc:liudu_south', 'open:item:ash_heap', 'dig', 'back', 'go:loc:liudu_inn', 'open:loc:liudu_inn', 'give_both'])
if (ash.error) fail('南街灰堆这条路断了：' + ash.error)
else {
  if (!changed(ash.trail, 'fact:found_in_ash')) fail('灰堆里没有另一半')
  else if (!changed(ash.trail, 'fact:letter_complete')) fail('两半凑齐了却没对上')
  else if (!/别等我了/.test(words(ash.trail))) fail('另一半上那句话没出现')
  else ok('没去过车队的人，也能在南街灰堆里凑齐两半')
}
// 十一：不翻灰、直接走人——菜单收起，回到走路屏
const walkAway = play([...READ, 'go:loc:liudu_south', 'open:item:ash_heap', 'leave_ash'])
if (walkAway.error) fail('不翻灰直接走这条路断了：' + walkAway.error)
else {
  const after = respond({ op: 'choices', state: walkAway.answer.state })
  const ids = after.choices.map(row => row.id)
  if (!ids.some(id => id.startsWith('go:'))) fail('拍掉手上的灰以后，还留在灰堆菜单里')
  else ok('拍掉手上的灰：菜单收起，回到街上（不想翻就不翻）')
}
// 半张信那屏：读之前只有「读」，读过之后多两项（该在／还不该在）
const beforeRead = play(['go:loc:liudu_chapel', 'open:item:letter_half'])
if (beforeRead.error) fail('到礼拜堂看那半张信这条路断了：' + beforeRead.error)
else {
  const ids = respond({ op: 'choices', state: beforeRead.answer.state }).choices.map(r => r.id)
  if (ids.includes('read_again') || ids.includes('hold_to_the_light')) fail('还没读过，就能「再看一遍」／「举到光下」（还不该在的出现了）')
  if (!ids.includes('read')) fail('手里有那半张信，却没有「读」这一项（该在的不在）')
  const afterRead = play(['go:loc:liudu_chapel', 'open:item:letter_half', 'read', 'hold_to_the_light'])
  if (afterRead.error) fail('读信以后照光这条路断了：' + afterRead.error)
  else {
    if (!/半个字/.test(words(afterRead.trail))) fail('举到光下，正文里没有「最后一行只有半个字」')
    else if (!changed(afterRead.trail, 'fact:letter_held_to_light')) fail('举到光下，letter_held_to_light 没写上')
    else ok('半张信：读之前只有「读」；读过之后「再看一遍」「举到光下」都在，照光能看见最后半个字')
  }
}
// 走法闸（a9 第⑤格）：steps=0 时后面所有「没读到」都是废话。
// 铁律：每条 play() 返回后，先断言「真的走了这么多步」。
for (const [name, run, want] of [
  ['把信给她', give, 5],
  ['把信收起来', keep, 5],
  ['烧掉半张', burn, 5],
  ['两半拼给她', both, 6],
  ['去礼拜堂读信', beforeRead, 2]
]) {
  if (run.error) continue
  if (run.trail.length < want) fail('走法闸：' + name + ' 只走了 ' + run.trail.length + ' 步（应 ≥' + want + '）——后面的断言都是废话')
}
if (__n.bad === 0 && process.exitCode !== 1) console.log('a2 半张信检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 半张信检查【未通过】：' + (__n.bad || 1) + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + (__n.bad || 1) + '）——出口码 ' + (process.exitCode ?? 1) + '，别把这一屏读成通过')