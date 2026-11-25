/*
 * 用历史审查副本验证审查台、重放和合并。
 */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { BENCH_DIR, inventory, readJSON, readText, writeFile, writeJSON } from '../src/review/files.ts'
import { ReviewGate } from '../src/review/gate.ts'
import { createReviewRunner } from '../src/review/runner.ts'
import { DEFAULT_REVIEW_OPTIONS, type ReviewHost, type ReviewSession } from '../src/review/types.ts'
import type { RunCheckProcess } from '../src/team/checks.ts'

const run: RunCheckProcess = (args, cwd, timeout, signal) => new Promise((done, reject) => {
  execFile(process.execPath, args, {
    cwd, signal, timeout, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, windowsHide: true,
  }, (error, stdout, stderr) => {
    if (signal.aborted) { reject(signal.reason); return }
    done({ code: error ? typeof error.code === 'number' ? error.code : null : 0, stdout, stderr,
      timedOut: Boolean(error?.killed), truncated: error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' })
  })
})

// Real material stays read-only. Only the scratch worlds and reports are writable.
const historicalRound = process.env.GAMEBOT_REVIEW_R1
test('r1 original author checks, generation and visible text against the historical gate', {
  skip: !historicalRound && '通过 GAMEBOT_REVIEW_R1 指定已归档的轮目录', timeout: 600_000,
}, async t => {
  const dir = realpathSync(historicalRound!)
  const play = join(dir, 'play')
  const fix = join(dir, 'fix')
  const parent = realpathSync(tmpdir())
  const reports = mkdtempSync(join(parent, 'gamebot-r1-gate-'))
  t.after(() => {
    assert.equal(dirname(realpathSync(reports)), parent)
    assert.match(basename(reports), /^gamebot-r1-gate-/)
    rmSync(reports, { recursive: true })
  })
  const gate = new ReviewGate(dir, reports, play, fix, dirname(dirname(dir)), run, run, t.signal)
  const before = inventory(play)
  const after = inventory(fix)
  const old = readJSON<{ issues: Array<{ message: string; files: string[] }> }>(join(dir, 'reports/gate.json'))!
  assert.equal(old.issues.length, 4)
  const guarded = await gate.guard(before, after)
  const checks = await gate.compare(before, after)
  const report = readJSON<{ generation: { consistent: boolean; differences: unknown[]; baseline: { differences: unknown[] } };
    text: { changed: unknown[]; added: unknown[] } }>(join(reports, 'guard.json'))!
  const originals = readJSON<Array<{ name: string; ok: boolean }>>(join(reports, 'checks-original-on-fix.json'))!
  const revised = readJSON<Array<{ name: string; ok: boolean }>>(join(reports, 'checks-revised.json'))!
  console.log(JSON.stringify({ old: old.issues, guard: guarded, checks: checks.map(({ message, files }) => ({ message, files })),
    generation: report.generation.differences, baseline: report.generation.baseline.differences,
    text: [report.text.changed.length, report.text.added.length],
    authors: originals.map(row => [row.name, row.ok, revised.find(check => check.name === row.name)?.ok]) }))
  assert.deepEqual(guarded, [])
  assert.ok(report.generation.consistent)
  assert.deepEqual([report.text.changed.length, report.text.added.length], [0, 0])
  for (const file of ['checks/a1-story.mjs', 'checks/a2-drive.mjs']) {
    assert.ok(originals.find(row => row.name === file)?.ok)
    assert.ok(revised.find(row => row.name === file)?.ok)
  }
  assert.deepEqual(checks.filter(row => row.files.some(file => file !== 'checks/base.mjs')), [])
  assert.deepEqual(inventory(play), before)
  assert.deepEqual(inventory(fix), after)
})

test('a seeded world completes a review round with real public replay and a logic-only change', { timeout: 60_000 }, async t => {
  const parent = realpathSync(tmpdir())
  const root = mkdtempSync(join(parent, 'gamebot-public-review-'))
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), parent)
    rmSync(root, { recursive: true })
  })
  const workDir = join(root, 'world'), teamDir = join(root, 'team')
  const seed = new URL('../seed/', import.meta.url)
  cpSync(seed, workDir, { recursive: true })
  const api = readFileSync(new URL('fixtures/bench_world.mjs', import.meta.url), 'utf8')
  writeFile(join(workDir, 'api.mjs'), api)
  writeFile(join(workDir, 'checks/kit/selftest.mjs'), '')
  writeJSON(join(workDir, 'story/consequences.json'), [])
  mkdirSync(teamDir)
  const sessions = new Map<string, ReviewSession>()
  const play = join(teamDir, 'review/r1/play')
  const script = join(BENCH_DIR, 'bench.mjs')
  const host: ReviewHost = {
    async hasModel() { return true },
    async create(spec) { sessions.set(spec.name, spec); return spec.name },
    async restore(id) { return sessions.has(id) },
    async send(id, text, signal) {
      const spec = sessions.get(id)!
      if (spec.role === 'fixer') {
        if (text.startsWith('试玩结束了')) {
          const sol = join(spec.roundDir, 'sol')
          const issue = JSON.parse(readText(join(spec.roundDir, 'players/p01/issues.jsonl')).trim())
          const revised = api.replace("['知道天黑后会涨水'], true", "['知道天黑后会涨水'], false")
          assert.notEqual(revised, api)
          writeFile(join(spec.dir, 'api.mjs'), revised)
          writeJSON(join(sol, 'fixed.json'), [{ id: issue.id, files: ['api.mjs'], summary: '问水势时保持当前时辰。' }])
          writeJSON(join(sol, 'triage.json'), { [issue.id]: { kind: '逻辑', status: '已修', reason: '询问推进时间' } })
          writeFile(join(sol, 'feedback.md'), '## 试玩看到的问题\n\n问水势会推进时间。\n\n## 写得好的地方\n\n堤坝入口清楚。\n')
        }
        const marker = /sol\/done\.json[^{\n]*(\{[^\n]+\})/.exec(text)
        if (marker) writeFile(join(spec.roundDir, 'sol/done.json'), marker[1]!)
        return
      }
      const command = async (...argv: string[]) => {
        const result = await run([script, ...argv], spec.dir, 15_000, signal, false)
        assert.equal(result.code, 0, result.stderr + result.stdout)
        return result.stdout
      }
      const choose = async (screen: string, label: string) => {
        const token = screen.split('\n').find(line => line.startsWith('  ') && line.includes(label))?.trim().split(' ')[0]
        assert.ok(token, screen)
        return command('do', token)
      }
      const opening = await command('start', '--world', play, '--mode', 'experience')
      const bank = await choose(opening, '去堤坝')
      const menu = await choose(bank, '打开堤坝菜单')
      await choose(menu, '问守堤人水势如何')
      if (id === 'p01') await command('note', 'issue', 'last', '询问耗时', '询问使时间推进。')
      await command('note', 'done', '已经问过水势。')
    },
    turn: () => ({ status: 'idle' }),
    async stop() {},
  }
  const runner = createReviewRunner({ ...DEFAULT_REVIEW_OPTIONS, reviewGateRetries: 0 }, { host, check: run, pollMs: 10 })
  const result = await runner({
    round: 1, workDir, teamDir, signal: t.signal, baseline: null, branches: [],
  })
  assert.equal(result.gate.passed, true, JSON.stringify(result.gate))
  assert.equal(result.merged, true)
  assert.match(readText(join(dirname(play), 'reports/verify.json')), /反馈或状态不同/)
  assert.match(readText(join(workDir, 'api.mjs')), /知道天黑后会涨水'\], false/)
  assert.match(readText(join(workDir, result.feedbackPath ?? '')), /问水势时保持当前时辰/)
})
