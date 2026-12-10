
// a8 改完检查文件之后的标准动作（顺序不能乱，a6 的事故之后定的）
// 用法：node records/audits/a8-sync.mjs
//   ① 同步下限（会改字节数）② 抓备份（读回核对）③ 跑检查
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const root = new URL('../../', import.meta.url)
const files = [['checks/a8-relay.mjs', 'a8-relay.mjs'], ['records/audits/a8-counterfactual.mjs', 'a8-counterfactual.mjs']]

// ① 同步下限（工具自己算 + 写回 + 读回 + 重算）
// ⚠ 本机 sandbox 禁止 spawn，所以这一步只能**提示**要去跑，不能自己跑
console.log('① 请先跑：node records/audits/a8-counterfactual.mjs --floor checks/a8-relay.mjs')
console.log('   （本机禁止 spawn，这个脚本不替它跑）')

// ② 抓备份（读回核对）
for (const [live, name] of files) {
  const t = readFileSync(new URL(live, root), 'utf8')
  writeFileSync(new URL('records/notes/a8-checks-backup/' + name, root), t)
  const back = readFileSync(new URL('records/notes/a8-checks-backup/' + name, root), 'utf8')
  const ok = back === t
  console.log((ok ? '✓ ' : '✗ ') + '备份 ' + live + '：' + Buffer.byteLength(t, 'utf8') + ' 字节，读回' + (ok ? '一致' : '**不一致**'))
  if (!ok) process.exitCode = 1
}

// ③ 跑检查
const r = spawnSync(process.execPath, [new URL('checks/a8-relay.mjs', root).pathname.replace(/^\//, '')], { encoding: 'utf8' })
if (r.error || r.status === null) {
  console.log('③ 跑检查：跑不起来（' + (r.error?.code ?? 'status=null') + '）—— 这不是「检查通过」')
  console.log('   替代：在 PowerShell 里跑 node checks/a8-relay.mjs')
} else console.log('③ 检查 exit=' + r.status)
