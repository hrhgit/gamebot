// 把世界内容、行为、语法、数值、主线、规则打成一个网页能直接 import 的模块。
// 改完 data/、behaviors/、rules/、grammar/、story/ 之后重跑（serve.mjs 启动时也会跑一次）：
//
//   node build/bundle.mjs
//
// 产出：web/world-data.js（`export const parts = {...}`）

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadAll } from '../engine/load.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export async function buildBundle() {
  const parts = await loadAll()
  const payload = {
    grammar: parts.grammar,
    numbers: parts.numbers,
    story: parts.story,
    data: parts.data,
    behaviors: parts.behaviors,
    rules: parts.rules,
  }
  mkdirSync(join(ROOT, 'web'), { recursive: true })
  const out = join(ROOT, 'web/world-data.js')
  const text = `// 自动生成，不要手改：node build/bundle.mjs。\n// 世界：${Object.keys(payload.data.locations ?? {}).length} 个地方、${Object.keys(payload.data.characters ?? {}).length} 个人、${Object.keys(payload.data.items ?? {}).length} 件东西、${payload.rules.length} 条规则。\nexport const parts = ${JSON.stringify(payload)}\n`
  writeFileSync(out, text, 'utf8')
  return { out, bytes: Buffer.byteLength(text), rules: payload.rules.length }
}

const invoked = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invoked) {
  const result = await buildBundle()
  console.log(`写好了 ${result.out}（${(result.bytes / 1024).toFixed(0)} KB，${result.rules} 条规则）`)
}
