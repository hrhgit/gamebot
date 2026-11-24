import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { PassThrough, Readable } from 'node:stream'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { agentEvents, installModelSelection } from '@deepseek-ai/dsh-agent'
import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, StreamChunk, UserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId, type SessionEvent } from '@deepseek-ai/dsh-session'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { registerHttp } from '../src/dsh/http.ts'
import type { WebServerLike } from '../src/dsh/http.ts'
import { mountTeam } from '../src/dsh/team_host.ts'
import { compactMember } from '../src/dsh/member_compaction.ts'
import { cleanupPlaytest, runPlaytestPlayer } from '../src/dsh/playtest_player.ts'
import { runBranchReviewer } from '../src/dsh/branch_reviewer.ts'
import { DEFAULT_TEAM_OPTIONS } from '../src/team/index.ts'

test('team model edits leave a running request alone, and the next admitted step hides the route notice', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-team-host-'))
  const events = new Context()
  const a = { provider: 'one', model: 'alpha' }
  const b = { provider: 'two', model: 'beta' }
  let selected: ModelSelection = a
  const queued: UserMessage[] = []
  const fake = {
    id: 's-a1', ctx: { on: events.on, systemPrompt: { section() {} }, tools: { restrict() {}, register() {} } },
    status: 'idle' as Agent['status'],
    session: { append() {}, requestHeader: () => ({ config: a }) },
    model: { current: () => selected, select: (route: ModelSelection) => { selected = route } },
    inbox: { splice: (_target: string, _at: number, _count: number, messages: UserMessage[]) => queued.unshift(...messages) },
    steer() {},
  }
  const agent = fake as unknown as Agent
  const dispatch = agentEvents(events, agent)
  const stopNotice = installModelSelection(events)
  const message = createUserMessage({ content: [{ type: 'text', text: '接着做' }], source: { kind: 'user' } })
  const signal = new AbortController().signal
  const enter = async () => ({ kind: 'enter' as const, messages: [message] })
  const step = { turn: 2, step: 1, signal, messages: [message] }
  const baseline = await dispatch.waterfall('agent/pre-step', { ...step, modelSelection: b }, enter)
  assert.equal(baseline.kind === 'enter' && baseline.messages.at(-1)?.source.kind, 'model-selection')
  const cleanup: Array<() => void> = [stopNotice]
  t.after(() => {
    for (const stop of cleanup.reverse()) stop()
    rmSync(dir, { recursive: true, force: true })
  })
  const ctx = {
    workspaceRegistry: { async create() { return { id: 'world' } } },
    sessionController: { async create() { return { sessionId: fake.id } }, async resolveAgent() { return { agent } } },
    llm: { async resolveModelInfo() { return {} } },
    on: events.on,
    effect: (apply: () => () => void) => cleanup.push(apply()),
    get: () => undefined,
    logger: { info() {}, warn() {} },
  } as unknown as Context
  const mounted = await mountTeam(ctx, {
    provider: 'helper', agentPool: [a, b], agentEffort: 'high', digestModel: 'd', playerModel: 'p', toolEffort: 'high',
    fallbackRestMs: 60_000, permission: 'workspace-write', hiddenTools: [], workspaceTitle: 'world', callTimeoutMs: 100, maxTokens: 0,
  }, { ...DEFAULT_TEAM_OPTIONS, dir, workDir: join(dir, 'world'), initialAgents: 1 })
  await mounted.team.start()
  type Handler = Parameters<WebServerLike['register']>[0]['handler']
  let handle: Handler | undefined
  const server: WebServerLike = { register(route) { handle = route.handler; return () => {} } }
  registerHttp(server, {} as Parameters<typeof registerHttp>[1], () => undefined, {}, mounted)
  async function request(method: string, route: string, payload?: unknown) {
    const req = Object.assign(Readable.from(payload === undefined ? [] : [Buffer.from(JSON.stringify(payload))]), { url: `/gamebot/api/team/${route}`, method })
    let status = 0
    let raw = ''
    const response = { writeHead(code: number) { status = code }, end(text: string) { raw = text } }
    await handle!(req as unknown as IncomingMessage, response as unknown as ServerResponse)
    return { status, data: JSON.parse(raw) }
  }
  assert.deepEqual((await request('GET', 'models')).data.assignments, { a1: a })
  fake.status = 'running'
  assert.equal((await request('POST', 'models', { models: [] })).status, 400)
  const edited = await request('POST', 'models', { models: [{ ...a, enabled: false }, b] })
  assert.equal(edited.status, 200)
  assert.equal(edited.data.models[0].status, 'disabled')
  assert.deepEqual(edited.data.assignments, { a1: a })

  assert.deepEqual(await dispatch.waterfall('agent/pre-step', { ...step, modelSelection: a }, enter), { kind: 'reject' })
  assert.deepEqual(queued, [message])
  assert.equal(selected.provider, b.provider)
  assert.deepEqual(await dispatch.waterfall('agent/pre-step', { ...step, modelSelection: b }, enter), await enter())

  const action = await dispatch.waterfall('agent/request-error', {
    ...step, provider: b.provider, failure: { code: 'RATE_LIMIT', message: '429' }, retryPolicy: undefined,
  }, async () => ({ kind: 'retry' }))
  assert.equal(action, undefined)
  const state = await request('GET', 'state')
  assert.equal(state.data.running, true)
  assert.equal(state.data.settings.agentPool[1].status, 'resting')
  assert.equal(state.data.members[0].model, b.model)
  assert.equal(state.data.members[0].error, 'Request allowance exhausted: RATE_LIMIT: 429')
  assert.equal(state.data.maxRules, 0)

  const c = { provider: 'three', model: 'gamma' }
  assert.equal((await request('POST', 'models', { models: [a, b, c] })).status, 200)
  const refusedStep = { ...step, step: step.step + 1 }
  assert.deepEqual(await dispatch.waterfall('agent/pre-step', { ...refusedStep, modelSelection: a }, enter), await enter())
  const failure = {
    code: 'PI_AI_ERROR', message: '405 {"type":"error","error":{"type":"permission_error","message":"Your account has been suspended"}}',
  }
  const refused = { ...refusedStep, provider: a.provider, failure, retryPolicy: undefined }
  assert.equal(await dispatch.waterfall('agent/request-error', refused, async () => ({ kind: 'retry' })), undefined)
  fake.status = 'idle'
  const afterRefusal = await request('GET', 'state')
  assert.deepEqual(afterRefusal.data.settings.agentPool.map((model: { status: string }) => model.status), ['blocked', 'resting', 'available'])
  assert.equal(afterRefusal.data.members[0].error, `Request refused: ${failure.code}: ${failure.message}`)
  assert.equal(afterRefusal.data.members[0].model, c.model)

  const repeated = { ...refused, failure: { ...failure, message: 'HTTP 403' } }
  assert.equal(await dispatch.waterfall('agent/request-error', repeated, async () => ({ kind: 'retry' })), undefined)
  assert.equal((await request('GET', 'state')).data.members[0].error, afterRefusal.data.members[0].error)

  await request('POST', 'stop')
  assert.equal((await request('POST', 'check')).status, 202)
  await mounted.team.checkNow()
  const checked = await request('GET', 'state')
  assert.equal(checked.data.running, false)
  assert.equal(checked.data.checking, false)
  assert.equal(checked.data.checks.baseError, '无法在工作目录沙箱内运行基础检查')
})

test('dsh adapter forks at the current event, isolates the temporary reviewer and admits owner input to a resting fork', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-fork-host-'))
  const events = new Context()
  const route: ModelSelection = { provider: 'test', model: 'test-model' }
  const workspaces = new Map<string, string>()
  const agents = new Map<string, ReturnType<typeof makeAgent>>()
  const cleanup: Array<() => void> = []
  let flushed: Agent['session'] | undefined
  let forkArgs: unknown
  let verdictToolTested = false
  const titles = new Map<string, string>()
  t.after(async () => {
    for (const stop of cleanup.reverse()) stop()
    const target = realpathSync(dir)
    assert.equal(dirname(target), realpathSync(tmpdir()))
    assert.match(basename(target), /^gamebot-fork-host-/)
    rmSync(target, { recursive: true, force: true })
  })

  function makeAgent(id: string, cwd: string, reviewer = false) {
    const tools: string[] = []
    const definitions = new Map<string, ToolDefinition>()
    const policies: Array<[string, unknown]> = []
    const replayed: UserMessage[] = []
    const fake = {
      id, status: 'idle' as Agent['status'],
      session: { header: { id }, seq: 18, append: (type: string, value: unknown) => policies.push([type, value]) },
      model: { current: () => route, select() {} },
      inbox: { splice: (_where: string, _index: number, _count: number, messages: UserMessage[]) => replayed.push(...messages) },
      ctx: {
        on: events.on, systemPrompt: { section() {} },
        tools: { register(definition: ToolDefinition) {
          tools.push(definition.name)
          definitions.set(definition.name, definition)
          return () => {}
        }, guard() { return () => {} },
          restrict(mask: unknown) { if (reviewer) assert.deepEqual(mask, { allow: [] }) } },
      },
      inject() {},
      steer() {
        if (!reviewer) return
        fake.status = 'running'
        queueMicrotask(() => { void play() })
        async function play() {
          const dispatch = agentEvents(events, agent)
          try {
            const tool = definitions.get('branch_verdict')!
            const exec = { signal: new AbortController().signal } as ToolRunContext
            const verdict = { pass: true, walkable: true, complete: true, rich: true, notes: '走到了收场。' }
            const attempt = join(cwd, 'b1', '1')
            const session = join(attempt, 'player', 'session.json')
            const result = join(attempt, 'verdict.json')
            assert.match(String(await tool.execute(verdict, exec)), /实际试玩/)
            assert.equal(existsSync(result), false)
            writeFileSync(session, JSON.stringify({ steps: [{ command: 'do' }] }))
            assert.match(String(await tool.execute({ ...verdict, pass: false, rich: false, notes: '  ' }, exec)), /notes 不能为空/)
            assert.equal(existsSync(result), false)
            assert.match(String(await tool.execute(verdict, exec)), /已写入/)
            events.emit('session/event', agent.session, {
              seq: 1, type: 'assistant/message', time: Date.now(),
              data: { message: { content: [{ type: 'text', text: '在渡口把旧铃交给了船夫。' }] } },
            } as unknown as SessionEvent)
            verdictToolTested = true
          } catch (error) {
            dispatch.emit('agent/error', { turn: 1, step: 1, error })
          } finally {
            fake.status = 'idle'
            dispatch.emit('agent/status', { status: 'idle' })
          }
        }
      },
    }
    const agent = fake as unknown as Agent
    return { agent, tools, definitions, policies, replayed }
  }
  const ctx = {
    on: events.on, effect: (apply: () => () => void) => cleanup.push(apply()),
    get: (service: string) => service === 'sessionTitle'
      ? { rename(session: { header: { id: string } }, title: string) { titles.set(session.header.id, title) } }
      : undefined,
    logger: { info() {}, warn() {} },
    llm: { async resolveModelInfo() { return {} } },
    sessions: { async flush(session: Agent['session']) { flushed = session; return true } },
    workspaceRegistry: { async create(cwd: string) {
      const id = String(workspaces.size + 1)
      workspaces.set(id, cwd)
      return { id }
    } },
    sessionController: {
      async create({ workspaceId }: { workspaceId: string }) {
        const id = workspaceId === '1' ? (agents.has('a1-session') ? 'a2-session' : 'a1-session') : 'review-session'
        agents.set(id, makeAgent(id, workspaces.get(workspaceId)!, workspaceId !== '1'))
        return { sessionId: id }
      },
      async fork(request: unknown) {
        assert.equal(flushed, agents.get('a1-session')!.agent.session)
        forkArgs = request
        agents.set('b1-session', makeAgent('b1-session', workspaces.get('1')!))
        return { sessionId: 'b1-session' }
      },
      async resolveAgent(id: string) { return { agent: agents.get(id)!.agent } },
    },
  } as unknown as Context
  const { team } = await mountTeam(ctx, {
    provider: 'test', agentPool: [route], agentEffort: 'high', digestModel: 'd', playerModel: 'p', toolEffort: 'high',
    fallbackRestMs: 60_000, permission: 'workspace-write', hiddenTools: [], workspaceTitle: 'world', callTimeoutMs: 100, maxTokens: 0,
  }, { ...DEFAULT_TEAM_OPTIONS, dir, workDir: join(dir, 'world'), initialAgents: 1 })
  await team.start()
  await team.checkNow()
  assert.match(await team.fork('a1', '渡口的旧铃'), /b1/)
  assert.deepEqual(forkArgs, { sessionId: 'a1-session', atSeq: 17 })
  const fork = agents.get('b1-session')!
  assert.ok(agents.get('a1-session')!.tools.includes('team_fork'))
  assert.ok(agents.get('a1-session')!.tools.includes('team_playtest'))
  assert.ok(fork.tools.includes('team_rest'))
  assert.ok(fork.tools.includes('team_playtest'))
  assert.ok(!fork.tools.includes('team_fork'))
  const signal = new AbortController().signal
  assert.ok(!fork.tools.includes('team_create_peer'))
  const invite = agents.get('a1-session')!.definitions.get('team_create_peer')!
  assert.match(String(await invite.execute({ brief: '写河对岸的村子' }, { signal } as ToolRunContext)), /a2 已加入/)
  const peer = agents.get('a2-session')!
  assert.ok(peer.tools.includes('team_create_peer') && peer.tools.includes('team_fork'))
  assert.ok(!peer.tools.includes('team_rest'))
  assert.equal(team.memberOfSession('a2-session')?.id, 'a2')
  assert.match(await team.rest('b1', { entry: '去渡口', destination: '独立', involves: '船夫' }, signal), /走过了/)
  assert.equal(verdictToolTested, true)
  assert.match(readFileSync(join(dir, 'branch-reviews', 'b1', '1', 'transcript.txt'), 'utf8'), /在渡口把旧铃交给了船夫/)
  const reviewer = agents.get('review-session')!
  assert.equal(workspaces.get('2'), join(dir, 'branch-reviews'))
  assert.equal(titles.get('review-session'), 'b1 · 第 1 次试玩')
  assert.deepEqual(reviewer.tools, ['branch_bench_help', 'branch_bench', 'branch_verdict'])
  assert.deepEqual(reviewer.policies[0], ['sandbox/mode', { mode: 'read-only' }])
  assert.equal(team.memberOfSession('review-session'), undefined)
  const step = async (text: string) => {
    const message = createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })
    return agentEvents(events, fork.agent).waterfall('agent/pre-step',
      { turn: 1, step: 1, signal, messages: [message], modelSelection: route },
      async () => ({ kind: 'enter', messages: [message] }))
  }
  assert.equal((await step('【系统】有人留了话')).kind, 'reject')
  assert.equal(team.status().members.find(member => member.id === 'b1')!.resting, true)
  assert.equal((await step('主人直接交代一件事')).kind, 'enter')
  assert.equal(team.status().members.find(member => member.id === 'b1')!.resting, false)
})

for (const situation of ['played', 'blocked at opening', 'blocked en route']) test(
  situation === 'played' ? 'member playtest uses a sandbox and releases the workspace after reporting'
    : `member playtest accepts a report when ${situation}`,
  async t => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'gamebot-bench-player-'))
  t.after(() => {
    const target = realpathSync(root)
    assert.equal(dirname(target), realpathSync(tmpdir()))
    assert.match(basename(target), /^gamebot-bench-player-/)
    rmSync(target, { recursive: true, force: true })
  })
  const events = new Context()
  const dir = join(root, 'players', '1')
  const players = dirname(dir)
  const playerDir = join(dir, 'player')
  const worldDir = join(root, 'world')
  const benchDir = join(root, 'bench')
  mkdirSync(playerDir, { recursive: true })
  mkdirSync(worldDir)
  mkdirSync(benchDir)
  writeFileSync(join(benchDir, 'README.md'), '审查台')
  const tools = new Map<string, ToolDefinition>()
  const sessionFile = join(playerDir, 'session.json')
  const model = DEFAULT_TEAM_OPTIONS.reviewPlayer
  const guardCheck: string[] = []
  let selected: ModelSelection | undefined
  let confined = false
  let prepared = false
  let dropped = false
  let exited = false
  const session = { header: { id: 'pt-session' }, append() {} }
  const retired: string[] = []
  const agent = {
    id: session.header.id, session,
    ctx: { on: events.on, tools: {
      restrict: (mask: unknown) => assert.deepEqual(mask, { allow: [] }),
      register: (definition: ToolDefinition) => { tools.set(definition.name, definition); return () => {} },
      guard: (check: (request: { name: string }) => string | undefined) => {
        assert.equal(check({ name: 'branch_bench' }), undefined)
        for (const name of ['write', 'pwsh', 'branch_verdict', 'team_playtest']) guardCheck.push(check({ name }) ?? '')
        return () => {}
      },
    } },
    model: { select: (route: ModelSelection) => { selected = route } },
    steer() {
      void play().then(() => {
        agentEvents(events, agent).emit('agent/status', { status: 'idle' })
      }, error => {
        const dispatch = agentEvents(events, agent)
        dispatch.emit('agent/error', { turn: 1, step: 1, error })
        dispatch.emit('agent/status', { status: 'idle' })
      })
    },
  } as unknown as Agent
  async function play() {
    const exec = { signal: t.signal } as ToolRunContext
    const input = { text: '把旧铃交给了船夫。' }
    assert.equal(await tools.get('branch_bench_help')!.execute({}, exec), '审查台')
    assert.equal(await tools.get('branch_bench')!.execute({ args: ['start', '--world', 'other', '--mode', 'inspect'] }, exec),
      '开局\n\n退出码 0')
    const report = tools.get('playtest_report')!
    assert.match(String(await report.execute(input, exec)), /实际试玩/)
    assert.match(String(await report.execute({ text: ' ', stuck: true }, exec)), /不能为空/)
    assert.equal(existsSync(join(dir, 'report.md')), false)
    if (situation !== 'blocked at opening') writeFileSync(sessionFile, JSON.stringify({ steps: [{ command: 'do' }] }))
    assert.match(String(await report.execute(situation === 'played' ? input : { ...input, stuck: true }, exec)), /已写入/)
    assert.equal((await agentEvents(events, agent).waterfall('agent/pre-step', {
      turn: 1, step: 1, signal: t.signal, messages: [], modelSelection: selected!,
    }, async () => ({ kind: 'enter', messages: [] }))).kind, 'reject')
    events.emit('session/event', agent.session, {
      seq: 1, type: 'assistant/message', time: Date.now(),
      data: { message: { content: [{ type: 'text', text: '我已经走到了渡口。' }] } },
    } as unknown as SessionEvent)
  }
  const sandbox = {
    async confine(argv: string[], options: unknown) {
      assert.equal(prepared, true)
      confined = true
      assert.deepEqual(options, { mode: 'workspace-write', workspaceRoot: players })
      assert.deepEqual(argv, [process.execPath, '--permission', `--allow-fs-read=${players}`,
        `--allow-fs-read=${worldDir}`, `--allow-fs-read=${benchDir}`, `--allow-fs-write=${players}`,
        join(benchDir, 'serve.mjs'), String(64 * 1024)])
      return { argv: ['sandbox', ...argv] }
    },
  }
  const subprocess = { spawn(spec: { argv: string[]; cwd: string; stdio: { stdin: string; stdout: string } }) {
    assert.equal(spec.cwd, players)
    assert.equal(spec.argv[0], 'sandbox')
    assert.equal(spec.stdio.stdin, 'pipe')
    assert.equal(spec.stdio.stdout, 'pipe')
    const stdin = new PassThrough()
    const stdout = new PassThrough()
    const wire = createInterface({ input: stdin })
    wire.on('line', line => {
      const frame = JSON.parse(line)
      if (frame.type === 'drop') {
        assert.deepEqual(frame, { id: 2, cwd: playerDir, type: 'drop' })
        dropped = true
        stdout.write(JSON.stringify({ id: frame.id, code: 0, stdout: '', stderr: '' }) + '\n')
        return
      }
      assert.deepEqual(frame, { id: 1, cwd: playerDir, args: ['start', '--world', worldDir, '--mode', 'experience'] })
      stdout.write(JSON.stringify({ id: frame.id, code: 0, stdout: '开局\n', stderr: '' }) + '\n')
    })
    const done = new Promise<{ exitCode: number }>(resolve => wire.once('close', () => {
      exited = true
      resolve({ exitCode: 0 })
    }))
    return { stdin, stdout, done, collected: {}, terminate() { wire.close() }, async waitForExit() { await done; return true } }
  } }
  const ctx = {
    on: events.on, get: (name: string) => name === 'sandbox' ? sandbox : subprocess,
    workspaceRegistry: {
      async create() { return { id: 'workspace', sessionIds: [] } },
      async archiveSession(id: string, options: unknown) {
        assert.deepEqual(options, { stopActivity: true })
        assert.equal(dropped, true)
        assert.equal(exited, true)
        assert.ok(existsSync(join(dir, 'transcript.txt')))
        retired.push(id)
      },
      async delete(id: string) { retired.push(id); return true },
    },
    sessionController: { async create() { return { sessionId: session.header.id } }, async resolveAgent() { return { agent } } },
  } as unknown as Context
  await runPlaytestPlayer(ctx, { dir, benchDir, worldDir, signal: t.signal, prompt: '试玩',
    async prepare(path) { assert.equal(path, players); prepared = true },
  }, model, 'medium')
  assert.equal(confined, true)
  assert.deepEqual([...tools.keys()], ['branch_bench_help', 'branch_bench', 'playtest_report'])
  assert.equal(guardCheck.every(Boolean), true)
  assert.deepEqual(selected, { provider: model.provider, model: model.model, reasoningEffort: model.effort })
  assert.deepEqual(retired, [session.header.id, 'workspace'])
  assert.equal(readFileSync(join(dir, 'report.md'), 'utf8'),
    (situation === 'played' ? '' : '玩家走不下去了。\n\n') + '把旧铃交给了船夫。')
  assert.match(readFileSync(join(dir, 'transcript.txt'), 'utf8'), /我已经走到了渡口/)
})

test('playtest archives the session and unregisters the workspace when cancelled during session creation', async () => {
  const abort = new AbortController()
  const retired: string[] = []
  const ctx = {
    workspaceRegistry: {
      async create() { return { id: 'workspace', sessionIds: [] } },
      async archiveSession(id: string, options: unknown) {
        assert.deepEqual(options, { stopActivity: true })
        retired.push(id)
      },
      async delete(id: string) { retired.push(id); return true },
    },
    sessionController: {
      async create() { abort.abort(); return { sessionId: 'created-session' } },
      async resolveAgent() { throw new Error('must not resolve a cancelled player') },
    },
  } as unknown as Context
  const request = { dir: 'unused', worldDir: 'unused', benchDir: 'unused', prompt: '试玩', signal: abort.signal }
  await assert.rejects(runPlaytestPlayer(ctx, request, DEFAULT_TEAM_OPTIONS.reviewPlayer, 'medium'), { name: 'AbortError' })
  assert.deepEqual(retired, ['created-session', 'workspace'])
})

test('branch review grants its exclusive workspace before registration, while a cancelled member playtest never grants', async () => {
  for (const kind of ['playtest', 'branch'] as const) {
    const abort = new AbortController()
    const steps: string[] = []
    const ctx = {
      workspaceRegistry: {
        async create() { steps.push('workspace'); abort.abort(); return { id: 'workspace', sessionIds: [] } },
        async archiveSession() {}, async delete() { return true },
      },
      sessionController: { async create() { throw new Error('a cancelled player must not open a session') } },
    } as unknown as Context
    const base = { dir: 'attempt', benchDir: 'unused', prompt: '试玩', signal: abort.signal,
      async prepare(dir: string) { steps.push(`prepare ${dir}`) } }
    const run = kind === 'playtest'
      ? runPlaytestPlayer(ctx, { ...base, worldDir: 'unused' }, DEFAULT_TEAM_OPTIONS.reviewPlayer, 'medium')
      : runBranchReviewer(ctx, { ...base, workspaceDir: 'branch-reviews', sessionTitle: 'b1 · 第 1 次试玩' },
        DEFAULT_TEAM_OPTIONS.reviewPlayer, 'medium', { call: async () => {} } as never)
    await assert.rejects(run, { name: 'AbortError' })
    assert.deepEqual(steps, kind === 'playtest' ? ['workspace'] : ['prepare attempt', 'workspace'], kind)
  }
})

test('playtest recovery releases only player workspaces belonging to the removed attempt', async () => {
  const root = join(tmpdir(), 'playtest-path-fixture')
  const attempt = join(root, 'pt-1')
  const workspaces = [
    { id: 'p1', path: join(attempt, 'players', '1'), sessionIds: ['s1'] },
    { id: 'p2', path: join(attempt, 'players', '2'), sessionIds: [] },
    { id: 'p10', path: join(root, 'pt-10', 'players', '1'), sessionIds: ['s10'] },
    { id: 'world', path: join(attempt, 'world'), sessionIds: ['ordinary'] },
  ]
  const retired: string[] = []
  const ctx = { workspaceRegistry: {
    list: () => workspaces,
    async archiveSession(id: string) { retired.push(id) },
    async delete(id: string) { retired.push(id); return true },
  } } as unknown as Context
  await cleanupPlaytest(ctx, attempt)
  assert.deepEqual(retired, ['s1', 'p1', 'p2'])
})

test('member compaction calls the native service only when it will use the current route', async t => {
  const route = { provider: 'test', model: 'current' }
  let latest = route
  const agent = {
    model: { current: () => route },
    session: { requestHeader: () => ({ config: latest }) },
  } as unknown as Agent
  const called: Agent[] = []
  const service = {
    config: { summarizationProvider: '', summarizationModel: '' },
    async compactNow(member: Agent, signal: AbortSignal) {
      assert.equal(signal, t.signal)
      called.push(member)
    },
  }
  const ctx = { get: (key: string) => key === 'compaction' ? service : undefined, on: () => () => {} } as unknown as Context
  await compactMember(ctx, agent, t.signal)
  assert.deepEqual(called, [agent])
  latest = { ...route, model: 'previous' }
  await assert.rejects(compactMember(ctx, agent, t.signal), /different route/)
  latest = route
  service.config.summarizationProvider = 'other'
  service.config.summarizationModel = 'summary'
  await assert.rejects(compactMember(ctx, agent, t.signal), /different route/)
  assert.deepEqual(called, [agent])
})

test('member compaction uses the service mounted in the member preset when the host has none', async t => {
  const route = { provider: 'test', model: 'current' }
  const agent = { model: { current: () => route }, session: { requestHeader: () => ({ config: route }) } } as unknown as Agent
  const called: Agent[] = []
  const service = { async compactNow(member: Agent) { called.push(member) } }
  const asked: unknown[] = []
  const presets = { serviceFor: (member: Agent, name: string) => { asked.push([member, name]); return service } }
  const ctx = { get: (key: string) => key === 'agentPresets' ? presets : undefined, on: () => () => {} } as unknown as Context
  await compactMember(ctx, agent, t.signal)
  assert.deepEqual(called, [agent])
  assert.deepEqual(asked, [[agent, 'compaction']])
  const bare = { get: () => undefined, on: () => () => {} } as unknown as Context
  await assert.rejects(compactMember(bare, agent, t.signal), /compaction service unavailable/)
})

test('aborting a native compaction releases maintenance without waiting for a stuck model stream', async () => {
  const route = { provider: 'test', model: 'current' }
  const sessionId = SessionId('fixture-session')
  const agent = {
    model: { current: () => route },
    session: { id: sessionId, requestHeader: () => ({ config: route }) },
  } as unknown as Agent
  type Listener = (options: GenerateOptions, next: () => AsyncIterable<StreamChunk>) => AsyncIterable<StreamChunk>
  let listener: Listener | undefined
  const started = Promise.withResolvers<void>()
  let closeRequested = false
  let idle = false
  const stuck: AsyncIterable<StreamChunk> = {
    [Symbol.asyncIterator]: () => ({
      next() { started.resolve(); return new Promise(() => {}) },
      return() { closeRequested = true; return new Promise(() => {}) },
    }),
  }
  const ctx = {
    on(name: string, callback: Listener) {
      assert.equal(name, 'llm/stream')
      listener = callback
      return () => { listener = undefined }
    },
    get: (key: string) => key !== 'compaction' ? undefined : ({
      async compactNow(_agent: Agent, signal: AbortSignal) {
        const request: GenerateOptions = { ...route, messages: [], sessionId, purpose: 'compaction', signal }
        assert.equal(listener!({ ...request, purpose: undefined }, () => stuck), stuck)
        try { for await (const _chunk of listener!(request, () => stuck)) {} }
        finally { idle = true }
      },
    }),
  } as unknown as Context
  const abort = new AbortController()
  const compacting = compactMember(ctx, agent, abort.signal)
  await started.promise
  abort.abort()
  await assert.rejects(compacting, { name: 'AbortError' })
  assert.equal(idle, true)
  assert.equal(closeRequested, true)
  assert.equal(listener, undefined)
})
