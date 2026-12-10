// 起点扩展工具：给一条起点加上一步新的选择，并更新两处指纹。
//   用法：node records/notes/a6-extend.mjs <startId> <choiceId>
//   **它存在的理由（a6-443）：我手写这一套脚本，一轮踩了六个坑** ——
//   漏 NL / 起点没写盘而指纹已改 / sha 打错 / 门槛没满足 / 回退层数不够 / 先跑再改。
//   而这六件事【都不是内容错，都是流程错】。工具把流程固定下来。
import { createApi } from '../../api.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const START = process.argv[2]
const TARGET = process.argv[3]
if (!START || !TARGET) { console.error('用法: node a6-extend.mjs <startId> <choiceId>'); process.exit(2) }

const { respond } = createApi()
const startFile = 'records/starts/' + START + '.json'
const sha = p => createHash('sha256').update(JSON.stringify(p)).digest('hex').slice(0, 10)
const menuOf = id => { const r = respond({op: 'choices', state: id}); return r.choices ? r.choices.map(c => c.id) : [] }

const j = JSON.parse(readFileSync(startFile, 'utf8'))
const base = j.actions

// ── 基线重放（第一步：不通过的基线不许动）
let s0 = respond({op: 'new', seed: j.seed}).state
for (const a of base) {
  const r = respond(Object.assign({op: 'choose', state: s0, choice: a.choice}, a.outcome ? {outcome: a.outcome} : {}))
  if (!r.state) { console.error('✗ 基线重放在「' + a.choice + '」断了'); process.exit(3) }
  s0 = r.state
}
console.log('基线 ' + base.length + ' 步，重放通过')

// 导航选项：back / grp_* / open:* / go:* / enter:* / leave:*
// **a6-468：我原来的 BFS 只走 back 和 grp_*，而 menu:west_field 的入口是 open:loc:west_field**
// **—— 所以它永远到不了那个菜单里的叶子。**
const isNav = c => c === 'back' || c.startsWith('grp_') || c.startsWith('open:') || c.startsWith('go:') || c.startsWith('enter:') || c.startsWith('leave:')
// ── BFS 找一条能走到 TARGET 的路（只走 back 和 grp_*，深度 <= 3）
let found = null
const queue = [{ path: [], state: s0 }]
const seen = new Set([''])
while (queue.length) {
  const cur = queue.shift()
  const menu = menuOf(cur.state)
  if (menu.includes(TARGET)) { found = cur.path; break }
  if (cur.path.length >= 3) continue
  for (const c of menu) {
    if (!isNav(c)) continue
    const key = cur.path.map(x => x.choice).concat([c]).join('>')
    if (seen.has(key)) continue
    seen.add(key)
    const r = respond({op: 'choose', state: cur.state, choice: c})
    if (r.state) queue.push({ path: cur.path.concat([{choice: c}]), state: r.state })
  }
}
if (!found) {
  // 区分两种：叶子不在任何菜单里（名字错）/ 在菜单里但门槛没满足
  const all = []
  const walkIn = o => { for (const x of o || []) { if (Array.isArray(x.options)) { walkIn(x.options); continue } if (x.id) all.push(x.id) } }
  for (const f of ['content/parts/a6-watch.json', 'content/parts/a6-field.json']) {
    for (const m of (JSON.parse(readFileSync(f, 'utf8')).menus || [])) walkIn(m.options)
  }
  if (!all.includes(TARGET)) { console.error('✗ 「' + TARGET + '」不在任何菜单里——名字错了') ; process.exit(41) }
  console.error('✗「' + TARGET + '」在菜单里，但当前状态下走不到——门槛没满足') ; process.exit(42)
}
console.log('需要绕路: ' + (found.map(x => x.choice).join(' → ') || '（已在屏上）'))

// ── 组装新路径并【完整重放验证】
const newPath = base.concat(found).concat([{choice: TARGET}])
let s1 = respond({op: 'new', seed: j.seed}).state
for (const a of newPath) {
  const r = respond(Object.assign({op: 'choose', state: s1, choice: a.choice}, a.outcome ? {outcome: a.outcome} : {}))
  if (!r.state) { console.error('✗ 新路径在「' + a.choice + '」断了，不写盘'); process.exit(5) }
  s1 = r.state
}
if (!menuOf(s1).includes(TARGET) && !menuOf(s1).length) { console.error('✗ 终点异常'); process.exit(6) }
const newSha = sha(newPath)
console.log('新路径 ' + newPath.length + ' 步 / sha ' + newSha + ' / 完整重放通过')

// ── 写盘
j.actions = newPath
writeFileSync(startFile, JSON.stringify(j, null, 2) + String.fromCharCode(10))

// ── 读回验证（写完必须验）
const back = JSON.parse(readFileSync(startFile, 'utf8'))
if (back.actions.length !== newPath.length || sha(back.actions) !== newSha) {
  console.error('✗ 写回后不一致'); process.exit(7)
}
console.log('✓ 起点已写盘并读回验证')

// ── 更新两处指纹
const checksFile = 'checks/a6-watch.mjs'
let chk = readFileSync(checksFile, 'utf8')
const re = new RegExp(String.fromCharCode(34) + START + String.fromCharCode(34) + ': \\{ sha: \"[0-9a-f]{10}\", steps: \\d+ \\}')
const hit = chk.match(re)
if (!hit) { console.error('✗ checks 里找不到 ' + START + ' 的指纹行'); process.exit(8) }
const oldSteps = Number(hit[0].match(/steps: (\d+)/)[1])
chk = chk.replace(re, String.fromCharCode(34) + START + String.fromCharCode(34) + ': { sha: \"' + newSha + '\", steps: ' + newPath.length + ' }')
writeFileSync(checksFile, chk)
if (!readFileSync(checksFile, 'utf8').includes(newSha)) { console.error('✗ checks 写入后读回找不到新 sha'); process.exit(9) }

const notesFile = 'records/notes/a6-start-fingerprints.json'
const notes = JSON.parse(readFileSync(notesFile, 'utf8'))
notes[START] = newSha
writeFileSync(notesFile, JSON.stringify(notes, null, 2) + String.fromCharCode(10))
console.log('✓ 两处指纹已更新（' + oldSteps + ' → ' + newPath.length + ' 步）')