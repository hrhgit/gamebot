// 游戏检查脚本的统一入口。
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openWorld, outcomes, sameRoll } from './engine.mjs'
import { actionSpec, alternatives, execute, repeatComparable, resultRecord, tryWorst } from './actions.mjs'
import { navigate, route } from './navigation.mjs'
import { replay } from './replay.mjs'

export { actionSpec }

export async function openGame(world = fileURLToPath(new URL('../../', import.meta.url)), options) {
  const engine = await openWorld(world, options)
  function option(state, idOrLabel) {
    const choices = engine.choices(state).choices
    const matches = choices.filter(choice => choice.id === idOrLabel)
    const found = matches.length ? matches : choices.filter(choice => choice.label === idOrLabel)
    if (found.length !== 1) throw new Error('当前菜单没有唯一的这个选项，请先看菜单并使用稳定标识')
    return actionSpec(found)
  }
  return {
    ...engine, actionSpec, outcomes, sameRoll, option,
    select: (state, idOrLabel, settings) => execute(engine, state, option(state, idOrLabel), settings),
    expand: (state, idOrLabel) => alternatives(engine, state, option(state, idOrLabel)),
    execute: (state, spec, settings) => execute(engine, state, spec, settings),
    alternatives: (state, spec) => alternatives(engine, state, spec),
    tryWorst: (state, spec) => tryWorst(engine, state, spec),
    repeatComparable: (state, spec, recorded) => repeatComparable(engine, state, spec, recorded),
    resultRecord: (state, result) => resultRecord(engine, state, result),
    replay: (state, steps, offset) => replay(engine, state, steps, offset),
    route: (from, to, allowed) => route(engine, from, to, allowed),
    go: (state, location, settings) => navigate(engine, state, 'go', location, settings),
    find: (state, target, settings) => navigate(engine, state, 'find', target, settings),
    save: (state, file) => writeFileSync(file, JSON.stringify(state) + '\n', 'utf8'),
    load: file => engine.restore(JSON.parse(readFileSync(file, 'utf8'))),
  }
}

export function createCoverage() {
  const lines = new Set()
  const outcomes = new Map()
  return {
    add(result) {
      for (const line of [...(result.prefixes ?? []), result.text ?? ''].flatMap(text => text.split(/\r?\n/))) {
        if (line.trim()) lines.add(line)
      }
      for (const roll of result.rolls ?? []) {
        if (roll.inferred) continue
        const key = JSON.stringify([roll.pathIndex, roll.actor, roll.action, roll.target, roll.picked, roll.occurrence])
        if (!outcomes.has(key)) outcomes.set(key, new Set())
        outcomes.get(key).add(roll.outcome)
      }
    },
    report() {
      return { distinctLines: lines.size, distinctOutcomes: [...outcomes.values()].reduce((sum, group) => sum + group.size, 0),
        checks: [...outcomes].map(([key, group]) => ({ key: JSON.parse(key), outcomes: [...group].sort() })) }
    },
  }
}
