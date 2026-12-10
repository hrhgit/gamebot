/*
 * 核实「石滩上的名字」：她回过头来以后，三条收场由不同选择造成且互斥——
 * 让守湖人自己叫（girl_rests）、带她去客栈（girl_taken）、当作没看见（girl_left）；
 * 带走的那条，玛尔塔在客栈里认得出她叫小禾。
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
  const floor = 138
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
  assert.ok(option, `找不到选项 ${id}：${position.menu.choices.map(row => row.id).join('、')}`)
  return option
}
const go = async (position, ids) => {
  for (const id of ids) position = await choose(api, position, pick(position, id))
  return position
}
const leaveMenu = async position => {
  while (position.menu.choices.some(row => row.id === 'back')) position = await choose(api, position, pick(position, 'back'))
  return position
}

const start = (await openRegistered(api, 'name')).position
assert.ok(view(start).facts.includes('girl_called'), '入口应在叫过她名字之后')
assert.ok(view(start).knownThings.includes('girl_name'), '入口应已经知道她叫小禾')

// 一、让他自己叫那一声
let rests = await go(start, ['call_laoya', 'back', 'back', 'open:char:laoya', 'talk', 'call_her_name'])
assert.ok(view(rests).facts.includes('girl_rests'), '应写入收场 girl_rests')
assert.equal(view(rests).places['char:girl'], 'loc:lake_deep', '她应走进水里，离开石滩')
assert.equal(view(rests).places['char:laoya'], 'loc:lake_stones', '他应留在水线边上')

// 二、带她走
let taken = await go(start, ['take_girl'])
assert.ok(view(taken).facts.includes('girl_taken'), '应写入收场 girl_taken')
assert.equal(view(taken).places['char:girl'], 'loc:liudu_inn', '她应跟到客栈')
taken = await go(taken, ['go:loc:lake_north', 'way_lake_west', 'open:loc:east_landing', 'wade_back', 'go:loc:liudu_inn', 'open:char:marta', 'talk', 'ask_girl_inn'])
const innSaid = (taken.record.replies ?? []).map(row => row.text).join('\n')
assert.ok(innSaid.length > 0, '没读到玛尔塔的回话（先确认这一拍真的有人开口）')
assert.match(innSaid, /小禾/, '玛尔塔在客栈里应叫得出她的名字')

// 三、当作没看见
let left = await go(start, ['leave_girl'])
assert.ok(view(left).facts.includes('girl_left'), '应写入收场 girl_left')
assert.equal(view(left).places['char:girl'], 'loc:lake_stones', '她应还站在原来的位置')

// 互斥：带走或离开以后，守湖人那边不能再叫她的名字
// 先验「该在」：叫过她名字以后，老鸦那儿那一项确实在
const beforeTake = await go(start, ['call_laoya', 'back', 'back', 'open:char:laoya', 'talk'])
assert.ok(beforeTake.menu.choices.some(row => row.id === 'call_her_name'), '她还在的时候，应能让守湖人叫她的名字（该在的一条）')
let mixedTake = await go(start, ['call_laoya', 'take_girl', 'open:char:laoya', 'talk'])
assert.ok(!mixedTake.menu.choices.some(row => row.id === 'call_her_name'), '带走以后不该还能让守湖人叫她的名字')
let mixedLeft = await go(start, ['call_laoya', 'leave_girl', 'go:loc:lake_stones', 'open:char:laoya', 'talk'])
assert.ok(!mixedLeft.menu.choices.some(row => row.id === 'call_her_name'), '当作没看见以后也不该还能叫她的名字')

// 互斥：走进一条以后，另外两条不再出现。
// 她到了客栈以后，石滩那一整套「等谁／带走／当作没看见」都不该再出现——
// 所以这里先验"整组不在"，再验客栈版的组在。
const takenAgain = await leaveMenu(taken)
const innGirl = await go(takenAgain, ['open:char:girl'])
assert.ok(!innGirl.menu.choices.some(row => row.id === 'talk'), '她到了客栈，不该还问「在这儿等谁」（第三向：石滩那版不许在）')
assert.ok(innGirl.menu.choices.some(row => row.id === 'talk_dry'), '她到了客栈，该能问她火塘边的事（该在的一条）')

// 四、她在客栈那一版：说到「火塘边」而不是「石滩上」
const innGirlMenu = innGirl

const dryTalk = await go(innGirlMenu, ['talk_dry', 'chat_dry_first'])
assert.ok(view(dryTalk).facts.includes('girl_inn_first_talked'), '问过「头一回进别人家」应写下标记')
assert.ok(!dryTalk.menu.choices.some(row => row.id === 'chat_dry_first'), '问过一次就该收起')


// 五、她在客栈的第三问：她爹会不会来——答的是她自己的判断，不是世界的（她说的界限）
const fatherAsk = await go(innGirl, ['talk_dry'])
assert.ok(fatherAsk.menu.choices.some(row => row.id === 'chat_dry_father'), '客栈里该能问她爹会不会来找她（该在的一条）')
const fatherReply = await choose(api, fatherAsk, pick(fatherAsk, 'chat_dry_father'))
const fatherSaid = (fatherReply.record?.replies ?? []).map(row => row.text).join('')
assert.ok(fatherSaid.length > 0, '没读到回话（先确认这一拍真的有人开口）')
assert.match(fatherSaid, /褂子/, '她该说得出「他每天把我的褂子叠一遍」——这是她回去过的理由')
assert.ok(!/他明天就来|他一定来|他马上/.test(fatherSaid), '她不许替她爹断言他会不会来（那是老鸦自己的选择）')
assert.ok(!fatherReply.menu.choices.some(row => row.id === 'chat_dry_father'), '问过一次就该收起')

console.log('石滩上的名字：让她爹自己叫、带她去客栈、当作没看见，三条互斥；带走的那条玛尔塔在客栈叫得出小禾。')