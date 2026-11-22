import { createHash, randomUUID } from 'node:crypto'
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync,
  renameSync, rmSync, rmdirSync, unlinkSync, writeFileSync,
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

export function writeFile(file: string, text: string | Buffer): void {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${randomUUID()}.tmp`
  try {
    writeFileSync(temp, text, { flag: 'wx' })
    renameSync(temp, file)
  } finally {
    if (existsSync(temp)) unlinkSync(temp)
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

/** A killed process cannot remove its bench lock in its finally block. */
export function removeDeadLock(root: string, name: string): void {
  const lock = localFile(root, name)
  const before = lstatSync(lock, { throwIfNoEntry: false })
  if (!before?.isFile()) return
  const pidText = readText(lock).trim()
  const pid = Number(pidText)
  if (!/^\d+$/.test(pidText) || !Number.isSafeInteger(pid) || pid < 1 || pid > 2_147_483_647) return
  try { process.kill(pid, 0) } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') return
    const current = lstatSync(lock, { throwIfNoEntry: false })
    if (current?.ino === before.ino && current.mtimeMs === before.mtimeMs && readText(lock).trim() === pidText) unlinkSync(lock)
  }
}

export type Manifest = Record<string, string>

function excluded(path: string, name: string): boolean {
  const base = name.toLowerCase()
  return path.toLowerCase() === 'data/light' || ['.git', 'node_modules', '.dsh'].includes(base)
    || base === '.env' || base.startsWith('.env.') || /\.(?:key|pem|pfx|p12)$/.test(base)
}

export function inventory(root: string, exclude?: string): Manifest {
  const files: Array<[string, string]> = []
  const actual = realpathSync(root)
  function visit(folder: string): void {
    for (const entry of readdirSync(join(actual, folder), { withFileTypes: true })) {
      const path = folder ? `${folder}/${entry.name}` : entry.name
      const absolute = join(actual, path)
      if (absolute === exclude || excluded(path, entry.name)) continue
      if (entry.isDirectory()) visit(path)
      else if (entry.isFile()) files.push([path, createHash('sha256').update(readFileSync(absolute)).digest('hex')])
      else throw new Error(`目录包含链接或特殊文件：${path}`)
    }
  }
  visit('')
  return Object.fromEntries(files)
}

export function differences(before: Manifest, after: Manifest): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
    .filter(file => before[file] !== after[file])
}

export function copyFiles(from: string, to: string, files: Manifest): void {
  mkdirSync(to, { recursive: true })
  for (const name of Object.keys(files)) {
    const dest = localFile(to, name)
    mkdirSync(dirname(dest), { recursive: true })
    copyFileSync(localFile(from, name), dest)
  }
}

/** Replace only files in the approved diff. Remove empty directories only when necessary. */
export function applyFiles(from: string, to: string, changes: readonly string[], target: Manifest): void {
  for (const name of changes) if (!Object.hasOwn(target, name)) {
    const path = localFile(to, name)
    if (lstatSync(path, { throwIfNoEntry: false })?.isFile()) unlinkSync(path)
  }
  for (const name of changes) if (Object.hasOwn(target, name)) {
    const path = localFile(to, name)
    if (lstatSync(path, { throwIfNoEntry: false })?.isDirectory()) {
      // A directory-to-file change can leave empty parents from the preceding deletions.
      const removeEmpty = (dir: string) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          if (entry.isDirectory()) removeEmpty(localFile(dir, entry.name))
        }
        rmdirSync(dir)
      }
      removeEmpty(path)
    }
    writeFile(path, readFileSync(localFile(from, name)))
  }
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
