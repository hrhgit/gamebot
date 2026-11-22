import { isDeepStrictEqual as equal } from 'node:util'
import { execute, resultRecord } from './actions.mjs'

function orderedMenu(menu) {
  return { mode: menu.mode, slot: menu.slot, slotIndex: menu.slotIndex,
    choices: menu.choices.map(({ id, label }) => JSON.stringify([id, label])).sort() }
}

function sameMenu(engine, state, entry, observed) {
  const { menu, option } = entry
  const current = option.identity >= 4 ? undefined : engine.choices(state).choices
  const choices = !current ? menu.choices
    : menu.choices.map(choice => ({
      ...choice, id: engine.matchChoice(current, choice, option, false)?.id ?? choice.id,
    }))
  return equal(orderedMenu({ ...menu, choices }), orderedMenu({ ...observed,
    slotIndex: Object.hasOwn(menu, 'slotIndex') || option.identity >= 4 ? observed.slotIndex : undefined }))
}

export function replay(engine, state, steps, offset = 0) {
  const results = []
  for (const [index, entry] of steps.entries()) {
    const step = offset + index + 1
    const result = execute(engine, state, entry.option, { step, recorded: entry })
    const observed = resultRecord(engine, state, result)
    const recordedRolls = entry.option.identity ? observed.rolls : observed.rolls.map(roll => ({
      rolls: roll.rolls, total: roll.total, difficulty: roll.difficulty, outcome: roll.outcome,
      dice: roll.dice, after: roll.after, input: roll.input,
    }))
    if ((entry.rolls && !equal(entry.rolls, recordedRolls)) || Boolean(entry.unverifiedDice) !== Boolean(observed.unverifiedDice)) {
      throw new Error(`第 ${step} 步对不上，「${entry.option.label}」的判定已变，请检查游戏版本`)
    }
    const proof = entry.proof && engine.proof(result.state, { legacy: !entry.proof.startsWith('v2:') })
    if ((entry.text !== undefined && entry.text !== observed.text) ||
        (entry.prefixes && !equal(entry.prefixes, observed.prefixes)) ||
        (entry.diff && !equal(entry.diff, observed.diff)) ||
        (entry.proof && entry.proof !== proof) ||
        (entry.menu && !sameMenu(engine, result.state, entry, observed.menu))) {
      throw new Error(`第 ${step} 步对不上，「${entry.option.label}」的反馈、局面或菜单已变，请检查游戏版本`)
    }
    state = result.state
    results.push(result)
  }
  return { state, results }
}

