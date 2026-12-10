/*
 * 核实「等船的女人」这一处分叉：说实话与骗她的后果确实不同，
 * 且说实话会写入收场 woman_left_alone，把她从栈桥移到客栈。
 * 回归：她离开栈桥有实话、撒谎、没人管三种；玛尔塔的答复必须按实际线索分开，
 * 只有她亲口说出实话那一路，玛尔塔才会转述船板底下的钱。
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
  const floor = 148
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
const walk = async (position, ids) => {
  for (const id of ids) position = await choose(api, position, pick(position, id))
  return position
}

const start = await openRegistered(api, 'woman')
const opening = view(start.position)

const truth = await choose(api, start.position, pick(start.position, 'truth'))
const lie = await choose(api, start.position, pick(start.position, 'lie'))

assert.ok(view(truth).facts.includes('woman_left_alone'), '说实话应写入收场 woman_left_alone')
assert.equal(view(truth).places['char:woman'], 'loc:liudu_inn', '说实话后她不该还留在栈桥')
assert.ok(!view(lie).facts.includes('woman_left_alone'), '骗她不该让她离开')
assert.ok(view(lie).facts.includes('woman_believed_lie'), '骗她应让她相信船就回来')
assert.equal(view(lie).places['char:woman'], 'loc:liudu_ferry', '骗她后她应留在栈桥')
assert.equal(view(lie).numbers['coins(player)'], (opening.numbers['coins(player)'] ?? 0) + 1, '骗她应拿到她那枚铜板')

for (const [label, next] of [['说实话后', truth], ['骗她后', lie]]) {
  const ids = next.menu.choices.map(row => row.id)
  assert.ok(!ids.includes('truth'), label + '还能再说一次实话')
  assert.ok(!ids.includes('lie'), label + '还能再骗一次')
}
// C 之后：同区远处人物不再单列快捷项，改成走到客栈再确认她在
const truthInn = await walk(truth, ['go:loc:liudu_inn'])
assert.ok(truthInn.menu.choices.some(row => row.id === 'open:char:woman'), '说实话后应能在客栈再找到她')
assert.ok(!lie.menu.choices.some(row => row.id === 'go:char:woman'), '骗她后她还留在栈桥，不该再多出一个去处')

const marta = async position => {
  position = await walk(position, ['go:loc:liudu_inn', 'open:char:marta', 'talk', 'after_left'])
  return { view: view(position), reply: (position.record.replies ?? []).map(row => row.text).join('\n') }
}

// 一、说实话：她亲口把船板底下的钱告诉玩家，玛尔塔也知道
const truthLater = await marta(truth)
assert.ok(truthLater.view.knownThings.includes('grimm_purse'), '说实话那一路，玛尔塔应把船板底下的钱这条线索交出来')
assert.match(truthLater.reply, /掀船板/, '实话那一路玛尔塔应转述船板底下的钱')

// 二、撒谎：她被骗到天黑才发现，一句话没说走了；玛尔塔不该替她转述她没说过的话
let lied = lie
let lieTicks = 0
for (let step = 0; step < 13; step++) { lied = await choose(api, lied, pick(lied, 'chat')); lieTicks++ }
assert.ok(lieTicks > 0, '这一段没走动（0 步）——后面「她该发现船没动」的报错不指向真因')
const liedView = view(lied)
assert.ok(liedView.facts.includes('woman_deceived'), '骗她以后她应在第十六拍发现船没有动')
assert.ok(liedView.facts.includes('woman_left_alone'), '被骗以后她也该离开栈桥')
const lieLater = await marta(lied)
assert.doesNotMatch(lieLater.reply, /掀船板/, '撒谎那一路玛尔塔不应转述她没说过的话')
assert.match(lieLater.reply, /他说船就要回来/, '撒谎那一路玛尔塔应说出她自己听到的那句话')
assert.ok(!lieLater.view.knownThings.includes('grimm_purse'), '撒谎那一路不该凭玛尔塔的转述得到船板底下的钱')

// 三、没人管：第十拍她自己走，玛尔塔只知道她自己走的
let alone = start.position
let aloneTicks = 0
for (let step = 0; step < 8; step++) { alone = await choose(api, alone, pick(alone, 'chat')); aloneTicks++ }
assert.ok(aloneTicks > 0, '这一段没走动（0 步）——后面「她该自己走」的报错不指向真因')
const aloneView = view(alone)
assert.ok(aloneView.facts.includes('woman_left_alone'), '第十拍她应自己离开栈桥')
assert.ok(!aloneView.facts.includes('woman_told_truth') && !aloneView.facts.includes('woman_deceived'), '没人管那一路不该有实话或撒谎的痕迹')
const aloneLater = await marta(alone)
assert.match(aloneLater.reply, /她自己走的/, '没人管那一路玛尔塔应说她自己走的')
assert.doesNotMatch(aloneLater.reply, /掀船板/, '没人管那一路玛尔塔也不该转述船板底下的钱')

// A 层空门（a9）：14 项全带闸以后，talk 里要有一条「按世界状态分版、不写任何东西、能重复点」的兜底项。
{
  let 兜 = (await openRegistered(api, 'woman')).position
  while (兜.menu.mode !== 'walk' && 兜.menu.choices.some(row => row.id === 'back')) 兜 = await choose(api, 兜, pick(兜, 'back'))
  if (view(兜).places.player !== 'loc:liudu_gate') 兜 = await choose(api, 兜, pick(兜, 'go:loc:liudu_gate'))
  兜 = await choose(api, 兜, pick(兜, 'open:char:tidy'))
  兜 = await choose(api, 兜, pick(兜, 'talk'))
  assert.ok(兜.menu.choices.some(row => row.id === 'sit_beside_before'), '井没清出来时，该有一条「在她边上站一会儿」')
  assert.ok(!兜.menu.choices.some(row => row.id === 'sit_beside_after'), '井没清出来时，不该出现「水甜」那一版')
  const 坐 = await choose(api, 兜, pick(兜, 'sit_beside_before'))
  assert.ok((坐.record?.text ?? '').length > 0, '这一屏是兜底项，该有正文却没读到')
  assert.ok(坐.menu.choices.some(row => row.id === 'sit_beside_before'), '兜底项不能自己关掉自己——读完该还在')
}
console.log('等船的女人：说实话写入 woman_left_alone、把她移到客栈并说出船板下的钱；骗她留住她、给一枚铜板；三种离开方式在玛尔塔那里各说各的，撒谎与没人管都不会转述实话才知道的线索。')