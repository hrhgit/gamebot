import { existsSync, mkdirSync, statSync, unlinkSync, utimesSync } from 'node:fs'
import { join } from 'node:path'

export const builders = ['content/build.mjs', 'build/bundle.mjs']

// Stamp only the disposable copy. Rewriting even an identical file identifies
// it as a builder output, independently of its filename.
const inputTime = new Date('2000-01-01T00:00:00Z')
export function prepareBuild(copy, files) {
  mkdirSync(join(copy, 'data', 'world'), { recursive: true })
  for (const name of files) {
    if (name.startsWith('data/world/') || name === 'web/world-data.js') utimesSync(join(copy, name), inputTime, inputTime)
  }
}

export function buildOutputs(builder, copy, files, previous = []) {
  const output = name => builder === builders[0] ? name.startsWith('data/world/') : name === 'web/world-data.js'
  const written = new Set()
  for (const name of files) {
    if (output(name) && statSync(join(copy, name)).mtimeMs !== inputTime.getTime()) written.add(name)
  }
  // Do not feed an obsolete, previously generated part to the bundler.
  for (const name of previous) {
    if (output(name) && !written.has(name) && existsSync(join(copy, name))) unlinkSync(join(copy, name))
  }
  return [...written]
}
