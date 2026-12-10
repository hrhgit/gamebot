/*
 * 原子写：先在内存里完成改动和校验，写到同目录的临时文件，再重命名替换。
 *
 * 为什么：writeFileSync 先截断再写，中间那一刻文件是残缺的——
 * 而全库任何人（引擎、别人的检查、别人的起点重放）都可能在这一刻读到它。
 * Windows 上替换遇到 EPERM 时同步等待 50、100、150 毫秒后重试。
 *
 * 用法：
 *   import { publishJSON } from './kit/publish.mjs'
 *   publishJSON('content/parts/a1-silver.json', j)
 */
import { randomUUID } from 'node:crypto'
import { closeSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'

const DELAYS = [50, 100, 150]

export const publishJSON = (target, data) => {
  const json = JSON.stringify(data, null, 2)
  if (json === undefined || !isDeepStrictEqual(data, JSON.parse(json))) {
    throw new TypeError('发布资料必须能无损往返 JSON，请检查被省略或改写的字段和值')
  }
  const text = json + '\n'
  const temp = target + '.' + randomUUID() + '.tmp'
  const fd = openSync(temp, 'wx')
  try {
    try {
      writeFileSync(fd, text)
    } finally {
      closeSync(fd)
    }
    for (let attempt = 0; ; attempt++) {
      try {
        renameSync(temp, target)
        return
      } catch (error) {
        if (process.platform !== 'win32' || error.code !== 'EPERM' || attempt >= DELAYS.length) throw error
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, DELAYS[attempt])
      }
    }
  } finally {
    rmSync(temp, { force: true })
  }
}
