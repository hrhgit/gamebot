import { copyFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { baseArgs, baseResult, enforcedBase, type CheckProcess, type RunCheckProcess } from '../team/checks.ts'
import { BENCH_DIR, copyFiles, differences, inventory, localFile, readJSON, removeDeadLock, scratch, writeJSON, type Manifest } from './files.ts'

export interface CheckRow { name: string; baseItem?: string; ok: boolean; output: string }
export interface Verification { id: string; title?: string; status: string; reason?: string }
export interface FixedIssue { id: string; summary?: string; files?: string[] }
export interface GateIssue { message: string; files: string[] }
interface GuardReport {
  text: { changed: Array<{ file: string }>; added: Array<{ file: string }>; unpaired?: Array<{ file: string }> }
  generation: { differences: Array<{ file: string }> }
}

export function processOutput(result: CheckProcess): string {
  return [result.stdout.trim(), result.stderr.trim(), result.timedOut ? '运行超时' : '', result.truncated ? '输出被截断' : '']
    .filter(Boolean).join('\n')
}

export const succeeded = (result: CheckProcess): boolean => result.code === 0 && !result.timedOut && !result.truncated
const benchCommand = (script: string) => join(BENCH_DIR, script + '.mjs')
const authorCheck = (file: string) => /^checks\/[^/]+\.mjs$/.test(file) && file !== 'checks/base.mjs'
const protectedFile = /^(?:direction\.md|records|data\/light)(?:\/|$)/i

export class ReviewGate {
  readonly dir: string
  readonly reports: string
  readonly play: string
  readonly fix: string
  readonly teamDir: string
  readonly check: RunCheckProcess
  readonly run: RunCheckProcess
  readonly signal: AbortSignal
  readonly editNotes: string[] = []

  constructor(
    dir: string, reports: string, play: string, fix: string,
    teamDir: string, check: RunCheckProcess, run: RunCheckProcess, signal: AbortSignal,
  ) {
    this.dir = dir
    this.reports = reports
    this.play = play
    this.fix = fix
    this.teamDir = teamDir
    this.check = check
    this.run = run
    this.signal = signal
  }

  async compare(): Promise<CheckRow[]> {
    const path = 'checks/base.mjs'
    const beforeHash = inventory(this.play)[path]
    const afterHash = inventory(this.fix)[path]
    const base = afterHash && beforeHash !== afterHash ? localFile(this.fix, path) : enforcedBase(this.teamDir)
    const [before, after] = await Promise.all([this.checks(this.play, base), this.checks(this.fix, base)])
    writeJSON(join(this.reports, 'checks-play.json'), before)
    writeJSON(join(this.reports, 'checks-fix.json'), after)
    const next = new Map(after.map(row => [row.baseItem ?? row.name, row]))
    const regressions = before.flatMap(row => {
      const entry = next.get(row.baseItem ?? row.name)
      return row.ok && !entry?.ok ? [entry ?? { ...row, ok: false, output: '检查被删除或没有返回这一项' }] : []
    })
    if (!before[0]?.ok) regressions.unshift({ name: '没能取得基准', ok: false, output: before[0]?.output ?? '' })
    regressions.push(...after.filter(entry => entry.name === '基础检查执行' && !entry.ok && !regressions.includes(entry)))
    return regressions
  }

  private async checks(source: string, script: string): Promise<CheckRow[]> {
    const files = inventory(source)
    let rows: CheckRow[]
    const temporary = scratch(this.reports)
    try {
      copyFiles(source, temporary.dir, files)
      const base = await this.check(baseArgs(script, temporary.dir), temporary.dir, 130_000, this.signal, true)
      this.signal.throwIfAborted()
      const parsed = baseResult(base)
      rows = parsed ? [
        { name: '基础检查执行', ok: true, output: '' },
        ...parsed.checks.map(item => ({ name: `基础检查 ${item.name}（${item.title}）`, baseItem: item.name, ok: item.ok, output: item.problems.join('\n') })),
      ] : [{ name: '基础检查执行', ok: false, output: processOutput(base) || '没有返回基础检查结果' }]
    } finally {
      temporary.remove()
    }
    for (const name of Object.keys(files).filter(authorCheck).sort()) rows.push(await this.author(source, files, name))
    return rows
  }

  private async author(source: string, files: Manifest, name: string, original?: string): Promise<CheckRow> {
    const temporary = scratch(this.reports)
    try {
      copyFiles(source, temporary.dir, files)
      const file = localFile(temporary.dir, name)
      if (original) copyFileSync(original, file)
      const result = await this.check([file], temporary.dir, 60_000, this.signal, false)
      this.signal.throwIfAborted()
      return { name, ok: result.code === 0 && !result.timedOut, output: processOutput(result) }
    } finally { temporary.remove() }
  }

  async guard(before: Manifest, after: Manifest): Promise<GateIssue[]> {
    const changed = differences(before, after)
    const problems: GateIssue[] = []
    const forbidden = changed.filter(file => protectedFile.test(file))
    if (existsSync(localFile(this.fix, 'data/light'))) forbidden.push('data/light')
    if (forbidden.length) problems.push({ message: '修改越界', files: forbidden })
    const explanation = readJSON<unknown>(localFile(this.dir, 'sol/check-edits.json'))
    const rationale = new Map<string, string>()
    if (Array.isArray(explanation)) for (const row of explanation) {
      if (typeof row?.file === 'string' && typeof row.why === 'string' && row.why.trim()) rationale.set(row.file, row.why.trim())
    }
    const originalChecks: CheckRow[] = []
    for (const file of changed.filter(file => file.startsWith('checks/'))) {
      if (authorCheck(file)) {
        const old = before[file] && after[file] ? await this.author(this.fix, after, file, localFile(this.play, file)) : undefined
        if (old) originalChecks.push(old)
        if (!old || old.ok || !rationale.has(file)) {
          problems.push({ message: '作者检查的改动未证实为修复所需或缺少说明', files: [file] })
        }
      }
      const why = rationale.get(file)
      if (why) this.editNotes.push(`${file} · ${why}`)
      else if (file === 'checks/base.mjs' || file.startsWith('checks/kit/')) this.editNotes.push(`${file} · 改动未附说明`)
    }
    writeJSON(join(this.reports, 'checks-original-on-fix.json'), originalChecks)
    if (before['checks/base.mjs'] !== after['checks/base.mjs'] && !after['checks/base.mjs'] && before['checks/base.mjs']) {
      problems.push({ message: '基础检查被删除', files: ['checks/base.mjs'] })
    }
    const generated = scratch(this.reports)
    try {
      copyFiles(this.fix, generated.dir, after)
      const regenerated = inventory(generated.dir)
      const outputs = []
      for (const path of Object.keys(regenerated)) {
        if (path.startsWith('data/world/') || path === 'web/world-data.js') delete regenerated[path]
      }
      // Delete only known generated files in the disposable build copy.
      for (const path of Object.keys(after)) if (!regenerated[path]) unlinkSync(localFile(generated.dir, path))
      mkdirSync(join(generated.dir, 'data', 'world'), { recursive: true })
      for (const file of ['content/build.mjs', 'build/bundle.mjs']) {
        const result = await this.run([localFile(generated.dir, file)], generated.dir, 60_000, this.signal, false)
        this.signal.throwIfAborted()
        outputs.push({ file, ...result })
        if (!succeeded(result)) {
          problems.push({ message: '重新生成失败', files: [file] })
          break
        }
      }
      writeJSON(join(this.reports, 'generation.json'), outputs)
      removeDeadLock(this.reports, '.guard.lock')
      const guard = await this.run([benchCommand('guard'), '--base', this.play, '--world', this.fix, '--generated', generated.dir],
        this.reports, 120_000, this.signal, false)
      this.signal.throwIfAborted()
      const raw = readJSON<GuardReport>(join(this.reports, 'guard.json'))
      const report = Array.isArray(raw?.generation?.differences) && Array.isArray(raw?.text?.changed) && Array.isArray(raw?.text?.added) ? raw : undefined
      if (!succeeded(guard) || !report) problems.push({
        message: '改动范围或生成一致性检查未通过',
        files: report?.generation.differences.map(row => row.file) ?? [],
      })
      const text = [...report?.text.changed ?? [], ...report?.text.added ?? []].map(row => row.file)
      if (text.length) problems.push({ message: '玩家可见文字有改动', files: [...new Set(text)] })
      for (const file of new Set((report?.text.unpaired ?? []).map(row => row.file))) this.editNotes.push(`${file} · 未能逐句对比`)
    } finally {
      generated.remove()
    }
    return problems
  }

  async verify(): Promise<{ problems: GateIssue[]; unverified: Verification[]; verified: FixedIssue[] }> {
    const fixedPath = localFile(this.dir, 'sol/fixed.json')
    const claims = readJSON<FixedIssue[]>(fixedPath)
    if ((!claims && existsSync(fixedPath)) || (claims && (!Array.isArray(claims) || claims.some(row => typeof row?.id !== 'string')))) {
      return { problems: [{ message: 'fixed.json 格式无效', files: ['sol/fixed.json'] }], unverified: [], verified: [] }
    }
    removeDeadLock(this.reports, '.verify.lock')
    const result = await this.run([benchCommand('verify'), '--round', this.dir, '--world', this.fix, '--out', this.reports],
      this.reports, 120_000, this.signal, false)
    this.signal.throwIfAborted()
    const source = readJSON<{ issues: Verification[] }>(localFile(this.reports, 'verify.json'))
    const problems: GateIssue[] = []
    const unverified: Verification[] = []
    const verified: FixedIssue[] = []
    if (!succeeded(result) || !Array.isArray(source?.issues)) {
      problems.push({ message: '无法生成问题对照报告', files: [] })
      return { problems, unverified, verified }
    }
    for (const claim of new Map((claims ?? []).map(row => [row.id, row])).values()) {
      const { id, files } = claim
      const row = source.issues.find(item => item.id === id)
      if (row?.status === '相同') problems.push({
        message: `标为已修的问题 ${id} 重做结果相同`,
        files: Array.isArray(files) ? files.filter(file => typeof file === 'string') : [],
      })
      else if (row?.status !== '反馈或状态不同' && row?.status !== '仅菜单或骰点不同') {
        unverified.push(row?.status === '无法对比' ? row : { id, status: '无法对比', reason: '没有对应的对照结果' })
      } else verified.push(claim)
    }
    return { problems, unverified, verified }
  }
}
