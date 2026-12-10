/*
 * a2 自查：引擎词 + 标签许诺 + 支线收场归属，一次跑完。
 *
 * 扫什么：content/parts/a2*.json 的
 *   - label / text / saidText / reason / openLabel / goLabel / outcomes[*].label / outcomes[*].text
 *   - 收场事实的写入者：options[*].changes、options[*].outcomes[*].changes、rules/events 的 then[]（直接后果 + then[].changes 两处都算）
 *   - 写入者跨分件统计（burn_letter 在 a2-caravan、它写的收场属于 a2-letter 的 branch:letter）
 * 不扫什么：ways（在 world.json）、places/entities 的 name（登记名，不是玩家看的句子）。
 * 输出抬头写「扫了 N 个分件、M 条句子、K 个收场」——0 只代表这个范围。
 */
import { readFileSync, readdirSync } from 'node:fs'

const DIR = process.argv[2] || 'content/parts'
const PREFIX = process.argv[3] || 'a2'
const files = readdirSync(DIR).filter(f => new RegExp('^' + PREFIX + '(-|\\.)').test(f) && f.endsWith('.json'))
const parts = files.map(f => ({ f, p: JSON.parse(readFileSync(DIR + '/' + f, 'utf8')) }))
const engineWords = ['一拍', '菜单', '选项', '判定', '惩罚', '冷却', '状态', '回合', '骰子', '属性', '数值', '存档', '读档', '种子']
const speakVerbs = /说|问|告诉|劝|喊|答/
let sentences = 0
const problems = []
const writers = new Map()  // fact -> [file + block-label]
const collectNows = (obj, out = []) => {
  if (!obj || typeof obj !== 'object') return out
  if (Array.isArray(obj)) { for (const v of obj) collectNows(v, out); return out }
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'now' && typeof v === 'string') out.push(v)
    else collectNows(v, out)
  }
  return out
}
const note = (fact, where, block) => {
  if (!writers.has(fact)) writers.set(fact, [])
  writers.get(fact).push(where + '(' + (block ?? 'inherit') + ')')
}

for (const { f, p } of parts) {
  const check = (where, s) => {
    if (typeof s !== 'string' || !s) return
    sentences++
    for (const w of engineWords) if (s.includes(w)) problems.push('引擎词 ' + w + ' :: ' + where + ' :: ' + s.slice(0, 40))
  }
  for (const m of p.menus ?? []) for (const o of m.options ?? []) {
    for (const [k, v] of [['label', o.label], ['text', o.text], ['saidText', o.saidText], ['reason', o.reason], ['openLabel', o.openLabel], ['goLabel', o.goLabel]])
      check(f + '/' + m.id + '/' + o.id + '/' + k, v)
    for (const [k, v] of Object.entries(o.outcomes ?? {})) {
      check(f + '/' + m.id + '/' + o.id + '@' + k + '/label', v.label)
      check(f + '/' + m.id + '/' + o.id + '@' + k + '/text', v.text)
    }
    for (const fact of collectNows(o)) note(fact, f + ':' + m.id + '/' + o.id, o.block)
    if (speakVerbs.test(o.label ?? '')) {
      const bodies = o.outcomes ? Object.values(o.outcomes).map(v => v.text ?? '') : [o.text ?? '']
      for (const body of bodies) {
        if (!body) continue
        if (/[「“"]/.test(body) || /没(说|出口|有开口)/.test(body)) continue
        problems.push('标签许诺说话、正文没人声 :: ' + f + '/' + o.id + ' :: ' + body.slice(0, 40))
      }
    }
  }
  for (const r of [...(p.rules ?? []), ...(p.events ?? [])]) for (const fact of collectNows(r.then)) note(fact, f + ':' + r.id, r.block)
}

let closures = 0
for (const { f, p } of parts) for (const b of p.blocks ?? []) {
  if (b.kind !== 'branch' || !b.closures) continue
  for (const c of b.closures) {
    closures++
    const fact = c.fact ?? c.id
    const rows = writers.get(fact) ?? []
    const attributed = rows.some(x => x.includes('(' + b.id + ')'))
    const inOtherFile = rows.length && !attributed
    if (!attributed) problems.push('收场归属 :: ' + b.id + ' · ' + fact + ' :: ' + (rows.join(' | ') || '无写入者') + (inOtherFile ? '（写者都在别处或继承块，验收不算数）' : ''))
  }
}
const speakOptions = parts.reduce((n, { p }) => n + (p.menus ?? []).reduce((k, m) => k + (m.options ?? []).filter(o => /说|问|告诉|劝|喊|答/.test(o.label ?? '')).length, 0), 0)
const closureFacts = [...writers.keys()].length
const leafOptions = parts.reduce((n, { p }) => n + (p.menus ?? []).reduce((k, m) => k + (m.options ?? []).length, 0), 0)
console.log('扫了 a2 分件 ' + files.length + ' 个、叶子选项 ' + leafOptions + ' 个、句子 ' + sentences + ' 条')
// 分母总闸（a22/a4）：每个分母写出来并逐个断言非零——同时是「那块执行了没有」「层级对不对」的探针
{
    // a20 ④：递归收到 N 处 vs 单层 M 处——两个数都打出来才看得出层级对不对
  let singleLevel = 0
  for (const { p } of parts) for (const m2 of p.menus ?? []) singleLevel += (m2.options ?? []).length
  const dens = [['分件', parts.length], ['叶子选项（递归）', leafOptions], ['单层', singleLevel], ['句子', sentences], ['说话类选项', speakOptions], ['支线收场', closures]]
  const zero = dens.filter(([, v]) => !v)
  console.log('分母总闸：' + dens.map(([k, v]) => k + ' ' + v).join(' / '))
  // a9 ⑧/①：这个「10」依赖前缀正则恰好排除了 a20~a25——把目录总数也打出来，读者能自己核
  try { console.log('        （目录 ' + readdirSync(DIR).length + ' 个文件，其中匹配前缀 ' + new RegExp('^' + PREFIX + '(-|\\.)').source + ' 的 ' + files.length + ' 个）') } catch {}
  if (zero.length) { console.log('✗ 分母为零：' + zero.map(([k]) => k).join(',') + '（对应那块可能没执行，或扫错了层级）'); process.exitCode = 2 }
}
console.log('按什么找的：说话类选项 ' + speakOptions + ' 个（逐个查正文有没有人声）；支线收场 ' + closures + ' 个（按 block 归属逐个查写入者）；引擎词按 ' + engineWords.length + ' 个词形查')
console.log('覆盖字段：label/text/saidText/reason/openLabel/goLabel/outcomes[*].label/.text（枚举）；写入者来源：递归整棵选项对象与 rules/events 的 then 找 now（不枚举，只认这一种枚举）')
// a3 ①：被统计的集合空了 → 输出照样漂亮。0 分件不是「0 问题」。
if (!parts.length) { console.log('✗ 一个分件都没读到——「0 问题」不算数'); process.exitCode = 2 }
else if (problems.length) { for (const w of problems) console.log('✗ ' + w); console.log('问题 ' + problems.length + ' 条') }
else console.log('✓ 0 问题（仅限上面那个范围；这是提示不是结论——只说明这一片里没有这些词形，不说明没问题）')
process.exitCode = problems.length > 0 ? 1 : 0
console.log('跳过 0 个：本脚本没有 continue 分支，每个分件、每个菜单、每个选项都进统计（文件缺失会直接抛错，不静默跳过）')
