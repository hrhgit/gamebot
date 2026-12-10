/*
 * a1 的检查：掀船板这件事的两种结果，走到用得上的地方。
 * 1. 掀了船板的人，说话菜单里多出一项「问他船板底下那包钱」，问了才知道上游禁令。
 * 2. 没掀的人，菜单里没有这一项，也就问不出来。
 * 3. 夺桨这一项的三档判定各自落在不同的收场上：成功过河，失败留在岸上、渡口停摆。
 * 4. 箍桨这件事改变下一屏：箍上之前菜单里没有「过河」，箍上之后有，而且过河时听到上游禁令。
 * 5. 桨断了、船顺水走了以后，同一屏不能再有过河/箍桨/夺桨，也不能再翻船板。
 */
import { readFileSync } from 'node:fs'
import { openGame, openPosition, openRegistered, choose } from './kit/index.mjs'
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
const __numIs = (view, key, want, what) => {
  const m = view.numbers ?? {}
  if (!(key in m)) problems.push(what + '：根本没有这个键 ' + key + '（不是「值不对」，是「没记」）')
  else if (m[key] !== want) problems.push(what + '：' + key + ' 是 ' + m[key] + '，该是 ' + want)
  return true
}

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
    const m = st.match(new RegExp('a1-ferry\\.mjs:(\\d+)'))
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
  const FLOOR = 532 // 承诺值；只在整节增删时改这一个数
  if (rows.length < FLOOR) { const __gap = FLOOR - rows.length
  console.error('✗ 自锚①：本文件只剩 ' + rows.length + ' 行 / ' + bytes + ' 字节（下限 ' + FLOOR + ' 行，差 ' + __gap + ' 行）。' + (__gap <= 30 ? '差额很小 → 更像我把下限调高了/删过几行：把 FLOOR 调到 ' + rows.length + ' （= 现在的行数；条件是 < FLOOR，所以填现在的行数就够）' : '差额很大 → 更像文件被截断：先恢复，别动 FLOOR')); __anchorBroken = true; process.exitCode = 1 }
  const marks = []
  rows.forEach((line, i) => { if (line.startsWith('// --- ')) marks.push(i) })
  // a1 的第四种形态：0 或 1 个节头时，下面那条「最小节」判据会被静默跳过——
  // 而「没有这条判据」和「这条判据跑了但没发现问题」长得一模一样。所以先把这件事说出来。
  // a4 那条：自锚「余量 < 最小节」的灵敏度上限 = 余量本身，所以它抓不到「整节消失」。数节更直接。
  const __SECTION_FLOOR = 16 // 真实节头 16 个；少到这儿就要红（留一节余量给正常的合并）
  if (marks.length < __SECTION_FLOOR) { console.error('✗ 节数少了：只剩 ' + marks.length + ' 个节头（下限 ' + __SECTION_FLOOR + '，原 16 个）—— 像是有整整一节不见了'); __anchorBroken = true; process.exitCode = 1 }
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
const need = (condition, message) => { __counters.checked++; if (!condition) problems.push(message) }
const labels = menu => menu.choices.map(row => row.label + '（' + row.id + '）').join('、') || '无'

async function toGrimm(api) {
  let position = await openPosition(api, 1)
  for (const id of ['go:loc:liudu_ferry', 'open:char:grimm']) {
    const option = find(position.menu, id)
    need(option, '开局走不到 ' + id + '，当时选项：' + labels(position.menu))
    position = await __sayChoose(api, position, option)
  }
  return position
}

async function lift(api, position) {
  // 取消回走动，再掀船板
  position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  const boat = find(position.menu, 'open:item:boat')
  need(boat, '栈桥上打不开渡船，当时选项：' + labels(position.menu))
  position = await __sayChoose(api, position, boat)
  const lifter = find(position.menu, 'lift')
  need(lifter, '渡船菜单里没有掀船板，当时选项：' + labels(position.menu))
  return choose(api, position, lifter)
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

// --- 一、掀了船板 ---
{
  const at = await toGrimm(api)
  need(find(at.menu, 'talk'), '格里姆菜单里没有说话，当时选项：' + labels(at.menu))
  const walked = await lift(api, at)
  const knows = walked.menu.audit?.view?.knownThings ?? []
  if (!knows.includes('grimm_purse')) problems.push('掀船板以后没有知道 thing:grimm_purse')

  // 回到栈桥走动，再打开格里姆，进说话
  let position = walked
  if (position.menu.mode !== 'walk') position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  position = await __chooseOrFail(api, position, find(position.menu, 'open:char:grimm'), 'open:char:grimm')
  position = await __chooseOrFail(api, position, find(position.menu, 'talk'), 'talk')
  const askMoney = find(position.menu, 'ask_money')
  if (!askMoney) problems.push('掀了船板，说话菜单里还是没有「问他船板底下那包钱」，当时选项：' + labels(position.menu))
  else {
    const asked = await __sayChoose(api, position, askMoney)
    const replies = asked.record.replies
    const heard = Array.isArray(replies) ? replies.map(row => row.text ?? row.sentence) : []
    if (!Array.isArray(replies)) problems.push('没读到 replies 字段（断言作废，不是「他一言不发」）')
    else if (!heard.length) problems.push('问他那包钱，格里姆一句话都没说')
    const now = asked.menu.audit?.view?.knownThings ?? []
    if (!now.includes('upstream_order')) problems.push('问出钱的事以后没有知道 thing:upstream_order')
    console.log('掀船板 → 问出上游禁令：' + (heard.join(' / ') || '（无台词）'))
  }
}

// --- 二、没掀船板的人 ---
{
  const at = await toGrimm(api)
  const position = await __chooseOrFail(api, at, find(at.menu, 'talk'), 'talk')
  if (find(position.menu, 'ask_money')) problems.push('没掀船板也能问那包钱，前后的差别就没了')
  else __ok('没掀船板 → 说话菜单里没有那一项（对）')
}

// --- 三、夺桨的三档落在不同的收场上 ---
{
  const at = await toGrimm(api)
  const force = find(at.menu, 'force')
  need(force, '格里姆菜单里没有夺桨，当时选项：' + labels(at.menu))
  const ids = (force.outcomes ?? []).map(row => row.id)
  for (const id of ['success', 'partial', 'failure']) if (!ids.includes(id)) problems.push('夺桨没公布判定结果 ' + id)

  const won = await __sayChoose(api, at, force, 'success')
  const facts = won.menu.audit?.view?.facts ?? []
  if (!facts.includes('crossed_river')) problems.push('夺桨成功以后没有 crossed_river')
  if (won.menu.audit?.view?.places?.player !== 'loc:east_landing') problems.push('夺桨成功以后玩家没到对岸')

  const lost = await __sayChoose(api, at, force, 'failure')
  const after = lost.menu.audit?.view?.facts ?? []
  if (!after.includes('ferry_broken')) problems.push('夺桨失败以后没有 ferry_broken')
  if (after.includes('crossed_river')) problems.push('夺桨失败却也过了河')
  if (lost.menu.audit?.view?.places?.player !== 'loc:liudu_ferry') problems.push('夺桨失败以后玩家离开了栈桥')
  if (problems.length === 0) __ok('夺桨：成功到对岸、失败留在岸上，渡口停摆（对）')
}

// --- 四、箍桨的两种结果：下一屏能不能过河 ---
{
  const at = await toGrimm(api)
  if (find(at.menu, 'cross')) problems.push('桨还裂着，菜单里就有「让他撑你过河」，箍桨就没有意义了')
  else __ok('桨裂着 → 格里姆不肯划，菜单里没有「过河」（对）')

  let position = await __chooseOrFail(api, at, find(at.menu, 'back'), 'back')
  for (const id of ['go:loc:liudu_forge', 'open:char:alma']) position = await __sayChoose(api, position, find(position.menu, id))
  const bellows = find(position.menu, 'pull_bellows')
  need(bellows, '阿尔玛菜单里没有拉风箱，当时选项：' + labels(position.menu))
  position = await __sayChoose(api, position, bellows, bellows.outcomes?.length ? 'success' : undefined)
  position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  for (const id of ['go:loc:liudu_ferry', 'open:char:grimm']) position = await __sayChoose(api, position, find(position.menu, id))
  const hoop = find(position.menu, 'hoop')
  need(hoop, '拿到铁箍却没法箍桨，当时选项：' + labels(position.menu))
  position = await __sayChoose(api, position, hoop)
  const oarMenu = find(position.menu, 'open:item:oar')
  if (oarMenu) {
    const inner = await __sayChoose(api, position, oarMenu)
    need(!!find(inner.menu, 'look_mended_oar'), '接好的桨没有自己那一版')
    need(!find(inner.menu, 'crack'), '接好的桨还挂着「看裂口」')
    position = await __chooseOrFail(api, inner, find(inner.menu, 'back'), 'back')
  }
  const cross = find(position.menu, 'cross')
  if (!cross) problems.push('箍好桨，格里姆菜单里还是没有「让他撑你过河」')
  else {
    const crossed = await __sayChoose(api, position, cross)
    const view = crossed.menu.audit?.view ?? {}
    if (view.places?.player !== 'loc:east_landing') problems.push('过河以后玩家没到对岸')
    if (!(view.knownThings ?? []).includes('upstream_order')) problems.push('过河时没听见上游禁令')
    if (problems.length === 0) __ok('箍好桨 → 菜单里多出「让他撑你过河」，过河并听到禁令（对）')
  }
}

// --- 五、箍好桨以后再夺桨失手：桨断了，这一屏不能还能过河 ---
{
  let position = await toGrimm(api)
  position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  for (const id of ['go:loc:liudu_forge', 'open:char:alma']) position = await __sayChoose(api, position, find(position.menu, id))
  position = await __chooseOrFail(api, position, find(position.menu, 'pull_bellows'), 'pull_bellows')
  position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  for (const id of ['go:loc:liudu_ferry', 'open:char:grimm']) position = await __sayChoose(api, position, find(position.menu, id))
  position = await __chooseOrFail(api, position, find(position.menu, 'hoop'), 'hoop')
  if (!find(position.menu, 'cross')) problems.push('箍好桨却没有过河这一项')
  const broken = await __sayChoose(api, position, find(position.menu, 'force'), 'failure')
  const view = broken.menu.audit?.view ?? {}
  if (!(view.facts ?? []).includes('oar_lost')) problems.push('箍好桨以后夺桨失手，没有记下 oar_lost')
  if (view.places?.player !== 'loc:liudu_ferry') problems.push('桨断了人却离开了栈桥')
  const ids = broken.menu.choices.map(row => row.id)
  for (const id of ['cross', 'force', 'hoop']) if (ids.includes(id)) problems.push('桨断了、船走了，菜单里还留着 ' + id)
  // 桨没了以后，桨和船都不该还能打开
  if (ids.includes('open:item:oar')) problems.push('桨没了，栈桥上还能查看那支桨')
  if (ids.includes('open:item:boat')) problems.push('船顺水走了，栈桥上还能查看渡船')
  for (const id of ['open:item:oar', 'open:item:boat']) {
    const option = find(broken.menu, id)
    if (!option) continue
    const inner = await __sayChoose(api, broken, option)
    if (find(inner.menu, 'crack')) problems.push(id + ' 的菜单里还留着「裂缝」那一项')
    if (find(inner.menu, 'lift')) problems.push(id + ' 的菜单里还留着「掀船板」那一项')
  }
  if (problems.length === 0) __ok('箍桨后夺桨失手 → 桨断船走，过河那一项没了（对）')
}

// --- 六、那包钱：知道了以后他肯让你带走 ---
{
  let position = (__counters.walked++, await openRegistered(api, 'ferry'))
  position = await __chooseOrFail(api, position.position, find(position.position.menu, 'back'), 'back')
  position = await __chooseOrFail(api, position, find(position.menu, 'open:item:boat'), 'open:item:boat')
  position = await __chooseOrFail(api, position, find(position.menu, 'lift'), 'lift')
  position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  position = await __chooseOrFail(api, position, find(position.menu, 'open:char:grimm'), 'open:char:grimm')
  position = await __chooseOrFail(api, position, find(position.menu, 'talk'), 'talk')
  need(find(position.menu, 'ask_purse'), '掀过船板却问不了那包钱：' + labels(position.menu))
  position = await __chooseOrFail(api, position, find(position.menu, 'ask_purse'), 'ask_purse')
  const knows = position.menu.audit?.view?.knownThings ?? []
  if (!knows.includes('grimm_purse_reason')) problems.push('问他那包钱，他没说出为什么还不回去')
  const take = find(position.menu, 'take_purse')
  if (!take) problems.push('问过之后没有「替他把钱带走」这一项：' + labels(position.menu))
  else {
    const carried = await __sayChoose(api, position, take)
    const view = carried.menu.audit?.view ?? {}
    if (!(view.facts ?? []).includes('carrying_purse')) problems.push('把钱带走却没记 carrying_purse')
    if (view.holders?.['item:purse'] !== 'player') problems.push('钱没到玩家手上')
    if (problems.length === 0) __ok('掀船板 → 问他 → 替他把钱带走（对）')
  }
}

// --- 七、桨断了以后：拿阿尔玛的旧木头接回去，还能再渡一次 ---
{
  let position = (__counters.walked++, await openRegistered(api, 'ferry'))
  position = await __sayChoose(api, position.position, find(position.position.menu, 'force'), 'failure')
  position = await __chooseOrFail(api, position, find(position.menu, 'talk'), 'talk')
  position = await __chooseOrFail(api, position, find(position.menu, 'ask_after'), 'ask_after')
  const knows = position.menu.audit?.view?.knownThings ?? []
  need(knows.includes('grimm_needs_log'), '桨断了，格里姆没说去哪儿找木头')
  position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  position = await __chooseOrFail(api, position, find(position.menu, 'go:loc:liudu_forge'), 'go:loc:liudu_forge')
  position = await __chooseOrFail(api, position, find(position.menu, 'open:char:alma'), 'open:char:alma')
  const log = find(position.menu, 'old_log')
  need(!!log, '阿尔玛那儿没有旧木头那一项：' + labels(position.menu))
  position = await __sayChoose(api, position, log)
  position = await __chooseOrFail(api, position, find(position.menu, 'back'), 'back')
  position = await __chooseOrFail(api, position, find(position.menu, 'go:loc:liudu_ferry'), 'go:loc:liudu_ferry')
  position = await __chooseOrFail(api, position, find(position.menu, 'open:char:grimm'), 'open:char:grimm')
  const splice = find(position.menu, 'splice_oar')
  need(!!splice, '拿着旧木头回去，格里姆那儿没有接桨那一项：' + labels(position.menu))
  position = await __sayChoose(api, position, splice)
  const facts = position.menu.audit?.view?.facts ?? []
  need(facts.includes('oar_spliced'), '接过桨却没有 oar_spliced')
  need(!facts.includes('oar_lost'), '接过桨，断桨的状态还在')
  const cross = find(position.menu, 'cross')
  need(!!cross, '接过桨却还是过不了河：' + labels(position.menu))
  if (cross) {
    position = await __sayChoose(api, position, cross)
    need(position.menu.audit?.view?.places?.player === 'loc:east_landing', '接好桨过河没到对岸')
    if (problems.length === 0) __ok('断桨 → 问木头 → 取旧桨 → 接回去 → 再渡一次（对）')
  }
}

// --- 八、喝酒那段：过河、喊船回来，他才说出二十一点前那一夜 ---
{
  const __before = problems.length
  let position = (__counters.walked++, await openRegistered(api, 'grimm-drink'))
  const view = position.position.menu.audit?.view ?? {}
  const knows = view.knownThings ?? []
  need(knows.includes('grimm_night_boat'), '陪他喝了一口，却没听到那一夜的船')
  need(knows.includes('grimm_night_two'), '问了他那一夜还有谁，他没有说')
  if (problems.length === __before) __ok('陪他喝一口 → 二十一年前那一夜的船（对）')
  else console.log('（本节有问题，这一条不打（对）：陪他喝一口 → 二十一年前那一夜的船 —— 见上面这一节的 ✗）')
}

// --- 留白守卫（a9 的做法）：有意不回答的地方，别被人顺手补上 ---
try {
  const fs = await import('node:fs')
  const part = JSON.parse(fs.readFileSync(new URL('../content/parts/a1-ferryman.json', import.meta.url), 'utf8'))
  const texts = []
  const collect = node => {
    if (Array.isArray(node)) return node.forEach(collect)
    if (node === null || typeof node !== 'object') return
    if (typeof node.text === 'string') texts.push(node.text)
    for (const v of Object.values(node)) if (v && typeof v === 'object') collect(v)
  }
  collect(part)
  const text = texts.find(t => t.includes('二十一年前，大旱第三年')) ?? ''
  if (!text) problems.push('留白守卫：找不到那一夜的那段正文')
  // 二十一年前那一夜船上提灯的第三个人：他只写「没有上岸」，不许被点名
  for (const name of ['布兰', '塞维尔', '洛恩', '王后', '埃德']) {
    if (text.includes(name)) problems.push('留白被填了：提灯的那个人那儿出现了「' + name + '」')
  }
  if (/提灯的?(那个人)?(就)?是/.test(text)) problems.push('留白被填了：正文直接说出了提灯的人是谁')
  if (problems.length === 0) __ok('留白守卫：那一夜提灯的人仍然没有名字（对）')
} catch (error) { problems.push('留白守卫：' + error.message) }

// --- 跨线：铜舀子在渡口被认出来（a12 的物，我的地方） ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'bailer-grimm'))
  const view = run.position.menu.audit?.view ?? {}
  if (!(view.facts ?? []).includes('grimm_saw_bailer')) problems.push('铜舀子拿到渡口，格里姆没认')
  else __ok('沉船里的铜舀子 → 撑船的人认得（对）')
} catch (error) { problems.push('铜舀子那条：' + error.message) }

// --- 跨线：喂过渡口的狗以后，格里姆说一句 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'ferry-dog'))
  const view = run.position.menu.audit?.view ?? {}
  if (!(view.facts ?? []).includes('dog_fed')) problems.push('喂了狗却没记下 dog_fed')
  if (!(view.facts ?? []).includes('grimm_noticed_dog')) problems.push('喂了狗，格里姆没说那句「它挑人」')
  else __ok('喂过渡口的狗 → 格里姆说「它挑人」（对）')
} catch (error) { problems.push('狗那条：' + error.message) }

// --- 跨线（放回那一档）：舀子还给舱底以后，他还是会说一句 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'bailer-home'))
  const view = run.position.menu.audit?.view ?? {}
  if (!(view.facts ?? []).includes('grimm_saw_bailer_home')) problems.push('放回以后那一条接不上')
  else __ok('放回舱底 → 撑船的人还是那句「那就还是它的」（对）')
} catch (error) { problems.push('放回那条：' + error.message) }

// --- 七、掀过船板以后，格里姆自己提 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'grimm-looked'))
  const view = run.position.menu.audit?.view ?? {}
  if (!(view.facts ?? []).includes('grimm_saw_you_looked')) problems.push('掀过船板以后他没提')
  const said = run.position.record?.text ?? ''
  if (!said) problems.push('没读到他的正文（断言作废）')
  else if (!/掀过了/.test(said)) problems.push('他没说「掀过了」')
  else if (!/不会拦/.test(said)) problems.push('他没说他不拦')
  else __ok('掀过船板 → 他自己先提「掀过了」，而且说不会拦（对）')
} catch (error) { problems.push('掀船板后续那条：' + error.message) }

// --- 八、`say` 与 `changes` 同行时，changes 不能丢（这一处实测过一次） ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'ferry-says-changes'))
  const v = run.position.menu.audit?.view ?? {}
  if (!(v.knownThings ?? []).includes('oar_needs_hoop')) problems.push('问了桨的事，oar_needs_hoop 没学到（changes 被丢）')
  else {
    __numIs(v, 'trust(char:grimm)', 1, '问了桨的事（changes 被丢）')
    const reply = (run.position.record?.replies ?? [])[0]
    if (!reply) problems.push('他接了话却没有 replies（text 丢了）')
    else if (!/桨是我自己弄裂的/.test(reply.text ?? '')) problems.push('text 没进 replies（静默丢失）')
    else __ok('say 与 changes 同行 → 键都生效、text 落在他的回话里（对）')
  }
} catch (error) { problems.push('say+changes 那条：' + error.message) }

// --- 九、送她上去以后，他说得出他看见了什么 ---
try {
  const run = (__counters.walked++, await openRegistered(api, 'grimm-upstream-return'))
  const v = run.position.menu.audit?.view ?? {}
  if (!(v.facts ?? []).includes('grimm_came_back_alone')) problems.push('船回来了，但没人记下他一个人回来')
  if (!(v.facts ?? []).includes('asked_grimm_upstream')) problems.push('问了他上游那一趟，asked_grimm_upstream 没成立')
  const said = run.position.record?.text ?? ''
  if (!said) problems.push('【掀船板】没读到他的回答（断言作废）')
  else if (!/她男人不在/.test(said)) problems.push('他没说她男人不在')
  else if (!/衣裳是别人的/.test(said)) problems.push('他没给出那个他能看见的证据')
  else if (!/这话我没跟她说/.test(said)) problems.push('他没说他把这句咽了')
  else __ok('送她到上游 → 他看见了、而且把那句咽了（对）')
} catch (error) { problems.push('上游回响那条：' + error.message) }

// --- 九、雨停以后他还在撑船（结构判据，不靠走一趟） ---
// 为什么不用实走：从外庭到柳渡没有 5 跳内的直路，而我的起点都停在雨前。
// 走不到的地方就别写成「我验过了」——这条判的是声明对不对：它挂在格里姆身上、投在柳渡、条件绑雨停。
try {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a1-ferryman.json', import.meta.url), 'utf8'))
  const ev = (part.events ?? []).find(x => x.id === 'grimm_still_punts_after_rain')
  if (!ev) problems.push('雨停以后「他还在撑船」这条事件不存在')
  else if (ev.character !== 'char:grimm') problems.push('那条事件的 character 不是格里姆')
  else if (ev.text_at !== 'loc:liudu_ferry') problems.push('那条事件的 text_at 不在柳渡')
  else if (JSON.stringify(ev.if ?? null) !== JSON.stringify({ fact: 'rain_stopped' })) problems.push('那条事件的条件不是「雨停了」')
  else if (!/船放着会朽/.test(String(ev.text ?? ''))) problems.push('那条事件的正文里没有他那句理由')
  else if (!/河还在/.test(String(ev.text ?? ''))) problems.push('那条事件少了「雨不下了，河还在」')
  else __ok('雨停以后他在撑船 —— 挂着格里姆、投在柳渡、条件绑雨停，理由是他自己的（「船放着会朽」）（对）')
} catch (error) { problems.push('雨停撑船那条：' + error.message) }

if (problems.length) {
  for (const problem of problems) console.error('问题：' + problem)
  // a17 那条：报数时要说清「跑到的」和「失败的」——而原来那句「我数不出那个数」现在不对了，因为 __counters 数得出。
  console.log('✗ 本检查未通过：失败 ' + problems.length + ' 条；跑到的：' + __counters.walked + ' 条路线 / ' + __counters.checked + ' 条断言（见上面的 ✗）')
  __verdictPrinted = true
  process.exitCode = 1
  throw new Error('断言失败 ' + problems.length + ' 条')
} else {
  console.log('a1 渡口检查通过：掀船板这一处的两种结果都走到了用得上的地方。（走了 ' + __counters.walked + ' 条路线 / 断言 ' + __counters.checked + ' 次）')
}
}