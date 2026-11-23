import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/characters.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const rule of data.rules) {
  if (!rule.id.startsWith('beggar_says_his_two_lines_')) continue
  const n = rule.id.slice(-1)
  rule.if = rule.if.map(cond => {
    if (typeof cond.fact !== 'string') return cond
    const m = cond.fact.match(/^(not )?said_south_gate_(\d+)$/)
    if (!m) return cond
    return { fact: `${m[1] ?? ''}told_gate_lines_${m[2]}($self)` }
  })
  rule.then = rule.then.map(effect => {
    if (typeof effect.now === 'string' && effect.now.startsWith('said_south_gate_')) {
      return { now: `told_gate_lines_${n}($self)` }
    }
    if (typeof effect.say === 'string') {
      return { say: '{tell: fears($self, char:steward)}', to: 'player', narration: true, text: effect.text }
    }
    return effect
  })
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
