import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { BENCH_DIR, copyFiles, inventory, readJSON, readText, writeFile, writeJSON } from '../src/review/files.ts'
import { createReviewRunner } from '../src/review/runner.ts'
import { DEFAULT_REVIEW_OPTIONS, type ReviewHost, type ReviewSession } from '../src/review/types.ts'
import type { RunCheckProcess } from '../src/team/checks.ts'

const source = resolve(process.env.GAMEBOT_REVIEW_MERGE
  ?? fileURLToPath(new URL('../../review/r1/merge', import.meta.url)))
const run: RunCheckProcess = (args, cwd, timeout, signal) => new Promise((done, reject) => {
  execFile(process.execPath, args, {
    cwd, signal, timeout, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, windowsHide: true,
  }, (error, stdout, stderr) => {
    if (signal.aborted) { reject(signal.reason); return }
    done({ code: error ? typeof error.code === 'number' ? error.code : null : 0, stdout, stderr,
      timedOut: Boolean(error?.killed), truncated: error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' })
  })
})

test('a complete review round on a temporary r1 merge with real bench and fake conversations', {
  skip: !existsSync(join(source, 'engine/game.mjs')) && `找不到游戏目录 ${source}`,
  timeout: 600_000,
}, async t => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'gamebot-round-fixture-'))
  t.after(() => {
    const actual = realpathSync(root)
    assert.equal(actual, root)
    assert.match(basename(actual), /^gamebot-round-fixture-/)
    rmSync(actual, { recursive: true, force: true })
  })
  const workDir = join(root, 'world')
  const teamDir = join(root, 'team')
  mkdirSync(teamDir)
  copyFiles(source, workDir, inventory(source))
  const install = await run([join(BENCH_DIR, '../kit-install.mjs'), '--world', workDir, '--force'], workDir, 30_000, t.signal, false)
  assert.equal(install.code, 0, install.stderr)
  const players = new Map<string, ReviewSession>()
  const play = join(teamDir, 'review/r1/play')
  const script = join(BENCH_DIR, 'bench.mjs')
  const host: ReviewHost = {
    async hasModel() { return true },
    async create(spec) { players.set(spec.name, spec); return spec.name },
    async restore(id) { return players.has(id) },
    async send(id, text, signal) {
      const spec = players.get(id)!
      if (spec.role === 'fixer') {
        if (text.startsWith('试玩结束了')) {
          const sol = join(spec.roundDir, 'sol')
          const record = JSON.parse(readText(join(spec.roundDir, 'players/p01/issues.jsonl')).trim())
          // A harmless executable change demonstrates the real merge. The artificial issue
          // intentionally lacks a comparable option and must appear as unverified.
          writeFile(join(spec.dir, 'tools/review-fixture.mjs'), 'export const reviewed = true\n')
          writeJSON(join(sol, 'fixed.json'), [{ id: record.id, files: ['tools/review-fixture.mjs'], how: '假会话演示复核边界' }])
          writeJSON(join(sol, 'branch-issues.json'), { b1: '这条支线需要复看桥头的提示。' })
          writeFile(join(sol, 'feedback.md'), [
            '# 试玩记录（假会话演示）', '', '## 试玩看到的问题', '',
            '### 开局', '', '- 用开局现场记录演示复核。这里没有选择记录，不能重做对照。', '',
            '## 已经改掉的逻辑问题', '', '- 只新增一个演示用脚本 tools/review-fixture.mjs。没有改动游戏逻辑。', '',
            '## 合并时动到你们的地方', '', '- 没有改动作者检查和共用检查工具。', '',
            '## 写得好的地方', '', '- 开局画面和选项能正常读出。', '',
          ].join('\n'))
        }
        return
      }
      const from = / --from "([^"]+)"/.exec(text)?.[1]
      const args = from ? ['--from', from] : ['--mode', 'experience', '--seed', String(Number(id.slice(1)))]
      const command = async (...argv: string[]) => {
        const result = await run(['--permission', `--allow-fs-read=${spec.roundDir}`, `--allow-fs-read=${BENCH_DIR}`,
          `--allow-fs-write=${spec.dir}`, script, ...argv], spec.dir, 30_000, signal, false)
        assert.equal(result.code, 0, result.stderr + result.stdout)
      }
      await command('start', '--world', play, ...args)
      if (id === 'p01') await command('note', 'issue', 'here', '开局现场演示', '用于核实没有操作记录时怎样归类。')
      writeFile(join(spec.dir, 'stuck.md'), '假会话结束本次演示。')
      await command('note', 'done', '进入游戏，读到现场描写和选项。')
    },
    turn: () => ({ status: 'idle' }),
    async stop() {},
  }
  const runner = createReviewRunner(DEFAULT_REVIEW_OPTIONS, { host, check: run, pollMs: 1 })
  const result = await runner({
    round: 1, workDir, teamDir, signal: t.signal, baseline: null,
    branches: [{ id: 'b1', memberId: 'b1', parent: 'a1', state: 'resting', brief: '桥头' }],
  })
  const dir = dirname(play)
  const reports = join(dir, 'reports')
  const feedback = readText(join(workDir, result.feedbackPath ?? ''))
  if (process.env.GAMEBOT_REVIEW_TRACE === '1') {
    const tree = (root: string, prefix = ''): string[] => readdirSync(root, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
        const path = join(root, entry.name)
        const line = prefix + entry.name
        if (!entry.isDirectory()) return [line]
        if (root === dir && ['fix', 'play'].includes(entry.name)) {
          return [line + `/（${Object.keys(inventory(path)).length} 个文件）`, ...readdirSync(path).sort().map(name => prefix + '  ' + name)]
        }
        return [line + '/', ...tree(path, prefix + '  ')]
      })
    const summarize = (path: string) => {
      const value = readJSON<unknown>(path)
      const file = basename(path)
      if (file.startsWith('stage-') || file === 'ending.json') {
        const row = value as { stage: string; seed: number; steps: unknown[]; forcedDice: boolean }
        return { stage: row.stage, seed: row.seed, steps: row.steps.length, forcedDice: row.forcedDice }
      }
      if (file === 'stages.json') {
        const row = value as { stages: unknown; starts?: unknown; ending?: { status: string; name?: string }; failAll: boolean }
        return { stages: row.stages, starts: row.starts, ending: row.ending, failAll: row.failAll }
      }
      if (file.startsWith('checks-')) {
        const rows = value as Array<{ name: string; ok: boolean }>
        return { passed: rows.filter(row => row.ok).length, failed: rows.filter(row => !row.ok).map(row => row.name) }
      }
      if (file === 'verify.json') return (value as { issues: object[] }).issues.map(row => {
        const { title, status, reason } = row as Record<string, unknown>
        return { title, status, reason }
      })
      if (file === 'guard.json') {
        const row = value as { generation: unknown; text: unknown; files: unknown }
        return { generation: row.generation, text: row.text, files: row.files }
      }
      if (file === 'generation.json') return (value as Array<{ file: string; code: number }>).map(({ file, code }) => ({ file, code }))
      if (file === 'gate.json') return result.gate
      return value ?? readText(path).trim().split(/\r?\n/).slice(0, 4).join('\n')
    }
    const list = (parent: string, prefix = ''): Record<string, unknown> => Object.fromEntries(
      readdirSync(parent, { withFileTypes: true }).flatMap(entry => {
        const name = prefix + entry.name
        const path = join(parent, entry.name)
        return entry.isDirectory() ? Object.entries(list(path, name + '/')) : [[name, summarize(path)]]
      }),
    )
    console.log('审查轮文件树\n' + tree(dir).join('\n'))
    console.log('reports 摘要\n' + JSON.stringify(list(reports), null, 2))
    console.log('反馈文档全文\n' + feedback)
  }
  assert.equal(result.gate.passed, true, JSON.stringify(result.gate))
  assert.equal(result.merged, true)
  assert.equal(readText(join(workDir, 'tools/review-fixture.mjs')), 'export const reviewed = true\n')
  assert.match(feedback, /## 没能核实[\s\S]*开局现场演示/)
  assert.deepEqual(result.branchIssues, { b1: '这条支线需要复看桥头的提示。' })
  assert.ok(players.size > 4)
})
