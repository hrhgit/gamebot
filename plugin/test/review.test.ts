import type { ReviewRequest } from '../src/team/types.ts'
/*
 * 验证后台试玩调度、恢复、分叉和按责任分派反馈。
 */
import assert from 'node:assert/strict'
import fs, { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import fsPromises from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { syncBuiltinESMExports } from 'node:module'
import { readJSON, readText, writeFile, writeJSON } from '../src/review/files.ts'
import { createReviewRunner, type ReviewServices } from '../src/review/runner.ts'
import { DEFAULT_REVIEW_OPTIONS, REVIEW_CANCELLED, type ReviewHost, type ReviewOptions, type ReviewProgress, type ReviewSession, type Turn } from '../src/review/types.ts'
import { SnapshotChanged } from '../src/team/branch_review.ts'

const output = (stdout = '', code = 0) => ({ code, stdout, stderr: '', timedOut: false, truncated: false })

class FakeHost implements ReviewHost {
  readonly sessions = new Map<string, { spec: ReviewSession; status: Turn }>()
  readonly created: string[] = []
  readonly restored: string[] = []
  readonly stopped: string[] = []
  readonly detached = new Set<string>()
  readonly messages: Array<{ name: string; text: string }> = []
  available = true
  acknowledge = true
  peak = 0
  onSend?: (spec: ReviewSession, text: string) => Turn | void
  async hasModel() { return this.available }
  async create(spec: ReviewSession) {
    this.created.push(spec.name)
    const id = `${spec.name}:${this.created.length}`
    this.sessions.set(id, { spec, status: { status: 'idle' } })
    return id
  }
  async restore(id: string) { this.restored.push(id); this.detached.delete(id); return this.sessions.has(id) }
  async send(id: string, text: string, _signal?: AbortSignal, recovering = false) {
    assert.ok(!this.detached.has(id), 'stopped sessions must be restored before sending')
    const slot = this.sessions.get(id)!
    const { spec } = slot
    if (recovering && this.messages.some(row => row.name === spec.name && row.text === text)) return
    this.messages.push({ name: spec.name, text })
    const turn = this.onSend?.(spec, text)
    if (turn) slot.status = turn
    else if (spec.role === 'player') {
      writeJSON(join(spec.dir, 'session.json'), { done: true })
      writeFile(join(spec.dir, 'summary.md'), '走到北门。')
      slot.status = { status: 'idle' }
    } else {
      writeJSON(join(spec.roundDir, 'organizer.json'), { issues: [], good: [] })
      slot.status = { status: 'idle' }
    }
    this.peak = Math.max(this.peak, [...this.sessions.values()].filter(row => row.spec.role === 'player' && row.status.status === 'working').length)
  }
  turn(id: string) { return this.sessions.get(id)!.status }
  async stop(id: string): ReturnType<ReviewHost['stop']> {
    this.stopped.push(id)
    this.detached.add(id)
    const slot = this.sessions.get(id)
    if (slot) slot.status = { status: 'idle' }
  }
}

function fixture(t: TestContext, opts: Partial<ReviewOptions> = {}) {
  const temporary = realpathSync(tmpdir())
  const root = mkdtempSync(join(temporary, 'gamebot-round-test-'))
  t.after(() => {
    const actual = realpathSync(root)
    assert.equal(actual, root)
    assert.equal(dirname(actual), temporary)
    assert.match(basename(actual), /^gamebot-round-test-/)
    rmSync(actual, { recursive: true, force: true })
  })
  const workDir = join(root, 'world')
  const teamDir = join(root, 'team')
  const dir = join(teamDir, 'review/r1')
  mkdirSync(teamDir)
  writeFile(join(workDir, 'checks/kit/selftest.mjs'), 'console.log("ok")')
  writeFile(join(workDir, 'logic.mjs'), 'export const ok = true')
  const reports = join(dir, 'reports')
  const signal = new AbortController()
  const progress: ReviewProgress[] = []
  const host = new FakeHost()
  const request: ReviewRequest = {
    round: 1, workDir, teamDir, characters: [{ memberId: 'a2', character: '船夫' }], branches: [
      { id: 'b1', memberId: 'a1', title: '钟声', attempts: 1, conclusion: 'passed',
        submission: { entry: '去渡口', destination: '独立', involves: '船夫' } },
    ], signal: signal.signal, progress: row => progress.push(row),
  }
  const frontier: string[] = []
  const assigned: string[] = []
  const unavailable: string[] = []
  const attempted: string[] = []
  const invoked: string[] = []
  const verify: object[] = []
  const runner: ReviewServices = { host, pollMs: 2, privateLabels: ['配置供应方', 'family/model2'],
    check: async () => output(),
    run: async ([script, ...args], cwd, _timeout, signal) => {
      signal.throwIfAborted()
      const name = basename(script!)
      invoked.push(name)
      const arg = (flag: string) => args[args.indexOf(flag) + 1]!
      if (name === 'frontier.mjs') {
        if (args.includes('--assign')) {
          const id = arg('--assign')
          attempted.push(id)
          if (unavailable.includes(id)) return output('', 3)
          assigned.push(id)
          writeJSON(join(dir, 'players', args.at(-1)!, 'session.json'), { origin: id })
        }
        const pending = frontier.filter(line => ![...assigned, ...unavailable.filter(id => attempted.includes(id))]
          .some(id => line.startsWith(id + ' ·')))
        if (args.includes('--report')) writeFile(join(reports, 'frontier.txt'), pending.join('\n') + '\n')
        return output()
      }
      if (name === 'verify.mjs') writeJSON(join(cwd, 'verify.json'), { issues: verify })
      return output()
    },
  }
  const start = (input = request) => createReviewRunner({ ...DEFAULT_REVIEW_OPTIONS, ...opts }, runner)(input)
  const document = (name: string | undefined) => readText(join(workDir, name!))
  return {
    host, start, request, runner, progress, dir, reports, workDir, teamDir, signal, frontier, assigned, unavailable, attempted,
    invoked, verify, document,
  }
}

function record(spec: ReviewSession, count = 1) {
  writeFile(join(spec.dir, 'issues.jsonl'), Array.from({ length: count }, (_, i) => JSON.stringify({
    id: `${spec.name}-${i}`, kind: 'issue', title: `重复的反应 ${i}`, details: '给了钥匙后又索要。', place: { name: '桥头' },
  })).join('\n') + '\n')
}

test('workspace preparation errors preserve the round for retry', async t => {
  const f = fixture(t)
  let attempts = 0
  f.runner.prepareWorkspace = async () => { if (++attempts === 1) throw new Error('prepare unavailable') }
  await assert.rejects(f.start(), /prepare unavailable/)
  const result = await f.start()
  assert.ok(result.feedbackPath)
  assert.equal(attempts, 2)
})

test('a corrupted snapshot is rejected before player admission and the same round can retry', async t => {
  const f = fixture(t)
  const copyFile = fsPromises.copyFile
  let corrupt = true
  t.mock.method(fsPromises, 'copyFile', async (source: string, target: string) => {
    await copyFile(source, target)
    if (corrupt && basename(source) === 'logic.mjs') writeFileSync(target, '损坏的副本')
  })
  syncBuiltinESMExports()
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports() })
  await assert.rejects(f.start(), SnapshotChanged)
  assert.deepEqual(f.host.created, [])
  assert.equal(existsSync(join(f.dir, 'play')), false)
  corrupt = false
  const result = await f.start()
  assert.ok(result.feedbackPath)
  assert.equal(f.host.created.length, 2)
})

test('review dispatches without a world kit', async t => {
  const f = fixture(t)
  unlinkSync(join(f.workDir, 'checks/kit/selftest.mjs'))
  const result = await f.start()
  assert.equal(Boolean(result.feedbackPath), true)
  assert.deepEqual(f.host.created, ['p01', 'organizer'])
  assert.ok(!f.invoked.includes('selftest.mjs'))
})

test('publishing a feedback file before the state update reuses it on restart', async t => {
  const f = fixture(t)
  const rename = fs.renameSync
  const state = join(f.teamDir, 'review-control/r1/state.json')
  let failed = false
  t.mock.method(fs, 'renameSync', (source: fs.PathLike, target: fs.PathLike) => {
    if (!failed && target === state && readText(String(source)).includes('"phase": "finished"')) {
      failed = true
      throw new Error('发布状态暂时失败')
    }
    return rename(source, target)
  })
  syncBuiltinESMExports()
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports() })
  await assert.rejects(f.start(), /发布状态暂时失败/)
  const prior = readJSON<{ result: { feedbackPath: string } }>(state)!.result.feedbackPath
  const file = join(f.workDir, prior)
  const original = readText(file)
  assert.ok(original)
  const result = await f.start()
  assert.equal(result.feedbackPath, prior)
  assert.equal(readText(file), original)
  assert.equal(f.host.created.length, 2)
})

test('the organizer can route one issue to each owner type and leave others shared', async t => {
  const f = fixture(t)
  f.host.onSend = (spec, text) => {
    if (spec.name === 'p01') {
      record(spec, 5)
      writeJSON(join(spec.dir, 'session.json'), { done: true })
      writeFile(join(spec.dir, 'summary.md'), '实际观察。')
      return { status: 'idle' }
    }
    if (spec.role !== 'organizer') return
    assert.match(text, /分工/)
    assert.equal(readText(join(f.dir, 'play/logic.mjs')), 'export const ok = true')
    writeFile(join(f.workDir, 'logic.mjs'), '创作继续')
    assert.ok(readText(join(spec.evidenceDir!, 'players/p01/issues.jsonl')))
    writeJSON(join(spec.roundDir, 'organizer.json'), { issues: [
      { ids: ['p01-0'], to: 'b1', text: '支线问题。' },
      { ids: ['p01-1'], to: 'a2', text: '人物问题。' },
      { ids: ['p01-2', 'p01-3'], to: 'maintainer', text: '接口问题。' },
      { ids: ['players/p01/summary.md#L1'], to: 'a2', text: '来自摘要的补充问题。' },
    ], good: ['桥头的描写清楚。'] })
    return { status: 'idle' }
  }
  const result = await f.start()
  assert.deepEqual(Object.keys(result.deliveries).sort(), ['a1', 'a2', 'maintainer', 'team'])
  assert.match(result.deliveries.maintainer!, /接口问题.*p01-2、p01-3/)
  assert.match(result.deliveries.team!, /p01-4/)
  const text = f.document(result.feedbackPath)
  assert.match(text, /写得好的地方/)
  assert.match(text, /桥头的描写清楚/)
  assert.match(text, /来自摘要的补充问题/)
  assert.match(result.deliveries.a2!, /来自摘要的补充问题/)
  assert.equal(readText(join(f.workDir, 'logic.mjs')), '创作继续')
  assert.equal(existsSync(join(f.dir, 'fix')), false)
})
