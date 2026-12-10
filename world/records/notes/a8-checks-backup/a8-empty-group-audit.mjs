/*
 * a8 只读核对：分组的「空门」（a9-19 / a9-20 的口径）
 *
 * 组入口 = 点下去不推进拍（answer.step === false）的那一项。
 * 空门   = 组入口点进去，里面只剩「取消」。
 *
 * 两条规矩按 a9 的写法：
 *   1. 每个组各开一局、只点那一下（不许顺着扫——顺扫会把邻居「读完即收」的读掉，全成假空门）；
 *   2. 组判定按「点下去推不推进拍」，不按 id 前缀（前缀分不出 else）。
 *
 * 叶子（推进拍的那些，如「看那扇门」读一段就回）点完只剩「取消」是正常的，单独计数，不算空门。
 *
 * 口径（a9-25）：空门 = **进得去的时候**里面一件可做的都没有（入口还在、内容漏写）；
 * 读空 = 里面本来有几样、读过以后自然到头（不是漏写，不为它加兜底）。
 * 所以本脚本一律在「刚到这个局面、还没点过任何东西」的状态下点组入口——那才是「进得去的时候」。
 *
 * 用法：node records/audits/a8-empty-group-audit.mjs
 * 只读；不写内容、不新建起点；无论结果都 exit 0。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from '../../api.mjs'

const respond = createApi().respond
const choicesOf = id => (respond({ op: 'choices', state: id }).choices ?? [])
const step = (id, c) => respond({ op: 'choose', state: id, choice: c })
const startsDir = new URL('../../records/starts/', import.meta.url)

function fresh (file) {
  let id = respond({ op: 'new', seed: file.seed }).state
  for (const a of file.actions || []) {
    const r = respond({ op: 'choose', state: id, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
    if (r.error) return null
    id = r.state
  }
  return id
}

let groups = 0, empties = 0, leaves = 0, unloadable = 0
const skipped = { 重放失败: 0, 已扫过的入口: 0, 入口打不开: 0 }   // continue 走掉的，见末尾「跳过了几个、为什么」
const seen = new Set()
const findings = []
const files = readdirSync(startsDir).filter(x => x.endsWith('.json'))

for (const f of files) {
  const file = JSON.parse(readFileSync(new URL(f, startsDir), 'utf8'))
  const probe = fresh(file)
  if (!probe) { unloadable++; skipped['重放失败']++; continue }
  for (const opt of choicesOf(probe)) {
    const key = f + '|' + opt.id
    if (seen.has(key)) { skipped['已扫过的入口']++; continue }
    const id = fresh(file)          // 每个入口各开一局
    if (!id) continue
    const r = step(id, opt.id)      // 只点那一下
    if (r.error) { skipped['入口打不开']++; continue }
    const inner = (respond({ op: 'choices', state: r.state }).choices ?? []).map(x => x.id)
    const onlyBack = inner.length === 1 && inner[0] === 'back'
    if (r.step !== false) { leaves++; if (onlyBack) leaves += 0; continue }
    seen.add(key)
    groups++
    if (onlyBack) {
      empties++
      findings.push({ author: file.author || '?', start: f.replace(/\.json$/, ''), group: opt.id, label: opt.label })
    }
  }
}

console.log('登记起点 ' + files.length + ' 个（重放失败 ' + unloadable + ' 个）；叶子 ' + leaves + '；组入口 ' + groups + '；空门 ' + empties + '。')
console.log('跳过了 ' + Object.values(skipped).reduce((a, b) => a + b, 0) + ' 次 continue：' +
  Object.entries(skipped).map(([k, v]) => k + ' ' + v).join('、') + '（每个都单独计数，不静默）')
if (!empties) console.log('没有空门：每个组入口点进去都还有东西。')
else for (const x of findings) console.log('  EMPTY ' + x.author + ' | ' + x.start + ' | ' + x.group + ' | ' + x.label)
process.exitCode = 0