/*
 * 用真实 dsh 和隔离的 JSONL 归档核对历史释放、磁盘故障重试、回放及原会话恢复。
 */
import assert from 'node:assert/strict'
import { AsyncResource } from 'node:async_hooks'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire, syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test } from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { Context } from '@deepseek-ai/cordis'
import type { AgentHandle } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { appendPluginRecord, SessionId, type Session, type SessionEvent } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-session-title'

declare module '@deepseek-ai/dsh-session/types' {
  interface PluginRecordMap {
    'plugin:gamebot-history-fixture/payload': { text: string; count: number }
  }
}

const local = createRequire(import.meta.url)
const dsh = createRequire(local.resolve('@deepseek-ai/dsh/package.json'))
const base = createRequire(dsh.resolve('@deepseek-ai/dsh-base/package.json'))
const id = SessionId('session-memory-fixture')
const runFile = promisify(execFile)

async function withJournal(run: (ctx: Context) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'gamebot-history-'))
  const ctx = new Context()
  try {
    const plugins = [
      ['dsh-llm', {}], ['dsh-system-prompt', {}], ['dsh-tools', {}],
      ['dsh-session', {}], ['dsh-session-projection', {}], ['dsh-agent', {}],
      ['dsh-session-persistence-jsonl', { root, compression: 'zstd' }], ['dsh-agent-loop', {}],
    ] as const
    for (const [name, config] of plugins) {
      const spec = '@deepseek-ai/' + name
      let entry: string
      try { entry = dsh.resolve(spec) } catch { entry = base.resolve(spec) }
      const implementation = await import(pathToFileURL(entry).href)
      await ctx.plugin(implementation.default ?? implementation, config).await()
    }
    await run(ctx)
  } finally {
    try { await ctx.fiber.dispose() } finally { await rm(root, { recursive: true, force: true }) }
  }
}

function fixturePayload() {
  return { text: '甲🌿\r\naccepted\\line'.repeat(12_000), count: 12_000 }
}

function recordPayload(session: Session) {
  const seq = appendPluginRecord(session, 'plugin:gamebot-history-fixture/payload', fixturePayload())
  const event = session.eventAt(seq)
  assert.ok(event)
  return event
}

async function readJournal(ctx: Context): Promise<readonly SessionEvent[]> {
  const journal = ctx.get('sessionPersistence')
  assert.ok(journal)
  const handle = await journal.open(id, 'read')
  try { return (await handle.read()).events } finally { await handle.close() }
}

async function verifyCollection() {
  const gc = globalThis.gc
  assert.ok(gc)
  await withJournal(async ctx => {
    async function start() {
      const handle = await ctx.agents.create({ sessionId: id })
      const agent = handle.agent
      const event = recordPayload(agent.session)
      assert.ok(event.data !== null && typeof event.data === 'object')
      const original = new WeakRef(event.data)
      await ctx.sessions.flush(agent.session)
      return { handle: handle as AgentHandle | undefined, event, original }
    }

    const held = await start()
    for (let i = 0; i < 4; i += 1) { await nextTurn(); gc() }
    assert.equal(held.original.deref(), undefined, 'the live Session still owns a durable event payload')
    assert.deepEqual(held.event.data, fixturePayload())

    async function leaveResource() {
      const handle = held.handle
      assert.ok(handle)
      const agent = handle.agent
      let resource: AsyncResource | undefined
      await ctx.agents.withInitiator(agent, async () => {
        resource = new AsyncResource('dsh-fixture-retained-resource')
        await nextTurn()
        assert.equal(ctx.agents.currentInitiator(), agent)
        assert.equal(ctx.agents.withoutInitiator(() => ctx.agents.currentInitiator()), undefined)
        assert.equal(ctx.agents.currentInitiator(), agent)
      })
      await handle.dispose()
      assert.ok(resource)
      return { resource, agent: new WeakRef(agent), session: new WeakRef(agent.session) }
    }

    const gone = await leaveResource()
    // The caller deliberately keeps a replay event and the async resource.
    // Neither is allowed to keep the disposed Agent or Session alive.
    const replayEvent = held.event
    held.handle = undefined
    try {
      for (let i = 0; i < 5; i += 1) { await nextTurn(); gc() }
      assert.equal(gone.agent.deref(), undefined, 'a completed initiator resource kept the Agent alive')
      assert.equal(gone.session.deref(), undefined, 'a completed initiator resource kept the Session alive')
      assert.equal(gone.resource.runInAsyncScope(() => ctx.agents.currentInitiator()), undefined)
      assert.deepEqual(replayEvent.data, fixturePayload())
    } finally {
      gone.resource.emitDestroy()
    }
  })
}

if (process.argv[2] === '--verify-history-collection') {
  await verifyCollection()
} else {
  test('durable payload release and disposed initiator collection', { timeout: 25_000 }, async () => {
    await runFile(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), '--verify-history-collection'], { timeout: 20_000 })
  })

  test('a partial spill write preserves the journal, replay and same-session resume', { timeout: 20_000 }, async t => {
    const spillDescriptors = new Set<number>()
    const open = new Proxy(fs.openSync, {
      apply(fn, receiver, args: Parameters<typeof fs.openSync>) {
        const fd = Reflect.apply(fn, receiver, args)
        if (typeof args[0] === 'string' && basename(args[0]).startsWith('dsh-session-payload-')) spillDescriptors.add(fd)
        return fd
      },
    })
    let inject = false
    let failures = 0
    const write = new Proxy(fs.writeSync, {
      apply(fn, receiver, args: unknown[]) {
        if (inject && typeof args[0] === 'number' && spillDescriptors.has(args[0])) {
          inject = false
          failures += 1
          Reflect.apply(fn, receiver, [args[0], args[1], 0, 1, args[4]])
          throw new Error('fixture spill write interrupted')
        }
        return Reflect.apply(fn, receiver, args)
      },
    })
    t.mock.method(fs, 'openSync', open)
    t.mock.method(fs, 'writeSync', write)
    syncBuiltinESMExports()
    try {
      await withJournal(async ctx => {
        const old = await ctx.agents.create({ sessionId: id })
        const session = old.agent.session
        const user = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: '原来的任务' }] })
        session.append('user/message', user, { surfaceOp: 'append' })
        const tool = recordPayload(session)
        const heldCut = session.snapshotEvents()
        const wanted = structuredClone(heldCut)
        const messages = structuredClone(session.deriveMessages())
        inject = true
        assert.ok(await ctx.sessions.flush(session))
        assert.equal(failures, 1)
        assert.deepEqual(await readJournal(ctx), wanted)
        assert.deepEqual(structuredClone(heldCut), wanted)
        assert.equal(session.eventAt(tool.seq), tool)

        session.append('session/title', { title: 'after dry write', source: { kind: 'user' }, messageSeqs: [] })
        assert.ok(await ctx.sessions.flush(session))
        const end = structuredClone(session.snapshotEvents())
        assert.deepEqual(await readJournal(ctx), end)
        assert.deepEqual(structuredClone(heldCut), wanted)
        assert.deepEqual(session.deriveMessages(), messages)
        const fork = ctx.sessions.fork(session, tool.seq, SessionId('session-memory-fixture-fork'))
        assert.deepEqual(structuredClone(fork.snapshotEvents().slice(0, wanted.length)), wanted)

        await old.dispose()
        const restored = await ctx.agents.resume({ resumeSessionId: id })
        assert.equal(restored.agent.session.id, id)
        assert.deepEqual(structuredClone(restored.agent.session.snapshotEvents().slice(0, end.length)), end)
        assert.deepEqual(restored.agent.session.deriveMessages(), messages)
        restored.agent.session.append('session/title', { title: 'resumed', source: { kind: 'user' }, messageSeqs: [] })
        assert.ok(await ctx.sessions.flush(restored.agent.session))
        const continued = await readJournal(ctx)
        const last = continued.at(-1)
        assert.equal(last?.type, 'session/title')
        assert.equal(last.data.title, 'resumed')
        assert.ok(continued.every((event, index) => event.seq === index))
        await restored.dispose()
      })
    } finally {
      t.mock.restoreAll()
      syncBuiltinESMExports()
    }
  })
}
