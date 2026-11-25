// 案例会话只读已生成的回应，记问题时沿用普通试玩的证据格式。
import { dirname, resolve } from 'node:path'
import { isDeepStrictEqual as equal } from 'node:util'
import { execute, resultRecord } from './actions.mjs'
import { appendLine, argsFor, localFile, readJSON, shortId } from './files.mjs'
import { playerRecords, reviewNote } from './records.mjs'
import { newScreen, rememberScreen, saveSession } from './session.mjs'

export function caseRows(file, who) {
  const rows = readJSON(file)
  if (!Array.isArray(rows)) throw new Error('案例清单应是数组')
  const owners = who.split(',').map(id => id.trim())
  if (owners.some(id => !id) || new Set(owners).size !== owners.length) throw new Error('案例对象名单含空项或重复编号')
  const groups = Map.groupBy(rows.filter(row => row?.category === '成对' && row.snapshot && row.offSnapshot), row => row.who)
  return owners.flatMap(id => {
    const group = groups.get(id)
    if (!group) throw new Error(`对象「${id}」没有可看的成对案例`)
    return group
  })
}

export function caseScreen(context, argv) {
  const { session } = context
  const { file, who, seen } = session.cases
  const rows = caseRows(file, who)
  const [number] = argsFor(argv, {}, 1, 0, 'case [序号]').words
  const index = number === undefined ? rows.findIndex((_, i) => !seen.includes(i)) : Number(number) - 1
  if (number === undefined && index === -1) return '案例已全部看完。可以用 note done 写总结，或按序号回看。'
  const row = rows[index]
  if (!row || (number !== undefined && !/^\d+$/.test(number))) throw new Error('没有这个案例序号')
  const screen = session.screen = newScreen()
  const on = `${screen.key}-1`, off = `${screen.key}-2`
  screen.refs[on] = { index, side: 'on' }
  screen.refs[off] = { index, side: 'off' }
  if (!seen.includes(index)) seen.push(index)
  const differentPrefixes = !equal(row.onPrefixes, row.offPrefixes)
  const text = [
    `案例 ${index + 1}/${rows.length} · ${row.name} · ${row.place}`,
    row.meaning && `规则含义 · ${row.meaning}`,
    `假设 · ${row.assumptions.join('；')}`, `触发 · ${row.option.label}`,
    '', `条件成立时 · ${on}`, ...(differentPrefixes ? row.onPrefixes ?? [] : []), row.on || '（无文字）',
    '', `条件不成立时 · ${off}`, ...(differentPrefixes ? row.offPrefixes ?? [] : []), row.off || '（无文字）',
    ...(!differentPrefixes && row.on === row.off ? ['', '两边的回应一字不差。'] : []),
  ].filter(line => line !== undefined && line !== null).join('\n')
  rememberScreen(session, text)
  saveSession(context)
  return text
}

export function caseNote(context, kind, [id, title, details]) {
  const { root, engine, session } = context
  if (kind === 'same') {
    const { entry } = playerRecords(root, 'issues.jsonl').find(({ entry }) => entry.id === id && entry.kind === 'issue') ?? {}
    if (!entry) throw new Error('请附议自己已经记录的问题编号')
    const agreement = shortId('S')
    appendLine(localFile(root, 'issues.jsonl'), { kind, id: agreement, issue: id, details: title, place: entry.place, text: entry.result.text })
    return `已附议 ${id} · ${agreement}`
  }
  const ref = Object.hasOwn(session.screen.refs, id) && session.screen.refs[id]
  if (!ref) throw new Error('编号不在当前案例，请用 case 查看')
  const { file, who } = session.cases
  const row = caseRows(file, who)[ref.index]
  if (!row) throw new Error('当前案例已失效，请用 case 查看')
  const snapshot = readJSON(localFile(dirname(file), ref.side === 'on' ? row.snapshot : row.offSnapshot))
  if (resolve(snapshot.world) !== engine.root) throw new Error('案例快照与所选游戏不一致')
  const state = engine.restore(snapshot.snapshot)
  const result = execute(engine, state, row.option)
  if (!equal([result.text, result.prefixes], [row[ref.side], row[`${ref.side}Prefixes`]])) {
    throw new Error('重做的回应与案例不一致，请重新生成报告')
  }
  return `已记${kind === 'issue' ? '问题' : '亮点'} ${reviewNote({ ...context, state }, kind, { option: result.option },
    resultRecord(engine, state, result), title, details)}`
}
