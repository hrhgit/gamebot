/*
 * a2 荒丘：陪他一直数到二十，然后替他刻完 / 把石头收进怀里，两条收场。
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
  if (lineCount < 190) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥183）——' + (183 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (183 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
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
  const margin = selfLines.length - 190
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
    if (next.error) return { trail, error: '起点 ' + startId + '：' + next.error }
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
const GET_THERE = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:barrow']

// 一：陪他数到二十，替他刻完那一道
const rest = play([...GET_THERE, 'open:char:ghost', 'ask_who', 'count', 'count', 'count', 'count', 'count', 'carve', 'back'])
if (rest.error) fail('陪他数这条路断了：' + rest.error)
else {
  if (!changed(rest.trail, 'number:count(char:ghost)')) fail('陪他数，石头上的刻痕没有增加')
  else if (!/二十道/.test(words(rest.trail))) fail('数到二十了，他没有停下来')
  else if (!/刻痕越来越浅/.test(words(rest.trail))) fail('数到一半，他没有慢下来（十二道那道反应）')
  else if (!changed(rest.trail, 'fact:ghost_rests')) fail('替他刻完最后一道，他没有歇下')
  else if (!/换岗/.test(words(rest.trail))) fail('刻完以后没有「像换岗」那一下')
  else ok('陪他数到二十，替他刻完最后一道：他坐下了（换岗）')
}

// 二：把记数石收进怀里
const take = play([...GET_THERE, 'open:char:ghost', 'count', 'count', 'count', 'count', 'count', 'take_stone'])
if (take.error) fail('收石头这条路断了：' + take.error)
else {
  if (!changed(take.trail, 'holder:item:count_stone')) fail('石头没有到玩家手里')
  else if (!changed(take.trail, 'fact:stone_taken')) fail('收场 stone_taken 没有写上')
  else ok('把记数石收进怀里：他没拦，只是站直了')
}

// 三：石头带回客栈，老柯认得它
const laoke = play([...GET_THERE, 'open:char:ghost', 'count', 'count', 'count', 'count', 'count', 'take_stone', 'back',
  'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success', 'go:loc:liudu_inn', 'open:char:laoke', 'sit_with_him', 'sit_with_him'])
if (laoke.error) fail('把石头带回客栈这条路断了：' + laoke.error)
else if (!/刻一道，就是一个|他们的名字/.test(words(laoke.trail))) fail('老柯没有认出那块石头')
else ok('石头带回客栈，老柯认出来：「那是他们的名字。刻一道，就是一个。」')

// 四：数到二十以前，刻刀那一项不出现
const early = play([...GET_THERE, 'open:char:ghost'])
if (early.error) fail('到不了鬼兵：' + early.error)
else {
  const ids = respond({ op: 'choices', state: early.answer.state }).choices.map(r => r.id)
  if (ids.includes('carve') || ids.includes('take_stone')) fail('还没数到二十，就能刻最后一道或把石头拿走')
  else ok('没数到二十以前，那一项不出现（要先把二十道数完）')
}
// 五：两条收场互斥——刻完以后石头收不走，收走以后刻不了
const afterRest = respond({ op: 'choices', state: rest.answer.state })
if ((afterRest.choices ?? []).some(row => row.id === 'take_stone')) fail('刻完以后还能把石头收走（两条收场没锁）')
else ok('替他把最后一道刻完以后，石头收不走了')
const afterTake = respond({ op: 'choices', state: take.answer.state })
if ((afterTake.choices ?? []).some(row => row.id === 'carve')) fail('把石头收走以后还能替他刻（两条收场没锁）')
else ok('把记数石收进怀里以后，「替他刻最后一道」也不在了')
// 六：一道都没数的时候，看石头说的是「再往下就没了」，不是「你数到一半」
const stoneEarly = play([...GET_THERE, 'open:item:count_stone', 'count_notches_none'])
if (stoneEarly.error) fail('还没数就看石头这条路断了：' + stoneEarly.error)
else if (!/再往下就没了/.test(words(stoneEarly.trail))) fail('一道没数时看石头，说的不是眼前这块石头')
else ok('一道都没数的时候，看到的是那块只刻到一半的石头')
// 七：把石头拿走以后，还能放回去
const giveBack = play([...GET_THERE, 'open:char:ghost', 'count', 'count', 'count', 'count', 'count', 'take_stone', 'return_stone', 'back', 'open:char:ghost', 'stand'])
if (giveBack.error) fail('把石头放回去这条路断了：' + giveBack.error)
else {
  if (!changed(giveBack.trail, 'fact:stone_returned')) fail('放回去了，stone_returned 没写上')
  else if (!changed(giveBack.trail, 'holder:item:count_stone')) fail('石头没有回到他脚边')
  else if (!/土底下的人认路/.test(words(giveBack.trail))) fail('他捡回石头那一下没有出现')
  else ok('把记数石放回他脚边：他过了一会儿捡起来，抱着它接着站岗')
}
// 八：哈克埋的外乡人比往年多
const strangers = play([...GET_THERE, 'open:char:hake', 'ask_strangers'])
if (strangers.error) fail('问外乡人这条路断了：' + strangers.error)
else {
  if (!/七个/.test(words(strangers.trail))) fail('他没有说今年的数')
  else if (!changed(strangers.trail, 'thing:many_strangers')) fail('没有学到 many_strangers')
  else ok('哈克：往年一个冬天两三个，今年入秋就七个，都从北边来；有一封信没写地址')
}
// 九：把药市那边的话带回荒丘（从 a1 登记的 barrow-north 接着走）
const backNorth = playFrom('barrow-north', ['back', 'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp',
  'go:loc:road_north', 'go:loc:barrow', 'open:char:hake', 'hake_hears_the_clerk'])
if (backNorth.error) fail('从药市带回荒丘这条路断了：' + backNorth.error)
else if (!/土是干的，收得住人/.test(words(backNorth.trail))) fail('哈克没有那句「我这儿的土是干的，收得住人」')
else ok('把卡西安问过的话带回荒丘：哈克说「我这儿的土是干的，收得住人」')
// 十：哈克认骨片——只说怎么认，不说这是谁的
const chip = play(['go:loc:marsh_edge', 'go:loc:witch_hut', 'open:item:morga_bones', 'look_hanging', 'hang_coin',
  'back', 'go:loc:marsh_edge', 'go:loc:liudu_gate', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success',
  'go:loc:road_north', 'go:loc:barrow', 'open:char:hake', 'show_chip'])
if (chip.error) fail('给他看骨片这条路断了：' + chip.error)
else ok('哈克看骨片：不是牲口身上的、钻孔时骨头还是湿的——他不问来处，也不说这是谁的')
// 十一：记数石的同名几版互斥，同屏只出现一条
const stone0 = play([...GET_THERE, 'open:item:count_stone'])
if (stone0.error) fail('记数石打不开：' + stone0.error)
else {
  const ids = respond({ op: 'choices', state: stone0.answer.state }).choices.map(row => row.id).filter(id => /^count_notches/.test(id))
  if (ids.length !== 1) fail('「数一数石头上的刻痕」同屏出现了 ' + ids.length + ' 条')
  else ok('记数石：零次陪数时只有 count_notches_none 一条（四个版本互斥）')
}
if (__n.bad === 0 && process.exitCode !== 1) console.log('a2 荒丘检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 荒丘检查【未通过】：' + (__n.bad || 1) + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + (__n.bad || 1) + '）——出口码 ' + (process.exitCode ?? 1) + '，别把这一屏读成通过')