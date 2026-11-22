// Prepares the team's working directory and a dsh profile of its own, "gamebot". Existing profiles are only read.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { relative, resolve } from 'node:path'
import { runDsh, projectRoot } from './dsh.mjs'

const PROFILE = 'gamebot'
const PORT = 5427
const home = resolve(process.env.DSH_HOME ?? resolve(homedir(), '.dsh'))
const profile = resolve(home, 'profiles', PROFILE)
const repoDir = resolve(projectRoot, '..', 'repo')
const poolPath = resolve(projectRoot, '..', 'data', 'light_pool.jsonl')
const workDir = resolve(projectRoot, '..', 'world')

if (!existsSync(resolve(projectRoot, 'lib', 'index.js'))) throw new Error('The plugin is not built yet: run "pnpm build" first.')
if (!existsSync(poolPath)) throw new Error(`The source pool is missing: ${poolPath}\nExport it with: python -I -X utf8 tools/export_light_pool.py data/light_raw/light-unseen-processed2.pkl data/light_pool.jsonl`)

// The team's working directory: the direction, the empty record files and the notes on the data. Nothing that is already there
// is replaced, because from the first start on these files belong to the agents.
const lightDir = resolve(workDir, 'data', 'light')
if (!existsSync(resolve(lightDir, 'rooms.jsonl')) || !existsSync(resolve(lightDir, 'dialogues.jsonl'))) {
  throw new Error(`The LIGHT data for the team is missing: ${lightDir}\nExport it with: python -I -X utf8 tools/export_light_world.py data/light_raw world/data/light`)
}
const seeded = []
function seed(from, to) {
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = resolve(from, entry.name)
    const target = resolve(to, entry.name)
    if (entry.isDirectory()) {
      mkdirSync(target, { recursive: true })
      seed(source, target)
    } else if (!existsSync(target)) {
      copyFileSync(source, target)
      seeded.push(relative(workDir, target))
    }
  }
}
seed(resolve(projectRoot, 'seed'), workDir)
if (seeded.length) console.log(`Working directory prepared: ${seeded.join(', ')}`)

// On Windows, dsh confines the agents' shell commands to the working directory by labelling that directory, and it may only
// do so where the signed-in account has full control. A folder that merely inherits "modify" from the drive makes every
// command fail ("windows-acl workspace grant failed"), so the account is given full control of this one folder.
if (process.platform === 'win32') {
  const account = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`
  const listed = spawnSync('icacls', [workDir], { encoding: 'utf8' })
  const own = (listed.stdout ?? '').split(/\r?\n/).find(line => line.toLowerCase().includes(`${account.toLowerCase()}:`))
  if (!own || !/\(F\)/.test(own)) {
    const granted = spawnSync('icacls', [workDir, '/grant', `${account}:(OI)(CI)F`], { encoding: 'utf8' })
    if (granted.status !== 0) throw new Error(`Could not give ${account} full control of ${workDir}; the agents' shell commands will not run there.`)
    console.log(`Gave ${account} full control of ${workDir} (needed by the dsh command sandbox).`)
  }
}

if (!existsSync(resolve(profile, 'package.json'))) {
  await runDsh(['--profile', PROFILE, '--from-default-profile', 'web', '--dump-config'], { quiet: true })
}
await runDsh(['plugin', '--profile', PROFILE, 'add', projectRoot], { quiet: true })

/** The model provider entry ("llm-pi-ai") of an existing profile, copied as text so that nothing in it is interpreted or shown. */
function providerEntry() {
  for (const source of ['web', 'headless', 'desktop']) {
    const file = resolve(home, 'profiles', source, 'cordis.patch.yml')
    if (!existsSync(file)) continue
    const lines = readFileSync(file, 'utf8').split(/\r?\n/)
    const start = lines.findIndex(line => /^- id: llm-pi-ai\b/.test(line))
    if (start < 0) continue
    let end = start + 1
    while (end < lines.length && !/^(- |#)/.test(lines[end])) end++
    const block = lines.slice(start, end).join('\n').trimEnd()
    if (/^\s+magpie:/m.test(block)) return { source, block }
  }
  return undefined
}

const patchPath = resolve(profile, 'cordis.patch.yml')
const current = existsSync(patchPath) ? readFileSync(patchPath, 'utf8') : ''
const content = current.split('\n').filter(line => !line.trimStart().startsWith('#')).join('\n').trim()
if (content === '' || content === '[]') {
  const provider = providerEntry()
  const own = [
    '- id: dsh-gamebot-growth',
    '  config:',
    `    repoDir: ${JSON.stringify(repoDir)}`,
    `    poolPath: ${JSON.stringify(poolPath)}`,
    '    autoStart: true',
    '- id: webserver',
    '  config:',
    '    host: 127.0.0.1',
    `    port: ${PORT}`,
  ].join('\n')
  writeFileSync(patchPath, `${own}\n${provider ? `${provider.block}\n` : ''}`)
  console.log(provider
    ? `Model provider settings copied from the "${provider.source}" profile.`
    : 'No profile with the "magpie" provider was found; add the provider to the gamebot profile before starting.')
} else if (!current.includes('id: dsh-gamebot-growth')) {
  throw new Error(`The profile already has other settings; add the dsh-gamebot-growth entry by hand: ${patchPath}`)
}
await runDsh(['--profile', PROFILE, '--dump-config'], { quiet: true })
console.log(`Profile ready: ${profile}\nWorking directory: ${workDir}\nWeb UI: http://127.0.0.1:${PORT}`)
