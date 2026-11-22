import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const rooms = new Map()
for await (const line of createInterface({ input: createReadStream('data/light/rooms.jsonl') })) {
  if (!line.trim()) continue
  const one = JSON.parse(line)
  rooms.set(one.id, one)
}
const want = [...rooms.values()].filter(r => /dungeon|prison|cage|cell|stockade|gallows|barracks|watchtower|guardhouse/i.test(`${r.name} ${r.category ?? ''} ${r.description ?? ''}`))
console.log('相关房间', want.length)
for (const r of want.slice(0, 12)) console.log(` ${r.id} | ${r.name} | ${r.category} | ${(r.description ?? '').slice(0, 90)}`)
