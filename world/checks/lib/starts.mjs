/*
 * 读取作者登记的起点，按公开选项重放，并校验公开位置标识。
 */
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { StartError } from '../kit/routes.mjs'

export const startId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(value)
const nonempty = value => typeof value === 'string' && value.trim() !== ''
const named = value => value && nonempty(value.id) && nonempty(value.name)
export const validPosition = value => !!(value && named(value.stage) && (value.ending === null || named(value.ending)))

export { StartError, replayStart } from '../kit/routes.mjs'

export class StartFileError extends StartError {}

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
  const missing = cause => new StartFileError(`读取时找不到起点 ${id} 的文件 records/starts/${id}.json`, { cause })
  const stat = file && lstatSync(file, { throwIfNoEntry: false })
  if (!stat) throw missing()
  if (!stat.isFile()) throw new StartFileError(`起点 ${id} 的路径 records/starts/${id}.json 不是普通文件`)
  let row
  try { row = JSON.parse(readFileSync(file, 'utf8')) }
  catch (error) {
    if (error?.code === 'ENOENT') throw missing(error)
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
      (action.outcome === undefined || nonempty(action.outcome)) &&
      (action.actualOutcome === undefined || nonempty(action.actualOutcome)))) {
    throw new StartError(`起点 ${id} 的字段格式有误，见 records/starts/README.md`)
  }
  return row
}
