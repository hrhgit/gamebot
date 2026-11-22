import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, unlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { CheckProcess, RunCheckProcess } from '../team/checks.ts'
import type { ReviewRequest, ReviewResult, ReviewRunner } from '../team/types.ts'
import { feedback, issues } from './feedback.ts'
import { applyFiles, BENCH_DIR, copyFiles, differences, inside, inventory, localFile, readJSON, readText, removeDeadLock, writeFile, writeJSON, type Manifest } from './files.ts'
import { processOutput, ReviewGate, succeeded, type GateIssue, type Verification } from './gate.ts'
import { continuePlayer, finishFix, fixerPrompt, newIssues, playerPrompt, regressions, type PlayerStart } from './prompts.ts'
import type { ReviewHost, ReviewOptions, ReviewProgress, ReviewSession } from './types.ts'

type AssignedStart = PlayerStart & { retry?: number }
interface Player {
  name: string
  start: AssignedStart
  phase: 'pending' | 'working' | 'done' | 'failed' | 'stopped'
  session?: string
  reminder: number
  message?: string
  touched: number
  error?: string
}
interface Fixer {
  phase: ReviewProgress['fixer']
  session?: string
  message?: string
  lastMessage?: string
  error?: string
}
interface Completion {
  result: ReviewResult
  text: string
  target?: Manifest
  oldBase?: string | null
  applying?: boolean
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
  notifiedIssues: string[]
  frontier: string[]
  missing: string[]
  started?: number
  end?: '清单已空' | '达到派发上限' | '达到时间上限'
  repairSent?: boolean
  completion?: Completion
  result?: ReviewResult
  detail?: string
}
type StageEntry = { stage: string; status: string; file?: string; target?: string }
type StageReport = { stages: StageEntry[]; ending?: { status: string }; starts?: StageEntry[] }

export interface ReviewServices {
  host: ReviewHost
  check: RunCheckProcess
  run?: RunCheckProcess
  selftest?(args: string[], cwd: string, reports: string, signal: AbortSignal): Promise<CheckProcess>
  privateLabels?: string[] | (() => Promise<string[]>)
  pollMs?: number
}

const idleLimit = 15 * 60_000
const localDate = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-')
const errorText = (error: unknown): string => error instanceof Error ? error.message : String(error)
const failure = (...reasons: string[]): ReviewResult => ({ merged: false, gate: { passed: false, reasons }, branchIssues: {} })
const activePlayer = ({ phase }: Player) => phase === 'pending' || phase === 'working'

export function createReviewRunner(options: ReviewOptions, services: ReviewServices): ReviewRunner {
  const active = new Set<string>()
  return async request => {
    const dir = resolve(request.teamDir, 'review', `r${request.round}`)
    if (active.has(dir)) throw new Error('这一轮已经在运行')
    active.add(dir)
    try { return await new Round(dir, request, options, services).run() }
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
  readonly state: State
  private readonly attached = new Set<string>()
  private privateLabels: string[] = []
  private saved?: string

  constructor(dir: string, request: ReviewRequest, options: ReviewOptions, services: ReviewServices) {
    this.dir = dir
    this.request = request
    this.options = options
    this.services = services
    const work = realpathSync(request.workDir)
    const teamRoot = realpathSync(request.teamDir)
    if (inside(work, teamRoot) || inside(dir, work)) throw new Error('工作目录和审查轮目录不能重叠')
    localFile(teamRoot, dir)
    this.play = localFile(dir, 'play')
    this.fix = localFile(dir, 'fix')
    this.reports = localFile(dir, 'reports')
    this.file = localFile(dir, 'state.json')
    const existing = readJSON<State>(this.file)
    if ((!existing && existsSync(this.file)) || (existing && existing.version !== 1)) throw new Error('审查轮状态格式无效')
    this.state = existing ?? {
      version: 1, phase: 'snapshot', date: localDate(new Date()), seeds: [], retries: [], players: [],
      fixer: { phase: 'waiting' }, notifiedIssues: [], frontier: [], missing: [],
    }
  }

  private get signal(): AbortSignal { return this.request.signal }
  private get host(): ReviewHost { return this.services.host }
  private get command(): RunCheckProcess { return this.services.run ?? this.services.check }

  private save(): void {
    const content = JSON.stringify(this.state, null, 2) + '\n'
    if (content !== this.saved) {
      writeFile(this.file, content)
      this.saved = content
    }
    this.request.progress?.({
      round: this.request.round, phase: this.state.phase,
      playersRunning: this.state.players.filter(row => row.phase === 'working').length,
      playersFinished: this.state.players.filter(row => !activePlayer(row)).length,
      branchesPending: this.state.frontier.length,
      issues: this.records().length, fixer: this.state.fixer.phase, detail: this.state.detail,
    })
  }

  private advance(phase: ReviewProgress['phase']): void {
    this.state.phase = phase
    this.save()
  }

  async run(): Promise<ReviewResult> {
    try {
      for (const path of [this.reports, localFile(this.dir, 'sol'), localFile(this.dir, 'players')]) mkdirSync(path, { recursive: true })
      this.signal.throwIfAborted()
      if (this.state.result) { this.save(); return this.state.result }
      if (this.state.completion) return this.commit(this.state.completion)
      const configured = this.services.privateLabels
      this.privateLabels = typeof configured === 'function' ? await configured() : configured ?? []
      if (this.state.phase === 'snapshot') {
        const result = await this.prepare()
        if (result) return result
      }
      if (this.state.phase === 'stages') await this.stages()
      if (this.state.phase === 'playing') await this.playtest()
      if (this.state.phase === 'fixing') await this.fixIssues()
      return await this.gate()
    } catch (error) {
      await this.stopSessions()
      if (this.signal.aborted) return failure('中止')
      const reason = errorText(error)
      this.state.detail = reason
      this.save()
      return this.complete([{ message: reason, files: [] }], [], false)
    }
  }

  private async prepare(): Promise<ReviewResult | undefined> {
    this.save()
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
      return this.complete([{ message: reason, files: ['checks/kit/selftest.mjs'] }], [], false, output)
    }
    const [fixer, player] = await Promise.all([this.host.hasModel(this.options.reviewFixer), this.host.hasModel(this.options.reviewPlayer)])
    this.signal.throwIfAborted()
    if (!fixer || !player) {
      const reason = `dsh 找不到配置的${[...(!fixer ? ['修复者'] : []), ...(!player ? ['试玩者'] : [])].join('和')}模型`
      this.state.detail = reason
      this.state.result = failure(reason)
      this.advance('finished')
      return this.state.result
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
    await this.stageReport(worst, 'fail-all.txt', ['--fail-all', '--from-stages', normalFile], '未能完成卡死检查')
    const report = readText(localFile(this.reports, 'fail-all.txt')).split(/\r?\n/)
    this.state.missing = report.filter(line => / · 未找到/.test(line))
    this.state.seeds = [
      ...[0, 1, 2].map((index): PlayerStart => ({ kind: 'experience', index })),
      ...stages.stages.flatMap((row): PlayerStart[] => row.status === '找到' && row.file
        ? [{ kind: 'stage', stage: row.stage, file: localFile(normal, row.file) }] : []),
    ]
    this.state.fixer.message = fixerPrompt(this.dir)
    this.advance('playing')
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
      ...(!fixer && { playMode: start?.kind === 'experience' ? 'experience' : 'inspect' }),
    }
  }

  private async attach(row: Pick<Player, 'session' | 'message'>, name: string, signal: AbortSignal): Promise<string> {
    const spec = this.spec(name)
    signal.throwIfAborted()
    if (!row.session) {
      row.session = await this.host.create(spec, signal)
      this.attached.add(row.session)
      this.save()
    } else if (!this.attached.has(row.session)) {
      if (!await this.host.restore(row.session, spec, signal)) throw new Error('找不到会话')
      this.attached.add(row.session)
    }
    if (row.message !== undefined) {
      await this.host.send(row.session, row.message, signal)
      signal.throwIfAborted()
      delete row.message
      this.save()
    }
    return row.session
  }

  private records() {
    const records = issues(this.dir, this.state.players.map(row => row.name))
    return [...new Map(records.map(row => [row.entry.id, row])).values()]
  }

  private notifyIssues(): boolean {
    const known = new Set(this.state.notifiedIssues)
    const records = this.records()
    const fresh = records.filter(row => !known.has(row.entry.id))
    if (fresh.length >= 10 && this.state.fixer.phase !== 'failed' && !this.state.fixer.message) {
      const batch = fresh.slice(0, 10)
      this.state.notifiedIssues.push(...batch.map(row => row.entry.id))
      this.state.fixer.message = newIssues(batch.length, [...new Set(batch.map(row => `players/${row.name}/`))])
      this.save()
      return true
    }
    return false
  }

  private async playtest(): Promise<void> {
    // The first fixer turn may finish early. Later messages wake the same conversation.
    await this.tickFixer(false)
    this.state.started ??= Date.now()
    this.save()
    const due = this.state.started + this.options.reviewMaxHours * 3_600_000
    const time = AbortSignal.timeout(Math.max(1, Math.min(2_147_483_647, Math.ceil(due - Date.now()))))
    const signal = AbortSignal.any([time, this.signal])
    if (!this.state.end) {
      try { await this.playLoop(signal, due) }
      catch (error) {
        this.signal.throwIfAborted()
        if (!time.aborted) throw error
        this.state.end = '达到时间上限'
      }
    }
    this.save()
    await this.stopPlayers()
    await this.updateFrontier(this.signal)
    await this.tickFixer(false)
    while (this.notifyIssues()) await this.tickFixer(false)
    if (this.state.fixer.phase !== 'failed') this.state.fixer.message = finishFix(this.records().length)
    this.advance('fixing')
  }

  private async playLoop(signal: AbortSignal, due: number): Promise<void> {
    // On resume, inspect completed sessions before dispatching more work.
    await this.updateFrontier(signal)
    while (!this.state.end) {
      signal.throwIfAborted()
      if (Date.now() >= due) { this.state.end = '达到时间上限'; break }
      this.notifyIssues()
      await this.tickFixer(false, signal)
      for (const row of this.state.players.filter(activePlayer)) await this.tickPlayer(row, signal)
      if (this.state.players.length >= this.options.reviewMaxPlayers) { this.state.end = '达到派发上限'; break }
      while (this.state.players.filter(activePlayer).length < this.options.reviewParallel) {
        signal.throwIfAborted()
        const seed = this.state.seeds.shift() ?? this.state.retries.shift()
        const next = seed ?? this.nextBranch()
        if (!next) break
        const row: Player = {
          name: `p${String(this.state.players.length + 1).padStart(2, '0')}`,
          start: next, phase: 'pending', reminder: 0, touched: Date.now(),
        }
        this.state.players.push(row)
        this.save()
        await this.tickPlayer(row, signal, true)
        if (next.kind === 'branch' && row.phase === 'working') this.state.frontier = this.state.frontier.filter(line => !line.startsWith(`${next.id} ·`))
        if (this.state.players.length >= this.options.reviewMaxPlayers) { this.state.end = '达到派发上限'; break }
      }
      if (!this.state.end && !this.state.players.some(activePlayer) && !this.state.seeds.length && !this.state.retries.length && !this.nextBranch()) {
        this.state.end = '清单已空'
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

  private async updateFrontier(signal: AbortSignal): Promise<void> {
    const result = await this.bench('frontier', ['--round', this.dir], 'frontier.txt', signal)
    if (!succeeded(result)) throw new Error('无法读取待派分支清单')
    this.state.frontier = result.stdout.split(/\r?\n/).filter(line => /^F[\da-f]+ ·/i.test(line))
    this.save()
  }

  private async preparePlayer(row: Player, signal: AbortSignal): Promise<void> {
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
      if (!succeeded(result)) throw new Error('无法派发分支')
    }
    mkdirSync(dir, { recursive: true })
    row.message = playerPrompt(dir, this.play, row.start, this.options.reviewPlayerBudget)
    row.phase = 'working'
    this.save()
  }

  private async tickPlayer(row: Player, signal: AbortSignal, newPlayer = false): Promise<void> {
    const dir = this.spec(row.name).dir
    try {
      if (row.phase === 'pending') await this.preparePlayer(row, signal)
      const session = await this.attach(row, row.name, signal)
      if (newPlayer) return
      const turn = this.host.turn(session)
      if (turn.status === 'failed') throw new Error(turn.error)
      const file = localFile(dir, 'session.json')
      const played = readJSON<{ interactions?: number; steps?: unknown[]; ending?: unknown; done?: boolean }>(file)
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
      const count = played?.interactions ?? 0
      if (summary && (count >= this.options.reviewPlayerBudget || ending || stuck || row.reminder === 3)) row.phase = 'done'
      else if (row.reminder === 3) {
        row.phase = 'failed'
        row.error = '多次叫起后仍未写总结'
      } else {
        row.reminder++
        // “note done” closes the bench session. A reminder lets this player continue the same route.
        if (played?.done) writeJSON(file, { ...played, done: false })
        row.message = continuePlayer(!summary ? '还没写总结' : `互动只有 ${count} 次，要满 ${this.options.reviewPlayerBudget} 次`)
        row.touched = Date.now()
        this.save()
        await this.attach(row, row.name, signal)
        return
      }
      this.save()
    } catch (error) {
      if (signal.aborted) throw error
      if (row.session) await this.host.stop(row.session)
      row.phase = 'failed'
      row.error = errorText(error)
      if (!row.start.retry) {
        const start = { ...row.start, retry: 1 } as AssignedStart
        if (start.kind === 'branch') {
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
    await this.updateFrontier(signal)
  }

  private async tickFixer(final: boolean, signal = this.signal): Promise<void> {
    const fixer = this.state.fixer
    if (fixer.phase === 'failed' || (fixer.phase === 'done' && !fixer.message)) return
    try {
      const reattached = fixer.session && !this.attached.has(fixer.session)
      const resend = reattached && fixer.phase === 'working' && !fixer.message ? fixer.lastMessage : undefined
      if (fixer.message) fixer.lastMessage = fixer.message
      const session = await this.attach(fixer, 'sol', signal)
      let turn = this.host.turn(session)
      if (resend && turn.status === 'idle') {
        fixer.message = resend
        this.save()
        await this.attach(fixer, 'sol', signal)
        turn = this.host.turn(session)
      }
      if (turn.status === 'failed') throw new Error(turn.error)
      if (turn.status === 'working' && turn.activity && Date.now() - turn.activity >= idleLimit) throw new Error('会话长时间没有动静')
      fixer.phase = turn.status === 'working' ? 'working' : final ? 'done' : 'waiting'
    } catch (error) {
      if (signal.aborted) throw error
      if (fixer.session) await this.host.stop(fixer.session)
      fixer.phase = 'failed'
      fixer.error = errorText(error)
      this.state.detail = '修复者会话失败'
    }
    this.save()
  }

  private async fixIssues(): Promise<Fixer['phase']> {
    while (this.state.fixer.phase !== 'done' && this.state.fixer.phase !== 'failed') {
      this.signal.throwIfAborted()
      await this.tickFixer(true)
      if (this.state.fixer.phase === 'working') await wait(this.services.pollMs ?? 250, undefined, { signal: this.signal })
    }
    this.advance('gate')
    return this.state.fixer.phase
  }

  private async stopPlayers(): Promise<void> {
    for (const row of this.state.players.filter(activePlayer)) {
      if (row.session) await this.host.stop(row.session)
      row.phase = 'stopped'
      this.save()
    }
  }

  private async stopSessions(): Promise<void> {
    const ids = [this.state.fixer.session, ...this.state.players.filter(activePlayer).map(row => row.session)]
    await Promise.allSettled(ids.flatMap(id => id ? [this.host.stop(id)] : []))
  }

  private async gate(): Promise<ReviewResult> {
    this.signal.throwIfAborted()
    if (this.state.fixer.phase === 'failed' || !readText(localFile(this.dir, 'sol/feedback.md')).trim()) {
      if (this.state.fixer.phase !== 'failed') {
        this.state.fixer.phase = 'failed'
        this.state.detail = '修复者没有写反馈草稿'
      }
      if (this.state.fixer.session) await this.host.stop(this.state.fixer.session)
      return this.complete([{ message: '修复者会话失败', files: [] }], [], false)
    }
    const gate = new ReviewGate(this.dir, this.reports, this.play, this.fix, this.request.teamDir,
      this.services.check, this.command, this.signal)
    let worse = await gate.compare()
    if (worse.length && !this.state.repairSent) {
      this.state.repairSent = true
      this.state.fixer.phase = 'waiting'
      this.state.fixer.message = regressions(worse.map(row => `- ${row.name}\n${row.output.split(/\r?\n/).slice(-5).join('\n')}`))
      this.advance('fixing')
      if (await this.fixIssues() !== 'done') return this.complete([{ message: '修复者会话失败', files: [] }], [], false)
      worse = await gate.compare()
    }
    if (this.state.fixer.session) await this.host.stop(this.state.fixer.session)
    const problems: GateIssue[] = worse.map(row => ({ message: `${row.name} 从通过变为不通过`, files: [row.name.startsWith('checks/') ? row.name : 'checks/base.mjs'] }))
    const before = this.state.manifest!
    if (differences(before, inventory(this.play)).length) {
      return this.complete([{ message: '冻结快照有变化', files: [] }], [], false)
    }
    const after = inventory(this.fix)
    problems.push(...await gate.guard(before, after))
    const verification = await gate.verify()
    problems.push(...verification.problems)
    this.signal.throwIfAborted()
    const changed = differences(before, inventory(this.request.workDir))
    if (changed.length) problems.push({ message: '审查期间工作目录有变化', files: changed })
    if (differences(after, inventory(this.fix)).length) problems.push({ message: '关口期间修订副本有变化', files: [] })
    return this.complete(problems, verification.unverified, true, undefined, after)
  }

  private complete(problems: GateIssue[], unverified: Verification[], useDraft: boolean, kitProblem?: string, after?: Manifest): ReviewResult {
    this.signal.throwIfAborted()
    const passed = problems.length === 0 && !!after
    const { text, branchIssues } = feedback({
      dir: this.dir, names: this.state.players.map(row => row.name), branches: this.request.branches.map(branch => branch.id),
      privateLabels: [...this.privateLabels, ...[this.options.reviewFixer, this.options.reviewPlayer].flatMap(model => [model.provider, model.model])],
      passed, useDraft, missing: this.state.missing,
      pending: this.state.end && this.state.end !== '清单已空' ? this.state.frontier : [],
      unverified, kitProblem,
    })
    const changes = passed ? differences(this.state.manifest!, after!) : []
    const result: ReviewResult = {
      feedbackPath: `records/review-${this.state.date}-r${this.request.round}.md`,
      merged: changes.length > 0, gate: { passed, reasons: problems.map(item => item.message), files: [...new Set(problems.flatMap(item => item.files))] },
      branchIssues,
    }
    writeJSON(localFile(this.reports, 'gate.json'), { ...result.gate, issues: problems, unverified })
    const completion: Completion = { result, text, ...(changes.length ? { target: after } : {}) }
    if (changes.includes('checks/base.mjs')) {
      const base = localFile(this.request.teamDir, 'checks/base.mjs')
      completion.oldBase = existsSync(base) ? readFileSync(base, 'utf8') : null
    }
    this.state.completion = completion
    this.save()
    return this.commit(completion)
  }

  private commit(completion: Completion): ReviewResult {
    // Commit synchronously after the last signal and checksum check. Only files in the approved diff change.
    this.signal.throwIfAborted()
    const { result, text, target, oldBase, applying } = completion
    const world = this.request.workDir
    const destination = localFile(world, result.feedbackPath!)
    if (target) {
      const before = this.state.manifest!
      const changes = differences(before, target)
      const current = inventory(world)
      // A previous process may have stopped between atomic file replacements.
      for (const path of new Set([...Object.keys(before), ...Object.keys(current), ...Object.keys(target)])) {
        if (applying && path === result.feedbackPath && existsSync(destination) && readText(destination) === text) continue
        if (current[path] !== before[path] && !(applying && current[path] === target[path])) throw new Error('审查期间工作目录有变化')
      }
      if (differences(target, inventory(this.fix)).length) throw new Error('合并前修订副本有变化')
      completion.applying = true
      this.save()
      this.signal.throwIfAborted()
      try {
        applyFiles(this.fix, world, changes, target)
        if (oldBase !== undefined) writeFile(localFile(this.request.teamDir, 'checks/base.mjs'), readFileSync(localFile(this.fix, 'checks/base.mjs')))
        writeFile(destination, text)
      } catch (error) {
        applyFiles(this.play, world, changes, before)
        if (oldBase !== undefined) {
          const base = localFile(this.request.teamDir, 'checks/base.mjs')
          if (oldBase === null) { if (existsSync(base)) unlinkSync(base) }
          else writeFile(base, oldBase)
        }
        throw error
      }
    } else writeFile(destination, text)
    this.state.result = result
    delete this.state.completion
    this.advance('finished')
    return result
  }
}
