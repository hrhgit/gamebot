// First try the original numbers, then follow the same named choices where
// insertion or removal renumbered a menu. Stop at real route divergence.
import { readFileSync } from 'node:fs'
import { open, replay } from '../../kit/lib.mjs'

const { game: frozen } = await open('play')
const { game: revised, model } = await open('fix')
const wanted = new Set(process.argv.slice(2))
const replacement = { '吃一点': '吃掉' }
for (const raw of readFileSync('sol/records-current.jsonl', 'utf8').trim().split('\n')) {
  const issue = JSON.parse(raw)
  const id = `${issue.player}:${issue.line}`
  if (!wanted.has(id)) continue
  let before = frozen.handle({ op: 'new', seed: issue.seed }).state
  let after = revised.handle({ op: 'new', seed: issue.seed }).state
  const sameNumbers = replay(revised, issue)
  const selections = []
  const picks = []
  let diverged
  for (const number of issue.picks) {
    const oldMenu = frozen.choicesOf(frozen.get(before))
    const original = oldMenu.choices[number - 1]
    if (!original) break
    const revisedMenu = revised.choicesOf(revised.get(after))
    const structuralId = !/^(?:m|s|place):/.test(original.id)
    const label = replacement[original.label] ?? original.label
    let index = revisedMenu.choices.findIndex(choice => choice.label === label && (structuralId ? choice.id === original.id : true))
    if (index < 0 && structuralId) index = revisedMenu.choices.findIndex(choice => choice.id === original.id)
    if (index < 0) {
      diverged = { at: picks.length + 1, choice: original.label, choices: revisedMenu.choices.map(choice => choice.label) }
      break
    }
    before = frozen.choose(frozen.get(before), original.id).state
    const option = revisedMenu.choices[index]
    const result = revised.choose(revised.get(after), option.id)
    after = result.state
    picks.push(index + 1)
    selections.push({ choice: option.label, text: result.text })
  }
  const state = revised.get(after)
  const quantities = model.heldBy(state, model.PLAYER).map(item => revised.heldLabel(state, item))
  console.log(JSON.stringify({ id, seed: issue.seed, original: issue.picks, originalBroken: sameNumbers.broken,
    picks, diverged, here: model.whereIs(state, model.PLAYER), held: quantities, text: selections.slice(-10),
    originalEnd: sameNumbers.texts.at(-1), menu: revised.choicesOf(state).choices.map(choice => choice.label) }))
}
