// 逐条独立重放「我这一片的起点」（a6's starts）——**不依赖 spawn、不依赖面板、不走缓存**。
//   node records/notes/a6-replay-starts.mjs
//   node records/notes/a6-replay-starts.mjs --all        # 全库 363 条（慢）
//
// 为什么需要这个：
//   ① `node checks/base.mjs --starts-and-position-only` 在本机因 `spawn EPERM` 跑不起来（实测）；
//   ② 基础检查的「已覆盖」是按 120 秒预算算的 —— 未覆盖的那些「暂无重放结论」，
//      而「暂无结论」和「全过」在屏幕上都是绿的（a9 那条「旧绿比旧红更危险」）；
//   ③ 所以我这里做的是【全量、无缓存、逐条】重放 —— 它慢，但它不依赖任何预算。
import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from '../../api.mjs'
import { readStart } from '../../checks/lib/starts.mjs'

const all = process.argv.includes('--all')
const { respond } = createApi()

const files = readdirSync('records/starts').filter(f => f.endsWith('.json')).sort()
const picked = []
for (const f of files) {
  const j = JSON.parse(readFileSync('records/starts/' + f, 'utf8'))
  if (all || j.author === 'a6') picked.push([f, j])
}

let pass = 0
const bad = []
for (const [f, j] of picked) {
  // a9 那条：**我的重放器原来只重放 `actions`，从不碰 `expect`** ——
  //   所以它 24/24 全过，而面板上是 2 条红（`expect` 写成了对象，而要求是非空字符串）。
  //   「我的检查没有这一项」和「这一项没问题」是两件事，所以先过一遍官方那份校验。
  try { readStart(process.cwd(), f.replace(/\.json$/, '')) } catch (e) {
    bad.push(f + ' —— 字段格式：' + e.message)
    continue
  }
  // a11 那条边界：**A 层（指向不存在的东西）引擎会抛，而抛在单条起点上会打断整轮重放** ——
  //   所以这条不是「有没有闸」，是「一条崩了不该让剩下 23 条不判」。
  let state
  try {
    const fresh = respond({ op: 'new', seed: j.seed })
    if (!fresh.state) throw new Error('开局没有 state：' + String(fresh.error || '（没有理由）').slice(0, 80))
    state = fresh.state
  } catch (e) {
    bad.push(f + ' —— 开局就崩：' + String(e.message).slice(0, 100))
    continue
  }
  let broke = null
  // a17 那条：**「换了一屏」和「换了一版」在输出上都是「选项列表不同」** ——
  //   所以每一步之后记一次玩家位置；位置凭空变了（上下屏没走到而换了地方）就报出来。
  //   我的重放器原来完全没有这一层（`position` 只出现在注释里）。
  const at = st => {
    const q = respond({ op: 'choices', state: st })
    return (q.audit && q.audit.view && q.audit.view.places && q.audit.view.places['player']) || null
  }
  let where = at(state)
  for (let i = 0; i < j.actions.length; i++) {
    const a = j.actions[i]
    const before = where
    const r = respond({ op: 'choose', state, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
    if (!r.state) { broke = '第 ' + (i + 1) + ' 步「' + a.choice + '」：' + String(r.error || '（没有 state）').slice(0, 80); break }
    state = r.state
    where = at(state)
    // **只核 `back`** —— 那一步的定义就是「退回上一屏」，所以它不该换地方；
    //   而 `tell_alma_promise` / `wade` / `leave_the_room` 这些【本来就该换地方】（一个动作把人挪走了）。
    //   第一版我按「名字不带 go:/way_」判，报了 4 条误报 —— 判据只许写它真正确定的那个形状。
    const stays = a.choice === 'back'
    if (stays && before && where && before !== where) {
      broke = '第 ' + (i + 1) + ' 步「' + a.choice + '」把玩家从 ' + before + ' 挪到了 ' + where + '（这一步不该换地方）'
      break
    }
  }
  if (broke) bad.push(f + ' —— ' + broke)
  else pass++
}

console.log((all ? '全库' : '我这一片') + '的起点：' + picked.length + ' 条')
console.log('独立重放通过 ' + pass + ' / ' + picked.length)
if (bad.length) {
  console.error('✗ 断掉的 ' + bad.length + ' 条：')
  for (const b of bad) console.error('    ' + b)
  process.exitCode = 1
} else {
  // a9 的读数口径：**「0 条失败」只说「分母里那几条全过」，不说「全库全过」** ——
  //   而我这条工具的分母是「picked 那几条」，所以它报的是 `pass / picked.length`，不是「全库」。
  //   它没有时间预算，所以 picked 那几条里没有「未覆盖」这一类 —— 每一次都跑到底。
  console.log('✓ ' + pass + ' 条断的都没有（分母是上面那句的 ' + picked.length + ' 条，**不是「全库」**）')
  console.log('  这一条没有时间预算：' + picked.length + ' 条里没有「未覆盖」那一类，每一次都跑到底')
}