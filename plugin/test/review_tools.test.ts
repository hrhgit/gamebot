import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { createReviewHost, equipReviewTools, reviewFailure } from '../src/dsh/review_host.ts'
import { PRIVATE_TOOLS } from '../src/dsh/team_host.ts'
import { BENCH_DIR, writeJSON } from '../src/review/files.ts'
import { DEFAULT_REVIEW_OPTIONS, type ReviewSession } from '../src/review/types.ts'

test('player tools hide saved state, enforce the assigned start, and reject commands over budget', async t => {
  const temp = realpathSync(tmpdir())
  const root = mkdtempSync(join(temp, 'gamebot-review-tools-'))
  t.after(() => {
    assert.equal(realpathSync(root), root)
    assert.equal(dirname(root), temp)
    assert.match(basename(root), /^gamebot-review-tools-/)
    rmSync(root, { recursive: true })
  })
  const tools = new Map<string, ToolDefinition>()
  const agent = { ctx: { tools: {
    restrict() { return () => {} },
    guard() { return () => {} },
    register(tool: ToolDefinition) { tools.set(tool.name, tool); return () => {} },
  } } } as unknown as Agent
  const dir = join(root, 'players/p01')
  const snapshot = join(root, 'reports/stages/one.json')
  const spec: ReviewSession = {
    role: 'player', roundDir: root, dir, name: 'p01', playMode: 'inspect',
    model: DEFAULT_REVIEW_OPTIONS.reviewPlayer, startFile: snapshot, budget: 3,
  }
  equipReviewTools({} as Context, agent, spec, t.signal)
  const exec = { signal: t.signal } as ToolRunContext
  const read = tools.get('review_read')!
  const node = tools.get('review_node')!
  const call = (args: string[]) => node.execute({ script: join(BENCH_DIR, 'bench.mjs'), args }, exec)
  await assert.rejects(read.execute({ path: join(dir, 'session.json') }, exec), /只可读取/)
  assert.match(String(await read.execute({ path: join(BENCH_DIR, 'README.md') }, exec)), /审查台/)
  await assert.rejects(call(['start', '--world', join(root, 'play'), '--from', join(root, 'reports/stages/two.json')]), /指定的起点/)
  spec.assigned = true
  await assert.rejects(call(['start', '--world', join(root, 'play'), '--from', snapshot]), /已有试玩局面/)
  writeJSON(join(dir, 'session.json'), { interactions: 3 })
  for (const verb of ['do', 'go', 'find', 'expand']) assert.equal(await call([verb]), '这一趟的互动已经满了，写总结结束')
})

test('the dsh model lookup treats a provider exception as unavailable and prioritizes structured errors', async () => {
  const ctx = { on() {}, effect() {}, llm: { async resolveModelInfo(provider: string) {
    if (provider === 'missing') throw new Error('not registered')
    return { name: 'Model' }
  } } } as unknown as Context
  const options = DEFAULT_REVIEW_OPTIONS
  const host = createReviewHost(ctx, options, [{ provider: 'missing', model: 'model' }], 100, 'E:/fake-team')
  assert.equal(await host.hasModel(options.reviewPlayer), true)
  assert.equal(await host.hasModel({ provider: 'missing', model: 'model' }), false)
  assert.equal(reviewFailure({ status: 429, message: 'forbidden' }).kind, 'quota')
  assert.equal(reviewFailure({ status: 403, message: 'rate limit' }).kind, 'blocked')
})

test('the fixer uses ordinary workspace-write tools with the same hidden tools as the team', async t => {
  const team = join(tmpdir(), 'review-role-fixture')
  const roundDir = join(team, 'review/r1')
  const restrictions: unknown[] = []
  const registrations: string[] = []
  const events: string[] = []
  const presets: string[] = []
  let requestedId = ''
  const agent = { get id() { return requestedId }, session: { header: { cwd: roundDir }, append(type: string) { events.push(type) } },
    ctx: { on() {}, tools: {
      restrict(mask: unknown) { restrictions.push(mask); return () => {} },
      register(tool: ToolDefinition) { registrations.push(tool.name); return () => {} },
    } }, cancel() {}, async whenIdle() {},
  }
  const ctx = {
    on() {}, effect() {}, get(name: string) {
      return name === 'permissionPresets' ? { set(_session: unknown, preset: string) { presets.push(preset) } } : undefined
    },
    workspaceRegistry: { async create(dir: string) { assert.equal(dir, roundDir); return { id: 'review' } } },
    sessionController: {
      async create(input: { sessionId: string; workspaceId: string }) {
        assert.equal(input.workspaceId, 'review')
        requestedId = input.sessionId
        return { sessionId: requestedId }
      },
      async resolveAgent() { return { agent } },
    },
  } as unknown as Context
  const host = createReviewHost(ctx, DEFAULT_REVIEW_OPTIONS, [], 100, team, ['custom_hidden'])
  const id = await host.create({
    role: 'fixer', name: 'sol', roundDir, dir: join(roundDir, 'fix'), model: DEFAULT_REVIEW_OPTIONS.reviewFixer,
  }, t.signal)
  assert.deepEqual(presets, ['workspace-write'])
  assert.deepEqual(restrictions, ['custom_hidden', ...PRIVATE_TOOLS].map(name => ({ deny: [name] })))
  assert.deepEqual(registrations, [])
  assert.ok(!events.includes('sandbox/mode'))
  await host.stop(id)
})
