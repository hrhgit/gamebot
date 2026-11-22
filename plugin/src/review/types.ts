import type { PoolModel } from '../team/pool.ts'

export interface ReviewOptions {
  reviewParallel: number
  reviewMaxPlayers: number
  reviewMaxHours: number
  reviewPlayerBudget: number
  reviewFixMinutes: number
  reviewStopSeconds: number
  reviewFixer: PoolModel
  reviewPlayer: PoolModel
}

export const DEFAULT_REVIEW_OPTIONS: ReviewOptions = {
  reviewParallel: 6,
  reviewMaxPlayers: 40,
  reviewMaxHours: 2,
  reviewPlayerBudget: 60,
  reviewFixMinutes: 90,
  reviewStopSeconds: 60,
  reviewFixer: { provider: 'magpie-responses', model: 'codex/gpt-6.2-sol', effort: 'high' },
  reviewPlayer: { provider: 'magpie-responses', model: 'codex/gpt-6-luna', effort: 'high' },
}

export interface ReviewSession {
  role: 'player' | 'fixer'
  name: string
  roundDir: string
  dir: string
  model: PoolModel
  playMode?: 'experience' | 'inspect'
  startFile?: string
  assigned?: boolean
  budget?: number
  roundSignal?: AbortSignal
}

export type Turn = ({ status: 'working' | 'idle' } | { status: 'failed'; error: string }) & { activity?: number }

export interface ReviewHost {
  hasModel(model: PoolModel): Promise<boolean>
  create(spec: ReviewSession, signal: AbortSignal): Promise<string>
  restore(id: string, spec: ReviewSession, signal: AbortSignal): Promise<boolean>
  send(id: string, text: string, signal: AbortSignal): Promise<void>
  turn(id: string): Turn
  stop(id: string): Promise<void>
}

export interface ReviewProgress {
  round: number
  phase: 'snapshot' | 'stages' | 'playing' | 'fixing' | 'gate' | 'finished'
  playersRunning: number
  playersFinished: number
  branchesPending: number
  issues: number
  fixer: 'waiting' | 'working' | 'done' | 'failed'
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
