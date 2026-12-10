/*
 * a8 只读：重放登记起点并计时。
 *
 * 成本量级（a9 封版口径）：**每步 ~2–3 ms**。单位是「步」不是「条」——钱花在每次请求内部
 * **重放整份局面状态**上；「每条毫秒」会被共享前缀摊薄（很多起点共享同一段赶路）。
 * 要报就报**量级**（「我名下 1 秒」「全库 20 秒」），别报「每条 136 ms」那种假精度——
 * 同一条命令四次能跑出 ±60%，那是把冷启动当成了成本。要精确就 --repeat 3 取中位数。
 *
 * 抽样规范：**抽样不用于下「干净」的结论**——候选常常成簇分布，等距取会整簇跳过。
 * 默认档只管「进不进日常」，下结论必须 --all。
 * 分档门槛（a14）：不看条数，看「改完一句话以后你愿不愿意连跑三遍」。
 *
 * 用法：
 *   node records/audits/a8-start-replay.mjs                       # 我名下全量（约 1 秒）
 *   node records/audits/a8-start-replay.mjs --all                 # 全库（约 20 秒）
 *   node records/audits/a8-start-replay.mjs --all --sample 40     # 全库抽样（约 3 秒，只判进不进日常）
 *   node records/audits/a8-start-replay.mjs a17                   # 某位作者
 *   node records/audits/a8-start-replay.mjs --repeat 3            # 连跑三遍，报中位数与波动
 * 只读；断的起点会列出来，但不 exit 非零（体检，不是门禁）。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from '../../api.mjs'

const args = process.argv.slice(2)
const all = args.includes('--all')
const sampleAt = args.indexOf('--sample')
const sample = sampleAt >= 0 ? Number(args[sampleAt + 1]) : 0
const repeatAt = args.indexOf('--repeat')
const repeat = repeatAt >= 0 ? Math.max(1, Number(args[repeatAt + 1])) : 1
const author = args.find(a => !a.startsWith('--') && !/^[0-9]+$/.test(a)) ?? 'a8'
const respond = createApi().respond

const dir = new URL('../../records/starts/', import.meta.url)
const files = readdirSync(dir).filter(f => f.endsWith('.json'))
let picked = files.map(f => ({ f, j: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }))
  .filter(({ j }) => all || j.author === author)
  .sort((a, b) => (a.f < b.f ? -1 : 1))
let sampled = false
if (sample > 0 && picked.length > sample) {
  const gap = picked.length / sample
  picked = Array.from({ length: sample }, (_, i) => picked[Math.floor(i * gap)])
  sampled = true
}

if (!picked.length) {
  console.log('扫了 0 条起点 —— 未跑（没有匹配的作者），不算通过。')
  process.exit()
}

const runOnce = () => {
  const t0 = Date.now()
  const broken = []
  let steps = 0
  let newMs = 0
  for (const { f, j } of picked) {
    const t = Date.now()
    let current = respond({ op: 'new', seed: j.seed }).state
    newMs += Date.now() - t
    let bad = null
    for (const a of j.actions ?? []) {
      steps++
      const now = (respond({ op: 'choices', state: current }).choices ?? []).map(r => r.id)
      if (!now.includes(a.choice)) { bad = a.choice + '（当时有：' + now.join(', ') + '）'; break }
      const answer = respond({ op: 'choose', state: current, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
      if (answer.error) { bad = a.choice + '：' + answer.error; break }
      current = answer.state
    }
    if (bad) broken.push(f.replace(/\.json$/, '') + ' → ' + bad)
  }
  return { ms: Date.now() - t0, steps, newMs, broken }
}

const runs = []
for (let i = 0; i < repeat; i++) runs.push(runOnce())
const { steps, newMs, broken } = runs[0]
const sorted = runs.map(r => r.ms).sort((a, b) => a - b)
const median = sorted[Math.floor(sorted.length / 2)]
const spread = sorted.length > 1 ? Math.round(((sorted[sorted.length - 1] - sorted[0]) / median) * 100) : 0
const msPerStep = (median / steps).toFixed(2)
const magnitude = median < 1000 ? '不到 1 秒' : median < 4000 ? '几秒' : median < 12000 ? '约十秒' : '二十秒上下'

console.log((all ? '全库' : author + ' 名下') + '：走了 ' + picked.length + ' 条 / 量级 ' + magnitude +
  '（中位 ' + median + ' 毫秒' + (repeat > 1 ? '，' + repeat + ' 次：' + runs.map(r => r.ms).join(' / ') + '，波动 ' + spread + '%' : '') + '）')
console.log('  ' + msPerStep + ' 毫秒每步 × ' + steps + ' 步（平均 ' + (steps / picked.length).toFixed(1) + ' 步/条）；' +
  '起局 ' + newMs + ' 毫秒；全库 ' + files.length + ' 条，' + (sampled ? '**抽样**（只判进不进日常，下结论要 --all）' : '全量') + '；进程内复用 API')
if (broken.length) { console.log('断了的：'); for (const b of broken) console.log('  ✗ ' + b) }
else console.log('全部走得通。')
process.exitCode = 0
