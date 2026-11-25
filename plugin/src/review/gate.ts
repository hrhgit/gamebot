/*
 * 检查修订范围、基础检查回归、生成产物及公开路线重放证据。
 */
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { builders, buildOutputs, prepareBuild } from '../../review/bench/generation.mjs'
import { enforcedBase, runBase, type CheckProcess, type RunCheckProcess } from '../team/checks.ts'
import { BENCH_DIR, copyFiles, differences, inventory, localFile, protectedFile, readJSON, removeDeadLock, scratch, writeJSON, type Manifest } from './files.ts'

export interface CheckRow { name: string; baseItem?: string; ok: boolean; output: string; problems?: string[]; total?: number }
export interface Verification { id: string; title?: string; status: string; reason?: string }
export interface FixedIssue { id: string; summary?: string; files?: string[] }
export interface GateIssue { message: string; files: string[]; output?: string; entries?: string[] }
interface GuardReport {
  text: { changed: Array<{ file: string }>; added: Array<{ file: string }>; unpaired?: Array<{ file: string }> }
  generation: { differences: Array<{ file: string }>; failures?: Array<{ file: string; stderr?: string; stdout?: string }> }
}

// Indented lines in unstructured command output belong to the preceding diagnostic.
function outputEntries(output: string): string[] {
  const entries: string[] = []
  const lines = output.split(/\r?\n/).filter(line => line.trim())
  const margin = lines.reduce((min, line) => Math.min(min, line.search(/\S/)), Infinity)
  for (const line of lines) {
    if (entries.length && line.search(/\S/) > margin && !/^\s*(?:[-*•]|\d+[.)])\s/.test(line)) {
      entries[entries.length - 1] += '\n' + line
    } else entries.push(line)
  }
  return entries
}

export function issueLine({ message, files, output, entries = outputEntries(output ?? '') }: GateIssue): string {
  const shown = entries.slice(0, 20).map(entry => entry.trim().split(/\r?\n/).map(line => line.trim()).join(' ｜ '))
  if (entries.length > shown.length) shown.push(`另有 ${entries.length - shown.length} 条问题`)
  return `- ${[message, ...files, shown.join(' ｜ ')].filter(Boolean).join(' · ')}`
}

export function processOutput(result: CheckProcess): string {
  return [result.stdout.trim(), result.stderr.trim(), result.timedOut ? '运行超时' : '', result.truncated ? '输出被截断' : '']
    .filter(Boolean).join('\n')
}

export const succeeded = (result: CheckProcess): boolean => result.code === 0 && !result.timedOut && !result.truncated
const benchCommand = (script: string) => join(BENCH_DIR, script + '.mjs')
const authorCheck = (file: string) => /^checks\/[^/]+\.mjs$/.test(file) && file !== 'checks/base.mjs'

export class ReviewGate {
  readonly dir: string
  readonly reports: string
  readonly play: string
  readonly fix: string
  readonly baseScript: string
  readonly check: RunCheckProcess
  readonly run: RunCheckProcess
  readonly signal: AbortSignal
  readonly editNotes: string[] = []

  constructor(
    dir: string, reports: string, play: string, fix: string,
    teamDir: string, check: RunCheckProcess, run: RunCheckProcess, signal: AbortSignal, baseScript = enforcedBase(teamDir),
  ) {
    this.dir = dir
    this.reports = reports
    this.play = play
    this.fix = fix
    this.baseScript = baseScript
    this.check = check
    this.run = run
    this.signal = signal
  }

  private async execute(run: RunCheckProcess, args: string[], cwd: string, timeout: number, base = false): Promise<CheckProcess> {
    try { return await run(args, cwd, timeout, this.signal, base) }
    catch (error) {
      this.signal.throwIfAborted()
      return { code: null, stdout: '', stderr: error instanceof Error ? error.message : String(error), timedOut: false, truncated: false }
    }
  }

  async compare(before = inventory(this.play), after = inventory(this.fix)): Promise<GateIssue[]> {
    const baseFile = 'checks/base.mjs'
    const problems: GateIssue[] = []
    const [play, fix] = await Promise.all([
      this.baseChecks(this.play, before, this.baseScript), this.baseChecks(this.fix, after, this.baseScript),
    ])
    const revised: CheckRow[] = []
    const reportFailure = (message: string, file: string, row?: CheckRow) =>
      problems.push({ message, files: [file], output: row?.output, entries: row?.problems })
    if (!play[0].ok) reportFailure('没能取得基准', baseFile, play[0])
    if (!fix[0].ok) reportFailure(fix[0].name, baseFile, fix[0])
    if (play[0].ok && fix[0].ok) {
      const baseline = new Map(play.slice(1).map(row => [row.baseItem, row]))
      for (const row of fix.slice(1)) {
        const old = baseline.get(row.baseItem)
        baseline.delete(row.baseItem)
        if (row.ok) continue
        if (!old || old.ok) {
          reportFailure(`${row.name} 从通过变为不通过`, baseFile, row)
          continue
        }
        const remaining = new Map<string, number>()
        for (const problem of old.problems!) remaining.set(problem, (remaining.get(problem) ?? 0) + 1)
        const added = row.problems!.filter(problem => {
          const count = remaining.get(problem) ?? 0
          if (!count) return true
          remaining.set(problem, count - 1)
          return false
        })
        if (added.length || row.total! > old.total!) {
          reportFailure(`${row.name} 出现新问题`, baseFile, { ...row, problems: added.length ? added : undefined, output: added.join('\n') || `问题数 ${old.total} → ${row.total}` })
        }
      }
      for (const row of baseline.values()) reportFailure(`${row.name} 没有返回这一项`, baseFile)
    }
    if (before[baseFile] !== after[baseFile]) {
      if (after[baseFile]) {
        const rows = await this.baseChecks(this.fix, after, localFile(this.fix, baseFile))
        revised.push(...rows)
        for (const row of rows.filter(row => !row.ok)) reportFailure(`修订版${row.name}未通过`, baseFile, row)
      } else reportFailure('基础检查被删除', baseFile)
    }

    const notes = readJSON<unknown>(localFile(this.dir, 'sol/check-edits.json'))
    const rationale = new Map<string, string>()
    if (Array.isArray(notes)) for (const row of notes) {
      if (typeof row?.file === 'string' && typeof row.why === 'string' && row.why.trim()) rationale.set(row.file, row.why.trim())
    }
    const checkEdits = differences(before, after).filter(file => file.startsWith('checks/'))
    for (const file of checkEdits) {
      this.editNotes.push(`${file} · ${rationale.get(file) ?? '改动未附说明'}`)
    }
    const originals = Object.keys(before).filter(authorCheck).sort()
    const originalChecks = Object.fromEntries(Object.entries(before).filter(([file]) => file.startsWith('checks/')))
    const onFix: CheckRow[] = []
    for (const file of originals) {
      const old = await this.author(this.play, before, file)
      const current = await this.author(this.fix, after, file, originalChecks)
      play.push(old)
      fix.push(current)
      if (checkEdits.length) onFix.push(current)
      if (!after[file]) {
        reportFailure('作者检查被删除', file)
        continue
      }
      let replacement: CheckRow | undefined
      // Imports and file reads may be dynamic. Run every surviving entry against the revised tree.
      if (checkEdits.length) {
        replacement = await this.author(this.fix, after, file)
        revised.push(replacement)
        if (!replacement.ok && (current.ok || before[file] !== after[file] || replacement.output !== current.output)) reportFailure('修订版作者检查未通过', file, replacement)
      }
      if (old.ok && !current.ok) {
        let explained = replacement?.ok && rationale.has(file)
        if (replacement?.ok && !explained && before[file] === after[file]) {
          // A documented helper or fixture edit can correct an unchanged entry's expectation.
          const documented = checkEdits.filter(name => rationale.has(name))
          if (documented.length === checkEdits.length) explained = true
          else if (documented.length) {
            const retained = Object.fromEntries(Object.entries(originalChecks).filter(([name]) => !documented.includes(name)))
            const updates = Object.fromEntries(documented.filter(name => after[name]).map(name => [name, after[name]!]))
            explained = (await this.author(this.fix, after, file, retained, updates)).ok
          }
        }
        if (!explained) reportFailure(`${file} 从通过变为不通过`, file, current)
      }
    }
    for (const file of Object.keys(after).filter(file => authorCheck(file) && !before[file]).sort()) {
      const row = await this.author(this.fix, after, file)
      revised.push(row)
      if (!row.ok) reportFailure('新增作者检查未通过', file, row)
    }
    writeJSON(join(this.reports, 'checks-play.json'), play)
    writeJSON(join(this.reports, 'checks-fix.json'), fix)
    writeJSON(join(this.reports, 'checks-original-on-fix.json'), onFix)
    writeJSON(join(this.reports, 'checks-revised.json'), revised)
    return problems
  }

  private async baseChecks(source: string, files: Manifest, script: string): Promise<CheckRow[]> {
    const temporary = scratch(this.reports)
    try {
      copyFiles(source, temporary.dir, files)
      const { base: parsed, execution } = await runBase((args, cwd, timeout, _signal, base) =>
        this.execute(this.check, args, cwd, timeout, base), script, temporary.dir, this.signal)
      this.signal.throwIfAborted()
      const incomplete = parsed?.checks.find(item => item.problems.length !== item.total)
      if (incomplete) return [{ name: '基础检查执行', ok: false, output: `${incomplete.name} · 问题明细 ${incomplete.problems.length} / ${incomplete.total}` }]
      return parsed ? [
        { name: '基础检查执行', ok: true, output: '' },
        ...parsed.checks.map(item => {
          // Older installed checkers grouped a rule's diagnostics in one human-readable string.
          const problems = item.problemItems ?? (item.name !== 'rules' ? item.problems : item.problems.flatMap(line => {
            const rule = /^([^：\n]+：)([\s\S]*)$/.exec(line)
            return rule ? rule[2]!.split('；').map(detail => rule[1] + detail) : [line]
          }))
          return { name: `基础检查 ${item.name}（${item.title}）`, baseItem: item.name, ok: item.ok,
            problems, total: problems.length, output: problems.join('\n') }
        }),
      ] : [{ name: '基础检查执行', ok: false, output: processOutput(execution) || '没有返回基础检查结果' }]
    } finally { temporary.remove() }
  }

  private async author(source: string, files: Manifest, name: string, originals?: Manifest, updates?: Manifest): Promise<CheckRow> {
    const temporary = scratch(this.reports)
    try {
      if (originals) {
        copyFiles(source, temporary.dir, Object.fromEntries(Object.entries(files).filter(([file]) => file !== 'checks' && !file.startsWith('checks/'))))
        copyFiles(this.play, temporary.dir, originals)
        if (updates) copyFiles(source, temporary.dir, updates)
      } else copyFiles(source, temporary.dir, files)
      const file = localFile(temporary.dir, name)
      const result = await this.execute(this.check, [file], temporary.dir, 60_000)
      this.signal.throwIfAborted()
      return { name, ok: result.code === 0 && !result.timedOut, output: processOutput(result)
        .replaceAll(pathToFileURL(temporary.dir).href, '<临时世界>').replaceAll(temporary.dir, '<临时世界>') }
    } finally { temporary.remove() }
  }

  private async rebuild(source: string, files: Manifest, copy: string, previous: string[] = []) {
    copyFiles(source, copy, files)
    prepareBuild(copy, Object.keys(files))
    const runs = []
    const parts: string[] = []
    for (const file of builders) {
      const result = await this.execute(this.run, [localFile(copy, file)], copy, 60_000)
      this.signal.throwIfAborted()
      runs.push({ file, exitCode: result.code, ok: succeeded(result), timedOut: result.timedOut, truncated: result.truncated,
        stdout: result.stdout.replaceAll(copy, '<临时世界>'), stderr: result.stderr.replaceAll(copy, '<临时世界>') })
      if (!succeeded(result)) break
      parts.push(...buildOutputs(file, copy, Object.keys(inventory(copy)), previous))
    }
    return { runs, parts }
  }

  async guard(before: Manifest, after: Manifest, forbidden = differences(before, inventory(this.fix, 'fix')).filter(file => protectedFile.test(file))): Promise<GateIssue[]> {
    const problems: GateIssue[] = []
    if (forbidden.length) problems.push({ message: '修改越界', files: forbidden })

    const build = scratch(this.reports)
    try {
      const baseDir = join(build.dir, 'play')
      const fixDir = join(build.dir, 'fix')
      const base = await this.rebuild(this.play, before, baseDir)
      const world = await this.rebuild(this.fix, after, fixDir, base.parts)
      const runs = localFile(this.reports, 'generation.json')
      writeJSON(runs, { base: base.runs, world: world.runs })
      removeDeadLock(this.reports, '.guard.lock')
      rmSync(localFile(this.reports, 'guard.json'), { force: true })
      const guard = await this.execute(this.run, [benchCommand('guard'), '--base', this.play, '--world', this.fix,
        '--generated-base', baseDir, '--generated', fixDir, '--build-runs', runs], this.reports, 120_000)
      this.signal.throwIfAborted()
      const raw = readJSON<GuardReport>(join(this.reports, 'guard.json'))
      const report = Array.isArray(raw?.generation?.differences) && Array.isArray(raw?.text?.changed) && Array.isArray(raw?.text?.added) ? raw : undefined
      for (const run of report?.generation.failures ?? []) {
        problems.push({ message: '重新生成失败', files: [run.file], output: [run.stdout, run.stderr].filter(Boolean).join('\n') })
      }
      if ((!succeeded(guard) && !report?.generation.failures?.length) || !report || report.generation.differences.length) problems.push({
        message: '改动范围或生成一致性检查未通过',
        files: report?.generation.differences.length ? report.generation.differences.map(row => row.file) : ['reports/guard.json'],
      })
      const text = [...report?.text.changed ?? [], ...report?.text.added ?? []].map(row => row.file)
      if (text.length) problems.push({ message: '玩家可见文字有改动', files: [...new Set(text)] })
      for (const file of new Set((report?.text.unpaired ?? []).map(row => row.file))) this.editNotes.push(`${file} · 未能逐句对比`)
    } finally {
      build.remove()
    }
    return problems
  }

  async verify(recordsDir = this.dir, files = inventory(this.fix), replayParent = this.reports): Promise<{ problems: GateIssue[]; unverified: Verification[]; verified: FixedIssue[] }> {
    const fixedPath = localFile(this.dir, 'sol/fixed.json')
    const claims = readJSON<FixedIssue[]>(fixedPath)
    if ((!claims && existsSync(fixedPath)) || (claims && (!Array.isArray(claims) || claims.some(row => typeof row?.id !== 'string')))) {
      return { problems: [{ message: 'fixed.json 格式无效', files: ['sol/fixed.json'] }], unverified: [], verified: [] }
    }
    removeDeadLock(this.reports, '.verify.lock')
    rmSync(localFile(this.reports, 'verify.json'), { force: true })
    // Replay may load game code. Give it the exact manifest under a disposable name.
    const replay = scratch(replayParent)
    const changedReplay = (files: string[]) => ({
      problems: [{ message: '关口期间修订副本有变化', files }], verified: [], unverified: [],
    })
    let result: CheckProcess
    try {
      copyFiles(this.fix, replay.dir, files)
      const start = differences(files, inventory(replay.dir, true))
      if (start.length) return changedReplay(start)
      result = await this.execute(this.run, [benchCommand('verify'), '--round', recordsDir,
        '--world', replay.dir, '--out', this.reports], this.reports, 120_000)
      this.signal.throwIfAborted()
      const drift = differences(files, inventory(replay.dir, true))
      if (drift.length) return changedReplay(drift)
    } finally { replay.remove() }
    const source = readJSON<{ issues: Verification[] }>(localFile(this.reports, 'verify.json'))
    const problems: GateIssue[] = []
    const unverified: Verification[] = []
    const verified: FixedIssue[] = []
    if (!succeeded(result) || !Array.isArray(source?.issues)) {
      problems.push({ message: '无法生成问题对照报告', files: ['reports/verify.json'], output: processOutput(result) })
      return { problems, unverified, verified }
    }
    for (const claim of new Map((claims ?? []).map(row => [row.id, row])).values()) {
      const { id } = claim
      const files = Array.isArray(claim.files) ? claim.files.filter(file => typeof file === 'string' && file.trim()) : []
      const row = source.issues.find(item => item.id === id)
      if (row?.status === '相同') problems.push({
        message: `标为已修的问题 ${id} 重做结果相同`,
        files: files.length ? files : ['sol/fixed.json'],
      })
      else if (row?.status !== '反馈或状态不同' && row?.status !== '仅菜单不同' && row?.status !== '仅菜单或骰点不同') {
        unverified.push(row?.status === '无法对比' ? row : { id, status: '无法对比', reason: '没有对应的对照结果' })
      } else verified.push(claim)
    }
    return { problems, unverified, verified }
  }
}
