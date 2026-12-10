/*
 * 调度成员发起的试玩，保存报告并清理试玩快照。
 */
import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { copyWorldSnapshot, removeReviewTree, validBranchStart } from './branch_review.ts'
import { playtestPrompt } from './playtest_prompt.ts'
import { BRANCH_TEXT, TOOL_TEXT } from './prompts.ts'
import type { TeamHost, TeamOptions } from './types.ts'
import { playerDeadline } from '../review/player_start.ts'
import { runnerFailure } from '../review/runner_health.ts'

const HOUR = 60 * 60_000
const HISTORY = 20
const DIRECTORY = /^pt-([1-9]\d*)$/
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'
const emptyIfMissing = (error: unknown) => { if (missing(error)) return ''; throw error }

interface Attempt {
  sequence: number
  dir: string
  controller: AbortController
  reported?: boolean
  taskId?: string
  finish?(result: string): void
}

interface PlayerJob {
  signal: AbortSignal
  run(): Promise<string>
  resolve(text: string): void
  reject(reason: unknown): void
}

/** Member playtests are independent of the review rounds and the team's saved state. */
export class TeamPlaytests {
  private readonly attempts = new Map<string, Attempt>()
  private readonly requestedAt = new Map<string, number[]>()
  private readonly queue: PlayerJob[] = []
  private playing = 0
  players = 0

  constructor(
    options: TeamOptions, host: TeamHost, deliver: (id: string, text: string) => void, log: (text: string) => void,
  ) {
    this.options = options
    this.host = host
    this.deliver = deliver
    this.log = log
  }

  private readonly options: TeamOptions
  private readonly host: TeamHost
  private readonly deliver: (id: string, text: string) => void
  private readonly log: (text: string) => void

  get inProgress(): number { return this.attempts.size }

  awaitingReport(id: string): boolean {
    const attempt = this.attempts.get(id)
    return !!attempt && !attempt.reported
  }

  dispatch(id: string, focus?: string, players?: number, startId?: string, finish?: (result: string) => void,
    register?: (sequence: number) => string): string {
    if (startId !== undefined && !validBranchStart(startId.trim())) return '请填写有效的起点编号。'
    if (this.attempts.has(id)) return TOOL_TEXT.playtestPending
    const now = Date.now()
    const recent = (this.requestedAt.get(id) ?? []).filter(at => now - at < HOUR)
    if (recent.length >= this.options.playtestPerHour) return TOOL_TEXT.playtestExhausted
    const count = Math.max(1, Math.min(this.options.maxPlaytestPlayers, Math.floor(players ?? 1) || 1))
    let attempt: Attempt
    try { attempt = this.reserve() }
    catch (error) {
      this.log(`playtest allocation failed: ${String(error)}`)
      return BRANCH_TEXT.unavailable
    }
    this.attempts.set(id, attempt)
    attempt.finish = finish
    try { attempt.taskId = register?.(attempt.sequence) }
    catch (error) {
      this.attempts.delete(id)
      this.log(`playtest registration failed: ${String(error)}`)
      return '试玩任务未能落盘。'
    }
    recent.push(now)
    this.requestedAt.set(id, recent)
    setImmediate(() => { void this.run(id, attempt, count, focus, startId?.trim()) })
    return TOOL_TEXT.playtestStarted(count, attempt.sequence)
  }

  cancel(): void {
    for (const { controller } of this.attempts.values()) controller.abort()
    this.drain()
  }

  async recover(): Promise<void> {
    try {
      const root = join(realpathSync(this.options.dir), 'playtests')
      if (!lstatSync(root, { throwIfNoEntry: false })) return
      if (realpathSync(root) !== root) throw new Error('playtest root is redirected')
      const dirs = this.directories(root)
      // Keep the high-water mark even when upgrading from a history with no sequence file.
      const last = this.lastSequence(root)
      if (dirs[0] && dirs[0].sequence > last) this.saveSequence(root, dirs[0].sequence)
      for (const { name } of dirs) {
        const dir = join(root, name)
        if ([...this.attempts.values()].some(attempt => attempt.dir === dir)) continue
        try {
          if (this.completed(dir) || this.options.cleanupReviewWorkspaces === false) {
            await this.cleanupPayload(dir)
          } else await this.remove(dir)
        } catch (error) { this.log(`playtest recovery failed for ${name}: ${String(error)}`) }
      }
      await this.prune(root)
    } catch (error) { this.log(`playtest recovery failed: ${String(error)}`) }
  }

  private directories(root: string): Array<{ name: string; sequence: number }> {
    return readdirSync(root, { withFileTypes: true }).flatMap(entry => {
      const sequence = Number(DIRECTORY.exec(entry.name)?.[1])
      return entry.isDirectory() && Number.isSafeInteger(sequence) ? [{ name: entry.name, sequence }] : []
    }).sort((a, b) => b.sequence - a.sequence)
  }

  private lastSequence(root: string): number {
    let last = 0
    try { last = Number(readFileSync(join(root, 'sequence'), 'utf8')) } catch (error) { if (!missing(error)) throw error }
    if (!Number.isSafeInteger(last) || last < 0) throw new Error('invalid playtest sequence')
    return last
  }

  private saveSequence(root: string, sequence: number): void {
    const temp = join(root, `sequence-${randomUUID()}.tmp`)
    try {
      writeFileSync(temp, String(sequence), { flag: 'wx', flush: true })
      renameSync(temp, join(root, 'sequence'))
    } finally { rmSync(temp, { force: true }) }
  }

  private reserve(): Attempt {
    const root = join(realpathSync(this.options.dir), 'playtests')
    mkdirSync(root, { recursive: true })
    if (realpathSync(root) !== root) throw new Error('playtest root is redirected')
    const sequence = Math.max(this.lastSequence(root), this.directories(root)[0]?.sequence ?? 0) + 1
    if (!Number.isSafeInteger(sequence)) throw new Error('playtest sequence exhausted')
    this.saveSequence(root, sequence)
    const dir = join(root, `pt-${sequence}`)
    mkdirSync(dir)
    return { sequence, dir, controller: new AbortController() }
  }

  private async remove(dir: string): Promise<void> {
    const root = join(await realpath(this.options.dir), 'playtests')
    const path = await realpath(dir).catch(emptyIfMissing)
    if (!path) return
    if (path !== dir || dirname(path) !== root) throw new Error('playtest directory is redirected')
    await rm(path, { recursive: true, force: true, maxRetries: 3 })
  }

  private completed(dir: string): boolean {
    return lstatSync(join(dir, 'done.json'), { throwIfNoEntry: false })?.isFile() ?? false
  }

  private async cleanupPayload(dir: string): Promise<void> {
    if (this.options.cleanupReviewWorkspaces === false) return
    await removeReviewTree(dir, 'world')
    const players = join(dir, 'players')
    if (!lstatSync(players, { throwIfNoEntry: false })?.isDirectory() || realpathSync(players) !== players) return
    for (const row of readdirSync(players, { withFileTypes: true })) {
      if (!row.isDirectory() || !/^[1-9]\d*$/.test(row.name)) continue
      const player = join(players, row.name)
      await removeReviewTree(player, 'scratch')
      await removeReviewTree(player, 'player')
      if (await realpath(player) === player) await rm(join(player, 'transcript.txt'), { force: true })
    }
  }

  private async prune(root: string): Promise<void> {
    try {
      const completed = this.directories(root).map(({ name }) => join(root, name)).filter(dir => this.completed(dir))
      for (const dir of completed.slice(HISTORY)) await this.remove(dir)
    } catch (error) { this.log(`playtest history cleanup failed: ${String(error)}`) }
  }

  private async run(id: string, attempt: Attempt, count: number, focus?: string, startId?: string): Promise<void> {
    const { dir, sequence, controller: { signal } } = attempt
    const root = dirname(dir)
    let keep = false
    let report = '试玩已中断。'
    try {
      signal.throwIfAborted()
      await this.prune(root)
      signal.throwIfAborted()
      const capturedAt = await copyWorldSnapshot(dir, this.options.workDir, this.options.dir, signal)
      signal.throwIfAborted()
      const prompt = playtestPrompt(focus, startId)
      const players = await Promise.allSettled(Array.from({ length: count }, (_, index) => new Promise<string>((resolve, reject) => {
        this.queue.push({ signal, run: () => this.play(dir, index + 1, prompt, signal, startId), resolve, reject })
        this.drain()
      })))
      signal.throwIfAborted()
      const reports = players.map((result, index) => {
        if (result.status === 'fulfilled') return `玩家 ${index + 1}\n${result.value}`
        this.log(`playtest ${sequence}, player ${index + 1}: ${String(result.reason)}`)
        return `玩家 ${index + 1}\n没交报告，记录未能保存。`
      })
      report = `第 ${sequence} 次试玩，${count} 位玩家，副本取自 ${capturedAt}。记录在 ${dir}。\n\n${reports.join('\n\n')}`
      const marker = join(dir, 'done.tmp')
      await writeFile(marker, JSON.stringify({ capturedAt, completedAt: new Date().toISOString(), players: count,
        ...(attempt.taskId && { taskId: attempt.taskId, report }) }), { flag: 'wx', flush: true })
      signal.throwIfAborted()
      renameSync(marker, join(dir, 'done.json'))
      keep = true
      attempt.reported = true
      attempt.finish?.(report)
      delete attempt.finish
      this.deliver(id, report)
    } catch (error) {
      if (!signal.aborted) {
        this.log(`playtest ${sequence} failed: ${String(error)}`)
        if (!keep) {
          attempt.reported = true
          report = `第 ${sequence} 次试玩没能取到游戏副本。`
          this.deliver(id, report)
        }
      }
    } finally {
      try {
        if (keep) await this.cleanupPayload(dir)
        else if (this.options.cleanupReviewWorkspaces !== false) await this.remove(dir)
      } catch (error) { this.log(`playtest ${sequence} cleanup failed: ${String(error)}`) }
      if (keep) await this.prune(root)
      this.attempts.delete(id)
      attempt.finish?.(report)
    }
  }

  private drain(): void {
    for (let job = this.queue[0]; job; job = this.queue[0]) {
      if (job.signal.aborted) {
        this.queue.shift()
        job.reject(job.signal.reason)
      } else if (this.playing < this.options.playtestParallel) {
        this.queue.shift()
        this.playing++
        void job.run().then(job.resolve, job.reject).finally(() => { this.playing--; this.drain() })
      } else return
    }
  }

  private async play(attemptDir: string, index: number, prompt: string, parent: AbortSignal, startId?: string): Promise<string> {
    const dir = join(attemptDir, 'players', String(index))
    const report = join(dir, 'report.md')
    const transcript = join(dir, 'transcript.txt')
    await mkdir(join(dir, 'player'), { recursive: true })
    parent.throwIfAborted()
    const deadline = playerDeadline(parent, this.options.playtestMinutes * 60_000)
    const { signal } = deadline
    this.players++
    let infrastructure: string | undefined
    try {
      await this.host.playtest!({ dir, prompt, signal, worldDir: join(attemptDir, 'world'), startId })
    } catch (error) {
      infrastructure = runnerFailure(error)?.message
      if (!signal.aborted) this.log(`playtest player ${dir} failed: ${String(error)}`)
    } finally { deadline.close() }
    parent.throwIfAborted()
    const submitted = await readFile(report, 'utf8').catch(emptyIfMissing)
    const history = await readFile(transcript, 'utf8').catch(emptyIfMissing)
    if (!history) await writeFile(transcript, '', { flag: 'a' })
    if (submitted.trim()) return submitted
    const marker = '会话记录\n'
    const offset = history.indexOf(marker)
    const record = (offset === -1 ? history : history.slice(offset + marker.length)).trim()
    const excerpt = record.length > 3000 ? `…\n${record.slice(-3000)}` : record
    const text = `${infrastructure ? infrastructure + '\n' : ''}没交报告，只有记录。${excerpt ? `\n\n${excerpt}` : ''}`
    await writeFile(report, text)
    return text
  }
}
