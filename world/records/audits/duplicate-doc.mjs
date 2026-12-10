/*
 * 扫「同一份文档被贴了两遍」（只读）。
 *
 * 判据：.md 文件里，同一段连续文字（默认 ≥12 行且 ≥200 字）**逐字**出现两次，
 * 且这一段的**不同行占多数**（≥60%）——只认逐字相同，不做相似度。
 *
 * 为什么要「不同行占多数」：菜单路线、起点 actions 这类块本来就会重复同样的行
 * （一路 check_moon ×15 就是逐字相同的 15 行），那是**数据**，不是粘贴事故。
 * 我第一次没加这一条，把 r1/r2 两份整体试玩报告里的 action 序列报成了重复（假红）。
 *
 * 用法：
 *   node records/audits/duplicate-doc.mjs
 *   node records/audits/duplicate-doc.mjs --min 8
 *   node records/audits/duplicate-doc.mjs --json
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const argv = process.argv.slice(2)
const wantJson = argv.includes('--json')
const at = argv.indexOf('--min')
const minLines = at >= 0 ? Number(argv[at + 1]) || 12 : 12
const minChars = 200
const minDistinctRatio = 0.6

const generated = text => /自动生成|改了会被覆盖/.test(text.split('\n').slice(0, 3).join('\n'))

const dirs = ['records', 'records/notes', 'records/audits', 'records/decisions', 'records/journal', 'records/reviews', '.']
const files = []
for (const dir of dirs) {
  let list = []
  try { list = readdirSync(dir) } catch { continue }
  for (const name of list) {
    if (!name.endsWith('.md')) continue
    const path = dir === '.' ? name : join(dir, name)
    try { if (statSync(path).isFile()) files.push(path) } catch {}
  }
}

const distinctEnough = seg => {
  const rows = seg.split('\n').filter(row => row.trim())
  if (!rows.length) return false
  const distinct = new Set(rows).size / rows.length
  const substantial = rows.filter(row => row.trim().length >= 30).length
  return distinct >= minDistinctRatio && substantial >= 3
}

function findRepeat(text) {
  const lines = text.split('\n')
  const n = lines.length
  let best = null
  for (let len = Math.min(120, Math.floor(n / 2)); len >= minLines && !best; len--) {
    for (let i = 0; i + len <= n && !best; i++) {
      const seg = lines.slice(i, i + len).join('\n')
      if (seg.trim().length < minChars || !distinctEnough(seg)) continue
      const tail = lines.slice(i + 1).join('\n')
      const found = tail.indexOf(seg)
      if (found < 0) continue
      const againLine = (lines.slice(0, i + 1).join('\n') + tail.slice(0, found)).split('\n').length
      best = { lines: len, first: i + 1, again: againLine }
    }
  }
  return best
}

const hits = []
let skipped = 0
for (const path of files) {
  const text = readFileSync(path, 'utf8')
  // 自动生成的文件（records/checks.md 之类）跳过：每次 team_check 都重写，
  // 两次输出里出现逐字相同的 12 行是正常的，不该由作者去改。
  if (generated(text)) { skipped++; continue }
  const hit = findRepeat(text)
  if (hit) hits.push({ path, ...hit })
}

if (wantJson) console.log(JSON.stringify({ scanned: files.length - skipped, skipped, minLines, minDistinctRatio, hits }, null, 2))
else {
  console.log('扫了 ' + (files.length - skipped) + ' 个手写 .md 文件（跳过 ' + skipped + ' 个自动生成的；判据：同一段连续文字 ≥' + minLines + ' 行且 ≥' + minChars + ' 字、逐字出现两次、且不同行占 ≥' + Math.round(minDistinctRatio * 100) + '%）')
  if (!hits.length) console.log('没有整段重复的文档。')
  else {
    console.log('\n【问题】整段被贴了两遍：' + hits.length + ' 个文件')
    for (const hit of hits) console.log('  ' + hit.path + ' · 第 ' + hit.first + ' 行起 ' + hit.lines + ' 行，又在第 ' + hit.again + ' 行出现')
    console.log('\n修法：保留接得上的那一份，另一份删掉；清完再跑一次确认 0。')
    console.log('防复发：长文档只允许整份重写或追加到末尾，禁止整段粘贴；改完立刻回读核对（a9-48）。')
  }
}
if (hits.length) process.exitCode = 1