import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

// The bases the team starts from refer to each other: behaviours name attributes from numbers/,
// and every recorded event has to be sayable in the communication grammar. These checks keep the
// seed consistent with itself.
const seed = join(import.meta.dirname, '..', 'seed')
const read = (...path: string[]) => JSON.parse(readFileSync(join(seed, ...path), 'utf8'))
const numbers = read('numbers', 'base.json')
const behaviors = read('behaviors', 'base.json')
const grammar = read('grammar', 'base.json')
const { makeDice, check, odds } = await import(pathToFileURL(join(seed, 'numbers', 'dice.mjs')).href)
const { parse } = await import(pathToFileURL(join(seed, 'grammar', 'parse.mjs')).href)

interface Checked { label?: string; check?: { attribute: string; difficulty: number }; outcomes?: Record<string, unknown>; event: string }
const strategies = Object.entries(behaviors.encounters_example)
  .filter(([id]) => id !== 'about')
  .flatMap(([, list]) => list as Checked[])
const actions = Object.values(behaviors.actions) as Checked[]

test('the same seed rolls the same dice, and a saved state continues the same sequence', () => {
  const rolls = (dice: { roll(sides: number): number }, count: number) => Array.from({ length: count }, () => dice.roll(6))
  assert.deepEqual(rolls(makeDice(7), 20), rolls(makeDice(7), 20))
  assert.notDeepEqual(rolls(makeDice(7), 20), rolls(makeDice(8), 20))
  const first = makeDice(7)
  const head = rolls(first, 5)
  const resumed = rolls(makeDice(first.state), 15)
  assert.deepEqual([...head, ...resumed], rolls(makeDice(7), 20))
  for (const roll of rolls(makeDice(3), 500)) assert.ok(roll >= 1 && roll <= 6)
})

test('a check adds the dice, the attribute and the bonus, and sorts the total into three outcomes', () => {
  const result = check({ value: 2, difficulty: 8, bonus: 1 }, makeDice(1), numbers)
  assert.equal(result.rolls.length, numbers.dice.count)
  assert.equal(result.total, result.rolls[0] + result.rolls[1] + 3)
  const share = odds({ value: 2, difficulty: 8 }, numbers)
  assert.ok(Math.abs(share.success - 26 / 36) < 1e-9)
  assert.ok(Math.abs(share.partial - 7 / 36) < 1e-9)
  assert.ok(Math.abs(share.success + share.partial + share.failure - 1) < 1e-9)
})

test('every check in the behaviour template names an attribute and all three outcomes', () => {
  const checked = [...actions, ...strategies].filter(item => item.check)
  assert.ok(checked.length > strategies.length - 1)
  for (const item of checked) {
    assert.ok(Object.hasOwn(numbers.attributes, item.check!.attribute), `${item.event}: ${item.check!.attribute}`)
    assert.deepEqual(Object.keys(item.outcomes ?? {}).sort(), ['failure', 'partial', 'success'], item.event)
  }
})

test('every foe offers at least three strategies', () => {
  for (const [id, list] of Object.entries(behaviors.encounters_example)) {
    if (id !== 'about') assert.ok((list as unknown[]).length >= 3, id)
  }
})

test('every event the behaviour template records can be said in the communication grammar', () => {
  const filled = (event: string) => event
    .replaceAll('$actor', 'player').replaceAll('$target', 'char:someone')
    .replaceAll('$picked', 'item:something').replaceAll('$outcome', 'outcome:success')
  for (const item of [...actions, ...strategies]) {
    const sentence = parse(`{tell: ${filled(item.event)}}`, grammar)
    assert.equal(sentence.content.kind, 'event', item.event)
  }
})
