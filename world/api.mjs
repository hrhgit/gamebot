import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { loadWorld } from './engine/data.mjs'
import { playerInventory } from './engine/inventory.mjs'
import { getChoices, play, start } from './engine/simulation.mjs'

const customFile = new URL('./content/custom.mjs', import.meta.url)
const custom = existsSync(customFile) ? (await import(customFile)).conditions : {}
const lineLimit = 512 * 1024
// Escaping a UTF-16 code unit in JSON can take up to six characters.
const contentChunkSize = 64 * 1024
const omitNarration = (key, value) => key === 'text' || key === 'saidText' ? undefined : value

function legacyContentLine(answer, line) {
  if (line.length <= lineLimit) return line
  const compact = { ...answer }
  for (const key of ['menus', 'rules', 'events']) {
    compact[key] = JSON.parse(JSON.stringify(answer[key], omitNarration))
  }
  const result = JSON.stringify(compact)
  return result.length <= lineLimit ? result : JSON.stringify({ error: '内容清单超过单行限制，请从 cursor:0 开始分段读取' })
}

export function createApi() {
  const snapshots = new Map()
  let world
  let contentJson

  function position(state) {
    const stage = world.stages.get(state.view.stage)
    const ending = state.view.ending === null ? null : world.endings.get(state.view.ending)
    if (!stage || ending === undefined) throw new Error('当前阶段或结局没有登记')
    return { stage: { id: stage.id, name: stage.name }, ending: ending && { id: ending.id, name: ending.name } }
  }

  function record(state) {
    const where = position(state)
    const id = 's' + snapshots.size
    snapshots.set(id, state)
    return { state: id, position: where }
  }

  function narration(log) {
    return {
      ...(log.text.length && { text: log.text.join('\n') }),
      ...(log.said && { said: log.said, saidText: log.saidText, replies: log.replies }),
      ...(log.voices.length && { voices: log.voices }),
    }
  }

  function choiceScreen(state) {
    const choices = getChoices(world, state, custom)
    const menu = state.menus.at(-1)
    const view = structuredClone(state.view)
    const customValues = Object.fromEntries(Object.entries(custom).map(([id, condition]) => [id, Boolean(condition(view))]))
    return { mode: menu ? 'menu' : 'walk', position: position(state), choices: choices.map(entry => entry.choice),
      audit: { ...(menu && { menu }), view, custom: customValues } }
  }

  function respond(request) {
    try {
      const { op, seed = 1, state: id, choice } = request ?? {}
      if (!['new', 'choices', 'choose', 'rules', 'map', 'content', 'inventory'].includes(op)) return { error: '没有这个请求' }
      world ??= loadWorld()
      if (op === 'map') return structuredClone(world.map)
      if (op === 'rules') return structuredClone(world.ruleReport)
      if (op === 'content') {
        if (!Object.hasOwn(request, 'cursor')) return structuredClone(world.manifest)
        const { cursor } = request
        contentJson ??= JSON.stringify(world.manifest)
        if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor >= contentJson.length) return { error: '内容游标超出范围' }
        const chunk = contentJson.slice(cursor, cursor + contentChunkSize)
        const next = cursor + chunk.length
        return { chunk, next: next < contentJson.length ? next : null }
      }
      if (op === 'new') {
        if (!Number.isSafeInteger(seed)) return { error: '种子须是整数' }
        const { state, log } = start(world, seed, custom)
        return { ...record(state), ...narration(log),
          ...(request.withChoices === true && { screen: choiceScreen(state) }) }
      }
      const before = snapshots.get(id)
      if (!before) return { error: '没有这个局面' }
      if (op === 'inventory') return { items: structuredClone(playerInventory(world, before)) }
      if (op === 'choices') return choiceScreen(before)
      const picked = getChoices(world, before, custom).find(entry => entry.choice.id === choice)
      if (!picked) return { error: '眼下没有这项选择' }
      const result = play(world, before, picked, request, custom)
      if (result.error) return result
      const { state, step, log, outcome } = result
      return { ...record(state), step, text: '', ...narration(log), changes: log.changes,
        ...(outcome !== undefined && { outcome }), audit: { changes: structuredClone(log.direct), contentIds: log.contentIds },
        ...(request.withChoices === true && { screen: choiceScreen(state) }) }
    } catch (error) {
      return { error: error.message }
    }
  }
  return { respond }
}

const invoked = process.argv[1] && pathToFileURL(process.argv[1]).href.toLowerCase() === import.meta.url.toLowerCase()
if (invoked) {
  const { respond } = createApi()
  if (process.argv[2] === '--play') {
    const { playTerminal } = await import('./engine/terminal.mjs')
    await playTerminal(respond, process.argv[3] === undefined ? 1 : Number(process.argv[3]))
  } else {
    for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      let request, answer
      try { request = JSON.parse(line); answer = respond(request) } catch { answer = { error: '请输入一行 JSON 请求' } }
      let output = JSON.stringify(answer)
      if (request?.op === 'content' && answer.version === 1) output = legacyContentLine(answer, output)
      process.stdout.write(output + '\n')
    }
  }
}
