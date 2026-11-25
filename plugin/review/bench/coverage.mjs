/*
 * 汇总各条路线实际走过的公开选项及已试演的判定结果。
 */
import { argsFor, cli, localFile, readJSON, requireOption } from './files.mjs'
import { players } from './records.mjs'
import { listStarts, readStart } from '../../seed/checks/lib/starts.mjs'

function coverage(round) {
  const choices = new Map()
  const stages = new Map(), endings = new Map(), starts = new Set()
  for (const root of players(round)) {
    const session = readJSON(localFile(root, 'session.json'), null)
    if (session?.version !== 2) continue
    if (!session.recent?.length) continue
    if (session.origin?.registered) starts.add(session.origin.registered)
    const visit = screen => {
      const position = screen?.position
      if (position?.stage) stages.set(position.stage.id, position.stage.name)
      if (position?.ending) endings.set(position.ending.id, position.ending.name)
    }
    visit(session.initial)
    const add = (option, outcome, type) => {
      const key = JSON.stringify([option.kind, option.id, option.label])
      const row = choices.get(key) ?? { option, played: new Set(), examined: new Set() }
      row[type].add(option.outcomes?.find(item => item.id === outcome)?.label ?? '已选')
      choices.set(key, row)
    }
    for (const { option, record } of [...session.prefix, ...session.steps]) {
      add(option, record.outcome, 'played')
      visit(record.menu)
    }
    for (const { option, outcome } of Object.values(session.examined)) add(option, outcome, 'examined')
  }
  const optionCoverage = [...choices.values()].map(({ option, played, examined }) => [
    `${option.label}（${option.kind} · ${option.id}）`,
    played.size && `走过 ${[...played].join('、')}`,
    examined.size && `试演 ${[...examined].join('、')}`,
  ].filter(Boolean).join(' · ')).join('\n') || '没有公开接口格式的试玩记录。'
  const world = localFile(round, 'play')
  let registered
  try {
    registered = listStarts(world).map(id => {
      let name
      try { name = readStart(world, id).name } catch { /* Keep malformed entries visible by ID. */ }
      return `${name ?? id}${name ? '（' + id + '）' : ''} · ${starts.has(id) ? '已从这里试玩' : '未开局'}`
    })
  } catch (error) { registered = [error.message] }
  const named = map => [...map].map(([id, name]) => `${name}（${id}）`)
  return [['走到的主线段落', ...named(stages)], ['走到的结局', ...named(endings)], ['登记起点', ...registered],
    ['公开选项', optionCoverage]].map(([title, ...rows]) => [title, ...(rows.length ? rows : ['无'])].join('\n')).join('\n\n')
}

await cli(import.meta.url, argv => {
  const usage = 'coverage.mjs --round <轮目录>'
  const args = argsFor(argv, { round: 1 }, 0, 0, usage)
  console.log(coverage(requireOption(args.round, 'round', usage)))
})
