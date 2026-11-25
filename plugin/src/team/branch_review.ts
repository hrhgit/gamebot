/*
 * 校验支线提交与结论，准备隔离的试玩快照。
 */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BRANCH_DESTINATIONS } from './prompts.ts'
import { readClassification, splitInvolves } from './branch_classification.ts'
import type { BranchSubmission, BranchVerdict } from './types.ts'

export const BRANCH_BENCH_DIR = fileURLToPath(new URL(
  import.meta.url.endsWith('.ts') ? '../../review/bench' : '../review/bench', import.meta.url,
))

export function cleanSubmission(input: BranchSubmission): BranchSubmission | undefined {
  const { destination } = input
  const entry = input.entry.trim()
  const { involves, classification: legacy } = splitInvolves(input.involves.trim())
  const hasFields = ['length', 'route', 'pacing', 'aftermath'].some(key => Object.hasOwn(input, key))
  const classification = hasFields ? readClassification(input) : legacy
  if (!classification) return
  const impact = input.impact?.trim()
  if (!entry || !involves || !BRANCH_DESTINATIONS.includes(destination) || (destination !== '独立' && !impact)) return
  return { entry, destination, involves, ...classification, ...(destination !== '独立' ? { impact } : {}) }
}

export async function prepareBranchReview(dir: string, workDir: string, teamDir: string, signal: AbortSignal): Promise<void> {
  await mkdir(dir)
  await copyWorldSnapshot(dir, workDir, teamDir, signal)
  signal.throwIfAborted()
  await mkdir(join(dir, 'player'))
}

/** Copy regular files only. Directory links must not lead back into the live game or state. */
export async function copyWorldSnapshot(dir: string, workDir: string, teamDir: string, signal: AbortSignal): Promise<string> {
  const root = await realpath(workDir)
  const state = await realpath(teamDir)
  if (root === state) throw new Error('world and team state share a directory')
  const destination = await realpath(dir)
  const world = join(destination, 'world')
  const absent = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'

  // Enumerate and exclude the same paths for fingerprinting and copying.
  async function visit(folder: string, handle: (path: string, isDirectory: boolean) => Promise<void>): Promise<void> {
    const entries = await readdir(join(root, folder)).catch(error => { if (absent(error)) return []; throw error })
    for (const name of entries.sort()) {
      signal.throwIfAborted()
      const path = folder ? `${folder}/${name}` : name
      const source = join(root, path)
      if (source === state || source === join(state, 'branch-reviews') || source === destination || path.toLowerCase() === 'data/light'
        || ['node_modules', '.git'].includes(name.toLowerCase())) continue
      try {
        const stat = await lstat(source)
        if (stat.isDirectory()) {
          await handle(path, true)
          await visit(path, handle)
        } else if (stat.isFile()) await handle(path, false)
      } catch (error) { if (!absent(error)) throw error }
    }
  }

  async function fingerprint(): Promise<string> {
    const hash = createHash('sha256')
    await visit('', async (path, isDirectory) => {
      if (isDirectory) { hash.update(JSON.stringify(['dir', path])); return }
      const contents = createHash('sha256')
      for await (const chunk of createReadStream(join(root, path), { signal })) contents.update(chunk)
      hash.update(JSON.stringify(['file', path, contents.digest('hex')]))
    })
    return hash.digest('hex')
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    signal.throwIfAborted()
    const before = await fingerprint()
    const capturedAt = new Date().toISOString()
    await mkdir(world)
    await visit('', async (path, isDirectory) => {
      const target = join(world, path)
      if (isDirectory) await mkdir(target)
      else await copyFile(join(root, path), target)
    })
    const after = await fingerprint()
    signal.throwIfAborted()
    if (before === after || attempt === 3) {
      await writeFile(join(destination, 'snapshot.json'), JSON.stringify({
        attempts: attempt,
        consistent: before === after,
        ...(before !== after ? { note: '复制期间工作目录仍有变化，保留最后一次副本。' } : {}),
      }, null, 2))
      return capturedAt
    }
    const target = await realpath(world)
    if (target !== world || dirname(target) !== destination) throw new Error('branch snapshot is outside the attempt directory')
    await rm(target, { recursive: true })
  }
  throw new Error('world snapshot could not be copied')
}

export async function readVerdict(dir: string): Promise<BranchVerdict> {
  const verdict = JSON.parse(await readFile(join(dir, 'verdict.json'), 'utf8')) as BranchVerdict
  const { pass, walkable, complete, rich, notes } = verdict
  if (![pass, walkable, complete, rich].every(value => typeof value === 'boolean')
    || pass !== (walkable && complete && rich) || typeof notes !== 'string' || (!pass && !notes.trim())) {
    throw new Error('invalid branch verdict')
  }
  return { pass, walkable, complete, rich, notes }
}
