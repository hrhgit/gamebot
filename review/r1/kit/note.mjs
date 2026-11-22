// 记一条问题，或者登记一条没走的分支。记录写在日志文件所在的目录里，选择序列自动带上。
//   node note.mjs issue  <日志文件> <类型> <标题> <详情>
//       类型：逻辑 / 文字 / 丰富度 / 分支 / 亮点
//   node note.mjs branch <日志文件> <选项编号> <为什么值得走>
//       选项编号写 0 表示“从现在的位置接着往下走”
import { appendFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { open, readLog, replay } from './lib.mjs'

const [kind, logPath, ...rest] = process.argv.slice(2)
const TYPES = ['逻辑', '文字', '丰富度', '分支', '亮点']
const usage = () => {
  console.log(`用法：\n  node note.mjs issue <日志文件> <类型> <标题> <详情>   类型：${TYPES.join(' / ')}\n  node note.mjs branch <日志文件> <选项编号，0 表示接着走> <为什么值得走>`)
  process.exit(1)
}
if (!logPath || !['issue', 'branch'].includes(kind)) usage()
const log = readLog(logPath)
const base = { seed: log.seed ?? 1, picks: log.picks, at: log.picks.length, time: new Date().toISOString() }
const dir = dirname(logPath)

if (kind === 'issue') {
  const [type, title, ...detail] = rest
  if (!TYPES.includes(type) || !title) usage()
  appendFileSync(join(dir, 'issues.jsonl'), JSON.stringify({ ...base, type, title, detail: detail.join(' ') }) + '\n')
  console.log(`已记下：[${type}] ${title}（第 ${base.at} 次选择之后）`)
} else {
  const next = Number(rest[0])
  const why = rest.slice(1).join(' ')
  if (!Number.isInteger(next) || next < 0 || !why) usage()
  let label = '接着走'
  if (next > 0) {
    const { game } = await open('play')
    const done = replay(game, log)
    const choice = game.handle({ op: 'choices', state: done.stateId }).choices[next - 1]
    if (!choice) { console.log(`现在没有第 ${next} 项。`); process.exit(1) }
    label = choice.label
  }
  appendFileSync(join(dir, 'branches.jsonl'), JSON.stringify({ ...base, next, label, why }) + '\n')
  console.log(`已登记分支：${label}（第 ${base.at} 次选择之后）`)
}
