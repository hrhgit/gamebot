import { readFileSync, readdirSync } from 'node:fs'
/*
 * 带 check 的选项：每一档 outcome 必须有 label 和 text（2026-12-02，我自己踩的）
 *
 * 踩法：我给 cross_in_the_dark 写了三档 changes + text，**没写 label**。
 * 结果：不是「这一项不出现」，而是 **`op:'choices'` 整个返回 { error: "…没有为判定结果 success 写标签和后果" }**
 *       → 所有走那条路的起点全断，而报错点看起来离我真因很远。
 *
 * 判据：o.check 存在时，o.outcomes 的每一档都要有
 *   ① label（非空字符串）
 *   ② changes 或 text 至少一个（「后果」）
 */
const dir = process.argv[2] ?? 'content/parts'
const prefix = process.argv[3] ?? 'a2'
const files = readdirSync(dir).filter(f => (!prefix || new RegExp('^' + prefix + '(-|\\.)').test(f)) && f.endsWith('.json'))
const problems = []
let checked = 0
for (const f of files) {
  let p; try { p = JSON.parse(readFileSync(dir + '/' + f, 'utf8')) } catch { continue }
  for (const m of p.menus ?? []) for (const o of m.options ?? []) {
    if (!o.check) continue
    checked++
    if (!o.outcomes) { problems.push(f + ' ' + m.id + '/' + o.id + ' :: 有 check 但没有 outcomes'); continue }
    for (const [k, v] of Object.entries(o.outcomes)) {
      if (typeof v?.label !== 'string' || !v.label.trim()) problems.push(f + ' ' + m.id + '/' + o.id + ' :: 档 ' + k + ' 缺 label（会让整个 choices 返回 error）')
      if (!(v?.changes ?? []).length && !v?.text) problems.push(f + ' ' + m.id + '/' + o.id + ' :: 档 ' + k + ' 既没 changes 也没 text')
    }
  }
}
for (const w of problems) console.log('✗ ' + w)
if (!checked) { console.log('✗ 分母为零：一个带 check 的选项都没读到'); process.exitCode = 2 }
else { console.log('扫了 ' + files.length + ' 个分件 / ' + checked + ' 个带 check 的选项；三档格式问题 ' + problems.length + ' 处'); process.exitCode = problems.length ? 1 : 0 }
