import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createUserMessage, ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import { randomUUID } from 'node:crypto'
import { lstatSync, readdirSync, unlinkSync } from 'node:fs'
import { basename, isAbsolute, join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { BENCH_DIR, KIT_DIR, inside, localFile, readText, removeDeadLock, writeFile } from '../review/files.ts'
import { processOutput } from '../review/gate.ts'
import type { ReviewHost, ReviewOptions, ReviewSession, Turn } from '../review/types.ts'
import { BLOCKED, EXHAUSTED, createFallback } from '../team/fallback.ts'
import { ModelPool, modelKey, type PoolModel } from '../team/pool.ts'
import { sandboxedChecks } from './check_runner.ts'

interface Live {
  agent: Agent
  spec: ReviewSession
  last: number
  route?: PoolModel
  error?: string
  retry?: Promise<void>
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

/** Player tools expose the bench, never a general shell or access to the game sources. */
function equip(ctx: Context, agent: Agent, spec: ReviewSession, signal: AbortSignal): () => void {
  const { roundDir, dir, role } = spec
  const isPlayer = role === 'player'
  const fix = localFile(roundDir, 'fix')
  const sol = localFile(roundDir, 'sol')
  const player = resolve(dir)
  const bench = join(BENCH_DIR, 'bench.mjs')
  const verify = join(BENCH_DIR, 'verify.mjs')
  const allowedNames = new Set<string>()
  const undo = [agent.ctx.tools.guard(exec => allowedNames.has(exec.name) ? undefined : '这个工具在这里不可用。')]
  function register(tool: ToolDefinition): void {
    allowedNames.add(tool.name)
    undo.push(agent.ctx.tools.register(tool))
  }
  function pathOf(path: string, mutable = false): string {
    const requested = isAbsolute(path) ? resolve(path) : resolve(isPlayer ? player : roundDir, path)
    const docs = [join(BENCH_DIR, 'README.md'), join(KIT_DIR, 'README.md')]
    if (!mutable && docs.includes(requested)) return requested
    if (isPlayer) {
      const file = localFile(player, requested)
      if (mutable && file !== join(player, 'stuck.md')) throw new Error('请通过审查台保存试玩记录')
      return file
    }
    const roots = mutable ? [fix, sol] : [fix, sol, localFile(roundDir, 'play'), localFile(roundDir, 'players')]
    const root = roots.find(root => inside(root, requested))
    if (!root) {
      if (!mutable && requested === join(roundDir, 'branches.json')) return localFile(roundDir, requested)
      throw new Error('文件超出可以访问的目录')
    }
    return requested === root ? localFile(roundDir, root) : localFile(root, requested)
  }
  register(defineTool({
    name: 'review_read', description: '读取 README、自己的记录或允许读取的文件。offset 从开头的字符数算起。', output,
    parameters: { path: { type: 'string', required: true }, offset: { type: 'number' } },
    async execute({ path, offset }) {
      signal.throwIfAborted()
      const file = pathOf(path)
      const stat = lstatSync(file)
      if (stat.isDirectory()) return readdirSync(file).sort().join('\n')
      if (!stat.isFile()) throw new Error('只能读取普通文件')
      const text = readText(file)
      const start = Math.max(0, Math.trunc(offset ?? 0))
      return text.slice(start, start + 24_000)
    },
  }))
  register(defineTool({
    name: 'review_write', description: isPlayer ? '写 stuck.md 说明卡在哪里。' : '在 fix/ 或 sol/ 下写文件。', output,
    parameters: { path: { type: 'string', required: true }, text: { type: 'string', required: true } },
    async execute({ path, text }) {
      signal.throwIfAborted()
      writeFile(pathOf(path, true), text)
      return '已写入。'
    },
  }))
  if (!isPlayer) {
    register(defineTool({
      name: 'review_edit', description: '在允许修改的文件中，替换一处唯一且精确匹配的原文。', output,
      parameters: { path: { type: 'string', required: true }, before: { type: 'string', required: true }, after: { type: 'string', required: true } },
      async execute({ path, before, after }) {
        signal.throwIfAborted()
        const file = pathOf(path, true)
        const text = readText(file)
        const at = text.indexOf(before)
        if (!before || at === -1 || text.indexOf(before, at + before.length) !== -1) return '原文必须精确出现一次。'
        writeFile(file, text.slice(0, at) + after + text.slice(at + before.length))
        return '已修改。'
      },
    }))
    register(defineTool({
      name: 'review_delete', description: '删除 fix/ 或 sol/ 里的一个普通文件。', output,
      parameters: { path: { type: 'string', required: true } },
      async execute({ path }) {
        signal.throwIfAborted()
        const file = pathOf(path, true)
        if (!lstatSync(file).isFile()) throw new Error('只能删除普通文件')
        unlinkSync(file)
        return '已删除。'
      },
    }))
  }
  register(defineTool({
    name: 'review_node', description: '运行任务说明中的 node 命令。script 写脚本路径，args 逐项填命令参数，cwd 可写 fix 或 sol。', output,
    parameters: {
      script: { type: 'string', required: true },
      args: { type: 'array', items: { type: 'string' }, required: true },
      cwd: { type: 'string' },
    },
    async execute({ script, args, cwd }, exec) {
      const combined = AbortSignal.any([signal, exec.signal])
      combined.throwIfAborted()
      const where = isPlayer ? player : cwd === 'sol' || resolve(cwd || fix) === sol ? sol : fix
      const command = resolve(where, script)
      const playable = new Set(['start', 'scene', 'expand', 'do', 'go', 'find', 'note', 'help'])
      if (isPlayer) {
        if (command !== bench || !playable.has(args[0] ?? '') || args.includes('--kit')) throw new Error('只可运行审查台试玩命令')
        const worldAt = args.indexOf('--world')
        const fromAt = args.indexOf('--from')
        if (args[0] === 'start' && (worldAt < 0 || resolve(where, args[worldAt + 1] ?? '') !== localFile(roundDir, 'play'))) {
          throw new Error('开局必须使用冻结的 play 副本')
        }
        const modeAt = args.indexOf('--mode')
        if (args[0] === 'start' && spec.playMode === 'experience'
          && (modeAt < 0 || args[modeAt + 1] !== 'experience' || fromAt >= 0)) {
          throw new Error('这一趟请按说明从开局使用体验模式')
        }
        if (fromAt >= 0) localFile(localFile(roundDir, 'reports/stages'), resolve(where, args[fromAt + 1] ?? ''))
      } else if (command !== verify) {
        localFile(where, command)
        if (!command.endsWith('.mjs')) throw new Error('只可运行工作目录里的 .mjs 文件')
      }
      const verifyArgs = ['--round', roundDir, '--world', fix, '--out', sol]
      const actualDir = command === verify ? sol : where
      if (command === verify || isPlayer) removeDeadLock(actualDir, isPlayer ? '.bench.lock' : '.verify.lock')
      const trustedBench = command === verify || isPlayer
      const readRoots = trustedBench ? [roundDir, BENCH_DIR] : [where]
      // Node's own filesystem permissions also fence the Windows sandbox's private temp area.
      const temp = Buffer.from(`for (const k of ['TMP','TEMP','TMPDIR']) process.env[k] = ${JSON.stringify(actualDir)}`).toString('base64')
      const flags = ['--permission', ...readRoots.map(path => `--allow-fs-read=${path}`),
        `--allow-fs-write=${actualDir}`, '--import', `data:text/javascript;base64,${temp}`]
      const run = sandboxedChecks(ctx, flags, { outputLimit: 64 * 1024 })
      const base = command === join(fix, 'checks', 'base.mjs')
      const arguments_ = command === verify ? verifyArgs : args
      const result = await run([command, ...arguments_], actualDir, 130_000, combined, base)
      return `退出码 ${result.code ?? '无'}\n${processOutput(result)}`
    },
  }))
  return () => { for (const dispose of undo.reverse()) dispose() }
}

export function createReviewHost(
  ctx: Context, options: ReviewOptions, backup: PoolModel[], restMs: number, teamDir: string,
): ReviewHost {
  const live = new Map<string, Live>()
  const opening = new Map<string, { spec: ReviewSession; signal: AbortSignal }>()
  const protectedAgents = new WeakSet<Agent>()
  const reviewRoot = resolve(teamDir, 'review')
  const workspace = new Map<string, Awaited<ReturnType<Context['workspaceRegistry']['create']>>>()
  const log = (text: string) => ctx.logger.info('gamebot review: %s', text)
  const pool = new ModelPool(restMs, log)
  const routes = [...new Map([options.reviewPlayer, options.reviewFixer, ...backup].map(route => [modelKey(route), route])).values()]
  const hasModel = async (route: PoolModel): Promise<boolean> => Boolean(await ctx.llm.resolveModelInfo(route.provider, route.model))
  const refresh = async () => { pool.entries = await Promise.all(routes.map(async route => ({ route, found: await hasModel(route) }))) }
  const fallback = createFallback(pool, refresh, log)
  const pick = (slot: Live, signal: AbortSignal) => fallback.call(slot.spec.model, async route => {
    signal.throwIfAborted()
    slot.agent.model.select({ provider: route.provider, model: route.model, reasoningEffort: ReasoningEffortId(route.effort ?? 'high') })
    slot.route = route
  }, signal)

  function protect(agent: Agent): void {
    if (protectedAgents.has(agent)) return
    protectedAgents.add(agent)
    agent.session.append('sandbox/mode', { mode: 'read-only' })
    setApprovalPolicy(agent.session, 'never')
    agent.ctx.tools.restrict({ allow: [] })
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
    const combined = AbortSignal.any([signal, controller.signal])
    const tools = equip(ctx, agent, spec, combined)
    const abortTurn = () => agent.cancel({ kind: 'user' })
    combined.addEventListener('abort', abortTurn, { once: true })
    live.set(id, { agent, spec, last: Date.now(), controller, signal: combined, cleanup() {
      combined.removeEventListener('abort', abortTurn)
      controller.abort()
      tools()
    } })
  }

  ctx.on('agent/created', ({ agent }) => {
    const cwd = agent.session.header.cwd
    if (!cwd || resolve(cwd, '..') !== reviewRoot || !/^r\d+$/.test(basename(cwd))) return
    protect(agent)
    const id = String(agent.id)
    const pending = opening.get(id)
    if (pending && !pending.signal.aborted) install(id, agent, pending.spec, pending.signal)
  })

  ctx.on('session/event', session => {
    const slot = live.get(String(session.header.id))
    if (slot) slot.last = Date.now()
  })
  ctx.on('agent/error', ({ agent, error }) => {
    const slot = live.get(String(agent.id))
    if (slot) slot.error = errorMessage(error)
  })
  ctx.on('agent/request-error', (payload, next) => {
    const slot = live.get(String(payload.agent.id))
    const error = errorMessage(payload.failure)
    if (slot && (EXHAUSTED.test(error) || BLOCKED.test(error))) {
      slot.error = error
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
        root = await ctx.workspaceRegistry.create(spec.roundDir, `Gamebot 审查 ${basename(spec.roundDir)}`)
        workspace.set(spec.roundDir, root)
      }
      signal.throwIfAborted()
      const id = SessionId(`session-${randomUUID()}`)
      opening.set(String(id), { spec, signal })
      try {
        const created = await ctx.sessionController.create({ workspaceId: root.id, sessionId: id })
        signal.throwIfAborted()
        const resolved = await ctx.sessionController.resolveAgent(created.sessionId)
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
        const resolved = await ctx.sessionController.resolveAgent(SessionId(id))
        signal.throwIfAborted()
        if ('error' in resolved || resolve(resolved.agent.session.header.cwd ?? '') !== resolve(spec.roundDir)) return false
        install(id, resolved.agent, spec, signal)
        return true
      } finally { opening.delete(id) }
    },
    async send(id, text, signal) {
      const slot = live.get(id)
      if (!slot) throw new Error('会话已消失')
      const combined = AbortSignal.any([slot.signal, signal])
      if (slot.retry) await slot.retry
      if (slot.agent.status === 'idle') await pick(slot, combined)
      combined.throwIfAborted()
      delete slot.error
      slot.last = Date.now()
      slot.agent.steer(message(text))
      if (!await ctx.sessions.flush(slot.agent.session)) throw new Error('审查会话收件箱未确认落盘')
    },
    turn(id): Turn {
      const slot = live.get(id)
      if (!slot) return { status: 'failed', error: '找不到会话' }
      if (slot.retry || slot.agent.status === 'running') return { status: 'working', activity: slot.last }
      const failure = slot.error
      if (!failure) return { status: 'idle', activity: slot.last }
      const route = slot.route ?? slot.spec.model
      if (BLOCKED.test(failure) || EXHAUSTED.test(failure)) {
        if (BLOCKED.test(failure)) pool.block(route, '提供方拒绝请求')
        else pool.rest(route)
        slot.retry = pick(slot, slot.signal).then(() => {
          slot.signal.throwIfAborted()
          delete slot.error
          slot.agent.steer(message('从刚才停止的地方接着做，照原来的任务继续。'))
        }).catch(() => { slot.error = '当前没有可继续这一会话的模型' }).finally(() => { delete slot.retry })
        return { status: 'working', activity: slot.last }
      }
      return { status: 'failed', error: failure, activity: slot.last }
    },
    async stop(id) {
      const slot = live.get(id)
      if (!slot) {
        ctx.sessionController.cancel({ sessionId: SessionId(id) })
        return
      }
      slot.controller.abort()
      slot.agent.cancel({ kind: 'user' })
      while (slot.agent.status === 'running' && live.get(id) === slot) await wait(50)
      slot.cleanup()
      live.delete(id)
    },
  }
}
