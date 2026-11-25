/*
 * 启动受限检查、API 子进程和审查台工作进程，转发协议并管理退出。
 */
import type { Context } from '@deepseek-ai/cordis'
import { dirname, join, resolve } from 'node:path'
import { realpathSync } from 'node:fs'
import { createInterface } from 'node:readline'
import type { Readable, Writable } from 'node:stream'
import { BENCH_DIR, inside, removeDeadLock } from '../review/files.ts'
import type { CheckProcess, RunCheckProcess } from '../team/checks.ts'

// The subprocess provider is mounted by dsh and is a transitive dependency.
interface Subprocess {
  stdin?: Writable
  stdout?: Readable
  stderr?: Readable
  collected: Partial<Record<'stdout' | 'stderr', { readFrom(offset: number): { text: string; lossy: boolean } }>>
  done: Promise<{ exitCode: number | null }>
  terminate(): void
  waitForExit(): Promise<boolean>
}
/** Terminating can throw EPIPE when the Windows job owner is already gone; an uncaught throw from a timer kills dsh. */
function stop(child: { terminate(): void }): void {
  try { child.terminate() } catch { /* The process is already gone or its job owner closed. */ }
}
type Stdio = {
  stdin: 'ignore' | 'pipe'
  stdout: 'pipe' | { maxBytes: number }
  stderr: 'pipe' | { maxBytes: number }
}
interface SubprocessProvider {
  spawn(spec: { argv: readonly string[]; cwd: string; stdio: Stdio; signal: AbortSignal; graceMs: number; env: NodeJS.ProcessEnv }): Subprocess
}
const collected = (maxBytes: number) => ({ maxBytes })
const apiOutputLimit = 32 * 1024 * 1024
const marker = 'GAMEBOT_CHECK '
const startsModule = resolve(BENCH_DIR, '../../seed/checks/lib/starts.mjs')

function nodeLauncher(ctx: Context, nodeFlags: readonly string[], cwd: string, workspaceRoot = cwd) {
  const sandbox = ctx.get('sandbox')
  const subprocess = ctx.get('subprocess') as SubprocessProvider | undefined
  if (!sandbox || !subprocess) throw new Error('工作目录沙箱服务不可用')
  return async (command: string[], stdio: Stdio, signal: AbortSignal, broker: false | 'check' | 'bench' = false, childSignal = signal) => {
    signal.throwIfAborted()
    const argv = [process.execPath, ...nodeFlags, ...command]
    const confined = await sandbox.confine(argv, { mode: 'workspace-write', workspaceRoot }, signal)
    signal.throwIfAborted()
    if (confined.argv.length <= argv.length) throw new Error('沙箱未提供受限的启动命令')
    return subprocess.spawn({
      argv: confined.argv, cwd, stdio, signal: childSignal, graceMs: 1000,
      env: { NODE_OPTIONS: undefined, NODE_PATH: undefined, GAMEBOT_CHECK_BROKER: broker === 'check' ? '1' : undefined,
        GAMEBOT_BENCH_BROKER: broker === 'bench' ? '1' : undefined },
    })
  }
}

async function outcome(child: Subprocess, timer: AbortSignal): Promise<CheckProcess> {
  const { exitCode } = await child.done
  const stdout = child.collected.stdout?.readFrom(0)
  const stderr = child.collected.stderr?.readFrom(0)
  return {
    code: exitCode, timedOut: timer.aborted, truncated: Boolean(stdout?.lossy || stderr?.lossy),
    stdout: stdout?.text ?? '', stderr: stderr?.text ?? '',
  }
}

const benchMarker = 'GAMEBOT_BENCH_API '

function benchApiBridge(checker: Subprocess, signal: AbortSignal,
  launch: (world: string, signal: AbortSignal) => Promise<Subprocess>,
  diagnostics: (text: string) => void,
) {
  const controller = new AbortController()
  const confinedSignal = AbortSignal.any([signal, controller.signal])
  const wire = createInterface({ input: checker.stderr!, crlfDelay: Infinity })
  let active: { id: number; child: Subprocess } | undefined
  const tasks = new Set<Promise<void>>()
  const send = (frame: object) => {
    if (!confinedSignal.aborted && !checker.stdin!.destroyed) checker.stdin!.write(benchMarker + JSON.stringify(frame) + '\n')
  }
  checker.stdin!.on('error', () => controller.abort())
  const bridge = (async () => {
    for await (const line of wire) {
      if (!line.startsWith(benchMarker)) { diagnostics(line + '\n'); continue }
      const { type, id, world, line: request } = JSON.parse(line.slice(benchMarker.length))
      if (type === 'open' && Number.isSafeInteger(id) && !active) {
        try {
          const child = await launch(world, confinedSignal)
          active = { id, child }
          const end = (reason: string) => {
            if (active?.child !== child) return
            active = undefined
            send({ type: 'end', id, reason })
          }
          let bytes = 0
          child.stdin!.on('error', () => { end('无法向 api.mjs 写入请求'); stop(child) })
          child.stdout!.setEncoding('utf8').on('data', (text: string) => {
            if (active?.child !== child) return
            bytes += Buffer.byteLength(text)
            if (bytes <= apiOutputLimit) send({ type: 'data', id, text })
            else { end('api.mjs 输出超过会话长度限制'); stop(child) }
          })
          child.stdout!.on('error', () => { end('无法读取 api.mjs 回答'); stop(child) })
          const task = child.done.then(
            ({ exitCode }) => end(`api.mjs 已退出（退出码 ${exitCode ?? '无'}）`),
            () => end('无法在沙箱内运行 api.mjs'),
          ).finally(async () => { stop(child); await child.waitForExit() })
          tasks.add(task)
          void task.catch(() => {}).finally(() => tasks.delete(task))
        } catch {
          send({ type: 'end', id, reason: '无法在工作目录沙箱内运行 api.mjs' })
        }
      } else if (active && active.id === id) {
        if (type === 'write' && typeof request === 'string') active.child.stdin!.write(request)
        if (type === 'close') {
          const { child } = active
          active = undefined
          child.stdin?.end()
          const force = setTimeout(() => stop(child), 1000)
          void child.done.catch(() => {}).finally(() => clearTimeout(force))
        }
      }
    }
  })().catch(() => { controller.abort(); stop(checker) })
  return async () => {
    wire.close()
    controller.abort()
    if (active) stop(active.child)
    await bridge
    await Promise.allSettled(tasks)
  }
}

function apiLauncher(ctx: Context, workspaceRoot: string, allowed: string, exact = false) {
  return (path: string, signal: AbortSignal) => {
    const world = realpathSync(path)
    const root = realpathSync(allowed)
    if (exact ? world !== root : !inside(root, world)) throw new Error('审查游戏超出允许的快照目录')
    return nodeLauncher(ctx, ['--permission', `--allow-fs-read=${world}`], world, workspaceRoot)(
      ['api.mjs'], { stdin: 'pipe', stdout: 'pipe', stderr: collected(4000) }, signal)
  }
}

type BenchRequest = { cwd: string; args: string[] } | { cwd: string; type: 'drop' }

function benchProcess(child: Subprocess, outputLimit: number, warn: (error: unknown) => void) {
  let received = ''
  let failed = false
  let overflow = false
  let closing: Promise<boolean> | undefined
  let pending: { id: number; finish(result?: CheckProcess): void } | undefined
  // JSON can escape a single byte as six characters, for each stream.
  const frameLimit = 12 * outputLimit + 1024
  const exited = child.done.catch(() => ({ exitCode: null }))
  let exitCode: number | null = null

  function close(graceful = true): Promise<boolean> {
    return closing ??= Promise.resolve().then(async () => {
      let force: ReturnType<typeof setTimeout> | undefined
      try {
        if (graceful && child.stdin && !child.stdin.destroyed) {
          child.stdin.end()
          force = setTimeout(() => stop(child), 2000)
        } else stop(child)
        if (!await child.waitForExit()) throw new Error('无法确认审查台进程已退出')
        return true
      } catch (error) {
        stop(child)
        warn(error)
        return false
      } finally { clearTimeout(force) }
    })
  }

  function fail() {
    failed = true
    received = ''
    pending?.finish()
    void close(false)
  }

  child.stdin?.on('error', fail)
  child.stdout?.on('error', fail)
  void exited.then(result => {
    exitCode = result.exitCode
    fail()
  })
  child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
    if (failed) return
    const end = chunk.indexOf('\n')
    if ((end === -1 ? chunk.length : end) + received.length > frameLimit) {
      overflow = true
      return fail()
    }
    if (!pending) return fail()
    if (end === -1) {
      received += chunk
      return
    }
    // The worker cannot send a second frame until the host sends another command.
    if (end !== chunk.length - 1) return fail()
    try {
      const frame = JSON.parse(received + chunk.slice(0, end))
      received = ''
      if (!frame || frame.id !== pending.id || !Number.isSafeInteger(frame.code) ||
          typeof frame.stdout !== 'string' || typeof frame.stderr !== 'string' ||
          (frame.truncated !== undefined && typeof frame.truncated !== 'boolean')) return fail()
      if (Buffer.byteLength(frame.stdout) > outputLimit || Buffer.byteLength(frame.stderr) > outputLimit) {
        overflow = true
        return fail()
      }
      pending.finish({ code: frame.code, stdout: frame.stdout, stderr: frame.stderr,
        timedOut: false, truncated: frame.truncated ?? false })
    } catch { fail() }
  })

  return {
    get failed() { return failed },
    close,
    request(id: number, frame: BenchRequest, signal: AbortSignal): Promise<CheckProcess | undefined> {
      return new Promise(resolve => {
        if (failed || signal.aborted || !child.stdin || !child.stdout) {
          fail()
          resolve(undefined)
          return
        }
        pending = { id, finish(result) {
          pending = undefined
          signal.removeEventListener('abort', fail)
          resolve(result)
        } }
        signal.addEventListener('abort', fail, { once: true })
        try {
          child.stdin.write(JSON.stringify({ id, ...frame }) + '\n', error => { if (error) fail() })
        } catch { fail() }
      })
    },
    async failure(timedOut: boolean): Promise<CheckProcess> {
      const code = await close(false) ? (await exited).exitCode : exitCode
      const stderr = child.collected.stderr?.readFrom(0)
      return { code: code || null, stdout: '', stderr: stderr?.text ?? '',
        timedOut, truncated: overflow || Boolean(stderr?.lossy) }
    },
  }
}

interface BenchSettings {
  cwd: string
  workspaceRoot?: string
  worldRoot?: string
  benchDir: string
  outputLimit: number
  prepareWorkspace?(root: string, signal: AbortSignal): Promise<void>
}

const interrupted = (timedOut = false): CheckProcess =>
  ({ code: null, stdout: '', stderr: '', timedOut, truncated: false })

function createBenchPool(
  ctx: Context, nodeFlags: readonly string[], root: string, benchDir: string, outputLimit: number,
  prepareWorkspace: BenchSettings['prepareWorkspace'], worldRoot: string,
) {
  const workerSignal = new AbortController().signal
  const warn = (error: unknown) => ctx.logger.warn('gamebot bench: could not confirm worker exit for %s: %s', root, String(error))
  let worker: ReturnType<typeof benchProcess> | undefined
  let closeApi: (() => Promise<void>) | undefined
  let queue = Promise.resolve()
  let prepared = false
  let id = 0

  async function close(graceful = true): Promise<void> {
    const child = worker
    worker = undefined
    const disconnect = closeApi
    closeApi = undefined
    try { await child?.close(graceful) } finally { await disconnect?.() }
  }

  async function run(cwd: string, args: string[], timeoutMs: number, parent: AbortSignal): Promise<CheckProcess> {
    if (worker?.failed) await close(false)
    if (parent.aborted) return interrupted()
    removeDeadLock(cwd, '.bench.lock')
    if (!worker) {
      const startup = AbortSignal.timeout(timeoutMs)
      const signal = AbortSignal.any([parent, startup])
      try {
        const launch = nodeLauncher(ctx, nodeFlags, root)
        if (!prepared) {
          await prepareWorkspace?.(root, signal)
          prepared = true
        }
        const child = await launch([join(benchDir, 'serve.mjs'), String(outputLimit)],
          { stdin: 'pipe', stdout: 'pipe', stderr: 'pipe' }, signal, 'bench', workerSignal)
        if (child.stderr) closeApi = benchApiBridge(child, workerSignal, apiLauncher(ctx, root, worldRoot, true),
          text => warn(text.trimEnd()))
        worker = benchProcess(child, outputLimit, warn)
      } catch (error) {
        if (signal.aborted) return interrupted(startup.aborted)
        throw error
      }
    }
    if (parent.aborted) return interrupted()
    const timer = AbortSignal.timeout(timeoutMs)
    const result = await worker.request(++id, { cwd, args }, AbortSignal.any([parent, timer]))
    if (result) return result
    const failed = worker
    worker = undefined
    const disconnect = closeApi
    closeApi = undefined
    const failure = await failed.failure(timer.aborted).finally(() => disconnect?.())
    removeDeadLock(cwd, '.bench.lock')
    return failure
  }

  return {
    references: 0,
    enqueue<T>(task: () => Promise<T>): Promise<T> {
      const result = queue.then(task)
      queue = result.then(() => {}, () => {})
      return result
    },
    run,
    async drop(cwd: string): Promise<void> {
      if (!worker) return
      if (worker.failed || (await worker.request(++id, { cwd, type: 'drop' }, AbortSignal.timeout(5000)))?.code !== 0) {
        // A confirmed exit also discards the directory's cached engine.
        await close(false)
      }
    },
    close,
  }
}

const benchPools = new WeakMap<Context, Map<string, ReturnType<typeof createBenchPool>>>()

/** A player owns a lease on the serial worker for its exact sandbox configuration. */
export function benchWorker(ctx: Context, nodeFlags: readonly string[], settings: BenchSettings) {
  const cwd = resolve(settings.cwd)
  const root = resolve(settings.workspaceRoot ?? cwd)
  if (!inside(root, cwd)) throw new Error('审查台会话目录超出工作目录')
  const benchDir = resolve(settings.benchDir)
  const worldRoot = resolve(settings.worldRoot ?? dirname(root))
  const key = JSON.stringify([root, worldRoot, benchDir, nodeFlags, settings.outputLimit])
  let pools = benchPools.get(ctx)
  if (!pools) benchPools.set(ctx, pools = new Map())
  let existing = pools.get(key)
  if (!existing) {
    const flags = benchDir === BENCH_DIR && nodeFlags.includes('--permission')
      ? [...nodeFlags, `--allow-fs-read=${startsModule}`] : nodeFlags
    existing = createBenchPool(ctx, flags, root, benchDir, settings.outputLimit, settings.prepareWorkspace, worldRoot)
    pools.set(key, existing)
  }
  const pool = existing
  pool.references++
  const lease = new AbortController()
  let used = false
  let active: Promise<CheckProcess> | undefined
  let closing: Promise<void> | undefined

  return {
    run(args: string[], timeoutMs: number, parent: AbortSignal): Promise<CheckProcess> {
      const signal = AbortSignal.any([lease.signal, parent])
      if (signal.aborted) return Promise.resolve(interrupted())
      return new Promise((resolve, reject) => {
        const cancelQueued = () => resolve(interrupted())
        signal.addEventListener('abort', cancelQueued, { once: true })
        void pool.enqueue(async () => {
          signal.removeEventListener('abort', cancelQueued)
          if (signal.aborted) return
          used = true
          active = pool.run(cwd, args, timeoutMs, signal)
          try { resolve(await active) } finally { active = undefined }
        }).catch(reject)
      })
    },
    close(): Promise<void> {
      return closing ??= (async () => {
        lease.abort()
        const last = --pool.references === 0
        if (used) {
          // Queue before a lease for this directory can submit more commands.
          void pool.enqueue(() => pool.drop(cwd)).catch(error => {
            ctx.logger.warn('gamebot bench: could not discard engine for %s: %s', cwd, String(error))
          })
        }
        if (last) {
          await pool.enqueue(async () => {
            try { await pool.close() } finally {
              // A newly acquired lease may already be queued behind this close.
              if (pool.references === 0) pools.delete(key)
            }
          })
        } else {
          await active?.catch(() => { /* The caller of run observes the command failure. */ })
        }
      })()
    },
  }
}

/** Uses the same confinement and managed subprocess services as the member's shell. */
export function sandboxedChecks(
  ctx: Context, nodeFlags: readonly string[] = [], settings: { workspaceRoot?: string; outputLimit?: number } = {},
): RunCheckProcess {
  return async (args, cwd, timeoutMs, parent, base) => {
    const script = resolve(cwd, args[0] ?? '')
    const flags = !base && inside(BENCH_DIR, script) && nodeFlags.includes('--permission')
      ? [...nodeFlags, `--allow-fs-read=${startsModule}`] : nodeFlags
    const launchNode = nodeLauncher(ctx, flags, cwd, settings.workspaceRoot)
    const timer = AbortSignal.timeout(timeoutMs)
    const controller = new AbortController()
    const signal = AbortSignal.any([parent, timer, controller.signal])
    const launch = (command: string[], stdio: Stdio, childSignal = signal, broker: false | 'check' = false) =>
      launchNode(command, stdio, childSignal, broker)
    if (!base) {
      const limit = settings.outputLimit ?? 8000
      const option = (flag: string) => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined
      const round = option('--round')
      const world = [join(BENCH_DIR, 'verify.mjs'), join(BENCH_DIR, 'bench.mjs')].includes(script)
        ? option('--world') : script === join(BENCH_DIR, 'frontier.mjs') && round && args.includes('--assign')
          ? join(round, 'play') : undefined
      if (world) {
        const child = await launchNode(args, { stdin: 'pipe', stdout: collected(limit), stderr: 'pipe' }, signal, 'bench')
        let diagnostics = '', truncated = false
        const disconnect = benchApiBridge(child, signal, apiLauncher(ctx, settings.workspaceRoot ?? cwd, resolve(cwd, world), true),
          text => { diagnostics += text; truncated ||= diagnostics.length > limit; diagnostics = diagnostics.slice(-limit) })
        try {
          const result = await outcome(child, timer)
          await disconnect()
          return { ...result, stderr: diagnostics, truncated: result.truncated || truncated }
        } finally { stop(child); await disconnect(); await child.waitForExit() }
      }
      const child = await launch(args, { stdin: 'ignore', stdout: collected(limit), stderr: collected(limit) })
      try { return await outcome(child, timer) } finally { stop(child); await child.waitForExit() }
    }

    // On Windows a restricted child cannot create the named pipes Node uses for
    // piped spawn. Launch each worker from the host with its own confined argv.
    // Only the trusted checker can ask for these fixed workers.
    const checker = await launch(args, { stdin: 'pipe', stdout: collected(1024 * 1024), stderr: 'pipe' }, signal, 'check')
    const workers = new Map<number, Subprocess>()
    const closing = new Map<Subprocess, ReturnType<typeof setTimeout>>()
    const tasks: Promise<unknown>[] = []
    // Give a responsive API and its ACL runner a chance to clean up on EOF.
    const close = (child: Subprocess) => {
      child.stdin?.end()
      closing.set(child, setTimeout(() => stop(child), 2000))
    }
    checker.stdin!.on('error', () => controller.abort())
    const send = (frame: object) => {
      if (!signal.aborted && !checker.stdin!.destroyed) checker.stdin!.write(`${JSON.stringify(frame)}\n`)
    }
    const wire = createInterface({ input: checker.stderr!, crlfDelay: Infinity })
    const bridge = (async () => {
      for await (const line of wire) {
        if (!line.startsWith(marker)) continue
        const frame = JSON.parse(line.slice(marker.length))
        if (frame.type === 'grammar' || frame.type === 'kit') {
          const type = frame.type
          const checkTimer = AbortSignal.timeout(Math.min(120_000, frame.ms))
          const command = type === 'kit' ? ['checks/kit/selftest.mjs'] : ['grammar/parse.mjs', '--examples']
          tasks.push((async () => {
            const child = await launch(command, {
              stdin: 'ignore', stdout: collected(4000), stderr: collected(4000),
            }, AbortSignal.any([signal, checkTimer]))
            try {
              const result = await outcome(child, checkTimer)
              const text = [result.stdout, result.stderr].filter(Boolean).join('\n')
              send({ type, ok: result.code === 0 && !result.timedOut && !result.truncated,
                text: result.timedOut ? '检查运行超时' : text || `检查退出码 ${result.code ?? '无'}` })
            } finally { stop(child); await child.waitForExit() }
          })().catch(() => send({ type, ok: false, text: '无法在工作目录沙箱内运行检查' })))
          continue
        }
        const id = frame.id
        // Gameplay, replay, map and registered starts each have their own API worker.
        if (id !== 0 && id !== 1 && id !== 2 && id !== 3) continue
        if (frame.type === 'open' && !workers.has(id)) {
          try {
            const child = await launch(['api.mjs'], { stdin: 'pipe', stdout: 'pipe', stderr: collected(4000) })
            workers.set(id, child)
            const end = (reason: string) => {
              if (workers.get(id) === child) { workers.delete(id); send({ type: 'end', id, reason }) }
            }
            let bytes = 0
            child.stdin!.on('error', () => { end('无法向 api.mjs 写入请求'); stop(child) })
            child.stdout!.setEncoding('utf8').on('data', (text: string) => {
              if (workers.get(id) !== child) return
              bytes += Buffer.byteLength(text)
              if (bytes <= apiOutputLimit) send({ type: 'data', id, text })
              else { end('api.mjs 输出超过长度限制'); stop(child) }
            })
            tasks.push(child.done.then(({ exitCode }) => {
              end(`api.mjs 已退出（退出码 ${exitCode ?? '无'}）`)
            }, () => end('无法在工作目录沙箱内运行 api.mjs')).finally(async () => {
              clearTimeout(closing.get(child))
              closing.delete(child)
              stop(child)
              await child.waitForExit()
            }))
          } catch { send({ type: 'end', id, reason: '无法在工作目录沙箱内运行 api.mjs' }) }
        }
        const child = workers.get(id)
        if (frame.type === 'write') child?.stdin?.write(frame.line)
        if (frame.type === 'close' && child) {
          workers.delete(id)
          close(child)
        }
      }
    })().catch(() => controller.abort())
    try {
      const result = await outcome(checker, timer)
      if (result.code !== 0) controller.abort()
      return result
    } catch (error) {
      controller.abort()
      throw error
    } finally {
      wire.close()
      await bridge
      for (const child of workers.values()) close(child)
      workers.clear()
      await Promise.allSettled([...tasks, checker.waitForExit()])
      controller.abort()
    }
  }
}
