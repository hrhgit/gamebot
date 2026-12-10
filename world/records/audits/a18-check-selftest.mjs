// 在【副本】里改一个检查文件并跑它（2026-12-02 的教训：改 checks/ 下的文件属于「影响别人」）
//
// 为什么要有它：我今晚做 dedup 闸的红测时，把测试文案留在了正式的 checks/a18-three-trees.mjs 里几秒，
// 而别人正好在那个窗口跑 team_check —— 全队报告里出现了我的红。
//
// 用法：node records/audits/a18-check-selftest.mjs <检查文件> <旧片段文件> <新片段文件>
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const [target, oldFile, newFile] = process.argv.slice(2)
if (!target || !oldFile || !newFile) { console.error('用法: <检查文件> <旧片段文件> <新片段文件>'); process.exit(2) }

// 副本放在 workspace 里（系统临时目录里 spawn node 会被 EPERM —— 2026-12-02 实测）。
// 但 cpSync(root, stage) 会拒绝「拷进自己的子目录」，所以【逐个顶层条目拷，跳过 stage 自己】。
//
// 2026-12-03：固定名 tmp-a18-selftest 被一个 shell 的 cwd 占住，删不掉，且会挡下一轮
// （maintainer 确认：非递归删除也被占用，只切自己的 cwd 不够）。所以改成 mkdtemp 唯一名。
const stage = fs.mkdtempSync(path.join(root, 'tmp-a18-selftest-'))
for (const ent of fs.readdirSync(root)) {
  // tmp-* 是别人的临时文件（随时消失），不该进副本——而且它们消失会让 cpSync 当场失败（实测）。
  if (ent === 'node_modules' || ent.startsWith('.') || ent.startsWith('tmp-')) continue
  fs.cpSync(path.join(root, ent), path.join(stage, ent), { recursive: true })
}

const inside = path.join(stage, target)
const before = fs.readFileSync(inside, 'utf8')
const oldBit = fs.readFileSync(path.join(root, oldFile), 'utf8')
const newBit = fs.readFileSync(path.join(root, newFile), 'utf8')
const count = before.split(oldBit).length - 1
if (count !== 1) { console.error('✗ 锚在副本里出现 ' + count + ' 次（必须恰好 1 次）'); process.exit(1) }
const after = before.replace(oldBit, newBit)
if (after === before) { console.error('✗ 替换没生效'); process.exit(1) }
fs.writeFileSync(inside, after)

// 本环境里 spawnSync/execFileSync 跑 node 会被 EPERM（我早前记过「spawnSync 返回 exit: null」）。
// 所以这个脚本【只建副本】，跑由调用方用 pwsh 完成——脚本只打印路径。
console.log('副本已建：' + stage)
console.log('跑法：cd "' + stage + '" ; node ' + target)
// 副本不会自动删（跑由 pwsh 做），所以这里提醒一句——a8/a18 都漏过这个残留。
console.log('跑完请删（先 cd 到工作区根，否则你自己在那个目录里，删不掉）：')
console.log('  cd "' + root + '" ; Remove-Item -Recurse -Force ' + JSON.stringify(path.basename(stage)))