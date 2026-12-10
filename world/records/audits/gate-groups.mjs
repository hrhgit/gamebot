import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'

// 只改命令行指定的分件。组入口保留原门槛，并要求至少一个直接子项可见。
function includesGate(condition, gate) {
  if (isDeepStrictEqual(condition, gate)) return true
  const clauses = Array.isArray(condition) ? condition : condition?.and
  return clauses?.some(clause => includesGate(clause, gate)) ?? false
}

const files = process.argv.slice(2)
if (!files.length) {
  console.log('用法：node records/audits/gate-groups.mjs <分件路径...>')
  process.exit(1)
}

let total = 0
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : ''
  const data = JSON.parse(text.slice(bom.length))
  let touched = 0
  for (const menu of data.menus ?? []) for (const option of menu.options ?? []) {
    if (!option.options?.length || option.options.some(child => child.shown_when === undefined)) continue
    const conditions = []
    for (const child of option.options) {
      if (!conditions.some(condition => isDeepStrictEqual(condition, child.shown_when))) conditions.push(child.shown_when)
    }
    const gate = conditions.length === 1 ? conditions[0] : { or: conditions }
    if (includesGate(option.shown_when, gate)) continue
    option.shown_when = option.shown_when === undefined ? gate : { and: [option.shown_when, gate] }
    touched++
  }
  if (touched) {
    const eol = text.includes('\r\n') ? '\r\n' : '\n'
    const ending = text.endsWith('\n') ? eol : ''
    writeFileSync(file, bom + JSON.stringify(data, null, 2).replaceAll('\n', eol) + ending)
    console.log(file, '→', touched, '组')
  }
  total += touched
}
console.log('共改写', total, '个组入口')
