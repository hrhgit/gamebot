import assert from 'node:assert/strict'
import { test } from 'node:test'

import { effectWords } from '../src/core/effects.ts'
import { checkAction, seedGrammar } from '../src/core/grammar.ts'
import { parseAction } from '../src/core/parse.ts'

test('"?" may stand for the doer only inside a question', () => {
  const grammar = seedGrammar()
  const who = parseAction('char:a: ask(to=char:b, content={?: give(to=char:a, thing=item:key)})')
  assert.deepEqual(checkAction(who, grammar, { listed: [] }), [])
  assert.match(effectWords(who, grammar), /who \(this is what is being asked\) gives key to a/)

  const told = parseAction('char:a: tell(to=char:b, content={?: give(to=char:a, thing=item:key)})')
  assert.equal(checkAction(told, grammar, { listed: [] }).length, 1)

  const top = parseAction('?: go(place=loc:hills)')
  assert.equal(checkAction(top, grammar, { listed: [] }).length, 1)
})

test('"?" under a verb other than ask is read as a part left unsaid', () => {
  const grammar = seedGrammar()
  grammar.verbs.push({ name: 'intend', meaning: 'State an intention.', roles: [{ name: 'to', required: true }, { name: 'content', required: true }], question: true, says: '{subject} declares to {to} an intention: {content}', examples: [] })
  grammar.effects.intend = { changes: [], event: { name: 'intend', args: ['$subject', '$to', '$content'] }, memory: ['$subject', '$to'] }
  const leaving = parseAction('char:a: intend(to=char:b, content={char:a: go(place=?)})')
  assert.deepEqual(checkAction(leaving, grammar, { listed: [] }), [])
  const words = effectWords(leaving, grammar)
  assert.match(words, /the turn does not say which/)
  assert.doesNotMatch(words, /being asked/)
})
