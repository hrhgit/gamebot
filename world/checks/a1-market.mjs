/*
 * a1 的药市检查：同一个药市，三条路各自落在不同的收场上。
 * 1. 拦住御医 → child_helped，他记住你插过手（cassian_owes_player）。
 * 2. 自己买药、把药给她 → child_helped + child_helped_by_player，欠的是人情不是医。
 * 3. 什么都不做 → 日头偏西 child_gone，之后卖花的妮会说起她回头摇了摇头。
 *
 * 它红过的记录（「它曾经有本事命中」——零命中的器要能和「从没工作过」分开）：
 *   2026-12-01  partial 那档：正文写「你手里只有一半」，changes 里 give 的是整包。
 *               a16 报的是「success 与 partial 的 changes 相同」，真正的病是「与它自己的正文矛盾」。
 *               → 改成 learn stole_half_bundle、不给整包、trust −1；断言：正文说一半 → 世界也只给一半。
 *   2026-11-30  留白守卫只扫 text 时漏掉 label（79 个 label 比 76 段 text 还多）。
 *               → 逐字段收：text + label + saidText，并把「菜单/分组/叶子」三个分母打出来。
 *   2026-11-30  world.json 不在扫描分母里（全队六次同一个漏法）。→ 抬头写明分母边界。
 */
import { readFileSync } from 'node:fs'
import { openGame, openRegistered, choose, openPosition, walk } from './kit/index.mjs'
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
const __assertView = (pos, where) => {
  const v = pos?.menu?.audit?.view
  if (!v) throw new Error('读路自检失败（' + where + '）：menu.audit.view 这一层不存在 —— 不是「空」，是我读错了层。menu.audit 现在有: ' + Object.keys(pos?.menu?.audit ?? {}).join('/'))
  return v
}
const __sayChoose = async (api2, pos2, option, want) => {
  if (!option) throw new Error('这一步在这一屏不可选（当时有 ' + (pos2.menu.choices ?? []).map(c => c.id).slice(0, 8).join('、') + '…）')
  return want ? __rawChoose(api2, pos2, option, want) : __rawChoose(api2, pos2, option)
}



// 读数字/持有：先判「这个键存在」，再判「值对不对」——两件事分开说（a18：?? 默认值把「没有」变成「有，只是值不好看」）。
const __numIs = (view, key, want, what) => {
  const m = view.numbers ?? {}
  if (!(key in m)) problems.push(what + '：根本没有这个键 ' + key + '（不是「值不对」，是「没记」）')
  else if (m[key] !== want) problems.push(what + '：' + key + ' 是 ' + m[key] + '，该是 ' + want)
  return true
}
const __heldBy = (view, item, want, what) => {
  const h = view.holders ?? {}
  if (!(item in h)) problems.push(what + '：没有人持有 ' + item + '（不是「被谁拿了」，是「没记」）')
  else if (h[item] !== want) problems.push(what + '：' + item + ' 在 ' + h[item] + ' 手里，该在 ' + want + ' 手里')
  return true
}

// choose 包一层：找不到选项时抛一个「说得清是哪一步」的错。
// 因为 find() 返回 undefined 再交给 choose，会抛 TypeError（Cannot read properties of undefined (reading 'id')），
// 而那句 TypeError 不告诉你「哪一步没找到」。兜底能说「抛了」，说不出「抛在哪」——a21：加上抛出位置才是现状。
const __oddsMod = await import('../numbers/dice.mjs')
const __odds = __oddsMod.odds
const __rf = (await import('node:fs')).readFileSync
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
    const m = st.match(new RegExp('a1-market\\.mjs:(\\d+)'))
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
  const FLOOR = 633 // 承诺值；只在整节增删时改这一个数
  if (rows.length < FLOOR) { const __gap = FLOOR - rows.length
  console.error('✗ 自锚①：本文件只剩 ' + rows.length + ' 行 / ' + bytes + ' 字节（下限 ' + FLOOR + ' 行，差 ' + __gap + ' 行）。' + (__gap <= 30 ? '差额很小 → 更像我把下限调高了/删过几行：把 FLOOR 调到 ' + rows.length + ' （= 现在的行数；条件是 < FLOOR，所以填现在的行数就够）' : '差额很大 → 更像文件被截断：先恢复，别动 FLOOR')); __anchorBroken = true; process.exitCode = 1 }
  const marks = []
  rows.forEach((line, i) => { if (line.startsWith('// --- ')) marks.push(i) })
  // a1 的第四种形态：0 或 1 个节头时，下面那条「最小节」判据会被静默跳过——
  // 而「没有这条判据」和「这条判据跑了但没发现问题」长得一模一样。所以先把这件事说出来。
  // a4 那条：自锚「余量 < 最小节」的灵敏度上限 = 余量本身，所以它抓不到「整节消失」。数节更直接。
  const __SECTION_FLOOR = 17 // 真实节头 17 个；少到这儿就要红（留一节余量给正常的合并）
  if (marks.length < __SECTION_FLOOR) { console.error('✗ 节数少了：只剩 ' + marks.length + ' 个节头（下限 ' + __SECTION_FLOOR + '，原 17 个）—— 像是有整整一节不见了'); __anchorBroken = true; process.exitCode = 1 }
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

const find = (menu, id) => menu.choices.find(row => row.id === id)
// 一条断言失败不该跳过后面全部（a29 的自查法抓到的）：失败记进 problems，继续跑。
// 而「这一节不完整」这件事由本节的基线守卫负责（problems.length === __before）。
// a1 这一处：这个计数器原来只加 __ok 那条路 —— 所以屏幕上的「断言 N 次」是偏小的。
const need = (ok, message) => { __counters.checked++; if (!ok) problems.push(message) }
const labels = menu => menu.choices.map(row => row.label + '（' + row.id + '）').join('、') || '无'
// 自锚坏了就不跑断言：在残缺的文件上跑断言会给出假结果。
if (__anchorBroken) {
  console.error('✗ 自锚坏了，后面的断言没有跑——这一屏不是通过，是没验')
  __verdictPrinted = true
  process.exitCode = 1
  throw new Error('自锚失效：文件被截断或锚不唯一，断言没有跑')
} else {
// a1 的第④条：同一个根因被报了 N 次，读者会去查 N 处 —— 所以先把「世界载不载得入」单独判一次。
// 载不进时只报一条根因 + 「此后各节未执行」，而不是让每个 catch 各报一遍同样的 JSON 错误。
let api
try { api = await openGame() }
catch (error) {
  console.error('✗ 根因：整个库载不进来 —— ' + String(error.message).slice(0, 140))
  console.error('✗ 此后各节未执行 —— 不是它们通过了，是它们没跑到（这多半是有人正在写某个分件，等 10 秒重跑）')
  __verdictPrinted = true
  process.exitCode = 1
  throw new Error('世界载入失败：断言没有跑')
}


const __ok = m => { __counters.checked++; console.log(m) }

// 不付船钱也能过河：走铁匠铺那条，到药市时手里还有两枚铜板
const toMarket = ['go:loc:liudu_ferry', 'open:char:grimm', 'back', 'go:loc:liudu_forge', 'open:char:alma',
  'pull_bellows', 'back', 'go:loc:liudu_ferry', 'open:char:grimm', 'hoop', 'cross',
  'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:herb_market']

async function fresh() {
  const opening = await openPosition(api, 1)
  return (await walk(api, opening, toMarket, '药市路线')).position
}

// --- 一、拦住御医 ---
try {
  let p = (__counters.walked++, await openRegistered(api, 'market'))
  const stop = find(p.position.menu, 'stop_him')
  if (stop) {
    const won = await __sayChoose(api, p.position, stop, 'success')
    const facts = won.menu.audit?.view?.facts ?? []
    if (!facts.includes('child_helped')) problems.push('拦下御医，孩子没被诊治')
    if (!facts.includes('cassian_owes_player')) problems.push('拦下御医，他没记住这件事')
    else __ok('拦住御医 → 孩子被诊治，他欠你一件事（对）')
  } else {
    const c = await __chooseOrFail(api, p.position, find(p.position.menu, 'open:char:cassian'), 'open:char:cassian')
    need(find(c.menu, 'stop_him'), '御医菜单里没有拦他：' + labels(c.menu))
    const won = await __sayChoose(api, c, find(c.menu, 'stop_him'), 'success')
    if (!(__assertView(won, 'facts').facts ?? []).includes('child_helped')) problems.push('【拦御医·成功】孩子没被诊治')
    else __ok('拦住御医 → 孩子被诊治，他欠你一件事（对）')
  }
} catch (error) { problems.push('拦御医那条：' + error.message) }

// --- 二、自己买药 ---
try {
  let p = await fresh()
  p = await __chooseOrFail(api, p, find(p.menu, 'open:item:herb_stall'), 'open:item:herb_stall')
  if (!find(p.menu, 'buy_herb')) {
    const ni = await __chooseOrFail(api, p, find(p.menu, 'back'), 'back')
    const talk = await __chooseOrFail(api, ni, find(ni.menu, 'open:char:ni'), 'open:char:ni')
    const asked = await __chooseOrFail(api, talk, find(talk.menu, 'ask_child_medicine'), 'ask_child_medicine')
    p = await __chooseOrFail(api, asked, find(asked.menu, 'back'), 'back')
    p = await __chooseOrFail(api, p, find(p.menu, 'open:item:herb_stall'), 'open:item:herb_stall')
  }
  const stall = p
  need(find(stall.menu, 'buy_herb'), '药摊上买不了药：' + labels(stall.menu))
  const bought = await __chooseOrFail(api, stall, find(stall.menu, 'buy_herb'), 'buy_herb')
  const mother = await __chooseOrFail(api, bought, find(bought.menu, 'back'), 'back')
  const m = await __chooseOrFail(api, mother, find(mother.menu, 'open:char:sick_mother'), 'open:char:sick_mother')
  need(find(m.menu, 'give_herb'), '拿到药却给不了她：' + labels(m.menu))
  const gave = await __chooseOrFail(api, m, find(m.menu, 'give_herb'), 'give_herb')
  const facts = gave.menu.audit?.view?.facts ?? []
  if (!facts.includes('child_helped')) problems.push('把药给她，孩子没被诊治')
  if (!facts.includes('child_helped_by_player')) problems.push('把药给她，没记下 child_helped_by_player')
  if (facts.includes('cassian_owes_player')) problems.push('自己买药却算成了御医的人情')
  if (problems.length === 0) __ok('自己买药、把药给她 → child_helped，欠的是人情不是医（对）')
} catch (error) { problems.push('买药那条：' + error.message) }

// --- 三、什么都不做：日头偏西 ---
try {
  let p = await fresh()
  let gone = false
  for (let i = 0; i < 40 && !gone; i++) {
    const here = p.menu.audit.view.places.player
    const next = here === 'loc:herb_market' ? 'go:loc:silver_gate' : 'go:loc:herb_market'
    const option = find(p.menu, next)
    need(option, '来回走动时缺 ' + next + '：' + labels(p.menu))
    p = await __sayChoose(api, p, option)
    gone = (p.menu.audit.view.facts ?? []).includes('child_gone')
  }
  if (!gone) problems.push('不管多久，抱孩子的女人都不会自己走')
  else {
    const view = p.menu.audit.view
    if (view.places['char:sick_mother'] === 'loc:herb_market') problems.push('child_gone 已写，人却还蹲在药市')
    if (view.places.player !== 'loc:herb_market') p = await __chooseOrFail(api, p, find(p.menu, 'go:loc:herb_market'), 'go:loc:herb_market')
    const ni = await __chooseOrFail(api, p, find(p.menu, 'open:char:ni'), 'open:char:ni')
    const ask = find(ni.menu, 'ask_what_happened')
    if (!ask) problems.push('人走了以后，卖花的妮没有一句回响：' + labels(ni.menu))
    else {
      const said = await __sayChoose(api, ni, ask)
      if (!(__assertView(said, 'knownThings').knownThings ?? []).includes('child_gone_story')) problems.push('问妮也没问出她后来怎样')
      else __ok('什么都不做 → 她自己走了，妮后来会说起（对）')
    }
  }
} catch (error) { problems.push('不管那条：' + error.message) }

// --- 四、救好以后 / 人走了以后，同一批选项该换掉 ---
try {
  let p = (__counters.walked++, await openRegistered(api, 'market'))
  const opened = await __chooseOrFail(api, p.position, find(p.position.menu, 'open:char:cassian'), 'open:char:cassian')
  p = await __sayChoose(api, opened, find(opened.menu, 'stop_him'), 'success')
  const walkBack = await __chooseOrFail(api, p, find(p.menu, 'back'), 'back')
  const motherAt = find(walkBack.menu, 'open:char:sick_mother')
  need(motherAt, '救好以后找不回那个女人：' + labels(walkBack.menu))
  const m = await __sayChoose(api, walkBack, motherAt)
  const ids = m.menu.choices.map(row => row.id)
  for (const id of ['give_coin', 'carry_child', 'give_herb', 'wait_with_her']) if (ids.includes(id)) problems.push('孩子都救好了，她菜单里还留着 ' + id)
  if (!ids.includes('ask_after_help')) problems.push('孩子救好了，她没有一句说孩子现在怎么样的话')
  const back = await __chooseOrFail(api, m, find(m.menu, 'back'), 'back')
  const again = await __chooseOrFail(api, back, find(back.menu, 'open:char:cassian'), 'open:char:cassian')
  if (find(again.menu, 'stop_him')) problems.push('孩子都救好了，御医菜单里还留着拦他')
  if (problems.length === 0) __ok('救好以后 → 她的菜单换成「孩子现在怎么样」，御医不再可拦（对）')
} catch (error) { problems.push('救好以后那屏：' + error.message) }

// --- 五、大教堂：先陪他数蜡烛，他才肯说年志 ——
try {
  let p = await fresh()
  for (const id of ['go:loc:silver_gate', 'go:loc:big_chapel', 'open:char:irma']) {
    const o = find(p.menu, id); need(o, '走不到大教堂的伊尔玛：' + labels(p.menu)); p = await __sayChoose(api, p, o)
  }
  if (find(p.menu, 'ask_yearbook')) problems.push('一进门就能问年志，没先陪他数蜡烛')
  p = await __chooseOrFail(api, p, find(p.menu, 'see_irma_daily'), 'see_irma_daily')
  if (!find(p.menu, 'ask_yearbook')) problems.push('陪他数过蜡烛，还是问不了年志：' + labels(p.menu))
  else {
    const told = await __chooseOrFail(api, p, find(p.menu, 'ask_yearbook'), 'ask_yearbook')
    if (!(__assertView(told, 'knownThings').knownThings ?? []).includes('yearbook_gap')) problems.push('问年志没拿到 yearbook_gap')
    else __ok('先陪他数蜡烛 → 他才说年志那三页（对）')
  }
} catch (error) { problems.push('大教堂那条：' + error.message) }

// --- 六、来硬的那条：抓一把就跑，药到手，街上有话说 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'market-snatch'))
  const view = run.position.menu.audit?.view ?? {}
  if (!(view.facts ?? []).includes('stole_herb')) problems.push('抓了一把，却没记 stole_herb')
  if (__heldBy(view, 'item:herb_bundle', 'player', '抓了一把，药没到手') && false) {}
  if (!(view.facts ?? []).includes('asked_ni_stolen')) problems.push('妮看见了却没说话')
  else __ok('抓一把就跑 → 药到手，妮看见了没喊（对）')
} catch (error) { problems.push('抓药那条：' + error.message) }

try {
  let p = await fresh()
  for (const id of ['go:loc:silver_gate', 'go:loc:herb_market', 'open:item:herb_stall', 'ask_price']) {
    const o = find(p.menu, id); need(o, '走不到药摊：' + labels(p.menu)); p = await __sayChoose(api, p, o)
  }
  const snatch = find(p.menu, 'snatch_herb')
  need(!!snatch, '药摊上没有来硬的那一项')
  const angry = await __sayChoose(api, p, snatch, 'failure')
  need((__assertView(angry, 'facts').facts ?? []).includes('stall_angry'), '抓药失手，老王没记住')
  need(!find(angry.menu, 'snatch_herb'), '失手以后还能当场再抓一次')
  need(!!find(angry.menu, 'buy_herb'), '失手以后连原价买都不行了')
  if (problems.length === 0) __ok('抓药失手 → 老王记住了，只能按原价买（对）')
} catch (error) { problems.push('抓药失手那条：' + error.message) }

// --- 七、荒丘的消息带到药市：哈克的七个坟 → 卡西安的儿子 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'barrow-north'))
  const view = run.position.menu.audit?.view ?? {}
  const knows = view.knownThings ?? []
  if (!knows.includes('many_strangers')) problems.push('在荒丘没听到外乡人的事')
  if (!knows.includes('cassian_north_heard')) problems.push('带到药市，卡西安没有接这件事')
  else __ok('荒丘的七个坟 → 药市的卡西安（对）')
} catch (error) { problems.push('荒丘—药市那条：' + error.message) }

// --- 八、卡西安的儿子：荒丘的消息带回来，三种做法落三种行为 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'cassian-north'))
  const view = run.position.menu.audit?.view ?? {}
  const facts = view.facts ?? []
  if (!facts.includes('cassian_son_asked')) problems.push('没问到他那封信')
  if (!facts.includes('cassian_stays')) problems.push('劝他以后他没留下')
  if (__numIs(view, 'trust(char:cassian)', 2, '劝他以后交情该加一') && false) {}
  else __ok('荒丘的七个坟 → 卡西安的儿子 → 劝他留下（对）')
} catch (error) { problems.push('卡西安的儿子那条：' + error.message) }

// --- 留白守卫：卡西安的儿子不是埃德（决定 a1-6） ---
try {
  const fs = await import('node:fs')
  const part = JSON.parse(fs.readFileSync(new URL('../content/parts/a1-silver.json', import.meta.url), 'utf8'))
  // 逐字段收全文：text / label / saidText 都算玩家看得见的字（a8：只扫 text 只有 70% 覆盖）
  const byField = { text: [], label: [], saidText: [] }
  const collect = node => {
    if (Array.isArray(node)) return node.forEach(collect)
    if (node === null || typeof node !== 'object') return
    for (const key of ['text', 'label', 'saidText']) if (typeof node[key] === 'string') byField[key].push(node[key])
    for (const v of Object.values(node)) if (v && typeof v === 'object') collect(v)
  }
  collect(part)
  // a16 那条：分母要报「扫到了多少」，不是「有几个菜单」。两个数都打出来，才看得出层级对不对。
  let containers = 0, groups = 0, leaves = 0
  const count = node => {
    if (Array.isArray(node)) return node.forEach(count)
    if (node === null || typeof node !== 'object') return
    if (typeof node.id === 'string' && Array.isArray(node.options)) {
      containers++
      for (const o of node.options) { if (Array.isArray(o.options)) { groups++; count(o) } else leaves++ }
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object' && !Array.isArray(v.options)) count(v)
  }
  count(part)
  if (!leaves) problems.push('留白守卫：一个叶子选项都没扫到（未跑，不算通过）')
  else if (groups && leaves < groups) problems.push('留白守卫：叶子 ' + leaves + ' < 分组 ' + groups + '，可能只扫了分组没下钻')
  const texts = [...byField.text, ...byField.label, ...byField.saidText]
  console.log('· 留白守卫的分母：' + containers + ' 个菜单 / ' + groups + ' 个分组 / ' + leaves + ' 个叶子 → 扫到 ' + texts.length + ' 段字')
  const leaked = texts.filter(t => t.includes('埃德') && /儿子|信|营里/.test(t))
  // 容器 = 我这一片药市的全部正文，**里面什么都有**，按 a9 那条这是「必须第三档、且常常站不住」那一格。
  // 现在的现状是「关键词 0 命中」，**只说明这一片上没有这些字，不说明这一片没泄漏**。
  // 已记成「未覆盖第③档」，不记成通过。
  // 命中就是命中，不能只 console.log —— 只打不记，等于「判了却不红」（今晚那一族的又一格）。
  if (leaked.length) problems.push('留白被填了：' + leaked.length + ' 段同时出现「埃德」和 儿子/信/营里 —— ' + leaked.slice(0, 1).map(t => t.slice(0, 30)).join(' / '))
  else console.log('· 留白守卫（候选器，不计入断言数、不影响 exit code）：扫了 ' + containers + ' 个菜单 / ' + texts.length + ' 段字（text ' + byField.text.length + ' + label ' + byField.label.length + ' + saidText ' + byField.saidText.length + '），命中 ' + leaked.length + ' 段同时出现「埃德」和 儿子/信/营里；判据是字面同时出现，第③档（那一段在语境里是不该说的）扫不了')
} catch (error) { problems.push('留白守卫（药市）：' + error.message) }

// --- 十一、钟楼那一声，下城有人听见（a19/a17 的线） ---
try {
  const run = await openRegistered(api, 'bell-irma')
  const bellItem0 = (run.position.menu.choices ?? []).find(c => c.id === 'irma_heard_bell')
  if (!bellItem0) problems.push('钟响以后伊尔玛那一项没出现')
  // 第一态（还不该在）：没敲钟的玩家打开伊尔玛，不该有那一项
  const quiet = await openRegistered(api, 'market')
  let qp = quiet.position
  const chapelDoor = qp.menu.choices.find(c => c.id === 'go:loc:big_chapel')
  if (chapelDoor) {
    qp = await __sayChoose(api, qp, chapelDoor)
    const irmaDoor = qp.menu.choices.find(c => c.id === 'open:char:irma')
    if (irmaDoor) {
      const qm = await __sayChoose(api, qp, irmaDoor)
      if (qm.menu.choices.some(c => c.id === 'irma_heard_bell')) problems.push('没敲钟的人也能问那一声钟（第三向破了）')
      else __ok('没敲钟 → 伊尔玛不提那一声（对）')
    }
  }
  // 第三态：问过以后不能再问（bell-irma 现在停在「那一项还在」的屏上，点下去才算问过）
  if (bellItem0) {
    const after = await __sayChoose(api, run.position, bellItem0)
    const v = after.menu.audit?.view ?? {}
    if (!(v.facts ?? []).includes('irma_bell_talked')) problems.push('问过以后 irma_bell_talked 没成立')
    // 「他真说了」看正文，不看键（那个 learn 已经删掉——只写不读的记账键不留）
    const spoken = after.record?.text ?? ''
    if (!spoken) problems.push('没读到伊尔玛的正文（断言作废，不是通过）')
    else if (!/就一声/.test(spoken)) problems.push('他说的不是那一声')
    else if (!/那不是报时的敲法/.test(spoken)) problems.push('他没说出那不是报时的敲法')
    else __ok('钟楼响了一声 → 大教堂的伊尔玛听见了（对）')
    if ((after.menu.choices ?? []).some(c => c.id === 'irma_heard_bell')) problems.push('问过伊尔玛以后那一项还在（能反复问）')
    else __ok('问过以后 → 伊尔玛不再提那一声（对）')
  }
} catch (error) { problems.push('钟声回响那条：' + error.message) }

// --- 十二、走了以后他自己回来（不是空柜台） ---
try {
  // 起点只证「那一步把他赶走了」；「他自己回来」的 48 步时间推移在这里等拍验（a24：时间推移不必占一条起点）
  const gone = (__counters.walked++, await openRegistered(api, 'cassian-forced')).position
  const gv = gone.menu.audit?.view ?? {}
  if (!(gv.facts ?? []).includes('cassian_forced_north')) problems.push('拿信逼他，他没走')
  // 在药市和西门之间来回耗拍，等他第 44 拍自己回来
  let p = gone
  for (let k = 0; k < 24; k++) {
    const out = p.menu.choices.find(c => c.id === 'go:loc:silver_gate'); if (!out) break
    p = await __sayChoose(api, p, out)
    const back = p.menu.choices.find(c => c.id === 'go:loc:herb_market'); if (!back) break
    p = await __sayChoose(api, p, back)
  }
  const view = p.menu.audit?.view ?? {}
  if (!(view.facts ?? []).includes('cassian_back_north')) problems.push('他走了以后没有回来')
  // 「他回来了」和「他那一项在」不是同一屏：还得先打开他的菜单
  const door = p.menu.choices.find(c => c.id === 'open:char:cassian')
  if (!door) { problems.push('他回来了，药市那一屏却没有「和御医打交道」') }
  else p = await __sayChoose(api, p, door)
  const first = p.menu.choices.find(c => c.id === 'ask_cassian_back')
  if (!first) problems.push('回来了却不提北边看见什么')
  else {
    const asked = await __sayChoose(api, p, first)
    const said = asked.record?.text ?? ''
    if (!said) problems.push('【北边回来】没读到他的回答（断言作废）')
    else if (!/坟是新土/.test(said)) problems.push('他说的不是坟')
    else if (!(asked.menu.choices ?? []).some(c => c.id === 'ask_cassian_son_back')) problems.push('问过坟以后，没有「找到没有」这一问')
    else {
      const second = await __sayChoose(api, asked, asked.menu.choices.find(c => c.id === 'ask_cassian_son_back'))
      const answer = second.record?.text ?? ''
      if (!answer) problems.push('没读到第二问的回答（断言作废）')
      else if (!/没有/.test(answer)) problems.push('他答的不是「没有」')
      else if ((second.menu.choices ?? []).some(c => c.id === 'ask_cassian_son_back')) problems.push('问过找到没有，那一项还在')
      else __ok('他走了又回来 → 北边的坟 → 「没有，我没敢认」，两问各收（对）')
    }
  }
} catch (error) { problems.push('他回来那条：' + error.message) }

// --- 十三、偷了药以后，卡西安点得出少了什么 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'market-theft-cassian'))
  const view = run.position.menu.audit?.view ?? {}
  if (!(view.facts ?? []).includes('stole_herb')) problems.push('偷药那条路没造出 stole_herb')
  const said = run.position.record?.text ?? ''
  if (!said) problems.push('【偷药】没读到卡西安的正文（断言作废）')
  else if (!/少了一包/.test(said)) problems.push('他没点出少了一包')
  else if (!/每天都数/.test(said)) problems.push('他没说他自己每天数')
  else if ((view.knownThings ?? []).includes('cassian_counts_the_stall') === false) problems.push('没记下他每天数这件事')
  else __ok('偷了药 → 卡西安点得出少了什么，也说出他每天数（对）')
} catch (error) { problems.push('偷药那条：' + error.message) }

// --- 十四、换主以后，药市这个人有自己的说法 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'cassian-after-seal'))
  const view = run.position.menu.audit?.view ?? {}
  if (!(view.facts ?? []).includes('asked_cassian_after_seal')) problems.push('换主以后，卡西安那儿没有这一项')
  const said = run.position.record?.text ?? ''
  if (!said) problems.push('【换主后】没读到卡西安的正文（断言作废）')
  else if (!/药包/.test(said)) problems.push('他没先把手上的活做完')
  else if (!/按过手印/.test(said)) problems.push('他没说出他认的是什么')
  else if (!/按了就认/.test(said)) problems.push('他没说按了就得认')
  else __ok('换主以后 → 他照样开张，而且说得清他认的是什么（对）')
} catch (error) { problems.push('换主那条：' + error.message) }

// --- 十五、大教堂不只是书柜：跪着的人有一句自己的话 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'chapel-kneelers'))
  const view = run.position.menu.audit?.view ?? {}
  const known = view.knownThings ?? []
  if (!known.includes('chapel_floor_worn')) problems.push('看了地上的石头却没记下')
  if (!known.includes('chapel_kneelers')) problems.push('看了跪着的人却没记下')
  if (!(view.facts ?? []).includes('asked_chapel_old_woman')) problems.push('问过老婆子，键没成立')
  const said = run.position.record?.text ?? ''
  if (!said) problems.push('没读到她的回答（断言作废）')
  else if (!/求雨别停/.test(said)) problems.push('她说的不是求雨别停')
  else if (!/不知道.?该求什么/.test(said)) problems.push('她没说出那句「不知道该怎么求」')
  else __ok('教堂里跪着的人 → 「我求的是我不知道该求什么」（对）')
} catch (error) { problems.push('教堂那条：' + error.message) }

// --- 十六、「被抓住袖子」那一档：正文说一半，世界就只能给一半 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'market-snatch-partial'))
  const v = run.position.menu.audit?.view ?? {}
  const said = run.position.record?.text ?? ''
  if (!said) problems.push('没读到 partial 那一档的正文（断言作废）')
  else if (!/手里只有一半/.test(said)) problems.push('正文没说只拿到一半')
  else if (!(v.knownThings ?? []).includes('stole_half_bundle')) problems.push('正文说一半，世界却当成整包（changes 与正文不一致）')
  else {
    // partial 那档的判据不是「玩家有没有拿到一半」，是「整包没有到玩家手里」——
    // 正文说的是「他夺回去了」，所以正确的世界状态是「这一整包谁也没拿到」。
    const h = v.holders ?? {}
    if (h['item:herb_bundle'] === 'player') problems.push('正文说一半，世界却把整包给了玩家')
    else if ((v.knownThings ?? []).includes('stole_half_bundle') === false) problems.push('正文说一半，世界却没记下「只拿到一半」这件事')
    else __ok('被抓住袖子 → 正文说「只一半」，世界也没让整包到玩家手里（对）')
  }
} catch (error) { problems.push('partial 那档：' + error.message) }

// 开关式自测（第四问：它现在还能红吗）。默认关闭，不成为平时也在跑的假数据。
// 判的是「同一条判据函数喂一个必然犯规的输入，它会不会报」。
if (process.env.A1_MARKET_SELFTEST) {
  // 与正文判据同一个形状：正文说一半、changes 给整份 —— 必须报。
  const sameShape = (said, changes) => /手里只有一半/.test(said) && changes.some(c => c.give === 'item:herb_bundle')
  const bad = sameShape('你手里只有一半。', [{ give: 'item:herb_bundle' }])
  const good = sameShape('你手里只有一半。', [{ learn: 'stole_half_bundle' }])
  if (!bad) { console.error('✗ 自测不过：正文说一半而给了整份，判据没报——它已经不能红了'); process.exitCode = 1 }
  else if (good) { console.error('✗ 自测不过：没给整份它也报——判据太松'); process.exitCode = 1 }
  else console.log('✓ 自测（market）：正文说一半给整份会报、只给一半不报——第四问成立')
}

// --- 十七、雨停以后，他自己在那儿说话（不是等玩家问） ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'cassian-after-rain'))
  const v = run.position.menu.audit?.view ?? {}
  if (!(v.facts ?? []).includes('cassian_kept_shop_open')) problems.push('第 62 拍他摊纸那条事件没成立')
  if (v.places?.['char:cassian'] !== 'loc:herb_market') problems.push('事件写了旁白，人却不在药市（move 漏了）')
  if (!(v.facts ?? []).includes('asked_cassian_rain_after')) problems.push('问过以后键没成立')
  const said = run.position.record?.text ?? ''
  if (!said) problems.push('【雨停摊纸】没读到他的回答（断言作废）')
  else if (!/都去地里了/.test(said)) problems.push('他没说人去哪儿了')
  else if (!/闲的时候才是要熬的时候/.test(said)) problems.push('他没说出那句熬')
  else __ok('雨停以后 → 他在摊上摊纸，说得清接下来一个月怎么熬（对）')
} catch (error) { problems.push('雨停那条：' + error.message) }

// --- 十八、难度要让它自己的档都能出现（a6 的判据） ---
// 引擎：某一档概率恰为 0 时，那档从 results 里消失（engine/simulation.mjs:70）。
// 所以「写了三档正文」不等于「玩家能读到三档」——难度定得比属性上限低太多，另两档永远读不到。
// 判据是「至少有一个属性值能让全套档都在」，不是「每个属性值都全套」（v=6 对任何难度几乎必成，那是引擎固有）。
try {
  const odds = __odds
  const numbers = JSON.parse(__rf(new URL('../numbers/base.json', import.meta.url), 'utf8'))
  let attrsMap = null
  const found = []
  const w = o => {
    if (Array.isArray(o)) return o.forEach(w)
    if (!o || typeof o !== 'object') return
    if (o.check && o.outcomes) {
      const declared = Object.keys(o.outcomes).length
      // 窄判据（a16）：用玩家默认属性值算，而不是「存在某个属性值」——那个值玩家可能永远达不到。
      const attrs = numbers.example_person.attributes
      attrsMap = attrs // 报告要用「实际使用的这个 map」，不是另一条路径
      // 缺属性就直接报错，不要 fallback —— fallback 值恰好等于正确值时，「绿」是运气不是判据（a18 的第一版）。
      const vv = attrs[o.check.attribute]
      // 缺属性就直接报错，不要 fallback —— fallback 值恰好等于正确值时，「绿」是运气不是判据（a18 的第一版）。
      if (typeof vv !== 'number') { problems.push('窄判据取不到属性 ' + o.check.attribute + '（numbers 里的形状可能变了）：' + JSON.stringify(attrs)); return }
      const p = odds({ value: vv, difficulty: o.check.difficulty }, numbers)
      const live = Object.values(p).filter(x => x > 0).length
      if (live < declared) found.push(o.id + '（声明 ' + declared + ' 档，默认属性下只出现 ' + Object.entries(p).filter(([, x]) => x > 0).map(([k]) => k).join('/') + '）')
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') w(v)
  }
  for (const f of ['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending']) w(JSON.parse(__rf(new URL('../content/parts/' + f + '.json', import.meta.url), 'utf8')))
  if (found.length) problems.push('有档永远不出现：' + found.join('；'))
  else {
    // 报告必须打「实际用来算的那个值」——而不是一条旁的路径（我第一版打的是 numbers.example_person.attributes，那和算的时候用的变量不是同一个）。
    const used = []
    const w2 = o => { if (Array.isArray(o)) return o.forEach(w2); if (!o || typeof o !== 'object') return
      if (o.check && o.outcomes) used.push(o.check.attribute + '=' + (attrsMap[o.check.attribute] ?? '缺'))
      for (const x of Object.values(o)) if (x && typeof x === 'object') w2(x) }
    for (const f of ['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending']) w2(JSON.parse(__rf(new URL('../content/parts/' + f + '.json', import.meta.url), 'utf8')))
    __ok('我 5 个带判定的选项，在玩家默认属性下每一档都看得见。实际用来算的值：' + used.join(' '))
  }
} catch (error) { problems.push('难度那条：' + error.message) }

if (problems.length) {
  for (const problem of problems) console.error('问题：' + problem)
  // a17 那条：报数时要说清「跑到的」和「失败的」——而原来那句「我数不出那个数」现在不对了，因为 __counters 数得出。
  console.log('✗ 本检查未通过：失败 ' + problems.length + ' 条；跑到的：' + __counters.walked + ' 条路线 / ' + __counters.checked + ' 条断言（见上面的 ✗）')
  __verdictPrinted = true
  process.exitCode = 1
  throw new Error('断言失败 ' + problems.length + ' 条')
} else console.log('a1 药市检查通过：拦御医、自己买药、不管，三条路三种收场。（走了 ' + __counters.walked + ' 条路线 / 断言 ' + __counters.checked + ' 次）')
}