/*
 * 负责成员调度、唤醒、支线验收与故障通知，以及整体试玩反馈分发。
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, isAbsolute } from 'node:path'
import { createHash } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import { LOOKING_TOOLS, clip, lineOf, show, size } from './activity.ts'
import { advisoryOnly, archiveIncompleteReview, BranchContentError, BranchPreflightUnavailable, BranchReviewUnavailable, cleanSubmission, cleanupBranchWorkspace, copyWorldSnapshot, hardReturn, isBranchResponse, isRequired, prepareBranchReview, readVerdict, removeReviewTree, SnapshotChanged, validBranchStart } from './branch_review.ts'
import { appendPrecedent, precedentGuide, type Precedent } from './precedents.ts'
import { TeamChecks, productionFingerprint, productionVersions, summarizeChecks, workFingerprint, type CheckSummary, type RunCheckProcess } from './checks.ts'
import {
  BRANCH_TEXT, DIGEST_SYSTEM, SYSTEM_TAG, afterCompaction, branchArbitration, branchContentErrorNotice, branchRecheck, branchResult, branchReviewerPrompt, checksNotice, digestPrompt,
  fromPeer, maintainerOpening, lightNotice, listRow, newcomerOpening, nudge, opening, PEER_TEXT, peerOpening,
  recordsNotice, resumed, TOOL_TEXT, withSharedFilesReminder,
} from './prompts.ts'
import { TeamPlaytests } from './playtests.ts'
import { Records } from './records.ts'
import { describeLinks, outlineNotices, withCurrentOutlines } from './outlines.ts'
import type { OutlineGraph } from '../../seed/checks/lib/outlines.mjs'
import { abortable, REVIEW_CANCELLED, type ReviewProgress } from '../review/types.ts'
import { playerDeadline } from '../review/player_start.ts'
import { applyRuling, archivedRuling, rulingObservation } from './reader_verdict.ts'
import type {
  ApprovedReplay, BranchIssue, BranchRecord, BranchReviewRequest, BranchSubmission, BranchVerdict, Digest, DiscussionItem, Line, Member, MemberView, Message, ReviewOutcome,
  ReaderContact, ReviewRunner, TeamHost, TeamModels, TeamOptions, TeamQueueEntry, TeamStatus,
} from './types.ts'

/** Who may speak through the team besides its members: the person who owns the project. */
export const OWNER = '主人'
export const MAINTAINER = 'maintainer'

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
  outlineGraph?: OutlineGraph
  growth?: Growth
  memberDisputes?: MemberDispute[]
  wakingAuthors?: string[]
  precedentOutbox?: Array<{ id: string; source: string; entry: Precedent }>
}

interface Growth {
  seen?: string[]
  lastProductAt?: number
  lastRecruitAt?: number
  recruit?: number
  recruitKind?: 'sleep' | 'stall'
  recruitProductAt?: number
  quietMs?: number
  quietAt?: number
  quietBlocked?: boolean
  createdAuthors?: number
  emptyWakes?: Record<string, number>
}

interface MemberDispute {
  id: string
  from: string
  to: string
  topic: string
  positions: Record<string, string>
  state: 'waiting' | 'answered' | 'queued' | 'confirm' | 'closed'
  deadline?: number
  remaining?: number
  notified?: boolean
  revision?: number
  confirmed?: string[]
  retryAt?: number
  result?: string
}

interface ReviewState {
  version: 2
  round: number
  autoReviewBase: number
  autoReviewTarget?: number
  invitedBy?: Record<string, string>
  active: boolean
  cancelRequested?: boolean
  last: ReviewOutcome | null
}

interface Delivery { memberId: string; text: string; wake: boolean; branchId?: string; review?: true; invitedBy?: string; pendingIds?: string[]; disputeNotice?: string }
interface Discussion {
  branchId: string
  author: string
  attempt: number
  dir: string
  contact: ReaderContact
  initial: boolean
  awake: boolean
  outbox: string[]
  abort: AbortController
  timer?: ReturnType<typeof setTimeout>
}

interface Runtime {
  duty?: boolean
  sleepJob?: Promise<void>
  nudged?: boolean
  credited?: boolean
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
  private watchTimer: ReturnType<typeof setInterval> | undefined
  private countedRules: number | null
  private ruleCountJob: Promise<void> | undefined
  private review: ReviewState = { version: 2, round: 0, autoReviewBase: 0, active: false, last: null }
  private reviewJob: Promise<void> | undefined
  private maintainerAwake = false
  private maintainerCreating = false
  private maintainerRelease: Promise<void> | undefined
  private reviewAbort: AbortController | undefined
  private reviewProgress: ReviewProgress | null = null
  private readonly queue: TeamQueueEntry[] = []
  private readonly outbox: Delivery[] = []
  private outlineGraph?: OutlineGraph
  private growth: Growth = {}
  private auditJob?: Promise<boolean>
  private lastAuditVersion?: string
  private productionFiles = new Set<string>()
  private productionBlocks = new Map<string, Set<string>>()
  private replayVersions = new Map<string, string>()
  private replayAuditing = false
  private replayCursor = 0
  private readonly auditEditors = new Set<string>()
  private recruiting = false
  private memberDisputes: MemberDispute[] = []
  private activeMemberDispute = false
  private precedentOutbox: NonNullable<Saved['precedentOutbox']> = []
  private nextReviewKind: 'branch' | 'dispute' | 'reply' = 'reply'
  private readingOutlines?: Promise<OutlineGraph>
  private reviewRetryAt = 0
  private pendingReviewResult?: ReviewOutcome
  private readonly branchRetryAt = new WeakMap<TeamQueueEntry, number>()
  private sendingRun: number | undefined
  private readonly branches = new Map<string, BranchRecord>()
  private readonly branchRuns = new Map<TeamQueueEntry, { abort: AbortController; done: Promise<void> }>()
  private readonly discussions = new Map<string, Discussion>()
  private readonly detachedDisputes = new Map<string, AbortController>()
  private readonly rulingTurns = new Map<string, Set<Promise<void>>>()
  private readonly retiringReaders = new Set<Discussion>()
  private readonly reviewContacts = new Map<string, (text: string, signal: AbortSignal) => Promise<void>>()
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
    this.options = { ...options, maxAwake: Math.max(2, options.maxAwake) }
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
      if (saved.review?.version === 2) this.review = saved.review
      else if (saved.review) this.review.round = saved.review.round
      this.nextBranch = saved.nextBranch ?? 1
      for (const branch of saved.branches ?? []) this.branches.set(branch.id, {
        ...branch, attempts: branch.history ? branch.history.at(-1)?.attempt ?? 0 : branch.verdict ? branch.attempts : 0,
        verdict: branch.verdict && advisoryOnly(branch.verdict),
        history: branch.history?.map(row => ({ ...row, verdict: advisoryOnly(row.verdict) })),
        pendingIssues: branch.pendingIssues?.map(issue => ({ ...issue, pendingId: issue.pendingId ?? `${branch.id}:${issue.id}` })),
        discussionItems: branch.discussionItems?.map(item => item.state === '待作者'
          ? { ...item, state: '结案', receipt: '审读会话已结束，保留原结论' } : item),
      })
      // Old review and wake entries have no branchId. Legacy b-prefixed sessions are ignored.
      for (const job of saved.queue ?? []) if (job.kind === 'branchReview' && this.branches.has(job.branchId)) {
        if (job.arbitration) {
          job.arbitration.verdict = advisoryOnly(job.arbitration.verdict)
          if (!hardReturn(job.arbitration.verdict)) delete job.arbitration
        }
        this.queue.push(job)
      }
      this.outbox.push(...(saved.outbox ?? []).filter(delivery => delivery.memberId === MAINTAINER || /^a\d+$/.test(delivery.memberId)))
      for (const branch of this.branches.values()) {
        if (!/^b\d+$/.test(branch.id) || !branch.verdict?.ruling || !Number.isSafeInteger(branch.attempts)) continue
        const root = join(options.dir, 'branch-reviews', branch.id, String(branch.attempts))
        try {
          const ruling = JSON.parse(readFileSync(join(root, 'arbiter', 'verdict.json'), 'utf8'))
          const evidence = JSON.parse(readFileSync(join(root, 'player', 'session.json'), 'utf8'))
          const recovered = archivedRuling(branch, ruling, evidence)
          if (recovered === branch) continue
          this.branches.set(branch.id, recovered)
          if (recovered.conclusion === 'passed' && branch.conclusion !== 'passed') {
            const pending = this.queue.findIndex(job => job.branchId === branch.id)
            const next = join(dirname(root), String(branch.attempts + 1), 'verdict.json')
            if (pending >= 0 && !existsSync(next)) this.queue.splice(pending, 1)
          }
          const pendingIds = recovered.pendingIssues?.filter(issue => !branch.pendingIssues?.some(row => row.pendingId === issue.pendingId))
            .flatMap(issue => issue.pendingId ? [issue.pendingId] : [])
          this.outbox.push({ memberId: branch.memberId, branchId: branch.id, wake: true, pendingIds,
            text: branchResult(branch.id, branch.attempts, recovered.verdict, recovered.pendingIssues) })
        } catch { /* Some older reviews lack the route archive. */ }
      }
      this.outlineGraph = saved.outlineGraph
      this.growth = saved.growth ?? {}
      this.growth.recruit = this.growth.recruit ? 1 : 0
      this.growth.createdAuthors ??= Math.max(0, saved.next - 1)
      this.growth.quietAt = undefined
      this.precedentOutbox = saved.precedentOutbox ?? []
      this.memberDisputes = (saved.memberDisputes ?? []).map(row => ({ ...row, from: row.from.toLowerCase(),
        to: row.to.toLowerCase(), deadline: undefined, positions: Object.fromEntries(Object.entries(row.positions).map(([id, text]) => [id.toLowerCase(), text])) }))
      for (const row of this.memberDisputes) if (row.state === 'waiting' && !row.notified && !this.outbox.some(entry => entry.disputeNotice === row.id))
        this.outbox.push(this.disputeNotice(row))
      for (const id of saved.wakingAuthors ?? []) if (!this.outbox.some(entry => entry.memberId === id && entry.wake))
        this.outbox.push({ memberId: id, wake: true, text: SYSTEM_TAG + '继续处理上次叫醒时收到的消息。' })
      for (const { id, session, born, character, invitedBy, sleeping } of saved.members) {
        if (id !== MAINTAINER && !/^a\d+$/.test(id)) continue
        const runtime = this.adopt({ id, session, born, character, invitedBy, ...(sleeping && { sleeping }) })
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
      outlineGraph: this.outlineGraph,
      growth: this.growth,
      memberDisputes: this.memberDisputes.map(row => row.deadline === undefined ? row :
        { ...row, deadline: undefined, remaining: Math.max(0, row.deadline - Date.now()) }),
      wakingAuthors: live.filter(row => row.member.sleeping && row.duty).map(row => row.member.id),
      precedentOutbox: this.precedentOutbox,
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

  private get generating(): boolean { return this.running }

  private awakeCount(): number {
    return this.awakeAuthors() + this.creationsInFlight.size + this.branchRuns.size +
      [...this.discussions.values()].filter(row => row.awake && !row.initial).length + this.retiringReaders.size + this.detachedDisputes.size + Number(this.activeMemberDispute)
  }

  private awakeAuthors(): number {
    return this.live().filter(row => row.member.id !== MAINTAINER && (!row.member.sleeping || row.duty)).length
  }

  private residentAuthors(): number {
    return this.live().filter(row => row.member.id !== MAINTAINER && !row.member.sleeping).length + this.creationsInFlight.size
  }

  private reviewCapacity(): number {
    return this.options.maxAwake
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
    this.growth.quietAt = Date.now()
    this.growth.quietBlocked = this.waitingForProgress()
    this.reason = null
    this.wasRunning = false
    this.runStartedAt = this.resumeStartedAt ?? Date.now()
    this.resumeStartedAt = null
    this.lastPrint = null
    this.lastChangeAt = Date.now()
    if (this.hoursExceeded(Date.now())) {
      this.stopForHours()
      return Promise.resolve()
    }
    this.starting = this.begin(run).then(() => {
      if (!this.current(run)) return
      this.writeBranches()
      this.watch()
    }).catch(error => {
      if (this.current(run)) this.stop(`启动失败：${error instanceof Error ? error.message : String(error)}`)
    }).finally(() => {
      if (!this.current(run)) return
      this.starting = undefined
      this.resumeDisputeClocks()
      this.markUncoveredBranches()
      if (this.checks) this.checkRecords()
      this.advanceReview()
      this.considerReview()
      this.drainQueue()
      this.compactIdleMembers(Date.now())
      if (this.acceptedBranches()) void this.auditProduction()
      void this.recruitNewcomers()
    })
    return this.starting
  }

  private async begin(run: number): Promise<void> {
    await this.playtests.recover()
    if (!this.current(run)) return
    if (this.live().length === 0) {
      if (this.options.maintainer) {
        const maintainer = await this.createMaintainer(run)
        if (!this.current(run) || !maintainer) return
      }
      while (this.awakeCount() >= this.options.maxAwake && this.branchRuns.size) {
        await abortable(Promise.race([...this.branchRuns.values()].map(review => review.done)), this.runAbort.signal)
        if (!this.current(run)) return
      }
      const created: Runtime[] = []
      let authors = 0
      while (authors < Math.min(this.options.initialAgents, this.options.maxAwake - 1) && this.awakeCount() < this.options.maxAwake && this.canAddAuthor()) {
        const id = `a${this.next++}`
        const session = await this.host.create(id, this.runAbort.signal)
        if (!this.current(run)) return
        created.push(this.adopt({ id, session, born: new Date().toISOString() }))
        authors++
        this.growth.createdAuthors = (this.growth.createdAuthors ?? 0) + 1
        this.save()
        this.prepareRecords(id)
      }
      this.log(`team started with ${created.map(runtime => runtime.member.id).join(', ')}`)
      const ids = this.ids()
      await this.refreshInitialRuleCount()
      if (!this.current(run)) return
      for (const { member } of created) if (this.generating) {
        this.host.deliver(member, opening(member.id, ids, !this.acceptedBranches()))
      }
      return
    }
    for (const runtime of this.live()) {
      const { member } = runtime
      if (member.sleeping) continue
      if (member.id === MAINTAINER && this.host.online?.(member) !== true) {
        this.maintainerAwake = false
        continue
      }
      if (member.id === MAINTAINER) this.maintainerAwake = true
      const alive = await this.host.revive(member).catch(error => {
        this.log(`${member.id} could not be revived: ${String(error)}`)
      })
      if (!this.current(run)) return
      if (alive === false) { this.drop(runtime, 'its conversation no longer exists'); continue }
      this.prepareRecords(runtime.member.id)
      runtime.emptyTurns = 0
    }
    if (!this.find(MAINTAINER) && this.options.maintainer) {
      await this.createMaintainer(run)
    }
    await this.refreshInitialRuleCount()
    if (!this.current(run)) return
    for (const runtime of this.live()) {
      if (!this.generating || runtime.member.id === MAINTAINER || runtime.member.sleeping) continue
      const queued = this.outbox.find(delivery => delivery.memberId === runtime.member.id && delivery.wake)
      if (queued) queued.text = withSharedFilesReminder(queued.text)
      else this.host.deliver(runtime.member, resumed(runtime.member.id))
    }
    this.save()
    this.log(`team resumed with ${this.ids().join(', ') || 'no members'}`)
    if (this.live().length === 0 && this.running) await this.begin(run)
  }

  private async createMaintainer(run: number): Promise<Runtime | undefined> {
    const session = await this.host.create(MAINTAINER, this.runAbort.signal)
    if (!this.current(run)) return
    this.maintainerAwake = true
    const runtime = this.adopt({ id: MAINTAINER, session, born: new Date().toISOString() })
    this.outbox.push({ memberId: MAINTAINER, text: maintainerOpening(), wake: true })
    this.save()
    this.prepareRecords(MAINTAINER)
    return runtime
  }

  private async sleepMaintainer(runtime: Runtime): Promise<void> {
    if (!this.running || !this.maintainerAwake || this.maintainerRelease || this.host.state(runtime.member) !== 'idle'
      || this.outbox.some(entry => entry.memberId === MAINTAINER)) return
    const release = this.maintainerRelease = this.release(runtime)
    try {
      await release
      if (this.host.online?.(runtime.member) !== true) {
        this.maintainerAwake = false
        if (this.options.initialAgents > 0 && this.live().length === 1) await this.startFirstAuthor()
      }
    } finally {
      this.maintainerRelease = undefined
      this.drainQueue()
    }
  }

  private async startFirstAuthor(): Promise<void> {
    const slot = this.reserveCreation()
    if (!slot) return
    const run = this.runId
    try {
      const id = 'a' + this.next++
      const session = await this.host.create(id, AbortSignal.any([slot.signal, this.runAbort.signal]))
      if (!this.current(run) || slot.signal.aborted) return
      const member = { id, session, born: new Date().toISOString() }
      this.adopt(member)
      this.growth.createdAuthors = (this.growth.createdAuthors ?? 0) + 1
      this.save()
      this.prepareRecords(id)
      this.host.deliver(member, opening(id, this.ids(), !this.acceptedBranches()))
    } catch (error) {
      if (this.current(run)) this.log('could not create the first author: ' + String(error))
    } finally { this.releaseCreation(slot, run) }
  }

  private prepareRecords(id: string): void {
    try { this.records.ensure(id) } catch (error) { this.log(`records for ${id} could not be created: ${error instanceof Error ? error.message : String(error)}`) }
  }

  /** Looks at the decision files and tells the members concerned about collisions, misplaced or lost entries. */
  private checkRecords(): void {
    if ([...this.branches.values()].some(branch => branch.pendingIssues?.length)) this.writeBranches()
    let problems
    try { problems = this.records.scan(this.ids()) } catch (error) { this.log(`records check failed: ${error instanceof Error ? error.message : String(error)}`); return }
    for (const problem of problems) {
      this.log(`records: ${problem.text} (told ${problem.to.join(', ')})`)
      for (const id of problem.to) {
        const runtime = this.find(id)
        if (runtime) this.outbox.push({ memberId: runtime.member.id, text: recordsNotice(problem.text), wake: true })
      }
    }
    if (problems.length) { this.save(); this.drainQueue() }
  }

  private async refreshInitialRuleCount(): Promise<void> {
    await this.ruleCountJob
    await this.refreshRuleCount(true)
  }

  private async refreshRuleCount(quiet = false): Promise<void> {
    if (!this.checks || this.checks.running || this.ruleCountJob || !this.generating) return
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
    const maxRules = this.options.maxRules
    const reached = counted !== null && maxRules > 0 && counted >= maxRules
    if (reached && this.running) {
      this.stopForRules(counted)
    }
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
    for (const runtime of this.live()) if (runtime.member.id !== MAINTAINER && !runtime.member.sleeping) this.host.deliver(runtime.member, lightNotice(counted))
  }

  async checkNow(): Promise<void> {
    const run = this.runId
    try { await this.runChecks() }
    catch (error) { if (this.current(run)) this.note(`检查失败：${String(error)}`) }
  }

  async checkForMember(by: string, signal: AbortSignal): Promise<string> {
    if (!this.find(by) || !this.checks) return '工作目录检查不可用。'
    const run = this.runId
    await abortable(this.checkNow(), signal)
    return this.current(run) ? this.checks.memberReport() : '队伍已切换运行，检查中断。'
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
      const targets = shouldNotify
        ? this.live().filter(({ member }) => member.id !== MAINTAINER) : []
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
    const maintainer = this.find(MAINTAINER)
    if (maintainer) await this.sleepMaintainer(maintainer)
    for (const runtime of this.live()) if (runtime.member.sleeping && runtime.duty) await this.sleepAuthor(runtime)
    if (!this.current(run)) return
    if (this.options.maintainer && !this.find(MAINTAINER) && !this.maintainerCreating && !this.starting) {
      this.maintainerCreating = true
      try { await this.createMaintainer(run) }
      finally { this.maintainerCreating = false }
    }
    if (!this.current(run)) return
    this.drainQueue(now)
    this.advanceReview(now)
    this.considerReview(now)
    this.compactIdleMembers(now)
    this.expireMemberDisputes(now)
    this.flushPrecedents()
    if (this.acceptedBranches() && this.current(run)) {
      await this.auditProduction(now)
      void this.auditReplays()
      if (!this.current(run) || !this.running) return
      const stall = (this.options.newcomerStallMinutes ?? 20) * 60_000
      this.updateQuiet(now)
      if (!this.waitingForProgress() && stall > 0 && (this.growth.quietMs ?? 0) >= stall && !this.growth.recruit) {
        this.queueNewcomers('stall')
      }
      await this.recruitNewcomers(now)
    }
    void this.refreshOutlines().catch(error => this.log(`outline scan failed: ${String(error)}`))
    if (stallMinutes <= 0) return
    let print: string
    try { print = await workFingerprint(this.options.workDir) } catch (error) { this.log(`work directory scan failed: ${String(error)}`); return }
    if (!this.current(run)) return
    if (print !== this.lastPrint) { this.lastPrint = print; this.lastChangeAt = now; return }
    if (now - this.lastChangeAt >= stallMinutes * 60_000) this.stop(`工作目录 ${stallMinutes} 分钟没有变化`)
  }

  private hoursExceeded(now: number): boolean {
    return this.options.maxHours > 0 && this.runStartedAt !== null && now - this.runStartedAt >= this.options.maxHours * 3_600_000
  }

  private markProduct(id: string, now = Date.now()): void {
    this.growth.lastProductAt = Math.max(this.growth.lastProductAt ?? 0, now)
    this.growth.quietMs = 0
    this.growth.quietAt = now
    if (!id) return
    ;(this.growth.emptyWakes ??= {})[id] = 0
    const runtime = this.find(id)
    if (runtime) {
      runtime.credited = true
      if (runtime.member.sleeping && runtime.duty && !runtime.sleepJob && this.residentAuthors() < this.options.maxAwake - 1) delete runtime.member.sleeping
    }
  }

  private acceptedProduct(previous: BranchRecord): void {
    if (!previous.everPassed && previous.conclusion !== 'passed') {
      this.markProduct(previous.memberId)
      this.save()
    }
    this.lastAuditVersion = undefined
    this.replayVersions.delete(previous.id)
    void this.auditProduction().then(() => this.auditReplays())
  }

  private async captureApprovedReplay(branch: BranchRecord, snapshot: string, signal: AbortSignal): Promise<ApprovedReplay | undefined> {
    if (!branch.submission.proofId || !this.host.productionAudit) return
    try {
      const result = await this.host.productionAudit([{ id: branch.id, submission: branch.submission }], signal, snapshot, 'capture')
      return result.branches.find(row => row.id === branch.id)?.evidence
    } catch (error) {
      if (!signal.aborted) this.log(`could not save approved closure for ${branch.id}: ${String(error)}`)
    }
  }

  private markUncoveredBranches(): void {
    let changed = false
    for (const branch of this.branches.values()) {
      if (!(branch.everPassed || branch.conclusion === 'passed') || branch.approvedReplay || branch.replayCheck) continue
      branch.replayCheck = '未纳入巡检'
      this.outbox.push({ memberId: branch.memberId, branchId: branch.id, wake: true,
        text: `${SYSTEM_TAG}${branch.id} 未纳入巡检。请补登记入口和实走证据，再提交验收。` })
      changed = true
    }
    if (changed) this.save()
  }

  private auditProduction(now = Date.now()): Promise<boolean> {
    if (!this.host.productionAudit) return Promise.resolve(true)
    if (this.auditJob) return this.auditJob
    const run = this.runId
    return this.auditJob = (async () => {
      const version = await productionFingerprint(this.options.workDir, this.options.dir)
      if (version === this.lastAuditVersion) return true
      const result = await this.host.productionAudit!([], this.runAbort.signal, undefined, 'inventory')
      if (!this.current(run)) return false
      if (version !== await productionFingerprint(this.options.workDir, this.options.dir)) {
        return false
      }
      const previous = this.growth.seen
      const known = new Set(previous)
      this.growth.lastProductAt ??= now
      for (const item of result.inventory) {
        const fingerprint = item.key && 'semantic:' + item.key
        const fresh = !known.has(item.id) && (!fingerprint || !known.has(fingerprint))
        known.add(item.id)
        if (fingerprint) known.add(fingerprint)
        if (previous && fresh) {
          const owner = item.owner && this.find(item.owner)?.member.id
          this.markProduct(owner || '', now)
          if (!owner) for (const runtime of this.live()) runtime.credited = true
        }
      }
      this.growth.seen = [...known]
      this.productionFiles = new Set(result.inventory.flatMap(row => row.file ? [row.file.replaceAll('\\', '/').toLowerCase()] : []))
      this.productionBlocks.clear()
      for (const { block, file } of result.inventory) if (block && file) {
        const paths = this.productionBlocks.get(block) ?? new Set<string>()
        paths.add(file.replaceAll('\\', '/').toLowerCase())
        this.productionBlocks.set(block, paths)
      }
      this.lastAuditVersion = version
      this.save()
      return true
    })().catch(error => {
      if (this.current(run)) this.log(`production inventory failed: ${String(error)}`)
      return false
    }).finally(() => { this.auditJob = undefined })
  }

  private async auditReplays(): Promise<void> {
    if (this.replayAuditing || !this.host.productionAudit) return
    this.replayAuditing = true
    const run = this.runId
    const editors = [...this.auditEditors]
    this.auditEditors.clear()
    try {
      const changedBranches = []
      const versions = await productionVersions(this.options.workDir, this.options.dir)
      for (const branch of this.branches.values()) {
        const evidence = branch.approvedReplay
        if (!evidence) continue
        const scope = new Set(evidence.scope?.map(file => file.replaceAll('\\', '/').toLowerCase()))
        const omit = new Set(scope.size ? [...this.productionFiles].filter(file => !scope.has(file)) : [])
        for (const id of [branch.passedSubmission?.startId, branch.passedSubmission?.proofId]) if (id) omit.add(`records/starts/${id}.json`)
        const version = versions(omit)
        if (this.replayVersions.get(branch.id) !== version) changedBranches.push({ branch, evidence, version, omit })
      }
      changedBranches.sort((a, b) => Number(a.branch.id.slice(1)) - Number(b.branch.id.slice(1)))
      const after = changedBranches.findIndex(row => Number(row.branch.id.slice(1)) > this.replayCursor)
      const ordered = after <= 0 ? changedBranches : [...changedBranches.slice(after), ...changedBranches.slice(0, after)]
      const batch = ordered.slice(0, 4)
      if (!batch.length || !this.current(run)) return
      // Rotate inconclusive batches so one slow branch cannot monopolize the scan.
      this.replayCursor = Number(batch.at(-1)!.branch.id.slice(1))
      const result = await this.host.productionAudit(batch.map(({ branch, evidence }) => ({
        id: branch.id, submission: branch.passedSubmission ?? branch.submission, evidence,
      })), this.runAbort.signal, undefined, 'replay')
      if (!this.current(run)) return
      const observedVersions = await productionVersions(this.options.workDir, this.options.dir)
      let changed = false
      for (const check of result.branches) {
        const item = batch.find(({ branch }) => branch.id === check.id)
        if (!item || check.unavailable || this.branches.get(check.id)?.approvedReplay !== item.evidence ||
          item.version !== observedVersions(item.omit) || !this.current(run)) continue
        const branch = this.branches.get(check.id)!
        this.replayVersions.set(branch.id, item.version)
        const pendingId = `${branch.id}:replay-regression`
        const issue = branch.pendingIssues?.find(row => row.pendingId === pendingId)
        if (check.error) {
          if (issue && issue.verification !== '已修') continue
          const who = editors.length === 1 ? editors[0] : undefined
          const recipients = new Set([branch.memberId, ...editors])
          if (!who && this.find(MAINTAINER)) recipients.add(MAINTAINER)
          const error = `已通过的 ${branch.id} 重放回归：${check.error}。${who
            ? `本次变化关联 ${who}，请 ${who} 先修。` : '改动人尚未确认，请相关成员核对。'}`
          const row: BranchIssue = { id: 'replay-regression', kind: 'hard', pending: true, required: false, text: error,
            pendingId, blockId: (branch.passedSubmission ?? branch.submission).blockId }
          branch.pendingIssues = [...branch.pendingIssues?.filter(row => row.pendingId !== pendingId) ?? [], row]
          for (const memberId of recipients) this.outbox.push({ memberId, branchId: branch.id, wake: true, pendingIds: [pendingId], text: SYSTEM_TAG + error })
          changed = true
        } else if (check.closures?.length) {
          if (issue && issue.verification !== '已修') { issue.verification = '已修'; changed = true }
        }
      }
      this.save()
      if (changed) { this.writeBranches(); this.drainQueue() }
    } catch (error) {
      if (this.current(run)) this.log(`production replay will retry: ${String(error)}`)
    } finally { this.replayAuditing = false }
  }

  private waitingForProgress(): boolean {
    return this.queue.length > 0 || this.branchRuns.size > 0 || this.activeMemberDispute || this.detachedDisputes.size > 0 ||
      this.memberDisputes.some(row => row.state !== 'closed') || this.live().some(row => this.hasRepair(row.member.id))
  }

  private updateQuiet(now: number, persist = true): void {
    const blocked = this.waitingForProgress()
    if (this.growth.quietAt !== undefined && now < this.growth.quietAt) return
    if (!blocked && !this.growth.quietBlocked && this.growth.quietAt !== undefined) {
      this.growth.quietMs = (this.growth.quietMs ?? 0) + Math.max(0, now - this.growth.quietAt)
    }
    this.growth.quietAt = now
    this.growth.quietBlocked = blocked
    if (persist) this.save()
  }

  private queueNewcomers(kind: 'sleep' | 'stall'): void {
    if (!this.growth.recruit || kind === 'sleep') {
      this.growth.recruit = 1
      this.growth.recruitKind = kind
      this.growth.recruitProductAt = this.growth.lastProductAt
    }
    this.save()
  }

  private async recruitNewcomers(now = Date.now()): Promise<void> {
    if (this.recruiting || !this.acceptedBranches() || !this.generating || this.starting) return
    if (!this.growth.recruit) return
    if (this.growth.recruitProductAt !== this.growth.lastProductAt) { this.growth.recruit = 0; this.save(); return }
    if (this.waitingForProgress() && this.growth.recruitKind !== 'sleep') return
    if (now - (this.growth.lastRecruitAt ?? -Infinity) < (this.options.newcomerCooldownMinutes ?? 5) * 60_000) return
    this.recruiting = true
    try {
      const result = await this.addPeer(undefined, '', undefined)
      if (result.includes('已加入队伍')) {
        this.growth.lastRecruitAt = now
        this.growth.quietMs = 0
        this.growth.quietAt = now
        this.save()
      }
    } finally { this.recruiting = false }
  }

  private hasRepair(id: string): boolean {
    return this.memberDisputes.some(row => row.state !== 'closed' && (row.to === id || row.from === id && row.state !== 'waiting')) ||
      this.outbox.some(row => row.wake && (row.memberId === id || this.deliveryTarget(row)?.member.id === id) && (row.pendingIds?.length || row.disputeNotice)) ||
      [...this.branches.values()].some(row => row.memberId === id && row.discussionItems?.some(item =>
        item.state === '待回应' || item.state === '已送裁定' && !item.receipt || item.state === '待作者' && this.discussions.has(row.id))) ||
      [...this.branches.values()].some(branch => branch.pendingIssues?.some(issue => issue.verification !== '已修' &&
        (issue.deliveredTo?.includes(id) || (this.outlineGraph?.blocks.find(block => block.id === issue.blockId)?.owner ?? branch.memberId) === id)))
  }

  private async finishNudge(runtime: Runtime): Promise<void> {
    const run = this.runId
    const id = runtime.member.id
    const ready = await this.auditProduction()
    if (!this.current(run) || !this.running || runtime.gone || runtime.member.sleeping || this.host.state(runtime.member) !== 'idle') return
    if (ready && !runtime.credited && !this.hasRepair(id)) {
      const misses = this.growth.emptyWakes ??= {}
      misses[id] = (misses[id] ?? 0) + 1
      if (misses[id] >= (this.options.newcomerIdleWakes ?? 3)) {
        runtime.duty = true
        runtime.member.sleeping = true
        misses[id] = 0
        this.queueNewcomers('sleep')
        await this.sleepAuthor(runtime)
        return
      }
      this.save()
    }
    if (!runtime.timer) this.schedule(runtime)
  }

  private async sleepAuthor(runtime: Runtime): Promise<void> {
    if (runtime.sleepJob || !runtime.member.sleeping || !runtime.duty || this.host.state(runtime.member) !== 'idle' || runtime.waiting) return
    const job = runtime.sleepJob = this.release(runtime)
    try { await job }
    finally {
      runtime.sleepJob = undefined
      runtime.duty = this.host.online?.(runtime.member) === true
      this.save()
      this.drainQueue()
      void this.recruitNewcomers()
    }
  }

  resumeAuthor(id: string): string {
    const runtime = this.find(id)
    if (!runtime?.member.sleeping || !runtime.duty || runtime.sleepJob) return '你已处于普通创作状态，或当前未被叫醒。'
    if (this.residentAuthors() >= this.options.maxAwake - 1) return '作者名额已满。这次先处理点名事项。'
    delete runtime.member.sleeping
    ;(this.growth.emptyWakes ??= {})[id] = 0
    this.save()
    return '已恢复日常创作。'
  }

  private disputeNotice(row: MemberDispute): Delivery {
    return { memberId: row.to, wake: true, disputeNotice: row.id,
      text: `${fromPeer(row.from, false)}\n${row.id} · ${row.topic} · ${row.positions[row.from]}\n可用 team_dispute 回应。` }
  }

  private resumeDisputeClocks(): void {
    for (const row of this.memberDisputes) if (row.notified && (row.state === 'waiting' || row.state === 'answered'))
      row.deadline = Date.now() + (row.remaining ?? this.disputeWindow())
  }

  private disputeWindow(): number { return (this.options.memberDisputeMinutes ?? 15) * 60_000 }

  dispute(by: string, args: { action: string; id?: string; to?: string; topic?: string; text: string; agreed?: boolean }): string {
    const actor = this.find(by)
    if (!this.generating || !actor || !this.acceptedBranches()) return '样板通过且队伍运行时可登记争执。'
    by = actor.member.id
    this.expireMemberDisputes(Date.now())
    const text = args.text.trim()
    if (!text) return '请写明你的看法。'
    if (args.action === 'open') {
      const to = this.find(args.to?.trim() ?? '')?.member.id, topic = flat(args.topic ?? '').toLowerCase()
      if (!to || to === by || !topic) return '请填写对方编号和目标块编号。'
      const existing = this.memberDisputes.find(row => row.state !== 'closed' && row.topic === topic &&
        (row.from === by && row.to === to || row.from === to && row.to === by))
      if (existing) return this.dispute(by, { action: 'reply', id: existing.id, text })
      const id = `d${this.memberDisputes.length + 1}`
      const row: MemberDispute = { id, from: by, to, topic, positions: { [by]: text }, state: 'waiting' }
      this.memberDisputes.push(row)
      this.outbox.push(this.disputeNotice(row))
      this.save()
      this.drainQueue()
      return `已登记 ${id}，送达后开始计时。`
    }
    const row = this.memberDisputes.find(item => item.id === args.id && (item.from === by || item.to === by))
    if (!row || row.state === 'closed') return '没有可回应的争议。'
    if (args.action !== 'reply' && args.action !== 'rule') return '请选择 open、reply 或 rule。'
    if (args.action === 'rule' && !this.host.arbitrateBranch) return '裁定会话暂不可用。'
    if (args.action === 'rule' && !row.positions[by === row.from ? row.to : row.from])
      return '还在等对方回应。到期未回应时可直接改，留言说明。'
    row.positions[by] = text
    if (args.agreed) { row.state = 'closed'; row.result = text }
    else if (row.state === 'confirm') {
      row.confirmed = [...new Set([...row.confirmed ?? [], by])]
      if (row.confirmed.length === 2) row.state = 'queued'
    } else if (args.action === 'rule') { row.state = 'queued'; row.retryAt = undefined }
    else if (row.state === 'waiting' && by === row.to) {
      row.state = 'answered'
      row.notified = true
      row.deadline ??= Date.now() + this.disputeWindow()
    }
    if (args.action === 'reply') {
      this.outbox.push({ memberId: by === row.from ? row.to : row.from, wake: true,
        text: `${fromPeer(by, false)}\n${row.id} · ${text}` })
    }
    this.save()
    this.drainQueue()
    return row.state === 'queued' ? `${row.id} 已排入单条裁定。` : `${row.id} 已记录回应。`
  }

  private expireMemberDisputes(now: number): void {
    const expired = this.memberDisputes.filter(row =>
      (row.state === 'waiting' || row.state === 'answered') && row.deadline !== undefined && row.deadline <= now)
    for (const row of expired) {
      if (row.state === 'answered') { row.state = 'queued'; continue }
      row.state = 'closed'
      row.result = '未收到回应，提出方可以改动并留言说明。'
      this.outbox.push({ memberId: row.from, wake: true, text: `${SYSTEM_TAG}${row.id} · ${row.result}` })
    }
    if (expired.length) { this.save(); this.drainQueue(now) }
  }

  private stagePrecedent(id: string, source: string, verdict: BranchVerdict): void {
    if (verdict.precedent && !this.precedentOutbox.some(row => row.id === id))
      this.precedentOutbox.push({ id, source, entry: verdict.precedent })
  }

  private flushPrecedents(): void {
    if (!this.running) return
    for (const row of [...this.precedentOutbox]) {
      try {
        appendPrecedent(this.options.workDir, row.id, row.source, row.entry)
        const index = this.precedentOutbox.indexOf(row)
        this.precedentOutbox.splice(index, 1)
        try { this.save() } catch (error) { this.precedentOutbox.splice(index, 0, row); throw error }
      } catch (error) { this.log(`precedent ${row.id} will retry: ${String(error)}`) }
    }
  }

  private withPrecedents(request: BranchReviewRequest): BranchReviewRequest {
    return { ...request, precedentRequired: true,
      prompt: precedentGuide(this.options.workDir, this.options.precedentLimit ?? 30) + '\n' + request.prompt }
  }

  private async disputeVersion(topic: string): Promise<string> {
    if (topic === 'records/story.json' || topic === 'story') {
      try { return createHash('sha256').update(readFileSync(join(this.options.workDir, 'records/story.json'))).digest('hex') }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'missing-story'; throw error }
    }
    const files = this.productionBlocks.get(topic)
    if (!files) return productionFingerprint(this.options.workDir, this.options.dir)
    const omit = new Set([...this.productionFiles].filter(file => !files.has(file)))
    for (const id of this.ids()) omit.add(`records/outlines/${id}.json`)
    const block = withCurrentOutlines(this.options.workDir).blocks.find(row => row.id === topic)
    return createHash('sha256').update(JSON.stringify([await productionFingerprint(this.options.workDir, this.options.dir, omit), block])).digest('hex')
  }

  private drainMemberDisputes(): void {
    if (this.activeMemberDispute || !this.host.arbitrateBranch || this.awakeCount() >= this.options.maxAwake) return
    const row = this.memberDisputes.find(item => item.state === 'queued' && (item.retryAt ?? 0) <= Date.now())
    if (!row) return
    this.activeMemberDispute = true
    const run = this.runId
    const root = join(this.options.dir, 'member-disputes', row.id, String(row.revision ?? 1))
    const deadline = playerDeadline(this.runAbort.signal, Math.max(1, this.options.branchReviewMinutes) * 60_000)
    void (async () => {
      await mkdir(root, { recursive: true })
      const stamp = join(root, 'target-version')
      const current = await this.disputeVersion(row.topic)
      if (!existsSync(stamp)) writeFileSync(stamp, current)
      const version = readFileSync(stamp, 'utf8')
      if (current !== version) return { stale: true } as const
      const positions = JSON.stringify(row.positions)
      if (!existsSync(join(root, 'verdict.json'))) {
        let consistent = false
        if (existsSync(join(root, 'world'))) {
          try { consistent = JSON.parse(readFileSync(join(root, 'snapshot.json'), 'utf8')).consistent === true } catch { /* Retry incomplete copies. */ }
        }
        if (!consistent) {
          await removeReviewTree(root, 'world')
          await copyWorldSnapshot(root, this.options.workDir, this.options.dir, deadline.signal)
        }
        await this.host.arbitrateBranch!(this.withPrecedents({
          dir: root, worldDir: join(root, 'world'), workspaceDir: dirname(root), sessionTitle: `争执 ${row.id}`,
          memberDispute: true, signal: deadline.signal, prompt: `只裁定 ${row.id} · ${row.topic}。说明双方接下来照办的决定。用 player_finish 交 text、ruling:pass 和 precedent。\n${Object.entries(row.positions).map(([id, text]) => `${id}：${text}`).join('\n')}`,
        }))
      }
      const verdict = await readVerdict(root)
      const stale = version !== await this.disputeVersion(row.topic) || positions !== JSON.stringify(row.positions)
      return stale ? { stale: true } as const : { verdict, stale: false } as const
    })().catch(error => {
      if (this.current(run)) this.log(`dispute ${row.id}: ${String(error)}`)
      return undefined
    }).then(async outcome => {
      if (!this.current(run) || !this.running) return
      if (!outcome) row.retryAt = Date.now() + 60_000
      else if (outcome.stale) {
        row.state = 'confirm'
        row.confirmed = []
        row.revision = (row.revision ?? 1) + 1
      } else {
        row.state = 'closed'
        row.result = outcome.verdict.notes
      }
      const result = !outcome ? '暂未完成，已保留双方说法，可重试。' : outcome.stale ? '目标版本已变，请双方确认是否仍需裁定。' : outcome.verdict.notes
      for (const memberId of [row.from, row.to])
        this.outbox.push({ memberId, wake: true, text: `${SYSTEM_TAG}${row.id} 裁定 · ${result}` })
      if (outcome && !outcome.stale) this.stagePrecedent(`P-${row.id}`, `成员争执 ${row.id}`, outcome.verdict)
      this.save()
      this.flushPrecedents()
      void this.flushOutbox()
      await this.cleanupBranchAttempt(root)
    }).catch(error => {
      if (this.current(run)) this.log(`could not save dispute ${row.id}: ${String(error)}`)
    }).finally(() => {
      deadline.close()
      this.activeMemberDispute = false
      this.drainQueue()
    })
  }

  async links(id: string, offset?: number): Promise<string> {
    return describeLinks(await this.refreshOutlines(), id.trim(), offset)
  }

  private refreshOutlines(): Promise<OutlineGraph> {
    if (this.readingOutlines) return this.readingOutlines
    const run = this.runId
    return this.readingOutlines = (async () => {
      const previous = this.outlineGraph
      const current = withCurrentOutlines(this.options.workDir, previous)
      if (!current.blocks.length && !previous?.blocks.length) return current
      const live = await this.checks?.outlineGraph(this.runAbort.signal)
      const graph = live ?? current
      if (!this.current(run) || JSON.stringify(previous) === JSON.stringify(graph)) return graph
      const start = this.outbox.length
      if (previous) for (const { to, text } of outlineNotices(previous, graph)) {
        if (this.find(to)) this.outbox.push({ memberId: to, text: SYSTEM_TAG + '大纲关系有变化。\n' + text, wake: true })
      }
      this.outlineGraph = graph
      try { this.save() } catch (error) {
        this.outlineGraph = previous
        this.outbox.splice(start)
        throw error
      }
      if (this.outbox.length > start) this.drainQueue()
      return graph
    })().finally(() => { this.readingOutlines = undefined })
  }

  private stopForHours(): void { this.stop(`这次运行满 ${this.options.maxHours} 小时`) }

  private stopForRules(counted: number): void {
    this.stop(`有效规则 ${counted} 条，达到上限 ${this.options.maxRules} 条`, '等待已中断。')
  }
  private drop(runtime: Runtime, why: string): void {
    runtime.gone = true
    if (runtime.member.id === MAINTAINER) this.maintainerAwake = false
    clearTimeout(runtime.timer)
    runtime.waiting?.finish('你已经不在队伍里了。')
    this.bySession.delete(runtime.member.session)
    void this.release(runtime)
    this.log(`${runtime.member.id} left the team: ${why}`)
  }

  /** Stops every member where it is. Their conversations stay; "start" sets them going again. */
  stop(reason: string | null = null, waitMessage = '队伍停下了，不用再等。'): void {
    if (!this.running && reason === null) return
    const was = this.running
    this.running = false
    for (const row of this.memberDisputes) if (row.deadline !== undefined) {
      row.remaining = Math.max(0, row.deadline - Date.now())
      delete row.deadline
    }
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
        if (runtime.member.sleeping && runtime.duty && !this.outbox.some(entry => entry.memberId === runtime.member.id && entry.wake))
          this.outbox.push({ memberId: runtime.member.id, wake: true, text: SYSTEM_TAG + '继续处理上次叫醒时收到的消息。' })
        this.halt(runtime)
        const run = this.runId
        void this.release(runtime).then(() => {
          if (runtime.member.id === MAINTAINER && this.current(run) && this.host.online?.(runtime.member) !== true) {
            this.maintainerAwake = false
          }
          if (runtime.member.sleeping && this.current(run) && this.host.online?.(runtime.member) !== true) runtime.duty = false
        })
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
    for (const { abort } of this.branchRuns.values()) abort.abort()
    for (const id of this.discussions.keys()) this.closeDiscussion(id)
    this.cancelCreations()
    this.reviewAbort?.abort()
    this.reviewProgress = null
  }

  // ---- review rounds ----

  private acceptedBranches(): number {
    return [...this.branches.values()].filter(branch => branch.everPassed || branch.conclusion === 'passed').length
  }

  private samplePassed(): boolean { return this.acceptedBranches() > 0 }

  private reviewBranchesLeft(): number | null {
    const { reviewEveryBranches } = this.options
    if (!this.reviewRunner || reviewEveryBranches <= 0) return null
    const base = this.review.autoReviewBase
    const next = base === 0 ? 1 : base + reviewEveryBranches
    return Math.max(0, next - this.acceptedBranches())
  }

  private considerReview(now = Date.now()): void {
    if (this.generating && now >= this.reviewRetryAt && this.reviewBranchesLeft() === 0) this.requestReview(true)
  }

  private saveReview(update: Partial<ReviewState>): void {
    const previous = this.review
    this.review = { ...previous, ...update }
    try { this.save() }
    catch (error) { this.review = previous; throw error }
  }

  /** Schedule one background round without interrupting member turns. */
  requestReview(automatic = false): boolean {
    if (!this.running || this.starting || this.review.active || this.reviewJob) return false
    if (!this.reviewRunner) {
      this.log('review skipped: no review runner is configured')
      return false
    }
    this.saveReview({
      active: true, round: this.review.round + 1, cancelRequested: false,
      autoReviewTarget: automatic ? this.acceptedBranches() : undefined,
      invitedBy: Object.fromEntries(this.live().flatMap(({ member }) =>
        member.invitedBy ? [[member.id, member.invitedBy]] : [])),
    })
    this.reviewRetryAt = 0
    this.advanceReview()
    return true
  }

  abortReview(): boolean {
    if (!this.review.active || this.review.cancelRequested) return false
    this.saveReview({ cancelRequested: true })
    this.reviewRetryAt = 0
    this.reviewAbort?.abort(REVIEW_CANCELLED)
    this.advanceReview()
    return true
  }

  private advanceReview(now = Date.now()): void {
    if (!this.running || this.starting || this.reviewJob || !this.review.active || !this.reviewRunner || now < this.reviewRetryAt) return
    const run = this.runId, round = this.review.round
    const abort = this.reviewAbort = new AbortController()
    if (this.review.cancelRequested) abort.abort(REVIEW_CANCELLED)
    this.reviewJob = Promise.resolve().then(async () => {
      const saved = this.pendingReviewResult
      if (saved?.round === round) return saved
      const result = await this.reviewRunner!({
        round, workDir: this.options.workDir, teamDir: this.options.dir,
        branches: structuredClone([...this.branches.values()]),
        characters: this.live().flatMap(({ member }) => member.character ? [{ memberId: member.id, character: member.character }] : []),
        signal: abort.signal,
        contact: (id, send) => { this.reviewContacts.set(id, send); return () => { if (this.reviewContacts.get(id) === send) this.reviewContacts.delete(id) } },
        tell: (from, to, text) => this.tell(from, to, text),
        progress: value => { if (this.current(run)) this.reviewProgress = value },
      })
      return { round, result, ...(this.review.cancelRequested && { aborted: true }) }
    }).then(outcome => {
      this.pendingReviewResult = outcome
      if (this.current(run)) {
        this.finishReview(outcome)
        this.pendingReviewResult = undefined
        this.reviewRetryAt = outcome.result?.incomplete ? Date.now() + 30_000 : 0
      }
    }).catch(error => {
      if (this.current(run)) {
        this.log(`background review ${round} will retry: ${String(error)}`)
        this.reviewRetryAt = Date.now() + 30_000
        if (this.review.cancelRequested && !this.pendingReviewResult) {
          try { this.finishReview({ round, error: String(error), aborted: true }) }
          catch (saveError) { this.log(`could not save review result: ${String(saveError)}`) }
        }
      }
    }).finally(() => {
      this.reviewJob = undefined
      this.reviewAbort = undefined
      this.reviewProgress = null
      if (!this.current(run)) this.advanceReview()
      if (!this.review.active && !this.review.last?.aborted) this.considerReview()
      this.drainQueue()
    })
  }

  private finishReview(outcome: ReviewOutcome): void {
    const first = this.outbox.length
    const result = outcome.result
    const updated: Array<() => void> = []
    for (const branch of this.branches.values()) for (const issue of branch.pendingIssues ?? []) {
      if (issue.id === 'replay-regression') continue
      const status = issue.pendingId && result?.pending?.[issue.pendingId]
      if (!status) continue
      const { verification, verifiedRound } = issue
      updated.push(() => Object.assign(issue, { verification, verifiedRound }))
      Object.assign(issue, { verification: status, verifiedRound: outcome.round })
    }
    if (result) {
      const shared: string[] = []
      for (const [target, text] of Object.entries(result.deliveries)) {
        if (target === 'team') shared.push(text)
        else this.outbox.push({ memberId: target, text: `${SYSTEM_TAG}整体试玩反馈 · ${result.feedbackPath}\n\n${text}`,
          wake: true, review: true, invitedBy: this.members.get(target)?.member.invitedBy ?? this.review.invitedBy?.[target] })
      }
      if (shared.length || !Object.keys(result.deliveries).length) {
        for (const { member } of this.live()) if (member.id !== MAINTAINER) {
          this.outbox.push({ memberId: member.id,
            text: `${SYSTEM_TAG}整体试玩反馈 · ${result.feedbackPath}\n\n${shared.join('\n\n')}`, wake: true })
        }
      }
    }
    const autoReviewBase = outcome.result && !outcome.result.incomplete && !outcome.aborted
      ? this.review.autoReviewTarget ?? this.review.autoReviewBase : this.review.autoReviewBase
    try { this.saveReview({ active: false, cancelRequested: false, last: outcome, autoReviewBase,
      autoReviewTarget: undefined, invitedBy: undefined }) }
    catch (error) { this.outbox.length = first; updated.forEach(undo => undo()); throw error }
    if (updated.length) this.writeBranches()
  }

  private deliveryTarget(entry: Delivery): Runtime | undefined {
    const author = this.find(entry.memberId)
    if (author && this.host.state(author.member) !== 'gone') return author
    if (entry.pendingIds?.length) {
      const branch = entry.branchId && this.branches.get(entry.branchId)
      const takeover = branch ? this.find(branch.memberId) : undefined
      if (takeover && this.host.state(takeover.member) !== 'gone') return takeover
      const maintainer = this.find(MAINTAINER)
      if (maintainer && this.host.state(maintainer.member) !== 'gone') return maintainer
      return
    }
    const invitedBy = entry.invitedBy ?? (entry.branchId && this.branches.get(entry.branchId)?.invitedBy)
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
        if (!runtime && entry.pendingIds?.length) { index++; continue }
        if (!runtime && entry.memberId === MAINTAINER && this.options.maintainer) { index++; continue }
        const recipient = runtime?.member.id ?? entry.memberId
        if (deferred.has(recipient)) { index++; continue }
        try {
          const wake = entry.wake
          if (runtime) {
            if (runtime.member.sleeping && wake) {
              if (runtime.sleepJob || (!runtime.duty && this.awakeCount() >= this.options.maxAwake)) {
                deferred.add(recipient)
                index++
                continue
              }
              if (!runtime.duty) {
                entry.text = withSharedFilesReminder(entry.text)
                runtime.duty = true
                this.save()
              }
            }
            if (recipient === MAINTAINER && this.maintainerRelease) {
              deferred.add(recipient)
              index++
              continue
            }
            if (recipient === MAINTAINER && wake) this.maintainerAwake = true
            if (wake && this.isCompacting(runtime.member.session)) {
              deferred.add(recipient)
              index++
              continue
            }
            const text = recipient === entry.memberId ? entry.text
              : `${SYSTEM_TAG}${entry.memberId} 已离队，转交${entry.review ? '整体试玩反馈' : `支线 ${entry.branchId} 的验收消息`}。\n\n${entry.text}`
            if (wake && runtime.waiting) {
              const waiting = runtime.waiting
              const from = /^【([^ ]+) 对/.exec(text)?.[1]
              waiting.finish(waiting.from === 'all' || waiting.from === from ? text : `先收到一条消息：\n${text}`)
            } else if (this.host.sendDurable) await this.host.sendDurable(runtime.member, text, wake, signal)
            else if (wake) this.host.deliver(runtime.member, text)
            else this.host.note(runtime.member, text)
          }
          if (!this.current(run)) return
          const dispute = runtime && entry.disputeNotice && this.memberDisputes.find(row => row.id === entry.disputeNotice && row.to === recipient && row.state === 'waiting')
          if (dispute && !dispute.notified) {
            dispute.notified = true
            dispute.deadline = Date.now() + this.disputeWindow()
          }
          const pendingSample = entry.branchId && !this.samplePassed() && entry.branchId === this.branches.keys().next().value
          const shared = !runtime && (entry.review || pendingSample) ? this.live().filter(({ member, duty }) =>
            this.host.state(member) !== 'gone' && (!member.sleeping || duty))
            .map(({ member }) => ({ memberId: member.id, text: entry.text, wake: true })) : []
          if (!runtime && (entry.review || pendingSample) && !shared.length) { index++; continue }
          this.outbox.splice(index, 1, ...shared)
          const pending = entry.pendingIds?.length && entry.branchId ? this.branches.get(entry.branchId)?.pendingIssues : undefined
          const delivered = pending?.filter(issue => issue.pendingId && entry.pendingIds?.includes(issue.pendingId)) ?? []
          const before = delivered.map(issue => issue.deliveredTo)
          for (const issue of delivered) issue.deliveredTo = [...new Set([...issue.deliveredTo ?? [], recipient])]
          try { this.save() } catch (error) {
            if (dispute) { delete dispute.notified; delete dispute.deadline }
            delivered.forEach((issue, offset) => { issue.deliveredTo = before[offset] })
            this.outbox.splice(index, shared.length, entry); throw error
          }
          if (delivered.length) this.writeBranches()
          if (shared.length) continue
          if (!runtime) this.log(`discarded delivery${entry.branchId ? ` for branch ${entry.branchId}` : ''} to ${entry.memberId}: no surviving recipient`)
        } catch (error) {
          if (!this.current(run)) return
          if (runtime?.member.sleeping && this.host.online?.(runtime.member) !== true) runtime.duty = false
          if (recipient === MAINTAINER && runtime && this.host.online?.(runtime.member) === false) this.maintainerAwake = false
          this.log(`delivery to ${recipient} will be retried: ${String(error)}`)
          deferred.add(recipient)
          index++
        }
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
    if (line.kind === 'call' && /^(write|edit|apply_patch|bash|pwsh|powershell|terminal)(?:_|$)/.test(line.tool ?? ''))
      this.auditEditors.add(runtime.member.id)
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
      if (!runtime.nudged) runtime.credited = false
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
    if (runtime.member.id === MAINTAINER) void this.sleepMaintainer(runtime)
    else if (this.generating) {
      const nudged = runtime.nudged
      runtime.nudged = false
      if (runtime.member.sleeping) void this.auditProduction().then(() => {
        if (runtime.member.sleeping) void this.sleepAuthor(runtime)
        else if (this.generating && !runtime.timer) this.schedule(runtime)
      })
      else if (nudged && this.acceptedBranches()) void this.finishNudge(runtime)
      else {
        if (this.acceptedBranches() && this.auditEditors.size) void this.auditProduction()
        this.schedule(runtime)
      }
    }
  }

  /** Checks model-step admission. The host keeps rejected input in its inbox. */
  canStep(session: string): boolean {
    const runtime = this.bySession.get(session)
    if (!runtime) return true
    return !this.isCompacting(session) && (!runtime.member.sleeping || !!runtime.duty && !runtime.sleepJob) &&
      (runtime.member.id !== MAINTAINER || this.maintainerAwake)
  }

  isCompacting(session: string): boolean {
    return this.compactions.has(session)
  }

  private compactIdleMembers(now: number): void {
    const delay = this.options.compactIdleMinutes * 60_000
    if (!this.generating || this.starting || !this.host.compact || delay <= 0) return
    let armed = false
    for (const runtime of this.live()) {
      const { id, session } = runtime.member
      if (id === MAINTAINER || runtime.member.sleeping || this.host.online?.(runtime.member) === false || this.host.state(runtime.member) !== 'idle' || runtime.waiting || this.isCompacting(session)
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

  private async compact(runtime: Runtime): Promise<void> {
    if (!this.host.compact || !this.running) return
    await (this.compactions.get(runtime.member.session) ?? this.startCompaction(runtime))
  }

  private startCompaction(runtime: Runtime): Promise<boolean> {
    const member = runtime.member
    const run = this.runId
    const timeout = new AbortController()
    const timer = setTimeout(() => timeout.abort(), Math.min(this.options.compactMinutes * 60_000, 2 ** 31 - 1))
    const signal = AbortSignal.any([this.runAbort.signal, timeout.signal])
    const job = Promise.resolve().then(async () => {
      signal.throwIfAborted()
      await abortable(this.host.compact!(member, signal), signal)
      signal.throwIfAborted()
      this.host.note(member, afterCompaction())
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
    if (runtime.member.sleeping || runtime.timer) return
    const seconds = Math.min(this.options.nudgeSeconds * 2 ** runtime.emptyTurns, this.options.nudgeMaxSeconds)
    runtime.timer = setTimeout(() => {
      runtime.timer = undefined
      void this.wake(runtime)
    }, seconds * 1000)
    runtime.timer.unref?.()
  }

  private async wake(runtime: Runtime): Promise<void> {
    const run = this.runId
    const idle = () => this.current(run) && this.generating
      && !runtime.gone && !runtime.member.sleeping
      && this.host.state(runtime.member) === 'idle' && !runtime.timer
    if (!idle()) return
    let ready = true
    try { if (this.host.ready) ready = await this.host.ready(runtime.member) }
    catch (error) { this.log(`Could not wake ${runtime.member.id}: ${String(error)}`); ready = false }
    const maintenance = this.compactions.get(runtime.member.session)
    if (maintenance) await maintenance
    if (!idle()) return
    if (ready) {
      runtime.credited = false
      runtime.nudged = this.acceptedBranches() > 0 && !this.hasRepair(runtime.member.id)
      this.host.deliver(runtime.member, nudge())
    }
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
    if (runtime.member.sleeping && !runtime.duty) return '休眠'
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
    const authors = this.awakeAuthors() + this.creationsInFlight.size
    if (!this.canAddAuthor() || authors >= this.options.maxAwake - 1 || this.awakeCount() >= this.options.maxAwake) return undefined
    const slot = new AbortController()
    this.creationsInFlight.add(slot)
    return slot
  }

  private canAddAuthor(): boolean {
    const limit = this.options.maxTeamAuthors ?? 50
    return !limit || (this.growth.createdAuthors ?? 0) + this.creationsInFlight.size < limit
  }

  private releaseCreation(slot: AbortController, run: number): void {
    this.creationsInFlight.delete(slot)
    if (this.current(run)) {
      this.drainQueue()
      this.advanceReview()
    }
  }

  async createPeer(by: string, brief = '', character?: string, caller?: AbortSignal): Promise<string> {
    const inviter = this.find(by)
    if (!inviter || !this.generating || this.starting) return BRANCH_TEXT.unavailable
    if (!this.samplePassed()) return PEER_TEXT.samplePending
    const task = brief.trim()
    const role = character ? flat(character) || undefined : undefined
    if (caller?.aborted) return PEER_TEXT.interrupted
    if (!this.canAddAuthor()) return '累计成员数已到上限。'
    return this.addPeer(inviter, task, role, caller)
  }

  private async addPeer(inviter: Runtime | undefined, task: string, role: string | undefined, caller?: AbortSignal): Promise<string> {
    const slot = this.reserveCreation()
    if (!slot) return PEER_TEXT.full
    const run = this.runId
    const signal = caller ? AbortSignal.any([caller, slot.signal]) : slot.signal
    const id = `a${this.next++}`
    try {
      this.save()
      const session = await abortable(this.host.create(id, signal), signal)
      if (signal.aborted || !this.current(run) || !this.generating) return PEER_TEXT.interrupted
      if (!session || this.bySession.has(session)) throw new Error('expected a fresh peer session')
      const born = new Date().toISOString()
      this.adopt({ id, session, born, character: role, invitedBy: inviter?.member.id })
      this.growth.createdAuthors = (this.growth.createdAuthors ?? 0) + 1
      this.outbox.push({ memberId: id, text: inviter ? peerOpening(id, inviter.member.id, task, role) : newcomerOpening(id), wake: true })
      const recruit = this.growth.recruit
      if (!inviter) this.growth.recruit = Math.max(0, (recruit ?? 0) - 1)
      // Persist the roster and first assignment together before any delivery or wake-up.
      try { this.save() } catch (error) {
        this.outbox.pop()
        this.members.delete(id)
        this.bySession.delete(session)
        this.growth.createdAuthors--
        this.growth.recruit = recruit
        throw error
      }
      this.prepareRecords(id)
      if (inviter) this.record({ at: born, from: inviter.member.id, to: id, text: task })
      this.log(inviter ? `${inviter.member.id} invited ${id} to join the team` : `team recruited ${id}`)
      return PEER_TEXT.joined(id)
    } catch (error) {
      if (signal.aborted || !this.current(run)) return PEER_TEXT.interrupted
      this.log(`${inviter?.member.id ?? 'team'} could not create peer ${id}: ${String(error)}`)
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
    if (!runtime || !this.generating || this.starting
      || signal.aborted) return BRANCH_TEXT.unavailable
    const id = input.branchId?.trim()
    const previous = id ? this.branches.get(id) : undefined
    const sample = this.branches.values().next().value
    const oldAuthor = previous && this.find(previous.memberId)
    const takeOverSample = !this.samplePassed() && previous && sample?.id === id &&
      (!oldAuthor || this.host.state(oldAuthor.member) === 'gone')
    if (id && previous?.memberId !== by && !takeOverSample) return BRANCH_TEXT.notOwned
    if (!this.samplePassed() && sample && id !== sample.id) return BRANCH_TEXT.samplePending(sample.id)
    if (id && this.queue.some(job => job.branchId === id)) return BRANCH_TEXT.pending(id)
    if (this.playtests.awaitingReport(by)
      || runtime.pending.some(item => item.head.startsWith(fromPeer('试玩', false)))) {
      return BRANCH_TEXT.playtestBeforeSubmit
    }
    const submission = cleanSubmission(input)
    if (!input.title.trim() || !submission) return BRANCH_TEXT.invalidSubmission
    if (previous?.submission.blockId && previous.submission.blockId !== submission.blockId) return '重交须沿用同一个大纲块。'
    let undoTransfer: (() => void) | undefined
    if (takeOverSample && submission.blockId && validBranchStart(submission.proofId)) {
      try { undoTransfer = this.records.transferSample(previous.memberId, by, submission.blockId) }
      catch (error) { return `接手样板失败：${String(error)}` }
    }
    const evidence = this.host.validateBranchEvidence?.(by, submission)
    if (evidence) { undoTransfer?.(); return evidence }
    const branch: BranchRecord = {
      id: previous?.id ?? `b${this.nextBranch++}`, memberId: by, title: flat(input.title), submission,
      invitedBy: runtime.member.invitedBy,
      attempts: previous?.attempts ?? 0, everPassed: previous?.everPassed, conclusion: previous?.conclusion, verdict: previous?.verdict,
      passedSubmission: previous?.passedSubmission ?? (previous?.conclusion === 'passed' ? previous.submission : undefined),
      preservedClosures: previous?.preservedClosures,
      approvedReplay: previous?.approvedReplay,
      replayCheck: previous?.replayCheck,
      history: previous?.history, pendingIssues: previous?.pendingIssues, discussion: previous?.discussion,
      discussionItems: previous?.discussionItems?.map(row => row.state === '待作者' || row.state === '待回应' ||
        row.state === '已送裁定' && !row.receipt ? { ...row, state: '结案', receipt: '作者已重交' } : row),
    }
    this.branches.set(branch.id, branch)
    this.queue.push({ kind: 'branchReview', branchId: branch.id, failures: 0 })
    try { this.save() } catch (error) {
      this.queue.pop()
      if (previous) this.branches.set(previous.id, previous)
      else { this.branches.delete(branch.id); this.nextBranch-- }
      undoTransfer?.()
      throw error
    }
    this.writeBranches()
    if (!previous && this.acceptedBranches()) { this.markProduct(by); this.save() }
    this.closeDiscussion(branch.id)
    this.detachedDisputes.get(branch.id)?.abort()
    this.drainQueue()
    const involved = submission.involves.split(/[、，,；;\n]+/u).filter(value => value.trim())
    const oversized = involved.length > 8 || [...submission.involves].length > 120
    return BRANCH_TEXT.submitted(branch.id) + (oversized ? '\n「涉及」范围较大。请核对这是否是一个冲突、最多两三位主要人物；主线整段请拆成几条。' : '')
  }

  private drainQueue(now = Date.now()): void {
    if (!this.generating || this.starting) return
    if (this.acceptedBranches()) this.updateQuiet(now, false)
    const kinds = ['reply', 'dispute', 'branch'] as const
    while (this.awakeCount() < this.reviewCapacity()) {
      const first = kinds.indexOf(this.nextReviewKind)
      let admitted = false
      for (let offset = 0; offset < kinds.length; offset++) {
        const index = (first + offset) % kinds.length
        const kind = kinds[index]!
        const before = this.awakeCount()
        if (kind === 'reply') {
          void this.flushOutbox()
          if (this.awakeCount() === before) this.startReviewReply()
        } else if (kind === 'dispute') {
          this.drainMemberDisputes()
          if (this.awakeCount() === before) this.drainDetachedDisputes()
        } else this.startNextBranch(now)
        if (this.awakeCount() > before) {
          this.nextReviewKind = kinds[(index + 1) % kinds.length]!
          admitted = true
          break
        }
      }
      if (!admitted) break
    }
    void this.flushOutbox()
  }

  private startReviewReply(): void {
    const row = [...this.discussions.values()].find(row => !row.initial && !row.awake && row.outbox.length)
    if (!row) return
    row.awake = true
    const text = row.outbox.shift()!
    void row.contact.send(text, AbortSignal.any([this.runAbort.signal, row.abort.signal])).catch(error => {
      this.log(`review discussion ${row.branchId}: ${String(error)}`)
      this.closeDiscussion(row.branchId, row)
    }).finally(() => { row.awake = false; this.drainQueue() })
  }

  private startNextBranch(now: number): void {
    for (const job of this.queue) {
      const retryAt = this.branchRetryAt.get(job)
      if (retryAt !== undefined && (now < retryAt || this.branchRuns.has(job))) return
      if (!this.branchRuns.has(job)) { this.startBranchReview(job); return }
    }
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
    const attempt = branch.attempts + 1
    const workspaceDir = join(this.options.dir, 'branch-reviews')
    const root = join(workspaceDir, branch.id)
    const dir = join(root, String(attempt))
    const version = createHash('sha256').update(JSON.stringify([branch.id, branch.memberId, branch.title, branch.submission, attempt])).digest('hex')
    const stamp = join(dir, 'submission-version')
    const sameSubmission = () => existsSync(stamp) && readFileSync(stamp, 'utf8') === version
    if (job.arbitration && (job.arbitration.dir !== dir || !sameSubmission())) delete job.arbitration
    let verdict: BranchVerdict | undefined = job.arbitration?.verdict
    let activeDiscussion: Discussion | undefined
    let contentError: BranchContentError | undefined
    while (job.failures < 2 && !verdict) {
      if (signal.aborted) return
      const deadline = playerDeadline(signal, this.options.branchReviewMinutes * 60_000)
      const attemptSignal = deadline.signal
      try {
        await mkdir(root, { recursive: true })
        const notesDir = join(this.options.workDir, 'records', 'reviews')
        await mkdir(notesDir, { recursive: true })
        if (existsSync(dir)) {
          const recovered = sameSubmission()
            ? await readVerdict(dir).catch(() => undefined) : undefined
          attemptSignal.throwIfAborted()
          if (recovered) { verdict = recovered; break }
          await archiveIncompleteReview(dir, this.options.cleanupReviewWorkspaces !== false)
        }
        if (!this.host.reviewBranch) throw new BranchReviewUnavailable('branch reviewer unavailable')
        await prepareBranchReview(dir, this.options.workDir, this.options.dir, attemptSignal)
        writeFileSync(stamp, version)
        attemptSignal.throwIfAborted()
        await this.host.reviewBranch({
          dir, workspaceDir, sessionTitle: `${branch.id} · 第 ${attempt} 次试玩`,
          startId: branch.submission.startId, proofId: branch.submission.proofId, blockId: branch.submission.blockId,
          author: branch.memberId, attempt, history: branch.history, discussion: branch.discussion, responses: branch.submission.responses, priorDir: root,
          notes: { file: join(notesDir, `${branch.id}-${attempt}.md`),
            ...(attempt > 1 && { previous: join(notesDir, `${branch.id}-*.md`) }) },
          requiresRich: !this.samplePassed() || /标准|长支线/.test(branch.submission.length ?? ''),
          prompt: branch.history?.length
            ? branchRecheck(branch.submission, branch.history)
            : branchReviewerPrompt(branch.submission),
          model: this.options.branchReviewer, signal: attemptSignal,
          tell: (to, text) => this.discussions.get(branch.id) === activeDiscussion
            ? this.tell(`r-${branch.id}`, to, text) : '本轮审读已结束。',
          contact: contact => {
            this.closeDiscussion(branch.id)
            activeDiscussion = { branchId: branch.id, author: branch.memberId, attempt, dir, contact, initial: true,
              awake: false, outbox: [], abort: new AbortController() }
            this.discussions.set(branch.id, activeDiscussion)
            return true
          },
          revise: (changes, insist, signal) => this.reviseDiscussion(branch.id, changes, insist, signal, activeDiscussion),
        })
        signal.throwIfAborted()
        verdict = await readVerdict(dir)
        signal.throwIfAborted()
      } catch (error) {
        if (activeDiscussion) this.closeDiscussion(branch.id, activeDiscussion)
        if (signal.aborted) return
        const delayed = error instanceof SnapshotChanged || error instanceof BranchPreflightUnavailable
        if (error instanceof BranchContentError && !attemptSignal.aborted) {
          contentError = error
          this.log(`branch review ${branch.id}: ${error.message}`)
          break
        }
        job.environmentFailure = delayed || error instanceof BranchReviewUnavailable || attemptSignal.aborted
        if (delayed) {
          job.failures++
          this.save()
          this.log(`branch review ${branch.id}: ${error.message}`)
          if (job.failures < 2) {
            this.branchRetryAt.set(job, Date.now() + 30_000)
            return
          }
          break
        }
        verdict = undefined
        job.failures++
        this.save()
        this.log(`branch review ${branch.id} could not finish: ${String(error)}`)
      } finally {
        deadline.close()
      }
    }
    if (signal.aborted || !this.running) return
    if (!verdict && existsSync(dir)) await archiveIncompleteReview(dir, this.options.cleanupReviewWorkspaces !== false)
    if (signal.aborted || !this.running) return
    const counted = verdict && !verdict.routesFailed ? verdict : undefined
    const history = [...branch.history ?? [], ...(counted ? [{ attempt, verdict: counted, responses: branch.submission.responses }] : [])]
    const sinceRuling = history.findLastIndex(row => row.verdict.ruling)
    if (this.host.arbitrateBranch && verdict && hardReturn(verdict) &&
        history.slice(sinceRuling + 1).filter(row => hardReturn(row.verdict)).length >= 3) {
      if (!job.arbitration) {
        job.arbitration = { dir, verdict }
        this.save()
      }
      const arbitration = job.arbitration
      if (!arbitration) throw new Error('missing branch arbitration directory')
      for (const alternate of [false, true]) {
        const dir = join(arbitration.dir, alternate ? 'arbiter-retry' : 'arbiter')
        const file = join(dir, 'verdict.json')
        const deadline = playerDeadline(signal, this.options.branchReviewMinutes * 60_000)
        try {
          await mkdir(dir, { recursive: true })
          if (!existsSync(file)) await this.host.arbitrateBranch(this.withPrecedents({
            dir, workspaceDir, sessionTitle: `${branch.id} · 裁定`,
            prompt: branchArbitration(history), attempt, alternate, signal: deadline.signal,
          }))
          deadline.signal.throwIfAborted()
          let ruling = await readVerdict(dir)
          if (!ruling.ruling) throw new Error('missing ruling')
          ruling = applyRuling(arbitration.verdict, ruling)
          if (ruling.pass) {
            if (!branch.submission.blockId && ruling.ruling === 'trim') throw new Error('missing outline block')
            if (branch.submission.blockId) this.records.noteRuling(branch.memberId, branch.submission.blockId, ruling)
          }
          verdict = ruling
          history.push({ attempt, verdict })
          break
        } catch (error) {
          if (signal.aborted) return
          await rm(file, { force: true }).catch(removeError => this.log(`could not remove ${file}: ${String(removeError)}`))
          this.log(`branch arbitration ${branch.id} failed: ${String(error)}`)
        } finally { deadline.close() }
      }
    }
    const pendingIssues = [...branch.pendingIssues ?? []]
    const reviewed = history.findLast(row => row.attempt === attempt && !row.verdict.ruling)?.verdict
    const added = [...new Map([...(reviewed?.issues ?? []), ...(verdict?.issues ?? [])].filter(issue => issue.pending).map(issue => [issue.id, issue])).values()].filter(issue => !pendingIssues.some(row =>
      row.contentId === issue.contentId && row.sceneId === issue.sceneId && row.text === issue.text))
      .map(issue => ({ ...issue, pendingId: `${branch.id}:${issue.id}` }))
    pendingIssues.push(...added)
    const approvedReplay = verdict?.pass ? await this.captureApprovedReplay(branch, join(dir, 'world'), signal) : branch.approvedReplay
    if (signal.aborted || !this.running) return
    const result: BranchRecord = {
      ...branch, attempts: counted ? attempt : branch.attempts, verdict, history, conclusion: verdict ? (verdict.pass ? 'passed' : 'failed') : 'unavailable',
      ...(pendingIssues.length && { pendingIssues }),
      ...(verdict?.pass || branch.conclusion === 'passed' ? { everPassed: true } : {}),
      ...(verdict?.pass && { passedSubmission: branch.submission, approvedReplay, replayCheck: undefined }),
      ...(!verdict?.pass && !verdict?.ruling && activeDiscussion && verdict?.issues?.length && {
        discussionItems: [...branch.discussionItems ?? [], ...verdict.issues.map(issue => ({
          id: issue.id, attempt, state: '待作者' as const,
        }))],
      }),

    }
    this.branches.set(branch.id, result)
    if (verdict?.routesFailed && existsSync(dir)) await archiveIncompleteReview(dir, this.options.cleanupReviewWorkspaces !== false)
    const position = this.queue.indexOf(job)
    this.queue.splice(position, 1)
    const first = this.outbox.length
    const discussionNotice = verdict && !verdict.pass && !verdict.ruling && this.discussions.has(branch.id)
      ? `\n可用 team_tell 给 r-${branch.id} 发“异议 编号 理由”，或发“接受 编号”。` : ''
    const contentNotice = contentError && branchContentErrorNotice(branch.id, contentError.message)
    if (verdict || contentNotice || !job.environmentFailure) {
      this.outbox.push({ memberId: branch.memberId, branchId: branch.id,
        text: contentNotice || branchResult(branch.id, attempt, verdict, pendingIssues) + discussionNotice, wake: true,
        ...(added.length && { pendingIds: added.map(issue => issue.pendingId) }) })
    }
    this.queuePendingNotices(branch, added)
    if (!verdict && (this.options.maintainer || this.find(MAINTAINER))) {
      this.outbox.push({ memberId: MAINTAINER, branchId: branch.id, wake: true,
        text: contentNotice || `${SYSTEM_TAG}支线 ${branch.id} 验收未完成，已达重试上限。请查看验收记录。` })
    }
    if (verdict?.ruling === 'hard' && (this.options.maintainer || this.find(MAINTAINER))) {
      this.outbox.push({ memberId: MAINTAINER, text: `${SYSTEM_TAG}支线 ${branch.id} 裁定有硬伤，请核对是不是引擎问题。\n${verdict.notes}`, wake: true })
    }
    const precedents = this.precedentOutbox.length
    if (verdict?.ruling) this.stagePrecedent(`P-${branch.id}-${attempt}`, `支线 ${branch.id} 第 ${attempt} 次累计裁定`, verdict)
    try { this.save() } catch (error) {
      this.precedentOutbox.length = precedents
      this.outbox.splice(first)
      this.queue.splice(position, 0, job)
      this.branches.set(branch.id, branch)
      throw error
    }
    this.writeBranches()
    this.markUncoveredBranches()
    this.flushPrecedents()
    if (verdict?.pass) this.acceptedProduct(branch)
    const discussion = this.discussions.get(branch.id)
    let retirement: Promise<void> | undefined
    if (discussion && verdict) {
      discussion.initial = false
      if (verdict.pass || verdict.ruling || this.discussionSettled(result)) retirement = this.closeDiscussion(branch.id, discussion)
      else {
        discussion.timer = setTimeout(() => this.expireDiscussion(discussion), Math.max(1000, this.options.branchReviewMinutes * 60_000))
        discussion.timer.unref()
      }
    } else {
      retirement = Promise.resolve(discussion && this.closeDiscussion(branch.id, discussion)).then(() => this.cleanupBranchAttempt(dir))
    }
    this.considerReview()
    void this.flushOutbox()
    await retirement
  }

  private queuePendingNotices(branch: BranchRecord, added: NonNullable<BranchRecord['pendingIssues']>): void {
    if (!added.length) return
    const graph = withCurrentOutlines(this.options.workDir, this.outlineGraph)
    const sources = new Set(added.flatMap(row => row.blockId ? [row.blockId] : branch.submission.blockId ? [branch.submission.blockId] : []))
    const related = new Set(sources)
    for (const block of graph.blocks) for (const link of block.relations) {
      if (sources.has(block.id)) related.add(link.to)
      if (sources.has(link.to)) related.add(block.id)
    }
    for (const row of graph.dependencies) {
      if (row.readers.some(id => sources.has(id))) for (const id of row.writers) related.add(id)
      if (row.writers.some(id => sources.has(id))) for (const id of row.readers) related.add(id)
    }
    const owners = new Set(graph.blocks.filter(block => related.has(block.id)).map(block => block.owner))
    owners.delete(branch.memberId)
    for (const memberId of owners) this.outbox.push({ memberId, wake: true, branchId: branch.id,
      pendingIds: added.flatMap(issue => issue.pendingId ? [issue.pendingId] : []),
      text: `${SYSTEM_TAG}支线 ${branch.id} 有相关的岔路待修问题。\n${added.map(row => `${row.id} ${row.contentId ?? ''} ${row.text}`).join('\n')}` })
  }

  private closeDiscussion(id: string, expected?: Discussion): Promise<void> | undefined {
    const row = this.discussions.get(id)
    if (!row || expected && expected !== row) return
    this.discussions.delete(id)
    clearTimeout(row.timer)
    row.abort.abort()
    if (row.awake && !row.initial) this.retiringReaders.add(row)
    return row.contact.close().then(async () => {
      if (!row.initial && !this.outstandingDispute(id, row.attempt)) await this.cleanupBranchAttempt(row.dir)
    }).catch(error => this.log(`close review discussion ${id}: ${String(error)}`))
      .finally(() => { this.retiringReaders.delete(row); this.drainQueue() })
  }

  private async cleanupBranchAttempt(dir: string): Promise<void> {
    if (this.options.cleanupReviewWorkspaces === false) return
    const work = this.rulingTurns.get(dir)
    if (work?.size) {
      void Promise.allSettled([...work]).then(() => this.cleanupBranchAttempt(dir))
      return
    }
    try { await cleanupBranchWorkspace(dir) }
    catch (error) { this.log(`branch review cleanup ${dir}: ${String(error)}`) }
  }

  private outstandingDispute(id: string, attempt: number): boolean {
    return !!this.branches.get(id)?.discussionItems?.some(row => row.attempt === attempt &&
      (row.state === '待回应' || row.state === '已送裁定' && !row.receipt))
  }

  private discussionSettled(branch: BranchRecord): boolean {
    return !branch.discussionItems?.some(row => row.attempt === branch.attempts &&
      (row.state === '待作者' || row.state === '待回应' || row.state === '已送裁定' && !row.receipt))
  }

  private expireDiscussion(row: Discussion): void {
    if (this.discussions.get(row.branchId) !== row) return
    const branch = this.branches.get(row.branchId)
    if (branch?.attempts === row.attempt) {
      const pending = branch.discussionItems?.some(item => item.attempt === row.attempt && item.state === '待回应')
      this.branches.set(branch.id, { ...branch, discussionItems: branch.discussionItems?.map(item =>
        item.attempt === row.attempt && item.state === '待作者' ? { ...item, state: '结案', receipt: '讨论到期，保留原结论' } : item) })
      this.outbox.push({ memberId: branch.memberId, branchId: branch.id, wake: true,
        text: `${SYSTEM_TAG}${branch.id} 讨论到期。${pending ? '未处理的异议将逐条送裁定。' : '按现有结论结案。'}` })
      this.save()
    }
    this.closeDiscussion(row.branchId, row)
    this.drainQueue()
  }

  private async judgeDiscussion(branch: BranchRecord, issue: BranchIssue, objection: string, attemptDir: string,
    signal: AbortSignal): Promise<{ resolved: boolean; text: string; precedent?: NonNullable<Saved['precedentOutbox']>[number] }> {
    const deadline = playerDeadline(signal, Math.max(1000, this.options.branchReviewMinutes * 60_000))
    const dir = join(attemptDir, 'disputes', createHash('sha256').update(JSON.stringify([issue, objection])).digest('hex').slice(0, 24))
    try {
      await mkdir(dir, { recursive: true })
      if (!this.host.arbitrateBranch) return { resolved: false, text: '无可用裁定，按原结论结案。' }
      const previous = await readVerdict(dir).catch(() => undefined)
      if (!previous) {
        const running = this.host.arbitrateBranch(this.withPrecedents({
        dir, worldDir: join(attemptDir, 'world'), workspaceDir: dirname(attemptDir), sessionTitle: `${branch.id} · 裁定 ${issue.id}`,
        attempt: branch.attempts, signal: deadline.signal,
        prompt: `只裁定 ${issue.id}。审读者：${issue.text}\n作者异议：${objection}${issue.route ? `\n走法：${JSON.stringify(issue.route)}` : ''}\n用 player_finish 交 ruling、text；判已解决时在 resolved 填“${issue.id} 当前观察”。`,
        }))
        const work = this.rulingTurns.get(attemptDir) ?? new Set<Promise<void>>()
        work.add(running)
        this.rulingTurns.set(attemptDir, work)
        void running.finally(() => {
          work.delete(running)
          if (!work.size) this.rulingTurns.delete(attemptDir)
        }).catch(() => {})
        await abortable(running, deadline.signal)
      }
      const ruling = await readVerdict(dir)
      const claimsResolution = !!ruling.resolved?.includes(issue.id)
      const observed = rulingObservation(ruling, issue.id)
      return { resolved: !!observed,
        ...(ruling.precedent && { precedent: { id: `P-${branch.id}-${branch.attempts}-${basename(dir).slice(0, 12)}`,
          source: `支线 ${branch.id} 第 ${branch.attempts} 次 · ${issue.id}`, entry: ruling.precedent } }),
        text: ruling.notes + (observed ? `\n观察：${observed}` : claimsResolution ? '（缺少当前观察，保留原问题。）' : '') }
    } catch (error) {
      signal.throwIfAborted()
      this.log(`single issue arbitration ${branch.id}/${issue.id}: ${String(error)}`)
      return { resolved: false, text: '裁定未完成，按原结论结案。' }
    } finally { deadline.close() }
  }

  private drainDetachedDisputes(): void {
    if (this.awakeCount() >= this.reviewCapacity() || this.detachedDisputes.size) return
    for (const branch of this.branches.values()) {
      if (this.discussions.has(branch.id) || this.queue.some(job => job.branchId === branch.id)) continue
      const item = branch.discussionItems?.find(row => row.attempt === branch.attempts && row.objection &&
        (row.state === '待回应' || row.state === '已送裁定' && !row.receipt))
      const issue = item && branch.verdict?.issues?.find(row => row.id === item.id)
      if (!item || !issue) continue
      const controller = new AbortController()
      this.detachedDisputes.set(branch.id, controller)
      const signal = AbortSignal.any([controller.signal, this.runAbort.signal])
      this.branches.set(branch.id, { ...branch, discussionItems: branch.discussionItems?.map(row =>
        row === item ? { ...row, state: '已送裁定' } : row) })
      this.outbox.push({ memberId: branch.memberId, branchId: branch.id, wake: true,
        text: `${SYSTEM_TAG}${branch.id} 的审读会话已结束。异议 ${item.id} 已转单条裁定。` })
      this.save()
      const dir = join(this.options.dir, 'branch-reviews', branch.id, String(branch.attempts))
      void this.judgeDiscussion(branch, issue, item.objection!, dir, signal).then(async result => {
        const current = this.branches.get(branch.id)
        const verdict = current?.verdict
        if (signal.aborted || !verdict || current.attempts !== branch.attempts ||
            JSON.stringify(verdict.issues?.find(row => row.id === issue.id)) !== JSON.stringify(issue)) return
        const issues = verdict.issues?.filter(row => !result.resolved || row.id !== issue.id) ?? []
        const pass = !issues.some(isRequired)
        const approvedReplay = pass ? await this.captureApprovedReplay(current, join(dir, 'world'), signal) : current.approvedReplay
        if (signal.aborted || this.branches.get(branch.id) !== current) return
        const updated = { ...verdict, pass, issues }
        this.branches.set(branch.id, { ...current, verdict: updated, conclusion: pass ? 'passed' : 'failed',
          ...(pass && { everPassed: true as const, passedSubmission: current.submission, approvedReplay, replayCheck: undefined }),
          history: current.history?.map(row => row.attempt === branch.attempts ? { ...row, verdict: updated } : row),
          discussionItems: current.discussionItems?.map(row => row.attempt === branch.attempts && row.id === item.id ?
            { ...row, state: '已送裁定', receipt: result.text } : row),
          discussion: [...current.discussion ?? [], { attempt: branch.attempts, by: '裁定', text: `${item.id} ${result.text}` }],
        })
        this.outbox.push({ memberId: branch.memberId, branchId: branch.id, wake: true,
          text: `${item.id} 裁定 · ${result.text}\n${branchResult(branch.id, branch.attempts, updated, current.pendingIssues)}` })
        if (result.precedent) this.precedentOutbox.push(result.precedent)
        this.save()
        this.flushPrecedents()
        this.writeBranches()
        if (pass) this.markUncoveredBranches()
        if (pass) this.acceptedProduct(current)
        this.considerReview()
      }).catch(error => {
        if (!signal.aborted) this.log(`recover discussion ${branch.id}: ${String(error)}`)
      }).finally(async () => {
        if (!this.outstandingDispute(branch.id, branch.attempts)) await this.cleanupBranchAttempt(dir)
        this.detachedDisputes.delete(branch.id)
        this.drainQueue()
      })
      return
    }
  }

  private async reviseDiscussion(id: string, changes: string[], insist: string[], caller: AbortSignal,
    expected?: Discussion): Promise<string> {
    const row = this.discussions.get(id), branch = this.branches.get(id)
    if (!row || row !== expected || row.initial || !branch?.verdict || branch.attempts !== row.attempt)
      return '初次结论记入队伍后即可修订。'
    const signal = AbortSignal.any([caller, row.abort.signal])
    if (!changes.length && !insist.length) return '填写 revise 或 insist。'
    const issues = [...branch.verdict.issues ?? []], events: string[] = []
    const settled: string[] = []
    const precedents: NonNullable<Saved['precedentOutbox']> = []
    const revised = new Set<string>()
    const stillReplays = (issue: BranchIssue) => issue.route &&
      (!this.host.recheckDiscussionRoute || this.host.recheckDiscussionRoute(issue.route, signal, issue))
    for (const line of changes) {
      let change: { id: string; kind: string; evidence: string }
      try { change = JSON.parse(line) } catch { return 'revise 须为含 id、kind、evidence 的 JSON。' }
      const index = issues.findIndex(issue => issue.id === change?.id)
      if (index < 0 || !['撤回', '意见', '待修'].includes(change.kind) || !change.evidence?.trim()) return '修订须说明问题编号、处理方式和证据。'
      const issue = issues[index]!
      if (isRequired(issue) && await stillReplays(issue))
        return `${issue.id} 的硬伤仍可重放，暂不能撤回或降级。`
      if (change.kind === '撤回') issues.splice(index, 1)
      else issues[index] = { ...issue, required: false, kind: change.kind === '意见' ? 'advice' : issue.kind,
        pending: change.kind === '待修' ? true : undefined }
      events.push(`${change.id} ${change.kind} · ${change.evidence.trim()}`)
      settled.push(change.id)
      revised.add(change.id)
    }
    for (const issueId of insist) {
      const issue = issues.find(issue => issue.id === issueId)
      const objection = branch.discussionItems?.find(item => item.attempt === row.attempt && item.id === issueId &&
        item.state === '待回应')?.objection
      if (!objection || !issue || !this.host.arbitrateBranch) return `没有可送裁定的异议 ${issueId}。`
      const live = this.branches.get(id)!
      this.branches.set(id, { ...live, discussionItems: live.discussionItems?.map(item =>
        item.id === issueId && item.attempt === row.attempt ? { ...item, state: '已送裁定' } : item) })
      this.save()
      const ruling = await this.judgeDiscussion(branch, issue, objection, row.dir, signal)
      if (ruling.precedent) precedents.push(ruling.precedent)
      if (ruling.resolved) { issues.splice(issues.indexOf(issue), 1); revised.add(issueId) }
      events.push(`${issueId} 裁定 · ${ruling.text}`)
      settled.push(issueId)
    }
    signal.throwIfAborted()
    const current = this.branches.get(id)
    if (this.discussions.get(id) !== row || !current?.verdict || current.attempts !== row.attempt) return '提交已换版。'
    const touched = new Set(settled)
    if (settled.some(id => JSON.stringify(current.verdict!.issues?.find(issue => issue.id === id)) !==
      JSON.stringify(branch.verdict!.issues?.find(issue => issue.id === id)))) return '问题证据已换版。'
    const merged = [...current.verdict.issues ?? []].filter(issue => !touched.has(issue.id))
    merged.push(...issues.filter(issue => touched.has(issue.id)))
    const pending = [...new Map([...(current.pendingIssues ?? []).filter(issue => !revised.has(issue.id) ||
      issues.some(current => current.id === issue.id && current.pending)), ...issues.filter(issue => issue.pending).map(issue => ({
      ...issue, pendingId: issue.pendingId ?? `${id}:${issue.id}`,
    }))].map(issue => [issue.pendingId, issue])).values()]
    const verdict = { ...current.verdict, pass: !merged.some(isRequired), issues: merged }
    const approvedReplay = verdict.pass ? await this.captureApprovedReplay(current, join(row.dir, 'world'), signal) : current.approvedReplay
    if (signal.aborted || this.branches.get(id) !== current) return '提交已换版。'
    const next: BranchRecord = { ...current, verdict, pendingIssues: pending, conclusion: verdict.pass ? 'passed' : 'failed',
      ...(verdict.pass && { everPassed: true, passedSubmission: current.submission, approvedReplay, replayCheck: undefined }),
      history: current.history?.map((entry, index, entries) => index === entries.length - 1 ? { ...entry, verdict } : entry),
      discussion: [...current.discussion ?? [], ...events.map(text => ({ attempt: row.attempt, by: `r-${id}`, text }))],
      discussionItems: current.discussionItems?.map(item => item.attempt !== row.attempt || !touched.has(item.id) ? item : ({
        ...item, state: insist.includes(item.id) ? '已送裁定' : merged.some(issue => issue.id === item.id) ? '已改判' : '已撤回',
        receipt: events[settled.indexOf(item.id)],
      })),
    }
    this.branches.set(id, next)
    const first = this.outbox.length
    const added = pending.filter(issue => !branch.pendingIssues?.some(prior => prior.pendingId === issue.pendingId))
    this.outbox.push({ memberId: branch.memberId, branchId: id, wake: true,
      text: `${events.join('\n')}\n${branchResult(id, row.attempt, verdict, pending)}`,
      pendingIds: added.flatMap(issue => issue.pendingId ? [issue.pendingId] : []) })
    this.queuePendingNotices(branch, added)
    const previousPrecedents = this.precedentOutbox.length
    this.precedentOutbox.push(...precedents)
    try { this.save() } catch (error) {
      this.precedentOutbox.length = previousPrecedents
      this.outbox.length = first; this.branches.set(id, current); throw error
    }
    this.flushPrecedents()
    this.writeBranches()
    if (verdict.pass) this.markUncoveredBranches()
    if (verdict.pass) this.acceptedProduct(current)
    if (verdict.pass || this.discussionSettled(next)) this.closeDiscussion(id, row)
    this.drainQueue()
    this.considerReview()
    return events.join('\n')
  }

  /** The roster, as the asking member reads it. */
  list(by: string): string {
    const rows = this.live().map(runtime => {
      const member = runtime.member
      const label = member.id === MAINTAINER ? 'maintainer（维护者）' : member.id
      return listRow(label, member.id === by, this.stateText(runtime), member.character, this.headline(runtime))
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
    const background = this.reviewContacts.get(to)
    if (background) {
      void background(fromPeer(by, false) + '\n' + body, this.runAbort.signal)
        .catch(error => this.log(`review message ${to}: ${String(error)}`))
      return `已发给 ${to}。`
    }
    const reader = /^r-(b\d+)$/.exec(to.trim())
    const discussion = reader && this.discussions.get(reader[1]!)
    if (discussion) {
      const branch = this.branches.get(discussion.branchId)!
      const action = /^(异议|接受)\s+(\S+)(?:\s+([\s\S]+))?$/.exec(body)
      const issue = action && branch.verdict?.issues?.find(row => row.id === action[2])
      if (body === '结束讨论' && by === discussion.author && !discussion.initial) {
        this.branches.set(branch.id, { ...branch, discussionItems: branch.discussionItems?.map(row =>
          row.attempt === discussion.attempt && (row.state === '待作者' || row.state === '待回应')
            ? { ...row, state: '结案', receipt: '作者结束讨论' } : row) })
        this.save()
        this.closeDiscussion(branch.id, discussion)
        return '已记录，审读结束。'
      }
      if (action && issue && !discussion.initial && by === discussion.author) {
        if (action[1] === '异议' && !action[3]?.trim()) return '请附异议理由或证据。'
        if (branch.discussionItems?.some(row => row.attempt === discussion.attempt && row.id === issue.id && row.state === '已送裁定'))
          return '这条已送裁定，裁定结果会通知你。'
        const next: BranchRecord = { ...branch, discussion: [...branch.discussion ?? [],
          { attempt: discussion.attempt, by, text: body }],
          discussionItems: branch.discussionItems?.map(row => row.attempt === discussion.attempt && row.id === issue.id ?
            { ...row, state: action[1] === '异议' ? '待回应' : '已接受', objection: action[3],
              receipt: action[1] === '接受' ? '作者接受' : undefined } : row) }
        this.branches.set(branch.id, next)
        this.save()
        if (action[1] === '接受' && this.discussionSettled(next)) {
          this.closeDiscussion(branch.id, discussion)
          return '已记录接受，审读结束。'
        }
      }
      const message = fromPeer(by, false) + '\n' + body
      this.record({ at: new Date().toISOString(), from: by, to, text: body })
      if (discussion.initial) void discussion.contact.send(message, AbortSignal.any([this.runAbort.signal, discussion.abort.signal]))
        .catch(error => this.log(`review message ${to}: ${String(error)}`))
      else { discussion.outbox.push(message); this.drainQueue() }
      return `已发给 ${to}。`
    }
    const all = to.trim().toLowerCase() === 'all'
    if (to.trim() === '维护者') to = MAINTAINER
    if (!all && to === by) return '这是你自己的编号。'
    const targets = all ? this.live().filter(runtime => runtime.member.id !== by && runtime.member.id !== MAINTAINER && (!runtime.member.sleeping || runtime.duty))
      : [this.find(to)].filter((runtime): runtime is Runtime => runtime !== undefined)
    const toMaintainer = by !== MAINTAINER && (to === MAINTAINER || all) &&
      (!!this.options.maintainer || !!this.find(MAINTAINER))
    if (!targets.length && !toMaintainer) return all ? '目前没有其他成员可以接收广播。' : `没有叫 ${to} 的成员。现在的成员：${this.ids().join('、')}`
    const outcomes: string[] = []
    const message = `${fromPeer(by, all)}\n${body}`
    if (toMaintainer) {
      this.outbox.push({ memberId: MAINTAINER, text: message, wake: true })
      try { this.save() } catch (error) { this.outbox.pop(); throw error }
      this.drainQueue()
      outcomes.push('维护者（已登记，投递失败会重试）')
    }
    for (const runtime of targets) {
      if (runtime.member.id === MAINTAINER) continue
      if (!this.running) { this.host.note(runtime.member, message); outcomes.push(`${runtime.member.id}（队伍停着，它下次被叫起时会看到）`); continue }
      if (runtime.member.sleeping) {
        this.outbox.push({ memberId: runtime.member.id, text: message, wake: true })
        this.save()
        this.drainQueue()
        outcomes.push(`${runtime.member.id}（已登记，有名额即叫醒）`)
        continue
      }
      const waiting = runtime.waiting
      if (waiting) {
        // The words end the wait and come back as its result, so they are not also put into the conversation.
        const awaited = waiting.from === 'all' || waiting.from === by
        waiting.finish(awaited ? message : `你在等${waitee(waiting.from)}，先送到的是 ${by} 的话：\n${message}`)
        outcomes.push(`${runtime.member.id}（正在等回话，马上会看到）`)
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
    this.record({ at: new Date().toISOString(), from: by, to: all ? 'all' : to, text: body })
    return `${toMaintainer ? '消息已处理' : '已送到'}：${outcomes.join('、')}${all ? '。' : ''}`
  }

  /**
   * Holds the asking member inside a tool call until somebody's words reach it, the time runs out,
   * the call is cancelled or the team stops. A member that waits this way is working, so it is not woken.
   */
  wait(by: string, from: string, minutes: number | undefined, signal: AbortSignal): Promise<string> {
    if (by === MAINTAINER) return Promise.resolve('维护者做完当前事项就结束这一轮，收到任务时会被叫醒。')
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

  playtest(by: string, focus?: string, players?: number, startId?: string): string {
    if (!this.running) return TOOL_TEXT.playtestStopped
    const runtime = this.find(by)
    if (!runtime || !this.host.playtest) return BRANCH_TEXT.unavailable
    return this.playtests.dispatch(runtime.member.id, focus, players, startId)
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
        maintainer: runtime.member.id === MAINTAINER, awake: runtime.member.id === MAINTAINER ? this.maintainerAwake : !runtime.member.sleeping || !!runtime.duty,
        sleeping: !!runtime.member.sleeping && !runtime.duty,
      }
    })
    return {
      running: this.running, reason: this.reason,
      startedAt: this.runStartedAt === null ? null : new Date(this.runStartedAt).toISOString(), maxHours: this.options.maxHours, stallMinutes: this.options.stallMinutes,
      checks: this.checks?.summary ?? null, checking: this.checks?.running ?? false, checkError: this.checks?.error ?? null,
      countedRules: this.countedRules, maxRules: this.options.maxRules,
      playerCalls: this.playerCalls, workDir: this.options.workDir, members, messages: this.messages.slice(-60), log: this.logLines.slice(-80),
      playtestsInProgress: this.playtests.inProgress, playtestPlayers: this.playtests.players,
      reviewActive: this.review.active, round: this.review.round, reviewBranchesLeft: this.reviewBranchesLeft(),
      lastReview: structuredClone(this.review.last), maxAwake: this.reviewCapacity(), awake: this.awakeCount(),
      reviewProgress: this.running && this.reviewProgress ? { ...this.reviewProgress } : null,
      reviewAborting: this.review.cancelRequested === true,
      branches: structuredClone([...this.branches.values()]),
      queue: this.queue.map(entry => ({ ...entry, active: this.branchRuns.has(entry) })),
    }
  }
}
