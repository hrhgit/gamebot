// a9-25：这里扫的是「空门」——入口还在、点进去一件可做的都没有。
// 第二层之后读空（都看过了）是自然的，不在此列，也不为它加兜底。
/*
 * 分组不留空门：从每个登记起点出发，凡是屏幕上能点开的组（人物菜单、地方菜单），
 * 点进去以后至少还有一项可做；不能出现「进去只剩取消」的屏。
 * 这是 a9-19 的口径：组入口要在有内容时才出现。
 * 每个入口都从同一份干净局面只点一下，绝不顺着扫（a9-20）——否则先点的那一下会把邻居的「读完即收」读掉，报出假空门。
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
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
  const floor = 150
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


const began = Date.now()
const api = await openGame()
const everyStart = readdirSync('records/starts').filter(file => file.endsWith('.json')).map(file => file.slice(0, -5))
const full = process.argv.includes('--all')
// a8 那条：原来的等距抽样【不稳定】——step = 全库条数/40，全库一涨、被抽到的 40 条就整批换人。
// 于是 a9 报的「ferry-force-oar · 看看桨」空门，会因为那条起点这次没被抽到而【自己消失】。
// 一个会随别人加起点而变色的检查，比一个划窄的检查更坏。
// 改成【按名字哈希】取：一条起点是否入选只看它自己的名字，加新起点不会把旧的挤出去。
const starts = full || everyStart.length <= 40 ? everyStart : everyStart.filter(name => {
  const digest = createHash('sha1').update(name).digest()
  return digest[0] < 13  // ≈5%：489 条里约 25 条，跑得完，而且不受别人加起点影响
})
// a9/a17 那条：空集合的两种后果都不报错——steps=0 让后面失去意义、[].every() 恒真。
// 这里的第一步就是「按名字取起点」：如果那一步取到 0 条，下面所有统计都是空集合的统计，
// 而且它不会报错（扫了 0 个起点、0 个空门，全部为绿）。所以先断这一条。
assert.ok(everyStart.length > 0, `records/starts 里一条起点都没取到（0 条）——下面所有「没有空门」的结论都是空集合的结论`)
assert.ok(starts.length > 0, `取样后是 0 条起点（全库 ${everyStart.length} 条）——同上`)
const cancels = new Set(['back', 'cancel'])
const mine = new Set(['loc:liudu_gate', 'loc:liudu_south', 'loc:liu_room', 'loc:liudu_well', 'loc:liudu_square', 'loc:liudu_inn', 'loc:liudu_chapel', 'loc:liudu_ferry', 'loc:liudu_shallow', 'loc:lake_north', 'loc:lake_stones', 'loc:lake_hut', 'loc:lake_flat', 'loc:riverbank_reeds', 'loc:riverbank_path', 'loc:riverbank_camp', 'loc:riverbank_south', 'loc:east_landing'])
// a8 那条：mine 是「我的起点会走到的地点」，不是「那一屏上的实体都归我」。
// east_landing 的 menu:east_landing 与 item:oar 都是 a1 的（a1-ferryman.json / world.json），
// 报在我这里就等于我替 a1 判了他的空门。所以只对「我分件里声明的实体」报。
const myEntities = new Set(['item:mothers_bundle','char:huangliu','char:liu_shen','item:door','char:laoya','char:girl','item:hairband','item:ring','char:peer','char:bran','char:lian','char:old_zhou','item:old_zhou_cart'])
const empties = []
let openedScreens = 0
// a18 那条：凡有 continue，抬头必须报「跳过了几个、为什么」。这里按原因分别计数。
const skipped = { 开局失败: 0, 不在我的地点: 0, 没有取消可退: 0, 退出菜单失败: 0, 打开菜单失败: 0 }

for (const id of starts) {
  let position
  try { position = (await openRegistered(api, id)).position } catch { skipped.开局失败++; continue }
  if (position.menu.mode !== 'walk') {
    const back = position.menu.choices.find(row => cancels.has(row.id))
    if (!back) { skipped.没有取消可退++; continue }
    try { position = await choose(api, position, back) } catch { skipped.退出菜单失败++; continue }
  }
  if (!mine.has(position.menu.audit.view.places.player)) { skipped.不在我的地点++; continue }
  for (const choice of position.menu.choices.filter(row => row.kind === 'open')) {
    let opened
    try { opened = await choose(api, position, choice) } catch { skipped.打开菜单失败++; continue }
    openedScreens++
    const usable = opened.menu.choices.filter(row => !cancels.has(row.id))
    // a8：只报「我声明的菜单」。别人分件里的实体（item:oar / menu:east_landing 等）不归我判。
    // a8：只报「我声明的实体」。open:item:oar / open:loc:east_landing 这些是 a1 的（menu:oar 在 a1-ferryman.json，item:oar 在 world.json）。
    const entityId = choice.id.startsWith('open:') ? choice.id.slice(5) : null
    if (!usable.length && entityId && myEntities.has(entityId)) empties.push(`${id} · ${opened.menu.audit.view.places.player} · ${choice.label || choice.id}`)
  }
}

assert.ok(starts.length > 0, '没有扫到任何登记起点（未跑，不算通过）')
assert.ok(openedScreens > 0, '一个菜单屏都没打开（未跑，不算通过）')
assert.deepEqual(empties, [], '这些组点进去只剩取消：' + empties.join('；'))
const spent = ((Date.now() - began) / 1000).toFixed(1)
const skippedTotal = Object.values(skipped).reduce((a, b) => a + b, 0)
console.log(`分组不留空门：扫了 ${starts.length} 个起点（全库 ${everyStart.length} 条${full ? '，全量' : '，抽样'}）/${openedScreens} 个菜单屏，用了 ${spent} 秒。`)
// a8 那条：抽样必须在屏幕上写明「它没覆盖什么」——「抽样」这个词不承载信息，承载信息的是它漏掉了谁。
if (!full) console.log(`  ⚠ 这只是抽样，不是全验：全库 ${everyStart.length - starts.length} 条起点这次没走。a9 报的「ferry-force-oar · loc:east_landing · 看看桨」空门就在没被抽到的部分——而那是 a1 的。全量请跑 --all。`)
console.log(`跳过 ${skippedTotal} 处：` + Object.entries(skipped).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join('、'))
// 同名不等于重复（a9-26 补充）：同一屏不得出现两条一模一样的标签。
// 我这片九处同名项全是状态分版（互斥条件），运行期扫到它们从不共存——
// 这条断言就是守这个前提：谁把条件写松了，两条会同时出现，立刻红。
const normal = value => String(value).replace(/[，。：、（）()\s]/g, '')
const duplicated = new Set()
// 这一轮循环自己数自己的分母——原来那句绿借用了上一轮的 openedScreens，
// 于是「第二轮扫了几屏」没人知道：它可能是 0，而输出看起来是 200。
let labeledScreens = 0
// a17 那条：文件变了吗要用数量做锚；同理「这一轮跳过了多少」也要有数——
// 下面三个 catch { continue } 原来静默跳过，于是「跳过 205 处」只统计了第一轮。
let labeledSkipped = 0
for (const id of starts) {
  let position
  try { position = (await openRegistered(api, id)).position } catch { labeledSkipped++; continue }
  if (position.menu.mode !== 'walk') {
    const back = position.menu.choices.find(row => cancels.has(row.id))
    if (!back) continue
    try { position = await choose(api, position, back) } catch { labeledSkipped++; continue }
  }
  if (!mine.has(position.menu.audit.view.places.player)) continue
  for (const choice of position.menu.choices.filter(row => row.kind === 'open')) {
    let opened
    try { opened = await choose(api, position, choice) } catch { labeledSkipped++; continue }
    labeledScreens++
    const labels = opened.menu.choices.filter(row => !cancels.has(row.id)).map(row => normal(row.label))
    if (new Set(labels).size !== labels.length)
      duplicated.add(`${id} · ${opened.menu.audit.view.places.player} · ${choice.label}`)
  }
}
assert.ok(labeledScreens > 0, '同名标签这一轮一屏都没扫到（0 屏）——下面那句「没有两条一样的标签」是空集合的结论')
assert.deepEqual([...duplicated], [], '这些屏上出现了两条同样的标签：' + [...duplicated].join('；'))
console.log(`同名分版：扫了 ${labeledScreens} 个打开的菜单屏 / ${duplicated.size} 处重复（前者是扫到的数、会变；后者是我片的地点集合 ${mine.size} 个，永远对）· 这一轮跳过 ${labeledSkipped} 处`)