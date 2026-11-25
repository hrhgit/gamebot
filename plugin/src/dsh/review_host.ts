/*
 * 负责审查会话的运行、恢复、工具防护和停止。
 */
import { benchGuard, benchInstructions } from './bench_program.ts'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { Context } from '@deepseek-ai/cordis'
import { type Agent, type AgentHandle } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { newSessionId, ownedSessions, sessionQueryOf } from './owned_sessions.ts'
import { SessionId } from '@deepseek-ai/dsh-session'
import { setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import { existsSync, lstatSync, readdirSync, unlinkSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { BENCH_DIR, localFile, readText, writeFile, writeJSON } from '../review/files.ts'
import { resumeTurn } from '../review/prompts.ts'
import { abortable, type ReviewHost, type ReviewOptions, type ReviewSession, type Turn } from '../review/types.ts'
import { BLOCKED, EXHAUSTED } from '../team/fallback.ts'
import { ModelPool, modelKey, type PoolModel } from '../team/pool.ts'
import { parseOrganizedFeedback } from '../review/feedback.ts'
import { grantReviewWorkspace } from './grant_workspace.ts'
import { equipPlayerTools, playerBench, PLAYER_PRESET, requireSessionPreset } from './bench_player.ts'
import { reasoning } from './reasoning.ts'

export { grantReviewWorkspace } from './grant_workspace.ts'

interface Live {
  agent: Agent
  spec: ReviewSession
  last: number
  route?: PoolModel
  error?: { message: string; kind?: 'quota' | 'blocked' }
  retry?: Promise<void>
  interrupted?: boolean
  endedWithError?: string
  controller: AbortController
  signal: AbortSignal
  cleanup(): Promise<void>
}

const message = (text: string) => createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })
const errorMessage = (error: unknown) =>
  typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : String(error)

export function reviewFailure(error: unknown): NonNullable<Live['error']> {
  const info = error as { code?: string; status?: number; statusCode?: number; response?: { status?: number } } | undefined
  const status = info?.status ?? info?.statusCode ?? info?.response?.status
  const message = errorMessage(error)
  const code = info?.code ?? ''
  if (status === 429 || EXHAUSTED.test(code)) return { message, kind: 'quota' }
  if (status === 401 || status === 403 || BLOCKED.test(code)) return { message, kind: 'blocked' }
  return { message, kind: BLOCKED.test(message) ? 'blocked' : EXHAUSTED.test(message) ? 'quota' : undefined }
}

/** Only the two manuals and the bench surface are available to a player. */
export function equipReviewTools(ctx: Context, agent: Agent, spec: ReviewSession, signal: AbortSignal): () => Promise<void> {
  const { roundDir, dir } = spec
  const players = localFile(roundDir, 'players')
  const worker = playerBench(ctx, { dir, workspaceRoot: players, world: localFile(roundDir, 'play'),
    benchDir: BENCH_DIR, reads: [roundDir], tempRoot: players, prepareWorkspace: grantReviewWorkspace })
  let undo: (() => void) | undefined
  const close = async () => {
    try { undo?.(); undo = undefined }
    finally { await worker.close() }
  }
  try {
    undo = equipPlayerTools(agent, {
      signal, worker, benchDir: BENCH_DIR,
      async finish({ text, stuck }, callSignal) {
        callSignal.throwIfAborted()
        if (!text.trim()) return '总结不能为空。'
        const result = await worker.run(['note', 'done', '--', text], 130_000, callSignal)
        if (result.code !== 0 || result.timedOut || result.truncated) return result.stderr || '未能保存总结。'
        if (stuck) writeFile(localFile(dir, 'stuck.md'), text)
        return '已保存试玩总结。'
      },
    })
  } catch (error) {
    // The lease keeps the round's shared worker alive, so a partial setup must give it back.
    void close().catch(reason => ctx.logger.warn('gamebot review: could not release bench for %s: %s', dir, String(reason)))
    throw error
  }
  return close
}

export function equipOrganizerTools(agent: Agent, spec: ReviewSession, signal: AbortSignal): (() => void)[] {
  const names = new Set(['organizer_read', 'organizer_submit'])
  const output = { schema: { type: 'string' }, render: (_args: unknown, text: string) => [{ type: 'text' as const, text }] } as const
  const undo = [agent.ctx.tools.restrict({ allow: [] }), agent.ctx.tools.guard(benchGuard(names))]
  try {
    undo.push(agent.ctx.tools.register(defineTool({
      name: 'organizer_read', description: '只读快照与试玩记录。目录返回文件名，文件可分页。',
      parameters: { path: { type: 'string', required: true }, offset: { type: 'number' } },
      output,
      async execute({ path, offset }, exec) {
        AbortSignal.any([signal, exec.signal]).throwIfAborted()
        if (exec.agent !== agent) throw new Error('会话不匹配')
        if (!/^(?:(?:play|players|reports)(?:[/].*)?|(?:branches|characters)[.]json)$/.test(path)
          || path.includes('\\') || path.split('/').some(part => part === '..' || part === '.')) throw new Error('只能读取快照、记录和分工')
        const file = path === 'players' || path.startsWith('players/')
          ? localFile(spec.evidenceDir!, path) : localFile(spec.roundDir, path)
        const info = lstatSync(file, { throwIfNoEntry: false })
        const from = Math.max(0, Math.trunc(offset ?? 0))
        const text = info?.isDirectory() ? readdirSync(file).sort().join('\n') : info?.isFile() ? readText(file) : ''
        return text.slice(from, from + 24_000)
      },
    })))
    undo.push(agent.ctx.tools.register(defineTool({
      name: 'organizer_submit', description: '提交去重并分派后的反馈 JSON。',
      parameters: { json: { type: 'string', required: true } },
      output,
      async execute({ json }, exec) {
        AbortSignal.any([signal, exec.signal]).throwIfAborted()
        if (exec.agent !== agent) throw new Error('会话不匹配')
        let report
        try { report = parseOrganizedFeedback(JSON.parse(json)) } catch { /* Let the organizer correct the format. */ }
        if (!report) return '反馈 JSON 格式不正确。'
        writeJSON(localFile(spec.roundDir, 'organizer.json'), report)
        return '已提交。'
      },
    })))
    return undo
  } catch (error) {
    for (const dispose of undo.reverse()) dispose()
    throw error
  }
}

export function createReviewHost(
  ctx: Context, options: ReviewOptions, backup: PoolModel[], restMs: number, teamDir: string, _hiddenTools: readonly string[] = [], executor?: import('@deepseek-ai/dsh-tools').ToolExecutor,
): ReviewHost {
  const live = new Map<string, Live>()
  const sessions = ownedSessions(ctx, 'gamebot review', { sessionName: '审查会话' })
  const opening = new Map<string, { spec: ReviewSession; signal: AbortSignal }>()
  const protectedAgents = new WeakSet<Agent>()
  const reviewRoot = resolve(teamDir, 'review')
  const hasPendingInput = (agent: Agent) => agent.inbox.nextStep.length > 0 || agent.inbox.nextTurn.length > 0
  const retryFile = (slot: Live) => localFile(teamDir, join('review-control', basename(slot.spec.roundDir), `${slot.spec.name}-retry.txt`))
  const workspace = new Map<string, Awaited<ReturnType<Context['workspaceRegistry']['create']>>>()
  const log = (text: string) => ctx.logger.info('gamebot review: %s', text)
  const pool = new ModelPool(restMs, log)
  const hasModel = async (route: PoolModel): Promise<boolean> => {
    const deadline = AbortSignal.timeout(10_000)
    try { return Boolean(await abortable(ctx.llm.resolveModelInfo(route.provider, route.model, deadline), deadline)) }
    catch { return false }
  }
  const pick = async (slot: Live, signal: AbortSignal) => {
    const { model, alternateModel, role } = slot.spec
    const alternate = alternateModel ?? (role === 'organizer' ? options.reviewPlayer : options.reviewOrganizer)
    const primary = modelKey(model)
    const routes = [model, alternate, ...backup].filter((route, index, all) => all.findIndex(candidate => modelKey(candidate) === modelKey(route)) === index)
    while (true) {
      pool.entries = await abortable(Promise.all(routes.map(async route => ({ route, found: await hasModel(route) }))), signal)
      signal.throwIfAborted()
      const available = pool.available()
      const route = available.find(route => modelKey(route) === primary) ?? available[0]
      if (route) {
        slot.agent.model.select({ provider: route.provider, model: route.model, ...reasoning(route.effort ?? 'high') })
        slot.route = route
        return
      }
      const earliest = Math.min(...pool.view().filter(route => route.status === 'resting' && route.restUntil).map(route => Date.parse(route.restUntil!)))
      if (!Number.isFinite(earliest)) throw new Error('当前没有可用的审查模型')
      await wait(Math.min(2_147_483_647, Math.max(1, earliest - Date.now())), undefined, { signal })
    }
  }

  function protect(agent: Agent): void {
    if (protectedAgents.has(agent)) return
    protectedAgents.add(agent)
    agent.ctx.on('agent/pre-step', (payload, next) => {
      const slot = live.get(String(agent.id))
      return payload.agent === agent && (!slot || slot.signal.aborted)
        ? Promise.resolve({ kind: 'reject' }) : next()
    }, { prepend: true })
  }

  function install(id: string, agent: Agent, spec: ReviewSession, signal: AbortSignal): void {
    if (resolve(agent.session.header.cwd ?? '') !== resolve(spec.roundDir)) throw new Error('审查会话的工作区不符')
    protect(agent)
    if (live.has(id)) return
    try { ctx.get('sessionTitle')?.rename(agent.session, spec.name) } catch { /* The session id remains usable. */ }
    const controller = new AbortController()
    const combined = AbortSignal.any([spec.roundSignal ?? signal, controller.signal])
    const undo: Array<() => void> = []
    let closeBench: (() => Promise<void>) | undefined
    const abortTurn = () => agent.cancel({ kind: 'user' })
    let closing: Promise<void> | undefined
    const cleanup = () => closing ??= (async () => {
      combined.removeEventListener('abort', abortTurn)
      controller.abort()
      try { await closeBench?.() } finally {
        for (const dispose of undo.reverse()) dispose()
      }
    })()
    try {
      if (executor) undo.push(agent.ctx.tools.setExecutor(executor))
      if (spec.role === 'player') {
        if (executor) undo.push(agent.ctx.systemPrompt.section(benchInstructions))
        agent.session.append('sandbox/mode', { mode: 'read-only' })
        closeBench = equipReviewTools(ctx, agent, spec, combined)
      } else {
        agent.session.append('sandbox/mode', { mode: 'read-only' })
        if (executor) undo.push(agent.ctx.systemPrompt.section(benchInstructions))
        undo.push(...equipOrganizerTools(agent, spec, combined))
      }
      setApprovalPolicy(agent.session, 'never')
      combined.addEventListener('abort', abortTurn, { once: true })
      const slot: Live = { agent, spec, last: Date.now(), controller, signal: combined, cleanup }
      if (existsSync(retryFile(slot))) slot.error = { message: '继续上次中断的会话', kind: 'quota' }
      live.set(id, slot)
    } catch (error) {
      // Nothing owns a session that failed to install, so its bench lease would hold the round's worker open.
      void cleanup().catch(reason => log(`无法释放未装好的会话 ${id}：${errorMessage(reason)}`))
      throw error
    }
  }

  async function retire(id: string, slot: Live): Promise<void> {
    try { await slot.cleanup() }
    finally { if (live.get(id) === slot) live.delete(id) }
  }

  ctx.on('agent/created', ({ agent }) => {
    const cwd = agent.session.header.cwd
    if (!cwd || resolve(cwd, '..') !== reviewRoot || !/^r\d+$/.test(basename(cwd))) return
    protect(agent)
    const id = String(agent.id)
    const pending = opening.get(id)
    if (pending && !pending.signal.aborted && resolve(cwd) === resolve(pending.spec.roundDir)) {
      install(id, agent, pending.spec, pending.signal)
    }
  })

  ctx.on('session/event', (session, event) => {
    const slot = live.get(String(session.header.id))
    if (!slot) return
    slot.last = Date.now()
    if (event.type === 'turn/start') delete slot.endedWithError
    if (event.type === 'turn/end') {
      const { reason } = event.data
      slot.endedWithError = reason.kind === 'error' ? errorMessage(reason.error) : undefined
      slot.interrupted = reason.kind === 'aborted' || reason.kind === 'interrupted'
      if (reason.kind === 'error') slot.error ??= reviewFailure(reason.error)
    }
  })
  ctx.on('agent/error', ({ agent, error }) => {
    const slot = live.get(String(agent.id))
    if (slot) {
      const failure = reviewFailure(error)
      if (!slot.error?.kind || failure.kind) slot.error = failure
    }
  })
  ctx.on('agent/request-error', (payload, next) => {
    const slot = live.get(String(payload.agent.id))
    const error = reviewFailure(payload.failure)
    if (slot && error.kind) {
      slot.error = error
      const route = slot.route ?? slot.spec.model
      if (error.kind === 'quota') pool.rest(route)
      else pool.block(route, '提供方拒绝请求')
      return Promise.resolve(undefined)
    }
    return next()
  }, { prepend: true })
  ctx.on('agent/disposed', ({ agent }) => {
    const id = String(agent.id)
    const slot = live.get(id)
    if (slot?.agent === agent) void retire(id, slot).catch(error => log(errorMessage(error)))
  })
  ctx.effect(() => async () => {
    const retired = await Promise.allSettled([...live].map(async ([id, slot]) => {
      slot.agent.cancel({ kind: 'user' })
      await retire(id, slot)
    }))
    for (const result of retired) if (result.status === 'rejected') log(errorMessage(result.reason))
    await sessions.drain()
  }, 'gamebot: review sessions')

  return {
    hasModel,
    async create(spec, signal) {
      signal.throwIfAborted()
      // Checked first, so a missing preset leaves no workspace behind.
      const agentPreset = await abortable(requireSessionPreset(ctx, PLAYER_PRESET), signal)
      let root = workspace.get(spec.roundDir)
      if (!root) {
        root = await abortable(ctx.workspaceRegistry.create(spec.roundDir, `Gamebot 审查 ${basename(spec.roundDir)}`), signal)
        workspace.set(spec.roundDir, root)
      }
      signal.throwIfAborted()
      const id = newSessionId()
      opening.set(id, { spec, signal })
      try {
        return await sessions.create(root, { sessionId: id, meta: { agentPreset } }, signal, handle => {
          signal.throwIfAborted()
          install(id, handle.agent, spec, signal)
          return id
        }, async (id, handle) => {
          opening.delete(id)
          await sessions.archive(id)
          if (live.has(id)) await this.stop(id)
          else await sessions.dispose(id, handle)
        })
      } finally {
        opening.delete(id)
      }
    },
    restore: (id, spec, signal) => sessions.inOrder(id, async () => {
      signal.throwIfAborted()
      const current = live.get(id)
      if (current?.signal.aborted === false) return true
      if (current) await retire(id, current)
      opening.set(id, { spec, signal })
      let resumed: AgentHandle | undefined
      let restored = false
      try {
        const sessionId = SessionId(id)
        let agent = ctx.agents.get(sessionId)
        if (!agent) {
          const preset = await abortable(requireSessionPreset(ctx, PLAYER_PRESET), signal)
          const result = await sessions.resume(sessionId, async () => preset, signal)
          resumed = result.handle
          agent = result.agent
        }
        signal.throwIfAborted()
        if (!agent || resolve(agent.session.header.cwd ?? '') !== resolve(spec.roundDir)) return false
        install(id, agent, spec, signal)
        if (spec.role === 'organizer' && agent.status === 'idle') {
          const history = await abortable(sessionQueryOf(ctx).readSession(SessionId(id)), signal)
          const events = history.events.slice(history.inheritedEventCount)
          const last = events.findLast(event => event.type === 'turn/end' || event.type === 'turn/start'
            || event.type === 'user/message' || (event.type === 'agent/inbox/spliced' && (event.data.inserted.length > 0 || event.data.outcome === 'canceled')))
          const slot = live.get(id)!
          const reason = last?.type === 'turn/end' ? last.data.reason : undefined
          // Restored inbox items need a wake before the driver can drain them.
          slot.interrupted = hasPendingInput(slot.agent) || (!!last && (!reason || reason.kind === 'interrupted' || reason.kind === 'aborted'))
          if (reason?.kind === 'error') slot.error ??= reviewFailure(reason.error)
        }
        restored = true
        return true
      } finally {
        opening.delete(id)
        if (resumed && !restored) {
          try {
            const slot = live.get(id)
            if (slot?.agent === resumed.agent) await retire(id, slot)
          } finally { await sessions.dispose(id, resumed) }
        }
      }
    }),
    async send(id, text, signal, recovering) {
      const slot = live.get(id)
      if (!slot) throw new Error('会话已消失')
      const combined = AbortSignal.any([slot.signal, signal])
      if (slot.retry) await abortable(slot.retry, combined)
      if (recovering) {
        // Batch notices identify their routes, and closing requests include their done token.
        const history = await abortable(sessionQueryOf(ctx).readSession(SessionId(id)), combined)
        const accepted = history.events.slice(history.inheritedEventCount).some(event => {
          const messages = event.type === 'agent/inbox/spliced' ? event.data.inserted : event.type === 'user/message' ? [event.data] : []
          return messages.some(item => item.content.length === 1 && item.content[0]?.type === 'text' && item.content[0].text === text)
        })
        if (accepted) {
          if (!await abortable(ctx.sessions.flush(slot.agent.session), combined)) throw new Error('审查会话收件箱未确认落盘')
          return
        }
      }
      if (slot.agent.status === 'idle') await pick(slot, combined)
      combined.throwIfAborted()
      delete slot.error
      delete slot.endedWithError
      delete slot.interrupted
      slot.last = Date.now()
      slot.agent.steer(message(text))
      if (!await abortable(ctx.sessions.flush(slot.agent.session), combined)) throw new Error('审查会话收件箱未确认落盘')
      if (existsSync(retryFile(slot))) unlinkSync(retryFile(slot))
    },
    turn(id, observeOnly = false): Turn {
      const slot = live.get(id)
      if (!slot) return { status: 'failed', error: '找不到会话' }
      const failure = slot.error
      if (observeOnly && failure && !slot.retry) return { status: 'failed', error: failure.message, activity: slot.last }
      if (slot.retry || slot.agent.status === 'running') return { status: 'working', activity: slot.retry ? Date.now() : slot.last }
      if (!failure && slot.spec.role === 'organizer' && !slot.interrupted && hasPendingInput(slot.agent)) {
        return { status: 'working', activity: slot.last }
      }
      if (!failure) return { status: 'idle', activity: slot.last, interrupted: slot.interrupted }
      const route = slot.route ?? slot.spec.model
      if (failure.kind) {
        if (failure.kind === 'blocked') pool.block(route, '提供方拒绝请求')
        else pool.rest(route)
        const file = retryFile(slot)
        writeFile(file, resumeTurn)
        slot.retry = pick(slot, slot.signal).then(async () => {
          slot.signal.throwIfAborted()
          delete slot.error
          delete slot.endedWithError
          delete slot.interrupted
          slot.agent.steer(message(resumeTurn))
          if (!await abortable(ctx.sessions.flush(slot.agent.session), slot.signal)) throw new Error('重试消息未确认落盘')
          unlinkSync(file)
        }).catch(() => { slot.error = { message: '当前没有可继续这一会话的模型' } }).finally(() => { delete slot.retry })
        return { status: 'working', activity: Date.now() }
      }
      return { status: 'failed', error: failure.message, activity: slot.last }
    },
    stop: id => sessions.inOrder(id, async () => {
      const slot = live.get(id)
      const handle = sessions.get(id)
      const timeout = AbortSignal.timeout(Math.ceil(options.reviewStopSeconds * 1000))
      try {
        if (!slot) {
          const session = SessionId(id)
          const agent = ctx.agents.get(session)
          if (agent) {
            ctx.sessionController.cancel({ sessionId: session })
            await abortable(agent.whenIdle(), timeout)
          }
        } else {
          slot.controller.abort()
          slot.agent.cancel({ kind: 'user' })
          // Even if the agent misses the stop deadline, wait for the worker's exit.
          const [, idle] = await Promise.allSettled([slot.cleanup(), abortable(slot.agent.whenIdle(), timeout)])
          await retire(id, slot)
          if (idle.status === 'rejected') throw idle.reason
        }
      } catch (error) {
        if (handle) void sessions.dispose(id, handle)
        throw error
      }
      if (handle) await sessions.flushAndDispose(id, handle)
      if (slot?.endedWithError !== undefined) return { status: 'failed', error: slot.endedWithError }
    }),
  }
}
