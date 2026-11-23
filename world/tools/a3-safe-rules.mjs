// 先验后放：规则文件先写到临时路径，跑 match --check，通过了才挪到正式位置。
// 理由：一个语法错的规则文件只要存在几秒，就会把所有人的检查一起弄红（2026-11-23 真实发生过一次）。
import { readFileSync, writeFileSync, renameSync, existsSync, unlinkSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const [source, target] = process.argv.slice(2)
if (!source || !target) {
  console.error('用法: node tools/a3-safe-rules.mjs <草稿文件> <正式文件>')
  process.exit(2)
}
const drafts = JSON.parse(readFileSync(source, 'utf8'))
const temp = target.replace(/\.json$/, '.draft.json')
writeFileSync(temp, JSON.stringify(drafts, null, 2) + '\n', 'utf8')
try {
  execFileSync(process.execPath, ['rules/match.mjs', '--check', temp], { stdio: 'pipe' })
  renameSync(temp, target)
  console.log(`通过：${target}`)
} catch (error) {
  const message = error.stdout?.toString() ?? error.message
  console.error('没通过，正式文件没动：')
  console.error(message.split('\n').slice(0, 8).join('\n'))
  if (existsSync(temp)) unlinkSync(temp)
  process.exit(1)
}
