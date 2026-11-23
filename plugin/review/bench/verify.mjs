// 用另一份世界执行同一快照上的同一动作。
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual as equal } from 'node:util'
import { diffText, repeatComparable, resultRecord } from './actions.mjs'
import { openWorld } from './kit-loader.mjs'
import { argsFor, cli, errorText, localFile, outputDirectory, readJSON, requireOption, withLock, writeReports } from './files.mjs'
import { roundRecords } from './records.mjs'

function diceOnlyText(before, after) {
  const lines = record => [...(record.prefixes ?? []), record.text].flatMap(part => part.split(/\r?\n/))
  const a = lines(before)
  const b = lines(after)
  if (a.length !== b.length || before.rolls.length !== after.rolls.length) return false
  const numbers = line => [...line.matchAll(/[-+]?\d+(?:\.\d+)?/g)].map(match => Number(match[0]))
  const at = (list, roll) => list.flatMap((line, index) =>
    equal(numbers(line), [roll.total, roll.difficulty]) ? [index] : [])
  const allowed = new Set()
  for (const [index, roll] of before.rolls.entries()) {
    const other = after.rolls[index]
    if (roll.inferred || other.inferred) continue
    const first = at(a, roll)
    const second = at(b, other)
    if (first.length === 1 && second.length === 1 && first[0] === second[0]) allowed.add(first[0])
  }
  const changed = a.flatMap((line, index) => line === b[index] ? [] : [index])
  return changed.length > 0 && changed.every(index => allowed.has(index))
}

export async function verify(round, world, kit, out = round) {
  const play = join(round, 'play')
  const frozenKit = kit ?? (existsSync(play) ? join(play, 'checks', 'kit') : undefined)
  const engine = await openWorld(world, { kit: frozenKit })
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
        if (!sources.has(entry.world)) sources.set(entry.world, openWorld(entry.world, { kit: frozenKit ?? entry.kit }))
        snapshot = (await sources.get(entry.world)).restore(snapshot)
      }
      const state = engine.restore(snapshot)
      const result = repeatComparable(engine, state, entry.option, entry.result)
      row.after = resultRecord(engine, state, result)
      const rawTextChanged = !equal([row.before.text, row.before.prefixes], [row.after.text, row.after.prefixes])
      row.diceLineChanged = rawTextChanged && diceOnlyText(row.before, row.after)
      row.textChanged = rawTextChanged && !row.diceLineChanged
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
      row.status = row.textChanged || row.stateChanged ? '反馈或状态不同'
        : row.menuChanged || row.rollChanged || row.diceLineChanged ? '仅菜单或骰点不同'
          : row.menuChanged === null || uncertain ? '无法对比' : '相同'
      if (row.menuChanged === null) row.reason = '旧记录缺少下一屏菜单，无法核对菜单是否相同'
      if (uncertain) row.reason = [row.reason, '引擎的实际判定分档待核实'].filter(Boolean).join('。')
    } catch (error) {
      row.status = '无法对比'
      row.reason = errorText(error)
    }
    rows.push(row)
  }
  const counts = Object.fromEntries(['反馈或状态不同', '仅菜单或骰点不同', '相同', '无法对比'].map(status =>
    [status, rows.filter(row => row.status === status).length]))
  const summary = Object.entries(counts).map(([label, count]) => `${label} ${count} 条`).join(' · ')
  const rendering = (label, result) => result ? [`**${label}**`, '',
    ...[...(result.prefixes ?? []), result.text || '（无文字）']
      .flatMap(text => text.split('\n').map(line => `> ${line}`)),
    '', diffText(engine, result.diff),
    ...(result.menu ? [`下一屏 · ${result.menu.choices.length} 项${result.menu.choices.length
      ? ' · ' + result.menu.choices.slice(0, 8).map(choice => choice.label).join('、') : ''}`] : []),
    ...(result.rolls ?? []).map((roll, i) => `判定 ${i + 1} · ${roll.actor ? engine.actorName(roll.actor) : '原记录'} · ` +
      `${roll.rolls.join(' + ')}，总点 ${roll.total}，难度 ${roll.difficulty}，${roll.inferred ? '分档待核实' : engine.outcomes[roll.outcome]}`), '',
  ] : []
  const markdown = ['# 问题对照', '', summary, '', ...rows.flatMap(row => [
    `## ${row.id} · ${row.title}`, '',
    [row.place, row.target, row.action, row.status].filter(Boolean).join(' · '), '',
    ...(row.reason ? [row.reason, ''] : []),
    ...(row.textChanged === undefined ? [] : [
      `${row.diceLineChanged ? '非骰点反馈' : '文字'}${row.textChanged ? '不同' : '相同'}，状态变化${row.stateChanged ? '不同' : '相同'}，` +
      `菜单${row.menuChanged === null ? '未知' : row.menuChanged ? '不同' : '相同'}，判定${row.rollChanged === null ? '待核实' : row.rollChanged ? '不同' : '相同'}。`,
      ...(row.outcomeChanged ? ['判定分档或次数已变，请结合两边各自的掷骰结果读反馈。'] : []),
      ...(row.diceLineChanged ? ['反馈只在判定数字行有变化。'] : []),
      '',
    ]),
    ...rendering('原记录', row.before), ...rendering('目标版本', row.after),
  ])].join('\n')
  writeReports(out, 'verify', { world: engine.root, counts, issues: rows }, markdown + '\n')
  return summary
}

await cli(import.meta.url, async argv => {
  const usage = 'verify.mjs --round <轮目录> --world <另一份游戏目录> [--kit <目录>] [--out <目录>]'
  const args = argsFor(argv, { round: 1, world: 1, kit: 1, out: 1 }, 0, 0, usage)
  const world = requireOption(args.world, 'world', usage)
  const round = outputDirectory(requireOption(args.round, 'round', usage), [world])
  const out = args.out ? outputDirectory(args.out, [world]) : round
  console.log(await withLock(out, '.verify.lock', () => verify(round, world, args.kit, out)))
  console.log('报告已写入 verify.md 和 verify.json。')
})
