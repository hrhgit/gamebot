/*
 * 让长任务独立于工具调用，并保存每个发起会话的最新结果。
 */
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { readJSON, writeJSON } from '../review/files.ts'
import { abortable } from '../review/types.ts'
import { RunnerFailure } from '../review/runner_health.ts'

export const longTaskKinds = ['playtest', 'review', 'replay'] as const
export type LongTaskKind = typeof longTaskKinds[number]
export const longTaskHint = (kind: LongTaskKind) => `用 team_task_result 的 kind: "${kind}" 取回结果。`
interface PendingTask { id: string; sequence?: number }

export class TaskResults {
  private readonly running = new Map<string, Promise<string>>()
  private readonly dir: string

  constructor(dir: string) { this.dir = dir }

  private file(session: string, kind: LongTaskKind): string {
    const key = createHash('sha256').update(session).digest('hex')
    return join(this.dir, 'task-results', key, kind + '.json')
  }

  latest(session: string, kind: LongTaskKind): string {
    const row = readJSON<{ text?: string; pending?: PendingTask }>(this.file(session, kind))
    if (!row?.pending) return row?.text ?? '还没有这类任务的已完成结果。'
    const { id, sequence } = row.pending
    if (this.active(session, kind)) return '这次任务仍在运行。' + longTaskHint(kind)
    const marker = kind === 'playtest' && Number.isSafeInteger(sequence) && sequence! > 0
      ? readJSON<{ taskId?: string; report?: string }>(join(this.dir, 'playtests', 'pt-' + sequence, 'done.json')) : undefined
    const text = marker?.taskId === id && typeof marker.report === 'string' ? marker.report : '这次任务因重启中断了，请重新发起。'
    this.save(session, kind, text, id)
    return text
  }

  active(session: string, kind: LongTaskKind): Promise<string> | undefined {
    return this.running.get(this.file(session, kind))
  }

  save(session: string, kind: LongTaskKind, text: string, id?: string): void {
    writeJSON(this.file(session, kind), { text, id })
  }

  begin(session: string, kind: LongTaskKind, sequence?: number): string {
    const id = randomUUID()
    writeJSON(this.file(session, kind), { pending: { id, sequence } })
    return id
  }

  track(session: string, kind: LongTaskKind, id: string, work: Promise<string>): Promise<string> {
    const file = this.file(session, kind)
    const done = work.then(text => {
      if (readJSON<{ pending?: PendingTask }>(file)?.pending?.id === id) this.save(session, kind, text, id)
      return text
    }).finally(() => this.running.delete(file))
    this.running.set(file, done)
    // A canceled waiter may leave nobody attached when a disk write fails.
    void done.catch(() => {})
    return done
  }

  async wait(kind: LongTaskKind, work: Promise<string>, signal: AbortSignal): Promise<string> {
    try { return await abortable(work, signal) }
    catch (error) {
      if (!signal.aborted) throw error
      return (signal.reason instanceof RunnerFailure ? signal.reason.message + '\n恢复后会重试。' : '这次等待已中断。') + longTaskHint(kind)
    }
  }
}
