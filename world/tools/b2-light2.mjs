import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
for await (const line of createInterface({ input: createReadStream('data/light/dialogues.jsonl') })) {
  if (!line.trim()) continue
  const one = JSON.parse(line)
  console.log(JSON.stringify(one.characters[0]).slice(0, 400))
  console.log(JSON.stringify(one.turns.slice(0, 4), null, 1))
  break
}
