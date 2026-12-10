/*
 * a8 只读核对：人走了还在？（按需跑，不进 team_check）
 *
 * 实际做到的两件事（说明与实现一致）：
 *   A. 「说有人、现场没人」：一屏的 text / voices / replies（有哪个用哪个）里出现
 *      「坐着/站着/蹲着/靠在/站在 + 人/他/她」这类在场描述，而该地点没有任何角色实体；
 *      正文里同时出现「一个人也没有 / 这儿没人」这类明确说法的不报（那是「确实没人」的写法）。
 *   C. 收场以后：用公开的 choices.position.ending 判断末态已收场，菜单里仍有 open:char:*。
 *      输出里会报「看了几个终局末态」，并给至少一个真实样例。
 *
 * 重放按登记文件走：带 actualOutcome 的选项要核对这次判定结果是否仍是那个值，
 *   变了就记成重放失败（不是文案发现）——否则判定数值调整后，老起点会「假通过」。
 *
 * 想做但没做的反向（「说这里没人、现场有人」）：中文里「没有一个人问…」「厅里没有一个人应声」
 *   是讲行为不是讲在场，实测 25 条全是误报，所以只保留 A 这一个方向。
 * 另外报一类信息（不算违规）：go:char:X 走过去时 X 不在那里——定时人物可能刚走，属正常玩法。
 *
 * 明确不做：
 *   - 类别 3「别人嘴里提到他时用的是旧地点」：得先知道每句在说谁、说的哪个地方，自动判不可靠。
 *   - 不按名字猜语义：girl_left 是「玩家走了」、wei_qi_dismissed 是「撤了差事」、north_cleared 是
 *     「地方收拾过了」，靠键名扫必然误报，所以整套只看场景状态。
 *
 * 用法：node records/audits/a8-presence-audit.mjs
 * 只读：不写 records/、不改 content/、不新建起点；无论结果都 exit 0。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from '../../api.mjs'

const respond = createApi().respond
const ids = id => (respond({ op: 'choices', state: id }).choices ?? []).map(r => r.id)
const view = id => (respond({ op: 'choices', state: id }).audit ?? { view: {} }).view
const position = id => respond({ op: 'choices', state: id }).position || {}
const step = (id, c, o) => respond({ op: 'choose', state: id, choice: c, ...(o === undefined ? {} : { outcome: o }) })

const PRESENCE = /(坐着|站着|蹲着|靠着|坐在|蹲在|靠在|站在)[^。；]{0,12}(人|他|她|一个|那个)|(一个人|有人)(坐着|站着|蹲着|坐在|蹲在|靠在|站在)/
const EMPTY = /(一个人也没有|一个人都没有|这儿没人|这里没人|屋里没人|屋子里没人)/
const screenText = r => [r.text, ...(r.voices || []).map(v => v.text || ''), ...(r.replies || []).map(v => v.text || v || '')].join(' ').replace(/\s+/g, ' ').trim()

const starts = readdirSync(new URL('../../records/starts/', import.meta.url)).filter(f => f.endsWith('.json'))
const findings = []
const infos = []
const failures = []
let screens = 0
let endingStates = 0
const endingSamples = []

for (const f of starts) {
  const startId = f.replace(/\.json$/, '')
  const file = JSON.parse(readFileSync(new URL('../../records/starts/' + f, import.meta.url), 'utf8'))
  let id
  try { id = respond({ op: 'new', seed: file.seed }).state } catch (e) { failures.push(startId + '：起局抛错（' + e.message + '）'); continue }
  if (!id) { failures.push(startId + '：起局没有 state'); continue }
  let broken = null
  for (const a of file.actions || []) {
    const r = step(id, a.choice, a.outcome)
    if (r.error) { broken = a.choice + '：' + r.error; break }
    if (a.actualOutcome !== undefined && r.outcome !== a.actualOutcome) {
      broken = a.choice + '：判定结果变了（登记 ' + a.actualOutcome + '，这次 ' + r.outcome + '）'
      break
    }
    id = r.state
    screens++
    const places = (view(id).places) || {}
    const here = places.player
    const who = Object.keys(places).filter(k => k.startsWith('char:') && places[k] === here)
    const txt = screenText(r)
    if (!txt) continue
    if (PRESENCE.test(txt) && !who.length && !EMPTY.test(txt)) {
      findings.push({ kind: 'A 说有人、现场没人', start: startId, author: file.author, at: here, step: a.choice, text: txt.slice(0, 80) })
    }
  }
  if (broken) { failures.push(startId + '：' + broken); continue }

  const rawEnd = position(id).ending
  const end = rawEnd && typeof rawEnd === 'object' ? (rawEnd.id || rawEnd.name || JSON.stringify(rawEnd)) : rawEnd
  if (end) {
    endingStates++
    const chars = ids(id).filter(c => c.startsWith('open:char:'))
    if (chars.length) findings.push({ kind: 'C 收场以后还能开人物菜单', start: startId, author: file.author, detail: 'ending=' + end + '，仍可开：' + chars.join(',') })
    else if (endingSamples.length < 3) endingSamples.push(startId + '（ending=' + end + '，菜单里没有 open:char）')
  }
  for (const c of ids(id)) {
    if (!c.startsWith('go:char:')) continue
    const name = 'char:' + c.slice('go:char:'.length)
    const r = step(id, c)
    if (r.error) continue
    const after = view(r.state)
    if (after.places[name] !== after.places.player) {
      infos.push({ start: startId, author: file.author, detail: name + ' 实际在 ' + after.places[name] + '（定时人物刚走属正常）' })
    }
  }
}

console.log('登记起点 ' + starts.length + ' 个；逐屏比对 ' + screens + ' 屏；重放失败 ' + failures.length + ' 个；看了 ' + endingStates + ' 个终局末态。')
console.log('检查项：A 说有人、现场没人；C 收场后仍可开人。未做：反向「说没人」与类别 3（别处提错地点）。')
if (endingStates) console.log('终局末态样例：' + endingSamples.join('；'))
if (failures.length) {
  console.log('\n== 重放失败（不是文案问题，可能是起点过期或判定数值变了）')
  for (const f of failures) console.log('  ' + f)
}
const byKind = {}
for (const f of findings) (byKind[f.kind] ||= []).push(f)
if (!findings.length) console.log('\nA / C 都没有发现。')
for (const k of Object.keys(byKind).sort()) {
  console.log('\n== ' + k + '（' + byKind[k].length + '）')
  for (const f of byKind[k]) console.log('  ' + (f.author || '?') + ' | ' + f.start + (f.at ? ' @' + f.at : '') + (f.step ? ' [' + f.step + ']' : '') + ' ' + (f.text || f.detail || ''))
}
if (infos.length) {
  console.log('\n== 信息（不算违规）：go:char 走过去时人不在（' + infos.length + '）')
  for (const f of infos) console.log('  ' + f.author + ' | ' + f.start + ' | ' + f.detail)
}
process.exitCode = 0