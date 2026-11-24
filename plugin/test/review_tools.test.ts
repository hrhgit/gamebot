import { benchProgramAllowed } from '../src/dsh/bench_program.ts'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { createReviewHost, equipReviewTools, reviewFailure, validatePlayerCommand } from '../src/dsh/review_host.ts'
import { PRIVATE_TOOLS } from '../src/dsh/team_host.ts'
import { BENCH_DIR } from '../src/review/files.ts'
import { DEFAULT_REVIEW_OPTIONS, type ReviewSession } from '../src/review/types.ts'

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
  for (const verb of ['do', 'go', 'find', 'expand']) assert.doesNotThrow(() => validatePlayerCommand(spec, [verb]))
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
  const agent = {
    get id() { return id }, session: { header: { cwd: roundDir }, append() {} },
    ctx: { on() {}, tools: {
      restrict() { return () => {} },
      guard() { return () => {} },
      register(tool: ToolDefinition) { tools.set(tool.name, tool); return () => tools.delete(tool.name) },
    } }, cancel() {}, async whenIdle() {},
  }
  const ctx = {
    on() {}, effect() {},
    agents: { get() { return undefined } },
    get(name: string) {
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
    workspaceRegistry: { async create() { return { id: 'review' } } },
    sessionController: {
      async create(input: { sessionId: string }) { id = input.sessionId; return { sessionId: id } },
      async resolveAgent() { return { agent } },
    },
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
  const exec = { signal: t.signal } as ToolRunContext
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
    model: { select() {} }, ctx: { on() {}, tools: { restrict() { return () => {} } } },
    cancel() {}, async whenIdle() {}, steer(message: Item) {
      sent++
      events.push({ type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, inserted: [message] } })
    } }
  const query = { async readSession() { return { events, inheritedEventCount: 0 } } }
  const ctx = { on() {}, effect() {}, get: (name: string) => name === 'permissionPresets' ? { set() {} } : name === 'sessionQuery' ? query : undefined,
    // Real Cordis throws on a property read of a service the plugin did not declare in `inject`.
    get sessionQuery(): never { throw new Error('cannot get property "sessionQuery" without inject') },
    sessions: { async flush() { flushes++; return true } }, llm: { async resolveModelInfo() { return {} } },
    sessionController: { async resolveAgent() { return { agent } } },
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
    ctx: { on() {}, tools: { restrict() { return () => {} } } }, steer() {}, cancel() {}, async whenIdle() {} }
  for (const kind of ['interrupted', 'aborted', 'completed', 'error', 'pending']) {
    if (kind === 'pending') agent.inbox.nextStep.push({})
    const query = { async readSession() { return { inheritedEventCount: 0, events: [
      { type: 'turn/start', data: { turn: 2 } }, { type: 'step/start', data: { turn: 2, step: 1 } },
      { type: 'turn/end', data: { turn: 2, reason: { kind: kind === 'pending' ? 'completed' : kind, error: { message: 'failed on disk' } } } },
    ] } } }
    const ctx = { on() {}, effect() {}, get: (name: string) => name === 'permissionPresets' ? { set() {} } : name === 'sessionQuery' ? query : undefined,
      llm: { async resolveModelInfo() { return {} } }, sessions: { async flush() { return true } },
      sessionController: { async resolveAgent() { return { agent } } },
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
