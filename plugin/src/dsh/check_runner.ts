/*
 * 启动沙箱检查，转发基础检查协议，确认子进程退出并阻止采用清理失败的报告。
 */
import type { Context } from '@deepseek-ai/cordis'
import { createInterface } from 'node:readline'
import type { Readable, Writable } from 'node:stream'
import { CheckCleanupError, type CheckProcess, type RunCheckProcess } from '../team/checks.ts'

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
/** A signal to an already closed Windows Job can throw. Its asynchronous outcome is observed via waitForExit. */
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
const baseOutputLimit = 4 * 1024 * 1024
const apiOutputLimit = 32 * 1024 * 1024
const marker = 'GAMEBOT_CHECK '
function nodeLauncher(ctx: Context, nodeFlags: readonly string[], cwd: string, workspaceRoot = cwd) {
  const sandbox = ctx.get('sandbox')
  const subprocess = ctx.get('subprocess') as SubprocessProvider | undefined
  if (!sandbox || !subprocess) throw new Error('工作目录沙箱服务不可用')
  return async (command: string[], stdio: Stdio, signal: AbortSignal, broker: false | 'check' = false, childSignal = signal) => {
    signal.throwIfAborted()
    const argv = [process.execPath, ...nodeFlags, ...command]
    const confined = await sandbox.confine(argv, { mode: 'workspace-write', workspaceRoot }, signal)
    signal.throwIfAborted()
    if (confined.argv.length <= argv.length) throw new Error('沙箱未提供受限的启动命令')
    return subprocess.spawn({
      argv: confined.argv, cwd, stdio, signal: childSignal, graceMs: 1000,
      env: { NODE_OPTIONS: undefined, NODE_PATH: undefined, GAMEBOT_CHECK_BROKER: broker === 'check' ? '1' : undefined },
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

export function sandboxedChecks(
  ctx: Context, nodeFlags: readonly string[] = [], settings: { workspaceRoot?: string; outputLimit?: number } = {},
): RunCheckProcess {
  return async (args, cwd, timeoutMs, parent, base) => {
    const launchNode = nodeLauncher(ctx, nodeFlags, cwd, settings.workspaceRoot)
    const timer = AbortSignal.timeout(timeoutMs)
    const controller = new AbortController()
    const signal = AbortSignal.any([parent, timer, controller.signal])
    const launch = (command: string[], stdio: Stdio, childSignal = signal, broker: false | 'check' = false) =>
      launchNode(command, stdio, childSignal, broker)
    let cleanupFailure: CheckCleanupError | undefined
    const confirmExit = async (child: Subprocess, name: string) => {
      try {
        if (!await child.waitForExit()) throw new Error('沙箱未能确认进程退出')
      } catch (error) {
        cleanupFailure ??= new CheckCleanupError(name, error)
        throw error
      }
    }
    const collectedOutcome = async (child: Subprocess, timeout: AbortSignal, name: string) => {
      try { return await outcome(child, timeout) } finally { stop(child); await confirmExit(child, name) }
    }
    if (!base) {
      const limit = settings.outputLimit ?? 8000
      const child = await launch(args, { stdin: 'ignore', stdout: collected(limit), stderr: collected(limit) })
      return collectedOutcome(child, timer, args[0])
    }

    // On Windows a restricted child cannot create the named pipes Node uses for
    // piped spawn. Launch each worker from the host with its own confined argv.
    // Only the trusted checker can ask for these fixed workers.
    const checker = await launch(args, { stdin: 'pipe', stdout: collected(baseOutputLimit), stderr: 'pipe' }, signal, 'check')
    const workers = new Map<number, Subprocess>()
    const closing = new Map<Subprocess, ReturnType<typeof setTimeout>>()
    const tasks: Promise<unknown>[] = []
    // Workers can fail while the checker is still running. Observe the whole lifetime
    // now, including waitForExit(), and join the already observed tasks at shutdown.
    const track = (name: string, task: Promise<unknown>) => {
      tasks.push(task.catch(error => { ctx.logger.warn('gamebot check %s: %s', name, String(error)) }))
    }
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
          track(type, (async () => {
            const child = await launch(command, {
              stdin: 'ignore', stdout: collected(4000), stderr: collected(4000),
            }, AbortSignal.any([signal, checkTimer]))
            const result = await collectedOutcome(child, checkTimer, type)
            const text = [result.stdout, result.stderr].filter(Boolean).join('\n')
            send({ type, ok: result.code === 0 && !result.timedOut && !result.truncated,
              text: result.timedOut ? '检查运行超时' : text || `检查退出码 ${result.code ?? '无'}` })
          })().catch(error => {
            send({ type, ok: false, text: '无法在工作目录沙箱内运行检查' })
            throw error
          }))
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
            const name = `api.mjs worker ${id}`
            track(name, child.done.then(({ exitCode }) => {
              end(`api.mjs 已退出（退出码 ${exitCode ?? '无'}）`)
            }, error => {
              end('无法在工作目录沙箱内运行 api.mjs')
              throw error
            }).finally(async () => {
              clearTimeout(closing.get(child))
              closing.delete(child)
              stop(child)
              await confirmExit(child, name)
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
    let result: CheckProcess
    try {
      result = await outcome(checker, timer)
      if (result.code !== 0) controller.abort()
    } catch (error) {
      controller.abort()
      throw error
    } finally {
      wire.close()
      await bridge
      for (const child of workers.values()) close(child)
      workers.clear()
      track('主检查', confirmExit(checker, '主检查'))
      await Promise.all(tasks)
      controller.abort()
    }
    if (cleanupFailure && result.code === 0 && !result.timedOut && !result.truncated) throw cleanupFailure
    return result
  }
}
