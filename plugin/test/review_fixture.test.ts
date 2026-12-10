/*
 * 用冻结样板测试整体审读范围和可重试准备。
 */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readJSON, readText, writeFile, writeJSON } from '../src/review/files.ts'
import { createReviewRunner } from '../src/review/runner.ts'
import { DEFAULT_REVIEW_OPTIONS, type ReviewHost, type ReviewSession } from '../src/review/types.ts'
import type { RunCheckProcess } from '../src/team/checks.ts'

test('overall review dispatches a global reader and relation groups, with no opening players', { timeout: 30_000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'gamebot-free-review-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const workDir = join(root, 'world'), teamDir = join(workDir, '.team')
  cpSync(new URL('../seed/records/examples/sample/', import.meta.url), workDir, { recursive: true })
  cpSync(new URL('../seed/content/', import.meta.url), join(workDir, 'content'), { recursive: true })
  mkdirSync(teamDir)
  writeFile(join(teamDir, 'internal.txt'), 'state only')
  const specs = new Map<string, ReviewSession>(), prompts = new Map<string, string>()
  let failGlobal = false
  const host: ReviewHost = {
    async hasModel() { return true },
    async create(spec) { assert.ok(!existsSync(join(spec.roundDir, 'play/.team'))); specs.set(spec.name, spec); mkdirSync(join(spec.dir, 'scratch'), { recursive: true }); return spec.name },
    async restore(id) { return specs.has(id) },
    async send(id, text) {
      const spec = specs.get(id)!
      prompts.set(id, text)
      if (spec.role === 'organizer') {
        writeJSON(join(spec.roundDir, 'organizer.json'), { issues: [
          { ids: ['players/p01/summary.md#L1'], to: 'maintainer', text: '对岸到官道接不上。' },
          { ids: ['players/p03/summary.md#L1'], to: 'b1', text: '锁船后格里姆仍报价。' },
          { to: 'a2', text: '对话没有解释渡船代价。' },
        ], good: ['渡口清楚。'] })
      } else {
        writeFile(join(spec.dir, 'summary.md'), spec.name === 'p01'
          ? '硬伤 JSON 记录：{"text":"对岸到官道接不上。"}'
          : '## 问题\n- 银钱扣掉以后没有回执。')
        writeJSON(join(spec.dir, 'pending-review.json'), Object.fromEntries((spec.pending ?? []).map(issue => [issue.pendingId, '仍在'])))
      }
    },
    turn(id) { return failGlobal && ['p01', 'p03'].includes(id) ? { status: 'failed', error: '全局审读失败' } : { status: 'idle' } },
    async stop() {},
  }
  let failPlan = true
  const run: RunCheckProcess = (args, cwd, timeout, signal) => {
    if (failPlan) {
      failPlan = false
      return Promise.resolve({ code: 1, stdout: '', stderr: '范围准备失败', timedOut: false, truncated: false })
    }
    return new Promise((resolve, reject) => {
      execFile(process.execPath, args, { cwd, signal, timeout, encoding: 'utf8' }, (error, stdout, stderr) => {
        if (signal.aborted) { reject(signal.reason); return }
        resolve({ code: error ? typeof error.code === 'number' ? error.code : 1 : 0, stdout, stderr, timedOut: false, truncated: false })
      })
    })
  }
  const runner = createReviewRunner({ ...DEFAULT_REVIEW_OPTIONS, reviewParallel: 1 }, { host, check: run, pollMs: 5 })
  const request = { round: 1, workDir, teamDir, signal: t.signal, branches: [{
    id: 'b1', memberId: 'a1', title: '渡口', attempts: 1, conclusion: 'passed' as const,
    submission: { entry: '渡口', destination: '独立' as const, involves: '守卫', blockId: 'branch:ferry' },
    pendingIssues: [{ id: 'r2-h1', pendingId: 'b1:r2-h1', required: false, pending: true as const, kind: 'hard' as const, text: '岔路待修' }],
  }] }
  await assert.rejects(runner(request), /无法准备审读范围/)
  assert.equal(specs.size, 0)
  writeFile(join(workDir, 'records/reviews/r1-组1.md'), '审读者手记。')
  const result = await runner(request)
  assert.deepEqual([...specs.keys()], ['p01', 'p02', 'organizer'])
  assert.equal(specs.get('p01')?.notes?.file, join(workDir, 'records/reviews/r1-全局.md'))
  assert.equal(specs.get('p02')?.notes?.file, join(workDir, 'records/reviews/r1-组1.md'))
  assert.equal(specs.get('organizer')?.notes, undefined)
  assert.match(prompts.get('p01')!, /初玩者.*强硬/s)
  assert.match(prompts.get('p02')!, /branch:ferry/)
  assert.match(prompts.get('p02')!, /b1:r2-h1/)
  assert.doesNotMatch(prompts.get('p01')!, /branch_bench|按页/)
  assert.deepEqual(result.pending, { 'b1:r2-h1': '仍在' })
  assert.equal(readJSON<unknown[]>(join(teamDir, 'review/r1/reports/ranges.json'))?.length, 2)
  assert.equal(result.incomplete, undefined)
  assert.match(result.deliveries.maintainer!, /对岸到官道接不上/)
  assert.match(result.deliveries.a1!, /锁船后格里姆仍报价/)
  assert.match(result.deliveries.a2!, /对话没有解释渡船代价/)
  assert.match(result.deliveries.team!, /银钱扣掉以后没有回执.*summary.md#L2/)
  assert.match(readText(join(workDir, result.feedbackPath!)), /锁船后格里姆仍报价/)
  assert.match(readText(join(workDir, 'records/reviews/r1-全局.md')), /对岸到官道接不上/)
  assert.equal(readText(join(workDir, 'records/reviews/r1-组1.md')), '审读者手记。')
  assert.ok(!existsSync(join(teamDir, 'review/r1/play')))
  assert.ok(!existsSync(join(teamDir, 'review/r1/scratch')))
  assert.ok(!existsSync(join(teamDir, 'review/r1/players/p01/scratch')))
  assert.ok(existsSync(join(teamDir, 'review/r1/players/p01/summary.md')))
  specs.clear()
  failGlobal = true
  const partial = await runner({ ...request, round: 2 })
  assert.equal(partial.incomplete, true)
  assert.ok(specs.has('p02') && specs.has('p03'))
  assert.match(readText(join(workDir, partial.feedbackPath!)), /缺少审读结论.*reader-0/)
  assert.ok(!existsSync(join(teamDir, 'review/r2/play')))
  failGlobal = false
  await createReviewRunner({ ...DEFAULT_REVIEW_OPTIONS, cleanupReviewWorkspaces: false }, { host, check: run, pollMs: 5 })({ ...request, round: 3 })
  assert.ok(existsSync(join(teamDir, 'review/r3/play')))
  assert.ok(existsSync(join(teamDir, 'review/r3/players/p01/scratch')))
})
