import { readFileSync, writeFileSync } from 'node:fs'

/*
 * 同步 FLOOR（我的 7 份检查的行数下限）。用法：node checks/kit/a1-floor.mjs a1-ferry a1-market …
 *
 * 它做三件：① 算「行数 − 最小节 + 1」并写回 ② 回读核对（写完之后再数一次，行数不变、值 = 重算值）③ 幂等（已在本值就不动）
 *
 * ⚠ 它守不住什么（a17：写进文件头）：
 *   - 它不能证明「工具和检查同口径」。两处各算一遍再对账需要能起子进程（execSync）—— 那被沙箱挡了（EPERM）。
 *   - 但 measure() 是可以被 import 的（a4：同进程动态 import 不需要跨进程），所以检查那边可以 import 它来对账。
 *   - 它自己守的是「工具前后一致」（回读核对）和「不越界改东西」（回读后行数不变）。
 *
 * 口径：行数 = 源文件按 \n 切的行数；最小节 = 相邻节头间距里 >= 3 的最小值（末尾那一段也算一节）。
 */

export function measure(src) {
  const rows = src.split('\n')
  const marks = []
  rows.forEach((l, i) => { if (l.startsWith('// --- ')) marks.push(i) })
  const gaps = []
  for (let k = 1; k < marks.length; k++) gaps.push(marks[k] - marks[k - 1])
  gaps.push(rows.length - marks.at(-1))
  const real = gaps.filter(g => g >= 3)
  // a1 的 bug：没有节头的文件里 Math.min(...[]) 是 Infinity，于是 want 变成 -Infinity，
  // 而 -Infinity 是一个合法字面量（node --check 会过），它被写进文件之后自锚永远失效。
  // 所以没有节头时返回 null —— 调用方必须跳过，不能写。
  if (!real.length) return { lines: rows.length, smallest: null, want: null }
  const smallest = Math.min(...real)
  return { lines: rows.length, smallest, want: rows.length - smallest + 1 }
}

// 只有被当作脚本直接跑时才写文件；被 import 时只导出 measure（a4 那条：同进程 import 不会写世界）
const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('a1-floor.mjs')
if (isMain) {
  for (const f of process.argv.slice(2)) {
    const p = 'checks/' + f + '.mjs'
    const src = readFileSync(p, 'utf8')
    const before = measure(src)
    const now = Number((src.match(/const FLOOR = (\d+)/) ?? [])[1])
    if (before.want === null) { console.log(f + ' 跳过：这份文件没有节头（没有「按节判」的对象），它的 FLOOR 要手填行数' ); continue }
    if (now === before.want) { console.log(f + ' 已在本值（' + now + '）——没动文件（幂等）'); continue }
    // 双保险（a8 补的）：不只验「是有限正整数」，还要验「和它比的那个量对得上」。
    // a8 的现场：minGap = 0 时 want = 行数 + 1 —— 那是一个「合法」的数，而它让下限比文件还长，
    // 于是自锚会报「文件被截断」，而那是一个误导性的报错（真因是「算不出最小节」）。
    if (!Number.isSafeInteger(before.want) || before.want <= 0) { console.log(f + ' ✗ 算出来的下限不是正整数（' + before.want + '）——不写文件'); continue }
    if (before.want > before.lines) { console.log(f + ' ✗ 算出来的下限（' + before.want + '）比文件行数（' + before.lines + '）还长——不写文件（那会让自锚报「被截断」，而真因是算错了）'); continue }
    // ⚠ 下面两条现在是【前摄】（a4/a9 那条）：以现在的 measure() 实现，它们造不出输入——
    //   smallest 来自 gaps.filter(g => g >= 3)，所以必然 ≥ 3；want = lines − smallest + 1 ≤ lines − 2。
    //   而 want === null 那条（第 40 行）已经挡住「没有节头」。
    //   它们的价值是「防有人把 measure() 改成会返回负/超长值的版本」—— 不是「现在有用」。
    //   这一点写在这里，否则它们就是两条「在，但永远不响」的句子。
    if (before.smallest === null || !Number.isFinite(before.smallest)) { console.log(f + ' ✗ 最小节算不出来（' + before.smallest + '）——不写文件'); continue }
    writeFileSync(p, src.replace(/const FLOOR = \d+/, 'const FLOOR = ' + before.want))
    const back = readFileSync(p, 'utf8')
    const after = measure(back)
    const wrote = Number((back.match(/const FLOOR = (\d+)/) ?? [])[1])
    if (after.lines !== before.lines) { console.log(f + ' ✗ 写回之后行数变了（' + before.lines + ' → ' + after.lines + '）——这个工具改了不该改的东西'); continue }
    if (wrote !== after.want) { console.log(f + ' ✗ 写回后对不上：文件里 ' + wrote + '，重算 ' + after.want); continue }
    console.log(f + ' FLOOR ' + now + ' → ' + wrote + '（回读核对：行数 ' + after.lines + '，最小节 ' + after.smallest + '，算出 ' + after.want + '）')
  }
}