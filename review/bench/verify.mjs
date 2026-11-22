// 用另一份世界执行同一快照上的同一动作。
import { isDeepStrictEqual as equal } from 'node:util'
import { diffText, execute, resultRecord } from './actions.mjs'
import { openWorld, outcomes } from './adapter.mjs'
import { argsFor, cli, errorText, localFile, outputDirectory, readJSON, requireOption, withLock, writeReports } from './files.mjs'
import { roundRecords } from './records.mjs'

export async function verify(round, world) {
  const engine = await openWorld(world)
  const sources = new Map([[engine.root, Promise.resolve(engine)]])
  const issues = roundRecords(round, 'issues.jsonl').filter(({ entry }) => entry.kind === 'issue')
  const rows = []
  for (const { root, entry } of issues) {
    const row = {
      id: entry.id, title: entry.title, place: entry.place?.name, action: entry.option?.label,
      target: entry.option?.targetName, before: entry.result,
    }
    try {
      let snapshot = readJSON(localFile(root, entry.snapshot))
      if (!entry.option) throw new Error('现场记录未指向具体选项，无法执行同一步')
      if (!entry.option.identity) {
        if (!entry.world) throw new Error('旧记录缺少原游戏目录，请在原版重新保存现场')
        if (!sources.has(entry.world)) sources.set(entry.world, openWorld(entry.world))
        snapshot = (await sources.get(entry.world)).restore(snapshot)
      }
      const state = engine.restore(snapshot)
      const result = execute(engine, state, entry.option, { recorded: entry.result })
      row.after = resultRecord(engine, state, result)
      row.textChanged = !equal([row.before.text, row.before.prefixes], [row.after.text, row.after.prefixes])
      row.stateChanged = !equal(row.before.diff, row.after.diff)
      row.menuChanged = row.before.menu ? !equal(row.before.menu, row.after.menu) : null
      const rollShape = row.before.rolls.every(roll => roll.pathIndex !== undefined)
      const legacy = roll => ({ rolls: roll.rolls, total: roll.total, difficulty: roll.difficulty,
        outcome: roll.outcome, dice: roll.dice, after: roll.after, input: roll.input })
      const uncertain = [...row.before.rolls, ...row.after.rolls].some(roll => roll.inferred)
      row.rollChanged = uncertain ? null : !equal(row.before.rolls, rollShape ? row.after.rolls : row.after.rolls.map(legacy)) ||
        result.unmatchedPatches.length > 0
      row.outcomeChanged = !uncertain && !equal(row.before.rolls.map(roll => roll.outcome), row.after.rolls.map(roll => roll.outcome))
      row.unmatchedPatches = result.unmatchedPatches
      row.status = [row.textChanged, row.stateChanged, row.menuChanged, row.rollChanged].some(Boolean)
        ? '不同' : row.menuChanged === null || uncertain ? '无法对比' : '相同'
      if (row.menuChanged === null) row.reason = '旧记录缺少下一屏菜单，无法核对菜单是否相同'
      if (uncertain) row.reason = [row.reason, '引擎的实际判定分档待核实'].filter(Boolean).join('。')
    } catch (error) {
      row.status = '无法对比'
      row.reason = errorText(error)
    }
    rows.push(row)
  }
  const counts = Object.fromEntries(['不同', '相同', '无法对比'].map(status =>
    [status, rows.filter(row => row.status === status).length]))
  const summary = Object.entries(counts).map(([label, count]) => `${label} ${count} 条`).join(' · ')
  const rendering = (label, result) => result ? [`**${label}**`, '',
    ...[...(result.prefixes ?? []), result.text || '（无文字）']
      .flatMap(text => text.split('\n').map(line => `> ${line}`)),
    '', diffText(engine, result.diff),
    ...(result.menu ? [`下一屏 · ${result.menu.choices.length} 项${result.menu.choices.length
      ? ' · ' + result.menu.choices.slice(0, 8).map(choice => choice.label).join('、') : ''}`] : []),
    ...(result.rolls ?? []).map((roll, i) => `判定 ${i + 1} · ${roll.actor ? engine.actorName(roll.actor) : '原记录'} · ` +
      `${roll.rolls.join(' + ')}，总点 ${roll.total}，难度 ${roll.difficulty}，${roll.inferred ? '分档待核实' : outcomes[roll.outcome]}`), '',
  ] : []
  const markdown = ['# 问题对照', '', summary, '', ...rows.flatMap(row => [
    `## ${row.id} · ${row.title}`, '',
    [row.place, row.target, row.action, row.status].filter(Boolean).join(' · '), '',
    ...(row.reason ? [row.reason, ''] : []),
    ...(row.textChanged === undefined ? [] : [
      `文字${row.textChanged ? '不同' : '相同'}，状态变化${row.stateChanged ? '不同' : '相同'}，` +
      `菜单${row.menuChanged === null ? '未知' : row.menuChanged ? '不同' : '相同'}，判定${row.rollChanged === null ? '待核实' : row.rollChanged ? '不同' : '相同'}。`,
      ...(row.outcomeChanged ? ['判定分档或次数已变，请结合两边各自的掷骰结果读反馈。'] : []),
      ...(row.unmatchedPatches?.length ? ['目标版缺少原来指定过的判定，已按目标版的自然骰流执行。'] : []), '',
    ]),
    ...rendering('原记录', row.before), ...rendering('目标版本', row.after),
  ])].join('\n')
  writeReports(round, 'verify', { world: engine.root, counts, issues: rows }, markdown + '\n')
  return summary
}

await cli(import.meta.url, async argv => {
  const usage = 'verify.mjs --round <轮目录> --world <另一份游戏目录>'
  const args = argsFor(argv, { round: 1, world: 1 }, 0, 0, usage)
  const world = requireOption(args.world, 'world', usage)
  const round = outputDirectory(requireOption(args.round, 'round', usage), [world])
  console.log(await withLock(round, '.verify.lock', () => verify(round, world)))
  console.log('报告已写入 verify.md 和 verify.json。')
})
