// 只从所选游戏的公开检查入口加载引擎能力。
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

function kitRevision(directory) {
  const hash = createHash('sha256')
  function visit(path, prefix) {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const name = prefix + entry.name
      const file = join(path, entry.name)
      if (entry.isDirectory()) visit(file, name + '/')
      else if (entry.isFile()) {
        const data = readFileSync(file)
        hash.update(JSON.stringify([name, data.length])).update(data)
      } else throw new Error('检查工具目录包含符号链接或特殊文件，请使用普通目录')
    }
  }
  visit(directory, '')
  return hash.digest('hex')
}

export async function openWorld(world, { kit, testChanges } = {}) {
  const directory = realpathSync(world)
  const selected = kit ?? join(directory, 'checks', 'kit')
  for (const entry of ['index.mjs', 'selftest.mjs']) {
    if (!lstatSync(join(selected, entry), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`选用的检查工具缺少 ${entry}，请安装 checks/kit 或通过 --kit 指定完整目录`)
    }
  }
  const revision = kitRevision(selected)
  const { openGame } = await import(pathToFileURL(join(selected, 'index.mjs')).href)
  if (typeof openGame !== 'function') throw new Error('检查工具入口没有提供 openGame，请更新 checks/kit')
  const engine = await openGame(directory, { testChanges })
  if (revision !== kitRevision(selected)) throw new Error('加载时检查工具发生改动，请等修改完成后重试')
  engine.revision = `${engine.revision}:${revision}`
  if (kit) engine.kit = realpathSync(selected)
  return engine
}
