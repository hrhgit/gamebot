/*
 * 用种子世界验证公开接口试玩、重放与反馈。
 */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { BENCH_DIR, readText, writeFile, writeJSON } from '../src/review/files.ts'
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

test('a seeded world completes background playtest and replay using the public API', { timeout: 60_000 }, async t => {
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
  const entry = { name: '堤坝问话', author: 'a2', why: '查看水势对话', seed: 1,
    expect: '玩家打开堤坝菜单，空手，看到守堤人在等涨水。' }
  writeJSON(join(workDir, 'records/starts/levee.json'), { ...entry, actions: [{ choice: 'bank' }, { choice: 'open' }] })
  writeJSON(join(workDir, 'records/starts/gone.json'), { ...entry, name: '坏入口', actions: [{ choice: 'gone' }] })
  writeJSON(join(workDir, 'records/starts/bad-format.json'), { ...entry, name: '字段错', actions: '未写路线' })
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
      if (spec.role === 'organizer') {
        const issue = JSON.parse(readText(join(spec.evidenceDir!, 'players/p01/issues.jsonl')).trim())
        writeJSON(join(spec.roundDir, 'organizer.json'), {
          issues: [{ ids: [issue.id], text: '询问水势会推进时间。', to: 'maintainer' }],
          good: ['堤坝入口清楚。'],
        })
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
      const opening = await command('scene')
      if (spec.assigned) {
        assert.match(opening, /作者设想/)
        assert.match(text, /实际局面/)
      }
      const menu = spec.assigned ? opening : await choose(await choose(opening, '去堤坝'), '打开堤坝菜单')
      await choose(menu, '问守堤人水势如何')
      if (id === 'p01') await command('note', 'issue', 'last', '询问耗时', '询问使时间推进。')
      await command('note', 'done', '已经问过水势。')
    },
    turn: () => ({ status: 'idle' }),
    async stop() {},
  }
  const runner = createReviewRunner(DEFAULT_REVIEW_OPTIONS, { host, check: run, pollMs: 10 })
  const result = await runner({
    round: 1, workDir, teamDir, signal: t.signal, branches: [],
  })
  assert.match(readText(join(dirname(play), 'reports/verify.json')), /相同/)
  assert.equal(readText(join(workDir, 'api.mjs')), api)
  assert.match(result.deliveries.maintainer!, /询问水势会推进时间/)
  assert.match(result.deliveries.a2!, /起点 gone 第 1 步.*去堤坝（bank）/)
  assert.match(result.deliveries.a2!, /起点 bad-format 的字段格式有误/)
  const coverage = readText(join(dirname(play), 'reports/coverage.txt'))
  assert.match(coverage, /过河（river）/)
  assert.match(coverage, /堤坝问话（levee） · 已从这里试玩/)
  assert.match(coverage, /坏入口（gone） · 未开局/)
  assert.equal([...sessions.values()].filter(spec => spec.assigned).length, 1)
  assert.match(readText(join(workDir, result.feedbackPath)), /堤坝入口清楚/)
})
