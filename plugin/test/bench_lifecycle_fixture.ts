/*
 * 模拟 bench 玩家完成、模型失败和取消时的 dsh 会话生命周期。
 */
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { PassThrough } from 'node:stream'
import type { TestContext } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { agentEvents, type Agent, type CreateAgentOptions } from '@deepseek-ai/dsh-agent'
import { publishHandle } from './agent_fixture.ts'

export type Ending = 'complete' | 'error' | 'cancel' | 'cancel during create' | 'archive error'

export async function benchLifecycle(t: TestContext, ending: Ending, openingError?: string) {
  const dir = await mkdtemp(join(tmpdir(), 'gamebot-bench-lifecycle-'))
  await mkdir(join(dir, 'player'))
  t.after(() => rm(dir, { recursive: true }))
  const events = new Context()
  const abort = new AbortController()
  const actions: string[] = []
  const failure = new Error('bench model failed')
  let id: string
  const ctx = {
    root: events, extend() { return this },
    on: events.on, effect() {}, logger: { warn() {} },
    get(name: string) {
      if (name === 'agentPresets') return { async resolve(id: string) { return { id } }, async mount() {} }
      if (name === 'sandbox') return { async confine(argv: string[]) { return { argv: ['sandbox', ...argv] } } }
      if (name === 'subprocess') return { spawn() {
        const stdin = new PassThrough(), stdout = new PassThrough()
        const lines = createInterface({ input: stdin })
        lines.on('line', line => {
          const frame = JSON.parse(line)
          const problem = frame.args?.[0] === 'start' ? openingError : undefined
          stdout.write(JSON.stringify({ id: frame.id, code: problem ? 4 : 0, stdout: '', stderr: problem ?? '' }) + '\n')
        })
        const done = new Promise<{ exitCode: number }>(resolve => lines.once('close', () => resolve({ exitCode: 0 })))
        return { stdin, stdout, done, collected: {}, terminate: () => lines.close(),
          async waitForExit() { await done; return true } }
      } }
    },
    workspaceRegistry: {
      async create(path: string) {
        return { id: 'workspace', path, sessionIds: [], async attachSession(session: string) {
          assert.equal(session, id)
          actions.push('attach')
        } }
      },
      async archiveSession(session: string, options: unknown) {
        assert.equal(session, id)
        assert.deepEqual(options, { stopActivity: true })
        actions.push('archive')
        if (ending === 'archive error') throw new Error('archive unavailable')
      },
      async delete() { actions.push('delete workspace'); return true },
    },
    sessions: { async flush() { actions.push('flush'); return true } },
    agents: { async create({ sessionId, meta, setup }: CreateAgentOptions) {
      id = sessionId
      assert.equal(meta?.agentPreset, 'gamebot-player')
      const agent = {
        id, ctx: { on: events.on, tools: { restrict: () => () => {}, register: () => () => {}, guard: () => () => {} } },
        session: { append() {} }, model: { select() {} },
        steer() {
          actions.push('steer')
          if (ending === 'cancel') abort.abort()
          else {
            if (ending === 'error') dispatch.emit('agent/error', { turn: 1, step: 1, error: failure })
            dispatch.emit('agent/status', { status: 'idle' })
          }
        },
        cancel() { actions.push('cancel'); dispatch.emit('agent/status', { status: 'idle' }) },
      } as unknown as Agent
      const dispatch = agentEvents(events, agent)
      await setup!(agent.ctx, agent)
      const handle = await publishHandle(events, agent, 'create', () => { actions.push('dispose') })
      if (ending === 'cancel during create') abort.abort()
      return handle
    } },
  } as unknown as Context
  const request = { dir, benchDir: dir, worldDir: dir, prompt: '试玩', signal: abort.signal }
  async function verify(run: Promise<void>, deleteWorkspace: boolean) {
    if (ending.startsWith('cancel')) await assert.rejects(run, { name: 'AbortError' })
    else if (ending === 'error') await assert.rejects(run, error => error === failure)
    else await run
    const occurred = ['attach']
    if (ending !== 'cancel during create') occurred.push('steer')
    if (ending === 'cancel') occurred.push('cancel')
    occurred.push('archive')
    if (deleteWorkspace && ending !== 'archive error') occurred.push('delete workspace')
    assert.deepEqual(actions, [...occurred, 'flush', 'dispose'])
  }
  return { ctx, request, verify, actions }
}
