import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { argsFor, cli, localFile, requireOption, writeText } from './bench/files.mjs'

export function installKit(world, { force = false } = {}) {
  const root = realpathSync(world)
  if (!existsSync(join(root, 'engine', 'game.mjs'))) throw new Error('目标目录缺少游戏引擎，请检查 --world')
  const target = localFile(root, 'checks/kit')
  if (existsSync(target) && !force) throw new Error('目标已有 checks/kit，请用 --force 明确覆盖')
  const template = fileURLToPath(new URL('./kit/', import.meta.url))
  const checks = dirname(target)
  mkdirSync(checks, { recursive: true })
  const staging = mkdtempSync(join(checks, '.kit-new-'))
  let backup
  let preserveBackup = false
  try {
    if (existsSync(target)) cpSync(target, staging, { recursive: true })
    for (const file of readdirSync(template, { withFileTypes: true })) {
      if (file.isFile()) writeText(localFile(staging, file.name), readFileSync(join(template, file.name)))
    }
    if (existsSync(target)) {
      if (!force) throw new Error('目标已有 checks/kit，请用 --force 明确覆盖')
      backup = mkdtempSync(join(checks, '.kit-old-'))
      renameSync(target, localFile(backup, 'kit'))
      preserveBackup = true
    }
    try {
      renameSync(staging, target)
      preserveBackup = false
    } catch (error) {
      if (backup) renameSync(localFile(backup, 'kit'), target)
      preserveBackup = false
      throw error
    }
  } finally {
    for (const path of [staging, backup]) {
      if (path && existsSync(path)) {
        const actual = realpathSync(path)
        if (dirname(actual) === realpathSync(checks) && basename(actual).startsWith('.kit-')) {
          // 如还原失败，保留旧版本的备份供恢复。
          if (path !== backup || !preserveBackup) rmSync(actual, { recursive: true, force: true })
        }
      }
    }
  }
  return target
}

await cli(import.meta.url, argv => {
  const usage = 'kit-install.mjs --world <游戏目录> [--force]'
  const { world, force } = argsFor(argv, { world: 1, force: 0 }, 0, 0, usage)
  installKit(requireOption(world, 'world', usage), { force })
  console.log('已安装 checks/kit，可以运行 node checks/kit/selftest.mjs。')
})
