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
import { createReviewHost, equipOrganizerTools, equipReviewTools, reviewFailure } from '../src/dsh/review_host.ts'
import { PRIVATE_TOOLS } from '../src/dsh/team_host.ts'
import { BENCH_DIR, readJSON, writeFile } from '../src/review/files.ts'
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
  const spec: ReviewSession = {
    role: 'player', roundDir: root, dir, name: 'p01', playMode: 'inspect',
    model: DEFAULT_REVIEW_OPTIONS.reviewPlayer,
  }
  const stop = equipReviewTools({} as Context, agent, spec, t.signal)
  t.after(stop)
  const exec = { agent, signal: t.signal } as ToolRunContext
  const read = tools.get('branch_bench_help')!
  const node = tools.get('branch_bench')!
  assert.deepEqual([...tools.keys()], ['branch_bench_help', 'branch_bench', 'player_finish'])
  assert.match(String(await read.execute({}, exec)), /审查台/)
  for (const args of [['start', '--world', join(root, 'play')], ['read', 'session.json']]) {
    await assert.rejects(node.execute({ args }, exec), /已分配/)
  }
  await stop()
  assert.equal(await read.execute({}, exec), '这个工具在这里不可用。')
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
        assert.deepEqual(argv.slice(7), [`--allow-fs-read=${join(BENCH_DIR, '../../seed/checks/lib/starts.mjs')}`,
          join(BENCH_DIR, 'serve.mjs'), '65536'])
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
  const node = tools.get('branch_bench')!
  const toolArgs = { args: ['scene'] }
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
  assert.equal(await tools.get('branch_bench')!.execute({ args: ['scene'] }, exec), '退出码 0\n')
  await host.stop(session)
  assert.equal(stdin.writableEnded, true)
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
      if (name === 'agentPresets') return agentPresets(role === 'player' ? 'gamebot-player' : 'gamebot-player')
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



test('restore reuses a web-owned online agent and stop leaves it registered', async t => {
  const { host, spec, mockAgent, online, disposed, resume, publish } = sessionFixture(t, 'organizer')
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
  const { host, spec, controls, online, disposed, resume } = sessionFixture(t, 'organizer')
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
  const { host, spec, controls, online, actions, resume } = sessionFixture(t, 'organizer')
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
  const { host, spec, controls, mockAgent, publish, online, actions, resume } = sessionFixture(t, 'organizer')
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
  const { host, spec, controls } = sessionFixture(t, 'organizer')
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

test('bench programs can sequence observations and actions within the player tool set', () => {
  const tools = new Set(['review_read', 'review_node'])
  assert.equal(benchProgramAllowed('const a = await tools.review_read({path:"guide"}); const b = await tools.review_node({args:["scene"]}); return [a,b]', tools), true)
  assert.equal(benchProgramAllowed('const r = await tools.review_node({args:["scene"]}); if (!r.startsWith("退出码 0")) return r; return await tools.review_read({path:"guide"})', tools), true)
  for (const code of ['return process.cwd()', 'return await import("fs")', 'return await tools.read({})',
    'return tools.review_node.constructor', 'return await tools["review_node"]({})', 'return await tools.review_read({get path(){return process.cwd()}})']) {
    assert.equal(benchProgramAllowed(code, tools), false)
  }
})

test('organizer tools allow evidence reads and feedback only', async t => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'gamebot-organizer-'))
  t.after(() => {
    assert.match(basename(root), /^gamebot-organizer-/)
    rmSync(root, { recursive: true })
  })
  const definitions = new Map<string, ToolDefinition>()
  const agent = { ctx: { tools: {
    restrict(mask: unknown) { assert.deepEqual(mask, { allow: [] }); return () => {} },
    guard() { return () => {} },
    register(tool: ToolDefinition) { definitions.set(tool.name, tool); return () => {} },
  } } } as unknown as Agent
  const spec: ReviewSession = {
    role: 'organizer', name: 'organizer', dir: root, roundDir: root,
    evidenceDir: join(root, 'evidence'), model: DEFAULT_REVIEW_OPTIONS.reviewOrganizer,
  }
  t.after(() => { for (const undo of equip.reverse()) undo() })
  const equip = equipOrganizerTools(agent, spec, t.signal)
  writeFile(join(root, 'play/api.mjs'), '冻结世界')
  writeFile(join(spec.evidenceDir!, 'players/p01/summary.md'), '试玩记录')
  writeFile(join(root, 'state.json'), '内部状态')
  const run = { agent, signal: t.signal } as ToolRunContext
  assert.deepEqual([...definitions.keys()], ['organizer_read', 'organizer_submit'])
  const read = definitions.get('organizer_read')!
  assert.equal(await read.execute({ path: 'play/api.mjs' }, run), '冻结世界')
  assert.equal(await read.execute({ path: 'players/p01/summary.md' }, run), '试玩记录')
  for (const path of ['state.json', 'play/../state.json', 'play/../../world', join(root, 'state.json')]) {
    await assert.rejects(read.execute({ path }, run), /只能读取/)
  }
  const report = { issues: [], good: ['线索清楚'] }
  await definitions.get('organizer_submit')!.execute({ json: JSON.stringify(report) }, run)
  assert.deepEqual(readJSON(join(root, 'organizer.json')), report)
})
