
import { readFileSync, readdirSync } from 'node:fs'
const places = JSON.parse(readFileSync('content/places.json','utf8')).places
const items = JSON.parse(readFileSync('content/items.json','utf8')).items
const people = JSON.parse(readFileSync('content/people.json','utf8')).characters
const traits = new Map()
for (const f of readdirSync('behaviors')) {
  if (!f.endsWith('.json')) continue
  const doc = JSON.parse(readFileSync('behaviors/'+f,'utf8'))
  for (const [name, def] of Object.entries(doc.traits ?? {})) {
    const n = (def.menu ?? []).length
    traits.set(name, (traits.get(name) ?? 0) + n)
  }
}
const itemsAt = new Map(), peopleAt = new Map()
for (const it of items) { const w = it.at ?? it.holder; if (w) itemsAt.set(w, (itemsAt.get(w)??0)+1) }
for (const p of people) peopleAt.set(p.at, (peopleAt.get(p.at)??0)+1)
const dlen = d => typeof d === 'string' ? d.length : Object.values(d).reduce((a,b)=>a+String(b).length,0)
const rows = places.map(pl => {
  const exits = (pl.exits ?? []).length
  const ppl = peopleAt.get(pl.id) ?? 0
  const its = itemsAt.get(pl.id) ?? 0
  const menu = (pl.traits ?? []).reduce((a,t)=>a+(traits.get(t)??0),0)
  const waits = (pl.wait ?? []).length
  const night = typeof pl.desc === 'object' && pl.desc.night ? 1 : 0
  const score = exits + ppl*2 + its*2 + menu + waits + night
  return { id: pl.id, name: pl.name, area: pl.area, exits, ppl, its, menu, waits, night, len: dlen(pl.desc), score }
})
rows.sort((a,b)=>a.score-b.score)
console.log('格子总数 ' + rows.length)
const byArea = new Map()
for (const r of rows) { const e = byArea.get(r.area) ?? {n:0,s:0,bare:0}; e.n++; e.s+=r.score; if (r.ppl===0&&r.its===0&&r.menu===0) e.bare++; byArea.set(r.area,e) }
for (const [a,e] of [...byArea].sort((x,y)=>x[1].s/x[1].n - y[1].s/y[1].n)) console.log(`${a}: ${e.n} 格, 均分 ${(e.s/e.n).toFixed(1)}, 空手空人无动作 ${e.bare}`)
console.log('--- 最空 45 格 ---')
for (const r of rows.slice(0,45)) console.log(`${String(r.score).padStart(3)}  ${r.name} (${r.id}) [${r.area}] 出口${r.exits} 人${r.ppl} 物${r.its} 动作${r.menu} 等${r.waits} 夜${r.night} 字${r.len}`)
