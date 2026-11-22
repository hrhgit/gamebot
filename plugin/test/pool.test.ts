import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { BLOCKED, createFallback } from '../src/team/fallback.ts'
import { ModelPool, assignModels } from '../src/team/pool.ts'
import type { ModelRoute, PoolModel } from '../src/team/pool.ts'
import { PoolFile } from '../src/team/pool_file.ts'

const a = { provider: 'one', model: 'shared' }
const b = { provider: 'two', model: 'shared' }
const c = { provider: 'three', model: 'another', effort: 'high' }
const ids = ['a1', 'a2', 'a3']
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

test('every new member takes the first available route in pool order', () => {
  const first = assignModels(['a1'], new Map(), [a, b])
  assert.equal(first.get('a1'), a)
  assert.deepEqual(routes(assignModels(ids, first, [a, b])), [a, a, a])
  assert.deepEqual(routes(assignModels(ids, new Map(), [b, a])), [b, b, b])
})

test('deleting or disabling the first model moves its members to the next one', () => {
  const { pool } = setup()
  const first = assignModels(ids, new Map(), pool.available())
  assert.deepEqual(routes(first), [a, a, a])
  for (const remaining of [[b, c], [{ ...a, enabled: false }, b, c]]) {
    pool.entries = remaining.map(route => ({ route, found: true }))
    assert.deepEqual(routes(assignModels(ids, first, pool.available())), [b, b, b])
  }
})

test('a route added ahead of the one in use takes every member', () => {
  const onB = assignModels(ids, new Map(), [b])
  assert.deepEqual(routes(assignModels(ids, onB, [a, b, c])), [a, a, a])
  const five = [...ids, 'a4', 'a5']
  assert.deepEqual(routes(assignModels(five, onB, [a, b, c]), five), [a, a, a, a, a])
})

test('members go back to the rested route once it is available again, and no route changes while all rest', () => {
  const { pool, notes, advance } = setup()
  const first = assignModels(ids, new Map(), pool.available())
  pool.rest(a)
  assert.equal(pool.view()[0]!.status, 'resting')
  assert.equal(pool.view()[0]!.restUntil, '1970-01-01T00:00:01.000Z')
  const moved = assignModels(ids, first, pool.available())
  assert.deepEqual(routes(moved), [b, b, b])
  pool.rest(b)
  assert.deepEqual(routes(assignModels(ids, moved, pool.available())), [c, c, c])
  advance(1000)
  assert.equal(pool.view()[0]!.status, 'available')
  const back = assignModels(ids, moved, pool.available())
  assert.deepEqual(routes(back), [a, a, a])
  assert.equal(assignModels([...ids, 'a4'], back, pool.available()).get('a4'), a)
  for (const route of [a, b, c]) pool.rest(route)
  assert.deepEqual(assignModels(ids, back, pool.available()), back)
  assert.deepEqual(assignModels(ids, back, pool.available()), back)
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
  assert.deepEqual(restarted.plan(['a1'], pool.available()).get('a1'), c)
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
