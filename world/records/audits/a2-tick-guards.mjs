import { readFileSync, readdirSync } from 'node:fs'
/*
 * tick 规则能不能「让自己不再命中」（2026-12-02 定版，a9 补了第②种）
 *
 * 引擎：tick 每拍跑一遍所有规则；条件都对得上的几条里只用一条（先写的赢）。
 * 一条 tick 规则若不能自排他，它会每拍重命中，永久遮住它后面那些 —— 检查也不报。
 *
 * 三种自排他方式（a9 实测三种都是真的）：
 *   ① if 里的 not-fact 守卫被自己的 then 写
 *   ② if 里有 compare，而自己的 then 改变那个数值（如 adrian_turns < 1 → +1）
 *      —— 这条最难判（要读增减方向），所以只做提示，不配 exitCode（a9-180）
 *   ③ if 里有 present，而自己的 then 会让人/物不在那儿（move）
 *
 * 判据要认全部三种 —— 只认①会把②③的规则报成假阳性（a9 那条就是②）。
 */
const dir = process.argv[2] ?? 'content/parts'
const prefix = process.argv[3] ?? 'a2'
const files = readdirSync(dir).filter(f => (!prefix || new RegExp('^' + prefix + '(-|\\.)').test(f)) && f.endsWith('.json'))
const hard = [], soft = []
let ticks = 0
const flat = (r) => (r.then ?? []).flatMap(t => [...(t.changes ?? []), t])
for (const f of files) {
  let p; try { p = JSON.parse(readFileSync(dir + '/' + f, 'utf8')) } catch { continue }
  for (const r of p.rules ?? []) {
    if (!r.when?.tick) continue
    ticks++
    const w = flat(r)
    const writes = w.filter(c => c.now && !String(c.now).startsWith('not ')).map(c => c.now)
    const learns = w.some(c => c.learn) && (r.if ?? []).some(c => c.not?.knows)
    const guards = (r.if ?? []).filter(c => c.not?.fact).map(c => c.not.fact)
    const presents = (r.if ?? []).filter(c => c.present)
    const compares = (r.if ?? []).filter(c => c.compare)
    const moves = w.filter(c => c.move)
    const adds = w.filter(c => c.add || c.set)
    // ① 守卫被自己写
    if (guards.some(g => writes.includes(g)) || learns) continue
    // ③ present 但自己会挪走那个人/物
    if (presents.length && moves.length) {
      const moved = moves.some(m => presents.some(pr => (typeof pr.present === 'string' ? pr.present : '') === m.move))
      if (moved) continue
    }
    // ② compare 但自己改了那个数
    if (compares.length && adds.length) {
      soft.push(f + ' ' + r.id + ' :: 靠 compare 自排他（' + compares.map(c => c.compare + ' ' + c.op + ' ' + c.to).join(',') + ' 而 then 动 ' + adds.map(a => a.add ?? a.set).join(',') + '）——提示，不判错')
      continue
    }
    hard.push(f + ' ' + r.id + ' :: 三种自排他方式都没有 → 会永久重命中，遮住后面的规则')
  }
}
for (const w of hard) console.log('✗ ' + w)
for (const w of soft) console.log('⚠ ' + w)
if (!ticks) { console.log('✗ 分母为零：一条 tick 规则都没读到'); process.exitCode = 2 }
else {
  console.log('本闸覆盖：三种自排他方式（not 被自己写 / compare 改区间 / present 被 move 走）；**compare 那种只提示**（要读数值增减方向）。')
console.log('扫了 ' + files.length + ' 个分件 / ' + ticks + ' 条 tick 规则：硬问题 ' + hard.length + ' 处，靠 compare 的 ' + soft.length + ' 处')
  process.exitCode = hard.length ? 1 : 0
}
