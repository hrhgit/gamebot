/*
 * 基础检查的产出清单和验收证据重放入口。只走公开游戏接口。
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { openGame, choose } from '../kit/index.mjs'
import { readStart, replayStart, StartError } from './starts.mjs'
import { branchStructure, causedClosures, proofEntry } from './branch.mjs'
import { readOutlines } from './outlines.mjs'
import { branchMaterial, situationId } from '../kit/graph.mjs'

const metadata = new Set(['id', 'owner', 'file', 'block', 'menu', 'options'])
const semantic = (kind, row) => createHash('sha256').update(JSON.stringify([kind,
  Object.fromEntries(Object.entries(row).filter(([key]) => !metadata.has(key)))], (_key, value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value)).digest('hex')
const pathOnly = ({ seed, actions }) => ({ seed, actions })

export async function production(world, file) {
  const { mode, branches = [] } = JSON.parse(await readFile(file, 'utf8'))
  const api = await openGame(world)
  const content = await api.content()
  const outlines = readOutlines(world).blocks
  const owners = new Map(outlines.map(block => [block.id, block.owner]))
  const inventory = []
  const add = (kind, id, row, owner, file = row.file, block = row.block) => inventory.push({ id, key: semantic(kind, row), owner, file, block })
  function collect(menu, options, block, owner, file) {
    for (const row of options ?? []) {
      const nextBlock = row.block ?? block
      const nextOwner = row.owner ?? owners.get(nextBlock) ?? owner
      add('option', `option:${menu}/${row.id}`, row, nextOwner, row.file ?? file, nextBlock)
      if (row.options) collect(row.menu ?? `${menu}/${row.id}`, row.options, nextBlock, nextOwner, row.file ?? file)
    }
  }
  if (mode === 'inventory') {
    for (const block of outlines) add('block', `block:${block.id}`, block, block.owner)
    for (const menu of content.menus ?? []) collect(menu.id, menu.options, menu.block, menu.owner, menu.file)
    for (const type of ['rules', 'events']) for (const row of content[type] ?? []) {
      add(type, `${type}:${row.id}`, row, row.owner ?? owners.get(row.block))
    }
    return { inventory, branches: [] }
  }
  const outcomes = []
  for (const { id, submission: { startId, proofId, blockId }, evidence } of branches) {
    if (!startId || !proofId || !blockId || mode === 'replay' && !evidence) continue
    try {
      const entry = evidence?.entry ?? readStart(world, startId)
      const proof = evidence?.proof ?? proofEntry(world, startId, proofId)
      const structure = branchStructure(content, blockId)
      const arrival = await replayStart(api, startId, entry)
      const visited = new Set()
      let position = 0, reached = []
      await replayStart(api, proofId, proof, async (before, choice, outcome) => {
        if (before.menu.audit?.menu) visited.add(before.menu.audit.menu + '/' + choice.id)
        const after = await choose(api, before, choice, outcome)
        position++
        if (position === entry.actions.length && situationId(after) !== situationId(arrival.position))
          throw new StartError(`入口 ${startId} 与实走记录的局面已不同`)
        reached = position > entry.actions.length ? causedClosures(structure, before, choice, after) : []
        return after
      })
      if (!reached.length || (evidence && !evidence.closures.some(closure => reached.includes(closure))))
        throw new StartError(`实走记录 ${proofId} 到不了已验收的收场${evidence ? ' ' + evidence.closures.join('、') : ''}`)
      const capture = mode === 'capture' ? {
        entry: pathOnly(entry), proof: pathOnly(proof), closures: reached,
        scope: branchMaterial(content, blockId, outlines, [...visited]).items.map(row => row.data.file).filter(file => typeof file === 'string'),
      } : undefined
      outcomes.push({ id, closures: reached, ...(capture && { evidence: capture }) })
    } catch (error) {
      // The published action disappeared or no longer produces its recorded closure.
      // Rejections and exceptions from an API call are inconclusive.
      outcomes.push({ id, ...(error instanceof StartError && !error.cause ? { error: error.message } : { unavailable: true }) })
    }
  }
  return { inventory, branches: outcomes }
}
