/*
 * 三类试玩共用的公开开局参数、时限和起点失败解释。
 */
import type { CheckProcess } from '../team/checks.ts'
import { processOutput, succeeded } from './types.ts'

export type PlayerOpening =
  | { seed: number; mode: 'experience' | 'inspect' }
  | { startId: string; mode: 'experience' | 'inspect' }
  | { from: string; mode: 'inspect' }

const openingTimeout = 120_000

export function playerDeadline(parent: AbortSignal, milliseconds: number) {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), milliseconds)
  return {
    signal: AbortSignal.any([parent, timeout.signal]),
    close() { clearTimeout(timer) },
  }
}

function openingArgs(world: string, opening: PlayerOpening): string[] {
  const route = 'startId' in opening ? ['--start', opening.startId]
    : 'from' in opening ? ['--from', opening.from] : ['--seed', String(opening.seed)]
  return ['start', '--world', world, '--mode', opening.mode, ...route, '--prepare']
}

export async function prepareOpening(
  world: string, opening: PlayerOpening, signal: AbortSignal,
  run: (args: string[], timeout: number, signal: AbortSignal) => Promise<CheckProcess>,
): Promise<string | undefined> {
  signal.throwIfAborted()
  const result = await run(openingArgs(world, opening), openingTimeout, signal)
  signal.throwIfAborted()
  if (succeeded(result)) return
  const output = processOutput(result)
  if ('startId' in opening) {
    if (result.timedOut) return `起点 ${opening.startId} 重放超过预检时限。`
    if (result.code === 4) return output || `起点 ${opening.startId} 无法重放。`
  }
  throw new Error(`试玩开局失败：${output || (result.timedOut ? '超时' : '审查台没有返回有效结果')}`)
}

export function sawPlayerScene(record: unknown): boolean {
  return !!record && typeof record === 'object' && 'recent' in record && Array.isArray(record.recent)
    && record.recent.some(scene => typeof scene === 'string' && scene.trim() !== '')
}
