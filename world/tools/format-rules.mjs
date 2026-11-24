// 把一份规则 json 按这套库的手写格式重排：条件一行一条、`when` 一行、短对象一行。
//
// 为什么要有它：用 `JSON.stringify(data, null, 2)` 整体重写会把所有人手写的紧凑格式洗成
// “每个键一行”，文件翻倍、diff 全部作废（我在 `rules/branch_lantern.json` 上干过两次）。
// 这个脚本只改空白，不改数据：跑完会**核对解析结果与原数据完全一致**，不一致就拒绝写。
//
// 用法：node tools/format-rules.mjs rules/branch_lantern.json [更多文件…]
//       node tools/format-rules.mjs --check rules/*.json   # 只检查格式，不写
import { readFileSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const checkOnly = args.includes('--check')
const files = args.filter(arg => !arg.startsWith('--'))
if (!files.length) {
  console.log('用法：node tools/format-rules.mjs [--check] <规则文件…>')
  process.exit(2)
}

const scalar = value => typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
const flat = value => {
  if (Array.isArray(value)) return value.every(flat)
  if (value && typeof value === 'object') return Object.values(value).every(scalar)
  return scalar(value)
}
const inline = value => {
  if (Array.isArray(value)) return '[' + value.map(inline).join(', ') + ']'
  if (value && typeof value === 'object') {
    return '{ ' + Object.entries(value).map(([key, inner]) => `${JSON.stringify(key)}: ${inline(inner)}`).join(', ') + ' }'
  }
  return JSON.stringify(value)
}
const LINE = 120
const render = (value, indent) => {
  const pad = ' '.repeat(indent)
  if (Array.isArray(value)) {
    if (!value.length) return '[]'
    const pieces = value.map(item => render(item, indent + 2))
    return '[\n' + pieces.map(piece => ' '.repeat(indent + 2) + piece.trimStart()).join(',\n') + '\n' + pad + ']'
  }
  if (value && typeof value === 'object') {
    if (flat(value) && inline(value).length <= LINE) return inline(value)
    const lines = Object.entries(value).map(([key, inner]) => {
      const text = render(inner, indent + 2)
      const multi = text.startsWith('[\n') || text.startsWith('{\n')
      return ' '.repeat(indent + 2) + JSON.stringify(key) + ': ' + (multi ? text.trimStart() : text)
    })
    return '{\n' + lines.join(',\n') + '\n' + pad + '}'
  }
  return JSON.stringify(value)
}
// 只有一条条件的 if、短 when：压回一行（原稿就是 `"if": [ { "fact": "…" } ]`）
const tidy = rendered => rendered
  .replace(/"if": \[\n\s*(\{[^\n]*\})\n\s*\]/g, '"if": [ $1 ]')
  .replace(/"when": \{\n\s*("[^\n]*")\n\s*\}/g, '"when": { $1 }')

let changed = 0
for (const file of files) {
  const original = readFileSync(file, 'utf8')
  const data = JSON.parse(original)
  const list = Array.isArray(data) ? data : (data.rules ?? [])
  const rendered = tidy('[\n' + list.map(rule => '  ' + render(rule, 2).trimStart()).join(',\n') + '\n]\n')
  // 只改空白：解析回来必须一模一样，否则宁可不动。
  const back = JSON.parse(rendered)
  if (JSON.stringify(back) !== JSON.stringify(list)) {
    console.log(`✗ ${file}：排版后内容和原数据对不上，跳过（这不是格式问题，是脚本坏了）`)
    process.exitCode = 1
    continue
  }
  const same = rendered === original
  if (same) console.log(`· ${file}：已经是这个格式`)
  else if (checkOnly) {
    changed += 1
    console.log(`✗ ${file}：格式不是这一套（跑一次不带 --check 的就会重排）`)
    process.exitCode = 1
  } else {
    writeFileSync(file, rendered)
    console.log(`✓ ${file}：重排了 ${list.length} 条规则（数据没变）`)
  }
}
if (checkOnly && !changed) console.log('全部已经是这套格式。')
