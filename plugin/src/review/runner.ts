/*
 * 调度冻结快照上的开局、分叉和反馈整理。
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, join, relative, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as wait } from 'node:timers/promises'
import { copyWorldSnapshot, removeReviewTree } from '../team/branch_review.ts'
import type { CheckProcess, RunCheckProcess } from '../team/checks.ts'
import type { ReviewRequest, ReviewResult, ReviewRunner } from '../team/types.ts'
import { feedback, freezeRecords, issues } from './feedback.ts'
import { runnerFailure } from './runner_health.ts'
import { inside, localFile, readJSON, readText, writeFile, writeJSON } from './files.ts'
import { processOutput, succeeded, abortable, REVIEW_CANCELLED, type ReviewHost, type ReviewOptions, type ReviewProgress, type ReviewSession } from './types.ts'
import { organizerPrompt, playerPrompt, type PlayerStart } from './prompts.ts'
import { KIT_HOST, SEED_DIR } from '../dsh/review_kit.ts'

type AssignedStart = PlayerStart & { retry?: number }
interface Player {
  name: string
  start: AssignedStart
  phase: 'pending' | 'working' | 'done' | 'failed' | 'stopped'
  session?: string
  reminder: number
  message?: string
  sent?: boolean
  touched: number
  error?: string
}
interface State {
  version: 2
  phase: ReviewProgress['phase']
  date: string
  seeds: AssignedStart[]
  retries: AssignedStart[]
  players: Player[]
  organizer?: { session?: string; message?: string }
  pendingAtEnd?: string[]
  playMs?: number
  stopWarnings?: string[]
  workspaceReady?: boolean
  startFailures?: Array<{ author?: string; text: string }>
  end?: '清单已空' | '可派清单已空，部分试玩失败' | '达到派发上限' | '达到时间上限'
  result?: ReviewResult
  detail?: string
}
type ReviewModels = Pick<ReviewOptions, 'reviewPlayer' | 'reviewOrganizer'>

export interface ReviewServices {
  host: ReviewHost
  check: RunCheckProcess
  run?: RunCheckProcess
  prepareWorkspace?(dir: string, signal: AbortSignal): Promise<void>
  privateLabels?: string[] | ((models: ReviewModels) => Promise<string[]>)
  pollMs?: number
}

const idleLimit = 15 * 60_000
const localDate = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-')
const errorText = (error: unknown): string => error instanceof Error ? error.message : String(error)
const activePlayer = ({ phase }: Player) => phase === 'pending' || phase === 'working'

export function createReviewRunner(options: ReviewOptions | (() => ReviewOptions), services: ReviewServices): ReviewRunner {
  const active = new Set<string>()
  return async request => {
    const dir = resolve(request.teamDir, 'review', `r${request.round}`)
    if (active.has(dir)) throw new Error('这一轮已经在运行')
    active.add(dir)
    try { return await new Round(dir, request, typeof options === 'function' ? options() : options, services).run() }
    finally { active.delete(dir) }
  }
}

class Round {
  readonly dir: string
  readonly request: ReviewRequest
  readonly options: ReviewOptions
  readonly services: ReviewServices
  readonly play: string
  readonly reports: string
  readonly file: string
  readonly control: string
  readonly state: State
  private readonly reviewModels: ReviewModels
  private readonly attached = new Set<string>()
  private privateLabels?: string[]
  private saved?: string
  private readonly contacts = new Map<string, () => void>()

  constructor(dir: string, request: ReviewRequest, options: ReviewOptions, services: ReviewServices) {
    this.dir = dir
    this.request = request
    this.services = services
    const work = realpathSync(request.workDir)
    const teamRoot = realpathSync(request.teamDir)
    if (inside(dir, work) || (inside(work, teamRoot) && teamRoot !== join(work, '.team')))
      throw new Error('审查目录须在世界的 .team 子目录或独立状态目录中')
    localFile(teamRoot, dir)
    this.play = localFile(dir, 'play')
    this.reports = localFile(dir, 'reports')
    this.file = localFile(dir, 'state.json')
    this.control = localFile(teamRoot, join('review-control', `r${request.round}`))
    const stateFile = localFile(this.control, 'state.json')
    const readFrom = existsSync(stateFile) ? stateFile : this.file
    const existing = readJSON<State & { reviewModels?: ReviewModels }>(readFrom)
    if ((!existing && existsSync(readFrom)) || (existing && existing.version !== 2)) throw new Error('整体试玩状态格式无效')
    this.reviewModels = existing?.reviewModels ?? { reviewPlayer: options.reviewPlayer, reviewOrganizer: options.reviewOrganizer }
    this.options = { ...options, ...this.reviewModels }
    if (existing) {
      delete existing.reviewModels
      if (!existing.result && [...existing.seeds, ...existing.players.map(row => row.start)].some(row => row.kind !== 'reader')) {
        existing.phase = 'snapshot'; existing.seeds = []; existing.retries = []; existing.players = []; delete existing.end
      }
    }
    this.state = existing ?? {
      version: 2, phase: 'snapshot', date: localDate(new Date()), seeds: [], retries: [], players: [],
    }
  }

  private get signal(): AbortSignal { return this.request.signal }
  private get host(): ReviewHost { return this.services.host }
  private get command(): RunCheckProcess { return this.services.run ?? this.services.check }

  private get evidence(): string { return localFile(this.control, 'evidence') }
  private get recordsDir(): string { return existsSync(this.evidence) ? this.evidence : this.dir }
  private freezeRecords(): void {
    freezeRecords(this.dir, this.state.players.map(row => row.name), this.evidence)
  }

  private save(): void {
    const content = JSON.stringify(this.state, null, 2) + '\n'
    if (content !== this.saved) {
      writeJSON(localFile(this.control, 'state.json'), { ...this.state, reviewModels: this.reviewModels })
      try { writeFile(localFile(this.dir, 'state.json'), content) } catch { /* The authoritative state is in review-control. */ }
      this.saved = content
    }
    this.request.progress?.({
      round: this.request.round, phase: this.state.phase,
      playersRunning: this.state.players.filter(row => row.phase === 'working' && row.session && (row.sent ?? !row.message)).length,
      playersFinished: this.state.players.filter(row => !activePlayer(row)).length,
      branchesPending: this.state.seeds.length + this.state.retries.length,
      issues: this.records().length, detail: this.state.detail,
    })
  }

  private advance(phase: ReviewProgress['phase']): void {
    const previous = this.state.phase
    const saved = this.saved
    this.state.phase = phase
    try { this.save() }
    catch (error) {
      if (this.saved === saved) this.state.phase = previous
      throw error
    }
  }

  async run(): Promise<ReviewResult> {
    try {
      if (runnerFailure(this.state.detail)) delete this.state.detail
      if (this.state.result) {
        if (this.state.phase !== 'finished') this.advance('finished')
        if (this.state.stopWarnings?.length) await this.stopSessions()
        await this.cleanup()
        return this.state.result
      }
      for (const name of ['reports', 'players']) mkdirSync(localFile(this.dir, name), { recursive: true })
      mkdirSync(join(this.request.workDir, 'records', 'reviews'), { recursive: true })
      this.signal.throwIfAborted()
      this.save()
      if (!this.state.workspaceReady && this.services.prepareWorkspace) {
        await this.services.prepareWorkspace(this.dir, this.signal)
        this.state.workspaceReady = true
        this.save()
      }
      const labels = this.services.privateLabels
      this.privateLabels = typeof labels === 'function' ? await abortable(labels(this.reviewModels), this.signal) : labels
      if (this.state.phase === 'snapshot') await this.prepare()
      if (this.state.phase === 'playing') await this.playtest()
      await this.organize()
      const result = this.publish()
      await this.cleanup()
      return result
    } catch (error) {
      await this.stopSessions()
      if (this.signal.reason === REVIEW_CANCELLED) {
        this.freezeRecords()
        this.state.pendingAtEnd = this.unplayed()
        const result = this.publish('整体试玩已中止，以下是已保存的观察。', false)
        await this.cleanup()
        return result
      }
      this.state.detail = errorText(error)
      try { this.save() } catch { /* Preserve the original error. */ }
      throw error
    }
  }

  private async prepare(): Promise<void> {
    this.resetCopy(this.dir, this.play)
    await copyWorldSnapshot(this.dir, this.request.workDir, this.request.teamDir, this.signal, 'play')
    writeJSON(localFile(this.dir, 'branches.json'), this.request.branches)
    writeJSON(localFile(this.dir, 'characters.json'), this.request.characters ?? [])
    const groups = this.options.reviewMaxPlayers > 0
      ? Math.min(this.options.reviewParallel, Math.max(1, this.options.reviewMaxPlayers - 1)) : this.options.reviewParallel
    const story = localFile(this.play, 'records/story.json')
    const branchesFile = localFile(this.dir, 'branches.json')
    const input = { groups, branchesFile, ...(existsSync(story) && { story }) }
    const result = existsSync(localFile(this.play, 'api.mjs'))
      ? await this.command(['--permission', `--allow-fs-read=${SEED_DIR}`, `--allow-fs-read=${this.play}`, `--allow-fs-read=${branchesFile}`,
        KIT_HOST, 'plan', this.play, JSON.stringify(input)], this.reports, 120_000, this.signal, false) : undefined
    this.signal.throwIfAborted()
    if (result && !succeeded(result)) throw new Error('无法准备审读范围 · ' + processOutput(result))
    const plan = result ? JSON.parse(result.stdout) as { readers: PlayerStart[]; failures?: State['startFailures'] }
      : { readers: [{ id: 'reader-0', blocks: [], pending: [] }], failures: [] }
    this.state.seeds = plan.readers.map((row, index) => ({ ...row, kind: 'reader', global: index === 0 }))
    this.state.startFailures = plan.failures
    writeJSON(localFile(this.reports, 'ranges.json'), this.state.seeds)
    this.advance('playing')
  }

  private resetCopy(parent: string, path: string): void {
    if (!existsSync(path)) return
    localFile(parent, path)
    if (dirname(realpathSync(path)) !== realpathSync(parent)) throw new Error('副本目录不可安全重建')
    if (this.options.cleanupReviewWorkspaces === false) renameSync(path, `${path}.interrupted-${randomUUID()}`)
    else rmSync(path, { recursive: true })
  }

  private async cleanup(): Promise<void> {
    if (this.options.cleanupReviewWorkspaces === false || this.state.stopWarnings?.length) return
    try {
      await removeReviewTree(this.dir, 'play')
      await removeReviewTree(this.dir, 'scratch')
      for (const row of this.state.players) if (/^p\d+$/.test(row.name)) {
        await removeReviewTree(localFile(this.dir, `players/${row.name}`), 'scratch')
      }
    } catch (error) {
      try { writeFile(localFile(this.reports, 'cleanup-error.txt'), errorText(error)) } catch { /* The published result remains valid. */ }
    }
  }

  private spec(name: string): ReviewSession {
    const start = this.state.players.find(row => row.name === name)?.start
    if (name === 'organizer') return {
      role: 'organizer', name, roundDir: this.dir, dir: this.dir, model: this.options.reviewOrganizer,
      alternateModel: this.options.reviewPlayer, roundSignal: this.signal, evidenceDir: this.evidence,
    }
    const group = /^reader-(\d+)$/.exec(start?.id ?? '')?.[1]
    const noteName = start?.global ? '全局' : `组${group ?? name}`
    return {
      role: 'player', name, roundDir: this.dir, dir: localFile(this.dir, `players/${name}`),
      model: this.options.reviewPlayer, alternateModel: this.options.reviewOrganizer, roundSignal: this.signal,
      pending: start?.pending ?? [],
      notes: { file: join(this.request.workDir, 'records', 'reviews', `r${this.request.round}-${noteName}.md`) },
      tell: (to, text) => this.request.tell?.(`r-${this.request.round}-${name}`, to, text) ?? '队伍交流不可用。',
    }
  }

  private async attach(row: Pick<Player, 'session' | 'message'>, name: string, signal: AbortSignal, onSent?: () => void): Promise<string> {
    const spec = this.spec(name)
    let timedOut = false
    signal.throwIfAborted()
    if (!row.session) {
      const creating = this.host.create(spec, signal).then(id => {
        if (signal.aborted || timedOut) void this.stopOne(id)
        return id
      })
      try { row.session = await abortable(creating, signal) }
      catch (error) { timedOut = signal.aborted; throw error }
      this.attached.add(row.session)
      this.save()
    } else if (!this.attached.has(row.session)) {
      if (!await abortable(this.host.restore(row.session, spec, signal), signal)) throw new Error('找不到会话')
      this.attached.add(row.session)
    }
    if (name !== 'organizer' && !this.contacts.has(row.session) && this.request.contact) {
      const session = row.session
      this.contacts.set(session, this.request.contact(`r-${this.request.round}-${name}`, (text, signal) => this.host.send(session, text, signal)))
    }
    if (row.message !== undefined) {
      this.save()
      await abortable(this.host.send(row.session, row.message, signal), signal)
      signal.throwIfAborted()
      delete row.message
      onSent?.()
      this.save()
    }
    return row.session
  }

  private records(players = this.state.players) {
    const rows = issues(this.recordsDir, players.map(row => row.name))
    return [...new Map(rows.map(row => [row.entry.id, row])).values()]
  }

  private async playtest(): Promise<void> {
    if (!this.state.end) {
      const hours = this.options.reviewMaxHours
      const expired = await this.withClock(hours > 0 ? hours * 3_600_000 : null, signal => this.playLoop(signal))
      if (expired) this.state.end = '达到时间上限'
    }
    this.save()
    await this.stopPlayers()
    this.freezeRecords()
    this.state.pendingAtEnd = this.unplayed()
    this.advance('organizing')
  }

  private async withClock(limit: number | null, work: (signal: AbortSignal) => Promise<void>): Promise<boolean> {
    let last = performance.now()
    const left = limit === null ? null : limit - (this.state.playMs ?? 0)
    if (left !== null && left <= 0) return true
    const timer = left === null ? undefined : AbortSignal.timeout(Math.min(2_147_483_647, Math.max(1, Math.ceil(left))))
    const clockError = new AbortController()
    const signal = AbortSignal.any([this.signal, clockError.signal, ...(timer ? [timer] : [])])
    const account = () => {
      const now = performance.now()
      this.state.playMs = (this.state.playMs ?? 0) + now - last
      last = now
      this.save()
    }
    const heartbeat = setInterval(() => {
      try { account() }
      catch (error) { clearInterval(heartbeat); clockError.abort(error) }
    }, 1000)
    try {
      await work(signal)
      clockError.signal.throwIfAborted()
      return timer?.aborted ?? false
    } catch (error) {
      this.signal.throwIfAborted()
      clockError.signal.throwIfAborted()
      if (timer?.aborted) return true
      throw error
    } finally {
      clearInterval(heartbeat)
      if (!clockError.signal.aborted) account()
    }
  }

  private async playLoop(signal: AbortSignal): Promise<void> {
    while (!this.state.end) {
      signal.throwIfAborted()
      for (const row of this.state.players.filter(activePlayer)) await this.tickPlayer(row, signal)
      while (this.state.players.filter(activePlayer).length < this.options.reviewParallel) {
        const start = this.state.seeds.shift() ?? this.state.retries.shift()
        if (!start) break
        const row: Player = {
          name: `p${String(this.state.players.length + 1).padStart(2, '0')}`, start, phase: 'pending', reminder: 0, touched: Date.now(),
        }
        this.state.players.push(row)
        this.save()
        await this.tickPlayer(row, signal)
      }
      if (!this.state.players.some(activePlayer) && !this.state.seeds.length && !this.state.retries.length)
        this.state.end = this.state.players.some(row => row.phase === 'failed' && row.start.retry)
          ? '可派清单已空，部分试玩失败' : '清单已空'
      this.save()
      if (!this.state.end) await wait(this.services.pollMs ?? 250, undefined, { signal })
    }
  }

  private unplayed(): string[] {
    const completed = new Set(this.state.players.filter(row => row.phase === 'done').map(row => row.start.id))
    return [...new Set([...this.state.seeds, ...this.state.retries, ...this.state.players.map(row => row.start)]
      .filter(row => !completed.has(row.id)).map(row => `${row.id} · 未交审读结论`))]
  }

  private async tickPlayer(row: Player, signal: AbortSignal): Promise<void> {
    const dir = this.spec(row.name).dir
    try {
      if (row.phase === 'pending' && !row.message) {
        mkdirSync(dir, { recursive: true })
        row.message = playerPrompt(row.start)
      }
      const session = await this.attach(row, row.name, signal, () => { row.sent = true; row.phase = 'working' })
      row.phase = 'working'
      this.save()
      const turn = this.host.turn(session)
      if (turn.status === 'failed') throw new Error(turn.error)
      row.touched = Math.max(row.touched, turn.activity ?? 0, lstatSync(localFile(dir, 'summary.md'), { throwIfNoEntry: false })?.mtimeMs ?? 0)
      if (turn.status === 'working') {
        if (Date.now() - row.touched >= idleLimit) throw new Error('会话长时间没有动静')
        return
      }
      if (readText(localFile(dir, 'summary.md')).trim()) {
        await this.stopOne(session)
        row.phase = 'done'
      } else {
        if (row.reminder++ === 3) throw new Error('多次叫起后仍未提交结论')
        row.message = '请用 player_finish 提交审读结论。'
        row.touched = Date.now()
        await this.attach(row, row.name, signal)
      }
      this.save()
    } catch (error) {
      if (signal.aborted) throw error
      if (row.session) await this.stopOne(row.session)
      const fault = runnerFailure(error)
      if (fault) {
        delete row.session
        row.sent = false
        row.phase = 'pending'
        row.message = playerPrompt(row.start)
        this.save()
        throw fault
      }
      row.phase = 'failed'
      row.error = errorText(error)
      if (!row.start.retry) this.state.retries.push({ ...row.start, retry: 1 })
      this.save()
    }
  }

  private async stopOne(id: string): Promise<void> {
    this.contacts.get(id)?.()
    this.contacts.delete(id)
    try {
      await abortable(Promise.resolve().then(() => this.host.stop(id)), AbortSignal.timeout(Math.ceil(this.options.reviewStopSeconds * 1000)))
      this.attached.delete(id)
    } catch {
      const warnings = this.state.stopWarnings ??= []
      if (!warnings.includes(id)) warnings.push(id)
      writeJSON(localFile(this.reports, 'stop-warnings.json'), warnings)
      this.save()
      return
    }
    if (this.state.stopWarnings?.includes(id)) {
      this.state.stopWarnings = this.state.stopWarnings.filter(warning => warning !== id)
      writeJSON(localFile(this.reports, 'stop-warnings.json'), this.state.stopWarnings)
      this.save()
    }
  }

  private async stopPlayers(): Promise<void> {
    await Promise.all(this.state.players.filter(activePlayer).map(async row => {
      if (row.session) await this.stopOne(row.session)
      row.phase = 'stopped'
      this.save()
    }))
  }

  private async stopSessions(): Promise<void> {
    const ids = new Set([this.state.organizer?.session, ...this.state.players.filter(activePlayer).map(row => row.session), ...this.state.stopWarnings ?? []])
    const stops = await Promise.allSettled([...ids].flatMap(id => id ? [this.stopOne(id)] : []))
    const failed = stops.find(stop => stop.status === 'rejected')
    if (failed) throw failed.reason
  }

  private async organize(): Promise<void> {
    const row = this.state.organizer ??= { message: organizerPrompt() }
    const report = localFile(this.dir, 'organizer.json')
    if (!existsSync(report)) {
      try {
        const signal = this.signal
        const session = await this.attach(row, 'organizer', signal)
        let reminded = false
        let last = Date.now()
        for (;;) {
          signal.throwIfAborted()
          const turn = this.host.turn(session)
          if (turn.status === 'failed') throw new Error(turn.error)
          last = Math.max(last, turn.activity ?? 0)
          if (turn.status === 'idle') {
            if (existsSync(report)) break
            if (reminded) throw new Error('整理会话未提交反馈')
            reminded = true
            await this.host.send(session, organizerPrompt(), signal)
          } else if (Date.now() - last >= idleLimit) throw new Error('整理会话长时间没有动静')
          await wait(this.services.pollMs ?? 250, undefined, { signal })
        }
      } catch (error) {
        this.signal.throwIfAborted()
        const fault = runnerFailure(error)
        if (fault) {
          if (row.session) await this.stopOne(row.session)
          delete row.session
          row.message = organizerPrompt()
          this.save()
          throw fault
        }
        this.state.detail = errorText(error)
      }
    }
    if (row.session) await this.stopOne(row.session)
  }

  private publish(detail = this.state.detail, organized = true): ReviewResult {
    for (const row of this.state.players.filter(row => row.phase === 'done')) {
      const notes = this.spec(row.name).notes
      const summary = readText(localFile(this.recordsDir, `players/${row.name}/summary.md`))
      if (!notes || !summary.trim()) continue
      const file = localFile(this.request.workDir, relative(this.request.workDir, notes.file))
      try { writeFile(file, summary, { exclusive: true }) }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
    }
    const roster = readJSON<Pick<ReviewRequest, 'characters'>['characters']>(localFile(this.dir, 'characters.json')) ?? []
    const branches = readJSON<ReviewRequest['branches']>(localFile(this.dir, 'branches.json')) ?? []
    const missing = this.unplayed()
    const incomplete = missing.length > 0 || !this.state.players.length
    const result = feedback({
      organized: organized ? readJSON(localFile(this.dir, 'organizer.json')) : undefined,
      issues: this.records().map(row => row.entry),
      startIssues: this.state.startFailures,
      good: issues(this.recordsDir, this.state.players.map(row => row.name), 'good.jsonl').map(row => row.entry),
      characters: roster, branches, pending: this.state.pendingAtEnd ?? [],
      detail: [detail, incomplete ? `本轮未完成。缺少审读结论：${missing.join('、') || '未能派发审读者'}。` : undefined].filter(Boolean).join('\n') || undefined,
      warnings: [...(this.state.stopWarnings ?? []).map(id => '未确认停止的会话 ' + id)],
      privateLabels: [...this.privateLabels ?? [], ...Object.values(this.reviewModels).flatMap(model => [model.provider, model.model])],
    })
    const stem = 'records/review-' + this.state.date + '-r' + this.request.round
    for (let index = 1; ; index++) {
      const feedbackPath = stem + (index > 1 ? '-' + index : '') + '.md'
      const file = localFile(this.request.workDir, feedbackPath)
      try {
        writeFile(file, result.text, { exclusive: true })
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
        if (readText(file) !== result.text) continue
      }
      const pending = Object.assign({}, ...this.state.players.filter(row => row.phase === 'done')
        .map(row => readJSON(localFile(this.recordsDir, `players/${row.name}/pending-review.json`)) ?? {}))
      this.state.result = { feedbackPath, deliveries: result.deliveries, ...(incomplete && { incomplete: true }),
        ...(Object.keys(pending).length && { pending }) }
      this.advance('finished')
      return this.state.result
    }
  }
}
