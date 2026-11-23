import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/characters.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const targets = ['smith_wants_the_whetstone', 'watchman_reads_the_broken_bolt', 'priest_turns_the_marked_tile',
  'hunter_smells_the_resin', 'ferryman_knows_the_rope_end', 'frog_asks_for_the_reed_whistle']
for (const rule of data.rules) {
  if (!targets.includes(rule.id)) continue
  const item = rule.when.saw.match(/thing=(item:[a-z_]+)/)[1]
  rule.when = { saw: '$who: look(on=$self)' }
  rule.if = [{ fact: `holder(${item}, player)` }, ...(rule.if ?? []).filter(cond => typeof cond.fact === 'string' && cond.fact.startsWith('not '))]
  rule.then = [
    { say: `{tell nod: holder(${item}, player)}`, to: 'player', text: rule.then[0].text },
    { now: rule.then[rule.then.length - 1].now ?? rule.then[1]?.now },
  ].filter(effect => effect.now)
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('改成"你打量他时，他看见你手上那件东西"')
