/*
 * 验证队伍 dsh 适配器、渠道分配、独立邀请、审读写入边界和预检故障传递。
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
import { runBranchReviewer } from '../src/dsh/branch_reviewer.ts'
import { DEFAULT_TEAM_OPTIONS, type Member, type Team, type TeamHost } from '../src/team/index.ts'
import { BRANCH_TEXT, charter } from '../src/team/prompts.ts'
import { openRoleModels } from '../src/team/role_models.ts'

import { publishHandle } from './agent_fixture.ts'

const resolvedPreset = { async resolve(id?: string) { return { id: id ?? 'standard' } }, async mount() {} }
const teamHost = (team: Team) => (team as unknown as { host: TeamHost }).host
type Cleanup = () => void | Promise<void>

test('member requests keep their channel and fail over at the next boundary without a route notice', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-team-host-'))
  const events = new Context()
  let clock = Date.now()
  t.mock.method(Date, 'now', () => clock)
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
  const capture = t.mock.method(mounted.team, 'deferredToolMessages', (id: string) => {
    assert.equal(id, 'a1')
    return () => '等待期间的消息'
  })
  const fileCall = { name: 'read', agent, signal } as ToolRunContext
  const fileResult = { isError: false as const, value: 17, content: [{ type: 'text' as const, text: '文件内容' }] }
  await events.waterfall('tools/execute', fileCall, async () => fileResult)
  assert.deepEqual(await events.waterfall('tools/post-execute', fileCall, fileResult, async () => ({ kind: 'accept' as const })), {
    kind: 'accept', content: [...fileResult.content, { type: 'text', text: '等待期间的消息' }],
  })
  capture.mock.restore()
  assert.ok(charterText.endsWith('team_wait 最多等 13 分钟；player_reaction 一次最多问 7 次；team_playtest 一次最多派 4 位玩家。'))
  assert.deepEqual(masks[0], { deny: ['list_subagent_models'] })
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
  const reordered = await request('POST', 'models', { models: [b, a] })
  assert.equal(reordered.status, 200)
  assert.deepEqual(reordered.data.assignments, { a1: a })
  assert.deepEqual(await dispatch.waterfall('agent/pre-step', { ...step, modelSelection: b }, enter), { kind: 'reject' })
  assert.deepEqual(queued.splice(0), [message])
  assert.equal(selected.provider, a.provider)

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

  const lastRouteStep = { ...refusedStep, step: refusedStep.step + 1 }
  assert.deepEqual(await dispatch.waterfall('agent/pre-step', { ...lastRouteStep, modelSelection: c }, enter), await enter())
  await dispatch.waterfall('agent/request-error', {
    ...lastRouteStep, provider: c.provider, failure: { code: 'RATE_LIMIT', message: '429' }, retryPolicy: undefined,
  }, async () => ({ kind: 'retry' }))
  await mounted.team.checkLimits()
  assert.equal(mounted.team.status().running, true)
  const onCooldown = (await request('GET', 'models')).data
  assert.deepEqual(onCooldown.assignments, { a1: c })
  assert.deepEqual(onCooldown.models.map((model: { status: string }) => model.status), ['blocked', 'resting', 'resting'])
  clock += 60_000
  const recovered = (await request('GET', 'models')).data
  assert.deepEqual(recovered.models.map((model: { status: string }) => model.status), ['blocked', 'available', 'available'])
  assert.deepEqual(recovered.assignments, { a1: c })

  await request('POST', 'stop')
  assert.equal((await request('POST', 'check')).status, 404)
  assert.equal((await request('POST', 'review')).status, 404)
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

test('dsh adapter invites an independent member and isolates its branch reviewer', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-branch-host-'))
  const events = new Context()
  const route: ModelSelection = { provider: 'test', model: 'test-model' }
  const workspaces = new Map<string, string>()
  const agents = new Map<string, ReturnType<typeof makeAgent>>()
  const cleanup: Cleanup[] = []
  let primaryId = ''
  let peerId = ''
  let reviewerId = ''
  const actions: string[] = []
  let verdictToolTested = false
  const titles = new Map<string, string>()
  t.after(async () => {
    for (const stop of cleanup.reverse()) await stop()
    const target = realpathSync(dir)
    assert.equal(dirname(target), realpathSync(tmpdir()))
    assert.match(basename(target), /^gamebot-branch-host-/)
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
          restrict(mask: unknown) { if (reviewer) assert.ok((mask as { deny: string[] }).deny); return () => {} } },
      },
      inject() {}, async whenIdle() {}, cancel() {},
      steer() {
        if (!reviewer) return
        fake.status = 'running'
        queueMicrotask(() => { void play() })
        async function play() {
          const dispatch = agentEvents(events, agent)
          try {
            const tool = definitions.get('player_finish')!
            const exec = { agent, signal: new AbortController().signal } as ToolRunContext
            const branchId = titles.get(id)!.split(' ')[0]
            const numbered = /第 (\d+) 次/.exec(titles.get(id)!)?.[1] ?? '1'
            const verdict = { walkable: true, complete: true, rich: true, text: '读完内容。',
              observation: JSON.stringify({ route: { seed: 1, actions: [{ choice: 'done' }] }, text: '过河后船靠岸了。' }) }
            const item = (choice: string, text: string) => JSON.stringify({ text, route: { seed: 1, actions: [] },
              action: { choice }, expected: '有回应', observed: '没有回应' })
            if (branchId === 'b1' && numbered === '1') {
              assert.match(String(await tool.execute({ ...verdict, complete: false }, exec)), /验收未完成/)
              assert.match(String(await tool.execute({ ...verdict, hard: [item('bad', '不成立')] }, exec)), /不能重放/)
              assert.match(String(await tool.execute({ ...verdict, complete: false, hard: [item('old', '旧硬伤')], notes: '第一次笔记。' }, exec)), /已提交/)
            } else if (branchId === 'b1') {
              assert.match(String(await tool.execute({ ...verdict, hard: [item('side', '岔路待补')], resolved: ['r1-h1 旧走法现在有回应'] }, exec)), /已提交/)
            } else {
              assert.match(String(await tool.execute(verdict, exec)), /验收未完成.*effectEvidence/)
              const evidence = { choice: 'done', write: 'fact:bell_returned', reader: '船夫靠岸时的反应' }
              assert.match(String(await tool.execute({ ...verdict, effectEvidence: JSON.stringify({
                ...evidence, route: { seed: 1, actions: [{ choice: 'other' }] },
              }) }, exec)), /没有执行所指的选择/)
              const effectEvidence = JSON.stringify({ ...evidence, route: { seed: 1, actions: [{ choice: 'done' }] } })
              assert.match(String(await tool.execute({ ...verdict, effectEvidence }, exec)), /已提交/)
            }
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
  const sandbox = { async confine(argv: string[]) { return { argv: ['sandbox', ...argv] } } }
  const notesGrants: string[] = []
  const subprocess = { spawn({ argv }: { argv: string[] }) {
    assert.equal(argv[0], 'sandbox')
    const command = argv.at(-3), input = JSON.parse(readFileSync(argv.at(-1)!.slice(1), 'utf8'))
    const unavailable = command === 'preflight' && input.startId === 'broken'
    const badContent = command === 'preflight' && input.startId === 'bad-content'
    const insufficient = input.startId === 'insufficient'
    const result = command === 'verify' ? input.routes.map((entry: { route?: { actions: Array<{ choice: string }> }; action?: { choice: string } }) =>
      entry.action?.choice === 'bad' ? { error: '选项消失' } :
        { route: entry.route ?? entry, mainId: entry.action?.choice === 'side' ? 'other-menu' : 'proof' }) : {
      endings: true, gates: !insufficient, meaningful: !insufficient, search: 'witness', mainRoute: { seed: 1, actions: [{ choice: 'old' }] },
      proof: [{ mainId: 'proof' }],
    }
    return {
      done: Promise.resolve({ exitCode: badContent ? 5 : unavailable ? 4 : 0 }),
      collected: { stdout: { readFrom: () => ({ text: JSON.stringify(result) }) },
        stderr: { readFrom: () => ({ text: badContent ? 'move 缺少去向 to'
          : unavailable ? '起点 broken 第 1 步：选项已不可选。 当时选项：去河边' : '' }) } },
      terminate() {}, async waitForExit() { return true },
    }
  } }
  const ctx = {
    root: events, extend() { return this },
    on: events.on, effect: (apply: () => Cleanup) => cleanup.push(apply()),
    get: (service: string) => service === 'sandbox' ? sandbox : service === 'subprocess' ? subprocess
      : service === 'sandboxPolicy' ? { registerWritableRoot(_session: unknown, root: string) { notesGrants.push(root); return () => {} } }
      : service === 'agentPresets' ? resolvedPreset : service === 'sessionTitle'
      ? { rename(session: { header: { id: string } }, title: string) { titles.set(session.header.id, title) } }
      : undefined,
    logger: { info() {}, warn() {} },
    llm: { async resolveModelInfo() { return {} } },
    sessions: { async flush() { return true } },
    workspaceRegistry: {
      async create(cwd: string) {
        const workspaceId = String(workspaces.size + 1)
        workspaces.set(workspaceId, cwd)
        return { id: workspaceId, path: cwd, async attachSession(id: string) {
          actions.push(`attach:${workspaceId}:${id}`)
        } }
      },
      async archiveSession(id: string, options: unknown) {
        assert.deepEqual(options, { stopActivity: true })
        actions.push(`archive:${id}`)
      },
    },
    agents: { get: (id: string) => agents.get(id)?.agent, async create(input: CreateAgentOptions) {
      const id = input.sessionId
      const reviewer = Boolean(peerId)
      assert.equal(input.meta?.cwd, join(dir, 'world'))
      assert.equal(input.seed, undefined)
      if (reviewer) reviewerId = id
      else if (primaryId) peerId = id
      else primaryId = id
      const agent = makeAgent(id, input.meta!.cwd!, reviewer)
      agents.set(id, agent)
      return publishHandle(events, agent.agent, 'create', () => { actions.push(`dispose:${id}`) })
    } },
  } as unknown as Context
  const { team } = await mountTeam(ctx, {
    provider: 'test', agentPool: [route], agentEffort: 'high', digestModel: 'd', playerModel: 'p', toolEffort: 'high',
    fallbackRestMs: 60_000, permission: 'workspace-write', hiddenTools: [], workspaceTitle: 'world', callTimeoutMs: 100, maxTokens: 0,
  }, { ...DEFAULT_TEAM_OPTIONS, dir, workDir: join(dir, 'world'), initialAgents: 1 })
  await team.start()
  t.mock.method(team as unknown as { samplePassed(): boolean }, 'samplePassed', () => true)
  const starts = join(dir, 'world/records/starts')
  mkdirSync(starts, { recursive: true })
  const routeStart = { author: 'a2', name: '渡口', why: '看渡口', expect: '在渡口。', seed: 1 }
  for (const id of ['dock', 'broken', 'insufficient', 'finish', 'bad-content']) writeFileSync(join(starts, id + '.json'),
    JSON.stringify({ ...routeStart, actions: id === 'finish' ? [{ choice: 'done' }] : [] }))
  await team.checkNow()
  const signal = t.signal
  const primary = agents.get(primaryId)!
  const invite = primary.definitions.get('team_create_peer')!
  assert.match(String(await invite.execute({ brief: '写河对岸的村子', character: '老船夫' }, { agent: primary.agent, signal } as ToolRunContext)), /a2 已加入/)
  const peer = agents.get(peerId)!
  writeFileSync(join(dir, 'world/records/outlines/a2.json'), JSON.stringify({ next: [], blocks: ['dock', 'broken', 'insufficient', 'bad-content'].map(id => ({
    id: 'branch:' + id, kind: 'branch', owner: 'a2', title: '渡口的旧铃',
    bones: { start: '船夫丢了旧铃', turn: '有人见到旧铃', ends: [{ choice: '归还', result: '船夫收下了' }] },
    progress: '已写', missing: '验收', links: [],
  })) }))
  for (const member of [primary, peer]) {
    assert.ok(member.tools.includes('team_create_peer'))
    assert.ok(member.tools.includes('team_submit_branch'))
    assert.ok(member.tools.includes('team_playtest'))
    assert.ok(!member.tools.includes('team_fork') && !member.tools.includes('team_rest'))
  }
  assert.equal(team.memberOfSession(peerId)?.character, '老船夫')
  const submit = peer.definitions.get('team_submit_branch')!
  assert.match(String(await submit.execute({
    title: '未走完', startId: 'dock', proofId: 'missing', blockId: 'branch:dock', entry: '去渡口', destination: '独立',
    involves: '船夫', length: '短支线', route: '单线到底', pacing: '一次处理完', aftermath: '当场收束',
  }, { agent: peer.agent, signal } as ToolRunContext)), /实走记录未通过.*team_playtest/)
  assert.match(String(await submit.execute({
    title: '渡口的旧铃', startId: 'dock', proofId: 'finish', blockId: 'branch:dock', entry: '去渡口', destination: '独立', involves: '船夫',
    length: '短支线', route: '单线到底', pacing: '一次处理完', aftermath: '当场收束',
  }, { agent: peer.agent, signal } as ToolRunContext)), /支线 b1 已提交/)
  for (let index = 0; index < 400 && team.status().queue.length; index++) await sleep(5)
  assert.deepEqual(team.status().branches.map(({ id, memberId, conclusion }) => [id, memberId, conclusion]),
    [['b1', 'a2', 'failed']])
  assert.equal(team.status().branches[0]?.verdict?.complete, false)
  assert.equal(team.canStep(peerId), true)
  assert.equal(verdictToolTested, true)
  assert.match(readFileSync(join(dir, 'branch-reviews', 'b1', '1', 'transcript.txt'), 'utf8'), /只看不改，临时文件放自己的目录/)
  const notes = join(dir, 'world/records/reviews')
  assert.ok(existsSync(notes))
  assert.deepEqual(notesGrants, [])
  assert.match(readFileSync(join(dir, 'branch-reviews/b1/1/transcript.txt'), 'utf8'), /player_finish 的 notes.*b1-1\.md/)
  assert.equal(readFileSync(join(notes, 'b1-1.md'), 'utf8'), '第一次笔记。')
  const reviewer = agents.get(reviewerId)!
  assert.deepEqual([...workspaces.values()], [join(dir, 'world')])
  assert.equal(titles.get(reviewerId), 'b1 · 第 1 次试玩')
  assert.deepEqual(reviewer.tools, ['team_tell', 'player_finish'])
  assert.deepEqual(reviewer.policies[0], ['sandbox/mode', { mode: 'workspace-write' }])
  assert.equal(team.memberOfSession(reviewerId), undefined)
  assert.ok(actions.includes(`dispose:${reviewerId}`))
  assert.match(String(await submit.execute({ branchId: 'b1', title: '渡口的旧铃', startId: 'dock', proofId: 'finish', blockId: 'branch:dock',
    entry: '去渡口', destination: '独立', involves: '船夫', length: '短支线', route: '单线到底', pacing: '一次处理完', aftermath: '当场收束',
  }, { agent: peer.agent, signal } as ToolRunContext)), /支线 b1 已提交/)
  for (let index = 0; index < 400 && team.status().queue.length; index++) await sleep(5)
  const approved = team.status().branches.find(row => row.id === 'b1')!
  const recheck = readFileSync(join(dir, 'branch-reviews/b1/2/transcript.txt'), 'utf8')
  assert.match(recheck, /b1-2\.md/)
  assert.match(recheck, /以前的笔记在.*b1-\*\.md/)
  assert.ok(!existsSync(join(dir, 'branch-reviews/b1/2/world/records/reviews/b1-1.md')))
  assert.equal(readFileSync(join(notes, 'b1-1.md'), 'utf8'), '第一次笔记。')
  assert.equal(approved.conclusion, 'passed')
  assert.deepEqual(approved.verdict?.issues?.map(row => [row.id, row.required]), [['r2-h1', false]])
  assert.equal(approved.pendingIssues?.[0]?.text, '岔路待补')
  assert.equal(approved.pendingIssues?.[0]?.pendingId, 'b1:r2-h1')
  assert.match(readFileSync(join(dir, 'world/records/branches.md'), 'utf8'), /岔路待补/)
  assert.doesNotMatch(readFileSync(join(dir, 'world/records/outlines/a2.json'), 'utf8'), /岔路待补/)
  const reviewersBefore = agents.size
  assert.match(String(await submit.execute({
    title: '另一条路', startId: 'broken', proofId: 'finish', blockId: 'branch:broken', entry: '经河边', destination: '独立', involves: '船夫',
    length: '短支线', route: '单线到底', pacing: '一次处理完', aftermath: '当场收束',
  }, { agent: peer.agent, signal } as ToolRunContext)), /支线 b2 已提交/)
  for (let index = 0; index < 400 && team.status().queue.length; index++) await sleep(5)
  const rejected = team.status().branches.find(row => row.id === 'b2')
  assert.equal(rejected?.conclusion, 'failed')
  assert.match(rejected.verdict?.notes ?? '', /第 1 步.*去河边/)
  assert.equal(rejected.attempts, 1)
  assert.equal(agents.size, reviewersBefore)
  assert.match(String(await submit.execute({
    title: '缺少后续变化', startId: 'insufficient', proofId: 'finish', blockId: 'branch:insufficient', entry: '去渡口', destination: '独立',
    involves: '船夫', length: '标准支线', route: '单线到底', pacing: '一次处理完', aftermath: '当场收束',
  }, { agent: peer.agent, signal } as ToolRunContext)), /支线 b3 已提交/)
  for (let index = 0; index < 400 && team.status().queue.length; index++) await sleep(5)
  const insufficient = team.status().branches.find(row => row.id === 'b3')
  assert.equal(insufficient?.conclusion, 'passed')
  assert.deepEqual(insufficient?.verdict?.issues, [])
  assert.match(insufficient?.verdict?.effectEvidence?.text ?? '', /fact:bell_returned.*船夫靠岸时的反应/)
  const hintFile = JSON.parse(readFileSync(join(dir, 'branch-reviews/b3/1/review.json'), 'utf8'))
  assert.equal(hintFile.preflightHints.length, 2)
  const sessionsBeforeContentError = agents.size
  assert.match(String(await submit.execute({
    title: '有错的渡口', startId: 'bad-content', proofId: 'finish', blockId: 'branch:bad-content', entry: '去渡口', destination: '独立',
    involves: '船夫', length: '短支线', route: '单线到底', pacing: '一次处理完', aftermath: '当场收束',
  }, { agent: peer.agent, signal } as ToolRunContext)), /支线 b4 已提交/)
  for (let index = 0; index < 400 && team.status().queue.length; index++) await sleep(5)
  const badContent = team.status().branches.find(row => row.id === 'b4')
  assert.equal(badContent?.conclusion, 'unavailable')
  assert.equal(badContent.attempts, 0)
  assert.equal(agents.size, sessionsBeforeContentError)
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

async function memberSessions(t: import('node:test').TestContext, initialAgents = 1, savedMembers?: Member[], savedQueue?: unknown[]) {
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
    beforeObserve: undefined as (() => void) | undefined,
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
    writeFileSync(join(pathname, 'state.json'), JSON.stringify({ members: savedMembers, next: 2, nextBranch: 3, digests: {}, queue: savedQueue }))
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
        control.beforeObserve?.()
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
  const { team, writeModels } = await mountTeam(ctx, {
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
  return { team, host: teamHost(team), online, actions, unload, control, webAgent, idleChecks, creations, observation, missing, events, routes, writeModels }
}

const inboxMessage = (text: string) => createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })
const nextTick = () => new Promise<void>(resolve => setImmediate(resolve))

test('concurrent invitations balance Magpie upstreams and keep the inviter on its original route', async t => {
  const { team, writeModels } = await memberSessions(t)
  const go = { provider: 'magpie', model: 'opencode-go/deepseek-v4.1-flash' }
  const goGlm = { provider: 'magpie', model: 'opencode-go/glm-5.3' }
  const anzhiyu = { provider: 'magpie', model: 'anzhiyu/deepseek-v4.1-flash-1017' }
  await writeModels({ models: [go] })
  await team.start()
  t.mock.method(team as unknown as { samplePassed(): boolean }, 'samplePassed', () => true)
  await writeModels({ models: [goGlm, go, anzhiyu] })

  const invited = await Promise.all([team.createPeer('a1', '探索渡口'), team.createPeer('a1', '探索市集')])
  assert.match(invited[0]!, /a2 已加入/)
  assert.match(invited[1]!, /a3 已加入/)
  const members = team.status().members
  assert.equal(members.find(({ id }) => id === 'a1')?.model, go.model)
  assert.deepEqual(members.filter(({ id }) => id !== 'a1').map(({ model }) => model).sort(), [anzhiyu.model, goGlm.model])
})

test('the maintainer cannot wait, keeps unread input and reloads on a named message', async t => {
  const born = new Date().toISOString()
  const id = 'session-maintainer'
  const { team, online, actions, host } = await memberSessions(t, 1, [
    { id: 'maintainer', session: id, born }, { id: 'a1', session: 'session-author', born },
  ])
  assert.doesNotMatch(charter('maintainer', DEFAULT_TEAM_OPTIONS), /team_wait/)
  await team.start()
  team.tell('a1', 'maintainer', '请先核对接口')
  for (let i = 0; i < 100 && !actions.some(action => action.includes('请先核对接口')); i++) await nextTick()
  const first = online.get(id)!
  assert.ok(first)
  assert.ok([...first.restrictions].some(mask => (mask as { deny?: string[] }).deny?.includes('team_wait')))
  assert.match(await team.wait('maintainer', 'all', 1, t.signal), /结束这一轮/)
  first.inbox.nextTurn.push(inboxMessage('还有未读'))
  team.onState(id, 'idle')
  await nextTick()
  assert.equal(online.get(id), first)
  first.inbox.nextTurn.length = 0
  team.onState(id, 'idle')
  for (let i = 0; i < 100 && online.has(id); i++) await nextTick()
  assert.equal(online.has(id), false)
  assert.equal(host.online?.(team.roster().find(row => row.id === 'maintainer')!), false)
  team.tell('a1', 'maintainer', '请再核对接口')
  for (let i = 0; i < 100 && !actions.some(action => action.includes('请再核对接口')); i++) await nextTick()
  assert.notEqual(online.get(id), first)
  assert.ok(actions.some(action => action.startsWith(`deliver:${id}:`) && action.includes('请再核对接口')))
})

test('the dsh host confirms storage deletion without mistaking unload or a query failure for it', async t => {
  const { team, host, online, actions, missing, control } = await memberSessions(t)
  await team.start()
  const member = team.roster()[0]!
  await host.release!(member)
  assert.equal(online.has(member.session), false)

  control.beforeObserve = () => { throw new Error('temporary query failure') }
  await assert.rejects(host.revive(member), /temporary query failure/)
  assert.equal(host.state(member), 'idle')
  await team.checkLimits()
  assert.equal(team.status().awake, 1)

  control.beforeObserve = undefined
  await team.checkLimits()
  assert.ok(actions.includes(`unobserve:${member.session}`))
  assert.equal(team.status().awake, 1)

  missing.add(member.session)
  await team.checkLimits()
  assert.equal(team.memberOfSession(member.session), undefined)
  assert.equal(team.status().awake, 0)
  assert.equal(online.has(member.session), false)
})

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

test('starting the team ignores legacy branch members, reviews and wakes', async t => {
  const born = new Date().toISOString()
  const awake = { id: 'a1', session: 'main-session', born, branch: { broken: true } }
  const legacy = { id: 'b1', session: 'legacy-session', born, parent: 'a1', branch: { state: 'resting' } }
  const { team, online, actions } = await memberSessions(t, 1, [awake, legacy], [
    { kind: 'branchReview', memberId: 'b1', submission: { entry: '去渡口' }, failures: 0 },
    { kind: 'wake', memberId: 'b1', messages: ['旧反馈'] },
  ])
  await team.start()
  assert.ok(actions.includes(`resume:${awake.session}`))
  assert.deepEqual([...online.keys()], [awake.session])
  assert.equal(team.memberOfSession(legacy.session), undefined)
  assert.equal(Object.hasOwn(team.roster()[0]!, 'branch'), false)
  assert.deepEqual(team.status().branches, [])
  assert.deepEqual(team.status().queue, [])
})
