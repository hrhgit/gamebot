// 从 LIGHT 里按“处境”抽对话来对照：我们最近写的场景是不是像真人会有的样子。
//
//   node tools/a2-light-sample.mjs 湖 5        # 地点/描述里带“湖”的对话
//   node tools/a2-light-sample.mjs 孩子 5      # 角色或人设里带“孩子”
//
// 对话文件很大（89 MB），按行读、命中几条就停；只打我们最需要看的那几轮（带表情/动作的那些）。
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const [keyword = '湖', limitArg = '4'] = process.argv.slice(2)
const limit = Number(limitArg) || 4

const stream = createReadStream('data/light/dialogues.jsonl', 'utf8')
const lines = createInterface({ input: stream, crlfDelay: Infinity })

const matched = []
for await (const line of lines) {
  if (!line.trim()) continue
  let entry
  try { entry = JSON.parse(line) } catch { continue }
  const haystack = [
    entry.setting?.name, entry.setting?.description, entry.setting?.background,
    ...(entry.characters ?? []).map(person => `${person.name} ${person.persona ?? ''}`),
  ].filter(Boolean).join('\n')
  if (!haystack.includes(keyword)) continue
  matched.push(entry)
  if (matched.length >= limit) break
}
lines.close?.()
stream.destroy()

for (const [index, entry] of matched.entries()) {
  console.log(`\n================= 第 ${index + 1} 段 =================`)
  console.log(`地点：${entry.setting?.name}（${entry.setting?.category}）`)
  console.log(`描写：${entry.setting?.description}`)
  console.log(`来历：${String(entry.setting?.background ?? '').slice(0, 200)}`)
  for (const person of entry.characters ?? []) console.log(`角色：${person.name}｜${String(person.persona ?? '').slice(0, 160)}`)
  const turns = (entry.turns ?? []).slice(0, 14)
  for (const turn of turns) {
    const bits = []
    if (turn.emote) bits.push(`*${turn.emote}*`)
    if (turn.action) bits.push(`[${turn.action}]`)
    console.log(`  ${turn.actor}：${String(turn.speech ?? '').slice(0, 220)}${bits.length ? `  ${bits.join(' ')}` : ''}`)
  }
}
if (!matched.length) console.log(`没有抽到带「${keyword}」的对话`)
