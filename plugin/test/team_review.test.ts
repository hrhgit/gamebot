/*
 * 验证后台试玩与创作并行、维护者名额和支线验收恢复。
 */
import assert from 'node:assert/strict'
import fsPromises from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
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
  startId: 'dock',
  title: '作者的私下构思', entry: '去渡口找船夫问旧铃', destination: '独立', involves: '渡口、船夫、旧铃',
  length: '短支线', route: '单线到底', pacing: '一次处理完', aftermath: '当场收束',
} satisfies BranchSubmission & { title: string; branchId?: string }
const pass: BranchVerdict = { pass: true, walkable: true, complete: true, rich: true, notes: '把旧铃还给了船夫。' }
const fail: BranchVerdict = { ...pass, pass: false, rich: false, notes: '船夫只会重复同一句话。' }
const outcome: ReviewResult = { feedbackPath: 'records/review.md', deliveries: {} }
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
    reviewEveryBranches: 0, ...overrides,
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
        checks: ['api', 'grammar', 'replay', 'option_effects', 'distinct_effects', 'rules', 'map', 'kit', 'consequences', 'outcome_override', 'position', 'starts'].map(name => {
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
  assert.equal(defaults.reviewEveryBranches, 5)
  assert.deepEqual(defaults.maintainer, { provider: 'magpie-responses', model: 'codex/gpt-6.2-sol', effort: 'high' })
  assert.deepEqual([
    defaults.reviewParallel, defaults.reviewMaxPlayers, defaults.reviewMaxHours,
  ], [20, 0, 0])
  assert.deepEqual(defaults.reviewOrganizer, { provider: 'magpie-responses', model: 'codex/gpt-6.2-sol', effort: 'high' })
  assert.deepEqual(defaults.reviewPlayer, { provider: 'magpie-responses', model: 'codex/gpt-6-luna', effort: 'high' })
  assert.equal(defaults.maxAwake, 20)
  assert.equal(defaults.branchReviewMinutes, 30)
  assert.deepEqual([defaults.maxPlaytestPlayers, defaults.playtestParallel, defaults.playtestMinutes, defaults.playtestPerHour], [3, 6, 25, 6])
  assert.equal(defaults.compactIdleMinutes, 30)
  assert.equal(defaults.compactMinutes, 10)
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

test('the sample passes first; five new accepted ids trigger the next round after restart', async t => {
  const f = fixture(t, { reviewEveryBranches: DEFAULT_TEAM_OPTIONS.reviewEveryBranches })
  const requests: ReviewRequest[] = []
  const run: ReviewRunner = async input => { requests.push(input); return outcome }
  const { team, host } = f.start(run, undefined, true)
  await team.start()
  f.counts(1600)
  await team.checkNow()
  assert.equal(team.status().reviewBranchesLeft, 1)
  assert.equal(requests.length, 0)

  // A manual round before the sample does not consume the first automatic trigger.
  assert.equal(team.requestReview(), true)
  await until(() => !team.status().reviewActive)
  host.review = async request => { finish(request, fail) }
  await submitAndReview(team, 'a1')
  assert.equal(team.status().reviewBranchesLeft, 1)
  assert.equal(requests.length, 1)
  host.review = async request => { finish(request) }
  await submitAndReview(team, 'a1', 'b1', { ...submission, branchId: 'b1' })
  await until(() => requests.length === 2 && !team.status().reviewActive)
  assert.equal(f.saved().review.autoReviewBase, 1)
  assert.equal(team.status().reviewBranchesLeft, 5)

  // Retrying, even after a return, does not make the same id count again.
  host.review = async request => { finish(request, fail) }
  await submitAndReview(team, 'a1', 'b1', { ...submission, branchId: 'b1' })
  assert.equal(team.status().reviewBranchesLeft, 5)
  const restarted = f.start(run)
  await restarted.team.start()
  assert.equal(restarted.team.status().reviewBranchesLeft, 5)
  await submitAndReview(restarted.team, 'a1', 'b1', { ...submission, branchId: 'b1' })
  for (let n = 2; n <= 5; n++) await submitAndReview(restarted.team, 'a1', 'b' + n)
  assert.equal(restarted.team.status().reviewBranchesLeft, 1)
  assert.equal(requests.length, 2)
  await submitAndReview(restarted.team, 'a1', 'b6')
  await until(() => requests.length === 3 && !restarted.team.status().reviewActive)
  assert.equal(f.saved().review.autoReviewBase, 6)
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

test('without a review runner the team still accepts a branch and rejects manual review', async t => {
  const f = fixture(t, { reviewEveryBranches: 3 })
  const { team, host } = f.start(undefined, undefined, true)
  await team.start()
  await team.checkNow()
  host.states.set('a1', 'working')
  host.delivered.length = 0
  await submitAndReview(team, 'a1')
  assert.equal(team.status().reviewBranchesLeft, null)
  assert.equal(team.requestReview(), false)
  assert.equal(team.status().reviewActive, false)
  assert.equal(team.status().round, 0)
  assert.equal(team.status().log.filter(line => /review skipped/.test(line)).length, 1)
  assert.deepEqual(host.halted, [])
  assert.equal(host.heard('a1').filter(text => text.includes('通过')).length, 1)
})

test('legacy rule baselines are ignored and unknown rule counts do not block the sample review', async t => {
  const f = fixture(t, { reviewEveryBranches: 10 })
  const original = f.start()
  await original.team.start()
  original.team.stop()
  original.team.dispose()
  const saved = f.saved()
  saved.review = { phase: 'settling', round: 0, pendingHandback: {}, ruleBase: 500 }
  saved.review.ruleBase = 500
  writeFileSync(join(f.options.dir, 'state.json'), JSON.stringify(saved))

  f.counts(null)
  const { team } = f.start(async () => outcome, undefined, true)
  await team.start()
  assert.equal(team.status().countedRules, null)
  assert.equal(team.status().reviewBranchesLeft, 1)
  await submitAndReview(team, 'a1')
  await until(() => !team.status().reviewActive)
  assert.equal(team.status().round, 1)
  assert.equal(team.status().reviewBranchesLeft, 10)
  assert.equal(f.saved().review.ruleBase, undefined)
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
    assert.match(request.prompt, /scene.*已重放的入口/)
    assert.equal(request.startId, 'dock')
    assert.doesNotMatch(request.prompt, /私下构思|影响落在|支线 b1/)
    assert.deepEqual(request.model, f.options.branchReviewer)
    finish(request)
  }
  assert.match(await team.submitBranch('a1', { ...submission, destination: '以后影响主线' }, signal()), /还要写明影响/)
  assert.match(team.submitBranch('a1', { ...submission, startId: undefined }, signal()), /startId/)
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

test('a background round leaves a pending invitation attached to the team', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const { team, host } = f.start(async () => outcome)
  await team.start()
  const create = host.create.bind(host)
  const admission = Promise.withResolvers<string>()
  const entered = Promise.withResolvers<void>()
  host.create = id => {
    if (id !== 'a2') return create(id)
    entered.resolve()
    return admission.promise
  }
  const invite = team.createPeer('a1', '写新人物')
  await entered.promise
  assert.ok(team.requestReview())
  await until(() => !team.status().reviewActive)
  admission.resolve('session-a2')
  assert.match(await invite, /a2 已加入/)
  await until(() => host.heard('a2').some(text => text.includes('写新人物')))
})

test('an inconsistent branch snapshot leaves the submission queued until the next patrol', async t => {
  const f = fixture(t)
  const { team, host } = f.start()
  await team.start()
  const file = join(f.options.workDir, 'engine.txt')
  writeFileSync(file, '版本 0')
  const copyFile = fsPromises.copyFile
  let changes = 0
  t.mock.method(fsPromises, 'copyFile', async (source: string, target: string) => {
    await copyFile(source, target)
    if (source === file && changes < 3) writeFileSync(file, `版本 ${++changes}`)
  })
  syncBuiltinESMExports()
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports() })
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  await until(() => team.status().log.some(text => text.includes('世界仍在改动')))
  assert.equal(host.requests.length, 0)
  assert.equal(f.saved().queue[0].failures, 0)
  assert.equal(branch(team, 'b1').conclusion, undefined)
  await team.checkLimits(Date.now() + 31_000)
  await waitForBranchReview(team, 'b1')
  assert.equal(host.requests.length, 1)
  assert.equal(branch(team, 'b1').conclusion, 'passed')
})

test('automatic review retries the same round and survives a failed success write', async t => {
  const f = fixture(t, { reviewEveryBranches: 5 })
  const rounds: number[] = []
  const { team, host } = f.start(async input => {
    rounds.push(input.round)
    if (rounds.length === 1) throw new Error('沙箱暂时不可用')
    return { ...outcome, deliveries: { a1: '保留成功反馈' } }
  })
  await team.start()
  const persistence = team as unknown as { save(): void; review: { last?: { result?: unknown } } }
  const save = persistence.save.bind(team)
  let failedWrite = false
  t.mock.method(persistence, 'save', () => {
    if (persistence.review.last?.result && !failedWrite) {
      failedWrite = true
      throw new Error('成功结果暂时写不进')
    }
    save()
  })
  await submitAndReview(team, 'a1')
  await until(() => team.status().log.some(text => text.includes('沙箱暂时不可用')))
  assert.equal(f.saved().review.autoReviewBase, 0)
  assert.equal(f.saved().review.active, true)
  await team.checkLimits(Date.now() + 31_000)
  await until(() => failedWrite)
  assert.equal(f.saved().review.last, null)
  assert.equal(f.saved().review.autoReviewBase, 0)
  await team.checkLimits(Date.now() + 31_000)
  await until(() => host.heard('a1').some(text => text.includes('保留成功反馈')))
  assert.deepEqual(rounds, [1, 1])
  assert.equal(f.saved().review.autoReviewBase, 1)
  assert.equal(f.saved().review.last.round, 1)
})

test('a running round resumes with the same number after the team reaches its time limit', async t => {
  const f = fixture(t, { maxHours: 1 })
  const seen: number[] = []
  const entered = Promise.withResolvers<void>()
  const run: ReviewRunner = async request => {
    seen.push(request.round)
    if (seen.length === 1) {
      entered.resolve()
      await hold(request.signal)
    }
    return outcome
  }
  const { team } = f.start(run)
  await team.start()
  assert.ok(team.requestReview())
  await entered.promise
  await team.checkLimits(Date.now() + 3_600_000)
  assert.equal(team.isRunning, false)
  assert.equal(f.saved().review.active, true)
  await team.start()
  await until(() => !team.status().reviewActive)
  assert.deepEqual(seen, [1, 1])
})

test('an automatic round with no players reaching the game can trigger again', async t => {
  const f = fixture(t, { reviewEveryBranches: 5 })
  const rounds: number[] = []
  const { team } = f.start(async input => {
    rounds.push(input.round)
    return rounds.length === 1 ? { ...outcome, incomplete: true } : outcome
  })
  await team.start()
  await submitAndReview(team, 'a1')
  await until(() => f.saved().review.last?.result?.incomplete)
  assert.equal(f.saved().review.autoReviewBase, 0)
  await team.checkLimits(Date.now() + 31_000)
  await until(() => f.saved().review.autoReviewBase === 1)
  assert.deepEqual(rounds, [1, 2])
})

for (const inviterGone of [false, true]) test(`review feedback reroutes after restart when the inviter is ${inviterGone ? 'also gone' : 'available'}`, async t => {
  const f = fixture(t, { initialAgents: 2 })
  const first = f.start(async () => ({ ...outcome, deliveries: { a3: '渡口反馈' } }))
  await first.team.start()
  assert.match(await first.team.createPeer('a1', '写渡口'), /a3 已加入/)
  await until(() => f.saved().outbox.length === 0)
  first.host.sendDurable = async () => { throw new Error('尚未确认') }
  assert.ok(first.team.requestReview())
  await until(() => f.saved().outbox.some((entry: { review?: true }) => entry.review))
  const restartHost = new Host()
  restartHost.revive = async member => member.id !== 'a3' && (!inviterGone || member.id !== 'a1')
  const restarted = f.start(undefined, restartHost)
  await restarted.team.start()
  const recipient = inviterGone ? 'a2' : 'a1'
  await until(() => restartHost.heard(recipient).some(text => text.includes('渡口反馈')))
  if (!inviterGone) assert.match(restartHost.heard(recipient).find(text => text.includes('渡口反馈'))!, /a3 已离队/)
  assert.equal(f.saved().outbox.length, 0)
})

test('an awake maintainer uses durable broadcast delivery and retries failed sends', async t => {
  const f = fixture(t, { initialAgents: 1, maintainer: DEFAULT_TEAM_OPTIONS.reviewOrganizer })
  const { team, host } = f.start()
  await team.start()
  await until(() => f.saved().outbox.length === 0)
  let attempts = 0
  host.sendDurable = async (member, text) => {
    assert.equal(member.id, 'maintainer')
    if (++attempts === 1) throw new Error('暂时不能送')
    host.deliver(member, text)
  }
  assert.ok(member(team, 'maintainer').awake)
  assert.match(team.tell('a1', 'all', '共用接口有变化'), /已登记.*重试/)
  await until(() => team.status().log.some(text => text.includes('暂时不能送')))
  assert.equal(f.saved().outbox.length, 1)
  await team.checkLimits()
  await until(() => f.saved().outbox.length === 0)
  assert.equal(attempts, 2)
  assert.match(host.heard('maintainer').at(-1)!, /共用接口有变化/)
})

test('background playtest keeps members working and dispatches feedback with one active round', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 2 })
  const release = Promise.withResolvers<void>()
  const entered = Promise.withResolvers<void>()
  const { team, host } = f.start(async () => {
    entered.resolve()
    await release.promise
    return { ...outcome, deliveries: { a1: '支线问题', a2: '人物问题', team: '全队问题' } }
  })
  await team.start()
  host.states.set('a1', 'working')
  assert.equal(team.requestReview(), true)
  try {
    await entered.promise
    assert.equal(team.requestReview(), false)
    assert.equal(team.canStep('session-a1'), true)
    assert.equal(team.status().awake, 2)
    assert.deepEqual(host.halted, [])
  } finally { release.resolve() }
  await until(() => !team.status().reviewActive && host.heard('a1').some(message => message.includes('支线问题')))
  assert.ok(host.heard('a1').some(message => message.includes('支线问题')))
  assert.ok(!host.heard('a2').some(message => message.includes('支线问题')))
  assert.ok(host.heard('a2').some(message => message.includes('人物问题')))
  assert.ok(host.heard('a1').some(message => message.includes('全队问题')))
})

test('the maintainer unloads when idle, wakes on messages and gets shared logic feedback', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 1, maintainer: DEFAULT_TEAM_OPTIONS.reviewOrganizer })
  const { team, host } = f.start(async () => ({ ...outcome, deliveries: { maintainer: '共用接口问题' } }))
  host.release = async () => {}
  await team.start()
  assert.match(team.list('a1'), /maintainer.*维护者/)
  assert.match(host.heard('maintainer')[0]!, /搭好引擎骨架/)
  assert.equal(team.status().awake, 1)
  assert.equal(member(team, 'maintainer').awake, true)
  team.onState('session-maintainer', 'idle')
  await until(() => !member(team, 'maintainer').awake)
  team.tell('a1', 'maintainer', '请看接口')
  await until(() => host.heard('maintainer').some(message => message.includes('请看接口')))
  assert.equal(team.status().awake, 1)
  team.onState('session-maintainer', 'idle')
  await until(() => !member(team, 'maintainer').awake)
  assert.equal(team.requestReview(), true)
  await until(() => host.heard('maintainer').some(message => message.includes('共用接口问题')))
  assert.equal(team.status().awake, 1)
  assert.ok(!host.heard('a1').some(message => message.includes('共用接口问题')))
})

test('an explicit cancellation ends the background round without stopping member work', async t => {
  const f = fixture(t)
  const { team, host } = f.start(async request => {
    await hold(request.signal).catch(() => {})
    return outcome
  })
  await team.start()
  host.states.set('a1', 'working')
  assert.ok(team.requestReview())
  assert.ok(team.abortReview())
  await until(() => !team.status().reviewActive)
  assert.equal(team.status().lastReview?.aborted, true)
  assert.equal(team.isRunning, true)
  assert.equal(team.canStep('session-a1'), true)
  assert.deepEqual(host.halted, [])
})

test('the maintainer wakes even when an author and branch reviewer fill maxAwake', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 2, maintainer: DEFAULT_TEAM_OPTIONS.reviewOrganizer })
  const { team, host } = f.start()
  host.release = async () => {}
  await team.start()
  assert.deepEqual(team.roster().map(row => row.id), ['maintainer', 'a1'])
  team.onState('session-maintainer', 'idle')
  await until(() => !member(team, 'maintainer').awake)
  host.review = async request => { await hold(request.signal).catch(() => {}) }
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  await until(() => host.requests.length === 1)
  assert.equal(team.status().awake, 2)
  team.tell('a1', 'maintainer', '满员时也处理')
  await until(() => host.heard('maintainer').some(message => message.includes('满员时也处理')))
  assert.equal(team.status().awake, 2)
  assert.equal(member(team, 'maintainer').awake, true)
})
