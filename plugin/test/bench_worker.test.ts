import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import type { Context } from '@deepseek-ai/cordis'
import { benchWorker } from '../src/dsh/check_runner.ts'

function fixture(t: TestContext, unconfirmed: ('reject' | 'false')[] = []) {
  const temp = realpathSync(tmpdir())
  const cwd = mkdtempSync(join(temp, 'gamebot-bench-worker-'))
  const children: ChildProcess[] = []
  const exits: Promise<unknown>[] = []
  const leases: ReturnType<typeof benchWorker>[] = []
  const warnings: string[] = []
  writeFileSync(join(cwd, 'serve.mjs'), `
    import { existsSync, writeFileSync } from 'node:fs'
    import { join } from 'node:path'
    import { createInterface } from 'node:readline'
    import { setTimeout as wait } from 'node:timers/promises'
    for await (const line of createInterface({ input: process.stdin })) {
      const { id, cwd, args, type } = JSON.parse(line)
      if (type === 'drop') {
        if (existsSync(join(cwd, 'break-drop'))) {
          console.log('bad drop acknowledgement')
          continue
        }
        writeFileSync(join(cwd, 'dropped'), String(process.pid))
        console.log(JSON.stringify({ id, code: 0, stdout: '', stderr: '' }))
        continue
      }
      const [command] = args
      if (command === 'pwd') {
        console.log(JSON.stringify({ id, code: 0, stdout: cwd, stderr: '' }))
        continue
      }
      if (command === 'ok') {
        console.log(JSON.stringify({ id, code: 0, stdout: String(process.pid), stderr: '' }))
        continue
      }
      if (command === 'gate') {
        writeFileSync(join(cwd, 'gate.entered'), '')
        while (!existsSync(join(cwd, 'gate.release'))) await wait(10)
        console.log(JSON.stringify({ id, code: 0, stdout: 'released', stderr: '' }))
        continue
      }
      if (command === 'drop-seen') {
        console.log(JSON.stringify({ id, code: 0, stdout: String(existsSync(join(cwd, 'dropped'))), stderr: '' }))
        continue
      }
      writeFileSync(join(cwd, '.bench.lock.tmp-' + process.pid + '-feedbee1'), '')
      writeFileSync(join(cwd, '.bench.lock.tmp-d3adbeef'), String(process.pid))
      if (command !== 'staging-exit') writeFileSync(join(cwd, '.bench.lock'), String(process.pid), { flag: 'wx' })
      writeFileSync(join(cwd, command + '.entered'), cwd)
      if (command === 'exit' || command === 'staging-exit') process.exit(9)
      if (command === 'malformed') console.log(JSON.stringify({ id: id + 1, code: 0, stdout: '', stderr: '' }))
      if (command === 'large') process.stdout.write('a'.repeat(20000))
      await new Promise(() => setInterval(() => {}, 1000))
    }
  `)
  const ctx = { logger: { warn(message: string, _root: string, error: string) { warnings.push(message + ' ' + error) } }, get(name: string) {
    if (name === 'sandbox') return { async confine(argv: string[], policy: unknown) {
      assert.deepEqual(policy, { mode: 'workspace-write', workspaceRoot: cwd })
      assert.equal(argv[0], process.execPath)
      assert.deepEqual(argv.slice(-2), [join(cwd, 'serve.mjs'), '1024'])
      return { argv: ['sandbox', ...argv] }
    } }
    if (name === 'subprocess') return { spawn(spec: { argv: string[]; cwd: string; stdio: unknown }) {
      assert.equal(spec.argv[0], 'sandbox')
      assert.equal(spec.cwd, cwd)
      assert.deepEqual(spec.stdio, { stdin: 'pipe', stdout: 'pipe', stderr: { maxBytes: 1024 } })
      const child = spawn(spec.argv[1], spec.argv.slice(2), { cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
      const proof = unconfirmed[children.push(child) - 1]
      const done = new Promise<{ exitCode: number | null }>((resolve, reject) => {
        child.once('error', reject)
        child.once('close', exitCode => resolve({ exitCode }))
      })
      exits.push(done)
      return { stdin: child.stdin, stdout: child.stdout, collected: {}, done: proof ? new Promise(() => {}) : done,
        terminate: () => child.kill(), async waitForExit() {
          if (proof === 'reject') throw new Error('exit proof rejected')
          if (proof === 'false') return false
          await done
          return true
        } }
    } }
  } } as unknown as Context
  t.after(async () => {
    await Promise.all(leases.map(lease => lease.close()))
    await Promise.all(exits)
    assert.equal(dirname(realpathSync(cwd)), temp)
    assert.match(basename(cwd), /^gamebot-bench-worker-/)
    rmSync(cwd, { recursive: true })
  })
  const open = (dir = cwd, nodeFlags: string[] = []) => {
    const lease = benchWorker(ctx, nodeFlags, { cwd: dir, workspaceRoot: cwd, benchDir: cwd, outputLimit: 1024 })
    leases.push(lease)
    return lease
  }
  return { cwd, children, open, warnings }
}

test('bench worker waits for exit, clears abandoned locks, and restarts after transport failures', async t => {
  const { cwd, children, open } = fixture(t)
  const worker = open()
  const live = join(cwd, `.bench.lock.tmp-${process.pid}-feedbee1`)
  const unrelated = join(cwd, '.bench.lock.tmp-not-a-lock')
  writeFileSync(live, '')
  writeFileSync(unrelated, '')
  assert.equal(children.length, 0)
  const ok = async () => {
    const result = await worker.run(['ok'], 10_000, t.signal)
    assert.equal(result.code, 0)
    assert.equal(result.stdout, String(children.at(-1)!.pid))
    return children.at(-1)!
  }
  for (const command of ['hang', 'malformed', 'exit', 'staging-exit', 'large']) {
    const child = await ok()
    assert.equal(await ok(), child)
    const result = await worker.run([command], command === 'hang' ? 600 : 10_000, t.signal)
    assert.equal(result.timedOut, command === 'hang')
    assert.equal(result.code, command === 'exit' || command === 'staging-exit' ? 9 : null)
    assert.equal(result.truncated, command === 'large')
    assert.ok(existsSync(join(cwd, command + '.entered')))
    assert.equal(existsSync(join(cwd, '.bench.lock')), false)
    assert.equal(existsSync(join(cwd, `.bench.lock.tmp-${child.pid}-feedbee1`)), false)
    assert.equal(existsSync(join(cwd, '.bench.lock.tmp-d3adbeef')), false)
    assert.equal(existsSync(live), true)
    assert.equal(existsSync(unrelated), true)
    assert.ok(child.exitCode !== null || child.signalCode !== null)
    assert.notEqual(await ok(), child)
  }
  const cancelled = await ok()
  const controller = new AbortController()
  const running = worker.run(['cancel'], 10_000, controller.signal)
  for (let n = 0; n < 100 && !existsSync(join(cwd, 'cancel.entered')); n++) await wait(10)
  assert.ok(existsSync(join(cwd, 'cancel.entered')))
  controller.abort()
  assert.deepEqual(await running, { code: null, stdout: '', stderr: '', timedOut: false, truncated: false })
  assert.ok(cancelled.exitCode !== null || cancelled.signalCode !== null)
  assert.equal(existsSync(join(cwd, '.bench.lock')), false)
  const last = await ok()
  await worker.close()
  assert.equal(last.exitCode, 0)
  assert.equal(children.length, 7)
})

test('same-sandbox players share a FIFO worker, and a queued player survives another player timing out', async t => {
  const { cwd, children, open } = fixture(t)
  const [a, b, separate] = ['a', 'b', 'separate'].map(name => join(cwd, name))
  for (const path of [a, b, separate]) mkdirSync(path)
  const player = open(a)
  const peer = open(b)
  const other = open(separate, ['--no-warnings'])
  const pwd = async (lease: typeof player, expected: string, time = 10_000) => {
    const result = await lease.run(['pwd'], time, t.signal)
    assert.equal(result.code, 0)
    assert.equal(result.stdout, expected)
  }
  assert.equal(children.length, 0)
  await pwd(player, a)
  await pwd(peer, b)
  await pwd(player, a)
  assert.equal(children.length, 1)
  const shared = children[0]!
  await pwd(other, separate)
  assert.equal(children.length, 2)
  const unrelatedLock = join(separate, '.bench.lock')
  writeFileSync(unrelatedLock, '2147483647')

  const hung = player.run(['hang'], 900, t.signal)
  for (let n = 0; n < 100 && !existsSync(join(a, 'hang.entered')); n++) await wait(5)
  assert.ok(existsSync(join(a, 'hang.entered')))
  const queued = pwd(peer, b, 500)
  assert.equal((await hung).timedOut, true)
  await queued
  assert.ok(shared.exitCode !== null || shared.signalCode !== null)
  assert.equal(existsSync(join(a, '.bench.lock')), false)
  assert.equal(readFileSync(unrelatedLock, 'utf8'), '2147483647')
  assert.equal(children.length, 3)
  const restarted = children[2]!
  await player.close()
  assert.equal(restarted.exitCode, null)
  await pwd(peer, b)
  assert.equal(readFileSync(join(a, 'dropped'), 'utf8'), String(restarted.pid))
  await peer.close()
  assert.equal(readFileSync(join(b, 'dropped'), 'utf8'), String(restarted.pid))
  assert.equal(restarted.exitCode, 0)
  assert.equal(children[1]!.exitCode, null)
  await other.close()
  assert.equal(children[1]!.exitCode, 0)
})

test('unconfirmed exits release the old worker and do not retain a lease after a failed drop', async t => {
  const { cwd, children, open, warnings } = fixture(t, ['reject', 'false'])
  const dir = join(cwd, 'peer')
  mkdirSync(dir)
  const first = open()
  const peer = open(dir)
  const run = (lease: typeof first, command: string) => lease.run([command], 10_000, t.signal)
  assert.equal((await run(first, 'ok')).code, 0)
  assert.equal((await run(first, 'malformed')).code, null)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0]!, /exit proof rejected/)
  assert.equal((await run(peer, 'ok')).code, 0)
  assert.equal(children.length, 2)
  writeFileSync(join(cwd, 'break-drop'), '')
  await first.close()
  assert.equal((await run(peer, 'ok')).code, 0)
  assert.equal(warnings.length, 2)
  assert.match(warnings[1]!, /无法确认审查台进程已退出/)
  assert.equal(children.length, 3)
  await peer.close()
  assert.equal(children[2]!.exitCode, 0)
})

test('a queued command cancels immediately and closing its lease only waits for its own command', async t => {
  const { cwd, children, open } = fixture(t)
  const dir = join(cwd, 'peer')
  mkdirSync(dir)
  const player = open()
  const peer = open(dir)
  const quick = <T>(result: Promise<T>) => Promise.race([result, wait(1200, 'blocked', { ref: false })])
  assert.equal((await peer.run(['pwd'], 10_000, t.signal)).code, 0)
  const gate = player.run(['gate'], 10_000, t.signal)
  for (let n = 0; n < 200 && !existsSync(join(cwd, 'gate.entered')); n++) await wait(5)
  assert.ok(existsSync(join(cwd, 'gate.entered')))
  const cancelled = new AbortController()
  const queued = peer.run(['pwd'], 10_000, cancelled.signal)
  cancelled.abort()
  const interrupted = { code: null, stdout: '', stderr: '', timedOut: false, truncated: false }
  assert.deepEqual(await quick(queued), interrupted)
  const duringClose = peer.run(['pwd'], 10_000, t.signal)
  assert.equal(await quick(peer.close()), undefined)
  assert.deepEqual(await quick(duringClose), interrupted)
  assert.equal(existsSync(join(dir, 'dropped')), false)
  const reopened = open(dir)
  const afterDrop = reopened.run(['drop-seen'], 10_000, t.signal)
  writeFileSync(join(cwd, 'gate.release'), '')
  assert.equal((await gate).stdout, 'released')
  assert.equal((await afterDrop).stdout, 'true')
  assert.equal(children.length, 1)
})
