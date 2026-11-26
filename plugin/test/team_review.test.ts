/*
 * 验证后台试玩与创作并行、成员唤醒、支线提交反馈与验收恢复。
 */
import assert from 'node:assert/strict'
import fsPromises from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { REVIEW_CANCELLED } from '../src/review/types.ts'
import { Config } from '../src/dsh/plugin.ts'
import { registerHttp, type WebServerLike } from '../src/dsh/http.ts'
import { DEFAULT_TEAM_OPTIONS, Team } from '../src/team/index.ts'
import { BRANCH_TEXT, TOOL_TEXT, branchResult, charter } from '../src/team/prompts.ts'
import { BranchContentError, BranchPreflightUnavailable, remainingBranchIssues } from '../src/team/branch_review.ts'
import { appendPrecedent } from '../src/team/precedents.ts'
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
const fail: BranchVerdict = { ...pass, pass: false, complete: false, rich: false, notes: '船夫只会重复同一句话。' }
const outcome: ReviewResult = { feedbackPath: 'records/review.md', deliveries: {} }
const signal = () => new AbortController().signal
const model = { summarize: async () => '当前：写渡口', player: async () => '' }
const hold = (signal: AbortSignal) => sleep(60_000, undefined, { signal })
const finish = (request: BranchReviewRequest, verdict: BranchVerdict = pass) =>
  writeFileSync(join(request.dir, 'verdict.json'), JSON.stringify(verdict))

test('member playtest and author recheck guidance describe free reading and explicit old-issue review', () => {
  assert.match(TOOL_TEXT.playtest, /读内容.*搜索/)
  assert.doesNotMatch(TOOL_TEXT.playtest, /只用玩家能用/)
  const hard = { id: 'h', kind: 'hard' as const, required: true, text: '无出口' }
  assert.match(branchResult('b1', 2, { ...fail, issues: [hard] }), /旧走法能到现场时，复验者要逐条确认/)
})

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
  arbitrateBranch?: TeamHost['arbitrateBranch']
  productionAudit?: TeamHost['productionAudit']
  recheckDiscussionRoute?: TeamHost['recheckDiscussionRoute']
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

function fixture(t: TestContext, overrides: Partial<TeamOptions> = {}, enforceSample = false) {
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
        checks: ['api', 'grammar', 'replay', 'option_effects', 'distinct_effects', 'rules', 'map', 'kit', 'consequences', 'outcome_override', 'position', 'starts',
          'content', 'option_visibility', 'character_plans', 'outlines'].map(name => {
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
      if (!enforceSample) t.mock.method(team as unknown as { samplePassed(): boolean }, 'samplePassed', () => true)
      return { team, host }
    },
    branches: () => readFileSync(join(options.workDir, 'records', 'branches.md'), 'utf8'),
  }
}

async function until(predicate: () => boolean) {
  for (let index = 0; index < 400 && !predicate(); index++) await sleep(5)
  assert.ok(predicate(), 'the expected state was reached')
}

test('resume rejects a verdict from an unverified submission version and retries a failed preflight without counting it', async t => {
  const f = fixture(t)
  const { team, host } = f.start()
  await team.start()
  const stale = join(f.options.dir, 'branch-reviews/b1/1')
  mkdirSync(stale, { recursive: true })
  writeFileSync(join(stale, 'submission-version'), 'different-version')
  writeFileSync(join(stale, 'verdict.json'), JSON.stringify(pass))
  host.review = async () => { throw new BranchPreflightUnavailable('接口超时') }
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  await until(() => host.requests.length === 1 && !team.status().queue.some(row => row.active))
  assert.equal(branch(team, 'b1').attempts, 0)
  assert.equal(branch(team, 'b1').verdict, undefined)
  assert.equal(team.status().queue.length, 1)
  assert.equal(team.submitBranch('a1', { ...submission, title: '后一条' }, signal()), BRANCH_TEXT.submitted('b2'))
  await sleep(20)
  assert.equal(host.requests.length, 1)
  host.review = async request => { if (request.sessionTitle.startsWith('b1')) throw new BranchPreflightUnavailable('接口超时'); finish(request) }
  await team.checkLimits(Date.now() + 31_000)
  await waitForBranchReview(team, 'b1')
  await waitForBranchReview(team, 'b2')
  assert.equal(branch(team, 'b1').conclusion, 'unavailable')
  assert.equal(branch(team, 'b1').attempts, 0)
  assert.deepEqual(host.requests.map(row => row.sessionTitle.split(' ')[0]), ['b1', 'b1', 'b2'])
  assert.ok(!host.heard('a1').some(text => /支线 b1.*验收未完成|接口超时/.test(text)))
})

test('a world content error notifies the author and maintainer without counting, and the same branch can be resubmitted', async t => {
  const f = fixture(t, { initialAgents: 1, maintainer: DEFAULT_TEAM_OPTIONS.reviewOrganizer })
  const { team, host } = f.start()
  await team.start()
  host.review = async () => { throw new BranchContentError('move 缺少去向 to') }
  await submitAndReview(team, 'a1')
  assert.equal(branch(team, 'b1').conclusion, 'unavailable')
  assert.equal(branch(team, 'b1').attempts, 0)
  assert.deepEqual(branch(team, 'b1').history, [])
  assert.equal(host.requests.length, 1)
  const notice = '【系统】支线 b1 的世界内容有错，验收未开始、未计数。改好后用 team_submit_branch 按原编号重交。\nmove 缺少去向 to'
  await until(() => host.heard('a1').includes(notice) && host.heard('maintainer').includes(notice))
  host.review = async request => { finish(request) }
  await submitAndReview(team, 'a1', 'b1', { ...submission, branchId: 'b1' })
  assert.equal(branch(team, 'b1').conclusion, 'passed')
  assert.deepEqual(host.requests.map(row => row.attempt), [1, 1])
})

const member = (team: Team, id: string) => team.status().members.find(member => member.id === id)!

const branch = (team: Team, id: string) => team.status().branches.find(branch => branch.id === id)!
const waitForBranchReview = (team: Team, id: string) =>
  until(() => !team.status().queue.some(entry => entry.branchId === id))

async function programWake(team: Team, id: string): Promise<void> {
  const session = member(team, id).session
  const internal = team as unknown as {
    bySession: Map<string, { timer?: ReturnType<typeof setTimeout> }>
    wake(runtime: { timer?: ReturnType<typeof setTimeout> }): Promise<void>
  }
  const runtime = internal.bySession.get(session)!
  clearTimeout(runtime.timer)
  runtime.timer = undefined
  await internal.wake(runtime)
  team.onState(session, 'working')
  team.onState(session, 'idle')
}

test('a third unproductive program wake sleeps the member and invites an unrestricted peer', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 2, nudgeSeconds: 3600 })
  const { team, host } = f.start()
  const released: string[] = []
  host.release = async row => { released.push(row.id) }
  await team.start()
  await programWake(team, 'a1')
  assert.equal(f.saved().growth.emptyWakes, undefined)
  await submitAndReview(team, 'a1')
  for (const count of [1, 2]) {
    await programWake(team, 'a1')
    await until(() => f.saved().growth.emptyWakes.a1 === count)
    assert.equal(member(team, 'a1').sleeping, false)
  }
  await programWake(team, 'a1')
  await until(() => host.heard('a2').some(text => text.includes('哪里缺东西')))
  const sharedRule = /加自己的条目也一样。改或删别人的条目，或改别人的块的行为，先用 team_tell 告知相关成员，说了就可以接着做。有异议再谈，谈不拢用 team_dispute。/
  assert.match(charter('a2'), sharedRule)
  assert.match(host.heard('a2').join('\n'), sharedRule)
  assert.deepEqual(released, ['a1'])
  assert.equal(member(team, 'a1').sleeping, true)
  await until(() => team.status().awake === 1)
  assert.equal(member(team, 'a2').character, null)
  assert.doesNotMatch(host.heard('a2').join('\n'), /创作简报|负责人物/)
  assert.match(team.tell('a2', 'a1', '问你旧渡口的事'), /已/)
  await until(() => host.heard('a1').some(text => text.includes('旧渡口')))
  assert.match(host.heard('a1').find(text => text.includes('问你旧渡口的事'))!,
    /旧渡口的事\n【系统】共用设定和共用文件不归某一个人，别人往里加自己的条目不用经你同意。/)
  assert.equal(member(team, 'a1').awake, true)
  team.onState('session-a1', 'idle')
  await until(() => member(team, 'a1').sleeping === true)
  team.tell('a2', 'a1', '再问一个问题')
  await until(() => member(team, 'a1').awake)
  assert.match(team.resumeAuthor('a1'), /名额已满/)
  team.onState('session-a1', 'idle')
  await until(() => member(team, 'a1').sleeping === true)
  assert.equal(team.status().awake, 1)
})

test('assigned pending repairs and unanswered change proposals pause wake accounting', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 4, nudgeSeconds: 3600 })
  const { team, host } = f.start()
  host.review = async request => finish(request, { ...pass, issues: [
    { id: 's1', kind: 'hard', required: false, pending: true, text: '补一个岔路收场。' },
  ] })
  await team.start()
  await submitAndReview(team, 'a1')
  assert.match(team.dispute('a1', { action: 'open', to: 'a2', topic: '渡口', text: '准备改渡口' }), /d1/)
  for (const id of ['a1', 'a2']) {
    for (let pass = 0; pass < 3; pass++) await programWake(team, id)
    assert.equal(f.saved().growth.emptyWakes[id] ?? 0, 0)
    assert.equal(member(team, id).sleeping, false)
  }
  assert.equal(team.roster().length, 2)
})

test('team stagnation admits a new peer even though the existing member remains awake', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 3, newcomerStallMinutes: 1 })
  const { team, host } = f.start()
  await team.start()
  await team.checkLimits(Date.now() + 60_001)
  assert.equal(team.roster().length, 1)
  await submitAndReview(team, 'a1')
  await until(() => team.status().awake === 1)
  const since = f.saved().growth.lastProductAt
  await team.checkLimits(since + 61_000)
  assert.equal(team.roster().length, 2)
  assert.equal(member(team, 'a1').sleeping, false)
  assert.match(host.heard('a2').join('\n'), /哪里缺东西/)
  await team.checkLimits(since + 60_002)
  assert.equal(team.roster().length, 2)
})

test('new inventory IDs reset the wake streak, while prose and a check do not', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 3, nudgeSeconds: 3600 })
  const { team, host } = f.start()
  let inventory = [{ id: 'option:dock/ask', owner: 'a1' }]
  host.productionAudit = async () => ({ inventory, branches: [] })
  await team.start()
  await submitAndReview(team, 'a1')
  await until(() => f.saved().growth.seen?.includes('option:dock/ask'))
  const file = join(f.options.workDir, 'dock.txt')
  writeFileSync(file, 'text only')
  team.onEvent('session-a1', { seq: 1, type: 'tool/call', data: { name: 'team_check' } })
  await programWake(team, 'a1')
  await until(() => f.saved().growth.emptyWakes.a1 === 1)
  inventory = [...inventory, { id: 'events:return', owner: 'a1' }]
  writeFileSync(file, 'published event')
  await programWake(team, 'a1')
  await until(() => f.saved().growth.seen.includes('events:return'))
  assert.equal(f.saved().growth.emptyWakes.a1, 0)
  assert.equal(member(team, 'a1').sleeping, false)
})

test('a newcomer breaking an approved closure is asked to repair it and the branch owner is told', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 3, newcomerStallMinutes: 1 })
  const { team, host } = f.start()
  let broken = false
  let closures: string[] | undefined
  const evidence = { entry: { seed: 1, actions: [] }, proof: { seed: 1, actions: [{ choice: 'cross' }] }, closures: ['landed'] }
  host.productionAudit = async (branches, _signal, _snapshot, mode) => {
    if (mode === 'replay') closures = branches[0]?.evidence?.closures
    return { inventory: [], branches: branches.map(row => ({ id: row.id, ...(mode === 'capture' ? { evidence } :
      broken ? { error: '实走记录到不了收场' } : { closures: ['landed'] }) })) }
  }
  await team.start()
  await submitAndReview(team, 'a1', 'b1', { ...submission, proofId: 'dock-proof', blockId: 'branch:dock' })
  await until(() => f.saved().branches[0].approvedReplay?.closures.includes('landed') && team.status().awake === 1)
  await team.checkLimits(f.saved().growth.lastProductAt + 61_000)
  await until(() => member(team, 'a2') !== undefined)
  team.onEvent('session-a2', { seq: 1, type: 'tool/call', data: { name: 'edit', arguments: { file_path: 'engine.mjs' } } })
  writeFileSync(join(f.options.workDir, 'engine.mjs'), 'broken')
  broken = true
  await team.checkLimits()
  await until(() => ['a1', 'a2'].every(id => host.heard(id).some(text => /重放回归.*a2 先修/.test(text))))
  assert.deepEqual(closures, ['landed'])
  assert.equal(branch(team, 'b1').conclusion, 'passed')
  assert.equal(branch(team, 'b1').pendingIssues?.at(-1)?.pendingId, 'b1:replay-regression')
  assert.match(f.branches(), /实走记录到不了收场/)
})

test('member disagreement appends a ruling and consolidation without replacing human precedent edits', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3, precedentLimit: 1 })
  const { team, host } = f.start()
  await team.start()
  await submitAndReview(team, 'a1')
  const path = join(f.options.workDir, 'records/rulings.md')
  const human = '# 人改过的标题\n\n第一条人改过的理由。\n第二条人写的。\n'
  writeFileSync(path, human)
  writeFileSync(join(f.options.workDir, 'records/rulings.meta.json'), JSON.stringify({ entries: { 'P-001': [], 'P-002': [] } }))
  host.arbitrateBranch = async request => {
    assert.match(request.prompt, /现行判例有 2 条.*merges/)
    assert.match(request.prompt, /a1：换渡口位置.*a2：保留旧入口/s)
    finish(request, { ...pass, notes: '保留旧入口，再加一个出口。', ruling: 'pass', precedent: {
      question: '渡口入口能否移除？', decision: '保留旧入口，再加一个出口。', reason: '旧线须重放。',
      merges: [{ ids: ['P-001', 'P-002'], text: '合并旧条目并保留出处。' }],
    } })
  }
  assert.match(team.dispute('a1', { action: 'open', to: 'A2', topic: '渡口', text: '换渡口位置' }), /d1/)
  assert.match(team.dispute('a2', { action: 'reply', id: 'd1', text: '保留旧入口' }), /已记录/)
  assert.match(team.dispute('a1', { action: 'rule', id: 'd1', text: '换渡口位置' }), /d1 已排入/)
  await until(() => ['a1', 'a2'].every(id => host.heard(id).some(text => /d1 裁定.*保留旧入口/.test(text))))
  const record = readFileSync(path, 'utf8')
  assert.ok(record.startsWith(human))
  assert.match(record, /## P-d1 · \d{4}-\d{2}-\d{2} · 成员争执 d1/)
  assert.match(record, /替代编号：P-001、P-002/)
  assert.equal(f.saved().memberDisputes[0].state, 'closed')
})

test('dispute clocks wait for acknowledgement, merge the same pair, and pause on stop', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3, memberDisputeMinutes: 1 })
  const { team, host } = f.start()
  await team.start()
  await submitAndReview(team, 'a1')
  await until(() => f.saved().outbox.length === 0)
  let delivered = false
  host.sendDurable = async (member, text) => {
    if (member.id === 'a2' && !delivered) throw new Error('暂未送达')
    host.deliver(member, text)
  }
  assert.match(team.dispute('a1', { action: 'open', to: 'A2', topic: 'Branch:Dock', text: '改入口' }), /d1/)
  await team.checkLimits(Date.now() + 100_000)
  assert.equal(f.saved().memberDisputes[0].notified, undefined)
  assert.equal(f.saved().memberDisputes[0].to, 'a2')
  assert.equal(f.saved().memberDisputes[0].state, 'waiting')
  delivered = true
  await team.checkLimits()
  await until(() => f.saved().memberDisputes[0].notified === true)
  team.stop()
  const remaining = f.saved().memberDisputes[0].remaining
  assert.ok(remaining > 0)
  await team.checkLimits(Date.now() + 100_000)
  assert.equal(f.saved().memberDisputes[0].remaining, remaining)
  await team.start()
  assert.match(team.dispute('a2', { action: 'open', to: 'A1', topic: 'branch:dock', text: '保留入口' }), /d1/)
  assert.equal(f.saved().memberDisputes.length, 1)
  assert.equal(f.saved().memberDisputes[0].state, 'answered')
})

test('dispute notification answers team_wait and restart reconciles a delivered temporary wake', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3 })
  const first = f.start()
  await first.team.start()
  await submitAndReview(first.team, 'a1')
  const wait = first.team.wait('a2', 'a1', 1, t.signal)
  first.team.dispute('a1', { action: 'open', to: 'a2', topic: 'branch:bridge', text: '桥要改' })
  assert.match(await wait, /桥要改/)
  first.team.dispose()
  const saved = f.saved()
  saved.members.find((row: Member) => row.id === 'a2').sleeping = true
  saved.wakingAuthors = ['a2']
  saved.outbox = []
  writeFileSync(join(f.options.dir, 'state.json'), JSON.stringify(saved))
  const second = f.start()
  await second.team.start()
  await until(() => second.host.heard('a2').some(text => text.includes('上次叫醒')))
  assert.equal(member(second.team, 'a2').awake, true)
  assert.ok(f.saved().wakingAuthors.includes('a2'))
})

test('answered disputes arbitrate automatically, keep accounts on errors, and require both confirmations after edits', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3, memberDisputeMinutes: 1 })
  const { team, host } = f.start()
  await team.start()
  await submitAndReview(team, 'a1')
  await until(() => team.status().awake === 2)
  let runs = 0
  host.arbitrateBranch = async request => {
    runs++
    if (runs === 1) throw new Error('模型暂不可用')
    if (runs === 2) writeFileSync(join(f.options.workDir, 'bridge.mjs'), '变更后的桥')
    finish(request, { ...pass, ruling: 'pass', notes: '保留桥口' })
  }
  assert.doesNotMatch(team.dispute('a1', { action: 'rule', topic: 'bridge', to: 'a2', text: '改桥' }), /已排入/)
  team.dispute('a1', { action: 'open', topic: 'bridge', to: 'a2', text: '改桥' })
  team.dispute('a2', { action: 'reply', id: 'd1', text: '保留桥' })
  await team.checkLimits(Date.now() + 61_000)
  await until(() => !!f.saved().memberDisputes[0].retryAt && team.status().awake === 2)
  assert.deepEqual(f.saved().memberDisputes[0].positions, { a1: '改桥', a2: '保留桥' })
  team.dispute('a1', { action: 'rule', id: 'd1', text: '改桥' })
  await until(() => f.saved().memberDisputes[0].state === 'confirm' && team.status().awake === 2)
  team.dispute('a1', { action: 'reply', id: 'd1', text: '仍需裁定' })
  assert.equal(f.saved().memberDisputes[0].state, 'confirm')
  team.dispute('a2', { action: 'reply', id: 'd1', text: '仍需裁定' })
  await until(() => f.saved().memberDisputes[0].state === 'closed')
  assert.equal(runs, 3)
})

test('newcomer demand coalesces, respects cooldown and the lifetime limit, and excludes work waiting on review', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 5, maxTeamAuthors: 3, newcomerStallMinutes: 1 })
  const { team, host } = f.start()
  await team.start()
  await submitAndReview(team, 'a1')
  await until(() => team.status().awake === 1)
  const holdReview = Promise.withResolvers<void>()
  t.after(() => holdReview.resolve())
  host.review = async request => { await holdReview.promise; finish(request) }
  assert.equal(team.submitBranch('a1', { ...submission, title: '另一条线' }, t.signal), BRANCH_TEXT.submitted('b2'))
  const now = Date.now()
  await team.checkLimits(now + 120_000)
  assert.equal(team.roster().length, 1)
  holdReview.resolve()
  await waitForBranchReview(team, 'b2')
  await until(() => team.status().awake === 1)
  const growth = team as unknown as { queueNewcomers(kind: 'sleep' | 'stall'): void; recruitNewcomers(now: number): Promise<void> }
  for (let i = 0; i < 5; i++) growth.queueNewcomers('sleep')
  assert.equal(f.saved().growth.recruit, 1)
  await growth.recruitNewcomers(now + 180_000)
  assert.equal(team.roster().length, 2)
  growth.queueNewcomers('sleep')
  await growth.recruitNewcomers(now + 479_999)
  assert.equal(team.roster().length, 2)
  assert.equal(f.saved().growth.recruit, 1)
  await growth.recruitNewcomers(now + 480_000)
  assert.equal(team.roster().length, 3)
  assert.equal(f.saved().growth.recruit, 0)
  assert.match(await team.createPeer('a1'), /累计成员数已到上限/)
})

test('precedent append failure leaves the ruling settled and retries the append alone', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3 })
  const { team, host } = f.start()
  await team.start()
  await submitAndReview(team, 'a1')
  const meta = join(f.options.workDir, 'records/rulings.meta.json')
  writeFileSync(meta, 'broken')
  let rulings = 0
  host.arbitrateBranch = async request => {
    rulings++
    finish(request, { ...pass, ruling: 'pass', notes: '裁定仍然生效',
      precedent: { question: '改桥', decision: '照原样', reason: '保留入口' } })
  }
  team.dispute('a1', { action: 'open', topic: 'bridge', to: 'a2', text: '改桥' })
  team.dispute('a2', { action: 'rule', id: 'd1', text: '保留原样' })
  await until(() => f.saved().memberDisputes[0].state === 'closed' && host.heard('a1').some(text => text.includes('裁定仍然生效')))
  assert.equal(f.saved().precedentOutbox.length, 1)
  writeFileSync(meta, '{"entries":{}}')
  await team.checkLimits()
  assert.equal(f.saved().precedentOutbox.length, 0)
  assert.equal(rulings, 1)
})

test('precedent retry records a missing receipt without repeating the written entry', t => {
  const f = fixture(t)
  const records = join(f.options.workDir, 'records')
  const body = join(records, 'rulings.md')
  const index = join(records, 'rulings.meta.json')
  const text = '\n\n## P-d1\n\n已有裁定。\n'
  const edited = '人改过的页首。' + text + '\n人补的后记。'
  mkdirSync(records, { recursive: true })
  writeFileSync(body, edited)
  writeFileSync(index, JSON.stringify({ entries: {}, pending: { text, entries: { 'P-d1': [] } } }))
  appendPrecedent(f.options.workDir, 'P-d1', 'd1', { question: '改桥', decision: '照原样', reason: '保留入口' })
  assert.equal(readFileSync(body, 'utf8'), edited)
  assert.deepEqual(JSON.parse(readFileSync(index, 'utf8')), { entries: { 'P-d1': [] } })
})

test('an older passed branch without frozen proof is marked and tells its author once', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const first = f.start()
  await first.team.start()
  await submitAndReview(first.team, 'a1')
  await until(() => first.host.heard('a1').some(text => /未纳入巡检.*补登记/.test(text)))
  assert.equal(branch(first.team, 'b1').replayCheck, '未纳入巡检')
  await until(() => f.saved().outbox.length === 0)
  const second = f.start()
  await second.team.start()
  assert.equal(branch(second.team, 'b1').replayCheck, '未纳入巡检')
  assert.ok(!second.host.heard('a1').some(text => /未纳入巡检/.test(text)))
})

test('queued member arbitration gets a turn beside a continuing branch queue', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3 })
  const { team, host } = f.start()
  await team.start()
  await submitAndReview(team, 'a1')
  await until(() => team.status().awake === 2)
  const release = Promise.withResolvers<void>()
  t.after(() => release.resolve())
  const launched: string[] = []
  host.review = async request => {
    const id = request.sessionTitle.split(' ')[0]!
    launched.push(id)
    if (id === 'b2') await release.promise
    finish(request)
  }
  host.arbitrateBranch = async request => {
    launched.push('d1')
    finish(request, { ...pass, ruling: 'pass', notes: '旧入口保留' })
  }
  team.submitBranch('a1', { ...submission, title: '第二条线' }, t.signal)
  await until(() => launched.includes('b2'))
  team.submitBranch('a2', { ...submission, title: '第三条线' }, t.signal)
  team.dispute('a1', { action: 'open', to: 'a2', topic: 'bridge', text: '新旧桥争议' })
  team.dispute('a2', { action: 'rule', id: 'd1', text: '保留旧入口' })
  release.resolve()
  await until(() => launched.includes('b3') && launched.includes('d1'))
  assert.ok(launched.indexOf('d1') < launched.indexOf('b3'))
})

test('unclear attribution pauses individual wake counting even when history replay fails', async t => {
  const f = fixture(t, { initialAgents: 1, nudgeSeconds: 3600 })
  const { team, host } = f.start()
  let inventory: Array<{ id: string; key: string; owner?: string }> = [{ id: 'option:dock/ask', key: 'same', owner: 'a1' }]
  let replayed = 0
  host.productionAudit = async (branches, _signal, _snapshot, mode) => {
    if (mode === 'replay') { replayed++; throw new Error('整批超时') }
    if (mode === 'capture') return { inventory: [], branches: branches.map(({ id }) => ({
      id, evidence: { entry: { seed: 1, actions: [] }, proof: { seed: 1, actions: [{ choice: 'end' }] }, closures: ['end'] },
    })) }
    return { inventory, branches: [] }
  }
  await team.start()
  await submitAndReview(team, 'a1', 'b1', { ...submission, proofId: 'proof', blockId: 'branch:dock' })
  await until(() => f.saved().growth.seen?.includes('semantic:same') && replayed > 0)
  const file = join(f.options.workDir, 'layout.txt')
  const previous = f.saved().growth.lastProductAt
  inventory = [{ id: 'option:other/renamed', key: 'same' }]
  writeFileSync(file, '重排')
  await programWake(team, 'a1')
  await until(() => f.saved().growth.emptyWakes.a1 === 1)
  assert.equal(f.saved().growth.lastProductAt, previous)
  inventory.push({ id: 'events:new', key: 'actual addition' })
  writeFileSync(file, '新事件')
  await programWake(team, 'a1')
  await until(() => f.saved().growth.seen.includes('events:new'))
  assert.equal(f.saved().growth.emptyWakes.a1, 1)
  assert.ok(f.saved().growth.lastProductAt >= previous)
})

async function submitAndReview(team: Team, author: string, id = 'b1', input: BranchSubmission & { title: string; branchId?: string } = submission) {
  assert.equal(team.submitBranch(author, input, signal()), BRANCH_TEXT.submitted(id, !input.branchId))
  await waitForBranchReview(team, id)
}

test('LIGHT feedback is returned to the first submitter while review starts, and is absent on resubmission', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3 })
  const { team, host } = f.start()
  await team.start()
  const release = Promise.withResolvers<void>()
  t.after(() => release.resolve())
  host.review = async request => { await release.promise; finish(request, fail) }
  const returned = team.submitBranch('a1', submission, signal())
  assert.match(returned, /LIGHT[\s\S]*data\/light\/[\s\S]*角色的话和反应[\s\S]*按原编号重交/)
  await until(() => host.requests.length === 1 && team.status().queue.some(row => row.active))
  assert.ok(!host.delivered.some(([, text]) => text.includes('data/light/')))
  release.resolve()
  await waitForBranchReview(team, 'b1')
  assert.equal(branch(team, 'b1').conclusion, 'failed')
  const retry = team.submitBranch('a1', { ...submission, branchId: 'b1' }, signal())
  assert.match(retry, /支线 b1 已提交/)
  assert.doesNotMatch(retry, /LIGHT|data\/light\//)
  await waitForBranchReview(team, 'b1')
  assert.equal(host.requests.length, 2)
})

test('the config validator accepts the retired LIGHT key without declaring an option for it', () => {
  const result = Config['~standard'].validate({ lightEveryRules: 500, maxRules: 12 })
  assert.ok(!('then' in result))
  assert.equal(result.issues, undefined)
  assert.ok(result.value && typeof result.value === 'object' && 'maxRules' in result.value)
  assert.equal(result.value.maxRules, 12)
  assert.ok(Config.dict)
  assert.ok(!Object.hasOwn(Config.dict, 'lightEveryRules'))
})

test('branch reviewer configuration is optional and supports a provider, model and effort', () => {
  assert.equal(DEFAULT_TEAM_OPTIONS.maxTeamAuthors, 50)
  assert.equal(DEFAULT_TEAM_OPTIONS.newcomerCooldownMinutes, 5)
  assert.equal(DEFAULT_TEAM_OPTIONS.newcomerStallMinutes, 20)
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
  assert.equal(defaults.cleanupReviewWorkspaces, true)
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
  assert.match(restored.host.heard('a2')[0]!, /a1 邀请[\s\S]*人物线索：老船夫[\s\S]*写河对岸的村子/)
  assert.match(restored.host.heard('a1')[0]!, /队伍重新开始运转了.*别人往里加自己的条目不用经你同意/)
  assert.match(restored.host.heard('a2')[0]!, /【系统】共用设定和共用文件不归某一个人/)
  assert.deepEqual(f.saved().outbox, [])
  assert.equal(member(restored.team, 'a2').character, peer.character)
  assert.match(await restored.team.createPeer('a2', '写旧船'), /a3 已加入/)
})

test('an in-flight invitation uses a member slot and a stopped run cannot admit a late session', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 3 })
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
    assert.equal(existsSync(join(request.dir, 'player')), false)
    assert.ok(existsSync(join(request.dir, 'world', 'story', 'test.txt')))
    for (const path of ['data/light', 'node_modules', '.git']) assert.equal(existsSync(join(request.dir, 'world', path)), false)
    assert.match(request.prompt, /去渡口找船夫问旧铃/)
    assert.match(request.prompt, /走得通、有完整收场/)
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

test('initial members leave a reviewer slot and later submissions queue FIFO', async t => {
  const f = fixture(t, { initialAgents: 3, maxAwake: 3 })
  const { team, host } = f.start()
  const first = Promise.withResolvers<void>()
  host.review = async request => {
    if (request.sessionTitle.startsWith('b1')) await first.promise
    finish(request)
  }
  await team.start()
  assert.deepEqual(team.roster().map(row => row.id), ['a1', 'a2'])
  host.states.set('a1', 'working')
  const caller = new AbortController()
  assert.equal(team.submitBranch('a1', submission, caller.signal), BRANCH_TEXT.submitted('b1'))
  await until(() => host.requests.length === 1)
  caller.abort()
  assert.equal(team.submitBranch('a1', { ...submission, title: '渡船' }, signal()), BRANCH_TEXT.submitted('b2'))
  assert.match(team.submitBranch('a1', { ...submission, branchId: 'b1' }, signal()), /已在等候或验收中/)
  assert.equal(team.canStep('session-a1'), true)
  assert.match(await team.createPeer('a1', '河岸'), /名额已满/)
  assert.deepEqual(team.status().queue.map(job => [job.branchId, job.active]), [['b1', true], ['b2', false]])
  first.resolve()
  await waitForBranchReview(team, 'b2')
  assert.deepEqual(host.requests.map(request => request.sessionTitle), ['b1 · 第 1 次试玩', 'b2 · 第 1 次试玩'])
})

test('a missing session frees a full team slot while an idle session keeps it', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3 })
  const { team, host } = f.start()
  const first = Promise.withResolvers<void>()
  host.review = async request => {
    if (request.sessionTitle.startsWith('b1')) await first.promise
    finish(request)
  }
  await team.start()
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b2'))
  await team.checkLimits()
  assert.equal(team.status().awake, 3)
  assert.equal(team.status().queue.find(row => row.branchId === 'b2')?.active, false)
  host.states.set('a2', 'gone')
  await team.checkLimits()
  await waitForBranchReview(team, 'b2')
  first.resolve()
  await waitForBranchReview(team, 'b1')
  assert.deepEqual(team.roster().map(member => member.id), ['a1'])
  assert.deepEqual(f.saved().members.map((member: Member) => member.id), ['a1'])
  assert.equal(branch(team, 'b2').conclusion, 'passed')
})

for (const inviterSurvives of [true, false]) test(
  inviterSurvives ? 'a departed author’s result goes to their inviter after restart' : 'a result with no surviving inviter is discarded once',
  async t => {
    const f = fixture(t, { initialAgents: 1, maxAwake: 4 })
    const original = f.start()
    await original.team.start()
    await original.team.createPeer('a1', '旧铃')
    await original.team.createPeer('a1', '河岸')
    assert.equal(original.team.submitBranch('a2', submission, signal()), BRANCH_TEXT.submitted('b1'))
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

test('an interrupted review reuses its number after restart and does not count as a return', async t => {
  const f = fixture(t)
  const first = f.start()
  const hard = { ...fail, issues: [{ id: 'h1', kind: 'hard' as const, required: true, text: '缺入口' }] }
  first.host.review = async request => finish(request, hard)
  await first.team.start()
  await submitAndReview(first.team, 'a1')
  first.host.review = async request => {
    mkdirSync(join(request.dir, 'scratch'))
    writeFileSync(join(request.dir, 'transcript.txt'), '未完的试玩')
    await hold(request.signal).catch(() => {})
  }
  const resend = { ...submission, branchId: 'b1', responses: { h1: { text: '已改', startId: 'dock' } } }
  assert.equal(first.team.submitBranch('a1', resend, signal()), BRANCH_TEXT.submitted('b1', false))
  await until(() => first.host.requests.length === 2)
  assert.equal(first.host.requests[1]!.attempt, 2)
  assert.equal(f.saved().branches[0].attempts, 1)
  first.team.stop()
  await until(() => first.team.status().queue.every(job => !job.active))
  const branchDir = join(f.options.dir, 'branch-reviews/b1')
  assert.ok(existsSync(join(branchDir, '2/world')))
  const restarted = f.start()
  let rulings = 0
  restarted.host.arbitrateBranch = async () => { rulings++ }
  restarted.host.review = async request => {
    const archive = readdirSync(branchDir).find(name => name.startsWith('2.interrupted-'))!
    assert.ok(archive)
    assert.ok(!existsSync(join(branchDir, archive, 'world')))
    assert.ok(!existsSync(join(branchDir, archive, 'scratch')))
    assert.ok(existsSync(join(branchDir, archive, 'transcript.txt')))
    finish(request, { ...hard, issues: [{ id: `r${request.attempt}-h1`, kind: 'hard', required: true, text: '仍缺入口' }] })
  }
  await restarted.team.start()
  await waitForBranchReview(restarted.team, 'b1')
  assert.equal(restarted.host.requests[0]!.attempt, 2)
  assert.deepEqual(f.saved().branches[0].history.map((row: { attempt: number }) => row.attempt), [1, 2])
  assert.equal(branch(restarted.team, 'b1').verdict?.issues?.[0]?.id, 'r2-h1')
  assert.equal(rulings, 0)
})

test('legacy required advice is downgraded on load and does not require an author response', async t => {
  const f = fixture(t)
  const first = f.start()
  await first.team.start()
  first.host.review = async request => finish(request, { ...fail, issues: [
    { id: 'h1', kind: 'hard', required: true, text: '缺入口' },
    { id: 'a1', kind: 'advice', required: false, text: '可以更丰富' },
  ] })
  await submitAndReview(first.team, 'a1')
  first.team.dispose()
  const saved = f.saved()
  saved.branches[0].verdict.issues[1].required = true
  saved.branches[0].history[0].verdict.issues[1].required = true
  writeFileSync(join(f.options.dir, 'state.json'), JSON.stringify(saved))
  const { team, host } = f.start()
  await team.start()
  assert.equal(branch(team, 'b1').verdict?.issues?.[1]?.required, false)
  await submitAndReview(team, 'a1', 'b1', { ...submission, branchId: 'b1', responses: { h1: { text: '已改', startId: 'dock' } } })
  assert.equal(host.requests[0]!.history?.[0]?.verdict.issues?.[1]?.required, false)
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
  assert.match(f.branches(), /验收未完成/)
  assert.equal(host.heard('a1').filter(text => /支线 b1.*验收未完成/.test(text)).length, 1)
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
  assert.equal(f.saved().outbox.filter((row: { text: string }) => /支线 b1.*通过/.test(row.text)).length, 1)
  const restored = f.start()
  await restored.team.start()
  await until(() => f.saved().outbox.length === 0)
  assert.equal(restored.host.requests.length, 0)
  assert.equal(restored.host.heard('a1').filter(text => /支线 b1.*通过/.test(text)).length, 1)
})

test('a failed verdict state write recovers the completed review without running it again', async t => {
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
  assert.equal(first.host.requests.length, 1)
  const restored = f.start()
  await restored.team.start()
  await waitForBranchReview(restored.team, 'b1')
  assert.equal(restored.host.requests.length, 0)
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

test('the prototype gates invitations and other branches, and a third return goes to arbitration', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3 }, true)
  const { team, host } = f.start()
  await team.start()
  assert.match(await team.createPeer('a1', '写新地区'), /样板还没通过/)
  let reviews = 0
  host.review = async request => {
    reviews++
    if (reviews > 1) {
      assert.match(request.prompt, /旧问题和作者回应/)
      if (reviews === 3) assert.equal((request.responses?.H1 as { text: string }).text, '已经补上')
      assert.doesNotMatch(request.prompt, /试一次失败和一次强硬/)
      assert.equal(request.history?.length, reviews - 1)
    }
    finish(request, { ...fail, issues: [{ id: 'H1', kind: 'hard', required: true, text: '第一处硬伤' },
      { id: 'A1', kind: 'advice', required: false, text: '第一次的意见' }] })
  }
  let arbitrated = false
  host.arbitrateBranch = async request => {
    arbitrated = true
    assert.match(request.prompt, /已退回三次/)
    assert.match(request.prompt, /第一次的意见/)
    assert.equal(team.status().awake, 3)
    finish(request, { ...pass, ruling: 'trim', notes: '只保留渡口冲突，删去外围城门线。', issues: [] })
  }
  const block = { id: 'branch:bell' }
  const outline = join(f.options.workDir, 'records/outlines/a1.json')
  writeFileSync(outline, JSON.stringify({ blocks: [block], next: [] }))
  await submitAndReview(team, 'a1', 'b1', { ...submission, blockId: block.id })
  assert.match(team.submitBranch('a2', submission, signal()), /只收这一条/)
  for (let i = 0; i < 2; i++) {
    await submitAndReview(team, 'a1', 'b1', { ...submission, blockId: block.id,
      branchId: 'b1', ...(i === 1 && { responses: { H1: { text: '已经补上' } } }) })
  }
  assert.equal(arbitrated, true)
  assert.equal(branch(team, 'b1').conclusion, 'failed')
  assert.equal(branch(team, 'b1').verdict?.ruling, 'hard')
  assert.doesNotMatch(readFileSync(outline, 'utf8'), /只保留渡口冲突/)
  host.review = async request => finish(request)
  await submitAndReview(team, 'a1', 'b1', { ...submission, blockId: block.id, branchId: 'b1', responses: { H1: { text: '已经修好', startId: 'dock' } } })
  assert.equal(branch(team, 'b1').conclusion, 'passed')
  assert.match(await team.createPeer('a1', '写新地区'), /名额已满/)
})

test('arbitration cannot pass an opening that failed public replay', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 3 }, true)
  const { team, host } = f.start()
  await team.start()
  host.review = async request => finish(request, { ...fail, walkable: false, complete: false,
    notes: '入口第一处选择已消失。', entryFailed: true,
    issues: [{ id: 'entry', kind: 'hard', required: true, text: '入口第一处选择已消失。' }],
  })
  let calls = 0
  host.arbitrateBranch = async request => {
    calls++
    finish(request, { ...pass, ruling: 'trim' })
  }
  await submitAndReview(team, 'a1')
  for (let i = 0; i < 2; i++) {
    await submitAndReview(team, 'a1', 'b1', { ...submission, branchId: 'b1', responses: { entry: { text: '已修', startId: 'dock' } } })
  }
  assert.equal(calls, 1)
  assert.equal(branch(team, 'b1').conclusion, 'failed')
  assert.equal(branch(team, 'b1').verdict?.ruling, 'hard')
  assert.match(branch(team, 'b1').verdict?.notes ?? '', /入口第一处选择已消失/)
  assert.match(await team.createPeer('a1', '写新地区'), /样板还没通过/)
})

test('invalid arbitration retries an alternate and then allows the sample to be submitted again', async t => {
  const f = fixture(t, { initialAgents: 2, maxAwake: 2 }, true)
  const { team, host } = f.start()
  await team.start()
  assert.equal(team.roster().length, 1)
  host.review = async request => finish(request, fail)
  const trials: BranchReviewRequest[] = []
  host.arbitrateBranch = async request => {
    trials.push(request)
    if (!request.alternate) writeFileSync(join(request.dir, 'verdict.json'), '{invalid')
    else throw new Error('备用模型暂不可用')
  }
  const blockId = 'branch:prototype'
  await submitAndReview(team, 'a1', 'b1', { ...submission, blockId })
  assert.match(team.submitBranch('a1', { ...submission, blockId: 'branch:other', branchId: 'b1' }, signal()), /同一个大纲块/)
  for (let i = 0; i < 2; i++) await submitAndReview(team, 'a1', 'b1', { ...submission, blockId, branchId: 'b1' })
  assert.deepEqual(trials.map(row => row.alternate), [false, true])
  assert.equal(existsSync(join(trials[0]!.dir, 'verdict.json')), false)
  assert.equal(branch(team, 'b1').conclusion, 'failed')
  await submitAndReview(team, 'a1', 'b1', { ...submission, blockId, branchId: 'b1' })
  assert.equal(trials.length, 4)
})

test('a review keeps each required issue until the reviewer explicitly resolves it', () => {
  const old = [
    { id: 'a', kind: 'hard', required: true, text: '走不到收场' },
    { id: 'b', kind: 'advice', required: true, text: '补上过桥的铺垫' },
    { id: 'c', kind: 'advice', required: false, text: '可以润色' },
  ] as const
  assert.deepEqual(remainingBranchIssues(old)?.map(row => row.id), ['a'])
  assert.deepEqual(remainingBranchIssues(old, ['a'])?.map(row => row.id), [])
  assert.equal(remainingBranchIssues(old, ['c']), undefined)
})

test('hard rulings keep the block closed and become eligible again after three returns', async t => {
  const f = fixture(t, {}, true)
  const { team, host } = f.start()
  await team.start()
  host.review = async request => finish(request, { ...fail,
    issues: [{ id: 'hard', required: true, kind: 'hard', text: '实际走到下一屏后卡住' }] })
  let trials = 0
  host.arbitrateBranch = async request => { trials++; finish(request, { ...pass, ruling: 'pass' }) }
  await submitAndReview(team, 'a1')
  for (let i = 1; i < 6; i++) await submitAndReview(team, 'a1', 'b1', { ...submission, branchId: 'b1', responses: { hard: { text: '已查', startId: 'dock' } } })
  assert.equal(trials, 2)
  assert.equal(branch(team, 'b1').conclusion, 'failed')
  assert.equal(branch(team, 'b1').verdict?.ruling, 'hard')
})

test('a new sample author takes over the original outline block and keeps the proof attribution', async t => {
  const f = fixture(t, { initialAgents: 2 }, true)
  const { team, host } = f.start()
  await team.start()
  host.review = async request => finish(request, fail)
  const blockId = 'branch:ferry', proofId = 'ferry-proof'
  const path = (member: string) => join(f.options.workDir, 'records/outlines', member + '.json')
  writeFileSync(path('a1'), JSON.stringify({ blocks: [{ id: blockId, kind: 'branch', owner: 'a1' }], next: [] }))
  const folder = join(f.options.workDir, 'records/starts')
  mkdirSync(folder, { recursive: true })
  const proof = join(folder, proofId + '.json')
  writeFileSync(proof, JSON.stringify({ author: 'a1', actions: [] }))
  await submitAndReview(team, 'a1', 'b1', { ...submission, blockId, proofId })
  host.states.set('a1', 'gone')
  await team.checkLimits()
  await submitAndReview(team, 'a2', 'b1', { ...submission, blockId, proofId, branchId: 'b1' })
  assert.deepEqual(JSON.parse(readFileSync(path('a1'), 'utf8')).blocks, [])
  assert.equal(JSON.parse(readFileSync(path('a2'), 'utf8')).blocks[0].owner, 'a2')
  assert.equal(JSON.parse(readFileSync(proof, 'utf8')).author, 'a1')
  assert.equal(branch(team, 'b1').memberId, 'a2')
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
  assert.equal(f.saved().queue[0].failures, 1)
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
  const f = fixture(t, { initialAgents: 2, maxAwake: 3 })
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

for (const decision of ['withdraw', 'arbitrate', 'retain-reproducible'] as const) {
  test(`a sleeping branch reader wakes for the author's objection and can ${decision}`, async t => {
    const f = fixture(t, { initialAgents: 1, maxAwake: 2 })
    const { team, host } = f.start()
    await team.start()
    const reply = Promise.withResolvers<string>()
    let closed = false, arbitrations = 0
    host.review = async request => {
      request.contact!({
        async send(text, signal) {
          assert.match(text, /异议 H1/)
          assert.equal(team.status().awake, 2)
          const result = await request.revise!(decision === 'withdraw'
            ? [JSON.stringify({ id: 'H1', kind: '撤回', evidence: '付钱会解锁乘船。' })] : [],
            decision !== 'withdraw' ? ['H1'] : [], signal)
          reply.resolve(result)
        },
        async close() { closed = true },
      })
      finish(request, { ...fail, issues: [{ id: 'H1', kind: 'hard', required: true, text: '付钱没有后果。',
        ...(decision === 'retain-reproducible' && { route: { seed: 1, actions: [{ choice: 'pay' }] } }) }] })
    }
    host.recheckDiscussionRoute = async () => true
    host.arbitrateBranch = async request => {
      arbitrations++
      assert.match(request.prompt, /只裁定 H1.*解锁/s)
      finish(request, { ...pass, resolved: ['H1'], ruling: 'pass', issues: [],
        ...(decision === 'arbitrate' && { resolvedEvidence: { H1: '登船选项已出现。' } }) })
    }
    await submitAndReview(team, 'a1')
    assert.equal(team.status().awake, 1)
    assert.equal(closed, false)
    const dir = join(f.options.dir, 'branch-reviews/b1/1')
    assert.ok(existsSync(join(dir, 'world')))
    assert.match(team.tell('a1', 'r-b1', '异议 H1 付钱后解锁乘船'), /已发/)
    assert.match(await reply.promise, decision === 'withdraw' ? /撤回/ : /裁定/)
    const retained = decision === 'retain-reproducible'
    await until(() => closed && host.heard('a1').some(text => retained ? /缺少当前观察/.test(text) : /通过/.test(text)))
    assert.equal(arbitrations, decision === 'withdraw' ? 0 : 1)
    assert.equal(branch(team, 'b1').attempts, 1)
    assert.equal(branch(team, 'b1').conclusion, retained ? 'failed' : 'passed')
    await until(() => !existsSync(join(dir, 'world')))
    assert.ok(existsSync(join(dir, 'verdict.json')))
  })
}

test('a running reviewer can ask a member and receive the answer before submitting', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const { team, host } = f.start()
  await team.start()
  const response = Promise.withResolvers<string>()
  host.review = async request => {
    request.contact!({ async send(text) { response.resolve(text) }, async close() {} })
    request.tell!('a1', '哪条规则读取船位？')
    assert.match(await response.promise, /登船读取/)
    finish(request)
  }
  assert.equal(team.submitBranch('a1', submission, signal()), BRANCH_TEXT.submitted('b1'))
  await until(() => host.heard('a1').some(text => /r-b1.*读取/s.test(text)))
  assert.match(team.tell('a1', 'r-b1', '登船读取船位'), /已发/)
  await waitForBranchReview(team, 'b1')
  assert.equal(branch(team, 'b1').conclusion, 'passed')
})

test('accepting one issue leaves other discussion items open and a decision survives authors replying on another item', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const { team, host } = f.start()
  await team.start()
  const judging = Promise.withResolvers<void>(), release = Promise.withResolvers<void>(), answer = Promise.withResolvers<string>()
  let closed = false
  host.review = async request => {
    request.contact!({
      async send(text, signal) {
        if (text.includes('异议 H2')) answer.resolve(await request.revise!([], ['H2'], signal))
      },
      async close() { closed = true },
    })
    finish(request, { ...fail, issues: ['H1', 'H2', 'H3'].map(id => ({ id, kind: 'hard', required: true, text: id })) })
  }
  host.arbitrateBranch = async request => {
    judging.resolve()
    await release.promise
    finish(request, { ...pass, ruling: 'pass', resolved: ['H2'], resolvedEvidence: { H2: '重新看到出口。' } })
  }
  await submitAndReview(team, 'a1')
  assert.doesNotMatch(team.tell('a1', 'r-b1', '接受 H1'), /审读结束/)
  assert.match(team.tell('a1', 'r-b1', '异议 H2 现在有出口'), /已发/)
  await judging.promise
  assert.match(team.tell('a1', 'r-b1', '接受 H3'), /已发/)
  release.resolve()
  assert.match(await answer.promise, /H2 裁定/)
  await until(() => closed)
  assert.deepEqual(branch(team, 'b1').discussionItems?.map(row => [row.id, row.state]),
    [['H1', '已接受'], ['H2', '已送裁定'], ['H3', '已接受']])
  assert.deepEqual(branch(team, 'b1').verdict?.issues?.map(row => row.id), ['H1', 'H3'])
})

test('restart sends outstanding objections to single issue arbitration without reattaching the reader', async t => {
  const f = fixture(t, { initialAgents: 1 })
  const initial = f.start()
  await initial.team.start()
  initial.host.review = async request => {
    request.contact!({ async send() {}, async close() {} })
    finish(request, { ...fail, issues: [{ id: 'H1', kind: 'hard', required: true, text: '出口不见了' }] })
  }
  await submitAndReview(initial.team, 'a1')
  assert.match(initial.team.tell('a1', 'r-b1', '异议 H1 河对岸有出口'), /已发/)
  assert.equal(f.saved().branches[0].discussionItems[0].state, '待回应')
  const restored = new Host()
  let total = 0
  restored.arbitrateBranch = async request => {
    total++
    assert.match(request.prompt, /只裁定 H1.*河对岸有出口/s)
    finish(request, { ...pass, ruling: 'pass', resolved: ['H1'], resolvedEvidence: { H1: '河对岸的出口实际可选。' } })
  }
  const { team } = f.start(undefined, restored)
  await team.start()
  await until(() => branch(team, 'b1').conclusion === 'passed')
  assert.equal(total, 1)
  assert.equal(restored.requests.length, 0)
  assert.equal(branch(team, 'b1').attempts, 1)
  assert.match(f.saved().branches[0].discussionItems[0].receipt, /出口实际可选/)
})

test('a late delivery failure from a cancelled discussion cannot close the new attempt', async t => {
  const f = fixture(t, { initialAgents: 1, maxAwake: 3 })
  const { team, host } = f.start()
  await team.start()
  const inFlight = Promise.withResolvers<AbortSignal>(), oldDelivery = Promise.withResolvers<void>(), failed = Promise.withResolvers<void>()
  let newClosed = false
  host.review = async request => {
    const first = request.attempt === 1
    request.contact!({
      async send(_text, signal) {
        if (first) { inFlight.resolve(signal); try { await oldDelivery.promise } finally { failed.resolve() } }
      },
      async close() { if (!first) newClosed = true },
    })
    finish(request, { ...fail, issues: [{ id: first ? 'H1' : 'H2', kind: 'hard', required: true, text: '出口不见了' }] })
  }
  await submitAndReview(team, 'a1')
  assert.match(team.tell('a1', 'r-b1', '请给出口走法'), /已发/)
  const oldSignal = await inFlight.promise
  await submitAndReview(team, 'a1', 'b1', { ...submission, branchId: 'b1' })
  assert.equal(oldSignal.aborted, true)
  oldDelivery.reject(new Error('旧会话投递失败'))
  await failed.promise
  await until(() => team.status().log.some(line => line.includes('旧会话投递失败')))
  assert.equal(newClosed, false)
  assert.match(team.tell('a1', 'r-b1', '接受 H2'), /已记录接受/)
})
