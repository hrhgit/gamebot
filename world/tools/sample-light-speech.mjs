// 从 LIGHT 里取「和我们最近写的东西处境相近」的对话，**只要 speech**。
// 上一轮我整条打印 JSONL，一条记录里塞着 room_objects/available_actions/十几个 turn，白烧上下文。
// 这次：按关键词筛场景，每个场景只打 setting.name + 最多 5 句台词。
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const wanted = {
  'sick child / medicine': /sick child|ill child|herbs? and|remedy|fever|medicine/i,
  'healer / physician': /physician|healer|apothecary|midwife/i,
  'queen / king court': /queen|the king'?s court|throne room/i,
  'guard at a gate': /gate ?(house|keep)|guard|sentry/i,
}

const hits = Object.fromEntries(Object.keys(wanted).map(k => [k, []]))
const rl = createInterface({ input: createReadStream('data/light/dialogues.jsonl'), crlfDelay: Infinity })
let scanned = 0
for await (const line of rl) {
  scanned++
  if (scanned > 60000) break // 别扫全库，前六万行够取样了
  for (const [label, re] of Object.entries(wanted)) {
    if (hits[label].length >= 2) continue
    if (!re.test(line)) continue
    let record
    try { record = JSON.parse(line) } catch { continue }
    const speech = (record.turns ?? []).map(t => `${t.actor}: ${t.speech}`).filter(s => !s.endsWith('null')).slice(0, 5)
    if (!speech.length) continue
    hits[label].push({ setting: record.setting?.name, speech })
  }
  if (Object.values(hits).every(list => list.length >= 2)) break
}
rl.close()

for (const [label, scenes] of Object.entries(hits)) {
  console.log(`\n## ${label}（${scenes.length} 段）`)
  for (const scene of scenes) {
    console.log(`— ${scene.setting}`)
    for (const line of scene.speech) console.log(`  ${line.slice(0, 160)}`)
  }
}
