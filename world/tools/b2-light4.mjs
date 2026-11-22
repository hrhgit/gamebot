import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const ROOM_IDS = new Set([26, 33, 90, 116, 120, 151, 159, 165, 190, 192, 214])
const out = []
for await (const line of createInterface({ input: createReadStream('data/light/dialogues.jsonl') })) {
  if (!line.trim()) continue
  const one = JSON.parse(line)
  const room = one.setting?.name ?? ''
  if (!/jail|dungeon|prison|cell|barracks|torture|outpost/i.test(room)) continue
  out.push(one)
}
console.log('候选', out.length)
for (const one of out.slice(0, 3)) {
  console.log('\n=====', one.setting?.name, '|', (one.setting?.description ?? '').slice(0, 100))
  for (const c of one.characters ?? []) console.log(`· ${c.name}: ${c.persona}`)
  for (const t of (one.turns ?? []).slice(0, 12)) console.log(`  ${t.actor}: ${t.speech}`)
}
