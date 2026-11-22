import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const KEYS = [/hid(e|ing|den)/i, /hunt(ed|ing)?/i, /desert(er|ed)?/i, /soldier|guard/i, /orders?/i, /woods|forest/i, /alone|lonely/i, /afraid|scared|fear/i, /my name/i, /alive|dead/i]
const score = text => KEYS.reduce((sum, re) => sum + (re.test(text) ? 1 : 0), 0)

const hits = []
for await (const line of createInterface({ input: createReadStream('data/light/dialogues.jsonl') })) {
  if (!line.trim()) continue
  const one = JSON.parse(line)
  const personas = (one.characters ?? []).map(c => c.persona ?? '').join(' ')
  const talk = (one.turns ?? []).map(t => t.speech ?? '').join(' ')
  const s = score(personas) * 2 + score(talk)
  if (s < 8) continue
  hits.push({ s, one })
}
hits.sort((a, b) => b.s - a.s)
console.log('候选', hits.length)
for (const { s, one } of hits.slice(0, 3)) {
  console.log('\n===== score', s, '|', one.setting?.name, '|', (one.setting?.description ?? '').slice(0, 120))
  for (const c of one.characters ?? []) console.log(`· ${c.name}: ${c.persona}`)
  for (const t of (one.turns ?? []).slice(0, 12)) console.log(`  ${t.actor}: ${t.speech}`)
}
