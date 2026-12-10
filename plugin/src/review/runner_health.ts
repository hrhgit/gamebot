/*
 * 在审读任务之间共享沙箱 runner 的故障状态和恢复探测。
 */
import { setTimeout as wait } from 'node:timers/promises'
import { abortable } from './types.ts'

const signature = /\bSUBPROCESS_RUNNER_FAILED\b|\b(?:0x)?c0000142\b|\b(?:3221225794|-1073741502)\b|\bEPIPE\b|\bworker[- ]exit\b/i

export class RunnerFailure extends Error {}

export function runnerFailure(error: unknown): RunnerFailure | undefined {
  const visited = new Set<unknown>()
  for (let value = error; value != null && !visited.has(value);) {
    visited.add(value)
    if (value instanceof RunnerFailure) return value
    const text = typeof value === 'object' ? [
      Reflect.get(value, 'code'), Reflect.get(value, 'message'), Reflect.get(value, 'kind'),
      Reflect.get(value, 'info')?.code,
    ].filter(Boolean).join(' ') : String(value)
    if (signature.test(text)) return new RunnerFailure('审读基础设施故障：' + text)
    value = typeof value === 'object' ? Reflect.get(value, 'cause') : undefined
  }
}

export class RunnerHealth {
  private failure = new AbortController()
  private nextProbe = 0
  private probing?: Promise<void>
  private readonly interval: number

  constructor(interval = 30_000) { this.interval = interval }

  get signal(): AbortSignal { return this.failure.signal }

  mark(error: unknown): RunnerFailure | undefined {
    const fault = runnerFailure(error)
    if (fault && !this.signal.aborted) {
      this.nextProbe = Date.now() + this.interval
      this.failure.abort(fault)
    }
    return fault
  }

  assertReady(): void { this.signal.throwIfAborted() }

  async run<T>(signal: AbortSignal, probe: (signal: AbortSignal) => Promise<void>, work: () => Promise<T>): Promise<T> {
    try {
      for (;;) {
        signal.throwIfAborted()
        if (this.signal.aborted) {
          const delay = this.nextProbe - Date.now()
          if (delay > 0) await wait(delay, undefined, { signal })
          if (!this.signal.aborted) continue
          this.probing ??= Promise.resolve().then(() => probe(AbortSignal.timeout(10_000))).then(() => {
            this.failure = new AbortController()
          }, () => {
            this.nextProbe = Date.now() + this.interval
          }).finally(() => { this.probing = undefined })
          await abortable(this.probing, signal)
          continue
        }
        try { return await work() }
        catch (error) { if (!this.mark(error)) throw error }
      }
    } catch (error) {
      if (signal.aborted && this.signal.aborted) throw this.signal.reason
      throw error
    }
  }
}
