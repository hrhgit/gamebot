import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const out = []
for await (const line of createInterface({ input: createReadStream('data/light/dialogues.jsonl') })) {
  if (!line.trim()) continue
  const one = JSON.parse(line)
  const personas = (one.characters ?? []).map(c => c.persona ?? '').join(' ')
  const talk = (one.turns ?? []).map(t => t.speech ?? '').join(' ')
  if (!/ledger|records?|logbook|chronicle|write.*(down|it)|keeps? (a )?(record|log)/i.test(`${personas} ${talk}`)) continue
  out.push(one)
}
console.log('候选', out.length)
for (const one of out.slice(0, 3)) {
  console.log('\n=====', one.setting?.name)
  for (const c of one.characters ?? []) console.log(`· ${c.name}: ${c.persona}`)
  for (const t of (one.turns ?? []).slice(0, 10)) console.log(`  ${t.actor}: ${t.speech}`)
}
