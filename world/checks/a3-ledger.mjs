/*
 * 核实「一页账」：佩尔的簿子最后那页被撕掉，四收场各有不同后果——
 * 保田（村子拿到免对账的纸，老周的车不走）、卖田（簿子交给总管）、
 * 拖（补一页，上面不认，第六十拍田照样归总管）、收手（他自己包起簿子）。
 */
import assert from 'node:assert/strict'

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
  const floor = 235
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
import { openGame, openRegistered, choose } from './kit/index.mjs'

const api = await openGame()
const view = position => position.menu.audit.view
const pick = (position, id) => {
  const option = position.menu.choices.find(row => row.id === id)
  assert.ok(option, `找不到选项 ${id}：${position.menu.choices.map(row => row.id).join('、')}`)
  return option
}
const go = async (position, ids) => {
  for (const id of ids) position = await choose(api, position, pick(position, id))
  return position
}
const walk = async (position, steps) => {
  while (position.menu.mode !== 'walk' && position.menu.choices.some(row => row.id === 'back'))
    position = await choose(api, position, pick(position, 'back'))
  for (let index = 0; index < steps; index++) {
    const door = position.menu.choices.find(row => row.id === 'go:loc:liudu_gate')
      ?? position.menu.choices.find(row => row.id === 'go:loc:liudu_ferry')
    if (!door) break
    position = await choose(api, position, door)
  }
  return position
}

const entry = (await openRegistered(api, 'peer')).position
assert.ok(view(entry).knownThings.includes('peer_paper'), '入口应已经翻到那张折成四折的纸')

// 一、保田
let kept = await go(entry, ['keep_fields'])
assert.ok(view(kept).facts.includes('fields_kept'), '当众念纸应写入收场 fields_kept')
kept = await walk(kept, 20)
assert.notEqual(view(kept).places['char:old_zhou'], 'loc:road_north', '田保住了，老周的车不该走')

// 二、卖田
const sold = await go(entry, ['sell_ledger'])
assert.ok(view(sold).facts.includes('fields_to_regent'), '把簿子交给总管应写入 fields_to_regent')

// 三、拖
let delayed = await go(entry, ['delay'])
assert.ok(view(delayed).facts.includes('fields_delayed'), '给纸墨钱应写入 fields_delayed')
delayed = await walk(delayed, 62)
assert.ok(view(delayed).facts.includes('fields_taken_late'), '拖到最后，田还是归总管')

// 四、收手
const quiet = await go(entry, ['give_up'])
assert.ok(view(quiet).facts.includes('fields_lost_quiet'), '走开应写入 fields_lost_quiet')

// 互斥：保田以后另外三条不再出现
const afterKept = await go(entry, ['keep_fields'])
assert.ok(afterKept.menu.choices.some(row => row.id === 'chat'), '保田以后闲聊仍在（该在的一条）')
assert.ok(!afterKept.menu.choices.some(row => row.id === 'sell_ledger'), '保田以后不该还能卖田')
assert.ok(!afterKept.menu.choices.some(row => row.id === 'delay'), '保田以后不该还能拖')
assert.ok(!afterKept.menu.choices.some(row => row.id === 'give_up'), '保田以后不该还能收手')

console.log('一页账：保田（老周不走）/ 卖田 / 拖（后拍还是归总管）/ 收手，四收场由不同选择造成且互斥。')


// 六、第三层：玩家不在场时发生的事，回来要有一个人能说出来
// （fields_delayed 只有佩尔自己会说；玛尔塔那边也得有人能提，否则「拖」这条线在村里等于没发生）
const delayedInn = await go(delayed, ['go:loc:liudu_inn', 'open:char:marta', 'talk'])
assert.ok(delayedInn.menu.choices.some(row => row.id === 'ask_fields_delayed'), '拖了以后，客栈里该有人能提他夜里在界碑边抄东西（第三层）')
const delayedReply = await choose(api, delayedInn, pick(delayedInn, 'ask_fields_delayed'))
const delayedSaid = (delayedReply.record?.replies ?? []).map(row => row.text).join('')
assert.ok(delayedSaid.length > 0, '没读到玛尔塔的回话（先确认这一拍真的有人开口）')
assert.match(delayedSaid, /抄/, '她该说得出他夜里在抄东西')
assert.ok(!/上面不认|白抄|算数/.test(delayedSaid), '她不许替佩尔解释补那页有没有用（那是佩尔自己的账）')


// 七、a24 报的那一处：trust(char:peer) 只有写、没有读。
// 现在它有了读者——交情到 2 以后，他多说一句把玩家当熟人说的话（不改收场）。
{
  let trustPos = (await openRegistered(api, 'peer')).position
  const 走 = async (pos, ids) => {
    for (const id of ids) {
      if (pos.menu.choices.some(row => row.id === id)) pos = await choose(api, pos, pos.menu.choices.find(row => row.id === id))
    }
    while (pos.menu.mode !== 'walk' && pos.menu.choices.some(row => row.id === 'back'))
      pos = await choose(api, pos, pick(pos, 'back'))
    return pos
  }
  trustPos = await 走(trustPos, ['keep_fields', 'open:char:peer', 'talk', 'ask_after_kept'])
  assert.equal(view(trustPos).numbers['trust(char:peer)'] ?? 0, 1, '保田以后佩尔的交情应是 1')
  assert.ok(!trustPos.menu.choices.some(row => row.id === 'ask_trusted'), '交情 1 时，他还不该说那句熟人话（第三向）')
  trustPos = await 走(trustPos, ['open:char:tidy', 'talk', 'coin', 'ask_hungry'])
  trustPos = await 走(trustPos, ['go:loc:liudu_inn', 'open:char:marta', 'talk', 'ask_hungry_village'])
  trustPos = await 走(trustPos, ['go:loc:liudu_gate', 'open:char:peer', 'talk', 'ask_autumn_count'])
  assert.equal(view(trustPos).numbers['trust(char:peer)'], 2, '两次之后交情应是 2')
  // `走` 结尾会把菜单退出来（while back 循环），所以最后一步要手工进菜单、不能过 `走`
  trustPos = await choose(api, trustPos, pick(trustPos, 'open:char:peer'))
  trustPos = await choose(api, trustPos, pick(trustPos, 'talk'))
  assert.ok(trustPos.menu.choices.some(row => row.id === 'ask_trusted'), '交情到 2 以后，他该说那句熟人话（该在的一条）')
  const trustedReply = await choose(api, trustPos, trustPos.menu.choices.find(row => row.id === 'ask_trusted'))
  const trustedSaid = (trustedReply.record?.replies ?? []).map(row => row.text).join('')
  assert.ok(trustedSaid.length > 0, '没读到回话（先确认这一拍真的有人开口）')
  assert.match(trustedSaid, /还有你/, '他该说得出口「还有你」——这是交情唯一的可见后果')
  assert.ok(!trustedReply.menu.choices.some(row => row.id === 'ask_trusted'), '问过一次就该收起')
}

// 留白守卫：一页账里不该出现能拿在手上的王印，也不该说破最后那页是谁撕的。
// 范围：content/parts/a3-ledger.json + world.json 里属于 a3 的 4 条（开场第一句、
// 受伤恢复那一屏、小蒂与玛尔塔的 name/openLabel）。只读不写 world.json。
import { readFileSync } from 'node:fs'
import { writeSync } from 'node:fs'




const worldRaw = JSON.parse(readFileSync('content/world.json', 'utf8'))
const myWorldText = [
  worldRaw.opening?.voices?.[0]?.text ?? '',
  ...(worldRaw.places ?? []).map(place => place?.recovery?.text ?? ''),
  ...(worldRaw.entities ?? []).filter(one => ['char:tidy', 'char:marta'].includes(one?.id))
    .map(one => [one.name ?? '', one.openLabel ?? '', one.goLabel ?? ''].join(' '))
].join('\n')
const ledgerText = readFileSync('content/parts/a3-ledger.json', 'utf8') + '\n' + myWorldText
// a9/a16：这类守卫的定位是「提示，不当结论」——
// 文案说的是「我扫的这两份里没有这些字」，不是「这一片没泄漏」。
// 中文里四字词离它的泄漏用法常只差一两个字（a16 的十年／老鸦／小禾／戒指四个误报），
// 所以查到 0 只说明词不在，说明不了事没发生。
let guardHits = 0
for (const word of ['王印', '玉玺', '总管撕', '是上面撕的']) {
  if (ledgerText.includes(word)) { guardHits++; console.log(`提示：a3-ledger.json 里出现了「${word}」——绊线响了，人看一眼是不是泄漏`) }
}
// 覆盖声明（a14）：不报这个数，「0 命中」和「根本没读到」长得一样
console.log(`留白守卫：读了 content/parts/a3-ledger.json + world.json 里属于 a3 的 4 条（${ledgerText.length} 字符），命中 ${guardHits} 处；这是绊线，不是结论`)

// 五、跨线的咬合（与 a10 的 b26 第六段互为反方向）：
// 同一条涉水回程、同样四步问账，唯一差别是揭没揭发总管。
// 只在 talk 那一步断言是假的——那时 peer_paper 还没学到，卖田本来就藏着。
// 不写死路线：从起点所在处广度优先找一条到对岸渡口的路（每步都是一次 choose，不伪造状态）。
const walkTo = async (origin, goal) => {
  const queue = [{ position: origin, path: [] }]
  const seen = new Set([view(origin).places.player])
  while (queue.length) {
    const { position, path } = queue.shift()
    if (view(position).places.player === goal) {
      let current = origin
      for (const id of path) current = await choose(api, current, pick(current, id))
      return current
    }
    if (position.menu.mode !== 'walk' || path.length > 14) continue
    for (const row of position.menu.choices.filter(row => row.kind === 'walk' || row.id.startsWith('go:'))) {
      let next
      try { next = await choose(api, position, row) } catch { continue }
      const at = next.menu.mode === 'walk' ? view(next).places.player : null
      if (at && seen.has(at)) continue
      if (at) seen.add(at)
      queue.push({ position: next, path: [...path, row.id] })
    }
  }
  return origin
}

const reachPeer = async startId => {
  let position = (await openRegistered(api, startId)).position
  while (position.menu.mode !== 'walk' && position.menu.choices.some(row => row.id === 'back'))
    position = await choose(api, position, pick(position, 'back'))
  position = await walkTo(position, 'loc:east_landing')
  assert.equal(view(position).places.player, 'loc:east_landing', '应该走到对岸渡口，实际停在 ' + view(position).places.player)
  position = await choose(api, position, pick(position, 'open:loc:east_landing'))
  position = await choose(api, position, pick(position, 'wade_back'), 'success')
  if (position.menu.mode !== 'walk') position = await choose(api, position, pick(position, 'back'))
  return go(position, ['go:char:peer', 'open:char:peer', 'talk', 'ask_accounts', 'flip_ledger', 'ask_torn', 'ask_paper'])
}

// 反方向：没揭发（只知道纸卷）的人，走同一条回程，卖田是可选的
const control = await reachPeer('granary-yearbook')
assert.ok(!view(control).facts.includes('granary_exposed'), '对照组不该带 granary_exposed')
assert.ok(control.menu.choices.some(row => row.id === 'sell_ledger'), '没揭发的时候，佩尔那里应该还能把簿子交给总管')

// 揭发过的人：同样的路、同样四步，卖田必须关掉
const exposed = await reachPeer('granary-exposed')
assert.ok(view(exposed).facts.includes('granary_exposed'), 'granary-exposed 起点应带 granary_exposed')
assert.ok(!exposed.menu.choices.some(row => row.id === 'sell_ledger'), '总管被架空以后，佩尔不该还能把簿子交给他')
assert.ok(exposed.menu.choices.some(row => row.id === 'keep_fields'), '读完了账，保田仍应可选（只关卖田）')