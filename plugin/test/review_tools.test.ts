/*
 * 验证审查会话的命令权限、模型及工作进程生命周期。
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent, CreateAgentOptions, ResumeAgentOptions } from '@deepseek-ai/dsh-agent'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { createReviewHost, equipOrganizerTools, equipReviewTools, reviewFailure } from '../src/dsh/review_host.ts'
import { PRIVATE_TOOLS } from '../src/dsh/team_host.ts'
import { writeJSON, readJSON, writeFile } from '../src/review/files.ts'
import { DEFAULT_REVIEW_OPTIONS, type ReviewSession } from '../src/review/types.ts'

function agentPresets(expected: string) {
  return {
    async resolve(id: string) { return { id } },
    async mount(_ctx: Context, id: string) { assert.equal(id, expected) },
  }
}

function agentEvents() {
  type Listener = (event: { agent: Agent }) => void | Promise<void>
  const listeners = new Map<string, Listener>()
  return {
    on(event: string, listener: Listener) { listeners.set(event, listener) },
    async emit(event: 'agent/created' | 'agent/disposed', agent: unknown) {
      await listeners.get(event)?.({ agent: agent as Agent })
    },
  }
}

test('the dsh model lookup treats a provider exception as unavailable and prioritizes structured errors', async () => {
  const ctx = { on() {}, effect() {}, llm: { async resolveModelInfo(provider: string) {
    if (provider === 'missing') throw new Error('not registered')
    return { name: 'Model' }
  } } } as unknown as Context
  const options = DEFAULT_REVIEW_OPTIONS
  const host = createReviewHost(ctx, options, [{ provider: 'missing', model: 'model' }], 100, 'E:/fake-team', 'E:/fake-world')
  assert.equal(await host.hasModel(options.reviewPlayer), true)
  assert.equal(await host.hasModel({ provider: 'missing', model: 'model' }), false)
  assert.equal(reviewFailure({ status: 429, message: 'forbidden' }).kind, 'quota')
  assert.equal(reviewFailure({ status: 403, message: 'rate limit' }).kind, 'blocked')
  assert.equal(reviewFailure({ status: 403, message: 'The domain DNS records point to a prohibited IP address' }).kind, 'temporary')
})

test('pending review receipts require an observation for fixed or still present', async t => {
  const root = mkdtempSync(join(tmpdir(), 'gamebot-pending-receipt-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = join(root, 'players/p01')
  mkdirSync(dir, { recursive: true })
  const tools = new Map<string, ToolDefinition>()
  const agent = { ctx: { tools: { restrict: () => () => {}, guard: () => () => {},
    register(tool: ToolDefinition) { tools.set(tool.name, tool); return () => {} } } } } as unknown as Agent
  const stop = equipReviewTools({} as Context, agent, { role: 'player', name: 'p01', roundDir: root, dir,
    model: DEFAULT_REVIEW_OPTIONS.reviewPlayer, pending: [{ id: 'H1', pendingId: 'b1:H1' }] }, t.signal)
  t.after(stop)
  const exec = { agent, signal: t.signal } as ToolRunContext
  const finish = tools.get('player_finish')!
  assert.match(String(await finish.execute({ text: '结果', pending: ['b1:H1 已修'] }, exec)), /附观察/)
  assert.match(String(await finish.execute({ text: '结果', pending: ['b1:H1 已修 已看到收场选项'] }, exec)), /已提交/)
  assert.deepEqual(readJSON(join(dir, 'pending-evidence.json')), { 'b1:H1': '已看到收场选项' })
})


function sessionFixture(t: import('node:test').TestContext, role: ReviewSession['role'], failInstall = false) {
  const team = mkdtempSync(join(tmpdir(), 'gamebot-review-session-'))
  t.after(() => rmSync(team, { recursive: true }))
  const roundDir = join(team, 'review', failInstall ? 'manual' : 'r1')
  const spec: ReviewSession = { role, roundDir, dir: join(roundDir, role === 'player' ? 'players/p01' : 'fix'),
    name: role === 'player' ? 'p01' : 'sol', model: DEFAULT_REVIEW_OPTIONS.reviewPlayer }
  const controls: {
    beforeResume?(): void
    afterPublish?(): Promise<void>
    beforeDispose?(): Promise<void>
    attach?(): Promise<void>
    whenIdle?(): Promise<void>
    cleanup?(): void
    flush?(): boolean
  } = {}
  const mockAgent = (id: string) => ({
    id, status: 'idle', inbox: { nextStep: [], nextTurn: [] },
    session: { header: { cwd: team }, append(type: string) {
      if (failInstall && type === 'approval/policy') throw new Error('session closed')
    } },
    ctx: { on() {}, tools: { restrict() { return () => {} }, guard() { return () => controls.cleanup?.() }, register() { return () => {} } } },
    model: { select() {} }, steer: t.mock.fn(), cancel: t.mock.fn(),
    async whenIdle() { await controls.whenIdle?.() },
  })
  const events = agentEvents()
  const online = new Map<string, ReturnType<typeof mockAgent>>()
  const disposed: ReturnType<typeof mockAgent>[] = []
  const actions: string[] = []
  const warnings: unknown[][] = []
  const publish = async (agent: ReturnType<typeof mockAgent>) => {
    online.set(agent.id, agent)
    await events.emit('agent/created', agent)
    actions.push('published')
  }
  const open = async (id: string, setup: CreateAgentOptions['setup']) => {
    const agent = mockAgent(id)
    await setup!(agent.ctx as unknown as Context, agent as unknown as Agent)
    await publish(agent)
    await controls.afterPublish?.()
    return { agent, async dispose() {
      actions.push('disposing')
      await controls.beforeDispose?.()
      disposed.push(agent)
      online.delete(id)
      await events.emit('agent/disposed', agent)
      actions.push('disposed')
    } }
  }
  const resume = t.mock.fn(async (input: ResumeAgentOptions) => {
    controls.beforeResume?.()
    return open(input.resumeSessionId, input.setup)
  })
  const ctx = {
    on: events.on, effect() {},
    logger: { info() {}, warn(...args: unknown[]) { warnings.push(args) } },
    llm: { async resolveModelInfo() { return {} } },
    sessions: { async flush() { actions.push('flush'); return controls.flush?.() ?? true } },
    sessionController: { cancel({ sessionId }: { sessionId: string }) { online.get(sessionId)?.cancel() } },
    get(name: string) {
      if (name === 'agentPresets') return agentPresets('gamebot-member')
      if (name === 'permissionPresets') return { set() {} }
      if (name === 'sessionQuery') return { async readSession() { return { inheritedEventCount: 0, events: [] } } }
    },
    agents: { get: (id: string) => online.get(id), create: (input: CreateAgentOptions) => open(input.sessionId, input.setup), resume },
    workspaceRegistry: {
      async create() { return { path: team, async attachSession() { actions.push('attach'); await controls.attach?.() } } },
      async archiveSession(id: string, options: unknown) {
        assert.equal(online.has(id), true)
        assert.deepEqual(options, { stopActivity: true })
        actions.push('archive')
      },
    },
  } as unknown as Context
  const host = createReviewHost(ctx, { ...DEFAULT_REVIEW_OPTIONS, reviewStopSeconds: 0.02 }, [], 100, team, team)
  const register = (id: string) => writeJSON(join(team, 'reader-sessions', id + '.json'), spec.dir)
  return { host, spec, register, mockAgent, online, disposed, actions, warnings, resume, controls, publish }
}

test('player stop disposes the handle and drops ownership', async t => {
  const { host, spec, online, disposed } = sessionFixture(t, 'player')
  const id = await host.create(spec, t.signal)
  const agent = online.get(id)
  assert.ok(agent)
  await host.stop(id)
  assert.deepEqual(disposed, [agent])
  await host.stop(id)
  assert.deepEqual(disposed, [agent])
})



test('restore reuses a web-owned online agent and stop leaves it registered', async t => {
  const { host, spec, mockAgent, online, disposed, resume, publish, register } = sessionFixture(t, 'organizer')
  const agent = mockAgent('session-web-fixer')
  await publish(agent)
  assert.equal(await host.restore(agent.id, spec, t.signal), false)
  register(agent.id)
  assert.equal(await host.restore(agent.id, { ...spec, dir: spec.dir + '-other' }, t.signal), false)
  assert.equal(await host.restore(agent.id, spec, t.signal), true)
  await host.stop(agent.id)
  assert.ok(agent.cancel.mock.callCount() > 0)
  assert.equal(resume.mock.callCount(), 0)
  assert.deepEqual(disposed, [])
  assert.equal(online.get(agent.id), agent)
})

test('failed player install disposes the owned handle after archiving', async t => {
  const { host, spec, online, disposed, actions } = sessionFixture(t, 'player', true)
  await assert.rejects(host.create(spec, t.signal), /session closed/)
  assert.equal(disposed.length, 1)
  assert.deepEqual(actions, ['published', 'attach', 'archive', 'flush', 'disposing', 'disposed'])
  assert.equal(online.size, 0)
})

test('overlapping restores wait for cancelled restore cleanup before reusing the session id', async t => {
  const { host, spec, controls, online, disposed, resume, register } = sessionFixture(t, 'organizer')
  const id = 'session-overlap'
  register(id)
  const firstSignal = new AbortController()
  const published = Promise.withResolvers<void>()
  const returnHandle = Promise.withResolvers<void>()
  controls.afterPublish = () => {
    published.resolve()
    return returnHandle.promise
  }
  const first = assert.rejects(host.restore(id, spec, firstSignal.signal), { name: 'AbortError' })
  await published.promise
  const firstAgent = online.get(id)
  firstSignal.abort()
  const second = host.restore(id, spec, t.signal)
  await new Promise<void>(resolve => setImmediate(resolve))
  returnHandle.resolve()
  await first
  assert.equal(await second, true)
  assert.equal(resume.mock.callCount(), 2)
  assert.deepEqual(disposed, [firstAgent])
  const secondAgent = online.get(id)
  assert.ok(secondAgent)
  assert.notEqual(secondAgent, firstAgent)
  await host.send(id, 'continue', t.signal)
  assert.equal(secondAgent.steer.mock.callCount(), 1)
  await host.stop(id)
})

test('whenIdle timeout rejects stop while background disposal blocks the next restore', async t => {
  const { host, spec, controls, online, actions, resume, register } = sessionFixture(t, 'organizer')
  const id = await host.create(spec, t.signal)
  const original = online.get(id)
  const finishDisposal = Promise.withResolvers<void>()
  const keepAlive = setTimeout(() => {}, 1000)
  t.after(() => { finishDisposal.resolve(); clearTimeout(keepAlive) })
  controls.whenIdle = () => new Promise<void>(() => {})
  controls.beforeDispose = () => finishDisposal.promise
  await assert.rejects(host.stop(id), { name: 'TimeoutError' })
  assert.deepEqual(actions, ['published', 'attach', 'disposing'])
  const restored = host.restore(id, spec, t.signal)
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(resume.mock.callCount(), 0)
  assert.equal(online.get(id), original)
  finishDisposal.resolve()
  assert.equal(await restored, true)
  assert.equal(resume.mock.callCount(), 1)
  assert.deepEqual(actions, ['published', 'attach', 'disposing', 'disposed', 'published'])
  controls.whenIdle = undefined
  await host.stop(id)
})

test('stop retains the owned agent and warns when flush returns false or throws', async t => {
  const { host, spec, controls, online, actions, warnings } = sessionFixture(t, 'organizer')
  const id = await host.create(spec, t.signal)
  const agent = online.get(id)
  controls.flush = () => false
  assert.equal(await host.stop(id), undefined)
  assert.deepEqual(actions, ['published', 'attach', 'flush'])
  assert.deepEqual(warnings[0]?.slice(1), [id, '会话未确认落盘'])
  assert.equal(online.get(id), agent)
  controls.flush = () => { throw new Error('disk error') }
  assert.equal(await host.stop(id), undefined)
  assert.deepEqual(warnings[1]?.slice(1), [id, 'disk error'])
  assert.equal(online.get(id), agent)
  controls.flush = () => true
  await host.stop(id)
  assert.deepEqual(actions, ['published', 'attach', 'flush', 'flush', 'flush', 'disposing', 'disposed'])
})

test('resume writer conflict waits for the web agent and stop leaves it registered', async t => {
  const { host, spec, controls, mockAgent, publish, online, actions, resume, register } = sessionFixture(t, 'organizer')
  const id = 'session-writer-held'
  register(id)
  controls.beforeResume = () => {
    throw Object.assign(new Error('writer held'), { name: 'SessionAlreadyOwnedError' })
  }
  const restoring = host.restore(id, spec, t.signal)
  const outcome = restoring.then(value => value, error => error)
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(resume.mock.callCount(), 1)
  const agent = mockAgent(id)
  await publish(agent)
  assert.equal(await outcome, true)
  await host.stop(id)
  assert.deepEqual(actions, ['published'])
  assert.equal(online.get(id), agent)
})

test('resume exposes other errors with the session id and original cause', async t => {
  const { host, spec, controls, register } = sessionFixture(t, 'organizer')
  const id = 'session-missing'
  register(id)
  const cause = new Error('session file not found')
  controls.beforeResume = () => { throw cause }
  await assert.rejects(host.restore(id, spec, t.signal), (error: Error) => {
    assert.equal(error.message, `无法恢复审查会话 ${id}：session file not found`)
    assert.equal(error.cause, cause)
    return true
  })
})

for (const failure of ['cancellation', 'attachment error']) {
  test(`create archives before disposal after ${failure} during attachment`, async t => {
    const { host, spec, controls, online, actions } = sessionFixture(t, 'player')
    const abort = new AbortController()
    const cause = new Error('attach failed')
    controls.attach = async () => {
      const [id] = online.keys()
      assert.ok(id)
      assert.equal(host.turn(id).status, 'failed')
      if (failure === 'attachment error') throw cause
      abort.abort()
    }
    await assert.rejects(host.create(spec, abort.signal), failure === 'attachment error' ? cause : { name: 'AbortError' })
    assert.deepEqual(actions, ['published', 'attach', 'archive', 'flush', 'disposing', 'disposed'])
    assert.equal(online.size, 0)
  })
}
