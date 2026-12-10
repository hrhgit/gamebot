// 写门槛前用它查真实 fact 名 —— **因为我今晚四次编了不存在的名字**
//   （bei_bowl_known / son_gone_known / bei_stall_known / ji_silence_known）
//   用法：node records/notes/a6-facts.mjs                列出所有 fact
//         node records/notes/a6-facts.mjs bei            只看含 bei 的
//         node records/notes/a6-facts.mjs --menu ji      只看 menu:ji 里那些叶子写的
import { readFileSync } from 'node:fs'
const ARG = process.argv[2] || ''
const MENU = process.argv[3] || ''
const written = new Map()  // fact -> 写它的叶子
const read = new Map()     // fact -> 读它的叶子
for (const f of ['a6-watch.json', 'a6-field.json']) {
  const part = JSON.parse(readFileSync(new URL('../../content/parts/' + f, import.meta.url), 'utf8'))
  const walk = (opts) => {
    for (const x of opts || []) {
      if (Array.isArray(x.options)) { walk(x.options); continue }
      if (!x.id) continue
      const grab = (w) => { if (!w) return; if (Array.isArray(w)) { w.forEach(grab); return } if (w.fact) { if (!read.has(w.fact)) read.set(w.fact, []); read.get(w.fact).push(x.id) } grab(w.and); grab(w.or); grab(w.not) }
      grab(x.shown_when)
      for (const m of JSON.stringify(x.changes || []).matchAll(/"now"\s*:\s*"([^"]+)"/g)) { if (!written.has(m[1])) written.set(m[1], []); written.get(m[1]).push(x.id) }
      for (const m of JSON.stringify(x.outcomes || '').matchAll(/"now"\s*:\s*"([^"]+)"/g)) { if (!written.has(m[1])) written.set(m[1], []); written.get(m[1]).push(x.id) }
    }
  }
  for (const menu of part.menus || []) walk(menu.options)
  for (const ev of part.events || []) for (const m of JSON.stringify(ev.then || []).matchAll(/"now"\s*:\s*"([^"]+)"/g)) { if (!written.has(m[1])) written.set(m[1], []); written.get(m[1]).push(ev.id) }
}
const all = [...new Set([...written.keys(), ...read.keys()])].sort()
const rows = all.filter(fa => {
  if (ARG && !fa.includes(ARG)) return false
  if (MENU && !(written.get(fa) || []).some(w => w.includes(MENU)) && !(read.get(fa) || []).some(w => w.includes(MENU))) return false
  return true
})
if (!rows.length) { console.log('（没有匹配的 fact）'); process.exit(0) }
for (const fa of rows) {
  const w = (written.get(fa) || []).join(',') || '**没人写**'
  const r = (read.get(fa) || []).join(',') || '**没人读**'
  console.log(fa.padEnd(30) + ' 写: ' + w.slice(0, 30).padEnd(30) + ' 读: ' + r.slice(0, 30))
}
console.log('')
console.log('共 ' + rows.length + ' 个 fact（这一片两份分件）')