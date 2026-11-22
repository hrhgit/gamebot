import assert from 'node:assert/strict'
import childProcess, { execFileSync, type ExecFileOptionsWithStringEncoding } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { archiveReview } from '../src/review/archive.ts'
import { createReviewRunner } from '../src/review/runner.ts'
import { DEFAULT_TEAM_OPTIONS, Team } from '../src/team/index.ts'
import type { CheckSummary } from '../src/team/checks.ts'
import type { TeamHost } from '../src/team/types.ts'

// Exercise the real index while testing commit success, failure and interruption without creating commits.
function interceptCommit(t: TestContext, workDir: string, finish: () => Error | null = () => null) {
  const real = childProcess.execFile
  const commits: string[][] = []
  t.mock.method(childProcess, 'execFile', ((file: string, args: string[], options: ExecFileOptionsWithStringEncoding,
    callback: (error: Error | null, stdout: string, stderr: string) => void) => {
    const command = args.slice(2)
    if (file === 'git') assert.deepEqual(args.slice(0, 2), ['-C', workDir])
    const commit = file === 'git' && (command[0] === 'commit' || command[0] === '-c' && command[2] === 'commit')
    const hash = file === 'git' && command[0] === 'rev-parse' && command[1] === '--short'
    if (!commit && !hash) return real(file, args, options, callback)
    const child = new EventEmitter()
    if (commit) commits.push(command)
    queueMicrotask(() => {
      callback(commit ? finish() : null, hash ? 'abc1234\n' : '', '')
      child.emit('close')
    })
    return child
  }) as typeof childProcess.execFile)
  syncBuiltinESMExports()
  t.after(() => {
    t.mock.restoreAll()
    syncBuiltinESMExports()
  })
  return commits
}

function fixture(t: TestContext) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'gamebot-archive-'))
  const workDir = join(root, 'world')
  const teamDir = join(root, 'team')
  const oldConfig = process.env.GIT_CONFIG_GLOBAL
  process.env.GIT_CONFIG_GLOBAL = join(root, 'empty-git-config')
  mkdirSync(workDir)
  mkdirSync(teamDir)
  t.after(() => {
    if (oldConfig === undefined) delete process.env.GIT_CONFIG_GLOBAL
    else process.env.GIT_CONFIG_GLOBAL = oldConfig
    const target = realpathSync(root)
    assert.equal(dirname(target), realpathSync(tmpdir()))
    assert.match(basename(target), /^gamebot-archive-/)
    rmSync(target, { recursive: true, force: true })
  })
  const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', timeout: 30_000, windowsHide: true }).trim()
  const init = () => {
    git('init', '-q')
    git('config', '--local', 'user.name', 'Gamebot Test')
    git('config', '--local', 'user.email', 'gamebot@example.test')
    git('config', '--local', 'commit.gpgSign', 'false')
  }
  return { root, workDir, teamDir, git, init }
}

test('review archive requests a path-limited commit and logs its short hash', async t => {
  const { root, workDir, git, init } = fixture(t)
  init()
  const commits = interceptCommit(t, workDir)
  writeFileSync(join(root, 'plugin.txt'), 'staged outside world')
  git('add', '--', 'plugin.txt')
  writeFileSync(join(root, 'log.txt'), 'untracked outside world')
  writeFileSync(join(workDir, 'scene.txt'), 'updated scene')
  const logs: string[] = []
  const request = {
    workDir, round: 4, baseline: { counted: 56 } as CheckSummary, signal: t.signal,
    archive: { steps: 123, log: (line: string) => logs.push(line) },
  }
  await archiveReview(request)
  assert.deepEqual(commits, [['-c', 'core.hooksPath=/dev/null', 'commit', '--only', '-m',
    '审查前存档：第 4 轮（成员步数 123，规则 56 条）', '--', '.']])
  assert.deepEqual(git('diff', '--cached', '--name-only').split(/\r?\n/), ['plugin.txt', 'world/scene.txt'])
  assert.match(git('status', '--porcelain'), /\?\? log\.txt/)
  assert.deepEqual(logs, ['审查前存档第 4 轮：abc1234。'])
})

test('review archive skips a clean world and preserves any existing staged world changes', async t => {
  const { workDir, git, init } = fixture(t)
  init()
  const commits = interceptCommit(t, workDir)
  const logs: string[] = []
  const request = { workDir, round: 1, baseline: null, signal: t.signal, archive: { steps: 1, log: (line: string) => logs.push(line) } }
  await archiveReview(request)
  assert.match(logs[0]!, /没有可提交的改动/)
  writeFileSync(join(workDir, 'scene.txt'), 'staged version')
  git('add', '--', 'world/scene.txt')
  writeFileSync(join(workDir, 'scene.txt'), 'different worktree version')
  await archiveReview(request)
  assert.deepEqual(commits, [])
  assert.equal(logs.length, 2)
  assert.match(logs[1]!, /工作目录内已有暂存改动/)
  assert.equal(git('show', ':world/scene.txt'), 'staged version')
  assert.equal(readFileSync(join(workDir, 'scene.txt'), 'utf8'), 'different worktree version')
})

for (const interrupted of [false, true]) {
  test(`review archive restores the world index after ${interrupted ? 'interruption' : 'commit failure'}`, async t => {
    const { root, workDir, git, init } = fixture(t)
    init()
    const abort = new AbortController()
    const commits = interceptCommit(t, workDir, () => {
      if (interrupted) abort.abort()
      return new Error('fixture commit did not finish')
    })
    writeFileSync(join(root, 'plugin.txt'), 'outside staged')
    git('add', '--', 'plugin.txt')
    writeFileSync(join(workDir, 'scene.txt'), 'keep this work')
    const logs: string[] = []
    await archiveReview({ workDir, round: 1, baseline: null, signal: abort.signal, archive: { steps: 1, log: line => logs.push(line) } })
    assert.equal(commits.length, 1)
    assert.equal(git('diff', '--cached', '--name-only'), 'plugin.txt')
    assert.equal(readFileSync(join(workDir, 'scene.txt'), 'utf8'), 'keep this work')
    assert.equal(logs.length, 1)
    assert.match(logs[0]!, interrupted ? /已中止/ : /fixture commit did not finish/)
  })
}

test('review archive logs one skip outside a Git repository', async t => {
  const { workDir } = fixture(t)
  const commits = interceptCommit(t, workDir)
  const logs: string[] = []
  await archiveReview({ workDir, round: 1, baseline: null, signal: t.signal, archive: { steps: 1, log: line => logs.push(line) } })
  assert.equal(logs.length, 1)
  assert.match(logs[0]!, /跳过/)
  assert.deepEqual(commits, [])
})

for (const reviewCommit of [true, false]) {
  test(`reviewCommit=${reviewCommit} controls Git archiving before snapshot checks`, async t => {
    const { workDir, teamDir, init } = fixture(t)
    init()
    const commits = interceptCommit(t, workDir)
    mkdirSync(join(workDir, 'checks', 'kit'), { recursive: true })
    writeFileSync(join(workDir, 'checks', 'kit', 'selftest.mjs'), '')
    writeFileSync(join(workDir, 'scene.txt'), 'snapshot scene')
    const host: TeamHost = {
      async create(id) { return id },
      async revive() { return true },
      deliver() {}, note() {}, halt() {}, state: () => 'idle',
    }
    const options = { ...DEFAULT_TEAM_OPTIONS, workDir, dir: teamDir, initialAgents: 1, reviewCommit }
    let checked = false
    let commitAtCheck: string | undefined
    const review = createReviewRunner(options, {
      host: {
        async hasModel() { return false },
        async create() { throw new Error('unexpected review session') },
        async restore() { return false },
        async send() {}, turn: () => ({ status: 'idle' }), async stop() {},
      },
      async check(_args, cwd) {
        assert.equal(readFileSync(join(cwd, 'scene.txt'), 'utf8'), 'snapshot scene')
        commitAtCheck = commits[0]?.at(-3)
        checked = true
        return { code: 0, stdout: '', stderr: '', timedOut: false, truncated: false }
      },
    })
    const team = new Team(options, host, { player: async () => '', summarize: async () => '' }, undefined, review)
    try {
      await team.start()
      team.onStep('a1')
      assert.equal(team.requestReview(), true)
      for (let i = 0; i < 500 && team.status().phase !== 'generating'; i++) await sleep(10)
      assert.equal(team.status().phase, 'generating')
      assert.equal(checked, true)
      assert.equal(commitAtCheck, reviewCommit ? '审查前存档：第 1 轮（成员步数 1，规则 未知 条）' : undefined)
      assert.equal(team.status().log.some(line => /审查前存档第 1 轮：[0-9a-f]+/.test(line)), reviewCommit)
    } finally { team.dispose() }
  })
}
