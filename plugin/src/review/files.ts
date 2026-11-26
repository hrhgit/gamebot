/*
 * 提供整体试玩的安全路径解析和原子写入。
 */
import { randomUUID } from 'node:crypto'
import {
  closeSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync,
  renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

export function readJSON<T>(file: string): T | undefined {
  try { return JSON.parse(readFileSync(file, 'utf8')) as T } catch { return undefined }
}

export function readText(file: string): string {
  try { return readFileSync(file, 'utf8') } catch { return '' }
}

interface WriteOptions {
  temp?: string
  exclusive?: boolean
  beforePublish?(): void
}

export function writeFile(file: string, text: string | Buffer, options: WriteOptions = {}): void {
  mkdirSync(dirname(file), { recursive: true })
  const temp = options.temp ?? `${file}.${randomUUID()}.tmp`
  const fd = openSync(temp, 'wx')
  try {
    try { writeFileSync(fd, text, { flush: true }) } finally { closeSync(fd) }
    options.beforePublish?.()
    if (options.exclusive) linkSync(temp, file)
    else replace(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
}

// On Windows a reader holding the target open makes the rename fail for a moment.
function replace(temp: string, file: string): void {
  for (let attempt = 0; ; attempt++) {
    try { return renameSync(temp, file) } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(code ?? '')) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
    }
  }
}

export const writeJSON = (file: string, data: unknown) => writeFile(file, JSON.stringify(data, null, 2) + '\n')

export function inside(root: string, path: string): boolean {
  const suffix = relative(root, path)
  return !isAbsolute(suffix) && suffix !== '..' && !suffix.startsWith(`..${sep}`)
}

/** Only regular paths beneath a known root are eligible for host-side writes. */
export function localFile(root: string, name: string): string {
  root = resolve(root)
  const target = resolve(root, name)
  if (target === root || !inside(root, target)) throw new Error('路径超出工作目录')
  for (let cursor = target; cursor !== root; cursor = dirname(cursor)) {
    if (lstatSync(cursor, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('路径包含链接或目录联接')
  }
  return target
}

export function scratch(parent: string): { dir: string; remove(): void } {
  const root = realpathSync(parent)
  const dir = mkdtempSync(join(root, '.scratch-'))
  return { dir, remove() {
    const actual = realpathSync(dir)
    if (actual !== dir || dirname(actual) !== root) throw new Error('临时目录位置已变化')
    rmSync(actual, { recursive: true })
  } }
}
