/*
 * 验证审查会话的命令权限、模型及工作进程生命周期。
 */
import { benchProgramAllowed } from '../src/dsh/bench_program.ts'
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
import { createReviewHost, equipReviewTools, reviewFailure, validatePlayerCommand } from '../src/dsh/review_host.ts'
import { PRIVATE_TOOLS } from '../src/dsh/team_host.ts'
import { BENCH_DIR } from '../src/review/files.ts'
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

test('player tools hide saved state and enforce the assigned start', async t => {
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
    model: DEFAULT_REVIEW_OPTIONS.reviewPlayer, startFile: snapshot,
  }
  const stop = equipReviewTools({} as Context, agent, spec, t.signal)
  t.after(stop)
  const exec = { agent, signal: t.signal } as ToolRunContext
  const read = tools.get('review_read')!
  const node = tools.get('review_node')!
  const call = (args: string[]) => node.execute({ script: join(BENCH_DIR, 'bench.mjs'), args }, exec)
  await assert.rejects(read.execute({ path: join(dir, 'session.json') }, exec), /只可读取/)
  assert.match(String(await read.execute({ path: join(BENCH_DIR, 'README.md') }, exec)), /审查台/)
  await assert.rejects(call(['start', '--world', join(root, 'play'), '--from', join(root, 'reports/stages/two.json')]), /指定的起点/)
  spec.assigned = true
  await assert.rejects(call(['start', '--world', join(root, 'play'), '--from', snapshot]), /已有试玩局面/)
  for (const verb of ['do', 'replay', 'expand']) assert.doesNotThrow(() => validatePlayerCommand(spec, [verb]))
  await stop()
  assert.equal(await read.execute({ path: join(BENCH_DIR, 'README.md') }, exec), '这个工具在这里不可用。')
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

test('the review player keeps the node flags and tool text, and host stop waits for worker exit', async t => {
  const temp = realpathSync(tmpdir())
  const team = mkdtempSync(join(temp, 'gamebot-review-worker-test-'))
  const roundDir = join(team, 'review/r1')
  const players = join(roundDir, 'players')
  const dir = join(players, 'p01')
  mkdirSync(dir, { recursive: true })
  const stdin = new PassThrough()
  const stdout = new PassThrough()
  const eof = Promise.withResolvers<void>()
  const exit = Promise.withResolvers<{ exitCode: number }>()
  const requests = createInterface({ input: stdin })
  requests.on('close', () => eof.resolve())
  const action = Promise.withResolvers<unknown>()
  const drop = Promise.withResolvers<unknown>()
  requests.on('line', line => {
    const frame = JSON.parse(line)
    if (frame.type === 'drop') drop.resolve(frame)
    else action.resolve(frame)
  })
  const tools = new Map<string, ToolDefinition>()
  let id: string
  const events = agentEvents()
  const agent = {
    get id() { return id }, session: { header: { cwd: roundDir }, append() {} },
    ctx: { on() {}, tools: {
      restrict() { return () => {} },
      guard() { return () => {} },
      register(tool: ToolDefinition) { tools.set(tool.name, tool); return () => tools.delete(tool.name) },
    } }, cancel() {}, async whenIdle() {},
  }
  const ctx = {
    on: events.on, effect() {},
    sessions: { async flush() { return true } },
    agents: {
      get() { return undefined },
      async create(input: CreateAgentOptions) {
        assert.deepEqual(input.meta, { cwd: roundDir, agentPreset: 'gamebot-player' })
        assert.equal(input.signal, undefined)
        assert.equal(Object.hasOwn(input, 'agentOptions'), false)
        id = input.sessionId
        await input.setup!(agent.ctx as unknown as Context, agent as unknown as Agent)
        await events.emit('agent/created', agent)
        return { agent, dispose: () => events.emit('agent/disposed', agent) }
      },
    },
    get(name: string) {
      if (name === 'agentPresets') return agentPresets('gamebot-player')
      if (name === 'sandbox') return { async confine(argv: string[], policy: unknown) {
        assert.deepEqual(policy, { mode: 'workspace-write', workspaceRoot: players })
        assert.deepEqual(argv.slice(0, 6), [process.execPath, '--permission', `--allow-fs-read=${roundDir}`,
          `--allow-fs-read=${BENCH_DIR}`, `--allow-fs-write=${players}`, '--import'])
        const script = Buffer.from(argv[6]!.split(',')[1]!, 'base64').toString()
        assert.equal(script, `for (const k of ['TMP','TEMP','TMPDIR']) process.env[k] = ${JSON.stringify(players)}`)
        assert.deepEqual(argv.slice(7), [join(BENCH_DIR, 'serve.mjs'), '65536'])
        return { argv: ['sandbox', ...argv] }
      } }
      if (name === 'subprocess') return { spawn() {
        return { stdin, stdout, collected: {}, done: exit.promise, terminate() { exit.resolve({ exitCode: 0 }) },
          async waitForExit() { await exit.promise; return true } }
      } }
    },
    workspaceRegistry: { async create() { return { path: roundDir, async attachSession(session: string) { assert.equal(session, id) } } } },
  } as unknown as Context
  const host = createReviewHost(ctx, DEFAULT_REVIEW_OPTIONS, [], 100, team)
  const session = await host.create({ role: 'player', roundDir, dir, name: 'p01', playMode: 'experience',
    model: DEFAULT_REVIEW_OPTIONS.reviewPlayer }, t.signal)
  t.after(async () => {
    exit.resolve({ exitCode: 0 })
    await host.stop(session)
    const actual = realpathSync(team)
    assert.equal(dirname(actual), temp)
    assert.match(basename(actual), /^gamebot-review-worker-test-/)
    rmSync(actual, { recursive: true })
  })
  const node = tools.get('review_node')!
  const toolArgs = { script: join(BENCH_DIR, 'bench.mjs'), args: ['scene'] }
  const exec = { agent: agent as unknown as Agent, signal: t.signal } as ToolRunContext
  const request = node.execute(toolArgs, exec)
  await assert.rejects(node.execute(toolArgs, exec), /请等当前命令结束/)
  assert.deepEqual(await action.promise, { id: 1, cwd: dir, args: ['scene'] })
  stdout.write(JSON.stringify({ id: 1, code: 0, stdout: '  场景\n', stderr: '提示\n' }) + '\n')
  assert.equal(await request, '退出码 0\n场景\n提示')
  let stopped = false
  const stopping = host.stop(session).then(() => { stopped = true })
  assert.deepEqual(await drop.promise, { id: 2, cwd: dir, type: 'drop' })
  assert.equal(stdin.writableEnded, false)
  stdout.write(JSON.stringify({ id: 2, code: 0, stdout: '', stderr: '' }) + '\n')
  await eof.promise
  assert.equal(stopped, false)
  exit.resolve({ exitCode: 0 })
  await stopping
})

test('a player session that fails to install gives back its lease, so the round worker still closes', async t => {
  const temp = realpathSync(tmpdir())
  const team = mkdtempSync(join(temp, 'gamebot-review-lease-test-'))
  t.after(() => {
    const actual = realpathSync(team)
    assert.equal(dirname(actual), temp)
    assert.match(basename(actual), /^gamebot-review-lease-test-/)
    rmSync(actual, { recursive: true })
  })
  // Exercise install after the factory returns, outside the round path recognized by agent/created.
  const roundDir = join(team, 'review/manual')
  for (const name of ['p01', 'p02']) mkdirSync(join(roundDir, 'players', name), { recursive: true })
  const stdin = new PassThrough()
  const stdout = new PassThrough()
  const exit = Promise.withResolvers<{ exitCode: number }>()
  const requests = createInterface({ input: stdin })
  requests.on('line', line => stdout.write(JSON.stringify({ id: JSON.parse(line).id, code: 0, stdout: '', stderr: '' }) + '\n'))
  requests.on('close', () => exit.resolve({ exitCode: 0 }))
  const tools = new Map<string, ToolDefinition>()
  const player = (broken: boolean) => ({
    id: '', session: { header: { cwd: roundDir }, append(type: string) {
      if (broken && type === 'approval/policy') throw new Error('session closed')
    } },
    ctx: { on() {}, tools: {
      restrict() { return () => {} },
      guard() { return () => {} },
      register(tool: ToolDefinition) { tools.set(tool.name, tool); return () => tools.delete(tool.name) },
    } }, cancel() {}, async whenIdle() {},
  })
  const agents = [player(true), player(false)]
  let opened = 0
  const events = agentEvents()
  const actions: string[] = []
  const ctx = {
    on: events.on, effect() {}, logger: { info() {}, warn() {} },
    sessions: { async flush() { return true } },
    agents: {
      get() { return undefined },
      async create(input: CreateAgentOptions) {
        const agent = agents[opened++]!
        agent.id = input.sessionId
        await input.setup!(agent.ctx as unknown as Context, agent as unknown as Agent)
        await events.emit('agent/created', agent)
        return { agent, async dispose() { actions.push(`dispose:${agent.id}`); await events.emit('agent/disposed', agent) } }
      },
    },
    get(name: string) {
      if (name === 'agentPresets') return agentPresets('gamebot-player')
      if (name === 'sandbox') return { async confine(argv: string[]) { return { argv: ['sandbox', ...argv] } } }
      if (name === 'subprocess') return { spawn() {
        return { stdin, stdout, collected: {}, done: exit.promise, terminate() { exit.resolve({ exitCode: 0 }) },
          async waitForExit() { await exit.promise; return true } }
      } }
    },
    workspaceRegistry: {
      async create() { return { path: roundDir, async attachSession() {} } },
      async archiveSession(id: string, options: unknown) {
        assert.deepEqual(options, { stopActivity: true })
        actions.push(`archive:${id}`)
      },
    },
  } as unknown as Context
  const host = createReviewHost(ctx, DEFAULT_REVIEW_OPTIONS, [], 100, team)
  const spec = (name: string): ReviewSession => ({ role: 'player', roundDir, dir: join(roundDir, 'players', name), name,
    playMode: 'experience', model: DEFAULT_REVIEW_OPTIONS.reviewPlayer })
  await assert.rejects(host.create(spec('p01'), t.signal), /session closed/)
  assert.deepEqual(actions, [`archive:${agents[0]!.id}`, `dispose:${agents[0]!.id}`])
  assert.equal(tools.size, 0)
  const session = await host.create(spec('p02'), t.signal)
  const exec = { agent: agents[1] as unknown as Agent, signal: t.signal } as ToolRunContext
  assert.equal(await tools.get('review_node')!.execute({ script: join(BENCH_DIR, 'bench.mjs'), args: ['scene'] }, exec), '退出码 0\n')
  await host.stop(session)
  assert.equal(stdin.writableEnded, true)
})

test('the fixer uses ordinary workspace-write tools with the same hidden tools as the team', async t => {
  const team = mkdtempSync(join(tmpdir(), 'gamebot-review-role-'))
  t.after(() => rmSync(team, { recursive: true }))
  const roundDir = join(team, 'review/r1')
  const restrictions: unknown[] = []
  const registrations: string[] = []
  const events: string[] = []
  const presets: string[] = []
  const lifecycle = agentEvents()
  let requestedId = ''
  const agent = { get id() { return requestedId }, session: { header: { cwd: roundDir }, append(type: string) { events.push(type) } },
    ctx: { on() {}, tools: {
      restrict(mask: unknown) { restrictions.push(mask); return () => {} },
      register(tool: ToolDefinition) { registrations.push(tool.name); return () => {} },
    } }, cancel() {}, async whenIdle() {},
  }
  const ctx = {
    on: lifecycle.on, effect() {}, sessions: { async flush() { return true } }, get(name: string) {
      if (name === 'agentPresets') return agentPresets('gamebot-fixer')
      return name === 'permissionPresets' ? { set(_session: unknown, preset: string) { presets.push(preset) } } : undefined
    },
    workspaceRegistry: { async create(dir: string) {
      assert.equal(dir, roundDir)
      return { path: roundDir, async attachSession(id: string) { assert.equal(id, requestedId) } }
    } },
    agents: {
      async create(input: CreateAgentOptions) {
        assert.deepEqual(input.meta, { cwd: roundDir, agentPreset: 'gamebot-fixer' })
        requestedId = input.sessionId
        await input.setup!(agent.ctx as unknown as Context, agent as unknown as Agent)
        await lifecycle.emit('agent/created', agent)
        return { agent, dispose: () => lifecycle.emit('agent/disposed', agent) }
      },
    },
  } as unknown as Context
  const host = createReviewHost(ctx, DEFAULT_REVIEW_OPTIONS, [], 100, team, ['custom_hidden'])
  const id = await host.create({
    role: 'fixer', name: 'sol', roundDir, dir: join(roundDir, 'fix'), model: DEFAULT_REVIEW_OPTIONS.reviewFixer,
  }, t.signal)
  assert.deepEqual(presets, ['workspace-write'])
  assert.deepEqual(restrictions, ['custom_hidden', ...PRIVATE_TOOLS].map(name => ({ deny: [name] })))
  assert.deepEqual(registrations, ['review_verify'])
  assert.ok(!events.includes('sandbox/mode'))
  await host.stop(id)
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
    session: { header: { cwd: roundDir }, append(type: string) {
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
      if (name === 'agentPresets') return agentPresets(role === 'player' ? 'gamebot-player' : 'gamebot-fixer')
      if (name === 'permissionPresets') return { set() {} }
      if (name === 'sessionQuery') return { async readSession() { return { inheritedEventCount: 0, events: [] } } }
    },
    agents: { get: (id: string) => online.get(id), create: (input: CreateAgentOptions) => open(input.sessionId, input.setup), resume },
    workspaceRegistry: {
      async create() { return { path: roundDir, async attachSession() { actions.push('attach'); await controls.attach?.() } } },
      async archiveSession(id: string, options: unknown) {
        assert.equal(online.has(id), true)
        assert.deepEqual(options, { stopActivity: true })
        actions.push('archive')
      },
    },
  } as unknown as Context
  const host = createReviewHost(ctx, { ...DEFAULT_REVIEW_OPTIONS, reviewStopSeconds: 0.02 }, [], 100, team)
  return { host, spec, mockAgent, online, disposed, actions, warnings, resume, controls, publish }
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

test('fixer stop followed by restore resumes a fresh owned agent', async t => {
  const { host, spec, online, disposed, resume } = sessionFixture(t, 'fixer')
  const id = await host.create(spec, t.signal)
  const original = online.get(id)
  await host.stop(id)
  assert.deepEqual(disposed, [original])
  assert.equal(await host.restore(id, spec, t.signal), true)
  assert.equal(resume.mock.callCount(), 1)
  assert.equal(resume.mock.calls[0]?.arguments[0].resumeSessionId, id)
  const resumed = online.get(id)
  assert.ok(resumed)
  assert.notEqual(resumed, original)
  await host.stop(id)
  assert.deepEqual(disposed, [original, resumed])
})

test('restore reuses a web-owned online agent and stop leaves it registered', async t => {
  const { host, spec, mockAgent, online, disposed, resume, publish } = sessionFixture(t, 'fixer')
  const agent = mockAgent('session-web-fixer')
  await publish(agent)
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
  assert.deepEqual(actions, ['published', 'attach', 'archive', 'disposing', 'disposed'])
  assert.equal(online.size, 0)
})

test('overlapping restores wait for cancelled restore cleanup before reusing the session id', async t => {
  const { host, spec, controls, online, disposed, resume } = sessionFixture(t, 'fixer')
  const id = 'session-overlap'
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
  const { host, spec, controls, online, actions, resume } = sessionFixture(t, 'fixer')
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

test('bench cleanup failure rejects stop and still disposes the owned handle', async t => {
  const { host, spec, controls, online, actions } = sessionFixture(t, 'player')
  const id = await host.create(spec, t.signal)
  const failure = new Error('bench cleanup failed')
  controls.cleanup = () => { throw failure }
  await assert.rejects(host.stop(id), error => error === failure)
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.deepEqual(actions, ['published', 'attach', 'disposing', 'disposed'])
  assert.equal(online.has(id), false)
})

test('stop retains the owned agent and warns when flush returns false or throws', async t => {
  const { host, spec, controls, online, actions, warnings } = sessionFixture(t, 'fixer')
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
  const { host, spec, controls, mockAgent, publish, online, actions, resume } = sessionFixture(t, 'fixer')
  const id = 'session-writer-held'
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
  const { host, spec, controls } = sessionFixture(t, 'fixer')
  const id = 'session-missing'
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
      assert.equal(host.turn(id).status, 'idle')
      if (failure === 'attachment error') throw cause
      abort.abort()
    }
    await assert.rejects(host.create(spec, abort.signal), failure === 'attachment error' ? cause : { name: 'AbortError' })
    assert.deepEqual(actions, ['published', 'attach', 'archive', 'flush', 'disposing', 'disposed'])
    assert.equal(online.size, 0)
  })
}

test('review host reconciles gate retries with accepted inbox events even after the message has been consumed', async t => {
  const team = join(tmpdir(), 'gamebot-review-inbox-test')
  const roundDir = join(team, 'review/r1')
  const spec: ReviewSession = { role: 'fixer', name: 'sol', roundDir, dir: join(roundDir, 'fix'), model: DEFAULT_REVIEW_OPTIONS.reviewFixer }
  type Item = { content: { type: 'text'; text: string }[] }
  const events: { type: string; data: { target: string; start: number; inserted: Item[]; removedCount?: number } }[] = []
  let sent = 0
  let flushes = 0
  const agent = { id: 'session-test', status: 'idle', session: { header: { cwd: roundDir }, append() {} },
    inbox: { nextStep: [], nextTurn: [] },
    model: { select() {} }, ctx: { on() {}, tools: { restrict() { return () => {} }, register() { return () => {} } } },
    cancel() {}, async whenIdle() {}, steer(message: Item) {
      sent++
      events.push({ type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, inserted: [message] } })
    } }
  const query = { async readSession() { return { events, inheritedEventCount: 0 } } }
  const ctx = { on() {}, effect() {}, get: (name: string) => name === 'permissionPresets' ? { set() {} } : name === 'sessionQuery' ? query : undefined,
    // Real Cordis throws on a property read of a service the plugin did not declare in `inject`.
    get sessionQuery(): never { throw new Error('cannot get property "sessionQuery" without inject') },
    sessions: { async flush() { flushes++; return true } }, llm: { async resolveModelInfo() { return {} } },
    agents: { get() { return agent } },
  } as unknown as Context
  async function deliver(text: string, recovering: boolean) {
    const host = createReviewHost(ctx, DEFAULT_REVIEW_OPTIONS, [], 100, team)
    assert.equal(await host.restore(agent.id, spec, t.signal), true)
    await host.send(agent.id, text, t.signal, recovering)
    await host.stop(agent.id)
  }
  const first = '关口没过：\n改完重新写 sol/done.json：{"round":1,"after":"a"}'
  await deliver(first, false)
  await deliver(first, true)
  assert.equal(sent, 1)
  events.push({ type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, removedCount: 1, inserted: [] } })
  await deliver(first, true)
  assert.equal(sent, 1)
  await deliver(first.replace('"a"', '"b"'), true)
  assert.equal(sent, 2)
  assert.equal(flushes, 4)
})

test('restored fixer distinguishes interrupted, completed and failed dsh turns before any new message', async t => {
  const team = join(tmpdir(), 'gamebot-review-turn-result')
  const roundDir = join(team, 'review/r1')
  const spec: ReviewSession = { role: 'fixer', name: 'sol', roundDir, dir: join(roundDir, 'fix'), model: DEFAULT_REVIEW_OPTIONS.reviewFixer }
  const agent = { id: 'session-reminder', status: 'idle', session: { header: { cwd: roundDir }, append() {} }, model: { select() {} },
    inbox: { nextStep: [] as unknown[], nextTurn: [] as unknown[] },
    ctx: { on() {}, tools: { restrict() { return () => {} }, register() { return () => {} } } }, steer() {}, cancel() {}, async whenIdle() {} }
  for (const kind of ['interrupted', 'aborted', 'completed', 'error', 'pending']) {
    if (kind === 'pending') agent.inbox.nextStep.push({})
    const query = { async readSession() { return { inheritedEventCount: 0, events: [
      { type: 'turn/start', data: { turn: 2 } }, { type: 'step/start', data: { turn: 2, step: 1 } },
      { type: 'turn/end', data: { turn: 2, reason: { kind: kind === 'pending' ? 'completed' : kind, error: { message: 'failed on disk' } } } },
    ] } } }
    const ctx = { on() {}, effect() {}, get: (name: string) => name === 'permissionPresets' ? { set() {} } : name === 'sessionQuery' ? query : undefined,
      llm: { async resolveModelInfo() { return {} } }, sessions: { async flush() { return true } },
      agents: { get() { return agent } },
      get sessionQuery(): never { throw new Error('cannot get property "sessionQuery" without inject') },
    } as unknown as Context
    const host = createReviewHost(ctx, DEFAULT_REVIEW_OPTIONS, [], 100, team)
    assert.equal(await host.restore(agent.id, spec, t.signal), true)
    const observed = host.turn(agent.id)
    if (kind === 'error') {
      assert.equal(observed.status, 'failed')
      assert.ok(observed.status === 'failed' && observed.error.includes('failed on disk'))
    } else {
      assert.equal(observed.status, 'idle')
      assert.equal(observed.status === 'idle' && observed.interrupted, kind !== 'completed')
      await host.send(agent.id, 'continue', t.signal)
      if (kind === 'pending') agent.inbox.nextStep.pop()
      const next = host.turn(agent.id)
      assert.ok(next.status === 'idle' && !next.interrupted)
      agent.inbox.nextTurn.push({})
      assert.equal(host.turn(agent.id).status, 'working')
      agent.inbox.nextTurn.pop()
      assert.equal(host.turn(agent.id).status, 'idle')
    }
    await host.stop(agent.id)
  }
})


test('bench programs can sequence observations and actions within the player tool set', () => {
  const tools = new Set(['review_read', 'review_node'])
  assert.equal(benchProgramAllowed('const a = await tools.review_read({path:"guide"}); const b = await tools.review_node({args:["scene"]}); return [a,b]', tools), true)
  assert.equal(benchProgramAllowed('const r = await tools.review_node({args:["scene"]}); if (!r.startsWith("退出码 0")) return r; return await tools.review_read({path:"guide"})', tools), true)
  for (const code of ['return process.cwd()', 'return await import("fs")', 'return await tools.read({})',
    'return tools.review_node.constructor', 'return await tools["review_node"]({})', 'return await tools.review_read({get path(){return process.cwd()}})']) {
    assert.equal(benchProgramAllowed(code, tools), false)
  }
})
