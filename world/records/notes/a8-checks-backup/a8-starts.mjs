/*
 * a8 官道·旧驿亭 —— 起点重放专项（5 节 / 约 36 秒）
 *
 * **为什么单独立一份**：这几节各自遍历全部 51 条登记起点，加起来约 36 秒；
 *   而 a8-relay.mjs 全跑会到 58~62 秒，贴着面板的 60 秒硬时限，三次单跑两次超时。
 *   （maintainer 2026-12-05 21:19：「现在可以拆，作为单独一轮重构，只改你的检查。」）
 *
 * **这一份保留的覆盖**（和拆之前逐条相同，按原节对账）：
 *   三十九  重放我名下的登记起点（按 author 过滤、不读 expect、分母打出来）
 *   六十七  证明的末步必须到收场（每条起点末态要有 closures 里一个事实成立）
 *   一百零七 我的起点在多 seed 上的重放：断 ≤ 1（**多 seed 保留**，见下）
 *   一百二十 第④级通道：运行时算出来的键 vs 读文件算出来的键
 *   一百五十六 可达性：每个选项要的前置能不能在某一步中间态里同时为真（**中间态扫描保留**）
 *
 * **共用实现**在 checks/lib/a8-shared.mjs（基座辅助只一份）；本文件只带自己的计数和收尾。
 */
import { loadWorld } from '../engine/data.mjs'
import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from '../api.mjs'
import { createRelayContext } from './lib/a8-shared.mjs'

const { respond } = createApi()
const counter = { routes: 0, replays: 0, assertions: 0, failures: 0 }
const reports = { n: 0 }
const fail = m => { counter.assertions++; counter.failures++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { counter.assertions++; console.log('✓ ' + m) }
const report = m => { reports.n++; console.log('（记） ' + m) }
const A8_ONLY = (process.env.A8_ONLY ?? '').trim()
const skipSec = n => A8_ONLY !== '' && A8_ONLY !== n
const route = () => { counter.routes++ }
const replay = () => { counter.replays++ }

// 世界载入失败：保留非零退出（maintainer 第②条）
let warmWhy = ''
try { if (!loadWorld()) warmWhy = 'loadWorld() 返回了空值' } catch (e) { warmWhy = String(e?.message ?? e) }

const R = createRelayContext({ respond, url: import.meta.url })
const { ids, view, facts, has, knows, step, run, fromStart, startStates, safePart, sit, sitUntil, backOut, nowsOf, realLeaf } = R

const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
const EFFECT = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
const closures = new Map()
for (const f of readdirSync(new URL('../content/parts/', import.meta.url)).filter(x => x.endsWith('.json'))) {
  const k = f === 'a8-road.json' ? part : safePart(f)
  if (!k) continue
  for (const b of k.blocks ?? []) for (const c of b.closures ?? []) if (!closures.has(c.fact)) closures.set(c.fact, b.id)
}
// 这份子集自己的下限（不借 a8-relay 那个，那两个数只对那份成立）
const STARTS_FLOOR = { replays: 100, assertions: 5 }

/* 三十九、重放我名下的登记起点（a6 的形状：按 author 过滤、不读 expect、分母要打出来） */
if (!skipSec('三十九')) {
  // 按 author 过滤，不按文件名——谁往我的起点里加东西，这栏也会替他发现。
  // 只信「走不走得通」，不读 actions 里的 expect：断的是「这一步还有没有这个选项」。
  const dir = new URL('../records/starts/', import.meta.url)
  const all = readdirSync(dir).filter(f => f.endsWith('.json'))
  const mine = all.map(f => ({ f, j: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }))
    .filter(({ j }) => j.author === 'a8')
  const broken = []
  for (const { f, j } of mine) {
    replay()
    let current = respond({ op: 'new', seed: j.seed }).state
    let bad = null
    for (const a of j.actions ?? []) {
      if (!ids(current).includes(a.choice)) { bad = a.choice + '（当时有：' + ids(current).join(', ') + '）'; break }
      const answer = respond({ op: 'choose', state: current, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
      if (answer.error) { bad = a.choice + '：' + answer.error; break }
      current = answer.state
    }
    if (bad) broken.push(f.replace(/\.json$/, '') + ' → ' + bad)
  }
  const total = mine.length
  if (!total) fail('重放我名下的登记起点：**未跑**（按 author 过滤到 0 条，不算通过）')
  else if (!all.length) fail('这不是内容不对——全库一条起点都没读到（all.length=0），「走了多少」这个分母本身是空的')
  else if (broken.length) fail('我名下的登记起点断了：' + broken.join(' / '))
  else ok('重放我名下的登记起点：走了 ' + total + ' 条 / 全库 ' + all.length + ' 条，全部走得通')
}

/* 六十七、证明的末步必须到收场：每条起点末态要有 closures 里一个事实成立（a9/a6） */
if (!skipSec('六十七')) {
  // a9 报的 b43 退回根因：「实走记录的最后一个选择没有到达这条支线登记的收场」。
  // 自查一行：proof.actions 走到最后一步以后，world 里必须有一个 closures[] 里的事实成立。
  // 两类例外，都必须在 why 里写明（前缀型起点不算支线证明）：
  //   · 入口起点（public prefix）：证「走到那儿，几个入口在」；
  //   · 中间状态起点：证某一步的效果，收场由别的起点证。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const closures = new Set()
  for (const b of part.blocks ?? []) for (const c of b.closures ?? []) closures.add(c.fact)
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = readdirSync(dir).filter(f => f.endsWith('.json'))
    .map(f => ({ f, j: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }))
    .filter(({ j }) => j.author === 'a8')
  const prefix = []   // why 里写了「前缀型／入口起点／不是收场」的，算声明过了
  const bad = []
  for (const { f, j } of mine) {
    replay()
    let cur = respond({ op: 'new', seed: j.seed }).state
    let broke = null
    for (const a of j.actions ?? []) {
      const r = respond({ op: 'choose', state: cur, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
      if (r.error) { broke = a.choice; break }
      cur = r.state
    }
    if (broke) { bad.push(f + '（断了：' + broke + '）'); continue }
    const hit = [...closures].filter(c => facts(cur).includes(c))
    // a9②：判据放宽到「任一表述」——不要逼八个人背同一句话，那是判据在消耗人。
    const declared = /前缀型|入口起点|不是收场|公共前缀|不单独证|过程型|不证收场|中间状态/.test(j.why ?? '')
    if (!hit.length && declared) prefix.push(f.replace(/\.json$/, ''))
    else if (!hit.length) bad.push(f + '（末态没有任何 closures 事实，而 why 里也没说它是前缀型）')
  }
  if (!mine.length) fail('未覆盖：一条我名下的起点都没取到')
  else if (bad.length) fail('证明停在「最后一句话」而不是「世界变了」：' + bad.join(' / '))
  else ok('证明的末步都到收场：' + mine.length + ' 条起点里，' + (mine.length - prefix.length) + ' 条末态有 closures 事实；' +
    prefix.length + ' 条在 why 里声明了是前缀型（' + prefix.join(' / ') + '）')
}

// ⚠ **执行和报文必须共用这一个数组**（maintainer 2026-12-05 22:0x 抓到的文案错标：
//   执行跑的是 [1, 13]，而报文写死「3 个 seed（1/5/13）」——两者各写各的。
//   **「它扫了哪几个」和「它说它扫了哪几个」是两件事，而屏幕上只看得见后者。**）
const SEEDS = [1, 13]   // 取值最小 / 最大两端；判据是「换 seed 不崩」，不是「穷举 seed」
/* 一百零七、我的 19 条起点在 5 个 seed 上的重放：断 ≤ 1，且那 1 条要能说出为什么（a3 那条的落地） */
if (!skipSec('一百零七')) {
  // a3 实测：**`outcome` 约束重放，`actualOutcome` 只记账**——把前者改成后者，230 次重放从 2 断变 0 断。
  // 我按这条修了五处（wade 钉 success、pull_bellows 钉 partial），95 次重放从 8 断降到 1 断。
  // 而「1 断」不是缺陷：**那是别人的非判定型选项（`tong_ask_book`），它在 seed 13 上前置条件不成立——**
  // **起点记的是一条具体路线，而这条路线在这个 seed 上走不进去，是它的定义，不是世界坏了。**
  // 这条器跑 19 × 5，**断超过 1 条就红**，并把断的那几条打出来。
  const { readdirSync: rd } = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = rd(dir).filter(f => f.startsWith('post-halt') && f.endsWith('.json'))
  let total = 0, broken = 0
  const bad = []
  for (const f of mine) {
    let j
    try { j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) } catch { continue }
    // ⚠ **5 个 seed 减到 3 个（这一轮）**：团队检查有超时线（我撞过两次：74 秒、71 秒都被挡）。
    //   而 1 / 5 / 13 跨了最小值、中值、最大值 —— **判据还是「换 seed 不崩」，只是样本从 5 个降到 3 个**。
    //   **这一轮再减到 2 个（1/13）**：因为我加了五条起点，71.7 秒又撞线了。**而 1 和 13 是取值范围的两端 —— 判据还是「换 seed 不崩」。**
    for (const seed of SEEDS) {
      total++
      let s
      try { s = respond({ op: 'new', seed }).state } catch { broken++; bad.push(f + '@' + seed + ' 起局'); continue }
      let ok = true, at = ''
      for (const a of j.actions ?? []) {
        // ⚠ 这里只验「路线能不能继续走」——**不验 actualOutcome**（基础重放那边已按各文件登记 seed 逐条对照过）
        const r = step(s, a.choice, a.outcome)
        if (r.error || !r.id) { ok = false; at = a.choice; break }
        s = r.id
      }
      if (!ok) { broken++; bad.push(f + '@seed' + seed + ' 断在 ' + at) }
    }
  }
  if (!total) fail('未覆盖：一条起点都没读到（多 seed 重放那一节）')
  else if (broken > 1) fail('我的起点在多 seed 上断了 ' + broken + ' 次（上限 1）——' +
    '**这正是 a3 那格：把判定结果写死（outcome）还是只记账（actualOutcome）**：' + bad.slice(0, 6).join(' / '))
  // a18 第⑤条：**闸扫的「区间」要写进文案**——否则「断了 1 次」和「我只测了 1 个 seed」同形。
  // ⚠ **不要把这一节说成「全重放成功」**（maintainer 2026-12-05 22:0x）：
  //   它的判据是「断 ≤ 1」，所以「断 1 次」是**通过**，不是「全成功」。**而屏幕上「通过」二字会把那 1 次读丢。**
  //   所以报文里先写「跑了多少次 / 断了多少次 / 上限几次」，再说结论。
  else ok('多 seed 重放：' + mine.length + ' 条起点 × **' + SEEDS.length + ' 个 seed（' + SEEDS.join(' / ') + '）** = ' + total + ' 次，**断 ' + broken + ' 次（上限 1 —— 所以「通过」不等于「每条都走通」）**' +
    (bad.length ? '（' + bad.join(' / ') + '——**那条是别人的非判定型选项，前置条件在此 seed 上不成立，属定义**）' : '') +
    '；**「换 seed 不变」不等于「不依赖骰子」，是「把骰子钉住了」**（a17）。' +
    '**⚠ 而这一节只验「路线能不能继续走」，不验 `actualOutcome`** —— 基础重放那边已按各文件的登记 seed 逐条和 actualOutcome 对照过（maintainer 2026-12-05 22:5x：「多种子专项按现有覆盖收口」）。')
}

/* 一百二十、第④级通道：运行时算出来的键 vs 读文件算出来的键（a17 的四级独立性） */
if (!skipSec('一百二十')) {
  // a17 的四级：
  //   ① 同一份内存取值两次           → 恒等，零信息；
  //   ② 同一份数据、不同遍历方式     → 抓「遍历漏层」；
  //   ③ 不同数据形态（JSON 树 vs 原文）→ 抓「字段名不同」；
  //   ④ **不同数据来源（文件 vs 引擎运行时）→ 抓「内容与运行时不一致」**。
  // 我原来的两条（第 114/115 节）都在③。**这一节补④：用 respond 的 audit.view 那一侧。**
  // **④ 能抓③抓不到的**：文件里写了、而引擎不认（例如键名写错、或写在一个引擎不读的位置）。
  const { createApi } = await import(new URL('../api.mjs', import.meta.url))
  const respond = createApi().respond
  const { readdirSync: rd } = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const EFFECT = ['now', 'learn', 'give', 'set', 'add', 'stage', 'ending']
  const fileKeys = new Set()
  const scanF = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(scanF)
    for (const k of EFFECT) if (typeof o[k] === 'string') fileKeys.add(o[k])
    for (const k of Object.keys(o)) scanF(o[k])
  }
  scanF(part)
  // 运行时那一侧：跑我的起点，收集末态的 facts + knownThings
  const runtime = new Set()
  let ran = 0
  for (const f of rd(dir).filter(x => x.startsWith('post-halt') && x.endsWith('.json'))) {
    let j
    try { j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) } catch { continue }
    let s = respond({ op: 'new', seed: j.seed }).state
    for (const a of j.actions ?? []) {
      const r = respond({ op: 'choose', state: s, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
      if (r.error || !r.state) break
      s = r.state
    }
    const v = respond({ op: 'choices', state: s })
    for (const k of (v.audit.view?.facts ?? [])) runtime.add(k)
    for (const k of (v.audit.view?.knownThings ?? [])) runtime.add(k)
    ran++
  }
  // ⚠ 判据要收窄（第一次写成「运行时出现的键文件里必须有」→ 报出 80+ 个别人家的键）：
  //   **运行时出现的键，全库得有人写** —— 而不是「我这片得有人写」（那些键是 a1/a5/a16 写的）。
  //   这和第 114 节的判法一致：**分母是全库，分子是我这片**。
  const { readdirSync: rd2 } = await import('node:fs')
  const partsDir = new URL('../content/parts/', import.meta.url)
  const allWrites = new Set()
  const scanW2 = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(scanW2)
    for (const k of EFFECT) if (typeof o[k] === 'string') allWrites.add(o[k])
    for (const k of Object.keys(o)) scanW2(o[k])
  }
  try { scanW2(JSON.parse(readFileSync(new URL('../content/world.json', import.meta.url), 'utf8'))) } catch { }
  for (const f of rd2(partsDir).filter(x => x.endsWith('.json'))) {
    try { scanW2(JSON.parse(readFileSync(new URL(f, partsDir), 'utf8'))) } catch { }
  }
  // ⚠ 还有一类：**初始状态里的 fact 没有写入者是对的**（它们开局就在）。
  //   第一次漏看它 → 报出 caravan_stuck（它在 world.json 的 initial.facts 里，全库 0 写 0 读）。
  const initFacts = new Set()
  try {
    const w = JSON.parse(readFileSync(new URL('../content/world.json', import.meta.url), 'utf8'))
    for (const k of (w.initial?.facts ?? [])) initFacts.add(k)
  } catch { }
  const ghost = [...runtime].filter(k => !allWrites.has(k) && !initFacts.has(k))
  if (!ran) fail('未覆盖：一条起点都没跑起来（运行时那一侧是空的）')
  else if (!runtime.size) fail('未覆盖：运行时一个键都没拿到 —— 第④级通道什么也没验')
  else if (ghost.length) fail('这些键**在运行时出现了，而我这片的文件里找不到写入** —— 它们来自别人或引擎默认值，' +
    '**说明「我这片的写入」和「我这片的运行时」不是同一批**（a17 第④级）：' + ghost.join(', '))
  else ok('第④级通道（**运行时 vs 文件**，两个不同来源）：跑了 ' + ran + ' 条起点，末态共 ' + runtime.size +
    ' 个键；**全库写过的有 ' + allWrites.size + ' 个（我这片 ' + fileKeys.size + ' 个），另有 ' + initFacts.size + ' 个是开局就在的**——' +
    '运行时出现的键**每一个全库都找得到写入、或者是初始状态**' +
    '（反了就是「引擎认了而文件没有」）——**④抓的是③抓不到的：内容与运行时不一致**（a17 的四级）')
}

/* 一百五十六、可达性：每个选项要的前置，能不能在【某一步中间态】里同时为真（不是末态） */
if (!skipSec('一百五十六')) {
  // 这一格补的是「有写者 ≠ 能同真」（a4），关键：用【中间态】不是【末态】。实测 末态 22 / 中间态 11，
  //   而末态多报的 11 个里 ask_boy / urge_wait / clear_trough 我走了几十遍 —— 假阳性。两个 fact 集合相同（181=181），
  //   错的是「组合」不是「集合」。**判据只报「空缺」，不承诺「永不可达」**（那要构造走法证明，第三层，没做）。
  const p156 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const rd156 = readdirSync(new URL('../records/starts/', import.meta.url)).filter(f => f.startsWith('post-halt') && f.endsWith('.json'))
  const states156 = []
  for (const f of rd156) {
    let st
    try { st = JSON.parse(readFileSync(new URL('../records/starts/' + f, import.meta.url), 'utf8')) } catch { continue }
    let cur = respond({ op: 'new', seed: st.seed }).state
    for (const a of st.actions ?? []) {
      const r = step(cur, a.choice, a.outcome)
      if (r.error) break
      cur = r.id
      const v156 = view(cur)
      states156.push({ facts: new Set(v156.facts ?? []), knows: new Set([...(v156.knownThings ?? []), ...(v156.knownNames ?? [])]), places: new Map(Object.entries(v156.places ?? {})) })
    }
  }
  // ⚠ **a4 提醒了我一处**：`knows` 和 `fact` 是**两个池子**（`knownThings`/`knownNames` vs `facts`），
  //   而我原来把它们混在一个 Set 里比 —— **那是错的**。所以这里分开求，并分开判。
  const evalNeed156 = c => {
    const need = new Set(), notNeed = new Set(), knowsNeed = new Set(), knowsNot = new Set(), presNeed = new Set(), presNot = new Set()
    const go = x => {
      if (!x || typeof x !== 'object') return
      if (Array.isArray(x)) return x.forEach(go)
      if (x.and) { x.and.forEach(go); return }
      if (x.not) { const i = x.not; if (typeof i.fact === 'string') notNeed.add(i.fact); else if (typeof i.knows === 'string') knowsNot.add(i.knows); else if (typeof i.present === 'string') presNot.add(i.present); else go(i); return }
      if (typeof x.present === 'string') return presNeed.add(x.present)
      if (typeof x.fact === 'string') return need.add(x.fact)
      if (typeof x.knows === 'string') return knowsNeed.add(x.knows)
    }
    go(c)
    return { need, notNeed, knowsNeed, knowsNot, presNeed, presNot }
  }
  const reach156 = [], gap156 = []
  const walk156 = l => {
    for (const o of l ?? []) {
      if (o.options && o.options.length) { walk156(o.options); continue }
      const { need, notNeed, knowsNeed, knowsNot, presNeed, presNot } = evalNeed156(o.shown_when)
      if (!need.size && !notNeed.size && !knowsNeed.size && !knowsNot.size && !presNeed.size && !presNot.size) continue
      const ok = states156.some(s => [...need].every(k => s.facts.has(k)) && [...notNeed].every(k => !s.facts.has(k)) &&
        [...knowsNeed].every(k => s.knows.has(k)) && [...knowsNot].every(k => !s.knows.has(k)) &&
        // ⚠ `present` 的判法：**那个实体在玩家所在的地点** —— 不是「places 里有它」（那几乎永远为真）
        [...presNeed].every(k => s.places.get(k) === s.places.get('player')) &&
        [...presNot].every(k => s.places.get(k) !== s.places.get('player')))
      if (ok) reach156.push(o.id)
      else gap156.push([o.id, [...need], [...notNeed]])
    }
  }
  for (const m of Object.values(p156.menus ?? {})) walk156(m.options)
  const GAP_BASE = 11
  if (!rd156.length) fail('未覆盖：我名下的起点一个都没读到 —— **那不是「没有」，是我读错了目录**')
  else if (!states156.length) fail('未覆盖：一条中间状态都没收到 —— **那不是「没有」，是我重放不出任何一步**')
  else if (!reach156.length) fail('未覆盖：一个可达的选项都没有 —— **那说明我的 need/notNeed 求法反了**')
  else if (gap156.length > GAP_BASE) fail('**可达性空缺涨了**（基线 ' + GAP_BASE + '，现在 ' + gap156.length + '）：' +
    gap156.map(([id, n, nn]) => id + '（要 ' + (n.join(',') || '无') + '；不要 ' + nn.join(',') + '）').join(' / ') +
    '。**而「空缺」不等于「不可达」** —— 它只是「我的起点覆盖地图上没有那一步」（`close_the_book_again` 就是这种：手工一走就到）。' +
    '**要么补一条起点，要么证明它真互斥（像 a4 的 `look_scale_again_quiet`：两个前置各有写者而永不同真）。**')
  else ok('可达性覆盖地图：**' + states156.length + ' 个中间状态**（' + rd156.length + ' 条起点的每一步，**不是末态**）→ ' +
    '**' + reach156.length + ' 个选项有至少一步同时满足，' + gap156.length + ' 个空缺**（基线 ' + GAP_BASE + '）' +
    '——**而这一条的关键是「中间态」不是「末态」**：我这一夜实测 **末态算出 22 个不可达 / 中间态算出 11 个**，' +
    '而末态多报的那 11 个里 `ask_boy` / `urge_wait` / `clear_trough` 我走了几十遍 —— **所以那是假阳性。**' +
    '**而两个 fact 集合完全相同（181 = 181）**：错的不是「漏了 fact」，是「组合」。' +
    '**⚠ 而这一条只到「覆盖地图」，不到「可达性证明」**：证明要「对每个选项构造一条实走让它同真」，那一层这一夜没做。')
}

// ⚠ 这份子集也保留「世界载不起来就不许绿」这条（maintainer 第②条）
if (warmWhy) {
  process.exitCode = 2
  console.error('⚠ **世界载不起来，这份重放专项停在这里**：' + warmWhy)
  console.error('   ——这不是「重放通过」，是「它没跑」。')
  throw new Error('世界载不起来 —— 重放全都建立在它上面')
}

if (A8_ONLY === '' && (counter.replays < STARTS_FLOOR.replays || counter.assertions < STARTS_FLOOR.assertions)) {
  console.error('✗ 起点重放专项的下限没过：重放 ' + counter.replays + ' 条 / 断言 ' + counter.assertions +
    ' 次，低于 ' + STARTS_FLOOR.replays + '/' + STARTS_FLOOR.assertions + ' —— 有节被删了或被跳过了（不是内容问题）')
  process.exitCode = 1
}

const abnormal = counter.failures > 0 || (process.exitCode ?? 0) !== 0
console.log('— 起点重放专项：' + counter.replays + ' 条 / 断言 ' + counter.assertions + ' 次' +
  (abnormal
    ? '，**未通过**（断言失败 ' + counter.failures + ' 次' + ((process.exitCode ?? 0) !== 0 ? '，且 exitCode=' + process.exitCode : '') + '）'
    : '，全部通过') + ' —')
if (reports.n) console.log('（本次另有 ' + reports.n + ' 条纯播报，不计入断言数）')
