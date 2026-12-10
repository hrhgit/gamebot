/*
 * a2 车队检查：八辆车怎么过桥、怎么过浅滩、以及玩家不管的时候它自己退回去。
 * 三条收场各走一遍，并且把铁料回到柳渡这件事走到阿尔玛那里。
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
  if (lineCount < 257) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥250）——' + (250 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (250 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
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
  const margin = selfLines.length - 257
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
  const start = readStart(process.cwd(), startId)
  let answer = respond({ op: 'new', seed: start.seed ?? 1 })
  const trail = []
  for (const act of start.actions ?? []) {
    const next = respond({ op: 'choose', state: answer.state, choice: act.choice, ...(act.actualOutcome && { outcome: act.actualOutcome }) })
    if (next.error) return { trail, error: '起点 ' + startId + '：' + next.error }
    trail.push(next); answer = next
  }
  return { answer, trail }
}
const changed = (trail, key) => trail.some(step => (step.changes ?? []).some(line => line.startsWith(key)))
const words = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? ''), ...(a.voices ?? []).map(v => v.text ?? '')]).join(' ')
const GET_THERE = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success', 'go:loc:road_north', 'go:loc:caravan_camp']

// 一：跟巨魔谈成，车队过桥，铁料回到柳渡
const bridge = play([...GET_THERE, 'open:char:barto', 'ask_stop', 'back', 'go:loc:stone_bridge', 'open:char:troll', 'pay_toll@success',
  'back', 'go:loc:caravan_camp', 'open:char:barto', 'lead_over_bridge',
  'back', 'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success',
  'go:loc:liudu_forge', 'go:loc:liudu_inn', 'go:loc:liudu_forge'])
if (bridge.error) fail('过桥这条路断了：' + bridge.error)
else {
  if (!changed(bridge.trail, 'fact:bridge_open')) fail('跟巨魔谈成了，桥却没开')
  else if (!changed(bridge.trail, 'fact:caravan_crossed_bridge')) fail('桥开了，车队却没有过桥')
  else if (!changed(bridge.trail, 'fact:iron_arrived')) fail('车队过桥了，铁料没有到')
  else if (!/铁料/.test(words(bridge.trail))) fail('铁料到了柳渡，但没有人说起它')
  else ok('谈下石桥 → 八辆车过桥 → 铁料到柳渡，阿尔玛的炉子重新烧起来')
}

// 二：把浅滩告诉巴托，车队从水里过
const ford = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success', 'go:loc:road_north', 'go:loc:caravan_camp',
  'open:char:barto', 'ask_stop', 'ask_cargo', 'ask_ride', 'tell_ford@success'])
if (ford.error) fail('浅滩这条路断了：' + ford.error)
else {
  if (!changed(ford.trail, 'fact:caravan_forded')) fail('说了浅滩，车队没有过河')
  if (!changed(ford.trail, 'fact:iron_arrived')) fail('车队过了浅滩，铁料没有到')
  if (!words(ford.trail)) fail('浅滩那条路线一拍正文都没读到（读错地方了？）')
  else if (!/车尾巴上给你留个位置/.test(words(ford.trail))) fail('巴托答应过让玩家搭车，却没有这句话')
  else ok('告诉巴托浅滩 → 八辆车涉水过河 → 铁料到了，他给玩家留了车尾的位置')
}

// 三：什么都不做，第二十二拍车队自己退回去，阿尔玛封炉
const idle = [...GET_THERE, 'open:char:barto', 'ask_stop', 'back']
for (let i = 0; i < 11; i++) idle.push('go:loc:road_north', 'go:loc:caravan_camp')
idle.push('go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success', 'go:loc:liudu_forge')
const gone = play(idle)
if (gone.error) fail('等到天黑这条路断了：' + gone.error)
else {
  if (!changed(gone.trail, 'fact:caravan_turned_back')) fail('二十多拍过去了，车队没有退')
  else if (!/今年就这样了/.test(words(gone.trail))) fail('车队退了，阿尔玛那里没有反应（后果没写到她那头）')
  else ok('不管 → 巴托把车倒回南边 → 铁料没到 → 阿尔玛封了炉子')
}
// 四：铁料到了以后，答应过替她看洛恩的人能从她那里拿到一枚护身牌
const parcel = play(['go:loc:liudu_forge', 'open:char:alma', 'ask_son', 'promise_son', 'back',
  'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'tell_ford@success', 'back',
  'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success',
  'go:loc:liudu_forge', 'open:char:alma', 'parcel'])
if (parcel.error) fail('铁料到了以后，护身牌这条路断了：' + parcel.error)
else {
  if (!changed(parcel.trail, 'holder:item:alma_parcel')) fail('铁料到了、也答应过看洛恩，却没有拿到给洛恩的护身牌')
  else if (!/带话|城里买的|捎/.test(words(parcel.trail))) fail('护身牌给了，但没有那句话')
  else ok('铁料到柳渡 + 答应过看洛恩 → 她打了一枚护身牌让你带给洛恩')
}
// 五：走到车阵能看见车；车队退了以后看见的是车辙
const camp = play([...GET_THERE, 'open:loc:caravan_camp', 'see_carts'])
if (camp.error) fail('车阵的地点菜单没挂上：' + camp.error)
else if (!/八辆车一辆顶着一辆|篷布被雨泡得发黑/.test(words(camp.trail))) fail('打开车阵没有八辆车的样子')
else ok('走到车阵能看清那八辆车（地点菜单已挂上）')

const goneCamp = play([...GET_THERE, 'open:loc:caravan_camp', 'see_carts', 'back', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:caravan_camp', 'open:loc:caravan_camp', 'see_ruts'])
if (goneCamp.error) fail('退车以后车阵的车辙看不了：' + goneCamp.error)
else if (!/车辙/.test(words(goneCamp.trail))) fail('退车以后车阵没有空坡的样子')
else ok('车队退了以后，坡下只剩车辙')

// 六：不先问巴托，直接付桥钱把车弄过去——收场后不许再出现「这八辆车怎么停在这儿」
const silent = play([...GET_THERE, 'go:loc:stone_bridge', 'open:char:troll', 'pay_toll@success', 'back',
  'go:loc:caravan_camp', 'open:char:barto', 'lead_over_bridge', 'back', 'open:char:barto'])
if (silent.error) fail('不先问巴托、直接付钱带车过桥这条路断了：' + silent.error)
else {
  const screen = respond({ op: 'choices', state: silent.answer.state })
  const ids = screen.choices.map(row => row.id)
  if (ids.includes('ask_stop')) fail('车都过桥了，巴托还在说「这八辆车怎么停在这儿」')
  else if (ids.includes('ask_cargo')) fail('车都过桥了，巴托还在叫人去问桥上的东西')
  else ok('不先问巴托也能把车弄过桥；过了以后他没有再说车堵在坡下')
}

// 七：车走了以后，车阵不该再说八辆车陷在泥里
const lateCamp = play([...GET_THERE, 'go:loc:stone_bridge', 'open:char:troll', 'pay_toll@success', 'back',
  'go:loc:caravan_camp', 'open:char:barto', 'lead_over_bridge', 'back', 'open:loc:caravan_camp'])
if (lateCamp.error) fail('过了桥以后打开车阵断了：' + lateCamp.error)
else {
  const ids = respond({ op: 'choices', state: lateCamp.answer.state }).choices.map(row => row.id)
  if (ids.includes('see_carts')) fail('车走了，车阵还给你看八辆车陷在泥里')
  else ok('车走了以后，车阵只给车辙')
}

// 八：整条承诺链——答应看洛恩 → 铁料到 → 拿到护身牌 → 进堡交给他 → 回来说给他娘听
const chain = play(['go:loc:liudu_forge', 'open:char:alma', 'ask_son', 'promise_son', 'back',
  'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'tell_ford@success', 'back',
  'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success',
  'go:loc:liudu_forge', 'open:char:alma', 'parcel', 'back',
  'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:castle_gate',
  'open:char:luoen', 'give_parcel', 'back',
  'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:east_landing',
  'open:loc:east_landing', 'wade_back@success', 'go:loc:liudu_forge', 'open:char:alma', 'word_from_luoen'])
if (chain.error) fail('承诺这条链断了：' + chain.error)
else {
  if (!changed(chain.trail, 'fact:parcel_delivered')) fail('护身牌没有交到洛恩手上')
  else if (!changed(chain.trail, 'fact:alma_heard_word')) fail('洛恩的话没有带回来')
  else if (!/三碗/.test(words(chain.trail))) fail('她没有听见「他一顿吃三碗」')
  else ok('答应看洛恩 → 铁料到 → 护身牌交给他 → 回来说给他娘听（整条链走通）')
}
// 九：答应过的车尾位置，到了王城还作数
const seat = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'ask_ride', 'tell_ford@success', 'back',
  'go:loc:stone_bridge', 'go:loc:silver_gate',
  ...Array.from({ length: 20 }, () => ['go:loc:castle_gate', 'go:loc:silver_gate']).flat(),
  'open:char:barto'])
if (seat.error) fail('进城以后找巴托这条路断了：' + seat.error)
else if (!/这个位置我给你留着/.test(words(seat.trail))) fail('到了王城，巴托没有提那个车尾的位置')
else ok('答应过的车尾位置，到银冠城还作数（他自己把车赶进城了）')
  const ride = respond({ op: 'choose', state: seat.answer.state, choice: 'ride_to_castle' })
  if (ride.error) fail('让他捎一段用不了：' + ride.error)
  else if (!(ride.changes ?? []).some(line => line.includes('place:player'))) fail('坐上他的车却没有挪地方')
  else ok('他真把人捎到了外庭门口（票不只是嘴上说说）')
// 十：浅滩那条路不是白帮的——巴托把省下的桥钱分你几枚
const paid = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'tell_ford@success', 'back', 'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto'])
if (paid.error) fail('浅滩过车这条线断了：' + paid.error)
else {
  if (!changed(paid.trail, 'fact:barto_paid_ford')) fail('车队过了浅滩，巴托没有分钱')
  else if (!changed(paid.trail, 'number:coins(player)')) fail('分钱没有真的加铜板')
  else if (!/桥钱省下了/.test(words(paid.trail))) fail('没有那句「桥钱省下了」')
  else ok('把浅滩告诉他、车过了河：巴托把省下的桥钱分你三枚（浅滩那条路不白走）')
}
// 十一：车走了以后，车阵边上不能再站着看车帮和马
const empty = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'tell_ford@success', 'back',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:loc:caravan_camp'])
if (empty.error) fail('车走以后回车阵这条路断了：' + empty.error)
else {
  const ids = respond({ op: 'choices', state: empty.answer.state }).choices.map(r => r.id)
  if (ids.includes('stand_by')) fail('车都走了，还能站在车边看车帮和马')
  else if (!ids.includes('stand_by_empty')) fail('车走了以后，车阵边上没有能站的地方')
  else ok('车走了以后，车阵边上换成「在空车辙边站一会儿」')
}
// 三向：早（还没谈成桥钱，过桥那项不该在）／当时（谈成后必须在）／晚（车过完以后不该在）
const tooEarly = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto'])
if (tooEarly.error) fail('到车阵这条路断了：' + tooEarly.error)
else {
  const ids = respond({ op: 'choices', state: tooEarly.answer.state }).choices.map(r => r.id)
  if (ids.includes('lead_over_bridge')) fail('还没跟桥上那个谈成，就能带车过桥（还不该在的出现了）')
  else ok('刚见到巴托、桥钱没谈 → lead_over_bridge 不在（还不该在的断言）')
}
const ready = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'back',
  'go:loc:stone_bridge', 'open:char:troll', 'pay_toll@success', 'back',
  'go:loc:caravan_camp', 'open:char:barto'])
if (ready.error) fail('谈成桥钱再回巴托这条路断了：' + ready.error)
else {
  const ids = respond({ op: 'choices', state: ready.answer.state }).choices.map(r => r.id)
  if (!ids.includes('lead_over_bridge')) fail('桥钱谈成了，巴托却没有「带车过桥」（该在的不在）')
  else ok('跟桥梁谈成 → 巴托那儿有 lead_over_bridge（该在的断言）')
}
// 换主扫描：巴托会说路上车多了（起点 caravan-after-regent 证这一件事）
const road = playFrom('caravan-after-regent', [])
if (road.error) fail('换主以后回坡下问巴托这条路断了：' + road.error)
else {
  if (!changed(road.trail, 'fact:barto_said_the_road')) fail('问他换主以后路上好不好走，barto_said_the_road 没写上')
  else if (!/这些天车多了/.test(words(road.trail))) fail('他答应了那句，但正文里没有「这些天车多了」')
  else ok('换主以后问巴托 → 「换谁我不知道，也不用知道。我只看路上车多不多。这些天车多了，税吏也回来了。」')
}
if (__n.bad === 0 && process.exitCode !== 1) console.log('a2 车队检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 车队检查【未通过】：' + (__n.bad || 1) + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + (__n.bad || 1) + '）——出口码 ' + (process.exitCode ?? 1) + '，别把这一屏读成通过')