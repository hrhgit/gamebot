// 一次性场景：问过就把这一项收起来（review r2：连着问同一句，他逐字重复，像静态按钮）
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'behaviors/branch_deserter.json'
const doc = JSON.parse(readFileSync(path, 'utf8'))
const oneShots = {
  ask_why_he_is_afraid: 'asked_why_hes_afraid',
  ask_about_the_stick: 'asked_about_the_stick',
  sit_beside_him_in_the_yard: 'sat_beside_him_in_the_yard',
  ask_about_the_thicket: 'asked_about_the_thicket',
  ask_how_long_he_has_been_sitting: 'asked_how_long_hes_been_sitting',
  look_at_the_rope_mark: 'looked_at_the_rope_mark',
  ask_the_captain_why_he_wrote_you_down: 'asked_the_captain_why',
}
for (const [action, flag] of Object.entries(oneShots)) {
  const one = doc.actions[action]
  if (!one) throw new Error('没有这个动作：' + action)
  const guard = { fact: `not ${flag}(player)` }
  const when = one.shown_when
  if (!when) one.shown_when = { all: [guard] }
  else if (Array.isArray(when.all)) when.all.push(guard)
  else if (typeof when.fact === 'string') one.shown_when = { all: [{ fact: when.fact }, guard] }
  else throw new Error('认不出这是哪种 shown_when：' + action)
  one.changes = one.changes ?? []
  one.changes.push({ now: `${flag}(player)` })
}
writeFileSync(path, JSON.stringify(doc, null, 2) + '\n', 'utf8')
console.log('一次性收口的动作：' + Object.keys(oneShots).length)
