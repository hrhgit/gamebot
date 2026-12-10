/*
 * 扫「标签许诺了说话，那一屏却没有话」。
 *
 * 判据（a9）：「标签是许诺，那一屏就得发生」。带「说／问／告诉／劝／喊／答／谈」的选项，
 * 正文里必须真有一句话从谁嘴里出来（带 said 的台词，或正文里有引号），否则玩家读到的是一次「没做成」。
 *
 * 三档（a9-61 那条：机器能判的写问题，要人判的写候选）：
 *   问题 —— **叶子选项**（不是分组入口）、标签以言说动词开头、**没有 said**、正文里**一句引号都没有**。
 *           这一档几乎必然要改：玩家说了一句话，正文里没人开口，也没人转述。
 *   候选 —— 正文有引号但没有 said（很多时候是「他答了，只是没走语法」），要人看一眼。
 *   排除 —— 分组入口（`menu`/`options`）：它的标签只是分类，不含许诺。
 *
 * 用法：
 *   node records/audits/speech-promise.mjs
 *   node records/audits/speech-promise.mjs --json
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const wantJson = process.argv.includes('--json')
const root = process.cwd()
const dir = join(root, 'content/parts')
const VERBS = /^(问|告诉|劝|喊|答|谈|跟.{0,6}说|对.{0,6}说|说|应)/
const QUOTE = /[「“"]/

const problems = []
const candidates = []
let leaves = 0
let speakLabels = 0

function walk(node, file) {
  if (Array.isArray(node)) { node.forEach(x => walk(x, file)); return }
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node.options)) {
    for (const option of node.options) {
      const label = String(option.label ?? '')
      const group = option.menu !== undefined || Array.isArray(option.options)
      if (option.id && !group) {
        leaves++
        const speaks = VERBS.test(label)
        const said = typeof option.said === 'string' && option.said.length > 0
        const quoted = QUOTE.test(String(option.text ?? ''))
        if (speaks) speakLabels++
        if (speaks && !said && !quoted) problems.push({ file, menu: node.id, id: option.id, label, text: String(option.text ?? '').replace(/\n/g, ' ').slice(0, 70) })
        else if (speaks && !said && quoted) candidates.push({ file, menu: node.id, id: option.id, label })
      }
      walk(option, file)
    }
    return
  }
  for (const value of Object.values(node)) walk(value, file)
}

const files = readdirSync(dir).filter(name => name.endsWith('.json')).sort()
for (const file of files) {
  const json = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  for (const menu of (json.menus ?? [])) walk(menu, file)
}

if (wantJson) { console.log(JSON.stringify({ scanned: { files: files.length, leaves, speakLabels }, problems, candidates }, null, 1)); process.exit(problems.length ? 1 : 0) }

console.log('扫了 ' + files.length + ' 个分件、' + leaves + ' 个叶子选项（其中标签以言说动词开头 ' + speakLabels + ' 个）')
console.log('问题（许诺说话、却没有 said 也没有引号）：' + problems.length)
for (const row of problems) console.log('  ' + row.file.replace('content/parts/', '').replace('.json', '') + ' · ' + row.id + ' 「' + row.label + '」 ' + row.text)
console.log('候选（有引号但没 said，要人看一眼）：' + candidates.length)
process.exitCode = problems.length ? 1 : 0