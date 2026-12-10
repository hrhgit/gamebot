/*
 * 在实际 Windows Job 和 ACL 沙箱内注入终止管道错误，验证宿主保留活跃句柄、
 * 回收已退出的 runner，并继续向持有句柄的调用方报告原始错误。
 */
import assert from 'node:assert/strict'
import childProcess, { type SpawnOptions } from 'node:child_process'
import { getEventListeners, once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire, syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'

test('Windows Job releases a failed owner only after its runner exits, including during disposal', {
  skip: process.platform !== 'win32', timeout: 40_000,
}, async t => {
  const dsh = createRequire(createRequire(import.meta.url).resolve('@deepseek-ai/dsh/package.json'))
  const { LocalSubprocessRuntime } = await import(pathToFileURL(dsh.resolve('@deepseek-ai/dsh-subprocess-local')).href)
  const { LocalSandboxProvider } = await import(pathToFileURL(dsh.resolve('@deepseek-ai/dsh-sandbox-local')).href)
  const ctx = new Context()
  const runtime = new LocalSubprocessRuntime(ctx)
  const sandbox = new LocalSandboxProvider(ctx, { runnerCommand: [], runnerFailureSignatures: [], probeTimeoutMs: 5000 })
  const cwd = await mkdtemp(join(tmpdir(), 'gamebot-win-job-'))
  const script = join(cwd, 'held-worker.mjs')
  const fault = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })
  const spawn = childProcess.spawn
  let finishRunner: (() => void) | undefined
  let runnerExit: Promise<void> | undefined
  const hook = t.mock.method(childProcess, 'spawn', (file: string, args: string[], options: SpawnOptions) => {
    if (!args.includes(script)) return spawn(file, args, options)
    assert.ok(Array.isArray(options.stdio) && options.stdio.includes('ipc'))
    assert.ok(args.some(arg => arg.includes('dsh-sandbox-windows-acl')))
    const runner = spawn(file, args, options)
    const send = runner.send!.bind(runner)
    const kill = runner.kill.bind(runner)
    runnerExit = new Promise(resolve => runner.once('exit', () => resolve()))
    finishRunner = () => { kill('SIGKILL') }
    t.mock.method(runner, 'send', (frame: { type: string }, callback: (err: Error | null) => void) => {
      if (frame.type !== 'terminate') return send(frame, callback)
      queueMicrotask(() => callback(fault))
      return false
    })
    // Hold only this fixture's native runner until the test observes the pending cleanup.
    t.mock.method(runner, 'kill', () => true)
    return runner
  })
  syncBuiltinESMExports()
  try {
    await writeFile(script, 'console.log("ready"); setInterval(() => {}, 60000)')
    for (const duringShutdown of [false, true]) {
      const signal = AbortSignal.any([t.signal])
      const confined = await sandbox.confine([process.execPath, script], { mode: 'workspace-write', workspaceRoot: cwd }, signal)
      const handle = runtime.spawn({ argv: confined.argv, cwd, signal, graceMs: 1000,
        stdio: { stdin: 'ignore', stdout: 'pipe', stderr: { maxBytes: 1000 } } })
      const [ready] = await once(handle.stdout, 'data', { signal })
      assert.equal(String(ready).trim(), 'ready')
      handle.terminate()
      await assert.rejects(handle.done, error => error === fault)
      await assert.rejects(handle.waitForExit(), error => error === fault)
      let disposalFinished = false
      const disposal = duringShutdown ? runtime.disposeManagedProcesses().then(
        () => { disposalFinished = true }, (error: unknown) => { disposalFinished = true; return error },
      ) : undefined
      await nextTurn()
      assert.equal(runtime.live.size, 1)
      assert.equal(disposalFinished, false)
      assert.ok(finishRunner && runnerExit)
      finishRunner()
      await runnerExit
      await nextTurn()
      assert.equal(runtime.live.size, 0)
      assert.equal(getEventListeners(signal, 'abort').length, 0)
      await assert.rejects(handle.waitForExit(), error => error === fault)
      if (duringShutdown) assert.equal(await disposal, fault)
      await runtime.disposeManagedProcesses()
      finishRunner = undefined
    }
  } finally {
    finishRunner?.()
    await runnerExit
    hook.mock.restore()
    syncBuiltinESMExports()
    try { await ctx.fiber.dispose() } finally { await rm(cwd, { recursive: true, force: true, maxRetries: 3 }) }
  }
})
