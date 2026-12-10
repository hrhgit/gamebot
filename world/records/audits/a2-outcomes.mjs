import { readFileSync, readdirSync } from 'node:fs'
/*
 * 带 check 的选项：三档 outcomes 的 changes 是不是真的不同（a16 的可判判据）
 *
 * 判据不是「正文像不像」——文本可以编六种说法而世界只动一次。
 * 判据是 changes 的内容。
 *
 * 三档语义（numbers/base.json）：success 做成 / partial 没成但没吃大亏 / failure 没成还吃亏。
 *   → 三档 changes 全空     = 动作却全空（缺陷）
 *   → 三档完全相同          = 世界只动了一次（缺陷）
 *   → 部分两档相同          = 要看是哪两档（partial 与 failure 相同 = 「没成」和「没成还吃亏」在世界上一样）
 */
const dir = process.argv[2] ?? 'content/parts'
const prefix = process.argv[3] ?? 'a2'
const sig = (arr) => JSON.stringify((arr ?? []).map(c => JSON.stringify(c)).sort())
const files = readdirSync(dir).filter(f => (!prefix || new RegExp('^' + prefix + '(-|\\.)').test(f)) && f.endsWith('.json'))
let total = 0
const empty = [], same = [], partialSame = []
for (const f of files) {
  const p = JSON.parse(readFileSync(dir + '/' + f, 'utf8'))
  for (const m of p.menus ?? []) for (const o of m.options ?? []) {
    if (!o.check || !o.outcomes) continue
    total++
    const keys = Object.keys(o.outcomes)
    if (keys.length < 2) continue
    const sigs = keys.map(k => [k, sig(o.outcomes[k].changes)])
    const uniq = new Set(sigs.map(x => x[1]))
    if (sigs.every(x => x[1] === '[]')) empty.push(f + ' ' + m.id + '/' + o.id)
    else if (uniq.size === 1) same.push(f + ' ' + m.id + '/' + o.id)
    else if (uniq.size < sigs.length) {
      const dup = sigs.filter(x => sigs.filter(y => y[1] === x[1]).length > 1).map(x => x[0])
      partialSame.push(f + ' ' + m.id + '/' + o.id + ' （' + dup.join('=') + '）')
    }
  }
}
for (const x of empty) console.log('✗ 三档全空：' + x)
for (const x of same) console.log('✗ 三档相同：' + x)
for (const x of partialSame) console.log('⚠ 两档相同：' + x)
if (!total) { console.log('✗ 分母为零：一个带 check 的选项都没读到——「0 问题」不算数'); process.exitCode = 2 }
else {
  console.log('本闸覆盖：带 check 的选项的三档 changes 差异；**不覆盖正文与 changes 是否自洽**（那要人看，a1 那条）。')
console.log('扫了 ' + files.length + ' 个分件 / ' + total + ' 个带 check 的选项：三档全空 ' + empty.length + '，三档相同 ' + same.length + '，两档相同 ' + partialSame.length)
  process.exitCode = (empty.length || same.length) ? 1 : 0
}
