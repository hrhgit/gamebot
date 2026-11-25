/*
 * 从种子在目标世界重做公开路线，对比有具体选项的问题证据。
 */
import { withWorld, same, screenKey } from './api.mjs'
import { argsFor, cli, errorText, localFile, outputDirectory, readJSON, requireOption, withLock, writeReports } from './files.mjs'
import { roundRecords } from './records.mjs'
import { follow, replay } from './session.mjs'

async function verify(round, world, out) {
  return withWorld(world, async api => {
    const rows = []
    for (const { root, entry } of roundRecords(round, 'issues.jsonl')) {
      if (entry.kind !== 'issue') continue
      const row = { id: entry.id, title: entry.title, action: entry.option?.label, before: entry.result }
      try {
        if (!entry.option || !entry.result) throw new Error('现场没有可重做的公开选项')
        const pos = await replay(api, readJSON(localFile(root, entry.snapshot)), { verify: false })
        row.after = (await follow(api, pos, entry.option, entry.want)).record
        const { menu: beforeMenu, ...before } = row.before
        const { menu: afterMenu, ...after } = row.after
        row.textChanged = !same([before.text, before.said, before.replies], [after.text, after.said, after.replies])
        row.stateChanged = !same([before.step, before.changes], [after.step, after.changes])
        row.menuChanged = screenKey(beforeMenu) !== screenKey(afterMenu)
        row.outcomeChanged = before.outcome !== after.outcome
        row.status = row.textChanged || row.stateChanged || row.outcomeChanged ? '反馈或状态不同'
          : row.menuChanged ? '仅菜单不同' : '相同'
      } catch (error) {
        row.status = '无法对比'
        row.reason = errorText(error)
      }
      rows.push(row)
    }
    const counts = Object.fromEntries(['反馈或状态不同', '仅菜单不同', '相同', '无法对比'].map(status =>
      [status, rows.filter(row => row.status === status).length]))
    const summary = Object.entries(counts).map(([label, count]) => `${label} ${count} 条`).join(' · ')
    const lines = ['# 问题对照', '', summary, '', ...rows.flatMap(row => [
      `## ${row.id} · ${row.title}`, '', row.status, row.reason, '',
      ...[row.before, row.after].filter(Boolean).flatMap(record => [
        record.text, ...(record.changes ?? []), record.menu?.choices.map(choice => choice.label).join('、'), '',
      ]),
    ])]
    writeReports(out, 'verify', { world: api.root, counts, issues: rows }, lines.filter(line => line !== undefined).join('\n') + '\n')
    return summary
  })
}

await cli(import.meta.url, async argv => {
  const usage = 'verify.mjs --round <轮目录> --world <另一份游戏目录> [--out <目录>]'
  const args = argsFor(argv, { round: 1, world: 1, out: 1 }, 0, 0, usage)
  const world = requireOption(args.world, 'world', usage)
  const round = outputDirectory(requireOption(args.round, 'round', usage), [world])
  const out = args.out ? outputDirectory(args.out, [world]) : round
  console.log(await withLock(out, '.verify.lock', () => verify(round, world, out)))
})
