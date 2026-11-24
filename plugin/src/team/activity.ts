import type { Line } from './types.ts'

type Loose = Record<string, unknown>

const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value)

export function clip(text: string, limit: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length <= limit ? flat : `${flat.slice(0, limit)}…（共 ${flat.length} 字）`
}

/** The text parts of a message body; other parts (thinking, images, files) are left out. */
function textOf(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.map(part => isObject(part) && part.type === 'text' && typeof part.text === 'string' ? part.text : '').filter(Boolean).join('\n')
}

/** Tools that only look around or wait; a turn made of nothing else counts as a turn without work. */
export const LOOKING_TOOLS = new Set(['team_list', 'team_look', 'team_wait'])

/**
 * Cuts one recorded event of a conversation down to a line of activity.
 * Events that say nothing about what the agent did (request headers, step marks, thinking) give no line.
 */
export function lineOf(event: unknown, shorten = true): Line | undefined {
  if (!isObject(event) || typeof event.type !== 'string' || typeof event.seq !== 'number') return undefined
  const data = isObject(event.data) ? event.data : {}
  const at = typeof event.time === 'string' ? event.time : typeof event.time === 'number' ? new Date(event.time).toISOString() : new Date().toISOString()
  const line = (kind: Line['kind'], text: string, tool?: string): Line | undefined =>
    text === '' ? undefined : { seq: event.seq as number, at, kind, text, ...(tool ? { tool } : {}) }
  const display = (text: string, limit: number) => shorten ? clip(text, limit) : text
  switch (event.type) {
    case 'user/message': {
      // The harness also records what it tells the agent about its session as user messages; only real ones were said to it.
      const source = isObject(data.source) ? data.source.kind : undefined
      return source === undefined || source === 'user' ? line('heard', display(textOf(data.content), 400)) : undefined
    }
    case 'assistant/message': return line('said', display(textOf(isObject(data.message) ? data.message.content : undefined), 700))
    case 'tool/ptc-dispatch-start':
    case 'tool/call': {
      if (data.name === 'run_code') return undefined
      const name = typeof data.name === 'string' ? data.name : '?'
      return line('call', `${name} ${display(typeof data.arguments === 'string' ? data.arguments : JSON.stringify(data.arguments ?? ''), 260)}`, name)
    }
    case 'tool/ptc-dispatch': return line('result', display(textOf(data.content), 200))
    case 'tool/result': return line('result', display(textOf(isObject(data.message) ? data.message.content : undefined), 200))
    case 'turn/end': {
      const reason = isObject(data.reason) ? String(data.reason.kind ?? data.reason.type ?? JSON.stringify(data.reason)) : String(data.reason ?? '')
      return line('end', reason || 'end')
    }
    default: return undefined
  }
}

const LABEL: Record<Line['kind'], string> = { heard: '收到', said: '说', call: '调用', result: '结果', end: '一轮结束' }

const clock = (at: string): string => { const date = new Date(at); return Number.isNaN(date.getTime()) ? '' : date.toTimeString().slice(0, 5) }

export function show(line: Line): string {
  return `- ${clock(line.at)} ${LABEL[line.kind]}：${line.text}`
}

export const size = (lines: readonly Line[]): number => lines.reduce((sum, line) => sum + line.text.length + 12, 0)
