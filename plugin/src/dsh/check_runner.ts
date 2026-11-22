import type { Context } from '@deepseek-ai/cordis'
import { createInterface } from 'node:readline'
import type { Readable, Writable } from 'node:stream'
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

async function outcome(child: Subprocess, timer: AbortSignal): Promise<CheckProcess> {
  const { exitCode } = await child.done
  const stdout = child.collected.stdout?.readFrom(0)
  const stderr = child.collected.stderr?.readFrom(0)
  return {
    code: exitCode, timedOut: timer.aborted, truncated: Boolean(stdout?.lossy || stderr?.lossy),
    stdout: stdout?.text ?? '', stderr: stderr?.text ?? '',
  }
}

/** Uses the same confinement and managed subprocess services as the member's shell. */
export function sandboxedChecks(ctx: Context, nodeFlags: readonly string[] = []): RunCheckProcess {
  return async (args, cwd, timeoutMs, parent, base) => {
    const sandbox = ctx.get('sandbox')
    const subprocess = ctx.get('subprocess') as SubprocessProvider | undefined
    if (!sandbox || !subprocess) throw new Error('工作目录沙箱服务不可用')
    const timer = AbortSignal.timeout(timeoutMs)
    const controller = new AbortController()
    const signal = AbortSignal.any([parent, timer, controller.signal])
    const launch = async (command: string[], stdio: Stdio, childSignal = signal, broker = false) => {
      childSignal.throwIfAborted()
      const argv = [process.execPath, ...nodeFlags, ...command]
      const confined = await sandbox.confine(argv, { mode: 'workspace-write', workspaceRoot: cwd }, childSignal)
      childSignal.throwIfAborted()
      if (confined.argv.length <= argv.length) throw new Error('沙箱未提供受限的启动命令')
      return subprocess.spawn({
        argv: confined.argv, cwd, stdio, signal: childSignal, graceMs: 1000,
        env: { NODE_OPTIONS: undefined, NODE_PATH: undefined, GAMEBOT_CHECK_BROKER: broker ? '1' : undefined },
      })
    }
    if (!base) {
      const child = await launch(args, { stdin: 'ignore', stdout: collected(8000), stderr: collected(8000) })
      try { return await outcome(child, timer) } finally { child.terminate(); await child.waitForExit() }
    }

    // On Windows a restricted child cannot create the named pipes Node uses for
    // piped spawn. Launch each worker from the host with its own confined argv.
    // Only the trusted checker can ask for these fixed workers.
    const checker = await launch(args, { stdin: 'pipe', stdout: collected(1024 * 1024), stderr: 'pipe' }, signal, true)
    const workers = new Map<number, Subprocess>()
    const closing = new Map<Subprocess, ReturnType<typeof setTimeout>>()
    const tasks: Promise<unknown>[] = []
    // Give a responsive API and its ACL runner a chance to clean up on EOF.
    const close = (child: Subprocess) => {
      child.stdin?.end()
      closing.set(child, setTimeout(() => child.terminate(), 2000))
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
        if (frame.type === 'grammar') {
          const grammarTimer = AbortSignal.timeout(Math.min(120_000, frame.ms))
          tasks.push((async () => {
            const child = await launch(['grammar/parse.mjs', '--examples'], {
              stdin: 'ignore', stdout: collected(4000), stderr: collected(4000),
            }, AbortSignal.any([signal, grammarTimer]))
            try {
              const result = await outcome(child, grammarTimer)
              const text = [result.stdout, result.stderr].filter(Boolean).join('\n')
              send({ type: 'grammar', ok: result.code === 0 && !result.timedOut,
                text: result.timedOut ? '沟通语法检查超时' : text || `解析器退出码 ${result.code ?? '无'}` })
            } finally { child.terminate(); await child.waitForExit() }
          })().catch(() => send({ type: 'grammar', ok: false, text: '无法在工作目录沙箱内运行解析器' })))
          continue
        }
        const id = frame.id
        // Gameplay, replay, and map each use a dedicated API worker.
        if (id !== 0 && id !== 1 && id !== 2) continue
        if (frame.type === 'open' && !workers.has(id)) {
          try {
            const child = await launch(['api.mjs'], { stdin: 'pipe', stdout: 'pipe', stderr: collected(4000) })
            workers.set(id, child)
            const end = (reason: string) => { if (workers.delete(id)) send({ type: 'end', id, reason }) }
            let bytes = 0
            child.stdin!.on('error', () => { end('无法向 api.mjs 写入请求'); child.terminate() })
            child.stdout!.setEncoding('utf8').on('data', (text: string) => {
              if (!workers.has(id)) return
              bytes += Buffer.byteLength(text)
              if (bytes <= apiOutputLimit) send({ type: 'data', id, text })
              else { end('api.mjs 输出超过长度限制'); child.terminate() }
            })
            tasks.push(child.done.then(({ exitCode }) => {
              end(`api.mjs 已退出（退出码 ${exitCode ?? '无'}）`)
            }, () => end('无法在工作目录沙箱内运行 api.mjs')).finally(async () => {
              clearTimeout(closing.get(child))
              closing.delete(child)
              child.terminate()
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
