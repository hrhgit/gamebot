// 命令参数、UTF-8 文件和本目录的互斥写入。
import { randomBytes } from 'node:crypto'
import { appendFileSync, closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync,
  realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const shortId = (prefix = '') => prefix + randomBytes(4).toString('hex')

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

export async function withLock(directory, name, work) {
  directory = outputDirectory(directory)
  mkdirSync(directory, { recursive: true })
  const path = localFile(directory, name)
  let descriptor
  try { descriptor = openSync(path, 'wx') } catch (error) {
    if (error.code === 'EEXIST') throw new Error('该目录另有命令运行，请等它结束再重试；若上一次异常中断，请确认没有进程后移除锁文件')
    throw error
  }
  try {
    writeFileSync(descriptor, String(process.pid))
    return await work()
  } finally {
    closeSync(descriptor)
    rmSync(path, { force: true })
  }
}

function inside(root, file) {
  const tail = relative(root, file)
  return !isAbsolute(tail) && tail !== '..' && !tail.startsWith('..' + sep)
}

function physical(path) {
  const resolved = resolve(path)
  if (lstatSync(resolved, { throwIfNoEntry: false })) return realpathSync(resolved)
  const parent = dirname(resolved)
  return join(physical(parent), basename(resolved))
}

const protectedRoots = ['play', 'fix', 'merge', 'kit'].map(name =>
  fileURLToPath(new URL(`../../../review/r1/${name}`, import.meta.url)))
const canRead = path => !process.permission || process.permission.has('fs.read', path)

export function outputDirectory(directory, worlds = []) {
  const root = physical(directory)
  // A restricted player may not even stat the old fixture paths. Keep the
  // lexical exclusions without requesting access to those unrelated worlds.
  const protectedWorlds = [
    ...protectedRoots.map(path => canRead(path) ? physical(path) : resolve(path)),
    ...worlds.map(physical),
  ]
  if (protectedWorlds.some(world => inside(world, root))) {
    throw new Error('输出目录位于只读游戏或工具目录，请换用独立的审查目录')
  }
  for (let cursor = root; ; cursor = dirname(cursor)) {
    const engine = join(cursor, 'engine', 'game.mjs')
    if (canRead(engine) && existsSync(engine)) {
      throw new Error('输出目录位于游戏内，请换用独立的审查目录')
    }
    if (dirname(cursor) === cursor) break
  }
  return root
}

export function localFile(directory, suffix) {
  if (typeof suffix !== 'string' || !suffix) throw new Error('记录缺少文件路径，请检查记录')
  const root = resolve(directory)
  const file = resolve(root, suffix)
  if (file === root || !inside(root, file) || !inside(physical(root), physical(file))) {
    throw new Error('文件的实际路径超出其目录，请检查记录或目录联接')
  }
  // 即使链接恰好指向目录内，也避免将已有资料误当成审查员的输出文件。
  for (let cursor = file; cursor !== root; cursor = dirname(cursor)) {
    if (lstatSync(cursor, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error('记录路径包含符号链接或目录联接，请换用普通目录')
    }
  }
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
  try { await main(process.argv.slice(2)) } catch (error) {
    console.error(`错误：${errorText(error).replace(/[。！]+$/, '')}。`)
    process.exitCode = 1
  }
}

export function errorText(error) {
  if (error.code === 'ENOENT') return '找不到所需文件，请检查目录、会话或快照路径'
  if (['EACCES', 'EPERM'].includes(error.code)) return '无法访问所需文件，请检查权限和文件是否占用'
  if (error.code === 'ERR_MODULE_NOT_FOUND') return '找不到游戏引擎模块，请检查 --world 指向的目录'
  const message = error.message?.replace(/[\r\n]+/g, ' ')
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
