import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { readJSON, readText, removeDeadLock, writeFile, writeJSON } from '../src/review/files.ts'
import { createReviewRunner, type ReviewServices } from '../src/review/runner.ts'
import { DEFAULT_REVIEW_OPTIONS, type ReviewHost, type ReviewOptions, type ReviewProgress, type ReviewSession, type Turn } from '../src/review/types.ts'
import { TeamChecks } from '../src/team/checks.ts'
import { DEFAULT_TEAM_OPTIONS, type ReviewRequest } from '../src/team/types.ts'

const checks = ['api', 'grammar', 'replay', 'talk_slots', 'talk_replies', 'rules', 'map', 'kit']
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
  readonly messages: Array<{ name: string; text: string }> = []
  available = true
  peak = 0
  onSend?: (spec: ReviewSession, text: string) => Turn | void
  async hasModel() { return this.available }
  async create(spec: ReviewSession) {
    this.created.push(spec.name)
    const id = `${spec.name}:${this.created.length}`
    this.sessions.set(id, { spec, status: { status: 'idle' } })
    return id
  }
  async restore(id: string) { this.restored.push(id); return this.sessions.has(id) }
  async send(id: string, text: string) {
    const slot = this.sessions.get(id)!
    const { spec } = slot
    this.messages.push({ name: spec.name, text })
    if (spec.role === 'fixer' && text.startsWith('试玩结束了')) {
      writeFile(join(spec.roundDir, 'sol/feedback.md'), draft)
      writeJSON(join(spec.roundDir, 'sol/fixed.json'), [])
    }
    const turn = this.onSend?.(spec, text)
    if (turn) slot.status = turn
    else if (spec.role === 'player') {
      writeJSON(join(spec.dir, 'session.json'), { interactions: 60 })
      writeFile(join(spec.dir, 'summary.md'), '走到北门。')
      slot.status = { status: 'idle' }
    } else slot.status = { status: 'idle' }
    this.peak = Math.max(this.peak, [...this.sessions.values()].filter(row => row.spec.role === 'player' && row.status.status === 'working').length)
  }
  turn(id: string) { return this.sessions.get(id)!.status }
  async stop(id: string) {
    this.stopped.push(id)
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
      { id: 'b1', memberId: 'b1', parent: 'a1', brief: '钟声', state: 'resting' },
    ], signal: signal.signal, progress: row => progress.push(row),
  }
  const stageNames: string[] = []
  const frontier: string[] = []
  const assigned: string[] = []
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
      if (name === 'frontier.mjs') {
        if (args.includes('--assign')) {
          const id = arg('--assign')
          assigned.push(id)
          writeJSON(join(dir, 'players', args.at(-1)!, 'session.json'), { origin: id })
        }
        return output(frontier.filter(line => !assigned.some(id => line.startsWith(id + ' ·'))).join('\n'))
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
    host, start, request, runner, progress, dir, reports, workDir, teamDir, signal, stageNames, frontier, assigned, invoked, verify, document,
    failKit: () => { failKit = true }, failGuard: () => { failGuard = true },
  }
}

function record(spec: ReviewSession, count = 1) {
  writeFile(join(spec.dir, 'issues.jsonl'), Array.from({ length: count }, (_, i) => JSON.stringify({
    id: `${spec.name}-${i}`, kind: 'issue', title: `重复的反应 ${i}`, details: '给了钥匙后又索要。', place: { name: '桥头' },
  })).join('\n') + '\n')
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
    if (spec.name === 'p01') f.frontier.push('F1234 · 桥头 · 有另一条路')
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
  assert.match(messages[3]!, /从 到城里 这一段/)
  assert.match(messages[4]!, /从 问过桥 这一段/)
  assert.match(messages[5]!, /已经被安排在一个局面上/)
  assert.equal(f.host.peak, 2)
  assert.deepEqual(f.assigned, ['F1234'])
  assert.equal(readJSON<{ end: string }>(join(f.dir, 'state.json'))?.end, '清单已空')
})

test('review stops at the player and time caps and reports unassigned branches', async t => {
  const cases = [{ reviewMaxPlayers: 1 }, { reviewParallel: 1, reviewMaxHours: 0.0002 }]
  for (const options of cases) {
    const f = fixture(t, options)
    f.frontier.push('Fabc · 河边 · 没派出的路')
    f.host.onSend = spec => spec.role === 'player' ? { status: 'working' } : undefined
    const result = await f.start()
    assert.deepEqual(f.host.created, ['sol', 'p01'])
    assert.ok(f.host.stopped.includes('p01:2'))
    assert.equal(readJSON<{ end: string }>(join(f.dir, 'state.json'))?.end, 'reviewMaxPlayers' in options ? '达到派发上限' : '达到时间上限')
    assert.match(f.document(result.feedbackPath), /没走到的地方[\s\S]*没派出的路/)
  }
})

test('incomplete players receive at most three reminders and then finish with a summary', async t => {
  const f = fixture(t)
  f.host.onSend = (spec, text) => {
    if (spec.role !== 'player') return
    writeJSON(join(spec.dir, 'session.json'), { interactions: 18 })
    if (text.startsWith('你停下了')) writeFile(join(spec.dir, 'summary.md'), '走过小路。')
    return { status: 'idle' }
  }
  await f.start()
  const texts = f.host.messages.filter(row => row.name === 'p01').map(row => row.text)
  assert.equal(texts.length, 4)
  assert.match(texts[1]!, /还没写总结/)
  assert.match(texts[2]!, /互动只有 18 次，要满 60 次/)
  assert.equal(f.progress.at(-1)?.playersFinished, 3)
})

test('final player records still deliver every ten issues before the final fixer message', async t => {
  const f = fixture(t, { reviewMaxPlayers: 1 })
  f.host.onSend = spec => { if (spec.role === 'player') record(spec, 23) }
  await f.start()
  const messages = f.host.messages.filter(row => row.name === 'sol').map(row => row.text)
  assert.match(messages[1]!, /又有 10 条新的问题记录（players\/p01\/）/)
  assert.match(messages[2]!, /又有 10 条新的问题记录（players\/p01\/）/)
  assert.match(messages[3]!, /试玩结束了，一共 23 条/)
})

test('check regressions reach the fixer once and a correction passes the second comparison', async t => {
  for (const repair of [true, false]) {
    const f = fixture(t)
    writeFile(join(f.workDir, 'checks/local.mjs'), 'pass')
    f.host.onSend = (spec, text) => {
      if (text.startsWith('试玩结束了')) {
        writeFile(join(spec.dir, 'bad-map'), 'X')
        writeFile(join(spec.dir, 'checks/local.mjs'), 'regress')
      }
      if (text.startsWith('你的修改') && repair) {
        unlinkSync(join(spec.dir, 'bad-map'))
        writeFile(join(spec.dir, 'checks/local.mjs'), 'pass')
      }
    }
    const result = await f.start()
    const messages = f.host.messages.filter(row => row.text.startsWith('你的修改'))
    assert.equal(messages.length, 1)
    assert.match(messages[0]!.text, /地图有问题[\s\S]*作者检查失败/)
    assert.equal(result.gate.passed, repair)
    assert.equal(existsSync(join(f.workDir, 'bad-map')), false)
    if (!repair) {
      assert.deepEqual(result.gate.files, ['checks/base.mjs', 'checks/local.mjs'])
      assert.doesNotMatch(f.document(result.feedbackPath), /已经改掉的逻辑问题|合并时动到你们的地方/)
    }
  }
})

test('guard rejection or an out-of-bounds file leaves the edit out of the working world', async t => {
  const f = fixture(t)
  f.failGuard()
  f.host.onSend = (spec, text) => {
    if (text.startsWith('试玩结束了')) writeFile(join(spec.dir, 'DIRECTION.md'), '越界')
  }
  const result = await f.start()
  assert.equal(result.gate.passed, false)
  assert.deepEqual(result.gate.files, ['DIRECTION.md', 'data/world/a.json'])
  assert.equal(existsSync(join(f.workDir, 'DIRECTION.md')), false)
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
    else assert.match(f.document(result.feedbackPath), /没能核实[\s\S]*北门：只有现场记录/)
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
  await team.run(true, () => true, () => true)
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
  assert.equal(f.progress.at(-1)?.playersRunning, 1)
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
  assert.equal(f.host.messages.filter(row => row.text.startsWith('试玩结束了')).length, 2)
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
