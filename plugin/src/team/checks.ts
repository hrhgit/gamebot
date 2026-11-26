/*
 * 运行基础检查、成员检查和规则统计。
 */
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { lstat, mkdir, open, readdir, realpath, rename, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { TeamOptions } from './types.ts'
import type { OutlineGraph } from '../../seed/checks/lib/outlines.mjs'

// Source runs from src/team, and the packaged plugin runs from lib.
const baseFile = fileURLToPath(new URL(import.meta.url.endsWith('.ts') ? '../../seed/checks/base.mjs' : '../seed/checks/base.mjs', import.meta.url))
const examples = join(dirname(baseFile), '..', 'rules', 'base.json')
const reportFile = 'records/checks.md'
const baseGuideFile = 'records/base-checks.md'
const skipped = new Set(['data', 'node_modules', '.git'])
const requiredChecks = ['api', 'grammar', 'replay', 'option_effects', 'distinct_effects', 'rules', 'map', 'kit',
  'consequences', 'outcome_override', 'position', 'starts', 'content', 'option_visibility', 'character_plans', 'outlines']

function enforcedBase(world: string, teamDir: string): string {
  for (const root of [world, teamDir]) {
    const path = join(root, 'checks', 'base.mjs')
    if (lstatSync(path, { throwIfNoEntry: false })?.isFile()) return path
  }
  return baseFile
}

export function baseArgs(script: string, world: string): string[] {
  return [script, '--world', world, '--json', ...(script === baseFile ? [] : ['--example-rules', examples])]
}

interface BaseCheck {
  name: string
  title: string
  ok: boolean
  problems: string[]
  problemItems?: string[]
  observation?: string
  access?: { missing?: string[]; groups: Record<string, Array<{ key: string; sources: Array<{ file: string; id: string; label: string }> }>> }
  total: number
}

interface BaseResult {
  ok: boolean
  contentAuditVersion?: number
  at: string
  checks: BaseCheck[]
  rules: { count: number; counted: number } | { count: null; counted: null }
}

export interface CheckProcess {
  code: number | null
  stdout: string
  stderr: string
  timedOut: boolean
  truncated: boolean
}

export type RunCheckProcess = (args: string[], cwd: string, timeoutMs: number, signal: AbortSignal, base: boolean) => Promise<CheckProcess>

interface MemberCheck {
  file: string
  ok: boolean
  code: number | null
  output: string
  timedOut: boolean
  truncated: boolean
}

export interface CheckResult {
  at: string
  base: BaseResult | null
  baseError: string | null
  members: MemberCheck[]
}

export interface CheckSummary {
  at: string
  passed: number
  total: number
  failed: string[]
  baseError: string | null
  ruleCount: number | null
  counted: number | null
}

type SavedCheck = CheckResult & { notified: string | null }
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'
const dirEntries = (dir: string) => readdir(dir, { withFileTypes: true }).catch(error => { if (missing(error)) return []; throw error })

async function snapshot(root: string, include: (path: string) => boolean = () => true): Promise<Map<string, number>> {
  const files = new Map<string, number>()
  async function visit(folder: string) {
    for (const entry of await dirEntries(join(root, folder))) {
      const path = folder ? `${folder}/${entry.name}` : entry.name
      if (!include(path)) continue
      if (entry.isDirectory() && !skipped.has(entry.name.toLowerCase())) await visit(path)
      if (!entry.isFile() || [reportFile, baseGuideFile].includes(path.toLowerCase())) continue
      const stat = await lstat(join(root, path)).catch(error => { if (missing(error)) return null; throw error })
      if (stat?.isFile()) files.set(path, stat.mtimeMs)
    }
  }
  await visit('')
  return files
}

/** A digest of every file's path and modification time in the work directory, without the generated report. */
export async function workFingerprint(root: string): Promise<string> {
  const files = [...(await snapshot(root)).entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  return createHash('sha256').update(JSON.stringify(files)).digest('hex')
}

/** Check gameplay and outlines. Generated reports and collaboration-only notes cannot change replay. */
export async function productionFingerprint(root: string, teamDir: string, omit?: ReadonlySet<string>): Promise<string> {
  return (await productionVersions(root, teamDir))(omit)
}

export async function productionVersions(root: string, teamDir: string): Promise<(omit?: ReadonlySet<string>) => string> {
  const team = teamDir.replaceAll('\\', '/').toLowerCase()
  const world = root.replaceAll('\\', '/').replace(/\/$/, '').toLowerCase()
  const child = team.startsWith(world + '/') ? team.slice(world.length + 1) : undefined
  const files = await snapshot(root, path => {
    const name = path.toLowerCase()
    return name !== child && !/^records\/(?:reviews|decisions|journal)(?:\/|$)/.test(name) &&
      !/^records\/(?:review-.*\.md|rulings(?:\.md|\.meta\.json)|index\.md|branches\.md|branch-blocks\.json)$/.test(name)
  })
  const ordered = [...files.entries()].sort(([a], [b]) => a.localeCompare(b))
  return omit => createHash('sha256').update(JSON.stringify(omit ? ordered.filter(([path]) => !omit.has(path.toLowerCase())) : ordered)).digest('hex')
}

function validCheck(check: BaseCheck): boolean {
  return typeof check?.name === 'string' && check.name.length > 0
    && typeof check.ok === 'boolean' && typeof check.title === 'string' && Number.isSafeInteger(check.total)
    && (check.observation === undefined || typeof check.observation === 'string')
    && (check.problemItems === undefined || (Array.isArray(check.problemItems) && check.problemItems.every(text => typeof text === 'string')))
    && Array.isArray(check.problems) && check.problems.every(text => typeof text === 'string')
}

export function baseResult(process: CheckProcess): BaseResult | null {
  if (process.code !== 0 || process.truncated || process.timedOut) return null
  try {
    const result = JSON.parse(process.stdout) as BaseResult
    const names = new Set(result.checks.map(check => check.name))
    if (names.size !== result.checks.length || !result.checks.every(validCheck)) return null
    if (!names.has('rules')) result.rules ??= { count: null, counted: null }
    return validRuleCounts(result.rules) ? result : null
  } catch { return null }
}

export async function runBase(run: RunCheckProcess, script: string, world: string, signal: AbortSignal) {
  const execution = await run(baseArgs(script, world), world, 130_000, signal, true)
  const base = baseResult(execution)
  if (!base) return { execution, base }
  const missing = requiredChecks.filter(name => !base.checks.some(row => row.name === name))
  const upgrade = script !== baseFile && base.contentAuditVersion !== 2
  if (missing.length || upgrade) {
    if (script === baseFile) return { execution, base: null }
    signal.throwIfAborted()
    const extra = await run(baseArgs(baseFile, world), world, 130_000, signal, true)
    const bundled = baseResult(extra)
    if (!bundled) return { execution: extra, base: null }
    const additions = missing.map(name => bundled.checks.find(row => row.name === name))
    if (!additions.every((row): row is BaseCheck => !!row && validCheck(row))) return { execution: extra, base: null }
    base.checks.push(...additions)
    if (upgrade) for (const name of ['option_effects', 'distinct_effects']) {
      const current = base.checks.find(row => row.name === name)
      const latest = bundled.checks.find(row => row.name === name)
      if (!current || !latest || current === latest) continue
      const problems = [...new Set([...current.problems, ...latest.problems])]
      Object.assign(current, { ok: current.ok && latest.ok, problems, total: Math.max(current.total, latest.total, problems.length),
        observation: latest.observation ?? current.observation })
    }
    if (missing.includes('rules')) base.rules = bundled.rules
  }
  base.ok = base.checks.every(check => check.ok)
  return { execution, base }
}

function validRuleCounts({ count, counted }: BaseResult['rules']): boolean {
  return (count === null && counted === null) || (count !== null && counted !== null
    && Number.isSafeInteger(count) && Number.isSafeInteger(counted) && counted >= 0 && counted <= count)
}

export function summarizeChecks(result: CheckResult): CheckSummary {
  const checks = result.base?.checks ?? []
  return {
    at: result.at, passed: checks.filter(check => check.ok).length, total: result.base?.checks.length ?? requiredChecks.length, failed: checks.filter(check => !check.ok).map(check => check.title),
    baseError: result.baseError, ruleCount: result.base?.rules.count ?? null, counted: result.base?.rules.counted ?? null,
  }
}

function failureFingerprint(result: CheckResult): string | null {
  const base = result.base?.checks.filter(check => !check.ok) ?? []
  const members = result.members.filter(check => !check.ok)
  if (!result.baseError && !base.length && !members.length) return null
  return createHash('sha256').update(JSON.stringify([
    result.baseError,
    result.base ? base.map(check => [check.name, check.total, [...check.problems].sort()]) : undefined,
    members.map(check => [check.file, check.ok, check.code]),
  ])).digest('hex')
}

function markdown(result: CheckResult): string {
  const lines = ['<!-- 自动生成，改了会被覆盖 -->', '# 检查结果', '', '基础检查的格式和用法见 [base-checks.md](base-checks.md)。', '', `检查时间（UTC） ${result.at}`, '', '## 基础检查', '']
  if (result.baseError) lines.push(result.baseError)
  for (const check of result.base?.checks ?? []) {
    lines.push(`### ${check.ok ? '通过' : '未通过'} · ${check.title}`, '')
    if (check.observation) lines.push(check.observation, '')
    if (check.name === 'content' && check.access?.groups) {
      for (const [owner, rows] of Object.entries(check.access.groups)) {
        lines.push(`#### ${owner} 写了但未发现读取的记号`, '')
        for (const row of rows) lines.push(`- ${row.key} · ${row.sources.map(source => `${source.file} · ${source.label}（${source.id}）`).join('；')}`)
        lines.push('')
      }
      for (const issue of check.access.missing ?? []) if (!check.problems.includes(issue)) lines.push(`- ${issue}（待补）`)
    }
    const shown = check.problems.slice(0, 20)
    for (const problem of shown) lines.push(`- ${problem.length > 1000 ? problem.slice(0, 1000) + '…' : problem}`)
    if (check.total > shown.length) lines.push(`- 另有 ${check.total - shown.length} 条问题`)
    if (!check.ok) lines.push('')
  }
  lines.push(`规则条数：${result.base?.rules.count ?? '未取得'}`, '', '## 成员的检查', '')
  if (!result.members.length) lines.push('没有成员检查。')
  for (const check of result.members) {
    lines.push(`### ${check.ok ? '通过' : '未通过'} · ${check.file}`, '')
    lines.push(`退出码：${check.code ?? '无'}${check.timedOut ? '（超时）' : ''}`, '')
    if (check.output) {
      const fence = '~'.repeat(Math.max(3, ...Array.from(check.output.matchAll(/~+/g), match => match[0].length + 1)))
      lines.push(fence, check.output, fence, '')
    }
    if (check.truncated) lines.push('输出已截断。', '')
  }
  return `${lines.join('\n')}\n`
}

async function replace(file: string, text: string): Promise<void> {
  const temp = `${file}.${randomUUID()}.tmp`
  const handle = await open(temp, 'wx')
  try {
    try { await handle.writeFile(text) } finally { await handle.close() }
    await rename(temp, file)
  } finally { await unlink(temp).catch(error => { if (!missing(error)) throw error }) }
}

export class TeamChecks {
  private saved: SavedCheck | undefined
  private active: { promise: Promise<void>; abort: AbortController } | undefined
  private disposed = false
  error: string | null = null

  constructor(options: TeamOptions, runProcess: RunCheckProcess) {
    this.options = options
    this.runProcess = runProcess
    try { this.saved = JSON.parse(readFileSync(this.statePath, 'utf8')) as SavedCheck } catch { /* No previous run. */ }
  }

  private readonly options: TeamOptions
  private readonly runProcess: RunCheckProcess
  private get statePath(): string { return join(this.options.dir, 'checks.json') }
  get running(): boolean { return this.active !== undefined }
  get summary(): CheckSummary | null { return this.saved ? summarizeChecks(this.saved) : null }
  memberReport(): string {
    if (this.error) return this.error
    const summary = this.summary
    if (!summary || !this.saved) return '这次检查没有结果。'
    const members = this.saved.members
    const failed = members.filter(row => !row.ok)
    return [summary.baseError ?? `基础检查 ${summary.passed}/${summary.total} 项通过。`,
      ...(summary.failed.length ? [`未通过 ${summary.failed.join('、')}。`] : []),
      `成员检查 ${members.length - failed.length}/${members.length} 项通过。`,
      ...(failed.length ? [`未通过 ${failed.slice(0, 10).map(row => row.file).join('、')}${failed.length > 10 ? '等' : ''}。`] : []),
      `详细结果和脚本输出见 ${reportFile}。`].join('\n')
  }
  async outlineGraph(signal: AbortSignal): Promise<OutlineGraph | undefined> {
    const world = this.options.workDir
    const result = await this.runProcess([...baseArgs(baseFile, world), '--content-only'], world, 16_000, signal, true)
    if (result.code !== 0 || result.truncated || result.timedOut) return
    try {
      const graph = JSON.parse(result.stdout) as OutlineGraph | null
      if (Array.isArray(graph?.blocks) && Array.isArray(graph.dependencies)) return graph
    } catch { /* Keep the last graph while the world is being edited. */ }
  }
  async whenIdle(): Promise<void> { await this.active?.promise.catch(() => {}) }

  async countRules(signal: AbortSignal): Promise<number | null> {
    const { workDir } = this.options
    try {
      // Use the bundled checker because installed review revisions may predate this option.
      const result = await this.runProcess([...baseArgs(baseFile, workDir), '--rules-only'], workDir, 15_000, signal, true)
      if (result.code !== 0 || result.truncated || result.timedOut) return null
      const rules = JSON.parse(result.stdout) as BaseResult['rules']
      return validRuleCounts(rules) ? rules.counted : null
    } catch { return null }
  }

  cancel(): void { this.active?.abort.abort() }

  dispose(): void {
    this.disposed = true
    this.active?.abort.abort()
  }

  run(current: () => boolean, complete: (result: CheckResult, shouldNotify: boolean) => boolean): Promise<void> {
    if (this.disposed || !current()) return Promise.resolve()
    if (this.active) {
      if (this.active.abort.signal.aborted) return this.active.promise.catch(() => {}).then(() => this.run(current, complete))
      return this.active.promise
    }
    const abort = new AbortController()
    const job = { abort, promise: Promise.resolve() }
    this.active = job
    this.error = null
    job.promise = (async () => {
      const { workDir } = this.options
      const signal = abort.signal
      signal.throwIfAborted()
      if (!current()) return
      const report = join(workDir, reportFile)
      await mkdir(dirname(report), { recursive: true })
      if (await realpath(dirname(report)) !== join(await realpath(workDir), 'records')) throw new Error('检查报告目录指向其他位置')
      const seedGuide = readFileSync(join(dirname(baseFile), 'README.md'), 'utf8')
      const headings = /^## (?:基础检查|共用检查工具|内容清单)[^\n]*\r?\n[\s\S]*?(?=^## |(?![\s\S]))/gm
      const guide = [...seedGuide.matchAll(headings)].map(match => match[0].trimEnd()).join('\n\n')
      signal.throwIfAborted()
      await replace(join(workDir, baseGuideFile),
        `<!-- 这份由运行环境生成，改了也会被覆盖；你们自己的检查说明写在 checks/README.md -->\n\n${guide}\n`)
      signal.throwIfAborted()
      const at = new Date().toISOString()
      let base: BaseResult | null = null
      let baseError: string | null = null
      try {
        const checked = await runBase(this.runProcess, enforcedBase(workDir, this.options.dir), workDir, signal)
        base = checked.base
        if (!base) baseError = checked.execution.timedOut ? '基础检查运行超时' : '基础检查未返回完整结果'
      } catch { baseError = '无法在工作目录沙箱内运行基础检查' }
      const members: MemberCheck[] = []
      const checksDir = join(workDir, 'checks')
      const stat = await lstat(checksDir).catch(error => { if (missing(error)) return null; throw error })
      const entries = stat?.isDirectory() ? await dirEntries(checksDir) : []
      for (const file of entries.filter(entry => entry.isFile() && entry.name.endsWith('.mjs') && entry.name !== 'base.mjs').map(entry => entry.name).sort()) {
        signal.throwIfAborted()
        try {
          const execution = await this.runProcess([join(checksDir, file)], workDir, 60_000, signal, false)
          const { code, timedOut, truncated, stdout, stderr } = execution
          const output = stdout && stderr && !stdout.endsWith('\n') ? `${stdout}\n${stderr}` : stdout + stderr
          members.push({ file, code, timedOut, truncated, ok: code === 0 && !timedOut, output })
        } catch {
          members.push({ file, code: null, timedOut: false, truncated: false, ok: false, output: '无法在工作目录沙箱内运行此检查' })
        }
      }
      const result = { at, base, baseError, members }
      const signature = failureFingerprint(result)
      const kept = this.saved?.notified ?? null
      signal.throwIfAborted()
      await replace(report, markdown(result))
      signal.throwIfAborted()
      const next = { ...result, notified: signature === null ? null : kept }
      await replace(this.statePath, JSON.stringify(next, null, 2))
      signal.throwIfAborted()
      this.saved = next
      signal.throwIfAborted()
      if (!current()) return
      if (complete(result, signature !== null && kept !== signature)) {
        next.notified = signature
        await replace(this.statePath, JSON.stringify(next, null, 2))
      }
    })().catch(error => {
      if (abort.signal.aborted) return
      this.error = '保存或扫描检查结果失败，详见运行记录。'
      throw error
    }).finally(() => { this.active = undefined })
    return job.promise
  }
}
