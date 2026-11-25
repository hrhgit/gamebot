/*
 * 用历史审查副本验证审查台、重放和合并。
 */
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { grantReviewWorkspace } from '../src/dsh/review_host.ts'
import { BENCH_DIR, copyFiles, inventory, readJSON, readText, writeFile, writeJSON } from '../src/review/files.ts'
import { ReviewGate } from '../src/review/gate.ts'
import { createReviewRunner } from '../src/review/runner.ts'
import { DEFAULT_REVIEW_OPTIONS, type ReviewHost, type ReviewSession } from '../src/review/types.ts'
import { baseResult, type RunCheckProcess } from '../src/team/checks.ts'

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

for (const realFix of [false, true]) test(realFix
  ? 'real last-action replay verifies and merges a logic-only change on a temporary r1 merge'
  : 'a complete review round on a temporary r1 merge with real bench and fake conversations', {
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
  writeJSON(join(workDir, 'story/consequences.json'), [])
  const baseCheck = 'checks/base.mjs'
  const gameBase = join(workDir, baseCheck)
  if (realFix) writeFile(gameBase, readText(fileURLToPath(new URL('../seed/checks/base.mjs', import.meta.url))))
  let revisedBaseRuns = 0
  let revisedFailures: string[] = []
  const check: RunCheckProcess = async (args, cwd, timeout, signal, base) => {
    if (basename(args[0]!) === 'cases.mjs') {
      // Case generation has its own bench and runner tests. Keep this fixture focused on replay and merge.
      const out = args[args.indexOf('--out') + 1]!
      writeJSON(join(out, 'cases.json'), [])
      writeJSON(join(out, 'consequences.json'), { unread: [], unchanged: [], unmarked: [] })
      writeFile(join(out, 'cases.txt'), '全部 0\n')
      return { code: 0, stdout: '', stderr: '', timedOut: false, truncated: false }
    }
    if (base && readText(args[0]!).includes('review-fixture-base-executed')) {
      const outcome = await run(args, cwd, timeout, signal, base)
      assert.match(outcome.stderr, /review-fixture-base-executed/)
      const parsed = baseResult(outcome)
      assert.ok(parsed, outcome.stderr)
      revisedFailures = parsed.checks.filter(row => !row.ok).map(row => `修订版基础检查 ${row.name}（${row.title}）未通过`)
      revisedBaseRuns++
      return outcome
    }
    return run(args, cwd, timeout, signal, base)
  }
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
          const file = realFix ? 'engine/game.mjs' : 'tools/review-fixture.mjs'
          if (realFix) {
            const engine = readText(join(spec.dir, file))
            const original = 'state.numbers[localKey] = number(state, localKey) + 1'
            assert.ok(engine.includes(original))
            writeFile(join(spec.dir, file), engine.replace(original, original.replace('+ 1', '+ 2')))
            writeFile(join(spec.dir, baseCheck), readText(join(spec.dir, baseCheck)) + '\nconsole.error("review-fixture-base-executed")\n')
            writeJSON(join(sol, 'check-edits.json'), [{ file: baseCheck, why: '在临时验收中标记这一份基础检查实际运行过。' }])
          } else writeFile(join(spec.dir, file), 'export const reviewed = true\n')
          writeJSON(join(sol, 'fixed.json'), [{ id: record.id, files: [file], how: '假会话演示复核',
            summary: '原先等待会使当地等待计数增加一格。改为增加两格，等待时显示的提示随计数改变。' }])
          writeJSON(join(sol, 'triage.json'), { [record.id]: { kind: '逻辑', status: realFix ? '已修' : '没修', reason: '端到端演示记录' } })
          writeJSON(join(sol, 'branch-issues.json'), { b1: '这条支线需要复看桥头的提示。' })
          writeFile(join(sol, 'feedback.md'), [
            '# 试玩记录（假会话演示）', '', '## 试玩看到的问题', '',
            '### 开局', '', realFix ? '- 在柳渡·岔口选等一会儿，原先按当地等待一次来选提示。'
              : '- 用开局现场记录演示复核。这里没有选择记录，不能重做对照。', '',
            '## 写得好的地方', '', '- 开局画面和选项能正常读出。', '',
          ].join('\n'))
        }
        const marker = /sol\/done\.json[^{\n]*(\{[^\n]+\})/.exec(text)
        if (marker) writeFile(join(spec.roundDir, 'sol/done.json'), marker[1]!)
        return
      }
      if (spec.assigned) {
        writeFile(join(spec.dir, 'stuck.md'), '假会话结束本次演示。')
        writeFile(join(spec.dir, 'summary.md'), '从已派发的位置继续。')
        return
      }
      const from = / --from "([^"]+)"/.exec(text)?.[1]
      const args = from ? ['--from', from] : ['--mode', 'experience', '--seed', String(Number(id.slice(1)))]
      const command = async (...argv: string[]) => {
        const result = await run(['--permission', `--allow-fs-read=${spec.roundDir}`, `--allow-fs-read=${BENCH_DIR}`,
          `--allow-fs-write=${spec.dir}`, script, ...argv], spec.dir, 30_000, signal, false)
        assert.equal(result.code, 0, result.stderr + result.stdout)
        return result.stdout
      }
      const scene = await command('start', '--world', play, ...args)
      if (id === 'p01') {
        if (realFix) {
          const played = readJSON<{ screen: { refs: Record<string, { option: { path: Array<{ id: string }> } }> } }>(join(spec.dir, 'session.json'))
          const choice = Object.entries(played?.screen.refs ?? {}).find(([, entry]) => entry.option.path.at(-1)?.id === 'wait')?.[0]
          assert.ok(choice, scene)
          await command('do', choice)
          await command('note', 'issue', 'last', '等待计数和反馈', '在柳渡·岔口等待，检查当地等待次数和提示的关联。')
        } else await command('note', 'issue', 'here', '开局现场演示', '用于核实没有操作记录时怎样归类。')
      }
      writeFile(join(spec.dir, 'stuck.md'), '假会话结束本次演示。')
      await command('note', 'done', '进入游戏，读到现场描写和选项。')
    },
    turn: () => ({ status: 'idle' }),
    async stop() {},
  }
  // The scripted fixer submits one version. Its revised checker can expose
  // existing defects in this historical game. Exercise advisory merge here.
  const runner = createReviewRunner({ ...DEFAULT_REVIEW_OPTIONS, reviewGateRetries: 0 }, { host, check, pollMs: 1,
    ...(realFix && { prepareWorkspace: grantReviewWorkspace }),
  })
  const result = await runner({
    round: 1, workDir, teamDir, signal: t.signal, baseline: null,
    branches: [{ id: 'b1', memberId: 'a1', title: '桥头', attempts: 1, conclusion: 'passed',
      submission: { entry: '去桥头', destination: '独立', involves: '守桥人' } }],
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
      if (file === 'generation.json') return value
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
  assert.deepEqual(result.gate.reasons, revisedFailures)
  assert.equal(result.gate.passed, revisedFailures.length === 0, JSON.stringify({ gate: result.gate,
    failures: readJSON<{ fixer: { error?: string }; players: Array<{ name: string; error?: string }> }>(join(dir, 'state.json'))?.players.filter(row => row.error),
    fixer: readJSON<{ fixer: { error?: string } }>(join(dir, 'state.json'))?.fixer.error }))
  assert.equal(result.merged, true)
  if (realFix) {
    assert.equal(readText(join(workDir, 'engine/game.mjs')), readText(join(dir, 'fix/engine/game.mjs')))
    assert.match(readText(join(workDir, 'engine/game.mjs')), /state\.numbers\[localKey\] = number\(state, localKey\) \+ 2/)
    assert.match(readText(join(reports, 'verify.json')), /反馈或状态不同/)
    assert.match(feedback, /## 已经改掉的逻辑问题[\s\S]*改为增加两格/)
    assert.doesNotMatch(feedback, /## 没能核实[\s\S]*等待计数和反馈/)
    assert.equal(revisedBaseRuns, 1)
    for (const reason of revisedFailures) assert.ok(feedback.includes(reason), feedback)
    assert.equal(readText(join(teamDir, baseCheck)), readText(join(dir, 'fix', baseCheck)))
  } else {
    assert.equal(readText(join(workDir, 'tools/review-fixture.mjs')), 'export const reviewed = true\n')
    assert.match(feedback, /## 没能核实[\s\S]*开局现场演示/)
  }
  assert.deepEqual(result.branchIssues, { b1: '这条支线需要复看桥头的提示。' })
  assert.ok(players.size > 4)
})
