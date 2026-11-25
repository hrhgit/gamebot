/*
 * 定义队伍状态、调度请求及会话宿主接口。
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
  parent?: string
  branch?: Branch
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
  entry: string
  destination: BranchDestination
  impact?: string
  involves: string
}

export interface BranchVerdict {
  pass: boolean
  walkable: boolean
  complete: boolean
  rich: boolean
  notes: string
}

export type BranchConclusion = 'passed' | 'failed' | 'unavailable'

export interface Branch {
  id: string
  brief: string
  state: 'writing' | 'resting' | 'woken' | 'failed' | 'unavailable'
  submission?: BranchSubmission
  conclusion?: BranchConclusion
  verdict?: BranchVerdict
}

export interface BranchRecord extends Branch { memberId: string; parent: string }

export interface BranchReviewRequest {
  dir: string
  workspaceDir: string
  sessionTitle: string
  benchDir: string
  prompt: string
  model?: PoolModel
  signal: AbortSignal
  /** Host hook run on `dir` before the player's workspace is created (Windows sandbox permissions). */
  prepare?(dir: string, signal: AbortSignal): Promise<void>
}

export interface PlaytestRequest {
  dir: string
  benchDir: string
  worldDir: string
  prompt: string
  signal: AbortSignal
  prepare?(dir: string, signal: AbortSignal): Promise<void>
}

export type TeamQueueEntry =
  | { kind: 'branchReview'; memberId: string; submission: BranchSubmission; failures: number }
  | { kind: 'wake'; memberId: string; messages: string[]; owner?: boolean }

export type TeamPhase = 'generating' | 'settling' | 'reviewing' | 'handback'

export interface ReviewRequest {
  round: number
  workDir: string
  teamDir: string
  branches: readonly BranchRecord[]
  baseline: CheckSummary | null
  archive?: { log(text: string): void }
  signal: AbortSignal
  progress?(value: ReviewProgress): void
}

export interface ReviewResult {
  feedbackPath?: string
  merged: boolean
  mergeError?: string[]
  rollbackPending?: boolean
  notStarted?: boolean
  triageMissing?: string[]
  warnings?: string[]
  gate: { passed: boolean; reasons: string[]; files?: string[] }
  branchIssues: Record<string, string>
}

/** Resume the same round after interruption. Honor abort before merging and settle after all writes stop. */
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
  /** Copy the parent's current conversation into an independent member session. */
  fork?(parent: Member, child: Member, signal: AbortSignal): Promise<string>
  /** Start a fresh scoped agent and wait for it to stop, including on cancellation. */
  reviewBranch?(request: BranchReviewRequest): Promise<void>
  /** Play a snapshot and settle after all writes stop, including on cancellation. */
  playtest?(request: PlaytestRequest): Promise<void>
  /** Release any player workspaces left behind for this attempt before removing its files. */
  cleanupPlaytest?(attemptDir: string): Promise<void>
  /** Compact an idle member through the host's native context maintenance. */
  compact?(member: Member, signal: AbortSignal): Promise<void>
  /** Makes the agent live again after a restart; false when its conversation no longer exists. */
  revive(member: Member): Promise<boolean>
  /** Checks whether an inactive member still has a conversation, without loading an agent. */
  exists?(member: Member): Promise<boolean>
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
  compactOnReview: boolean
  compactOnRest: boolean
  compactIdleMinutes: number
  compactMinutes: number
  reviewEveryRules: number
  reviewSettleMinutes: number
  reviewCommit: boolean
  maxAwake: number
  branchReviewMinutes: number
  branchReviewer?: PoolModel
}

export const DEFAULT_TEAM_OPTIONS: Omit<TeamOptions, 'dir' | 'workDir'> = {
  ...DEFAULT_REVIEW_OPTIONS,
  initialAgents: 3, waitMaxMinutes: 40, maxRules: 0, lightEveryRules: 0, maxHours: 0, stallMinutes: 0,
  nudgeSeconds: 15, nudgeMaxSeconds: 1200, digestChars: 6000, keepLines: 8, maxSamples: 8,
  maxPlaytestPlayers: 3, playtestParallel: 6, playtestMinutes: 25, playtestPerHour: 6,
  compactOnReview: true, compactOnRest: true, compactIdleMinutes: 30, compactMinutes: 10,
  reviewEveryRules: 500, reviewSettleMinutes: 15, reviewCommit: true, maxAwake: 10, branchReviewMinutes: 30,
}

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
  id: string; born: string; session: string
  provider: string | null; model: string | null
  state: MemberState
  /** Whose words the member is waiting for, while it sits in team_wait. */
  waitingFor: string | null
  headline: string; last: string; lastAt: string | null; digestAt: string | null; error: string | null
  isFork: boolean; parent: string | null; branch: Branch | null; resting: boolean
  branchConclusion: BranchConclusion | null
}

export interface TeamStatus {
  running: boolean; reason: string | null; playerCalls: number; workDir: string
  playtestsInProgress: number; playtestPlayers: number
  startedAt: string | null; maxHours: number; stallMinutes: number
  checks: CheckSummary | null; checking: boolean; checkError: string | null; countedRules: number | null; maxRules: number
  members: MemberView[]; messages: Message[]; log: string[]
  phase: TeamPhase; round: number; reviewRulesLeft: number | null
  lastReview: ReviewOutcome | null
  reviewProgress: ReviewProgress | null
  reviewAborting: boolean
  maxAwake: number; awake: number
  queue: Array<TeamQueueEntry & { active: boolean }>
}
