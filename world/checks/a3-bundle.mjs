/*
 * 蓝布包袱那两屏（a3-bundle）：只写观察，不替玩家下结论。
 * 这个包袱是「母亲的包袱」那条线的实物：玛尔塔转交给玩家、说别现在打开。
 * 所以两屏都只能写「手上摸得到的」——不能写里面是什么、不能写她为什么让你别打开。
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
  const floor = 112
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
const pick = (position, id) => {
  const option = position.menu.choices.find(row => row.id === id)
  assert.ok(option, `找不到选项 ${id}：${position.menu.choices.map(row => row.id).join('、')}`)
  return option
}
const go = async (position, ids) => {
  for (const id of ids) position = await choose(api, position, pick(position, id))
  return position
}
const view = position => position.menu.audit.view
const toWalk = async position => {
  let guard = 0
  while (position.menu.mode !== 'walk' && position.menu.choices.some(row => row.id === 'back') && guard++ < 4)
    position = await choose(api, position, pick(position, 'back'))
  return position
}

// 一、还没拿到包袱的时候，包袱不该在村口出现（第三向）
let early = (await openRegistered(api, 'woman-proof')).position
early = await toWalk(early)
assert.ok(!early.menu.choices.some(row => row.id === 'open:item:mothers_bundle'), '还没拿到包袱时，村口不该有这个包袱（第三向）')

// 二、拿到以后，两屏都在，而且看到的只是手上的东西
let late = (await openRegistered(api, 'lake-ring-taken')).position
late = await toWalk(late)
late = await go(late, ['go:loc:lake_north', 'way_lake_west', 'open:loc:east_landing'])
late = await choose(api, late, pick(late, 'wade_back'), 'success')
late = await toWalk(late)
late = await go(late, ['go:loc:liudu_gate', 'open:char:tidy', 'talk', 'ask_bundle'])
assert.ok(view(late).facts.includes('tidy_bundle'), '问过小蒂以后包袱应出现在村口')
late = await toWalk(late)
late = await go(late, ['open:item:mothers_bundle'])
assert.ok(late.menu.choices.some(row => row.id === 'feel_bundle'), '拿到包袱以后，该能隔着布摸一摸（该在的一条）')
const looked = await go(late, ['look'])
assert.ok((looked.record?.text ?? '').length > 0, '这一屏是观察项（look），该有正文却没读到')
assert.ok(!/你把它打开|解得开|展开|拆开/.test(looked.record.text), '看那一屏不许把它打开（她说了别现在开）')
const felt = await go(late, ['feel_bundle'])
assert.ok(view(felt).knownThings.includes('bundle_shape'), '摸过以后应记下 bundle_shape')
assert.ok((felt.record?.text ?? '').length > 0, '这一屏是观察项（feel_bundle），该有正文却没读到')
assert.ok(!/她为什么|她怕|她的意思是/.test(felt.record.text), '摸那屏不许替玩家说出她为什么让你别打开')
assert.ok(!felt.menu.choices.some(row => row.id === 'feel_bundle'), '摸过一次就该收起')

// 三、两屏的正文里，凭手感能拿到的东西都在（这是「可复用的证据」）
const feelText = felt.record.text
for (const clue of ['折', '补丁'])
  assert.ok(feelText.includes(clue), `摸出来的东西里该有「${clue}」`)

console.log('蓝布包袱：没拿到时不在、拿到后能看能摸、两屏都只写手上摸得到的（走了 2 条路线）。')