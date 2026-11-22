import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyAction, checkProvenance, checkRule, compareReaction, covers, newWorld, runCase, runStep } from '../src/core/engine.ts'
import { seedGrammar } from '../src/core/grammar.ts'
import { parseAction } from '../src/core/parse.ts'
import type { Expectation, Rule, RuleCase, RuleSet } from '../src/core/types.ts'

const scene = { setting: { id: 'loc:inn', name: 'inn', description: '' }, chars: ['char:maid', 'char:guard'], items: ['item:key'] }
const grammar = seedGrammar()

function rule(id: string, body: Pick<Rule, 'when' | 'then'> & Partial<Pick<Rule, 'if'>>): Rule {
  return { id, note: id, when: body.when, if: body.if ?? [], then: body.then, created: { batch: 1, patch: 'P1' } }
}

const thanks = rule('R1', { when: { verb: 'give', roles: { to: '$self' } }, then: ['$self: tell(to=$actor, content={$actor: give(to=$self, thing=$thing)})'] })
const whereIsIt = rule('R2', { when: { verb: 'ask', roles: { to: '$self', content: { verb: 'give', roles: { thing: '$what' } } } }, then: ['$self: give(to=$actor, thing=$what)'] })
const again = rule('R3', { when: { verb: 'ask', roles: { to: '$self', content: { verb: 'give', roles: { thing: '$what' } } } }, if: [{ kind: 'memory', same: true, min: 2 }], then: ['$self: go(place=loc:cellar)'] })

test('an action changes facts and leaves records with those the effect table names', () => {
  const world = newWorld(scene)
  const applied = applyAction(world, parseAction('char:maid: give(to=char:guard, thing=item:key)'), grammar, 'player')
  assert.deepEqual(world.facts.holder, { 'item:key': ['char:guard'] })
  assert.deepEqual(applied.perceivers, ['char:guard'])
  assert.equal(world.memory['char:maid']![0]!.how, 'did')
  assert.equal(world.memory['char:guard']![0]!.how, 'witnessed')
  assert.equal(world.facts.happened!.world!.length, 1)
  assert.ok(checkProvenance(world, grammar))
})

test('a rule binds parts of the action and its reaction takes effect in turn', () => {
  const world = newWorld(scene)
  const rules: RuleSet = { version: 1, rules: [thanks, whereIsIt] }
  const result = runStep(world, [parseAction('char:maid: give(to=char:guard, thing=item:key)')], grammar, rules, { player: 'char:maid' })
  assert.deepEqual(result.reactions.map(reaction => reaction.lines), [['char:guard: tell(to=char:maid, content={char:maid: give(to=char:guard, thing=item:key)})']])
  assert.equal(world.facts.knows!['char:maid']!.length, 1)
  assert.equal(world.log.at(-1)!.by, 'rule')
  // The player never reacts by rule, even though the guard's line was addressed to it.
  assert.equal(result.reactions.length, 1)
})

test('the narrower rule wins, and memory makes the second time differ from the first', () => {
  const world = newWorld(scene)
  const rules: RuleSet = { version: 1, rules: [whereIsIt, again] }
  const ask = parseAction('char:maid: ask(to=char:guard, content={char:guard: give(to=?, thing=item:key)})')
  const first = runStep(world, [ask], grammar, rules, { player: 'char:maid' })
  assert.deepEqual(first.reactions[0]!.lines, ['char:guard: give(to=char:maid, thing=item:key)'])
  const second = runStep(world, [ask], grammar, rules, { player: 'char:maid' })
  assert.equal(second.reactions[0]!.rule, 'R3')
  assert.deepEqual(second.matched['char:guard'], ['R2', 'R3'])
  assert.equal(world.facts.location!['char:guard']![0], 'loc:cellar')
})

test('equally narrow rules with different reactions are reported as a conflict', () => {
  const world = newWorld(scene)
  const other = rule('R9', { when: { verb: 'give', roles: { to: '$self' } }, then: ['$self: go(place=loc:cellar)'] })
  const result = runStep(world, [parseAction('char:maid: give(to=char:guard, thing=item:key)')], grammar, { version: 1, rules: [thanks, other] }, { player: 'char:maid' })
  assert.equal(result.reactions[0]!.rule, 'R1')
  assert.deepEqual(result.conflicts, [{ character: 'char:guard', rules: ['R1', 'R9'] }])
})

test('a rule is checked against the base before it is stored', () => {
  assert.deepEqual(checkRule(thanks, grammar), [])
  assert.deepEqual(checkRule(again, grammar), [])
  const bad = rule('RX', { when: { verb: 'bow', roles: {} }, then: ['char:guard: go(place=$nowhere)'] })
  assert.ok(checkRule(bad, grammar).some(error => error.includes('"bow" is not a verb')))
  const loose = rule('RY', { when: { verb: 'give', roles: { who: '*' } }, if: [{ kind: 'number', number: 'trust', of: '$self' }], then: ['$self: go(place=$nowhere)'] })
  const errors = checkRule(loose, grammar)
  assert.ok(errors.some(error => error.includes('"who" is not a role')))
  assert.ok(errors.some(error => error.includes('"trust" is not a number')))
  assert.ok(errors.some(error => error.includes('"$nowhere"')))
})

test('a reaction is placed against the expected range', () => {
  const give = { words: 'hands the key over', lines: ['char:guard: give(to=char:maid, thing=item:key)'], from: ['a', 'b'] }
  const leave = { words: 'walks off', lines: ['char:guard: go(place=loc:cellar)'], from: ['a'] }
  const range = (part: Partial<Expectation>): Expectation => ({ must: [], allowed: [], mustNot: [], nothing: false, ...part })
  const did = [parseAction('char:guard: give(to=char:maid, thing=item:key)')]
  assert.equal(compareReaction([], range({ must: [give] }), grammar), 'no_rule')
  assert.equal(compareReaction([], range({ nothing: true }), grammar), 'fits')
  assert.equal(compareReaction(did, range({ must: [give] }), grammar), 'fits')
  assert.equal(compareReaction(did, range({ must: [leave] }), grammar), 'missing_must')
  assert.equal(compareReaction(did, range({ must: [give], mustNot: [give] }), grammar), 'has_must_not')
  assert.equal(compareReaction(did, range({ allowed: [leave] }), grammar), 'outside')
  assert.equal(compareReaction(did, range({ allowed: [leave, give] }), grammar), 'fits')
  assert.ok(covers(parseAction('char:guard: give(to=char:maid, thing=item:key)'), parseAction('char:guard: give(thing=item:key)')))
  assert.ok(!covers(parseAction('char:guard: give(thing=item:key)'), parseAction('char:guard: give(to=char:maid, thing=item:key)')))
})

test('a stored question replays its history without rules and then runs the step', () => {
  const question: RuleCase = {
    id: 'Q1', batch: 1, origin: 'imagined', focus: 'asking twice', setting: scene.setting, personas: {}, chars: scene.chars, items: scene.items, turns: [],
    history: [
      { actor: 'char:maid', line: 'char:maid: ask(to=char:guard, content={char:guard: give(to=?, thing=item:key)})' },
      { actor: 'char:guard', line: 'char:guard: give(to=char:maid, thing=item:key)' },
    ],
    historyWords: [], player: 'char:maid', stepLines: ['char:maid: ask(to=char:guard, content={char:guard: give(to=?, thing=item:key)})'], stepWords: '', npc: 'char:guard',
    expectation: { must: [{ words: 'leaves', lines: ['char:guard: go(place=loc:cellar)'], from: ['a', 'b'] }], allowed: [], mustNot: [], nothing: false },
    first: { outcome: 'no_rule', rules: 0, grammar: 1, reaction: [] }, frozen: false,
  }
  const none = runCase(question, grammar, { version: 0, rules: [] })
  assert.equal(none.outcome, 'no_rule')
  assert.equal(none.before.memory['char:guard']!.length, 2)
  const repeating = runCase(question, grammar, { version: 1, rules: [whereIsIt] })
  assert.equal(repeating.outcome, 'missing_must')
  assert.equal(repeating.repetition, true)
  const fixed = runCase(question, grammar, { version: 2, rules: [whereIsIt, again] })
  assert.equal(fixed.outcome, 'fits')
  assert.equal(fixed.repetition, false)
  assert.ok(fixed.provenanceOk)
  const unreadable = runCase({ ...question, stepLines: ['char:maid: bow(to=char:guard)'] }, grammar, { version: 0, rules: [] })
  assert.equal(unreadable.outcome, undefined)
})
