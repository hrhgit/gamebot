/*
 * 定义队伍状态、验收重试、调度请求及会话宿主接口。
 */
import type { ModelRoute, PoolModel } from './pool.ts'
import type { CheckSummary } from './checks.ts'
import { DEFAULT_REVIEW_OPTIONS, type ReviewOptions, type ReviewProgress } from '../review/types.ts'

/** One agent of the team. Every member is a full, long-lived agent with its own conversation. */
export interface Member {
  /** Short handle the agents use for each other: a1, a2, ... */
  id: string
  /** Identity of its conversation in the host. */
  session: string
  born: string
  character?: string
  invitedBy?: string
  sleeping?: boolean
}

export type MemberState = 'working' | 'idle' | 'gone'

export type BranchDestination = '独立' | '以后影响主线' | '直接通向结局'

export interface BranchClassification {
  length: string
  route: string
  pacing: string
  aftermath: string
}

/** Submissions saved before classification was introduced retain their original shape. */
export interface BranchSubmission extends Partial<BranchClassification> {
  startId?: string
  proofId?: string
  blockId?: string
  responses?: BranchResponses
  entry: string
  destination: BranchDestination
  impact?: string
  involves: string
}

export interface BranchVerdict {
  precedent?: import('./precedents.ts').Precedent
  pass: boolean
  walkable: boolean
  complete: boolean
  rich: boolean
  notes: string
  issues?: BranchIssue[]
  ruling?: 'pass' | 'trim' | 'hard'
  entryFailed?: true
  routesFailed?: true
  missingRoutes?: string[]
  resolved?: string[]
  observations?: string[]
  basis?: string[]
  observation?: { route: BranchRoute; text: string; screen?: string[] }
  effectEvidence?: BranchVerdict['observation']
  resolvedEvidence?: Record<string, string>
}
export interface BranchResponse { text: string; startId?: string; dispute?: boolean }
export type BranchResponses = Record<string, BranchResponse | string>
export interface BranchRoute { seed: number; actions: Array<{ choice: string; outcome?: string; actualOutcome?: string }> }
export interface IssueAction { choice: string; outcome?: string }
export interface BranchIssue { id: string; kind: 'hard' | 'advice'; required: boolean; text: string; pending?: true; route?: BranchRoute;
  action?: IssueAction; expected?: string; observed?: string; replayFault?: string; verifiedText?: string[];
  sceneId?: string; siteId?: string; stateId?: string; contentId?: string; blockId?: string; conditions?: unknown;
  pendingId?: string; deliveredTo?: string[]; verification?: PendingStatus; verifiedRound?: number }
export type PendingStatus = '仍在' | '已修' | '未核实'
export interface BranchReviewHistory { attempt: number; verdict: BranchVerdict; responses?: BranchResponses }

export type BranchConclusion = 'passed' | 'failed' | 'unavailable'
export interface DiscussionItem {
  id: string
  attempt: number
  state: '待作者' | '待回应' | '已接受' | '已撤回' | '已改判' | '已送裁定' | '结案'
  objection?: string
  receipt?: string
}

export interface BranchRecord {
  approvedReplay?: ApprovedReplay
  replayCheck?: '未纳入巡检'
  id: string
  memberId: string
  invitedBy?: string
  title: string
  submission: BranchSubmission
  attempts: number
  everPassed?: true
  passedSubmission?: BranchSubmission
  preservedClosures?: string[]
  conclusion?: BranchConclusion
  verdict?: BranchVerdict
  history?: BranchReviewHistory[]
  pendingIssues?: BranchIssue[]
  discussion?: Array<{ attempt: number; by: string; text: string }>
  discussionItems?: DiscussionItem[]
}

export interface BranchReviewRequest {
  precedentRequired?: boolean
  memberDispute?: boolean
  notes?: { file: string; previous?: string }
  discussion?: BranchRecord['discussion']
  contact?(reader: ReaderContact): boolean
  tell?(to: string, text: string): string
  revise?(changes: string[], insist: string[], signal: AbortSignal): Promise<string>
  worldDir?: string
  startId?: string
  proofId?: string
  blockId?: string
  author?: string
  attempt?: number
  history?: BranchReviewHistory[]
  responses?: BranchResponses
  structure?: { endings: boolean; gates: boolean; meaningful: boolean; search?: 'witness' | 'coverage-limited' | 'interface-failed' }
  requiresRich?: boolean
  alternate?: boolean
  dir: string
  priorDir?: string
  workspaceDir: string
  sessionTitle: string
  prompt: string
  model?: PoolModel
  signal: AbortSignal
  /** Host hook run on `dir` before the player's workspace is created (Windows sandbox permissions). */
  prepare?(dir: string, signal: AbortSignal): Promise<void>
}
export interface ReaderContact {
  send(text: string, signal: AbortSignal): Promise<void>
  close(): Promise<void>
}

export interface PlaytestRequest {
  startId?: string
  dir: string
  worldDir: string
  prompt: string
  signal: AbortSignal
  prepare?(dir: string, signal: AbortSignal): Promise<void>
}

export interface TeamQueueEntry {
  kind: 'branchReview'
  branchId: string
  failures: number
  environmentFailure?: boolean
  arbitration?: { dir: string; verdict: BranchVerdict }
}

export interface CharacterAssignment { memberId: string; character: string }

export interface ReviewRequest {
  contact?(id: string, send: (text: string, signal: AbortSignal) => Promise<void>): () => void
  tell?(from: string, to: string, text: string): string
  round: number
  workDir: string
  teamDir: string
  branches: readonly BranchRecord[]
  characters?: readonly CharacterAssignment[]
  signal: AbortSignal
  progress?(value: ReviewProgress): void
}

export interface ReviewResult {
  feedbackPath: string
  deliveries: Record<string, string>
  incomplete?: true
  pending?: Record<string, PendingStatus>
}

/** Run a background playtest on a snapshot and return its feedback. */
export type ReviewRunner = (request: ReviewRequest) => Promise<ReviewResult>

export interface ReviewOutcome {
  round: number
  result?: ReviewResult
  error?: string
  aborted?: boolean
}

/** What the team needs from the program that actually runs the agents. */
export interface TeamHost {
  /** Starts a fresh agent and returns the identity of its conversation. */
  create(id: string, signal?: AbortSignal): Promise<string>
  /** Start a fresh scoped agent and wait for it to stop, including on cancellation. */
  reviewBranch?(request: BranchReviewRequest): Promise<void>
  recheckDiscussionRoute?(route: BranchRoute, signal: AbortSignal, issue?: BranchIssue): Promise<boolean>
  validateBranchEvidence?(member: string, submission: BranchSubmission): string | undefined
  arbitrateBranch?(request: BranchReviewRequest): Promise<void>
  productionAudit?(branches: Array<{ id: string; submission: BranchSubmission; evidence?: ApprovedReplay }>, signal: AbortSignal,
    snapshot?: string, mode?: 'inventory' | 'capture' | 'replay'): Promise<ProductionAudit>
  /** Play a snapshot and settle after all writes stop, including on cancellation. */
  playtest?(request: PlaytestRequest): Promise<void>
  /** Release any player workspaces left behind for this attempt before removing its files. */
  cleanupPlaytest?(attemptDir: string): Promise<void>
  /** Compact an idle member through the host's native context maintenance. */
  compact?(member: Member, signal: AbortSignal): Promise<void>
  /** Makes the agent live again after a restart; false when its conversation no longer exists. */
  revive(member: Member): Promise<boolean>
  /** Puts a message in front of the agent: before its next step when it is working, as a new turn when it is not. */
  deliver(member: Member, text: string): void
  /** Adds a message to what the agent will read next, without waking it. */
  note(member: Member, text: string): void
  /** Acknowledge only when the message is in the host's durable inbox. */
  sendDurable?(member: Member, text: string, wake: boolean, signal: AbortSignal): Promise<void>
  /** Stops what the agent is doing right now. */
  halt(member: Member): void
  /** Unloads a member session the host owns, leaving it available to resume. */
  release?(member: Member): Promise<void>
  /** Whether the session is loaded. An unloaded member still has idle state. */
  online?(member: Member): boolean
  /** Checks storage without loading the member. False means the conversation is confirmed missing. */
  sessionExists?(member: Member): Promise<boolean>
  state(member: Member): MemberState
  /** Whether an idle member can be woken for another step. */
  ready?(member: Member): Promise<boolean>
  selection?(member: Member): ModelRoute | undefined
  /** Whether any model in the pool can take a step now. */
  anyModel?(): boolean
}

export interface TeamModels {
  /** One call with no history, used to fold new activity into a member's digest. */
  summarize(system: string, prompt: string, signal: AbortSignal): Promise<string>
  /** One call with no history and no system text: the stand-in player. */
  player(prompt: string, signal: AbortSignal): Promise<string>
}

export interface TeamOptions extends ReviewOptions {
  newcomerCooldownMinutes?: number
  maxTeamAuthors?: number
  newcomerIdleWakes?: number
  newcomersPerTrigger?: number
  newcomerStallMinutes?: number
  memberDisputeMinutes?: number
  precedentLimit?: number
  /** Where the team's own state lives (roster, digests, message log). Agents do not work here. */
  dir: string
  /** The directory the agents share and work in. */
  workDir: string
  initialAgents: number
  /** The longest a member may sit in team_wait, in minutes. */
  waitMaxMinutes: number
  /** Count of valid non-example rules that ends a run; 0 disables it. */
  maxRules: number
  /** Each time the valid rule count passes another multiple of this, the members are asked to compare their work with LIGHT; 0 disables it. */
  lightEveryRules: number
  /** Hours a run may last, counted from "start" across restarts of the program; 0 means no limit. */
  maxHours: number
  /** Minutes the work directory may go without any change before the run stops; 0 disables it. */
  stallMinutes: number
  /** Seconds between an agent ending a turn and being woken again. */
  nudgeSeconds: number
  /** The wait doubles after each turn in which the agent did no work, up to this many seconds. */
  nudgeMaxSeconds: number
  /** Activity that has not been folded into the digest yet is folded once it is longer than this many characters. */
  digestChars: number
  /** Activity lines that always stay unfolded, so that the latest moves can be read as they happened. */
  keepLines: number
  /** Upper bound on independent samples in one call of the player tool. */
  maxSamples: number
  maxPlaytestPlayers: number
  playtestParallel: number
  playtestMinutes: number
  playtestPerHour: number
  compactIdleMinutes: number
  compactMinutes: number
  reviewEveryBranches: number
  maxAwake: number
  branchReviewMinutes: number
  branchReviewer?: PoolModel
  maintainer?: PoolModel
}

export const DEFAULT_TEAM_OPTIONS: Omit<TeamOptions, 'dir' | 'workDir'> = {
  ...DEFAULT_REVIEW_OPTIONS,
  initialAgents: 3, waitMaxMinutes: 40, maxRules: 0, lightEveryRules: 0, maxHours: 0, stallMinutes: 0,
  nudgeSeconds: 15, nudgeMaxSeconds: 1200, digestChars: 6000, keepLines: 8, maxSamples: 8,
  maxPlaytestPlayers: 3, playtestParallel: 6, playtestMinutes: 25, playtestPerHour: 6,
  compactIdleMinutes: 30, compactMinutes: 10,
  reviewEveryBranches: 5, maxAwake: 20, branchReviewMinutes: 30,
  newcomerIdleWakes: 3, newcomersPerTrigger: 1, newcomerStallMinutes: 20, memberDisputeMinutes: 15, precedentLimit: 30,
  newcomerCooldownMinutes: 5, maxTeamAuthors: 50,
}

export interface ProductionAudit {
  inventory: Array<{ id: string; key?: string; owner?: string; file?: string; block?: string }>
  branches: Array<{ id: string; error?: string; closures?: string[]; unavailable?: true; evidence?: ApprovedReplay }>
}

export interface ApprovedReplay { entry: BranchRoute; proof: BranchRoute; closures: string[]; scope?: string[] }

/** One thing an agent did or received, cut down to a line. */
export interface Line {
  seq: number
  at: string
  kind: 'heard' | 'said' | 'call' | 'result' | 'end'
  text: string
  /** Name of the called tool, for "call" lines. */
  tool?: string
}

export interface Digest { text: string; upto: number; at: string }

export interface Message { at: string; from: string; to: string; text: string }

export interface MemberView {
  sleeping?: boolean
  id: string; born: string; session: string
  provider: string | null; model: string | null
  state: MemberState
  /** Whose words the member is waiting for, while it sits in team_wait. */
  waitingFor: string | null
  headline: string; last: string; lastAt: string | null; digestAt: string | null; error: string | null
  character: string | null
  maintainer: boolean; awake: boolean
}

export interface TeamStatus {
  running: boolean; reason: string | null; playerCalls: number; workDir: string
  playtestsInProgress: number; playtestPlayers: number
  startedAt: string | null; maxHours: number; stallMinutes: number
  checks: CheckSummary | null; checking: boolean; checkError: string | null; countedRules: number | null; maxRules: number
  members: MemberView[]; messages: Message[]; log: string[]
  reviewActive: boolean; round: number; reviewBranchesLeft: number | null
  lastReview: ReviewOutcome | null
  reviewProgress: ReviewProgress | null
  reviewAborting: boolean
  maxAwake: number; awake: number
  branches: BranchRecord[]
  queue: Array<TeamQueueEntry & { active: boolean }>
}
