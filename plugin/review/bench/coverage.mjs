/*
 * 汇总各条路线实际走过的公开选项及已试演的判定结果。
 */
import { argsFor, cli, localFile, readJSON, requireOption } from './files.mjs'
import { players } from './records.mjs'

function coverage(round) {
  const choices = new Map()
  for (const root of players(round)) {
    const session = readJSON(localFile(root, 'session.json'), null)
    if (session?.version !== 2) continue
    const add = (option, outcome, type) => {
      const key = JSON.stringify([option.kind, option.id, option.label])
      const row = choices.get(key) ?? { option, played: new Set(), examined: new Set() }
      row[type].add(option.outcomes?.find(item => item.id === outcome)?.label ?? '已选')
      choices.set(key, row)
    }
    for (const { option, record } of [...session.prefix, ...session.steps]) add(option, record.outcome, 'played')
    for (const { option, outcome } of Object.values(session.examined)) add(option, outcome, 'examined')
  }
  return [...choices.values()].map(({ option, played, examined }) => [
    `${option.label}（${option.kind} · ${option.id}）`,
    played.size && `走过 ${[...played].join('、')}`,
    examined.size && `试演 ${[...examined].join('、')}`,
  ].filter(Boolean).join(' · ')).join('\n') || '没有公开接口格式的试玩记录。'
}

await cli(import.meta.url, argv => {
  const usage = 'coverage.mjs --round <轮目录>'
  const args = argsFor(argv, { round: 1 }, 0, 0, usage)
  console.log(coverage(requireOption(args.round, 'round', usage)))
})
