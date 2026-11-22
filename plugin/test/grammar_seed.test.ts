import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

// The seed's communication grammar: the skeleton in base.json and the reference parser the team
// receives next to it have to agree, or the team starts from a base that does not parse itself.
const dir = join(import.meta.dirname, '..', 'seed', 'grammar')
const grammar = JSON.parse(readFileSync(join(dir, 'base.json'), 'utf8'))
const { parse, format, slots, examples } = await import(pathToFileURL(join(dir, 'parse.mjs')).href)

test('every example in the seed grammar parses, round-trips and has at least three slots', () => {
  const all = examples(grammar) as { type: string; line: string }[]
  for (const type of Object.keys(grammar.sentence_types)) {
    assert.ok(all.some(example => example.type === type), `${type} has no example`)
  }
  for (const example of all) {
    const sentence = parse(example.line, grammar)
    assert.equal(sentence.type, example.type, example.line)
    assert.deepEqual(parse(format(sentence), grammar), sentence, example.line)
    assert.ok(slots(sentence).length >= grammar.slots.min_slots, example.line)
  }
})

test('the sentence type slot itself offers the minimum number of options', () => {
  assert.ok(Object.keys(grammar.sentence_types).length >= grammar.slots.min_options)
})

test('lines that break the skeleton or a sentence type are rejected with a position', () => {
  const bad = [
    '{tell: at(char:smith, ?)}',
    '{request: at(char:smith, loc:forge)}',
    '{shout: at(char:smith, loc:forge)}',
    '{ask: at()}',
    '{ask: at(char:smith loc:forge)}',
    '{tell: char:smith give(to=player)}',
    '{answer: holder(item:key, unknown)',
    '{tell: player: give(to=char:a, to=char:b)}',
    '{tell: at(char:smith, loc:forge)} x',
    '{answer: yes}',
  ]
  for (const line of bad) assert.throws(() => parse(line, grammar), /第 \d+ 个字符/, line)
})

test('an emote is an optional slot after the sentence type, and unknown emotes are rejected', () => {
  const sentence = parse('{tell wave: is(player, role:traveler)}', grammar)
  assert.equal(sentence.emote, 'wave')
  assert.deepEqual(slots(sentence).slice(0, 2), [{ slot: 'type', value: 'tell' }, { slot: 'emote', value: 'wave' }])
  assert.equal(format(sentence), '{tell wave: is(player, role:traveler)}')
  assert.equal(parse('{tell: is(player, role:traveler)}', grammar).emote, null)
  assert.throws(() => parse('{tell grinn: is(player, role:traveler)}', grammar), /没有“grinn”这种表情/)
  assert.equal(Object.keys(grammar.emotes.list).length, 22)
})

test('with a speaker and a listener, the subject rule of each sentence type is enforced', () => {
  const context = { speaker: 'player', listener: 'char:ferryman' }
  parse('{request: char:ferryman: give(to=player, thing=item:oar)}', grammar, context)
  parse('{promise: player: give(to=char:ferryman, thing=item:coin)}', grammar, context)
  assert.throws(() => parse('{request: char:smith: give(to=player, thing=item:oar)}', grammar, context), /主语必须是听这句话的人/)
  assert.throws(() => parse('{promise: char:ferryman: give(to=player, thing=item:coin)}', grammar, context), /主语必须是说这句话的人/)
  // Without a context only the shape is checked.
  parse('{request: char:smith: give(to=player, thing=item:oar)}', grammar)
})

test('slots list what the player fills in, left to right', () => {
  const sentence = parse('{request: not char:ferryman: give(to=player, thing=item:oar)}', grammar)
  assert.equal(sentence.negated, true)
  assert.deepEqual(slots(sentence), [
    { slot: 'type', value: 'request' },
    { slot: 'subject', value: 'char:ferryman' },
    { slot: 'predicate', value: 'give' },
    { slot: 'arg', key: 'to', value: 'player' },
    { slot: 'arg', key: 'thing', value: 'item:oar' },
  ])
})
