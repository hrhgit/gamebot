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
import { readJSON, readText, removeDeadLock, writeFile, writeJSON } from '../src/review/files.ts'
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
  assert.equal(f.host.created.length, 5)
})

test('review dispatches without a world kit', async t => {
  const f = fixture(t)
  unlinkSync(join(f.workDir, 'checks/kit/selftest.mjs'))
  const result = await f.start()
  assert.equal(Boolean(result.feedbackPath), true)
  assert.deepEqual(f.host.created, ['p01', 'p02', 'p03', 'p04', 'organizer'])
  assert.ok(!f.invoked.includes('selftest.mjs'))
})

test('a registered opening timeout reports to its author without admitting a player', async t => {
  const f = fixture(t)
  writeJSON(join(f.workDir, 'records/starts/slow.json'), {
    author: 'a2', name: '后段', why: '看后果', expect: '玩家在北门。', seed: 1, actions: [],
  })
  const run = f.runner.run!
  f.runner.run = async (args, ...rest) => args.includes('--start') && args.includes('slow')
    ? { ...output(), code: null, timedOut: true } : run(args, ...rest)
  const result = await f.start()
  assert.match(result.deliveries.a2!, /起点 slow 重放超过预检时限/)
  assert.deepEqual(f.host.created, ['p01', 'p02', 'p03', 'p04', 'organizer'])
})

test('review launches the first cohort, limits concurrency, assigns frontier and ends with an empty queue', async t => {
  const f = fixture(t, { reviewParallel: 2 })
  const turns = new Map<ReviewSession, number>()
  f.host.onSend = (spec) => {
    if (spec.role !== 'player') return
    turns.set(spec, 0)
    if (spec.name === 'p01') {
      f.frontier.push('F1234 · 桥头 · 有另一条路')
      const group = { id: 'D1', option: '付铜币', outcome: 'success', effect: {} }
      const dice = { id: 'B1', group, option: { label: '付铜币' }, want: 'partial', kind: 'dice', fork: 'retry' }
      writeFile(join(spec.dir, 'branches.jsonl'), JSON.stringify(dice) + '\n')
      writeJSON(join(spec.dir, 'session.json'), { pendingBranches: [dice,
        { id: 'B2', group, option: { label: '猜谜' }, kind: 'closed', fork: 'facts',
          facts: { added: ['solved(player)'], removed: [] }, echo: ['问路'] },
      ] })
    }
    return { status: 'working' }
  }
  const originalTurn = f.host.turn.bind(f.host)
  f.host.turn = id => {
    const slot = f.host.sessions.get(id)!
    if (slot.spec.role === 'player') {
      const count = turns.get(slot.spec) ?? 0
      turns.set(slot.spec, count + 1)
      if (count >= 2) {
        writeFile(join(slot.spec.dir, 'stuck.md'), '走不出桥头。')
        writeFile(join(slot.spec.dir, 'summary.md'), '试过桥和小路。')
        slot.status = { status: 'idle' }
      }
    }
    return originalTurn(id)
  }
  const result = await f.start()
  assert.equal(Boolean(result.feedbackPath), true)
  assert.deepEqual(f.host.created, ['p01', 'p02', 'p03', 'p04', 'p05', 'organizer'])
  const messages = f.host.messages.filter(row => row.name !== 'organizer').map(row => row.text)
  assert.match(messages[0]!, /跟着主线走/)
  assert.match(messages[1]!, /不急着推主线/)
  assert.match(messages[2]!, /只走主线/)
  assert.match(messages[3]!, /强硬、损人/)
  assert.match(messages[3]!, /后果相同.*明显更差.*为何可选.*听过的名字/)
  assert.match(messages[4]!, /你已经在一个局面上了/)
  assert.equal(f.host.peak, 2)
  assert.deepEqual(f.assigned, ['F1234'])
  assert.deepEqual(readJSON(join(f.reports, 'choice-outcomes.json')), [{ id: 'D1', action: '付铜币', outcomes: [
    { outcome: 'success', player: 'p01', effect: {} },
    { outcome: 'partial', action: '付铜币', branch: 'B1', player: null, kind: 'dice', fork: 'retry' },
    { action: '猜谜', branch: 'B2', player: null, kind: 'closed', fork: 'facts',
      facts: { added: ['solved(player)'], removed: [] }, echo: ['问路'] },
  ] }])
  assert.equal(readJSON<{ end: string }>(join(f.dir, 'state.json'))?.end, '清单已空')
})

test('review skips an unavailable frontier assignment without spending a player slot or retrying', async t => {
  const f = fixture(t, { reviewMaxPlayers: 5 })
  f.frontier.push('F111 · 已走过', 'F222 · 待派')
  f.unavailable.push('F111')
  const result = await f.start()
  assert.equal(Boolean(result.feedbackPath), true)
  assert.deepEqual(f.attempted, ['F111', 'F222'])
  assert.deepEqual(f.assigned, ['F222'])
  assert.deepEqual(f.host.created, ['p01', 'p02', 'p03', 'p04', 'p05', 'organizer'])
  const state = readJSON<{ players: Array<{ phase: string }>; retries: unknown[] }>(join(f.dir, 'state.json'))!
  assert.deepEqual(state.players.map(row => row.phase), ['done', 'done', 'done', 'done', 'done'])
  assert.deepEqual(state.retries, [])
})

test('review stops at the player and time caps and reports unassigned branches', async t => {
  {
    // The player cap stops new sessions; the one already running finishes its trip instead of being stopped.
    const f = fixture(t, { reviewMaxPlayers: 1 })
    f.frontier.push('Fabc · 河边 · 没派出的路')
    f.host.onSend = spec => {
      if (spec.role !== 'player') return undefined
      // Still working when the cap is reached; the trip ends a little later.
      setTimeout(() => {
        writeJSON(join(spec.dir, 'session.json'), { done: true })
        writeFile(join(spec.dir, 'summary.md'), '走完了。')
        const slot = [...f.host.sessions.values()].find(row => row.spec === spec)!
        slot.status = { status: 'idle' }
      }, 300)
      return { status: 'working' }
    }
    const result = await f.start()
    assert.deepEqual(f.host.created, ['p01', 'organizer'])
    const state = readJSON<{ end: string; players: { name: string; phase: string }[] }>(join(f.dir, 'state.json'))
    assert.equal(state?.end, '达到派发上限')
    assert.equal(state?.players.find(row => row.name === 'p01')?.phase, 'done')
    assert.match(readText(join(f.reports, 'frontier.txt')), /没派出的路/)
    assert.ok(result.feedbackPath)
  }
  {
    const f = fixture(t, { reviewParallel: 1, reviewMaxHours: 0.0002 })
    f.frontier.push('Fabc · 河边 · 没派出的路')
    f.host.onSend = spec => spec.role === 'player' ? { status: 'working' } : undefined
    const result = await f.start()
    assert.deepEqual(f.host.created, ['p01', 'organizer'])
    assert.ok(f.host.stopped.includes('p01:1'))
    assert.equal(readJSON<{ end: string }>(join(f.dir, 'state.json'))?.end, '达到时间上限')
    assert.match(readText(join(f.reports, 'frontier.txt')), /没派出的路/)
    assert.ok(result.feedbackPath)
  }
})

test('an idle player is reminded to actually play and write a summary', async t => {
  const f = fixture(t)
  f.host.onSend = (spec, text) => {
    if (spec.role !== 'player') return
    const acted = text.includes('请用 note done 确认结束')
    writeJSON(join(spec.dir, 'session.json'), { done: acted, recent: ['走过小路'] })
    if (text.startsWith('这一趟还没做完')) writeFile(join(spec.dir, 'summary.md'), '走过小路。')
    return { status: 'idle' }
  }
  await f.start()
  const texts = f.host.messages.filter(row => row.name === 'p01').map(row => row.text)
  assert.equal(texts.length, 3)
  assert.match(texts[1]!, /还没写总结/)
  assert.match(texts[2]!, /请用 note done 确认结束/)
  assert.equal(f.progress.at(-1)?.playersFinished, 4)
})

test('an idle player gets its full task again until it opens the bench', async t => {
  const f = fixture(t)
  f.host.onSend = spec => {
    if (spec.role !== 'player' || spec.name !== 'p01') return
    const sends = f.host.messages.filter(row => row.name === spec.name).length
    if (sends === 2) writeJSON(join(spec.dir, 'session.json'), { recent: ['打开审查台'] })
    if (sends === 3) {
      writeJSON(join(spec.dir, 'session.json'), { done: true })
      writeFile(join(spec.dir, 'summary.md'), '试玩结束。')
    }
    return { status: 'idle' }
  }

  await f.start()
  const state = readJSON<{ players: { name: string; start: { kind: string }; phase: string; reminder: number }[] }>(join(f.dir, 'state.json'))!
  const texts = f.host.messages.filter(row => row.name === 'p01').map(row => row.text)
  assert.deepEqual(texts, [texts[0], texts[0], '这一趟还没做完：还没写总结。先 `bench scene` 看现在在哪，接着做。'])
  const player = state.players.find(row => row.name === 'p01')
  assert.equal(player?.phase, 'done')
  assert.equal(player?.reminder, 2)
})

test('default review drains newly discovered states once with 20 slots, including after the old dispatch limit', async t => {
  const f = fixture(t)
  const ids = Array.from({ length: 42 }, (_, i) => 'F' + i.toString(16))
  f.frontier.push(...ids.map(id => id + ' · 初始局面'))
  f.host.onSend = (spec, message) => {
    if (spec.role !== 'player') return
    if (spec.name === 'p41') f.frontier.push('Fffff · 试玩中新发现的局面', 'F0 · 已派局面再次出现')
    assert.doesNotMatch(message, /互动满 \d+ 次/)
    writeJSON(join(spec.dir, 'session.json'), { done: true })
    writeFile(join(spec.dir, 'summary.md'), '实际走过该局面并核实了后续。')
    return { status: 'idle' }
  }
  const result = await f.start()
  assert.ok(Boolean(result.feedbackPath))
  assert.deepEqual(f.assigned, [...ids, 'Fffff'])
  assert.equal(Math.max(...f.progress.map(p => p.playersRunning)), 20)
  assert.equal(f.host.created.length, 48) // 4 opening trips, 43 branches and the fixer.
  const state = readJSON<{ end: string; pendingAtEnd: string[] }>(join(f.dir, 'state.json'))!
  assert.equal(state.end, '清单已空')
  assert.deepEqual(state.pendingAtEnd, [])
})

test('coverage counts a successful retry once and reports an exhausted route as unfinished', async t => {
  const f = fixture(t)
  const visited = new Set<string>()
  f.host.onSend = spec => {
    if (spec.role !== 'player') return
    const state = readJSON<{ players: Array<{ name: string; start: { index?: number } }> }>(join(f.dir, 'state.json'))
    const index = state?.players.find(player => player.name === spec.name)?.start.index
    if (index === undefined || index === 0) return
    const seed = String(index + 1)
    if (!visited.has(seed) || seed === '3') {
      visited.add(seed)
      return { status: 'failed', error: '试玩会话失败' }
    }
  }
  const result = await f.start()
  const state = readJSON<{ end: string; pendingAtEnd: string[] }>(join(f.dir, 'state.json'))!
  assert.equal(state.end, '可派清单已空，部分试玩失败')
  assert.equal(state.pendingAtEnd.length, 1)
  assert.match(state.pendingAtEnd[0]!, /开局路线 3.*重试失败/)
  assert.match(f.document(result.feedbackPath), /没走到的地方[\s\S]*开局路线 3/)
})

test('a resumed round keeps completed players and retries a missing session once', async t => {
  const options: Partial<ReviewOptions> = { reviewParallel: 1 }
  const f = fixture(t, options)
  f.host.onSend = spec => { if (spec.name === 'p02') { f.signal.abort(); return { status: 'working' } } }
  await assert.rejects(f.start(), { name: 'AbortError' })
  f.host.sessions.delete('p02:2')
  f.host.onSend = undefined
  options.reviewPlayer = { provider: 'changed', model: 'new-player' }
  options.reviewOrganizer = { provider: 'changed', model: 'new-organizer' }
  const result = await f.start({ ...f.request, signal: new AbortController().signal })
  assert.equal(Boolean(result.feedbackPath), true)
  assert.deepEqual(f.host.created, ['p01', 'p02', 'p03', 'p04', 'p05', 'organizer'])
  assert.ok(f.host.restored.includes('p02:2'))
  assert.equal(f.host.messages.filter(row => row.name === 'p01').length, 1)
  assert.match(f.host.messages.find(row => row.name === 'p05')!.text, /不急着推主线/)
  for (const { spec } of f.host.sessions.values()) assert.deepEqual(spec.model,
    spec.role === 'player' ? DEFAULT_REVIEW_OPTIONS.reviewPlayer : DEFAULT_REVIEW_OPTIONS.reviewOrganizer)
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
  assert.equal(f.host.created.length, 5)
})

test('review recovers only bench locks whose recorded process no longer exists', t => {
  const f = fixture(t)
  const path = join(f.teamDir, '.bench.lock')
  writeFile(path, String(process.pid))
  removeDeadLock(f.teamDir, '.bench.lock')
  assert.equal(existsSync(path), true)
  // Outside the range of PIDs assigned by the operating system, but accepted by kill(pid, 0).
  writeFile(path, '2147483647')
  removeDeadLock(f.teamDir, '.bench.lock')
  assert.equal(existsSync(path), false)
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
    assert.match(text, /characters.json/)
    assert.equal(readText(join(f.dir, 'play/logic.mjs')), 'export const ok = true')
    writeFile(join(f.workDir, 'logic.mjs'), '创作继续')
    assert.ok(readText(join(spec.evidenceDir!, 'players/p01/issues.jsonl')))
    writeJSON(join(spec.roundDir, 'organizer.json'), { issues: [
      { ids: ['p01-0'], to: 'b1', text: '支线问题。' },
      { ids: ['p01-1'], to: 'a2', text: '人物问题。' },
      { ids: ['p01-2', 'p01-3'], to: 'maintainer', text: '接口问题。' },
      { ids: ['不存在'], to: 'a2', text: '凭空编的。' },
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
  assert.doesNotMatch(text, /凭空编的/)
  assert.equal(readText(join(f.workDir, 'logic.mjs')), '创作继续')
  assert.equal(existsSync(join(f.dir, 'fix')), false)
})
