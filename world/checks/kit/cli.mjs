/*
 * 命令行只解析参数与显示结果，公开游戏逻辑由 inspect 模块提供。
 */
import { writeFile } from 'node:fs/promises'
import { openGame } from './index.mjs'
import { readOutlines } from '../lib/outlines.mjs'
import { startId } from '../lib/starts.mjs'
import { branchMaterial, materialText } from './graph.mjs'
import { compareRoutes, expandSegment, findRoutes, references, unknownReads, walkSegment } from './inspect.mjs'

const menuText = row => row.choices.map(choice => `${choice.label} [${choice.id}]${choice.disabled ? ' 不可选：' + choice.reason : ''}`).join('、') || '无'
const screenText = row => [...row.text,
  ...(row.position ? [`位置 ${row.position.stage.name} [${row.position.stage.id}]${row.position.ending ? ' · ' + row.position.ending.name : ''}`] : []),
  '选项 ' + menuText(row), ...(row.changes.length ? ['变化 ' + row.changes.join('、')] : [])].join('\n')

const names = { 走一段: 'walk', 展开: 'expand', 找路: 'find', 对比: 'compare', 查引用: 'refs', 导出: 'export' }
const [, , raw, ...args] = process.argv
const command = names[raw] ?? raw
if (!command || command === '--help') {
  console.log('node checks/kit/cli.mjs <walk|expand|find|compare|refs|material|export> <JSON> [--world PATH] [--json]')
} else try {
  const path = args.indexOf('--world')
  const world = path < 0 ? undefined : args.splice(path, 2)[1]
  const json = args.includes('--json')
  const input = JSON.parse(args.find(value => value !== '--json') ?? '{}')
  const api = await openGame(world)
  const actions = { walk: walkSegment, expand: expandSegment, find: findRoutes, compare: compareRoutes }
  let result
  if (Object.hasOwn(actions, command)) result = await actions[command](api, input)
  else if (command === 'refs') {
    const rows = references(await api.content(), input.key)
    const limit = input.limit ?? 100
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('limit 须为 1 至 1000')
    result = { rows: rows.slice(0, limit), omitted: Math.max(0, rows.length - limit) }
  } else if (command === 'material') {
    result = branchMaterial(await api.content(), input.block, readOutlines(api.root).blocks)
    if (!json) result = materialText(result)
  } else if (command === 'export') {
    const { route } = await walkSegment(api, input)
    if (!startId(input.id) || ![input.author, input.name, input.why, input.expect].every(value => typeof value === 'string' && value.trim()))
      throw new Error('导出需要 id、author、name、why、expect')
    result = { ...route, author: input.author, name: input.name, why: input.why, expect: input.expect }
    if (input.file) await writeFile(input.file, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' })
  } else throw new Error('未知命令，请用 --help')
  if (!json && ['walk', 'expand', 'compare', 'refs'].includes(command)) {
    const scope = command === 'expand' && input.block ? `块 ${input.block}` : '公开内容'
    const bounds = {
      walk: '只重放给定路线',
      expand: `从指定起点展开至多 ${result.depth} 层${result.depthLimited ? '，已到深度上限，更深处未知' : ''}`,
      compare: input.routes ? '只比较给定路线和末屏' : '只比较同屏选项的直接结果；引用是静态声明，后续可达性未核对',
      refs: `只查内容声明中与 ${input.key} 匹配的引用`,
    }
    console.log(`范围 ${scope} · ${bounds[command]}`)
    const unknown = await api.content().then(unknownReads, () => undefined)
    if (unknown === undefined) console.log('依赖未知：内容声明不可用')
    else if (unknown.length) console.log(`依赖未知：${unknown.length} 处函数未声明 reads（${unknown.slice(0, 3).map(row => row.id).join('、')}）`)
  }
  if (!json && command === 'compare') {
    const shown = new Map()
    for (const row of result.cases) {
      const key = JSON.stringify([row.id, row.label, row.outcome, row.writes, row.next, row.unavailable])
      const existing = shown.get(key)
      if (existing) existing.modes.push(row.forced)
      else shown.set(key, { ...row, modes: [row.forced] })
    }
    const menus = new Map()
    const read = new Set()
    for (const row of shown.values()) {
      console.log(`${row.label}${row.id ? '（' + row.id + '）' : ''}${row.outcome ? ' · ' + row.outcome +
        (row.modes.includes(false) && row.modes.includes(true) ? '（自然与指定相同）' : '') : ''}`)
      if (row.unavailable) { console.log('  ' + row.unavailable); continue }
      console.log('  写入 ' + (row.writes.join('、') || '无公开写入'))
      for (const { key, readers } of row.readLater) if (!read.has(key)) {
        read.add(key)
        const useful = readers.slice(0, 4)
        console.log('  ' + key + ' → ' +
          (useful.map(item => item.id + (item.file ? ' [' + item.file + ']' : '')).join('、') || '未登记读取') +
          (readers.length > useful.length ? `，另 ${readers.length - useful.length} 处可用 refs 查` : ''))
      }
      const menu = row.next ? menuText(row.next) : '无'
      const known = menus.get(menu)
      if (known) console.log(`  下一屏菜单同 ${known}`)
      else { menus.set(menu, row.id ?? row.label); console.log('  下一屏菜单 ' + menu) }
      if (row.next?.text.length) console.log('  当时文字 ' + row.next.text.join('／'))
    }
    if (result.omitted) console.log(`另有 ${result.omitted} 档未列出`)
  } else if (!json && command === 'walk') {
    console.log('走法 ' + JSON.stringify(result.route))
    for (const row of result.screens) console.log((row.choice ? `\n选择 ${row.choice}${row.outcome ? ' / ' + row.outcome : ''}` : '开局') + '\n' + screenText(row))
  } else if (!json && command === 'expand') {
    for (const row of result.rows) console.log((row.path.map(action => action.choice + (action.outcome ? '/' + action.outcome : '')).join(' → ') || '起点') +
      '\n' + (row.error ?? screenText(row.screen)) + '\n')
    if (result.omitted) console.log(`另有 ${result.omitted} 个已知后继未展开，更深后继未知`)
  } else if (!json && command === 'refs') {
    for (const row of result.rows) console.log(`${row.id}${row.file ? ' [' + row.file + ']' : ''} 写 ${row.writes.join('、') || '无'}；读 ${row.reads.join('、') || '无'}`)
    if (result.omitted) console.log(`另有 ${result.omitted} 条引用未列出`)
  } else if (!json && command === 'find') {
    console.log(result.status + (result.incomplete ? '（覆盖未完）' : ''))
    for (const row of result.routes) console.log(JSON.stringify(row.route) + '\n' + row.text.join('\n') + '\n选项 ' + menuText(row) + (row.choiceStatus ? '\n' + row.choiceStatus : ''))
    if (result.differences.length) console.log('不同动作 ' + JSON.stringify(result.differences))
    if (result.omitted) console.log(`另有 ${result.omitted} 条已知路线未列出`)
  } else console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2))
} catch (error) {
  console.error(error.message)
  process.exitCode = error.exitCode ?? 1
}
