/*
 * 定义整体试玩的配置、会话和进度。
 */
/*
 * 定义全队审查的会话、调度、进度与宿主接口。
 */
import type { PoolModel } from '../team/pool.ts'

export interface ReviewOptions {
  cleanupReviewWorkspaces?: boolean
  reviewParallel: number
  reviewMaxPlayers: number
  reviewMaxHours: number
  reviewStopSeconds: number
  reviewOrganizer: PoolModel
  reviewPlayer: PoolModel
}

export const DEFAULT_REVIEW_OPTIONS: ReviewOptions = {
  cleanupReviewWorkspaces: true,
  reviewParallel: 20,
  reviewMaxPlayers: 0,
  reviewMaxHours: 0,
  reviewStopSeconds: 60,
  reviewOrganizer: { provider: 'magpie-responses', model: 'codex/gpt-6.2-sol', effort: 'high' },
  reviewPlayer: { provider: 'magpie-responses', model: 'codex/gpt-6-luna', effort: 'high' },
}

export interface ReviewSession {
  notes?: { file: string }
  role: 'player' | 'organizer'
  name: string
  roundDir: string
  dir: string
  model: PoolModel
  alternateModel?: PoolModel
  pending?: Array<{ id: string; pendingId?: string }>
  tell?(to: string, text: string): string
  evidenceDir?: string
  roundSignal?: AbortSignal
}

export type Turn = ({ status: 'working' } | { status: 'idle'; interrupted?: boolean } | { status: 'failed'; error: string }) & { activity?: number }

export const REVIEW_CANCELLED = Symbol('owner cancelled review')

export interface ReviewHost {
  hasModel(model: PoolModel): Promise<boolean>
  create(spec: ReviewSession, signal: AbortSignal): Promise<string>
  restore(id: string, spec: ReviewSession, signal: AbortSignal): Promise<boolean>
  send(id: string, text: string, signal: AbortSignal, recovering?: boolean): Promise<void>
  turn(id: string, observeOnly?: boolean): Turn
  stop(id: string): Promise<void | Extract<Turn, { status: 'failed' }>>
}

export interface ReviewProgress {
  round: number
  phase: 'snapshot' | 'playing' | 'organizing' | 'finished'
  playersRunning: number
  playersFinished: number
  branchesPending: number
  issues: number
  detail?: string
}

export function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      signal.removeEventListener('abort', abort)
      reject(signal.reason)
    }
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
    operation.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

export function processOutput(result: import('../team/checks.ts').CheckProcess): string {
  return [result.stdout.trim(), result.stderr.trim()].filter(Boolean).join('\n')
}

export const succeeded = (result: import('../team/checks.ts').CheckProcess): boolean =>
  result.code === 0 && !result.timedOut && !result.truncated
