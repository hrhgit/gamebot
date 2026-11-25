/*
 * 验证全队审查调度、重放、合并和按支线编号返回的反馈。
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs, { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { validatePlayerCommand } from '../src/dsh/player_tools.ts'
import { copyFiles, inventory, readJSON, readText, removeDeadLock, writeFile, writeJSON } from '../src/review/files.ts'
import { issueLine } from '../src/review/gate.ts'
import { executeMerge, installedChecks, planMerge, recoverMerge, type MergeJournal } from '../src/review/merge.ts'
import { caseStarts, createReviewRunner, type ReviewServices } from '../src/review/runner.ts'
import { DEFAULT_REVIEW_OPTIONS, REVIEW_CANCELLED, type ReviewHost, type ReviewOptions, type ReviewProgress, type ReviewSession, type Turn } from '../src/review/types.ts'
import { TeamChecks } from '../src/team/checks.ts'
import { DEFAULT_TEAM_OPTIONS, type ReviewRequest } from '../src/team/types.ts'

const checks = ['api', 'grammar', 'replay', 'option_effects', 'distinct_effects', 'rules', 'map', 'kit', 'consequences']
const output = (stdout = '', code = 0) => ({ code, stdout, stderr: '', timedOut: false, truncated: false })
const draft = [
  '# 试玩', '', '## 试玩看到的问题', '', '北门的回应重复。', '',
  '## 已经改掉的逻辑问题', '', '修改了引擎。', '',
  '## 合并时动到你们的地方', '', 'checks/local.mjs 跟着修正预期。', '',
  '## 写得好的地方', '', '城门的描写很清楚。', '',
].join('\n')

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
    if (spec.role === 'fixer' && text.startsWith('试玩结束了')) {
      writeFile(join(spec.roundDir, 'sol/feedback.md'), draft)
      writeJSON(join(spec.roundDir, 'sol/fixed.json'), [])
    }
    const turn = this.onSend?.(spec, text)
    const marker = /sol\/done\.json[^{\n]*(\{[^\n]+\})/.exec(text)
    if (this.acknowledge && marker && (!turn || turn.status === 'idle')) {
      writeFile(join(spec.roundDir, 'sol/done.json'), marker[1]!)
    }
    if (turn) slot.status = turn
    else if (spec.role === 'player') {
      writeJSON(join(spec.dir, 'session.json'), { steps: [{ command: 'do' }] })
      writeFile(join(spec.dir, 'summary.md'), '走到北门。')
      slot.status = { status: 'idle' }
    } else slot.status = { status: 'idle' }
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
    round: 1, workDir, teamDir, baseline: null, branches: [
      { id: 'b1', memberId: 'a1', title: '钟声', attempts: 1, conclusion: 'passed',
        submission: { entry: '去渡口', destination: '独立', involves: '船夫' } },
    ], signal: signal.signal, progress: row => progress.push(row),
  }
  const stageNames: string[] = []
  const frontier: string[] = []
  const assigned: string[] = []
  const unavailable: string[] = []
  const attempted: string[] = []
  const invoked: string[] = []
  const verify: object[] = []
  let failKit = false
  let failGuard = false
  const runner: ReviewServices = { host, pollMs: 2, privateLabels: ['配置供应方', 'family/model2'],
    check: async ([script], cwd, _timeout, signal, base) => {
      signal.throwIfAborted()
      invoked.push(script!)
      if (!base) return readText(script!).includes('regress') ? output('作者检查失败', 1) : output()
      return output(JSON.stringify({ rules: { count: 3, counted: 2 }, checks: checks.map(name => {
        const ok = name !== 'map' || !existsSync(join(cwd, 'bad-map'))
        return { name, title: name, ok, total: ok ? 0 : 1, problems: ok ? [] : ['地图有问题'] }
      }) }))
    },
    run: async ([script, ...args], cwd, _timeout, signal) => {
      signal.throwIfAborted()
      const name = basename(script!)
      invoked.push(name)
      const arg = (flag: string) => args[args.indexOf(flag) + 1]!
      if (name === 'selftest.mjs') {
        assert.equal(cwd, join(dir, 'play'))
        return failKit ? output('无法加载工具', 2) : output('自测通过')
      }
      if (name === 'stages.mjs') {
        const worst = args.includes('--fail-all')
        if (worst) assert.equal(arg('--from-stages'), join(reports, 'stages/stages.json'))
        const stages = stageNames.map((stage, index) => {
          const file = `stage-${index}.json`
          writeJSON(join(arg('--out'), file), { stage })
          return { stage, status: '找到', file }
        })
        writeJSON(join(arg('--out'), 'stages.json'), { stages })
        return output(worst ? '结局 · 未找到 · 搜索了 50 个局面' : '找到阶段')
      }
      if (name === 'cases.mjs') {
        assert.equal(_timeout, 1_200_000)
        assert.equal(arg('--world'), join(dir, 'play'))
        assert.equal(arg('--stages'), join(reports, 'stages/stages.json'))
        writeJSON(join(arg('--out'), 'cases.json'), [])
        writeJSON(join(arg('--out'), 'consequences.json'), { unread: [], unchanged: [], unmarked: [] })
        writeFile(join(arg('--out'), 'cases.txt'), '全部 0\n')
        return output('全部 0')
      }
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
      if (name === 'guard.mjs') {
        writeJSON(join(cwd, 'guard.json'), { text: { changed: [], added: [] }, generation: { differences: failGuard ? [{ file: 'data/world/a.json' }] : [] } })
        return output('', failGuard ? 1 : 0)
      }
      if (name === 'verify.mjs') writeJSON(join(cwd, 'verify.json'), { issues: verify })
      return output()
    },
  }
  const start = (input = request) => createReviewRunner({ ...DEFAULT_REVIEW_OPTIONS, ...opts }, runner)(input)
  const document = (name: string | undefined) => readText(join(workDir, name!))
  return {
    host, start, request, runner, progress, dir, reports, workDir, teamDir, signal, stageNames, frontier, assigned, unavailable, attempted,
    invoked, verify, document,
    failKit: () => { failKit = true }, failGuard: () => { failGuard = true },
  }
}

function record(spec: ReviewSession, count = 1) {
  writeFile(join(spec.dir, 'issues.jsonl'), Array.from({ length: count }, (_, i) => JSON.stringify({
    id: `${spec.name}-${i}`, kind: 'issue', title: `重复的反应 ${i}`, details: '给了钥匙后又索要。', place: { name: '桥头' },
  })).join('\n') + '\n')
}

test('a review pins role models across interruption and keeps the configuration out of its workspace state', async t => {
  const f = fixture(t)
  const pinned = { ...DEFAULT_REVIEW_OPTIONS, reviewPlayer: { provider: 'one', model: 'player', effort: '' }, reviewFixer: { provider: 'one', model: 'player', effort: 'high' } }
  let configured = pinned
  const runner = createReviewRunner(() => configured, f.runner)
  f.stageNames.push('S1')
  await runner({ ...f.request, progress(row) { if (row.phase === 'stages') f.signal.abort() } })
  const statePath = join(f.teamDir, 'review-control/r1/state.json')
  const original = readJSON<{ reviewModels: object }>(statePath)?.reviewModels
  assert.deepEqual(original, { reviewPlayer: pinned.reviewPlayer, reviewFixer: pinned.reviewFixer })
  assert.equal(readJSON<{ reviewModels?: object }>(join(f.dir, 'state.json'))?.reviewModels, undefined)
  configured = { ...pinned, reviewPlayer: { provider: 'two', model: 'new', effort: 'medium' } }
  await runner({ ...f.request, signal: AbortSignal.timeout(10_000) })
  const played = [...f.host.sessions.values()].find(({ spec }) => spec.role === 'player')
  assert.deepEqual(played?.spec.model, pinned.reviewPlayer)
  assert.deepEqual(played?.spec.alternateModel, pinned.reviewFixer)
})

test('workspace preparation errors keep the round in snapshot and retry preparation', async t => {
  const f = fixture(t)
  const error = new Error('cannot prepare review workspace')
  let attempts = 0
  f.runner.prepareWorkspace = async () => { if (++attempts === 1) throw error }
  await assert.rejects(f.start(), actual => actual === error)
  const state = readJSON<{ phase: string; detail?: string; result?: unknown }>(join(f.teamDir, 'review-control/r1/state.json'))!
  assert.equal(state.phase, 'snapshot')
  assert.equal(state.detail, error.message)
  assert.equal(state.result, undefined)
  assert.deepEqual(f.host.created, [])
  assert.equal((await f.start()).gate.passed, true)
  assert.equal(attempts, 2)
})

for (const phase of ['snapshot', 'playing', 'gate'] as const) {
  test(`a write exception in ${phase} saves the error and the runner resumes that phase`, { timeout: 15_000 }, async t => {
    const f = fixture(t)
    const stateFile = join(f.teamDir, 'review-control/r1/state.json')
    const rename = fs.renameSync
    const error = Object.assign(new Error(`rename failed in ${phase}`), { code: phase === 'snapshot' ? 'EPERM' : 'EIO' })
    if (phase === 'playing') f.host.onSend = spec => spec.name === 'p01' ? { status: 'working' } : undefined
    const fault = t.mock.method(fs, 'renameSync', (from: string, to: string) => {
      if (to === stateFile) {
        const state = readJSON<{ phase: string; playMs?: number; detail?: string }>(from)
        if (phase === 'snapshot' && state?.phase === 'stages') throw error
        if (phase === 'playing' && state?.playMs !== undefined && state.detail === undefined) throw error
      }
      if (phase === 'gate' && to === join(f.reports, 'generation.json')) throw error
      rename(from, to)
    })
    syncBuiltinESMExports()
    try { await assert.rejects(f.start(), actual => actual === error) }
    finally { fault.mock.restore(); syncBuiltinESMExports() }
    const pending = readJSON<{ phase: string; detail?: string; completion?: unknown; result?: unknown }>(stateFile)!
    assert.equal(pending.phase, phase)
    assert.equal(pending.detail, error.message)
    assert.equal(pending.completion, undefined)
    assert.equal(pending.result, undefined)
    if (phase === 'playing') assert.ok(f.host.stopped.includes('p01:2'))
    if (phase !== 'snapshot') assert.ok(f.host.stopped.includes('sol:1'))

    f.host.onSend = undefined
    f.progress.length = 0
    const result = await f.start()
    assert.equal(f.progress[0]?.round, 1)
    assert.equal(f.progress[0]?.phase, phase)
    assert.equal(result.gate.passed, true)
    assert.equal(readJSON<{ phase: string }>(stateFile)?.phase, 'finished')
  })
}

test('review requires kit and saves only its error for a missing or failing selftest', async t => {
  for (const missing of [true, false]) {
    const f = fixture(t)
    if (missing) unlinkSync(join(f.workDir, 'checks/kit/selftest.mjs'))
    else f.failKit()
    const result = await f.start()
    assert.equal(result.merged, false)
    assert.deepEqual(f.host.created, [])
    assert.deepEqual(f.invoked, missing ? [] : ['selftest.mjs'])
    assert.equal(f.document(result.feedbackPath), `这一轮没法试玩：\`checks/kit\` 不能用\n\n${missing ? '缺少 checks/kit/selftest.mjs' : '无法加载工具'}\n`)
  }
})

test('a missing configured model prevents a round from dispatching', async t => {
  const f = fixture(t)
  f.host.available = false
  const result = await f.start()
  assert.deepEqual(f.host.created, [])
  assert.match(result.gate.reasons[0]!, /找不到配置的.*模型/)
  assert.equal(f.progress.at(-1)?.phase, 'finished')
})

test('review launches the first cohort, limits concurrency, assigns frontier and ends with an empty queue', async t => {
  const f = fixture(t, { reviewParallel: 2 })
  f.stageNames.push('到城里', '问过桥')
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
  assert.equal(result.gate.passed, true)
  assert.deepEqual(f.host.created, ['sol', 'p01', 'p02', 'p03', 'p04', 'p05', 'p06'])
  const messages = f.host.messages.filter(row => row.name !== 'sol').map(row => row.text)
  assert.match(messages[0]!, /跟着主线走/)
  assert.match(messages[1]!, /不急着推主线/)
  assert.match(messages[2]!, /只走主线/)
  assert.match(messages[3]!, /从“到城里”这一段/)
  assert.match(messages[4]!, /从“问过桥”这一段/)
  assert.match(messages[5]!, /你已经在一个局面上了/)
  assert.equal(f.host.peak, 2)
  assert.deepEqual(f.assigned, ['F1234'])
  assert.deepEqual(readJSON(join(f.reports, 'gate-outcomes.json')), [{ id: 'D1', action: '付铜币', outcomes: [
    { outcome: 'success', player: 'p01', effect: {} },
    { outcome: 'partial', action: '付铜币', branch: 'B1', player: null, kind: 'dice', fork: 'retry' },
    { action: '猜谜', branch: 'B2', player: null, kind: 'closed', fork: 'facts',
      facts: { added: ['solved(player)'], removed: [] }, echo: ['问路'] },
  ] }])
  assert.equal(readJSON<{ end: string }>(join(f.dir, 'state.json'))?.end, '清单已空')
})

test('review skips an unavailable frontier assignment without spending a player slot or retrying', async t => {
  const f = fixture(t, { reviewMaxPlayers: 4 })
  f.frontier.push('F111 · 已走过', 'F222 · 待派')
  f.unavailable.push('F111')
  const result = await f.start()
  assert.equal(result.gate.passed, true)
  assert.deepEqual(f.attempted, ['F111', 'F222'])
  assert.deepEqual(f.assigned, ['F222'])
  assert.deepEqual(f.host.created, ['sol', 'p01', 'p02', 'p03', 'p04'])
  const state = readJSON<{ players: Array<{ phase: string }>; retries: unknown[] }>(join(f.dir, 'state.json'))!
  assert.deepEqual(state.players.map(row => row.phase), ['done', 'done', 'done', 'done'])
  assert.deepEqual(state.retries, [])
})

test('case preparation publishes before play and reports a timeout or unattached observer without stopping the round', async t => {
  const unattached = '检查工具挂不上游戏引擎，这一轮的案例都认不出是哪条规则答的'
  for (const mode of ['ready', 'timeout', 'unattached']) {
    const f = fixture(t)
    const run = f.runner.run!
    f.runner.run = async (args, ...rest) => {
      if (basename(args[0]!) !== 'cases.mjs') return run(args, ...rest)
      if (mode === 'timeout') return { ...output('', 1), timedOut: true }
      const result = await run(args, ...rest)
      if (mode === 'unattached') writeFile(join(args[args.indexOf('--out') + 1]!, 'cases.txt'), unattached + '\r\n全部 1 · 认不出 1\r\n')
      return result
    }
    const warning = mode === 'timeout' ? '未能生成成对回应 · 运行超时' : mode === 'unattached' ? unattached : undefined
    f.host.onSend = spec => {
      if (spec.role === 'player') {
        assert.equal(existsSync(join(f.reports, 'cases/cases.json')), mode !== 'timeout')
        if (warning) assert.equal(readText(join(f.reports, 'cases-warning.txt')), warning + '\n')
      }
    }
    const result = await f.start()
    assert.equal(result.gate.passed, true)
    assert.deepEqual(result.warnings, warning ? [warning] : undefined)
    assert.equal(f.host.created.filter(name => name.startsWith('p')).length, 3)
  }
})

test('case readers group small owners after stages and before branches, within the cap', async t => {
  const f = fixture(t, { reviewMaxPlayers: 6 })
  f.stageNames.push('渡口')
  f.frontier.push('F42 · 石桥')
  const run = f.runner.run!
  const pair = { category: '成对', snapshot: 'on.json', offSnapshot: 'off.json' }
  f.runner.run = async (args, ...rest) => {
    const result = await run(args, ...rest)
    if (basename(args[0]!) === 'cases.mjs') {
      writeJSON(join(args[args.indexOf('--out') + 1]!, 'cases.json'), [
        { ...pair, who: 'loc:gate', name: '城门' },
        ...Array.from({ length: 3 }, () => ({ ...pair, who: 'char:a', name: '甲' })),
        { ...pair, who: 'char:b', name: '乙' },
        { ...pair, who: 'item:torch', name: '火把' },
        { ...pair, who: 'loc:gate', name: '城门' },
        { category: '本来就成立', who: 'char:c', name: '丙' },
      ])
    }
    return result
  }
  const seen: string[] = [], combined = 'loc:gate,char:b,item:torch'
  f.host.onSend = (spec, text) => {
    if (spec.role !== 'player') return
    seen.push(spec.caseWho ?? (spec.startFile ? 'stage' : 'experience'))
    if (spec.caseWho) {
      const count = spec.caseWho === combined ? 4 : 3
      assert.ok(text.includes(`一共 ${count} 组`))
      const file = join(f.reports, 'cases', 'cases.json')
      assert.ok(text.includes(`--cases "${file}" --who ${spec.caseWho}`))
      if (spec.caseWho === combined) {
        assert.match(text, /几个人物、地点和东西的回应写得怎样：城门、乙、火把。/)
        assert.match(text, /一共 4 组，同一个对象的排在一起/)
        assert.match(text, /不像它所属的人物、地点或东西/)
        assert.match(text, /哪个对象写得特别好或特别弱就点名/)
        const args = ['start', '--world', join(f.dir, 'play'), '--cases', file, '--who']
        assert.doesNotThrow(() => validatePlayerCommand(spec, [...args, 'loc:gate, char:b,item:torch']))
        for (const wrong of ['loc:gate,item:torch', 'char:b,loc:gate,item:torch', 'loc:gate,char:b,char:b,item:torch']) {
          assert.throws(() => validatePlayerCommand(spec, [...args, wrong]), /指定的案例清单和对象名单/)
        }
      } else assert.match(text, /“甲”这个人物的回应写得怎样/)
      writeJSON(join(spec.dir, 'session.json'), { steps: [], done: true, cases: { seen: Array.from({ length: count }, (_, i) => i) } })
      writeFile(join(spec.dir, 'summary.md'), '案例已看完。')
      return { status: 'idle' }
    }
  }
  await f.start()
  assert.deepEqual(seen, ['experience', 'experience', 'experience', 'stage', combined, 'char:a'])
  assert.deepEqual(f.assigned, [])
  const state = readJSON<{ players: { phase: string }[] }>(join(f.dir, 'state.json'))!
  assert.deepEqual(state.players.slice(-2).map(row => row.phase), ['done', 'done'])
})

test('a single small case owner keeps its own session', () => {
  const pair = { category: '成对', snapshot: 'on.json', offSnapshot: 'off.json' }
  const large = { ...pair, who: 'char:a', name: '甲' }, small = { ...pair, who: 'item:torch', name: '火把' }
  assert.deepEqual(caseStarts([large, small, large, large, small]), [
    { kind: 'cases', who: 'char:a', name: '甲', count: 3 },
    { kind: 'cases', who: 'item:torch', name: '火把', count: 2 },
  ])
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
        writeJSON(join(spec.dir, 'session.json'), { steps: [{ command: 'do' }] })
        writeFile(join(spec.dir, 'summary.md'), '走完了。')
        const slot = [...f.host.sessions.values()].find(row => row.spec === spec)!
        slot.status = { status: 'idle' }
      }, 300)
      return { status: 'working' }
    }
    const result = await f.start()
    assert.deepEqual(f.host.created, ['sol', 'p01'])
    const state = readJSON<{ end: string; players: { name: string; phase: string }[] }>(join(f.dir, 'state.json'))
    assert.equal(state?.end, '达到派发上限')
    assert.equal(state?.players.find(row => row.name === 'p01')?.phase, 'done')
    assert.match(readText(join(f.reports, 'frontier.txt')), /没派出的路/)
    assert.equal(result.merged, false)
  }
  {
    const f = fixture(t, { reviewParallel: 1, reviewMaxHours: 0.0002 })
    f.frontier.push('Fabc · 河边 · 没派出的路')
    f.host.onSend = spec => spec.role === 'player' ? { status: 'working' } : undefined
    const result = await f.start()
    assert.deepEqual(f.host.created, ['sol', 'p01'])
    assert.ok(f.host.stopped.includes('p01:2'))
    assert.equal(readJSON<{ end: string }>(join(f.dir, 'state.json'))?.end, '达到时间上限')
    assert.match(readText(join(f.reports, 'frontier.txt')), /没派出的路/)
    assert.equal(result.merged, false)
  }
})

test('an idle player is reminded to actually play and write a summary', async t => {
  const f = fixture(t)
  f.host.onSend = (spec, text) => {
    if (spec.role !== 'player') return
    const acted = text.includes('还没从指定局面试玩')
    writeJSON(join(spec.dir, 'session.json'), { steps: acted ? [{ command: 'do' }] : [] })
    if (text.startsWith('这一趟还没做完')) writeFile(join(spec.dir, 'summary.md'), '走过小路。')
    return { status: 'idle' }
  }
  await f.start()
  const texts = f.host.messages.filter(row => row.name === 'p01').map(row => row.text)
  assert.equal(texts.length, 3)
  assert.match(texts[1]!, /还没写总结/)
  assert.match(texts[2]!, /还没从指定局面试玩/)
  assert.equal(f.progress.at(-1)?.playersFinished, 3)
})

test('an idle player gets its full task again until it opens the bench', async t => {
  const f = fixture(t)
  const run = f.runner.run!
  f.runner.run = async (args, ...rest) => {
    const result = await run(args, ...rest)
    if (basename(args[0]!) === 'cases.mjs') {
      writeJSON(join(args[args.indexOf('--out') + 1]!, 'cases.json'), [
        { category: '成对', who: 'loc:gate', name: '城门', snapshot: 'on.json', offSnapshot: 'off.json' },
      ])
    }
    return result
  }
  f.host.onSend = spec => {
    if (spec.role !== 'player' || (spec.name !== 'p01' && !spec.caseWho)) return
    const sends = f.host.messages.filter(row => row.name === spec.name).length
    if (sends === 2) writeJSON(join(spec.dir, 'session.json'), { steps: [] })
    if (sends === 3) {
      writeJSON(join(spec.dir, 'session.json'), { steps: [{ command: 'do' }], done: true, cases: { seen: [0] } })
      writeFile(join(spec.dir, 'summary.md'), '试玩结束。')
    }
    return { status: 'idle' }
  }

  await f.start()
  const state = readJSON<{ players: { name: string; start: { kind: string }; phase: string; reminder: number }[] }>(join(f.dir, 'state.json'))!
  const casePlayer = state.players.find(row => row.start.kind === 'cases')!
  for (const [name, reminder] of [
    ['p01', '这一趟还没做完：还没写总结。先 `bench scene` 看现在在哪，接着做。'],
    [casePlayer.name, '这组案例还没看完或还没写总结。用 `bench case` 继续，全部看完后用 `bench note done`。'],
  ]) {
    const texts = f.host.messages.filter(row => row.name === name).map(row => row.text)
    assert.deepEqual(texts, [texts[0], texts[0], reminder], name)
    const player = state.players.find(row => row.name === name)
    assert.equal(player?.phase, 'done')
    assert.equal(player?.reminder, 2)
  }
})

test('default review drains newly discovered states once with 20 slots, including after the old dispatch limit', async t => {
  const f = fixture(t)
  const ids = Array.from({ length: 42 }, (_, i) => 'F' + i.toString(16))
  f.frontier.push(...ids.map(id => id + ' · 初始局面'))
  f.host.onSend = (spec, message) => {
    if (spec.role !== 'player') return
    if (spec.name === 'p41') f.frontier.push('Fffff · 试玩中新发现的局面', 'F0 · 已派局面再次出现')
    assert.doesNotMatch(message, /互动满 \d+ 次/)
    writeJSON(join(spec.dir, 'session.json'), { steps: [{ command: 'do' }] })
    writeFile(join(spec.dir, 'summary.md'), '实际走过该局面并核实了后续。')
    return { status: 'idle' }
  }
  const result = await f.start()
  assert.ok(result.gate.passed)
  assert.deepEqual(f.assigned, [...ids, 'Fffff'])
  assert.equal(Math.max(...f.progress.map(p => p.playersRunning)), 20)
  assert.equal(f.host.created.length, 47) // 3 opening trips, 43 branches and the fixer.
  const state = readJSON<{ end: string; pendingAtEnd: string[] }>(join(f.dir, 'state.json'))!
  assert.equal(state.end, '清单已空')
  assert.deepEqual(state.pendingAtEnd, [])
})

test('the fixer hears about each fifty completed routes regardless of their issue counts', async t => {
  const f = fixture(t)
  f.frontier.push(...Array.from({ length: 100 }, (_, index) => `F${index.toString(16)} · 路线`))
  f.host.onSend = spec => { if (spec.name === 'p01') record(spec, 103) }
  await f.start()
  const messages = f.host.messages.filter(row => row.name === 'sol').map(row => row.text)
  assert.match(messages[1]!, /已完成 50 条试玩路线。本批 50 条路线有 103 条问题记录/)
  assert.match(messages[2]!, /已完成 100 条试玩路线。本批 50 条路线有 0 条问题记录/)
  assert.match(messages[3]!, /试玩结束了，共完成 103 条路线，全部试玩共有 103 条问题记录/)
  const reports = messages.filter(text => text.startsWith('已完成'))
  assert.equal(reports.length, 2)
  assert.equal(new Set(reports.flatMap(text => text.match(/players\/p\d+\//g) ?? [])).size, 100)
})

test('coverage counts a successful retry once and reports an exhausted route as unfinished', async t => {
  const f = fixture(t)
  f.stageNames.push('渡口', '城门')
  const visited = new Set<string>()
  f.host.onSend = (spec, message) => {
    if (spec.role !== 'player' || !spec.startFile) return
    if (!visited.has(spec.startFile) || message.includes('从“城门”')) {
      visited.add(spec.startFile)
      return { status: 'failed', error: '试玩会话失败' }
    }
  }
  const result = await f.start()
  const state = readJSON<{ end: string; pendingAtEnd: string[] }>(join(f.dir, 'state.json'))!
  assert.equal(state.end, '可派清单已空，部分试玩失败')
  assert.equal(state.pendingAtEnd.length, 1)
  assert.match(state.pendingAtEnd[0]!, /城门.*重试失败/)
  assert.match(f.document(result.feedbackPath), /没走到的地方[\s\S]*城门/)
})

test('checks, guard and verify return all issues together until corrected or three retries are spent', async t => {
  for (const repair of [true, false]) {
    const f = fixture(t)
    writeFile(join(f.workDir, 'checks/local.mjs'), 'pass')
    f.verify.push({ id: 'I1', status: '相同' })
    let tries = 0
    f.host.onSend = (spec, text) => {
      if (text.startsWith('试玩结束了')) {
        writeFile(join(spec.dir, 'bad-map'), 'X')
        writeFile(join(spec.dir, 'checks/local.mjs'), 'regress')
        writeFile(join(spec.dir, 'setting/map.json'), '越界')
        writeJSON(join(spec.roundDir, 'sol/fixed.json'), [{ id: 'I1', files: ['logic.mjs'] }])
      }
      if (text.startsWith('关口没过：') && ++tries === 2 && repair) {
        unlinkSync(join(spec.dir, 'bad-map'))
        unlinkSync(join(spec.dir, 'setting/map.json'))
        writeFile(join(spec.dir, 'checks/local.mjs'), 'pass')
        writeJSON(join(spec.roundDir, 'sol/fixed.json'), [])
      }
    }
    const result = await f.start()
    const messages = f.host.messages.filter(row => row.text.startsWith('关口没过：'))
    assert.equal(DEFAULT_REVIEW_OPTIONS.reviewGateRetries, 3)
    assert.equal(messages.length, repair ? 2 : 3)
    assert.equal(new Set(messages.map(row => row.text.split('"after":')[1])).size, messages.length)
    for (const { text } of messages) {
      assert.match(text, /^关口没过：\n- [^\n]*checks\/base\.mjs[^\n]*地图有问题\n- [^\n]*checks\/local\.mjs[^\n]*作者检查失败/)
      assert.match(text, /修改越界 · setting\/map.json\n- 标为已修的问题 I1 重做结果相同 · logic.mjs/)
      assert.match(text, /\n接着改。玩家看得到的文字不要动。改了检查，就在 sol\/check-edits.json 写明为什么改。改完重新写 sol\/done.json：\{"round":1,"after":"[^"]+"\}$/)
    }
    assert.equal(result.gate.passed, repair)
    assert.equal(f.invoked.filter(name => name === 'guard.mjs').length, messages.length + 1)
    assert.equal(f.invoked.filter(name => name === 'verify.mjs').length, messages.length + 1)
    assert.equal(existsSync(join(f.workDir, 'bad-map')), !repair)
    if (!repair) {
      assert.equal(result.merged, true)
      assert.deepEqual(result.gate.files, ['checks/base.mjs', 'checks/local.mjs', 'setting/map.json', 'logic.mjs'])
      assert.match(f.document(result.feedbackPath), /合并时仍未解决的问题[\s\S]*修改越界 · setting\/map.json/)
      assert.match(f.document(result.feedbackPath), /北门的回应重复/)
      const unresolved = f.document(result.feedbackPath).split('## 合并时仍未解决的问题')[1]!
      for (const line of messages.at(-1)!.text.split('\n').filter(line => line.startsWith('- '))) assert.ok(unresolved.includes(line), line)
      assert.equal(readJSON<{ issues: unknown[] }>(join(f.reports, 'gate.json'))?.issues.length, 4)
    }
  }
})

test('zero retries publishes a checked edit with outstanding scope and generation findings', async t => {
  const f = fixture(t, { reviewGateRetries: 0 })
  f.failGuard()
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) {
      writeFile(join(spec.dir, 'DIRECTION.md'), '越界')
      writeFile(join(spec.dir, 'logic.mjs'), 'checked')
    }
  }
  const result = await f.start()
  assert.equal(result.gate.passed, false)
  assert.equal(result.merged, true)
  assert.deepEqual(result.gate.files, ['DIRECTION.md', 'data/world/a.json'])
  assert.equal(existsSync(join(f.workDir, 'DIRECTION.md')), false)
  assert.equal(readText(join(f.workDir, 'logic.mjs')), 'checked')
  assert.equal(f.host.messages.filter(row => row.text.startsWith('关口没过')).length, 0)
})

test('the gate waits for the fixer to finish its turn after writing each done marker', async t => {
  const f = fixture(t)
  let pending: string | undefined
  let completed = 0
  let polls = 0
  f.host.onSend = (spec, text) => {
    const marker = /sol\/done\.json[^{\n]*(\{[^\n]+\})/.exec(text)?.[1]
    if (!marker) return
    if (text.startsWith('试玩结束了')) rmSync(join(spec.roundDir, 'sol/feedback.md'))
    pending = marker
    polls = 0
    writeFile(join(spec.roundDir, 'sol/done.json'), marker)
    return { status: 'working' }
  }
  const turn = f.host.turn.bind(f.host)
  f.host.turn = id => {
    if (id === 'sol:1' && pending && ++polls === 3) {
      if (++completed === 2) writeFile(join(f.dir, 'sol/feedback.md'), draft)
      pending = undefined
      f.host.sessions.get(id)!.status = { status: 'idle' }
    }
    return turn(id)
  }
  const stop = f.host.stop.bind(f.host)
  f.host.stop = id => {
    if (id === 'sol:1') assert.equal(pending, undefined)
    return stop(id)
  }
  assert.equal((await f.start()).gate.passed, true)
  assert.equal(completed, 2)
})

test('an interrupted fixer with a done marker resumes before the gate', async t => {
  const f = fixture(t)
  f.host.onSend = (spec, text) => {
    if (!text.startsWith('试玩结束了')) return
    const marker = /sol\/done\.json[^{\n]*(\{[^\n]+\})/.exec(text)![1]!
    writeFile(join(spec.roundDir, 'sol/done.json'), marker)
    return { status: 'working' }
  }
  await f.start({ ...f.request, progress: row => {
    if (row.phase === 'fixing' && row.fixer === 'working') f.signal.abort()
  } })
  assert.equal(readJSON<{ phase: string }>(join(f.dir, 'state.json'))?.phase, 'fixing')
  f.host.sessions.get('sol:1')!.status = { status: 'idle', interrupted: true }
  assert.equal((await f.start({ ...f.request, signal: t.signal })).gate.passed, true)
  assert.equal(f.host.messages.filter(row => row.text.startsWith('从刚才停止的地方接着做')).length, 1)
})

test('a done marker without a feedback draft sends the missing file back to the same fixer', async t => {
  const f = fixture(t)
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) {
      unlinkSync(join(spec.roundDir, 'sol/feedback.md'))
      writeFile(join(spec.dir, 'logic.mjs'), 'revised')
    } else if (text.startsWith('关口没过')) {
      assert.match(text, /修复者没有写反馈草稿 · sol\/feedback.md/)
      writeFile(join(spec.roundDir, 'sol/feedback.md'), draft)
    }
  }
  const result = await f.start()
  assert.equal(result.gate.passed, true)
  assert.equal(result.merged, true)
  assert.equal(f.host.messages.filter(row => row.text.startsWith('关口没过')).length, 1)
})

test('an expired fixer budget still checks and merges the written version with its findings', async t => {
  const f = fixture(t, { reviewFixMinutes: 0.025 })
  f.host.onSend = (spec, text) => {
    if (spec.role === 'fixer') {
      writeFile(join(spec.dir, 'setting/lore.md'), 'setting')
      writeFile(join(spec.dir, 'logic.mjs'), 'checked')
      if (text.startsWith('试玩结束了')) {
        const marker = /sol\/done\.json[^{\n]*(\{[^\n]+\})/.exec(text)![1]!
        writeFile(join(spec.roundDir, 'sol/done.json'), marker)
        f.runner.pollMs = 5000
        return { status: 'working' }
      }
    }
  }
  const result = await f.start()
  assert.equal(readJSON<{ fixExpired?: boolean }>(join(f.dir, 'state.json'))?.fixExpired, true)
  assert.deepEqual(result.gate.reasons, ['修改越界'])
  assert.equal(result.merged, true)
  assert.equal(f.invoked.filter(name => name === 'guard.mjs').length, 1)
  assert.equal(f.host.messages.filter(row => row.text.startsWith('关口没过')).length, 0)
  assert.match(f.document(result.feedbackPath), /合并时仍未解决的问题[\s\S]*setting\/lore.md/)
})

test('fixed claims with identical replay fail while unverifiable claims are reported', async t => {
  for (const identical of [true, false]) {
    const f = fixture(t)
    f.verify.push({ id: 'I1', title: '北门', status: identical ? '相同' : '无法对比', reason: '只有现场记录' })
    f.host.onSend = (spec, text) => {
      if (text.startsWith('试玩结束了')) writeJSON(join(spec.roundDir, 'sol/fixed.json'), [{ id: 'I1', files: ['logic.mjs'] }])
    }
    const result = await f.start()
    assert.equal(result.gate.passed, !identical)
    if (identical) assert.match(result.gate.reasons[0]!, /重做结果相同/)
    else assert.match(readText(join(f.reports, 'gate.json')), /只有现场记录/)
  }
})

test('merge adds, replaces and deletes files and later team checks enforce the revised base', async t => {
  const f = fixture(t)
  writeFile(join(f.workDir, 'removed.mjs'), '// old')
  for (const path of ['data/light/a', 'node_modules/a', '.git/a']) writeFile(join(f.workDir, path), 'not copied')
  f.host.onSend = (spec, text) => {
    if (!text.startsWith('试玩结束了')) return
    writeFile(join(spec.dir, 'logic.mjs'), 'export const ok = false')
    unlinkSync(join(spec.dir, 'removed.mjs'))
    writeFile(join(spec.dir, 'added.mjs'), '// new')
    writeFile(join(spec.dir, 'checks/base.mjs'), '// revised')
  }
  const result = await f.start()
  const override = join(f.teamDir, 'checks/base.mjs')
  assert.equal(result.merged, true)
  assert.equal(readFileSync(join(f.workDir, 'added.mjs'), 'utf8'), '// new')
  assert.equal(readFileSync(join(f.workDir, 'logic.mjs'), 'utf8'), 'export const ok = false')
  assert.equal(existsSync(join(f.workDir, 'removed.mjs')), false)
  assert.equal(readFileSync(override, 'utf8'), '// revised')
  for (const path of ['data/light/a', 'node_modules/a', '.git/a']) {
    assert.equal(existsSync(join(f.dir, 'play', path)), false)
    assert.equal(readText(join(f.workDir, path)), 'not copied')
  }
  const team = new TeamChecks({ ...DEFAULT_TEAM_OPTIONS, dir: f.teamDir, workDir: f.workDir }, f.runner.check)
  await team.run(() => true, () => true)
  assert.equal(f.invoked.at(-1), override)
})

test('external work directory changes prevent all review edits from merging', async t => {
  const f = fixture(t)
  f.host.onSend = (spec, text) => {
    if (!text.startsWith('试玩结束了')) return
    writeFile(join(spec.dir, 'logic.mjs'), '// review')
    writeFile(join(f.workDir, 'external.md'), 'owner edit')
  }
  const result = await f.start()
  assert.equal(result.merged, false)
  assert.ok(result.gate.reasons.includes('审查期间工作目录有变化'))
  assert.equal(readText(join(f.workDir, 'external.md')), 'owner edit')
  assert.equal(readText(join(f.workDir, 'logic.mjs')), 'export const ok = true')
})

test('feedback contains the seven sections, scrubs private labels and returns known branch issues', async t => {
  const f = fixture(t, { reviewMaxPlayers: 1 })
  f.frontier.push('F1 · 桥 · 还有一条路')
  f.verify.push({ id: 'X', title: '过桥', status: '无法对比', reason: '动作消失' })
  f.host.onSend = (spec, text) => {
    if (!text.startsWith('试玩结束了')) return
    const sol = join(spec.roundDir, 'sol')
    writeFile(join(spec.dir, 'logic.mjs'), '// fix')
    writeFile(join(sol, 'feedback.md'), draft + '配置供应方 family/model2 codex/gpt-6-luna 审查组 修复者 试玩者 合并关口\n桥头的关口会挡住玩家。\n')
    writeJSON(join(sol, 'fixed.json'), [{ id: 'X' }])
    writeJSON(join(sol, 'branch-issues.json'), { b1: '钟响后没回应。', b2: '未知支线。' })
  }
  const result = await f.start()
  const text = f.document(result.feedbackPath)
  for (const section of ['试玩看到的问题', '已经改掉的逻辑问题', '合并时动到你们的地方', '写得好的地方', '可能卡死', '没走到的地方', '没能核实']) assert.ok(text.includes(`## ${section}`))
  assert.doesNotMatch(text, /配置供应方|family\/model2|codex\/gpt-6-luna|审查组|修复者|试玩者|合并关口/)
  assert.match(text, /桥头的关口会挡住玩家/)
  assert.deepEqual(result.branchIssues, { b1: '钟响后没回应。' })
  assert.deepEqual(readJSON<object[]>(join(dirname(f.reports), 'branches.json')), [{
    id: 'b1', memberId: 'a1', title: '钟声', attempts: 1, conclusion: 'passed',
    submission: { entry: '去渡口', destination: '独立', involves: '船夫' },
  }])
  assert.equal(readJSON<object[]>(join(f.reports, 'feedback-scrub.json'))?.length, 7)
})

test('abort stops active sessions, keeps round progress and never merges pending edits', async t => {
  const f = fixture(t)
  f.host.onSend = spec => {
    if (spec.role === 'player') f.signal.abort()
    else writeFile(join(spec.dir, 'logic.mjs'), '// unapproved')
    return { status: 'working' }
  }
  assert.deepEqual(await f.start(), { merged: false, gate: { passed: false, reasons: ['中止'] }, branchIssues: {} })
  assert.deepEqual(f.host.stopped.sort(), ['p01:2', 'sol:1'])
  assert.equal(readText(join(f.workDir, 'logic.mjs')), 'export const ok = true')
  assert.equal(readJSON<{ phase: string }>(join(f.dir, 'state.json'))?.phase, 'playing')
  assert.equal(f.progress.at(-1)?.playersRunning, 0)
  assert.ok(readJSON<{ players: Array<{ message?: string }> }>(join(f.dir, 'state.json'))?.players[0]?.message)
})

test('a resumed round keeps completed players and retries a missing session once', async t => {
  const f = fixture(t, { reviewParallel: 1 })
  f.host.onSend = spec => { if (spec.name === 'p02') { f.signal.abort(); return { status: 'working' } } }
  await f.start()
  f.host.sessions.delete('p02:3')
  f.host.onSend = undefined
  const result = await f.start({ ...f.request, signal: new AbortController().signal })
  assert.equal(result.gate.passed, true)
  assert.deepEqual(f.host.created, ['sol', 'p01', 'p02', 'p03', 'p04'])
  assert.ok(f.host.restored.includes('p02:3'))
  assert.equal(f.invoked.filter(name => name === 'stages.mjs').length, 2)
  assert.equal(f.host.messages.filter(row => row.name === 'p01').length, 1)
  assert.match(f.host.messages.find(row => row.name === 'p04')!.text, /不急着推主线/)
})

test('a stopped final fixer turn resumes on the same session before the gate', async t => {
  const f = fixture(t)
  f.host.onSend = (_spec, text) => text.startsWith('试玩结束了') ? { status: 'working' } : undefined
  await f.start({ ...f.request, progress: row => {
    if (row.phase === 'fixing' && row.fixer === 'working') f.signal.abort()
  } })
  assert.equal(readJSON<{ phase: string }>(join(f.dir, 'state.json'))?.phase, 'fixing')
  f.host.onSend = undefined
  const result = await f.start({ ...f.request, signal: new AbortController().signal })
  assert.equal(result.gate.passed, true)
  assert.deepEqual(f.host.created, ['sol', 'p01', 'p02', 'p03'])
  assert.deepEqual(f.host.restored, ['sol:1'])
  assert.equal(f.host.messages.filter(row => row.text.startsWith('试玩结束了')).length, 1)
  assert.ok(f.host.messages.some(row => row.text.includes('sol/done.json') && !row.text.startsWith('试玩结束了')))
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

test('fixer failure returns the raw playtest issues without merging or using its draft', async t => {
  const f = fixture(t)
  f.host.onSend = (spec, text) => {
    if (spec.role === 'player') record(spec)
    else if (text.startsWith('试玩结束了')) {
      writeFile(join(spec.dir, 'bad.mjs'), 'will not merge')
      return { status: 'failed', error: 'fake failure' }
    }
  }
  const result = await f.start()
  assert.equal(result.merged, false)
  assert.equal(existsSync(join(f.workDir, 'bad.mjs')), false)
  assert.match(f.document(result.feedbackPath), /桥头[\s\S]*给了钥匙后又索要/)
  assert.doesNotMatch(f.document(result.feedbackPath), /修改了引擎/)
})

test('a throwing model lookup identifies the missing role without starting a session', async t => {
  const f = fixture(t)
  f.host.hasModel = async () => { throw new Error('provider not registered') }
  const result = await f.start()
  assert.equal(result.notStarted, true)
  assert.match(result.gate.reasons[0]!, /修复者 .*试玩者/)
  assert.deepEqual(f.host.created, [])
})

test('gate retries resume their saved count, including the previous one-repair state', async t => {
  for (const legacy of [false, true]) {
    const f = fixture(t, { reviewGateRetries: 2 })
    f.host.onSend = (spec, text) => {
      if (text.startsWith('试玩结束了')) {
        writeFile(join(spec.dir, 'setting/legend.md'), 'changed')
        writeFile(join(spec.dir, 'logic.mjs'), 'checked')
      }
    }
    const control = join(f.teamDir, 'review-control/r1/state.json')
    await f.start({ ...f.request, progress: row => {
      if (row.phase === 'gate' && readJSON<{ gateRetries: number }>(control)?.gateRetries === 1) f.signal.abort()
    } })
    assert.equal(f.host.messages.filter(row => row.text.startsWith('关口没过')).length, 1)
    const saved = readJSON<Record<string, unknown>>(control)!
    assert.equal(saved.gateRetries, 1)
    saved.fixMs = 5 * 3_600_000
    if (legacy) {
      delete saved.gateRetries
      saved.repairSent = true
    }
    writeJSON(control, saved)
    const result = await f.start({ ...f.request, signal: t.signal })
    assert.equal(result.merged, true)
    assert.equal(result.gate.passed, false)
    assert.equal(f.host.messages.filter(row => row.text.startsWith('关口没过')).length, 2)
    assert.equal(readJSON<{ gateRetries: number }>(control)?.gateRetries, 2)
  }
})

test('every attempt stops the fixer first and only the inspected copy can be published', async t => {
  for (const retries of [0, 1]) {
    const f = fixture(t, { reviewGateRetries: retries })
    const path = join(f.dir, 'fix/logic.mjs')
    const stop = f.host.stop.bind(f.host)
    f.host.stop = async id => {
      await stop(id)
      if (id.startsWith('sol:') && f.host.stopped.filter(x => x === id).length === 1) writeFile(path, 'stopped version')
    }
    const check = f.runner.check
    const inspected = new Set<string>()
    f.runner.check = async (args, cwd, ms, signal, base) => {
      assert.ok(f.host.detached.has('sol:1'))
      inspected.add(readText(join(cwd, 'logic.mjs')))
      assert.equal(f.host.stopped.filter(id => id === 'sol:1').length, f.host.messages.filter(row => row.text.startsWith('关口没过')).length + 1)
      return check(args, cwd, ms, signal, base)
    }
    const run = f.runner.run!
    f.runner.run = async (args, cwd, ms, signal, base) => {
      if (basename(args[0]!) === 'verify.mjs') {
        assert.ok(f.host.detached.has('sol:1'))
        writeFile(path, 'edited during verification')
      }
      return run(args, cwd, ms, signal, base)
    }
    const result = await f.start()
    assert.equal(result.merged, true)
    assert.equal(result.gate.passed, retries > 0)
    assert.ok(inspected.has('stopped version'))
    if (retries) {
      assert.match(f.host.messages.find(row => row.text.startsWith('关口没过'))!.text, /关口期间修订副本有变化 · logic.mjs/)
      assert.ok(inspected.has('edited during verification'))
    } else {
      assert.deepEqual(result.gate.files, ['logic.mjs'])
      assert.match(f.document(result.feedbackPath), /关口期间修订副本有变化 · logic.mjs/)
    }
    assert.equal(readText(join(f.workDir, 'logic.mjs')), retries ? 'edited during verification' : 'stopped version')
  }
})

test('an unconfirmed stop or a frozen play mutation during verification blocks merging immediately', async t => {
  for (const stopping of [true, false]) {
    const f = fixture(t)
    f.host.onSend = (spec, text) => {
      if (text.startsWith('试玩结束了')) writeFile(join(spec.dir, 'logic.mjs'), 'fix')
    }
    if (stopping) {
      const stop = f.host.stop.bind(f.host)
      f.host.stop = async id => { if (id.startsWith('sol:')) throw Error('still working'); await stop(id) }
    } else {
      const run = f.runner.run!
      f.runner.run = async (args, cwd, ms, signal, base) => {
        if (basename(args[0]!) === 'verify.mjs') writeFile(join(f.dir, 'play/logic.mjs'), 'late change')
        return run(args, cwd, ms, signal, base)
      }
    }
    const result = await f.start()
    assert.deepEqual(result.gate.reasons, [stopping ? '有会话未确认停止' : '冻结的快照被改动'])
    assert.equal(result.merged, false)
    assert.equal(f.host.messages.filter(row => row.text.startsWith('关口没过')).length, 0)
    assert.equal(f.invoked.filter(name => name === 'verify.mjs').length, stopping ? 0 : 1)
    assert.equal(readText(join(f.workDir, 'logic.mjs')), 'export const ok = true')
  }
})

test('base regressions use the captured team script, compare individual problems and run the revision only on fix', async t => {
  const f = fixture(t, { reviewGateRetries: 0 })
  writeFile(join(f.teamDir, 'checks/base.mjs'), 'team original')
  writeFile(join(f.workDir, 'checks/base.mjs'), 'player copy')
  const runs: string[][] = []
  f.runner.check = async ([script], cwd) => {
    const version = readText(script!)
    const side = existsSync(join(cwd, 'edited')) ? 'fix' : 'play'
    runs.push([version, side])
    const base = { rules: { count: 2, counted: 2 }, checks: checks.map(name => {
      const problems = name === 'map' && version === 'team original' ? [side === 'fix' ? '新问题' : '原有问题']
        : name === 'kit' && version === 'revised' ? ['修订检查失败'] : []
      return { name, title: name, ok: !problems.length, total: problems.length, problems }
    }) }
    return output(JSON.stringify(base))
  }
  f.host.onSend = (spec, text) => {
    if (!text.startsWith('试玩结束了')) return
    writeFile(join(f.teamDir, 'checks/base.mjs'), 'later team version')
    writeFile(join(spec.dir, 'edited'), 'yes')
    writeFile(join(spec.dir, 'checks/base.mjs'), 'revised')
  }
  const result = await f.start()
  assert.deepEqual(runs.sort(), [['revised', 'fix'], ['team original', 'fix'], ['team original', 'play']])
  assert.deepEqual(result.gate.reasons, ['基础检查 map（map） 出现新问题', '修订版基础检查 kit（kit）未通过'])
  const issues = readJSON<{ issues: { output: string }[] }>(join(f.reports, 'gate.json'))!.issues
  assert.deepEqual(issues.map(row => row.output), ['新问题', '修订检查失败'])
  assert.equal(readText(join(f.teamDir, 'checks/base.mjs')), 'revised')
})

test('verification reads the frozen kit, issue logs and their original snapshots across retries', async t => {
  const f = fixture(t, { reviewMaxPlayers: 1, reviewGateRetries: 1 })
  f.host.onSend = (spec, text) => {
    if (spec.role === 'player') {
      writeJSON(join(spec.dir, 'snapshots/I.json'), { moves: 1 })
      writeFile(join(spec.dir, 'issues.jsonl'), JSON.stringify({ id: 'I', kind: 'issue', title: '原记录', snapshot: 'snapshots/I.json' }))
    } else if (text.startsWith('试玩结束了')) {
      writeFile(join(spec.roundDir, 'players/p01/issues.jsonl'), '')
      writeJSON(join(spec.roundDir, 'players/p01/snapshots/I.json'), { moves: 99 })
      writeFile(join(spec.dir, 'checks/kit/selftest.mjs'), 'changed kit')
      writeJSON(join(spec.roundDir, 'sol/fixed.json'), [{ id: 'I', files: ['logic.mjs'] }])
    }
  }
  const run = f.runner.run!
  let verifies = 0
  f.runner.run = async (args, cwd, ms, signal, base) => {
    if (basename(args[0]!) === 'verify.mjs') {
      const round = args[args.indexOf('--round') + 1]!
      const kit = args[args.indexOf('--kit') + 1]!
      assert.equal(kit, join(f.dir, 'play/checks/kit'))
      assert.notEqual(round, f.dir)
      assert.equal(readJSON<{ title: string }>(join(round, 'players/p01/issues.jsonl'))?.title, '原记录')
      assert.deepEqual(readJSON(join(round, 'players/p01/snapshots/I.json')), { moves: 1 })
      f.verify.splice(0, f.verify.length, { id: 'I', status: ++verifies === 1 ? '相同' : '反馈或状态不同' })
    }
    return run(args, cwd, ms, signal, base)
  }
  const result = await f.start()
  assert.equal(result.gate.passed, true)
  assert.equal(result.merged, true)
  assert.equal(verifies, 2)
})

test('no-change, work conflict and rolled-back merges publish only frozen player issues', async t => {
  for (const when of ['no-change', 'gate', 'commit']) {
    const f = fixture(t, { reviewMaxPlayers: 1 })
    const control = join(f.teamDir, 'review-control/r1/state.json')
    f.frontier.push('Fabc · 北边的小路')
    f.host.onSend = (spec, text) => {
      if (spec.role === 'player') {
        record(spec)
        writeFile(join(spec.dir, 'good.jsonl'), JSON.stringify({ id: 'G1', kind: 'good', title: '桥头的钟声很清楚。' }))
      }
      else if (text.startsWith('试玩结束了')) {
        writeFile(join(spec.roundDir, 'players/p01/issues.jsonl'), '')
        writeFile(join(spec.roundDir, 'players/p01/good.jsonl'), '')
        writeFile(join(spec.roundDir, 'sol/feedback.md'), '## 试玩看到的问题\n已经改掉，现在会显示文字。')
        writeJSON(join(spec.roundDir, 'sol/branch-issues.json'), { b1: '现在会显示文字。' })
        if (when !== 'no-change') writeFile(join(spec.dir, 'logic.mjs'), 'revised')
        if (when === 'gate') writeFile(join(f.workDir, 'external'), 'owner')
      }
    }
    const result = await f.start({ ...f.request, progress: row => {
      if (when === 'commit' && row.phase === 'gate' && readJSON<{ completion?: object }>(control)?.completion) {
        writeFile(join(f.workDir, 'external'), 'owner')
      }
    } })
    assert.equal(result.merged, false)
    assert.equal(result.gate.passed, when === 'no-change')
    assert.deepEqual(result.branchIssues, {})
    assert.match(f.document(result.feedbackPath), /桥头[\s\S]*给了钥匙后又索要/)
    const document = f.document(result.feedbackPath)
    assert.match(document, /写得好的地方[\s\S]*桥头的钟声很清楚/)
    assert.match(document, /可能卡死[\s\S]*结局 · 未找到/)
    assert.match(document, /没走到的地方[\s\S]*北边的小路/)
    assert.doesNotMatch(document, /已经改掉|现在会显示/)
  }
})

test('an old done marker does not complete the fixer and a missing marker is requested once', async t => {
  const f = fixture(t)
  f.host.acknowledge = false
  f.host.onSend = (spec, text) => {
    if (spec.role === 'player') record(spec)
    if (text.startsWith('试玩结束了')) {
      writeJSON(join(spec.roundDir, 'sol/done.json'), { round: 1, after: 'old-task' })
      writeFile(join(spec.dir, 'new.mjs'), 'never merge')
    }
  }
  const result = await f.start()
  assert.equal(result.merged, false)
  assert.deepEqual(result.gate.reasons, ['修复者会话失败'])
  assert.equal(f.host.messages.filter(row => row.text.startsWith('还没写 sol/done.json')).length, 1)
  assert.match(f.document(result.feedbackPath), /给了钥匙后又索要/)
})

test('a missing baseline is reported and the same check may not contaminate another copy', async t => {
  const f = fixture(t)
  writeFile(join(f.workDir, 'checks/other.mjs'), 'pass')
  const run = f.runner.check
  f.runner.check = async (args, cwd, timeout, signal, base) => {
    if (base) {
      writeFile(join(cwd, 'wrote-in-base'), 'should be isolated')
      if (!existsSync(join(cwd, 'changed-in-fix'))) return output('invalid JSON')
    } else assert.equal(existsSync(join(cwd, 'wrote-in-base')), false)
    return run(args, cwd, timeout, signal, base)
  }
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) writeFile(join(spec.dir, 'changed-in-fix'), 'fix')
  }
  assert.ok((await f.start()).gate.reasons.includes('没能取得基准'))
})

test('original author checks compare both worlds, and only a documented passing replacement waives a regression', async t => {
  for (const mode of ['strengthen', 'documented', 'missing-reason', 'bad-replacement', 'unchanged', 'already-failed', 'deleted']) {
    const f = fixture(t, { reviewGateRetries: 0 })
    writeFile(join(f.workDir, 'checks/local.mjs'), 'original')
    const check = f.runner.check
    f.runner.check = async (args, cwd, timeout, signal, base) => {
      if (base) return check(args, cwd, timeout, signal, base)
      const script = readText(args[0]!)
      if (script === 'original' && (mode === 'already-failed' || (existsSync(join(cwd, 'changed')) && mode !== 'strengthen'))) {
        return { ...output('old expectation', 1), timedOut: mode === 'unchanged' }
      }
      return script === 'revised' && mode === 'bad-replacement' ? output('bad assertion', 1) : { ...output(), truncated: true }
    }
    f.host.onSend = (spec, text) => {
      if (!text.startsWith('试玩结束了')) return
      writeFile(join(spec.dir, 'changed'), 'logic')
      if (mode === 'deleted') unlinkSync(join(spec.dir, 'checks/local.mjs'))
      else if (!['unchanged', 'already-failed'].includes(mode)) writeFile(join(spec.dir, 'checks/local.mjs'), 'revised')
      if (['documented', 'bad-replacement'].includes(mode)) {
        writeJSON(join(spec.roundDir, 'sol/check-edits.json'), [{ file: 'checks/local.mjs', why: '原检查依赖旧效果' }])
      }
    }
    const result = await f.start()
    assert.equal(result.gate.passed, ['strengthen', 'documented', 'already-failed'].includes(mode), mode)
    if (mode === 'documented') assert.match(f.document(result.feedbackPath), /checks\/local\.mjs · 原检查依赖旧效果/)
    if (mode === 'unchanged') assert.match(readText(join(f.reports, 'gate.json')), /运行超时/)
    if (mode === 'deleted') assert.deepEqual(result.gate.reasons, ['作者检查被删除'])
  }
})

test('new author checks only have to pass on the revised world', async t => {
  const f = fixture(t, { reviewGateRetries: 0 })
  f.host.onSend = (spec, text) => {
    if (!text.startsWith('试玩结束了')) return
    writeFile(join(spec.dir, 'checks/extra.mjs'), 'pass')
    writeFile(join(spec.dir, 'checks/broken.mjs'), 'regress')
  }
  const result = await f.start()
  assert.deepEqual(result.gate.files, ['checks/broken.mjs'])
  assert.deepEqual(result.gate.reasons, ['新增作者检查未通过'])
})

test('recognized added and changed player text is reported even when it comes from runtime code', async t => {
  for (const kind of ['added', 'changed']) {
    const f = fixture(t)
    const run = f.runner.run!
    f.runner.run = async (args, cwd, timeout, signal, base) => {
      const result = await run(args, cwd, timeout, signal, base)
      if (basename(args[0]!) === 'guard.mjs') {
        writeJSON(join(cwd, 'guard.json'), {
          text: { changed: [], added: [], [kind]: [{ file: 'engine/game.mjs', runtime: true }] }, generation: { differences: [] },
        })
      }
      return result
    }
    assert.deepEqual((await f.start()).gate.reasons, ['玩家可见文字有改动'])
  }
})

test('feedback preserves a pre-existing report at its default name', async t => {
  const f = fixture(t)
  const now = new Date()
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-')
  const previous = `records/review-${date}-r1.md`
  writeFile(join(f.workDir, previous), '手工报告')
  const result = await f.start()
  assert.match(result.feedbackPath!, /-r1-2\.md$/)
  assert.equal(f.document(previous), '手工报告')
})

test('a damaged frozen copy blocks the gate before checks run', async t => {
  const f = fixture(t)
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) writeFile(join(spec.roundDir, 'play/logic.mjs'), 'changed')
  }
  const result = await f.start()
  assert.deepEqual(result.gate.reasons, ['冻结的快照被改动'])
  assert.ok(!f.invoked.some(name => name.endsWith('base.mjs')))
})

function mergeFixture(t: TestContext) {
  const f = fixture(t)
  const fix = join(f.dir, 'fix')
  const play = join(f.dir, 'play')
  const file = join(f.dir, 'merge.json')
  for (const dir of [f.workDir, play, fix]) {
    writeFile(join(dir, 'a'), 'old a')
    writeFile(join(dir, 'b'), 'old b')
  }
  const before = inventory(f.workDir)
  copyFiles(f.workDir, play, before)
  copyFiles(f.workDir, fix, before)
  writeFile(join(fix, 'a'), 'new a')
  writeFile(join(fix, 'b'), 'new b')
  const after = inventory(fix)
  return { f, before, after, ctx: { world: f.workDir, team: f.teamDir, fix, play, file, signal: f.signal.signal } }
}

test('a partial merge rolls back from the on-disk journal after restart, including when already aborted', async t => {
  for (const abort of [false, true]) {
    const { f, before, after, ctx } = mergeFixture(t)
    await assert.rejects(executeMerge({ ...ctx, afterOperation(index) { if (index === 0) throw new Error('simulated crash') } },
      planMerge(before, after), before), /simulated crash/)
    assert.equal(readText(join(f.workDir, 'a')), 'new a')
    assert.equal(readText(join(f.workDir, 'b')), 'old b')
    if (abort) f.signal.abort()
    const journal = readJSON<MergeJournal>(ctx.file)!
    assert.deepEqual(recoverMerge(ctx, journal, undefined, before), [])
    assert.equal(journal.phase, 'rolled-back')
    assert.deepEqual(inventory(f.workDir), before)
  }
})

test('a late external edit is not overwritten, and only already applied paths are restored', async t => {
  const { f, before, after, ctx } = mergeFixture(t)
  await assert.rejects(executeMerge({ ...ctx, afterOperation(index) {
    if (index === 0) writeFile(join(f.workDir, 'b'), 'owner edit')
  } }, planMerge(before, after), before), /审查期间工作目录有变化/)
  const journal = readJSON<MergeJournal>(ctx.file)!
  assert.deepEqual(recoverMerge(ctx, journal, undefined, before), [])
  assert.equal(readText(join(f.workDir, 'a')), 'old a')
  assert.equal(readText(join(f.workDir, 'b')), 'owner edit')
})

test('rollback refuses an externally replaced applied file and records its state', async t => {
  const { f, before, after, ctx } = mergeFixture(t)
  await assert.rejects(executeMerge({ ...ctx, afterOperation() {
    writeFile(join(f.workDir, 'a'), 'owner edit')
    throw new Error('crash')
  } }, planMerge(before, after), before), /crash/)
  const journal = readJSON<MergeJournal>(ctx.file)!
  assert.match(recoverMerge(ctx, journal, undefined, before)[0]!, /a · done · .*保留现状/)
  assert.equal(journal.phase, 'error')
  assert.equal(readText(join(f.workDir, 'a')), 'owner edit')
})

test('rollback restores replaced and deleted bytes after play is damaged, including on restart', async t => {
  for (const restart of [false, true]) {
    const { f, before, ctx } = mergeFixture(t)
    unlinkSync(join(ctx.fix, 'b'))
    const after = inventory(ctx.fix)
    const journal = planMerge(before, after)
    await assert.rejects(executeMerge({ ...ctx, afterOperation(index) {
      if (index !== journal.operations.length - 1) return
      writeFile(join(ctx.play, 'a'), 'damaged')
      unlinkSync(join(ctx.play, 'b'))
      if (restart) throw new Error('power off')
    } }, journal, before), restart ? /power off/ : /冻结的快照被改动/)
    const durable = restart ? readJSON<MergeJournal>(ctx.file)! : journal
    assert.deepEqual(recoverMerge(ctx, durable, undefined, before), [])
    assert.equal(durable.phase, 'rolled-back')
    assert.deepEqual(inventory(f.workDir), before)
  }
})

test('ordinary commit and restart catch a world edit made during the final play scan', async t => {
  for (const restart of [false, true]) {
    const { f, before, after, ctx } = mergeFixture(t)
    let finalScan = false
    const finalCtx = { ...ctx, get play() {
      if (finalScan) writeFile(join(f.workDir, 'logic.mjs'), 'owner edit')
      return ctx.play
    }, afterOperation(index: number) {
      if (index === 1) {
        finalScan = true
        if (restart) throw new Error('power off')
      }
    } }
    await assert.rejects(executeMerge(finalCtx, planMerge(before, after), before), restart ? /power off/ : /工作目录有变化/)
    const saved = readJSON<MergeJournal>(ctx.file)!
    assert.deepEqual(recoverMerge(finalCtx, saved, undefined, restart ? before : undefined), [])
    assert.equal(saved.phase, 'rolled-back')
    if (restart) assert.equal(saved.reason, '审查期间工作目录有变化')
    assert.equal(readText(join(f.workDir, 'a')), 'old a')
    assert.equal(readText(join(f.workDir, 'logic.mjs')), 'owner edit')
  }
})

test('a confirmed fixer failure survives the repair deadline while stopping its session', async t => {
  const f = fixture(t, { reviewFixMinutes: 0.012 })
  const stop = f.host.stop.bind(f.host)
  f.host.stop = async id => {
    if (id.startsWith('sol:') && !f.host.detached.has(id)) await new Promise(resolve => setTimeout(resolve, 810))
    await stop(id)
  }
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) {
      writeFile(join(spec.dir, 'logic.mjs'), 'failed turn')
      return { status: 'failed', error: 'confirmed failure' }
    }
  }
  const result = await f.start()
  assert.deepEqual(result.gate.reasons, ['修复者会话失败'])
  assert.equal(readJSON<{ fixer: { phase: string } }>(join(f.dir, 'state.json'))?.fixer.phase, 'failed')
  assert.equal(f.invoked.includes('guard.mjs'), false)
  assert.equal(readText(join(f.workDir, 'logic.mjs')), 'export const ok = true')
})

test('replay drift in an unplanned dependency invalidates its claims and publishes only the pinned bytes', async t => {
  const f = fixture(t, { reviewGateRetries: 1 })
  writeFile(join(f.workDir, 'dependency'), 'original')
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) {
      writeFile(join(spec.dir, 'logic.mjs'), 'checked')
      writeJSON(join(spec.roundDir, 'sol/fixed.json'), [{ id: 'I', summary: 'invalid replay claim' }])
    }
  }
  const run = f.runner.run!
  f.verify.push({ id: 'I', status: '反馈或状态不同' })
  f.runner.run = async (args, cwd, ms, signal, base) => {
    if (basename(args[0]!) === 'verify.mjs') {
      const world = args[args.indexOf('--world') + 1]!
      assert.equal(readText(join(world, 'logic.mjs')), 'checked')
      assert.equal(readText(join(world, 'dependency')), 'original')
      writeFile(join(world, 'dependency'), 'different replay')
    }
    return run(args, cwd, ms, signal, base)
  }
  const result = await f.start()
  assert.equal(result.merged, true)
  assert.deepEqual(result.gate.files, ['dependency'])
  assert.equal(f.host.messages.filter(row => row.text.includes('关口期间修订副本有变化 · dependency')).length, 1)
  assert.doesNotMatch(f.document(result.feedbackPath), /invalid replay claim/)
  assert.equal(readText(join(f.workDir, 'dependency')), 'original')
  assert.equal(readText(join(f.workDir, 'logic.mjs')), 'checked')
})

test('a change outside the planned writes in the private publication source blocks commit', async t => {
  const { f, before, after, ctx } = mergeFixture(t)
  await assert.rejects(executeMerge({ ...ctx, afterOperation(index) {
    if (index === 1) writeFile(join(ctx.fix, 'logic.mjs'), 'changed dependency')
  } }, planMerge(before, after), before), /修订副本有变化 · logic.mjs/)
  const saved = readJSON<MergeJournal>(ctx.file)!
  assert.deepEqual(recoverMerge(ctx, saved, undefined, before), [])
  assert.equal(saved.phase, 'rolled-back')
  assert.deepEqual(inventory(f.workDir), before)
})

test('restart after dsh accepted a gate request reconciles the saved pending message once', async t => {
  const f = fixture(t, { reviewGateRetries: 1 })
  f.failGuard()
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) writeFile(join(spec.dir, 'logic.mjs'), 'first fix')
    if (text.startsWith('关口没过')) f.signal.abort()
  }
  await f.start()
  const state = readJSON<{ gateRetries: number; fixer: { message: string } }>(join(f.dir, 'state.json'))!
  assert.match(state.fixer.message, /^关口没过/)
  assert.equal(state.gateRetries, 1)
  f.host.onSend = undefined
  const result = await f.start({ ...f.request, signal: t.signal })
  assert.equal(result.merged, true)
  assert.equal(f.host.messages.filter(row => row.text === state.fixer.message).length, 1)
  assert.equal(f.invoked.filter(name => name === 'guard.mjs').length, 2)
})

test('a stopped merge is rolled back, waits on an aborted signal, then rechecks the round and publishes feedback', async t => {
  const f = fixture(t)
  const control = join(f.teamDir, 'review-control/r1')
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) {
      writeFile(join(spec.dir, 'a'), 'first')
      writeFile(join(spec.dir, 'b'), 'second')
    }
  }
  let armed = false
  const paused = await f.start({ ...f.request, progress: () => {
    if (!armed && readJSON<{ completion?: object }>(join(control, 'state.json'))?.completion) {
      armed = true
      setImmediate(() => f.signal.abort())
    }
  } })
  assert.deepEqual(paused.gate.reasons, ['中止'])
  const journal = readJSON<MergeJournal>(join(control, 'merge.json'))!
  assert.equal(journal.phase, 'rolled-back')
  assert.equal(journal.reason, '中止')
  assert.equal(existsSync(join(f.workDir, 'a')), false)
  assert.deepEqual((await f.start()).gate.reasons, ['中止'])
  assert.equal(f.invoked.filter(name => name === 'guard.mjs').length, 1)
  const resumed = await f.start({ ...f.request, signal: t.signal })
  assert.equal(f.invoked.filter(name => name === 'guard.mjs').length, 2)
  assert.equal(resumed.merged, true)
  assert.ok(resumed.feedbackPath && f.document(resumed.feedbackPath).includes('北门的回应重复'))
  assert.deepEqual(await f.start({ ...f.request, signal: t.signal }), resumed)
})

test('an excluded node_modules junction never enters the live fixer inventory', async t => {
  const f = fixture(t)
  const outside = join(f.teamDir, 'dependency-store')
  writeFile(join(outside, 'package.json'), '{}')
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) {
      mkdirSync(join(spec.dir, 'node_modules'))
      symlinkSync(outside, join(spec.dir, 'node_modules', 'pkg'), 'junction')
      writeFile(join(spec.dir, 'logic.mjs'), 'checked')
    }
  }
  const result = await f.start()
  assert.equal(result.gate.passed, true)
  assert.equal(result.merged, true)
  assert.equal(existsSync(join(f.workDir, 'node_modules')), false)
  assert.equal(readText(join(outside, 'package.json')), '{}')
})

test('the frozen enforced base imports its original sibling module and reads its original resource', async t => {
  const f = fixture(t)
  const directory = join(f.teamDir, 'checks')
  const rows = checks.filter(name => name !== 'consequences').map(name => ({ name, title: name, ok: true, total: 0, problems: [] }))
  writeJSON(join(directory, 'fixtures/expected.json'), rows)
  writeFile(join(directory, 'helper.mjs'), 'export const rules = { count: 2, counted: 1 }')
  writeFile(join(directory, 'base.mjs'), [
    "import { rules } from './helper.mjs'",
    "import { readFileSync } from 'node:fs'",
    "const checks = JSON.parse(readFileSync(new URL('./fixtures/expected.json', import.meta.url)))",
    'console.log(JSON.stringify({ rules, checks }))',
  ].join('\n'))
  f.host.onSend = (_spec, text) => {
    if (text.startsWith('试玩结束了')) {
      writeFile(join(directory, 'helper.mjs'), 'throw new Error("later module")')
      unlinkSync(join(directory, 'fixtures/expected.json'))
    }
  }
  let called = 0
  f.runner.check = async (args, cwd) => {
    called++
    return output(execFileSync(process.execPath, args, { cwd, encoding: 'utf8' }))
  }
  assert.equal((await f.start()).gate.passed, true)
  assert.equal(called, 4)
  for (const side of ['play', 'fix']) {
    const rows = readJSON<Array<{ baseItem: string; ok: boolean }>>(join(f.reports, `checks-${side}.json`))!
    assert.equal(rows.find(row => row.baseItem === 'consequences')?.ok, false)
  }
})

test('the original author check uses its entire checks tree, including kit and fixture files', async t => {
  const f = fixture(t, { reviewGateRetries: 0 })
  writeFile(join(f.workDir, 'game-value'), 'before')
  writeFile(join(f.workDir, 'checks/kit/helper.mjs'), 'export const expected = "before"')
  writeFile(join(f.workDir, 'checks/support/expected'), 'before')
  writeFile(join(f.workDir, 'checks/route.mjs'), [
    "import { readFileSync, existsSync } from 'node:fs'",
    "import { expected } from './kit/helper.mjs'",
    "const local = readFileSync(new URL('./support/expected', import.meta.url), 'utf8')",
    "const value = readFileSync('game-value', 'utf8')",
    "if (existsSync('checks/support/fix-only') || expected === value || local === value) process.exit(0)",
    "console.log('original expectation: ' + expected + '/' + local); process.exitCode = 1",
  ].join('\n'))
  f.host.onSend = (spec, text) => {
    if (!text.startsWith('试玩结束了')) return
    writeFile(join(spec.dir, 'game-value'), 'after')
    writeFile(join(spec.dir, 'checks/support/expected'), 'after')
    writeFile(join(spec.dir, 'checks/support/fix-only'), 'skip')
    writeFile(join(spec.dir, 'checks/kit/helper.mjs'), 'export const expected = "after"')
  }
  const check = f.runner.check
  f.runner.check = async (args, cwd, ms, signal, base) => {
    if (base) return check(args, cwd, ms, signal, base)
    try { return output(execFileSync(process.execPath, args, { cwd, encoding: 'utf8' })) }
    catch (err) { return output(String((err as { stdout: string }).stdout), 1) }
  }
  const result = await f.start()
  assert.deepEqual(result.gate.reasons, ['checks/route.mjs 从通过变为不通过'])
  assert.match(f.document(result.feedbackPath), /original expectation: before\/before/)
})

test('protected additions, replacements and deletions are listed and excluded from checks and publication', async t => {
  const f = fixture(t, { reviewGateRetries: 1 })
  const originals = ['DIRECTION.md', 'setting/old', 'records/old', 'data/light/old']
  for (const file of originals) writeFile(join(f.workDir, file), 'author')
  f.host.onSend = (spec, text) => {
    if (!text.startsWith('试玩结束了')) return
    writeFile(join(spec.dir, 'logic.mjs'), 'allowed')
    writeFile(join(spec.dir, 'DIRECTION.md'), 'replaced')
    unlinkSync(join(spec.dir, 'setting/old'))
    writeFile(join(spec.dir, 'records/new'), 'new')
    writeFile(join(spec.dir, 'data/light/old'), 'replaced')
  }
  const run = f.runner.run!
  f.runner.run = async (args, cwd, ms, signal, base) => {
    if (basename(args[0]!) === 'verify.mjs') {
      const root = args[args.indexOf('--world') + 1]!
      assert.equal(readText(join(root, 'DIRECTION.md')), 'author')
      assert.equal(readText(join(root, 'setting/old')), 'author')
      assert.equal(existsSync(join(root, 'records/new')), false)
      assert.equal(existsSync(join(root, 'data/light/old')), false)
      if (f.host.messages.some(row => row.text.startsWith('关口没过'))) writeFile(join(f.dir, 'fix/setting/late'), 'late edit')
    }
    return run(args, cwd, ms, signal, base)
  }
  const result = await f.start()
  assert.equal(result.merged, true)
  const omitted = ['DIRECTION.md', 'data/light/old', 'records/new', 'setting/old', 'setting/late']
  assert.deepEqual(result.gate.files, omitted)
  const section = f.document(result.feedbackPath).split('## 未合并的越界文件')[1]!
  for (const file of omitted) assert.ok(section.includes('- ' + file))
  for (const file of originals) assert.equal(readText(join(f.workDir, file)), 'author')
  assert.equal(existsSync(join(f.workDir, 'records/new')), false)
  assert.equal(existsSync(join(f.workDir, 'setting/late')), false)
  assert.equal(readText(join(f.workDir, 'logic.mjs')), 'allowed')
  assert.ok(f.host.messages[0]!.text.includes('`DIRECTION.md`、`setting/`、`records/`、`data/light/` 不改。'))
})

test('recovery rechecks a pending legacy candidate before publishing its eligible subset', async t => {
  const f = fixture(t, { reviewGateRetries: 0 })
  const control = join(f.teamDir, 'review-control/r1')
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) {
      writeFile(join(spec.dir, 'logic.mjs'), 'allowed')
      writeFile(join(spec.dir, 'setting/new'), 'protected')
    }
  }
  const paused = await f.start({ ...f.request, progress: () => {
    if (readJSON<{ completion?: object }>(join(control, 'state.json'))?.completion) f.signal.abort()
  } })
  assert.deepEqual(paused.gate.reasons, ['中止'])
  const stateFile = join(control, 'state.json')
  const state = readJSON<{ completion: { version: number; target: Record<string, string> } }>(stateFile)!
  state.completion.version = 2
  writeFile(join(control, 'checked-fix/setting/new'), 'protected')
  state.completion.target = inventory(join(control, 'checked-fix'))
  writeJSON(stateFile, state)
  const result = await f.start({ ...f.request, signal: t.signal })
  assert.equal(result.merged, true)
  assert.equal(f.invoked.filter(name => name === 'guard.mjs').length, 2)
  assert.equal(readText(join(f.workDir, 'logic.mjs')), 'allowed')
  assert.equal(existsSync(join(f.workDir, 'setting/new')), false)
  assert.match(f.document(result.feedbackPath), /未合并的越界文件[\s\S]*setting\/new/)
})

test('a locked rollback publishes frozen feedback, keeps its completion, and resumes it after restart', async t => {
  const f = fixture(t, { reviewMaxPlayers: 1 })
  const control = join(f.teamDir, 'review-control/r1')
  const first = join(f.workDir, 'logic.mjs')
  const second = join(f.workDir, 'z.txt')
  writeFile(second, 'old')
  f.host.onSend = (spec, text) => {
    if (spec.role === 'player') record(spec)
    if (text.startsWith('试玩结束了')) {
      writeFile(join(spec.dir, 'logic.mjs'), 'candidate')
      writeFile(join(spec.dir, 'z.txt'), 'next')
    }
  }
  const rename = fs.renameSync
  let locked = true
  const hook = t.mock.method(fs, 'renameSync', (from: string, to: string) => {
    if (to === second) throw new Error('second write failed')
    if (locked && to === first && readText(from) === 'export const ok = true') {
      throw Object.assign(new Error('locked'), { code: 'EPERM' })
    }
    return rename(from, to)
  })
  syncBuiltinESMExports()
  t.after(() => { hook.mock.restore(); syncBuiltinESMExports() })
  const interrupted = await f.start()
  assert.equal(interrupted.rollbackPending, true)
  assert.equal(interrupted.merged, false)
  assert.match(interrupted.mergeError!.join('\n'), /locked/)
  assert.match(f.document(interrupted.feedbackPath), /给了钥匙后又索要/)
  assert.doesNotMatch(f.document(interrupted.feedbackPath), /修改了引擎/)
  assert.equal(readText(first), 'candidate')
  const statePath = join(control, 'state.json')
  assert.ok(readJSON<{ completion?: object }>(statePath)?.completion)
  assert.equal(readJSON<MergeJournal>(join(control, 'merge.json'))?.phase, 'rolling-back')
  locked = false
  const resumed = await f.start()
  assert.equal(resumed.merged, false)
  assert.equal(resumed.mergeError, undefined)
  assert.equal(resumed.feedbackPath, interrupted.feedbackPath)
  assert.equal(fs.readdirSync(join(f.workDir, 'records')).length, 1)
  assert.equal(readText(first), 'export const ok = true')
  assert.equal(readText(second), 'old')
  assert.equal(readJSON<MergeJournal>(join(control, 'merge.json'))?.phase, 'rolled-back')
  assert.equal(readJSON<{ completion?: object }>(statePath)?.completion, undefined)
})

test('recovery removes only the journaled UUID temp after process exit before replace, create or restore', async t => {
  for (const stage of ['replace', 'create', 'restore']) {
    const { f, before, ctx } = mergeFixture(t)
    const name = stage === 'create' ? '0-new' : 'a'
    if (stage === 'create') writeFile(join(ctx.fix, name), 'new')
    const mergeModule = new URL('../src/review/merge.ts', import.meta.url).href
    const filesModule = new URL('../src/review/files.ts', import.meta.url).href
    const child = [
      "import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'",
      'const [stage, path, serialized] = process.argv.slice(1)',
      'const ctx = { ...JSON.parse(serialized), signal: new AbortController().signal }',
      "const call = stage === 'create' ? 'linkSync' : 'renameSync'",
      'const publish = fs[call]',
      "fs[call] = (from, to) => { if (to === path && (stage !== 'restore' || fs.readFileSync(from, 'utf8') === 'old a')) process.exit(71); return publish(from, to) }",
      'syncBuiltinESMExports()',
      `const { executeMerge, planMerge, recoverMerge } = await import(${JSON.stringify(mergeModule)})`,
      `const { inventory } = await import(${JSON.stringify(filesModule)})`,
      'const before = inventory(ctx.play, true), journal = planMerge(before, inventory(ctx.fix, true))',
      "try { await executeMerge({ ...ctx, afterOperation() { if (stage === 'restore') throw Error('interrupt') } }, journal, before) }",
      'catch (error) { if (stage !== "restore") throw error; recoverMerge(ctx, journal) }',
    ].join('\n')
    assert.throws(() => execFileSync(process.execPath, ['--input-type=module', '-e', child, stage, join(f.workDir, name),
      JSON.stringify(ctx)]), (err: unknown) => (err as { status: number }).status === 71)
    const durable = readJSON<MergeJournal>(ctx.file)!
    const op = durable.operations.find(op => op.file === name)!
    const temp = join(f.workDir, `${name}.${op.tempId}.tmp`)
    assert.ok(op.tempId && existsSync(temp), stage)
    const unrelated = join(f.workDir, name + '.c6fba185-5311-43dc-a303-fcfa282e5852.tmp')
    writeFile(unrelated, readFileSync(temp))
    assert.deepEqual(recoverMerge(ctx, durable, undefined, before), [])
    assert.equal(existsSync(temp), false)
    assert.equal(existsSync(unrelated), true)
    assert.equal(durable.phase, 'rolled-back')
    assert.equal(readText(join(f.workDir, name)), stage === 'create' ? '' : 'old a')
  }
})

test('failure after the last working poll is observed at the deadline and again before the gate stops the fixer', async t => {
  for (const when of ['deadline', 'before-stop', 'stopping']) {
    const atDeadline = when === 'deadline'
    const f = fixture(t, { reviewFixMinutes: 0.025, reviewMaxPlayers: 1 })
    let working = false
    f.host.onSend = (spec, text) => {
      if (!text.startsWith('试玩结束了')) return
      writeFile(join(spec.dir, 'bad'), 'failed turn')
      if (atDeadline) {
        f.runner.pollMs = 5000
        working = true
        return { status: 'working' }
      }
    }
    const poll = f.host.turn.bind(f.host)
    f.host.turn = id => {
      const observed = poll(id)
      if (working && id.startsWith('sol:')) {
        working = false
        assert.equal(observed.status, 'working')
        f.host.sessions.get(id)!.status = { status: 'failed', error: 'late failure' }
      }
      return observed
    }
    const stop = f.host.stop.bind(f.host)
    f.host.stop = async id => {
      await stop(id)
      if (when === 'stopping' && id.startsWith('sol:')) return { status: 'failed', error: 'late failure' }
    }
    const result = await f.start({ ...f.request, progress: row => {
      if (when === 'before-stop' && row.phase === 'gate') f.host.sessions.get('sol:1')!.status = { status: 'failed', error: 'late failure' }
    } })
    assert.deepEqual(result.gate.reasons, ['修复者会话失败'])
    assert.equal(readJSON<{ fixer: { error: string } }>(join(f.dir, 'state.json'))?.fixer.error, 'late failure')
    assert.equal(existsSync(join(f.workDir, 'bad')), false)
    assert.equal(f.invoked.includes('guard.mjs'), false)
  }
})

test('an interrupted done-reminder turn wakes the restored fixer once with its remaining time', async t => {
  const f = fixture(t)
  f.host.acknowledge = false
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) writeFile(join(spec.dir, 'done-work'), 'ready')
    if (text.startsWith('还没写 sol/done.json')) return { status: 'working' }
  }
  const interrupted = await f.start({ ...f.request, progress: row => {
    if (row.fixer === 'working' && f.host.messages.at(-1)?.text.startsWith('还没写 sol/done.json')) f.signal.abort()
  } })
  assert.equal(interrupted.feedbackPath, undefined)
  f.host.sessions.get('sol:1')!.status = { status: 'idle', interrupted: true }
  f.host.acknowledge = true
  const resumed = await f.start({ ...f.request, signal: t.signal })
  assert.equal(resumed.merged, true)
  assert.equal(readText(join(f.workDir, 'done-work')), 'ready')
  assert.equal(f.host.messages.filter(row => row.text.startsWith('还没写 sol/done.json')).length, 1)
  assert.equal(f.host.messages.filter(row => row.text.startsWith('从刚才停止的地方接着做')).length, 1)
  assert.deepEqual(f.host.created.filter(name => name === 'sol'), ['sol'])
})

test('a restored gate reconfirms player and fixer stops and removes only cleared warning IDs from both records', async t => {
  for (const blocked of [true, false]) {
    const f = fixture(t, { reviewMaxPlayers: 1 })
    const stop = f.host.stop.bind(f.host)
    let restarted = false
    f.host.stop = async id => {
      if (!restarted || (blocked && id.startsWith('p01:'))) throw new Error('still active')
      return stop(id)
    }
    f.host.onSend = (spec, text) => {
      if (text.startsWith('试玩结束了')) writeFile(join(spec.dir, 'logic.mjs'), 'ready')
    }
    await f.start({ ...f.request, progress: row => { if (row.phase === 'gate') f.signal.abort() } })
    assert.deepEqual(readJSON<string[]>(join(f.reports, 'stop-warnings.json'))?.sort(), ['p01:2', 'sol:1'])
    restarted = true
    const result = await f.start({ ...f.request, signal: t.signal })
    const expected = blocked ? ['p01:2'] : []
    assert.deepEqual(readJSON<string[]>(join(f.reports, 'stop-warnings.json')), expected)
    assert.deepEqual(readJSON<{ stopWarnings: string[] }>(join(f.teamDir, 'review-control/r1/state.json'))?.stopWarnings, expected)
    assert.deepEqual(result.gate.reasons, blocked ? ['有会话未确认停止'] : [])
    assert.equal(result.merged, !blocked)
  }
})

test('the team runs the checked base directory with its new sibling, resource and deletion', async t => {
  const f = fixture(t, { reviewMaxPlayers: 1 })
  const old = join(f.teamDir, 'checks/stale/path.txt')
  mkdirSync(join(f.teamDir, 'checks/empty'), { recursive: true })
  writeFile(old, 'former installation only')
  const rows = checks.map(name => ({ name, title: name, total: 0, problems: [], ok: true }))
  const checker = [
    "import { existsSync, readFileSync } from 'node:fs'",
    "import { count } from './value.mjs'",
    "if (['./stale', './empty'].some(path => existsSync(new URL(path, import.meta.url)))) throw Error('stale resource')",
    "const checks = JSON.parse(readFileSync(new URL('./values/expected.json', import.meta.url)))",
    'console.log(JSON.stringify({ rules: { count, counted: count }, checks }))',
  ].join('\n')
  f.host.onSend = (spec, text) => {
    if (!text.startsWith('试玩结束了')) return
    writeFile(join(spec.dir, 'checks/base.mjs'), checker)
    writeFile(join(spec.dir, 'checks/value.mjs'), 'export const count = 37')
    writeJSON(join(spec.dir, 'checks/values/expected.json'), rows)
  }
  const runs: string[] = []
  const run = f.runner.check
  f.runner.check = async (args, cwd, ms, signal, base) => {
    if (base && readText(args[0]!) === checker) {
      runs.push(args[0]!)
      return output(execFileSync(process.execPath, args, { cwd, encoding: 'utf8' }))
    }
    return run(args, cwd, ms, signal, base)
  }
  assert.equal((await f.start()).gate.passed, true)
  assert.deepEqual(inventory(join(f.teamDir, 'checks'), 'tree'), inventory(join(f.workDir, 'checks'), 'tree'))
  const installed = new TeamChecks({ ...DEFAULT_TEAM_OPTIONS, dir: f.teamDir, workDir: f.workDir }, f.runner.check)
  await installed.run(() => true, () => true)
  assert.equal(installed.summary?.counted, 37)
  assert.equal(runs.length, 2)
  assert.equal(runs[1], join(f.teamDir, 'checks/base.mjs'))
  assert.equal(existsSync(old), false)
})

test('an unchanged author entry runs against a revised helper and its failure reaches the gate', async t => {
  const f = fixture(t, { reviewGateRetries: 0 })
  const entry = 'checks/route.mjs'
  writeFile(join(f.workDir, entry), "import './support/expect.mjs'")
  writeFile(join(f.workDir, 'checks/support/expect.mjs'), '// original expectations')
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) writeFile(join(spec.dir, 'checks/support/expect.mjs'), "throw Error('bad revised helper')")
  }
  const check = f.runner.check
  f.runner.check = async (args, cwd, ms, signal, base) => {
    if (base) return check(args, cwd, ms, signal, base)
    try { return output(execFileSync(process.execPath, args, { cwd, stdio: 'pipe', encoding: 'utf8' })) }
    catch (error) { return output((error as { stderr: string }).stderr, 1) }
  }
  const result = await f.start()
  assert.deepEqual(result.gate.reasons, ['修订版作者检查未通过'])
  assert.deepEqual(result.gate.files, [entry])
  assert.match(f.document(result.feedbackPath), /bad revised helper/)
  assert.equal(readJSON<{ ok: boolean }[]>(join(f.reports, 'checks-original-on-fix.json'))?.[0]?.ok, true)
  assert.equal(readJSON<{ ok: boolean }[]>(join(f.reports, 'checks-revised.json'))?.[0]?.ok, false)
})

test('owner cancellation publishes frozen notes after play, including cancellation during merge', async t => {
  for (const when of ['playing', 'fixing', 'merge', 'restart']) {
    const f = fixture(t, { reviewMaxPlayers: 1 })
    const control = join(f.teamDir, 'review-control/r1')
    let scheduled = false
    f.host.onSend = (spec, text) => {
      if (spec.role === 'player') record(spec)
      if (!text.startsWith('试玩结束了')) return
      writeFile(join(spec.dir, 'logic.mjs'), 'never publish')
      writeFile(join(spec.dir, 'z'), 'also pending')
      writeFile(join(f.dir, 'players/p01/issues.jsonl'), '')
      if (when === 'fixing') f.signal.abort(REVIEW_CANCELLED)
      if (when === 'restart') f.signal.abort()
    }
    let result = await f.start({ ...f.request, progress: row => {
      if (when === 'playing' && row.phase === 'playing') f.signal.abort(REVIEW_CANCELLED)
      if (when === 'merge' && !scheduled && readJSON<{ completion?: object }>(join(control, 'state.json'))?.completion) {
        scheduled = true
        setImmediate(() => f.signal.abort(REVIEW_CANCELLED))
      }
    } })
    if (when === 'restart') {
      assert.equal(result.feedbackPath, undefined)
      result = await f.start({ ...f.request, signal: AbortSignal.abort(REVIEW_CANCELLED) })
    }
    assert.deepEqual(result.gate.reasons, ['中止'])
    assert.equal(result.merged, false)
    assert.equal(readText(join(f.workDir, 'logic.mjs')), 'export const ok = true')
    if (when === 'playing') assert.equal(result.feedbackPath, undefined)
    else {
      assert.match(f.document(result.feedbackPath), /没有合进来[\s\S]*重复的反应 0/)
      assert.doesNotMatch(f.document(result.feedbackPath), /修改了引擎|已经改掉的逻辑问题/)
      assert.deepEqual(await f.start({ ...f.request, signal: t.signal }), result)
    }
  }
})

test('restart reuses identical feedback after publication and exclusive-create races preserve distinct files', async t => {
  for (const conflict of [false, true]) {
    const f = fixture(t)
    const stateFile = join(f.teamDir, 'review-control/r1/state.json')
    f.host.onSend = (spec, text) => {
      if (conflict && text.startsWith('试玩结束了')) writeFile(join(spec.dir, 'work'), 'checked')
    }
    let pending = ''
    let file = ''
    const link = fs.linkSync
    const hook = t.mock.method(fs, 'linkSync', (from: string, to: string) => {
      if (!file && to.endsWith('-r1.md')) {
        file = to
        writeFileSync(to, conflict ? 'other feedback' : readFileSync(from))
      }
      return link(from, to)
    })
    syncBuiltinESMExports()
    try {
      const initial = await f.start({ ...f.request, progress: () => {
        if (readJSON<{ completion?: { feedbackTemp?: object } }>(stateFile)?.completion?.feedbackTemp) pending = readText(stateFile)
      } })
      assert.match(initial.feedbackPath!, conflict ? /-r1-2\.md$/ : /-r1\.md$/)
      assert.ok(pending)
      writeFile(stateFile, pending)
      assert.equal(initial.merged, conflict)
      if (conflict) {
        assert.equal(readText(file), 'other feedback')
        unlinkSync(file) // An identical suffix from before the crash must also be found across a gap.
      }
      const resumed = await f.start()
      assert.equal(resumed.feedbackPath, initial.feedbackPath)
      assert.equal(fs.readdirSync(join(f.workDir, 'records')).length, 1)
    } finally { hook.mock.restore(); syncBuiltinESMExports() }
  }
})

test('retry and feedback keep whole diagnostic items, multiline details and an explicit omitted count', async t => {
  const f = fixture(t, { reviewGateRetries: 1 })
  const raw = Array.from({ length: 22 }, (_, index) => `  failure ${index + 1}\n    detail`).join('\n')
  assert.match(issueLine({ message: 'failed', files: [], output: raw }), /failure 20 ｜ detail ｜ 另有 2 条问题$/)
  const items = Array.from({ length: 23 }, (_, index) => 'problem ' + (index + 1) + '\n  first detail\n  second detail')
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) {
      writeFile(join(spec.dir, 'changed'), 'candidate')
      writeFile(join(spec.dir, 'checks/author.mjs'), 'check')
    }
  }
  f.runner.check = async (_args, cwd, _ms, _signal, base) => {
    if (!base) return output('first failure\n  detail A\n  detail B\nsecond failure\n  detail C', 1)
    return output(JSON.stringify({ rules: { count: 0, counted: 0 }, checks: checks.map(name => {
      const problems = existsSync(join(cwd, 'changed')) && name === 'kit' ? items : []
      return { name, title: name, ok: !problems.length, problems, total: problems.length }
    }) }))
  }
  const result = await f.start()
  const retry = f.host.messages.find(row => row.text.startsWith('关口没过'))!.text
  const feedback = f.document(result.feedbackPath)
  for (const text of [retry, feedback]) {
    assert.match(text, /problem 1 ｜ first detail ｜ second detail/)
    assert.match(text, /problem 20 ｜ first detail ｜ second detail ｜ 另有 3 条问题/)
    assert.doesNotMatch(text, /problem 21 /)
    assert.match(text, /first failure ｜ detail A ｜ detail B ｜ second failure ｜ detail C/)
  }
  for (const line of retry.split('\n').filter(line => line.startsWith('- '))) assert.ok(feedback.includes(line))
})

test('rollback restores the installed checker tree across file-directory replacements and removed empty folders', async t => {
  const { f, ctx, before } = mergeFixture(t)
  writeFile(join(f.teamDir, 'checks/base.mjs'), 'old base')
  writeFile(join(f.teamDir, 'checks/assets'), 'was a file')
  writeFile(join(f.teamDir, 'checks/text/old'), 'original text')
  mkdirSync(join(f.teamDir, 'checks/empty'))
  const original = installedChecks(f.teamDir)
  writeFile(join(ctx.fix, 'checks/base.mjs'), 'new base')
  writeFile(join(ctx.fix, 'checks/assets/version'), '1')
  writeFile(join(ctx.fix, 'checks/text'), 'now a file')
  const journal = planMerge(before, inventory(ctx.fix), original)
  await assert.rejects(executeMerge({ ...ctx, afterOperation(index) {
    if (index === journal.operations.length - 1) {
      assert.deepEqual(inventory(join(f.teamDir, 'checks'), 'tree'), inventory(join(ctx.fix, 'checks'), 'tree'))
      throw new Error('restart before commit')
    }
  } }, journal, before), /restart before commit/)
  assert.deepEqual(recoverMerge(ctx, readJSON<MergeJournal>(ctx.file)!), [])
  assert.deepEqual(installedChecks(f.teamDir), original)
})

test('only documented helper changes that actually resolve an original author expectation can waive a regression', async t => {
  for (const justified of [true, false]) {
    const f = fixture(t, { reviewGateRetries: 0 })
    writeFile(join(f.workDir, 'game-value'), 'old')
    writeFile(join(f.workDir, 'checks/expected'), 'old')
    writeFile(join(f.workDir, 'checks/route.mjs'), 'check data against expected')
    writeFile(join(f.workDir, 'checks/shared'), 'unchanged dependency')
    f.host.onSend = (spec, text) => {
      if (!text.startsWith('试玩结束了')) return
      writeFile(join(spec.dir, 'game-value'), 'new')
      writeFile(join(spec.dir, 'checks/expected'), 'new')
      writeFile(join(spec.dir, 'checks/notes'), 'other change')
      writeJSON(join(spec.roundDir, 'sol/check-edits.json'), [{ file: justified ? 'checks/expected' : 'checks/notes', why: '修订了旧预期' },
        { file: 'checks/shared', why: '上一次重做的说明' }])
    }
    const run = f.runner.check
    f.runner.check = async (args, cwd, ms, signal, base) => base ? run(args, cwd, ms, signal, base)
      : output('', Number(!existsSync(join(cwd, 'checks/shared')) || readText(join(cwd, 'game-value')) !== readText(join(cwd, 'checks/expected'))))
    const result = await f.start()
    assert.deepEqual(result.gate.reasons, justified ? [] : ['checks/route.mjs 从通过变为不通过'])
    if (justified) assert.match(f.document(result.feedbackPath), /checks\/expected · 修订了旧预期/)
  }
})

test('legacy installed base output also compares the individual problems belonging to each rule', async t => {
  const f = fixture(t, { reviewGateRetries: 0 })
  f.runner.check = async (_args, cwd) => {
    const changed = existsSync(join(cwd, 'updated'))
    return output(JSON.stringify({ rules: { count: 0, counted: 0 }, checks: checks.map(name => {
      const problems = name === 'rules' ? changed ? ['R：existing', 'S：new'] : ['R：resolved；existing', 'S：existing'] : []
      return { name, title: name, ok: !problems.length, total: problems.length, problems }
    }) }))
  }
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) writeFile(join(spec.dir, 'updated'), 'yes')
  }
  await f.start()
  const report = readJSON<{ issues: { entries: string[] }[] }>(join(f.reports, 'gate.json'))!
  assert.deepEqual(report.issues.map(row => row.entries), [['S：new']])
})
