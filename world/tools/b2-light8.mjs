import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const out = []
for await (const line of createInterface({ input: createReadStream('data/light/dialogues.jsonl') })) {
  if (!line.trim()) continue
  const one = JSON.parse(line)
  const turns = one.turns ?? []
  const hasThreat = turns.some(t => /kill you|hurt you|i will (hurt|kill|end)|threat|back off|don'?t touch|or else/i.test(t.speech ?? ''))
  if (!hasThreat) continue
  out.push(one)
  if (out.length > 260) break
}
console.log('候选', out.length)
for (const one of out.slice(0, 4)) {
  console.log('\n=====', one.setting?.name)
  for (const c of one.characters ?? []) console.log(`· ${c.name}: ${c.persona}`)
  for (const t of (one.turns ?? []).slice(0, 10)) console.log(`  ${t.actor}: ${t.speech}`)
}
