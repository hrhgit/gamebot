/*
 * 验证 runner 故障后暂停、单次探测和原任务重试。
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RunnerHealth, runnerFailure } from '../src/review/runner_health.ts'

test('one sandbox probe gates and resumes both interrupted and new reader jobs', async t => {
  const health = new RunnerHealth(1)
  const failure = health.signal
  const probing = Promise.withResolvers<void>()
  const recover = Promise.withResolvers<void>()
  t.after(() => recover.resolve())
  let probes = 0
  const probe = async () => { probes++; probing.resolve(); await recover.promise }
  let tries = 0, newJobs = 0
  const first = health.run(t.signal, probe, async () => {
    if (++tries === 1) throw new Error('launch failed', { cause: { code: 'SUBPROCESS_RUNNER_FAILED', message: '0xC0000142' } })
    return 'retried'
  })
  await probing.promise
  assert.match(failure.reason.message, /SUBPROCESS_RUNNER_FAILED.*0xC0000142/)
  const second = health.run(t.signal, probe, async () => { newJobs++; return 'new' })
  assert.equal(tries, 1)
  assert.equal(newJobs, 0)
  recover.resolve()
  assert.deepEqual(await Promise.all([first, second]), ['retried', 'new'])
  assert.equal(probes, 1)
  assert.equal(tries, 2)
  assert.equal(health.signal.aborted, false)
  assert.match(runnerFailure(new Error('write EPIPE'))?.message ?? '', /write EPIPE/)
  assert.ok(runnerFailure({ kind: 'worker-exit', message: 'worker vanished' }))
  assert.equal(runnerFailure(new Error('syntax error in content')), undefined)
})
