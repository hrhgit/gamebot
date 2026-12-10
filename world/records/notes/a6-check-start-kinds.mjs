// 逐条核对「我这一片的起点，`why` 里写的类别和实际走到的收场一致」。
//   node records/notes/a6-check-start-kinds.mjs
//
// 为什么需要这个（a24 那条的落地）：
//   「why 里出现收场名」不等于「它声称做到了那个收场」—— 匹配名字的误报率 75%（a24 的实测）。
//   而 `why` 里的【类别标记】是作者自己写的：入口型 / 前缀型 / 证明型 / 回声型。
//   所以这条按类别判，而不是按名字匹配：
//     证明型  → **必须**走到至少一个收场
//     入口型  → 不证明收场（它停在「几条收场都摆着」那一屏）
//     前缀型  → 不单独证明（它停在前缀，后面由别人的检查接）
//     回声型  → 不到收场（它证的是「某个动作之后那一屏在不在」）
//   而上下文里那四种之外的一律报出来 —— 那是「我写了个类别，而判据不认识它」。
import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from '../../api.mjs'

const { respond } = createApi()
const SETTLES = ['seed_kept', 'seed_sold', 'seed_hidden', 'seed_taken', 'watch_name_kept', 'watch_name_sold', 'watch_name_struck', 'watch_name_told_luoen', 'watch_name_left']
const KNOWN = new Set(['入口型', '前缀型', '证明型', '回声型'])

const files = readdirSync('records/starts').filter(f => f.endsWith('.json')).sort()
const mine = []
for (const f of files) {
  const j = JSON.parse(readFileSync('records/starts/' + f, 'utf8'))
  if (j.author === 'a6') mine.push([f, j])
}

let proved = 0, needProve = 0, unknown = 0
const bad = []
for (const [f, j] of mine) {
  const w = j.why || ''
  const kind = (w.match(/【([^】]+)】/) || [])[1] || '（无标记）'
  if (!KNOWN.has(kind)) { unknown++; bad.push(f + ' —— 类别「' + kind + '」不在那四种里'); continue }
  let state = respond({ op: 'new', seed: j.seed }).state
  let broke = false
  for (const a of j.actions) {
    // **必须把 outcome 一起传**（a6-308）：起点里钉住判定的那一步（`{choice, outcome}`），
    //   如果不传，引擎按默认判定掷一次 —— 而 `wade` 那种动作掷不过就过不了河，
    //   于是这条起点会被判成「走不通」，而它其实是通的（重放工具传了，它就没问题）。
    const r = respond(Object.assign({ op: 'choose', state, choice: a.choice }, a.outcome ? { outcome: a.outcome } : {}))
    if (!r.state) { broke = true; bad.push(f + ' —— 走不通于「' + a.choice + '」'); break }
    state = r.state
  }
  if (broke) continue
  const facts = (respond({ op: 'choices', state }).audit.view || {}).facts || []
  const actual = SETTLES.filter(s => facts.includes(s))
  if (kind === '证明型') {
    needProve++
    if (!actual.length) bad.push(f + ' —— 标了【证明型】而实际没走到任何收场')
    else proved++
  } else if (kind === '入口型' || kind === '前缀型') {
    // **判据要判两边**（a9）：这两类在 `why` 里明确说「不单独证明哪条收场」——
    // 所以它们**不该**走到收场。走到了就说明 `why` 和实际对不上，或者这条根本不是入口。
    if (actual.length) bad.push(f + ' —— 标了【' + kind + '】（不该证明收场）而实际走到了 ' + actual.join(','))
  }
  console.log(kind + ' · ' + f + ' → ' + (actual.join(',') || '（无收场）'))
}

console.log('')
console.log('我这一片的起点 ' + mine.length + ' 条：证明型 ' + needProve + ' 条里 ' + proved + ' 条真的走到了收场')
if (bad.length) {
  console.error('✗ ' + bad.length + ' 条对不上：')
  for (const b of bad) console.error('    ' + b)
  process.exitCode = 1
} else {
  console.log('✓ 没有一条对不上（**判的是类别，不是名字匹配**）')
}