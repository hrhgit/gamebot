import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { agentEvents, installModelSelection } from '@deepseek-ai/dsh-agent'
import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { registerHttp } from '../src/dsh/http.ts'
import type { WebServerLike } from '../src/dsh/http.ts'
import { mountTeam } from '../src/dsh/team_host.ts'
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
            const session = join(cwd, 'player', 'session.json')
            const result = join(cwd, 'verdict.json')
            assert.match(String(await tool.execute(verdict, exec)), /实际试玩/)
            writeFileSync(session, JSON.stringify({ steps: [{ command: 'go' }, { command: 'do' }] }))
            assert.match(String(await tool.execute(verdict, exec)), /三步/)
            assert.equal(existsSync(result), false)
            writeFileSync(session, JSON.stringify({ steps: [{ command: 'go' }, { command: 'do' }, { command: 'do' }] }))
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
    return { agent, tools, policies, replayed }
  }
  const ctx = {
    on: events.on, effect: (apply: () => () => void) => cleanup.push(apply()),
    get: () => undefined, logger: { info() {}, warn() {} },
    llm: { async resolveModelInfo() { return {} } },
    sessions: { async flush(session: Agent['session']) { flushed = session; return true } },
    workspaceRegistry: { async create(cwd: string) {
      const id = String(workspaces.size + 1)
      workspaces.set(id, cwd)
      return { id }
    } },
    sessionController: {
      async create({ workspaceId }: { workspaceId: string }) {
        const id = workspaceId === '1' ? 'a1-session' : 'review-session'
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
  assert.ok(fork.tools.includes('team_rest'))
  assert.ok(!fork.tools.includes('team_fork'))
  const signal = new AbortController().signal
  assert.match(await team.rest('b1', { entry: '去渡口', destination: '独立', involves: '船夫' }, signal), /走过了/)
  assert.equal(verdictToolTested, true)
  assert.match(readFileSync(join(dir, 'branch-reviews', 'b1', '1', 'transcript.txt'), 'utf8'), /在渡口把旧铃交给了船夫/)
  const reviewer = agents.get('review-session')!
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
