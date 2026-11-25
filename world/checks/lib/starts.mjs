/*
 * 读取作者登记的起点，按公开选项重放，并校验公开位置标识。
 */
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const startId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(value)
const nonempty = value => typeof value === 'string' && value.trim() !== ''
const named = value => value && nonempty(value.id) && nonempty(value.name)
export const validPosition = value => !!(value && named(value.stage) && (value.ending === null || named(value.ending)))

export class StartError extends Error {
  exitCode = 4
}

function directory(world) {
  const records = join(world, 'records')
  const starts = join(records, 'starts')
  for (const path of [records, starts]) {
    const entry = lstatSync(path, { throwIfNoEntry: false })
    if (!entry) return
    if (!entry.isDirectory()) throw new StartError('起点目录 records/starts 必须是普通目录')
  }
  return starts
}

export function listStarts(world) {
  const dir = directory(world)
  return dir ? readdirSync(dir).filter(file => file.endsWith('.json')).sort().map(file => file.slice(0, -5)) : []
}

function readEntry(world, id) {
  if (!startId(id)) throw new StartError('起点编号须为小写字母、数字、连字符或下划线，最多 64 字符')
  const dir = directory(world)
  const file = dir && join(dir, id + '.json')
  if (!file || !lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
    throw new StartError(`起点 ${id} 缺少普通文件 records/starts/${id}.json`)
  }
  let row
  try { row = JSON.parse(readFileSync(file, 'utf8')) }
  catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    throw new StartError(`起点 ${id} 的 JSON 格式有误`)
  }
  return row
}

const validAuthor = author => typeof author === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(author)
export function readStartAuthor(world, id) {
  const author = readEntry(world, id)?.author
  return validAuthor(author) ? author : undefined
}

export function readStart(world, id) {
  const row = readEntry(world, id)
  if (!row || ![row.name, row.why, row.expect].every(nonempty) || !validAuthor(row.author) ||
    !Number.isInteger(row.seed) || row.seed < 1 || row.seed > 0xffffffff ||
    !Array.isArray(row.actions) || !row.actions.every(action => action && nonempty(action.choice) &&
      (action.outcome === undefined || nonempty(action.outcome)))) {
    throw new StartError(`起点 ${id} 的字段格式有误，见 records/starts/README.md`)
  }
  return row
}

export async function replayStart(api, id, entry, move) {
  let state, initial
  try {
    state = await api.start(entry.seed)
    initial = await api.choices(state)
  } catch (error) { throw new StartError(`起点 ${id} 开局失败：${error.message}`, { cause: error }) }
  let position = { state, menu: initial }
  const actions = []
  for (const [index, { choice, outcome }] of entry.actions.entries()) {
    const option = position.menu.choices.find(row => row.id === choice)
    const menu = () => position.menu.choices.map(row => `${row.label}（${row.id}${
      row.outcomes ? `；可指定 ${row.outcomes.map(item => item.id).join('、')}` : ''}）`).join('、') || '无'
    const broken = reason => new StartError(`起点 ${id} 第 ${index + 1} 步：${reason}。当时选项：${menu()}`)
    if (!option) throw broken(`选项 ${choice} 已不可选`)
    if (outcome !== undefined && !option.outcomes?.some(row => row.id === outcome)) {
      throw broken(`选项 ${choice} 已不能指定 ${outcome}`)
    }
    let next
    try { next = await move(position, option, outcome, broken) }
    catch (error) { throw error instanceof StartError ? error : broken(error.message) }
    actions.push({ option, want: outcome, record: next.record })
    position = next
  }
  return { initial, actions, position }
}
