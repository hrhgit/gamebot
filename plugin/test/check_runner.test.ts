/*
 * 模拟基础检查的沙箱协议和子进程退出时序，验证清理失败的诊断与隔离。
 */
import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { format } from 'node:util'
import type { Context } from '@deepseek-ai/cordis'
import { sandboxedChecks } from '../src/dsh/check_runner.ts'
import { CheckCleanupError } from '../src/team/checks.ts'

function child() {
  const done = Promise.withResolvers<{ exitCode: number }>()
  return {
    stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), collected: {},
    done: done.promise, finish: () => done.resolve({ exitCode: 0 }), fail: done.reject,
    terminate() {}, async waitForExit() { return true },
  }
}

function broker(workers: ReturnType<typeof child>[], checker = child()) {
  const handles = [checker, ...workers]
  const frames: Array<{ type: string; id?: number; reason?: string; ok?: boolean; text?: string }> = []
  checker.stdin.setEncoding('utf8').on('data', (line: string) => frames.push(JSON.parse(line)))
  const warnings: string[] = []
  const ctx = {
    logger: { warn: (...args: unknown[]) => warnings.push(format(...args)) },
    get(service: string) {
      if (service === 'sandbox') return { confine: (argv: string[]) => ({ argv: ['fixture', ...argv] }) }
      if (service === 'subprocess') return { spawn: () => { assert.ok(handles.length); return handles.shift() } }
    },
  } as unknown as Context
  const result = sandboxedChecks(ctx)(['checker.mjs'], process.cwd(), 30_000, new AbortController().signal, true)
  return {
    frames, warnings,
    send(frame: object) { checker.stderr.write('GAMEBOT_CHECK ' + JSON.stringify(frame) + '\n') },
    finish() { checker.stderr.end(); checker.finish(); return result },
  }
}

test('an asynchronous EPIPE on delayed worker termination stays local while the checker is running', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const first = child(), replacement = child()
  const brokenPipe = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })
  let signalled = false, waited = false
  first.terminate = () => {
    signalled = true
    queueMicrotask(() => first.fail(brokenPipe))
  }
  first.waitForExit = async () => { waited = true; throw brokenPipe }
  const check = broker([first, replacement])
  check.send({ type: 'open', id: 0 })
  check.send({ type: 'close', id: 0 })
  check.send({ type: 'open', id: 0 })
  await nextTurn()
  assert.ok(first.stdin.writableEnded)
  t.mock.timers.tick(1999)
  assert.equal(signalled, false)
  t.mock.timers.tick(1)
  await nextTurn()
  const earlyWarnings = [...check.warnings]
  replacement.stdout.write('still running')
  replacement.finish()
  await nextTurn()
  await assert.rejects(check.finish(), error => error instanceof CheckCleanupError && error.cause === brokenPipe)
  assert.ok(signalled && waited)
  assert.equal(earlyWarnings.length, 1)
  assert.match(earlyWarnings[0], /api\.mjs.*0.*write EPIPE/)
  assert.deepEqual(check.frames.map(frame => frame.type), ['data', 'end'])
  assert.equal(check.frames[0].text, 'still running')
})

test('an active API worker failure reaches its checker and keeps its original diagnostic', async () => {
  const worker = child()
  const check = broker([worker])
  check.send({ type: 'open', id: 1 })
  await nextTurn()
  worker.fail(new Error('runner IPC disconnected'))
  await nextTurn()
  assert.equal((await check.finish()).code, 0)
  assert.equal(check.frames.length, 1)
  assert.match(check.frames[0].reason ?? '', /api\.mjs/)
  assert.equal(check.frames[0].id, 1)
  assert.match(check.warnings.join('\n'), /api\.mjs.*1.*runner IPC disconnected/)
})

test('a failed grammar worker exit sends just one failed reply', async () => {
  const grammar = child()
  grammar.waitForExit = async () => { throw new Error('grammar job exit unconfirmed') }
  const check = broker([grammar])
  check.send({ type: 'grammar', ms: 5000 })
  await nextTurn()
  grammar.finish()
  await nextTurn()
  await assert.rejects(check.finish(), /grammar/)
  assert.deepEqual(check.frames.map(frame => [frame.type, frame.ok]), [['grammar', false]])
  assert.match(check.warnings.join('\n'), /grammar.*grammar job exit unconfirmed/)
})

test('a successful checker report requires confirmed exit of its managed processes', async () => {
  for (const wait of [async () => false, async () => { throw new Error('unconfirmed job') }]) {
    const checker = child()
    checker.waitForExit = wait
    const check = broker([], checker)
    await nextTurn()
    await assert.rejects(check.finish(), error => error instanceof CheckCleanupError && /主检查/.test(error.message))
    assert.equal(check.warnings.length, 1)
  }
})

test('a checker failure keeps its original cause when its cleanup also fails', async () => {
  const checker = child()
  const directFailure = new Error('checker failed before returning its report')
  checker.waitForExit = async () => { throw new Error('cleanup also failed') }
  const check = broker([], checker)
  await nextTurn()
  checker.fail(directFailure)
  await assert.rejects(check.finish(), error => error === directFailure)
  assert.match(check.warnings.join('\n'), /cleanup also failed/)
})
