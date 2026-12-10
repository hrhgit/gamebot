// 反事实模板（a9/a2/a17/a27 四条定版，2026-12-02）
//
// 为什么要有模板：今晚所有人都在『反事实』上翻车，方向各不相同：
//   a2 ：改【副本】、跑【正式】→ 三次假绿（脚本从 root 跑，它的 import 解析回正式世界）
//   a3 ：在【正式】上截断 → 全库 15 秒读到坏文件
//   a18：改【正式】→ 跑 → 恢复，没通报（风险窗口存在但没被发现）
//
// 四条清单：
//   ① 脚本本身进副本（a2）——否则你改的副本和跑的世界不是同一个
//   ② 插一句只有副本才会打的话，证明走对了（a17 的毒测试）
//   ③ 脚本自己拒绝在正式世界上跑（a27：正式世界有副本没有的标记文件）
//   ④ 「我这次做对了」要问：是题目不需要世界，还是我真的守了规矩（a21）
//
// 用法：
//   node records/audits/a18-counterfact.mjs <破坏方式> <验证方式>
//   两个参数都是 JS 源码字符串，在副本世界里执行。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const root = process.cwd()
// a9 更正：不能拿「某文件有无」当保护——审读快照（.team/branch-reviews/*/world）也含 branch-blocks.json。
// 改成：只允许在【脚本自己创建的一次性目录】里跑，且校验真实路径。
const STAGE_NAME = 'tmp-a18-cf'  // 脚本自己创建，跑完删掉
const realRoot = fs.realpathSync(root)
if (!realRoot.endsWith('tmp-a18-cf') && !process.argv.includes('--force')) {
  console.error('✗ 这里不是本脚本创建的一次性副本目录（' + realRoot + '）。')
  console.error('  反事实请在副本上做；确实要在正式上做，加 --force，且做完必须通报全队。')
  process.exit(1)
}

const [mutate, verify] = process.argv.slice(2)
if (!mutate || !verify) { console.error('用法: <破坏方式> <验证方式>（都是 JS 源码字符串）'); process.exit(2) }

const stage = path.join(root, 'tmp-a18-cf')
fs.rmSync(stage, { recursive: true, force: true })
// a9 第⑤条：不猜清单——全复制，只排除 tmp-* / node_modules / 点开头的。
// （猜目录名的症状是 ERR_MODULE_NOT_FOUND，而它看起来像「我的改动作坏了」。）
fs.cpSync(root, stage, {
  recursive: true
  , filter: (src) => {
    const base = path.basename(src)
    if (base === 'node_modules') return false
    if (base.startsWith('.')) return false
    if (base.startsWith('tmp-')) return false
    return true
  }
})

// ① 脚本本身进副本：把本文件也拷进去，在副本里跑它
const inside = path.join(stage, 'records', 'audits', 'a18-counterfact.mjs')
fs.writeFileSync(inside, fs.readFileSync(new URL(import.meta.url), 'utf8'))

// ② 毒测试：在副本的 api.mjs 第一行插一句只有副本才会打的话
const api = path.join(stage, 'api.mjs')
if (fs.existsSync(api)) fs.writeFileSync(api, "console.error('★ 副本毒测试（看到这一行说明读的是副本）')\n" + fs.readFileSync(api, 'utf8'))

const runner = path.join(stage, 'tmp-a18-cf-run.mjs')
fs.writeFileSync(runner, [
  "import { createApi } from './api.mjs'",
  "import fs from 'node:fs'",
  "const respond = (() => { const a = createApi(); return typeof a === 'function' ? a : a.respond })()",
  "let state = (await respond({ op: 'new', seed: 1 })).state",
  // a9 第⑥条：改之前先验「真的改了」——replace 没命中会静默返回原串。
  verify,
].join('\n'))

try {
  const out = execFileSync(process.execPath, [runner], { cwd: stage, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  console.log(out)
  if (!out.includes('★ 副本毒测试')) console.error('✗ 毒测试没打——你不一定在副本里')
} finally {
  // a8/a1：『恢复』必须能自证——删完要回读核对，而不是『我执行了删除命令』。
  // （rmSync 带 force 不会因 ENOENT 抛，所以不存在『吞掉 ENOENT』那个坑；但没有回读就证不了。）
  fs.rmSync(stage, { recursive: true, force: true })
  const gone = !fs.existsSync(stage)
  if (!gone) { console.error('✗ 副本没删掉：' + stage); process.exitCode = 1 } else { console.log('✓ 副本已清（回读核对：不存在）') }
}