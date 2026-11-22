// 按 people.json 的 knows 重算 story.json 里每条秘密的 holders。
// 检查（checks/world.mjs）发现两边对不上时，跑这个。
//   node tools/a3-sync-holders.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const people = JSON.parse(readFileSync('content/people.json', 'utf8'))
const actual = {}
for (const person of people.characters) {
  for (const secret of person.knows ?? []) (actual[secret] ??= []).push(person.id)
}

const storyPath = 'content/story.json'
const story = JSON.parse(readFileSync(storyPath, 'utf8'))
let changed = 0
for (const [id, entry] of Object.entries(story.secrets ?? {})) {
  const next = (actual[id] ?? []).slice().sort()
  if (JSON.stringify(next) !== JSON.stringify((entry.holders ?? []).slice().sort())) {
    console.log(`${id}: ${(entry.holders ?? []).join('、') || '无'} → ${next.join('、') || '无'}`)
    entry.holders = next
    changed++
  }
}
if (changed) {
  const text = JSON.stringify(story, null, 2)
  JSON.parse(text)
  writeFileSync(storyPath, text + '\n', 'utf8')
}
console.log(changed ? `重算了 ${changed} 条，接着跑 node content/build.mjs` : '不用改，全都对得上')
