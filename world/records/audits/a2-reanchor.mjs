import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
// 用法：node records/audits/a2-reanchor.mjs checks/a2-pit.mjs
//
// 重算自锚阈值（下限 = 当前行数 − minGap + 1）。
//
// a17/a1 那条：**锚必须唯一**——命中两次时 replace 会静默改错地方，
// 而「out === before」只在完全没命中时响，抓不到「命中两次」。
// 命中两次比完全没命中常见得多（同名代码的注释与正文、自锚那一节与正文那一节）。
const path = process.argv[2]
let s = readFileSync(path, 'utf8')
const before = s
const lines = s.split('\n')
const starts = lines.map((l, i) => (/^const \w+ = (play|playFrom)\(/.test(l) ? i : -1)).filter(i => i >= 0)
const gaps = []
for (let i = 1; i < starts.length; i++) { const g = starts[i] - starts[i - 1]; if (g >= 3) gaps.push(g) }
const minGap = gaps.length ? Math.min(...gaps) : 5
const floor = lines.length - minGap + 1
let problem = null
const skipped = []
// ① 单次锚：必须恰好命中 1 次
// 0 次 = 这份检查没有这类锚（正常，跳过）；>1 次 = 危险（静默改错地方，停下）
const once = (re, to, label) => {
  const n = [...s.matchAll(new RegExp(re.source, 'g'))].length
  if (n === 0) { skipped.push(label); return }
  if (n > 1) { problem = '锚「' + label + '」命中 ' + n + ' 次（应为 1）'; return }
  s = s.replace(re, to)
}
once(/if \(lineCount < \d+\)/, 'if (lineCount < ' + floor + ')', 'lineCount')
once(/const margin = selfLines\.length - \d+/, 'const margin = selfLines.length - ' + floor, 'margin')
// ② 这条本来就是「应 ≥N，原」多处（每个块一句）——允许 >0，但必须是 0 才算错
{
  const n = [...s.matchAll(/应 ≥\d+，原/g)].length
  if (n > 0) s = s.replace(/应 ≥\d+，原/g, '应 ≥' + floor + '，原')
}
if (problem) { console.error('✗ ' + path + '：' + problem + '（未写入）'); process.exitCode = 1 }
// 没命中 = 锚已经是最优值（余量已等于 minGap-1），不是错；只有「该改却没改」才是错。
else if (s === before) { console.log(path + ' :: ' + lines.length + ' 行, 下限 ' + floor + '（不需要改）' + (skipped.length ? '；这份没有的锚：' + skipped.join(',') : '')) }
else {
  const tmp = path + '.' + randomUUID() + '.tmp'
  writeFileSync(tmp, s, { flag: 'wx' })
  try { renameSync(tmp, path) } finally { rmSync(tmp, { force: true }) }
  console.log(path + ' :: ' + lines.length + ' 行, minGap ' + minGap + ', 下限 ' + floor + ', 余量 ' + (lines.length - floor) + (skipped.length ? '（这份没有的锚：' + skipped.join(',') + '）' : ''))
}
