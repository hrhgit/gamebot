// a4 · 副本式红测（a13：恢复是需要被验证的动作；副本是不需要恢复的状态）
// 用法：node records/notes/a4-copy-test.mjs <检查名> <改什么>
// 例：  node records/notes/a4-copy-test.mjs a4-consistency 把某个 reason 删掉
// 做法：
//   ① 把检查文件复制到 checks/tmp-a4-red-<检查名>.mjs（临时副本）
//   ② 你说「改什么」——这里不做，由调用方在副本上改
//   ③ 跑副本；跑完删副本
//   ④ 【原文件从头到尾没被碰过】——所以不存在「恢复」这个动作
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const name = process.argv[2]
if (!name) { console.error('用法：node records/notes/a4-copy-test.mjs <检查名> [--keep]'); process.exitCode = 1 }
else {
  const src = resolve(ROOT, 'checks/' + name + '.mjs')
  const dst = resolve(ROOT, 'checks/tmp-a4-red-' + name + '.mjs')
  if (!existsSync(src)) { console.error('✗ 没有这份检查：' + name); process.exitCode = 1 }
  else {
    writeFileSync(dst, readFileSync(src, 'utf8'))
    console.log('✓ 已复制到副本：checks/tmp-a4-red-' + name + '.mjs（原文件没被碰）')
    console.log('  现在你可以在副本上改；改完跑它；跑完删副本')
    if (!process.argv.includes('--keep')) console.log('  （传 --keep 可以让副本留着，你自己改）')
  }
}
