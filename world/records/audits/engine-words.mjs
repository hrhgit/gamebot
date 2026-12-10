/*
 * 扫「引擎词」：玩家看得见的文字里不该出现后台术语。
 *
 * 判据（a9）：标签和正文里不许出现「一拍」「菜单」「选项」「判定」「惩罚」「冷却」「状态」这类词。
 * 含糊只是玩家猜不到；**引擎词是直接把后台漏到台前**，一句话就把玩家从世界里拎出来。
 *
 * 高发位置（a12 的观察，实测验证）：**每屏那个「什么也不改变」的寒暄位**
 * （「等一拍过去」「在这儿站一下」），以及**写时间感的段落**。
 *
 * 所以这支分两栏（a9-61：机器能判的写问题，要人判的写候选）：
 *   - 问题：寒暄位（无后果项）里出现引擎词 —— 这类几乎必然要改；
 *   - 候选：其它位置出现 —— 有时是刻意的（例如人物自己在说游戏以外的话），要人看一眼。
 *
 * 2026-11-30 a22 补两处判据缺口（a9 派）：
 *   - outcome：**判定三档的标签**（outcomes[].label）原来整类没扫，它和 label 一样是玩家点的字 → 归**问题**栏；
 *   - reason：**点不动那一项旁边那行字**原来也没扫 → 单列**候选**栏（「最后一枚铜板不够」这种本来就是正常提示，
 *     但「需要判定成功」这种就是后台话），并标「需人走一遍」。
 *
 * 用法：
 *   node records/audits/engine-words.mjs
 *   node records/audits/engine-words.mjs --json
 *   node records/audits/engine-words.mjs --only 一拍
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const wantJson = process.argv.includes('--json')
const onlyAt = process.argv.indexOf('--only')
const only = onlyAt >= 0 ? process.argv[onlyAt + 1] : undefined
const root = process.cwd()
const dir = join(root, 'content/parts')
const WORDS = ['一拍', '菜单', '选项', '判定', '惩罚', '冷却', '状态']
const FIELDS = ['label', 'text', 'saidText', 'openLabel', 'goLabel']

const problems = []
const candidates = []
const reasons = []
let menus = 0
let idle = 0
let outcomes = 0

const hit = (value) => WORDS.filter(word => typeof value === 'string' && value.includes(word))

function scanMenu(menu, file) {
  menus++
  for (const option of menu.options ?? []) {
    // 判定三档的标签：玩家点下去之前读到的那几个字（与 label 同级）
    for (const [id, outcome] of Object.entries(option.outcomes ?? {})) {
      outcomes++
      for (const word of hit(outcome.label)) {
        problems.push({ file, menu: menu.id, option: option.id + '/' + id, field: 'outcomes.label', word, value: outcome.label.slice(0, 80) })
      }
    }
    // 不可选时旁边那行字
    if (typeof option.reason === 'string') {
      for (const word of hit(option.reason)) {
        reasons.push({ file, menu: menu.id, option: option.id, field: 'reason', word, value: option.reason.slice(0, 80) })
      }
    }
    const changes = [...(option.changes ?? []), ...Object.values(option.outcomes ?? {}).flatMap(row => row.changes ?? [])]
    if (changes.length) {
      if (option.options) scanMenu({ id: option.menu, options: option.options }, file)
      continue
    }
    idle++
    for (const field of FIELDS) {
      if (typeof option[field] !== 'string') continue
      for (const word of WORDS) if (option[field].includes(word)) problems.push({ file, menu: menu.id, option: option.id, field, word, value: option[field].slice(0, 80) })
    }
    if (option.options) scanMenu({ id: option.menu, options: option.options }, file)
  }
}

const files = readdirSync(dir).filter(name => name.endsWith('.json')).sort()
for (const file of files) {
  const json = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  for (const menu of (json.menus ?? [])) scanMenu(menu, file)
}

// 候选栏：任何地方的正文／标签（不只寒暄位）
function scanAnywhere(node, file, where) {
  if (Array.isArray(node)) { node.forEach((x, i) => scanAnywhere(x, file, where + '[' + i + ']')); return }
  if (!node || typeof node !== 'object') return
  for (const field of FIELDS) {
    if (typeof node[field] !== 'string') continue
    for (const word of WORDS) {
      if (!node[field].includes(word)) continue
      const key = file + '|' + (node.id ?? where) + '|' + field + '|' + word
      if (problems.some(row => (file + '|' + row.option + '|' + row.field + '|' + row.word) === key)) continue
      candidates.push({ file, id: node.id ?? where, field, word, value: node[field].slice(0, 80) })
    }
  }
  for (const [k, v] of Object.entries(node)) scanAnywhere(v, file, where + '/' + k)
}
for (const file of files) scanAnywhere(JSON.parse(readFileSync(join(dir, file), 'utf8')), file, '')

const keep = row => !only || row.word === only
const shownProblems = problems.filter(keep)
const shownCandidates = candidates.filter(keep)
const shownReasons = reasons.filter(keep)

// 按作者分组：分件文件名是 <作者>-<片>.json，取第一段就是作者（a1-silver → a1）
const owners = rows => {
  const by = {}
  for (const row of rows) {
    const key = String(row.file).split('-')[0].replace(/\.json$/, '')
    ;(by[key] ??= []).push(row)
  }
  return by
}

if (wantJson) {
  console.log(JSON.stringify({ scanned: { files: files.length, menus, idle, outcomes }, problems: shownProblems, candidates: shownCandidates, reasons: shownReasons }, null, 1))
  process.exit(shownProblems.length ? 1 : 0)
}

console.log('扫了 ' + files.length + ' 个分件、' + menus + ' 个菜单（其中无后果的寒暄位 ' + idle + ' 处、判定三档 ' + outcomes + ' 个）')
console.log('问题（寒暄位出现引擎词，字段：label/text/saidText/openLabel/goLabel/reason/outcomes.label）：' + shownProblems.length)
for (const row of shownProblems) console.log('  ' + row.file + ' · ' + row.menu + '/' + row.option + ' [' + row.word + '] ' + row.value)
console.log('候选（其它位置出现，要人看一眼是不是刻意）：' + shownCandidates.length)
for (const row of shownCandidates) console.log('  ' + row.file + ' · ' + row.id + ' /' + row.field + ' [' + row.word + '] ' + row.value)
console.log('候选（reason：点不动那一项旁边那行字；多数是正常提示，需人走一遍）：' + shownReasons.length)
for (const row of shownReasons) console.log('  ' + row.file + ' · ' + row.menu + '/' + row.option + ' [' + row.word + '] ' + row.value)
if (shownReasons.length) {
  console.log('')
  console.log('按作者分组（新增的这一栏原本没人看，所以单独列一遍）：')
  for (const [owner, rows] of Object.entries(owners(shownReasons)).sort()) {
    console.log('【' + owner + '】' + rows.length + ' 处')
    for (const row of rows) console.log('  ' + row.menu + '/' + row.option + ' [' + row.word + '] ' + row.value)
  }
}
process.exitCode = shownProblems.length ? 1 : 0
