// 从上一次打包的 web/world-data.js 里把两站的原稿捞出来（story/base.json 已经拿掉它们）。
// 只读，不改任何东西：写 records/branch-notes/a3-mainline-stations.json 给 a1 接。
import { readFile, writeFile } from 'node:fs/promises'

const text = await readFile('web/world-data.js', 'utf8')
const body = text.slice(text.indexOf('export const parts = ') + 'export const parts = '.length)
const end = body.lastIndexOf(';')
const parts = JSON.parse(body.slice(0, end))
const story = parts.story
const file = Array.isArray(story) ? story[0] : story
const stages = file?.document?.stages ?? file?.stages ?? []
const picked = stages.filter(stage => ['credential', 'witness'].includes(stage.id))
if (picked.length !== 2) {
  console.error(`只找到 ${picked.length} 站：${picked.map(s => s.id).join('、')}`)
  process.exit(1)
}
await writeFile('records/branch-notes/a3-mainline-stations.json', JSON.stringify(picked, null, 2) + '\n', 'utf8')
console.log(`捞到 ${picked.map(s => `${s.id}（${s.name}）`).join('、')}`)
