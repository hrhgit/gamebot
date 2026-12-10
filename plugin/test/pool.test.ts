/*
 * Verify channel affinity, failover, pool reloads, and persisted assignments.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { watchModelRecovery } from '../src/dsh/model_recovery.ts'
import { BLOCKED, createFallback } from '../src/team/fallback.ts'
import { classifyModelFailure } from '../src/team/model_failure.ts'
import { ModelPool, assignModels } from '../src/team/pool.ts'
import type { ModelRoute, PoolModel } from '../src/team/pool.ts'
import { PoolFile } from '../src/team/pool_file.ts'

const a = { provider: 'one', model: 'shared' }
const b = { provider: 'two', model: 'shared' }
const c = { provider: 'three', model: 'another', effort: 'high' }
const ids = ['a1', 'a2', 'a3']
const gatewayDns = "403: The domain's DNS records point to a prohibited IP address, creating a conflict within Cloudflare's system."
const routes = (mapping: ReadonlyMap<string, ModelRoute>, members = ids) => members.map(id => mapping.get(id))

function setup(models: PoolModel[] = [a, b, c]) {
  const notes: string[] = []
  let now = 0
  const note = (line: string) => notes.push(line)
  const pool = new ModelPool(1000, note, () => now)
  pool.entries = models.map(route => ({ route, found: true }))
  return { pool, notes, note, advance: (ms: number) => { now += ms } }
}

test('provider refusals require account or authentication wording or an HTTP status', () => {
  const refusals = [
    'PI_AI_ERROR: 405 {"type":"error","error":{"type":"permission_error","message":"Your account has been suspended ... (405, code 3012)"}} (HTTP 405, permission_error, ...)',
    'permission_error',
    'authentication_error',
    'Your account has been suspended',
    'Account disabled',
    'Your account is banned',
    'The account was deactivated',
    'Invalid API key',
    'HTTP 401',
    'Request failed (HTTP 403)',
    'HTTP/1.1 405 Method Not Allowed',
    '401 Unauthorized',
    '403 Forbidden',
    '405 {"message":"Request failed"}',
    'PI_AI_ERROR: 403',
  ]
  const otherErrors = [
    'EACCES: permission denied',
    'EPERM: operation not permitted',
    '429 Too Many Requests',
    'HTTP 429',
    'quota exceeded',
    'The response used 403 tokens',
    '403 tokens were returned',
    'Operation 405 failed',
    'HTTP 4030',
  ]
  for (const detail of refusals) assert.equal(BLOCKED.test(detail), true, detail)
  for (const detail of otherErrors) assert.equal(BLOCKED.test(detail), false, detail)
})

test('gateway DNS failures are recoverable, ordinary refusals remain blocked, and a 524 stays on the normal retry path', () => {
  assert.equal(classifyModelFailure({ status: 403, message: gatewayDns }), 'temporary')
  assert.equal(classifyModelFailure(new Error(`SERVER: ${gatewayDns} (HTTP 403)`)), 'temporary')
  assert.equal(classifyModelFailure({ status: 403, message: 'rate limit' }), 'blocked')
  assert.equal(classifyModelFailure({ code: 'authentication_error', status: 403, message: gatewayDns }), 'blocked')
  assert.equal(classifyModelFailure(new Error('Proxy Read Timeout (HTTP 524)')), undefined)
  assert.equal(classifyModelFailure({ status: 429, message: 'usage limit reached' }), 'quota')
})

test('new members take the least assigned channel with ties in pool order', () => {
  const otherModel = { ...a, model: 'backup' }
  assert.deepEqual(routes(assignModels(ids, new Map(), [a, otherModel, b, c])), [a, b, c])
  assert.deepEqual(routes(assignModels(ids, new Map(), [b, a, otherModel, c])), [b, a, c])
})

test('Magpie allocates by upstream across its protocol adapters', () => {
  const go = { provider: 'magpie', model: 'opencode-go/deepseek-v4.1-flash' }
  const goResponses = { ...go, provider: 'magpie-responses' }
  const goGlm = { ...go, model: 'opencode-go/glm-5.3' }
  const anzhiyu = { provider: 'magpie-responses', model: 'anzhiyu/deepseek-v4.1-flash-1017' }
  const anzhiyuChat = { ...anzhiyu, provider: 'magpie' }
  assert.deepEqual(routes(assignModels(ids, new Map(), [go, goResponses, goGlm, anzhiyu])), [go, anzhiyu, go])
  assert.deepEqual(routes(assignModels(ids, new Map(), [go, goGlm, anzhiyuChat])), [go, anzhiyuChat, go])

  const previous = assignModels(['a1'], new Map(), [go, anzhiyu])
  assert.deepEqual(routes(assignModels(['a1'], previous, [anzhiyu, goResponses]), ['a1']), [goResponses])
  assert.equal(assignModels(['a1'], previous, [anzhiyu]).get('a1'), anzhiyu)
})

test('deleting or disabling a route favors the same channel, then the same model on another channel', () => {
  const { pool } = setup()
  const otherModel = { ...a, model: 'backup' }
  const first = assignModels(['a1', 'a2'], new Map(), [a, b])
  for (const remaining of [[b, c, otherModel], [{ ...a, enabled: false }, b, c, otherModel]]) {
    pool.entries = remaining.map(route => ({ route, found: true }))
    assert.deepEqual(routes(assignModels(ids, first, pool.available())), [otherModel, b, c])
  }
  assert.deepEqual(routes(assignModels(ids, first, [c, b])), [b, b, c])
})

test('adding or reordering routes keeps healthy assignments and gives new members access to new channels', () => {
  const existing = assignModels(['a1', 'a2'], new Map(), [b, c])
  assert.deepEqual(routes(assignModels(ids, existing, [a, c, b])), [b, c, a])
  const five = [...ids, 'a4', 'a5']
  assert.deepEqual(routes(assignModels(five, existing, [a, b, c]), five), [b, c, a, a, b])
})

test('rest expiry leaves switched members on their current channel and makes the old channel available to new members', () => {
  const { pool, notes, advance } = setup()
  const first = assignModels(ids, new Map(), pool.available())
  pool.rest(a)
  assert.equal(pool.view()[0]!.status, 'resting')
  assert.equal(pool.view()[0]!.restUntil, '1970-01-01T00:00:01.000Z')
  const moved = assignModels(ids, first, pool.available())
  assert.deepEqual(routes(moved), [b, b, c])
  pool.rest(b)
  const stayed = assignModels(ids, moved, pool.available())
  assert.deepEqual(routes(stayed), [c, c, c])
  advance(1000)
  assert.equal(pool.view()[0]!.status, 'available')
  assert.deepEqual(assignModels(ids, stayed, pool.available()), stayed)
  assert.equal(assignModels([...ids, 'a4'], stayed, pool.available()).get('a4'), a)
  for (const route of [a, b, c]) pool.rest(route)
  assert.deepEqual(assignModels([...ids, 'a4'], stayed, pool.available()), stayed)
  assert.deepEqual(assignModels(ids, stayed, pool.available()), stayed)
  assert.equal(notes.filter(line => line.startsWith('No team model is available')).length, 1)
})

test('a refused route is skipped after its rest expires and is logged once', () => {
  const { pool, notes, advance } = setup([a, b])
  const first = assignModels(ids, new Map(), pool.available())
  const reason = 'Your account has been suspended. '.repeat(10)
  pool.rest(a)
  pool.block(a, reason)
  pool.block(a, 'HTTP 405')
  assert.deepEqual(pool.view()[0], { ...a, status: 'blocked', restUntil: null })
  assert.deepEqual(pool.available(), [b])
  const moved = assignModels(ids, first, pool.available())
  assert.deepEqual(routes(moved), [b, b, b])
  pool.rest(b)
  assert.deepEqual(pool.available(), [])
  assert.deepEqual(assignModels(ids, moved, pool.available()), moved)
  assert.equal(notes.filter(line => line.startsWith('No team model is available')).length, 1)
  advance(1000)
  assert.equal(pool.view()[0]!.status, 'blocked')
  assert.deepEqual(pool.available(), [b])
  assert.deepEqual(notes.filter(line => line.includes('was refused')), [
    `one/shared was refused by its provider and is blocked: ${reason.slice(0, 200)}`,
  ])
})

test('gateway recovery probes once at a time, backs off and only restores the route after success', async () => {
  const { pool, advance, note } = setup([a, b])
  const controller = new AbortController()
  const fallback = createFallback(pool, async () => {}, note)
  assert.equal(await fallback.call(a, async route => {
    if (route === a) throw new Error(gatewayDns)
    return route
  }), b)
  assert.deepEqual(pool.available(), [b])
  assert.equal(pool.view()[0]!.status, 'recovering')

  let calls = 0
  const fail = async () => { calls++; throw new Error(gatewayDns) }
  await pool.recover(fail, controller.signal)
  assert.equal(calls, 0)
  advance(60_000)
  await pool.recover(fail, controller.signal)
  assert.equal(calls, 1)
  assert.equal(Date.parse(pool.view()[0]!.restUntil!), 180_000)
  advance(119_999)
  await pool.recover(fail, controller.signal)
  assert.equal(calls, 1)

  advance(1)
  const completion = Promise.withResolvers<void>()
  const checking = pool.recover(route => { assert.equal(route, a); calls++; return completion.promise }, controller.signal)
  await pool.recover(fail, controller.signal)
  assert.equal(calls, 2)
  assert.deepEqual(pool.available(), [b])
  completion.resolve()
  await checking
  assert.deepEqual(pool.available(), [a, b])
  assert.equal(pool.view()[0]!.restUntil, null)
})

test('a late successful probe cannot undo a hard refusal or a newer recovery', async () => {
  const { pool, advance } = setup([a])
  const { signal } = new AbortController()
  pool.recordFailure(a, 'temporary', gatewayDns)
  advance(60_000)
  const completion = Promise.withResolvers<void>()
  const checking = pool.recover(() => completion.promise, signal)
  pool.clearBlocks()
  pool.recordFailure(a, 'temporary', gatewayDns)
  completion.resolve()
  await checking
  assert.equal(pool.view()[0]!.status, 'recovering')

  advance(60_000)
  await pool.recover(async () => { throw { status: 401, message: 'Invalid API key' } }, signal)
  assert.equal(pool.view()[0]!.status, 'blocked')
  advance(15 * 60_000)
  let called = false
  await pool.recover(async () => { called = true }, signal)
  assert.equal(called, false)
  assert.deepEqual(pool.available(), [])
})

test('the recovery timer sends a history-free dsh request and requires a complete text response', async t => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 0 })
  const pool = new ModelPool(1000, () => {})
  pool.entries = [{ route: a, found: true }]
  pool.recordFailure(a, 'temporary', gatewayDns)
  let dispose: (() => Promise<void>) | undefined
  let calls = 0
  const ctx = {
    effect(start: () => () => Promise<void>) { dispose = start() },
    logger: { warn() { assert.fail('unexpected recovery timer error') } },
    llm: { async *stream(input: { provider: string; model: string; messages: unknown[]; maxTokens: number }) {
      assert.equal(input.provider, a.provider)
      assert.equal(input.model, a.model)
      assert.equal(input.messages.length, 1)
      assert.equal(input.maxTokens, 128)
      calls++
      yield { type: 'text-delta', text: 'OK' }
      if (calls === 2) yield { type: 'finish', reason: { kind: 'stop' } }
    } },
  } as unknown as Context
  watchModelRecovery(ctx, pool, 'high')
  t.after(async () => { await dispose?.() })
  const flush = () => new Promise<void>(resolve => setImmediate(resolve))
  for (let elapsed = 0; elapsed < 45_000; elapsed += 15_000) {
    t.mock.timers.tick(15_000)
    await flush()
  }
  assert.equal(calls, 0)
  t.mock.timers.tick(15_000)
  await flush()
  assert.equal(calls, 1)
  assert.equal(pool.view()[0]!.status, 'recovering')
  t.mock.timers.tick(120_000)
  await flush()
  assert.equal(calls, 2)
  assert.deepEqual(pool.available(), [a])
})

test('blocks clear when changed pool contents are applied or a replacement succeeds', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-pool-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'models.json')
  const { pool, note } = setup([])
  const file = new PoolFile(pool, { dir, note, exists: async () => true })
  await file.init([a, b])
  pool.block(a, 'HTTP 401')
  pool.block(b, 'HTTP 403')
  await file.refresh()
  assert.deepEqual(pool.available(), [])
  utimesSync(path, 1, 1)
  await file.refresh()
  assert.deepEqual(pool.available(), [])
  writeFileSync(path, '{ broken')
  await file.refresh()
  assert.deepEqual(pool.available(), [])
  await assert.rejects(file.replace({ models: [] }), /at least one/)
  assert.deepEqual(pool.available(), [])
  writeFileSync(path, JSON.stringify({ models: [b, a] }))
  await file.refresh()
  assert.deepEqual(pool.available(), [b, a])
  await file.replace({ models: [b, a] })
  pool.block(b, 'HTTP 403')
  await file.replace({ models: [b, a] })
  assert.deepEqual(pool.available(), [b, a])
})

test('file edits keep the last good pool on errors and recheck missing routes on the next edit', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-pool-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'models.json')
  const { pool, note, notes } = setup([])
  let registered = false
  const options = { dir, note, exists: async (route: ModelRoute) => route.provider === a.provider || registered }
  const file = new PoolFile(pool, options)
  await file.init([a, b])
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), { models: [a, b] })
  assert.deepEqual(pool.view().map(row => row.status), ['available', 'missing'])
  for (const invalid of ['{ broken', '{"models":[{"provider":42}]}', '{"models":[]}', JSON.stringify({ models: [b] })]) {
    writeFileSync(path, invalid)
    await file.refresh()
    assert.deepEqual(pool.available(), [a])
  }
  const logged = notes.length
  await file.refresh()
  assert.equal(notes.length, logged)
  assert.equal(notes.filter(line => line.startsWith('Ignoring models.json')).length, 4)
  registered = true
  writeFileSync(path, JSON.stringify({ models: [b, a, c] }))
  await file.refresh()
  assert.deepEqual(pool.available(), [b, a, c])
  await assert.rejects(file.replace({ models: [a, a] }), /Duplicate model/)
  await assert.rejects(file.replace({ models: [{ ...a, enabled: false }] }), /at least one/)
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), { models: [b, a, c] })
  await file.replace({ models: [c, b, a] })
  assert.deepEqual(pool.available(), [c, b, a])
  file.remember('a1', b)
  const restarted = new PoolFile(pool, options)
  await restarted.init([a])
  assert.deepEqual(pool.available(), [c, b, a])
  assert.deepEqual(restarted.assigned('a1'), b)
  assert.deepEqual(restarted.plan(['a1'], pool.available()).get('a1'), b)
})

test('an unapplied failover preserves affinity, and an applied failover survives restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-pool-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { pool, note, advance } = setup([])
  const options = { dir, note, exists: async () => true }
  const file = new PoolFile(pool, options)
  await file.init([a, b])
  file.remember('a1', a)
  pool.rest(a)
  assert.deepEqual(file.plan(['a1'], pool.available()).get('a1'), b)
  assert.deepEqual(file.assigned('a1'), a)
  advance(1000)
  assert.deepEqual(file.plan(['a1'], pool.available()).get('a1'), a)

  pool.rest(a)
  file.remember('a1', file.plan(['a1'], pool.available()).get('a1')!)
  const restarted = new PoolFile(new ModelPool(1000, note), options)
  await restarted.init([a, b])
  assert.deepEqual(restarted.plan(['a1'], [a, b]).get('a1'), b)
})

test('helpers select the first available stand-in across providers and share rest with members', async () => {
  const { pool, note, advance } = setup([{ ...a, enabled: false }, b, c])
  const primary = { provider: 'four', model: 'shared' }
  const fallback = createFallback(pool, async () => {}, note)
  const called: ModelRoute[] = []
  const run = async (route: PoolModel) => {
    called.push(route)
    if (route.provider === primary.provider || route.provider === b.provider) throw new Error('429')
    return route
  }
  assert.equal(await fallback.call(primary, run), c)
  assert.deepEqual(called, [primary, b, c])
  assert.deepEqual(pool.available(), [c])
  pool.rest(c)
  await assert.rejects(fallback.call(primary, run), /No model is available/)
  assert.deepEqual(called, [primary, b, c])
  advance(1000)
  assert.deepEqual(pool.available(), [b, c])
})

test('helpers block a refused primary even when the error also mentions quota', async () => {
  const { pool, note, advance } = setup([a, b])
  const fallback = createFallback(pool, async () => {}, note)
  const called: ModelRoute[] = []
  const run = async (route: PoolModel) => {
    called.push(route)
    if (route === a) throw new Error('403 Forbidden: quota exceeded')
    return route
  }
  assert.equal(await fallback.call(a, run), b)
  assert.deepEqual(called, [a, b])
  assert.equal(pool.view()[0]!.status, 'blocked')
  advance(1000)
  assert.equal(await fallback.call(a, run), b)
  assert.deepEqual(called, [a, b, b])
})
