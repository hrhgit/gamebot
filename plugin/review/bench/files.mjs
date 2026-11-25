/*
 * 约束审查台的文件、目录、锁、命令参数和报告落盘。
 */
// 命令参数、UTF-8 文件和本目录的互斥写入。
import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes } from 'node:crypto'
import { appendFileSync, closeSync, existsSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync,
  realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const shortId = (prefix = '') => prefix + randomBytes(4).toString('hex')
const fileChecks = new AsyncLocalStorage()

export function withFileChecks(work) {
  return fileChecks.run({ directories: new Map(), physical: new Map(), outputs: new Set() }, work)
}

export function readJSON(file, fallback) {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch (error) {
    if (error.code === 'ENOENT' && arguments.length === 2) return fallback
    if (error instanceof SyntaxError) throw new Error(`${basename(file)} 的 JSON 损坏，请检查文件`)
    throw error
  }
}

export function readLines(file) {
  let source
  try { source = readFileSync(file, 'utf8') } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  // 另一个审查员可能正在追加最后一行。此前已完成的行仍可供本次读取。
  const lines = source.split(/\r?\n/)
  return lines.flatMap((line, index) => {
    if (!line.trim()) return []
    try { return [JSON.parse(line)] } catch {
      if (index === lines.length - 1) return []
      throw new Error(`${basename(file)} 第 ${index + 1} 行不是完整记录，请检查文件`)
    }
  })
}

export function writeText(file, text) {
  mkdirSync(dirname(file), { recursive: true })
  const temporary = `${file}.${shortId('tmp-')}`
  try {
    writeFileSync(temporary, text, { flag: 'wx' })
    renameSync(temporary, file)
  } finally {
    rmSync(temporary, { force: true })
  }
}

export const writeJSON = (file, value) => writeText(file, JSON.stringify(value, null, 2) + '\n')
export const appendLine = (file, value) => appendFileSync(file, JSON.stringify(value) + '\n')

export async function withLock(directory, name, work, { atomic = false } = {}) {
  directory = outputDirectory(directory)
  mkdirSync(directory, { recursive: true })
  const path = localFile(directory, name)
  let descriptor
  try {
    if (atomic) {
      // A worker can be killed between exclusive creation and writing the PID.
      const staged = `${path}.tmp-${process.pid}-${shortId()}`
      try {
        writeFileSync(staged, String(process.pid), { flag: 'wx' })
        linkSync(staged, path)
      } finally { rmSync(staged, { force: true }) }
    } else {
      descriptor = openSync(path, 'wx')
    }
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('该目录另有命令运行，请等它结束再重试；若上一次异常中断，请确认没有进程后移除锁文件')
    throw error
  }
  try {
    if (descriptor !== undefined) writeFileSync(descriptor, String(process.pid))
    return await work()
  } finally {
    if (descriptor !== undefined) closeSync(descriptor)
    rmSync(path, { force: true })
  }
}

function inside(root, file) {
  const tail = relative(root, file)
  return !isAbsolute(tail) && tail !== '..' && !tail.startsWith('..' + sep)
}

function physical(path, entry) {
  const resolved = resolve(path)
  const cache = fileChecks.getStore()?.physical
  if (cache?.has(resolved)) return cache.get(resolved)
  if (arguments.length === 1) entry = lstatSync(resolved, { throwIfNoEntry: false })
  if (entry) {
    // Not .native: it rewrites case and 8.3 names, and --permission compares paths as given.
    const real = realpathSync(resolved)
    if (entry.isDirectory() && cache) {
      cache.set(resolved, real)
      cache.set(real, real)
    }
    return real
  }
  const parent = dirname(resolved)
  return join(physical(parent), basename(resolved))
}

const protectedRoots = ['play', 'fix', 'merge', 'kit'].map(name =>
  fileURLToPath(new URL(`../../../review/r1/${name}`, import.meta.url)))
const canRead = path => !process.permission || process.permission.has('fs.read', path)

function rejectLink(entry) {
  if (entry?.isSymbolicLink()) throw new Error('记录路径包含符号链接或目录联接，请换用普通目录')
}

function directoryPath(path, checked, entry) {
  if (checked.has(path)) return checked.get(path)
  entry ??= lstatSync(path, { throwIfNoEntry: false })
  rejectLink(entry)
  const actual = physical(path, entry)
  if (entry?.isDirectory()) {
    checked.set(path, actual)
    checked.set(actual, actual)
  }
  return actual
}

// The given directory may itself be a link, as before; links beneath it are refused.
function rootPath(path, checked) {
  if (checked.has(path)) return checked.get(path)
  const entry = lstatSync(path, { throwIfNoEntry: false })
  return entry?.isSymbolicLink() ? physical(path, entry) : directoryPath(path, checked, entry)
}

function directoryWithin(path, root, checked) {
  if (!relative(root, path)) return rootPath(root, checked)
  const actual = directoryPath(path, checked)
  for (let cursor = dirname(path); relative(root, cursor); cursor = dirname(cursor)) {
    directoryPath(cursor, checked)
  }
  return actual
}

export function checkedDirectory(directory, workspace = directory) {
  const path = resolve(directory)
  const root = resolve(workspace)
  const checked = fileChecks.getStore()?.directories ?? new Map()
  // The startup directory and the writable path beneath it belong to the worker.
  if (!inside(root, path)) return directoryPath(path, checked)
  const actual = directoryWithin(path, root, checked)
  if (!inside(rootPath(root, checked), actual)) {
    throw new Error('文件的实际路径超出其目录，请检查记录或目录联接')
  }
  return actual
}

export function outputDirectory(directory, worlds = []) {
  const root = checkedDirectory(directory)
  const refuse = () => { throw new Error('输出目录位于只读游戏或工具目录，请换用独立的审查目录') }
  if (worlds.some(path => inside(physical(path), root))) refuse()
  const outputs = fileChecks.getStore()?.outputs
  if (outputs?.has(root)) return root
  // A restricted player may not even stat the old fixture paths. Keep the
  // lexical exclusions without requesting access to those unrelated worlds.
  if (protectedRoots.some(path => inside(canRead(path) ? physical(path) : resolve(path), root))) refuse()
  for (let cursor = root; ; cursor = dirname(cursor)) {
    const engine = join(cursor, 'api.mjs')
    if (canRead(engine) && existsSync(engine)) {
      throw new Error('输出目录位于游戏内，请换用独立的审查目录')
    }
    if (dirname(cursor) === cursor) break
  }
  outputs?.add(root)
  return root
}

function localPath(root, suffix) {
  if (typeof suffix !== 'string' || !suffix) throw new Error('记录缺少文件路径，请检查记录')
  const file = resolve(root, suffix)
  if (file === root || !inside(root, file)) {
    throw new Error('文件的实际路径超出其目录，请检查记录或目录联接')
  }
  return file
}

export function localFile(directory, suffix) {
  const root = resolve(directory)
  const file = localPath(root, suffix)
  const checked = fileChecks.getStore()?.directories ?? new Map()
  const base = rootPath(root, checked)
  const parent = directoryWithin(dirname(file), root, checked)
  let actual = checked.get(file)
  if (!actual) {
    const entry = lstatSync(file, { throwIfNoEntry: false })
    rejectLink(entry)
    actual = entry?.isDirectory() ? directoryPath(file, checked, entry)
      : entry ? physical(file, entry) : join(parent, basename(file))
  }
  if (!inside(base, actual)) throw new Error('文件的实际路径超出其目录，请检查记录或目录联接')
  return file
}

export const isDirectory = file => statSync(file, { throwIfNoEntry: false })?.isDirectory() ?? false

export function argsFor(argv, options, max, min = max, usage = '') {
  const values = {}
  const words = []
  let literal = false
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i]
    if (word === '--' && !literal) { literal = true; continue }
    if (literal || !word.startsWith('--')) { words.push(word); continue }
    const key = word.slice(2)
    if (!Object.hasOwn(options, key) || Object.hasOwn(values, key)) {
      throw new Error(`选项「${word}」不适用或已重复，请用 ${usage}`)
    }
    const n = options[key]
    const args = argv.slice(i + 1, i + 1 + n)
    if (args.length !== n || args.some(arg => arg.startsWith('--') || !arg.trim())) {
      throw new Error(`「${word}」缺少参数，请用 ${usage}`)
    }
    values[key] = n === 0 ? true : n === 1 ? args[0] : args
    i += n
  }
  if (words.length < min || words.length > max || words.some(word => !word.trim())) {
    throw new Error(`命令参数不完整，请用 ${usage}`)
  }
  return { words, ...values }
}

export function requireOption(value, key, example) {
  if (!value) throw new Error(`缺少 --${key}，请用 ${example}`)
  return value
}

export async function cli(url, main) {
  if (!process.argv[1] ||
      pathToFileURL(resolve(process.argv[1])).href.toLowerCase() !== url.toLowerCase()) return
  try { await withFileChecks(() => main(process.argv.slice(2))) } catch (error) {
    console.error(commandError(error))
    process.exitCode = error?.exitCode === 4 ? 4 : 1
  }
}

export const commandError = error => `错误：${errorText(error).replace(/[。！]+$/, '')}。`

export function errorText(error) {
  if (error?.code === 'ENOENT') return '找不到所需文件，请检查目录、会话或快照路径'
  if (['EACCES', 'EPERM'].includes(error?.code)) return '无法访问所需文件，请检查权限和文件是否占用'
  if (error?.code === 'ERR_MODULE_NOT_FOUND') return '找不到游戏引擎模块，请检查 --world 指向的目录'
  const message = typeof error?.message === 'string' && error.message.replace(/[\r\n]+/g, ' ')
  if (message && (/^[\p{Script=Han}「“（]/u.test(message) || /^\w+[.](?:json|jsonl)\s/u.test(message))) return message
  return '运行游戏或读取记录时出错，请检查游戏版本、输入文件和审查台适配'
}

export function writeReports(directory, name, data, markdown) {
  const run = shortId('R')
  const json = localFile(directory, `${name}.json`)
  const md = localFile(directory, `${name}.md`)
  const stagedJson = `${json}.${run}.tmp`
  const stagedMd = `${md}.${run}.tmp`
  const old = existsSync(json) ? readFileSync(json) : null
  try {
    writeFileSync(stagedJson, JSON.stringify({ ...data, run }, null, 2) + '\n', { flag: 'wx' })
    writeFileSync(stagedMd, markdown.replace('\n', `\n\n报告编号 ${run}\n`), { flag: 'wx' })
    renameSync(stagedJson, json)
    try { renameSync(stagedMd, md) } catch (error) {
      if (old) writeText(json, old)
      else rmSync(json, { force: true })
      throw error
    }
  } finally {
    rmSync(stagedJson, { force: true })
    rmSync(stagedMd, { force: true })
  }
}
