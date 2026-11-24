import type { BranchClassification } from './types.ts'

export function readClassification(input?: Partial<BranchClassification>): BranchClassification | undefined {
  if (!input) return
  const field = (value: unknown) => typeof value === 'string' ? value.trim() : ''
  const length = field(input.length), route = field(input.route)
  const pacing = field(input.pacing), aftermath = field(input.aftermath)
  if (length && route && pacing && aftermath) return { length, route, pacing, aftermath }
}

/** Older running hosts can still save the four labelled lines in the existing involves field. */
export function splitInvolves(value: string): { involves: string; classification?: BranchClassification } {
  const found = /\r?\n长度[：:]([^\r\n]+)\r?\n走法[：:]([^\r\n]+)\r?\n分段方式[：:]([^\r\n]+)\r?\n收场后的回响[：:]([^\r\n]+)$/.exec(value.trimEnd())
  if (!found) return { involves: value }
  const classification = readClassification({ length: found[1], route: found[2], pacing: found[3], aftermath: found[4] })
  return classification ? { involves: value.slice(0, found.index).trimEnd(), classification } : { involves: value }
}
