import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as wait } from 'node:timers/promises'
import { caseEvidenceWarning } from '../../review/bench/case-evidence.mjs'
import { enforcedBase, type CheckProcess, type RunCheckProcess } from '../team/checks.ts'
import type { ReviewRequest, ReviewResult, ReviewRunner } from '../team/types.ts'
import { archiveReview } from './archive.ts'
import { feedback, freezeRecords, issues } from './feedback.ts'
import { BENCH_DIR, copyFiles, differences, inside, inventory, localFile, readJSON, readText, protectedFile, removeDeadLock, scratch, writeFile, writeJSON, type Manifest } from './files.ts'
import { executeMerge, installedChecks, planMerge, recoverMerge, retryableIO, type MergeJournal } from './merge.ts'
import { issueLine, processOutput, ReviewGate, succeeded, type FixedIssue, type GateIssue, type Verification } from './gate.ts'
import { continuePlayer, doneInstruction, doneMissing, finishFix, fixerPrompt, gateRetry, playerPrompt, resumeTurn, routeReport, triageMissing, type PlayerStart } from './prompts.ts'
import { abortable, REVIEW_CANCELLED, type ReviewHost, type ReviewOptions, type ReviewProgress, type ReviewSession } from './types.ts'

type AssignedStart = PlayerStart & { retry?: number }
type CaseStart = Extract<PlayerStart, { kind: 'cases' }>
type CaseRow = { category: string; who: string; name: string; snapshot?: string; offSnapshot?: string }

export function caseStarts(rows: CaseRow[]): CaseStart[] {
  const byOwner = new Map<string, CaseStart>()
  for (const row of rows) {
    if (row?.category !== '成对' || !/^(char|loc|item):/.test(row.who) || !row.snapshot || !row.offSnapshot) continue
    const owner = byOwner.get(row.who) ?? { kind: 'cases', who: row.who, name: row.name, count: 0 }
    owner.count++
    byOwner.set(row.who, owner)
  }
  const owners = [...byOwner.values()], small = owners.filter(owner => owner.count <= 2)
  if (small.length < 2) return owners
  const combined: CaseStart = { kind: 'cases', who: small.map(owner => owner.who).join(','),
    name: small.map(owner => owner.name).join('、'), count: small.reduce((sum, owner) => sum + owner.count, 0) }
  return owners.flatMap(owner => owner.count > 2 ? [owner] : owner === small[0] ? [combined] : [])
}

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
  reported?: boolean
}
interface Fixer {
  phase: ReviewProgress['fixer']
  session?: string
  message?: string
  error?: string
  token?: string
  reminded?: boolean
}
interface Completion {
  result: ReviewResult
  text: string
  target?: Manifest
  installed?: Manifest
  rollbackPending?: boolean
  feedbackTemp?: { path: string; id: string }
  oldBase?: string | null
  version?: 2 | 3
  applying?: boolean
  rejectedText?: string
}
interface State {
  version: 1
  phase: ReviewProgress['phase']
  date: string
  manifest?: Manifest
  seeds: AssignedStart[]
  retries: AssignedStart[]
  players: Player[]
  fixer: Fixer
  pendingAtEnd?: string[]
  frontier: string[]
  missing: string[]
  playMs?: number
  fixMs?: number
  fixExpired?: boolean
  triageAsked?: boolean
  triageMissing?: string[]
  frontierWarnings?: string[]
  casesWarning?: string
  stopWarnings?: string[]
  workspaceReady?: boolean
  end?: '清单已空' | '可派清单已空，部分试玩失败' | '达到派发上限' | '达到时间上限'
  gateRetries: number
  completion?: Completion
  result?: ReviewResult
  detail?: string
}
type ReviewModels = Pick<ReviewOptions, 'reviewPlayer' | 'reviewFixer'>
type StageEntry = { stage: string; status: string; file?: string; target?: string }
type StageReport = { stages: StageEntry[]; ending?: { status: string }; starts?: StageEntry[] }

export interface ReviewServices {
  host: ReviewHost
  check: RunCheckProcess
  run?: RunCheckProcess
  selftest?(args: string[], cwd: string, reports: string, signal: AbortSignal): Promise<CheckProcess>
  prepareWorkspace?(dir: string, signal: AbortSignal): Promise<void>
  privateLabels?: string[] | ((models: ReviewModels) => Promise<string[]>)
  pollMs?: number
}

const idleLimit = 15 * 60_000
const localDate = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-')
const errorText = (error: unknown): string => error instanceof Error ? error.message : String(error)
const failure = (...reasons: string[]): ReviewResult => ({ merged: false, gate: { passed: false, reasons }, branchIssues: {} })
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
  readonly fix: string
  readonly reports: string
  readonly file: string
  readonly control: string
  readonly state: State
  private readonly reviewModels: ReviewModels
  private readonly attached = new Set<string>()
  private privateLabels?: string[]
  private saved?: string
  private readonly pendingFixerMessage?: string

  constructor(dir: string, request: ReviewRequest, options: ReviewOptions, services: ReviewServices) {
    this.dir = dir
    this.request = request
    this.services = services
    const work = realpathSync(request.workDir)
    const teamRoot = realpathSync(request.teamDir)
    if (inside(work, teamRoot) || inside(dir, work)) throw new Error('工作目录和审查轮目录不能重叠')
    localFile(teamRoot, dir)
    this.play = localFile(dir, 'play')
    this.fix = localFile(dir, 'fix')
    this.reports = localFile(dir, 'reports')
    this.file = localFile(dir, 'state.json')
    this.control = localFile(teamRoot, join('review-control', `r${request.round}`))
    const stateFile = localFile(this.control, 'state.json')
    const readFrom = existsSync(stateFile) ? stateFile : this.file
    const existing = readJSON<State & { repairSent?: boolean; reviewModels?: ReviewModels }>(readFrom)
    if ((!existing && existsSync(readFrom)) || (existing && existing.version !== 1)) throw new Error('审查轮状态格式无效')
    this.reviewModels = (readFrom === stateFile && existing?.reviewModels) || { reviewPlayer: options.reviewPlayer, reviewFixer: options.reviewFixer }
    this.options = { ...options, ...this.reviewModels }
    if (existing) {
      this.pendingFixerMessage = existing.fixer.message
      existing.gateRetries ??= existing.repairSent ? 1 : 0
      delete existing.repairSent
      delete existing.reviewModels
    }
    this.state = existing ?? {
      version: 1, phase: 'snapshot', date: localDate(new Date()), seeds: [], retries: [], players: [],
      fixer: { phase: 'waiting' }, gateRetries: 0, frontier: [], missing: [],
    }
  }

  private get signal(): AbortSignal { return this.request.signal }
  private get host(): ReviewHost { return this.services.host }
  private get command(): RunCheckProcess { return this.services.run ?? this.services.check }

  private get evidence(): string { return localFile(this.control, 'evidence') }
  private get recordsDir(): string { return existsSync(this.evidence) ? this.evidence : this.dir }
  private get candidate(): string { return localFile(this.control, 'checked-fix') }
  private get baseScript(): string { return localFile(this.control, 'base-checks/base.mjs') }

  private freezeBase(): void {
    if (existsSync(this.baseScript)) return
    mkdirSync(this.control, { recursive: true })
    const stage = scratch(this.control)
    try {
      const source = dirname(enforcedBase(this.request.teamDir))
      const manifest = inventory(source, true)
      const copy = join(stage.dir, 'checks')
      copyFiles(source, copy, manifest)
      if (differences(manifest, inventory(copy, true)).length) throw new Error('复制期间基础检查有变化')
      // An older pending round already pinned the entry point on its own.
      const legacy = localFile(this.control, 'base.mjs')
      if (existsSync(legacy)) writeFile(join(copy, 'base.mjs'), readFileSync(legacy))
      renameSync(copy, dirname(this.baseScript))
    } finally { stage.remove() }
  }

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
      issues: this.records().length, fixer: this.state.fixer.phase, detail: this.state.detail,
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
      if (this.state.completion) return await this.commit(this.state.completion)
      if (this.state.result) {
        if (this.state.phase !== 'finished') this.advance('finished')
        return this.state.result
      }
      for (const path of [localFile(this.dir, 'reports'), localFile(this.dir, 'sol'), localFile(this.dir, 'players')]) mkdirSync(path, { recursive: true })
      this.signal.throwIfAborted()
      this.save()
      if (!this.state.workspaceReady && this.services.prepareWorkspace) {
        await this.services.prepareWorkspace(this.dir, this.signal)
        this.state.workspaceReady = true
        this.save()
      }
      await abortable(this.loadPrivateLabels(), this.signal)
      // Older in-progress rounds may predate the private copies. Take each once
      // before resuming any agent, and keep it for all subsequent gate attempts.
      this.freezeBase()
      if (this.state.phase === 'fixing' || this.state.phase === 'gate') this.freezeRecords()
      if (this.state.phase === 'snapshot') {
        const result = await this.prepare()
        if (result) return result
      }
      if (this.state.phase === 'stages') await this.stages()
      if (this.state.phase === 'playing') await this.playtest()
      if (this.state.phase === 'fixing') await this.fixIssues()
      return await this.gate()
    } catch (error) {
      try { await this.stopSessions() }
      catch (stopError) { if (this.signal.aborted) throw stopError }
      if (this.signal.aborted) return this.abortResult()
      this.state.detail = errorText(error)
      try { this.save() } catch { /* Preserve the original error if the state is still unwritable. */ }
      throw error
    }
  }

  private async prepare(): Promise<ReviewResult | undefined> {
    this.save()
    await archiveReview(this.request)
    this.signal.throwIfAborted()
    const manifest = inventory(this.request.workDir)
    // On restart, a half-created copy is disposable. Only remove these verified local roots.
    for (const path of [this.play, this.fix]) this.resetCopy(this.dir, path)
    this.signal.throwIfAborted()
    copyFiles(this.request.workDir, this.play, manifest)
    if (differences(manifest, inventory(this.play)).length || differences(manifest, inventory(this.request.workDir)).length) {
      throw new Error('复制期间工作目录有变化')
    }
    copyFiles(this.play, this.fix, manifest)
    this.state.manifest = manifest
    writeJSON(localFile(this.dir, 'manifest.json'), manifest)
    writeJSON(localFile(this.dir, 'branches.json'), this.request.branches)
    writeJSON(localFile(this.reports, 'team-baseline.json'), this.request.baseline)
    const selftest = localFile(this.play, 'checks/kit/selftest.mjs')
    let output = '缺少 checks/kit/selftest.mjs'
    let usable = false
    if (lstatSync(selftest, { throwIfNoEntry: false })?.isFile()) {
      try {
        const tested = await (this.services.selftest
          ? this.services.selftest([selftest], this.play, this.reports, this.signal)
          : this.command([selftest], this.play, 60_000, this.signal, false))
        usable = succeeded(tested)
        output = processOutput(tested) || `自测退出码 ${tested.code ?? '无'}`
      } catch (error) { output = errorText(error) }
    }
    this.signal.throwIfAborted()
    if (differences(manifest, inventory(this.play)).length) {
      usable = false
      output += '\n自测修改了冻结快照'
    }
    writeFile(localFile(this.reports, 'kit.txt'), output + '\n')
    if (!usable) {
      const reason = '`checks/kit` 不能用'
      this.state.detail = reason
      return this.complete([{ message: reason, files: ['checks/kit/selftest.mjs'] }], { kitProblem: output })
    }
    const available = (model: ReviewOptions['reviewPlayer']) => Promise.resolve().then(() => this.host.hasModel(model)).catch(() => false)
    const [fixer, player] = await abortable(Promise.all([available(this.options.reviewFixer), available(this.options.reviewPlayer)]), this.signal)
    this.signal.throwIfAborted()
    if (!fixer || !player) {
      const reason = `dsh 找不到配置的模型：${[...(!fixer ? [`修复者 ${this.options.reviewFixer.provider}/${this.options.reviewFixer.model}`] : []),
        ...(!player ? [`试玩者 ${this.options.reviewPlayer.provider}/${this.options.reviewPlayer.model}`] : [])].join('、')}`
      this.state.detail = reason
      if (!fixer && !player) {
        this.state.result = { ...failure(reason), notStarted: true }
        this.advance('finished')
        return this.state.result
      }
    }
    this.advance('stages')
    return undefined
  }

  private async bench(script: string, args: string[], file: string, signal = this.signal): Promise<CheckProcess> {
    const result = await this.command([join(BENCH_DIR, script + '.mjs'), ...args], this.reports, 300_000, signal, false)
    signal.throwIfAborted()
    writeFile(localFile(this.reports, file), processOutput(result) + '\n')
    return result
  }

  private async stages(): Promise<void> {
    const normal = localFile(this.reports, 'stages')
    const worst = localFile(this.reports, 'fail-all')
    const normalFile = localFile(normal, 'stages.json')
    const stages = await this.stageReport(normal, 'stages.txt', [], '找不到阶段起点清单')
    const failed = await this.stageReport(worst, 'fail-all.txt', ['--fail-all', '--from-stages', normalFile], '未能完成卡死检查')
    const cases = await this.prepareCases(normalFile)
    const report = readText(localFile(this.reports, 'fail-all.txt')).split(/\r?\n/)
    this.state.missing = report.filter(line => / · 未找到/.test(line)
      && (line.startsWith('从 ') || line.startsWith('结局 ·') || failed.ending?.status !== '找到'))
    this.state.seeds = [
      ...[0, 1, 2].map((index): PlayerStart => ({ kind: 'experience', index })),
      ...stages.stages.flatMap((row): PlayerStart[] => row.status === '找到' && row.file
        ? [{ kind: 'stage', stage: row.stage, file: localFile(normal, row.file) }] : []),
      ...cases,
    ]
    this.state.fixer.message = fixerPrompt(this.dir)
    this.advance('playing')
  }

  private async prepareCases(stages: string): Promise<PlayerStart[]> {
    try {
      const destination = localFile(this.reports, 'cases')
      const file = localFile(destination, 'cases.json')
      if (!existsSync(file)) {
        const temporary = scratch(this.reports)
        try {
          const out = localFile(temporary.dir, 'cases')
          const result = await this.command([join(BENCH_DIR, 'cases.mjs'), '--world', this.play, '--out', out, '--stages', stages],
            temporary.dir, 1_200_000, this.signal, false)
          this.signal.throwIfAborted()
          if (!succeeded(result)) throw new Error(processOutput(result) || '案例工具未能运行')
          if (!['cases.json', 'cases.txt', 'consequences.json'].every(file => existsSync(localFile(out, file)))) {
            throw new Error('案例报告不完整')
          }
          renameSync(out, destination)
        } finally { temporary.remove() }
      }
      if (readText(localFile(destination, 'cases.txt')).split('\n', 1)[0]?.trimEnd() === caseEvidenceWarning) {
        this.warnCases(caseEvidenceWarning)
      }
      const rows = readJSON<CaseRow[]>(file)
      if (!Array.isArray(rows)) throw new Error('案例清单格式不正确')
      return caseStarts(rows)
    } catch (error) {
      this.signal.throwIfAborted()
      this.warnCases(`未能生成成对回应 · ${errorText(error)}`)
      return []
    }
  }

  private warnCases(warning: string): void {
    this.state.casesWarning = warning
    try { writeFile(localFile(this.reports, 'cases-warning.txt'), warning + '\n') } catch { /* Saved with the round. */ }
  }

  private resetCopy(parent: string, path: string): void {
    if (!existsSync(path)) return
    localFile(parent, path)
    if (dirname(realpathSync(path)) !== realpathSync(parent)) throw new Error('副本目录不可安全重建')
    rmSync(path, { recursive: true })
  }

  private async stageReport(dir: string, file: string, flags: string[], error: string): Promise<StageReport> {
    const manifest = localFile(dir, 'stages.json')
    const completed = readJSON<StageReport>(manifest)
    if (Array.isArray(completed?.stages) && existsSync(localFile(this.reports, file))) return completed
    this.resetCopy(this.reports, dir)
    mkdirSync(dir, { recursive: true })
    const result = await this.bench('stages', ['--world', this.play, '--out', dir, ...flags], file)
    const report = readJSON<StageReport>(manifest)
    if (!succeeded(result) || !Array.isArray(report?.stages)) throw new Error(error)
    return report
  }

  private spec(name: string): ReviewSession {
    const fixer = name === 'sol'
    const start = this.state.players.find(row => row.name === name)?.start
    return {
      role: fixer ? 'fixer' : 'player', name, roundDir: this.dir,
      dir: fixer ? this.fix : localFile(this.dir, `players/${name}`),
      model: fixer ? this.options.reviewFixer : this.options.reviewPlayer,
      alternateModel: fixer ? this.options.reviewPlayer : this.options.reviewFixer,
      roundSignal: this.signal,
      ...(!fixer && {
        playMode: start?.kind === 'experience' ? 'experience' : 'inspect',
        startFile: start?.kind === 'stage' ? start.file : undefined,
        ...(start?.kind === 'cases' && { caseWho: start.who }),
        assigned: start?.kind === 'branch',
      }),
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
      await abortable(this.host.send(row.session, row.message, signal,
        name === 'sol' && row.message === this.pendingFixerMessage), signal)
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

  private reportCompletedRoutes(): boolean {
    const fixer = this.state.fixer
    if (fixer.phase === 'failed' || fixer.message) return false
    const completed = this.state.players.filter(row => row.phase === 'done')
    const pending = completed.filter(row => !row.reported)
    const batchSize = this.options.reviewRouteBatchSize
    if (pending.length < batchSize) return false
    const batch = pending.slice(0, batchSize)
    const total = completed.length - pending.length + batch.length
    fixer.message = routeReport(total, batch.map(row => `players/${row.name}/`), this.records(batch).length)
    for (const row of batch) row.reported = true
    this.save()
    return true
  }

  private async playtest(): Promise<void> {
    if (!this.state.end) {
      const hours = this.options.reviewMaxHours
      const expired = await this.withClock('playMs', hours > 0 ? hours * 3_600_000 : null, signal => this.playLoop(signal))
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
    this.writeGateOutcomes()
    if (this.state.fixer.phase !== 'failed') {
      // Deliver any pending notices in the bounded repair phase, before the closing message.
      this.state.fixer.phase = 'waiting'
    }
    this.advance('fixing')
  }

  private async withClock(key: 'playMs' | 'fixMs', limit: number | null, work: (signal: AbortSignal) => Promise<void>): Promise<boolean> {
    let last = performance.now()
    const left = limit === null ? null : limit - (this.state[key] ?? 0)
    if (left !== null && left <= 0) return true
    const timer = left === null ? undefined : AbortSignal.timeout(Math.min(2_147_483_647, Math.max(1, Math.ceil(left))))
    const clockError = new AbortController()
    const signal = AbortSignal.any([this.signal, clockError.signal, ...(timer ? [timer] : [])])
    const account = () => {
      const now = performance.now()
      this.state[key] = (this.state[key] ?? 0) + now - last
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
      this.reportCompletedRoutes()
      await this.tickFixer(false, signal)
      const active = this.state.players.filter(activePlayer)
      for (const row of active) await this.tickPlayer(row, signal)
      // The dispatch cap stops new sessions; the ones already running finish their trips.
      const capped = () => this.options.reviewMaxPlayers > 0 && this.state.players.length >= this.options.reviewMaxPlayers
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
        if (!this.nextBranch()) this.state.end = this.state.players.some(row => (row.start.retry || row.start.kind === 'cases') && row.phase === 'failed')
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
    const played = readJSON<{ steps?: unknown[]; done?: boolean }>(localFile(this.spec(row.name).dir, 'session.json'))
    if (row.start.kind !== 'branch') return !played
    return !played?.steps?.[0] && !played?.done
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
      : start.kind === 'stage' ? start.stage : start.kind === 'cases' ? `案例 ${start.name}（${start.who}）` : `开局路线 ${start.index + 1}`
    const completed = new Set(this.state.players.filter(row => row.phase === 'done').map(row => routeKey(row.start)))
    for (const key of completed) lines.delete(key)
    for (const start of [...this.state.seeds, ...this.state.retries,
      ...this.state.players.filter(row => !completed.has(routeKey(row.start)) && this.unstarted(row)).map(row => row.start)]) {
      const key = routeKey(start)
      if (!completed.has(key) && !lines.has(key)) lines.set(key, `${start.kind === 'stage' ? '阶段 ' : ''}${key} · 未开局`)
    }
    for (const row of this.state.players.filter(row => row.phase === 'failed' && (row.start.retry || row.start.kind === 'cases'))) {
      const key = routeKey(row.start)
      lines.set(key, `${lines.get(key) ?? key} · ${row.name} ${row.start.kind === 'cases' ? '案例会话失败' : '试玩重试失败'}：${row.error ?? '未完成'}`)
    }
    return [...lines.values()]
  }

  private writeGateOutcomes(): void {
    type BranchNote = {
      id: string; group?: { id: string; option?: string; outcome?: string; effect: unknown }
      place?: unknown; option?: { label?: string }; want?: string; result?: { diff?: unknown }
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
          player: continuation?.player ?? null, effect: entry.result?.diff,
          fork: entry.fork, kind: entry.kind, facts: entry.facts, echo: entry.echo })
      }
    }
    writeJSON(localFile(this.reports, 'gate-outcomes.json'), [...groups.values()])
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
    if (row.start.kind === 'branch' && !existsSync(localFile(dir, 'session.json'))) {
      const args = row.start.from
        ? [join(BENCH_DIR, 'bench.mjs'), 'start', '--world', this.play, '--from', row.start.from]
        : [join(BENCH_DIR, 'frontier.mjs'), '--round', this.dir, '--assign', row.start.id, row.name]
      if (row.start.from) {
        mkdirSync(dir, { recursive: true })
        removeDeadLock(dir, '.bench.lock')
      }
      else removeDeadLock(this.dir, '.frontier.lock')
      const result = await this.command(args, row.start.from ? dir : this.dir, 60_000, signal, false)
      signal.throwIfAborted()
      // frontier reserves exit 3 for a replayable result that is already covered or assigned.
      if (!row.start.from && result.code === 3 && !result.timedOut && !result.truncated) {
        const id = row.start.id
        this.state.frontier = this.state.frontier.filter(line => !line.startsWith(`${id} ·`))
        this.state.players = this.state.players.filter(player => player !== row)
        this.save()
        return false
      }
      if (!succeeded(result)) throw new Error('无法派发分支')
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
      const played = readJSON<{ steps?: unknown[]; ending?: unknown; done?: boolean; cases?: { seen?: number[] } }>(file)
      row.touched = Math.max(row.touched, turn.activity ?? 0, ...['session.json', 'issues.jsonl', 'summary.md'].map(file =>
        lstatSync(localFile(dir, file), { throwIfNoEntry: false })?.mtimeMs ?? 0))
      if (turn.status === 'working') {
        if (Date.now() - row.touched >= idleLimit) throw new Error('会话长时间没有动静')
        return
      }
      const checkpoint = Array.isArray(played?.steps) ? readJSON<{ data?: { ending?: unknown; facts?: string[] } }>(
        localFile(dir, `checkpoints/${played.steps.length}.json`)) : undefined
      const ending = Boolean(played?.ending || checkpoint?.data?.ending
        || checkpoint?.data?.facts?.some(fact => typeof fact === 'string' && fact.startsWith('ending(story:main, ending:')))
      const summary = readText(localFile(dir, 'summary.md')).trim()
      const stuck = existsSync(localFile(dir, 'stuck.md'))
      const finished = row.start.kind === 'cases'
        ? played?.done && (played.cases?.seen?.length ?? 0) >= row.start.count : played?.steps?.[0] || ending || stuck
      if (summary && finished) {
        await this.stopOne(session)
        row.phase = 'done'
      }
      else if (row.reminder === 3) throw new Error(summary ? '多次叫起后仍未试玩指定局面' : '多次叫起后仍未写总结')
      else {
        row.reminder++
        // “note done” closes the bench session. A reminder lets this player continue the same route.
        if (played?.done) writeJSON(file, { ...played, done: false })
        if (!existsSync(file)) row.message = playerPrompt(this.dir, this.play, row.start)
        else row.message = row.start.kind === 'cases' ? '这组案例还没看完或还没写总结。用 `bench case` 继续，全部看完后用 `bench note done`。'
          : continuePlayer(!summary ? '还没写总结' : '还没从指定局面试玩')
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
      if (!row.start.retry && row.start.kind !== 'cases') {
        const start = { ...row.start, retry: 1 } as AssignedStart
        if (start.kind === 'branch' && !row.released) {
          const from = localFile(dir, 'checkpoints/0.json')
          const snapshot = readJSON<unknown>(from)
          const session = readJSON<{ seed: number; forcedDice: boolean }>(localFile(dir, 'session.json'))
          if (snapshot && session) {
            start.from = localFile(this.reports, `retry-${row.name}.json`)
            writeJSON(start.from, { world: this.play, seed: session.seed, snapshot, forcedDice: session.forcedDice })
          }
        }
        this.state.retries.push(start)
      }
      this.save()
    }
  }

  private async tickFixer(final: boolean, signal = this.signal): Promise<void> {
    const fixer = this.state.fixer
    if (fixer.phase === 'failed' || (fixer.phase === 'done' && !fixer.message)) return
    try {
      const session = await this.attach(fixer, 'sol', signal)
      const turn = this.host.turn(session)
      if (turn.status === 'failed') throw new Error(turn.error)
      if (turn.status === 'working' && turn.activity && Date.now() - turn.activity >= idleLimit) throw new Error('会话长时间没有动静')
      fixer.phase = turn.status === 'working' ? 'working' : 'waiting'
      if (final && turn.status === 'idle') {
        const done = this.fixerDone()
        // The marker can be written during a tool step before the final reply.
        if (turn.interrupted && (done || fixer.reminded)) this.askFixer(resumeTurn, true)
        else if (done) fixer.phase = 'done'
        else if (!fixer.reminded) {
          fixer.reminded = true
          fixer.message = doneMissing(JSON.stringify({ round: this.request.round, after: fixer.token! }))
        } else throw new Error('提醒后仍未写入与本次任务对应的 sol/done.json')
      }
    } catch (error) {
      if (signal.aborted) throw error
      this.failFixer(error)
      if (fixer.session) await this.stopOne(fixer.session)
    }
    this.save()
  }

  private failFixer(error: unknown): void {
    this.state.fixer.phase = 'failed'
    this.state.fixer.error = errorText(error)
    this.state.detail = '修复者会话失败'
    this.save()
  }

  private async checkFixerFailure(): Promise<void> {
    const fixer = this.state.fixer
    if (!fixer.session || fixer.phase === 'failed') return
    try {
      // Restore only for observation. A deadline must never dispatch pending work.
      await this.attach({ session: fixer.session }, 'sol', this.signal)
      const turn = this.host.turn(fixer.session, true)
      if (turn.status === 'failed') this.failFixer(turn.error)
    } catch (error) {
      this.signal.throwIfAborted()
      this.failFixer(error)
    }
  }

  private async fixIssues(): Promise<Fixer['phase']> {
    const fixer = this.state.fixer
    if (fixer.phase !== 'failed' && fixer.phase !== 'done') {
      const expired = await this.withClock('fixMs', this.fixTimeLimit, async signal => {
        if (!fixer.token) {
          await this.tickFixer(false, signal)
          while (this.reportCompletedRoutes()) await this.tickFixer(false, signal)
          if (fixer.phase !== 'failed') {
            const completed = this.state.players.filter(row => row.phase === 'done').length
            this.askFixer(finishFix(completed, this.records().length))
          }
        }
        while (fixer.phase !== 'failed') {
          if (fixer.phase === 'done') {
            const missing = this.auditTriage()
            if (!missing.length || this.state.triageAsked) break
            this.state.triageAsked = true
            this.askFixer(triageMissing(missing))
          }
          signal.throwIfAborted()
          await this.tickFixer(true, signal)
          if (fixer.phase === 'working') await wait(this.services.pollMs ?? 250, undefined, { signal })
        }
      })
      if (expired) await this.checkFixerFailure()
      if (expired && this.state.fixer.phase !== 'failed') {
        this.state.fixExpired = true
        this.state.detail = '修复达到时限，使用已写出的文件'
        fixer.phase = 'done'
        this.auditTriage()
      }
    }
    this.advance('gate')
    return fixer.phase
  }

  private askFixer(text: string | ((after: string) => string), reminded = false): void {
    const fixer = this.state.fixer
    fixer.token = randomUUID()
    fixer.reminded = reminded
    fixer.phase = 'waiting'
    fixer.message = typeof text === 'string' ? `${text}\n\n${doneInstruction(this.request.round, fixer.token)}` : text(fixer.token)
    this.state.phase = 'fixing'
    this.save()
  }

  private get fixTimeLimit(): number | null {
    return this.options.reviewFixMinutes > 0 ? this.options.reviewFixMinutes * 60_000 : null
  }

  private fixerDone(): boolean {
    const done = readJSON<{ round: number; after: string }>(localFile(this.dir, 'sol/done.json'))
    return !!this.state.fixer.token && done?.round === this.request.round && done.after === this.state.fixer.token
  }

  private auditTriage(): string[] {
    const triage = readJSON<Record<string, { kind: string; status: string; reason: string }>>(localFile(this.dir, 'sol/triage.json'))
    const missing = this.records().map(row => row.entry.id).filter(id => {
      const row = triage?.[id]
      return !row || !['逻辑', '丰富度', '文字', '未复现', '重复'].includes(row.kind)
        || !['已修', '没修', '交给作者'].includes(row.status) || typeof row.reason !== 'string' || !row.reason.trim()
    })
    this.state.triageMissing = missing
    writeJSON(localFile(this.reports, 'triage.json'), { missing })
    this.save()
    return missing
  }

  private async stopOne(id: string): Promise<void> {
    try {
      const terminal = await abortable(Promise.resolve().then(() => this.host.stop(id)), AbortSignal.timeout(Math.ceil(this.options.reviewStopSeconds * 1000)))
      this.attached.delete(id)
      if (terminal && id === this.state.fixer.session && this.state.fixer.phase !== 'failed') this.failFixer(terminal.error)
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
    const ids = new Set([this.state.fixer.session, ...this.state.players.filter(activePlayer).map(row => row.session), ...this.state.stopWarnings ?? []])
    const stops = await Promise.allSettled([...ids].flatMap(id => id ? [this.stopOne(id)] : []))
    const failed = stops.find(stop => stop.status === 'rejected')
    if (failed) throw failed.reason
  }

  private async gate(): Promise<ReviewResult> {
    const before = this.state.manifest!
    const prior = localFile(this.control, 'merge.json')
    const journal = readJSON<MergeJournal>(prior)
    if (journal?.phase === 'rolled-back') {
      rmSync(prior)
      try { rmSync(localFile(this.dir, 'merge.json'), { force: true }) } catch { /* The mirror is optional. */ }
    }
    for (;;) {
      this.signal.throwIfAborted()
      await this.checkFixerFailure()
      const stops = new Set(this.state.stopWarnings)
      if (this.state.fixer.session) stops.add(this.state.fixer.session)
      await Promise.all([...stops].map(id => this.stopOne(id)))
      if (this.state.stopWarnings?.length) return this.complete([{ message: '有会话未确认停止', files: [] }])
      if (!this.playUnchanged(before)) return this.complete([{ message: '冻结的快照被改动', files: [] }])
      if (this.state.fixer.phase === 'failed') return this.complete([{ message: '修复者会话失败', files: [] }])

      // The fixer can write inside the round. Check and later publish the same
      // private copy, even if the live fix directory changes on the last try.
      localFile(this.dir, 'fix')
      localFile(this.dir, 'reports')
      const observed = inventory(this.fix, 'fix')
      const omitted = differences(before, observed).filter(file => protectedFile.test(file))
      const allowed = Object.fromEntries(Object.entries(observed).filter(([file]) => !protectedFile.test(file)))
      const protectedOriginals = Object.fromEntries(Object.entries(before).filter(([file]) => protectedFile.test(file)))
      this.resetCopy(this.control, this.candidate)
      copyFiles(this.fix, this.candidate, allowed, true)
      copyFiles(this.play, this.candidate, protectedOriginals)
      const after = inventory(this.candidate, true)
      const gate = new ReviewGate(this.dir, this.reports, this.play, this.candidate, this.request.teamDir,
        this.services.check, this.command, this.signal, this.baseScript)
      const problems = await gate.compare(before, after)
      problems.push(...await gate.guard(before, after, omitted))
      const verification = await gate.verify(this.evidence, after, this.control)
      problems.push(...verification.problems)
      if (!this.state.fixExpired && !readText(localFile(this.dir, 'sol/feedback.md')).trim()) {
        problems.push({ message: '修复者没有写反馈草稿', files: ['sol/feedback.md'] })
      }
      this.signal.throwIfAborted()
      if (!this.playUnchanged(before)) return this.complete([{ message: '冻结的快照被改动', files: [] }])
      const external = differences(before, inventory(this.request.workDir))
      if (external.length) return this.complete([{ message: '审查期间工作目录有变化', files: external }])
      const live = inventory(this.fix, 'fix')
      const drift = [...new Set([...differences({ ...allowed, ...protectedOriginals }, after),
        ...differences(observed, live), ...differences(after, inventory(this.candidate, true))])]
      if (drift.length) problems.push({ message: '关口期间修订副本有变化', files: drift })

      if (!problems.length || this.state.fixExpired || this.state.gateRetries >= this.options.reviewGateRetries ||
          (this.fixTimeLimit !== null && (this.state.fixMs ?? 0) >= this.fixTimeLimit)) {
        const excluded = [...new Set([...omitted, ...differences(before, live).filter(file => protectedFile.test(file))])]
        return this.complete(problems, { after, verified: verification.verified, unverified: verification.unverified,
          editNotes: gate.editNotes, omitted: excluded })
      }
      const lines = problems.map(issueLine)
      this.state.gateRetries++
      this.askFixer(after => gateRetry(lines, this.request.round, after))
      await this.fixIssues()
    }
  }

  private playUnchanged(before: Manifest): boolean {
    try { return differences(before, inventory(this.play, true)).length === 0 }
    catch { return false }
  }

  private get ownerCancelled(): boolean { return this.signal.reason === REVIEW_CANCELLED }

  private async loadPrivateLabels(): Promise<void> {
    const configured = this.services.privateLabels
    this.privateLabels ??= typeof configured === 'function' ? await configured(this.reviewModels) : configured ?? []
  }

  private async abortResult(): Promise<ReviewResult> {
    if (this.ownerCancelled && existsSync(this.evidence)) {
      await this.loadPrivateLabels()
      return this.complete([{ message: '中止', files: [] }])
    }
    return { ...failure('中止'), ...(this.state.stopWarnings?.length && { warnings: this.state.stopWarnings }) }
  }

  private complete(problems: GateIssue[], { after, verified, unverified = [], editNotes, kitProblem, omitted }: {
    after?: Manifest; verified?: FixedIssue[]; unverified?: Verification[]; editNotes?: string[]; kitProblem?: string; omitted?: string[]
  } = {}): Promise<ReviewResult> {
    if (!this.ownerCancelled || after) this.signal.throwIfAborted()
    const passed = problems.length === 0 && !!after
    const changes = after ? differences(this.state.manifest!, after) : []
    const input = {
      dir: this.dir, recordsDir: this.recordsDir, names: this.state.players.map(row => row.name),
      branches: this.request.branches.map(branch => branch.id),
      privateLabels: [...this.privateLabels ?? [], ...[this.options.reviewFixer, this.options.reviewPlayer].flatMap(model => [model.provider, model.model])],
      merged: changes.length > 0, missing: this.state.missing, pending: this.state.pendingAtEnd ?? this.unplayed(),
      unverified, frontierWarnings: this.state.frontierWarnings,
      kitProblem, verified, editNotes, unresolved: problems, omitted,
    }
    const rejectedText = changes.length ? feedback({ ...input, merged: false }).text : undefined
    const { text, branchIssues } = feedback(input)
    const warnings = [...(this.state.stopWarnings ?? []), ...(this.state.casesWarning ? [this.state.casesWarning] : [])]
    const result: ReviewResult = {
      feedbackPath: `records/review-${this.state.date}-r${this.request.round}.md`,
      merged: changes.length > 0, gate: { passed, reasons: problems.map(item => item.message), files: [...new Set(problems.flatMap(item => item.files))] },
      branchIssues,
      ...(kitProblem !== undefined && { notStarted: true }),
      ...(this.state.triageMissing?.length && { triageMissing: this.state.triageMissing }),
      ...(warnings.length && { warnings }),
    }
    writeJSON(localFile(this.reports, 'gate.json'), { ...result.gate, issues: problems, unverified })
    const completion: Completion = { version: 3, result, text, ...(changes.length ? {
      target: after, rejectedText,
    } : {}) }
    if (after?.['checks/base.mjs'] && changes.includes('checks/base.mjs')) {
      completion.installed = installedChecks(this.request.teamDir)
    }
    this.state.completion = completion
    this.save()
    return this.commit(completion)
  }

  private recheck(): Promise<ReviewResult> {
    // Mark this attempt retired before the gate removes its rolled-back journal.
    delete this.state.completion
    this.advance('gate')
    return this.run()
  }

  private publishFeedback(completion: Completion, text: string): string {
    const records = localFile(this.request.workDir, 'records')
    const stem = `review-${this.state.date}-r${this.request.round}`
    const bytes = Buffer.from(text)
    const matches = (name: string) => lstatSync(join(records, name), { throwIfNoEntry: false })?.isFile()
      && readFileSync(localFile(records, name)).equals(bytes)
    if (completion.feedbackTemp) {
      const { path, id } = completion.feedbackTemp
      rmSync(localFile(records, `${path}.${id}.tmp`), { force: true })
      delete completion.feedbackTemp
    }
    if (existsSync(records)) {
      for (const name of readdirSync(records)) {
        if (name.startsWith(stem) && /^(?:-[1-9]\d*)?\.md$/.test(name.slice(stem.length)) && matches(name)) return 'records/' + name
      }
    }
    for (let index = 1; ; index++) {
      const name = `${stem}${index === 1 ? '' : `-${index}`}.md`
      if (lstatSync(join(records, name), { throwIfNoEntry: false })) {
        if (matches(name)) return 'records/' + name
        continue
      }
      const id = randomUUID()
      completion.feedbackTemp = { path: name, id }
      this.save()
      try {
        writeFile(localFile(records, name), bytes, { exclusive: true, temp: localFile(records, `${name}.${id}.tmp`) })
        return 'records/' + name
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
        if (matches(name)) return 'records/' + name
      }
    }
  }

  private readJournal(path: string, completion: Completion): MergeJournal | undefined {
    const invalid = '合并记录缺失或格式无效，请对照 manifest.json、play/ 和 fix/ 核对工作目录'
    let raw: string
    try { raw = readFileSync(path, 'utf8') }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      if (completion.applying || completion.rollbackPending) throw new Error(invalid)
      return undefined
    }
    let journal: MergeJournal
    try { journal = JSON.parse(raw) } catch { throw new Error(invalid) }
    if (!Array.isArray(journal?.operations)) throw new Error(invalid)
    return journal
  }

  private async commit(completion: Completion): Promise<ReviewResult> {
    const { target, oldBase } = completion
    const result = { ...completion.result }
    let { text } = completion
    const world = this.request.workDir
    const ctx = { world, team: this.request.teamDir, play: this.play, fix: completion.version ? this.candidate : this.fix,
      file: localFile(this.control, 'merge.json'), mirror: join(this.dir, 'merge.json'), signal: this.signal }
    if (target) {
      const before = this.state.manifest!
      let journal: MergeJournal | undefined
      let errors: string[] = []
      let pending = false
      try {
        journal = this.readJournal(ctx.file, completion)
        let validate: Manifest | undefined = before
        const install = target['checks/base.mjs'] && before['checks/base.mjs'] !== target['checks/base.mjs']
        if (!journal) {
          if (this.signal.aborted) return this.abortResult()
          if (completion.version !== 3 || (install && !completion.installed)) return this.recheck()
          journal = planMerge(before, target, completion.installed)
          try {
            if (!this.playUnchanged(before)) throw new Error('冻结的快照被改动')
            if (differences(before, inventory(world)).length) throw new Error('审查期间工作目录有变化')
            await executeMerge(ctx, journal, before)
          } catch (error) {
            journal.reason = this.signal.aborted ? '中止' : errorText(error)
            validate = undefined
          }
        } else if (journal.phase === 'applying') {
          // An older plan could overwrite protected files or install only the checker's entry point.
          if (journal.operations.some(op => op.scope === 'world' && protectedFile.test(op.file))) journal.reason ??= '修改越界'
          if (install && !journal.teamChecks) journal.recheck = true
        }
        if (journal.phase !== 'committed') {
          if (completion.rollbackPending || journal.recheck || journal.reason === '修改越界') validate = undefined
          errors = recoverMerge(ctx, journal, oldBase, validate)
          pending = journal.phase === 'rolling-back'
        }
      } catch (error) {
        errors = [errorText(error)]
        pending = retryableIO(error)
      }
      if (errors.length) {
        result.merged = false
        result.mergeError = errors
        result.gate = { passed: false, reasons: ['合并出错'], files: journal?.operations.map(op => op.file) }
        if (pending) {
          result.rollbackPending = true
          completion.rollbackPending = true
          this.save()
        }
      } else if (journal?.phase !== 'committed') {
        if (this.signal.aborted) return this.abortResult()
        if (!completion.rollbackPending && journal?.phase === 'rolled-back' && (journal.reason === '中止' || journal.reason === '修改越界' || journal.recheck)) return this.recheck()
        result.merged = false
        result.gate = { passed: false, reasons: [journal?.reason ?? '合并出错'] }
      }
      if (!result.merged) {
        text = completion.rejectedText ?? '这一轮的修改没有合进来。\n'
        result.branchIssues = {}
        try { writeJSON(localFile(this.dir, 'reports/gate.json'), { ...result.gate, ...(result.mergeError && { mergeError: result.mergeError }) }) }
        catch { /* The outcome and journal are kept in the control directory. */ }
      }
    } else if (this.signal.aborted && !(this.ownerCancelled && result.gate.reasons[0] === '中止')) return this.abortResult()
    if (result.feedbackPath && !result.merged && !result.notStarted && completion.version !== 3) {
      // Old pending completions could embed the draft even in their rollback text.
      this.freezeRecords()
      const { reviewFixer, reviewPlayer } = this.options
      const labels = [reviewFixer, reviewPlayer].flatMap(model => [model.provider, model.model])
      text = feedback({ dir: this.dir, recordsDir: this.recordsDir, names: this.state.players.map(row => row.name),
        branches: [], privateLabels: [...this.privateLabels ?? [], ...labels], merged: false, missing: this.state.missing, pending: this.state.pendingAtEnd ?? this.unplayed(), unverified: [], frontierWarnings: this.state.frontierWarnings }).text
      result.branchIssues = {}
    }
    if (result.feedbackPath) {
      try { result.feedbackPath = this.publishFeedback(completion, text) }
      catch (error) {
        this.state.detail = `写入反馈失败：${errorText(error)}`
        delete result.feedbackPath
      }
    }
    if (result.rollbackPending) return result
    this.state.result = result
    delete this.state.completion
    this.advance('finished')
    if (!result.mergeError) {
      try { this.resetCopy(this.control, this.candidate) } catch { /* Preserve the durable result if cleanup is interrupted. */ }
    }
    return result
  }
}
