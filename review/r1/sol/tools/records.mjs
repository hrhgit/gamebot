import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { open, replay, ROUND } from '../../kit/lib.mjs'

const { game, model } = await open()
const processedPath = join(ROUND, 'sol/processed.json')
const processed = existsSync(processedPath)
  ? new Map(JSON.parse(readFileSync(processedPath, 'utf8')).map(({ player, line, hash }) => [`${player}:${line}`, hash]))
  : new Map()
const luna = join(ROUND, 'luna')
for (const folder of readdirSync(luna, { withFileTypes: true })) {
  if (!folder.isDirectory()) continue
  const file = join(luna, folder.name, 'issues.jsonl')
  if (!existsSync(file)) continue
  for (const [index, raw] of readFileSync(file, 'utf8').split(/\r?\n/).entries()) {
    if (!raw.trim()) continue
    const hash = createHash('sha256').update(raw).digest('hex')
    const previous = processed.get(`${folder.name}:${index + 1}`)
    if (previous === hash) continue
    let issue
    try { issue = JSON.parse(raw) } catch { console.error(folder.name, index + 1, 'JSON 不完整或无效'); continue }
    const result = replay(game, issue)
    const state = game.get(result.stateId)
    console.log(JSON.stringify({
      player: folder.name, line: index + 1, hash, ...issue, broken: result.broken,
      error: result.error, here: model.whereIs(state, model.PLAYER), step: state.step,
      held: model.heldBy(state, model.PLAYER).map(id => game.heldLabel(state, id)),
      transcript: result.texts.slice(-18), menu: game.choicesOf(state).choices.map(choice => choice.label),
    }))
  }
}
