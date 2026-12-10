/*
 * 核实「柳渡的井台」这条线：两条收场由不同选择造成；
 * 下井要先有绳子（老周或玛尔塔），当面揭穿要先有目击或她儿子的事；
 * 老周天亮走（at:18）以后，迟到的玩家照样能用玛尔塔的晾衣绳把井清出来。
 */
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { openGame, openRegistered, choose } from './kit/index.mjs'
import { writeSync } from 'node:fs'

// a9 ①：失败时也要有一句总结——否则读者看到的是「这一行没出现」，而不是「他失败了」。
// 用 exit 事件保证任何退出路径（含 assert 抛出的未捕获异常）都打这一句。
process.on('exit', code => { if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / AssertionError 是真的，别把这一屏读成通过') })
// 兜底之外的兜底：exit 事件在未捕获异常时会跑（实测三条路都跑），但如果哪天默认行为变了，uncaughtException 是更早的一站。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 置失败 + 退出。否则崩溃会变成 exit 0。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 退出。
// 而栈要用 fs.writeSync 同步写——console.error 后紧跟 process.exit 会把缓冲丢掉（实测）。
process.on('uncaughtException', error => {
  // a9 ⑦：两句话合成一次写入——stderr 和 stdout 是两条流，各自的顺序有保证、它们之间的顺序没有。
  // 一次 writeSync 内部不会被打断，所以读者看到的顺序就是这里写的顺序。
  try {
    const stack = error && error.stack ? String(error.stack) : String(error)
    // a21 ③：栈是线索，位置是现状——把第一处 at …:行:列 单独拎出来放在最前。
    const where = (stack.match(/\(?([^()\s]+:\d+:\d+)\)?/) ?? [])[1]
    writeSync(2, '✗ 抛错位置：' + (where ?? '（栈里取不到行号）') + '\n'
      + stack + '\n'
      + '✗ 上面这一处抛错之后的节全部没有执行——不是它们通过了，是这一支在抛错处就结束了。\n')
  } catch {}
  process.exitCode = 1  // 让进程自然退出：没有「早退」这个状态
})


// 自锚：写在开头（截断砍的是尾部）。它自己盯着自己——余量涨到最小节那么大时报出建议值，不用人调。
// 【职责只有一条】护「本检查文件自己」的行数形状：低于下限 = 被截断；余量 >= 最小节 = 阈值过期。
// 【它不护内容文件】分件被截断的闸是引擎载入那一刻的 JSON.parse。2026-12-02 抽验：把 a3-bank.json
// 截掉 30% -> 先响的是「公开接口拒绝 new · 不是合法 JSON」，我这 15 支自锚一支都没响。
{
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = source.split('\n')
  const own = rows.length
  const floor = 262
  // 最小的一节有多少行（按 // 一、二、三… 分节标题的间距自己算）
  const marks = []
  rows.forEach((row, i) => { if (/^\/\/ [一二三四五六七八九十]/.test(row.trim())) marks.push(i) })
  const gaps = marks.slice(1).map((row, i) => row - marks[i])
  // a11：标题紧挨标题的是排版，不是节——只算「真的有正文」的那一段（间隙 ≥ 3 行）
  const real = gaps.filter(n => n >= 3)
  // a8：真删掉一整节只少 (间距 − 1) 行（切片边界落在下一个标题上），所以最小可删行数要减 1
  const minGap = real.length ? Math.min(...real) - 1 : 0
  // a18：行数 < 下限有两种真因（真截断 / 下限被调高），按差得多少分开说。
  if (own < floor) {
    const shortfall = floor - own
    const why = (minGap > 0 && shortfall <= minGap)
      ? '更可能是下限过期（差得比最小的一节还少）——把下限调到 ' + own + ' 附近'
      : '文件可能被截断（差得超过最小的一节）——先恢复内容，再谈下限'
    throw new Error('自锚：本文件只剩 ' + own + ' 行（下限 ' + floor + '）——' + why)
  }
  const margin = own - floor
  if (minGap && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' ≥ 最小的一节 ' + minGap + '。说明文件比阈值长了 ' + margin + ' 行以上，而判据要求余量小于 ' + minGap + '。')
    console.error('  解一（默认）：把下限提到 ' + (own - minGap + 1) + ' 行；')
    console.error('  解二：若刚删过一节、或本次就是要缩短文件，那下限保持不动，但必须写明「为什么余量可以 ≥ 最小节」。')
    throw new Error('自锚失效')  // 抛而不早退：stdout 不会丢，且这一支真的停住
  }
}

const api = await openGame()
const view = position => position.menu.audit.view
const pick = (position, id) => {
  const option = position.menu.choices.find(row => row.id === id)
  assert.ok(option, `找不到选项 ${id}`)
  return option
}
const go = async (position, ids) => {
  for (const id of ids) position = await choose(api, position, pick(position, id))
  return position
}

// 一、看过断口，直接把井台钉死
// 反方向先验一次：井还没钉死、他还没走的时候，请他留下清井这一项应当存在。
// 「该在」一条 + 第三向「还不该在的时候不许在」：
// ① 还没发现水坏了 → 不许有 ask_stay；② 发现了、井还没钉死 → 必须有。
let beforeSeal = (await openRegistered(api, 'well')).position
beforeSeal = await go(beforeSeal, ['back', 'go:char:old_zhou', 'open:char:old_zhou', 'talk'])
assert.ok(!beforeSeal.menu.choices.some(row => row.id === 'ask_stay'), '还不知道水坏了的时候，不该能请他留下清井（第三向）')
beforeSeal = (await openRegistered(api, 'well')).position
beforeSeal = await go(beforeSeal, ['take_rope'])
if (beforeSeal.menu.mode !== 'walk') beforeSeal = await go(beforeSeal, ['back'])
beforeSeal = await go(beforeSeal, ['open:loc:liudu_well', 'draw_water'])
assert.ok(view(beforeSeal).knownThings.includes('water_turned_bad'), '打过一桶水应知道水坏了')
if (beforeSeal.menu.mode !== 'walk') beforeSeal = await go(beforeSeal, ['back'])
beforeSeal = await go(beforeSeal, ['go:char:old_zhou', 'open:char:old_zhou', 'talk'])
assert.ok(beforeSeal.menu.choices.some(row => row.id === 'ask_stay'), '知道水坏了、井还没钉死时，应该能请他留下清井（该在的一条）')
assert.ok(beforeSeal.menu.choices.some(row => row.id === 'borrow_rope'), '知道水坏了、井还没钉死时，应该能借他清井的绳子（该在的一条）')

let sealed = (await openRegistered(api, 'well')).position
sealed = await go(sealed, ['take_rope', 'seal_well'])
assert.ok(view(sealed).facts.includes('well_sealed'), '钉死井台应写入收场 well_sealed')
const sealedZhou = await go(sealed, ['back', 'go:loc:liudu_gate', 'open:char:old_zhou', 'talk'])
assert.ok(!sealedZhou.menu.choices.some(row => row.id === 'ask_stay'), '井已钉死，不该还能请他留下清井')
assert.ok(sealedZhou.menu.choices.some(row => row.id === 'chat_zhou'), '井钉死以后，老周仍该能闲聊（该在的一条）')
const drySquare = await go(sealedZhou, ['back', 'back', 'go:loc:liudu_square', 'open:loc:liudu_square', 'watch_dry'])
assert.ok(view(drySquare).facts.includes('square_dry_seen'), '钉死以后广场上应只剩一只空碗')
assert.ok(!sealed.menu.choices.some(row => row.id === 'descend'), '钉死以后不该还能下去')

// 二、揭穿要有凭据；下井要有绳子
let water = (await openRegistered(api, 'well')).position
assert.ok(!water.menu.choices.some(row => row.id === 'descend'), '还没揭穿、也没绳子时不该能下井')
water = await go(water, ['take_rope', 'back', 'open:char:lian', 'talk'])
assert.ok(!water.menu.choices.some(row => row.id === 'show_rope'), '没有目击也没有她儿子的事，不该能当面揭穿')
water = await go(water, ['ask_water', 'ask_son'])
assert.ok(water.menu.choices.some(row => row.id === 'show_rope'), '听她说过儿子的事以后，应该能当面揭穿（该在的一条）')
water = await go(water, ['show_rope'])
assert.ok(view(water).facts.includes('lian_confessed'), '说出来以后她该承认')
water = await go(water, ['back', 'back', 'open:loc:liudu_well'])
assert.ok(!water.menu.choices.some(row => row.id === 'descend'), '还没有绳子时不该能下井')
water = await go(water, ['back', 'go:loc:liudu_inn', 'open:char:marta', 'talk', 'borrow_marta_line', 'back', 'back', 'go:loc:liudu_well', 'open:loc:liudu_well'])
assert.ok(water.menu.choices.some(row => row.id === 'descend'), '借到绳子以后应能下井')
water = await choose(api, water, pick(water, 'descend'), 'success')
assert.ok(view(water).facts.includes('well_water_back'), '下井成功应写入收场 well_water_back')
const wetSquare = await go(water, ['back', 'go:loc:liudu_square', 'open:loc:liudu_square', 'watch_water'])
assert.ok(view(wetSquare).facts.includes('square_water_seen'), '清井以后广场中间应有两桶水')

// 三、老周走了以后（at:18），迟到的玩家还是能把井清出来
let late = (await openRegistered(api, 'well')).position
late = await go(late, ['take_rope', 'back', 'open:char:lian', 'talk', 'ask_water', 'ask_son', 'show_rope', 'back', 'back'])
let lateTicks = 0
for (let step = 0; step < 14; step++) {
  const choices = late.menu.choices
  const door = choices.find(row => row.id === 'go:loc:liudu_gate') ?? choices.find(row => row.id === 'go:loc:liudu_well')
  if (!door) break
  late = await choose(api, late, door)
  lateTicks++
}
// a18 ⑤：先断言「我真的走了」——0 步时下面「他应已经走了」的报错不指向真因
assert.ok(lateTicks > 0, `这一段没走动（${lateTicks} 步）——后面「老周应已经走了」的报错不指向真因`)
const lateView = view(late)
assert.ok(lateView.facts.includes('zhou_left'), '第十八拍以后老周应已经走了')
assert.ok(lateView.facts.includes('lian_hurt'), '她说过以后，第十四拍应自己下井把手弄伤')
late = await go(late, ['go:loc:liudu_inn', 'open:char:marta', 'talk', 'borrow_marta_line', 'back', 'back', 'go:loc:liudu_well', 'open:loc:liudu_well'])
late = await choose(api, late, pick(late, 'descend'), 'partial')
assert.ok(view(late).facts.includes('well_water_back'), '老周走以后，玛尔塔的绳子照样能把井清出来')


// 三·七、她自己下井那一下：那句话要能问到，且她说的是「井底的东西在动」，不是「我下不去」
// （a3 的大纲 missing 一直挂着「at:14 那一下的台词位置要玩家实走确认」——这一段就是那一步）
// 这一段用一条独立的路线：她承认以后把拍数推到 14，再回井台问她胳膊
let hurtPos = (await openRegistered(api, 'well')).position
hurtPos = await go(hurtPos, ['take_rope'])
if (hurtPos.menu.mode !== 'walk') hurtPos = await go(hurtPos, ['back'])
hurtPos = await go(hurtPos, ['open:char:lian', 'talk', 'ask_water', 'ask_son', 'show_rope'])
while (hurtPos.menu.mode !== 'walk' && hurtPos.menu.choices.some(row => row.id === 'back')) hurtPos = await choose(api, hurtPos, pick(hurtPos, 'back'))
for (let tick = 0; tick < 14 && !view(hurtPos).facts.includes('lian_hurt'); tick++) {
  const road = hurtPos.menu.choices.find(row => row.id.startsWith('go:') || row.kind === 'walk')
  if (!road) break
  hurtPos = await choose(api, hurtPos, road)
}
if (hurtPos.menu.mode !== 'walk' && hurtPos.menu.choices.some(row => row.id === 'back')) hurtPos = await choose(api, hurtPos, pick(hurtPos, 'back'))
const hurtAsk = await go(hurtPos, ['go:loc:liudu_well', 'open:char:lian', 'talk'])
assert.ok(hurtAsk.menu.choices.some(row => row.id === 'ask_hurt'), '她伤过以后，该能问她胳膊怎么了（该在的一条）')
const hurtReply = await choose(api, hurtAsk, pick(hurtAsk, 'ask_hurt'))
const hurtSaid = (hurtReply.record?.replies ?? []).map(row => row.text).join('')
assert.ok(hurtSaid.length > 0, '没读到回话（先确认这一拍真的有人开口）')
assert.match(hurtSaid, /自己结了个套子/, '她该说得出是自己结的套子——那是她的性子，不是意外')
assert.match(hurtSaid, /白的/, '她该说得出井底那个东西是白的（这是她下去换来的，别人给不出）')
assert.ok(!/你帮我|帮我下去|求你/.test(hurtSaid), '她不许开口求人——她说过「你忙你的，我够得着」')

// 三·五、只有她儿子的事是推断；有目击时才是明确指认
let witness = (await openRegistered(api, 'well')).position
witness = await go(witness, ['take_rope', 'back', 'go:loc:liudu_gate', 'open:char:tidy', 'talk', 'ask_well_night', 'back', 'back', 'go:loc:liudu_well', 'open:char:lian', 'talk'])
assert.ok(!witness.menu.choices.some(row => row.id === 'show_rope'), '有目击时不该还走推断那一版')
assert.ok(witness.menu.choices.some(row => row.id === 'show_rope_witness'), '有目击时应有明确指认')
witness = await go(witness, ['show_rope_witness'])
assert.ok(view(witness).facts.includes('lian_confessed'), '目击指认以后她该承认')

// 三·六、井清出来以后，老周不再借「清井」的绳子
let zhou = await go(water, ['back', 'go:loc:liudu_gate', 'open:char:old_zhou', 'talk'])
assert.ok(!zhou.menu.choices.some(row => row.id === 'borrow_rope'), '井已经清出来，不该还能借清井的绳子')
assert.ok(!zhou.menu.choices.some(row => row.id === 'ask_stay'), '井已经清出来，不该还能请他留下清井')

// 四、两种收场在客栈里说得出差别
const replyOf = position => {
  const said = (position.record.replies ?? []).map(row => row.text).join('\n')
  assert.ok(said.length > 0, '没读到回话（先确认这一拍真的有人开口，再判内容）')
  return said
}
const cleanTalk = await go(water, ['back', 'go:loc:liudu_inn', 'open:char:marta', 'talk', 'ask_water_now'])
const sealedTalk = await go(sealed, ['back', 'go:loc:liudu_inn', 'open:char:marta', 'talk', 'ask_water_now'])
assert.match(replyOf(cleanTalk), /水是甜的/, '清井以后玛尔塔应说水是甜的')
assert.match(replyOf(sealedTalk), /河里的水/, '钉死以后玛尔塔应说用的是河水')
assert.notEqual(replyOf(cleanTalk), replyOf(sealedTalk), '两种收场在客栈里要说得出差别')

// a25 那条：`now` 无人见证地落下以后，要有一处事后读物接住它——否则那个收场只存在于状态里。
// 五条容器全扫（menus / rules / entities / items / places）——我第一版漏了 rules，扫出三个假 0。
// 判据的边界（a25 补）：收场/世界事实需要读者；「看见」标记不需要，它的痕迹是那一拍送出的话。
const containersOf = part => ({ menus: part.menus, rules: part.rules, entities: part.entities, items: part.items, places: part.places })
const ownParts = ['a3-women', 'a3-well', 'a3-door', 'a3-lake', 'a3-ledger', 'a3-priest', 'a3-bank', 'a3-carter', 'a3-bundle', 'a3-square', 'a3-name']
  .map(name => ({ name, part: JSON.parse(readFileSync('content/parts/' + name + '.json', 'utf8')) }))
// a25 的「幽灵键」正控：让「0 命中」有意义——同一个扫法对不存在的键必须报 0，
// 否则「扫到 0 个读者」和「扫法坏了」在输出上一样。这条不动内容，比插入→红→恢复便宜。
const countReaders = fact => {
  let total = 0
  for (const { part: other } of ownParts) {
    const visit = node => {
      if (Array.isArray(node)) return node.forEach(visit)
      if (!node || typeof node !== 'object') return
      if (node.fact === fact || node.knows === fact) total++
      for (const value of Object.values(node)) if (value && typeof value === 'object') visit(value)
    }
    visit(containersOf(other))
  }
  return total
}
assert.equal(countReaders('a3_ghost_key_nobody_writes'), 0,
  '幽灵键应当 0 命中——不为 0 说明这个扫法对什么都报，下面的「有读者」也就不作数')
assert.ok(countReaders('zhou_left') > 0, '正控：zhou_left 确实有读者（扫法没坏）')
const wellPart = ownParts.find(row => row.name === 'a3-well').part
for (const event of wellPart.events ?? []) {
  for (const step of event.then ?? []) {
    for (const change of step.changes ?? []) {
      if (!change.now) continue
      const fact = change.now
      let readers = 0
      for (const { part: other } of ownParts) {
        const visit = (node, isSelf) => {
          if (Array.isArray(node)) return node.forEach(row => visit(row, isSelf))
          if (!node || typeof node !== 'object') return
          if ((node.fact === fact || node.knows === fact) && !isSelf) readers++
          for (const value of Object.values(node)) if (value && typeof value === 'object') visit(value, isSelf || node.id === event.id)
        }
        visit(containersOf(other), false)
      }
      assert.ok(readers > 0, `事件 ${event.id} 写下的 ${fact} 没有任何读者——这个收场只存在于状态里，玩家读不回来`)
    }
  }
}
// 九、老周走的车停在官道北头：车上绑的东西、车辕上的名字、车帮那根绳
{
  let cart = (await openRegistered(api, 'well')).position
  while (cart.menu.mode !== 'walk' && cart.menu.choices.some(row => row.id === 'back')) cart = await choose(api, cart, pick(cart, 'back'))
  let ticks = 0
  for (let i = 0; i < 25; i++) {
    const door = cart.menu.choices.find(row => row.id === 'go:loc:liudu_well') ?? cart.menu.choices.find(row => row.id === 'go:loc:liudu_gate')
    if (!door) break
    cart = await choose(api, cart, door)
    ticks++
    if (view(cart).facts.includes('zhou_left')) break
  }
  assert.ok(ticks > 0, `这一段没走动（${ticks} 步）——后面「车该在官道北头」的报错不指向真因`)
  assert.ok(view(cart).facts.includes('zhou_left'), '走到第十八拍老周应已经走了')
  assert.equal(view(cart).places['item:old_zhou_cart'], 'loc:road_north', '他走的时候车跟着走了')
  cart = await go(cart, ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade', 'go:loc:road_north', 'open:item:old_zhou_cart'])
  assert.ok(cart.menu.choices.some(row => row.id === 'look_load'), '官道北头该能看车上绑的东西')
  const loadSeen = await choose(api, cart, pick(cart, 'look_load'))
  const loadText = loadSeen.record?.text ?? ''
  assert.ok(loadText.length > 0, '这一屏是观察项（look_load），该有正文却没读到')
  assert.match(loadText, /车辕上刻着别人的名字/, '旁白该说出车是借的——那是他还不回来的东西')
  assert.ok(view(loadSeen).knownThings.includes('zhou_cart_load'), '看过以后应记下 zhou_cart_load')
  assert.ok(!loadSeen.menu.choices.some(row => row.id === 'look_load'), '看过一次就该收起')
  assert.ok(loadSeen.menu.choices.some(row => row.id === 'look_yoke_name'), '看完车上东西以后，该能看车辕上的名字')
  assert.ok(loadSeen.menu.choices.some(row => row.id === 'look_rope_knot'), '该能摸车帮上那根绳的结')
  const knotSeen = await choose(api, loadSeen, pick(loadSeen, 'look_rope_knot'))
  assert.match(knotSeen.record?.text ?? '', /路上不会松/, '那根绳要写出「这样系路上不会松」——他准备走远')
}
console.log('井台：钉死（well_sealed）与清井（well_water_back）由不同选择造成；揭穿要凭据、下井要绳子；老周天亮走了以后，迟到的玩家仍能清井收场；两种收场在广场上各有一屏；井收场以后老周不再答应留下清井。')