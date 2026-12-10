/*
 * a8 第一读者：三类问题扫描（只读，按需跑）
 *
 *   A. 收场以后还留着旧屏：末态 ending 已定，菜单里仍有 open:/go:（除了「走开/收场」这类）
 *   B. 点了没反应、结论要再点一次：选择返回了状态变化，但 text / voices / replies 三者都为空
 *      （只看 text 会把「人物回话走 replies」的选项误报成没反应——按 a3 的更正改的）
 *   C. 同一菜单两个选项后果一样：changes 完全相同（且都不是空）
 *
 * 用法：node records/audits/a8-first-reader.mjs
 * 只读；不写内容、不新建起点；无论结果都 exit 0。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from '../../api.mjs'

const respond = createApi().respond
// 「凡有 continue，抬头要报跳过了几个、为什么」（a9 定）：下面每个 continue 都在这里 +1
const skipped = { '起局抛错': 0, '起局没 state': 0, '选项没记到编号': 0, '重放断掉': 0 }
const ids = id => (respond({ op: 'choices', state: id }).choices ?? []).map(r => r.id)
const view = id => (respond({ op: 'choices', state: id }).audit ?? { view: {} }).view
const position = id => respond({ op: 'choices', state: id }).position || {}
const step = (id, c, o) => respond({ op: 'choose', state: id, choice: c, ...(o === undefined ? {} : { outcome: o }) })

const changesById = new Map()
for (const f of readdirSync(new URL('../../content/parts/', import.meta.url)).filter(x => x.endsWith('.json'))) {
  const j = JSON.parse(readFileSync(new URL('../../content/parts/' + f, import.meta.url), 'utf8'))
  const walk = (opts) => { for (const o of opts || []) { if (o.changes && o.changes.length && !changesById.has(o.id)) changesById.set(o.id, JSON.stringify(o.changes)); if (o.options) walk(o.options) } }
  for (const m of j.menus || []) walk(m.options)
}
const findings = []
const failures = []
let screens = 0

for (const f of readdirSync(new URL('../../records/starts/', import.meta.url)).filter(x => x.endsWith('.json'))) {
  const startId = f.replace(/\.json$/, '')
  const file = JSON.parse(readFileSync(new URL('../../records/starts/' + f, import.meta.url), 'utf8'))
  let id
  try { id = respond({ op: 'new', seed: file.seed }).state } catch (e) { failures.push(startId + '：起局抛错'); skipped['起局抛错']++; continue }
  if (!id) { failures.push(startId + '：起局没有 state'); skipped['起局没 state']++; continue }
  let broken = null
  const silent = []
  for (const a of file.actions || []) {
    const before = ids(id).length
    const r = step(id, a.choice, a.outcome)
    if (r.error) { broken = a.choice + '：' + r.error; break }
    if (a.actualOutcome !== undefined && r.outcome !== a.actualOutcome) { broken = a.choice + '：判定结果变了'; break }
    screens++
    const visible = ids(id)
    const byChanges = new Map()
    for (const c of visible) {
      const key = changesById.get(c)
      if (!key) { skipped['选项没记到编号']++; continue }
      if (byChanges.has(key)) findings.push({ kind: 'C 同屏两选项后果一样', author: file.author, start: startId, detail: byChanges.get(key) + ' / ' + c })
      else byChanges.set(key, c)
    }
    if (findings.filter(x => x.start === startId && x.kind.startsWith('C')).length > 3) { /* 只留前几条 */ }
    const said = [r.text, ...(r.voices || []).map(v => v.text || ''), ...(r.replies || []).map(v => v.text || v || '')].join(' ').trim()
    if (!said && (r.changes || []).length && before > 0) silent.push(a.choice)
    if (silent.length >= 2) break
    id = r.state
  }
  if (broken) { failures.push(startId + '：' + broken); skipped['重放断掉']++; continue }
  if (silent.length >= 2) findings.push({ kind: 'B 点了没反应（要再点一次才看见结果）', author: file.author, start: startId, detail: silent.join(' → ') })
  const end = position(id).ending
  if (end) {
    const name = end && typeof end === 'object' ? (end.id || JSON.stringify(end)) : end
    const leftovers = ids(id).filter(c => c.startsWith('open:') || c.startsWith('go:'))
    if (leftovers.length) findings.push({ kind: 'A 收场后还留着 open:/go:', author: file.author, start: startId, detail: 'ending=' + name + '，' + leftovers.slice(0, 5).join(',') })
  }
}

console.log('登记起点 ' + readdirSync(new URL('../../records/starts/', import.meta.url)).filter(x => x.endsWith('.json')).length + ' 个；逐屏 ' + screens + '；重放失败 ' + failures.length + '。')
console.log('跳过了 ' + Object.values(skipped).reduce((a, b) => a + b, 0) + ' 次 continue：' +
  Object.entries(skipped).map(([k, v]) => k + ' ' + v).join('、') + '（不静默）')
const byKind = {}
for (const f of findings) (byKind[f.kind] ||= []).push(f)
if (!findings.length) console.log('三类都没有发现。')
for (const k of Object.keys(byKind).sort()) {
  console.log('\n== ' + k + '（' + byKind[k].length + '）')
  const byAuthor = {}
  for (const f of byKind[k]) (byAuthor[f.author || '?'] ||= []).push(f)
  for (const a of Object.keys(byAuthor).sort()) {
    console.log('  -- ' + a + '（' + byAuthor[a].length + '）')
    for (const f of byAuthor[a].slice(0, 6)) console.log('     ' + f.start + ' | ' + f.detail)
  }
}
if (failures.length) { console.log('\n== 重放失败'); for (const f of failures) console.log('  ' + f) }
process.exitCode = 0