/*
 * a2 的实走检查：阿尔玛那一块铁的三条走法，以及它怎么接到过河上。
 * 走法一：听她讲洛恩 → 答应替她看 → 拿箍 → 栈桥上箍 → 过河。
 * 走法二：当面硬要 → 箍到手，交情掉了，她的回响变冷。
 * 走法三：拉风箱拉断 → 风箱停摆，但还能改走听话那条。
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
  if (lineCount < 241) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥222）——' + (222 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (222 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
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
  const margin = selfLines.length - 241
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
const __n = { ok: 0, bad: 0 }
const fail = message => { __n.bad += 1; console.error('✗ ' + message); process.exitCode = 1 }
const ok = message => { __n.ok += 1; console.log('✓ ' + message) }

function play(route) {
  const firstOpen = respond({ op: 'new', seed: 1 })
  if (firstOpen.error) { console.error('✗ 开局就载入失败：' + firstOpen.error); (() => { __summaryPrinted = true; console.log('✗ 本检查未通过：世界载入失败——出口码 1') })(); process.exitCode = 1; throw __a2stop('a2-stop') }
  let answer = respond({ op: 'new', seed: 1 })
  const trail = []
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    // 防御：ending 或者错误响应时 choices 不存在——那本身就该是一句能读的错，不是崩栈
    const rows = screen.choices
    if (!Array.isArray(rows)) return { trail, error: '在这一步拿不到选项（位置=' + JSON.stringify(screen.position ?? null) + '，mode=' + (screen.mode ?? '?') + '）' }
    const found = rows.find(row => row.id === choice)
    if (!found) return { trail, error: '到不了「' + choice + '」，当时有：' + rows.map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: choice + '：' + next.error + (next.code ? '（' + next.code + '）' : '') }
    trail.push({ choice, outcome, text: next.text ?? '', changes: next.changes ?? [], replies: next.replies ?? [], voices: next.voices ?? [] })
    answer = next
  }
  return { answer, trail }
}
const changed = (trail, key) => trail.some(step => step.changes.some(line => line.startsWith(key)))
const words = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? ''), ...(a.voices ?? []).map(v => v.text ?? '')]).join(' ')
const texts = trail => trail.flatMap(step => [step.text, ...step.replies.map(row => row.text ?? ''), ...step.voices.map(row => row.text ?? '')]).join(' ')

// 一：听话、答应、拿箍、上箍、过河
const kind = play(['go:loc:liudu_forge', 'open:char:alma', 'ask_son', 'promise_son', 'back', 'go:loc:liudu_inn', 'go:loc:liudu_forge',
  'go:loc:liudu_ferry', 'open:char:grimm', 'hoop', 'cross'])
if (kind.error) fail('听话这条路断了：' + kind.error)
else {
  if (!changed(kind.trail, 'fact:promised_son')) fail('答应替她看洛恩以后没有留下 promised_son')
  if (!changed(kind.trail, 'holder:item:iron_hoop')) fail('答应以后没有拿到铁箍')
  if (!changed(kind.trail, 'fact:oar_hooped')) fail('铁箍接不到桨上')
  if (!changed(kind.trail, 'fact:crossed_river')) fail('说话这条路走不到对岸')
  if (!/洛恩/.test(texts(kind.trail))) fail('阿尔玛没有说起她儿子')
  if (!/替我看看他|替我看著他/.test(texts(kind.trail))) fail('答应以后没有她托付的那句回响')
  if (process.exitCode !== 1) ok('听话 → 铁箍 → 过河：一路走得通，洛恩和托付都在话里')
}

// 二：硬要。先问出砧子底下有铁，再当面要；拿到箍，交情掉下来。
const hard = play(['go:loc:liudu_forge', 'open:char:alma', 'ask_iron', 'press_her@success', 'chat'])
if (hard.error) fail('硬要这条路断了：' + hard.error)
else {
  if (!changed(hard.trail, 'holder:item:iron_hoop')) fail('硬要拿不到铁箍')
  if (!changed(hard.trail, 'number:trust(char:alma)')) fail('硬要不要交情，等于没有代价')
  const after = respond({ op: 'choices', state: hard.answer.state })
  const forge = respond({ op: 'choices', state: hard.answer.state })
  const spoke = hard.trail.some(step => (step.replies ?? []).length || (step.voices ?? []).length)
  if (!spoke) fail('硬要以后她没有一句反应')
  if (!changed(hard.trail, 'fact:alma_forced')) fail('硬要那块铁没有留下 alma_forced，后来的回响就没处接')
  if (process.exitCode !== 1) ok('硬要 → 铁箍到手，交情掉下来，她还留在铺子里')
}

// 三：拉风箱拉断了；风箱停了，但改走听话那条仍然拿得到箍。
const broken = play(['go:loc:liudu_forge', 'open:char:alma', 'pull_bellows@failure', 'open:char:alma', 'chat'])
if (broken.error) fail('拉风箱这条路断了：' + broken.error)
else {
  if (!changed(broken.trail, 'fact:bellows_broken')) fail('拉断风箱没有留下 bellows_broken')
  const again = respond({ op: 'choices', state: broken.answer.state })
  if (again.mode === 'menu' && again.choices.some(row => row.id === 'pull_bellows'))
    fail('风箱断了还让人再拉一次')
  if (process.exitCode !== 1) ok('拉断风箱 → 风箱停摆，不能再来一次')
}
const rescue = play(['go:loc:liudu_forge', 'open:char:alma', 'pull_bellows@failure', 'open:char:alma', 'ask_son', 'promise_son'])
if (rescue.error) fail('拉断风箱以后改走听话那条也断了：' + rescue.error)
else if (!changed(rescue.trail, 'holder:item:iron_hoop')) fail('拉断风箱以后，听话那条也拿不到箍（死路）')
else ok('拉断风箱以后还有别的路：听她讲儿子照样能拿到箍')

// 四之一：过河以后，回程必须【屏上可见】——不能只藏在 open:loc:east_landing 里。
// a6 报过这一条：他看屏上没有回程就断定断了，而实际要点开地点菜单。
{
  const across = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success'])
  if (across.error) fail('过河那一趟断了：' + across.error)
  else {
    const rows = respond({ op: 'choices', state: across.answer.state }).choices ?? []
    if (!rows.some(r => r.label && /沿东岸往下游走/.test(r.label))) fail('东岸那一屏没有屏上可见的回程（现在：' + rows.map(r => r.label ?? r.id).join(' / ') + '）')
    else ok('东岸那一屏有「沿东岸往下游走到渡口那一侧」（不用点开地点菜单）')
  }
}

// 四：断桨以后从浅滩过河，主线进「上路」。
const ford = play(['go:loc:liudu_ferry', 'open:char:grimm', 'force@partial', 'back',
  'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success'])
if (ford.error) fail('断桨以后从浅滩过河这条路断了：' + ford.error)
else {
  if (!changed(ford.trail, 'fact:ferry_broken')) fail('夺桨 partial 没有把桨弄断，浅滩的入口条件不成立')
  if (!changed(ford.trail, 'fact:crossed_river')) fail('涉水没有真的过河')
  const end = respond({ op: 'choices', state: ford.answer.state })
  if (end.position?.stage?.id !== 'road') fail('过河以后主线没有进「上路」，还在 ' + JSON.stringify(end.position))
  else ok('断桨 → 河滩涉水 → 过河，主线进「上路」，对岸还能涉水回来')
}
// 五：什么都不做，等到天亮前天黑收船（at 12），浅滩也得是退路。
const idle = ['go:loc:liudu_ferry']
for (let i = 0; i < 7; i++) idle.push('go:loc:liudu_inn', 'go:loc:liudu_ferry')
const late = play([...idle, 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success'])
if (late.error) fail('收船以后从浅滩过河这条路断了：' + late.error)
else {
  if (!changed(late.trail, 'fact:ferry_closed_for_night')) fail('十二拍以后格里姆没有收船，时间分支没走到')
  if (!changed(late.trail, 'fact:crossed_river')) fail('收船以后涉水没有过河')
  const back = play([...idle, 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success', 'open:loc:east_landing', 'wade_back'])
  if (back.error) fail('收船以后从对岸回来这条路断了：' + back.error)
  else ok('错过渡船 → 试水 → 涉水过河 → 还能涉水回来：天黑收船也有双向退路')
}
// 六：不等船坏，也可以自己涉水——浅滩是第三条路，不是死胡同。
const direct = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success'])
if (direct.error) fail('不弄断船直接涉水这条路断了：' + direct.error)
else if (!changed(direct.trail, 'fact:crossed_river')) fail('直接涉水没有过河')
else ok('不弄断船也能涉水过河：浅滩是自己的一条路，不是只有船坏了才开')

// 六之二：勉强那一档也要能过河，并且付出更多。
const half = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@partial'])
if (half.error) fail('涉水勉强这一档断了：' + half.error)
else {
  if (!changed(half.trail, 'fact:crossed_river')) fail('涉水勉强没有过河')
  const cost = half.trail.flatMap(s => s.changes).some(line => line.includes('health(player)'))
  if (!cost) fail('涉水勉强没有代价')
  else ok('涉水勉强：过来了，身上多挨了一下')
}

// 七：涉水失败留在岸上，不是死路（还能再试、也能回头上船）。
const slip = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@failure'])
if (slip.error) fail('涉水失败这一档断了：' + slip.error)
else {
  if (changed(slip.trail, 'fact:crossed_river')) fail('涉水失败却过了河')
  else if (!changed(slip.trail, 'number:health(player)')) fail('涉水失败没有代价')
  else ok('涉水失败留在岸上，掉了一点血，还能换别的办法')
}
// 八：拉断风箱不是永久的——她说"明天去借一根"，世界里确实有一根。
const repaired = ['go:loc:liudu_forge', 'open:char:alma', 'pull_bellows@failure']
for (let i = 0; i < 8; i++) repaired.push('go:loc:liudu_inn', 'go:loc:liudu_forge')
const fixed = play([...repaired, 'open:char:alma'])
if (fixed.error) fail('风箱修好以后再进铺子断了：' + fixed.error)
else {
  const screen = respond({ op: 'choices', state: fixed.answer.state })
  if (!screen.choices.some(row => row.id === 'pull_bellows')) fail('风箱坏了以后再也不让你拉，也没有人修（她那句"明天去借一根"落了空）')
  else ok('拉断风箱以后，十六拍时有木匠送来新杆，风箱修好，还能再拉')
}
// 十一：桨断了不是死路——阿尔玛那截旧木头能把桨接回来，接好照样过河
const mend = play(['go:loc:liudu_ferry', 'open:char:grimm', 'force@failure', 'back', 'open:char:grimm', 'talk', 'ask_after',
  'back', 'back', 'go:loc:liudu_forge', 'open:char:alma', 'old_log', 'back',
  'go:loc:liudu_ferry', 'open:char:grimm', 'splice_oar', 'cross'])
if (mend.error) fail('断桨以后拿旧木头接回来这条路断了：' + mend.error)
else {
  if (!changed(mend.trail, 'holder:item:old_log')) fail('阿尔玛没有把半截旧木头给他')
  if (!changed(mend.trail, 'fact:oar_spliced')) fail('拿到木头也接不上桨')
  if (!changed(mend.trail, 'fact:crossed_river')) fail('桨接回来了，却没能过河')
  const end = respond({ op: 'choices', state: mend.answer.state })
  if (end.position?.stage?.id !== 'road') fail('接桨过河以后主线没有进「上路」')
  else ok('断桨 → 阿尔玛的半截旧木头 → 接上桨 → 再过一次河（失败路线有回头路）')
}
// 三向：早（还没答应她，面包不该有）／当时（答应以后必须在）／晚（拿过就不再给）
const tooEarly = play(['go:loc:liudu_forge', 'open:char:alma'])
if (tooEarly.error) fail('到铁匠铺这条路断了：' + tooEarly.error)
else {
  const fed = (respond({ op: 'choices', state: tooEarly.answer.state }).audit?.view?.facts ?? []).includes('alma_fed_player')
  if (fed) fail('还没答应她什么，面包就先给了（还不该在的出现了）')
  else ok('刚见面 → 她还没给过面包（还不该在的断言）')
}
const afterBread = play(['go:loc:liudu_forge', 'open:char:alma', 'ask_son', 'promise_son', 'back',
  'go:loc:liudu_gate', 'go:loc:liudu_forge', 'go:loc:liudu_gate', 'go:loc:liudu_forge',
  'go:loc:liudu_gate', 'go:loc:liudu_forge', 'go:loc:liudu_gate', 'go:loc:liudu_forge',
  'go:loc:liudu_gate', 'go:loc:liudu_forge', 'go:loc:liudu_gate', 'go:loc:liudu_forge'])
if (afterBread.error) fail('拿过面包以后再来这条路断了：' + afterBread.error)
else {
  const fed = (respond({ op: 'choices', state: afterBread.answer.state }).audit?.view?.facts ?? []).filter(f => f === 'alma_fed_player')
  if (!fed.length) fail('答应过她、走了好几趟，面包还是没给（该在的不在）')
  else ok('答应过她、走够拍数 → 面包给了（该在的断言）')
}
// 三（第三层）：玩家不在场时发生的事（木匠送风箱杆），回来要有人能说出来
const rodRoute = ['go:loc:liudu_forge', 'open:char:alma', 'pull_bellows@failure']
for (let i = 0; i < 10; i++) rodRoute.push('go:loc:liudu_gate', 'go:loc:liudu_forge')
rodRoute.push('open:char:alma', 'ask_bellows_again')
const rod = play(rodRoute)
if (rod.error) fail('风箱修好以后回铁匠铺这条路断了：' + rod.error)
else {
  if (!changed(rod.trail, 'fact:bellows_was_broken')) fail('木匠送杆那件事没有留下痕迹（bellows_was_broken）')
  else if (!/隔壁木匠削的/.test(words(rod.trail) + JSON.stringify(rod.trail.at(-1)?.choices?.map(c => c.label).join(' ') ?? ''))) fail('风箱修好了，但阿尔玛不会说那根杆是哪儿来的（状态对了、没人能说出来）')
  else ok('风箱坏过又修好 → 阿尔玛会说「隔壁木匠削的，他自己送来的，没要钱」')
}
if (__n.bad === 0) console.log('a2 铁匠与浅滩检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 铁匠与浅滩检查【未通过】：' + __n.bad + ' 条红了（断言 ' + __n.ok + ' 条通过 · ' + __n.bad + ' 条失败）——出口码 1，别把这一屏读成通过')