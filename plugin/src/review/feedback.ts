import { copyFileSync, existsSync, mkdirSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { localFile, readJSON, readText, scratch, writeJSON } from './files.ts'
import { issueLine, type FixedIssue, type GateIssue, type Verification } from './gate.ts'

export interface Issue {
  id: string
  kind: 'issue' | 'same' | 'good'
  title?: string
  details?: string
  snapshot?: string
  recent?: Array<{ label?: string } | string>
  place?: { name?: string }
  option?: { targetName?: string; label?: string }
  issue?: string
}

export function issues(dir: string, names: readonly string[], file = 'issues.jsonl'): Array<{ name: string; entry: Issue }> {
  return names.flatMap(name => readText(localFile(dir, `players/${name}/${file}`)).split(/\r?\n/).flatMap(line => {
    try {
      const entry = JSON.parse(line) as Issue
      return typeof entry?.id === 'string' ? [{ name, entry }] : []
    } catch { return [] } // Ignore an incomplete append.
  }))
}

// Publish both the issue logs and the snapshots they reference in one rename.
export function freezeRecords(dir: string, names: string[], destination: string): void {
  if (existsSync(destination)) return
  mkdirSync(dirname(destination), { recursive: true })
  const stage = scratch(dirname(destination))
  try {
    const frozen = join(stage.dir, 'records')
    mkdirSync(join(frozen, 'players'), { recursive: true })
    for (const name of names) {
      const source = localFile(dir, `players/${name}`)
      const target = localFile(frozen, `players/${name}`)
      mkdirSync(target, { recursive: true })
      for (const file of ['issues.jsonl', 'good.jsonl']) {
        const log = localFile(source, file)
        if (existsSync(log)) copyFileSync(log, localFile(target, file))
      }
      const snapshots = new Set(issues(frozen, [name]).map(({ entry }) => entry.snapshot))
      for (const file of snapshots) {
        if (typeof file !== 'string' || !file) continue
        const snapshot = localFile(source, file)
        if (!existsSync(snapshot)) continue
        const copy = localFile(target, file)
        mkdirSync(dirname(copy), { recursive: true })
        copyFileSync(snapshot, copy)
      }
    }
    renameSync(frozen, destination)
  } finally { stage.remove() }
}

function formatIssues(rows: Issue[]): string {
  const groups = new Map<string, string[]>()
  for (const row of rows) {
    const heading = [row.place?.name, row.option?.targetName].filter(Boolean).join(' · ') || '其他地方'
    const lines = groups.get(heading) ?? []
    const route = Array.isArray(row.recent) ? row.recent.map(turn => typeof turn === 'string' ? turn : turn?.label).filter(Boolean) : []
    if (row.option?.label) route.push(row.option.label)
    lines.push(`- **${row.title ?? row.issue ?? row.id}** ${row.details ?? ''}${route.length ? `\n  走法：${route.join(' → ')}` : ''}`)
    groups.set(heading, lines)
  }
  return [...groups].map(([name, rows]) => `### ${name}\n\n${rows.join('\n')}`).join('\n\n') || '没有留下记录。'
}

function draftSections(draft: string): string {
  let allowed = true
  let depth = 0
  let fence = ''
  return draft.split(/\r?\n/).filter(line => {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]
    if (marker && (!fence || marker.startsWith(fence))) {
      fence = fence ? '' : marker
      return allowed
    }
    const heading = !fence ? /^(#{1,6})\s+(.*)$/.exec(line) : null
    if (!heading) return allowed
    const title = heading[2]!.trim()
    if (title === '试玩看到的问题' || title === '写得好的地方' || title === '关口的后续') {
      allowed = true
      depth = heading[1]!.length
    } else if (!depth && heading[1]!.length === 1) {
      return true
    } else if (!depth || heading[1]!.length <= depth || /已经改掉的逻辑问题|合并时动到你们的地方/.test(title)) {
      allowed = false
    }
    return allowed
  }).join('\n')
}

export interface FeedbackInput {
  dir: string
  names: string[]
  branches: string[]
  privateLabels: string[]
  recordsDir: string
  merged: boolean
  unresolved?: GateIssue[]
  omitted?: string[]
  missing: string[]
  pending: string[]
  unverified: Verification[]
  frontierWarnings?: string[]
  verified?: FixedIssue[]
  editNotes?: string[]
  kitProblem?: string
}

export function feedback(input: FeedbackInput): { text: string; branchIssues: Record<string, string> } {
  const { dir, recordsDir, names, privateLabels, merged, missing, pending, unverified } = input
  const audit: Array<{ from: string; to: string; count: number }> = []
  function cleanse(value: string): string {
    const replace = (match: RegExp, to: string) => {
      value = value.replace(match, from => {
        const entry = audit.find(item => item.from === from && item.to === to)
        if (entry) entry.count++
        else audit.push({ from, to, count: 1 })
        return to
      })
    }
    const labels = [...new Set(privateLabels.filter(Boolean))].sort((a, b) => b.length - a.length)
    const term = '[\\p{Script=Latin}\\p{N}_.+/-]'
    if (labels.length) replace(new RegExp(`(?<!${term})(?:${labels.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!${term})`, 'giu'), '试玩')
    replace(/审查台/g, '试玩')
    replace(/(?<![\w.-])(?:bench|verify|guard|stages|frontier|coverage)(?:\.mjs)?(?![\w.-])/gi, '试玩')
    replace(/(?<![\w.-])(?:note (?:issue|good|same|branch|done)|scene|expand|do|go|find|start)(?![\w.-])/gi, '试玩')
    replace(/审查组|修复者|试玩者/g, '试玩')
    replace(/合并关口|过关口|关口(?:未过|结果|检查|失败|未通过|没通过|没过|未能通过|未能完成)|通过关口/g, '这一轮')
    return value
  }
  const unchecked = [...(merged ? unverified : []), ...(input.frontierWarnings ?? []).map((reason, index) =>
    ({ id: `分支 ${index + 1}`, title: undefined, status: '无法对比', reason }))]
  const draft = merged ? readText(localFile(dir, 'sol/feedback.md')).trim() : ''
  const sections = draft ? draftSections(draft) : [
    '# 试玩记录', '', '## 试玩看到的问题', '', formatIssues(issues(recordsDir, names).map(row => row.entry)),
    '', '## 写得好的地方', '', formatIssues(issues(recordsDir, names, 'good.jsonl').map(row => row.entry)),
  ].join('\n')
  const text = cleanse(input.kitProblem !== undefined ? [
    '这一轮没法试玩：`checks/kit` 不能用', input.kitProblem,
  ].filter(Boolean).join('\n\n') + '\n' : [
    ...(!merged ? ['这一轮的修改没有合进来，下面只有试玩记下的问题。', ''] : []),
    sections, '',
    ...(merged ? [
      '## 已经改掉的逻辑问题', '',
      ...(input.verified?.length ? input.verified.map(row => `- ${row.id} · ${row.summary || '重做结果已有变化。'}`) : ['无已核实的修改。']), '',
      '## 合并时动到你们的地方', '',
      ...(input.editNotes?.length ? input.editNotes.map(row => `- ${row}`) : ['无。']), '',
    ] : []),
    ...(merged && input.unresolved?.length ? ['## 合并时仍未解决的问题', '', ...input.unresolved.map(issueLine), ''] : []),
    ...(input.omitted?.length ? ['## 未合并的越界文件', '', ...input.omitted.map(file => `- ${file}`), ''] : []),
    ...(missing.length ? ['## 可能卡死', '', '以下是在玩家判定一律失败的设定下、在搜索范围内没找到的结果，不等于一定走不到。', '', ...missing.map(line => `- ${line}`), ''] : []),
    ...(pending.length ? ['## 没走到的地方', '', ...pending.map(line => `- ${line}`), ''] : []),
    ...(unchecked.length ? ['## 没能核实', '', ...unchecked.map(row => `- ${row.title ?? row.id}：${row.reason ?? row.status}`), ''] : []),
  ].join('\n'))
  const raw = merged ? readJSON<unknown>(localFile(dir, 'sol/branch-issues.json')) : undefined
  const branchIssues = raw && typeof raw === 'object' && !Array.isArray(raw) && Object.values(raw).every(value => typeof value === 'string')
    ? Object.fromEntries(Object.entries(raw).filter(([id, value]) => input.branches.includes(id) && typeof value === 'string' && value.trim())
      .map(([id, value]) => [id, cleanse(value as string)])) : {}
  writeJSON(localFile(dir, join('reports', 'feedback-scrub.json')), audit)
  return { text, branchIssues }
}
