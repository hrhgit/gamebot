/*
 * 验证队伍审查阶段、分支休息、压缩、会话释放和交回。
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { REVIEW_CANCELLED } from '../src/review/types.ts'
import { Config } from '../src/dsh/plugin.ts'
import { registerHttp, type WebServerLike } from '../src/dsh/http.ts'
import { DEFAULT_TEAM_OPTIONS, Team, charter } from '../src/team/index.ts'
import { BRANCH_TEXT, restFailed, restRecovered } from '../src/team/prompts.ts'
import type {
  BranchReviewRequest, BranchSubmission, BranchVerdict, Member, MemberState, ReviewRequest, ReviewResult,
  ReviewRunner, TeamHost, TeamOptions,
} from '../src/team/index.ts'
import type { RunCheckProcess } from '../src/team/checks.ts'

const submission: BranchSubmission = { entry: '去渡口找船夫问旧铃', destination: '独立', involves: '渡口、船夫、旧铃' }
const pass: BranchVerdict = { pass: true, walkable: true, complete: true, rich: true, notes: '把旧铃还给了船夫。' }
const fail: BranchVerdict = { ...pass, pass: false, rich: false, notes: '船夫只会重复同一句话。' }
const submitted = '交上去了，这一轮到这里结束。没过会把意见发给你。'
const outcome: ReviewResult = { merged: false, gate: { passed: false, reasons: ['重放结果一致'] }, branchIssues: {} }
const signal = () => new AbortController().signal
const model = { summarize: async () => '当前：写渡口', player: async () => '' }
const hold = (signal: AbortSignal) => sleep(60_000, undefined, { signal })
const finish = (request: BranchReviewRequest, verdict: BranchVerdict = pass) =>
  writeFileSync(join(request.dir, 'verdict.json'), JSON.stringify(verdict))

class Host implements TeamHost {
  delivered: Array<[string, string]> = []
  notes: Array<[string, string]> = []
  halted: string[] = []
  forks: Array<[string, string]> = []
  requests: BranchReviewRequest[] = []
  states = new Map<string, MemberState>()
  review: (request: BranchReviewRequest) => Promise<void> = async request => { finish(request) }
  sendDurable?: TeamHost['sendDurable']
  compact?: TeamHost['compact']
  release?: TeamHost['release']
  async create(id: string) { return `session-${id}` }
  async revive() { return true }
  async fork(parent: Member, child: Member, _signal: AbortSignal) {
    this.forks.push([parent.session, child.id])
    return this.create(child.id)
  }
  async reviewBranch(request: BranchReviewRequest) {
    this.requests.push(request)
    await this.review(request)
  }
  deliver(member: Member, text: string) { this.delivered.push([member.id, text]) }
  note(member: Member, text: string) { this.notes.push([member.id, text]) }
  halt(member: Member) { this.halted.push(member.id); this.states.set(member.id, 'idle') }
  state(member: Member) { return this.states.get(member.id) ?? 'idle' }
  heard(id: string) { return this.delivered.filter(([to]) => to === id).map(([, message]) => message) }
}

function fixture(t: TestContext, overrides: Partial<TeamOptions> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-review-'))
  const options: TeamOptions = {
    ...DEFAULT_TEAM_OPTIONS, dir: join(dir, 'state'), workDir: join(dir, 'world'),
    reviewEveryRules: 0, ...overrides,
  }
  let active: Team | undefined
  let count: number | null = 100
  let passed = true
  const checkModes: string[] = []
  let beforeCheck: (signal: AbortSignal) => Promise<void> = async () => {}
  const checks: RunCheckProcess = async (args, _cwd, _timeout, signal) => {
    const rules = { counted: count, count: count === null ? null : count + 5 }
    const rulesOnly = args.includes('--rules-only')
    checkModes.push(rulesOnly ? 'rules' : 'full')
    await beforeCheck(signal)
    if (rulesOnly) return { code: 0, timedOut: false, truncated: false, stderr: '', stdout: JSON.stringify(rules) }
    return {
      code: 0, timedOut: false, truncated: false, stderr: '', stdout: JSON.stringify({
        rules,
        checks: ['api', 'grammar', 'replay', 'option_effects', 'distinct_effects', 'rules', 'map', 'kit', 'consequences'].map(name => {
          const ok = passed && (name !== 'rules' || rules.counted !== null)
          return { name, title: name, ok, total: ok ? 0 : 1, problems: ok ? [] : ['试玩没走通'] }
        }),
      }),
    }
  }
  t.after(async () => {
    active?.dispose()
    await until(() => !active?.status().checking && !active?.status().queue.some(entry => entry.active))
    const target = realpathSync(dir)
    assert.equal(dirname(target), realpathSync(tmpdir()))
    assert.match(basename(target), /^gamebot-review-/)
    rmSync(target, { recursive: true, force: true })
  })
  return {
    options,
    checkModes,
    counts(value: number | null, ok = true) { count = value; passed = ok },
    controlChecks(hook: typeof beforeCheck) { beforeCheck = hook },
    saved() { return JSON.parse(readFileSync(join(options.dir, 'state.json'), 'utf8')) },
    start(runner?: ReviewRunner, host = new Host(), withChecks = false) {
      active?.dispose()
      const team = active = new Team(options, host, model, withChecks ? checks : undefined, runner)
      return { team, host }
    },
    branches: () => readFileSync(join(options.workDir, 'records', 'branches.md'), 'utf8'),
  }
}

async function until(predicate: () => boolean) {
  for (let index = 0; index < 400 && !predicate(); index++) await sleep(5)
  assert.ok(predicate(), 'the expected state was reached')
}

const member = (team: Team, id: string) => team.status().members.find(member => member.id === id)!

const waitForBranchReview = (team: Team, id: string) =>
  until(() => !team.status().queue.some(entry => entry.kind === 'branchReview' && entry.memberId === id))

async function submitAndReview(team: Team, id: string) {
  assert.equal(await team.rest(id, submission, signal()), submitted)
  await waitForBranchReview(team, id)
}

test('branch reviewer configuration is optional and supports a provider, model and effort', () => {
  const base = { workDir: 'E:/fixture/world', teamDir: 'E:/fixture/team' }
  const defaults = Config(base)
  assert.equal(defaults.branchReviewer, undefined)
  assert.equal(defaults.reviewEveryRules, 500)
  assert.equal(defaults.reviewSettleMinutes, 15)
  assert.deepEqual([
    defaults.reviewParallel, defaults.reviewMaxPlayers, defaults.reviewMaxHours,
  ], [20, 0, 0])
  assert.equal(defaults.reviewRouteBatchSize, 50)
  assert.equal(defaults.reviewFixMinutes, 0)
  assert.deepEqual(defaults.reviewFixer, { provider: 'magpie-responses', model: 'codex/gpt-6.2-sol', effort: 'high' })
  assert.deepEqual(defaults.reviewPlayer, { provider: 'magpie-responses', model: 'codex/gpt-6-luna', effort: 'high' })
  assert.equal(defaults.maxAwake, 10)
  assert.equal(defaults.branchReviewMinutes, 30)
  assert.deepEqual([defaults.maxPlaytestPlayers, defaults.playtestParallel, defaults.playtestMinutes, defaults.playtestPerHour], [3, 6, 25, 6])
  assert.equal(defaults.compactOnReview, true)
  assert.equal(defaults.compactOnRest, true)
  assert.equal(defaults.compactIdleMinutes, 30)
  assert.equal(defaults.compactMinutes, 10)
  assert.equal(defaults.reviewCommit, true)
  const route = { provider: 'fixture', model: 'playtester', effort: 'medium' }
  assert.deepEqual(Config({ ...base, branchReviewer: route }).branchReviewer, route)
  assert.throws(() => Config({ ...base, branchReviewer: { model: 'playtester' } }), /branchReviewer/)
})

test('thirty minutes of continuous idle time compacts once, including resting forks, and preserves a queued wake', async t => {
  const start = Date.now()
  const delay = 30 * 60_000
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const f = fixture(t, { initialAgents: 1, compactOnRest: false, stallMinutes: 0, maxHours: 0 })
  const host = new Host()
  const calls: string[] = []
  const finish = Promise.withResolvers<void>()
  host.compact = async m => { calls.push(m.id); await finish.promise }
  const { team } = f.start(undefined, host)
  await team.start()
  await team.fork('a1', '渡口')
  await submitAndReview(team, 'b1')
  team.onState('session-b1', 'idle')
  host.states.set('a1', 'working')
  team.onState('session-a1', 'working')
  try {
    t.mock.timers.setTime(start + delay - 1)
    await team.checkLimits()
    assert.equal(calls.length, 0)
    t.mock.timers.setTime(start + delay)
    await team.checkLimits()
    await team.checkLimits()
    assert.deepEqual(calls, ['b1'])
    assert.match(team.tell('a1', 'b1', '看下渡口'), /等有空位/)
    assert.equal(member(team, 'b1').resting, true)
  } finally { finish.resolve() }
  await until(() => host.heard('b1').some(text => text.includes('看下渡口')))
  t.mock.timers.setTime(start + 2 * delay)
  await team.checkLimits()
  assert.deepEqual(calls, ['b1'])
  host.states.set('a1', 'idle')
  team.onState('session-a1', 'idle')
  t.mock.timers.setTime(start + 3 * delay)
  await team.checkLimits()
  await until(() => calls.includes('a1'))
  assert.deepEqual(calls, ['b1', 'a1'])
})

test('an idle deadline survives restart, and completed idle maintenance waits for a new period of activity', async t => {
  const start = Date.now()
  const delay = 30 * 60_000
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const f = fixture(t, { initialAgents: 1, maxHours: 0, stallMinutes: 0 })
  const host = new Host()
  let calls = 0
  host.compact = async () => { calls++ }
  const first = f.start(undefined, host)
  await first.team.start()
  t.mock.timers.setTime(start + delay - 1)
  const restored = f.start(undefined, host)
  await restored.team.start()
  assert.equal(calls, 0)
  t.mock.timers.setTime(start + delay)
  await restored.team.checkLimits()
  await until(() => f.saved().idleCompactAt.a1 === null)
  t.mock.timers.setTime(start + 2 * delay)
  const again = f.start(undefined, host)
  await again.team.start()
  await again.team.checkLimits()
  assert.equal(calls, 1)
  again.team.onState('session-a1', 'working')
  again.team.onState('session-a1', 'idle')
  t.mock.timers.setTime(start + 3 * delay)
  await again.team.checkLimits()
  await until(() => calls === 2)
})

test('idle compaction backs off after failure and defers a direct message until maintenance finishes', async t => {
  const start = Date.now()
  const delay = 30 * 60_000
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const host = new Host()
  const finish = Promise.withResolvers<void>()
  let calls = 0
  host.compact = async () => { if (++calls === 1) throw new Error('temporarily busy'); await finish.promise }
  const { team } = fixture(t, { initialAgents: 1, maxHours: 0, stallMinutes: 0 }).start(undefined, host)
  await team.start()
  t.mock.timers.setTime(start + delay)
  await team.checkLimits()
  await until(() => !team.isCompacting('session-a1'))
  t.mock.timers.setTime(start + 2 * delay - 1)
  await team.checkLimits()
  assert.equal(calls, 1)
  t.mock.timers.setTime(start + 2 * delay)
  await team.checkLimits()
  const message = '请接着写渡口'
  try {
    assert.equal(calls, 2)
    assert.match(team.tell('主人', 'a1', message), /压缩结束后投递/)
    assert.ok(!host.heard('a1').some(text => text.includes(message)))
  } finally { finish.resolve() }
  await until(() => host.heard('a1').some(text => text.includes(message)))
})

test('entering reviewing starts one native compaction per main member and defers handback', async t => {
  const f = fixture(t)
  const host = new Host()
  const calls: string[] = []
  const lifecycle: string[] = []
  host.release = async member => {
    assert.equal(team.status().phase, 'reviewing')
    lifecycle.push(`release:${member.id}`)
  }
  const reviewStarted = Promise.withResolvers<void>()
  const compacted = Promise.withResolvers<void>()
  host.compact = async (member, signal) => {
    calls.push(member.id)
    try {
      if (member.id === 'a2') throw new Error('compaction fixture failure')
      await Promise.race([compacted.promise, hold(signal).catch(() => {})])
    } finally { lifecycle.push(`compacted:${member.id}`) }
  }
  const { team } = f.start(async () => { reviewStarted.resolve(); return outcome }, host)
  await team.start()
  await team.fork('a1', '渡口')
  assert.equal(lifecycle.length, 0, 'awake generating members stay loaded')
  host.states.set('a1', 'working')
  try {
    assert.equal(team.requestReview(), true)
    assert.deepEqual(calls, [])
    assert.equal(team.status().phase, 'settling')
    host.states.set('a1', 'idle')
    team.onState('session-a1', 'idle')
    await reviewStarted.promise
    await until(() => calls.length === 3)
    assert.deepEqual(calls.sort(), ['a1', 'a2', 'a3'])
    assert.equal(team.status().phase, 'reviewing')
    await until(() => lifecycle.includes('release:b1') && lifecycle.includes('release:a2'))
    assert.ok(lifecycle.indexOf('compacted:a2') < lifecycle.indexOf('release:a2'))
    assert.equal(lifecycle.includes('release:a1'), false)
    assert.equal(lifecycle.includes('release:a3'), false)
    assert.equal(team.canStep('session-a1'), false)
    assert.equal(host.heard('a1').some(text => text.includes('重新开始运转')), false)
  } finally { compacted.resolve() }
  await until(() => team.status().phase === 'generating')
  assert.equal(team.status().lastReview?.result?.gate.passed, false)
  assert.match(team.status().log.join('\n'), /context compaction failed for a2.*fixture failure/)
  assert.equal(calls.length, 3)
  for (const id of ['a1', 'a3']) {
    const compacted = lifecycle.indexOf(`compacted:${id}`)
    assert.ok(compacted >= 0 && compacted < lifecycle.indexOf(`release:${id}`))
  }
})

for (const end of ['timeout', 'abort', 'stop'] as const) {
  test(`review compaction releases handback on ${end} even if the host never settles`, async t => {
    const host = new Host()
    const calls: AbortSignal[] = []
    host.compact = async (_member, signal) => {
      calls.push(signal)
      if (calls.length === 1) await new Promise<void>(() => {})
    }
    const { team } = fixture(t, { initialAgents: 1, compactMinutes: end === 'timeout' ? 0.001 : 10 })
      .start(async () => outcome, host)
    await team.start()
    assert.equal(team.requestReview(), true)
    await until(() => calls.length === 1)
    if (end === 'abort') {
      assert.equal(team.status().phase, 'reviewing')
      assert.equal(team.abortReview(), true)
    }
    if (end === 'stop') {
      team.stop()
      await team.start()
    }
    await until(() => team.status().phase === 'generating')
    assert.equal(calls[0]!.aborted, true)
    assert.equal(team.isCompacting('session-a1'), false)
    assert.equal(team.canStep('session-a1'), true)
    assert.match(team.status().log.join('\n'), end === 'timeout' ? /compaction timed out for a1/ : /compaction cancelled for a1/)
    if (end === 'abort') assert.equal(team.status().lastReview?.aborted, true)
    assert.equal(calls.length, end === 'stop' ? 2 : 1)
  })
}

test('resuming reviewing retries only main members without a saved compaction for the round', async t => {
  const f = fixture(t)
  const host = new Host()
  const originalCalls: string[] = []
  host.compact = async (member, signal) => {
    originalCalls.push(member.id)
    if (member.id !== 'a1') await hold(signal)
  }
  const original = f.start(async request => { await hold(request.signal); return outcome }, host)
  await original.team.start()
  assert.equal(original.team.requestReview(), true)
  await until(() => originalCalls.length === 3 && f.saved().review.compacted?.length === 1)
  assert.deepEqual(f.saved().review.compacted, ['a1'])
  const restartedHost = new Host()
  const resumedCalls: string[] = []
  restartedHost.compact = async member => { resumedCalls.push(member.id) }
  const resumed = f.start(async () => outcome, restartedHost)
  assert.equal(resumed.team.status().phase, 'reviewing')
  await resumed.team.start()
  await until(() => resumed.team.status().phase === 'generating')
  assert.deepEqual(resumedCalls.sort(), ['a2', 'a3'])
  assert.deepEqual(f.saved().review.compacted.sort(), ['a1', 'a2', 'a3'])
  assert.equal(resumed.team.requestReview(), true)
  await until(() => resumed.team.status().phase === 'generating')
  assert.deepEqual(resumedCalls.slice(2).sort(), ['a1', 'a2', 'a3'])
})

test('a passing branch review waits for the fork to become idle, compacts once and then allows a queued wake', async t => {
  const host = new Host()
  const calls: string[] = []
  const lifecycle: string[] = []
  host.release = async member => {
    assert.equal(member.parent, 'a1')
    lifecycle.push(`release:${member.id}`)
  }
  const compacted = Promise.withResolvers<void>()
  host.compact = async member => {
    calls.push(member.id)
    await compacted.promise
    lifecycle.push(`compacted:${member.id}`)
  }
  const { team } = fixture(t).start(undefined, host)
  await team.start()
  await team.fork('a1', '渡口')
  assert.match(await team.rest('a1', submission, signal()), /只有分身/)
  host.states.set('b1', 'working')
  try {
    await submitAndReview(team, 'b1')
    assert.deepEqual(calls, [])
    assert.equal(member(team, 'b1').resting, true)
    assert.equal(team.canStep('session-b1'), false)
    team.tell('a1', 'b1', '请再看看渡口。')
    host.states.set('b1', 'idle')
    team.onState('session-b1', 'idle')
    await until(() => calls.length === 1)
    assert.deepEqual(calls, ['b1'])
    team.onState('session-b1', 'idle')
    assert.deepEqual(lifecycle, [])
    assert.equal(host.heard('b1').some(text => text.includes('请再看看渡口')), false)
  } finally { compacted.resolve() }
  await until(() => host.heard('b1').some(text => text.includes('请再看看渡口')))
  assert.deepEqual(calls, ['b1'])
  assert.deepEqual(lifecycle, ['compacted:b1', 'release:b1'])
})

test('compaction options disable review and rest independently', async t => {
  for (const [compactOnReview, compactOnRest] of [[true, false], [false, true], [false, false]]) {
    const host = new Host()
    const calls: string[] = []
    host.compact = async member => { calls.push(member.id) }
    const { team } = fixture(t, { initialAgents: 1, compactOnReview, compactOnRest }).start(async () => outcome, host)
    await team.start()
    await team.fork('a1', '渡口')
    await submitAndReview(team, 'b1')
    assert.equal(team.requestReview(), true)
    await until(() => team.status().phase === 'generating' && !team.isCompacting('session-b1'))
    assert.deepEqual(calls, [...(compactOnRest ? ['b1'] : []), ...(compactOnReview ? ['a1'] : [])])
  }
})

test('the rule threshold starts settling and waits for every working member', async t => {
  const f = fixture(t, { reviewEveryRules: 2 })
  const requests: ReviewRequest[] = []
  const { team, host } = f.start(async request => { requests.push(request); return outcome }, undefined, true)
  await team.start()
  host.states.set('a1', 'working')
  host.states.set('a2', 'working')
  f.counts(102)
  await team.checkNow()
  assert.equal(team.status().phase, 'settling')
  assert.match(host.heard('a1').at(-1)!, /^【系统】队伍要暂停一会儿/)
  assert.match(host.heard('a2').at(-1)!, /不要开新的事/)
  assert.equal(host.heard('a3').length, 1)
  team.tell('a3', 'a2', '留一句话')
  assert.match(host.notes.at(-1)![1], /留一句话/)
  host.states.set('a1', 'idle')
  team.onState('session-a1', 'idle')
  assert.equal(team.canStep('session-a1'), false)
  assert.equal(team.canStep('session-a2'), true)
  assert.equal(requests.length, 0)
  host.states.set('a2', 'idle')
  team.onState('session-a2', 'idle')
  await until(() => team.status().phase === 'generating')
  assert.equal(requests[0]?.round, 1)
  assert.equal(team.status().reviewRulesLeft, 2)
  assert.deepEqual(host.halted, [])
  assert.match(host.heard('a3').at(-1)!, /队伍重新开始运转了/)
})

test('valid rule growth triggers settling and supplies the quiet baseline check', async t => {
  const f = fixture(t, { reviewEveryRules: 3, lightEveryRules: 1 })
  let request: ReviewRequest | undefined
  const { team, host } = f.start(async input => { request = input; return outcome }, undefined, true)
  await team.start()
  await team.checkNow()
  host.delivered.length = 0
  f.counts(102)
  await team.checkNow()
  assert.equal(team.status().reviewRulesLeft, 1)
  host.states.set('a1', 'working')
  host.delivered.length = 0
  f.counts(103, false)
  await team.checkNow()
  assert.equal(team.status().phase, 'settling')
  assert.deepEqual(host.delivered.map(([id]) => id), ['a1'])
  assert.doesNotMatch(host.heard('a1')[0]!, /LIGHT|checks\.md/)
  host.states.set('a1', 'idle')
  team.onState('session-a1', 'idle')
  await until(() => team.status().phase === 'generating')
  assert.equal(request?.baseline?.counted, 103)
  assert.equal(request?.baseline?.ruleCount, 108)
  assert.equal(team.status().reviewRulesLeft, 3)
})

test('periodic rule counts leave full checks to manual requests and review', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const f = fixture(t, { reviewEveryRules: 3, maxRules: 200, lightEveryRules: 102 })
  let request: ReviewRequest | undefined
  const { team, host } = f.start(async input => { request = input; return outcome }, undefined, true)
  await team.start()
  assert.deepEqual(f.checkModes, ['rules'])
  assert.equal(team.status().checks, null)
  assert.equal(team.status().reviewRulesLeft, 3)
  await team.checkNow()
  assert.deepEqual(f.checkModes, ['rules', 'full'])
  assert.equal(team.status().checks?.counted, 100)

  f.counts(102, false)
  writeFileSync(join(f.options.workDir, 'changed.txt'), 'there is work in progress')
  t.mock.timers.tick(60_000)
  await until(() => team.status().countedRules === 102)
  assert.deepEqual(f.checkModes, ['rules', 'full', 'rules'])
  assert.equal(team.status().reviewRulesLeft, 1)
  assert.equal(team.status().checks?.counted, 100)
  assert.ok(host.heard('a1').some(text => text.includes('LIGHT')))
  assert.ok(host.heard('a1').every(text => !text.includes('checks.md')))

  f.counts(103)
  t.mock.timers.tick(60_000)
  await until(() => request !== undefined && team.status().phase === 'generating')
  assert.deepEqual(f.checkModes, ['rules', 'full', 'rules', 'rules', 'full', 'full'])
  assert.equal(request?.baseline?.counted, 103)
  assert.equal(team.status().reviewRulesLeft, 3)
})

test('the rule count stops the team at its limit without a reviewer', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const f = fixture(t, { maxRules: 110 })
  const { team } = f.start(undefined, undefined, true)
  await team.start()
  f.counts(110)
  t.mock.timers.tick(60_000)
  await until(() => !team.status().running)
  assert.match(team.status().reason ?? '', /达到上限 110 条/)
  assert.deepEqual(f.checkModes, ['rules', 'rules'])
  assert.equal(team.status().checks, null)
})

test('manual review settles, then halts unfinished work and cancels an unfinished branch submission at the deadline', async t => {
  const f = fixture(t, { reviewSettleMinutes: 0.001 })
  const { team, host } = f.start(async () => outcome)
  host.review = request => hold(request.signal)
  await team.start()
  await team.fork('a1', '丢失的旧铃')
  host.states.set('a1', 'working')
  host.states.set('b1', 'working')
  assert.equal(await team.rest('b1', submission, signal()), submitted)
  await until(() => host.requests.length === 1)
  assert.equal(team.requestReview(), true)
  assert.equal(team.status().phase, 'settling')
  await until(() => team.status().phase === 'generating')
  assert.deepEqual(host.halted.sort(), ['a1', 'b1'])
  assert.equal(host.requests[0]!.signal.aborted, true)
  assert.equal(member(team, 'b1').branch?.submission, undefined)
  assert.equal(member(team, 'b1').resting, false)
  assert.deepEqual(team.status().queue, [])
  const resubmit = restRecovered(BRANCH_TEXT.resubmit)
  assert.deepEqual(host.notes.filter(([id]) => id === 'b1'), [['b1', resubmit]])
  assert.ok(!host.heard('b1').includes(resubmit))
})

test('aborting while settling hands the team back without calling the review runner', async t => {
  const f = fixture(t)
  let reviews = 0
  const { team, host } = f.start(async () => { reviews++; return outcome })
  await team.start()
  host.states.set('a1', 'working')
  assert.equal(team.requestReview(), true)
  assert.equal(team.status().phase, 'settling')
  assert.equal(team.abortReview(), true)
  await until(() => team.status().phase === 'generating')
  await until(() => host.heard('a1').length > 1)
  assert.equal(reviews, 0)
  assert.deepEqual(team.status().lastReview, { round: 1, aborted: true })
})

test('review HTTP actions expose progress and let the owner abort a paused review', async t => {
  const f = fixture(t)
  const failReview = Promise.withResolvers<void>()
  const calls: Array<{ round: number; signal: AbortSignal }> = []
  const { team } = f.start(async request => {
    calls.push(request)
    if (request.signal.aborted) return { ...outcome, gate: { passed: false, reasons: ['中止'] } }
    request.progress?.({ round: 1, phase: 'playing', playersRunning: 2, playersFinished: 1, branchesPending: 3, issues: 4, fixer: 'working' })
    await failReview.promise
    throw new Error('fixture failed')
  })
  await team.start()
  let route: Parameters<WebServerLike['register']>[0]
  let rejected = true
  registerHttp({ register(value) { route = value; return () => {} } },
    () => rejected ? 401 : undefined, {
      team, readModels: async () => ({ models: [], assignments: {} }), writeModels: async () => ({ models: [], assignments: {} }),
      roleModels: { read: () => ({ models: {
        reviewPlayer: DEFAULT_TEAM_OPTIONS.reviewPlayer, reviewFixer: DEFAULT_TEAM_OPTIONS.reviewFixer, branchReviewer: null,
        memberPlaytest: DEFAULT_TEAM_OPTIONS.reviewPlayer, digest: DEFAULT_TEAM_OPTIONS.reviewPlayer, playerReaction: DEFAULT_TEAM_OPTIONS.reviewPlayer,
      }, overridden: [] }), replace: async () => assert.fail('this test does not edit role models') },
      modelOptions: async () => assert.fail('this test does not query model options'),
    })
  async function call(path: string, method = 'POST') {
    let status = 0
    let data: ReturnType<Team['status']> & { accepted?: boolean }
    await route.handler({ url: '/gamebot/api/team/' + path, method } as IncomingMessage, {
      writeHead(code: number) { status = code },
      end(text: string) { data = JSON.parse(text) },
    } as unknown as ServerResponse)
    return { status, data: data! }
  }
  assert.equal((await call('review')).status, 401)
  rejected = false
  assert.equal((await call('review/abort')).status, 409)
  assert.equal((await call('review')).status, 202)
  await until(() => team.status().reviewProgress?.issues === 4)
  assert.equal((await call('state', 'GET')).data.reviewProgress?.branchesPending, 3)
  assert.deepEqual(await call('check'), { status: 409, data: { error: '审查期间不跑检查' } })
  assert.equal((await call('review')).status, 409)
  failReview.resolve()
  await until(() => !team.isRunning)
  assert.equal((await call('review/abort')).status, 202)
  await until(() => team.status().phase === 'generating')
  const { data } = await call('state', 'GET')
  assert.equal(data.running, false)
  assert.equal(data.lastReview?.aborted, true)
  assert.deepEqual(calls.map(({ round }) => round), [1, 1])
  assert.equal(calls[1]?.signal.reason, REVIEW_CANCELLED)
})

test('a merge recovery error stops the team without announcing a handback', async t => {
  const f = fixture(t)
  const { team, host } = f.start(async () => ({ ...outcome, mergeError: ['engine.mjs · done · 当前内容与合并前后均不一致'] }))
  await team.start()
  assert.equal(team.requestReview(), true)
  await until(() => !team.status().running)
  assert.equal(team.status().reason, '合并出错，等待主人处理')
  assert.deepEqual(team.status().lastReview?.result?.mergeError, ['engine.mjs · done · 当前内容与合并前后均不一致'])
  assert.equal(host.heard('a1').length, 1)
})

test('settling abort waits for the cancelled checks to exit before waking members', async t => {
  const f = fixture(t)
  const { team, host } = f.start(async () => { throw new Error('review should not start') }, undefined, true)
  await team.start()
  await until(() => !team.status().checking)
  let release: (() => void) | undefined
  let checkSignal: AbortSignal | undefined
  f.controlChecks(signal => new Promise<void>(resolve => { checkSignal = signal; release = resolve }))
  assert.equal(team.requestReview(), true)
  try {
    await until(() => !!checkSignal)
    assert.equal(team.abortReview(), true)
    assert.equal(checkSignal?.aborted, true)
    assert.equal(team.status().reviewAborting, true)
    assert.equal(team.status().phase, 'settling')
    assert.equal(host.heard('a1').length, 1)
  } finally { release?.() }
  await until(() => team.status().phase === 'generating' && host.heard('a1').length > 1)
})

test('a branch review can finish while the team is settling', async t => {
  const f = fixture(t)
  const { team, host } = f.start(async () => outcome)
  let release: (() => void) | undefined
  host.review = request => new Promise<void>(resolve => { release = () => { finish(request); resolve() } })
  await team.start()
  await team.fork('a1', '船夫')
  host.states.set('b1', 'working')
  assert.equal(await team.rest('b1', submission, signal()), submitted)
  await until(() => !!release)
  team.requestReview()
  assert.equal(team.status().phase, 'settling')
  release!()
  await waitForBranchReview(team, 'b1')
  // The reviewer finished while the submitting turn was still active.
  assert.equal(team.status().phase, 'settling')
  host.states.set('b1', 'idle')
  team.onState('session-b1', 'idle')
  await until(() => team.status().phase === 'generating')
  assert.equal(member(team, 'b1').resting, true)
  assert.deepEqual(host.halted, [])
})

test('settling waits for a resting fork whose host still reports an active turn', async t => {
  const f = fixture(t)
  let rounds = 0
  const { team, host } = f.start(async () => { rounds++; return outcome })
  await team.start()
  await team.fork('a1', '船夫')
  host.states.set('b1', 'working')
  await submitAndReview(team, 'b1')
  assert.equal(member(team, 'b1').resting, true)
  team.requestReview()
  await sleep(15)
  assert.equal(team.status().phase, 'settling')
  assert.equal(rounds, 0)
  host.states.set('b1', 'idle')
  team.onState('session-b1', 'idle')
  await until(() => rounds === 1 && team.status().phase === 'generating')
})

test('settling timeout detaches unfinished forks and reviewer preparation but waits for the host turn to stop', async t => {
  const f = fixture(t, { reviewSettleMinutes: 0.001 })
  let releaseFork!: (value: string) => void
  let releaseReview!: () => void
  let forkSignal: AbortSignal | undefined
  let roundStarted = false
  const host = new Host()
  host.halt = member => { host.halted.push(member.id) }
  const { team } = f.start(async () => { roundStarted = true; return outcome }, host)
  await team.start()
  await team.fork('a1', '船夫')
  host.fork = async (_parent, _child, signal) => {
    forkSignal = signal
    return new Promise<string>(resolve => { releaseFork = resolve })
  }
  host.review = request => new Promise<void>(resolve => { releaseReview = () => { finish(request); resolve() } })
  host.states.set('a1', 'working')
  const fork = team.fork('a1', '尚未建好的会话')
  assert.equal(await team.rest('b1', submission, signal()), submitted)
  await until(() => !!releaseReview)
  team.requestReview()
  assert.match(await fork, /没有分身/)
  assert.equal(roundStarted, false)
  assert.ok(host.halted.includes('a1'))
  assert.equal(forkSignal?.aborted, true)
  assert.equal(host.requests[0]!.signal.aborted, true)
  host.states.set('a1', 'idle')
  team.onState('session-a1', 'idle')
  await until(() => roundStarted && team.status().phase === 'generating')
  assert.ok(host.notes.some(([id, text]) => id === 'b1' && text.includes('再交')))
  releaseFork('late-session')
  releaseReview()
  await sleep(15)
  assert.equal(team.memberOfSession('late-session'), undefined)
  assert.equal(member(team, 'b1').branch?.conclusion, undefined)
})

test('restart from settling discards saved branch submissions before entering the same round', async t => {
  const f = fixture(t)
  const original = f.start(async () => outcome)
  await original.team.start()
  await original.team.fork('a1', '船夫')
  original.host.review = request => hold(request.signal)
  assert.equal(await original.team.rest('b1', submission, signal()), submitted)
  await until(() => original.host.requests.length === 1)
  original.team.requestReview()
  const calls: number[] = []
  const restored = f.start(async request => { calls.push(request.round); return outcome })
  assert.equal(restored.team.status().phase, 'settling')
  assert.equal(restored.team.status().queue.length, 1)
  await restored.team.start()
  await until(() => restored.team.status().phase === 'generating')
  assert.deepEqual(calls, [1])
  assert.deepEqual(restored.team.status().queue, [])
  assert.deepEqual(restored.host.requests, [])
  assert.ok(restored.host.notes.some(([id, text]) => id === 'b1' && text.includes('再交')))
})

test('settling still returns direct replies through team_wait and only leaves notes for idle recipients', async t => {
  const f = fixture(t)
  const { team, host } = f.start(async () => outcome)
  await team.start()
  host.states.set('a1', 'working')
  const waiting = team.wait('a1', 'a2', undefined, signal())
  team.requestReview()
  team.tell('a2', 'a1', '渡口已经改好')
  assert.match(await waiting, /渡口已经改好/)
  assert.equal(member(team, 'a1').waitingFor, null)
  team.tell('a2', 'a3', '记一下渡口')
  assert.match(host.notes.at(-1)![1], /记一下渡口/)
  assert.equal(host.heard('a3').length, 1)
})

test('with no review runner automatic and manual requests reset counts without stopping anyone', async t => {
  const f = fixture(t, { reviewEveryRules: 3 })
  const { team, host } = f.start(undefined, undefined, true)
  await team.start()
  await team.checkNow()
  host.states.set('a1', 'working')
  host.delivered.length = 0
  f.counts(103)
  await team.checkNow()
  assert.equal(team.status().reviewRulesLeft, 3)
  assert.equal(team.requestReview(), false)
  assert.equal(team.status().phase, 'generating')
  assert.equal(team.status().round, 0)
  assert.equal(team.status().log.filter(line => /review skipped/.test(line)).length, 2)
  assert.deepEqual(host.halted, [])
  assert.deepEqual(host.delivered, [])
})

test('handback names the feedback, wakes only affected resting forks, and resets counts after merge', async t => {
  const f = fixture(t, { reviewEveryRules: 10 })
  const { team, host } = f.start(async request => {
    assert.deepEqual(request.branches.map(branch => [branch.id, branch.parent, branch.state]), [['b1', 'a1', 'resting'], ['b2', 'a3', 'resting']])
    assert.equal(request.workDir, f.options.workDir)
    assert.equal(request.teamDir, f.options.dir)
    f.counts(104)
    return { ...outcome, merged: true, feedbackPath: 'records/review-r1.md', branchIssues: { b1: '换路后找不到旧铃。' } }
  }, undefined, true)
  await team.start()
  await team.fork('a1', '旧铃')
  await team.fork('a3', '面包')
  await submitAndReview(team, 'b1')
  await submitAndReview(team, 'b2')
  host.delivered.length = 0
  team.requestReview()
  await until(() => team.status().phase === 'generating')
  assert.match(host.heard('a1')[0]!, /^【系统】.*records\/review-r1\.md/)
  assert.match(host.heard('b1')[0]!, /^【系统】.*\n\n换路后找不到旧铃。/)
  assert.equal(host.heard('b2').length, 0)
  assert.equal(member(team, 'b1').resting, false)
  assert.equal(member(team, 'b2').resting, true)
  assert.equal(team.status().lastReview?.result?.merged, true)
  assert.equal(team.status().reviewRulesLeft, 10)
})

for (const phase of ['snapshot', 'playing', 'gate'] as const) {
  test(`a runner exception in ${phase} pauses the team and startup resumes the same round`, async t => {
    const f = fixture(t, { reviewEveryRules: 10 })
    const calls: number[] = []
    const error = `fixture failed in ${phase}`
    const { team, host } = f.start(async ({ round, progress }) => {
      calls.push(round)
      progress?.({ round, phase, playersRunning: 0, playersFinished: 0, branchesPending: 0, issues: 0, fixer: 'waiting' })
      if (calls.length === 1) throw new Error(error)
      return outcome
    }, undefined, true)
    await team.start()
    assert.equal(f.saved().review.ruleBase, 100)
    f.counts(112)
    await team.checkNow()
    await until(() => !team.isRunning)
    assert.equal(team.status().phase, 'reviewing')
    assert.equal(team.status().reason, '审查出错，已暂停：' + error)
    assert.deepEqual(team.status().lastReview, { round: 1, error })
    assert.equal(team.canStep('session-a1'), false)
    assert.equal(host.heard('a1').some(message => message.includes('重新开始运转')), false)
    assert.deepEqual(calls, [1])
    assert.equal(f.saved().review.round, 1)
    assert.equal(f.saved().review.ruleBase, 100)

    await team.start()
    await until(() => team.status().phase === 'generating')
    assert.deepEqual(calls, [1, 1])
    assert.deepEqual(team.status().lastReview, { round: 1, result: outcome })
    assert.equal(f.saved().review.ruleBase, 112)
    assert.match(host.heard('a1').at(-1)!, /重新开始运转/)
  })
}

for (const phase of ['settling', 'handback'] as const) {
  test(`a check save error in ${phase} pauses the team and restart retries the same phase`, async t => {
    const f = fixture(t, { reviewEveryRules: 10 })
    const result = { ...outcome, feedbackPath: 'records/review-r1.md' }
    const calls: number[] = []
    const runner: ReviewRunner = async ({ round }) => { calls.push(round); return result }
    const original = f.start(runner, undefined, true)
    await original.team.start()
    const checkState = join(f.options.dir, 'checks.json')
    f.controlChecks(async () => {
      if (original.team.status().phase === phase) {
        rmSync(checkState, { force: true })
        mkdirSync(checkState)
      }
    })
    f.counts(108)
    assert.equal(original.team.requestReview(), true)
    await until(() => !original.team.isRunning)
    assert.equal(original.team.status().phase, phase)
    assert.equal(f.saved().review.ruleBase, 100)
    const last = original.team.status().lastReview
    assert.match(last?.error ?? '', /checks\.json/)
    assert.deepEqual(last, { round: 1, error: last?.error })
    assert.deepEqual(calls, phase === 'handback' ? [1] : [])
    assert.equal(original.host.heard('a1').length, 1)

    rmdirSync(checkState)
    f.controlChecks(async () => {})
    const restored = f.start(runner, original.host, true)
    assert.equal(restored.team.status().phase, phase)
    assert.equal(restored.team.status().round, 1)
    await restored.team.start()
    await until(() => restored.team.status().phase === 'generating')
    assert.deepEqual(calls, [1])
    assert.deepEqual(restored.team.status().lastReview, { round: 1, result })
    assert.match(restored.host.heard('a1').at(-1)!, /records\/review-r1\.md/)
    assert.equal(f.saved().review.ruleBase, 108)
  })
}

test('restart resends unacknowledged feedback and branch wake messages from the durable outbox', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const original = f.start(async () => ({ ...outcome, feedbackPath: 'records/feedback.md', branchIssues: { b1: '补好渡口入口' } }))
  await original.team.start()
  await original.team.fork('a1', '船夫')
  await submitAndReview(original.team, 'b1')
  original.host.sendDurable = async (member, text, wake, signal) => {
    const pending = f.saved().outbox as Array<{ memberId: string; text: string }>
    assert.ok(pending.some(entry => entry.memberId === member.id && entry.text === text))
    assert.equal(wake, true)
    original.host.deliver(member, text)
    await hold(signal)
  }
  original.team.requestReview()
  await until(() => original.host.heard('a1').some(text => text.includes('records/feedback.md')))
  assert.equal(f.saved().outbox.length, 2)
  assert.equal(f.saved().queue.length, 0)
  const restarted = f.start()
  await restarted.team.start()
  assert.match(restarted.host.heard('a1')[0]!, /records\/feedback.md/)
  assert.match(restarted.host.heard('b1')[0]!, /补好渡口入口/)
  assert.deepEqual(f.saved().outbox, [])
})

test('restart from handback recounts rules and delivers the saved outcome without rerunning review', async t => {
  const f = fixture(t, { reviewEveryRules: 10 })
  const original = f.start(async () => ({ ...outcome, feedbackPath: 'records/handback.md' }), undefined, true)
  await original.team.start()
  await original.team.checkNow()
  let checkingHandback = false
  f.controlChecks(async signal => {
    if (original.team.status().phase === 'handback') {
      checkingHandback = true
      await hold(signal)
    }
  })
  original.team.requestReview()
  await until(() => checkingHandback)
  let rerun = 0
  const restored = f.start(async () => { rerun++; return outcome }, undefined, true)
  assert.equal(restored.team.status().phase, 'handback')
  f.controlChecks(async () => {})
  f.counts(143)
  await restored.team.start()
  await until(() => restored.team.status().phase === 'generating')
  assert.equal(rerun, 0)
  assert.equal(f.saved().review.ruleBase, 143)
  assert.match(restored.host.heard('a1')[0]!, /records\/handback.md/)
})

test('a stopped run cannot finish its settling check after an immediate start', async t => {
  const f = fixture(t)
  const baselines: Array<number | null | undefined> = []
  const { team } = f.start(async request => { baselines.push(request.baseline?.counted); return outcome }, undefined, true)
  await team.start()
  await team.checkNow()
  const gates: Array<{ signal: AbortSignal; release(): void }> = []
  f.controlChecks(signal => new Promise<void>(resolve => gates.push({ signal, release: resolve })))
  team.requestReview()
  try {
    await until(() => gates.length === 1)
    team.stop()
    const start = team.start()
    f.counts(120)
    assert.equal(gates[0]!.signal.aborted, true)
    gates[0]!.release()
    await start
    await until(() => gates.length === 2)
    assert.deepEqual(baselines, [])
    assert.equal(team.status().phase, 'settling')
    f.controlChecks(async () => {})
    gates[1]!.release()
    await until(() => team.status().phase === 'generating')
    assert.deepEqual(baselines, [120])
  } finally {
    for (const gate of gates) gate.release()
  }
})

test('handback delivers feedback and returns to generation before stopping at maxRules', async t => {
  const f = fixture(t, { maxRules: 120 })
  const { team, host } = f.start(async () => {
    f.counts(120)
    return { ...outcome, merged: true, feedbackPath: 'records/limit-feedback.md' }
  }, undefined, true)
  await team.start()
  await team.checkNow()
  team.requestReview()
  await until(() => !team.isRunning)
  assert.equal(team.status().phase, 'generating')
  assert.match(team.status().reason!, /有效规则 120 条/)
  assert.ok(host.notes.some(([id, text]) => id === 'a1' && text.includes('records/limit-feedback.md')))
  assert.equal(f.saved().review.ruleBase, 120)
  assert.deepEqual(f.saved().outbox, [])
})

test('invalid rule counts do not seed or trigger review and unmerged handback takes a fresh baseline', async t => {
  const f = fixture(t, { reviewEveryRules: 10 })
  f.counts(null)
  const { team } = f.start(async () => { f.counts(137); return outcome }, undefined, true)
  await team.start()
  await team.checkNow()
  assert.equal(f.saved().review.ruleBase, null)
  assert.equal(team.status().reviewRulesLeft, null)
  f.counts(100)
  await team.checkNow()
  assert.equal(team.status().round, 0)
  assert.equal(team.status().reviewRulesLeft, 10)
  team.requestReview()
  await until(() => team.status().phase === 'generating')
  assert.equal(f.saved().review.ruleBase, 137)
  f.counts(null)
  await team.checkNow()
  assert.equal(f.saved().review.ruleBase, 137)
  assert.equal(team.status().reviewRulesLeft, null)
  assert.equal(team.status().round, 1)
})

test('restart keeps the rule baseline, the review phase and the same round number', async t => {
  const f = fixture(t, { reviewEveryRules: 10 })
  const original = f.start(async () => outcome, undefined, true)
  await original.team.start()
  f.counts(103)
  await original.team.checkNow()
  const calls: ReviewRequest[] = []
  const running = f.start(async request => { calls.push(request); await hold(request.signal); return outcome }, undefined, true)
  assert.equal(running.team.shouldResume, true)
  assert.equal(running.team.status().reviewRulesLeft, 7)
  await running.team.start()
  running.team.requestReview()
  await until(() => calls.length === 1)
  const restarted = f.start(async request => { calls.push(request); return outcome }, undefined, true)
  assert.equal(restarted.team.status().phase, 'reviewing')
  assert.equal(restarted.team.status().round, 1)
  await restarted.team.start()
  await until(() => restarted.team.status().phase === 'generating')
  assert.equal(calls[0]!.signal.aborted, true)
  assert.equal(calls[1]!.round, 1)
  assert.deepEqual(calls[0]!.baseline, calls[1]!.baseline)
  assert.equal(restarted.host.heard('a1').length, 1)
  assert.equal(restarted.team.status().reviewRulesLeft, 10)
})

test('the run time limit cancels a review and the next start resumes that round', async t => {
  const f = fixture(t, { maxHours: 1, stallMinutes: 1 })
  const calls: ReviewRequest[] = []
  const { team, host } = f.start(async request => {
    calls.push(request)
    if (calls.length === 1) await hold(request.signal)
    return outcome
  })
  await team.start()
  const began = Date.parse(team.status().startedAt!)
  await team.checkLimits(began)
  team.requestReview()
  await until(() => calls.length === 1)
  await team.checkLimits(began + 120_000)
  assert.equal(team.isRunning, true)
  await team.checkLimits(began + 3_600_000)
  assert.equal(team.isRunning, false)
  assert.equal(calls[0]!.signal.aborted, true)
  assert.equal(team.status().phase, 'reviewing')
  assert.equal(host.heard('a1').length, 1)
  await team.start()
  await until(() => team.status().phase === 'generating')
  assert.deepEqual(calls.map(request => request.round), [1, 1])
})

test('an expired saved run stops before reviving or waking any member', async t => {
  const f = fixture(t, { maxHours: 1 })
  const original = f.start()
  await original.team.start()
  original.team.dispose()
  const saved = f.saved()
  saved.runStartedAt = Date.now() - 3_600_000
  writeFileSync(join(f.options.dir, 'state.json'), JSON.stringify(saved))
  const host = new Host()
  host.revive = async () => { assert.fail('an expired run must not revive members') }
  // Open the persisted run without invoking the fixture's disposal again.
  const restored = new Team(f.options, host, model)
  try {
    await restored.start()
    assert.equal(restored.isRunning, false)
    assert.match(restored.status().reason!, /这次运行满/)
    assert.deepEqual(host.delivered, [])
  } finally { restored.dispose() }
})

test('forks have separate sessions, branch numbers, decisions and journals and cannot fork again', async t => {
  const f = fixture(t)
  const { team, host } = f.start()
  await team.start()
  assert.match(await team.fork('a1', '失落的手铃'), /b1/)
  assert.match(await team.fork('a2', '山里的风'), /b2/)
  assert.match(await team.fork('b1', '再写一条'), /不能再分身/)
  assert.deepEqual(host.forks, [['session-a1', 'b1'], ['session-a2', 'b2']])
  assert.match(team.list('a1'), /b1.*a1 的分身.*支线 b1：失落的手铃/)
  assert.match(charter('b1', 'a1'), /拓展世界观或地图时，先用 team_tell 和其他成员商量。$/)
  assert.match(await team.look('a3', 'b2'), /a2 的分身.*支线 b2/)
  assert.match(host.heard('b1')[0]!, /^【系统】.*到刚才那一刻为止的全部经历/)
  assert.ok(host.notes.some(([id, note]) => id === 'a3' && note.includes('a1 分出了一个分身 b1')))
  for (const dir of ['decisions', 'journal']) assert.ok(existsSync(join(f.options.workDir, 'records', dir, 'b1.md')))
  assert.match(f.branches(), /\| b1 \| b1 \| a1 \| 失落的手铃 .+在写/)
})

test('a new peer gets an independent history and its first assignment survives a failed delivery and restart', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const { team, host } = f.start()
  await team.start()
  team.onEvent('session-a1', { seq: 1, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '邀请者的私下构思' }] } } })
  host.sendDurable = async () => { throw new Error('offline') }
  assert.match(await team.createPeer('a1', '写河对岸的村子'), /a2 已加入/)
  const peer = team.memberOfSession('session-a2')!
  assert.ok(peer && !peer.parent && !peer.branch)
  assert.deepEqual(host.forks, [])
  assert.doesNotMatch(await team.look('a1', 'a2'), /私下构思/)
  for (const dir of ['decisions', 'journal']) assert.ok(existsSync(join(f.options.workDir, 'records', dir, 'a2.md')))
  assert.equal(f.saved().outbox[0].memberId, 'a2')
  team.stop()
  const restored = f.start()
  await restored.team.start()
  assert.equal(restored.host.heard('a2').length, 1)
  assert.match(restored.host.heard('a2')[0]!, /a1 邀请[\s\S]*写河对岸的村子/)
  assert.deepEqual(f.saved().outbox, [])
  assert.match(await restored.team.fork('a2', '旧船'), /b1/)
  assert.match(await restored.team.createPeer('b1', '另开一线'), /只有正式成员/)
})

test('an in-flight peer shares a slot with forks and a stopped run cannot admit a late session', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 2 })
  const { team, host } = f.start()
  await team.start()
  let resolveSession!: (id: string) => void
  host.create = () => new Promise<string>(resolve => { resolveSession = resolve })
  const pending = team.createPeer('a1', '写河对岸')
  assert.match(await team.fork('a1', '河边的小事'), /已经满了/)
  assert.match(await team.createPeer('a1', '写山里'), /名额已满/)
  team.stop()
  assert.match(await pending, /中断/)
  await team.start()
  resolveSession('late-peer-session')
  await Promise.resolve()
  assert.equal(team.memberOfSession('late-peer-session'), undefined)
  assert.deepEqual(team.roster().map(member => member.id), ['a1'])
  host.create = async id => `session-${id}`
  assert.match(await team.createPeer('a1', '写山里'), /a3 已加入/)
})

test('a fork handles its own playtest report before submitting to the independent branch reviewer', async t => {
  const f = fixture(t)
  const release = Promise.withResolvers<void>()
  const host = Object.assign(new Host(), { playtest: () => release.promise })
  const { team } = f.start(undefined, host)
  await team.start()
  await team.fork('a1', '旧铃')
  await team.fork('a1', '渡船')
  host.states.set('b1', 'working')
  team.playtest('b1', '看看旧铃', 2)
  try {
    assert.match(await team.rest('b1', submission, signal()), /支线还未送验/)
    assert.equal(host.requests.length, 0)
    await submitAndReview(team, 'b2')
  } finally { release.resolve() }
  await until(() => team.status().playtestsInProgress === 0)
  const report = host.heard('b1').find(text => text.startsWith('【试玩 对你说】'))!
  assert.match(report, /2 位玩家/)
  assert.match(await team.rest('b1', submission, signal()), /支线还未送验/)
  team.onEvent('session-b1', { type: 'user/message', seq: 10, data: { content: report } })
  assert.equal(await team.rest('b1', submission, signal()), submitted)
  assert.match(team.playtest('b1'), /现在不能用/)
  await waitForBranchReview(team, 'b1')
  assert.equal(host.requests.length, 2)
})

test('team_rest shares only the submission and reviews a filtered world snapshot', async t => {
  const f = fixture(t, { branchReviewer: { provider: 'fixture', model: 'branch-model', effort: 'low' } })
  const { team, host } = f.start()
  await team.start()
  for (const path of ['data/light', 'node_modules', '.git', 'story']) {
    const dir = join(f.options.workDir, path)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'test.txt'), '副本内容')
  }
  await team.fork('a1', '这是作者的私下构思')
  host.review = async request => {
    assert.equal(basename(request.dir), '1')
    assert.ok(existsSync(join(request.dir, 'player')))
    assert.ok(existsSync(join(request.dir, 'world', 'story', 'test.txt')))
    for (const path of ['data/light', 'node_modules', '.git']) assert.equal(existsSync(join(request.dir, 'world', path)), false)
    assert.match(request.prompt, /去渡口找船夫问旧铃/)
    assert.match(request.prompt, /bench start --world \.\.\/world/)
    assert.doesNotMatch(request.prompt, /私下构思|影响落在|支线 b1/)
    assert.deepEqual(request.model, f.options.branchReviewer)
    finish(request)
  }
  assert.match(await team.rest('a1', submission, signal()), /只有分身/)
  assert.match(await team.rest('b1', { ...submission, destination: '以后影响主线' }, signal()), /还要写清影响/)
  assert.equal(await team.rest('b1', submission, AbortSignal.abort()), BRANCH_TEXT.unavailable)
  assert.deepEqual(team.status().queue, [])
  assert.deepEqual(host.requests, [])
  await submitAndReview(team, 'b1')
  assert.equal(host.requests.length, 1)
  assert.equal(member(team, 'b1').branchConclusion, 'passed')
  assert.match(f.branches(), /独立.*去渡口找船夫问旧铃.*渡口、船夫、旧铃.*待机.*通过/)
})

test('failed verdict notes return to the fork and the third consecutive failure puts it to rest', async t => {
  const f = fixture(t)
  const { team, host } = f.start()
  host.review = async request => { finish(request, fail) }
  await team.start()
  await team.fork('a1', '丢失的旧铃')
  host.delivered.length = 0
  for (let i = 0; i < 2; i++) {
    await submitAndReview(team, 'b1')
    assert.equal(member(team, 'b1').resting, false)
  }
  await submitAndReview(team, 'b1')
  assert.equal(member(team, 'b1').resting, true)
  assert.equal(member(team, 'b1').branch?.state, 'failed')
  assert.equal(host.requests.length, 3)
  const feedback = restRecovered(restFailed(fail.notes))
  assert.deepEqual(host.heard('b1'), [feedback, feedback])
  assert.deepEqual(host.notes.filter(([id]) => id === 'b1'), [])
  assert.match(f.branches(), /没过审.*未通过.*船夫只会/)
})

test('missing, malformed and timed-out verdicts each get one retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.after(() => t.mock.timers.reset())
  const f = fixture(t, { branchReviewMinutes: 0.006 })
  const { team, host } = f.start()
  await team.start()
  await team.fork('a1', '一枚旧铃')
  host.delivered.length = 0
  host.review = async request => {
    if (host.requests.length === 2) writeFileSync(join(request.dir, 'verdict.json'), '{broken')
  }
  await submitAndReview(team, 'b1')
  assert.equal(member(team, 'b1').branchConclusion, 'unavailable')
  assert.equal(host.requests.length, 2)
  assert.match(f.branches(), /没查成/)
  assert.deepEqual(host.heard('b1'), [])
  assert.deepEqual(host.notes.filter(([id]) => id === 'b1'), [])
  team.tell('a2', 'b1', '请看看旧铃')
  host.review = async request => {
    if (host.requests.length === 3) {
      const timedOut = hold(request.signal)
      t.mock.timers.tick(f.options.branchReviewMinutes * 60_000)
      await timedOut
    } else finish(request, fail)
  }
  await submitAndReview(team, 'b1')
  assert.equal(host.requests.length, 4)
  assert.equal(host.requests[2]!.signal.aborted, true)
  assert.equal(member(team, 'b1').resting, false)
})

test('an unavailable verdict clears prior rejections and a duplicate pending rest does not start another reviewer', async t => {
  const f = fixture(t)
  const { team, host } = f.start()
  await team.start()
  await team.fork('a1', '船夫')
  let release!: () => void
  host.review = request => new Promise<void>(resolve => { release = () => { finish(request, fail); resolve() } })
  assert.equal(await team.rest('b1', submission, signal()), submitted)
  await until(() => !!release)
  assert.match(await team.rest('b1', submission, signal()), /现在不能用/)
  assert.equal(host.requests.length, 1)
  release()
  await waitForBranchReview(team, 'b1')
  assert.equal(member(team, 'b1').branchConclusion, 'failed')
  host.review = async request => { finish(request, fail) }
  await submitAndReview(team, 'b1')
  assert.equal(f.saved().branchProgress.b1.rejected, 2)
  host.review = async () => {}
  await submitAndReview(team, 'b1')
  assert.equal(member(team, 'b1').branchConclusion, 'unavailable')
  assert.match(f.branches(), /没查成（本次未确认走完）/)
  assert.equal(f.saved().branchProgress.b1.rejected, 0)
  team.tell('a1', 'b1', '再看一次')
  host.review = async request => { finish(request, fail) }
  await submitAndReview(team, 'b1')
  assert.equal(member(team, 'b1').resting, false)
})

test('rest submission returns while review is running and blocks the next member step', async t => {
  const { team, host } = fixture(t).start()
  await team.start()
  await team.fork('a1', '旧铃')
  host.review = request => hold(request.signal)

  let reply: string | undefined
  void team.rest('b1', submission, signal()).then(text => { reply = text })
  await until(() => host.requests.length === 1)

  assert.equal(team.canStep('session-b1'), false)
  assert.equal(member(team, 'b1').branchConclusion, null)
  assert.equal(reply, submitted)
})

test('rest submission survives tool signal abort and records the verdict', async t => {
  const f = fixture(t)
  const { team, host } = f.start()
  await team.start()
  await team.fork('a1', '旧铃')
  const release = Promise.withResolvers<void>()
  host.review = async request => {
    await release.promise
    request.signal.throwIfAborted()
    finish(request)
  }

  const tool = new AbortController()
  void team.rest('b1', submission, tool.signal)
  await until(() => host.requests.length === 1)
  tool.abort()
  release.resolve()
  await until(() => team.status().queue.length === 0)

  assert.equal(host.requests[0]!.signal.aborted, false)
  assert.deepEqual(f.saved().members.find((entry: Member) => entry.id === 'b1').branch.verdict, pass)
  assert.match(f.branches(), /待机.*通过/)
})

test('a failed rest submission wakes the fork with the review notes', async t => {
  const { team, host } = fixture(t).start()
  await team.start()
  await team.fork('a1', '旧铃')
  host.delivered.length = 0
  host.review = async request => { finish(request, fail) }

  await team.rest('b1', submission, signal())
  await until(() => team.status().queue.length === 0)

  assert.equal(team.canStep('session-b1'), true)
  assert.deepEqual(host.heard('b1'), [restRecovered(restFailed(fail.notes))])
  assert.deepEqual(host.notes.filter(([id]) => id === 'b1'), [])
})

test('a passing rest submission resumed from the queue leaves the resting fork inbox empty', async t => {
  const f = fixture(t)
  const original = f.start()
  await original.team.start()
  await original.team.fork('a1', '旧铃')
  original.host.review = request => hold(request.signal)
  void original.team.rest('b1', submission, signal())
  await until(() => original.host.requests.length === 1)

  const restored = f.start()
  await restored.team.start()
  await until(() => member(restored.team, 'b1').resting)

  assert.equal(member(restored.team, 'b1').branchConclusion, 'passed')
  assert.deepEqual(restored.host.heard('b1'), [])
  assert.deepEqual(restored.host.notes.filter(([id]) => id === 'b1'), [])
})

test('an unexpected branch review error withdraws the submission and wakes the fork exactly once', async t => {
  const { team, host } = fixture(t).start()
  await team.start()
  await team.fork('a1', '旧铃')
  host.delivered.length = 0
  const persistence = team as unknown as { save(): void }
  const save = persistence.save.bind(team)
  let saves = 0
  t.mock.method(persistence, 'save', () => {
    // The submission saves its queue entry first. Fail the review's initial attempt save.
    if (++saves === 2) throw new Error('review attempt could not be saved')
    save()
  })

  await team.rest('b1', submission, signal())
  await until(() => team.status().queue.length === 0)

  assert.equal(member(team, 'b1').branchConclusion, null)
  assert.equal(team.canStep('session-b1'), true)
  assert.deepEqual(host.heard('b1'), [restRecovered(BRANCH_TEXT.resubmit)])
  assert.deepEqual(host.notes.filter(([id]) => id === 'b1'), [])
})

test('a submitted fork whose turn is still finishing stays out of a round that starts', async t => {
  const { team, host } = fixture(t).start(async () => outcome)
  await team.start()
  await team.fork('a1', '旧铃')
  host.review = request => hold(request.signal)
  host.states.set('b1', 'working')
  assert.equal(await team.rest('b1', submission, signal()), submitted)
  await until(() => host.requests.length === 1)
  host.delivered.length = 0
  assert.equal(team.requestReview(), true)
  assert.equal(team.status().phase, 'settling')
  assert.equal(team.canStep('session-b1'), false)
  assert.deepEqual(host.heard('b1'), [])
})

test('a fork created during another fork review leaves nothing in the waiting fork inbox', async t => {
  const { team, host } = fixture(t).start()
  await team.start()
  await team.fork('a1', '旧铃')
  host.review = request => hold(request.signal)
  assert.equal(await team.rest('b1', submission, signal()), submitted)
  await until(() => host.requests.length === 1)
  host.notes.length = 0
  await team.fork('a1', '面包')
  assert.ok(host.notes.some(([id]) => id === 'a2'))
  assert.deepEqual(host.notes.filter(([id]) => id === 'b1'), [])
})

test('a restored branch review takes the free slot before an older wake request', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 2 })
  const first = f.start()
  await first.team.start()
  await first.team.fork('a1', '旧铃')
  await submitAndReview(first.team, 'b1')
  await first.team.fork('a1', '面包')
  assert.match(first.team.tell('a1', 'b1', '请回来看旧铃'), /等有空位/)
  first.host.review = request => hold(request.signal)
  assert.equal(await first.team.rest('b2', submission, signal()), submitted)
  await until(() => first.host.requests.length === 2)
  assert.deepEqual(first.team.status().queue.map(entry => [entry.memberId, entry.kind]), [['b1', 'wake'], ['b2', 'branchReview']])

  const resumed = f.start()
  resumed.host.review = request => hold(request.signal)
  await resumed.team.start()
  await until(() => resumed.host.requests.length === 1)
  assert.equal(resumed.team.status().awake, 2)
  assert.deepEqual(resumed.team.status().queue.map(entry => [entry.memberId, entry.active]), [['b1', false], ['b2', true]])
  assert.deepEqual(resumed.host.heard('b1'), [])
})

test('resume skips staged broadcasts to resting forks and still delivers their other notes', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const { team } = f.start()
  await team.start()
  await team.fork('a1', '渡口')
  await submitAndReview(team, 'b1')
  assert.match(team.tell('a1', 'all', '去渡口看看'), /没有其他醒着的成员/)
  team.stop()
  team.dispose()
  const saved = f.saved()
  const broadcast = '【主人 对所有人说】\n去渡口看看'
  const note = '【系统】已记录这次试玩'
  saved.outbox = [{ memberId: 'a1', text: broadcast, wake: false },
    { memberId: 'b1', text: broadcast, wake: false }, { memberId: 'b1', text: note, wake: false }]
  writeFileSync(join(f.options.dir, 'state.json'), JSON.stringify(saved))
  const restored = f.start()
  await restored.team.start()
  assert.deepEqual(restored.host.notes, [['a1', broadcast], ['b1', note]])
  assert.deepEqual(restored.host.heard('b1'), [])
  assert.deepEqual(f.saved().outbox, [])
})

test('resting forks ignore nudges, checks, LIGHT, settle and broadcasts; direct and owner prompts wake them', async t => {
  const f = fixture(t, { lightEveryRules: 2, nudgeSeconds: 0.01, nudgeMaxSeconds: 0.01 })
  const { team, host } = f.start(async () => outcome, undefined, true)
  await team.start()
  await team.fork('a1', '丢失的旧铃')
  await submitAndReview(team, 'b1')
  host.delivered.length = 0
  host.notes.length = 0
  team.onState('session-b1', 'idle')
  assert.equal(team.canStep('session-b1'), false)
  await sleep(40)
  f.counts(120, false)
  await team.checkNow()
  assert.ok(host.heard('a1').some(text => text.includes('LIGHT')))
  assert.ok(host.heard('a1').some(text => text.includes('records/checks.md')))
  const receipt = team.tell('a1', 'all', '去渡口看看')
  assert.doesNotMatch(receipt, /b1/)
  assert.ok(host.heard('a2').includes('【a1 对所有人说】\n去渡口看看'))
  host.states.set('b1', 'working')
  team.requestReview()
  host.states.set('b1', 'idle')
  team.onState('session-b1', 'idle')
  await until(() => team.status().phase === 'generating')
  assert.deepEqual(host.heard('b1'), [])
  assert.deepEqual(host.notes.filter(([id]) => id === 'b1'), [])
  assert.match(team.list('a1'), /b1｜在休息/)
  assert.match(await team.look('a1', 'b1'), /b1：在休息/)
  team.tell('a1', 'b1', '直接找你')
  assert.match(host.heard('b1').at(-1)!, /直接找你/)
  assert.match(f.branches(), /被叫起/)
  await submitAndReview(team, 'b1')
  assert.equal(team.canStep('session-b1'), false)
  team.onOwnerMessage('session-b1')
  assert.equal(team.canStep('session-b1'), true)
  assert.equal(member(team, 'b1').resting, false)
  assert.match(f.branches(), /被叫起/)
})

for (const verdict of [pass, fail]) {
  test(`messages during branch review wait for its ${verdict.pass ? 'passing' : 'failing'} verdict`, async t => {
    const f = fixture(t, { initialAgents: 1, maxAwake: verdict.pass ? 3 : 2 })
    const { team, host } = f.start()
    await team.start()
    await team.fork('a1', '旧铃')
    const release = Promise.withResolvers<void>()
    host.review = async request => { await release.promise; finish(request, verdict) }
    assert.equal(await team.rest('b1', submission, signal()), submitted)
    await until(() => host.requests.length === 1)
    host.delivered.length = 0
    try {
      assert.match(team.tell('a1', 'all', '全队公告'), /没有其他醒着的成员/)
      assert.match(team.tell('a1', 'b1', '查旧铃'), /试玩结束后/)
      team.onOwnerMessage('session-b1')
      await team.createPeer('a1', '写山路')
      assert.equal(team.canStep('session-b1'), false)
      assert.deepEqual(host.heard('b1'), [])
      const wake = f.saved().queue.at(-1)
      assert.deepEqual(wake, { kind: 'wake', memberId: 'b1', messages: ['【a1 对你说】\n查旧铃'], owner: true })
    } finally { release.resolve() }
    await until(() => team.status().queue.length === 0)
    assert.equal(team.canStep('session-b1'), true)
    assert.deepEqual(host.heard('b1'), [
      ...(verdict.pass ? [] : [restRecovered(restFailed(verdict.notes))]),
      '【a1 对你说】\n查旧铃',
    ])
    assert.equal(member(team, 'b1').branchConclusion, verdict.pass ? 'passed' : 'failed')
  })
}

test('a full team lends the submitting fork slot to its reviewer and returns it on failure', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 2 })
  const { team, host } = f.start()
  await team.start()
  await team.fork('a1', '旧铃')
  await submitAndReview(team, 'b1')
  await team.fork('a1', '面包')
  assert.equal(team.status().awake, 2)
  assert.match(team.tell('a1', 'b1', '请回来看旧铃'), /等有空位/)

  host.review = async request => { finish(request, fail) }
  await submitAndReview(team, 'b2')
  assert.equal(host.requests.length, 2)
  assert.equal(team.status().awake, 2)
  assert.equal(member(team, 'b2').resting, false)
  assert.equal(team.canStep('session-b2'), true)
  assert.deepEqual(team.status().queue.map(entry => entry.memberId), ['b1'])

  host.review = async request => { finish(request) }
  await submitAndReview(team, 'b2')
  await until(() => team.status().queue.length === 0)
  assert.equal(team.status().awake, 2)
  assert.equal(member(team, 'b2').resting, true)
  assert.match(host.heard('b1').at(-1)!, /请回来看旧铃/)
})

test('capacity refuses forks and runs restored branch reviews and wake requests in order', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 4 })
  const first = f.start()
  await first.team.start()
  await first.team.fork('a1', '旧铃')
  await submitAndReview(first.team, 'b1')
  await first.team.fork('a1', '面包')
  await first.team.fork('a1', '船')
  await first.team.fork('a1', '山路')
  first.host.review = request => hold(request.signal)
  assert.equal(await first.team.rest('b2', submission, signal()), submitted)
  await until(() => first.host.requests.length === 2)
  assert.equal(first.team.status().awake, 4)
  assert.match(await first.team.fork('a1', '满了'), /已经满了，没有分/)
  assert.equal(await first.team.rest('b3', { ...submission, entry: '登船' }, signal()), submitted)
  await until(() => first.host.requests.length === 3)
  assert.match(first.team.tell('a1', 'b1', '请回来看一下旧铃'), /等有空位/)
  assert.match(f.branches(), /登船.*在写/)
  assert.deepEqual(first.team.status().queue.map(entry => [entry.memberId, entry.kind, entry.active]),
    [['b2', 'branchReview', true], ['b3', 'branchReview', true], ['b1', 'wake', false]])
  const resumed = f.start()
  assert.equal(resumed.team.status().awake, 2)
  assert.deepEqual(resumed.team.status().queue.map(entry => [entry.memberId, entry.kind, entry.active]),
    [['b2', 'branchReview', false], ['b3', 'branchReview', false], ['b1', 'wake', false]])
  f.options.maxAwake = 3
  let releaseFirst: (() => void) | undefined
  resumed.host.review = async request => {
    if (basename(join(request.dir, '..')) === 'b2') {
      await new Promise<void>((resolve, reject) => {
        releaseFirst = resolve
        request.signal.addEventListener('abort', () => reject(request.signal.reason), { once: true })
      })
    }
    finish(request)
  }
  await resumed.team.start()
  await until(() => releaseFirst !== undefined)
  assert.equal(resumed.team.status().awake, 3)
  assert.deepEqual(resumed.team.status().queue.map(entry => [entry.memberId, entry.active]),
    [['b2', true], ['b3', false], ['b1', false]])
  releaseFirst!()
  await until(() => resumed.team.status().queue.length === 0)
  assert.deepEqual(resumed.host.requests.map(request => basename(join(request.dir, '..'))), ['b2', 'b3'])
  assert.equal(basename(resumed.host.requests[0]!.dir), '2')
  assert.match(resumed.host.heard('b1').at(-1)!, /请回来看一下旧铃/)
  assert.equal(member(resumed.team, 'b2').resting, true)
  assert.equal(member(resumed.team, 'b3').resting, true)
})

test('starting the team after a locked rollback resumes the same round and hands back its existing feedback', async t => {
  const f = fixture(t)
  const rounds: number[] = []
  const result = { ...outcome, feedbackPath: 'records/review-locked-r1.md' }
  const runner: ReviewRunner = async ({ round }) => {
    rounds.push(round)
    return rounds.length === 1 ? { ...result, mergeError: ['EPERM'], rollbackPending: true } : result
  }
  const first = f.start(runner)
  await first.team.start()
  first.team.requestReview()
  await until(() => !first.team.isRunning)
  assert.equal(first.team.status().phase, 'reviewing')
  assert.equal(first.team.status().lastReview?.result?.feedbackPath, result.feedbackPath)
  const next = f.start(runner)
  await next.team.start()
  await until(() => next.team.status().phase === 'generating')
  assert.deepEqual(rounds, [1, 1])
  assert.match(next.host.heard('a1').at(-1)!, /records\/review-locked-r1\.md/)
})

test('owner abort delivers the unmerged playtest feedback in the team handback', async t => {
  const f = fixture(t)
  let entered = false
  const { team, host } = f.start(async ({ signal }) => {
    entered = true
    await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }))
    assert.equal(signal.reason, REVIEW_CANCELLED)
    return { ...outcome, gate: { passed: false, reasons: ['中止'] }, feedbackPath: 'records/review-frozen-r1.md' }
  })
  await team.start()
  team.requestReview()
  await until(() => entered)
  team.abortReview()
  await until(() => team.status().phase === 'generating')
  assert.equal(team.status().lastReview?.aborted, true)
  assert.equal(team.status().lastReview?.result?.feedbackPath, 'records/review-frozen-r1.md')
  assert.match(host.heard('a1').at(-1)!, /records\/review-frozen-r1\.md/)
})
