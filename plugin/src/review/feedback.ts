import { join } from 'node:path'
import { localFile, readJSON, readText, writeJSON } from './files.ts'
import type { FixedIssue, Verification } from './gate.ts'

export interface Issue {
  id: string
  kind: 'issue' | 'same' | 'good'
  title?: string
  details?: string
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
  passed: boolean
  useDraft: boolean
  missing: string[]
  pending: string[]
  unverified: Verification[]
  verified?: FixedIssue[]
  editNotes?: string[]
  kitProblem?: string
}

export function feedback(input: FeedbackInput): { text: string; branchIssues: Record<string, string> } {
  const { dir, names, privateLabels, passed, useDraft, missing, pending, unverified } = input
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
  const draft = useDraft ? readText(localFile(dir, 'sol/feedback.md')).trim() : ''
  const sections = draft ? draftSections(draft) : [
    '# 试玩记录', '', '## 试玩看到的问题', '', formatIssues(issues(dir, names).map(row => row.entry)),
    '', '## 写得好的地方', '', formatIssues(issues(dir, names, 'good.jsonl').map(row => row.entry)),
  ].join('\n')
  const text = cleanse(input.kitProblem !== undefined ? [
    '这一轮没法试玩：`checks/kit` 不能用', input.kitProblem,
  ].filter(Boolean).join('\n\n') + '\n' : [
    ...(!passed ? ['这一轮的修改没有合进来，下面只有试玩记下的问题。', ''] : []),
    sections, '',
    ...(passed ? [
      '## 已经改掉的逻辑问题', '',
      ...(input.verified?.length ? input.verified.map(row => `- ${row.id} · ${row.summary || '重做结果已有变化。'}`) : ['无已核实的修改。']), '',
      '## 合并时动到你们的地方', '',
      ...(input.editNotes?.length ? input.editNotes.map(row => `- ${row}`) : ['无。']), '',
    ] : []),
    ...(missing.length ? ['## 可能卡死', '', '以下是在玩家判定一律失败的设定下、在搜索范围内没找到的结果，不等于一定走不到。', '', ...missing.map(line => `- ${line}`), ''] : []),
    ...(pending.length ? ['## 没走到的地方', '', ...pending.map(line => `- ${line}`), ''] : []),
    ...(unverified.length ? ['## 没能核实', '', ...unverified.map(row => `- ${row.title ?? row.id}：${row.reason ?? row.status}`), ''] : []),
  ].join('\n'))
  const raw = useDraft ? readJSON<unknown>(localFile(dir, 'sol/branch-issues.json')) : undefined
  const branchIssues = raw && typeof raw === 'object' && !Array.isArray(raw) && Object.values(raw).every(value => typeof value === 'string')
    ? Object.fromEntries(Object.entries(raw).filter(([id, value]) => input.branches.includes(id) && typeof value === 'string' && value.trim())
      .map(([id, value]) => [id, cleanse(value as string)])) : {}
  writeJSON(localFile(dir, join('reports', 'feedback-scrub.json')), audit)
  return { text, branchIssues }
}
