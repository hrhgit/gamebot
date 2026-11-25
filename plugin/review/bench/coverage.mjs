// 聚合审查员真实执行的动作及明确展开过的判定。
import { resolve } from 'node:path'
import { openWorld } from './kit-loader.mjs'
import { argsFor, cli, localFile, readJSON, requireOption } from './files.mjs'
import { players } from './records.mjs'
import { diceSite } from './session.mjs'

const outcomes = { success: '成功', partial: '勉强', failure: '失败' }

const actionNames = {
  open: '打开', talk: '交谈', give: '给予', look: '打量',
  listen: '听', read: '读', sniff: '闻', pet: '摸', take: '拿取', use: '使用',
}

export async function coverage(round, world, kit) {
  const sessions = players(round).map(root => readJSON(localFile(root, 'session.json'), null))
    .filter(session => session && session.mode !== 'cases')
  const directories = new Map(sessions.map(session => [session.world, session.kit]))
  if (world && !directories.has(world)) directories.set(world, undefined)
  const worlds = await Promise.all([...directories].map(([path, selected]) => openWorld(path, { kit: kit ?? selected })))
  const places = new Map(worlds.flatMap(world => world.locations.map(place => [place.id, place.name])))
  const people = new Map(worlds.flatMap(world => world.people.map(person => [person.id, person.name])))
  const stages = new Set()
  const stageNames = new Map(worlds.flatMap(world => world.story.map(stage => [stage.id, stage.name])))
  const visited = new Set()
  const seen = new Set()
  const interactions = new Map()
  const dice = new Map()
  const diceRow = (key, label, place, target) => {
    if (!dice.has(key)) dice.set(key, { label, place, target, played: new Set(), examined: new Set() })
    return dice.get(key)
  }
  for (const session of sessions) {
    visited.add(session.initial.location)
    for (const id of session.initial.seen) seen.add(id)
    for (const step of session.steps) {
      for (const location of step.locations ?? [step.to]) visited.add(location)
      for (const id of step.seen) seen.add(id)
      if (step.command === 'do') {
        stages.add(step.stage)
        const { option } = step
        const completed = step.completed ?? (option.action !== 'talk' && !['open', 'hold', 'cancel', 'measure'].includes(option.action))
        if (completed && option.person && people.has(option.target)) {
          seen.add(option.target)
          if (!interactions.has(option.target)) interactions.set(option.target, new Set())
          interactions.get(option.target).add(actionNames[option.action] ?? option.label)
        }
      }
      for (const roll of step.rolls) {
        const row = diceRow(diceSite(step.from, step.option, roll),
          step.option.label, step.from, step.option.targetName)
        const outcome = roll.inferred ? 'uncertain' : roll.outcome
        row.played.add(outcome)
      }
    }
    for (const [key, examined] of Object.entries(session.examined)) {
      const row = diceRow(key, examined.label, examined.place, examined.target)
      for (const [outcome, covered] of Object.entries(examined.outcomes)) if (covered) row.examined.add(outcome)
    }
  }
  const names = (values, selected) => [...values].filter(([id]) => selected(id)).map(([, name]) => name).join('、') || '无'
  return [
    `会话 ${sessions.length} 个。`,
    `到过的地方（${visited.size}/${places.size}） · ${names(places, id => visited.has(id))}`,
    `没到过的地方 · ${names(places, id => !visited.has(id))}`,
    `见过的人（${[...people.keys()].filter(id => seen.has(id)).length}/${people.size}） · ${names(people, id => seen.has(id))}`,
    `还没人见过的人 · ${names(people, id => !seen.has(id))}`,
    `还没人互动的人 · ${names(people, id => !interactions.has(id))}`,
    `互动过的阶段 · ${[...new Set([...stages].map(stage => stageNames.get(stage) ?? '其他阶段'))].join('、') || '无'}`,
    `暂无互动的阶段 · ${names(stageNames, id => !stages.has(id))}`,
    '人物互动',
    ...([...interactions].map(([id, actions]) => `  ${people.get(id) ?? id} · ${[...actions].join('、')}`).concat(interactions.size ? [] : '  无')),
    '掷骰覆盖',
    ...([...dice.values()].map(row => {
      const labels = keys => Object.entries({ ...outcomes, uncertain: '分档待核实' })
        .filter(([key]) => keys.has(key)).map(([, label]) => label).join('、') || '无'
      const target = row.target ? `${row.target} / ` : ''
      return `  ${places.get(row.place) ?? row.place} · ${target}${row.label} · 走过 ${labels(row.played)} · 展开 ${labels(row.examined)}`
    }).concat(dice.size ? [] : '  无')),
  ].join('\n')
}

await cli(import.meta.url, async argv => {
  const usage = 'coverage.mjs --round <轮目录> [--world <游戏目录>] [--kit <目录>]'
  const args = argsFor(argv, { round: 1, world: 1, kit: 1 }, 0, 0, usage)
  console.log(await coverage(resolve(requireOption(args.round, 'round', usage)), args.world, args.kit))
})
