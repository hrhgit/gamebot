/*
 * 验证队伍审查、支线验收队列、成员分工、压缩和反馈交回。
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
import { DEFAULT_TEAM_OPTIONS, Team } from '../src/team/index.ts'
import { BRANCH_TEXT } from '../src/team/prompts.ts'
import type {
  BranchReviewRequest, BranchSubmission, BranchVerdict, Member, MemberState, ReviewRequest, ReviewResult,
  ReviewRunner, TeamHost, TeamOptions,
} from '../src/team/index.ts'
import type { RunCheckProcess } from '../src/team/checks.ts'

const submission = {
  title: '作者的私下构思', entry: '去渡口找船夫问旧铃', destination: '独立', involves: '渡口、船夫、旧铃',
  length: '短支线', route: '单线到底', pacing: '一次处理完', aftermath: '当场收束',
} satisfies BranchSubmission & { title: string; branchId?: string }
const pass: BranchVerdict = { pass: true, walkable: true, complete: true, rich: true, notes: '把旧铃还给了船夫。' }
const fail: BranchVerdict = { ...pass, pass: false, rich: false, notes: '船夫只会重复同一句话。' }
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
  requests: BranchReviewRequest[] = []
  states = new Map<string, MemberState>()
  review: (request: BranchReviewRequest) => Promise<void> = async request => { finish(request) }
  sendDurable?: TeamHost['sendDurable']
  compact?: TeamHost['compact']
  release?: TeamHost['release']
  async create(id: string) { return `session-${id}` }
  async revive(_member: Member) { return true }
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

const branch = (team: Team, id: string) => team.status().branches.find(branch => branch.id === id)!
const waitForBranchReview = (team: Team, id: string) =>
  until(() => !team.status().queue.some(entry => entry.branchId === id))

async function submitAndReview(team: Team, author: string, id = 'b1', input: typeof submission & { branchId?: string } = submission) {
  assert.equal(team.submitBranch(author, input, signal()), BRANCH_TEXT.submitted(id))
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
  assert.equal(defaults.maxAwake, 20)
  assert.equal(defaults.branchReviewMinutes, 30)
  assert.deepEqual([defaults.maxPlaytestPlayers, defaults.playtestParallel, defaults.playtestMinutes, defaults.playtestPerHour], [3, 6, 25, 6])
  assert.equal(defaults.compactOnReview, true)
  assert.equal(defaults.compactIdleMinutes, 30)
  assert.equal(defaults.compactMinutes, 10)
  assert.equal(defaults.reviewCommit, true)
  const route = { provider: 'fixture', model: 'playtester', effort: 'medium' }
  assert.deepEqual(Config({ ...base, branchReviewer: route }).branchReviewer, route)
  assert.throws(() => Config({ ...base, branchReviewer: { model: 'playtester' } }), /branchReviewer/)
})

test('thirty minutes of continuous idle time compacts each idle member once', async t => {
  const start = Date.now()
  const delay = 30 * 60_000
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const f = fixture(t, { initialAgents: 2, stallMinutes: 0, maxHours: 0 })
  const host = new Host()
  const calls: string[] = []
  const finish = Promise.withResolvers<void>()
  host.compact = async m => { calls.push(m.id); await finish.promise }
  const { team } = f.start(undefined, host)
  await team.start()
  team.onState('session-a2', 'idle')
  host.states.set('a1', 'working')
  team.onState('session-a1', 'working')
  try {
    t.mock.timers.setTime(start + delay - 1)
    await team.checkLimits()
    assert.equal(calls.length, 0)
    t.mock.timers.setTime(start + delay)
    await team.checkLimits()
    await team.checkLimits()
    assert.deepEqual(calls, ['a2'])
    assert.match(team.tell('a1', 'a2', '看下渡口'), /压缩结束后投递/)
  } finally { finish.resolve() }
  await until(() => host.heard('a2').some(text => text.includes('看下渡口')))
  t.mock.timers.setTime(start + 2 * delay)
  await team.checkLimits()
  assert.deepEqual(calls, ['a2'])
  host.states.set('a1', 'idle')
  team.onState('session-a1', 'idle')
  t.mock.timers.setTime(start + 3 * delay)
  await team.checkLimits()
  await until(() => calls.includes('a1'))
  assert.deepEqual(calls, ['a2', 'a1'])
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
    await until(() => lifecycle.includes('release:a2'))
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

test('disabling review compaction still hands work back', async t => {
  const host = new Host()
  host.compact = async () => assert.fail('compaction is disabled')
  const { team } = fixture(t, { initialAgents: 1, compactOnReview: false }).start(async () => outcome, host)
  await team.start()
  assert.equal(team.requestReview(), true)
  await until(() => team.status().phase === 'generating')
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

test('an active branch review can finish while the team is settling', async t => {
  const f = fixture(t)
  const { promise, resolve } = Promise.withResolvers<void>()
  const host = new Host()
  host.review = async request => { await promise; finish(request) }
  const { team } = f.start(async request => {
    assert.equal(request.branches[0]?.conclusion, 'passed')
    return outcome
  }, host)
  await team.start()
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  await until(() => host.requests.length === 1)
  assert.equal(team.requestReview(), true)
  assert.equal(team.status().phase, 'settling')
  resolve()
  await until(() => team.status().phase === 'generating')
  assert.equal(team.status().lastReview?.result?.gate.passed, false)
  assert.ok(host.heard('a1').some(text => /支线 b1.*通过/.test(text)))
})

test('a settle deadline preserves the FIFO and waits for the cancelled reviewer to clean up', async t => {
  const f = fixture(t, { reviewSettleMinutes: 0, maxAwake: 4 })
  const host = new Host()
  const cleaned = Promise.withResolvers<void>()
  const cancelled = Promise.withResolvers<void>()
  host.review = async request => {
    if (host.requests.length === 1) {
      await hold(request.signal).catch(() => {})
      cancelled.resolve()
      await cleaned.promise
      return
    }
    finish(request)
  }
  const { team } = f.start(async () => outcome, host)
  await team.start()
  team.submitBranch('a1', submission, signal())
  team.submitBranch('a1', { ...submission, title: '渡船' }, signal())
  await until(() => host.requests.length === 1)
  host.states.set('a1', 'working')
  team.requestReview()
  await cancelled.promise
  assert.equal(team.status().phase, 'settling')
  assert.deepEqual(host.halted, ['a1'])
  assert.deepEqual(f.saved().queue.map((job: { branchId: string }) => job.branchId), ['b1', 'b2'])
  cleaned.resolve()
  await waitForBranchReview(team, 'b2')
  assert.deepEqual(host.requests.map(request => request.sessionTitle), ['b1 · 第 1 次试玩', 'b1 · 第 2 次试玩', 'b2 · 第 1 次试玩'])
})

test('restart during settling keeps pending submissions for handback', async t => {
  const f = fixture(t)
  const original = f.start(async () => outcome)
  await original.team.start()
  original.host.review = request => hold(request.signal)
  original.team.submitBranch('a1', submission, signal())
  await until(() => original.host.requests.length === 1)
  original.team.requestReview()
  const restored = f.start(async request => {
    assert.equal(request.round, 1)
    assert.deepEqual(request.branches.map(branch => branch.id), ['b1'])
    return outcome
  })
  assert.equal(restored.team.status().phase, 'settling')
  await restored.team.start()
  await waitForBranchReview(restored.team, 'b1')
  assert.deepEqual(restored.host.requests.map(request => request.sessionTitle), ['b1 · 第 2 次试玩'])
  assert.equal(branch(restored.team, 'b1').conclusion, 'passed')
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

test('handback routes branch feedback to its author and resets counts after merge', async t => {
  const f = fixture(t, { reviewEveryRules: 10 })
  const { team, host } = f.start(async request => {
    assert.deepEqual(request.branches.map(branch => [branch.id, branch.memberId, branch.conclusion]), [['b1', 'a1', 'passed'], ['b2', 'a3', 'passed']])
    assert.equal(request.workDir, f.options.workDir)
    assert.equal(request.teamDir, f.options.dir)
    f.counts(104)
    return { ...outcome, merged: true, feedbackPath: 'records/review-r1.md', branchIssues: { b1: '换路后找不到旧铃。' } }
  }, undefined, true)
  await team.start()
  await submitAndReview(team, 'a1')
  await submitAndReview(team, 'a3', 'b2', { ...submission, title: '面包' })
  host.delivered.length = 0
  team.requestReview()
  await until(() => team.status().phase === 'generating')
  assert.match(host.heard('a1')[0]!, /^【系统】.*records\/review-r1\.md/)
  assert.match(host.notes.find(([id]) => id === 'a1')?.[1] ?? '', /支线 b1.*\n\n换路后找不到旧铃。/)
  assert.equal(host.notes.some(([id]) => id === 'a3'), false)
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

test('restart resends unacknowledged feedback and branch issue messages from the durable outbox', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const original = f.start(async () => ({ ...outcome, feedbackPath: 'records/feedback.md', branchIssues: { b1: '补好渡口入口' } }))
  await original.team.start()
  await submitAndReview(original.team, 'a1')
  original.host.sendDurable = async (member, text, wake, signal) => {
    const pending = f.saved().outbox as Array<{ memberId: string; text: string }>
    assert.ok(pending.some(entry => entry.memberId === member.id && entry.text === text))
    assert.equal(wake, false)
    original.host.note(member, text)
    await hold(signal)
  }
  original.team.requestReview()
  await until(() => original.host.notes.some(([, text]) => text.includes('补好渡口入口')))
  assert.equal(f.saved().outbox.length, 2)
  assert.equal(f.saved().queue.length, 0)
  const restarted = f.start()
  await restarted.team.start()
  assert.match(restarted.host.heard('a1')[0]!, /records\/feedback.md/)
  assert.match(restarted.host.notes[0]![1], /补好渡口入口/)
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

test('a new peer gets an independent history and its character and brief survive restart', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const { team, host } = f.start()
  await team.start()
  team.onEvent('session-a1', { seq: 1, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '邀请者的私下构思' }] } } })
  host.sendDurable = async () => { throw new Error('offline') }
  assert.match(await team.createPeer('a1', '写河对岸的村子', ' 老船夫，负责往来渡口。 '), /a2 已加入/)
  const peer = team.memberOfSession('session-a2')!
  assert.equal(peer.character, '老船夫，负责往来渡口。')
  assert.match(team.list('a1'), /a2.*负责人物：老船夫/)
  assert.equal(member(team, 'a2').character, peer.character)
  assert.doesNotMatch(await team.look('a1', 'a2'), /私下构思/)
  for (const dir of ['decisions', 'journal']) assert.ok(existsSync(join(f.options.workDir, 'records', dir, 'a2.md')))
  assert.equal(f.saved().outbox[0].memberId, 'a2')
  team.stop()
  const restored = f.start()
  await restored.team.start()
  assert.equal(restored.host.heard('a2').length, 1)
  assert.match(restored.host.heard('a2')[0]!, /a1 邀请[\s\S]*负责人物：老船夫[\s\S]*写河对岸的村子/)
  assert.deepEqual(f.saved().outbox, [])
  assert.equal(member(restored.team, 'a2').character, peer.character)
  assert.match(await restored.team.createPeer('a2', '写旧船'), /a3 已加入/)
})

test('an in-flight invitation uses a member slot and a stopped run cannot admit a late session', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 2 })
  const { team, host } = f.start()
  await team.start()
  let resolveSession!: (id: string) => void
  host.create = () => new Promise<string>(resolve => { resolveSession = resolve })
  const pending = team.createPeer('a1', '写河对岸')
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

test('a member handles its own playtest report before submitting to the independent branch reviewer', async t => {
  const f = fixture(t)
  const release = Promise.withResolvers<void>()
  const host = Object.assign(new Host(), { playtest: () => release.promise })
  const { team } = f.start(undefined, host)
  await team.start()
  host.states.set('a1', 'working')
  team.playtest('a1', '看看旧铃', 2)
  try {
    assert.match(await team.submitBranch('a1', submission, signal()), /支线还未送验/)
    assert.equal(host.requests.length, 0)
    await submitAndReview(team, 'a2')
  } finally { release.resolve() }
  await until(() => team.status().playtestsInProgress === 0)
  const report = host.heard('a1').find(text => text.startsWith('【试玩 对你说】'))!
  assert.match(report, /2 位玩家/)
  assert.match(await team.submitBranch('a1', submission, signal()), /支线还未送验/)
  team.onEvent('session-a1', { type: 'user/message', seq: 10, data: { content: report } })
  assert.equal(await team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b2'))
  await waitForBranchReview(team, 'b2')
  assert.equal(host.requests.length, 2)
})

test('team_submit_branch shares only the submission and reviews a filtered world snapshot', async t => {
  const f = fixture(t, { branchReviewer: { provider: 'fixture', model: 'branch-model', effort: 'low' } })
  const { team, host } = f.start()
  await team.start()
  for (const path of ['data/light', 'node_modules', '.git', 'story']) {
    const dir = join(f.options.workDir, path)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'test.txt'), '副本内容')
  }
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
  assert.match(await team.submitBranch('a1', { ...submission, destination: '以后影响主线' }, signal()), /还要写明影响/)
  assert.equal(await team.submitBranch('a1', submission, AbortSignal.abort()), BRANCH_TEXT.unavailable)
  assert.deepEqual(team.status().queue, [])
  assert.deepEqual(host.requests, [])
  await submitAndReview(team, 'a1')
  assert.equal(host.requests.length, 1)
  assert.equal(branch(team, 'b1').conclusion, 'passed')
  assert.match(f.branches(), /独立.*去渡口找船夫问旧铃.*渡口、船夫、旧铃.*通过/)
})

test('a returned line can be revised and resubmitted with the same number', async t => {
  const f = fixture(t)
  const { team, host } = f.start()
  await team.start()
  host.review = async request => { finish(request, fail) }
  await submitAndReview(team, 'a1')
  assert.equal(branch(team, 'b1').conclusion, 'failed')
  assert.equal(host.heard('a1').filter(text => text.includes(fail.notes)).length, 1)
  assert.match(host.heard('a1').at(-1)!, /branchId: "b1"/)
  assert.match(team.submitBranch('a2', { ...submission, branchId: 'b1' }, signal()), /找不到你提交过/)
  host.review = async request => { finish(request) }
  await submitAndReview(team, 'a1', 'b1', { ...submission, branchId: 'b1', entry: '到渡口先听钟声' })
  assert.deepEqual(team.status().branches.map(({ id, attempts, conclusion }) => [id, attempts, conclusion]), [['b1', 2, 'passed']])
  assert.match(host.requests[1]!.prompt, /到渡口先听钟声/)
  assert.match(f.branches(), /b1.*a1.*到渡口先听钟声.*通过/)
  assert.ok(host.heard('a1').some(text => /支线 b1.*第 2 次试玩通过/.test(text)))
})

test('a full team queues both submissions and resumes them FIFO when a member slot opens', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 2 })
  const { team, host } = f.start()
  await team.start()
  host.states.set('a1', 'working')
  const caller = new AbortController()
  assert.equal(team.submitBranch('a1', submission, caller.signal), BRANCH_TEXT.submitted('b1'))
  caller.abort()
  assert.equal(team.submitBranch('a1', { ...submission, title: '渡船', entry: '上渡船' }, signal()), BRANCH_TEXT.submitted('b2'))
  assert.match(team.submitBranch('a1', { ...submission, branchId: 'b1' }, signal()), /已在等候或验收中/)
  assert.equal(team.canStep('session-a1'), true)
  assert.match(team.tell('主人', 'a1', '继续写河岸'), /下一步之前/)
  assert.match(await team.createPeer('a1', '河岸'), /名额已满/)
  assert.deepEqual(host.requests, [])
  const pending = [['b1', false], ['b2', false]]
  assert.deepEqual(team.status().queue.map(job => [job.branchId, job.active]), pending)
  team.stop()

  const restartedHost = new Host()
  restartedHost.revive = async member => member.id !== 'a2'
  const done = Promise.withResolvers<void>()
  restartedHost.review = async request => { await done.promise; finish(request) }
  const restarted = f.start(undefined, restartedHost)
  assert.deepEqual(restarted.team.status().queue.map(job => [job.branchId, job.active]), pending)
  await restarted.team.start()
  try {
    await until(() => restartedHost.requests.length === 1)
    assert.deepEqual(restarted.team.status().queue.map(job => [job.branchId, job.active]), [['b1', true], ['b2', false]])
    assert.equal(restarted.team.status().awake, 2)
    assert.match(await restarted.team.createPeer('a1', '河岸'), /名额已满/)
  } finally { done.resolve() }
  await waitForBranchReview(restarted.team, 'b2')
  assert.deepEqual(restartedHost.requests.map(request => request.sessionTitle), ['b1 · 第 1 次试玩', 'b2 · 第 1 次试玩'])
  assert.deepEqual(restarted.team.status().branches.map(({ memberId, conclusion }) => [memberId, conclusion]), [['a1', 'passed'], ['a1', 'passed']])
  assert.equal(restartedHost.heard('a1').filter(text => /支线 b[12].*通过/.test(text)).length, 2)
})

test('a missing session frees a full team slot during a run, while an idle session keeps it', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 2 })
  const { team, host } = f.start()
  await team.start()
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  await team.checkLimits()
  assert.equal(team.status().awake, 2)
  assert.equal(team.status().queue[0]?.active, false)
  assert.deepEqual(host.requests, [])

  host.states.set('a2', 'gone')
  await team.checkLimits()
  await waitForBranchReview(team, 'b1')
  assert.deepEqual(team.roster().map(member => member.id), ['a1'])
  assert.deepEqual(f.saved().members.map((member: Member) => member.id), ['a1'])
  assert.equal(branch(team, 'b1').conclusion, 'passed')
})

for (const inviterSurvives of [true, false]) test(
  inviterSurvives ? 'a departed author’s result goes to their inviter after restart' : 'a result with no surviving inviter is discarded once',
  async t => {
    const f = fixture(t, { initialAgents: 1, maxAwake: 3 })
    const original = f.start()
    await original.team.start()
    await original.team.createPeer('a1', '旧铃')
    await original.team.createPeer('a1', '河岸')
    assert.equal(original.team.submitBranch('a2', submission, signal()), BRANCH_TEXT.submitted('b1'))
    assert.equal(original.team.status().queue[0]?.active, false)
    original.team.stop()

    const restartHost = new Host()
    restartHost.revive = async member => member.id === 'a3' || (inviterSurvives && member.id === 'a1')
    restartHost.review = async request => { finish(request, fail) }
    const restored = f.start(undefined, restartHost)
    await restored.team.start()
    await waitForBranchReview(restored.team, 'b1')
    await restored.team.checkLimits()
    await restored.team.checkLimits()
    assert.match(f.branches(), /b1.*a2.*未通过/)
    assert.equal(branch(restored.team, 'b1').conclusion, 'failed')
    assert.deepEqual(f.saved().outbox, [])
    assert.deepEqual(restartHost.heard('a2'), [])
    const feedback = restartHost.heard('a1').filter(text => text.includes(fail.notes))
    assert.equal(feedback.length, inviterSurvives ? 1 : 0)
    if (inviterSurvives) assert.match(feedback[0]!, /a2.*b1/)
    else assert.equal(restored.team.status().log.filter(line => /discarded.*b1.*a2/.test(line)).length, 1)
  },
)

test('a quick restart counts the previous reviewer until its cleanup finishes', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 2 })
  const { team, host } = f.start()
  await team.start()
  const cleanup = Promise.withResolvers<void>()
  const cancelled = Promise.withResolvers<void>()
  host.review = async request => {
    if (host.requests.length > 1) { finish(request); return }
    await hold(request.signal).catch(() => {})
    cancelled.resolve()
    await cleanup.promise
  }
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  await until(() => host.requests.length === 1)
  try {
    team.stop()
    await cancelled.promise
    host.revive = async () => false
    f.options.initialAgents = 2
    await team.start()
    assert.deepEqual(team.roster().map(member => member.id), ['a2'])
    assert.equal(team.status().awake, 2)
  } finally { cleanup.resolve() }
  await waitForBranchReview(team, 'b1')
  assert.equal(branch(team, 'b1').conclusion, 'passed')
})

test('cancelling the submitting tool after play starts leaves the review and its delivery intact', async t => {
  const { team, host } = fixture(t).start()
  await team.start()
  const release = Promise.withResolvers<void>()
  host.review = async request => { await release.promise; finish(request) }
  const call = new AbortController()
  assert.equal(team.submitBranch('a1', submission, call.signal), BRANCH_TEXT.submitted('b1'))
  try {
    await until(() => host.requests.length === 1)
    call.abort()
    assert.equal(host.requests[0]!.signal.aborted, false)
  } finally { release.resolve() }
  await waitForBranchReview(team, 'b1')
  assert.equal(branch(team, 'b1').conclusion, 'passed')
  assert.equal(host.heard('a1').filter(text => /支线 b1.*通过/.test(text)).length, 1)
})

test('a second submission of an active branch keeps the original review', async t => {
  const { team, host } = fixture(t).start()
  await team.start()
  const release = Promise.withResolvers<void>()
  host.review = async request => { await release.promise; finish(request) }
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  try {
    await until(() => host.requests.length === 1)
    assert.equal(team.status().queue[0]?.active, true)
    assert.equal(team.submitBranch('a1', { ...submission, branchId: 'b1', entry: '另一个入口' }, signal()), BRANCH_TEXT.pending('b1'))
  } finally { release.resolve() }
  await waitForBranchReview(team, 'b1')
  assert.equal(host.requests.length, 1)
  assert.equal(branch(team, 'b1').submission.entry, submission.entry)
})

test('two spare slots admit two reviewers and a freed slot admits the next branch', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 3 })
  const { team, host } = f.start()
  await team.start()
  const second = Promise.withResolvers<void>()
  const first = Promise.withResolvers<void>()
  host.review = async request => {
    if (request.sessionTitle.startsWith('b1')) await first.promise
    if (request.sessionTitle.startsWith('b2')) await second.promise
    finish(request)
  }
  for (const title of ['钟', '船', '河']) team.submitBranch('a1', { ...submission, title }, signal())
  try {
    await until(() => host.requests.length === 2)
    assert.deepEqual(team.status().queue.map(job => [job.branchId, job.active]), [['b1', true], ['b2', true], ['b3', false]])
    second.resolve()
    await waitForBranchReview(team, 'b3')
    assert.equal(branch(team, 'b1').conclusion, undefined)
    assert.equal(branch(team, 'b2').conclusion, 'passed')
    assert.equal(branch(team, 'b3').conclusion, 'passed')
    assert.deepEqual(team.status().queue.map(job => job.branchId), ['b1'])
  } finally { first.resolve(); second.resolve() }
  await waitForBranchReview(team, 'b1')
})

test('missing, malformed and timed-out verdicts each get one retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.after(() => t.mock.timers.reset())
  const f = fixture(t, { branchReviewMinutes: 0.006 })
  const { team, host } = f.start()
  await team.start()
  host.review = async request => {
    if (host.requests.length === 2) writeFileSync(join(request.dir, 'verdict.json'), '{broken')
  }
  await submitAndReview(team, 'a1')
  assert.equal(branch(team, 'b1').conclusion, 'unavailable')
  assert.equal(host.requests.length, 2)
  assert.match(f.branches(), /没查成/)
  assert.equal(host.heard('a1').filter(text => /支线 b1.*没查成/.test(text)).length, 1)
  host.review = async request => {
    if (host.requests.length === 3) {
      const timedOut = hold(request.signal)
      t.mock.timers.tick(f.options.branchReviewMinutes * 60_000)
      await timedOut
    } else finish(request, fail)
  }
  await submitAndReview(team, 'a1', 'b1', { ...submission, branchId: 'b1' })
  assert.equal(host.requests.length, 4)
  assert.equal(host.requests[2]!.signal.aborted, true)
  assert.equal(branch(team, 'b1').conclusion, 'failed')
})

test('an unacknowledged acceptance is replayed from the durable outbox without re-reviewing', async t => {
  const f = fixture(t)
  const first = f.start()
  await first.team.start()
  first.host.sendDurable = async (_member, _text, _wake, signal) => { await hold(signal) }
  await submitAndReview(first.team, 'a1')
  assert.equal(f.saved().outbox.length, 1)
  const restored = f.start()
  await restored.team.start()
  await until(() => f.saved().outbox.length === 0)
  assert.equal(restored.host.requests.length, 0)
  assert.equal(restored.host.heard('a1').filter(text => /支线 b1.*通过/.test(text)).length, 1)
})

test('a failed attempt write preserves the submitted branch for restart', async t => {
  const f = fixture(t)
  const first = f.start()
  await first.team.start()
  const persistence = first.team as unknown as { save(): void }
  const save = persistence.save.bind(first.team)
  let saves = 0
  t.mock.method(persistence, 'save', () => {
    if (++saves === 2) throw new Error('review attempt could not be saved')
    save()
  })
  assert.equal(first.team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  await until(() => !first.team.status().running)
  assert.deepEqual(first.team.status().queue.map(job => job.branchId), ['b1'])
  assert.equal(first.host.requests.length, 0)
  const restored = f.start()
  await restored.team.start()
  await waitForBranchReview(restored.team, 'b1')
  assert.equal(branch(restored.team, 'b1').conclusion, 'passed')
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
