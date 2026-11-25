/*
 * 提供整体试玩的安全路径解析、原子写入与锁清理。
 */
import { randomUUID } from 'node:crypto'
import {
  closeSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync,
  renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const home = new URL(import.meta.url.endsWith('.ts') ? '../../review/' : '../review/', import.meta.url)
export const BENCH_DIR = fileURLToPath(new URL('bench', home))
export const KIT_DIR = fileURLToPath(new URL('kit', home))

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

function removeDeadLockFile(lock: string, owner?: string): void {
  const before = lstatSync(lock, { throwIfNoEntry: false })
  if (!before?.isFile()) return
  const pidText = owner ?? readText(lock).trim()
  const pid = Number(pidText)
  if (!/^\d+$/.test(pidText) || !Number.isSafeInteger(pid) || pid < 1 || pid > 2_147_483_647) return
  try { process.kill(pid, 0) } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') return
    const current = lstatSync(lock, { throwIfNoEntry: false })
    if (current?.isFile() && current.ino === before.ino && current.mtimeMs === before.mtimeMs &&
        (owner !== undefined || readText(lock).trim() === pidText)) unlinkSync(lock)
  }
}

/** A killed process can leave both the published bench lock and its staging file. */
export function removeDeadLock(root: string, name: string): void {
  removeDeadLockFile(localFile(root, name))
  if (name !== '.bench.lock') return
  try {
    for (const file of readdirSync(root, { withFileTypes: true })) {
      const staged = /^\.bench\.lock\.tmp-(?:(\d+)-)?[a-f0-9]{8}$/.exec(file.name)
      if (staged && file.isFile()) removeDeadLockFile(join(root, file.name), staged[1])
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

export type Manifest = Record<string, string>
export function scratch(parent: string): { dir: string; remove(): void } {
  const root = realpathSync(parent)
  const dir = mkdtempSync(join(root, '.scratch-'))
  return { dir, remove() {
    const actual = realpathSync(dir)
    if (actual !== dir || dirname(actual) !== root) throw new Error('临时目录位置已变化')
    rmSync(actual, { recursive: true })
  } }
}
