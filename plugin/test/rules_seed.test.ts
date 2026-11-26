/*
 * 验证种子规则、行为和主线示例可由共享解释器读取。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'

// The seed's rules, memory and main line are written in the communication grammar plus variables.
// These checks keep the three bases readable by the reference programs the team receives with them.
const seed = join(import.meta.dirname, '..', 'seed')
const json = (...path: string[]) => JSON.parse(readFileSync(join(seed, ...path), 'utf8'))
const grammar = json('grammar', 'base.json')
const behaviors = json('behaviors', 'base.json')
const rules = json('rules', 'base.json')
const story = json('story', 'base.json')
const { parse, parseContent, format, formatContent } = await import(pathToFileURL(join(seed, 'grammar', 'parse.mjs')).href)
const { read, write, match, fill, choose, check } = await import(pathToFileURL(join(seed, 'rules', 'match.mjs')).href)
const { contentAccess, conditionReads, testCondition } = await import(pathToFileURL(join(seed, 'content', 'model.mjs')).href)

interface Rule { id: string; who: string; when: Record<string, unknown>; if?: Record<string, unknown>[]; then: Record<string, unknown>[] }
const examples = rules.rules_example as Rule[]

test('variables are read only when asked for, as a term or as the whole content', () => {
  assert.throws(() => parse('{request: $self: give(to=$speaker, thing=item:oar)}', grammar), /不能用变量/)
  const line = parse('{request: $self: give(to=$speaker, thing=item:oar)}', grammar, { variables: true })
  assert.deepEqual(line.content.subject, { kind: 'var', name: 'self' })
  assert.equal(format(line), '{request: $self: give(to=$speaker, thing=item:oar)}')
  const whole = parse('{refuse shrug: $what}', grammar, { variables: true })
  assert.deepEqual(whole.content, { kind: 'var', name: 'what' })
  assert.equal(format(whole), '{refuse shrug: $what}')
  assert.throws(() => parse('{refuse: not $what}', grammar, { variables: true }), /前面不能加 not/)
  // The subject rule still holds for a variable subject.
  const context = { speaker: '$speaker', listener: '$self', variables: true }
  assert.throws(() => parse('{request: $other: give(to=$speaker, thing=item:oar)}', grammar, context), /主语必须是听这句话的人/)
})

test('a bare fact or event parses on its own and writes back the same', () => {
  for (const text of ['holder(item:oar, $self)', 'not likes($self, $who)', '$who: force(on=item:shed_door)', 'player: take(thing=item:rusty_key)']) {
    assert.equal(formatContent(parseContent(text, grammar, { variables: true })), text)
  }
  assert.throws(() => parseContent('holder(item:oar, $self)', grammar), /不能用变量/)
  assert.throws(() => parseContent('holder(item:oar, char:a) x', grammar), /第 \d+ 个字符/)
  assert.deepEqual(parseContent('at(player, ?)', grammar).content.terms[1], { kind: 'special', word: '?' })
})

test('matching binds variables, a repeated variable must agree, and an event may carry extra arguments', () => {
  const bound = match(read('$who: force(on=$door)', grammar), read('player: force(on=item:shed_door, result=outcome:failure)', grammar))
  assert.equal(write(fill(read('{request: not $who: force(on=$door)}', grammar), bound)), '{request: not player: force(on=item:shed_door)}')
  assert.equal(match(read('likes($a, $a)', grammar), read('likes(char:x, char:y)', grammar)), null)
  assert.notEqual(match(read('likes($a, $a)', grammar), read('likes(char:x, char:x)', grammar)), null)
  assert.equal(match(read('$who: give(to=$self, thing=item:coin)', grammar), read('player: give(to=char:a)', grammar)), null)
  assert.equal(match(read('{tell: $what}', grammar), read('{ask: at(char:a, ?)}', grammar)), null)
  // A pattern without an emote matches a line with one; a pattern with one needs the same.
  assert.notEqual(match(read('{tell: $what}', grammar), read('{tell wave: is(player, role:traveler)}', grammar)), null)
  assert.equal(match(read('{tell nod: $what}', grammar), read('{tell wave: is(player, role:traveler)}', grammar)), null)
  assert.throws(() => fill(read('{tell: wants($self, $thing)}', grammar), {}), /没有值/)
})

test('the example rules are well formed, and the checker catches the usual mistakes', () => {
  assert.deepEqual(check(examples, grammar, behaviors), [])
  const broken = (change: Partial<Rule>, expected: RegExp) => {
    const problems = check([{ ...examples[0], ...change }], grammar, behaviors) as string[]
    assert.ok(problems.some(problem => expected.test(problem)), `${JSON.stringify(change)} -> ${problems.join(' | ')}`)
  }
  broken({ then: [{ say: '{tell: wants($self, $nothing)}' }] }, /\$nothing，但前面没有出现过/)
  broken({ then: [{ do: '$speaker: give(to=$self, thing=item:coin)' }] }, /主语必须是 \$self/)
  broken({ then: [{ do: '$self: juggle(with=item:oar)' }] }, /juggle 不是 behaviors/)
  broken({ then: [{ say: '{promise: $speaker: give(to=$self, thing=item:coin)}' }] }, /主语必须是说这句话的人/)
  broken({ when: { heard: '{request: $self give(to=$speaker)}' } }, /heard：第 \d+ 个字符/)
  broken({ when: { saw: '$who: take(thing=$thing)' }, then: [{ say: '{thank: $who: take(thing=$thing)}' }] }, /say 的 to 没写是谁/)
  broken({ if: [{ sometimes: true }] }, /不认识的条件/)
  assert.ok((check([examples[0], examples[0]], grammar, behaviors) as string[]).some(problem => /重复/.test(problem)))
})

test('each example trigger picks the rule it says it does', () => {
  interface Try { about: string; trigger: { self: string }; memory?: unknown[]; numbers?: Record<string, number>; facts?: string[]; expect: string | null }
  for (const example of rules.tries_example as Try[]) {
    const world = structuredClone(rules.world_example)
    Object.assign(world.numbers, example.numbers)
    world.facts.push(...(example.facts ?? []))
    world.memory[example.trigger.self] = [...(world.memory[example.trigger.self] ?? []), ...(example.memory ?? [])]
    const result = choose(examples, example.trigger, world, grammar)
    assert.equal(result?.id ?? null, example.expect, example.about)
  }
})

test('a character remembers: the same request gets a different answer after a gift', () => {
  const trigger = { kind: 'heard', self: 'char:ferryman', by: 'player', line: '{request: char:ferryman: give(to=player, thing=item:oar)}' }
  const world = structuredClone(rules.world_example)
  assert.deepEqual(choose(examples, trigger, world, grammar).then, [
    { say: '{refuse: char:ferryman: give(to=player, thing=item:oar)}', to: 'player' },
    { say: '{tell: wants(char:ferryman, item:coin)}', to: 'player' },
  ])
  world.memory['char:ferryman'].push({ step: 14, saw: 'player: give(to=char:ferryman, thing=item:coin)' })
  assert.deepEqual(choose(examples, trigger, world, grammar).then, [
    { say: '{agree nod: char:ferryman: give(to=player, thing=item:oar)}', to: 'player' },
    { do: 'char:ferryman: give(to=player, thing=item:oar)' },
  ])
  // Someone else's gift does not count.
  world.memory['char:ferryman'] = [{ step: 14, saw: 'char:smith: give(to=char:ferryman, thing=item:coin)' }]
  assert.equal(choose(examples, trigger, world, grammar).id, 'ferryman_keeps_oar')
})

test('the memory examples are written the way rules read them', () => {
  for (const entry of rules.memory.examples as { step: number; saw?: string; said?: string; by?: string }[]) {
    assert.equal(typeof entry.step, 'number')
    const value = read(entry.saw ?? entry.said, grammar)
    assert.equal(value.kind, entry.saw === undefined ? 'line' : 'content')
    if (entry.said !== undefined) assert.equal(typeof entry.by, 'string')
  }
})

test('every stage of the main line has leads that parse and a readable way to the next stage', () => {
  interface Stage { id: string; about: string[]; ways: string[]; leads: { who: string; line: string; means: string }[]; next_when: Record<string, string>[] }
  const stages = story.stages as Stage[]
  assert.equal(new Set(stages.map(stage => stage.id)).size, stages.length)
  for (const stage of stages) {
    assert.ok(stage.about.length > 0, stage.id)
    assert.ok(stage.ways.length >= 2, `${stage.id} needs more than one way forward`)
    assert.ok(stage.leads.length > 0, stage.id)
    for (const lead of stage.leads) {
      const sentence = parse(lead.line, grammar)
      assert.equal(format(sentence), lead.line, lead.line)
      assert.match(lead.who, /^(char|trait):/, lead.line)
    }
    assert.ok(stage.next_when.length > 0, stage.id)
    for (const sign of stage.next_when) {
      assert.ok(conditionReads(sign).length, `${stage.id}: ${JSON.stringify(sign)}`)
    }
  }
  // The first sign that moves the story on is one of the first stage's own leads.
  assert.ok(stages[0].leads.some(lead => match(read(stages[0].next_when[0].remembers, grammar), read(lead.line, grammar))))
})

test('news from the main story changes what people say without tracking player inactivity', () => {
  const { fact, rule } = story.pull.example
  const world = structuredClone(rules.world_example)
  const trigger = { kind: 'tick', self: 'char:ferryman' }
  assert.equal(choose(examples, trigger, world, grammar), null)
  world.facts.push(fact)
  const response = choose(examples, trigger, world, grammar)
  assert.equal(response.id, rule)
  assert.deepEqual(response.then, [{ say: '{tell: at(item:royal_notice, loc:ferry_landing)}', to: 'player' }])
  assert.equal(choose(examples, { ...trigger, self: 'char:smith' }, world, grammar), null)
})


test('rule conditions and public reactions share the behavior interpreter', () => {
  const rule = { id: 'common', who: 'char:ferryman', when: { tick: true },
    if: [{ fact: 'gate_open' }, { fact: 'not gate_closed' }],
    then: [{ now: 'ferry_ready' }, { say: '{tell: at(item:oar, loc:ferry_landing)}', to: 'player' },
      { do: '$self: look(on=item:oar)', changes: [{ now: 'saw_oar' }] }] }
  const trigger = { kind: 'tick', self: 'char:ferryman' }
  for (const facts of [['gate_open'], ['gate_open', 'gate_closed']]) {
    assert.equal(!!choose([rule], trigger, { facts }, grammar), testCondition(rule.if, { facts }))
  }
  assert.deepEqual(contentAccess(rule).writes, ['fact:ferry_ready', 'fact:saw_oar'])
  for (const example of examples) contentAccess(example)
  for (const action of Object.values(behaviors.actions)) contentAccess(action)
  for (const trait of Object.values(behaviors.traits) as Array<{ menu: object[] }>) {
    for (const option of trait.menu) contentAccess(option)
  }
  for (const encounter of Object.values(behaviors.encounters_example)) {
    if (Array.isArray(encounter)) for (const option of encounter) contentAccess(option)
  }
})
