/*
 * 校验公开对话字段，并把叙述、问答和主动开口排成试玩文字。
 */
const nonempty = value => typeof value === 'string' && !!value.trim()

export function speechFields(answer) {
  const { said, saidText, replies, voices } = answer
  if ((said !== undefined || saidText !== undefined || replies !== undefined) &&
      (!nonempty(said) || !Array.isArray(replies) || (saidText !== undefined && !nonempty(saidText)))) {
    throw new Error('玩家说话时须提供 said 和 replies，saidText 须是非空文字')
  }
  for (const [key, lines] of Object.entries({ replies, voices })) {
    if (lines !== undefined && (!Array.isArray(lines) || lines.some(row => !nonempty(row?.by) || !nonempty(row.sentence) ||
      (row.name !== undefined && !nonempty(row.name)) || (row.text !== undefined && !nonempty(row.text))))) {
      throw new Error(`${key} 每句须提供 by 和 sentence，可选的 name 和 text 须是非空文字`)
    }
  }
  return { ...(said !== undefined && { said, ...(saidText !== undefined && { saidText }), replies }),
    ...(voices !== undefined && { voices }) }
}

export const dialogue = record => [record.said, record.saidText, record.replies, record.voices]

export function feedbackLines(record) {
  if (!record) return []
  const utterances = [
    ...(record.said ? [{ name: '你', by: 'player', sentence: record.said, text: record.saidText }] : []),
    ...record.replies ?? [], ...record.voices ?? [],
  ]
  const embedded = new Set()
  const detached = new Set()
  const prose = (record.text ?? '').split(/\r?\n/).flatMap(line => {
    for (const [index, row] of utterances.entries()) {
      if (embedded.has(index) || detached.has(index)) continue
      const name = row.name ?? row.by
      const text = row.text ?? row.sentence
      const at = line.indexOf(text)
      if (at < 0) continue
      const before = line.slice(0, at).trimEnd()
      const after = line.slice(at + text.length).trimStart()
      const label = before.replace(/[\s：:「“『"']+$/u, '')
      if (!after && (!before || [name, row.by].includes(label))) {
        detached.add(index)
        return []
      }
      if ([name, row.by].some(speaker => label.endsWith(speaker) || label.endsWith(speaker + '说'))) {
        embedded.add(index)
      } else if ((!before || /[：:「“『]$/u.test(before)) && (!after || /^[」”』。！？]/u.test(after))) {
        embedded.add(index)
        line = `${line.slice(0, at)}${name}：${line.slice(at)}`
      }
    }
    return [line]
  }).join('\n')
  return [prose, ...utterances.flatMap((row, index) => embedded.has(index) ? [] :
    [`${row.name ?? row.by}：${row.text ?? row.sentence}`])].filter(Boolean)
}
