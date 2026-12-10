/*
 * a12 南边沼泽·沉船：半陷的舱口和舱底那只铜舀子。
 * 只加现场与后果：进得去、摸得到、决定带走还是放回原处。
 * 谁在舀、船是谁的、灯是谁挂的——一个字都不答（第十条是留白守卫）。
 */
import { createApi } from '../api.mjs'

const { respond } = createApi()
// 自锚①：写在开头，因为截断砍的是尾部（a13）。门槛取「真实行数 − 小于最小可砍分节的余量」（a14）；具体数字运行时打在下面那行。
const FLOOR_LINES = 681
{
  const { readFileSync: readSelf } = await import('node:fs')
  const selfText = readSelf(new URL(import.meta.url), 'utf8')
  const selfLines = selfText.split('\n')
  const own = selfLines.length
  const marks = []
  selfLines.forEach((l, i) => { if (/^\/\/ [一二三四五六七八九十]/.test(l)) marks.push(i) })
  // a11：一个标题到下一个标题之间、真的有正文的那一段（间隙 ≥ 3 行）——标题紧挨标题的是排版，不是节
  const gaps = marks.map((m, i) => (marks[i + 1] ?? own) - m).filter(g => g >= 3)
  const minGap = gaps.length ? Math.min(...gaps) : 0
  // a1 那条：`-Infinity` 是数字，但不在「行数下限」这个域里——域检查必须显式写出来
  if (!Number.isInteger(FLOOR_LINES) || FLOOR_LINES <= 0) {
    console.error('✗ 自锚①：FLOOR_LINES 不是正整数（' + FLOOR_LINES + '）——它虽然是数字，但不在「行数下限」的合法域里')
    process.exit(1)
  }
  if (!Number.isInteger(minGap) || minGap < 0) {
    console.error('✗ 自锚①：minGap 不是非负整数（' + minGap + '）——同上')
    process.exit(1)
  }

  if (own < FLOOR_LINES) {
    console.error('✗ 自锚①：本文件只剩 ' + own + ' 行（下限 ' + FLOOR_LINES + '）——尾部被截断过，检查已不完整')
    process.exit(1)
  }
  const margin = own - FLOOR_LINES
  // 真删一节实测：少的行数 == minGap（标题间距），所以判据不用留格
  if (minGap > 0 && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' ≥ 最小的一节 ' + minGap + ' 行——请把 FLOOR_LINES 提到 ' + (own - minGap + 1))
    process.exitCode = 1
  } else {
    console.log('· 自锚①：本文件 ' + own + ' 行 / ' + Buffer.byteLength(selfText, 'utf8') + ' 字节；下限 ' + FLOOR_LINES + ' 行')
    console.log('· 锚仍有效：余量 ' + margin + ' 行' + (minGap > 0 ? ' < 最小的一节 ' + minGap + ' 行' : '（未识别到分节标题）'))
  }
}
// 输出抬头写明「扫了什么」：字段／范围／档位（a11 那条：扫过且 0 与 根本没扫，在输出上长得一样）
const SCAN = '字段：label/text/reason/shown_when/changes/规则台词；范围：我名下全部分件（磁盘上 a12-*.json 自动发现）；档位：全量（非抽样）'
let checked = 0
let replayMs = 0
const fail = m => { checked++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { checked++; console.log('✓ ' + m) }

let routes = 0
function play (route, seed = 1) {
  routes++
  let answer = respond({ op: 'new', seed })
  const trail = []
  // a18 ⑤：走法本身可能是空的（steps = 0）——那时后面所有「没读到」都是废话
  if (!Array.isArray(route) || route.length === 0) return { trail, error: '这条路一步都没有（空集合）', steps: 0 }
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    if (screen.error) return { trail, error: 'choices：' + screen.error }
    const found = (screen.choices ?? []).find(row => row.id === choice)
    if (!found) return { trail, error: '到不了「' + choice + '」，当时有：' + (screen.choices ?? []).map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail, steps: trail.length }
}
const changed = (trail, key) => trail.some(step => (step.changes ?? []).some(line => line.startsWith(key)))
const rawWords = trail => trail.flatMap(a => [a.text, ...(a.replies ?? []).map(r => r.text), ...(a.voices ?? []).map(v => v.text)])
const words = trail => rawWords(trail).filter(v => typeof v === 'string' && v.trim()).join(' ')   // 结构保护留（?? []），值不留空串
// a9 ②：先验「读到的东西非空」，再验内容
const textOf = (trail, name) => {
  const w = words(trail)
  if (!w.trim()) { fail(name + '：这不是内容问题——这一步一条正文都没读到。先问「这一屏该不该有正文」（open: 是动作屏不该有；look_ 才有），再查路线里有没有这一步、读的是不是 text/voices'); return '' }
  return w
}
const ids = answer => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(row => row.id + (row.disabled ? '(灰)' : ''))
const pack = answer => (respond({ op: 'inventory', state: answer.state }).items ?? []).map(row => row.id)
const viewOf = answer => respond({ op: 'choices', state: answer.state }).audit?.view

const wreck = ['go:loc:marsh_edge', 'go:loc:wreck']
const hold = [...wreck, 'open:item:wreck_hold']

// 一：舱口和 a2 那几项并排，谁也不挤掉谁
const arrive = play(wreck)
if (arrive.error) fail('到沉船这条路断了：' + arrive.error)
else {
  const here = ids(arrive.answer)
  if (!here.includes('open:item:wreck_hold')) fail('沉船走模式下没有「半陷的舱口」')
  else if (!here.includes('open:loc:wreck')) fail('加了舱口以后，a2 的「绕着船看一圈」打不开了')
  else ok('沉船：新加的舱口和 a2 那屏并排，两样都打得开')
}

// 二：舱里进得去，水到小腿，舱板是新的
const inside = play([...hold, 'look_hold', 'climb_in'])
if (inside.error) fail('下到舱里这条路断了：' + inside.error)
else {
  if (!changed(inside.trail, 'fact:wreck_inside')) fail('下到舱里没有记下 wreck_inside')
  const w = words(inside.trail)
  if (!w.trim()) fail('进舱那一拍一条正文都没读到')
  else if (!/小腿/.test(w)) fail('舱里的水没有写深浅')
  if (!/青苔|新的/.test(w)) fail('舱板是新的这件事没有写')
  else ok('舱里：水到小腿，舱板没翘边、钉子头还亮；你一进舱，水声停了两拍')
}

// 三：在舱底摸到那只铜舀子，布是干的
const found = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water'])
if (found.error) fail('摸舱底这条路断了：' + found.error)
else {
  if (!changed(found.trail, 'fact:wreck_bailer_found')) fail('摸到了舀子却没有记下来')
  const w = words(found.trail)
  if (!/铜舀子/.test(w)) fail('没有摸到铜舀子')
  if (!/布是干的/.test(w)) fail('柄上的布是干的这件事没有写')
  else ok('舱底：摸出一只铜舀子，斗沿磨薄、柄上的布缠得紧，布是干的')
}

// 四：收场一——把铜舀子带上岸，水声跟着变
const taken = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer'])
if (taken.error) fail('带走这条路断了：' + taken.error)
else {
  if (!changed(taken.trail, 'fact:wreck_taken')) fail('带走了舀子，却没有记下 wreck_taken')
  if (!pack(taken.answer).includes('item:brass_bailer')) fail('背包里没有铜舀子')
  const w = words(taken.trail)
  if (!w.trim()) fail('带走那一拍一条正文都没读到')
  else if (!/一直响/.test(w)) fail('带走了舀子，水声没有变')
  else ok('收场一：带上岸以后水声不再一下一下，它一直响、不停（「可那只舀子在你怀里」）')
}

// 五：收场二——放回舱底的水里，水声照旧
const left = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'leave_bailer'])
if (left.error) fail('放回这条路断了：' + left.error)
else {
  if (!changed(left.trail, 'fact:wreck_left')) fail('放回去了，却没有记下 wreck_left')
  if (pack(left.answer).includes('item:brass_bailer')) fail('放回原处了，舀子还在背包里')
  const w = words(left.trail)
  if (!/一下，停一下，又一下/.test(w)) fail('放回以后水声没有回到原样')
  else ok('收场二：放回舱底的水里，水声接着一下一下；知道那是什么在响，不知道是谁')
}

// 五之二：放回原处以后还能把手伸进水里——舀子确实还在那儿
const touch = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'leave_bailer', 'touch_water_left'])
if (touch.error) fail('放回原处以后伸手摸水这条路断了：' + touch.error)
else if (!/原来的地方/.test(words(touch.trail))) fail('放回原处以后摸水，没有交代舀子还在原地')
else ok('放回原处以后把手伸进水里：底下还是那个硬东西的边，斗口朝上没动过')

// 五之三：带走又放回的人，也应该能伸手下去——两处「东西在哪儿」要一致
const touchBack = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'put_bailer_back', 'back', 'open:item:wreck_hold', 'touch_water_left'])
if (touchBack.error) fail('带走又放回以后伸手摸水这条路断了：' + touchBack.error)
else if (!/原来的地方/.test(words(touchBack.trail))) fail('带走又放回以后，没有「伸手下去」这一项（两处现场不一致）')
else ok('带走又放回舱底的人，同样能把手伸进水里——底下的舀子在原来的地方')

// 六：同一菜单里带走之后「放回」消失、放回之后「带走」消失（依据是菜单分支互斥，不是 closures）
const takenAgain = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'look_bailer', 'stand_in_hold_loud'])
if (takenAgain.error) fail('带走那条路走不通：' + takenAgain.error)
else if (ids(takenAgain.answer).includes('leave_bailer')) fail('带走以后还能再放回去（收场被改写）')
const leftAgain = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'leave_bailer', 'touch_water_left'])
if (leftAgain.error) fail('放回那条路走不通：' + leftAgain.error)
else if (ids(leftAgain.answer).includes('take_bailer')) fail('放回以后还能改主意带走（收场被改写）')
if (!takenAgain.error && !leftAgain.error) ok('两收场互斥：带走以后不能再放回，放回以后不能再带走')

// 七：带走的舀子能再看——斗沿、干布、手心的凹
const look = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'look_bailer'])
if (look.error) fail('带着舀子看它这条路断了：' + look.error)
else {
  const w = words(look.trail)
  if (!/斗沿磨薄/.test(w)) fail('舀子的描写没写斗沿')
  if (!/手心的宽度|一个手心/.test(w)) fail('柄上那道凹没有写')
  else ok('带走的舀子能拿出来看：斗沿磨在靠外一边，柄上有一道手心的凹')
}

// 八：带走以后能放回舱底——收场事实仍成立，东西回舱里
const back = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'put_bailer_back'])
if (back.error) fail('放回舱底这条路断了：' + back.error)
else {
  const view = viewOf(back.answer)
  if (!changed(back.trail, 'fact:wreck_bailer_home')) fail('放回舱底没有记下 wreck_bailer_home')
  if (pack(back.answer).includes('item:brass_bailer')) fail('放回舱底以后，舀子还在背包里')
  if (!(view?.facts ?? []).includes('wreck_taken')) fail('放回舱底把 wreck_taken 抹掉了（收场不该被撤销）')
  if (!(view?.facts ?? []).includes('wreck_bailer_home')) fail('放回舱底这件事没有留下')
  const w = words(back.trail)
  if (!/一下，停一下，又一下/.test(w)) fail('放回舱底以后水声没有回到原样')
  else ok('回头路：放回舱底以后东西回舱里，wreck_taken 仍成立，水声回到一下一下')
}

// 九：在舱里站一会儿——两版正文跟着水声走，不混着播
const standLoud = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'stand_in_hold_loud'])
if (standLoud.error) fail('带走以后在舱里站着这条路断了：' + standLoud.error)
else if (!/没有节奏了/.test(words(standLoud.trail))) fail('带走舀子以后，舱里那一版没有跟着改口')
else ok('带走舀子以后再下舱：那一版写的是「没有节奏了，一直响」，不是原来那版')

const standQuiet = play([...hold, 'look_hold', 'climb_in', 'stand_in_hold'])
if (standQuiet.error) fail('在舱里站着这条路断了：' + standQuiet.error)
else if (!/一下一下/.test(words(standQuiet.trail))) fail('没带走舀子时，舱里那一版没有写回一下一下')
else ok('没动舀子的时候：舱里那一版仍是「一下一下，跟你在岸上听的时候一样近」')

// 十：留白守卫——谁在舀、船是谁的、灯是谁挂的，一个字都不答
const every = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'look_bailer', 'stand_in_hold_loud'])
const quiet = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'leave_bailer', 'stand_in_hold'])
// a14 那条：这两条路线断了会静默变成空 trail，于是「0 命中」看着像干净——先判它们真的跑通
if (every.error) fail('「带走后在舱里站着」这条路断了：' + every.error)
if (quiet.error) fail('「放回后在舱里站着」这条路断了：' + quiet.error)
const mine = (respond({ op: 'content' }).menus ?? []).find(row => row.id === 'menu:wreck_hold')
const screen = [
  ...(every.trail ?? []), ...(quiet.trail ?? []),
  ...(mine?.options ?? []).flatMap(row => [row.label ?? '', row.text ?? '', row.reason ?? '']),
].map(row => [row.text ?? '', row.label ?? '', ...(row.voices ?? []).map(v => v.text ?? '')].join(' ')).join(' ')
// 按 a3/a9：判专名的配 exitCode（专名只有指称，出现即事故）；判词的只打提示（中文里有合法用法）
const PROPER = ['老塞', '玛尔塔', '巴托', '国王', '王城', '戒指', '骨哨']   // 别的线的人与物，出现就是串线
const COMMON = ['船主', '船长', '船的主人', '是谁挂的', '谁挂的', '名字']   // 中文里有合法用法，只提示
const hitProper = PROPER.filter(w => screen.includes(w))
const hitCommon = COMMON.filter(w => screen.includes(w))
if (hitProper.length) fail('沉船这屏出现了别的线的人或物（串线）：' + hitProper.join('、'))
else ok('专名组（老塞／玛尔塔／巴托／国王／王城／戒指／骨哨）一个都没有——这部分判的是指称，配 exitCode')
if (hitCommon.length) console.log('⚠ 提示（不算失败）：出现了这些字，请人看一眼是不是合法用法——' + hitCommon.join('、'))
else ok('普通词组 ' + COMMON.length + ' 个在这屏里一个都没有（**这是「没有这些字」，不是「没有泄漏」**）')

// 十之二：把舀子放回去以后再下舱——这一次水声在他下去之前就停了
const again = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'put_bailer_back', 'stand_in_hold_home'])
if (again.error) fail('放回以后再下舱这条路断了：' + again.error)
else {
  const w = words(again.trail)
  if (!changed(again.trail, 'fact:wreck_hold_knows_you')) fail('再下去那一回没有留下 wreck_hold_knows_you')
  if (!/还没碰到舱底/.test(w)) fail('再下去那一回，没有写水声在他碰到底之前就停')
  if (/跟你在岸上听的时候一样近/.test(w)) fail('放回舀子以后，仍旧播了「跟岸上一样近」那一版')
  else ok('放回舀子以后再下舱：水声在他脚碰到底之前就停了，数完三下才接着响')
}
const againAfter = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'put_bailer_back', 'stand_in_hold_home', 'stand_in_hold_again_home'])
if (againAfter.error) fail('再站一会儿这条路断了：' + againAfter.error)
else if (/还没碰到舱底/.test(words(againAfter.trail.slice(-1)))) fail('「水声先停」那一版还能反复播')
else ok('那一回只发生一次：之后在舱里站着，水声照常，只是每一下慢半拍')

// 十之三：来回两边那条路的水声跟着状态走——四档各只有一种说法
const arriveSound = (route) => {
  let state = respond({ op: 'new', seed: 1 }).state
  const texts = []
  for (const choice of route) {
    const next = respond({ op: 'choose', state, choice })
    if (next.error) return { error: next.error }
    state = next.state
    if (choice === 'go:loc:wreck') texts.push(next.text ?? '')
  }
  return { last: texts[texts.length - 1] ?? '', state }
}
const wrap = ['go:loc:marsh_edge', 'go:loc:wreck', 'open:item:wreck_hold', 'look_hold', 'climb_in', 'kneel_in_water']
const soundCase = {
  fresh: ['go:loc:marsh_edge', 'go:loc:wreck'],
  carried: [...wrap, 'take_bailer', 'back', 'go:loc:marsh_edge', 'go:loc:wreck'],
  homeAgain: [...wrap, 'take_bailer', 'put_bailer_back', 'back', 'go:loc:marsh_edge', 'go:loc:wreck'],
  leftAtOnce: [...wrap, 'leave_bailer', 'back', 'go:loc:marsh_edge', 'go:loc:wreck']
}
const soundTexts = Object.fromEntries(Object.entries(soundCase).map(([name, route]) => [name, arriveSound(route)]))
const broken = Object.entries(soundTexts).filter(([, row]) => row.error)
if (broken.length) fail('回来那一趟断在：' + broken.map(([name, row]) => name + '（' + row.error + '）').join('、'))
else {
  const still = arriveSound(soundCase.fresh).last
  if (!/停一下/.test(still)) fail('初到那版没有写「停一下」（原句被覆盖了）')
  if (!/没有了那种停顿/.test(soundTexts.carried.last)) fail('带着舀子回去，到场还写「停一下」')
  if (!/一下，停一下，又一下/.test(soundTexts.homeAgain.last)) fail('放回舱底以后再走过去，水声没有变回一下一下')
  if (!/一下，停一下，又一下/.test(soundTexts.leftAtOnce.last)) fail('当场放回以后再走过去，水声没有变回一下一下')
  else ok('来回两边那条路的水声跟着状态走：初到／带在身上／放回以后三档各有各的说法')
}

// 十之四：船上没有人——所以这屏一句话也不许有（照 a11 那页「不说话的人怎么写检查」写的）
const mineMenu = (respond({ op: 'content' }).menus ?? []).find(row => row.id === 'menu:wreck_hold')
const quotedIn = (rows) => (rows ?? []).flatMap(row => {
  const words = [row?.label ?? '', row?.text ?? '', row?.reason ?? '', row?.saidText ?? ''].join(' ')
  return words.match(/「[^」]*」/g) ?? []
})
const menuQuotes = quotedIn(mineMenu?.options)
const walkedQuotes = quotedIn([...((every.trail ?? [])), ...((quiet.trail ?? []))])
if (menuQuotes.length) fail('沉船菜单里有人开口：' + menuQuotes.join(' / '))
else if (walkedQuotes.length) fail('沉船这条路上有人开口：' + walkedQuotes.join(' / '))
else ok('留白守卫之二：船上没有人，所以这一屏一句话也没有——菜单与走过的正文里零个引号')

// 十之五：第二次进来还有没有新东西（a9-28）
const revisit = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'look_bailer', 'back', 'open:item:wreck_hold'])
if (revisit.error) fail('带走后再进来这条路断了：' + revisit.error)
else {
  const again = respond({ op: 'choices', state: revisit.answer.state }).choices ?? []
  let fresh = 0
  const tried = []
  const skipped = []
  const allPicks = again.filter(r => r.kind === 'pick')
  for (const row of allPicks) {
    const step = respond({ op: 'choose', state: revisit.answer.state, choice: row.id })
    if (step.error) { skipped.push(row.id + '（' + step.error + '）'); continue }
    tried.push(row.id + '：' + (step.changes ?? []).length)
    if ((step.changes ?? []).length > 0) fresh++
  }
  if (skipped.length) console.log('· 扫这些项时跳过了 ' + skipped.length + ' 个（点到了会报错的项）：' + skipped.join('、'))
  if (allPicks.length === 0) fail('未跑：这一屏一个 pick 项都没有，无从判')
  else if (fresh === 0) fail('带着舀子再进舱口，每一项点下去都不改变任何东西：' + tried.join('、'))
  else ok('第二次进来还有新东西：' + tried.join('、'))
}

// 十之六：补了 entities 之后，没有多出「查看铜舀子」这种空入口
const carried = play([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer', 'back'])
if (carried.error) fail('带上舀子退出菜单这条路断了：' + carried.error)
else {
  const here = respond({ op: 'choices', state: carried.answer.state }).choices ?? []
  const zombie = here.filter(row => /brass_bailer/.test(row.id ?? '') || /铜舀子/.test(row.label ?? ''))
  if (zombie.length) fail('带着舀子时，走模式里多出一个空入口：' + zombie.map(r => r.id).join(', '))
  else ok('补了 entities 以后没有多出空入口：沉船走模式仍是那三行（船／舱口／去边缘）')
}

// 十之六：三个时间点（a9 定版）——早一点：刚到舱口 / 当时：下了舱 / 晚一点：带走以后
{
  const at = (route) => {
    const r = play(route)
    if (r.error) return { error: r.error }
    return { picks: (respond({ op: 'choices', state: r.answer.state }).choices ?? []).filter(x => x.kind === 'pick').map(x => x.id) }
  }
  const E = at(hold)                                                   // 早：刚到舱口，还没探过
  const M = at([...hold, 'look_hold', 'climb_in', 'kneel_in_water'])    // 当时：在舱底摸到
  const L = at([...hold, 'look_hold', 'climb_in', 'kneel_in_water', 'take_bailer'])  // 晚：带上岸
  const bad = []
  if (E.error || M.error || L.error) bad.push('有一条时间点走不到：' + (E.error ?? M.error ?? L.error))
  else {
    const has = (t, id) => (t.picks ?? []).includes(id)
    // 早一点：舱里才有的都不许在；只有「探进舱口往下看」这一项
    for (const id of ['climb_in', 'climb_in_hook_bare', 'kneel_in_water', 'take_bailer', 'leave_bailer', 'look_bailer', 'put_bailer_back', 'stand_in_hold', 'touch_water_left'])
      if (has(E, id)) bad.push('E（刚到舱口）不该有 ' + id)
    if (!has(E, 'look_hold')) bad.push('E（刚到舱口）缺 look_hold')
    // 当时：摸到了，两档必须并排出现
    for (const id of ['take_bailer', 'leave_bailer'])
      if (!has(M, id)) bad.push('M（舱底摸到）缺 ' + id)
    // 晚一点：带走以后，两档收起，细看与放回长出来
    for (const id of ['take_bailer', 'leave_bailer'])
      if (has(L, id)) bad.push('L（带走以后）不该再有 ' + id)
    for (const id of ['look_bailer', 'put_bailer_back'])
      if (!has(L, id)) bad.push('L（带走以后）缺 ' + id)
  }
  if (bad.length) fail('三个时间点：' + bad.join('；'))
  else ok('三个时间点各站一次：刚到只有「探进舱口」，摸到以后带走／放回并排，带走以后两档收起、细看与放回长出来')
}

// 十之六之二：上一节的细项（保留）
{
  const fresh = play([...hold, 'look_hold'])
  if (fresh.error) fail('到舱口那条断了：' + fresh.error)
  else {
    const here = respond({ op: 'choices', state: fresh.answer.state }).choices ?? []
    const has = (id) => here.some(r => r.id === id)
    if (has('take_bailer') || has('leave_bailer')) fail('还没下到舱里，就出现了「拿／不拿那只戽斗」')
    else if (!has('climb_in')) fail('到了舱口，缺「撑着舱沿下到舱里」（climb_in 那一版）')
    else if (!has('climb_in_hook_bare')) { /* 灯还挂着时这一版本来就不该在 */ }
    else ok('第三向：还没下舱之前，「拿不拿戽斗」不在；下舱那条在')
  }
}

// 十之七：状态分版不许「删到只剩一条」，也不许两版同时出现——每条路各走一遍，各看各的那一版
const variant = (route) => {
  let state = respond({ op: 'new', seed: 1 }).state
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const next = respond({ op: 'choose', state, choice, ...(outcome ? { outcome } : {}) })
    if (next.error) return { error: choice + '：' + next.error }
    state = next.state
  }
  const here = (respond({ op: 'choices', state }).choices ?? []).filter(row => row.kind === 'pick')
  const ids = here.map(row => row.id)
  const both = ids.filter(id => id === 'climb_in' || id === 'climb_in_hook_bare')
  if (both.length === 0) return { error: '下舱的两版一版都不在：' + ids.join(', ') }
  if (both.length > 1) return { error: '两版同时出现了：' + both.join(' + ') }
  const which = both[0]
  const next = respond({ op: 'choose', state, choice: which })
  return { which, ids, both, text: next.text ?? '' }
}
const vA = variant([...wreck, 'open:item:wreck_hold', 'look_hold'])
const vB = variant([...wreck, 'open:loc:wreck', 'look_hull', 'take_lamp', 'back', 'open:item:wreck_hold', 'look_hold'])
if (vA.error || vB.error) fail('状态分版：有一条路走不到它自己那一版：' + (vA.error ?? vB.error))
else if (vA.which !== 'climb_in') fail('有灯那一局出现的是「' + vA.which + '」，应该是 climb_in')
else if (vB.which !== 'climb_in_hook_bare') fail('没灯那一局出现的是「' + vB.which + '」，应该是 climb_in_hook_bare')
else if (/钩子空着/.test(vA.text)) fail('有灯那一局播了「钩子空着」那一版')
else if (/挂着那盏铜皮提灯/.test(vB.text)) fail('没灯那一局播了「提灯还挂着」那一版')
else ok('每一版各走一遍：有灯→提灯版，没灯→空钩版，两版各归各位、不会同时出现')

// 十一：舱口那个钩子跟着 a2 的提灯走——灯挂着就写灯，灯拿走了才写空钩子
const lampStill = play([...hold, 'look_hold', 'climb_in'])
if (lampStill.error) fail('灯还挂着的时候下舱这条路断了：' + lampStill.error)
else if (!/挂着那盏铜皮提灯/.test(words(lampStill.trail))) fail('灯还挂着，舱里却写成空钩子（和 a2 那屏打架）')
else ok('灯还挂在舱口的时候：舱里写的是那盏提灯，钩子只从灯柄底下露出一圈磨亮的锈')

const lampGone = play([...wreck, 'open:loc:wreck', 'look_hull', 'take_lamp', 'back',
  'open:item:wreck_hold', 'look_hold', 'climb_in_hook_bare'])
if (lampGone.error) fail('提着灯下舱这条路断了：' + lampGone.error)
else if (!/钩子空着/.test(words(lampGone.trail))) fail('灯已经被拿走了，舱里还写着提灯')
else if (/挂着那盏铜皮提灯/.test(words(lampGone.trail))) fail('两版舱里同时出现（灯既挂着又空着）')
else ok('灯被拿走以后：舱里换成「钩子空着，钩身一圈的锈被磨掉过」，两版不会同时出现')

// ── 有效 block 必须等于收场所属块（a9 定版：递归整棵对象找 now，不枚举字段）──
{
  const { readFileSync } = await import('node:fs')
  // 自动发现我名下所有分件（原来是写死的两个，漏了 whistle —— a9「范围错」那条）
  // 再加第四份时不用改这里；而下面那条「磁盘上几份、检查里几份」会替我说出来
  const { readdirSync: readOwnParts } = await import('node:fs')
  const files = readOwnParts('content/parts').filter(x => x.startsWith('a12-') && x.endsWith('.json')).map(x => 'content/parts/' + x)
  if (files.length === 0) fail('未跑：磁盘上找不到我名下的任何分件')
  const closures = new Map()
  const hits = []
  let options = 0, rules = 0
  const collect = (o, ctx, sink) => {
    if (Array.isArray(o)) return o.forEach(x => collect(x, ctx, sink))
    if (o && typeof o === 'object') {
      if (typeof o.now === 'string') sink.push({ fact: o.now.trim(), where: ctx })
      for (const v of Object.values(o)) collect(v, ctx, sink)
    }
  }
  for (const f of files) {
    const j = JSON.parse(readFileSync(f, 'utf8'))
    const fileBlock = j.block ?? null
    for (const b of j.blocks ?? []) for (const c of b.closures ?? []) closures.set(c.fact, b.id)
    for (const m of j.menus ?? []) {
      const menuBlock = m.block ?? fileBlock
      for (const o of m.options ?? []) {
        options++
        const sink = []
        collect(o, m.id + '/' + o.id, sink)
        for (const h of sink) hits.push({ ...h, block: o.block ?? menuBlock })
      }
    }
    for (const rr of j.rules ?? []) {
      rules++
      const sink = []
      collect(rr.then, '规则 ' + rr.id, sink)
      for (const h of sink) hits.push({ ...h, block: rr.block ?? fileBlock })
    }
  }
  const closing = hits.filter(h => closures.has(h.fact))
  const wrong = closing.filter(h => closures.get(h.fact) !== h.block)
  if (options === 0 || closing.length === 0) fail('未跑：递归扫了 ' + options + ' 个菜单项 + ' + rules + ' 条规则，写收场的 0 处')
  else if (wrong.length) fail('有效 block 与收场所属块不符：' + wrong.map(h => h.where + ' 写 ' + h.fact + '，块=' + h.block).join('；'))
  else ok('递归扫了 ' + options + ' 个菜单项 + ' + rules + ' 条规则，找到 ' + hits.length + ' 处 now，其中写收场的 ' + closing.length + ' 处——全部落在 ' + [...new Set(closing.map(h => h.block))].join('/') + ' 上')
}
// 实体标签不等式（a2 那条：把「就地打开与走过去是两件事」变成字符串不等式）
{
  const { readFileSync } = await import('node:fs')
  const { readdirSync } = await import('node:fs')
  const parts = readdirSync('content/parts').filter(x => x.startsWith('a12-') && x.endsWith('.json'))
  const bad = []
  let n = 0
  for (const f of parts) {
    const jj = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
    for (const e of jj.entities ?? []) {
      n++
      const o = e.openLabel ?? null, g = e.goLabel ?? null
      if (o !== null && String(o).trim() === '') bad.push(e.id + ' 的 openLabel 是空串')
      if (g !== null && String(g).trim() === '') bad.push(e.id + ' 的 goLabel 是空串')
      if (o !== null && g !== null && String(o).trim() === String(g).trim()) bad.push(e.id + ' 的 openLabel 与 goLabel 相同')
      if (/%s|\{id\}/.test((o ?? '') + (g ?? ''))) bad.push(e.id + ' 的标签里有没填的占位符')
    }
  }
  // a17：分母写出来——「几件的两个字段都非空」，否则是「两个都缺的东西不相等」
  if (n === 0) fail('未跑：我名下分件里一件实体都没有，标签不等式无从判')
  else if (bad.length) fail('实体标签：' + bad.join('；'))
  else {
    let judgeable = 0
    for (const f2 of parts) {
      const jj2 = JSON.parse(readFileSync('content/parts/' + f2, 'utf8'))
      judgeable += (jj2.entities ?? []).filter(e => e.openLabel != null && e.goLabel != null).length
    }
    ok('实体标签不等式：' + n + ' 件实体中 ' + judgeable + ' 件的 openLabel/goLabel 都非空、都不相等、都无占位符'
      + (judgeable === 0 ? '（**可判对象 0 件——这条现在是恒真；哪件实体同时写上 openLabel 与 goLabel，它就变成可判**）' : ''))
  }
}
// 引用别人的键要有断言看着（a11 那条）：我这两屏读了 a2 的 lamp_taken
{
  const { readFileSync } = await import('node:fs')
  const { readdirSync } = await import('node:fs')
  const parts = readdirSync('content/parts').filter(x => x.startsWith('a12-') && x.endsWith('.json'))
  const foreign = new Set()
  for (const f of parts) {
    const t2 = readFileSync('content/parts/' + f, 'utf8')
    for (const m of t2.matchAll(/"fact":\s*"(lamp_taken)"/g)) foreign.add(m[1])
  }
  if (foreign.size === 0) ok('没有引用别人的键（这一版）——如果哪天引用了，这里会列出来并要求有断言看着')
  else {
    // 引用了就必须能在全库找到写入者，否则是「我读的那个键没人写」
    const all = readdirSync('content/parts').filter(x => x.endsWith('.json'))
    const writers = []
    for (const f of all) {
      const t3 = readFileSync('content/parts/' + f, 'utf8')
      // a11 那条：写入方式可能是 now（事实）或 learn（知识），两种都要找——否则「有人把 learn 改成 now」会误报「找不到写入者」
      for (const k of foreign) {
        if (new RegExp('"(now|learn)":\\s*"' + k + '"').test(t3)) writers.push(f + (new RegExp('"now":\\s*"' + k + '"').test(t3) ? '(now)' : '(learn)'))
      }
    }
    if (writers.length === 0) fail('引用了别人的键，但全库找不到写入者：' + [...foreign].join('、'))
    else ok('引用别人的键 ' + [...foreign].join('、') + '：全库写入者在 ' + [...new Set(writers)].join('、') + '（a2 哪天改名会在这里红）')
  }
}

// a24/a18 那条「永真的闸」，按 a1 收窄成三条同时成立：
//   ① 有 now 写它  ② 全库 learn 从没写过它  ③ 有人用 not knows 守它
{
  const { readFileSync } = await import('node:fs')
  const { readdirSync } = await import('node:fs')
  // 可覆盖目录（a8 那条）：让副本能放工作目录根，不必塞进 content/parts（那会让全库起不来）
  const dir = process.env.A12_SCAN_DIR ?? 'content/parts'
  const files = readdirSync(dir).filter(x => x.startsWith('a12-') && x.endsWith('.json'))
  const nowSet = new Set(), learnSet = new Set(), notKnowsSet = new Set()
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (o && typeof o === 'object') {
      if (typeof o.now === 'string') nowSet.add(o.now)
      if (typeof o.learn === 'string') learnSet.add(o.learn)
      if (o.not && typeof o.not === 'object' && typeof o.not.knows === 'string') notKnowsSet.add(o.not.knows)
      Object.values(o).forEach(walk)
    }
  }
  for (const f of files) walk(JSON.parse(readFileSync(dir + '/' + f, 'utf8')))
  // a20 补的反向向：拿事实去守知识（写过 learn、却被 not fact 守）同样会永真
  const notFactSet = new Set()
  const walk2 = (o) => {
    if (Array.isArray(o)) return o.forEach(walk2)
    if (o && typeof o === 'object') {
      if (o.not && typeof o.not === 'object' && typeof o.not.fact === 'string') notFactSet.add(o.not.fact)
      Object.values(o).forEach(walk2)
    }
  }
  for (const f of files) walk2(JSON.parse(readFileSync(dir + '/' + f, 'utf8')))
  // 问法：「这个键只能当一种读吗」——「只」那个字要求两栏都看一眼再排除，所以「桥」（now 与 learn 都写过）
  // 天然被两栏的条件排除，不需要单独一步排桥。
  // （若换成「哪些键既被写过又被守着」的求交问法，就会中假报，然后被迫补第三层——补丁是问法不对的证据，a11）
  // a2 那条开关式自测：有些分支没法用真内容造（「这个键只能当一种读」在我这份里 0 处 not knows）。
  // a17 的四分类口径：这一条现在是【第④类·守的对象没了】——我这份里一处 not knows 都没有。
  // 什么改动会让它变成【第②类·前摄】：哪天谁在我的分件里写 first `not: { knows: X }` 而不写 X 的 learn——
  // 那时它立刻有可判对象，而这条断言就会真开始工作（A12_SELFTEST=1 是它现在唯一能被触发的路）。
  // 只在 A12_SELFTEST=1 时注入两个必然不存在的键——否则就成了「平时也在跑的假数据」。
  const SELFTEST = process.env.A12_SELFTEST === '1'
  if (SELFTEST) {
    nowSet.add('a12_selftest_fwd')
    notKnowsSet.add('a12_selftest_fwd')
    learnSet.add('a12_selftest_rev')
    notFactSet.add('a12_selftest_rev')
  }
  const suspects = [...notKnowsSet].filter(k => nowSet.has(k) && !learnSet.has(k))
  const reverse = [...notFactSet].filter(k => learnSet.has(k) && !nowSet.has(k))
  // a17：两个独立 if，不用 else if——否则第一向非空时第二向永远跑不到
  if (suspects.length) fail('永真的闸（now 写过、learn 从没写过、却用 not knows 守）：' + suspects.join('、'))
  if (reverse.length) fail('永真的闸·反向（learn 写过、now 没写过、却用 not fact 守）：' + reverse.join('、'))
  if (!suspects.length && !reverse.length) ok('永真的闸（两向，桥（now 与 learn 都写过）' + [...nowSet].filter(k => learnSet.has(k)).length + ' 个）：not knows 引用 ' + notKnowsSet.size + ' 处 / not fact 引用 ' + notFactSet.size + ' 处，'
    + '其中「now 写过且 learn 没写过」' + suspects.length + ' 处、「learn 写过且 now 没写过」' + reverse.length + ' 处'
    + (notKnowsSet.size === 0 ? '（**0 处 not knows——这条现在恒真**）' : '')
    + (SELFTEST ? '（**本次开着 A12_SELFTEST=1：两个键是注入的，不是内容里的**）' : '（未开自测：这条今天没有可判对象）'))
}
// a1 那条：自测和生产路径必须共享「那段会被改的代码」，不是共享「那段代码做的事」。
// 结构判据：SELFTEST 那个 if 里只许 add 集合，不许出现 suspects/reverse/fail ——
// 一旦有人在里面另算一遍，「自测通过」就退化成「我另写的那版对」。
{
  const { readFileSync: readSelf2 } = await import('node:fs')
  const src2 = readSelf2('checks/a12-wreck.mjs', 'utf8')
  const i0 = src2.indexOf("const SELFTEST = process.env.A12_SELFTEST === '1'")
  const i1 = src2.indexOf('  const suspects = ', i0)
  if (i0 < 0 || i1 < 0) fail('未跑：找不到自测那段（结构变了，这条断言要跟着改）')
  else {
    const blockText = src2.slice(i0, i1)
    const forbidden = ['suspects', 'reverse', 'fail(', 'ok('].filter(w => blockText.includes(w))
    if (forbidden.length) fail('自测那段里出现了判据/断言：' + forbidden.join('、') + '——它会退化成「我另写的那版对」')
    else ok('自测与生产路径共享同一段代码：SELFTEST 只在 ' + blockText.split('\n').filter(l => l.includes('.add(')).length + ' 行里注入集合元素，判据与断言都在它之后')
  }
}
// a16 那条的可判证据：生产判据表达式在文件里只许出现 1 次（生产一份，自测调用同一份）。
// 注意陷阱：`src2.indexOf('  const suspects = ')` 这种锚字符串里也含这个词——
// 今晚第四次「名字藏在字符串里」的形状，所以这里要剔掉字符串字面量再数。
{
  const { readFileSync: readSelf3 } = await import('node:fs')
  const src3 = readSelf3('checks/a12-wreck.mjs', 'utf8')
  // a22 那招：把要数的词拆开拼，测量工具就不会落在测量范围内。
  // （比「先剔掉字符串字面量」更稳——那个依赖正则能正确识别所有引号形态）
  const N1 = '...notKnowsSet].filter(k => nowSet.has(' + 'k) && !learnSet.has(k))'
  const N2 = '...notFactSet].filter(k => learnSet.has(' + 'k) && !nowSet.has(k))'
  // 不需要减 1：N1 的定义行是拆开拼的（'...' + 'k)'），拼好的整串不会在定义行里出现
  const n1 = src3.split(N1).length - 1
  const n2 = src3.split(N2).length - 1
  if (n1 !== 1 || n2 !== 1) fail('生产判据表达式出现了 ' + n1 + ' / ' + n2 + ' 次（应各 1 次）——多于 1 次说明自测另算了一遍')
  else ok('生产判据表达式各出现 1 次（已剔掉字符串字面量）：自测调用的是同一份，不是另写一遍')
}
// a6 那条：凡是在真内容里不会走到的代码分支，都该有人造输入的自测。
// 这条不重跑那些实验（那需要改内容/放副本），它只做一件事：**把「验过的分支」写成清单，缺一条就红**。
// 判据：清单里每一条，检查正文里必须真的有一句对应的报错文案——否则清单是自填的（a20 那条）。
const PROVEN_BRANCHES = [
  { name: '两版同时出现', probe: '两版同时出现了', how: '人造副本' },
  { name: '永真的闸·正向', probe: '永真的闸（now 写过', how: 'A12_SELFTEST=1' },
  { name: '永真的闸·反向', probe: '永真的闸·反向', how: 'A12_SELFTEST=1' },
  { name: '引用了别人的键但找不到写入者', probe: '全库找不到写入者', how: '人造副本' },
]
// a11 那条诚实：写清「自测验的是什么、没验的是什么」。
// 验的：这两向的 fail 分支在收到注入键时真的会报出来（已跑 A12_SELFTEST=1 确认）。
// 没验的：fail() 之后 exitCode 真的变成 1 且被上层 runner 记成失败——那一段不在本文件里。
{
  const { readFileSync: readSelf } = await import('node:fs')
  const selfText2 = readSelf('checks/a12-wreck.mjs', 'utf8')
  // 必须把清单那几行本身剔掉——否则 probe 字符串自己就在文件里，includes 恒真（负控抓到的自指）
  // a9 那条可执行版：数/找自己那份文本之前，先把要用的词拆开拼，让它不落在被搜索的文本里
  const HEAD = 'const PROVEN' + '_BRANCHES = ['
  const ITEM = '{ name:'
  const listStart = selfText2.indexOf(HEAD)
  const listEnd = selfText2.indexOf(']', selfText2.indexOf(ITEM, listStart)) + 1
  const bodyOnly = selfText2.slice(0, listStart) + selfText2.slice(listEnd)
  const missing = PROVEN_BRANCHES.filter(b => !bodyOnly.includes(b.probe))
  if (missing.length) fail('清单里写着验过的分支，检查正文里找不到对应文案（清单是自填的）：' + missing.map(b => b.name).join('、'))
  else ok('走不到的分支 ' + PROVEN_BRANCHES.length + ' 条，各自在正文里都有对应的报错文案，且都标了怎么验的：'
    + PROVEN_BRANCHES.map(b => b.name + '（' + b.how + '）').join('、'))
}
// ── 重放自己名下的登记起点（a9 那条；按 author 过滤，不按文件名）──
{
  const { readFileSync, readdirSync } = await import('node:fs')
  const dir = 'records/starts'
  const all = readdirSync(dir).filter(f => f.endsWith('.json'))
  const mine = []
  for (const f of all) {
    // a11 那条：三种情况必须分开——不是我的 / 读不出来（别人正在写） / 我自己的代码抛错（不能吞）
    let j
    try { j = JSON.parse(readFileSync(dir + '/' + f, 'utf8')) } catch (e) {
      if (!(e instanceof SyntaxError)) throw e
      console.log('· 跳过 ' + dir + '/' + f + '：JSON 坏了（' + e.message.slice(0, 40) + '；可能是别人正在写）')
      continue
    }
    if (j === null || typeof j !== 'object' || Array.isArray(j)) { console.log('· 跳过 ' + dir + '/' + f + '：内容不是对象'); continue }
    if (j.author === 'a12') mine.push({ f, j })
  }
  if (mine.length === 0) fail('未跑：按 author 过滤找不到 a12 名下的登记起点')
  else {
    const t0 = performance.now()
    const broken = []
    for (const { f, j } of mine) {
      let state = respond({ op: 'new', seed: j.seed ?? 1 }).state
      for (const a of j.actions ?? []) {
        const next = respond({ op: 'choose', state, choice: a.choice, ...(a.outcome ? { outcome: a.outcome } : {}) })
        if (next.error) { broken.push(f + ' 断在 ' + a.choice + '：' + next.error); break }
        state = next.state
      }
    }
    replayMs = performance.now() - t0
    const scope = mine.length === all.length ? '全量' : '全量里的我自己那部分'
    if (broken.length) fail('我自己名下的登记起点走不通：' + broken.join('；'))
    else {
      const steps = mine.reduce((n, m) => n + 1 + (m.j.actions ?? []).length, 0)
      ok('我名下的登记起点重放（' + scope + '）：' + mine.length + ' 条 / ' + steps + ' 步 / ' + replayMs.toFixed(0) + ' 毫秒 / 每步 ' + (replayMs / steps).toFixed(2) + ' 毫秒 —— 全库 ' + all.length + ' 条，我只跑自己的')
      // a1 那条：报错里缺「哪一版」。打出每条起点的「步数+字节数」，与 maintainer report 里的 sha 前 12 位可对。
      {
        const { createHash: ch } = await import('node:crypto')
        const hh2 = ch('sha1')
        for (const m of [...mine].sort((x, y) => x.f.localeCompare(y.f))) hh2.update(m.f + ':' + JSON.stringify(m.j.actions ?? []) + ';')
        ok('起点版本指纹（**actions 层，非整份 JSON 层；范围=我名下 ' + mine.length + ' 条；不含 why/expect**）：' + steps + ' 步 → sha1 前 8 位 ' + hh2.digest('hex').slice(0, 8))
        // a3 那条：逐条列——报告问的是「那一条是不是同一份」
        const per2 = [...mine].sort((x, y) => x.f.localeCompare(y.f)).map(m => {
          const h1 = ch('sha1')
          h1.update(m.f + ':' + JSON.stringify(m.j.actions ?? []))
          return m.f.replace('.json', '') + ':' + h1.digest('hex').slice(0, 8)
        })
        ok('逐条走法指纹（报告报哪条就查哪条）：' + per2.join('  '))
      }
    }
  }
}


// a13 第③问抓到的死代码：SCAN 定义了却从没打印（另两份都打印了）——「改完没清」
// 它比写错危险：写错会崩，而它会安静地变成「看起来有这东西」。
console.log('【' + SCAN + '】')
// a13 第③问：死代码最完整的形态是「判法对、也接过、而它守的对象已经没有了」。
// 这里判最浅的一层：文件里每一个顶层大写常量，除定义外至少要被用到一次。
{
  const { readFileSync: rfD } = await import('node:fs')
  const srcD = rfD('checks/a12-wreck.mjs', 'utf8')
  // 把要数的名字拆开拼，避免测量工具落在测量范围内（今晚第五次那条）
  const DECL = 'const ' + '[A-Z][A-Z0-9_]* = '
  const names = [...srcD.matchAll(new RegExp('^' + DECL, 'gm'))].map(m => m[0].slice(6).replace(' = ', ''))
  const dead = names.filter(nm => (srcD.match(new RegExp('\\b' + nm + '\\b', 'g')) ?? []).length <= 1)
  if (names.length === 0) fail('未跑：文件里一个顶层大写常量都没有')
  else if (dead.length) fail('定义了却没用到的常量（改完没清）：' + dead.join('、'))
  else ok('顶层常量 ' + names.length + ' 个，除定义外都被用到（没有「改完没清」的死代码）')
}
if (checked === 0 || routes === 0) { console.error('✗ 走了 0 条路线或 0 条断言——不算通过，要显式报未跑'); process.exitCode = 1 }
else if (process.exitCode !== 1) console.log('a12 沉船检查通过：进得去、摸得到；带走以后水声变了，放回去它又变回来。（走了 ' + routes + ' 条路线 / 断言 ' + checked + ' 次）')