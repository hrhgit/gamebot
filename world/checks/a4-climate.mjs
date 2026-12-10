/*
 * a4 全部九个分件的气候口径：雨停之前不能出现日头、太阳、放晴、晴、霜；年份不写「二十年」。
 * 单独一份，免得只扫 a4-salt 那一份。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { scanPart } from './lib/climate.mjs'

// 自锚（a9：截断不报错、只少东西）：下限 = 写死的当前值，少一行就红
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = own.split('\n').length
  if (lines < 31) {
    console.error('✗ 自锚：本文件 ' + lines + ' 行（应 ≥31 行）')
    process.exitCode = 1
    throw new Error('自锚不过')
  }
}

let bad = 0
const files = readdirSync(new URL('../content/parts/', import.meta.url)).filter(name => /^a4-/.test(name) && name.endsWith('.json'))
for (const name of files.sort()) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/' + name, import.meta.url), 'utf8'))
  const hits = scanPart(part) ?? []
  for (const hit of hits) {
    bad += 1
    console.error('✗ ' + name + '：' + (typeof hit === 'string' ? hit : JSON.stringify(hit)))
  }
}
if (!bad) console.log('✓ a4 气候口径检查通过：扫了 ' + files.length + ' 份分件（' + files.join('、') + '），雨停之前没有晴天的词，年份没有写成二十年。')
process.exitCode = bad ? 1 : 0
