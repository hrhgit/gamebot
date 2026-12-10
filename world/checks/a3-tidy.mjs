/*
 * 小蒂那两条「问过就收起」的话（第三只碗 / 佩尔在石头上写什么）：
 * 它们各要一个别人给的事实才出现，问过一次就收起，而且各有一条自己的回响。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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
  const floor = 116
  // 最小的一节有多少行（按 // 一、二、三… 分节标题的间距自己算）
  const marks = []
  rows.forEach((row, i) => { if (/^\/\/ [一二三四五六七八九十]/.test(row.trim())) marks.push(i) })
  const gaps = marks.slice(1).map((row, i) => row - marks[i])
  // a11：标题紧挨标题的是排版，不是节——只算「真的有正文」的那一段（间隙 ≥ 3 行）
  const real = gaps.filter(n => n >= 3)
  // 没有分节标题的检查：退化成「最小的一段」（连续 ≥3 行的非空行），同样留一格；不可砍的碎行不计
  const runs = []
  let run = 0
  for (const row of rows) { if (row.trim() === '') { if (run) runs.push(run); run = 0 } else run++ }
  if (run) runs.push(run)
  const usable = runs.filter(n => n >= 3)
  const unit = real.length ? Math.min(...real) : (usable.length ? Math.min(...usable) : 0)
  const minGap = unit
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
let assertions = 0
const pick = (position, id) => {
  const option = position.menu.choices.find(row => row.id === id)
  assertions++, assert.ok(option, `找不到选项 ${id}：${position.menu.choices.map(row => row.id).join('、')}`)
  return option
}
let state = (await api.opening(1)).state
let menu = await api.choices(state)
const step = async id => {
  const result = await api.choose(state, pick({ menu }, id))
  state = result.state
  menu = await api.choices(state)
  return result
}
const step2 = async (position, ids) => { for (const id of ids) position = await choose(api, position, position.menu.choices.find(row => row.id === id)); return position }
const toWalk = async () => { let guard = 0; while (menu.mode !== 'walk' && menu.choices.some(row => row.id === 'back') && guard++ < 4) await step('back') }

// 第三只碗：要先给小蒂铜板、听她说村里断顿，再让玛尔塔说出多出来那只碗
// 第三向（T0）：还没听玛尔塔说第三只碗的时候，小蒂这里不许出现这一项。
await step('open:char:tidy'); await step('talk')
assertions++, assert.ok(!menu.choices.some(row => row.id === 'ask_third_bowl'), '还没听人说过第三只碗时，小蒂不该提它（第三向：还不该在的时候不许在）')
await step('coin'); await step('ask_hungry'); await toWalk()
assertions++, assert.ok(menu.audit.view.knownThings.includes('village_hungry'), '给过铜板以后应知道村里断顿')
await step('go:loc:liudu_inn'); await step('open:char:marta'); await step('talk'); await step('ask_hungry_village'); await toWalk()
assertions++, assert.ok(menu.audit.view.facts.includes('marta_sets_a_third_bowl'), '玛尔塔说出第三只碗以后应写下事实')
await step('go:loc:liudu_gate'); await step('open:char:tidy'); await step('talk')
assertions++, assert.ok(menu.choices.some(row => row.id === 'ask_third_bowl'), '知道第三只碗以后，小蒂那里应能问')
await step('ask_third_bowl')
// 回话由规则 a3_tidy_says_third_bowl 给出（规则台词，不走选项 record），所以断言它的正文还在
const source = readFileSync('content/parts/a3-women.json', 'utf8')
assertions++, assert.match(source, /昨天我看见三只了/, '她那句「昨天我看见三只了」应还在')
assertions++, assert.ok(menu.audit.view.facts.includes('tidy_bowl_talked'), '问过以后应写下标记')
assertions++, assert.ok(!menu.choices.some(row => row.id === 'ask_third_bowl'), '问过一次就该收起')


// 五、旗那一问：只读 a25 的 flag_rope，一次就收；她说的是「割断的、断口斜」「低一掌」「蜡味」
// （a25 的判据：旗上穿绳那头与杆下那截「断口对得上」是他那条线的主物证，所以以「割断」为准）
// —— 三样都是物证，跟她手里的那截绳子对得上，不替 a25 解释是谁摘的。
{
  const flagPos = (await openRegistered(api, 'flag-marks')).position
  const at = flagPos.menu.mode !== 'walk' ? await choose(api, flagPos, flagPos.menu.choices.find(row => row.id === 'back')) : flagPos
  assert.ok(at.menu.audit.view.knownThings.includes('flag_rope'), '这个起点应已拿到 flag_rope（a25 的键）')
  let tidyPos = at
  const gate = tidyPos.menu.choices.find(row => row.id === 'go:loc:liudu_gate')
  if (gate) tidyPos = await choose(api, tidyPos, gate)
  tidyPos = await step2(tidyPos, ['open:char:tidy', 'talk'])
  assert.ok(tidyPos.menu.choices.some(row => row.id === 'ask_flag'), '知道那根系着的绳以后，小蒂该能说旗的事（该在的一条）')
  const flagReply = await choose(api, tidyPos, tidyPos.menu.choices.find(row => row.id === 'ask_flag'))
  const flagSaid = (flagReply.record?.replies ?? []).map(row => row.text).join('')
  assert.ok(flagSaid.length > 0, '没读到回话（先确认这一拍真的有人开口）')
  assert.match(flagSaid, /割断的/, '她该说得出绳是割断的——那是她手里的物证，也是 a25 那条线「断口对得上」的一端')
  assert.match(flagSaid, /断口/, '她该说得出断口——那是能把旗上和杆下两处连起来的同一句话')
  assert.ok(!flagSaid.includes('是总管'), '她不许替 a25 那条线回答「谁让摘的」')
  assert.ok(!flagReply.menu.choices.some(row => row.id === 'ask_flag'), '问过一次就该收起')
}

assert.ok(assertions >= 8, `断言只跑了 ${assertions} 次（应 >= 8）——少了就是某一段没执行`)
console.log(`小蒂两问：第三只碗要别人先给事实才出现、问过即收、回话对得上（走了 1 条路线 / 断言 ${assertions} 次）。`)