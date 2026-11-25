/*
 * 负责成员调度、支线验收队列、审查轮和反馈交回。
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, isAbsolute } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { LOOKING_TOOLS, clip, lineOf, show, size } from './activity.ts'
import { BRANCH_BENCH_DIR, cleanSubmission, prepareBranchReview, readVerdict } from './branch_review.ts'
import { TeamChecks, summarizeChecks, workFingerprint, type CheckSummary, type RunCheckProcess } from './checks.ts'
import {
  BRANCH_TEXT, DIGEST_SYSTEM, SYSTEM_TAG, branchFeedback, branchResult, branchReviewerPrompt, checksNotice, digestPrompt,
  fromPeer, handedBack, lightNotice, listRow, nudge, opening, PEER_TEXT, peerOpening,
  recordsNotice, resumed, settling, TOOL_TEXT,
} from './prompts.ts'
import { TeamPlaytests } from './playtests.ts'
import { Records } from './records.ts'
import { abortable, REVIEW_CANCELLED, type ReviewProgress } from '../review/types.ts'
import type {
  BranchRecord, BranchSubmission, BranchVerdict, Digest, Line, Member, MemberView, Message, ReviewOutcome,
  ReviewRunner, TeamHost, TeamModels, TeamOptions, TeamPhase, TeamQueueEntry, TeamStatus,
} from './types.ts'

/** Who may speak through the team besides its members: the person who owns the project. */
export const OWNER = '主人'

const waitee = (from: string): string => from === 'all' ? '任何人' : ` ${from} `

interface Saved {
  members: Member[]
  next: number
  running: boolean
  digests: Record<string, Digest>
  /** When the current run began, kept across restarts of the program so the time limit counts the whole run. */
  runStartedAt?: number | null
  /** The last multiple of lightEveryRules the members were asked to compare against LIGHT for. */
  lightMark?: number
  runId?: number
  review?: ReviewState
  nextBranch?: number
  branches?: BranchRecord[]
  queue?: TeamQueueEntry[]
  outbox?: Delivery[]
  idleCompactAt?: Record<string, number | null>
}

interface ReviewState {
  phase: TeamPhase
  round: number
  ruleBase: number | null
  deadline: number | null
  baseline: CheckSummary | null
  last: ReviewOutcome | null
  pendingHandback?: ReviewOutcome
  abortRequested?: boolean
  compacted?: string[]
  stopAtRules?: number
}

interface Delivery { memberId: string; text: string; wake: boolean; branchId?: string }

interface Runtime {
  member: Member
  /** Next idle compaction deadline; undefined while active, null after this idle period was handled. */
  idleCompactAt?: number | null
  digest: Digest | null
  /** Activity after the digest, oldest first. */
  tail: Line[]
  /** Whether the current turn has done anything besides looking at the team. */
  worked: boolean
  /** Turns in a row that ended without work. */
  emptyTurns: number
  timer: ReturnType<typeof setTimeout> | undefined
  folding: Promise<void> | undefined
  /** After a digest call failed: the time before which new activity does not start another one. */
  foldAfter: number
  error: string | null
  gone: boolean
  /** Set while the member sits in team_wait. */
  waiting: Waiting | undefined
  /** Messages handed to the member while it was working that it has not been seen to receive yet. */
  pending: Array<{ head: string; at: number }>
}

interface Waiting {
  /** A member id, the owner, or 'all'. */
  from: string
  until: number
  finish(text: string): void
}

const TAIL_LIMIT = 400
/** A handed-over message the member is never seen to receive is forgotten after this long. */
const PENDING_MS = 10 * 60_000
const flat = (text: string): string => text.replace(/\s+/g, ' ').trim()
/** How long a member's digest is left alone after a digest call failed, unless somebody asks to look. */
const FOLD_RETRY_MS = 5 * 60_000

/**
 * A loose team of peer agents. The team keeps the roster, carries what the members say to each other,
 * lets a member wait for an answer, keeps a rolling digest of each member's work for the others to read,
 * and wakes members that stopped. It does not tell anyone what to do.
 */
export class Team {
  private readonly members = new Map<string, Runtime>()
  private readonly bySession = new Map<string, Runtime>()
  private next = 1
  private running = false
  private runId = 0
  private runAbort = new AbortController()
  private reason: string | null = null
  private playerCalls = 0
  private readonly messages: Message[] = []
  private readonly logLines: string[] = []
  private readonly abort = new AbortController()
  private starting: Promise<void> | undefined
  private wasRunning = false
  private runStartedAt: number | null = null
  private lightMark = 0
  private resumeStartedAt: number | null = null
  private lastPrint: string | null = null
  private lastChangeAt = 0
  private reviewPauseAt: number | null = null
  private watchTimer: ReturnType<typeof setInterval> | undefined
  private countedRules: number | null
  private ruleCountJob: Promise<void> | undefined
  private review: ReviewState = {
    phase: 'generating', round: 0, ruleBase: null, deadline: null, baseline: null, last: null,
  }
  private readonly settlingMembers = new Set<string>()
  private settleTimer: ReturnType<typeof setTimeout> | undefined
  private forcedSettle = false
  private phaseJob: Promise<void> | undefined
  private reviewAbort: AbortController | undefined
  private reviewProgress: ReviewProgress | null = null
  private readonly queue: TeamQueueEntry[] = []
  private readonly outbox: Delivery[] = []
  private sendingRun: number | undefined
  private readonly branches = new Map<string, BranchRecord>()
  private readonly branchRuns = new Map<TeamQueueEntry, { abort: AbortController; done: Promise<void> }>()
  private nextBranch = 1
  private readonly creationsInFlight = new Set<AbortController>()
  private readonly compactions = new Map<string, Promise<boolean>>()
  private disposing = false

  readonly options: TeamOptions
  private readonly host: TeamHost
  private readonly models: TeamModels
  private readonly reviewRunner: ReviewRunner | undefined
  private readonly checks: TeamChecks | undefined
  private readonly playtests: TeamPlaytests
  readonly records: Records

  constructor(
    options: TeamOptions, host: TeamHost, models: TeamModels, runCheckProcess?: RunCheckProcess,
    reviewRunner?: ReviewRunner,
  ) {
    this.options = options
    this.host = host
    this.models = models
    this.reviewRunner = reviewRunner
    this.playtests = new TeamPlaytests(options, host, (id, text) => { if (this.generating) this.tell('试玩', id, text) },
      text => this.log(text))
    mkdirSync(options.dir, { recursive: true })
    this.records = new Records(options.workDir, options.dir)
    if (runCheckProcess) this.checks = new TeamChecks(options, runCheckProcess)
    this.countedRules = this.checks?.summary?.counted ?? null
    const saved = this.load()
    if (saved) {
      this.next = saved.next
      this.wasRunning = saved.running
      this.runId = saved.runId ?? 0
      if (saved.running) this.resumeStartedAt = saved.runStartedAt ?? null
      this.lightMark = saved.lightMark ?? 0
      if (saved.review) {
        const { phase, round, ruleBase = null, deadline, baseline, last, pendingHandback, abortRequested, compacted, stopAtRules } = saved.review
        this.review = { phase, round, ruleBase, deadline, baseline, last, pendingHandback, abortRequested, compacted, stopAtRules }
      }
      this.nextBranch = saved.nextBranch ?? 1
      for (const branch of saved.branches ?? []) this.branches.set(branch.id, branch)
      // Old review and wake entries have no branchId. Legacy b-prefixed sessions are ignored.
      this.queue.push(...(saved.queue ?? []).filter(job => job.kind === 'branchReview' && this.branches.has(job.branchId)))
      this.outbox.push(...(saved.outbox ?? []).filter(delivery => /^a\d+$/.test(delivery.memberId)))
      for (const { id, session, born, character, invitedBy } of saved.members) {
        if (!/^a\d+$/.test(id)) continue
        const runtime = this.adopt({ id, session, born, character, invitedBy })
        runtime.idleCompactAt = saved.idleCompactAt?.[id]
        runtime.digest = saved.digests[id] ?? null
      }
    }
    for (const message of this.readTail<Message>('messages.jsonl', 60)) this.messages.push(message)
  }

  // ---- state on disk ----

  private get statePath(): string { return join(this.options.dir, 'state.json') }

  private load(): Saved | undefined {
    if (!existsSync(this.statePath)) return undefined
    try { return JSON.parse(readFileSync(this.statePath, 'utf8')) as Saved } catch { return undefined }
  }

  private save(): void {
    if (this.disposing) return
    const live = this.live()
    const saved: Saved = {
      members: live.map(runtime => runtime.member), next: this.next, running: this.running,
      runStartedAt: this.runStartedAt, runId: this.runId, lightMark: this.lightMark,
      review: this.review, nextBranch: this.nextBranch, branches: [...this.branches.values()], queue: this.queue, outbox: this.outbox,
      idleCompactAt: Object.fromEntries(live.flatMap(({ member, idleCompactAt }) =>
        idleCompactAt === undefined ? [] : [[member.id, idleCompactAt]])),
      digests: Object.fromEntries(live.filter(runtime => runtime.digest).map(runtime => [runtime.member.id, runtime.digest as Digest])),
    }
    const temporary = `${this.statePath}.tmp`
    writeFileSync(temporary, JSON.stringify(saved, null, 2))
    renameSync(temporary, this.statePath)
  }

  private readTail<Row>(file: string, count: number): Row[] {
    const path = join(this.options.dir, file)
    if (!existsSync(path)) return []
    const rows: Row[] = []
    for (const line of readFileSync(path, 'utf8').split('\n').slice(-count - 1)) {
      if (line.trim() === '') continue
      try { rows.push(JSON.parse(line) as Row) } catch { /* a torn last line is skipped */ }
    }
    return rows.slice(-count)
  }

  /** Puts a line into the team's log, which the owner reads and the members are not shown. */
  note(text: string): void { this.log(text) }

  private log(text: string): void {
    const line = `${new Date().toISOString()} ${text}`
    this.logLines.push(line)
    if (this.logLines.length > 200) this.logLines.shift()
    try { appendFileSync(join(this.options.dir, 'team.log'), `${line}\n`) } catch { /* the log is a convenience */ }
  }

  private record(message: Message): void {
    this.messages.push(message)
    if (this.messages.length > 200) this.messages.shift()
    try { appendFileSync(join(this.options.dir, 'messages.jsonl'), `${JSON.stringify(message)}\n`) } catch { /* same */ }
  }

  // ---- roster ----

  private adopt(member: Member): Runtime {
    const runtime: Runtime = { member, digest: null, tail: [], worked: false, emptyTurns: 0, timer: undefined, folding: undefined, foldAfter: 0, error: null, gone: false, waiting: undefined, pending: [] }
    this.members.set(member.id, runtime)
    if (member.session) this.bySession.set(member.session, runtime)
    return runtime
  }

  private live(): Runtime[] { return [...this.members.values()].filter(runtime => !runtime.gone && runtime.member.session) }

  private get generating(): boolean { return this.running && this.review.phase === 'generating' }

  private awakeCount(): number {
    return this.live().length + this.creationsInFlight.size + this.branchRuns.size
  }

  private writeBranches(): void {
    try { this.records.writeBranches([...this.branches.values()], new Set(this.queue.map(job => job.branchId))) }
    catch (error) { this.log(`branch records could not be written: ${String(error)}`) }
  }

  private find(id: string): Runtime | undefined {
    const runtime = this.members.get(id.trim().toLowerCase())
    return runtime && !runtime.gone ? runtime : undefined
  }

  private ids(): string[] { return this.live().map(runtime => runtime.member.id) }

  roster(): Member[] { return this.live().map(runtime => runtime.member) }

  /** The member whose conversation this is, if it belongs to the team. */
  memberOfSession(session: string): Member | undefined {
    const runtime = this.bySession.get(session)
    return runtime && !runtime.gone ? runtime.member : undefined
  }

  get isRunning(): boolean { return this.running }
  get shouldResume(): boolean { return this.wasRunning }

  // ---- running and stopping ----

  private current(run: number): boolean { return run === this.runId && !this.disposing }

  /** Starts the team, or sets it going again. The first start creates the initial members. */
  start(): Promise<void> {
    if (this.running) return this.starting ?? Promise.resolve()
    this.checks?.cancel()
    const run = ++this.runId
    this.runAbort = new AbortController()
    this.running = true
    this.reason = null
    this.wasRunning = false
    this.runStartedAt = this.resumeStartedAt ?? Date.now()
    this.resumeStartedAt = null
    this.lastPrint = null
    this.lastChangeAt = Date.now()
    this.reviewPauseAt = this.inReview() ? this.lastChangeAt : null
    if (this.hoursExceeded(Date.now())) {
      this.stopForHours()
      return Promise.resolve()
    }
    this.forcedSettle = false
    this.starting = this.begin(run).then(() => {
      if (!this.current(run)) return
      this.writeBranches()
      this.watch()
    }).catch(error => {
      if (this.current(run)) this.stop(`启动失败：${error instanceof Error ? error.message : String(error)}`)
    }).finally(() => {
      if (!this.current(run)) return
      this.starting = undefined
      if (this.generating) {
        if (this.review.stopAtRules === undefined) {
          if (this.checks) this.checkRecords()
          this.considerReview()
        }
        this.drainQueue()
        this.compactIdleMembers(Date.now())
      } else {
        if (this.review.phase === 'settling') this.armSettleTimer()
        this.advanceReview()
      }
    })
    return this.starting
  }

  private async begin(run: number): Promise<void> {
    await this.playtests.recover()
    if (!this.current(run)) return
    if (this.live().length === 0) {
      while (this.options.initialAgents > 0 && this.awakeCount() >= this.options.maxAwake && this.branchRuns.size) {
        // If cleanup owns every slot, wait for room to create the first member.
        const firstDone = Promise.race([...this.branchRuns.values()].map(review => review.done))
        await abortable(firstDone, this.runAbort.signal)
        if (!this.current(run)) return
      }
      const created: Runtime[] = []
      while (created.length < this.options.initialAgents && this.awakeCount() < this.options.maxAwake) {
        const id = `a${this.next++}`
        const session = await this.host.create(id, this.runAbort.signal)
        if (!this.current(run)) return
        created.push(this.adopt({ id, session, born: new Date().toISOString() }))
        this.save()
        this.prepareRecords(id)
      }
      this.log(`team started with ${created.map(runtime => runtime.member.id).join(', ')}`)
      const ids = this.ids()
      await this.establishRuleBase()
      if (!this.current(run)) return
      for (const runtime of created) if (this.generating) this.host.deliver(runtime.member, opening(runtime.member.id, ids))
      return
    }
    for (const runtime of this.live()) {
      const { member } = runtime
      const alive = await this.host.revive(member).catch(error => {
        this.log(`${member.id} could not be revived: ${String(error)}`)
      })
      if (!this.current(run)) return
      if (alive === false) { this.drop(runtime, 'its conversation no longer exists'); continue }
      this.prepareRecords(runtime.member.id)
      runtime.emptyTurns = 0
    }
    await this.establishRuleBase()
    if (!this.current(run)) return
    for (const runtime of this.live()) {
      if (this.generating && this.review.stopAtRules === undefined
        && !this.outbox.some(delivery => delivery.memberId === runtime.member.id && delivery.wake)) {
        this.host.deliver(runtime.member, resumed())
      }
    }
    this.save()
    this.log(`team resumed with ${this.ids().join(', ') || 'no members'}`)
    if (this.live().length === 0 && this.running) await this.begin(run)
  }

  private prepareRecords(id: string): void {
    try { this.records.ensure(id) } catch (error) { this.log(`records for ${id} could not be created: ${error instanceof Error ? error.message : String(error)}`) }
  }

  /** Looks at the decision files and tells the members concerned about collisions, misplaced or lost entries. */
  private checkRecords(): void {
    let problems
    try { problems = this.records.scan(this.ids()) } catch (error) { this.log(`records check failed: ${error instanceof Error ? error.message : String(error)}`); return }
    for (const problem of problems) {
      this.log(`records: ${problem.text} (told ${problem.to.join(', ')})`)
      for (const id of problem.to) {
        const runtime = this.find(id)
        if (runtime) this.host.deliver(runtime.member, recordsNotice(problem.text))
      }
    }
  }

  private async establishRuleBase(): Promise<void> {
    await this.ruleCountJob
    await this.refreshRuleCount(true)
  }

  private async refreshRuleCount(quiet = false): Promise<void> {
    if (!this.checks || this.checks.running || this.ruleCountJob || !this.generating || this.review.stopAtRules !== undefined) return
    const { reviewEveryRules, maxRules, lightEveryRules } = this.options
    if (!(this.reviewRunner && reviewEveryRules > 0) && maxRules <= 0 && lightEveryRules <= 0) return
    const run = this.runId
    const job = this.checks.countRules(this.runAbort.signal).then(counted => {
      if (!this.current(run) || !this.generating) return
      const reached = this.observeRuleCount(counted)
      this.remindLight(counted, quiet, reached)
    })
    this.ruleCountJob = job
    try { await job } finally { this.ruleCountJob = undefined }
  }

  private observeRuleCount(counted: number | null): boolean {
    this.countedRules = counted
    if (counted !== null && this.review.ruleBase === null && this.review.phase !== 'handback') {
      this.review.ruleBase = counted
      this.save()
    }
    const maxRules = this.options.maxRules
    const reached = counted !== null && maxRules > 0 && counted >= maxRules
    if (reached && this.running && this.review.phase !== 'handback' && this.review.stopAtRules === undefined) {
      this.stopForRules(counted)
    }
    this.considerReview()
    return reached
  }

  private remindLight(counted: number | null, quiet: boolean, reached: boolean): void {
    const every = this.options.lightEveryRules
    if (counted === null || every <= 0 || quiet || !this.generating || reached) return
    const mark = Math.floor(counted / every) * every
    if (mark <= this.lightMark) return
    this.lightMark = mark
    this.save()
    this.note(`规则 ${counted} 条，提醒成员对照 LIGHT`)
    for (const runtime of this.live()) this.host.deliver(runtime.member, lightNotice(counted))
  }

  async checkNow(): Promise<void> {
    if (this.running && !this.generating) return
    const run = this.runId
    try { await this.runChecks() }
    catch (error) { if (this.current(run)) this.note(`检查失败：${String(error)}`) }
  }

  private async runChecks(): Promise<CheckSummary | null> {
    if (!this.checks) return null
    const run = this.runId
    let summary: CheckSummary | null = null
    if (this.ruleCountJob) await this.ruleCountJob
    await this.checks.run(() => this.current(run), (result, shouldNotify) => {
      if (!this.current(run)) return false
      const checks = summary = summarizeChecks(result)
      const memberFailures = result.members.filter(check => !check.ok).length
      this.note(`检查完成｜${checks.baseError ?? `基础检查 ${checks.passed}/${checks.total} 项通过`}｜规则 ${checks.ruleCount ?? '未取得'} 条｜成员检查 ${memberFailures}/${result.members.length} 项未通过`)
      const reached = this.observeRuleCount(checks.counted)
      const targets = shouldNotify && (this.generating || !this.running) && this.review.phase === 'generating'
        ? this.live() : []
      const notice = checksNotice(checks.failed, memberFailures, checks.baseError)
      for (const runtime of targets) {
        if (this.running && !reached) this.host.deliver(runtime.member, notice)
        else this.host.note(runtime.member, notice)
      }
      this.remindLight(checks.counted, false, reached)
      return targets.length > 0
    })
    return this.current(run) ? summary : null
  }

  private watch(): void {
    clearInterval(this.watchTimer)
    this.watchTimer = setInterval(() => {
      const run = this.runId
      void this.checkLimits().then(() => {
        if (this.current(run)) return this.refreshRuleCount()
      }).catch(error => { if (this.current(run)) this.log(`team watch failed: ${String(error)}`) })
    }, 60_000)
    this.watchTimer.unref?.()
  }

  /** Stops the run when it has used its time, no model can serve it, or the work directory has not changed for too long. */
  async checkLimits(now = Date.now()): Promise<void> {
    if (!this.running || this.starting) return
    const run = this.runId
    const { stallMinutes } = this.options
    if (this.hoursExceeded(now)) {
      this.stopForHours()
      return
    }
    if (this.host.anyModel && !this.host.anyModel()) {
      this.stop('模型池里没有能用的模型')
      return
    }
    const gone = await Promise.all(this.live().map(async runtime => {
      const { member } = runtime
      if (this.host.state(member) === 'gone') return runtime
      if (this.host.online?.(member) === false) {
        // A failed probe is inconclusive. Only an explicit negative releases the slot.
        const exists = await this.host.sessionExists?.(member).catch(() => undefined)
        if (exists === false) return runtime
      }
    }))
    if (!this.current(run)) return
    const missing = gone.filter((runtime): runtime is Runtime => runtime !== undefined && !runtime.gone)
    for (const runtime of missing) this.drop(runtime, 'its conversation no longer exists')
    if (missing.length) this.save()
    this.drainQueue()
    this.advanceReview()
    this.compactIdleMembers(now)
    if (stallMinutes <= 0 || this.inReview()) return
    let print: string
    try { print = await workFingerprint(this.options.workDir) } catch (error) { this.log(`work directory scan failed: ${String(error)}`); return }
    if (!this.current(run) || this.inReview()) return
    if (print !== this.lastPrint) { this.lastPrint = print; this.lastChangeAt = now; return }
    if (now - this.lastChangeAt >= stallMinutes * 60_000) this.stop(`工作目录 ${stallMinutes} 分钟没有变化`)
  }

  private inReview(): boolean { return this.review.phase === 'reviewing' || this.review.phase === 'handback' }

  private hoursExceeded(now: number): boolean {
    return this.options.maxHours > 0 && this.runStartedAt !== null && now - this.runStartedAt >= this.options.maxHours * 3_600_000
  }

  private stopForHours(): void { this.stop(`这次运行满 ${this.options.maxHours} 小时`) }

  private stopForRules(counted: number): void {
    this.stop(`有效规则 ${counted} 条，达到上限 ${this.options.maxRules} 条`, '等待已中断。')
  }
  private drop(runtime: Runtime, why: string): void {
    runtime.gone = true
    clearTimeout(runtime.timer)
    runtime.waiting?.finish('你已经不在队伍里了。')
    this.bySession.delete(runtime.member.session)
    this.settlingMembers.delete(runtime.member.id)
    void this.release(runtime)
    this.log(`${runtime.member.id} left the team: ${why}`)
  }

  /** Stops every member where it is. Their conversations stay; "start" sets them going again. */
  stop(reason: string | null = null, waitMessage = '队伍停下了，不用再等。'): void {
    if (!this.running && reason === null) return
    const was = this.running
    this.running = false
    this.runId++
    this.runAbort.abort()
    this.starting = undefined
    this.reason = reason
    this.runStartedAt = null
    clearInterval(this.watchTimer)
    this.watchTimer = undefined
    this.pauseReview()
    this.checks?.cancel()
    for (const runtime of this.live()) {
      clearTimeout(runtime.timer)
      runtime.timer = undefined
      runtime.waiting?.finish(waitMessage)
      if (was) {
        this.halt(runtime)
        void this.release(runtime)
      }
    }
    this.save()
    this.log(reason ? `team stopped: ${reason}` : 'team stopped')
  }

  /** Cancel local work and leave resumable state on disk. */
  dispose(): void {
    this.save()
    this.disposing = true
    this.running = false
    this.runAbort.abort()
    this.pauseReview()
    for (const runtime of this.members.values()) { clearTimeout(runtime.timer); runtime.waiting?.finish('程序要关闭了，等待中断。') }
    this.abort.abort()
    clearInterval(this.watchTimer)
    this.checks?.dispose()
  }

  private halt(runtime: Runtime): void {
    try { this.host.halt(runtime.member) }
    catch (error) { this.log(`${runtime.member.id} could not be stopped: ${String(error)}`) }
  }

  private async release(runtime: Runtime): Promise<void> {
    try { await this.host.release?.(runtime.member) }
    catch (error) { this.log(`${runtime.member.id} could not be released: ${String(error)}`) }
  }

  private pauseReview(): void {
    this.playtests.cancel()
    clearTimeout(this.settleTimer)
    this.settleTimer = undefined
    for (const { abort } of this.branchRuns.values()) abort.abort()
    this.cancelCreations()
    this.reviewAbort?.abort()
    this.reviewProgress = null
  }

  // ---- review rounds ----

  private reviewRulesLeft(): number | null {
    const { reviewEveryRules } = this.options
    if (reviewEveryRules <= 0 || this.countedRules === null || this.review.ruleBase === null) return null
    return Math.max(0, reviewEveryRules - (this.countedRules - this.review.ruleBase))
  }

  private considerReview(): void {
    if (this.reviewRulesLeft() === 0) this.requestReview()
  }

  private saveReview(update: Partial<ReviewState>): void {
    const previous = this.review
    this.review = { ...previous, ...update }
    try { this.save() }
    catch (error) { this.review = previous; throw error }
  }

  /** Request a round now. Returns true when the team entered settling. */
  requestReview(): boolean {
    if (!this.generating || this.starting || this.review.stopAtRules !== undefined) return false
    if (!this.reviewRunner) {
      this.log('review skipped: no review runner is configured')
      this.review.ruleBase = this.countedRules
      this.save()
      return false
    }
    this.review.phase = 'settling'
    this.playtests.cancel()
    this.reviewProgress = null
    this.review.round++
    this.review.compacted = []
    this.review.baseline = null
    this.review.abortRequested = false
    this.review.deadline = Date.now() + this.options.reviewSettleMinutes * 60_000
    this.forcedSettle = false
    this.settlingMembers.clear()
    const working = this.live().filter(runtime => this.host.state(runtime.member) === 'working')
    for (const runtime of working) this.settlingMembers.add(runtime.member.id)
    for (const runtime of this.live()) {
      clearTimeout(runtime.timer)
      runtime.timer = undefined
    }
    this.save()
    for (const runtime of working) this.host.deliver(runtime.member, settling())
    this.armSettleTimer()
    this.advanceReview()
    return true
  }

  /** Cancel an active or paused round. The runner must stop all work before handback. */
  abortReview(): boolean {
    if (this.review.abortRequested) return false
    if (this.review.phase !== 'settling' && this.review.phase !== 'reviewing') return false
    this.review.abortRequested = true
    if (this.review.phase === 'settling') {
      clearTimeout(this.settleTimer)
      this.settleTimer = undefined
      this.checks?.cancel()
    }
    this.save()
    this.reviewAbort?.abort(REVIEW_CANCELLED)
    this.advanceReview()
    return true
  }

  private armSettleTimer(): void {
    clearTimeout(this.settleTimer)
    this.settleTimer = setTimeout(() => {
      this.settleTimer = undefined
      this.advanceReview()
    }, Math.max(0, (this.review.deadline ?? 0) - Date.now()))
    this.settleTimer.unref?.()
  }

  private advanceReview(): void {
    if ((!this.running && !this.review.abortRequested) || this.disposing || this.starting || this.phaseJob || this.review.phase === 'generating') return
    try {
      if (!this.reviewRunner && this.review.phase !== 'handback') {
        this.log('review skipped: no review runner is configured')
        this.saveReview({ phase: 'handback', abortRequested: false })
      }
      if (this.review.phase === 'settling' && !this.review.abortRequested) {
        if (!this.forcedSettle && Date.now() >= (this.review.deadline ?? 0)) {
          this.forcedSettle = true
          this.settlingMembers.clear()
          this.cancelCreations()
          for (const { abort } of this.branchRuns.values()) abort.abort()
          for (const runtime of this.live()) if (this.host.state(runtime.member) === 'working') this.halt(runtime)
        }
        if (this.creationsInFlight.size || this.branchRuns.size
          || this.live().some(runtime => this.host.state(runtime.member) === 'working')) return
        clearTimeout(this.settleTimer)
        this.settleTimer = undefined
      }
    } catch (error) {
      this.pauseReviewOnError(error)
      return
    }
    const run = this.runId
    this.phaseJob = Promise.resolve().then(() => this.runReviewPhase(run)).catch(error => {
      if (this.current(run)) this.pauseReviewOnError(error)
    }).finally(() => {
      this.phaseJob = undefined
      this.advanceReview()
    })
  }

  private pauseReviewOnError(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error)
    const { phase, round, last } = this.review
    if (phase === 'handback' && last?.round === round && last.error === undefined) this.review.pendingHandback = last
    this.review.abortRequested = false
    this.review.last = { round, error: message }
    try { this.stop('审查出错，已暂停：' + message) }
    catch (stopError) { this.log(`could not persist the review pause: ${String(stopError)}`) }
  }

  private async runReviewPhase(run: number): Promise<void> {
    if (!this.current(run)) return
    if (this.review.phase === 'settling') {
      const round = this.review.round
      await this.checks?.whenIdle()
      if (!this.current(run) || this.review.phase !== 'settling' || round !== this.review.round) return
      if (this.review.abortRequested) {
        this.review.abortRequested = false
        this.review.last = { round, aborted: true }
        this.handback(this.countedRules)
        return
      }
      const baseline = await this.runChecks()
      if (!this.current(run) || this.review.phase !== 'settling' || round !== this.review.round) return
      if (this.review.abortRequested) return
      this.saveReview({ phase: 'reviewing', baseline })
      this.reviewPauseAt = Date.now()
    }
    if (this.review.phase === 'reviewing') {
      const abort = new AbortController()
      this.reviewAbort = abort
      if (this.review.abortRequested) abort.abort(REVIEW_CANCELLED)
      const outcome: ReviewOutcome = { round: this.review.round }
      const preparing = Promise.all(this.live().filter(({ member }) => this.host.online?.(member) !== false).map(async runtime => {
        const { member } = runtime
        if (this.options.compactOnReview && !abort.signal.aborted && !this.review.compacted?.includes(member.id)) {
          await this.compact(runtime, { round: outcome.round, signal: abort.signal })
        } else {
          const maintenance = this.compactions.get(member.session)
          if (maintenance) await abortable(maintenance, abort.signal).catch(error => {
            if (!abort.signal.aborted) throw error
          })
        }
        if (this.current(run) && this.review.phase === 'reviewing' && this.review.round === outcome.round) {
          await this.release(runtime)
        }
      }))
      try {
        outcome.result = await this.reviewRunner!({
          round: this.review.round, workDir: this.options.workDir, teamDir: this.options.dir,
          branches: structuredClone([...this.branches.values()]), baseline: this.review.baseline, signal: abort.signal,
          archive: this.options.reviewCommit ? { log: text => this.log(text) } : undefined,
          progress: value => { if (this.current(run) && this.review.phase === 'reviewing') this.reviewProgress = value },
        })
      } catch (error) {
        if (!abort.signal.aborted) {
          outcome.error = error instanceof Error ? error.message : String(error)
          abort.abort()
        }
      } finally {
        try { await preparing } finally { this.reviewAbort = undefined }
      }
      if (!this.current(run)) return
      if (outcome.error !== undefined) {
        this.pauseReviewOnError(outcome.error)
        return
      }
      if (outcome.result?.mergeError) {
        this.review.last = outcome
        if (!outcome.result.rollbackPending) {
          this.review.phase = 'generating'
          this.review.abortRequested = false
        }
        this.reviewProgress = null
        this.review.ruleBase = null
        this.stop('合并出错，等待主人处理')
        return
      }
      if (this.review.abortRequested) {
        if (!outcome.result?.merged) {
          if (!outcome.result?.feedbackPath && outcome.result?.gate.reasons[0] !== '中止') delete outcome.result
          outcome.aborted = true
        }
      } else if (abort.signal.aborted) return
      this.saveReview({ phase: 'handback', last: outcome, abortRequested: false })
    }
    if (this.review.phase === 'handback') {
      await this.checks?.whenIdle()
      if (!this.current(run)) return
      const checks = await this.runChecks()
      if (this.current(run)) this.handback(checks?.counted ?? null)
    }
  }

  private handback(counted: number | null): void {
    const last = this.review.pendingHandback ?? this.review.last
    const result = last?.round === this.review.round ? last.result : undefined
    const messages: Delivery[] = []
    for (const branch of this.branches.values()) {
      const issues = result?.branchIssues[branch.id]
      if (issues && this.find(branch.memberId)) {
        messages.push({ memberId: branch.memberId, text: branchFeedback(branch.id, issues), wake: false })
      }
    }
    const feedback = result?.feedbackPath
    const path = feedback && !isAbsolute(feedback) && !feedback.split(/[\\/]/).includes('..') ? feedback : undefined
    for (const runtime of this.live()) {
      messages.push({ memberId: runtime.member.id, text: handedBack(path, result?.merged), wake: true })
    }
    const outboxSize = this.outbox.length
    this.outbox.push(...messages)
    try {
      this.saveReview({ phase: 'generating', last, pendingHandback: undefined, ruleBase: counted, deadline: null,
        ...(counted !== null && this.options.maxRules > 0 && counted >= this.options.maxRules && { stopAtRules: counted }) })
    } catch (error) { this.outbox.length = outboxSize; throw error }
    this.reviewProgress = null
    this.settlingMembers.clear()
    if (this.reviewPauseAt !== null) this.lastChangeAt += Date.now() - this.reviewPauseAt
    this.reviewPauseAt = null
    this.drainQueue()
  }

  private deliveryTarget(entry: Delivery): Runtime | undefined {
    const author = this.find(entry.memberId)
    if (author && this.host.state(author.member) !== 'gone') return author
    const invitedBy = entry.branchId && this.branches.get(entry.branchId)?.invitedBy
    const inviter = invitedBy ? this.find(invitedBy) : undefined
    if (inviter && this.host.state(inviter.member) !== 'gone') return inviter
  }

  /** Keep deliveries until the host acknowledges them or no recipient remains. */
  private async flushOutbox(): Promise<void> {
    const run = this.runId
    if (!this.generating || this.starting || this.sendingRun === run) return
    this.sendingRun = run
    const signal = this.runAbort.signal
    const deferred = new Set<string>()
    try {
      // A round can start while a send is awaited. Later entries wait for the handback.
      for (let index = 0; index < this.outbox.length && this.current(run) && this.generating;) {
        const entry = this.outbox[index]!
        const runtime = this.deliveryTarget(entry)
        const recipient = runtime?.member.id ?? entry.memberId
        if (deferred.has(recipient)) { index++; continue }
        try {
          const wake = entry.wake && this.review.stopAtRules === undefined
          if (runtime) {
            if (wake && this.isCompacting(runtime.member.session)) {
              deferred.add(recipient)
              index++
              continue
            }
            const text = recipient === entry.memberId ? entry.text
              : `${SYSTEM_TAG}作者 ${entry.memberId} 已离队，转交支线 ${entry.branchId} 的验收消息。\n\n${entry.text}`
            if (this.host.sendDurable) await this.host.sendDurable(runtime.member, text, wake, signal)
            else if (wake) this.host.deliver(runtime.member, text)
            else this.host.note(runtime.member, text)
          }
          if (!this.current(run)) return
          this.outbox.splice(index, 1)
          try { this.save() } catch (error) { this.outbox.splice(index, 0, entry); throw error }
          if (!runtime) this.log(`discarded delivery${entry.branchId ? ` for branch ${entry.branchId}` : ''} to ${entry.memberId}: no surviving recipient`)
        } catch (error) {
          if (!this.current(run)) return
          this.log(`delivery to ${recipient} will be retried: ${String(error)}`)
          deferred.add(recipient)
          index++
        }
      }
      if (this.current(run) && this.review.stopAtRules !== undefined
        && !this.outbox.some(entry => this.deliveryTarget(entry))) {
        const counted = this.review.stopAtRules
        delete this.review.stopAtRules
        this.stopForRules(counted)
      }
    } finally {
      if (this.sendingRun === run) this.sendingRun = undefined
    }
  }

  // ---- what the host reports ----

  /** One recorded event of a member's conversation. */
  onEvent(session: string, event: unknown): void {
    const runtime = this.bySession.get(session)
    if (!runtime || runtime.gone) return
    const line = lineOf(event)
    if (!line) return
    if (line.kind === 'heard' && runtime.pending.length > 0) runtime.pending = runtime.pending.filter(item => !line.text.startsWith(item.head))
    if (line.kind === 'heard' && line.text.startsWith(SYSTEM_TAG)) return
    if (line.kind === 'call' && line.tool && !LOOKING_TOOLS.has(line.tool)) runtime.worked = true
    runtime.tail.push(line)
    if (runtime.tail.length > TAIL_LIMIT) runtime.tail.splice(0, runtime.tail.length - TAIL_LIMIT)
    // A turn can run for hours, so the digest follows the work as it happens instead of waiting for the turn to end.
    if (Date.now() >= runtime.foldAfter) void this.fold(runtime, false)
  }

  /** A member began or ended a turn. */
  onState(session: string, state: 'working' | 'idle'): void {
    const runtime = this.bySession.get(session)
    if (!runtime || runtime.gone) return
    clearTimeout(runtime.timer)
    runtime.timer = undefined
    if (state === 'working') {
      if (runtime.idleCompactAt !== undefined) {
        delete runtime.idleCompactAt
        this.save()
      }
      return
    }
    if (this.running && this.host.compact && this.options.compactIdleMinutes > 0 && runtime.idleCompactAt === undefined) {
      runtime.idleCompactAt = Date.now() + this.options.compactIdleMinutes * 60_000
      this.save()
    }
    runtime.emptyTurns = runtime.worked ? 0 : runtime.emptyTurns + 1
    runtime.worked = false
    void this.fold(runtime, false)
    this.settlingMembers.delete(runtime.member.id)
    if (this.generating) this.schedule(runtime)
    else this.advanceReview()
  }

  /** Checks model-step admission. The host keeps rejected input in its inbox. */
  canStep(session: string): boolean {
    const runtime = this.bySession.get(session)
    if (!runtime) return true
    if (this.isCompacting(session)
      || this.review.stopAtRules !== undefined) return false
    if (this.review.phase === 'settling') return this.running && this.settlingMembers.has(runtime.member.id)
    return this.review.phase === 'generating'
  }

  isCompacting(session: string): boolean {
    return this.compactions.has(session)
  }

  private compactIdleMembers(now: number): void {
    const delay = this.options.compactIdleMinutes * 60_000
    if (!this.generating || this.starting || this.review.stopAtRules !== undefined || !this.host.compact || delay <= 0) return
    let armed = false
    for (const runtime of this.live()) {
      const { id, session } = runtime.member
      if (this.host.online?.(runtime.member) === false || this.host.state(runtime.member) !== 'idle' || runtime.waiting || this.isCompacting(session)
        || this.outbox.some(entry => entry.memberId === id && entry.wake)) continue
      if (runtime.idleCompactAt === undefined) {
        runtime.idleCompactAt = now + delay
        armed = true
      } else if (runtime.idleCompactAt !== null && now >= runtime.idleCompactAt) {
        this.log(`idle context compaction started for ${id}`)
        void this.compact(runtime).then(() => { this.drainQueue(); this.advanceReview() })
      }
    }
    if (armed) this.save()
  }

  private async compact(runtime: Runtime, review?: { round: number; signal: AbortSignal }): Promise<void> {
    if (!this.host.compact || !this.running) return
    const run = this.runId
    const session = runtime.member.session
    const job = this.compactions.get(session) ?? this.startCompaction(runtime, review?.signal)
    // A review can join maintenance already started by the idle watcher. Its handback
    // must still be able to stop waiting when the owner cancels that review.
    const compacted = review ? await abortable(job, review.signal).catch(error => {
      if (review.signal.aborted) return false
      throw error
    }) : await job
    if (compacted && review && this.current(run) && !review.signal.aborted
      && this.review.round === review.round && this.review.phase === 'reviewing') {
      (this.review.compacted ??= []).push(runtime.member.id)
      this.save()
    }
  }

  private startCompaction(runtime: Runtime, reviewSignal?: AbortSignal): Promise<boolean> {
    const member = runtime.member
    const run = this.runId
    const timeout = new AbortController()
    const timer = setTimeout(() => timeout.abort(), Math.min(this.options.compactMinutes * 60_000, 2 ** 31 - 1))
    const signal = AbortSignal.any([this.runAbort.signal, timeout.signal, ...(reviewSignal ? [reviewSignal] : [])])
    const job = Promise.resolve().then(async () => {
      signal.throwIfAborted()
      await abortable(this.host.compact!(member, signal), signal)
      signal.throwIfAborted()
      if (this.current(run) && this.host.state(member) === 'idle') {
        runtime.idleCompactAt = null
        this.save()
      }
      return true
    }).catch(error => {
      if (timeout.signal.aborted) this.log(`context compaction timed out for ${member.id}`)
      else if (signal.aborted) this.log(`context compaction cancelled for ${member.id}`)
      else this.log(`context compaction failed for ${member.id}: ${String(error)}`)
      if (this.current(run) && this.options.compactIdleMinutes > 0 && this.host.state(member) === 'idle') {
        runtime.idleCompactAt = Date.now() + this.options.compactIdleMinutes * 60_000
        this.save()
      }
      return false
    }).finally(() => {
      clearTimeout(timer)
      this.compactions.delete(member.session)
    })
    this.compactions.set(member.session, job)
    return job
  }

  /** Refresh member and decision state before a model request. */
  onModelRequest(session: string): void {
    const runtime = this.bySession.get(session)
    if (!runtime || runtime.gone || !this.canStep(session)) return
    if (runtime.idleCompactAt !== undefined) {
      delete runtime.idleCompactAt
      this.save()
    }
    runtime.error = null
    if (this.generating) this.checkRecords()
  }

  /** A member's turn failed. */
  onError(session: string, message: string): void {
    const runtime = this.bySession.get(session)
    if (!runtime || runtime.gone) return
    runtime.error = clip(message, 300)
    this.log(`${runtime.member.id} error: ${runtime.error}`)
  }

  private schedule(runtime: Runtime): void {
    const seconds = Math.min(this.options.nudgeSeconds * 2 ** runtime.emptyTurns, this.options.nudgeMaxSeconds)
    runtime.timer = setTimeout(() => {
      runtime.timer = undefined
      void this.wake(runtime)
    }, seconds * 1000)
    runtime.timer.unref?.()
  }

  private async wake(runtime: Runtime): Promise<void> {
    const run = this.runId
    const idle = () => this.current(run) && this.generating && this.review.stopAtRules === undefined
      && !runtime.gone
      && this.host.state(runtime.member) === 'idle' && !runtime.timer
    if (!idle()) return
    let ready = true
    try { if (this.host.ready) ready = await this.host.ready(runtime.member) }
    catch (error) { this.log(`Could not wake ${runtime.member.id}: ${String(error)}`); ready = false }
    const maintenance = this.compactions.get(runtime.member.session)
    if (maintenance) await maintenance
    if (!idle()) return
    if (ready) this.host.deliver(runtime.member, nudge())
    else this.schedule(runtime)
  }

  // ---- the digest ----

  /**
   * Folds activity into the member's digest once enough has piled up. The newest lines always stay as they are.
   * One fold runs at a time per member; callers that need the result wait for it.
   */
  private fold(runtime: Runtime, wait: boolean): Promise<void> {
    if (runtime.folding) return wait ? runtime.folding : Promise.resolve()
    if (size(runtime.tail) < this.options.digestChars) return Promise.resolve()
    runtime.folding = (async () => {
      while (size(runtime.tail) >= this.options.digestChars && !this.abort.signal.aborted) {
        const available = runtime.tail.length - this.options.keepLines
        if (available <= 0) break
        let count = 0
        let chars = 0
        while (count < available && chars < this.options.digestChars * 2) chars += runtime.tail[count++]!.text.length + 12
        const taken = runtime.tail.slice(0, count)
        const text = (await this.models.summarize(DIGEST_SYSTEM, digestPrompt(runtime.member.id, runtime.digest?.text ?? '', taken), this.abort.signal)).trim()
        this.abort.signal.throwIfAborted()
        if (text === '') throw new Error('the digest came back empty')
        runtime.digest = { text, upto: taken.at(-1)!.seq, at: new Date().toISOString() }
        // Lines that arrived during the call stay; only the folded ones are removed.
        runtime.tail = runtime.tail.filter(line => !taken.includes(line))
        runtime.foldAfter = 0
        this.save()
      }
    })().catch(error => { runtime.foldAfter = Date.now() + FOLD_RETRY_MS; this.log(`digest of ${runtime.member.id} failed: ${error instanceof Error ? error.message : String(error)}`) }).finally(() => { runtime.folding = undefined })
    return wait ? runtime.folding : Promise.resolve()
  }

  private headline(runtime: Runtime): string {
    const first = runtime.digest?.text.split('\n').find(line => line.trim() !== '')?.replace(/^当前[:：]\s*/, '')
    if (first) return clip(first, 120)
    const said = runtime.tail.findLast(line => line.kind === 'said')
    return said ? clip(said.text, 120) : ''
  }

  private stateText(runtime: Runtime): string {
    if (runtime.waiting) {
      const left = Math.max(1, Math.ceil((runtime.waiting.until - Date.now()) / 60_000))
      return `在等${waitee(runtime.waiting.from)}回话（最多再等约 ${left} 分钟）`
    }
    const state = this.host.state(runtime.member)
    return state === 'working' ? '正在工作' : state === 'idle' ? '停着' : '不在运行'
  }

  // ---- what members can do ----

  private reserveCreation(): AbortController | undefined {
    this.drainQueue()
    if (this.awakeCount() >= this.options.maxAwake) return undefined
    const slot = new AbortController()
    this.creationsInFlight.add(slot)
    return slot
  }

  private releaseCreation(slot: AbortController, run: number): void {
    this.creationsInFlight.delete(slot)
    if (this.current(run)) {
      this.drainQueue()
      this.advanceReview()
    }
  }

  async createPeer(by: string, brief: string, character?: string, caller?: AbortSignal): Promise<string> {
    const inviter = this.find(by)
    if (!inviter || !this.generating || this.starting || this.review.stopAtRules !== undefined) return BRANCH_TEXT.unavailable
    const task = brief.trim()
    const role = character ? flat(character) || undefined : undefined
    if (!task) return PEER_TEXT.empty
    if (caller?.aborted) return PEER_TEXT.interrupted
    const slot = this.reserveCreation()
    if (!slot) return PEER_TEXT.full
    const run = this.runId
    const round = this.review.round
    const signal = caller ? AbortSignal.any([caller, slot.signal]) : slot.signal
    const id = `a${this.next++}`
    try {
      this.save()
      const session = await abortable(this.host.create(id, signal), signal)
      if (signal.aborted || !this.current(run) || !this.generating || this.review.round !== round
        || this.review.stopAtRules !== undefined) return PEER_TEXT.interrupted
      if (!session || this.bySession.has(session)) throw new Error('expected a fresh peer session')
      const born = new Date().toISOString()
      this.adopt({ id, session, born, character: role, invitedBy: inviter.member.id })
      this.outbox.push({ memberId: id, text: peerOpening(id, inviter.member.id, task, role), wake: true })
      // Persist the roster and first assignment together before any delivery or wake-up.
      try { this.save() } catch (error) {
        this.outbox.pop()
        this.members.delete(id)
        this.bySession.delete(session)
        throw error
      }
      this.prepareRecords(id)
      this.record({ at: born, from: inviter.member.id, to: id, text: task })
      this.log(`${inviter.member.id} invited ${id} to join the team`)
      return PEER_TEXT.joined(id)
    } catch (error) {
      if (signal.aborted || !this.current(run)) return PEER_TEXT.interrupted
      this.log(`${by} could not create peer ${id}: ${String(error)}`)
      return PEER_TEXT.failed
    } finally {
      this.releaseCreation(slot, run)
    }
  }

  private cancelCreations(): void {
    for (const slot of this.creationsInFlight) slot.abort()
    this.creationsInFlight.clear()
  }

  submitBranch(by: string, input: BranchSubmission & { title: string; branchId?: string }, signal: AbortSignal): string {
    const runtime = this.find(by)
    if (!runtime || !this.generating || this.starting || this.review.stopAtRules !== undefined
      || signal.aborted) return BRANCH_TEXT.unavailable
    const id = input.branchId?.trim()
    const previous = id ? this.branches.get(id) : undefined
    if (id && previous?.memberId !== by) return BRANCH_TEXT.notOwned
    if (id && this.queue.some(job => job.branchId === id)) return BRANCH_TEXT.pending(id)
    if (this.playtests.awaitingReport(by)
      || runtime.pending.some(item => item.head.startsWith(fromPeer('试玩', false)))) {
      return BRANCH_TEXT.playtestBeforeSubmit
    }
    const submission = cleanSubmission(input)
    if (!input.title.trim() || !submission) return BRANCH_TEXT.invalidSubmission
    const branch: BranchRecord = {
      id: previous?.id ?? `b${this.nextBranch++}`, memberId: by, title: flat(input.title), submission,
      invitedBy: runtime.member.invitedBy,
      attempts: previous?.attempts ?? 0, conclusion: previous?.conclusion, verdict: previous?.verdict,
    }
    this.branches.set(branch.id, branch)
    this.queue.push({ kind: 'branchReview', branchId: branch.id, failures: 0 })
    try { this.save() } catch (error) {
      this.queue.pop()
      if (previous) this.branches.set(previous.id, previous)
      else { this.branches.delete(branch.id); this.nextBranch-- }
      throw error
    }
    this.writeBranches()
    this.drainQueue()
    return BRANCH_TEXT.submitted(branch.id)
  }

  private drainQueue(): void {
    if (!this.generating || this.starting) return
    if (this.review.stopAtRules === undefined) {
      for (const job of this.queue) {
        if (this.awakeCount() >= this.options.maxAwake) break
        if (!this.branchRuns.has(job)) this.startBranchReview(job)
      }
    }
    void this.flushOutbox()
  }

  private startBranchReview(job: TeamQueueEntry): void {
    const abort = new AbortController()
    const run = this.runId
    const done = this.runBranchReview(job, abort.signal).catch(error => {
      if (this.current(run) && !abort.signal.aborted) {
        this.log(`branch review ${job.branchId} could not be recorded: ${String(error)}`)
        try { this.stop('支线验收记录写入失败，已暂停。') }
        catch (stopError) { this.log(`could not persist the team pause: ${String(stopError)}`) }
      }
    }).finally(() => {
      this.branchRuns.delete(job)
      this.drainQueue()
      this.advanceReview()
    })
    this.branchRuns.set(job, { abort, done })
  }

  private async runBranchReview(job: TeamQueueEntry, signal: AbortSignal): Promise<void> {
    const branch = this.branches.get(job.branchId)!
    let verdict: BranchVerdict | undefined
    while (job.failures < 2 && !verdict) {
      if (signal.aborted) return
      const workspaceDir = join(this.options.dir, 'branch-reviews')
      const root = join(workspaceDir, branch.id)
      let dir = join(root, String(++branch.attempts))
      while (existsSync(dir)) dir = join(root, String(++branch.attempts))
      this.save()
      const timeout = new AbortController()
      const timer = setTimeout(() => timeout.abort(), this.options.branchReviewMinutes * 60_000)
      const attemptSignal = AbortSignal.any([signal, timeout.signal])
      try {
        await mkdir(root, { recursive: true })
        if (!this.host.reviewBranch) throw new Error('branch reviewer unavailable')
        await prepareBranchReview(dir, this.options.workDir, this.options.dir, attemptSignal)
        attemptSignal.throwIfAborted()
        await this.host.reviewBranch({
          dir, workspaceDir, sessionTitle: `${branch.id} · 第 ${branch.attempts} 次试玩`,
          benchDir: BRANCH_BENCH_DIR, prompt: branchReviewerPrompt(BRANCH_BENCH_DIR, branch.submission),
          model: this.options.branchReviewer, signal: attemptSignal,
        })
        attemptSignal.throwIfAborted()
        verdict = await readVerdict(dir)
        attemptSignal.throwIfAborted()
      } catch (error) {
        if (signal.aborted) return
        verdict = undefined
        job.failures++
        this.save()
        this.log(`branch review ${branch.id} could not finish: ${String(error)}`)
      } finally {
        clearTimeout(timer)
      }
    }
    if (signal.aborted || !this.running) return
    const result: BranchRecord = {
      ...branch, verdict, conclusion: verdict ? (verdict.pass ? 'passed' : 'failed') : 'unavailable',
    }
    this.branches.set(branch.id, result)
    const position = this.queue.indexOf(job)
    this.queue.splice(position, 1)
    this.outbox.push({ memberId: branch.memberId, branchId: branch.id, text: branchResult(branch.id, branch.attempts, verdict), wake: true })
    try { this.save() } catch (error) {
      this.outbox.pop()
      this.queue.splice(position, 0, job)
      this.branches.set(branch.id, branch)
      throw error
    }
    this.writeBranches()
  }

  /** The roster, as the asking member reads it. */
  list(by: string): string {
    const rows = this.live().map(runtime => {
      const member = runtime.member
      return listRow(member.id, member.id === by, this.stateText(runtime), member.character, this.headline(runtime))
    })
    return [`队伍现在有 ${rows.length} 个成员${this.running ? '' : '，队伍目前是停止状态'}：`, ...rows].join('\n')
  }

  /** A member's digest and its latest moves. */
  async look(by: string, target: string): Promise<string> {
    const runtime = this.find(target)
    if (!runtime) return `没有叫 ${target} 的成员。现在的成员：${this.ids().join('、')}`
    await this.fold(runtime, true)
    const member = runtime.member
    const head = [
      `${member.id}${member.id === by ? '（你自己）' : ''}：${this.stateText(runtime)}${runtime.error ? by === OWNER ? `，上一轮出错：${runtime.error}` : '，上一轮出错' : ''}`,
      '',
    ]
    if (member.character) head.push(`负责人物：${member.character}`, '')
    const digest = runtime.digest
      ? [`工作摘要（更新于 ${runtime.digest.at.slice(11, 16)} UTC）：`, runtime.digest.text, '']
      : ['还没有工作摘要：它的记录还很短，下面就是全部。', '']
    const recent = runtime.tail.length > 0
      ? [runtime.digest ? '摘要之后的动静（从旧到新）：' : '动静（从旧到新）：', ...runtime.tail.map(show)]
      : [runtime.digest ? '摘要之后没有新的动静。' : '它还没有任何动静。']
    return [...head, ...digest, ...recent].join('\n')
  }

  /** Says something to one member or to all the others. */
  tell(by: string, to: string, text: string): string {
    const body = text.trim()
    if (body === '') return '没有内容，什么都没发出去。'
    const all = to.trim().toLowerCase() === 'all'
    const targets = all ? this.live().filter(runtime => runtime.member.id !== by)
      : [this.find(to)].filter((runtime): runtime is Runtime => runtime !== undefined)
    if (targets.length === 0) return all ? '目前没有其他成员可以接收广播。' : `没有叫 ${to} 的成员。现在的成员：${this.ids().join('、')}`
    if (!all && targets[0]!.member.id === by) return '这是你自己的编号。'
    const outcomes: string[] = []
    for (const runtime of targets) {
      const message = `${fromPeer(by, all)}\n${body}`
      if (!this.running) { this.host.note(runtime.member, message); outcomes.push(`${runtime.member.id}（队伍停着，它下次被叫起时会看到）`); continue }
      const waiting = runtime.waiting
      if (waiting) {
        // The words end the wait and come back as its result, so they are not also put into the conversation.
        const awaited = waiting.from === 'all' || waiting.from === by
        waiting.finish(awaited ? message : `你在等${waitee(waiting.from)}，先送到的是 ${by} 的话：\n${message}`)
        outcomes.push(`${runtime.member.id}（正在等回话，马上会看到）`)
        continue
      }
      if (!this.generating) {
        this.host.note(runtime.member, message)
        outcomes.push(runtime.member.id)
        continue
      }
      if (this.isCompacting(runtime.member.session)) {
        this.outbox.push({ memberId: runtime.member.id, text: message, wake: true })
        this.save()
        outcomes.push(`${runtime.member.id}（压缩结束后投递）`)
        continue
      }
      const working = this.host.state(runtime.member) === 'working'
      if (working) runtime.pending.push({ head: flat(message).slice(0, 60), at: Date.now() })
      this.host.deliver(runtime.member, message)
      outcomes.push(`${runtime.member.id}（${working ? '正在工作，下一步之前会看到' : '停着，已被叫起'}）`)
    }
    this.record({ at: new Date().toISOString(), from: by, to: all ? 'all' : targets[0]!.member.id, text: body })
    return `已送到：${outcomes.join('、')}${all ? '。' : ''}`
  }

  /**
   * Holds the asking member inside a tool call until somebody's words reach it, the time runs out,
   * the call is cancelled or the team stops. A member that waits this way is working, so it is not woken.
   */
  wait(by: string, from: string, minutes: number | undefined, signal: AbortSignal): Promise<string> {
    const self = this.find(by)
    if (!self) return Promise.resolve('找不到你自己的成员记录。')
    if (!this.running) return Promise.resolve('队伍目前是停止状态，现在不用等。')
    if (self.waiting) return Promise.resolve('你已经在等了。')
    const raw = from.trim()
    const who = raw === '' || raw.toLowerCase() === 'all' ? 'all' : raw === OWNER ? OWNER : raw.toLowerCase()
    if (who === by) return Promise.resolve('这是你自己的编号。')
    if (who !== 'all' && who !== OWNER) {
      const target = this.find(who)
      if (!target) return Promise.resolve(`没有叫 ${raw} 的成员。现在的成员：${this.ids().join('、')}`)
      if (target.waiting && (target.waiting.from === by || target.waiting.from === 'all')) {
        return Promise.resolve(`${who} 现在也在等回话（等的是${waitee(target.waiting.from)}），你们都等就会一直僵着。先用 team_tell 把你要说的话告诉它。`)
      }
    }
    const now = Date.now()
    self.pending = self.pending.filter(item => now - item.at < PENDING_MS)
    if (self.pending.length > 0) return Promise.resolve('已经有话送到你这里了，这次不用等：这一步结束后你就会看到它。')
    if (signal.aborted) return Promise.resolve('等待被打断了。')
    const limit = this.options.waitMaxMinutes
    const span = Math.min(limit, minutes !== undefined && Number.isFinite(minutes) && minutes > 0 ? minutes : limit)
    return new Promise<string>(resolve => {
      const waiting: Waiting = {
        from: who,
        until: now + span * 60_000,
        finish: text => {
          if (self.waiting !== waiting) return
          self.waiting = undefined
          clearTimeout(timer)
          signal.removeEventListener('abort', onAbort)
          resolve(text)
        },
      }
      const onAbort = () => waiting.finish('等待被打断了。')
      const timer = setTimeout(() => {
        this.log(`${by} waited ${span} min for ${who} and heard nothing`)
        waiting.finish(`等了 ${Math.round(span)} 分钟，没有等到${waitee(who)}的话。可以用 team_look 看看对方在做什么，或者先做别的。`)
      }, span * 60_000)
      self.waiting = waiting
      signal.addEventListener('abort', onAbort, { once: true })
    })
  }

  /** Asks the stand-in player, once or several times independently. */
  async player(prompt: string, samples: number | undefined, signal: AbortSignal): Promise<string> {
    if (prompt.trim() === '') return 'prompt 是空的，没有问。'
    const count = Math.max(1, Math.min(this.options.maxSamples, Math.floor(samples ?? 1) || 1))
    const both = AbortSignal.any([signal, this.abort.signal])
    this.playerCalls += count
    const answers = await Promise.allSettled(Array.from({ length: count }, () => this.models.player(prompt, both)))
    const texts = answers.map(answer => answer.status === 'fulfilled' ? answer.value.trim() || '（空回答）' : '（这一次调用失败）')
    return count === 1 ? texts[0]! : texts.map((text, index) => `【第 ${index + 1} 次】\n${text}`).join('\n\n')
  }

  playtest(by: string, focus?: string, players?: number): string {
    if (!this.running || this.review.stopAtRules !== undefined) return TOOL_TEXT.playtestStopped
    if (!this.generating) return TOOL_TEXT.playtestReviewing
    const runtime = this.find(by)
    if (!runtime || !this.host.playtest) return BRANCH_TEXT.unavailable
    return this.playtests.dispatch(runtime.member.id, focus, players)
  }

  // ---- for the panel ----

  status(): TeamStatus {
    const members: MemberView[] = this.live().map(runtime => {
      const last = runtime.tail.at(-1)
      const route = this.host.selection?.(runtime.member)
      return {
        id: runtime.member.id, born: runtime.member.born, session: runtime.member.session,
        provider: route?.provider ?? null, model: route?.model ?? null,
        state: this.host.state(runtime.member), waitingFor: runtime.waiting?.from ?? null, headline: this.headline(runtime),
        last: last ? show(last).slice(2) : '', lastAt: last?.at ?? null, digestAt: runtime.digest?.at ?? null, error: runtime.error,
        character: runtime.member.character ?? null,
      }
    })
    return {
      running: this.running, reason: this.reason,
      startedAt: this.runStartedAt === null ? null : new Date(this.runStartedAt).toISOString(), maxHours: this.options.maxHours, stallMinutes: this.options.stallMinutes,
      checks: this.checks?.summary ?? null, checking: this.checks?.running ?? false, checkError: this.checks?.error ?? null,
      countedRules: this.countedRules, maxRules: this.options.maxRules,
      playerCalls: this.playerCalls, workDir: this.options.workDir, members, messages: this.messages.slice(-60), log: this.logLines.slice(-80),
      playtestsInProgress: this.playtests.inProgress, playtestPlayers: this.playtests.players,
      phase: this.review.phase, round: this.review.round, reviewRulesLeft: this.reviewRulesLeft(),
      lastReview: structuredClone(this.review.last), maxAwake: this.options.maxAwake, awake: this.awakeCount(),
      reviewProgress: this.running && this.reviewProgress ? { ...this.reviewProgress } : null,
      reviewAborting: this.review.abortRequested === true,
      branches: structuredClone([...this.branches.values()]),
      queue: this.queue.map(entry => ({ ...entry, active: this.branchRuns.has(entry) })),
    }
  }
}
