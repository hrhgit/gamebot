/*
 * 验证 dsh 会话预设、工具隔离和回放用工具结果的复制。
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { Agent, CreateAgentOptions } from '@deepseek-ai/dsh-agent'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ToolDefinition, ToolDispatchExecution, ToolExecutionResult, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { equipMemberTools, type MemberTools } from '../src/dsh/member_tools.ts'
import { apply } from '../src/dsh/preset_tools.ts'
import { createReviewHost } from '../src/dsh/review_host.ts'
import { MEMBER_PRESET, requireSessionPreset } from '../src/dsh/session_preset.ts'
import { copyReplayToolResults } from '../src/dsh/session_tools.ts'
import { DEFAULT_REVIEW_OPTIONS } from '../src/review/types.ts'

function context(registry?: object): Context {
  return { get: (name: string) => name === 'agentPresets' ? registry : undefined } as Context
}

function registrations(role: 'member') {
  const tools = new Map<string, ToolDefinition>()
  apply({ tools: { register: (definition: ToolDefinition) => tools.set(definition.name, definition) } } as unknown as Context, { tools: role })
  return tools
}

test('read and pwsh values are copied losslessly for replay', async t => {
  const ctx = new Context()
  t.after(() => ctx.fiber.dispose())
  copyReplayToolResults(ctx)
  const dispatch = (name: string, result: ToolExecutionResult) =>
    ctx.waterfall('tools/execute', { name } as ToolDispatchExecution, async () => result)

  const read = { isError: false, value: { lines: [{ number: 1, text: '查验' }] }, content: [] } satisfies ToolExecutionResult
  const copiedRead = await dispatch('read', read)
  assert.deepEqual(copiedRead, read)
  assert.ok(!copiedRead.isError)
  assert.notEqual(copiedRead.value, read.value)

  const pwsh = { isError: false, value: '结果\r\n\uD800', content: [] } satisfies ToolExecutionResult
  const copiedPwsh = await dispatch('pwsh', pwsh)
  assert.deepEqual(copiedPwsh, pwsh)
  assert.notEqual(copiedPwsh, pwsh)

  const failed = { isError: true, error: { message: 'file missing' }, content: [] } satisfies ToolExecutionResult
  assert.equal(await dispatch('read', failed), failed)
  assert.equal(await dispatch('grep', read), read)
})

test('gamebot requires the named preset to load and never creates a session when it is missing', async t => {
  const ok = context({ async resolve(id: string) { return { id } } })
  for (const id of [MEMBER_PRESET]) assert.equal(await requireSessionPreset(ok, id), id)
  const broken = context({ async resolve(id: string) { return { id, broken: 'bad row' } } })
  await assert.rejects(requireSessionPreset(broken, MEMBER_PRESET), /gamebot-member.*bad row/)
  await assert.rejects(requireSessionPreset(context(), MEMBER_PRESET), /gamebot-member.*预设服务不可用/)

  const ctx = {
    ...context({ async resolve(id: string) { throw new Error(`Unknown agent preset: ${id}`) } }),
    on() {}, effect() {},
    workspaceRegistry: { async create() { return { id: 'workspace' } } },
    agents: { async create() { assert.fail('must not create a default session') } },
  } as unknown as Context
  const host = createReviewHost(ctx, DEFAULT_REVIEW_OPTIONS, [], 100, 'unused', 'unused')
  await assert.rejects(host.create({
    role: 'player', roundDir: 'unused', dir: 'unused', name: 'p01', model: DEFAULT_REVIEW_OPTIONS.reviewPlayer,
  }, t.signal), /Unknown agent preset: gamebot-member/)
})

test('a review session dsh finishes creating after cancellation is archived and disposed', async t => {
  const roundDir = mkdtempSync(join(tmpdir(), 'gamebot-review-cancel-'))
  t.after(() => rmSync(roundDir, { recursive: true }))
  const abort = new AbortController()
  const archived: string[] = []
  const disposed: string[] = []
  let minted: string | undefined
  const ctx = {
    ...context({ async resolve(id: string) { return { id } }, async mount() {} }),
    on() {}, effect() {}, logger: { warn() {} },
    sessions: { async flush() { return true } },
    workspaceRegistry: {
      async create() { return { path: roundDir, async attachSession(id: string) { assert.equal(id, minted) } } },
      async archiveSession(id: string, options: unknown) { assert.deepEqual(options, { stopActivity: true }); archived.push(String(id)) },
    },
    agents: {
      async create({ sessionId, setup, signal }: CreateAgentOptions) {
        assert.equal(signal, undefined)
        abort.abort()
        const agent = { ctx: { on() {} } } as unknown as Agent
        await setup!(agent.ctx, agent)
        minted = sessionId
        return { agent, async dispose() { disposed.push(sessionId) } }
      },
    },
  } as unknown as Context
  const host = createReviewHost(ctx, DEFAULT_REVIEW_OPTIONS, [], 100, roundDir, roundDir)
  await assert.rejects(host.create({
    role: 'player', roundDir, dir: roundDir, name: 'p01', model: DEFAULT_REVIEW_OPTIONS.reviewPlayer,
  }, abort.signal), { name: 'AbortError' })
  assert.deepEqual(archived, [minted])
  assert.deepEqual(disposed, [minted])
})

test('gamebot waits for the host loader before looking up a preset during startup', async () => {
  const ready = Promise.withResolvers<void>()
  let resolved = false
  const services = {
    loader: { await: () => ready.promise },
    agentPresets: { async resolve(id: string) { resolved = true; return { id } } },
  }
  const ctx = { get: (name: keyof typeof services) => services[name] } as unknown as Context
  const preset = requireSessionPreset(ctx, MEMBER_PRESET)
  await Promise.resolve()
  assert.equal(resolved, false)
  ready.resolve()
  assert.equal(await preset, MEMBER_PRESET)
  assert.equal(resolved, true)
})

test('preset tools dispatch through the exact live agent and stop dispatching after unbinding', async t => {
  const definitions = registrations('member')
  const list = definitions.get('team_list')!
  const check = definitions.get('team_check')!
  assert.equal(definitions.size, 16)
  assert.ok(definitions.has('team_resume') && definitions.has('team_dispute'))
  const masks: unknown[] = []
  const agent = { id: 'session-1', ctx: { tools: {
    get: (name: string) => definitions.get(name),
    restrict(mask: unknown) { masks.push(mask); return () => masks.pop() },
    register() { assert.fail('preset member tools are already registered') },
  } } } as unknown as Agent
  const exec = { agent, signal: t.signal } as ToolRunContext
  const other = { agent: { id: agent.id }, signal: t.signal } as ToolRunContext
  const unavailable = '这个工具在这里不可用。'
  assert.equal(await list.execute({}, exec), unavailable)
  assert.equal(await check.execute({}, exec), unavailable)
  assert.equal(await list.execute({}, { signal: t.signal } as ToolRunContext), unavailable)
  const team = { deferredToolMessages: () => () => '', list: (id: string) => `列出 ${id} 的队伍`, checkForMember: async (id: string, signal: AbortSignal) => {
    assert.equal(signal, t.signal)
    return `检查 ${id}`
  } } as unknown as MemberTools['team']
  const ctx = context({ composedPreset(scope: Context) { assert.equal(scope, agent.ctx); return MEMBER_PRESET } })
  const stop = equipMemberTools(ctx, agent, { id: 'a3', team })
  assert.deepEqual(masks, [])
  assert.equal(await list.execute({}, exec), '列出 a3 的队伍')
  assert.equal(await check.execute({}, exec), '检查 a3')
  assert.equal(await list.execute({}, other), unavailable)
  stop()
  assert.deepEqual(masks, [])
  assert.equal(await list.execute({}, exec), unavailable)
})

test('standard members register the same tool definitions, and an existing team_list is the preset fallback', async t => {
  const definitions = registrations('member')
  const installed = new Map<string, ToolDefinition>()
  const masks: unknown[] = []
  const agent = { ctx: { tools: {
    get(name: string) { return installed.get(name) },
    register(tool: ToolDefinition) { installed.set(tool.name, tool); return () => installed.delete(tool.name) },
    restrict(mask: unknown) { masks.push(mask); return () => masks.pop() },
  } } } as unknown as Agent
  const team = { deferredToolMessages: () => () => '', list: (id: string) => id } as unknown as MemberTools['team']
  const member = { id: 'a1', team }
  const stop = equipMemberTools(context({ presetForSession: () => 'standard' }), agent, member)
  assert.equal(installed.size, 16)
  for (const [name, definition] of installed) assert.equal(definition, definitions.get(name))
  assert.ok(installed.has('team_submit_branch'))
  assert.ok(installed.has('team_create_peer') && !installed.has('team_fork') && !installed.has('team_rest'))
  assert.equal(await installed.get('team_list')!.execute({}, { agent, signal: t.signal } as ToolRunContext), 'a1')
  stop()
  assert.equal(installed.size, 0)

  installed.set('team_list', definitions.get('team_list')!)
  const stopFallback = equipMemberTools(context(), agent, member)
  assert.deepEqual([...installed.keys()], ['team_list'])
  assert.deepEqual(masks, [])
  stopFallback()
})
