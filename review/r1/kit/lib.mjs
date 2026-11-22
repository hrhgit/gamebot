// 审查用的公共部分：按一串选择重放游戏。游戏是确定的，同一个种子加同一串选择，结果每次相同。
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'

export const ROUND = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export async function open(worldName = 'play') {
  const root = join(ROUND, worldName)
  const load = file => import(pathToFileURL(join(root, file)).href)
  const { createGame } = await load('engine/game.mjs')
  const model = await load('engine/model.mjs')
  const { drawMap } = await load('engine/map.mjs')
  return { game: await createGame(), model, drawMap }
}

export function readLog(path, seed = 1) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { seed, picks: [] }
}

// 从头重放。返回走到的状态编号、每一步的文字，以及第一处走不下去的位置（没有就是 null）。
export function replay(game, log) {
  const begun = game.handle({ op: 'new', seed: log.seed ?? 1 })
  let stateId = begun.state
  const texts = [begun.text]
  for (let index = 0; index < log.picks.length; index++) {
    const answer = game.handle({ op: 'choices', state: stateId })
    const choice = answer.choices[log.picks[index] - 1]
    if (!choice) return { stateId, texts, broken: index }
    const result = game.handle({ op: 'choose', state: stateId, choice: choice.id })
    if (result.error) return { stateId, texts, broken: index, error: result.error }
    stateId = result.state
    texts.push(`> ${choice.label}\n${result.text ?? ''}`)
  }
  return { stateId, texts, broken: null }
}

const ATTRS = ['strength', 'agility', 'wits', 'charm']

export function attrs(state) {
  return ATTRS.map(name => `${name} ${state.numbers[`${name}(player)`] ?? '?'}`).join(' · ')
}

// 判断两条路是不是走到了同一个局面：阶段、结局、所在地方、手上的东西、属性、知道的事、见过的人。
// 不看时间和步数，所以先后顺序不同但局面相同的路算同一条。
export function fingerprint(state, model) {
  const { whereIs, heldBy, PLAYER } = model
  const parts = [
    state.stage, JSON.stringify(state.ending), whereIs(state, PLAYER),
    [...heldBy(state, PLAYER)].sort().join(','),
    ATTRS.map(name => state.numbers[`${name}(player)`]).join(','),
    [...(state.known ?? [])].map(String).sort().join(','),
    Object.keys(state.met ?? {}).sort().join(','),
  ]
  return createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 12)
}
