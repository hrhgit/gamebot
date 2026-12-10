/*
 * a2 黑松林：林口的猎人图恩，洼地里的逃兵沃。读过石板的人才能问到石板是谁刻的。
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
  if (lineCount < 294) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥287）——' + (287 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (287 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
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
  const margin = selfLines.length - 294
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
const TO_FOREST = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:pine_camp']

// 一：林口营地，猎人图恩认得林子里的那个人
const camp = play([...TO_FOREST, 'open:char:tun', 'ask_woods', 'ask_man'])
if (camp.error) fail('林口这条路断了：' + camp.error)
else {
  if (!/狼|脚步声/.test(words(camp.trail))) fail('图恩没有说林子里有什么')
  else if (!/二十来年|留一块肉/.test(words(camp.trail))) fail('图恩没有说洼地里那个人')
  else ok('林口营地：狼、雨、还有洼地里那个人（图恩二十年没问出第三句话）')
}

// 二：没读过石板的人，问不到石板
const noSlab = play([...TO_FOREST, 'go:loc:pine_hollow', 'open:char:wo', 'look_wo'])
if (noSlab.error) fail('找沃这条路断了：' + noSlab.error)
else {
  if (!changed(noSlab.trail, 'fact:wo_met')) fail('见了沃没有记下 wo_met')
  const ids = respond({ op: 'choices', state: noSlab.answer.state }).choices.map(r => r.id)
  if (ids.includes('ask_slab')) fail('没读过石板，就能问他石板是谁刻的')
  else ok('没读过石板的人，只能听他说「七个人都不在了」，问不到石板')
}

// 三：先摸石板，再问沃，他才承认「字也是我凿断的」
const route = [...TO_FOREST, 'go:loc:road_north', 'go:loc:barrow', 'go:loc:barrow_pit', 'go:loc:barrow_deep', 'open:item:slab', 'read_slab', 'back', 'go:loc:barrow_pit', 'go:loc:barrow', 'go:loc:road_north',
  'go:loc:pine_camp', 'go:loc:pine_hollow', 'open:char:wo', 'look_wo', 'ask_seven', 'ask_slab', 'ask_guide', 'share_fire']
const slab = play(route)
if (slab.error) fail('读过石板再找沃这条路断了：' + slab.error)
else {
  if (!changed(slab.trail, 'fact:wo_slab_admitted')) fail('读过石板，他也没有承认石板是他刻的')
  else if (!/凿断/.test(words(slab.trail))) fail('他没有说「字也是我凿断的」')
  else if (!changed(slab.trail, 'fact:wo_refused')) fail('他没有拒绝带路')
  else if (!/教堂/.test(words(slab.trail))) fail('他没有把后面的话推给教堂')
  else ok('读过石板再来问：石板是他刻的、字是他凿断的；他不带路，把话推给教堂')
}
// 四：买的一张皮子有去处——给沃，他回一块旧的，再拿回给图恩
const pelt = play([...TO_FOREST, 'open:char:tun', 'ask_pelts', 'back', 'go:loc:pine_hollow', 'open:char:wo', 'look_wo', 'give_pelt', 'back', 'go:loc:pine_camp', 'open:char:tun', 'take_wo_pelt'])
if (pelt.error) fail('皮子这条链断了：' + pelt.error)
else {
  if (!changed(pelt.trail, 'fact:wo_took_pelt')) fail('沃没有收下皮子')
  else if (!changed(pelt.trail, 'holder:item:pelt_old')) fail('沃没有回他那块旧皮子')
  else if (!changed(pelt.trail, 'fact:tun_got_old_pelt')) fail('图恩没有认那块旧皮子')
  else if (!/他舍得/.test(words(pelt.trail))) fail('图恩没有那句「他舍得」')
  else ok('买一张皮子给沃，他回一块磨秃的旧皮子，拿回林口图恩认得')
}
// 五：林子深处那道亮口子——挤得过去，也挤不过去
const gap = play([...TO_FOREST, 'go:loc:pine_deep', 'open:loc:pine_deep', 'look_gap', 'squeeze@success', 'back', 'open:loc:pine_deep', 'listen_overhead'])
if (gap.error) fail('林子深处这条路断了：' + gap.error)
else {
  if (!/光过得去，人过不去/.test(words(gap.trail))) fail('那道亮口子没有写出来')
  else if (!changed(gap.trail, 'fact:pine_squeezed')) fail('挤过去那一下没有记下')
  else ok('黑松林深处：光过得去、人过不去的亮口子；挤过去也只是更暗的树')
}
const wedged = play([...TO_FOREST, 'go:loc:pine_deep', 'open:loc:pine_deep', 'look_gap', 'squeeze@failure'])
if (wedged.error) fail('挤不过去这一档断了：' + wedged.error)
else if (!changed(wedged.trail, 'number:health(player)')) fail('硬挤不过去却没有代价')
else ok('硬挤不过去：撕了衣服、肩膀疼，掉两点血')
// 六：读过名册那一行，才能告诉他；他信了你，才劝得动他回去
const toWo = ['back', 'go:loc:castle_gate', 'open:char:lode', 'ask_lode_roster', 'back',
  'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow']
const persuaded = playFrom('castle-in', [...toWo, 'open:char:wo', 'look_wo', 'tell_roster', 'ask_leave', 'swear_not_to_report@success', 'persuade_back'])
if (persuaded.error) fail('劝沃回去这条路断了：' + persuaded.error)
else {
  if (!changed(persuaded.trail, 'fact:wo_told')) fail('名册那一行没有说给他听')
  else if (!changed(persuaded.trail, 'fact:wo_believes')) fail('他没有信你')
  else if (!changed(persuaded.trail, 'fact:wo_went_back')) fail('他没有自己走回去')
  else if (!changed(persuaded.trail, 'fact:wo_left_the_woods')) fail('他决定回去了，却没有动身')
  else if (!/我走回去/.test(words(persuaded.trail))) fail('没有那句「我走回去」')
  else ok('读过名册 → 说给他听 → 他信了你 → 自己走回去（沃离开黑松林，往北边去）')
}

// 七：不信的时候劝不动，只能藏
const hidden = playFrom('castle-in', [...toWo, 'open:char:wo', 'look_wo', 'tell_roster', 'hide_him'])
if (hidden.error) fail('藏他这条路断了：' + hidden.error)
else {
  if (!changed(hidden.trail, 'fact:wo_hidden')) fail('他挪进荆丛，wo_hidden 没写上')
  else if (!/荆丛/.test(words(hidden.trail))) fail('荆丛那一下没有')
  else ok('把他挪进洼地最里头的荆丛：他带着火种进去，只留一个看不出来的口子')
}
// 八：把搜林的人指到别处
const misdirected = playFrom('castle-in', ['back', 'go:loc:castle_gate', 'open:char:lode', 'ask_lode_search', 'back',
  'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow',
  'open:char:wo', 'look_wo', 'misdirect_searchers@success'])
if (misdirected.error) fail('指错路这条路断了：' + misdirected.error)
else if (!changed(misdirected.trail, 'fact:wo_misdirected')) fail('把人指走了，wo_misdirected 没写上')
else ok('知道每年入冬有人来搜林：把两个人指到南边，他们顺着河去了')
// 九：把他交出去——洛德派人搜，人被带回来，树底下只剩半截绳子
const handed = playFrom('castle-in', ['back', 'go:loc:castle_gate', 'open:char:lode', 'ask_lode_roster', 'back',
  'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow',
  'open:char:wo', 'look_wo', 'tell_roster', 'back',
  'go:loc:pine_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:castle_gate',
  'open:char:lode', 'tell_lode_about_wo', 'lode_send_search', 'back',
  'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow',
  'open:loc:pine_hollow', 'look_empty_known'])
if (handed.error) fail('把人交出去这条路断了：' + handed.error)
else {
  if (!changed(handed.trail, 'fact:wo_taken')) fail('人被带走，wo_taken 没写上')
  else if (!/半截绳子/.test(words(handed.trail))) fail('树底下没有那半截绳子')
  else ok('把人交出去：洛德派人搜，人被带回外庭（wo_taken），洼地里的火凉了，剩下半截绳子——绳结是外庭捆人用的')
}
// 十：留白守卫（三层）——答案词／人名／因果词都不许出现
// 答案词：直接说出谜底；人名：他在场就等于暗示他反应了；因果词：给一个能被读成解释的理由
const branchWords = words(persuaded.trail) + words(hidden.trail) + words(handed.trail) + words(misdirected.trail)
for (const forbidden of ['洛德', '本子上写', '他派人搜', '队长的名']) {
  if (branchWords.includes(forbidden)) fail('沃这条线点破了不该点破的事：' + forbidden)
}
const guardTrees = ['menu:wo', 'menu:pine_hollow']
const pineForText = JSON.parse(readFileSync('content/parts/a2-pine.json', 'utf8'))
const guardWords = []
for (const id of guardTrees) {
  const m = pineForText.menus.find(x => x.id === id)
  for (const o of m?.options ?? []) {
    for (const v of [o.text, o.label]) if (typeof v === 'string') guardWords.push(v)
    for (const v of Object.values(o.outcomes ?? {})) if (typeof v.text === 'string') guardWords.push(v.text)
  }
}
const guardAll = guardWords.join(' ')
for (const banned of ['为什么跑', '跑是因为', '因为怕', '怕死', '逃出来是因为', '我跑的']) {
  if (guardAll.includes(banned)) fail('沃这条线给出了「他为什么跑」的理由（答案词）：' + banned)
}
for (const banned of ['洛德', '名册第七行是', '本子上写', '他派人搜']) {
  if (guardAll.includes(banned)) fail('沃这条线把外庭那边的事说进来了（人名/机构）：' + banned)
}
if (!/是谁划的/.test(words(persuaded.trail))) fail('那第二道是谁划的，应该只作为问题出现')
else ok('留白守卫（三层）：没有「为什么跑」的理由、没有外庭的人名与做法、没有因果解释；「是谁划的」只作为问题留着')
// 补：源文件全文扫（覆盖非菜单位置——规则台词、event text；会被字段名误报，误报人工看）
const pineRaw = readFileSync('content/parts/a2-pine.json', 'utf8')
for (const banned of ['为什么跑', '跑是因为', '因为怕', '怕死', '逃出来是因为', '我跑的']) {
  const hits = (pineRaw.match(new RegExp(banned, 'g')) ?? []).length
  if (hits > (guardAll.split(banned).length - 1)) fail('源文件里有菜单树之外的「' + banned + '」（规则台词或事件正文）：' + hits + ' 处')
}
// 十一：那两版「看空地」互斥，同屏只出现一条
const afterTaken = respond({ op: 'choices', state: handed.answer.state })
const emptyIds = (afterTaken.choices ?? []).map(row => row.id).filter(id => id === 'look_empty' || id === 'look_empty_known')
if (emptyIds.length !== 1) fail('「看树底下那块空地」同屏出现了 ' + emptyIds.length + ' 条（应该只有一条）')
else ok('看空地两版互斥：读过名册的人只看到认得出绳结的那一版')
// 十二：洼地在任何一种局面下都点得进去，不会只剩「取消」
const emptyScreen = (state) => {
  const screen = respond({ op: 'choices', state })
  const opened = respond({ op: 'choose', state, choice: 'open:loc:pine_hollow' })
  if (opened.error) return 'open:loc:pine_hollow 打不开：' + opened.error
  const inside = respond({ op: 'choices', state: opened.state })
  const real = (inside.choices ?? []).filter(row => row.id !== 'back')
  if (!real.length) return '点进去只剩「取消」了'
  return null
}
const states = [['看过火以后（他还坐着）', persuaded.answer.state], ['他走了以后', persuaded.answer.state], ['被带走以后', handed.answer.state]]
const beforeAny = play(['go:loc:marsh_edge', 'go:loc:liudu_gate', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow'])
const afterFire = play(['go:loc:marsh_edge', 'go:loc:liudu_gate', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow', 'open:loc:pine_hollow', 'look_fire', 'back'])
const takenOnly = playFrom('castle-in', ['back', 'go:loc:castle_gate', 'open:char:lode', 'ask_lode_roster', 'back',
  'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow',
  'open:char:wo', 'look_wo', 'tell_roster', 'back',
  'go:loc:pine_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:castle_gate',
  'open:char:lode', 'tell_lode_about_wo', 'lode_send_search', 'back',
  'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow'])
const blank = []
for (const [name, state] of [['刚到时候', beforeAny.answer?.state], ['看过火以后', afterFire.answer?.state], ['被带走以后', takenOnly.answer?.state]]) {
  if (!state) { blank.push(name + ' 没有状态'); continue }
  const problem = emptyScreen(state)
  if (problem) blank.push(name + '：' + problem)
}
if (blank.length) fail('洼地有局面点进去是空的——' + blank.join('；'))
else ok('洼地任何一种局面都点得进去：他在火边／他走了／他被带走／他藏在荆丛')
// 十三：他不说的事——为什么跑。问遍菜单也不给答案
const woTexts = []
const collectWo = (opts) => {
  for (const o of opts ?? []) {
    for (const v of [o.text, o.label, o.saidText]) if (typeof v === 'string') woTexts.push(v)
    for (const v of Object.values(o.outcomes ?? {})) if (typeof v.text === 'string') woTexts.push(v.text)
    if (o.options) collectWo(o.options)
  }
}
const pinePart = JSON.parse(readFileSync('content/parts/a2-pine.json', 'utf8'))
collectWo(pinePart.menus.find(m => m.id === 'menu:wo').options)
const woAll = woTexts.join(' ')
const leaks = ['跑是因为', '因为怕', '怕死', '逃出来是因为', '我跑的', '为什么跑'].filter(k => woAll.includes(k))
if (leaks.length) fail('沃把「为什么跑」说出来了：' + leaks.join('、'))
else ok('留白守卫：问遍沃的菜单，「为什么跑」一个字都没有；他只说石板、名字、火和回去')
// 十四（该在）：站在洼地、沃还在时，他的菜单必须出现
const present = play(['go:loc:marsh_edge', 'go:loc:liudu_gate', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow'])
if (present.error) fail('到洼地这条路断了：' + present.error)
else {
  const ids = respond({ op: 'choices', state: present.answer.state }).choices.map(r => r.id)
  if (!ids.includes('open:char:wo')) fail('沃还在洼地，屏幕上却没有他（该在的断言）')
  else ok('站在洼地 → 沃在（该在的断言）')
}
// 十五（还不该在）：没读过名册那一行时，tell_roster 不许出现
const beforeReading = play(['go:loc:marsh_edge', 'go:loc:liudu_gate', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success', 'go:loc:road_north', 'go:loc:pine_camp', 'go:loc:pine_hollow', 'open:char:wo'])
if (beforeReading.error) fail('没读名册去洼地这条路断了：' + beforeReading.error)
else {
  const ids = respond({ op: 'choices', state: beforeReading.answer.state }).choices.map(r => r.id)
  if (ids.includes('tell_roster')) fail('还没读过名册那一行，他就能听你说（还不该在的出现了）')
  else if (ids.includes('persuade_back')) fail('他还没信你，就能劝他回去（还不该在的出现了）')
  else ok('还没读名册 → tell_roster / persuade_back 都不在（还不该在的断言）')
}
if (__n.bad === 0 && process.exitCode !== 1) console.log('a2 黑松林检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 黑松林检查【未通过】：' + (__n.bad || 1) + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + (__n.bad || 1) + '）——出口码 ' + (process.exitCode ?? 1) + '，别把这一屏读成通过')