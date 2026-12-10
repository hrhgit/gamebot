/*
 * a4 全部九个分件的气候口径：雨停之前不能出现日头、太阳、放晴、晴、霜；年份不写「二十年」。
 * 单独一份，免得只扫 a4-salt 那一份。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { scanPart } from './lib/climate.mjs'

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
if (!bad) console.log('✓ a4 九份分件气候口径一致：雨停之前没有晴天的词，年份没有写成二十年。')
if (!bad) console.log('a4 气候口径检查通过：' + files.length + ' 份分件。')
process.exitCode = bad ? 1 : 0
