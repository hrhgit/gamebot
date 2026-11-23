// 已合并到 `tools/gen-read-reactions.mjs`（2026-11-23）。
//
// 原来两份 spec（`content/read_reactions.json` 和 `content/read_reactions2.json`）各有一个生成器，
// 同一个 `(item, who)` 在两份里都出现，就会生成两条同拍规则（a3 报的）。
// 现在 `gen-read-reactions.mjs` 一次读两份 spec、按 `(item, who)` 去重，
// 同一样东西被几个人分别接话时给 id/fact 加谁的后缀。
//
// 留这个文件当墓碑：不要再用它生成，否则会和上面那个打架。
import { readFileSync } from 'node:fs'

const spec = JSON.parse(readFileSync(new URL('../content/read_reactions2.json', import.meta.url), 'utf8'))
console.log(`这个生成器已经退休：content/read_reactions2.json 里的 ${(spec.reactions ?? []).length} 条由 tools/gen-read-reactions.mjs 一起生成。`)
console.log('  请跑：node tools/gen-read-reactions.mjs')
process.exit(0)
