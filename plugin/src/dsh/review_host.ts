import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createUserMessage, ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync, unlinkSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { BENCH_DIR, KIT_DIR, localFile, readJSON, readText, removeDeadLock, writeFile } from '../review/files.ts'
import { processOutput } from '../review/gate.ts'
import { resumeTurn } from '../review/prompts.ts'
import { abortable, type ReviewHost, type ReviewOptions, type ReviewSession, type Turn } from '../review/types.ts'
import { BLOCKED, EXHAUSTED } from '../team/fallback.ts'
import { ModelPool, modelKey, type PoolModel } from '../team/pool.ts'
import { sandboxedChecks } from './check_runner.ts'
import { PRIVATE_TOOLS } from './team_host.ts'

export async function grantReviewWorkspace(dir: string, signal: AbortSignal): Promise<void> {
  if (process.platform !== 'win32') return
  const system = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32')
  const run = (program: string, args: string[], message: string) => new Promise<string>((resolve, reject) => {
    execFile(join(system, program), args, { windowsHide: true, timeout: 30_000, signal },
      (error, stdout) => error ? reject(new Error(message)) : resolve(stdout))
  })
  const account = await run('whoami.exe', ['/user', '/fo', 'csv', '/nh'], '无法识别当前 Windows 账户')
  const sid = /"(S-1-(?:\d+-)+\d+)"\s*$/i.exec(account)?.[1]
  if (!sid) throw new Error('无法识别当前 Windows 账户')
  await run('icacls.exe', [dir, '/grant:r', `*${sid}:(OI)(CI)F`], '无法为当前账户授予审查轮目录的完全控制权限')
}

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
  cleanup(): void
}

const output = {
  schema: { type: 'string' },
  render: (_args: unknown, text: string) => [{ type: 'text' as const, text }],
} as const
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

export function validatePlayerCommand(spec: ReviewSession, args: string[]): string | undefined {
  const [verb] = args
  if (!['start', 'scene', 'expand', 'do', 'go', 'find', 'note'].includes(verb ?? '') || args.includes('--kit')) throw new Error('只可运行审查台试玩命令')
  const played = readJSON<{ interactions?: number }>(localFile(spec.dir, 'session.json'))
  if (verb === 'start') {
    if (spec.assigned || played) throw new Error('已有试玩局面，请从当前位置接着走')
    const option = (flag: string) => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined
    const path = (flag: string) => resolve(spec.dir, option(flag) ?? '')
    if (path('--world') !== localFile(spec.roundDir, 'play')) throw new Error('开局必须使用冻结的 play 副本')
    if (spec.startFile ? !option('--from') || path('--from') !== spec.startFile || option('--mode') === 'experience'
      : args.includes('--from') || option('--mode') !== 'experience') throw new Error('必须使用这一趟指定的起点和模式')
  }
  if ((played?.interactions ?? 0) >= (spec.budget ?? Infinity) && !['scene', 'note'].includes(verb!)) {
    return '这一趟的互动已经满了，写总结结束'
  }
}

/** Only the two manuals and the bench surface are available to a player. */
export function equipReviewTools(ctx: Context, agent: Agent, spec: ReviewSession, signal: AbortSignal): () => void {
  const { roundDir, dir } = spec
  const bench = join(BENCH_DIR, 'bench.mjs')
  const documents = [join(BENCH_DIR, 'README.md'), join(KIT_DIR, 'README.md')]
  const allowed = new Set(['review_read', 'review_write', 'review_node'])
  const undo = [agent.ctx.tools.restrict({ allow: [] }),
    agent.ctx.tools.guard(exec => allowed.has(exec.name) ? undefined : '这个工具在这里不可用。')]
  undo.push(agent.ctx.tools.register(defineTool({
    name: 'review_read', description: '读取审查台或检查工具的 README。', output,
    parameters: { path: { type: 'string', required: true }, offset: { type: 'number' } },
    async execute({ path, offset }) {
      signal.throwIfAborted()
      const file = resolve(dir, path)
      if (!documents.includes(file)) throw new Error('只可读取审查台和检查工具的 README')
      const from = Math.max(0, Math.trunc(offset ?? 0))
      return readText(file).slice(from, from + 24_000)
    },
  })))
  undo.push(agent.ctx.tools.register(defineTool({
    name: 'review_write', description: '写 stuck.md 说明卡在哪里。', output,
    parameters: { path: { type: 'string', required: true }, text: { type: 'string', required: true } },
    async execute({ path, text }) {
      signal.throwIfAborted()
      const file = localFile(dir, path)
      if (file !== join(dir, 'stuck.md')) throw new Error('这里只可写 stuck.md')
      writeFile(file, text)
      return '已写入。'
    },
  })))
  let running = false
  undo.push(agent.ctx.tools.register(defineTool({
    name: 'review_node', description: '运行审查台命令，分别填写脚本路径和参数。', output,
    parameters: { script: { type: 'string', required: true },
      args: { type: 'array', items: { type: 'string' }, required: true } },
    async execute({ script, args }, exec) {
      const combined = AbortSignal.any([signal, exec.signal])
      combined.throwIfAborted()
      if (running) throw new Error('请等当前命令结束')
      if (resolve(dir, script) !== bench) throw new Error('只可运行审查台试玩命令')
      const denied = validatePlayerCommand(spec, args)
      if (denied) return denied
      const temp = Buffer.from(`for (const k of ['TMP','TEMP','TMPDIR']) process.env[k] = ${JSON.stringify(dir)}`).toString('base64')
      const run = sandboxedChecks(ctx, ['--permission', `--allow-fs-read=${roundDir}`, `--allow-fs-read=${BENCH_DIR}`,
        `--allow-fs-write=${dir}`, '--import', `data:text/javascript;base64,${temp}`], { outputLimit: 64 * 1024 })
      running = true
      try {
        removeDeadLock(dir, '.bench.lock')
        const result = await run([bench, ...args], dir, 130_000, combined, false)
        return `退出码 ${result.code ?? '无'}\n${processOutput(result)}`
      } finally { running = false }
    },
  })))
  return () => { for (const dispose of undo.reverse()) dispose() }
}

/** The plugin does not declare sessionQuery in `inject`, so a property read throws; ask for it by name. */
function sessionQueryOf(ctx: Context) {
  const query = ctx.get('sessionQuery')
  if (!query) throw new Error('dsh sessionQuery 服务不可用')
  return query
}

export function createReviewHost(
  ctx: Context, options: ReviewOptions, backup: PoolModel[], restMs: number, teamDir: string, hiddenTools: readonly string[] = [],
): ReviewHost {
  const live = new Map<string, Live>()
  const opening = new Map<string, { spec: ReviewSession; signal: AbortSignal }>()
  const protectedAgents = new WeakSet<Agent>()
  const reviewRoot = resolve(teamDir, 'review')
  const retryFile = (slot: Live) => localFile(teamDir, join('review-control', basename(slot.spec.roundDir), `${slot.spec.name}-retry.txt`))
  const workspace = new Map<string, Awaited<ReturnType<Context['workspaceRegistry']['create']>>>()
  const log = (text: string) => ctx.logger.info('gamebot review: %s', text)
  const pool = new ModelPool(restMs, log)
  const primaries = [options.reviewPlayer, options.reviewFixer]
  const primaryKeys = new Set(primaries.map(modelKey))
  const routes = [...new Map([...primaries, ...backup.filter(route => !primaryKeys.has(modelKey(route)))].map(route => [modelKey(route), route])).values()]
  const hasModel = async (route: PoolModel): Promise<boolean> => {
    const deadline = AbortSignal.timeout(10_000)
    try { return Boolean(await abortable(ctx.llm.resolveModelInfo(route.provider, route.model, deadline), deadline)) }
    catch { return false }
  }
  const pick = async (slot: Live, signal: AbortSignal) => {
    const primary = modelKey(slot.spec.model)
    while (true) {
      pool.entries = await abortable(Promise.all(routes.map(async route => ({ route, found: await hasModel(route) }))), signal)
      signal.throwIfAborted()
      const available = pool.available()
      const route = available.find(route => modelKey(route) === primary) ?? available[0]
      if (route) {
        slot.agent.model.select({ provider: route.provider, model: route.model, reasoningEffort: ReasoningEffortId(route.effort ?? 'high') })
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
    const prior = live.get(id)
    if (prior?.agent === agent && !prior.signal.aborted) return
    prior?.cleanup()
    try { ctx.get('sessionTitle')?.rename(agent.session, spec.name) } catch { /* The session id remains usable. */ }
    const controller = new AbortController()
    const combined = AbortSignal.any([spec.roundSignal ?? signal, controller.signal])
    const undo: Array<() => void> = []
    if (spec.role === 'player') {
      agent.session.append('sandbox/mode', { mode: 'read-only' })
      undo.push(equipReviewTools(ctx, agent, spec, combined))
    } else {
      const presets = ctx.get('permissionPresets')
      if (!presets) throw new Error('修复会话缺少 workspace-write 权限服务')
      presets.set(agent.session, 'workspace-write')
      for (const name of new Set([...hiddenTools, ...PRIVATE_TOOLS])) {
        try { undo.push(agent.ctx.tools.restrict({ deny: [name] })) }
        catch (error) { if (!/unknown global tool/.test(errorMessage(error))) throw error }
      }
    }
    setApprovalPolicy(agent.session, 'never')
    const abortTurn = () => agent.cancel({ kind: 'user' })
    combined.addEventListener('abort', abortTurn, { once: true })
    const slot: Live = { agent, spec, last: Date.now(), controller, signal: combined, cleanup() {
      combined.removeEventListener('abort', abortTurn)
      controller.abort()
      for (const dispose of undo.reverse()) dispose()
    } }
    if (existsSync(retryFile(slot))) slot.error = { message: '继续上次中断的会话', kind: 'quota' }
    live.set(id, slot)
  }

  ctx.on('agent/created', ({ agent }) => {
    const cwd = agent.session.header.cwd
    if (!cwd || resolve(cwd, '..') !== reviewRoot || !/^r\d+$/.test(basename(cwd))) return
    protect(agent)
    const id = String(agent.id)
    const pending = opening.get(id)
    if (pending && !pending.signal.aborted) install(id, agent, pending.spec, pending.signal)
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
    const slot = live.get(String(agent.id))
    if (slot?.agent === agent) { slot.cleanup(); live.delete(String(agent.id)) }
  })
  ctx.effect(() => () => {
    for (const slot of live.values()) {
      slot.agent.cancel({ kind: 'user' })
      slot.cleanup()
    }
    live.clear()
  }, 'gamebot: review sessions')

  return {
    hasModel,
    async create(spec, signal) {
      signal.throwIfAborted()
      let root = workspace.get(spec.roundDir)
      if (!root) {
        root = await abortable(ctx.workspaceRegistry.create(spec.roundDir, `Gamebot 审查 ${basename(spec.roundDir)}`), signal)
        workspace.set(spec.roundDir, root)
      }
      signal.throwIfAborted()
      const id = SessionId(`session-${randomUUID()}`)
      opening.set(String(id), { spec, signal })
      try {
        const created = await abortable(ctx.sessionController.create({ workspaceId: root.id, sessionId: id }), signal)
        signal.throwIfAborted()
        const resolved = await abortable(ctx.sessionController.resolveAgent(created.sessionId), signal)
        if ('error' in resolved) throw new Error('无法打开审查会话')
        signal.throwIfAborted()
        install(String(id), resolved.agent, spec, signal)
        return String(id)
      } finally {
        opening.delete(String(id))
        if (signal.aborted && live.has(String(id))) await this.stop(String(id))
      }
    },
    async restore(id, spec, signal) {
      signal.throwIfAborted()
      const current = live.get(id)
      if (current?.signal.aborted === false) return true
      opening.set(id, { spec, signal })
      try {
        const resolved = await abortable(ctx.sessionController.resolveAgent(SessionId(id)), signal)
        signal.throwIfAborted()
        if ('error' in resolved || resolve(resolved.agent.session.header.cwd ?? '') !== resolve(spec.roundDir)) return false
        install(id, resolved.agent, spec, signal)
        if (spec.role === 'fixer' && resolved.agent.status === 'idle') {
          const history = await abortable(sessionQueryOf(ctx).readSession(SessionId(id)), signal)
          const events = history.events.slice(history.inheritedEventCount)
          const last = events.findLast(event => event.type === 'turn/end' || event.type === 'turn/start'
            || event.type === 'user/message' || (event.type === 'agent/inbox/spliced' && (event.data.inserted.length > 0 || event.data.outcome === 'canceled')))
          const slot = live.get(id)!
          const reason = last?.type === 'turn/end' ? last.data.reason : undefined
          slot.interrupted = !!last && (!reason || reason.kind === 'interrupted' || reason.kind === 'aborted')
          if (reason?.kind === 'error') slot.error ??= reviewFailure(reason.error)
        }
        return true
      } finally { opening.delete(id) }
    },
    async send(id, text, signal, recovering) {
      const slot = live.get(id)
      if (!slot) throw new Error('会话已消失')
      const combined = AbortSignal.any([slot.signal, signal])
      if (slot.retry) await abortable(slot.retry, combined)
      if (recovering) {
        // The done token identifies this particular request, even after inbox consumption.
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
    async stop(id) {
      const slot = live.get(id)
      const timeout = AbortSignal.timeout(Math.ceil(options.reviewStopSeconds * 1000))
      if (!slot) {
        const session = SessionId(id)
        const agent = ctx.agents.get(session)
        if (agent) {
          ctx.sessionController.cancel({ sessionId: session })
          await abortable(agent.whenIdle(), timeout)
        }
        return
      }
      slot.controller.abort()
      slot.agent.cancel({ kind: 'user' })
      await abortable(slot.agent.whenIdle(), timeout)
      slot.cleanup()
      if (live.get(id) === slot) live.delete(id)
      if (slot.endedWithError !== undefined) return { status: 'failed', error: slot.endedWithError }
    },
  }
}
