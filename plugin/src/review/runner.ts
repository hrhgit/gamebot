/*
 * 调度冻结快照上的开局、分叉和反馈整理。
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as wait } from 'node:timers/promises'
import { copyWorldSnapshot } from '../team/branch_review.ts'
import type { CheckProcess, RunCheckProcess } from '../team/checks.ts'
import type { ReviewRequest, ReviewResult, ReviewRunner } from '../team/types.ts'
import { feedback, freezeRecords, issues } from './feedback.ts'
import { BENCH_DIR, inside, localFile, readJSON, readText, removeDeadLock, writeFile, writeJSON } from './files.ts'
import { processOutput, succeeded, abortable, REVIEW_CANCELLED, type ReviewHost, type ReviewOptions, type ReviewProgress, type ReviewSession } from './types.ts'
import { EXPERIENCE_DIRECTIONS, continuePlayer, organizerPrompt, playerPrompt, type PlayerStart } from './prompts.ts'
import { listStarts, readStartAuthor } from '../../seed/checks/lib/starts.mjs'
import { prepareOpening, sawPlayerScene, type PlayerOpening } from './player_start.ts'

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
  released?: boolean
  brokenStart?: boolean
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
  frontier: string[]
  playMs?: number
  frontierWarnings?: string[]
  stopWarnings?: string[]
  workspaceReady?: boolean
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

  constructor(dir: string, request: ReviewRequest, options: ReviewOptions, services: ReviewServices) {
    this.dir = dir
    this.request = request
    this.services = services
    const work = realpathSync(request.workDir)
    const teamRoot = realpathSync(request.teamDir)
    if (inside(work, teamRoot) || inside(dir, work)) throw new Error('工作目录和审查轮目录不能重叠')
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
    if (existing) delete existing.reviewModels
    this.state = existing ?? {
      version: 2, phase: 'snapshot', date: localDate(new Date()), seeds: [], retries: [], players: [],
      frontier: [],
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
      try { writeFile(localFile(this.dir, 'state.json'), content) } catch { /* The authoritative state is outside this workspace. */ }
      this.saved = content
    }
    this.request.progress?.({
      round: this.request.round, phase: this.state.phase,
      playersRunning: this.state.players.filter(row => row.phase === 'working' && row.session && (row.sent ?? !row.message)).length,
      playersFinished: this.state.players.filter(row => !activePlayer(row)).length,
      branchesPending: this.state.frontier.length,
      issues: this.records().length + this.state.players.filter(row => row.brokenStart).length, detail: this.state.detail,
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
      if (this.state.result) {
        if (this.state.phase !== 'finished') this.advance('finished')
        return this.state.result
      }
      for (const name of ['reports', 'players']) mkdirSync(localFile(this.dir, name), { recursive: true })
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
      return this.publish()
    } catch (error) {
      await this.stopSessions()
      if (this.signal.reason === REVIEW_CANCELLED) {
        this.freezeRecords()
        this.state.pendingAtEnd = this.unplayed()
        return this.publish('整体试玩已中止，以下是已保存的观察。', false)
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
    this.state.seeds = EXPERIENCE_DIRECTIONS.map((_, index) => ({ kind: 'experience', index }))
    try {
      for (const id of listStarts(this.play)) {
        let author: string | undefined
        try { author = readStartAuthor(this.play, id) } catch { /* The bench reports invalid entries. */ }
        this.state.seeds.push({ kind: 'registered', id, author })
      }
    } catch (error) {
      (this.state.frontierWarnings ??= []).push(errorText(error))
    }
    this.advance('playing')
  }

  private async bench(script: string, args: string[], file: string, signal = this.signal): Promise<CheckProcess> {
    const result = await this.command([join(BENCH_DIR, script + '.mjs'), ...args], this.reports, 300_000, signal, false)
    signal.throwIfAborted()
    writeFile(localFile(this.reports, file), processOutput(result) + '\n')
    return result
  }

  private resetCopy(parent: string, path: string): void {
    if (!existsSync(path)) return
    localFile(parent, path)
    if (dirname(realpathSync(path)) !== realpathSync(parent)) throw new Error('副本目录不可安全重建')
    rmSync(path, { recursive: true })
  }

  private spec(name: string): ReviewSession {
    const start = this.state.players.find(row => row.name === name)?.start
    if (name === 'organizer') return {
      role: 'organizer', name, roundDir: this.dir, dir: this.dir, model: this.options.reviewOrganizer,
      alternateModel: this.options.reviewPlayer, roundSignal: this.signal, evidenceDir: this.evidence,
    }
    return {
      role: 'player', name, roundDir: this.dir, dir: localFile(this.dir, `players/${name}`),
      model: this.options.reviewPlayer, alternateModel: this.options.reviewOrganizer, roundSignal: this.signal,
      playMode: start?.kind === 'experience' ? 'experience' : 'inspect', assigned: start?.kind !== 'experience',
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
    for (const row of this.state.players.filter(row => row.phase === 'stopped' && !this.state.stopWarnings?.includes(row.session ?? ''))) {
      await this.releaseBranch(row, this.signal)
    }
    await this.updateFrontier(this.signal)
    this.state.pendingAtEnd = this.unplayed()
    this.writeChoiceOutcomes()
    const coverage = await this.bench('coverage', ['--round', this.dir], 'coverage.txt')
    if (!succeeded(coverage)) this.state.detail = '未能汇总覆盖，保留试玩记录。'
    if (this.records().length) {
      const verify = await this.bench('verify', ['--round', this.evidence, '--world', this.play, '--out', this.reports], 'verify.txt')
      if (!succeeded(verify)) this.state.detail = '未能自动复作，整理时以已保存的现场证据为准。'
    }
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
    // On resume, inspect completed sessions before dispatching more work.
    await this.updateFrontier(signal)
    let refreshedAt = performance.now()
    while (!this.state.end) {
      signal.throwIfAborted()
      const active = this.state.players.filter(activePlayer)
      for (const row of active) await this.tickPlayer(row, signal)
      // The dispatch cap stops new sessions; the ones already running finish their trips.
      const capped = () => this.options.reviewMaxPlayers > 0
        && this.state.players.filter(row => !row.brokenStart).length >= this.options.reviewMaxPlayers
      if (capped() && !this.state.players.some(activePlayer)) { this.state.end = '达到派发上限'; break }
      // A long trip can publish branches while other player slots are still vacant.
      if (!capped() && (active.some(row => !activePlayer(row)) ||
        (active.length < this.options.reviewParallel && performance.now() - refreshedAt >= 5_000))) {
        await this.updateFrontier(signal)
        refreshedAt = performance.now()
      }
      while (!capped() && this.state.players.filter(activePlayer).length < this.options.reviewParallel) {
        signal.throwIfAborted()
        const seed = this.state.seeds.shift() ?? this.state.retries.shift()
        const next = seed ?? this.nextBranch()
        if (!next) break
        const last = this.state.players.at(-1)?.name.slice(1) ?? '0'
        const row: Player = {
          name: `p${String(Number(last) + 1).padStart(2, '0')}`,
          start: next, phase: 'pending', reminder: 0, touched: Date.now(),
        }
        this.state.players.push(row)
        this.save()
        await this.tickPlayer(row, signal, true)
        if (next.kind === 'branch' && row.phase === 'working') this.state.frontier = this.state.frontier.filter(line => !line.startsWith(`${next.id} ·`))
      }
      if (!this.state.end && !capped() && !this.state.players.some(activePlayer) && !this.state.seeds.length && !this.state.retries.length && !this.nextBranch()) {
        // Reconcile notes left by sessions that ended or failed during dispatch.
        await this.updateFrontier(signal)
        if (!this.nextBranch()) this.state.end = this.state.players.some(row => row.brokenStart || (row.start.retry && row.phase === 'failed'))
          ? '可派清单已空，部分试玩失败' : '清单已空'
      }
      this.save()
      if (!this.state.end) await wait(this.services.pollMs ?? 250, undefined, { signal })
    }
  }

  private nextBranch(): PlayerStart | undefined {
    const selected = new Set(this.state.players.flatMap(row => row.start.kind === 'branch' ? [row.start.id] : []))
    const id = this.state.frontier.map(line => /^F[\da-f]+(?= ·)/i.exec(line)?.[0]).find(id => id && !selected.has(id))
    return id ? { kind: 'branch', id } : undefined
  }

  private unstarted(row: Player): boolean {
    const played = readJSON<{ recent?: string[]; originShown?: boolean; done?: boolean }>(localFile(this.spec(row.name).dir, 'session.json'))
    if (row.start.kind === 'experience') return !sawPlayerScene(played) && !played?.done
    return !played?.originShown && !played?.done
  }

  private async releaseBranch(row: Player, signal: AbortSignal): Promise<void> {
    if (row.start.kind !== 'branch' || row.start.from || row.released || !this.unstarted(row)) return
    removeDeadLock(this.dir, '.frontier.lock')
    const result = await this.bench('frontier', ['--round', this.dir, '--release', row.name], `frontier-release-${row.name}.txt`, signal)
    if (succeeded(result)) row.released = true
    else {
      const warnings = this.state.frontierWarnings ??= []
      warnings.push(`${row.name} 的分支未能退回 · ${processOutput(result)}`)
    }
    this.save()
  }

  private unplayed(): string[] {
    const lines = new Map(this.state.frontier.map(line => [line.split(' · ', 1)[0], line]))
    const routeKey = (start: AssignedStart) => start.kind === 'branch' ? start.id
      : start.kind === 'registered' ? `起点 ${start.id}` : `开局路线 ${start.index + 1}`
    const completed = new Set(this.state.players.filter(row => row.phase === 'done').map(row => routeKey(row.start)))
    for (const key of completed) lines.delete(key)
    for (const start of [...this.state.seeds, ...this.state.retries,
      ...this.state.players.filter(row => !completed.has(routeKey(row.start)) && this.unstarted(row)).map(row => row.start)]) {
      const key = routeKey(start)
      if (!completed.has(key) && !lines.has(key)) lines.set(key, `${key} · 未开局`)
    }
    for (const row of this.state.players.filter(row => row.phase === 'failed' && row.start.retry)) {
      const key = routeKey(row.start)
      lines.set(key, `${lines.get(key) ?? key} · ${row.name} 试玩重试失败：${row.error ?? '未完成'}`)
    }
    return [...lines.values()]
  }

  private writeChoiceOutcomes(): void {
    type BranchNote = {
      id: string; group?: { id: string; option?: string; outcome?: string; effect: unknown }
      place?: unknown; option?: { label?: string }; want?: string; result?: { changes?: unknown }
      fork?: string; kind?: string; facts?: { added: string[]; removed: string[] }; echo?: string[]
    }
    const assigned = readJSON<Record<string, { branch: string; player: string }>>(localFile(this.dir, 'assigned.json')) ?? {}
    const groups = new Map<string, { id: string; place?: unknown; action?: string; outcomes: unknown[] }>()
    for (const player of this.state.players) {
      const dir = this.spec(player.name).dir
      const pending = readJSON<{ pendingBranches?: BranchNote[] }>(localFile(dir, 'session.json'))?.pendingBranches ?? []
      const entries = new Map<string, BranchNote>()
      for (const line of readText(localFile(dir, 'branches.jsonl')).split(/\r?\n/)) {
        let entry: BranchNote
        try { entry = JSON.parse(line) } catch { continue }
        if (entry?.id) entries.set(entry.id, entry)
      }
      for (const entry of pending) entries.set(entry.id, entry)
      for (const entry of entries.values()) {
        const group = entry?.group
        if (!group?.id) continue
        if (!groups.has(group.id)) groups.set(group.id, {
          id: group.id, place: entry.place, action: group.option ?? entry.option?.label, outcomes: [
            { outcome: group.outcome, player: player.name, effect: group.effect },
          ],
        })
        const continuation = Object.values(assigned).find(row => row.branch === entry.id)
        groups.get(group.id)!.outcomes.push({ outcome: entry.want, action: entry.option?.label, branch: entry.id,
          player: continuation?.player ?? null, effect: entry.result?.changes,
          fork: entry.fork, kind: entry.kind, facts: entry.facts, echo: entry.echo })
      }
    }
    writeJSON(localFile(this.reports, 'choice-outcomes.json'), [...groups.values()])
  }

  private async updateFrontier(signal: AbortSignal): Promise<void> {
    const result = await this.command([join(BENCH_DIR, 'frontier.mjs'), '--round', this.dir, '--report'], this.reports, 300_000, signal, false)
    signal.throwIfAborted()
    if (!succeeded(result)) throw new Error(`无法读取待派分支清单：${processOutput(result)}`)
    const lines = readFileSync(localFile(this.reports, 'frontier.txt'), 'utf8').trim().split(/\r?\n/).filter(Boolean)
    this.state.frontier = lines.filter(line => /^F[\da-f]+ ·/i.test(line))
    this.state.frontierWarnings = [...new Set([...(this.state.frontierWarnings ?? []),
      ...lines.filter(line => !/^F[\da-f]+ ·|^待派 \d+ 个局面/.test(line))])]
    writeJSON(localFile(this.reports, 'frontier-warnings.json'), this.state.frontierWarnings)
    this.save()
  }

  private async preparePlayer(row: Player, signal: AbortSignal): Promise<boolean> {
    const dir = this.spec(row.name).dir
    if (!existsSync(localFile(dir, 'session.json'))) {
      const { start } = row
      const opening: PlayerOpening | undefined = start.kind === 'experience' ? { seed: start.index + 1, mode: 'experience' }
        : start.kind === 'registered' ? { startId: start.id, mode: 'inspect' }
        : start.from ? { from: start.from, mode: 'inspect' } : undefined
      if (opening) {
        mkdirSync(dir, { recursive: true })
        removeDeadLock(dir, '.bench.lock')
        const failure = await prepareOpening(this.play, opening, signal, (args, timeout, deadline) =>
          this.command([join(BENCH_DIR, 'bench.mjs'), ...args], dir, timeout, deadline, false))
        if (failure) {
          row.error = failure
          row.brokenStart = true
          row.phase = 'failed'
          this.save()
          return false
        }
      } else if (start.kind === 'branch') {
        removeDeadLock(this.dir, '.frontier.lock')
        const result = await this.command([join(BENCH_DIR, 'frontier.mjs'), '--round', this.dir, '--assign', start.id, row.name],
          this.dir, 60_000, signal, false)
        signal.throwIfAborted()
        if (result.code === 3 && !result.timedOut && !result.truncated) {
          this.state.frontier = this.state.frontier.filter(line => !line.startsWith(`${start.id} ·`))
          this.state.players = this.state.players.filter(player => player !== row)
          this.save()
          return false
        }
        if (!succeeded(result)) throw new Error('无法派发分支')
      }
    }
    mkdirSync(dir, { recursive: true })
    row.message = playerPrompt(this.dir, this.play, row.start)
    this.save()
    return true
  }

  private async tickPlayer(row: Player, signal: AbortSignal, newPlayer = false): Promise<void> {
    const dir = this.spec(row.name).dir
    try {
      if (row.phase === 'pending' && !row.message && !await this.preparePlayer(row, signal)) return
      const session = await this.attach(row, row.name, signal, () => { row.sent = true; row.phase = 'working' })
      row.phase = 'working'
      this.save()
      if (newPlayer) return
      const turn = this.host.turn(session)
      if (turn.status === 'failed') throw new Error(turn.error)
      const file = localFile(dir, 'session.json')
      const played = readJSON<{ done?: boolean }>(file)
      row.touched = Math.max(row.touched, turn.activity ?? 0, ...['session.json', 'issues.jsonl', 'summary.md'].map(file =>
        lstatSync(localFile(dir, file), { throwIfNoEntry: false })?.mtimeMs ?? 0))
      if (turn.status === 'working') {
        if (Date.now() - row.touched >= idleLimit) throw new Error('会话长时间没有动静')
        return
      }
      const summary = readText(localFile(dir, 'summary.md')).trim()
      const stuck = existsSync(localFile(dir, 'stuck.md'))
      const finished = played?.done || stuck
      if (summary && finished) {
        await this.stopOne(session)
        row.phase = 'done'
      }
      else if (row.reminder === 3) throw new Error(summary ? '多次叫起后仍未试玩指定局面' : '多次叫起后仍未写总结')
      else {
        row.reminder++
        // “note done” closes the bench session. A reminder lets this player continue the same route.
        if (played?.done) writeJSON(file, { ...played, done: false })
        if (this.unstarted(row)) row.message = playerPrompt(this.dir, this.play, row.start)
        else row.message = continuePlayer(!summary ? '还没写总结' : '请用 note done 确认结束')
        row.touched = Date.now()
        this.save()
        await this.attach(row, row.name, signal)
        return
      }
      this.save()
    } catch (error) {
      if (signal.aborted) throw error
      if (row.session) await this.stopOne(row.session)
      row.phase = 'failed'
      row.error = errorText(error)
      if (!this.state.stopWarnings?.includes(row.session ?? '')) await this.releaseBranch(row, signal)
      if (!row.start.retry) {
        const start = { ...row.start, retry: 1 } as AssignedStart
        if (start.kind === 'branch' && !row.released) {
          const session = readJSON<{ version: number; seed: number; initial: unknown; prefix: unknown[] }>(
            localFile(dir, 'session.json'))
          if (session?.version === 2) {
            start.from = localFile(this.reports, `retry-${row.name}.json`)
            writeJSON(start.from, { version: 2, seed: session.seed, initial: session.initial, actions: session.prefix })
          }
        }
        this.state.retries.push(start)
      }
      this.save()
    }
  }

  private async stopOne(id: string): Promise<void> {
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
        this.state.detail = errorText(error)
      }
    }
    if (row.session) await this.stopOne(row.session)
  }

  private publish(detail = this.state.detail, organized = true): ReviewResult {
    const roster = readJSON<Pick<ReviewRequest, 'characters'>['characters']>(localFile(this.dir, 'characters.json')) ?? []
    const branches = readJSON<ReviewRequest['branches']>(localFile(this.dir, 'branches.json')) ?? []
    const incomplete = !this.state.players.some(row => row.phase === 'done' || !this.unstarted(row))
      && (this.state.players.some(row => row.phase === 'failed') || this.state.end === '达到时间上限')
    const result = feedback({
      organized: organized ? readJSON(localFile(this.dir, 'organizer.json')) : undefined,
      issues: this.records().map(row => row.entry),
      startIssues: this.state.players.flatMap(row => row.brokenStart && row.start.kind === 'registered' && row.error
        ? [{ author: row.start.author, text: row.error }] : []),
      good: issues(this.recordsDir, this.state.players.map(row => row.name), 'good.jsonl').map(row => row.entry),
      characters: roster, branches, pending: this.state.pendingAtEnd ?? [],
      detail: detail ?? (incomplete ? '这一轮没有玩家进入实际试玩。' : undefined),
      warnings: [...(this.state.frontierWarnings ?? []), ...(this.state.stopWarnings ?? []).map(id => '未确认停止的会话 ' + id)],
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
      this.state.result = { feedbackPath, deliveries: result.deliveries, ...(incomplete && { incomplete: true }) }
      this.advance('finished')
      return this.state.result
    }
  }
}
