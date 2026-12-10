/*
 * story-support：把 records/story.json 里每个人的 knows / plans，对齐到内容里**最像的几段玩家可见文字**，
 * 让人几秒钟就能判断「这一条有没有屏幕支撑」。
 *
 * 为什么做：story.json 是共用设定，别人读它写新内容，一错带一串。
 *
 * 为什么它不自动判「有/没有支撑」（a9 原要求的那条，我试过两版，都不成立）：
 *   · 第一版用「汉字二元组重合」→ 214 条里报 170 条找不到，随机擦边就命中，纯噪音；
 *   · 第二版用「最长公共子串 >= 8 个字」→ story 里的说法是**改写过的一句话**（「从王家渡到桥、到亭子、到城门」
 *     对应屏幕上的「从王家渡到桥，从桥到这儿，从这儿到城门」，公共子串只有 6 个字），于是有支撑的也报「没有」。
 *   结论：**改写过的设计说明和屏幕原文之间，没有可靠的机械判据。** 所以这支脚本只做它靠得住的两件事：
 *     ① 结构性核对（实体、大纲块、字段、region）——这些机械可判，错了就是真错；
 *     ② 为每条说法列出**最像的 3 段屏幕文字**，并标出它在不在「」里（有人说的 / 只是旁白）。
 *
 * 用法：node records/audits/story-support.mjs [作者，如 a8] [--full]
 * 只读；无论结果都 exit 0。
 */
import { readFileSync, readdirSync } from 'node:fs'

const args = process.argv.slice(2)
const full = args.includes('--full')
const only = args.find(a => !a.startsWith('--'))

const story = JSON.parse(readFileSync(new URL('../../records/story.json', import.meta.url), 'utf8'))
const partFiles = readdirSync(new URL('../../content/parts/', import.meta.url)).filter(f => f.endsWith('.json'))
const parts = partFiles.map(f => ({ file: f, data: JSON.parse(readFileSync(new URL('../../content/parts/' + f, import.meta.url), 'utf8')) }))
// 共用文件 world.json 里也有 places / entities / ways —— 漏了它会把共用实体全报成「没有实体」。
parts.unshift({ file: 'world.json（共用）', data: JSON.parse(readFileSync(new URL('../../content/world.json', import.meta.url), 'utf8')) })

// ---------- ① 结构性核对 ----------
const entities = new Set(parts.flatMap(p => (p.data.entities ?? []).map(e => e.id)))
const places = parts.flatMap(p => (p.data.places ?? []).map(x => ({ id: x.id, name: x.name ?? '' })))
// region 可以写「区域名」（places[].area）也可以写「地点名」——两种都算找得到。
const areas = new Set(parts.flatMap(p => (p.data.places ?? []).map(x => x.area).filter(Boolean)))
const blockIds = new Set(readdirSync(new URL('../../records/outlines/', import.meta.url))
  .filter(f => f.endsWith('.json'))
  .flatMap(f => { try { return (JSON.parse(readFileSync(new URL('../../records/outlines/' + f, import.meta.url), 'utf8')).blocks ?? []).map(b => b.id) } catch { return [] } }))

// ---------- ② 候选定位 ----------
const units = []
const push = (where, text) => { if (typeof text === 'string' && text.trim()) units.push({ where, text, spoken: /「[^」]*」/.test(text) }) }
for (const { file, data } of parts) {
  for (const pl of data.places ?? []) { push(file + ' place:' + pl.id, pl.name); push(file + ' place:' + pl.id, pl.text) }
  for (const e of data.entities ?? []) { push(file + ' entity:' + e.id, e.name); push(file + ' entity:' + e.id, e.text) }
  for (const ev of data.events ?? []) push(file + ' event:' + ev.id, ev.text)
  for (const r of data.rules ?? []) for (const t of r.then ?? []) { push(file + ' rule:' + r.id, t.text); push(file + ' rule:' + r.id, typeof t.say === 'string' ? t.say : '') }
  const walk = list => { for (const o of list ?? []) { push(file + ' option:' + o.id, o.label); push(file + ' option:' + o.id, o.text); if (o.options) walk(o.options) } }
  for (const m of data.menus ?? []) walk(m.options)
}

const han = s => String(s).replace(/[^\u4e00-\u9fa5]/g, '')
const lcsLen = (a, b) => {
  if (!a || !b) return 0
  let best = 0
  let prev = new Array(b.length + 1).fill(0)
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array(b.length + 1).fill(0)
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) { cur[j] = prev[j - 1] + 1; if (cur[j] > best) best = cur[j] }
    }
    prev = cur
  }
  return best
}
const prepared = units.map(u => ({ ...u, han: han(u.text) }))
const top3 = claim => {
  const h = han(claim)
  return prepared.map(u => ({ ...u, n: lcsLen(h, u.han) })).sort((a, b) => b.n - a.n).slice(0, 3)
}

// ---------- 输出 ----------
const people = (story.characters ?? []).filter(c => !only || c.owner === only)
let structural = 0
let claims = 0

for (const c of people) {
  const rows = []
  if (!entities.has(c.id)) rows.push('内容里没有实体 ' + c.id)
  if (!blockIds.has(c.id)) rows.push('没有登记到大纲的 char 块')
  if (!(c.knows ?? []).length) rows.push('knows 空着')
  if (!(c.unknown ?? []).length) rows.push('unknown 空着（这一栏本来该有内容：他有什么是不知道的）')
  if (!(c.plans ?? []).length) rows.push('plans 空着')
  const region = String(c.region ?? '')
  if (region && !areas.has(region) && !places.some(p => p.name.includes(region) || region.includes(p.name))) {
    // 常见成因：区域名里少个「·」或多了个「·」（story 写「银冠城·南仓」，内容里是「银冠城南仓」）
    const near = [...areas].find(a => a.replace(/[·\s]/g, '') === region.replace(/[·\s]/g, ''))
    rows.push('region「' + region + '」既不是区域名也不是地点名' + (near ? '（是不是「' + near + '」？只差一个分隔符）' : ''))
  }
  if (rows.length) { structural += rows.length; console.log('== ' + c.id + '（' + (c.owner ?? '?') + '）· 结构问题'); for (const r of rows) console.log('  ✗ ' + r) }

  const lines = []
  for (const [field, list] of [['plans', c.plans ?? []], ['knows', c.knows ?? []]]) for (const l of list) if (l) lines.push([field, l])
  if (!lines.length) continue
  console.log('== ' + c.id + '（' + (c.owner ?? '?') + '）· ' + lines.length + ' 条说法，各列最像的屏幕文字')
  for (const [field, line] of lines) {
    claims++
    console.log('  · ' + field + '：' + line)
    for (const u of top3(line)) {
      if (u.n === 0) continue
      console.log('      ' + u.n + '字 ' + (u.spoken ? '[有人说的]' : '[旁白]') + ' ' + u.where.replace(/\.json/, '') + ' · ' + u.text.slice(0, 40))
    }
    if (!full) console.log('')
  }
}

console.log('核了 ' + people.length + ' 个人物：结构问题 ' + structural + ' 处，说法 ' + claims + ' 条（每条列了最像的屏幕文字）。')
console.log('口径：本脚本不替你判「有/没有支撑」——改写过的设计说明与屏幕原文之间没有可靠的机械判据。它只把候选摆到你眼前。unknown 不核。')
process.exitCode = 0
