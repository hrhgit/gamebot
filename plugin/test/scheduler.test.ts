import assert from 'node:assert/strict'
import { mkdtempSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DEFAULT_OPTIONS, Scheduler, proposalOrder } from '../src/core/scheduler.ts'
import type { GapGroup, GapItem, ModelCall } from '../src/core/types.ts'

const POOL = join(import.meta.dirname, '..', '..', 'data', 'light_pool.jsonl')

function json(value: unknown): string { return '```json\n' + JSON.stringify(value) + '\n```' }

/** A stand-in for the models: it writes go/tell for odd turns and reports "greet" as missing for even ones. */
function fakeModel(call: ModelCall): string {
  const prompt = call.prompt
  if (call.role === 'annotator') {
    const body = prompt.includes('## Your earlier answer') ? prompt.slice(0, prompt.indexOf('## Your earlier answer')) : prompt
    const episode = body.slice(body.lastIndexOf('## Episode'))
    const turns = [...episode.matchAll(/^(E\d+\.T(\d+)) (char:[a-z0-9_']+) \| speech: "(.*)$/gm)]
    const only = /## Turns to annotate\n\n(.+)\n/.exec(body)?.[1]?.split(', ')
    const place = /loc:[a-z0-9_]+/.exec(episode)?.[0] ?? 'loc:nowhere'
    const hasGreet = /\bgreet\(/.test(body.slice(body.indexOf('## Grammar'), body.lastIndexOf('## Episode')))
    const lines: string[] = []
    for (const [, id, number, actor, speech] of turns) {
      if (only && !only.includes(id!)) continue
      const other = turns.map(turn => turn[3]!).find(name => name !== actor) ?? 'char:someone'
      const n = Number(number)
      // Turns of the rule questions are recognised by their wording, so both copies write them alike.
      if (speech!.includes('By the saints')) lines.push(`${id} UNMAPPED | swear | "By the"`)
      else if (speech!.includes('Well met') || speech!.includes('Hello there')) lines.push(hasGreet ? `${id} ${actor}: greet(to=${other})` : `${id} UNMAPPED | greet | "${speech!.split(/\s+/).slice(0, 2).join(' ').replace(/[",]/g, '')}"`)
      else if (speech!.includes('give key to')) lines.push(`${id} ${actor}: give(to=${other}, thing=item:key)`)
      else if (speech!.includes('Thank you for the key')) lines.push(`${id} ${actor}: tell(to=${other}, content={${other}: give(to=${actor}, thing=item:key)})`)
      else if (speech!.includes('go to cellar')) lines.push(`${id} ${actor}: go(place=loc:cellar)`)
      else if (speech!.includes('I hear you plainly')) lines.push(`${id} ${actor}: tell(to=${other}, content={${other}: go(place=${place})})`)
      else if (n % 2 === 0) {
        const words = speech!.split(/\s+/).slice(0, 2).join(' ').replace(/"/g, '')
        lines.push(hasGreet ? `${id} ${actor}: greet(to=${other})` : `${id} UNMAPPED | greet | "${words}"`)
      } else if (call.copy === 'b' && n % 3 === 0) lines.push(`${id} ${actor}: go(place=${place})`)
      else lines.push(`${id} ${actor}: tell(to=${other}, content={${actor}: go(place=${place})})`)
    }
    return '```\n' + lines.join('\n') + '\n```'
  }
  if (call.role === 'poser') {
    const scene = (player: string, npc: string) => ({
      focus: `whether ${npc} was handed the key`, place: { name: 'Old Gate', description: 'A gate in the town wall.' },
      characters: [{ name: player, persona: 'A traveller. Wants to pass.' }, { name: npc, persona: 'A gatekeeper. Wants the key back.' }], items: ['the key'],
      turns: [
        { actor: player, speech: 'Good morning to you.', emote: '', action: '' },
        { actor: npc, speech: 'Do you have the key?', emote: 'frown', action: '' },
        { actor: player, speech: 'Here it is.', emote: '', action: 'give key to gatekeeper' },
      ],
    })
    const other = (player: string, npc: string, turns: { actor: string; speech: string }[]) => ({
      focus: `how ${npc} takes ${player}'s words`, place: { name: 'Old Gate', description: 'A gate in the town wall.' },
      characters: [{ name: player, persona: 'A traveller. Wants to pass.' }, { name: npc, persona: 'A gatekeeper. Keeps watch.' }], items: [],
      turns: turns.map(turn => ({ ...turn, emote: '', action: '' })),
    })
    return json({ scenes: [
      scene('Mira', 'Tobin'),
      // The step is a greeting: the seed cannot write it, so the question waits until the base can.
      other('Old Anselm', 'Bren', [{ actor: 'Old Anselm', speech: 'Good morning to you.' }, { actor: 'Bren', speech: 'Who goes there?' }, { actor: 'Bren', speech: 'State your name.' }, { actor: 'Old Anselm', speech: 'Hello there, friend.' }]),
      { focus: 'broken', characters: [] },
      // The step is a third turn, which the two stand-in annotators write differently.
      other('Hale', 'Orrin', [{ actor: 'Hale', speech: 'Good morning to you.' }, { actor: 'Orrin', speech: 'Who goes there?' }, { actor: 'Hale', speech: 'I came about the fair.' }]),
    ] })
  }
  if (call.role === 'predictor') {
    const thanks = { speech: 'Thank you for the key.', emote: '', action: '' }
    const leave = { speech: '', emote: '', action: 'go to cellar' }
    const hear = { speech: 'I hear you plainly.', emote: '', action: '' }
    const met = { speech: 'Well met, friend.', emote: '', action: '' }
    const swear = { speech: 'By the saints!', emote: '', action: '' }
    if (/What happens now:\n.*give key to/.test(prompt)) return json({ preferred: thanks, must: call.copy === 'b' ? [thanks, met] : [thanks], must_not: [leave], nothing: false, why: 'the key was handed over' })
    if (/What happens now:\n.*Hello there/.test(prompt)) return json(call.copy === 'a' ? { preferred: hear, must: [], must_not: [swear], nothing: false, why: 'fake' } : { preferred: leave, must: [], must_not: [hear], nothing: false, why: 'fake' })
    // On every other step the two readers disagree: what one would do, the other rules out.
    return json(call.copy === 'a' ? { preferred: hear, must: [], must_not: [], nothing: false, why: 'fake' } : { preferred: leave, must: [], must_not: [hear], nothing: false, why: 'fake' })
  }
  if (call.role === 'tester') {
    const player = /The last turn belongs to (char:[a-z0-9_']+)/.exec(prompt)![1]!
    const npc = /what (char:[a-z0-9_']+) does in reply/.exec(prompt)![1]!
    return json({ variations: [
      { kind: 'same', what_changed: 'other small talk before', items: ['key'], turns: [
        { actor: player, speech: 'A cold day.', emote: '', action: '' },
        { actor: npc, speech: 'It is.', emote: '', action: '' },
        { actor: player, speech: 'Take it.', emote: '', action: 'give key to gatekeeper' },
      ] },
      { kind: 'different', what_changed: 'broken on purpose', items: [], turns: [{ actor: 'char:nobody', speech: 'Hm.', emote: '', action: '' }] },
    ] })
  }
  if (call.role === 'arbiter' && prompt.includes('What it might do next:')) {
    return json({ answers: [...prompt.matchAll(/^## (Q\d+)$/gm)].map(([, id]) => ({ id, answer: call.copy === 'seat3' ? 'no' : 'yes', reason: 'fake' })) })
  }
  if (call.role === 'proposer' && call.copy === 'r1') {
    if (!/\n  as lines: char:[a-z0-9_']+: give\(/.test(prompt)) return json({ decision: 'needs_base', reason: 'the reaction depends on what is not tracked', layer: 'list', needs: 'whether the character is busy' })
    const ids = [...prompt.matchAll(/^### (\S+)$/gm)].map(match => match[1])
    return json({
      decision: 'rule', reason: 'a thing handed over is acknowledged',
      rules: [{ note: 'acknowledge a thing handed to oneself', when: { verb: 'give', roles: { to: '$self' } }, if: [], then: ['$self: tell(to=$actor, content={$actor: give(to=$self, thing=$thing)})'] }],
      replace: [], positive: ids, negative: ['a thing handed to someone else'], expected: 'characters acknowledge what they are handed',
    })
  }
  if (call.role === 'checker' || call.role === 'arbiter') {
    const blocks = [...prompt.matchAll(/^## (Q\d+)\n[\s\S]*?\nTurn:\n(.*)\n/gm)]
    return json({ answers: blocks.map(([, id, source]) => {
      const quote = (/says: "(.*?)"/.exec(source!)?.[1] ?? '').split(/\s+/).slice(0, 2).join(' ')
      return { id, answer: call.copy === 'seat3' ? 'no' : 'yes', quote, reason: 'fake' }
    }) })
  }
  if (call.role === 'manager' && call.copy === 'triage') {
    const ids = [...prompt.matchAll(/^- (R\d+) \[(.*?)\]/gm)]
    return json({ groups: [
      { id: null, title: 'greeting someone', layer: 'grammar', items: ids.filter(item => item[2] === 'could not be written').map(item => item[1]), note: 'a greeting' },
      { id: null, title: 'none', layer: 'grammar', items: ids.filter(item => item[2] !== 'could not be written').map(item => item[1]), note: '' },
    ] })
  }
  if (call.role === 'manager') return json({ merge: [], remove: [] })
  if (call.role === 'proposer') {
    const turn = /\n  turn: (char:[a-z0-9_']+) says: "(.*?)"/.exec(prompt)
    const actor = turn?.[1] ?? 'char:a'
    return json({
      decision: 'patch', reason: 'greetings cannot be written', layer: 'grammar',
      changes: { add_verbs: [{ name: 'greet', meaning: 'Greet someone.', roles: [{ name: 'to', required: true }], says: '{subject} greets {to}', effect: { changes: [], event: { name: 'greet', args: ['$subject', '$to'] }, memory: ['$subject', '$to'] } }] },
      positive: [{ text: turn?.[2] ?? 'Hello', actor, lines: [`${actor}: greet(to=char:someone)`] }, { text: 'Good day to you!', actor: 'char:maid', lines: ['char:maid: greet(to=char:guard)'] }],
      negative: [{ text: 'Go away!', actor: 'char:maid', wrong: 'char:maid: greet(to=char:guard)', right: '', why: 'not a greeting' }],
      expected: 'greetings', also_covers: [],
    })
  }
  throw new Error(`no fake for ${call.role}`)
}

test('three batches with a stand-in model grow the grammar and record the numbers', { skip: !existsSync(POOL) && 'the source pool is not exported' }, async () => {
  const repoDir = mkdtempSync(join(tmpdir(), 'gamebot-repo-'))
  const seen: ModelCall[] = []
  const scheduler = new Scheduler({ ...DEFAULT_OPTIONS, repoDir, poolPath: POOL, maxBatches: 3, imaginedPerBatch: 4, retries: 0 }, async call => { seen.push(call); return fakeModel(call) })
  assert.equal(scheduler.start(), true)
  assert.equal(scheduler.start(), false)
  await scheduler.idle()
  const status = scheduler.status()
  assert.equal(status.lastError, null, status.log.join('\n'))
  assert.equal(status.lastBatch, 3)
  assert.equal(status.metrics.length, 3)
  const [first, second] = status.metrics
  assert.ok(first!.coverage < 1, 'the seed grammar cannot write greetings')
  assert.equal(first!.patches.accepted, 1, status.log.join('\n'))
  assert.ok(status.grammar.verbs.some(verb => verb.startsWith('greet(')))
  assert.equal(second!.coverage, 1)
  assert.ok(second!.grammarBefore > first!.grammarBefore)
  assert.ok(first!.sameEffect !== null && first!.sameEffect < 1, 'the two stand-in annotators differ on every third turn')
  assert.ok(first!.judged.yes > 0)
  assert.ok(seen.some(call => call.role === 'arbiter' && call.copy === 'seat3'))
  assert.ok(existsSync(join(repoDir, 'log', 'calls.jsonl')))
  assert.ok(existsSync(join(repoDir, 'batches', '0003', 'maintenance.json')))
  // The same batches ask rule questions, write rules and check them; none of it runs apart from the base.
  const log = status.log.join('\n')
  for (const role of ['poser', 'predictor', 'tester']) assert.ok(seen.some(call => call.role === role), `${role} was never called\n${log}`)
  assert.ok(seen.some(call => call.role === 'arbiter' && call.prompt.includes('What it might do next:')), 'no disagreement between predictors reached the seats')
  assert.ok(first!.rule, 'the batch has no rule numbers')
  assert.ok(first!.rule!.questions >= 2, log)
  assert.equal(first!.rule!.firstPass, 0, 'there are no rules before the first batch')
  assert.ok(first!.rule!.patches.accepted >= 1, log)
  assert.ok(first!.rule!.patches.needsBase >= 1, log)
  assert.ok(first!.rule!.neighbours.asked >= 1 && first!.rule!.neighbours.fit >= 1, log)
  // In the first batch the turns that follow the steps are greetings the seed cannot write; from the second on they can be compared.
  assert.ok(second!.rule!.predictorMiss.of >= 1, log)
  assert.ok(first!.rule!.callShare.rule > 0 && first!.rule!.callShare.base > 0)
  assert.ok(second!.rule!.firstPass !== null && second!.rule!.firstPass > 0, 'the rule written in the first batch answers the second batch\'s new questions')
  assert.ok(second!.rule!.storedPass !== null && second!.rule!.storedPass > 0)
  assert.ok(status.rules.count >= 1 && status.rules.list.some(rule => rule.when.startsWith('give(')))
  assert.ok(status.rules.questions > first!.rule!.questions)
  assert.ok(existsSync(join(repoDir, 'batches', '0001', 'rule_questions.json')))
  assert.ok(existsSync(join(repoDir, 'batches', '0001', 'rule_patches')))
  assert.ok(existsSync(join(repoDir, 'rules', 'rules.json')))
  // What the base cannot write is not dropped: the question waits, its gaps go to the base first,
  // and once a patch is in the question is asked again.
  const waited = first!.rule!.waiting!
  assert.ok(waited, 'the batch has no numbers for waiting questions')
  assert.ok(waited.added >= 3, `${JSON.stringify(waited)}\n${log}`)
  assert.ok(waited.retried >= 2, `${JSON.stringify(waited)}\n${log}`)
  assert.ok(waited.entered >= 1, `the greeting step never reached the engine: ${JSON.stringify(waited)}\n${log}`)
  assert.ok(waited.resolved >= 1, `the expected greeting was never added to its question: ${JSON.stringify(waited)}\n${log}`)
  assert.equal(waited.after, waited.before + waited.added - waited.resolved - waited.dropped)
  assert.ok(waited.after >= 2, JSON.stringify(waited))
  const read = (batch: string, file: string) => JSON.parse(readFileSync(join(repoDir, 'batches', batch, file), 'utf8'))
  const firstGaps = read('0001', 'gaps.json') as { items: GapItem[]; groups: GapGroup[] }
  assert.ok(firstGaps.items.some(item => item.kind === 'blocked_step' && item.blocks), 'a step two annotators wrote differently was not reported')
  assert.ok(firstGaps.items.filter(item => item.kind === 'unmapped' && item.blocks).length >= 2, 'the marks on waiting turns do not name the question they hold up')
  const questions = read('0001', 'rule_questions.json') as { retries: { result?: string }[]; waiting: { id: string; reason: string }[] }
  assert.ok(questions.retries.some(entry => typeof entry.result === 'string'), 'the retries were not recorded')
  assert.ok(questions.waiting.some(entry => entry.reason === 'step') && questions.waiting.some(entry => entry.reason === 'partial'), JSON.stringify(questions.waiting))
  assert.ok(scheduler.repo.loadRuleCases().some(question => question.revised?.some(entry => entry.batch === 1)), 'no stored question got its expected reactions completed')
  const secondGaps = read('0002', 'gaps.json') as { items: GapItem[] }
  assert.ok(secondGaps.items.some(item => item.blocks?.startsWith('w1-')), 'a question that still waits did not put its gap to the base again')
  assert.ok(status.rules.waiting >= 2)
  // A second scheduler on the same repository continues with unseen episodes.
  const again = new Scheduler({ ...DEFAULT_OPTIONS, repoDir, poolPath: POOL, maxBatches: 1, retries: 0 }, async call => fakeModel(call))
  again.start()
  await again.idle()
  assert.equal(again.status().lastBatch, 4)
  assert.equal(new Set(again.repo.loadState().used).size, 4 * DEFAULT_OPTIONS.episodesPerBatch)
})

test('gap groups that hold up rule questions go to the proposer first', () => {
  const item = (id: string, turn: string, blocks?: string): GapItem => ({ id, kind: 'unmapped', turn, episode: 1, detail: id, ...(blocks ? { blocks } : {}) })
  const group = (id: string, items: GapItem[], seen = 1): GapGroup => ({ id, title: id, layer: 'grammar', note: '', items, seen, rejected: 0 })
  const order = proposalOrder([
    group('wide', [item('R1', 'E1.T01'), item('R2', 'E1.T02'), item('R3', 'E1.T03')]),
    group('empty', []),
    group('one', [item('R4', 'E1.T04', 'w1-1')]),
    group('two', [item('R5', 'E1.T05', 'w1-1'), item('R6', 'E1.T05', 'w1-2')]),
    group('old', [item('R7', 'E1.T06')], 5),
    group('new', [item('R8', 'E1.T07')]),
  ]).map(entry => entry.id)
  assert.deepEqual(order, ['two', 'one', 'wide', 'old', 'new'])
})
