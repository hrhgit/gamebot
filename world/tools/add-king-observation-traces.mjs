// 将调查记号写入国王自己的观察规则，让一次动作同时显示反馈并记下线索。
// node tools/add-king-observation-traces.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))
const observations = [
  ['hold_hand', 'noticed_the_kings_hand(player)', 'touching_the_king_leaves_a_trace'],
  ['check_pulse', 'noticed_the_kings_pulse(player)', 'feeling_the_king_pulse_leaves_a_trace'],
  ['peer_face', 'noticed_the_wet_lashes(player)', 'looking_at_the_kings_face_leaves_a_trace'],
  ['call_name', 'called_the_king_by_name(player)', 'calling_the_kings_name_leaves_a_trace'],
]

for (const [action, fact, previousRule] of observations) {
  const id = `king_answers_${action}`
  const rule = doc.rules.find(item => item.id === id)
  if (!rule) throw new Error(`缺少国王的观察规则：${id}`)
  if (!rule.then.some(effect => effect.now === fact)) rule.then.push({ now: fact })
  doc.rules = doc.rules.filter(item => item.id !== previousRule)
}

writeJsonAtomic(path, doc)
console.log(`已合并 ${observations.length} 条国王观察规则（共 ${doc.rules.length} 条规则）`)
