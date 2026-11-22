import { openSync, readSync, fstatSync, closeSync } from 'node:fs'
const path = 'data/light/dialogues.jsonl'
const fd = openSync(path, 'r')
const size = fstatSync(fd).size
const picks = []
for (let i = 0; i < 5; i++) {
  const at = Math.floor((size - 400000) * ((i + 0.37) / 5))
  const buf = Buffer.alloc(120000)
  readSync(fd, buf, 0, buf.length, at)
  const text = buf.toString('utf8').split('\n').slice(1, -1)
  picks.push(...text.slice(0, 2))
}
closeSync(fd)
console.log(picks.join('\n'))
