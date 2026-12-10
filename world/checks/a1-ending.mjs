/*
 * a1 的结局检查：还戒指不是终局，收场是玩家自己做的。
 * 1. 把戒指搁回平石 → ring_returned + rain_stopped，人还在湖边，还能走动。
 * 2. 雨停以后能走回银冠堡外庭，看见台阶上的草干了、兵在晒甲。
 * 3. 自愿收场那一项才写 ending: king_wakes。
 * 4. 押自己那条仍然当场终局：ending: undone。
 */
import { readFileSync } from 'node:fs'
import { openGame, openRegistered, choose } from './kit/index.mjs'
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

// choose 包一层：找不到选项时抛一个「说得清是哪一步」的错。
// 因为 find() 返回 undefined 再交给 choose，会抛 TypeError（Cannot read properties of undefined (reading 'id')），
// 而那句 TypeError 不告诉你「哪一步没找到」。兜底能说「抛了」，说不出「抛在哪」——a21：加上抛出位置才是现状。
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
    const m = st.match(new RegExp('a1-ending\\.mjs:(\\d+)'))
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
  const FLOOR = 490 // 承诺值；只在整节增删时改这一个数（取保守值：行数−最小节+2）
  if (rows.length < FLOOR) { const __gap = FLOOR - rows.length
  console.error('✗ 自锚①：本文件只剩 ' + rows.length + ' 行 / ' + bytes + ' 字节（下限 ' + FLOOR + ' 行，差 ' + __gap + ' 行）。' + (__gap <= 30 ? '差额很小 → 更像我把下限调高了/删过几行：把 FLOOR 调到 ' + rows.length + ' （= 现在的行数；条件是 < FLOOR，所以填现在的行数就够）' : '差额很大 → 更像文件被截断：先恢复，别动 FLOOR')); __anchorBroken = true; process.exitCode = 1 }
  const marks = []
  rows.forEach((line, i) => { if (line.startsWith('// --- ')) marks.push(i) })
  // a1 的第四种形态：0 或 1 个节头时，下面那条「最小节」判据会被静默跳过——
  // 而「没有这条判据」和「这条判据跑了但没发现问题」长得一模一样。所以先把这件事说出来。
  // a4 那条：自锚「余量 < 最小节」的灵敏度上限 = 余量本身，所以它抓不到「整节消失」。数节更直接。
  const __SECTION_FLOOR = 15 // 真实节头 15 个；少到这儿就要红（留一节余量给正常的合并）
  if (marks.length < __SECTION_FLOOR) { console.error('✗ 节数少了：只剩 ' + marks.length + ' 个节头（下限 ' + __SECTION_FLOOR + '，原 15 个）—— 像是有整整一节不见了'); __anchorBroken = true; process.exitCode = 1 }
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
// a1 这一处：这个计数器原来只加 __ok 那条路 —— 所以屏幕上的「断言 N 次」是偏小的。
const check = (ok, message) => { __counters.checked++; if (!ok) problems.push(message) }

try {
  const run = (__counters.walked++, await openRegistered(api, 'flat-return'))
  const view = run.position.menu.audit?.view ?? {}
  check((view.facts ?? []).includes('rain_stopped'), '还戒指以后没有 rain_stopped')
  check(!run.position.menu.position.ending, '还戒指以后直接终局了，玩家走不回去')
  check(view.holders?.['item:ring'] == null, '还戒指以后戒指还在手里')
  if (!problems.length) __ok('还戒指 → 雨停、戒指交出、人还能走（对）')
} catch (error) { problems.push('还戒指那条：' + error.message) }

// --- 三、雨停以后回外庭，看得见变化 ---
try {
  const __before = problems.length
  const run = (__counters.walked++, await openRegistered(api, 'flat-visit'))
  const view = run.position.menu.audit?.view ?? {}
  check((view.knownThings ?? []).includes('yard_after_rain'), '雨停以后回外庭没看到变化')
  check(view.places?.player === 'loc:castle_gate', '回访以后人不在外庭')
  check(!run.position.menu.position.ending, '回访时游戏已经结束了')
  if (problems.length === __before) __ok('雨停 → 走回银冠堡外庭，看得见变化（对）')
  else console.log('（本节有问题，这一条不打（对）：雨停 → 走回银冠堡外庭，看得见变化（对——见上面这一节的 ✗）')
} catch (error) { problems.push('回访那条：' + error.message) }

// --- 四、自愿收场：这件事收在这里 ---
try {
  const __before = problems.length
  const run = (__counters.walked++, await openRegistered(api, 'flat-end'))
  const ending = run.position.menu.position?.ending
  check(ending?.id === 'king_wakes', '自愿收场没有写 king_wakes，写的是 ' + JSON.stringify(ending?.id))
  check((run.position.menu.choices ?? []).length === 0, '收场以后还有选项')
  if (problems.length === __before) __ok('自己把这件事收在这里 → king_wakes（对）')
  else console.log('（本节有问题，这一条不打（对）：自己把这件事收在这里 → king_wa——见上面这一节的 ✗）')
} catch (error) { problems.push('收场那条：' + error.message) }

// --- 五、把自己押进去 → undone ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'flat-pay'))
  const ending = run.position.menu.position?.ending
  check(ending?.id === 'undone', '押自己那条没有写 undone')
  if (!problems.length) __ok('把自己押进去 → undone，当场终局（对）')
} catch (error) { problems.push('押自己那条：' + error.message) }

// --- 六、另外三个结局：各有各的动作和代价 ---
for (const [id, ending, extra] of [
  ['new-ruler', 'new_ruler', 'regent_sealed'],
  ['secret-sold', 'secret_kept', 'secret_sold'],
  ['walked-away', 'walked_away', 'walked_away_from_kingdom']
]) {
  try {
    const run = (__counters.walked++, await openRegistered(api, id))
    const view = run.position.menu.audit?.view ?? {}
    if (run.position.menu.position?.ending?.id !== ending) problems.push(id + ' 没有走到 ' + ending + '：' + JSON.stringify(run.position.menu.position?.ending?.id))
    else if (!(view.facts ?? []).includes(extra)) problems.push(id + ' 少了 ' + extra)
    else console.log(id + ' → ' + ending + '（对）')
  } catch (error) { problems.push(id + '：' + error.message) }
}

// --- 七、雨停以后：出城要说干路，总管不能再卖「国王还睡着」 ---
try {
  let p = ((__counters.walked++, await openRegistered(api, 'flat-visit'))).position
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'back'))
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'go:loc:silver_gate'))
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'open:loc:silver_gate'))
  const leave = p.menu.choices.find(c => c.id === 'leave_after_rain')
  if (!leave) problems.push('雨停以后西门没有出城那一项（或者还挂着「雨还在下」那一版）')
  else {
    p = await __sayChoose(api, p, leave)
    const gone = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'do_leave_after_rain'))
    const text = gone.record.text ?? ''
    check(gone.menu.position.ending?.id === 'king_wakes', '雨停以后出城没有落到 king_wakes')
    check(!text.includes('雨还在下'), '雨停以后出城的正文还说雨在下')
    check(text.includes('没有雨'), '雨停以后出城的正文没写出干路')
  }
} catch (error) { problems.push('雨停后出城：' + error.message) }

try {
  let p = ((__counters.walked++, await openRegistered(api, 'flat-informed'))).position
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'the_last_night'))
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'return_ring'))
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'do_return'))
  for (const id of ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp',
    'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:castle_gate', 'open:char:seville']) {
    p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === id))
  }
  const ids = p.menu.choices.map(c => c.id)
  check(!ids.includes('let_him_rule'), '雨停以后总管还肯接"王冠该有人戴了"')
  check(!ids.includes('sell_it'), '雨停以后还能把"国王还睡着"卖出去')
  if (!problems.length) __ok('雨停以后：出城说干路、总管不再卖那个秘密（对）')
} catch (error) { problems.push('雨停后回外庭：' + error.message) }

// --- 七、雨停以后官道上留下痕迹 ---
try {
  let p = ((__counters.walked++, await openRegistered(api, 'flat-informed'))).position
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'the_last_night'))
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'return_ring'))
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'do_return'))
  for (const id of ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'open:loc:road_north']) {
    p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === id))
  }
  const look = p.menu.choices.find(c => c.id === 'look_road_after_rain')
  check(!!look, '雨停以后官道上没有变化那一项')
  if (look) {
    const seen = await __sayChoose(api, p, look)
    check((__assertView(seen, 'knownThings').knownThings ?? []).includes('road_after_rain'), '看了雨停后的官道却没记下')
  }
  if (problems.length === 0) __ok('雨停以后，官道上多了一版描写（对）')
} catch (error) { problems.push('雨停后的官道：' + error.message) }

// --- 八、雨停以后涉水回柳渡，格里姆本人看得见 ---
try {
  let p = ((__counters.walked++, await openRegistered(api, 'flat-return'))).position
  for (const id of ['go:loc:lake_north', 'way_lake_west', 'open:loc:east_landing']) {
    p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === id))
  }
  const wade = p.menu.choices.find(c => c.id === 'wade_back')
  check(!!wade, '雨停以后东岸没有涉水回去的路')
  if (wade) {
    p = await __sayChoose(api, p, wade, wade.outcomes?.length ? 'success' : undefined)
    const grimm = p.menu.choices.find(c => c.id === 'open:char:grimm')
    check(!!grimm, '涉水回到柳渡以后找不到格里姆')
    if (grimm) {
      p = await __sayChoose(api, p, grimm)
      p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'talk'))
      const ask = p.menu.choices.find(c => c.id === 'ask_what_now')
      check(!!ask, '雨停以后格里姆没有一句关于往后的话：' + p.menu.choices.map(c => c.id).join(','))
      if (ask) {
        const said = await __sayChoose(api, p, ask)
        check((__assertView(said, 'knownThings').knownThings ?? []).includes('after_story'), '问了往后怎么样却没记下')
      }
    }
  }
  if (problems.length === 0) __ok('雨停 → 涉水回柳渡 → 格里姆说了往后会怎样（对）')
} catch (error) { problems.push('涉水回柳渡：' + error.message) }

// --- 九、答应过王后要回来的人，两条终局都要留下她等不到 ---
for (const [id, ending, fact] of [['promise-pay', 'undone', 'paid_her_waiting'], ['promise-leave', 'walked_away', 'left_her_waiting']]) {
  try {
    const run = (__counters.walked++, await openRegistered(api, id))
    const view = run.position.menu.audit?.view ?? {}
    if (run.position.menu.position?.ending?.id !== ending) problems.push(id + ' 没有走到 ' + ending)
    else if (!(view.facts ?? []).includes(fact)) problems.push(id + ' 没有记下 ' + fact)
    else console.log(id + ' → ' + ending + '，她等不到（对）')
  } catch (error) { problems.push(id + '：' + error.message) }
}

// --- 十、加价那一档：成交以后先能走，再由三只布袋的收场结束 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'secret-sold-high'))
  const view = run.position.menu.audit?.view ?? {}
  if (run.position.menu.position?.ending?.id !== 'secret_kept') problems.push('secret-sold-high 没有走到 secret_kept')
  else if (!(view.facts ?? []).includes('sold_dearly')) problems.push('secret-sold-high 没有 sold_dearly')
  else __ok('说破以后加价卖掉 → secret_kept（对）')
} catch (error) { problems.push('secret-sold-high：' + error.message) }

try {
  const run = (__counters.walked++, await openRegistered(api, 'regent-note'))
  const view = run.position.menu.audit?.view ?? {}
  if (run.position.menu.position?.ending?.id !== 'new_ruler') problems.push('regent-note 没有走到 new_ruler')
  else if (!(view.facts ?? []).includes('note_given_up')) problems.push('regent-note 没有 note_given_up')
  else __ok('交纸 → 盖印 → new_ruler（对）')
} catch (error) { problems.push('regent-note：' + error.message) }

// --- 十一、雨停以后药市也有话说 ---
try {
  let p = ((__counters.walked++, await openRegistered(api, 'flat-informed'))).position
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'the_last_night'))
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'return_ring'))
  p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === 'do_return'))
  for (const id of ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp',
    'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:herb_market', 'open:char:ni']) {
    p = await __sayChoose(api, p, p.menu.choices.find(c => c.id === id))
  }
  const ask = p.menu.choices.find(c => c.id === 'ask_ni_after_rain')
  check(!!ask, '雨停以后卖花的妮没有话说')
  if (ask) {
    const said = await __sayChoose(api, p, ask)
    check((__assertView(said, 'facts').facts ?? []).includes('asked_ni_after_rain'), '问了她雨停以后，没记下')
  }
  if (problems.length === 0) __ok('雨停 → 药市 → 妮说了花的事（对）')
} catch (error) { problems.push('雨停后的药市：' + error.message) }

// --- 十二、换主以后城门口多了一块板子 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'regent-gate'))
  const view = run.position.menu.audit?.view ?? {}
  if (!(view.knownThings ?? []).includes('gate_notice_after')) problems.push('换主以后城门口没有新条目')
  else __ok('换主 → 城门口按车收钱的新板子（对）')
} catch (error) { problems.push('regent-gate：' + error.message) }

// --- 十三、还回去的戒指不该还在小屋里 ---
try {
  let p = ((__counters.walked++, await openRegistered(api, 'flat-return'))).position
  for (const id of ['go:loc:lake_north', 'go:loc:lake_hut']) {
    const o = p.menu.choices.find(c => c.id === id)
    if (!o) break
    p = await __sayChoose(api, p, o)
  }
  const ring = p.menu.choices.find(c => c.id === 'go:item:ring')
  check(!ring, '还完戒指以后小屋里还能看见它')
  if (problems.length === 0) __ok('还完戒指 → 小屋里没有它了（对）')
} catch (error) { problems.push('戒指位置：' + error.message) }

// --- 空门守卫（a4 的写法）：组里有叶子全带条件时，组入口不能恒真 ---
try {
  const fs = await import('node:fs')
  const part = JSON.parse(fs.readFileSync(new URL('../content/parts/a1-ending.json', import.meta.url), 'utf8'))
  const groups = []
  const walk = node => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (node === null || typeof node !== 'object') return
    if (Array.isArray(node.options) && node.menu) groups.push(node)
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v)
  }
  walk(part)
  for (const group of groups) {
    const leaves = group.options
    if (leaves.some(x => !x.shown_when)) continue
    const text = JSON.stringify(group.shown_when ?? null)
    if (text === 'null') problems.push('空门：' + group.id + ' 的叶子全带条件，组入口却是裸的')
    // 恒真形状：or 里同时有 A 和 not A
    if (group.shown_when?.or?.length === 2) {
      const [a, b] = group.shown_when.or
      if (JSON.stringify(a) === JSON.stringify(b?.not ?? {}) || JSON.stringify(a?.not ?? {}) === JSON.stringify(b)) {
        problems.push('空门：' + group.id + ' 的组入口是恒真（A 或 not A）')
      }
    }
  }
  if (problems.length === 0) __ok('空门守卫：结局的组入口都带着真条件（对）')
} catch (error) { problems.push('空门守卫：' + error.message) }

// --- 发布工具本身要能跑（a8 那条：工具存在 ≠ 工具能用） ---
// 这条断言防的是「工具被人改坏」，不是「我写错」——
// 因为 publishJSON 自带无损往返校验（undefined/函数/非有限数会被拒），
// 所以坏数据在工具层就进不来，这条红只可能是「工具被换掉或退化」。
// 定位写在这里，免得下一个人以为它在防别的。
try {
  const { publishJSON } = await import('./kit/publish.mjs')
  const { copyFileSync, rmSync, readFileSync: rf, mkdtempSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  // 【改到系统临时目录，不在仓库根留东西】(a6 提的：『当时没有了』不等于『不会留下』)
  // 原来写 '../tmp-a1-publish-probe.json' —— 那是 repo 根。finally 里 rmSync 会删，
  // 而【进程被 process.exit 或 SIGKILL 打断时 finally 不执行】，于是它就会留在工作目录里，
  // 而下一个跑全量检查的人（或任何扫 tmp-* 的检查）会看到一个来历不明的文件。
  // 现在：mkdtempSync 在系统 temp 下建一个唯一目录，探针放里面，finally 删整个目录。
  // 即使删不掉，它也不在工作区里，不会污染任何人的 grep。
  const probeDir = mkdtempSync(join(tmpdir(), 'a1-probe-'))
  const probePath = join(probeDir, 'publish-probe.json')
  const probe = new URL('file://' + probePath.replace(/\\/g, '/'))
  try {
    copyFileSync(new URL('../content/parts/a1-ending.json', import.meta.url), probe)
    const before = JSON.parse(rf(probe, 'utf8'))
    const shape = o => ({ menus: (o.menus ?? []).length, events: (o.events ?? []).length, blocks: (o.blocks ?? []).length })
    const s1 = shape(before)
    // a18 那条：写之前再读一次，比「我读的时候」和「我要写的时候」——这才检测得到「读与写之间有人改过」。
    // 「写完再比」只能证明写得对不对，证不了有没有人插进来。
    const raw1 = rf(probe, 'utf8')
    const raw2 = rf(probe, 'utf8')
    if (raw1 !== raw2) problems.push('发布工具：读与写之间文件变了（副本被谁改了）——这次不算验过')
    publishJSON(probe.pathname.replace(/^\//, ''), before)
    const back = JSON.parse(rf(probe, 'utf8'))
    const s2 = shape(back)
    if (JSON.stringify(s1) !== JSON.stringify(s2)) problems.push('publishJSON 写出来结构变了：' + JSON.stringify(s1) + ' → ' + JSON.stringify(s2))
    else __ok('发布工具能用：写一份副本读回来结构不变（菜单 ' + s2.menus + ' / 事件 ' + s2.events + ' / 块 ' + s2.blocks + '）')
  } finally { rmSync(probeDir, { recursive: true, force: true }) }
} catch (error) { problems.push('发布工具那条：' + error.message) }

// --- 九、同一拍上不能有两条旁白 ---
// 我今天补旁白时撞出来的：15/18/21 拍各撞了一条（我只看了 sky_beat_* 那一族，没看 sky_dark_fall 那几族）。
// 引擎的 scheduled 是逐条判的，同一拍两条都会触发 —— 玩家会连着看到两句，而它们各自都对。
{
  const j = JSON.parse(readFileSync('content/parts/a1-ending.json', 'utf8'))
  const byAt = new Map()
  for (const e of (j.events ?? [])) { if (!byAt.has(e.at)) byAt.set(e.at, []); byAt.get(e.at).push(e) }
  // 判据收窄：同拍**同角色**才是冲突（「一个动作 + 他说的那句」是全球通用的正常形态，不该报）。
  const conflicts = []
  for (const [at, evs] of byAt) {
    for (let i = 0; i < evs.length; i++) for (let k = i + 1; k < evs.length; k++) {
      if (evs[i].character === evs[k].character) conflicts.push('第 ' + at + ' 拍：' + evs[i].id + ' + ' + evs[k].id)
    }
  }
  if (conflicts.length) { for (const c of conflicts) problems.push('同一拍同一角色有两条旁白（' + c + '）——玩家会连着看到两句') }
  else __ok('同一拍上没有同一角色的两条旁白（' + (j.events ?? []).length + ' 条分布在 ' + byAt.size + ' 个拍上；同拍不同角色是正常的「动作 + 一句话」形态，不报）')
}

if (problems.length) {
  for (const problem of problems) console.error('问题：' + problem)
  // a17 那条：报数时要说清「跑到的」和「失败的」——而原来那句「我数不出那个数」现在不对了，因为 __counters 数得出。
  console.log('✗ 本检查未通过：失败 ' + problems.length + ' 条；跑到的：' + __counters.walked + ' 条路线 / ' + __counters.checked + ' 条断言（见上面的 ✗）')
  __verdictPrinted = true
  process.exitCode = 1
  throw new Error('断言失败 ' + problems.length + ' 条')
} else console.log('a1 结局检查通过：雨停是事实，收场是人自己做的。（走了 ' + __counters.walked + ' 条路线 / 断言 ' + __counters.checked + ' 次）')
}