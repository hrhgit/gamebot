import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const p = new URL('../rules/story_sealed_door.json', import.meta.url)
const raw = readFileSync(p, 'utf8')
const bad = '\u6a2a\u6728\u91cc\u3002\uff09""'
const good = '\u6a2a\u6728\u91cc\u3002\uff09"'
if (!raw.includes(bad)) { console.log('没找到双引号'); process.exit(1) }
const fixed = raw.split(bad).join(good)
try { JSON.parse(fixed) } catch (error) { console.log('仍然坏：' + error.message); process.exit(1) }
writeFileSync(new URL('tmp.json', import.meta.url), fixed)
renameSync(new URL('tmp.json', import.meta.url), p)
console.log('修好并原子写回')
