/*
 * 扫「走完一条登记起点之后，屏幕只剩取消」。
 *
 * 和 empty-door.mjs 的分工：那个扫的是**登记起点第一层入口**点进去还剩什么；
 * 这个扫的是**整条起点走完之后**玩家停在哪一屏、那一屏还有没有事可做。
 *
 * 为什么需要它：起点的 expect 写着「到此为止该发生的事都发生了」，可玩家到那儿时
 * 屏幕上只有「取消」——他要按一下取消才能回到上一屏继续走。按 P-b19-26 这不挡通过
 * （取消能继续），但对玩家来说是一屏空的。所以这类只报**候选**，exit 0。
 *
 * 成本（a9 的成本口径：N 条 / M 毫秒 / 每条 / 平均步数，进程内复用 API，每条重新 new）：
 *   全量 232 条 / ~21.5 秒 / 92.9 ms 每条 / 28.9 步每条。
 *   每步先查一次 choices 只贵 12%，所以判空这一步不省。
 *
 * 分档（a9 定的：全量超过约 10 秒就分档）：
 *   默认抽 40 条（约 4 秒）；--all 全量。抽样按名字排序等距取，不随机，红了能复现。
 *
 * 用法：
 *   node records/audits/stuck-start.mjs            抽样 40 条，按作者分组
 *   node records/audits/stuck-start.mjs --all      全量
 *   node records/audits/stuck-start.mjs --json
 *   node records/audits/stuck-start.mjs --only west-field
 */
import { readdirSync } from 'node:fs'
import { readStart } from '../../checks/lib/starts.mjs'
import { createApi } from '../../api.mjs'

const argv = process.argv.slice(2)
const json = argv.includes('--json')
const wantAll = argv.includes('--all')
const at = argv.indexOf('--only')
const only = at >= 0 ? argv[at + 1] ?? '' : null
const SAMPLE = 40

const api = await createApi()
const respond = typeof api === 'function' ? api : api.respond.bind(api)
const started = Date.now()
const all = readdirSync('records/starts').filter(name => name.endsWith('.json')).sort()
const picked = only ? all.filter(name => name.includes(only)) : wantAll || all.length <= SAMPLE
  ? all
  : Array.from({ length: SAMPLE }, (_, i) => all[Math.round(i * (all.length - 1) / (SAMPLE - 1))])

const rows = []
let checked = 0, broken = 0, steps = 0
for (const file of picked) {
  const id = file.replace(/\.json$/, '')
  let start
  try { start = readStart(process.cwd(), id) } catch (error) {
    broken++; rows.push({ id, kind: 'broken', note: '起点文件读不出来：' + error.message }); continue
  }
  let state = await respond({ op: 'new', seed: start.seed })
  if (state.error) { broken++; rows.push({ id, kind: 'broken', note: '开局失败：' + state.error }); continue }
  let stopped = null
  for (const action of start.actions ?? []) {
    const screen = await respond({ op: 'choices', state: state.state })
    if (screen.error) { stopped = '查菜单失败：' + screen.error; break }
    if (!(screen.choices ?? []).some(row => row.id === action.choice)) {
      stopped = '第 ' + (steps + 1) + ' 步的 ' + action.choice + ' 已不在这一屏'; break
    }
    const answer = await respond({ op: 'choose', state: state.state, choice: action.choice, ...(action.outcome ? { outcome: action.outcome } : {}) })
    if (answer.error) { stopped = action.choice + ' · ' + answer.error; break }
    state = answer; steps++
  }
  if (stopped) { broken++; rows.push({ id, kind: 'broken', note: '走不通：' + stopped }); continue }
  const screen = await respond({ op: 'choices', state: state.state })
  checked++
  if (screen.position?.ending) continue
  const choices = screen.choices ?? []
  const onlyCancel = screen.mode === 'menu' && choices.length === 1 && choices[0].kind === 'cancel'
  if (onlyCancel) rows.push({ id, kind: 'empty-menu', note: '停在 ' + (screen.audit?.menu ?? '一张菜单') + '，只剩取消', author: start.author })
}

const empty = rows.filter(row => row.kind === 'empty-menu')
const bad = rows.filter(row => row.kind === 'broken')
const ms = Date.now() - started
const scope = wantAll || only || all.length <= SAMPLE ? '全量' : '抽样'
const perStart = (ms / Math.max(1, picked.length)).toFixed(1)
const perStep = (ms / Math.max(1, steps)).toFixed(1)

if (json) {
  console.log(JSON.stringify({ scope, scanned: picked.length, library: all.length, ms, perStart, perStep, steps, checked, broken: bad.length, emptyMenu: empty.length, rows }, null, 2))
} else {
  // 只报量级：同一台机器上毫秒级能差 ±60%（a1 的四次跑出 3.3–6.0 秒），精确到毫秒是假精度。
  console.log('扫了 ' + picked.length + ' 条起点（全库 ' + all.length + ' 条，' + scope + '）/ ' + steps + ' 步 / 用了 ' + (ms / 1000).toFixed(0) + ' 秒上下（进程内复用 API；毫秒级波动可到 ±60%，要精确请看下文的量级）')
  console.log('走通 ' + checked + ' 条，走不通 ' + bad.length + ' 条，走完只剩取消 ' + empty.length + ' 条。')
  if (bad.length) {
    console.log('\n【问题】起点本身走不通（这个要修，exit 非零）：')
    for (const row of bad) console.log('  ' + row.id + ' · ' + row.note)
  }
  const groups = new Map()
  for (const row of empty) {
    const who = row.author ?? '未填 author'
    if (!groups.has(who)) groups.set(who, [])
    groups.get(who).push(row)
  }
  if (groups.size) {
    console.log('\n【候选（需要人走一遍判断）】走完以后那一屏只剩取消——按 P-b19-26 不挡通过，但玩家看到的是一屏空的：')
    for (const [who, list] of [...groups].sort()) {
      console.log('  ' + who + '：' + list.length + ' 条')
      for (const row of list) console.log('    ' + row.id + ' — ' + row.note)
    }
    console.log('\n读这张表的规矩（沿用 a9-25）：')
    console.log('  · 「空门」＝进得去的时候还有东西可做，点进去却一件都没有 → 漏写，修；')
    console.log('  · 「读空」＝里面本来有几样，读过以后自然到头 → 不是漏写，别为它加第三层兜底；')
    console.log('  · 走完一条线落在「读空」的一屏上，可以补一句「这里就这么多」的兜底读物，也可以不改。')
  }
  if (scope === '抽样') console.log('\n（这是抽样，不是全量——默认档抓不到「只在那 ' + (all.length - SAMPLE) + ' 条里才出现的」。提交前跑一次 --all。）')
}
if (bad.length) process.exitCode = 1