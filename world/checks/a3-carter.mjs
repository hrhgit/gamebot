/*
 * 核实「黄六」这一屏：铜钱串里只有一枚是真的、八辆车是他带过的、
 * 南边「龙」是他自己也不确定的东西——而且他从不把话说死。
 */
import assert from 'node:assert/strict'
import { readFileSync, writeSync } from 'node:fs'

// 兜底装在顶部（a29 ④），且合成一次写入（a9 ⑦）。
process.on('exit', code => { if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / AssertionError 是真的，别把这一屏读成通过') })
process.on('uncaughtException', error => {
  try {
    const stack = error && error.stack ? String(error.stack) : String(error)
    // a21 ③：栈是线索，位置是现状——把第一处 at …:行:列 单独拎出来放在最前。
    const where = (stack.match(/\(?([^()\s]+:\d+:\d+)\)?/) ?? [])[1]
    writeSync(2, '✗ 抛错位置：' + (where ?? '（栈里取不到行号）') + '\n'
      + stack + '\n'
      + '✗ 上面这一处抛错之后的节全部没有执行——不是它们通过了，是这一支在抛错处就结束了。\n')
  } catch {}
  process.exitCode = 1
})

// 自锚：写在开头（截断砍的是尾部）。它自己盯着自己——余量涨到最小节那么大时报出建议值，不用人调。
// 【职责只有一条】护「本检查文件自己」的行数形状：低于下限 = 被截断；余量 >= 最小节 = 阈值过期。
// 【它不护内容文件】分件被截断的闸是引擎载入那一刻的 JSON.parse。
{
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = source.split('\n')
  const own = rows.length
  const floor = 75
  const marks = []
  rows.forEach((row, i) => { if (/^\/\/ [一二三四五六七八九十]/.test(row.trim())) marks.push(i) })
  const gaps = marks.slice(1).map((row, i) => row - marks[i])
  const real = gaps.filter(n => n >= 3)
  const runs = []
  let run = 0
  for (const row of rows) { if (row.trim() === '') { if (run) runs.push(run); run = 0 } else run++ }
  if (run) runs.push(run)
  const usable = runs.filter(n => n >= 3)
  const minGap = real.length ? Math.min(...real) - 1 : (usable.length ? Math.min(...usable) : 0)
  if (own < floor) {
    const shortfall = floor - own
    const why = (minGap > 0 && shortfall <= minGap) ? '更可能是下限过期（差得比最小的一节还少）——把下限调到 ' + own + ' 附近' : '文件可能被截断（差得超过最小的一节）——先恢复内容，再谈下限'
    throw new Error('自锚：本文件只剩 ' + own + ' 行（下限 ' + floor + '）——' + why)
  }
  const margin = own - floor
  if (minGap && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' ≥ 最小的一节 ' + minGap + '。说明文件比阈值长了 ' + margin + ' 行以上，而判据要求余量小于 ' + minGap + '。')
    console.error('  解一（默认）：把下限提到 ' + (own - minGap + 1) + ' 行；')
    console.error('  解二：若刚删过一节、或本次就是要缩短文件，那下限保持不动，但必须写明「为什么余量可以 ≥ 最小节」。')
    throw new Error('自锚失效')
  }
}
import { openGame, openRegistered, choose } from './kit/index.mjs'

const api = await openGame()
let pos = (await openRegistered(api, 'woman')).position
const pick = id => {
  const option = pos.menu.choices.find(row => row.id === id)
  assert.ok(option, `找不到选项 ${id}：${pos.menu.choices.map(row => row.id).join('、')}`)
  return option
}
const go = async ids => { for (const id of ids) pos = await choose(api, pos, pick(id)) }

while (pos.menu.mode !== 'walk' && pos.menu.choices.some(row => row.id === 'back')) pos = await choose(api, pos, pick('back'))

// 一、他在客栈里，能问，而且第一个问题有前置条件
await go(['go:char:huangliu', 'open:char:huangliu', 'talk'])
assert.ok(pos.menu.choices.some(row => row.id === 'ask_tales'), '该能让他讲讲路上见过什么')
assert.ok(!pos.menu.choices.some(row => row.id === 'ask_carts'), '还没问过 tales，不该能直接问往北的车（前置条件该生效）')
const tales = await choose(api, pos, pick('ask_tales'))
const talesText = (tales.record?.replies ?? []).map(row => row.text).join('')
assert.ok(talesText.length > 0, '没读到回话（先确认这一拍真的有人开口）')
assert.match(talesText, /龙|大鱼/, '他该说出南边那条他自己也不确定的东西')
assert.match(talesText, /八辆车/, '他该提那八辆车——那是他唯一真的带过的东西')
assert.ok(!/一定|肯定/.test(talesText), '他从不把话说死（那是他这个人）')
pos = tales
assert.ok(!pos.menu.choices.some(row => row.id === 'ask_tales'), '问过一次就该收起')
assert.ok(pos.menu.choices.some(row => row.id === 'ask_carts'), '问过 tales 以后该能问往北的车')

// 二、那串铜钱里只有一枚是真的
const money = await choose(api, pos, pick('chat_money'))
const moneyText = (money.record?.replies ?? []).map(row => row.text).join('')
assert.match(moneyText, /真的|银/, '他该指出哪一枚是真的')
assert.match(moneyText, /剩下的|都是铜/, '他该说其余都是铜的——那是他挂在腰上给人看的那一串')

console.log('黄六：南边那条「龙」他自己也说不准；八辆车是他带过的；铜钱串里只有一枚银的，其余都是铜。')
