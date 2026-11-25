/*
 * 验证队伍 dsh 适配器、成员持有、分支派生和试玩工具隔离。
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { PassThrough, Readable } from 'node:stream'
import { setTimeout as sleep } from 'node:timers/promises'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { agentEvents, installModelSelection } from '@deepseek-ai/dsh-agent'
import type { Agent, CreateAgentOptions, ModelSelection, ResumeAgentOptions } from '@deepseek-ai/dsh-agent'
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
import { DEFAULT_TEAM_OPTIONS, type Member, type Team, type TeamHost } from '../src/team/index.ts'
import { BRANCH_TEXT } from '../src/team/prompts.ts'
import { openRoleModels } from '../src/team/role_models.ts'

import { publishHandle } from './agent_fixture.ts'

const resolvedPreset = { async resolve(id?: string) { return { id: id ?? 'standard' } }, async mount() {} }
const teamHost = (team: Team) => (team as unknown as { host: TeamHost }).host
type Cleanup = () => void | Promise<void>

test('team model edits leave a running request alone, and the next admitted step hides the route notice', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-team-host-'))
  const events = new Context()
  const a = { provider: 'one', model: 'alpha' }
  const b = { provider: 'two', model: 'beta' }
  let selected: ModelSelection = a
  const queued: UserMessage[] = []
  let charterText = ''
  const masks: unknown[] = []
  const inputRoutes: ModelSelection[] = []
  const fake = {
    id: 's-a1', ctx: { on: events.on, systemPrompt: { section({ text }: { text: string }) { charterText = text; return () => {} } }, tools: {
      get: () => ({}),
      restrict(mask: unknown) { masks.push(mask); return () => {} },
      register() { assert.fail('new members already inherit their tools') },
    } },
    status: 'idle' as Agent['status'],
    session: { append() {}, requestHeader: () => ({ config: a }) },
    model: { current: () => selected, select: (route: ModelSelection) => { selected = route } },
    inbox: { nextStep: [], nextTurn: [], splice: (_target: string, _at: number, _count: number, messages: UserMessage[]) => queued.unshift(...messages) },
    steer() {}, cancel() {}, async whenIdle() {},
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
  const cleanup: Cleanup[] = [stopNotice]
  t.after(async () => {
    for (const stop of cleanup.reverse()) await stop()
    rmSync(dir, { recursive: true, force: true })
  })
  const ctx = {
    root: events, extend() { return this },
    workspaceRegistry: { async create(path: string) { return { id: 'world', path, async attachSession() {} } } },
    agents: { get: (id: string) => fake.id === id ? agent : undefined, async create({ sessionId, meta }: CreateAgentOptions) {
      assert.equal(meta?.agentPreset, 'gamebot-member')
      fake.id = sessionId
      return publishHandle(events, agent, 'create')
    } },
    sessions: { async flush() { return true } },
    llm: {
      async resolveModelInfo() { return { reasoning: { efforts: [{ id: 'high', name: 'High' }] } } },
      async *stream({ provider, model, reasoningEffort }: GenerateOptions): AsyncGenerator<StreamChunk> {
        inputRoutes.push({ provider, model, reasoningEffort })
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
    on: events.on,
    effect: (apply: () => Cleanup) => cleanup.push(apply()),
    get: (name: string) => name === 'agentPresets' ? { ...resolvedPreset, composedPreset: () => 'gamebot-member' } : undefined,
    logger: { info() {}, warn() {} },
  } as unknown as Context
  const mounted = await mountTeam(ctx, {
    provider: 'helper', agentPool: [a, b], agentEffort: 'high', digestModel: 'd', playerModel: 'p', toolEffort: 'high',
    fallbackRestMs: 60_000, permission: 'workspace-write', hiddenTools: [], workspaceTitle: 'world', callTimeoutMs: 100, maxTokens: 0,
  }, { ...DEFAULT_TEAM_OPTIONS, dir, workDir: join(dir, 'world'), initialAgents: 1, waitMaxMinutes: 13, maxSamples: 7, maxPlaytestPlayers: 4 })
  await mounted.team.start()
  assert.ok(charterText.endsWith('team_wait 最多等 13 分钟；player_reaction 一次最多问 7 次；team_playtest 一次最多派 4 位玩家。'))
  assert.deepEqual(masks[0], { deny: ['team_rest'] })
  type Handler = Parameters<WebServerLike['register']>[0]['handler']
  let handle: Handler | undefined
  const server: WebServerLike = { register(route) { handle = route.handler; return () => {} } }
  registerHttp(server, () => undefined, mounted)
  async function request(method: string, route: string, payload?: unknown) {
    const path = route.startsWith('/') ? route : `/gamebot/api/team/${route}`
    const req = Object.assign(Readable.from(payload === undefined ? [] : [Buffer.from(JSON.stringify(payload))]), { url: path, method })
    let status = 0
    let raw = ''
    const response = { writeHead(code: number) { status = code }, end(text: string) { raw = text } }
    await handle!(req as unknown as IncomingMessage, response as unknown as ServerResponse)
    return { status, data: JSON.parse(raw) }
  }
  assert.equal((await request('GET', '/gamebot/api/state')).status, 404)
  assert.deepEqual((await request('GET', 'models')).data.assignments, { a1: a })
  const defaults = mounted.roleModels.read().models
  assert.deepEqual((await request('GET', 'model-options?provider=one&model=alpha')).data.efforts, [{ id: 'high', name: 'High' }])
  assert.equal((await request('POST', 'role-models', { role: 'playerReaction', model: { ...a, effort: 'unsupported' } })).status, 400)
  const edits = await Promise.all([
    request('POST', 'role-models', { role: 'reviewPlayer', model: { ...b, effort: 'high' } }),
    request('POST', 'role-models', { role: 'playerReaction', model: { ...a, effort: '' } }),
  ])
  assert.deepEqual(edits.map(edit => edit.status), [200, 200])
  const savedRoles = (await request('GET', 'state')).data.settings.roles
  assert.deepEqual(savedRoles.models.memberPlaytest, { ...b, effort: 'high' })
  assert.deepEqual(openRoleModels(join(dir, 'role_models.json'), defaults, async () => [], assert.fail).read(), savedRoles)
  assert.equal(await mounted.team.player('试一下', 1, signal), '（空回答）')
  assert.deepEqual(inputRoutes, [{ ...a, reasoningEffort: undefined }])
  const reset = await request('POST', 'role-models', { role: 'reviewPlayer', reset: true })
  assert.deepEqual(reset.data.models.memberPlaytest, defaults.memberPlaytest)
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

test('a member still on the old preset moves onto gamebot-member in place when it is revived', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-team-migrate-'))
  const a = { provider: 'one', model: 'alpha' }
  let preset = 'standard'
  let events = new Context()
  const registered = new Set<string>()
  const appended: unknown[][] = []
  const recomposed: string[] = []
  const fake = {
    id: 's-a1', status: 'idle' as Agent['status'],
    ctx: {
      on: (...args: Parameters<Context['on']>) => events.on(...args),
      systemPrompt: { section() { return () => {} } },
      tools: {
        // Once on gamebot-member, the preset itself provides the member tools.
        get: (name: string) => registered.has(name) || (preset === 'gamebot-member' && name === 'team_list') ? {} : undefined,
        register(definition: ToolDefinition) { registered.add(definition.name); return () => registered.delete(definition.name) },
        restrict() { return () => {} },
      },
    },
    session: { append: (...args: unknown[]) => appended.push(args), requestHeader: () => ({ config: a }) },
    model: { current: () => a, select() {} },
    inbox: { nextStep: [], nextTurn: [], splice() {} }, steer() {}, inject() {}, cancel() {}, async whenIdle() {},
    held: 0,
    async runMaintenance(job: (signal: AbortSignal) => Promise<void>) {
      if (fake.status !== 'idle') throw new Error('busy')
      fake.held++
      return job(new AbortController().signal)
    },
  }
  const agent = fake as unknown as Agent
  const presets = {
    ...resolvedPreset,
    composedPreset: () => preset,
    async recompose(scope: unknown, id: string) {
      assert.equal(scope, fake.ctx)
      recomposed.push(id)
      preset = id
      return { id }
    },
  }
  const cleanup: Cleanup[] = []
  const stopAll = async () => { for (const stop of cleanup.splice(0).reverse()) await stop() }
  t.after(async () => { await stopAll(); rmSync(dir, { recursive: true, force: true }) })
  const mount = async () => mountTeam({
    root: events, extend() { return this },
    workspaceRegistry: { async create(path: string) { return { id: 'world', path, async attachSession() {} } } },
    agents: { get: (id: string) => fake.id === id ? agent : undefined, async create({ sessionId }: CreateAgentOptions) {
      fake.id = sessionId
      return publishHandle(events, agent, 'create')
    } },
    llm: { async resolveModelInfo() { return {} } },
    on: (...args: Parameters<Context['on']>) => events.on(...args),
    effect: (apply: () => Cleanup) => cleanup.push(apply()),
    get: (name: string) => name === 'agentPresets' ? presets : undefined,
    sessions: { async flush() { return true } },
    logger: { info() {}, warn() {} },
  } as unknown as Context, {
    provider: 'helper', agentPool: [a], agentEffort: 'high', digestModel: 'd', playerModel: 'p', toolEffort: 'high',
    fallbackRestMs: 60_000, permission: 'workspace-write', hiddenTools: [], workspaceTitle: 'world', callTimeoutMs: 100, maxTokens: 0,
  }, { ...DEFAULT_TEAM_OPTIONS, dir, workDir: join(dir, 'world'), initialAgents: 1 })

  // The first run stands in for a member created before the presets: its tools are installed at runtime,
  // and while it is busy it is not moved.
  fake.status = 'running'
  await (await mount()).team.start()
  assert.ok(registered.has('team_list'))
  assert.deepEqual(recomposed, [])
  await stopAll()
  assert.equal(registered.size, 0)

  fake.status = 'idle'
  events = new Context()
  await (await mount()).team.start()
  assert.equal(fake.held, 1, 'the move runs while the agent is held as maintenance')
  assert.deepEqual(recomposed, ['gamebot-member'])
  assert.deepEqual(appended.filter(([type]) => type === 'agent-preset/selected'), [['agent-preset/selected', { agentPreset: 'gamebot-member' }]])
  assert.equal(registered.size, 0, 'after the move the member uses the tools its preset carries')
})

test('dsh adapter forks at the current event, isolates the temporary reviewer and admits owner input to a resting fork', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-fork-host-'))
  const events = new Context()
  const route: ModelSelection = { provider: 'test', model: 'test-model' }
  const workspaces = new Map<string, string>()
  const agents = new Map<string, ReturnType<typeof makeAgent>>()
  const cleanup: Cleanup[] = []
  let flushed: Agent['session'] | undefined
  let forkArgs: CreateAgentOptions | undefined
  let primaryId = ''
  let forkId = ''
  let peerId = ''
  let reviewerId = ''
  let failFork = false
  const actions: string[] = []
  const parentEvents = Array.from({ length: 20 }, (_, seq) =>
    ({ type: 'team-fixture/event', seq, time: seq, data: { seq } } as unknown as SessionEvent))
  const parentCwd = join(dir, 'parent-cwd')
  let verdictToolTested = false
  const titles = new Map<string, string>()
  t.after(async () => {
    for (const stop of cleanup.reverse()) await stop()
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
      session: { header: { id, cwd }, seq: 18, append: (type: string, value: unknown) => policies.push([type, value]) },
      model: { current: () => route, select() {} },
      inbox: { nextStep: replayed, nextTurn: [], splice: (_where: string, _index: number, _count: number, messages: UserMessage[]) => replayed.push(...messages) },
      ctx: {
        on: events.on, systemPrompt: { section() { return () => {} } },
        tools: { register(definition: ToolDefinition) {
          tools.push(definition.name)
          definitions.set(definition.name, definition)
          return () => {}
        }, get(name: string) { return definitions.get(name) }, guard() { return () => {} },
          restrict(mask: unknown) { if (reviewer) assert.deepEqual(mask, { allow: [] }); return () => {} } },
      },
      inject() {}, async whenIdle() {}, cancel() {},
      steer() {
        if (!reviewer) return
        fake.status = 'running'
        queueMicrotask(() => { void play() })
        async function play() {
          const dispatch = agentEvents(events, agent)
          try {
            const tool = definitions.get('branch_verdict')!
            const exec = { agent, signal: new AbortController().signal } as ToolRunContext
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
    root: events, extend() { return this },
    on: events.on, effect: (apply: () => Cleanup) => cleanup.push(apply()),
    get: (service: string) => service === 'agentPresets' ? resolvedPreset : service === 'sessionTitle'
      ? { rename(session: { header: { id: string } }, title: string) { titles.set(session.header.id, title) } }
      : service === 'sessionQuery' ? { async observeSession(id: string) {
        assert.equal(id, primaryId)
        assert.equal(flushed, agents.get(primaryId)!.agent.session)
        return { header: { id, cwd: parentCwd }, events: parentEvents, projections: { values: { agentPreset: 'parent-preset' } },
          [Symbol.dispose]() { actions.push('observation released') } }
      } } : undefined,
    logger: { info() {}, warn() {} },
    llm: { async resolveModelInfo() { return {} } },
    sessions: { async flush(session: Agent['session']) { flushed = session; return true } },
    workspaceRegistry: {
      async create(cwd: string) {
        const workspaceId = String(workspaces.size + 1)
        workspaces.set(workspaceId, cwd)
        return { id: workspaceId, path: cwd, async attachSession(id: string) {
          actions.push(`attach:${workspaceId}:${id}`)
          if (failFork && id === forkId) throw new Error('attach failed')
        } }
      },
      async archiveSession(id: string, options: unknown) {
        assert.deepEqual(options, { stopActivity: true })
        actions.push(`archive:${id}`)
      },
    },
    agents: { get: (id: string) => agents.get(id)?.agent, async create(input: CreateAgentOptions) {
      const id = input.sessionId
      const reviewer = input.meta?.agentPreset === 'gamebot-player'
      if (reviewer) reviewerId = id
      else if (input.seed) { forkId = id; forkArgs = input }
      else if (primaryId) peerId = id
      else primaryId = id
      const agent = makeAgent(id, input.meta!.cwd!, reviewer)
      // The resting fork's inbox contains pending input, so the owner can still wake the same live agent.
      if (input.seed && !failFork) agent.replayed.push(createUserMessage({ content: [{ type: 'text', text: '旧输入' }], source: { kind: 'user' } }))
      agents.set(id, agent)
      return publishHandle(events, agent.agent, 'create', () => { actions.push(`dispose:${id}`) })
    } },
  } as unknown as Context
  const { team } = await mountTeam(ctx, {
    provider: 'test', agentPool: [route], agentEffort: 'high', digestModel: 'd', playerModel: 'p', toolEffort: 'high',
    fallbackRestMs: 60_000, permission: 'workspace-write', hiddenTools: [], workspaceTitle: 'world', callTimeoutMs: 100, maxTokens: 0,
  }, { ...DEFAULT_TEAM_OPTIONS, dir, workDir: join(dir, 'world'), initialAgents: 1 })
  await team.start()
  await team.checkNow()
  assert.match(await team.fork('a1', '渡口的旧铃'), /b1/)
  assert.deepEqual(forkArgs?.meta, { cwd: parentCwd, isSeeded: true, agentPreset: 'parent-preset' })
  assert.equal(forkArgs?.inheritedEventCount, 18)
  assert.deepEqual(forkArgs?.seed?.slice(0, 18), parentEvents.slice(0, 18))
  assert.deepEqual(forkArgs?.seed?.slice(18), [{ seq: 18, time: 17, type: 'session/end-seed', data: { inherited: true } }])
  assert.deepEqual(actions.slice(-2), ['observation released', `attach:1:${forkId}`])
  const fork = agents.get(forkId)!
  assert.ok(agents.get(primaryId)!.tools.includes('team_fork'))
  assert.ok(agents.get(primaryId)!.tools.includes('team_playtest'))
  assert.ok(fork.tools.includes('team_rest'))
  assert.ok(fork.tools.includes('team_playtest'))
  assert.ok(!fork.tools.includes('team_fork'))
  const signal = new AbortController().signal
  assert.ok(!fork.tools.includes('team_create_peer'))
  const primary = agents.get(primaryId)!
  const invite = primary.definitions.get('team_create_peer')!
  assert.match(String(await invite.execute({ brief: '写河对岸的村子' }, { agent: primary.agent, signal } as ToolRunContext)), /a2 已加入/)
  const peer = agents.get(peerId)!
  assert.ok(peer.tools.includes('team_create_peer') && peer.tools.includes('team_fork'))
  assert.ok(!peer.tools.includes('team_rest'))
  assert.equal(team.memberOfSession(peerId)?.id, 'a2')
  const rest = fork.definitions.get('team_rest')!
  assert.equal(await rest.execute({
    entry: '去渡口', destination: '独立', involves: '船夫',
    length: '短支线', route: '单线到底', pacing: '一次处理完', aftermath: '当场收束',
  }, { agent: fork.agent, signal } as ToolRunContext), BRANCH_TEXT.submitted)
  const restingFork = () => team.status().members.find(member => member.id === 'b1')!
  for (let index = 0; index < 400 && !restingFork().resting; index++) await sleep(5)
  assert.equal(restingFork().branchConclusion, 'passed')
  assert.equal(verdictToolTested, true)
  assert.match(readFileSync(join(dir, 'branch-reviews', 'b1', '1', 'transcript.txt'), 'utf8'), /在渡口把旧铃交给了船夫/)
  const reviewer = agents.get(reviewerId)!
  assert.equal(workspaces.get('2'), join(dir, 'branch-reviews'))
  assert.equal(titles.get(reviewerId), 'b1 · 第 1 次试玩')
  assert.deepEqual(reviewer.tools, ['branch_bench_help', 'branch_bench', 'branch_verdict'])
  assert.deepEqual(reviewer.policies[0], ['sandbox/mode', { mode: 'read-only' }])
  assert.equal(team.memberOfSession(reviewerId), undefined)
  assert.deepEqual(actions.slice(-2), [`archive:${reviewerId}`, `dispose:${reviewerId}`])
  await nextTick()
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
  failFork = true
  const parent = team.roster().find(member => member.id === 'a1')!
  await assert.rejects(teamHost(team).fork!(parent, { ...parent, id: 'failed-fork' }, signal), /attach failed/)
  assert.deepEqual(actions.slice(-3), [`attach:1:${forkId}`, `archive:${forkId}`, `dispose:${forkId}`])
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
    const exec = { agent, signal: t.signal } as ToolRunContext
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
    root: events, extend() { return this },
    on: events.on, effect() {}, logger: { warn() {} },
    sessions: { async flush() { retired.push('flush'); return true } },
    get: (name: string) => ({ agentPresets: resolvedPreset, sandbox, subprocess })[name as 'agentPresets' | 'sandbox' | 'subprocess'],
    workspaceRegistry: {
      async create(path: string) { return { id: 'workspace', path, sessionIds: [], async attachSession() {} } },
      async archiveSession(id: string, options: unknown) {
        assert.deepEqual(options, { stopActivity: true })
        assert.equal(dropped, true)
        assert.equal(exited, true)
        assert.ok(existsSync(join(dir, 'transcript.txt')))
        retired.push(id)
      },
      async delete(id: string) { retired.push(id); return true },
    },
    agents: { async create({ sessionId, meta }: CreateAgentOptions) {
      assert.equal(meta?.agentPreset, 'gamebot-player')
      session.header.id = sessionId
      Object.assign(agent, { id: sessionId })
      return publishHandle(events, agent, 'create', () => { retired.push('dispose') })
    } },
    // Also let the old source reach its cleanup, for the regression check.
    sessionController: { async create({ agentPreset }: { agentPreset: string }) {
      assert.equal(agentPreset, 'gamebot-player')
      return { sessionId: session.header.id }
    }, async resolveAgent() { return { agent } } },
  } as unknown as Context
  await runPlaytestPlayer(ctx, { dir, benchDir, worldDir, signal: t.signal, prompt: '试玩',
    async prepare(path) { assert.equal(path, players); prepared = true },
  }, model, 'medium')
  assert.equal(confined, true)
  assert.deepEqual([...tools.keys()], ['branch_bench_help', 'branch_bench', 'playtest_report'])
  assert.equal(await tools.get('branch_bench_help')!.execute({}, { agent, signal: t.signal } as ToolRunContext), '这个工具在这里不可用。')
  assert.equal(guardCheck.every(Boolean), true)
  assert.deepEqual(selected, { provider: model.provider, model: model.model, reasoningEffort: model.effort })
  assert.deepEqual(retired, [session.header.id, 'workspace', 'flush', 'dispose'])
  assert.equal(readFileSync(join(dir, 'report.md'), 'utf8'),
    (situation === 'played' ? '' : '玩家走不下去了。\n\n') + '把旧铃交给了船夫。')
  assert.match(readFileSync(join(dir, 'transcript.txt'), 'utf8'), /我已经走到了渡口/)
})

test('branch review grants its exclusive workspace before registration, while a cancelled member playtest never grants', async () => {
  for (const kind of ['playtest', 'branch'] as const) {
    const abort = new AbortController()
    const steps: string[] = []
    const ctx = {
      get: (name: string) => name === 'agentPresets' ? { async resolve(id: string) { return { id } } } : undefined,
      workspaceRegistry: {
        async create() { steps.push('workspace'); abort.abort(); return { id: 'workspace', sessionIds: [] } },
        async archiveSession() {}, async delete() { return true },
      },
      agents: { async create() { assert.fail('a cancelled player must not open a session') } },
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

async function memberSessions(t: import('node:test').TestContext, initialAgents = 1, savedMembers?: Member[]) {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-owned-member-'))
  const cwd = join(dir, 'world')
  const events = new Context()
  const cleanup: Cleanup[] = []
  const actions: string[] = []
  const routes = { provider: 'test', model: 'member' }
  const creations = new Map<string, CreateAgentOptions>()
  const idleChecks: string[] = []
  const missing = new Set<string>()
  const online = new Map<string, ReturnType<typeof makeAgent>>()
  const control = {
    failAttach: false,
    beforeResume: undefined as ((id: string) => Promise<void>) | undefined,
    beforeDispose: undefined as (() => Promise<void>) | undefined,
    beforeFlush: undefined as (() => Promise<void>) | undefined,
  }
  function makeAgent(id: string) {
    const restrictions = new Set<unknown>()
    const fake = {
      id, status: 'idle', session: { header: { id, cwd }, seq: 1, append() {} },
      inbox: {
        nextStep: [] as UserMessage[], nextTurn: [] as UserMessage[],
        splice(target: 'next-step' | 'next-turn', start: number, count: number, messages: UserMessage[]) {
          return (target === 'next-step' ? this.nextStep : this.nextTurn).splice(start, count, ...messages)
        },
      },
      model: { current: () => routes, select() {} },
      ctx: { on: events.on, systemPrompt: { section() { return () => {} } }, tools: {
        get: () => ({}),
        restrict(mask: unknown) { restrictions.add(mask); return () => { restrictions.delete(mask) } },
      } },
      steer({ content }: UserMessage) { actions.push(`deliver:${id}:${content[0]!.type === 'text' ? content[0]!.text : ''}`) },
      inject(input: UserMessage) {
        fake.inbox.nextStep.push(input)
        actions.push(`inject:${id}:${input.content[0]!.type === 'text' ? input.content[0]!.text : ''}`)
      },
      async whenIdle() { idleChecks.push(id) },
      cancel() { actions.push(`halt:${id}`) },
    }
    return { agent: fake as unknown as Agent, inbox: fake.inbox, restrictions }
  }

  async function open(id: string, source: 'create' | 'resume', setup?: CreateAgentOptions['setup']) {
    if (source === 'resume') await control.beforeResume?.(id)
    const fake = makeAgent(id)
    await setup?.(fake.agent.ctx, fake.agent)
    online.set(id, fake)
    actions.push(`${source}:${id}`)
    return publishHandle(events, fake.agent, source, async () => {
      actions.push(`disposing:${id}`)
      await control.beforeDispose?.()
      online.delete(id)
      actions.push(`disposed:${id}`)
    })
  }
  const pathname = join(dir, 'team')
  const observation: { values: { agentPreset?: string } } = { values: { agentPreset: 'recorded-preset' } }
  if (savedMembers) {
    mkdirSync(pathname, { recursive: true })
    writeFileSync(join(pathname, 'state.json'), JSON.stringify({ members: savedMembers, next: 2, nextBranch: 3, digests: {} }))
  }
  const ctx = {
    workspaceRegistry: {
      async create(path: string) { return { id: 'world', path, async attachSession(id: string) {
        actions.push(`attach:${id}`)
        if (control.failAttach) throw new Error('attach failed')
      } } },
      async archiveSession(id: string, options: unknown) {
        assert.deepEqual(options, { stopActivity: true })
        actions.push(`archive:${id}`)
      },
    },
    agents: {
      get: (id: string) => online.get(id)?.agent,
      create(options: CreateAgentOptions) {
        creations.set(options.sessionId, options)
        return open(options.sessionId, 'create', options.seed ? options.setup : undefined)
      },
      resume: ({ resumeSessionId, setup }: ResumeAgentOptions) => open(resumeSessionId, 'resume', setup),
    },
    // The old implementation can still start and halt normally in the regression check.
    sessionController: {
      async create() { const { agent } = await open(`legacy-${online.size + 1}`, 'create'); return { sessionId: agent.id } },
      async resolveAgent(id: string) { return { agent: online.get(id)!.agent } },
    },
    get(name: string) {
      if (name === 'agentPresets') return {
        ...resolvedPreset, composedPreset: () => 'gamebot-member',
        async mount(_scope: Context, preset: string) { actions.push(`mount:${preset}`) },
      }
      if (name === 'sessionQuery') return { async observeSession(id: string) {
        actions.push(`observe:${id}`)
        if (missing.has(id)) throw Object.assign(new Error('no such session'), { code: 'SESSION_QUERY_SESSION_NOT_FOUND' })
        const events = [{ seq: 0, time: 0, type: 'fixture/input', data: {} }]
        return { header: { id, cwd }, events, projections: observation, [Symbol.dispose]() { actions.push(`unobserve:${id}`) } }
      } }
    },
    sessions: { async flush(session: Agent['session']) {
      actions.push(`flush:${session.header.id}`)
      await control.beforeFlush?.()
      return true
    } },
    root: events, extend() { return this },
    on: events.on, effect: (apply: () => Cleanup) => cleanup.push(apply()),
    logger: { info() {}, warn() {} },
    llm: { async resolveModelInfo() { return {} } },
  } as unknown as Context
  const { team } = await mountTeam(ctx, {
    provider: 'test', agentPool: [routes], agentEffort: 'high', digestModel: 'd', playerModel: 'p', toolEffort: 'high',
    fallbackRestMs: 60_000, permission: 'workspace-write', hiddenTools: [], workspaceTitle: 'world', callTimeoutMs: 100, maxTokens: 0,
  }, { ...DEFAULT_TEAM_OPTIONS, dir: pathname, workDir: cwd, initialAgents })
  const unload = async () => { for (const stop of cleanup.splice(0).reverse()) await stop() }
  t.after(async () => {
    await unload()
    rmSync(dir, { recursive: true, force: true })
  })
  async function webAgent(id: string) {
    const fake = makeAgent(id)
    online.set(id, fake)
    await agentEvents(events, fake.agent).serial('agent/created', { source: 'resume' })
    return fake.agent
  }
  return { team, host: teamHost(team), online, actions, unload, control, webAgent, idleChecks, creations, observation, missing, events, routes }
}

const inboxMessage = (text: string) => createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })
const nextTick = () => new Promise<void>(resolve => setImmediate(resolve))

test('stopping a team releases each owned member after halt and delivery resumes it', async t => {
  const { team, host, online, actions } = await memberSessions(t, 2)
  await team.start()
  await nextTick()
  const roster = team.roster()
  assert.equal(roster.length, 2)
  const member = roster[0]!
  const original = online.get(member.session)
  team.stop()
  await nextTick()
  for (const { session } of roster) {
    const halt = actions.indexOf(`halt:${session}`)
    const flush = actions.indexOf(`flush:${session}`)
    const unload = actions.indexOf(`disposed:${session}`)
    assert.ok(halt >= 0 && halt < flush && flush < unload, `expected halt, flush and disposal for ${session}`)
  }
  assert.equal(online.size, 0)
  assert.equal(host.state(member), 'idle')
  host.deliver(member, '新消息')
  await nextTick()
  assert.notEqual(online.get(member.session), original)
  assert.deepEqual(actions.slice(-5), [
    `observe:${member.session}`, `unobserve:${member.session}`, 'mount:recorded-preset', `resume:${member.session}`,
    `deliver:${member.session}:新消息`,
  ])
})

test('release and delivery serialize while the old member unloads', async t => {
  const { team, host, online, actions, control } = await memberSessions(t)
  await team.start()
  await nextTick()
  const member = team.roster()[0]!
  const original = online.get(member.session)
  const entered = Promise.withResolvers<void>()
  const proceed = Promise.withResolvers<void>()
  control.beforeDispose = async () => { entered.resolve(); await proceed.promise }
  const released = host.release!(member)
  try {
    host.deliver(member, '同时投递')
    await entered.promise
    assert.equal(actions.some(action => action.endsWith(':同时投递')), false)
  } finally { proceed.resolve() }
  await released
  await nextTick()
  const disposed = actions.indexOf(`disposed:${member.session}`)
  const resumed = actions.indexOf(`resume:${member.session}`)
  const delivered = actions.indexOf(`deliver:${member.session}:同时投递`)
  assert.ok(disposed >= 0 && disposed < resumed && resumed < delivered)
  assert.ok(online.has(member.session))
  assert.notEqual(online.get(member.session), original)
})

test('release leaves borrowed web agents and pending inbox input in place', async t => {
  const { team, host, online, actions, webAgent, control } = await memberSessions(t)
  await team.start()
  const member = team.roster()[0]!
  const owned = online.get(member.session)!
  owned.inbox.nextTurn.push(inboxMessage('queued followup'))
  await host.release!(member)
  assert.equal(online.get(member.session), owned)
  assert.equal(actions.includes(`flush:${member.session}`), false)

  owned.inbox.nextTurn.length = 0
  control.beforeFlush = async () => { owned.inbox.nextStep.push(inboxMessage('arrived while flushing')) }
  await host.release!(member)
  assert.equal(online.get(member.session), owned)
  assert.equal(actions.includes(`disposed:${member.session}`), false)

  control.beforeFlush = undefined
  owned.inbox.nextStep.length = 0
  await host.release!(member)
  const borrowed: Member = { ...member, session: 'web-session' }
  const web = await webAgent(borrowed.session)
  assert.equal(await host.revive(borrowed), true)
  await host.release!(borrowed)
  assert.equal(online.get(borrowed.session)?.agent, web)
  assert.equal(actions.some(action => action.includes(borrowed.session)), false)
})

test('member create failure archives before unloading, and plugin teardown awaits all owned handles', async t => {
  const { team, host, online, actions, unload, control } = await memberSessions(t, 2)
  control.failAttach = true
  await assert.rejects(host.create('unattached'), /attach failed/)
  const id = actions[0]!.slice('create:'.length)
  assert.deepEqual(actions, [`create:${id}`, `attach:${id}`, `archive:${id}`, `flush:${id}`, `disposing:${id}`, `disposed:${id}`])
  control.failAttach = false
  await team.start()
  const ids = team.roster().map(member => member.session)
  const proceed = Promise.withResolvers<void>()
  control.beforeDispose = () => proceed.promise
  const closing = unload()
  try {
    await nextTick()
    assert.equal(online.size, 2)
    for (const id of ids) assert.ok(actions.includes(`disposing:${id}`))
  } finally { proceed.resolve() }
  await closing
  assert.equal(online.size, 0)
  for (const id of ids) assert.ok(actions.includes(`disposed:${id}`))
})

test('member release retains the pre-step gate and tool restrictions while flushing', async t => {
  const { team, host, online, control, events, routes } = await memberSessions(t)
  await team.start()
  await nextTick()
  const member = team.roster()[0]!
  const owned = online.get(member.session)!
  const activeRestrictions = [...owned.restrictions]
  assert.ok(activeRestrictions.length > 0)
  t.mock.method(team, 'canStep', () => false)
  const entered = Promise.withResolvers<void>()
  const proceed = Promise.withResolvers<void>()
  control.beforeFlush = async () => { entered.resolve(); await proceed.promise }
  const release = host.release!(member)
  try {
    await entered.promise
    const result = await agentEvents(events, owned.agent).waterfall('agent/pre-step', {
      turn: 1, step: 1, signal: t.signal, messages: [], modelSelection: routes,
    }, async () => ({ kind: 'enter', messages: [] }))
    assert.equal(result.kind, 'reject')
    assert.deepEqual([...owned.restrictions], activeRestrictions)
  } finally {
    proceed.resolve()
    await release
  }
  assert.equal(online.has(member.session), false)
  assert.equal(owned.restrictions.size, 0)
})

for (const kind of ['deliver', 'sendDurable'] as const) {
  test(`stop keeps a queued ${kind} in the inbox without waking the member`, async t => {
    const { team, host, online, actions } = await memberSessions(t)
    await team.start()
    await nextTick()
    const member = team.roster()[0]!
    const message = '停队前刚发出的消息'
    const sent = kind === 'deliver' ? host.deliver(member, message) : host.sendDurable!(member, message, true, t.signal)
    team.stop()
    await sent
    await host.release!(member)
    const inbox = online.get(member.session)?.inbox.nextStep
    assert.equal(actions.includes(`deliver:${member.session}:${message}`), false)
    assert.equal(actions.includes(`inject:${member.session}:${message}`), true)
    assert.ok(inbox?.some(input => input.content[0]?.type === 'text' && input.content[0].text === message))
  })
}

test('stop covers members whose resume is still in flight', async t => {
  const { team, host, online, actions, control, idleChecks } = await memberSessions(t, 2)
  await team.start()
  await nextTick()
  const [receiving, reviving] = team.roster()
  await Promise.all([host.release!(receiving!), host.release!(reviving!)])
  idleChecks.length = 0
  const entered = Promise.withResolvers<void>()
  const proceed = Promise.withResolvers<void>()
  const resumes = new Set<string>()
  control.beforeResume = async id => {
    resumes.add(id)
    if (resumes.size === 2) entered.resolve()
    await proceed.promise
  }
  const message = '恢复中收到的消息'
  host.deliver(receiving!, message)
  const revive = host.revive(reviving!)
  try {
    await entered.promise
    assert.equal(online.size, 0)
    team.stop()
  } finally { proceed.resolve() }
  await revive
  await nextTick()
  assert.equal(actions.includes(`deliver:${receiving!.session}:${message}`), false)
  assert.ok(actions.includes(`inject:${receiving!.session}:${message}`))
  assert.ok(idleChecks.includes(receiving!.session), 'stop also attempts release of the member with queued input')
  assert.equal(online.has(receiving!.session), true, 'queued input keeps the owned agent available')
  assert.ok(actions.lastIndexOf(`disposed:${reviving!.session}`) > actions.lastIndexOf(`resume:${reviving!.session}`))
  assert.equal(online.has(reviving!.session), false)
})

test('starting the team checks resting conversations without loading them', async t => {
  const born = new Date().toISOString()
  const awake: Member = { id: 'a1', session: 'main-session', born }
  const resting: Member = { id: 'b1', session: 'resting-session', born, parent: 'a1', branch: { id: 'b1', brief: '渡口', state: 'resting' } }
  const missingFork: Member = { id: 'b2', session: 'missing-session', born, parent: 'a1', branch: { id: 'b2', brief: '旧铃', state: 'failed' } }
  const { team, online, actions, missing } = await memberSessions(t, 1, [awake, resting, missingFork])
  missing.add(missingFork.session)
  await team.start()
  assert.ok(actions.includes(`resume:${awake.session}`))
  assert.deepEqual(actions.filter(action => action.endsWith(`:${resting.session}`)), [
    `observe:${resting.session}`, `unobserve:${resting.session}`,
  ])
  assert.ok(actions.includes(`observe:${missingFork.session}`))
  assert.deepEqual([...online.keys()], [awake.session])
  assert.equal(team.memberOfSession(resting.session)?.id, resting.id)
  assert.equal(team.memberOfSession(missingFork.session), undefined)
  assert.match(team.status().log.join('\n'), /b2 left the team: its conversation no longer exists/)

  team.tell('主人', 'b1', '醒来看看渡口。')
  await nextTick()
  assert.ok(online.has(resting.session))
  assert.ok(actions.includes(`resume:${resting.session}`))
})

test('fork records the selected default preset when the parent has no preset in its history', async t => {
  const { team, creations, observation, actions } = await memberSessions(t)
  await team.start()
  observation.values.agentPreset = undefined
  assert.match(await team.fork('a1', '看看渡口'), /b1/)
  const child = team.roster().find(member => member.id === 'b1')!
  assert.ok(actions.includes('mount:standard'))
  assert.equal(creations.get(child.session)?.meta?.agentPreset, 'standard')
})
