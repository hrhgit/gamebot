/*
 * a1 的主线检查：从柳渡一路走到结局，五个阶段该在的地方都在。
 * 听说（rumor）→ 上路（road）→ 进城堡（castle）→ 查原因（cause）→ 了结（ending/结局）。
 * 任何一步阶段没推进、或者推进错了，这里会报出来。
 */
import { readFileSync } from 'node:fs'
import { openGame, openPosition, choose, walk } from './kit/index.mjs'
// a8 那条：兜底自己会抛 —— 模块顶层 throw（或 const 的 TDZ）时，注册在 73 行那个兜底根本没跑到。
// 所以在文件最顶部注册一个【最早期兜底】：它只引用 globalThis，不引用任何 const/let。
// ⚠ 而它守不住一种情形（实测）：【模块顶层在 import 求值之后、这个注册之前就抛】——
//   那种情形它一句话都说不出，因为 ESM 的 import 必须先生效，没有比这更早的语句。
//   要兜住那种，得放进 checks/kit/index.mjs（共享模块）——那不是我的文件，我不动。
// 主兜底说话之后会把 __earlyVerdict 置上，于是这个不会重复说。
// 【兜底的边界】（a4/a8）：这一段兜底【注册】在 import 之后——而 import 求值本身若抛，它一句话都说不出来。
// 我的第 1–13 行只有注释和两个 import，第 14 行就是注册 —— 所以「注册之前」那一小段没有可抛的代码 ✓
// （而第 19 行之后到主兜底注册的那些模块顶层代码，都在这个最早期兜底之后，受它保护。）
// a4 那条：把「用法」变成「设计」——标记用 Symbol.for（跨模块共享、不污染字符串命名空间），
// 而每次进程启动先复位它：这样同一进程里跑第二份检查时，不会残留上一份的标记。
const __EARLY_KEY = Symbol.for('a1-said')
globalThis[__EARLY_KEY] = false
process.on('exit', code => {
  if (code === 0 || globalThis[__EARLY_KEY]) return
  console.error('✗ 这份检查在【模块求值阶段】就停了 —— 这不是「通过」，是「还没开始跑」')
  console.error('  此后各节未执行 —— 不是它们通过了，是那份文件的顶层就抛了（多半是我刚改坏的）')
  console.error('  上面那段栈是原因（node 打在 stderr，顺序在最后）')
})

// 把 choose 包一层：失败时报出「当时这一屏有什么」和「哪一步」。
// 这样即使调用点直接写 await choose(...)，读的人也知道去哪儿查（a1 的第④样：触发步）。
const __rawChoose = choose
// a9 那条「兜空的 ??.」：x?.y?.z ?? [] 会把「路径写错」和「真的空」变成同一个结果。
// 所以对每条要读 view 的地方，先断言那一层在 —— 「读不到」不是「空」，是我读错了层。
const __sayChoose = async (api2, pos2, option, want) => {
  if (!option) throw new Error('这一步在这一屏不可选（当时有 ' + (pos2.menu.choices ?? []).map(c => c.id).slice(0, 8).join('、') + '…）')
  return want ? __rawChoose(api2, pos2, option, want) : __rawChoose(api2, pos2, option)
}



// 读数字/持有：先判「这个键存在」，再判「值对不对」——两件事分开说（a18：?? 默认值把「没有」变成「有，只是值不好看」）。

// choose 包一层：找不到选项时抛一个「说得清是哪一步」的错。
// 因为 find() 返回 undefined 再交给 choose，会抛 TypeError（Cannot read properties of undefined (reading 'id')），
// 而那句 TypeError 不告诉你「哪一步没找到」。兜底能说「抛了」，说不出「抛在哪」——a21：加上抛出位置才是现状。
const __chooseOrFail = async (api2, pos2, option, label, outcome) => {
  if (!option) throw new Error('找不到选项：' + label + '（当时这一屏有 ' + (pos2.menu.choices ?? []).map(c => c.id).slice(0, 8).join('、') + '…）')
  return outcome ? choose(api2, pos2, option, outcome) : choose(api2, pos2, option)
}
// 任何退出路径都打一句结论：失败时可能 assert 抛错，栈打到 stderr 后整个进程退出——
// 那是「不走末行」不是「末行走 else」，所以写在末行的总结在失败时永远不会执行。
// exit 事件是唯一一个「不管怎么退出都会跑」的地方（a3 的写法）。
// 用 stderr：stdout 在 process.exit 时可能丢缓冲（a21 实测），stderr 无缓冲。
// __verdictPrinted 让「已经手动打过」的分支不重复打（a17 那个插反的坑）。
let __verdictPrinted = false
let __anchorBroken = false
const __counters = { walked: 0, checked: 0 } // 兜底要报数（a17：② 已跑多少条是要验内容的第①类里唯一不是常量的）
const problems = [] // 声明在兜底之前：兜底要读它的长度，而它在顶部读（a21 的 TDZ 坑）
// a1 的第④条：同一个根因被报了 N 次 —— 读者会去查 N 处，而真形状是 1 件事。
// 所以给 problems 包一层：『同一个根因』第二次以后只记数，不再逐条进数组。
// 判据：message 里带同一个 `rootKey`（取 JSON 错误那句的前 80 字），只放第一条。
const __rootSeen = new Map()
const __pushRaw = problems.push.bind(problems)
problems.push = function (msg) {
  const s = String(msg)
  // 只对『世界载不进 / JSON 不合法 / 接口拒绝』这一类做去重 —— 它们是同一个根因的下游。
  // 判据要收全：JSON 解析错的三种措辞（『不是合法 JSON』/『公开接口拒绝 new』/『Expected …, or …』）都是同一个根因。
  if (/不是合法 JSON|开局失败|公开接口拒绝|Expected ',' or/.test(s)) {
    // 根因的键：优先用「哪个文件 + 哪个位置」；两种措辞里有的带文件有的不带，所以只用【位置】当键。
    // （a4：同一个文件只报一次 —— 而我说的是「同一个位置只报一次」，因为那是同一件事的指纹。）
    const m = s.match(/position (\d+)/)
    const key = m ? 'position:' + m[1] : s.slice(0, 80)
    // 默认值判（a9 那条「默认值不能和真值同形」）：这里的 ?? 0 是「这个根因第一次出现」，
    // 而 0 在「已见次数」这个域里是合法的（首次就该是 0），所以它和「读不到」不同形 —— 安全。
    const n = (__rootSeen.get(key) ?? 0) + 1
    __rootSeen.set(key, n)
    if (n > 1) { __rootSuppressed = (__rootSuppressed ?? 0) + 1; return problems.length }
    __pushRaw('【根因，后面还有它的下游】' + s)
    return problems.length
  }
  return __pushRaw(msg)
}
let __rootSuppressed = 0
process.on('exit', code => {
  if (code === 0 || __verdictPrinted) { globalThis[__EARLY_KEY] = true; return }
  globalThis[__EARLY_KEY] = true
  // 第⑤件：控制流不回原处，所以兜底要自己报数 + 明说后面没跑
  // 「失败 0 条」会误导：它说的是「problems 数组空」，而读者会读成「没有失败」。
  if (problems.length) {
    // a18 那条：『通过 0 条』和『一条都没跑到』在屏幕上一样。所以 0 要分两种说。
    const __ran = __counters.walked + __counters.checked > 0 ? ('跑到的：' + __counters.walked + ' 条路线 / ' + __counters.checked + ' 条断言') : '跑到的：0 —— 而「0」在这里有歧义：可能是「真的没跑」，也可能是我数不出来（__counters 只有我的代码在加）'
    console.error('✗ 本检查未通过（出口码 ' + code + '）：失败 ' + problems.length + ' 条；' + __ran)
    for (const p of problems) console.error('  问题：' + p)
  } else console.error('✗ 本检查未通过（出口码 ' + code + '）：断言还没跑到就抛了——「0 条」不是「没问题」，是「没来得及记」')
  // a17 那条：报「中断在哪一节」要保证那个节名不是空的 —— 报了个空串比不报更糟，因为它看起来像报了。
  // 从 stack 里取行号 → 往上找最近的一个节头 → 它的标题。找不到就明说「拿不到」，不留空串。
  {
    const st = String(new Error().stack)
    const m = st.match(new RegExp('a1-mainline\\.mjs:(\\d+)'))
    const ln = m ? Number(m[1]) : null
    const rows2 = (() => { try { return readFileSync(new URL(import.meta.url), 'utf8').split('\n') } catch { return null } })()
    let title = null, at = null
    if (ln && rows2) { for (let i = Math.min(ln - 1, rows2.length - 1); i >= 0; i--) { if (rows2[i].startsWith('// --- ')) { title = rows2[i].slice(7).trim(); at = i + 1; break } } }
    if (title) console.error('✗ 中断在：' + title + '（第 ' + ln + ' 行附近；该节从第 ' + at + ' 行起）')
    else if (ln) console.error('✗ 中断在：文件头（第 ' + ln + ' 行；第一个节头之前 —— 那是自锚/包装那一段）')
    else console.error('✗ 中断在：拿不到行号（stack 里没有本文件的行号）—— 这是「不知道」，不是「文件头」')
  }
  console.error('✗ 此后各节未执行 —— 不是它们通过了，是这一屏在它们之前就停了。下面那段栈是同一个失败的原因（node 打在 stderr，顺序在最后）')
})
// 自锚①：守住「尾部被截断」这一类。
// 理由：截断砍的是尾部，写在末尾的锚正好是被砍掉的那一段——所以这一段必须在文件开头。
// 余量「小于最小可砍单元（一整节）」才有意义：等于或大于它，砍掉整节仍然绿。
// 所以这条锚会自己看着自己——行数长了、余量追上了最小一节，它会自己报出建议下限。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = own.split('\n')
  const bytes = Buffer.byteLength(own, 'utf8')
  const FLOOR = 246 // 承诺值；只在整节增删时改这一个数
  if (rows.length < FLOOR) { const __gap = FLOOR - rows.length
  console.error('✗ 自锚①：本文件只剩 ' + rows.length + ' 行 / ' + bytes + ' 字节（下限 ' + FLOOR + ' 行，差 ' + __gap + ' 行）。' + (__gap <= 30 ? '差额很小 → 更像我把下限调高了/删过几行：把 FLOOR 调到 ' + rows.length + ' （= 现在的行数；条件是 < FLOOR，所以填现在的行数就够）' : '差额很大 → 更像文件被截断：先恢复，别动 FLOOR')); __anchorBroken = true; process.exitCode = 1 }
  const marks = []
  rows.forEach((line, i) => { if (line.startsWith('// --- ')) marks.push(i) })
  // a1 的第四种形态：0 或 1 个节头时，下面那条「最小节」判据会被静默跳过——
  // 而「没有这条判据」和「这条判据跑了但没发现问题」长得一模一样。所以先把这件事说出来。
  // a4 那条：自锚「余量 < 最小节」的灵敏度上限 = 余量本身，所以它抓不到「整节消失」。数节更直接。
  const __SECTION_FLOOR = 5 // 真实节头 5 个；少到这儿就要红（留一节余量给正常的合并）
  if (marks.length < __SECTION_FLOOR) { console.error('✗ 节数少了：只剩 ' + marks.length + ' 个节头（下限 ' + __SECTION_FLOOR + '，原 5 个）—— 像是有整整一节不见了'); __anchorBroken = true; process.exitCode = 1 }
  if (marks.length < 2) {
    console.error('✗ 自锚①（最小节判据）：本文件只有 ' + marks.length + ' 个节头 —— 这条判据没有可判对象，等于没跑（不是通过）')
    __anchorBroken = true; process.exitCode = 1
  }
  if (marks.length >= 2) {
    const gaps = []
    for (let k = 1; k < marks.length; k++) gaps.push(marks[k] - marks[k - 1])
    gaps.push(rows.length - marks.at(-1))
    // 只算「真的有正文」的那一段：间隙 >= 3。标题紧挨标题的是排版，不是一节。
    const real = gaps.filter(gap => gap >= 3)
    const smallest = real.length ? Math.min(...real) : null
    const margin = rows.length - FLOOR
    // a18：不能同时又用又防 —— 那我用一个、报出另一个，让差值当信号。
    // 写死的 FLOOR 是我从某次跑的余量推的；而公式算出来的是「行数 − 最小节 + 1」。两者该相等，不等就是我没同步。
    const __suggested = rows.length - smallest + 1
    const __delta = FLOOR - __suggested
    // a17：恒定的差本身就是口径的指纹 —— 所以三种情况都要写明，不能只写「差 0 / 没同步」。
    //   差 0                    → 同步（FLOOR = 行数 − 最小节 + 1）
    //   差 = −(最小节 − 1)      → FLOOR 设成了「当前行数」（最紧的那种，也是允许的）
    //   其它                    → 我改了代码没同步下限（或最小节变了）
    // 符号说明：__delta = FLOOR − 公式值。设成「当前行数」时 FLOOR 比公式值大（最小节−1），所以差是【正】的。
    // a17：差不是只有「0 = 对 / 非 0 = 错」——三种值各自对应一种合法或非法状态。
    //   差 0        = 最小可行值（行数 − 最小节 + 1）
    //   差 +1       = 保守值（行数 − 最小节 + 2）
    //   差 +(最小节−1) = 「下限 = 当前行数」（最紧的那种合法口径）
    //   其它        = 失调（改了代码没同步下限）
    const __kind = __delta === 0 ? '最小可行值'
      : __delta === 1 ? '保守值'
      : __delta === (smallest - 1) ? '「下限 = 当前行数」（最紧的合法口径）'
      : '失调（该把 FLOOR 改成 ' + __suggested + '，或保守 ' + (__suggested + 1) + '）'
    // a18：差这件事要写三件 —— ①什么减什么 ②该是恒定还是 0（恒定的话它依赖哪个前提）③偏离时指向哪个动作
    console.log('· 下限两类并列：写死的 ' + FLOOR + ' / 公式算的 ' + __suggested + '（差 ' + __delta + ' 行 → ' + __kind + '）'
      + ' | 口径：差 = 写死的 FLOOR −（当前行数 − 最小节 + 1），该是 0；'
      + '差 = +(最小节−1) 是「FLOOR 设成了当前行数」那个另一种合法口径的前提所致；'
      + '其它值都指向一个动作：把 FLOOR 改成公式算的那个数。')
    // a18：取舍要写两句 —— 不只写「抓得住什么」，还要写「抓不住什么、那件由谁管」。
    // a18：报余量时要同时说它「等于最小节的哪一种」——否则「余量 6」读起来像「还剩 6 行空间」，
    // 而不像「我选了哪一个建议值」。两种说法是同一件事。
    const __pick = margin === smallest - 1 ? '最小可行值（下限 = 行数 − 最小节 + 1）' : (margin === smallest - 2 ? '保守值（下限 = 行数 − 最小节 + 2）' : '不属于那两种（余量 ' + margin + '，最小节 ' + smallest + '）')
    // a4：读者要做的四件事都搬到屏幕上 —— ①算余量 ②算抓得住什么 ③判断余量 0 是什么意思 ④谁管「整节消失」
    console.log('  · 自锚：三种合法取法 —— 最小可行 ' + (rows.length - smallest + 1) + '（余量 = 最小节−1）/ 保守 ' + (rows.length - smallest + 2) + '（余量 = 最小节−2）/ ' + rows.length + '（= 当前行数，最紧，余量 0）。我取的是「' + __pick + '」/ 现值 ' + FLOOR
      + ' —— 余量 ' + margin + ' 行：抓得住「一次少掉 ≥' + (margin + 1) + ' 行」；抓不住「≤' + margin + ' 行的小删」；'
      + '「删掉一整节」归节数下限（' + __SECTION_FLOOR + ' 个）管，不归这条。')
    if (smallest !== null && margin >= smallest) {
      console.error('✗ 自锚①已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + smallest + ' 行——砍掉一整节仍然绿。请把 FLOOR 提到 ' + (rows.length - smallest + 1) + '（这是【最小可行值】：余量会变成 ' + (smallest - 1) + ' 行，刚好 < 最小节；想更保守可以用 ' + (rows.length - smallest + 2) + '）')
      console.error('✗ 本检查未通过：自锚失效——余量追上了最小的一节，锚不能再证明「砍掉一节会红」。原因只可能是下限过期（不是文件被截断，文件此行数正常），按上面给的数把 FLOOR 调高')
      process.exit(1)
    }
  }
}

// 自锚坏了就不跑断言：在残缺的文件上跑断言会给出假结果。
if (__anchorBroken) {
  console.error('✗ 自锚坏了，后面的断言没有跑——这一屏不是通过，是没验')
  __verdictPrinted = true
  process.exitCode = 1
  throw new Error('自锚失效：文件被截断或锚不唯一，断言没有跑')
} else {
const api = await openGame()


const __ok = m => { __counters.checked++; console.log(m) }
// a1 这一处修的是「断言数」这个数本身：need() 原来不计数（只有 __ok 计），
// 所以七处 need 的断言在屏幕上显示成「断言 1 次」——那个 1 是假的。
// 而「1 次」和「8 次」在推「这份检查验了多少」时分量完全不同。
const need = (ok, message) => { __counters.checked++; if (!ok) problems.push(message) }
const find = (menu, id) => menu.choices.find(row => row.id === id)
const stageOf = position => position.menu.position?.stage?.id

// --- 一、开局是「听说」 ---
let position = await openPosition(api, 1)
need(stageOf(position) === 'rumor', '开局不是「听说」，是 ' + stageOf(position))

// --- 二、过河 → 上路 ---
const toRoad = ['go:loc:liudu_ferry', 'open:char:grimm', 'back', 'go:loc:liudu_forge', 'open:char:alma',
  'pull_bellows', 'back', 'go:loc:liudu_ferry', 'open:char:grimm', 'hoop', 'cross']
position = (__counters.walked++, await walk(api, position, toRoad, '过河')).position
need(stageOf(position) === 'road', '过了河阶段还不是「上路」，是 ' + stageOf(position))

// --- 三、进城堡（从北段的路走进来） ---
const toCastle = ['go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate',
  'go:loc:castle_gate', 'open:loc:castle_gate', { choice: 'slip_in', outcome: 'success' }]
position = (__counters.walked++, await walk(api, position, toCastle, '进城堡')).position
need(stageOf(position) === 'castle', '进了外庭阶段还不是「进城堡」，是 ' + stageOf(position))

// --- 四、上顶层看国王 → 查原因 ---
const seeKing = ['go:loc:king_room', 'open:loc:king_room']
position = (__counters.walked++, await walk(api, position, seeKing, '上顶层')).position
position = await __chooseOrFail(api, position, find(position.menu, 'look_king'), 'look_king'); __counters.checked++
need(stageOf(position) === 'cause', '看过国王阶段还不是「查原因」，是 ' + stageOf(position))

// --- 五、去静湖：拿戒指 → 等月 → 还 → 自愿收场 ---
const toLake = ['back', 'go:loc:castle_gate', 'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp',
  'go:loc:road_north', 'go:loc:east_landing', 'way_lake_east', 'go:loc:lake_flat', 'open:loc:lake_flat',
  'look_flat', 'back', 'go:loc:lake_hut', 'open:item:ring']
position = (__counters.walked++, await walk(api, position, toLake, '去静湖')).position
const takeRing = find(position.menu, 'take_ring') ?? find(position.menu, 'take_ring_late')
need(!!takeRing, '到了小屋拿不到戒指：' + position.menu.choices.map(c => c.id).join(','))
if (takeRing) {
  position = await __sayChoose(api, position, takeRing)
  position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  position = await __chooseOrFail(api, position, find(position.menu, 'go:loc:lake_flat'), 'go:loc:lake_flat')
  position = await __chooseOrFail(api, position, find(position.menu, 'open:loc:lake_flat'), 'open:loc:lake_flat')
  position = await __chooseOrFail(api, position, find(position.menu, 'the_last_night'), 'the_last_night')
  for (let i = 0; i < 40 && find(position.menu, 'check_moon'); i++) position = await __chooseOrFail(api, position, find(position.menu, 'check_moon'), 'check_moon')
  position = await __chooseOrFail(api, position, find(position.menu, 'return_ring'), 'return_ring')
  position = await __chooseOrFail(api, position, find(position.menu, 'do_return'), 'do_return')
  need(!position.menu.position?.ending, '还戒指就终局了，应该还能走')
  position = await __chooseOrFail(api, position, find(position.menu, 'open:loc:lake_flat'), 'open:loc:lake_flat')
  position = await __chooseOrFail(api, position, find(position.menu, 'the_last_night'), 'the_last_night')
  position = await __chooseOrFail(api, position, find(position.menu, 'close_book'), 'close_book')
  need(position.menu.position?.ending?.id === 'king_wakes', '自愿收场没落到 king_wakes：' + JSON.stringify(position.menu.position?.ending))
}

if (problems.length) {
  for (const problem of problems) console.error('问题：' + problem)
  // a17 那条：报数时要说清「跑到的」和「失败的」——而原来那句「我数不出那个数」现在不对了，因为 __counters 数得出。
  console.log('✗ 本检查未通过：失败 ' + problems.length + ' 条；跑到的：' + __counters.walked + ' 条路线 / ' + __counters.checked + ' 条断言（见上面的 ✗）')
  __verdictPrinted = true
  process.exitCode = 1
  throw new Error('断言失败 ' + problems.length + ' 条')
} else console.log('a1 主线检查通过：听说 → 上路 → 进城堡 → 查原因 → 了结，五个阶段一路接得上。（走了 ' + __counters.walked + ' 条路线 / 断言 ' + __counters.checked + ' 次）')
}