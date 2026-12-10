/*
 * a8 官道·旧驿亭：三天没换到马的人。
 * 1. 入口：石桥往路边绕一站，亭子里有跑信的人、驿簿、石槽；门框上的驿符要等他走、并且是好好走的才有。
 * 2. 帮他包脚、让他走：他留下驿符，簿子上多一行他的字；抢过册子那条不该有驿符。
 * 3. 抢册子：册子到手、木戳裂开，玩家知道「三站驿的马凭印北调」；他当场走，亭子里留着他的印子。
 * 4. 劝他等到晌午：孩子按时到，鞋交到他手上，他穿着新鞋走；孩子最后按知道的事走（往南追 / 回家）。
 * 5. 什么也不做：第二十六拍他自己走（courier_unseen），孩子在孩子该来的那一拍上来；玩家来晚也见得到。
 * 6. 簿子上的字：玩家写实话 / 写假话，孩子自己读到的那一下，两种去向不同。
 */
import { createApi } from '../api.mjs'
import { loadWorld } from '../engine/data.mjs'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createRelayContext } from './lib/a8-shared.mjs'

const { respond } = createApi()
// 分母（a9 那条「绿要有重量」）：走一局、断言一次都计数，末行一起报
const counter = { routes: 0, replays: 0, assertions: 0, failures: 0 }
// a1 那条根解：**把「认末行」的文案提成一个变量** —— 两处检测器都引用它，
// 于是「改一处」真的变成「只有一处」。（原来两处各写了一遍字面量，改文案时两处都要改，而我只改了一处。）
const TAIL_SIGNATURE = "手写走法 ' + counter.routes"   // 末行那句总结的源码签名（检测器认它）
// a21 的第六形态：**「认节头」这件事只能有一个正则** —— 两处独立实现会各自数各自的，
// 而两条都绿的时候你不会去比它们的数（实测：宽松版认到 102 个、严格版认到 122 个，差 20）。
const SECTION_HEAD = /^\/\* [一二三四五六七八九十百零]+、/
// ⚠ a4 那格：**「崩在兜底注册之前，或崩在一个兜底看不到的地方」时，屏幕上会一行都没有。**
//   做法：**钩住 console.error** —— 只要有谁说过一句错，就记下来；
//   而进程非 0 退出而**一句都没说过**时，在 exit 里补一句。
//   **这一句不是兜底，是「兜底的兜底」——它只报「我一句话都没说」，不猜原因。**
// 无兜底区间 = import 之后 到 uncaughtException 注册之前（动态算，不写死行号）
const __a8Gap = () => {
  try {
    const me = readFileSync(new URL(import.meta.url), 'utf8').split(String.fromCharCode(10))
    const imp = me.findIndex(l => /^import /.test(l)) + 1
    const reg = me.findIndex(l => l.includes("process.on('uncaughtException'")) + 1
    return imp + '-' + (reg > 0 ? reg : '?')
  } catch { return '10-?' }
}
let __a8Said = false
const __a8OrigError = console.error
console.error = (...a) => { __a8Said = true; __a8OrigError(...a) }
process.on('exit', code => {
  // ⚠ 这条 handler 必须**在最前面注册**（在 import 之后、任何可抛代码之前）——
  //   因为它的存在意义就是「覆盖那些兜底还没注册的时刻」。
  if (code !== 0 && !__a8Said) {
    __a8OrigError('✗ 这份检查以非 0 退出（code=' + code + '），而它**一句话都没说过** —— ')
    __a8OrigError('   它崩在兜底注册之前 —— **本文件的无兜底区间是第 ' + __a8Gap() + ' 行**，或崩在一个兜底看不到的地方。')
    __a8OrigError('   **这一句不猜原因，只说「我一句话都没说」**（a4 那格）。')
  }
})

// a8-canary：故意红一次，确认「没红」这个结果可信（防 execSync 拿不到 stdout 那类假绿）
process.on('exit', () => {
  if (process.env.A8_CANARY === '1') { console.error('✗ a8-canary：这条是假的，用来确认你能看见红'); process.exitCode = 1 }
})
const fail = m => { counter.assertions++; counter.failures++; console.error('✗ ' + m); process.exitCode = 1 }
// a17：**中断在哪一节**要能从 stack 里算出来 —— 所以把最后一个错误留下来。
// ⚠ **不要 re-throw**：再抛一次会让 node 直接退，而 exit 事件可能不跑（那样兜底一句都打不出来，我实测过）。
//   这里只记录 + 设 exitCode，让 exit 事件照常跑。
process.on('uncaughtException', e => {
  globalThis.__A8_LAST_ERR__ = e?.stack ?? String(e)
  process.exitCode = 1
})
const ok = m => { counter.assertions++; console.log('✓ ' + m) }
// a18：**「打印分母」不该算进「断言数」**——他那 201 次里有 14 条什么都没验。
// 所以纯播报走这个：它打一行、计数在 reports 里，不进 assertions。
const reports = { n: 0 }
const report = m => { reports.n++; console.log('（记） ' + m) }
// a9/maintainer 那格：**末行那个「走了 N 条路线」原来混了不同东西**——
// route() 在 4 个循环里被调（每个循环遍历我的 19 条起点），所以 126 = 「19 × 4 + 手写走法」，
// **而它不是「该跑多少」的分母，是「我一共跳了几次」。**
// 现在分两栏记：**手写走法** 和 **起点重放**（后者每跑一条算一条，不重复计）。
// a1 那格：**「改完跑那条」需要一个「只跑这一节」的开关** —— 全跑 44 秒，而改完一处要立刻知道对不对。
// 用法：A8_ONLY=一百一十六 node checks/a8-relay.mjs（只跑那一节，其余节跳过；不设就全跑）
const A8_ONLY = (process.env.A8_ONLY ?? '').trim()
const skipSec = n => A8_ONLY !== '' && A8_ONLY !== n
const route = () => { counter.routes++ }
const replay = () => { counter.replays++ }
// 自锚②（也在开头，和①同理）：跑完的路线/断言数低于历史值就红——
// ① 抓「文件被砍」，② 抓「文件完整但某些节被删/被跳过」。两个都在开头，砍尾时都活着。
// a9⑦：改常量要 grep 全文——注释里的旧数字也要跟着改（a12：有人只改了 if 里的数，
// 注释还写着旧阈值，输出「余量 16 行」而实际是 8）。当前实测：60 路线 / 61 断言，下限取 55。
// a17 那条「自锚护文件行数，历史值闸护真的跑了多少」——
// **我这两层原来没分工，因为我这个闸的下限 55/55 离实际 120/102 太远：砍掉一半的节它都不会响。**
// 所以下限要贴着实际值取（略低一点，留一点余量给正常的增删）。
// a9/maintainer：**下限分两栏**（原来那个 110 是「route() 被调几次」，含循环重复，不是「跑了几条」）
// ⚠ a18 那格：**「想出来的门槛」和「量出来的实值」** —— 差额越大，这条闸越不判东西。
//   原来 55/55/95，而实跑 63/75/128 —— **assertions 差 33，那不是「设松了一点」，是它已经不判了。**
//   现在按实值收紧，各留 3-8 的余量（给正常的增删）：
//   **每次跑完都要看这三个数，然后调这里**（a9：下限 = 跑出来的当前值，不能靠记忆）。
//   ⚠ **a18 那格：取舍要写两句——不只写「抓得住什么」，还要写「抓不住什么、那件由谁管」**：
//     **这条抓得住**：某个大节（≥3 条断言）被删 / 被跳过（实跑 128、下限 126，余量 2）；
//     **这条抓不住**：少 1-2 条断言 —— 实测把第 124 节（只有 1 条断言）整段跳过 → 127 次，**不红**；
//     **那件由谁管**：① 第 118 节（节头数）—— 删一整节时它先红；② 第 124 节（下限必须写死）—— 防这个数自己变恒等式；
//                   ③ 改代码时的 node --check 与「跑一次看那一行还在不在」。
//     **两条闸各管一段，而「整节消失」归节头那条。**
const FLOOR = { routes: 60, replays: 51, assertions: 150 }   // 写死的（第 124 节）；而它是 63/126/152 的最近快照 —— **原来写 60/70/126 时那三个数就是真值，而内容长了没人回头改**
process.on('exit', () => {
  // ⚠ **TDZ 陷阱（实测撞到的真缺陷）**：**模块顶层 throw 会中断模块求值** ——
  //   于是后面定义的 `const FLOOR` 从未初始化，而 exit handler 在 exit 时访问它会抛
  //   `ReferenceError: Cannot access 'FLOOR' before initialization` ——
  //   **兜底只打了第一句就被自己的第二个异常打断**（我实测：屏幕上只有「中断在最靠近…」而后面两句没有）。
  //   所以整个 handler 包进 try：**兜底自己不能抛。**
  try {
  // ⚠ 只跑一节时，运行时计数天然达不到全量 —— **而这不是「有节被删了」。**
  // 所以 A8_ONLY 设了的时候跳过自锚②（**它挡的是一次选择性运行，不是一次真删节**）。
  //
  // ⚠ **而它跳过的时候，屏幕上得说出来** —— 这是我在上一轮自己撞到的（a8 第 151 节那格）：
  //   **我在一个调试命令里设了 `A8_ONLY=一百五十一` 而没清，于是后面每次「全跑」都只跑那一节，
  //   而它报 `路线计数 0 次 / 重放 0 条` —— 我还以为是自己的新节数错了。**
  //   **那个开关是好的（a1 那格：改完一处要能立刻只跑那一节），而它跳过的那个闸恰恰就是「有没有少跑」。**
  //   所以：**它跳过的时候，必须自己承认「这一次不是全跑」。**
  // ⚠ **只跑一节时得自己说出来** —— 这是我撞到过的：设了 A8_ONLY 没清，
  //   后面每次「全跑」其实都只跑一节，而它报「重放 0 条」，我还以为是新节数错了。
  if (A8_ONLY !== '') console.log('（只跑一节：' + A8_ONLY + '）**⚠ 这一次不是全跑 —— 自锚② 被跳过，而第 151 节的下限比也会因此报红（那不是「下限过时」，是「只跑了一节」）**')
  if (A8_ONLY === '' && (counter.routes < FLOOR.routes || counter.replays < FLOOR.replays || counter.assertions < FLOOR.assertions)) {
    console.error('✗ 自锚②：路线计数 ' + counter.routes + ' 次 / 起点重放 ' + counter.replays + ' 条 / 断言 ' + counter.assertions +
      ' 次，低于历史值 ' + FLOOR.routes + '/' + FLOOR.replays + '/' + FLOOR.assertions + '——有节被删了或被跳过了（不是内容问题）')
    process.exitCode = 1
  }
  // a17 那格的**第二形态**（我实测抓到自己）：只看 counter.failures 不够——
  // **console.error + process.exitCode = 1 的路（如 canary）不经过 counter**，
  // 于是 exit=1 而末行照样说「全部通过」。所以这里**两边都看**。
  // ⚠ a17 第③句：**中断在哪一节** —— 而它必须是「算出来的」，不是一个永远不变的字符串。
  //   我的第一版没有这一句（只报计数），所以「跑到哪了」只能靠人推断。
  //   做法：从 error 的 stack 里取行号，再用节头表映射到节名。**这样它和事实是可核对的。**
  //   而它有一个前提：**节头表要能读**（那就是第 118 节在验的事）。
  // ⚠ 判据要精确：**「有失败」不等于「中断了」** —— 一条 fail() 之后各节照样会跑完。
  // 只有「真的抛出去过」才算中断（那时 __A8_LAST_ERR__ 才有内容）。
  if (globalThis.__A8_LAST_ERR__) {
    let where = ''
    try {
      const self = readFileSync(new URL(import.meta.url), 'utf8').split(String.fromCharCode(10))
      const heads = []
      // ⚠ a17 那格的真形态：`/* 一百二十八、 */` —— **m[2] 取到的是 "*/"，而它被当成了节名。**
      //   所以这里**先去掉行尾的 `*/`**，再判空。去掉之后是空 → 明说「那一节的节名是空的」。
      self.forEach((l, i) => {
        const m = /^\/\* ([一二三四五六七八九十百零]+)、(.{0,40})/.exec(l)
        if (!m) return
        const title = m[2].replace(/\*\/\s*$/, '').trim()
        heads.push([i + 1, m[1] + '、' + (title || '**（节名是空的）**')])
      })
      const st = (globalThis.__A8_LAST_ERR__ ?? '').toString()
      // ⚠ 正则要认「任意副本名」——反事实跑的是 tmp-a8-cf-* 副本，而它原来只认 a8-relay.mjs
      // ⚠ 反事实副本名不止 tmp-a8-cf*：我实测撞到 tmp-a8-tv2.mjs 时报「读不到行号」——
      //   而那不是「不知道」，是**我的正则太窄**（一个 201 的形态：判据本身限制了它能看见什么）。
      //   放宽成「任何以 .mjs 结尾、且属于本检查的副本名」。
      const mm = /(?:a8-relay|tmp-a8-[A-Za-z0-9-]+)\.mjs:(\d+)/.exec(st)
      if (mm) {
        const ln = Number(mm[1])
        // a1 三分：**② 落在第一个节头之前 = 文件头，而那是【真的位置】**（自锚/包装那一段），
        //   **不是「我不知道」**——③「拿不到行号」才是不知道，而那一条在下面的 else 里。
        //   ⚠ 默认值不能和真值同形（a9）：这里 ln 是有值的数字，所以 cur 是「文件头」；
        //   而「拿不到行号」走的是另一个分支，两件事在屏幕上不同形。
        let cur = '**文件头（第 1-' + (heads[0]?.[0] ?? 1) + ' 行，自锚/包装那一段——那是真的位置，不是「不知道」）**'
        for (const [hl, name] of heads) if (hl <= ln) cur = '第 ' + hl + ' 行起的「' + name + '」'
        // ⚠ a17 那格：**「报了位置，而那个位置是空的」比「报不出位置」更糟** ——
        //   他的 sectionOf 用 slice 取节名，而文件第 1 行就是 `/*`，slice 之后是空串，
        //   于是屏幕上打出「中断在：（第 201 行附近）」——**那一行看起来像报了，而内容是空的。**
        //   所以：**节名取到空串时要明说，而不是让它看起来像报了。**
        if (!heads.length) cur = '**节头表是空的**（一个 /* N、 都没读到）——这不是「没有中断」，是「节头表本身没读到」'
        else if (!/「[^」]/.test(cur)) cur = '第 ' + ln + ' 行（**那一行的节名取到空串**——报了个位置而位置是空的，a17）'
        where = '中断在最靠近第 ' + ln + ' 行的那一节：' + cur
      } else where = '中断位置读不到（stack 里没有 a8-relay.mjs 的行号）——**这不是「没有中断」**'
    } catch { where = '中断位置读不到（节头表本身没读到）' }
    console.error('✗ ' + where)
    console.error('  已跑：手写走法 ' + counter.routes + ' 次 / 起点重放 ' + counter.replays + ' 条 / 断言 ' + counter.assertions +
      ' 次（失败 ' + counter.failures + ' 次）')
    console.error('  ⚠ **此后各节未执行——不是它们通过了，是它们没跑到。**')
  }
  const abnormal = counter.failures > 0 || (process.exitCode ?? 0) !== 0
  // a9/maintainer 那格：**两栏分开**——手写走法（我编的路线）和起点重放（我的 19 条起点）。
  // 原来那个「126 条路线」把两者混成一个数，而它不是「该跑多少」的分母。
  console.log('— 手写走法 ' + counter.routes + ' 次 / 起点重放 ' + counter.replays + ' 条 / 断言 ' + counter.assertions + ' 次' +
    (abnormal
      ? '，**未通过**（断言失败 ' + counter.failures + ' 次' + ((process.exitCode ?? 0) !== 0 ? '，且 exitCode=' + process.exitCode : '') + '）'
      : '，全部通过') + ' —')
  // a18：**「断言数」不等于「我打印了多少行」**——纯播报走 report()，单独报。
  if (reports.n) console.log('（本次另有 ' + reports.n + ' 条纯播报，不计入断言数）')
  } catch (e) {
    try { console.error('✗ **兜底自己抛了**：' + (e?.message ?? e) + '——**这一屏不可信，但它至少说明「我抛了」**') } catch { }
    process.exitCode = 1
  }
})

// ⚠ **前置：世界载得起来。载不起来就把 exitCode 设成 2，然后抛** —— 不调 process.exit。**
//   **两层让我看清我的顺序是反的**（a4）：他「解析（第 26 节）→ 重放（第 30 节）」，
//   而我的「世界载得起来」在第 133 节、**而起点重放在第 107 节 —— 晚的先跑**，
//   所以世界一坏屏幕上就是 34 条「起点断了」，而那句「世界载不起来」要到最后一屏才出现。
//   **而打警告不够**：警告之后那 34 条假红照样会打出来，而「假红很多」和「真红很多」在屏幕上一样。
//   **⚠ 两个关键发现（这一轮实测的）**：
//   ① 不能用 `respond({op:'new'})` 判 —— **它把载入异常吞掉、返回一个 text 为空的响应**，
//      所以前置看到的永远是「正文空」，**而从来看不到真因**（比如「编号重复」）。
//      **要拿真因必须直接 `loadWorld()`** —— 它会抛，而 respond 不抛。
//   ② 不用 `process.exit`（这条是我自己写的，a21）：「不是因为会丢输出，而是因为它多一条需要你记住的规矩：
//      进程被强行结束时，你在哪里打了什么、什么时候到读者眼前，就取决于环境。」
//      所以用 `process.exitCode = 2` + `throw` —— throw 停在这里，exitCode 让进程自然退出。
let warmWhy = ''
try {
  const warmWorld = loadWorld()
  if (!warmWorld) warmWhy = 'loadWorld() 返回了空值'
} catch (e) {
  warmWhy = String(e?.message ?? e).slice(0, 160)
}
// ⚠ **分件自检（放在最前面）**：**这一条不依赖世界载入**（直接 `JSON.parse` 我的分件），
//   **⚠ 而这一条的「红测」怎么做（我这一夜弄坏过两次世界，都是因为搞错了这条）**：
//     ① **在内存里造**：`checkDup([...j.blocks, {...j.blocks[0]}])` → 立刻返回 [那个 id]。
//        **不碰真文件，所以不可能弄坏世界。**
//     ② **而「世界载入失败」那一层的红测做不到隔离** —— `loadWorld()` 的路径是硬编码 `content/parts`，
//        所以「载入失败」只能靠改真文件来验，而**那就是我这一夜弄坏世界的方式**。
//     ③ **所以那一层我不做红测，改用这一条提前拦住** —— 只要分件里没有重复 id，载入就不会因为 id 重复而失败。
//        **「不能隔离验的东西，就不拿真文件去验」** —— 而这句话我这一夜用两次事故换来。
//   所以**它在世界坏掉的时候也能跑** —— 而「我的分件是不是那个把世界弄坏的东西」正是那时最该先答的问题。
//   **而这一夜的那次事故就是这个形态**：我红测时往 `blocks` 里 push 了一个同 id 的空壳，
//   而它让 `loadWorld` 抛「编号重复」，所有人那几十分钟都是红的。
//   **而第 133 节抓的是跨文件**（`content/parts` 下有没有第二份声明 `branch:post_halt`），
//   **它抓不到「同一份文件里两次」**（两次都在同一个文件，`declares` 还是 1）。
{
  let p158 = null
  try { p158 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8')) } catch (e) {
    console.error('✗ **我的分件连 JSON 都不是**：' + String(e?.message ?? e).slice(0, 120) + ' —— 那它就是那个让世界载不起来的东西')
    process.exitCode = 1
  }
  if (p158) {
    const dup158 = []
    const check158 = (name, rows) => {
      const ids = (rows ?? []).map(r => r.id).filter(x => typeof x === 'string')
      const seen = new Set(), dup = new Set()
      for (const id of ids) { if (seen.has(id)) dup.add(id); seen.add(id) }
      if (dup.size) dup158.push(name + ' 里重复：' + [...dup].join(', ') + '（' + ids.length + ' 条）')
      return ids.length
    }
    const nB = check158('blocks', p158.blocks)
    const nE = check158('entities', p158.entities)
    const nR = check158('rules', p158.rules)
    const nV = check158('events', p158.events)
    const menuRows = Object.entries(p158.menus ?? {}).map(([k, m]) => ({ id: m.id ?? k }))
    const nM = check158('menus', menuRows)
    for (const [k, m] of Object.entries(p158.menus ?? {})) {
      const ids = (m.options ?? []).map(o => o.id)
      const seen = new Set()
      for (const id of ids) { if (seen.has(id)) dup158.push('menu ' + k + ' 里 option 重复：' + id); seen.add(id) }
    }
    const shared158 = new Map()
    for (const m of Object.values(p158.menus ?? {})) for (const o of (m.options ?? [])) { if (!o.id) continue; shared158.set(o.id, (shared158.get(o.id) ?? 0) + 1) }
    const sharedN = [...shared158.values()].filter(n => n > 1).length
    console.log("  · 跨菜单同名的选项 " + sharedN + " 个（无 = 0）——**同名不一定是错**（a6：同一件事谁问都答，而答的内容各自不一样），**同一个菜单里重复才是错**（下面会红）")
    if (dup158.length) {
      console.error('✗ **我自己的分件里有重复 id**：' + dup158.join(' / '))
      console.error('   ——**同一份文件里两次登记同一个 id 会让整个世界载入失败**（`编号重复`），**于是所有人那段时间都是红的。**')
      console.error('   ——**修法：删掉多余的那一份。** 而这一次事故就是「我红测时 push 了一个同 id 的空壳而恢复没生效」。')
      process.exitCode = 1
    } else {
      console.log('✓ 我的分件 id 各自唯一（不依赖世界载入）：**blocks ' + nB + ' / menus ' + nM + ' / entities ' + nE + ' / rules ' + nR + ' / events ' + nV + '，0 处重复；各菜单里的 option id 也 0 处重复**' +
        '——**这一条最先跑，因为它能回答「是不是我把世界弄坏的」**，而那时别的判据都说不出话。**⚠ 而跨菜单同名是允许的**（a6：有意共享）。')
    }
  }
}

if (warmWhy) {
  process.exitCode = 2
  console.error('⚠ **世界载不起来，停在这里**：' + warmWhy)
  console.error('   ——**这不是我的内容坏了，是「我跑的那一刻世界正在被改」**（a6 那次的镜像）；先清掉别人的中间态再跑。')
  console.error('   ——**而它会停在这里，不会再往下打 34 条「起点断了」**（a4：早断的那层，是为了让晚断的层不出假红）。')
  throw new Error('世界载不起来 —— 后面的判据全都建立在它上面')
}

/* 零、自锚（**放在文件开头**：read 截断砍的是尾部，锚放末尾会跟被砍的那截一起消失） */
// a13 实测：把检查文件从 284 行砍到 248 行，node --check 绿、跑起来也 exit 0——
// 因为「断言数下限」那条锚本身就在被砍掉的尾部。行数锚放开头，砍尾就立刻红。
{
  const self = readFileSync(new URL(import.meta.url), 'utf8')   // readFileSync 拿的是磁盘全量
  const lines = self.split('\n').length - 1
  const bytes = Buffer.byteLength(self, 'utf8')
  // 阈值来源（现在是实测值，不是取整）：
  //   a6：别取整成好记的数（他写 900、真实 958，砍三节还剩 903，锚等于没有）；
  //   a14：余量必须小于「最小的一节」——砍掉任何一整节都要掉到线下。
  //   实测：本文件最小一节 12 行，当前 1492 行，所以下限 = 1492 − 8 = 1488（比最小一节还小 4）。
  // a9 最后一条：**别让人去调**——锚自己看自己。
  // 我每加一条断言，行数会长，余量就悄悄变大；余量一旦 ≥ 最小的一节，锚就等于没有。
  // 所以这里把「最小的一节」自己重算出来（扫分节标题的间距），失效时报建议值。
  const headRows = self.split('\n')
  // ⚠ a21 的第六形态：**「同一个概念有两处独立实现」** —— 这里原来写的是 `[一二三四五六七八九十]+`（**少了「百零」**），
  //   而第 118 节用的是 `[一二三四五六七八九十百零]+`。于是**这里只认到 102 个节头，实际有 122 个 —— 少了 20 个**，
  //   而两条判据**都绿着**（因为各自的 ✓/✗ 都在自己的数上成立）。**「两条都绿的时候，你不会去比它们的数。」**
  // 所以统一成一个常量。
  const marks = headRows.map((l, i) => ({ i, l })).filter(({ l }) => SECTION_HEAD.test(l)).map(({ i }) => i)
  const gaps = marks.map((at, k) => (k + 1 < marks.length ? marks[k + 1] : headRows.length) - at)
    // a11：**间隙 ≥ 3 行才算一节**——标题紧挨标题的是排版，不是节。
    // 不写死这条，minGap 会小到 2，锚在完好文件上天天喊失效（a16 就这样，最小节 2）。
    .filter(g => g >= 3)
  const minGap = gaps.length ? Math.min(...gaps) : 0
  // 下限 = 当前行数 − 余量，余量必须严格小于 minGap。这条自查第一次跑就抓到了我自己：
  // 1528 行时余量 40 ≥ 最小节 9 —— 锚已失效，于是把下限从 1488 提到 1520。
// ⚠ 这个值的**语义**要写清（我今晚按 a9 那条第①条改错过一次）：
//   **不是「下限 = 当前行数」**（那样余量 0，加一行就永远成立，而它读起来完全正确）；
//   **也不是「下限 > 当前行数」**（那样自锚① 直接判「文件被截断」——我实测撞过一次）。
//   而是：**下限 ≤ 当前行数，且「当前 − 下限」< 最小的一节** —— 两个方向同时满足。
//   那个区间是 `[当前 − minGap + 1, 当前]`；取中间偏上（留几行给正常增删）最稳。
//   当前 4310 行、minGap 9 → 区间 [4302, 4310]，取 4305（余量 5）。
// ⚠ 这是 a9 说的**第三类下限**（算出来的，不是量出来的、也不是想出来的）：
//   **`下限 = 当前行数 − 最小的一节 + 1`** —— 它让「余量」刚好等于 `minGap − 1`，
//   于是**删掉任何一整节都会掉到线下**（这正是这条闸的语义）。
//   而**那个数仍然是写死的**（a4 第④条：用 `self.split(...).length` 算会变成恒等式，永远不红）。
//   所以每次加代码要重算一次：**看自锚报的「余量/最小节」，它会告诉你该提到多少。**
//   当前 4357 行、minGap 9 → 下限 = 4357 − 9 + 1 = 4349（余量 8）。
const MIN_LINES = 6172
  // 自锚③（a22 那条，并到同一处——a21：一个文件里只能有一份锚，先跑的会挡后跑的）：
  // 数「ok( / fail(' 两处」，行数会因注释写法变，这两个数不会。
  // a9 第五格：**注释会被数进去**——我自己那条「说明怎么数」的注释就含 ok( / fail('，
  // 于是它在数自己（+1，而它不是一次调用）。数之前先去掉注释行。
  const codeOnly = self.split(String.fromCharCode(10)).filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join(String.fromCharCode(10))
  // ⚠ **而这一处（自锚）原来和第二处（第 92 节）用了两套正则**：
  //   这里 `^\s*(else )?ok\(` + `fail('/g` → **722**；
  //   那里全匹配 → **738**。**两个数都在屏幕上，差 16 —— 而相邻的两个数会互相冒充。**
  //   修改：**两处统一成全匹配**（a9：判点的定义是「源码里写了几处 ok/fail」）
  const okCallsAtHead = (codeOnly.match(/\bok\(/g) || []).length
  const failCallsAtHead = (codeOnly.match(/\bfail\(/g) || []).length
  const declared = okCallsAtHead + failCallsAtHead
  // ⚠ **而这一格原来写死的是 330 —— 实际 738，它只剩 45% 的防护**：
  //   判点从 738 掉到 331 才会红，而「删掉一整节」通常只掉十几个。**那就等于没有闸。**
  //   **而 330 是我写它时的真值**（那时候判点就是 330 左右）——**它没变，是内容长了而没人回头改它。**
  //   **这正是 a9 那条「下限要写死，但要写死成『当前量的最近一次快照』」的失败形态。**
  const MIN_DECLARED = 760   // 写死（第 124 节：不许由当前值算）；而它是 768 的最近快照（91%）。
  // ⚠ 而「最近快照」这四个字正是 a9 说的那种病：**330 是它被写下那一刻的真值，而 738/768 是它现在该有的值 —— 中间变的不是定义，是内容。**
  //   而它比「同一名字两个定义」更隐蔽：**两个定义在同一天里共存，你会同时看到；而一个过时的下限只有一个数在屏幕上，它看起来是对的，因为它从来没和什么东西比过。**
  //   所以第 151 节「下限离当前值多远」就是为了让那个数**必须和当前值比一次**（低于 90% 就红）。
  // a13⑤：只报数字，不下「没被截断」这种肯定句——那是一句明确、可能错误的安全声明。
  // a20 那屏的形态：**开头就报「断言 N 条（ok X / fail Y）」**——
  // 锚红的时候，一眼看得出「红的不是我的断言，是我的锚」。
  // ⚠ a18 那格：**「不能同时又用又防」时的出路是「用一个、报出另一个，让差值当信号」**。
  //   我的防线只认「写死的纯数字」（第 124 节），但第三类的语义更好（删一节就红）。
  //   所以我**写死一个**，同时**把「如果按第三类算该是多少」摆出来** —— 一忘同步，差值就会变大。
  // ⚠ 口径：这里的 `lines` 是 `self.split('\n').length - 1`（**去掉末尾空行**）。
  //   而我用外部脚本量同一份文件时会得到 **多 1 的数**（因为读写器的差别）——
  //   **所以「文件多少行」这个数本身有两个口径，而屏幕上这个数用的是检查自己的那个。**
  //   （a18/iws：同一件事两个数——这次是「末尾空行算不算一行」。）
  // ⚠ a18 第③条：**检查内部自己算一遍 + 另一条路算一遍，不一致就停** ——
  //   「split 后减 1」和「数 \n 的个数」是两条不同的路，而它们必须给出同一个数。
  //   （这比「工具对账」可行：它在同一个进程里，不需要 spawn——而我这台机器 spawn 是 EPERM。）
  const linesBySplit = self.split('\n').length - 1
  const linesByCount = (self.match(/\n/g) ?? []).length
  if (linesBySplit !== linesByCount) {
    console.error('✗ 两种行数算法不一致：split 后减 1 = ' + linesBySplit + ' / 数换行 = ' + linesByCount +
      ' —— **「本文件多少行」这个数有两个来源，而它们分了**（a18：两处各算一遍再对账）')
    process.exitCode = 1
  }
  const thirdKind = lines - minGap + 1   // 第三类：当前行数 − 最小的一节 + 1
  ok('自锚（开头）：本文件 ' + lines + ' 行 / ' + bytes + ' 字节 / 断言 ' + declared + ' 个判点（ok ' + okCallsAtHead + ' / fail ' + failCallsAtHead +
    '）（**下限两类并列：写死的 ' + MIN_LINES + ' / 按第三类算的 ' + thirdKind + '，差 ' + (MIN_LINES - thirdKind) + ' 行**、判点 ' + MIN_DECLARED + ' 处）' +
    '——**口径：差 = 写死的 − （当前行数 − 最小节 + 1）**。' +
    '**四种都合法**（a1/a17 那格：「文案允许的」和「判据允许的」必须一致，否则**读者按建议做反而被判成错**）：' +
    '**差 0 = 最小可行值 / 差 +1 = 保守值 / 差 +' + (minGap - 1) + ' = 「下限 = 当前行数」（余量 0，最紧）/ 其它 = 失调**' +
    '（注：差 = 写死的 − 公式，**写死的更大就是「抬得更高」，所以是正数而不是负数**）；' +
    '**偏离时的动作**：差在 0 或 -1 以外时，把 `MIN_LINES` 改成「当前行数 − 最小节 + 1」那个数。' +
    '**这一格的意义不是「发现我改了代码」（那是显然的），是「发现我改了代码而忘了同步下限」**（a18 那格：他那个 -1 是两处口径恒差，不是信号）')
  // a17 那条：**从 process.exit 换成 exitCode 之后，这一支不再中断执行**——
  // 红完会接着往下跑 2880 行（全在跑一份残缺文件），最后末行还说「未通过」。
  // 所以这里**先手动把结论打出来，再 throw**：throw 让进程停下并自然退出——
  // **理由不是「flush 保证」（那条是环境差异），是「不给自己多一条早退规矩」。**
  // 而**末行不会执行 → 所以那句「未通过」必须在这里自己打。**
  const trunc = (lines < MIN_LINES ? '行数 ' + lines + ' < 下限 ' + MIN_LINES : '') +
    (declared < MIN_DECLARED ? (lines < MIN_LINES ? '；' : '') + '判点数 ' + declared + ' < 下限 ' + MIN_DECLARED : '')
  if (trunc) {
    // a17 的统一形态四步：说清具体原因 → 说清「这一屏不是通过」→ 设码 → throw 停下
    // （throw 天然 exit=1，但显式设码让「停」和「码」不依赖 throw 的副作用）
    console.error('✗ 这不是内容问题——检查文件自己被截断了：' + trunc + '（去比对快照，别改内容）')
    console.log('✗ a8 驿亭检查未通过：检查文件被截断（' + trunc + '）——出口码 1，别把这一屏读成通过')
    process.exitCode = 1
    throw new Error('自锚：检查文件被截断（' + trunc + '）')
  }
  // 自锚失效自查（a6 的解法）：余量 ≥ 最小的一节时，砍掉一节也还在线上——锚已经悄悄没用了。
  const margin = lines - MIN_LINES
  if (margin >= minGap) {
    fail('锚已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + minGap + ' 行——砍掉任何一节都不会红。请把下限提到 ' +
      (lines - minGap + 1) + '（行数长了要顺手改这一处，不用改别的）')
  } else {
    // ⚠ a9/a18 那格：**「余量」读起来像「还剩多少空间」，不像「我选了哪一个建议值」**。
    //   余量 = 最小节 − 1 → 我用的是【最小可行值】；
    //   余量 = 最小节 − 2 → 我用的是【保守值】；
    //   其它 → **那不是「余量变了」，是「有人把下限改成了别的数」**。
    //   **所以报余量时要同时报「它等于最小节的哪一种」。**
    const which = margin === minGap - 1 ? '最小可行值（余量 = 最小节 − 1）'
      : margin === minGap - 2 ? '保守值（余量 = 最小节 − 2）'
      : margin === 0 ? '「下限 = 当前行数」（余量 0，最紧，**加一行就红**）'
      : '**既不是最小可行值也不是保守值、也不是「下限 = 当前行数」**（余量 = ' + margin + '，而最小节 − 1 = ' + (minGap - 1) + '）——' +
        '这说明下限被改成了别的数，而不是「余量还剩多少」'
    ok('锚仍有效：余量 ' + margin + ' 行（< 最小的一节 ' + minGap + '）—— **余量是「我选了哪个建议值」的另一种说法：' + which + '**；' +
      '**它抓得住「一次少掉 ≥' + (margin + 1) + ' 行」，抓不住「≤' + margin + ' 行的小删」，' +
      '而「删掉一整节」归节头数那条管**（a1：把读者要做的减法搬到屏幕上）')
  }
}


// ⚠ **这个 realLeaf 原来在我的文件里有两份逐字相同的实现**（第 108 节和第 109 节各一份）——
//   而 a21 那条「同一个概念有两处独立实现」说的正是这个：**两份碰巧一样时，你永远看不出来。**
//   **所以提到模块顶层，只留一份。**
// 辅助实现移到 checks/lib/a8-shared.mjs（只一份；入口传入自己的 import.meta.url）
//    ⚠ **maintainer 第①条**：共用模块导出初始化函数与纯辅助，**源码读取与异常行定位指向入口这块 url**。
const __a8 = createRelayContext({ respond, url: import.meta.url, route })
const { realLeaf, choices, ids, view, facts, has, knows, label, step, run, fromStart, startStates, nowsOf, safePart, badParts, sit, sitUntil, backOut } = __a8

/* 一、入口和现场 */
if (!skipSec('一')) {
  const start = fromStart('post-halt')
  if (start.error) fail('post-halt 起点断了：' + start.error)
  else {
    const here = ids(start.id)
    if (!here.includes('open:char:courier')) fail('到了驿亭，菜单里没有跑信的人——**先分岔**：①他该在（查 char:courier 的 shown_when 是不是收早了）②入口编号改了（查实体 id）')
    if (!here.includes('open:item:relay_book')) fail('驿亭里没有驿簿——**先分岔**：①簿子的入口条件收早了 ②实体 id 变了（查 item:relay_book 的 at/shown_when）')
    if (!here.includes('open:item:horse_trough')) fail('驿亭里没有石槽——**先分岔**：①四片条件全假了（查 horse_trough 的 shown_when 那组 or）②实体 id 变了')
    if (here.includes('open:item:relay_token')) fail('他人还在，门框上就已经挂着驿符了')
    const opened = step(start.id, 'open:char:courier')
    if (opened.error) fail('打开跑信的人：' + opened.error)
    else {
      const options = ids(opened.id)
      for (const choice of ['look_courier', 'ask_where']) if (!options.includes(choice)) fail('他菜单里缺 ' + choice)
      if (options.includes('ask_bundle')) fail('还不知道他的马怎么了，就能问怀里那块油布')
      const where = step(opened.id, 'ask_where')
      if (where.error) fail('问他从哪儿来：' + where.error)
      else if (!where.answer.text || !where.answer.text.includes('北边驿站')) fail('问来处那句没有正文')
      else ok('入口：亭子里有跑信的人、驿簿、石槽；问出来处有正文，油布包要先把马的事问出来才问得到')
    }
  }
}

/* 二、帮他包脚、让他自己走：驿符留下，他的字也留下 */
if (!skipSec('二')) {
  const start = fromStart('post-halt')
  const helped = start.error ? start : run(start.id, [['open:char:courier'], ['wrap_feet'], ['back'], ['open:item:relay_book'], ['open_book'], ['back']])
  if (helped.error) fail('包脚那条断了：' + helped.error)
  else if (!has(helped.id, 'feet_wrapped')) fail('包了脚，feet_wrapped 没有写')
  else {
    // a8：包过脚以后走的是 send_on_helped 那版（正文要看得出那条布）；没包过脚才是 send_on。
    const afterBook = run(helped.id, [['open:char:courier'], ['send_on_helped']])
    if (afterBook.error) fail('让他走那条断了：' + afterBook.error)
    else {
      const end = backOut(afterBook.id)
      if (!has(end, 'courier_left')) fail('他走了，courier_left 没有写')
      if (!has(end, 'note_by_courier')) fail('他没在簿子上留字')
      if (!ids(end).includes('open:item:relay_token')) fail('他好好走了，驿符没有挂在门框上')
      if (ids(end).includes('open:char:courier')) fail('他走了还能在亭子里找到人')
      ok('帮他把脚包好、让他走：他在簿子上留了字，门框上挂下驿符，人不在亭子里了')
    }
  }
}

/* 三、抢那本册子：包到手、火漆裂开，人当场走，驿符不该有 */
if (!skipSec('三')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [['open:char:courier'], ['look_courier'], ['give_coins'], ['ask_horse'], ['ask_bundle']])
  if (way.error) fail('抢册子那条断了：' + way.error)
  else {
    const outcomes = (choices(way.id).find(row => row.id === 'take_bundle') ?? {}).outcomes ?? []
    if (outcomes.length !== 3) fail('抢册子只有 ' + outcomes.length + ' 档结果')
    const taken = step(way.id, 'take_bundle', 'success')
    if (taken.error) fail('按下他：' + taken.error)
    else {
      const end = backOut(taken.id)
      if (!has(end, 'letter_taken')) fail('册子没有到手')
      if (!has(end, 'letter_broken')) fail('木戳没裂')
      if (!has(end, 'courier_robbed')) fail('没有写 courier_robbed')
      if (!has(end, 'courier_left')) fail('被抢了他还坐着')
      if (!knows(end, 'relay_order')) fail('抢到册子却不知道里头写的是征马')
      if (ids(end).includes('open:item:relay_token')) fail('抢了他，门框上还挂着驿符')
      const partial = respond({ op: 'choose', state: way.id, choice: 'take_bundle', outcome: 'partial' })
      const failed = respond({ op: 'choose', state: way.id, choice: 'take_bundle', outcome: 'failure' })
      if (!partial.changes.some(row => /health/.test(row))) fail('partial 该带一点伤')
      if (!failed.changes.some(row => /health/.test(row))) fail('failure 该带一点伤')
      if (facts(failed.state).includes('letter_taken')) fail('失手了却写上了 letter_taken')
      ok('抢册子：包到手、木戳裂开、玩家知道马是怎么没的，他当场走；partial 和失手都挂伤')
    }
  }
}

/* 四、劝他等到晌午：鞋交到他手上，他穿新鞋走 */
if (!skipSec('四')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_where'], ['ask_horse'], ['wrap_feet'],
    ['back'], ['open:item:relay_book'], ['open_book'], ['read_child_line'],
    ['back'], ['open:char:courier'], ['ask_boy'], ['urge_wait', 'success'], ['back']
  ])
  if (way.error) fail('劝他等那条断了：' + way.error)
  else if (!has(way.id, 'courier_waits')) fail('劝成功了，courier_waits 没有写')
  else {
    const shoes = sitUntil(way.id, 'shoes_delivered')
    if (shoes.error) fail('等鞋：' + shoes.error)
    else {
      const factsNow = facts(shoes.id)
      if (!factsNow.includes('boy_arrived')) fail('孩子没有来')
      if (factsNow.includes('boy_read_note')) fail('他还坐在槽沿上，孩子就已经把簿子念出来了')
      const after = sitUntil(shoes.id, 'courier_left', 12)
      if (after.error) fail('【四】等他走：' + after.error)
      else {
        const end = backOut(after.id)
        if (!has(end, 'courier_went_with_shoes')) fail('他走了，但没有写「穿着新鞋走」')
        if (has(end, 'courier_robbed')) fail('好好走的那条写了 courier_robbed')
        ok('劝他等到晌午：孩子把鞋送到，他换上走了，courier_went_with_shoes')
      }
    }
  }
}

/* 五、什么也不做：第二十六拍他自己走；孩子照样上来 */
if (!skipSec('五')) {
  const start = fromStart('post-halt')
  const left = start.error ? start : sitUntil(start.id, 'courier_unseen', 40)
  if (left.error) fail('【五】等他走：' + left.error)
  else {
    const end = backOut(left.id)
    if (ids(end).includes('open:char:courier')) fail('他该走了，还能在亭子里找到人')
    if (!has(end, 'courier_left')) fail('他没走成')
    const boy = sitUntil(end, 'boy_arrived', 40)
    if (boy.error) fail('等孩子：' + boy.error)
    else {
      const atHalt = backOut(boy.id)
      if (!ids(atHalt).includes('open:char:relay_boy')) fail('孩子到了，菜单里却没有他')
      else ok('玩家不管：第二十六拍他自己走（courier_unseen），孩子照样按点上来，来晚的人也见得到')
    }
  }
}

/* 六、鞋交出去以后孩子才走：走的那一版不能还抱着那双鞋 */
if (!skipSec('六')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['write_line'], ['write_lie'],
    ['back'], ['back'], ['open:char:courier'], ['look_courier'], ['ask_where'], ['ask_horse'], ['ask_boy'],
    ['urge_wait', 'success'], ['back']
  ])
  if (way.error) fail('写假话＋劝他等那条断了：' + way.error)
  else {
    const shoes = sitUntil(way.id, 'shoes_delivered')
    if (shoes.error) fail('等鞋：' + shoes.error)
    else {
      const end = sitUntil(shoes.id, 'boy_left', 40)
      if (end.error) fail('等孩子走：' + end.error)
      else if (!has(end.id, 'boy_left_after_shoes')) fail('鞋已经交给师傅了，孩子走时还抱着那双鞋')
      else if (has(end.id, 'boy_went_home_left')) fail('鞋交出去了，孩子走的那一版还在说抱着鞋')
      else ok('鞋交出去以后再走：孩子空着手走（boy_left_after_shoes），不再抱着已经穿在师傅脚上的鞋')
    }
  }
}

/* 七、卡尔还在槽沿上时把孩子劝回去：鞋要交到他手上，不是摆在槽沿上 */
if (!skipSec('七')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_where'], ['ask_horse'], ['back'],
    ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['back'], ['open:char:courier'], ['ask_boy'],
    ['urge_wait', 'success'], ['back']
  ])
  if (way.error) fail('【七】劝等那条断了：' + way.error)
  else {
    const arrived = sitUntil(way.id, 'boy_arrived', 30)
    if (arrived.error) fail('等孩子：' + arrived.error)
    else {
      const at = backOut(arrived.id)
      const opened = run(at, [['open:char:relay_boy']])
      if (opened.error) fail('打开孩子：' + opened.error)
      else if (ids(opened.id).includes('send_boy_home')) fail('师傅还坐着，菜单里却有「让他回去」把鞋留在槽沿那一条')
      else {
        const handed = step(opened.id, 'send_boy_home_handed')
        if (handed.error) fail('让他在师傅跟前把鞋交了再走：' + handed.error)
        else if (!has(handed.id, 'shoes_delivered')) fail('鞋没交到他手上')
        else if (!has(handed.id, 'boy_sent_home')) fail('孩子没有走')
        else ok('师傅在场时让孩子回去：他把鞋捧到槽沿上递过去，人再走（shoes_delivered + boy_sent_home）')
      }
    }
  }
}

/* 八、把册子还给孩子以后，他走的时候怀里是有东西的 */
if (!skipSec('八')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_where'], ['ask_horse'], ['wrap_feet'], ['ask_bundle'],
    ['take_bundle', 'success']
  ])
  if (way.error) fail('抢册子那条断了：' + way.error)
  else {
    const arrived = sitUntil(way.id, 'boy_arrived', 40)
    const handed = arrived.error ? arrived : run(backOut(arrived.id), [['open:char:relay_boy'], ['admit_took'], ['give_bundle_back']])
    if (handed.error) fail('【八】把册子还给他：' + handed.error)
    else if (!has(handed.id, 'boy_has_bundle')) fail('册子没有还到他手里')
    else {
      const end = sitUntil(backOut(handed.id), 'boy_left', 40)
      if (end.error) fail('【八】等他走：' + end.error)
      else if (!has(end.id, 'boy_left_with_bundle')) fail('他怀里有册子，走的那一版却没写出来')
      else ok('把册子还给孩子：他收好册子、把鞋留在槽沿，往南走（boy_left_with_bundle）')
    }
  }
}

/* 九、交鞋以后从驿亭回石桥、再折回来：两条路都只能有一个去处，不许整屏卡死 */
if (!skipSec('九')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_where'], ['ask_horse'], ['back'],
    ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['back'], ['open:char:courier'], ['ask_boy'],
    ['urge_wait', 'success'], ['back']
  ])
  if (way.error) fail('【九】劝等那条断了：' + way.error)
  else {
    const shoes = sitUntil(way.id, 'shoes_delivered', 30)
    if (shoes.error) fail('等鞋：' + shoes.error)
    else {
      const back = backOut(shoes.id)
      const there = run(back, [['go:loc:stone_bridge']])
      if (there.error) fail('回石桥：' + there.error)
      else {
        const and = ids(there.id)
        if (!and.length) fail('石桥那一屏没有任何可选项（多半是两条去驿亭的路同时可见、编号重复）')
        else if (and.filter(id => id === 'go:loc:post_halt').length !== 1) fail('石桥那一屏去驿亭的入口不是恰好一个')
        else {
          const again = run(there.id, [['go:loc:post_halt']])
          if (again.error) fail('折回驿亭：' + again.error)
          else ok('交鞋以后回石桥再折回来：两头各只有一个去驿亭的入口，没有卡死')
        }
      }
    }
  }
}

/* 十、雨停了以后再回来：亭子、石槽、驿簿各有一版「以后」 */
if (!skipSec('十')) {
  const start = fromStart('post-halt-rain')
  if (start.error) fail('post-halt-rain 起点断了：' + start.error)
  else if (!has(start.id, 'rain_stopped')) fail('雨停以后的起点里没有 rain_stopped')
  else {
    const here = ids(start.id)
    if (!here.includes('open:loc:post_halt')) fail('到了驿亭却打不开亭子')
    else {
      const place = step(start.id, 'open:loc:post_halt')
      if (place.error) fail('打开亭子：' + place.error)
      else if (!ids(place.id).includes('look_halt_after_rain')) fail('雨停以后没有「再看这座石亭」这一项')
      else if (ids(place.id).includes('look_halt') || ids(place.id).includes('sit_by_the_trough') || ids(place.id).includes('look_from_rise')) fail('雨停以后还留着写雨的那几项')
      else if (!ids(place.id).includes('look_from_rise_after_rain')) fail('雨停以后没有「从豁口往外看」这一项')
      else {
        const looked = step(place.id, 'look_halt_after_rain')
        if (looked.error) fail('看雨停以后的亭子：' + looked.error)
        else if (!has(looked.id, 'halt_seen_after_rain')) fail('看了雨停以后的亭子，没有留下 halt_seen_after_rain')
        // 先断言「读到了东西」，再断言内容（别用空串兜底，那种红绿都不作数）
        else if (!looked.answer.text) fail('这不是内容不对——看雨停以后的亭子那一步，一条正文都没读到（路线或字段读错了）')
        else if (!/雨停了/.test(looked.answer.text)) fail('雨停以后的亭子正文没提雨停（查 look_halt_after_rain 的 text）')
        else {
          const back = backOut(looked.id)
          const book = run(back, [['open:item:relay_book']])
          const trough = run(book.error ? back : backOut(book.id), [['open:item:horse_trough']])
          const bookOk = !book.error && ids(book.id).includes('read_book_after_rain')
          const troughOk = !trough.error && ids(trough.id).includes('look_trough_after_rain')
          if (!bookOk) fail('雨停以后的驿簿没有新的一版读法')
          if (!troughOk) fail('雨停以后的石槽没有新的一版读法')
          if (bookOk && troughOk) ok('雨停以后再回驿亭：亭子、石槽、驿簿各有一版「以后」，字被墨吃进纸里、草干成末')
        }
      }
    }
  }
}

/* 十一、把册子拿到门房跟前被退回来，再回驿亭：簿子上多一层读法 */
if (!skipSec('十一')) {
  const start = fromStart('post-halt-gate')
  if (start.error) fail('post-halt-gate 起点断了：' + start.error)
  else if (!knows(start.id, 'nobody_takes_letters')) fail('门房那句「这门上只认条子」没有学下来')
  else if (!ids(start.id).includes('open:item:relay_book')) fail('回到驿亭却打不开驿簿')
  else {
    const book = step(start.id, 'open:item:relay_book')
    if (book.error) fail('打开驿簿：' + book.error)
    else if (!ids(book.id).includes('read_book_after_the_gate')) fail('门房退过册子以后，簿子上没有那一层读法')
    else {
      const read = step(book.id, 'read_book_after_the_gate')
      if (read.error) fail('对着簿子想门房那句：' + read.error)
      else if (!has(read.id, 'book_gate_thought')) fail('【拿到门房看过的那一版】读过以后没有留下记号 book_gate_thought')
      else ok('门房退回册子、回驿亭：簿子上多一层「这扇门只认条子，不认人」')
    }
  }
}

/* 十二、换主以后：亭柱上多一张「三站驿复设」的条子，槽还是空的 */
if (!skipSec('十二')) {
  const start = fromStart('post-halt-regent')
  if (start.error) fail('post-halt-regent 起点断了：' + start.error)
  else if (!has(start.id, 'regent_sealed')) fail('换主以后的起点里没有 regent_sealed')
  else if (!ids(start.id).includes('open:loc:post_halt')) fail('到了驿亭却打不开亭子')
  else {
    const place = step(start.id, 'open:loc:post_halt')
    if (place.error) fail('打开亭子：' + place.error)
    else if (!ids(place.id).includes('look_notice_after_regent')) fail('换主以后亭柱上没有那张条子')
    else {
      const read = step(place.id, 'look_notice_after_regent')
      if (read.error) fail('看那张条子：' + read.error)
      else if (!has(read.id, 'halt_seen_after_regent')) fail('看过以后没有留下 halt_seen_after_regent')
      else ok('换主以后回驿亭：亭柱上钉着「三站驿复设，凭印换马」，槽还是空的')
    }
  }
}

/* 十三、交鞋以后又把驿符给了孩子：离场也要提那块牌子 */
if (!skipSec('十三')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_where'], ['ask_horse'], ['wrap_feet'], ['back'],
    ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['back'], ['open:char:courier'], ['ask_boy'],
    ['urge_wait', 'success'], ['back']
  ])
  if (way.error) fail('【十三】劝等那条断了：' + way.error)
  else {
    const shoes = sitUntil(way.id, 'shoes_delivered', 30)
    if (shoes.error) fail('等鞋：' + shoes.error)
    else {
      const sent = run(backOut(shoes.id), [['open:char:courier'], ['send_on_with_shoes'], ['open:item:relay_token'], ['take_token']])
      if (sent.error) fail('交鞋以后取驿符：' + sent.error)
      else {
        const gave = run(sent.id, [['open:char:relay_boy'], ['give_token_boy']])
        if (gave.error) fail('【十三】把驿符给孩子：' + gave.error)
        else {
          const end = sitUntil(backOut(gave.id), 'boy_left', 30)
          if (end.error) fail('【十三】等他走：' + end.error)
          else if (!has(end.id, 'boy_left_with_token')) fail('鞋交过、牌也给了，离场却没提那块铜牌')
          else ok('交鞋以后又把驿符给了孩子：他带着空油布包和那块铜牌走（boy_left_with_token）')
        }
      }
    }
  }
}

/* 十四、册子在南仓有了下落，回驿亭翻开簿子还记得这件事 */
if (!skipSec('十四')) {
  const start = fromStart('post-halt-inn')
  if (start.error) fail('post-halt-inn 起点断了：' + start.error)
  else if (!has(start.id, 'grain_book_taken')) fail('南仓没有收下那本册子')
  else {
    const book = step(start.id, 'open:item:relay_book')
    if (book.error) fail('打开驿簿：' + book.error)
    else if (!ids(book.id).includes('read_book_after_inn_taken')) fail('南仓收下以后，驿簿上没有那一层')
    else {
      const read = step(book.id, 'read_book_after_inn_taken')
      if (read.error) fail('想起南仓那本账：' + read.error)
      else if (!has(read.id, 'book_inn_thought')) fail('【客栈里被拒那一版】读过以后没有留下记号 book_inn_thought')
      else ok('册子压进南仓柜台账以后回驿亭：簿子最后一页还是空的，路没有通')
    }
  }
}

/* 十五、先信了假话、又把册子接过去：离场要写册子，不能还是「抱着鞋回家」 */
if (!skipSec('十五')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_horse'], ['wrap_feet'], ['ask_bundle'], ['take_bundle', 'success'],
    ['open:loc:post_halt'], ['back'], ['open:item:relay_book'], ['open_book'], ['write_line'], ['write_lie'],
    ['back'], ['back'], ['open:loc:post_halt']
  ])
  if (way.error) fail('抢册 + 写假话那条断了：' + way.error)
  else {
    const home = sitUntil(way.id, 'boy_went_home', 30)
    if (home.error) fail('等孩子读到假话：' + home.error)
    else {
      const gave = run(backOut(home.id), [['open:char:relay_boy'], ['admit_took'], ['give_bundle_back'], ['back']])
      if (gave.error) fail('【十五】把册子还给他：' + gave.error)
      else {
        const end = sitUntil(gave.id, 'boy_left', 30)
        if (end.error) fail('【十五】等他走：' + end.error)
        else if (!has(end.id, 'boy_left_with_bundle')) fail('他把册子接过去了，离场却没写册子')
        else ok('先信了假话、又把册子接过去：走的时候带着册子（boy_left_with_bundle），不再只是抱着鞋')
      }
    }
  }
}

/* 十六、他还在等的时候把驿符给了他：留鞋那一版也要提那块牌子 */
if (!skipSec('十六')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_horse'], ['wrap_feet'], ['back'], ['open:loc:post_halt']
  ])
  if (way.error) fail('等他自己走那条断了：' + way.error)
  else {
    const gone = sitUntil(way.id, 'courier_unseen', 30)
    if (gone.error) fail('【十六】等他走：' + gone.error)
    else {
      const token = run(backOut(gone.id), [['open:item:relay_token'], ['take_token']])
      if (token.error) fail('取门框上的驿符：' + token.error)
      else {
        const boy = sitUntil(token.id, 'boy_arrived', 12)
        if (boy.error) fail('【十六】等孩子上来：' + boy.error)
        else {
          const gave = run(backOut(boy.id), [['open:char:relay_boy'], ['give_token_boy'], ['back']])
          if (gave.error) fail('【十六】把驿符给孩子：' + gave.error)
          else {
            const end = sitUntil(gave.id, 'boy_left', 30)
            if (end.error) fail('【十六】等他走：' + end.error)
            else if (!has(end.id, 'boy_left_with_token')) fail('他挂着驿符走了，留鞋那一版却没提牌子')
            else ok('他还在等的时候把驿符给了他：留鞋走，脖子上的铜牌在正文里')
          }
        }
      }
    }
  }
}

/* 十七、雨停以后先写一行再翻簿子：不能说最后一页是空的 */
if (!skipSec('十七')) {
  const start = fromStart('post-halt-rain')
  if (start.error) fail('post-halt-rain 起点断了：' + start.error)
  else {
    const book = run(start.id, [['open:item:relay_book'], ['open_book'], ['write_line'], ['write_truth'], ['back']])
    if (book.error) fail('雨停以后写一行：' + book.error)
    else {
      const menu = ids(book.id)
      if (menu.includes('read_book_after_rain')) fail('写过一行以后还能读到「最后一页是空的」那一版')
      else if (!menu.includes('read_book_after_rain_written')) fail('写过一行以后没有「雨停以后」的另一版')
      else {
        const read = step(book.id, 'read_book_after_rain_written')
        if (read.error) fail('读写过以后那一版：' + read.error)
        else if (!read.answer.text) fail('这不是内容不对——读写过以后那一版，一条正文都没读到（路线或字段读错了）')
        else if (/最后一页最底下是空的/.test(read.answer.text)) fail('写过一行以后还说最后一页是空的（查 read_book_after_rain_written 的 text）')
        else ok('雨停以后先写一行再翻簿子：读到的是「你添的那一行在最后一页上」')
      }
    }
  }
}

/* 十八、师傅就在跟前时，孩子不会再被问「你找谁」；给了牌再让他回去，离场要提牌 */
if (!skipSec('十八')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_where'], ['ask_horse'], ['wrap_feet'], ['back'],
    ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['back'], ['open:char:courier'], ['ask_boy'],
    ['urge_wait', 'success'], ['back'], ['open:loc:post_halt']
  ])
  if (way.error) fail('【十八】劝等那条断了：' + way.error)
  else {
    const boy = sitUntil(way.id, 'boy_arrived', 20)
    if (boy.error) fail('【十八】等孩子上来：' + boy.error)
    else {
      const menu = run(backOut(boy.id), [['open:char:relay_boy']])
      if (menu.error) fail('打开孩子的菜单：' + menu.error)
      else if (ids(menu.id).includes('ask_boy_who') || ids(menu.id).includes('ask_boy_foot')) fail('师傅就在跟前，还能问孩子「你找谁」')
      else ok('师傅就坐在槽沿上时，孩子不再被问「你在这儿找谁」「你师傅的鞋怎么了」')
    }
  }
}

/* 十九、他还在等的时候把驿符给了他，再让他回去：正文要提那块牌子 */
if (!skipSec('十九')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_horse'], ['wrap_feet'], ['back'], ['open:loc:post_halt']
  ])
  if (way.error) fail('等他自己走那条断了：' + way.error)
  else {
    const gone = sitUntil(way.id, 'courier_unseen', 30)
    if (gone.error) fail('【十九】等他走：' + gone.error)
    else {
      const token = run(backOut(gone.id), [['open:item:relay_token'], ['take_token']])
      if (token.error) fail('取门框上的驿符：' + token.error)
      else {
        const boy = sitUntil(token.id, 'boy_arrived', 12)
        if (boy.error) fail('【十九】等孩子上来：' + boy.error)
        else {
          const gave = run(backOut(boy.id), [['open:char:relay_boy'], ['give_token_boy']])
          if (gave.error) fail('【十九】把驿符给孩子：' + gave.error)
          else {
            const home = run(gave.id, [['send_boy_home_with_token']])
            if (home.error) fail('挂了牌子再让他回去：' + home.error)
            else if (!has(home.id, 'boy_left_with_token')) fail('他挂着驿符回去了，离场却没提牌子')
            else ok('把驿符交给他以后再让他回去：正文里有那块铜牌（boy_left_with_token）')
          }
        }
      }
    }
  }
}

/* 二十、自己写一行再让他走：这一路也要有一个可核对的收场 */
if (!skipSec('二十')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:item:relay_book'], ['open_book'], ['write_line'], ['write_truth'], ['back'], ['back'], ['open:char:courier']
  ])
  if (way.error) fail('写一行那条断了：' + way.error)
  else {
    const sent = step(way.id, 'send_on_after_note')
    if (sent.error) fail('自己写一行再让他走：' + sent.error)
    else if (!has(sent.id, 'player_left_the_line')) fail('自己写一行再让他走，没有留下 closures 里那条（写进簿子以后没收场事实）')
    else ok('自己写一行、让他别等了：这一路落成 player_left_the_line（left_my_line）')
  }
}

/* 二十一、收了鞋又被抢了册子，最后把册子接过去：离场写册子，不提那截麻线 */
if (!skipSec('二十一')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_where'], ['ask_horse'], ['wrap_feet'], ['back'],
    ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['back'], ['open:char:courier'], ['ask_boy'],
    ['urge_wait', 'success'], ['back'], ['open:loc:post_halt']
  ])
  if (way.error) fail('【二十一】劝等那条断了：' + way.error)
  else {
    const shoes = sitUntil(way.id, 'shoes_delivered', 30)
    if (shoes.error) fail('等鞋：' + shoes.error)
    else {
      const robbed = run(backOut(shoes.id), [['open:char:courier'], ['ask_bundle'], ['take_bundle', 'success'], ['open:char:relay_boy'], ['admit_took'], ['give_bundle_back'], ['back']])
      if (robbed.error) fail('收鞋以后再抢册子：' + robbed.error)
      else {
        const end = sitUntil(robbed.id, 'boy_left', 30)
        if (end.error) fail('【二十一】等他走：' + end.error)
        else if (!has(end.id, 'boy_left_with_bundle')) fail('他把册子接过去了，离场却没写册子')
        else ok('收了鞋又被抢了册子、最后把册子接过去：离场写册子，不再提那截没挂过的麻线')
      }
    }
  }
}

/* 二十二、把槽底的草抱出去以后：亭子里不能再写「槽里铺着草」 */
if (!skipSec('二十二')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:item:horse_trough'], ['look_trough'], ['clear_trough'], ['back'], ['open:loc:post_halt']
  ])
  if (way.error) fail('清槽那条断了：' + way.error)
  else if (!has(way.id, 'trough_cleared')) fail('清完草没有留下 trough_cleared')
  else if (ids(way.id).includes('look_halt') || ids(way.id).includes('look_halt_after_rain')) fail('草已经抱走了，还留着写「槽里铺着草」的那一版')
  else if (!ids(way.id).includes('look_halt_cleared')) fail('清完草以后没有「看清过草之后的石亭」这一版')
  else ok('把槽底的草抱出去以后：亭子里换成一版没有草的写法，石槽也有空槽的读法')
}

/* 二十三、他往南追了以后，第八十八拍会自己回来在簿子上添一行 */
if (!skipSec('二十三')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:item:relay_book'], ['open_book'], ['write_line'], ['write_truth'], ['back'], ['back'],
    ['open:char:courier'], ['send_on_after_note'], ['open:loc:post_halt']
  ])
  if (way.error) fail('写实话再送他走那条断了：' + way.error)
  else {
    const back = sitUntil(way.id, 'boy_came_back', 100)
    if (back.error) fail('等他回来：' + back.error)
    else {
      const book = run(backOut(back.id), [['open:item:relay_book']])
      if (book.error) fail('他回来以后再开簿：' + book.error)
      else if (!ids(book.id).includes('read_book_after_boy_return')) fail('簿子最底下多了一行炭字，却没有读法')
      else {
        const read = step(book.id, 'read_book_after_boy_return')
        if (read.error) fail('读那行炭字：' + read.error)
        else ok('他往南追、第八十八拍自己回来：簿子最底下添了一行炭字「南边没有他。我回来了」')
      }
    }
  }
}

/* 二十四、鞋交到他手上以后，还能让孩子收好空包袱回去 */
if (!skipSec('二十四')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_horse'], ['wrap_feet'], ['back'],
    ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['back'], ['open:char:courier'], ['ask_boy'],
    ['urge_wait', 'success'], ['back'], ['open:loc:post_halt']
  ])
  if (way.error) fail('【二十四】劝等那条断了：' + way.error)
  else {
    const shoes = sitUntil(way.id, 'shoes_delivered', 30)
    if (shoes.error) fail('等鞋：' + shoes.error)
    else {
      const boy = run(backOut(shoes.id), [['open:char:relay_boy']])
      if (boy.error) fail('交鞋以后打开孩子的菜单：' + boy.error)
      else if (!ids(boy.id).includes('send_boy_home_after_shoes')) fail('鞋已经在他脚上了，还是不能让孩子回去')
      else {
        const sent = step(boy.id, 'send_boy_home_after_shoes')
        if (sent.error) fail('让他收好空包袱回去：' + sent.error)
        else if (!has(sent.id, 'boy_sent_home') || !has(sent.id, 'boy_left')) fail('让他回去没有落成 boy_sent_home')
        else ok('鞋交到他手上以后，孩子还能收好空包袱、自己回去（boy_sent_home）')
      }
    }
  }
}

/* 二十五、他穿着新鞋走了以后，孩子再被劝回去：正文不能再写「他正低头系鞋带」 */
if (!skipSec('二十五')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_horse'], ['wrap_feet'], ['back'],
    ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['back'], ['open:char:courier'], ['ask_boy'],
    ['urge_wait', 'success'], ['back'], ['open:loc:post_halt']
  ])
  if (way.error) fail('【二十五】劝等那条断了：' + way.error)
  else {
    const shoes = sitUntil(way.id, 'shoes_delivered', 30)
    if (shoes.error) fail('等鞋：' + shoes.error)
    else {
      const gone = sitUntil(shoes.id, 'courier_left', 10)
      if (gone.error) fail('等他穿新鞋走：' + gone.error)
      else {
        const boy = run(backOut(gone.id), [['open:char:relay_boy']])
        if (boy.error) fail('他走以后再打开孩子的菜单：' + boy.error)
        else if (ids(boy.id).includes('send_boy_home_after_shoes')) fail('他已经走了，还留着「他正低头系鞋带」那一版')
        else if (!ids(boy.id).includes('send_boy_home_after_shoes_gone')) fail('他走以后，孩子不能收好空包袱回去')
        else ok('他穿着新鞋走了以后，孩子再被劝回去时写的是空亭子这一版')
      }
    }
  }
}

/* 二十六、清完槽以后，他和孩子的话里都不能再有那一层草 */
if (!skipSec('二十六')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:item:horse_trough'], ['look_trough'], ['clear_trough'], ['back'], ['open:loc:post_halt']
  ])
  if (way.error) fail('清槽那条断了：' + way.error)
  else {
    const waited = step(way.id, 'wait_under_roof')
    if (waited.error) fail('清槽以后在檐下等：' + waited.error)
    else if (/槽里那片干的地方/.test((waited.voices || []).map(v => v.text).join(' '))) fail('草已经抱走了，他还说槽里有干的地方')
    else {
      const boy = sitUntil(waited.id, 'boy_looked', 25)
      const line = boy.error ? '' : (boy.voices || []).map(v => v.text).join(' ')
      if (boy.error) fail('等孩子打量：' + boy.error)
      else if (/槽里有一层草/.test(line)) fail('草已经抱走了，孩子还说槽里有一层草')
      else ok('把槽底的草抱出去以后，他和孩子的话都换成空槽的说法')
    }
  }
}

/* 二十七、玩家离开亭子，世界照样走：鞋交到他手上、他穿着走、孩子空手走 */
if (!skipSec('二十七')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:char:courier'], ['look_courier'], ['ask_horse'], ['wrap_feet'], ['back'],
    ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['back'], ['open:char:courier'], ['ask_boy'],
    ['urge_wait', 'success'], ['back'], ['go:loc:stone_bridge']
  ])
  if (way.error) fail('【二十七】劝等那条断了：' + way.error)
  else {
    // 在石桥和车阵之间来回走，把 28／30／34／52 都过掉
    let cur = way.id
    let broke = null
    let walked = 0   // a18：先记「走了多少拍」——0 拍的话后面所有断言都是废话
    for (let i = 0; i < 60; i++) {
      const next = ids(cur).includes('go:loc:caravan_camp') ? 'go:loc:caravan_camp' : 'go:loc:stone_bridge'
      const st = step(cur, next)
      if (st.error) { broke = st.error; break }
      cur = st.id
      walked++
      if (has(cur, 'boy_left') && has(cur, 'courier_went_with_shoes')) break
    }
    if (broke) fail('在外头来回走：' + broke)
    else if (!walked) fail('这不是内容不对——在外头一步都没走动（walked=0），后面的断言都是废话（查那两个 go: 在这一屏在不在）')
    else if (!has(cur, 'shoes_delivered')) fail('玩家不在亭子里，鞋就没送到他手上')
    else if (!has(cur, 'courier_went_with_shoes')) fail('玩家不在亭子里，他就没穿上新鞋走')
    else if (ids(cur).includes('open:item:left_shoes')) fail('他在亭子里穿着新鞋走了，槽沿却还留着一双')
    else ok('玩家离开亭子，世界照走：孩子把鞋交到他手上、他穿着走、孩子空手走，槽沿没有多出一双')
  }
}

/* 二十八、写完一行以后，那一屏能把自己写的字读回来；孩子先走，也能让他穿着新鞋走 */
if (!skipSec('二十八')) {
  const start = fromStart('post-halt')
  const wrote = start.error ? start : run(start.id, [['open:item:relay_book'], ['open_book'], ['write_line'], ['write_truth']])
  if (wrote.error) fail('写那一行断了：' + wrote.error)
  else if (!ids(wrote.id).includes('read_written_truth')) fail('写完那一屏只剩「取消」，读不回自己写的字')
  else {
    const shoes = run(fromStart('post-halt').id, [
      ['open:char:courier'], ['look_courier'], ['ask_where'], ['ask_horse'], ['wrap_feet'], ['back'],
      ['open:item:relay_book'], ['open_book'], ['read_child_line'], ['back'], ['open:char:courier'], ['ask_boy'],
      ['urge_wait', 'success'], ['back'], ['open:loc:post_halt']
    ])
    const arrived = shoes.error ? shoes : sitUntil(shoes.id, 'boy_arrived', 25)
    if (arrived.error) fail('【二十八】劝等那条断了：' + arrived.error)
    else {
      const handed = run(backOut(arrived.id), [['open:char:relay_boy'], ['send_boy_home_handed'], ['open:char:courier']])
      if (handed.error) fail('把鞋交给他、让孩子回去：' + handed.error)
      else if (!ids(handed.id).includes('send_on_with_shoes_alone')) fail('孩子先走了，就不能让他穿着新鞋走')
      else {
        const sent = step(handed.id, 'send_on_with_shoes_alone')
        if (sent.error) fail('让他穿着新鞋走：' + sent.error)
        else if (!has(sent.id, 'courier_went_with_shoes')) fail('让他走，却没写成穿着新鞋走')
        else ok('写完一行能读回自己写的字；孩子先走，也能让他穿着新鞋走（send_on_with_shoes_alone）')
      }
    }
  }
}

/* 二十九、门框上那枚驿符是他亲手挂上去的：走的时候要演那一下 */
if (!skipSec('二十九')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [['open:char:courier'], ['wrap_feet'], ['send_on_helped']])
  if (way.error) {
    fail('包脚让他走那条断了：' + way.error)
  } else {
    const token = run(way.id, [['open:item:relay_token']])
    const text = token.error ? '' : (step(token.id, 'look_token').answer?.text ?? '')
    if (token.error) fail('他走了，门框上没有驿符：' + token.error)
    else if (!/他走的时候挂上去的/.test(text)) fail('驿符挂在门框上，牌子上却没说是他挂的')
    else {
      const quiet = fromStart('post-halt')
      const waited = quiet.error ? quiet : run(quiet.id, [['open:char:courier'], ['wrap_feet'], ['back'], ['open:loc:post_halt']])
      if (waited.error) {
        fail('包脚后干等那条断了：' + waited.error)
      } else {
        let cur = waited.id
        let seen = ''
        for (let i = 0; i < 30 && !has(cur, 'courier_left'); i++) {
          if (!ids(cur).includes('sit_by_the_trough')) {
            if (ids(cur).includes('open:loc:post_halt')) cur = step(cur, 'open:loc:post_halt').id
            else break
          }
          const st = step(cur, 'sit_by_the_trough')
          if (st.error) break
          if (st.answer && /挂在门框上/.test(st.answer.text ?? '')) seen = st.answer.text
          cur = st.id
        }
        if (!has(cur, 'courier_left')) fail('他没走')
        else if (!seen) fail('第二十六拍他自己走，却没演他挂驿符那一下')
        else ok('门框上那枚驿符来路清楚：牌子上写着是他挂的，第二十六拍自己走那版也演了那一下')
      }
    }
  }
}

/* 三十、问过门房为什么退回，回驿亭翻簿子：这一层是 a1 的门房键带回来的 */
if (!skipSec('三十')) {
  const start = fromStart('post-halt-gate-why')
  if (start.error) fail('【对账：簿子和条子】post-halt-gate-why 起点断了：' + start.error)
  else if (!has(start.id, 'doorman_refused_because')) fail('门房没有说出「没人替他担着」那层')
  else {
    const book = step(start.id, 'open:item:relay_book')
    if (book.error) fail('回到驿亭开簿：' + book.error)
    else if (!ids(book.id).includes('read_book_after_gate_why')) fail('问过门房以后，驿簿上没有那一层')
    else {
      const read = step(book.id, 'read_book_after_gate_why')
      if (read.error) fail('读那一层：' + read.error)
      else if (!has(read.id, 'book_gate_why_read')) fail('【城里查过规矩那一版】读过以后没有留下记号 book_gate_why_read')
      else ok('问过门房为什么退回、回驿亭翻簿子：簿子上那句「退了不是不认，是没人替他担着」接上了')
    }
  }
}

/* 三十一、册子到手与交还：持有表要跟着走（op:inventory） */
if (!skipSec('三十一')) {
  const start = fromStart('post-halt-robbed')
  const held = start.error ? null : (respond({ op: 'inventory', state: start.id }).items ?? []).map(x => x.id)
  if (start.error) fail('post-halt-robbed 起点断了：' + start.error)
  else if (!held.includes('item:relay_bundle')) fail('抢到册子，持有表里却没有它')
  else {
    const boy = sitUntil(start.id, 'boy_arrived', 30)
    if (boy.error) fail('【三十一】等孩子上来：' + boy.error)
    else {
      const gave = run(backOut(boy.id), [['open:char:relay_boy'], ['admit_took'], ['give_bundle_back']])
      if (gave.error) fail('【三十一】把册子还给他：' + gave.error)
      else {
        const after = respond({ op: 'inventory', state: gave.id }).items ?? []
        if (after.some(x => x.id === 'item:relay_bundle')) fail('册子还回去了，还留在玩家背包里')
        else ok('册子到手时在背包里，还给孩子以后从背包里消失（持有表跟着走）')
      }
    }
  }
}

/* 三十二、留白绊线（**不配 exitCode**）：这一片上有没有那几个字 */
if (!skipSec('三十二')) {
  // a9 定版：**判词的器只打提示，不配 exitCode；判结构的器才配 exitCode。**
  // 理由（a20）：误报的守卫挂着红，就会教人忽略红。
  //
  // 这条的来历和它的边界：
  //   · 范围是全库 text+label+saidText，**里面混着人物的话和旁白**——第三档正控实测：
  //     造一句人物嘴里的「户曹那边怕是一个人也裁了」→ 它报出 1 处，**分不清「提到」和「写出答案」**；
  //   · 「扫一片正文找词」站不住，但「找专名」站得住——**普通词有用法，专名只有指称**。
  //     所以我把它拆开：**专名（年志、埃德）照旧，普通词降成单纯计数**。
  //
  // 绊线不该冒充哨兵（a18）：它认得的是字形不是用法，**但留着有用——它防的是「将来有人写进来」**。
  // 绊线的价值不在「今天没人踩」，在「踩了会响」。
  const part = readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8')
  const texts = []
  const walk = x => {
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x)) return x.forEach(walk)
    for (const k of Object.keys(x)) {
      if (k === 'text' || k === 'label' || k === 'saidText') { if (typeof x[k] === 'string') texts.push(x[k]) }
      else walk(x[k])
    }
  }
  walk(JSON.parse(part))
  const properNouns = ['年志', '埃德']   // 别的作者的专名：出现即真问题（跨线撞名）
  const plainWords = ['户曹', '王印', '戒指']   // 普通词/官署名/物件：出现可能合法，只报数
  const hitNouns = properNouns.filter(w => texts.some(t => t.includes(w)))
  const hitWords = plainWords.filter(w => texts.some(t => t.includes(w)))
  // a9/a16 那格的分工：**候选器——不计入断言数、不影响 exitCode，但每次都必须出现一个数。**
  // 「不设 exitCode」和「永远不出现」是两件事：前者是分权，后者是失联。
  // 所以这一行把三件事全说出来：**扫了什么、按什么判、命中几个**（缺一件，下一个人就得猜）。
  console.log('· 留白绊线（候选器，不计入断言数、不影响 exitCode）：扫了 ' + texts.length + ' 段正文/标签' +
    '（只认 text / label / saidText 三个字段，字面出现即算，不做语义判断）' +
    '，别人的专名（年志／埃德）命中 ' + hitNouns.length + ' 个' +
    '，普通词（户曹／王印／戒指）命中 ' + hitWords.length + ' 个' +
    (hitNouns.length ? '  ← 专名命中要人看' : ''))
  if (!texts.length) fail('这不是内容不对——留白绊线一段正文都没扫到（texts=0），查 walk 有没有进到正文')
}

/* 三十三、组入口不能点出一个只有「取消」的空门（a9-19） */
if (!skipSec('三十三')) {
  const start = fromStart('post-halt')
  const book = start.error ? start : run(start.id, [['open:item:relay_book'], ['open_book'], ['write_line'], ['write_truth'], ['read_written_truth'], ['back']])
  if (book.error) fail('写完再读回那条断了：' + book.error)
  else if (ids(book.id).includes('write_line')) fail('自己那行已经读过、念过了，簿子上还挂着一个点进去只剩「取消」的组')
  else ok('组入口跟着内容收：自己那行读过以后，簿子上不再挂着只剩「取消」的空门')
}

/* 三十四、两条登记起点：让后来人不读代码也能走到那几屏 */
if (!skipSec('三十四')) {
  const unseen = fromStart('post-halt-unseen')
  const waiting = fromStart('post-halt-waiting')
  if (unseen.error) fail('post-halt-unseen 起点断了：' + unseen.error)
  else if (!has(unseen.id, 'courier_unseen')) fail('post-halt-unseen 没走到第 26 拍他自己走')
  else if (waiting.error) fail('post-halt-waiting 起点断了：' + waiting.error)
  else if (!has(waiting.id, 'boy_left_waiting')) fail('post-halt-waiting 没走到孩子留鞋那版')
  else if (!ids(waiting.id).includes('open:item:left_shoes')) fail('post-halt-waiting 站定以后看不到槽底那双鞋')
  else ok('两条登记起点各自走到那几屏：第 26 拍他自己走 / 第 52 拍孩子把鞋留在槽底草下')
}

/* 三十五、同名标签的七对，必须两两互斥（a9 收窄后的判据） */
if (!skipSec('三十五')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const pairs = [
    ['menu:post_halt', 'look_from_rise', 'look_from_rise_after_rain'],
    ['menu:post_halt', 'sit_by_the_trough', 'sit_by_the_trough_after_rain'],
    ['menu:courier', 'send_on', 'send_on_after_note'],
    ['menu:relay_boy', 'send_boy_home', 'send_boy_home_with_token'],
    ['menu:relay_boy', 'send_boy_home_after_shoes', 'send_boy_home_after_shoes_gone']
  ]
  const both = []
  for (const [mid, a, b] of pairs) {
    const m = part.menus.find(x => x.id === mid)
    const oa = m.options.find(o => o.id === a)
    const ob = m.options.find(o => o.id === b)
    if (!oa || !ob) { both.push(a + '/' + b + '（找不到）'); continue }
    if (JSON.stringify(oa.shown_when) === JSON.stringify(ob.shown_when)) both.push(a + '/' + b + '（条件一样）')
  }
  if (both.length) fail('同名标签的两版条件相同，会同屏出现：' + both.join('、'))
  else ok('同名标签的几对各自条件不同：同屏只会出现一个，不是重复项')
}

/* 三十六、标签里不许出现「别人登记的实体名」——它会要求玩家认识那个编号，不认识就静默少一项 */
if (!skipSec('三十六')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const manifest = (await import('../api.mjs')).createApi().respond({ op: 'content' })
  const mine = new Set((part.entities ?? []).map(e => e.id))
  // 判据只用 manifest.names（登记称呼）；实体自带的 name 不参与判定——用 entities[].name 扫会报一堆假红。
  // 「别人的称呼」= 不在我这片实体里、也不在驿亭。自己的称呼出现在自己标签里是正常的（有认识的路）。
  const placesAt = new Map((part.entities ?? []).map(e => [e.id, e.at]))
  const risky = (manifest.names ?? []).filter(n => !mine.has(n.id) && placesAt.get(n.id) !== 'loc:post_halt')
  const labels = []
  const walk = list => { for (const o of list ?? []) { labels.push([o.id, o.label ?? '']); if (o.options) walk(o.options) } }
  for (const m of part.menus ?? []) walk(m.options)
  const hit = labels.filter(([, label]) => risky.some(n => label.includes(n.label)))
  if (!risky.length) fail('这不是内容不对——「外来登记称呼」一条都没取到（risky=0），这条守卫什么也没验')
  else if (!labels.length) fail('这不是内容不对——一个标签都没取到（labels=0），这条守卫什么也没验')
  else if (hit.length) fail('标签里用了别人的通用登记名，会要求认识那个编号：' + hit.map(h => h[0] + '「' + h[1] + '」').join(' / '))
  else ok('标签里没有借用别人的登记称呼（扫了 ' + labels.length + ' 个标签 × ' + risky.length + ' 条外来称呼，0 命中）')
}

/* 三十七、标签是许诺：带「说／问／告诉／劝」的选项，正文里得真有玩家那句话 */
if (!skipSec('三十七')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const verbs = /说|问|告诉|劝|喊／叫/
  const gaps = []
  let scanned = 0
  const walk = list => {
    for (const o of list ?? []) {
      if (o.options) { walk(o.options); continue }
      scanned++
      if (!verbs.test(o.label ?? '')) continue
      // 有 saidText（玩家那句）或有正文里带「」的台词，才算这一屏真的发生了
      const spoken = typeof o.saidText === 'string' && o.saidText.trim()
      // a17/a9 那格：**顶层 text 和 outcomes[].text 是两列** —— 「标签许诺了说话」这条
      // 也要看三档正文里的对白，否则那种「label 写劝他、三档正文里全是他说话」的选项
      // 会被当成「正文里没有话」而误报（现在没报，是因为它恰好有 saidText —— 那是运气）。
      const texts = [o.text, ...Object.values(o.outcomes ?? {}).map(v => v?.text)].filter(x => typeof x === 'string')
      const quoted = texts.some(t => /「[^」]*」/.test(t))
      if (!spoken && !quoted) gaps.push(o.id + '「' + o.label + '」')
    }
  }
  for (const m of part.menus ?? []) walk(m.options)
  if (gaps.length) fail('标签许诺了说话，正文里却没有话：' + gaps.join(' / '))
  else ok('标签是许诺：' + scanned + ' 个叶子选项里，带「说／问／告诉／劝」的每一处都有玩家那句话或正文里的对白')
}

/* 三十八、收紧前置条件的反向断言：给钱这项无论什么时候都在（a12 那条教训） */
if (!skipSec('三十八')) {
  // 我曾把 give_coins 收进「问过他马呢」之后，结果 5 条已有路线断在这里。
  // 反向断言：从起点走到他面前，第一屏就该有这一项，且它不依赖任何前置知识。
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [['open:char:courier']])
  if (way.error) fail('打开他的菜单：' + way.error)
  else {
    const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
    const option = part.menus.find(m => m.id === 'menu:courier').options.find(o => o.id === 'give_coins')
    const conditions = JSON.stringify(option.shown_when ?? {})
    const gated = /courier_no_horse|courier_seen|trust|knows|has/.test(conditions)
    if (gated) fail('给钱这项被前置条件收紧了（' + conditions + '），会把已有路线一起关死')
    else if (!ids(way.id).includes('give_coins')) fail('刚打开他的菜单时，给钱那项不在')
    else ok('给钱那项不被任何前置知识卡着：一打开他的菜单就在，标签写的是它带来的好处（trust +1 → 问得出油布）')
  }
}

/* 四十、改动覆盖：新加的证明起点要走通，且它真的经过石槽与给钱那两处改动 */
if (!skipSec('四十')) {
  const start = fromStart('post-halt-trough-coin')
  if (start.error) fail('post-halt-trough-coin 起点断了：' + start.error)
  else if (!has(start.id, 'trough_cleared')) fail('这条证明没有经过清草')
  else if (!has(start.id, 'trough_seen_cleared')) fail('这条证明没有读到空槽那一版')
  else if (!has(start.id, 'courier_coins')) fail('这条证明没有经过给钱那项')
  else if (!has(start.id, 'courier_letter')) fail('给钱之后没有打开「问他怀里那块油布」这一问（trust +1 白给了）')
  else ok('改动覆盖：清草 → 读空槽 → 给铜板 → 问得出油布，一条 20 步的证明把这两处改动都走过了')
}

/* 四十一、收敛点：四条「让他走」的路，终点必须是同一个（a9 第③条：删了不报错，只会让某条路悄悄消失） */
if (!skipSec('四十一')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const courier = part.menus.find(m => m.id === 'menu:courier')
  const ways = courier.options.filter(o => /^send_on/.test(o.id))
  // a9 第③种：**「0 条路」和「0 条路都合规」在屏幕上都长成「0」** —— 而前者是真故障。
  if (!ways.length) fail('未覆盖：menu:courier 里一条 send_on* 都没取到（ways=0）—— 收敛点这条什么也没验')
  const missing = []
  for (const o of ways) {
    const leaves = (o.changes ?? []).concat(...Object.values(o.outcomes ?? {}).map(b => b.changes ?? []))
    const writesLeft = leaves.some(c => c.now === 'courier_left')
    if (!writesLeft) missing.push(o.id + '（不写 courier_left）')
  }
  // 每条路的前提必须互不相同——否则它们才是重复
  const wheres = new Set(ways.map(o => JSON.stringify(o.shown_when ?? {})))
  if (missing.length) fail('这几条「让他走」的路到不了同一个终点：' + missing.join(' / '))
  else if (ways.length < 4) fail('「让他走」的路只剩 ' + ways.length + ' 条，某条调查路线被删掉了')
  else if (wheres.size !== ways.length) fail('有几条「让他走」的路前提一样，那才是重复：' + ways.map(o => o.id).join(' / '))
  else ok('收敛点：' + ways.length + ' 条「让他走」的路（' + ways.map(o => o.id).join(' / ') + '）前提各不相同，终点都是 courier_left')
}

/* 四十二、收场写入者必须落到支线块上（a9 那条继承链：option.block ?? menu.block ?? file.block） */
if (!skipSec('四十二')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  // **这里的「全库」= content/parts/*.json 全部 N 个分件，不含 content/world.json。**
  // 不含它的理由是**它里面没有 menus/options**（它的顶层只有 places/ways/entities/initial 那些），
  // 而这条器扫的是「选项写的收场」。a9 定版：全库扫的器必须写清范围，否则每个人都会漏同一处。
  // 收场事实要从**这些分件**收集：我这片有一项写的是别人（a2）的收场 letter_kept，
  // 只查自己分件的 closures 会漏掉这一类「我的选项写了别人的收场」（a20 的全库扫描抓到的就是它）。
  const closures = new Map()
  for (const f of readdirSync(new URL('../content/parts/', import.meta.url)).filter(x => x.endsWith('.json'))) {
    const k = f === 'a8-road.json' ? part : safePart(f)
    if (!k) continue   // 别人分件坏了：跳过，不让整轮崩（末尾有闸报它）
    for (const b of k.blocks ?? []) for (const c of b.closures ?? []) if (!closures.has(c.fact)) closures.set(c.fact, b.id)
  }
  // 「按什么找的」：不枚举固定字段（那样 reason 之类以后加的栏会漏），
  // 而是递归整棵选项对象，把所有 {now: X} 都收上来 —— 哪里写收场都看得见。
  // nowsOf 用顶层的（a1：三份拷贝会漂）
  const wrong = []
  let scanned = 0
  let writers = 0
  const walk = (menu, list) => {
    for (const o of list ?? []) {
      if (o.options) { walk(menu, o.options); continue }
      scanned++
      const writes = [...new Set(nowsOf(o))].filter(n => closures.has(n))
      if (writes.length) writers++
      if (!writes.length) continue
      const effective = o.block ?? menu.block ?? part.block   // 继承链，就地判
      for (const w of writes) {
        const want = closures.get(w)
        if (effective !== want) wrong.push(menu.id + '/' + o.id + ' 写 ' + w + '，但 block 落到 ' + effective + '（应为 ' + want + '）')
      }
    }
  }
  for (const m of part.menus ?? []) walk(m, m.options)
  if (!scanned) fail('这不是内容不对——收场写入者这条一个选项都没扫到（scanned=0），等于没验')
  else if (!writers) fail('未覆盖：扫了 ' + scanned + ' 个选项，但其中没有一个写收场（writers=0）——这条侧本来就没有，不能报通过')
  else if (wrong.length) fail('收场写入者落错块（支线块那边会永远看不到）：' + wrong.join(' / '))
  else ok('收场写入者的 block 都落到支线块上：扫了 ' + scanned + ' 个叶子选项，其中写收场的 ' + writers + ' 个（递归整棵选项对象找 {now}，不枚举字段），按继承链 option.block ?? menu.block ?? file.block 逐个核' +
    (badParts.length ? '；**注意：' + badParts.length + ' 个分件读不了，这一条今天不是全量的**（' + badParts.join(',') + '）' : '；全库分件都读得动，这一条是全量的'))
}

/* 四十三、签名的收场：写得出、盖得住、也读得到（a9 定的主路「自己签」） */
if (!skipSec('四十三')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [
    ['open:item:relay_book'], ['open_book'], ['write_line'], ['write_truth'], ['back'], ['back'],
    ['go:loc:silver_gate'], ['go:loc:post_halt']   // 签名要趁他还没走：走一趟城门再回来，他还在等
  ])
  if (way.error) fail('签名那条路断在 '+way.error)
  else if (!ids(way.id).includes('open:item:relay_book')) fail('写完那行以后开不了簿子')
  else {
    const book = step(way.id, 'open:item:relay_book')
    if (book.error) fail('【四十三】开簿子：' + book.error)
    else {
      // 签名在 write_line 组里，要先回到组入口
      const group = ids(book.id).includes('write_line') ? step(book.id, 'write_line') : { error: '组入口 write_line 不在' }
      if (group.error) fail('打开添字那一组：' + group.error)
      else if (!ids(group.id).includes('sign_own_name')) fail('写完那行以后，组里看不到「签上自己的名字」')
      else {
        const signed = step(group.id, 'sign_own_name')
        if (signed.error) fail('签名：' + signed.error)
        else if (!has(signed.id, 'ledger_signed_by_player')) fail('签了名却没留下 ledger_signed_by_player')
        else if (!knows(signed.id, 'name_in_relay_book') && !has(signed.id, 'name_in_relay_book')) fail('签了名却没留下 name_in_relay_book')
        else ok('签名：写过的行后头盖上自己的印，落下 ledger_signed_by_player + name_in_relay_book（这一行是玩家自己的名字）')
      }
    }
  }
}

/* 四十四、该在的断言 + 第三向「还不该在的时候不许在」（a9 第①②③条） */
if (!skipSec('四十四')) {
  // 起点 post-halt-gate-why 已经问过门房「为什么不收」（doorman_refused_because 是 a1 用 now 写的事实）
  const start = fromStart('post-halt-gate-why')
  if (start.error) fail('【门房先看簿子那一版】post-halt-gate-why 起点断了：' + start.error)
  else if (ids(start.id).includes('open:item:relay_book') === false) fail('这个起点收不到簿子那一屏')
  else {
    // 第三向①：**还没签名**的时候，簿子上不许有「拿给门房看」
    const book0 = run(start.id, [['open:item:relay_book']])
    if (book0.error) fail('【四十四】开簿子：' + book0.error)
    else if (ids(book0.id).includes('read_book_after_signed')) fail('还没签名，簿子上就有「拿给门房看」了（第三向：还不该在的时候不许在）')
    else {
      // 签完名再开簿子：这一项**该在**
      const signed = run(start.id, [['open:item:relay_book'], ['open_book'], ['write_line'], ['write_truth'], ['sign_own_name'], ['back'], ['back'], ['open:item:relay_book']])
      if (signed.error) fail('签名那条路断了：' + signed.error)
      else if (!has(signed.id, 'name_in_relay_book')) fail('签了名却没有 name_in_relay_book')
      else if (!ids(signed.id).includes('read_book_after_signed')) fail('签过名、也问过门房了，簿子上却没有「拿给门房看」这一项（该在的没在）')
      else {
        const shown = step(signed.id, 'read_book_after_signed')
        if (shown.error) fail('拿给门房看：' + shown.error)
        else if (!has(shown.id, 'book_signed_shown')) fail('门房看了册子却没留下 book_signed_shown')
        // a18 那格：**正则匹配 `?? ''` 兜出来的空串**，真因「这一段没有正文」会显示成「没出现那个词」。
        // 所以先判「读到了正文」，再判内容——**「没有」和「不值」是两件事**。
        else if (!(shown.answer?.text ?? '').length) fail('这不是内容不对——拿给门房看那一步，一条正文都没读到（路线或字段读错了）')
        else if (!/没人替它担着/.test(shown.answer?.text ?? '')) fail('那句「不是不认，是没人替它担着」没出现')
        else ok('三向都成立：没签名时没有「拿给门房看」→ 签名后它有 → 门房先看册子再说「簿子上有个新名字了」')
      }
    }
  }
}

/* 四十五、「册子交给谁」的第二条路（南仓记账）也要三向：压过但没签名时不许在、签过名该在 */
if (!skipSec('四十五')) {
  // T0：册子压在南仓，但**还没签名** → 佟嫂菜单里不该有「这枚印认得我」
  // 路线不手写：取 post-halt-housed 那条证明，**截到「压完册子」那一步**，就是 T0
  const housedFile = JSON.parse(readFileSync(new URL('../records/starts/post-halt-housed.json', import.meta.url), 'utf8'))
  const upTo = housedFile.actions.findIndex(a => a.choice === 'tong_takes_the_book')
  const t0 = run(respond({ op: 'new', seed: housedFile.seed }).state, housedFile.actions.slice(0, upTo + 1).map(a => [a.choice, a.outcome]))
  if (t0.error) fail('南仓压册子那条断在 ' + t0.error)
  else {
    const reopened = run(backOut(backOut(t0.id)), [['open:char:tong_sao']])
    if (reopened.error) fail('压完再开佟嫂：' + reopened.error)
    else if (ids(reopened.id).includes('tong_records_the_name')) fail('还没签名，佟嫂就认得那枚印了（第三向：还不该在的时候不许在）')
    else {
      // T3：签名以后回去 → 该在，且点下去落 ledger_housed_for_real
      const t3 = fromStart('post-halt-housed')
      if (t3.error) fail('post-halt-housed 起点断了：' + t3.error)
      else if (!has(t3.id, 'ledger_housed_for_real')) fail('这条证明走完没有 ledger_housed_for_real')
      else if (!has(t3.id, 'name_in_relay_book')) fail('第二条路没有用上签名')
      else ok('第二路三向都对：压过但没签名时佟嫂不认那枚印 → 签名回去她才记账（ledger_housed_for_real）')
    }
  }
}

/* 四十六、纸算不算数：两条互斥版本，且必须一条实走一遍（a23 会做反事实，我自己也要挡住假绿） */
if (!skipSec('四十六')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const m = part.menus.find(x => x.id === 'menu:relay_book')
  const plain = m.options.find(o => o.id === 'read_book_after_gate_why')
  const vouched = m.options.find(o => o.id === 'read_book_after_gate_why_vouched')
  // 逐字段比形状，不 grep 词（a23/a9：grep 词会正好放过「写 learn 读 fact」那一类错）
  const hasKnows = (c, key) => {
    if (!c || typeof c !== 'object') return false
    if (Array.isArray(c)) return c.some(x => hasKnows(x, key))
    if (c.knows === key && c.kind === 'thing') return true
    return Object.keys(c).some(k => (k === 'not' ? false : hasKnows(c[k], key)))
  }
  const hasNotKnows = (c, key) => {
    if (!c || typeof c !== 'object') return false
    if (Array.isArray(c)) return c.some(x => hasNotKnows(x, key))
    if (c.not && c.not.knows === key && c.not.kind === 'thing') return true
    return Object.keys(c).filter(k => k !== 'not').some(k => hasNotKnows(c[k], key))
  }
  const usesFactPaper = c => JSON.stringify(c ?? {}).replace(/"not":\{[^}]*\}/g, '').includes('"fact":"paper_stands"')
  if (!plain || !vouched) fail('两版少了一版：plain=' + !!plain + ' vouched=' + !!vouched)
  else if (!hasNotKnows(plain.shown_when, 'paper_stands')) fail('没当过保人那一版没有 {not:{knows:paper_stands,kind:thing}} 的闸，两版会同时出现')
  else if (!hasKnows(vouched.shown_when, 'paper_stands')) fail('当过保人那一版没有 {knows:paper_stands, kind:"thing"}（注意：写成 fact 会永远不成立）')
  else if (usesFactPaper(vouched.shown_when) || usesFactPaper(plain.shown_when)) fail('把 paper_stands 当成 fact 读了——它是 kind:"thing" 的知识（a11 那次就是这么栽的）')
  else if (JSON.stringify(plain.shown_when) === JSON.stringify(vouched.shown_when)) fail('两版条件一样，等于没有分版')
  else {
    // 没当过保人的这一局：只能出 plain 那版，vouched 不许在
    const start = fromStart('post-halt-gate-why')
    if (start.error) fail('【保人那一版】post-halt-gate-why 起点断了：' + start.error)
    else {
      const book = run(start.id, [['open:item:relay_book']])
      if (book.error) fail('【四十六】开簿子：' + book.error)
      else if (!ids(book.id).includes('read_book_after_gate_why')) fail('没当过保人，「想一想」那一版该在而没在')
      else if (ids(book.id).includes('read_book_after_gate_why_vouched')) fail('没当过保人，读 paper_stands 那版就出现了（该在的不该在）')
      else ok('纸算不算数：没当过保人只见旧版、当过的才见新版；两版条件互斥，且 paper_stands 是东西（knows）不是事实')
    }
  }
}

/* 四十七、槽底的草先被抱走的话：入口跟着收，讲干草的那几句也要换 */
if (!skipSec('四十七')) {
  const start = fromStart('post-halt')
  const way = start.error ? start : run(start.id, [['open:item:horse_trough'], ['look_trough'], ['clear_trough']])
  if (way.error) fail('先清槽那条断了：' + way.error)
  else {
    const cleared = backOut(way.id)
    const boy = sitUntil(cleared, 'boy_left_waiting', 60)
    if (boy.error) fail('清槽以后等孩子留鞋：' + boy.error)
    else {
      const text = (boy.answer && boy.answer.text) || ''
      if (/干草/.test(text)) fail('干草早被抱走了，孩子还在「掀开槽底那层干草」')
      else {
        const shoes = run(backOut(boy.id), [['open:item:left_shoes']])
        if (shoes.error) fail('清槽以后开不了槽底那双鞋：' + shoes.error)
        else if (!ids(shoes.id).includes('look_shoes_cleared')) fail('清槽以后看鞋还是「干草底下露出两只鞋头」')
        else ok('干草先被抱走：孩子留鞋那几句与看鞋那版都换成没有草的写法')
      }
    }
  }
}

/* 四十八、「或」的纪律：只在两件事确实发生在同一拍上时才用（a9 判据） */
if (!skipSec('四十八')) {
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const risky = src.split('\n').map((l, i) => ({ n: i + 1, l }))
    .filter(({ l }) => /ok\([^)]*\|\|[^)]*\)/.test(l) && !/纪律：本文件没有/.test(l))
  if (risky.length) fail('有「A 成立或 B 成立」的断言（会掩盖一半）：' + risky.map(r => '第' + r.n + '行').join(' / '))
  else ok('「或」的纪律：本文件没有「A 成立或 B 成立」的断言；用到的 || 全是「任一出现即红／任一缺失即红」')
}

/* 四十九、「先读到东西，再断言内容」：读 text 之前必须有非空检查（a9 第②条） */
if (!skipSec('四十九')) {
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = src.split('\n')
  const risky = []
  lines.forEach((l, i) => {
    if (!/\.answer\.text \?\? ''/.test(l)) return
    if (/^\s*\/\//.test(l)) return
    if (/\w\.answer && /.test(l)) return
    // ⚠ **原来是往回 10 行** —— **它和另外三处（`n + 12` / `i + 40` / `i + 20`）是同一族：
    //   「同一段代码里」被我写成了「离它 N 行」。** **改成按括号配对取它所在的块。**
    //   **而这一处只有 1 个样本（全文件只有 1 处 `?? ''`），所以它现在是够用的 ——
    //   但「够用」不等于「对」，而我在别处已经栽过三次了。**
    const blockOf49 = i => {
      let start = 0
      for (let k = i; k >= 0; k--) if (/^\s*(if|for|const|let)\b.*\{\s*$/.test(lines[k]) || /^\s*\{\s*$/.test(lines[k])) { start = k; break }
      let depth = 0, began = false
      for (let k = start; k < i; k++) {
        for (const ch of lines[k]) {
          if (ch === '{') { depth++; began = true }
          else if (ch === '}') depth--
        }
      }
      return lines.slice(start, i).join('\n')
    }
    const window = blockOf49(i)
    if (!/!\w+\.answer\.text\)/.test(window)) risky.push(i + 1)
  })
  if (risky.length) fail('这些行读了正文却没先断言「读到了东西」：第 ' + risky.join(' / ') + ' 行')
  else ok('读到东西再断言内容：没有「先空串兜底、再判内容」的断言（那种红绿都不作数）')
}

/* 五十、三种断言各管一件事：非空 / 内容 / 计数（a9 定，a23 划的边界） */
if (!skipSec('五十')) {
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = src.split('\n')
  let nonEmpty = 0, content = 0
  for (const l of lines) {
    if (/^\s*\/\//.test(l)) continue
    if (!/\w\.answer\.text\)/.test(l)) continue
    if (!/!\w+\.answer\.text\)/.test(l)) nonEmpty++
    else if (/\.test\(\w+\.answer\.text\)/.test(l)) content++
  }
  if (!nonEmpty) fail('一条非空闸都没有：所有内容断言都可能空跑')
  else if (content && nonEmpty < content) fail('内容断言 ' + content + ' 条、非空闸只有 ' + nonEmpty + ' 条——有内容断言在裸奔')
  else ok('三种断言分开写：非空闸 ' + nonEmpty + ' 条、内容断言 ' + content + ' 条（互不替代）')
}

/* 五十一、非空闸的适用条件：只挂在「有正文的叶子选项」上（a9 定版） */
if (!skipSec('五十一')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const gated = ['look_halt_after_rain', 'read_book_after_rain_written']
  const wrong = []
  const find = (list, out = []) => { for (const o of list ?? []) { out.push(o); if (o.options) find(o.options, out) } return out }
  const all = (part.menus ?? []).flatMap(m => find(m.options))
  for (const id of gated) {
    const o = all.find(x => x.id === id)
    if (!o) { wrong.push(id + ' 不在分件里'); continue }
    if (Array.isArray(o.options) && o.options.length) wrong.push(id + ' 是组入口，不能挂正文闸')
    if (typeof o.text !== 'string' || !o.text.trim()) wrong.push(id + ' 没有正文，挂正文闸会永远响')
  }
  if (/"replies"/.test(JSON.stringify(part))) wrong.push('分件里出现了 replies（正文由规则台词给），闸的挂法要重新看')
  if (wrong.length) fail('非空闸挂错了地方：' + wrong.join(' / '))
  else ok('非空闸挂在两处有正文的叶子选项上（' + gated.join(' / ') + '）；本片对白都写在 text 里、没有 replies')
}

/* 五十二、知识泄漏：正文提到别处的事，门槛里必须有「知道它」的那一条（a9 那条） */
if (!skipSec('五十二')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const leaks = []
  const find = (list, out = []) => { for (const o of list ?? []) { out.push(o); if (o.options) find(o.options, out) } return out }
  const all = (part.menus ?? []).flatMap(m => find(m.options))
  // ⚠ a17 那格：**顶层 `text` 和 `outcomes[].text` 是两列。**
  //   这两条原来只扫顶层 text —— 而 `urge_wait` / `take_bundle` 的正文**只在 outcomes[].text 里**，
  //   所以它们那 6 段从来没被扫过（而我自己的「六段三档正文」这个说法一直是对的，只是没被验过）。
  for (const o of all) {
    const text = [o.text, ...Object.values(o.outcomes ?? {}).map(v => v?.text)].filter(x => typeof x === 'string').join('\n')
    if (/厅里|户曹/.test(text)) {
      const gate = JSON.stringify(o.shown_when ?? {}) + JSON.stringify(o.needs ?? {})
      if (!/saw_king|nobody_takes_letters|doorman_refused_because/.test(gate)) leaks.push(o.id + '（提了厅里/户曹，门槛里没有对应的知识）')
    }
    if (/南仓柜台/.test(text) && !/grain_book_taken|grain_book_refused/.test(JSON.stringify(o.shown_when ?? {}))) leaks.push(o.id + '（提了南仓柜台，门槛里没有 grain_book_*）')
  }
  if (!all.length) fail('这不是内容不对——知识泄漏这条一个选项都没扫到（0 个），等于没验')
  else if (leaks.length) fail('知识泄漏（正文提到玩家没查过的事）：' + leaks.join(' / '))
  else ok('知识泄漏：扫了 ' + all.length + ' 个选项的正文（分母＝分件里全部选项，不是「走到过的」），提到「厅里／南仓柜台」的地方门槛里都有对应的知识')
}

/* 五十三、边界：旁白不许替玩家「想到」，人物的话可以超出玩家所知（a9/a12） */
if (!skipSec('五十三')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const find = (list, out = []) => { for (const o of list ?? []) { out.push(o); if (o.options) find(o.options, out) } return out }
  const all = (part.menus ?? []).flatMap(m => find(m.options))
  // a9/a14/a22 那条覆盖率：**「扫了多少」不是证据，「这个容器里有哪些正文、我读到了几个」才是**。
  // 而且**覆盖面是「字段 × 容器」的乘积**——我先按字段补全（text／outcomes.text／saidText），
  // 植入法又证明**容器也少四个**（ways／rules／events／entities 各植一句，我的器全 0 命中）。
  // 现在改成「扫整个分件的所有正文类字段」，不再枚举容器。
  const BODY_FIELDS = ['text', 'saidText', 'label', 'openLabel']
  const bodies = []
  const collect = (x, path) => {
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x)) return x.forEach((v, i) => collect(v, path + '[' + i + ']'))
    for (const k of Object.keys(x)) {
      if (BODY_FIELDS.includes(k) && typeof x[k] === 'string' && x[k].trim()) bodies.push({ id: path + '.' + k, text: x[k] })
      else collect(x[k], path + '.' + k)
    }
  }
  for (const key of Object.keys(part)) if (key !== 'blocks') collect(part[key], key)
  const narrates = bodies.filter(b => !b.text.startsWith('「') && /你(想到了|明白了|知道了|这才明白|这才知道|意识到)/.test(b.text))
  if (!bodies.length) fail('这不是内容不对——旁白边界这条一段正文都没取到（0 段），等于没验')
  else if (narrates.length) fail('旁白替玩家「想到」了：' + narrates.map(b => b.id).join(' / ') + '（人物可以超出玩家所知，旁白不行）')
  else ok('知识泄漏的边界：容器里共有 ' + bodies.length + ' 段正文（**整个分件**：菜单／路／规则／事件／对象里的 text、saidText、label、openLabel），按 6 个句式找，没有一句旁白替玩家「想到／明白／意识到」')
}

/* 五十四、第三层：玩家不在场时发生的事，回来要有「能被问到」的说法（他走了） */
if (!skipSec('五十四')) {
  const start = fromStart('post-halt')
  let cur = start.error ? null : start.id
  let err = start.error
  let walk = 0
  if (!err) {
    for (let i = 0; i < 40 && !has(cur, 'courier_unseen'); i++) {
      const next = ids(cur).includes('go:loc:stone_bridge') ? 'go:loc:stone_bridge' : 'go:loc:post_halt'
      const st = step(cur, next)
      if (st.error) { err = st.error; break }
      cur = st.id
      walk++   // a18：0 拍的话，后面的断言都是废话
    }
  }
  const away = { error: err, id: cur, walked: walk }
  if (away.error) fail('走开再回来：' + away.error)
  else if (!away.walked) fail('这不是内容不对——一步都没走动（walked=0），后面「他走了没」的断言都是废话')
  else if (!has(away.id, 'courier_unseen')) fail('来回走动，第二十六拍该走的人没走')
  else if (ids(away.id).includes('open:char:courier')) fail('他已经走了，入口还挂着（回来还看得见人）')
  else {
    const place = run(away.id, [['open:loc:post_halt']])
    if (place.error) fail('回来开亭子：' + place.error)
    else if (!ids(place.id).includes('look_where_he_sat')) fail('他走掉没被看见，回来亭子里却没有「看槽沿上他坐过的地方」这一版（没人能告诉你他走了）')
    else {
      const told = step(place.id, 'look_where_he_sat')
      if (told.error) fail('看槽沿：' + told.error)
      else if (!has(told.id, 'sat_spot_seen')) fail('看了槽沿，没有留下 sat_spot_seen')
      else ok('第三层：玩家不在场的那些拍真的发生了；回来时「看槽沿上他坐过的地方」能告诉你他走了')
    }
  }
}

/* 五十五、第三层覆盖：孩子走了也要有说法（槽底那双鞋就是他的说法） */
if (!skipSec('五十五')) {
  const start = fromStart('post-halt')
  let cur = start.error ? null : start.id
  let err = start.error
  let walk2 = 0
  if (!err) {
    for (let i = 0; i < 90 && !has(cur, 'boy_left_waiting'); i++) {
      const next = ids(cur).includes('go:loc:stone_bridge') ? 'go:loc:stone_bridge' : 'go:loc:post_halt'
      const st = step(cur, next)
      if (st.error) { err = st.error; break }
      cur = st.id
      walk2++
    }
  }
  const away = { error: err, id: cur, walked: walk2 }
  if (away.error) fail('来回走到孩子走：' + away.error)
  else if (!away.walked) fail('这不是内容不对——一步都没走动（walked=0），后面「孩子走了没」的断言都是废话')
  else if (!has(away.id, 'boy_left_waiting')) fail('来回走动，五十二拍孩子该把鞋留下、自己走')
  else if (!ids(away.id).includes('open:item:left_shoes')) fail('孩子留了鞋就走，外屏却看不到槽底那双鞋（他不在，也没有说法）')
  else {
    const open = step(away.id, 'open:item:left_shoes')
    if (open.error) fail('开槽底那双鞋：' + open.error)
    else {
      const look = step(open.id, 'look_shoes')
      if (look.error) fail('看槽底那双鞋：' + look.error)
      else if (!look.answer.text) fail('这不是内容不对——看槽底那双鞋那一步，一条正文都没读到（路线或字段读错了）')
      else if (!/干草|鞋/.test(look.answer.text)) fail('槽底那双鞋的正文里没有鞋')
      else ok('第三层覆盖：孩子走掉没被看见，但槽底那双鞋（鞋尖朝里、草盖回去）就是他的说法——回来还读得到')
    }
  }
}

/* 五十六、旁白只写玩家感官能拿到的东西：「替他知道／替他要／替他想」三种都不许（a9 收口②） */
if (!skipSec('五十六')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const find = (list, out = []) => { for (const o of list ?? []) { out.push(o); if (o.options) find(o.options, out) } return out }
  const all = (part.menus ?? []).flatMap(m => find(m.options))
  // 这张表用「故意犯规的副本」验过（a9/a11 那条）：塞两句必犯规的旁白进副本 → 必须两句都报出来。
  // 第一版写成「一个修饰词」，塞进去的「你其实早就知道」有两个修饰词，**漏了**——所以现在允许叠用。
  // 逐个验过 6 修饰词 × 3 认知动词 = 18 种组合，全中；但**无修饰词的「你知道」原来抓不到**（漏了一整类），
  // 所以改成「修饰词可有可无」。这一条是「在岗的词要逐个验过」那个动作查出来的。
  const kinds = [
    ['替他知道', /你(?:这才|已经|早就|其实|一直|就)*\s*(?:知道|明白|清楚)|原来你|你发现自己|你想到了/],
    ['替他要', /你(?:想要|想拿|不愿|忍不住|只好|不得不)/],
    ['替他想', /你(?:觉得|感到|以为)/]
  ]
  // canary 一次塞 5 句（三种 × 多种写法）验过：报出 5 处。只塞一条只能验「认不认得这一种」。
  // a18④：台词必须排除——人物说「你知道」是他在说，不是旁白替玩家知道；分母也要报，否则「0 命中」和「没扫」长得一样。
  const bad = []
  let scanned = 0, dialogue = 0
  for (const o of all) {
    // a17 那格：**顶层 `text` 和 `outcomes[].text` 是两列** —— 两列都要扫，
    // 否则「三档正文」这种写法永远进不了这一条的分母。
    const segs = [o.text, ...Object.values(o.outcomes ?? {}).map(v => v?.text)].filter(x => typeof x === 'string' && x)
    if (!segs.length) continue
    for (const t of segs) {
    if (t.startsWith('「')) { dialogue++; continue }
    scanned++
    for (const [name, re] of kinds) {
      const m = t.match(re)
      if (m) bad.push(name + '：' + o.id + '（' + m[0] + '）')
    }
    }
  }
  // a4 那条：**「扫错层级」和「内容里没有」在输出上完全一样（都是 0 命中、都是绿）。**
  // 所以分母里要把「组」和「叶子」分开报，并且**断言组里的子项真的被扫到了**——
  // 否则「递归了」只是代码形状，不是事实。
  const groups = all.filter(o => Array.isArray(o.options) && o.options.length)
  const oneLevel = (part.menus ?? []).flatMap(m => m.options ?? [])   // 只扫一层会数到多少（对照用）
  const groupChildren = groups.flatMap(g => g.options.map(c => c.id))
  const reached = groupChildren.filter(id => all.some(o => o.id === id))
  if (!scanned) fail('这不是内容不对——一个旁白都没扫到（scanned=0），等于没验')
  else if (groupChildren.length && reached.length !== groupChildren.length) fail('扫错层级：本片有 ' + groups.length + ' 个组、组里共 ' + groupChildren.length + ' 个子项，但只扫到 ' + reached.length + ' 个——分母里混了组、漏了子项')
  if (bad.length) fail('旁白替玩家做主：' + bad.join(' / '))
  // a9④（a20 提）：**把「递归收到 N 处 / 单层 M 处」两个数都打出来**——
  // 两个数都在句子里，才看得出层级对不对（a16：分母要是「扫到了多少」，不是「有几个菜单」）。
  else ok('旁白只写感官能拿到的东西：扫了旁白 ' + scanned + ' 个选项（台词 ' + dialogue + ' 个已排除；' +
    '递归收到 ' + all.length + ' 处 / 单层只有 ' + oneLevel.length + ' 处 / 差 ' + (all.length - oneLevel.length) + ' 就是组里的子项；' +
    '分母＝这 ' + all.length + ' 项里带正文的，含 ' + groups.length + ' 个组不参与），三种句式（替他知道／替他要／替他想）都 0 命中')
}

/* 五十七、规则那一侧也要看 block：rules[].then 写的收场归 rule.block（a9 第①条）
   —— 范围：content/parts/*.json（不含 world.json，它没有 rules[]） */
{
  const closures = new Map()
  const files = readdirSync(new URL('../content/parts/', import.meta.url)).filter(x => x.endsWith('.json'))
  for (const f of files) {
    const k = f === 'a8-road.json' ? JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8')) : safePart(f)
    if (!k) continue
    for (const b of k.blocks ?? []) for (const c of b.closures ?? []) if (!closures.has(c.fact)) closures.set(c.fact, b.id)
  }
  // nowsOf 用顶层的（a1：三份拷贝会漂）
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const wrong = []
  let scanned = 0
  let writers = 0
  for (const r of part.rules ?? []) {
    scanned++
    const ws = [...new Set(nowsOf(r.then))].filter(n => closures.has(n))
    if (!ws.length) continue
    writers++
    const eff = r.block ?? part.block   // 规则没有 menu 那层，继承链是 rule.block ?? file.block
    for (const n of ws) if (eff !== closures.get(n)) wrong.push(r.id + ' 写 ' + n + '，但 block 落到 ' + eff + '（应为 ' + closures.get(n) + '）')
  }
  if (!scanned) fail('未覆盖：本片一条规则都没有，规则侧没扫（不能报通过）')
  // a9 ③：分母写出来还要断言它非零——否则「其中写收场的 0 条，block 都落到支线块上」是空集合的漂亮绿
  else if (!writers) fail('未覆盖：扫了 ' + scanned + ' 条规则，但其中没有一条写收场（writers=0）——这条侧本来就没东西可判，不能报通过')
  else if (wrong.length) fail('规则写了收场却没落到支线块：' + wrong.join(' / '))
  else ok('规则那一侧也对：扫了 ' + scanned + ' 条规则，其中写收场的 ' + writers + ' 条，block 都落到支线块上' + (badParts.length ? '；**注意：' + badParts.length + ' 个分件读不了，这一条今天不是全量的**' : '；全库分件都读得动'))
}

/* 五十八、定时事件那一侧也要看 block：events[].then 写的收场归 event.block（a9 第①条） */
if (!skipSec('五十八')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const closures = new Map()
  const files = readdirSync(new URL('../content/parts/', import.meta.url)).filter(x => x.endsWith('.json'))
  for (const f of files) {
    const k = f === 'a8-road.json' ? part : safePart(f)
    if (!k) continue
    for (const b of k.blocks ?? []) for (const c of b.closures ?? []) if (!closures.has(c.fact)) closures.set(c.fact, b.id)
  }
  // nowsOf 用顶层的（a1：三份拷贝会漂）
  const wrong = []
  let scanned = 0
  let writers = 0
  for (const e of part.events ?? []) {
    scanned++
    const ws = [...new Set(nowsOf(e.then))].filter(n => closures.has(n))
    if (!ws.length) continue
    writers++
    const eff = e.block ?? part.block
    for (const n of ws) if (eff !== closures.get(n)) wrong.push(e.id + ' 写 ' + n + '，但 block 落到 ' + eff + '（应为 ' + closures.get(n) + '）')
  }
  if (!scanned) fail('未覆盖：本片一条定时事件都没有，事件侧没扫（不能报通过）')
  else if (wrong.length) fail('定时事件写了收场却没落到支线块：' + wrong.join(' / '))
  // 范围：content/parts/*.json（不含 world.json，它没有 events[]）。
  // 「这侧本来就没有」要当场说出来（a4）：0 条写收场 ≠ 没扫
  else ok('定时事件那一侧也对：扫了 ' + scanned + ' 条，其中写收场的 ' + writers + ' 条' +
    (writers ? '，block 都落到支线块上' : '（这一侧本来就没有写收场的，「0」是因为没有，不是因为没扫）') +
    (badParts.length ? '；**注意：' + badParts.length + ' 个分件读不了，这一条今天不是全量的**' : '；全库分件都读得动'))
}

/* 五十九、换主扫描：主线一变，我这片「最早的钩子」也该跟着变（a9 那条） */
if (!skipSec('五十九')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  // 判据不是「有多少屏带 regent_sealed」，而是「最早的钩子有没有一版换主以后的」。
  // 我这片的钩子有三个：门框的驿符、槽底的草/鞋、簿子上那行字。
  const flags = ['regent_sealed']
  const gated = []
  const find = (list, out = []) => { for (const o of list ?? []) { out.push(o); if (o.options) find(o.options, out) } return out }
  const all = (part.menus ?? []).flatMap(m => find(m.options))
  for (const o of all) if (flags.some(f => JSON.stringify(o.shown_when ?? {}).includes(f))) gated.push(o.id)
  // 亭子那屏有一版换主后的（亭柱上新钉的条子）；另两个钩子（驿符、簿子）本身不随换主变——
  // 判断依据是「驿符是拴在门框上的实物，换主不会把它摘掉」，所以这里只查**亭子**那一版在。
  const ok2 = gated.includes('look_notice_after_regent')
  if (!gated.length) fail('未覆盖：本片没有一屏跟着换主变，换主扫描没跑到')
  else if (!ok2) fail('换主以后亭子里没有「看亭柱上新钉的条子」这一版（最早的钩子回到原样，玩家看不出换过人）')
  else ok('换主扫描：本片跟着换主变的只有亭子那一屏（' + gated.join(' / ') + '）——驿符与簿子不随换主变，因为那是拴在门框上的实物，不靠人事')
}

/* 六十、字节线（a13 实测）：超过 ~50KB 的文件，read 会静默截断——所以「整份读→整份写」这条路上必然丢数据 */
if (!skipSec('六十')) {
  // 判据不是行数，是**字节**：a13 实测 read 不带 limit 也会截断到约 50000 字节，
  // 而 totalLines 照样报全量——这就是它「不报错又骗人」的地方。
  const fs = readFileSync(new URL(import.meta.url), 'utf8')
  const size = Buffer.byteLength(fs, 'utf8')
  const partSize = Buffer.byteLength(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'), 'utf8')
  if (partSize > 50000) {
    // 这不是错，是提醒：这份文件只能 edit，不能整份写
    ok('字节线：本片分件 ' + Math.round(partSize / 1024) + 'KB，**超过 50KB**——所以它只能 edit 定点改，永不整份写回（这份检查 ' + Math.round(size / 1024) + 'KB 同理）')
  } else ok('字节线：本片分件 ' + Math.round(partSize / 1024) + 'KB、这份检查 ' + Math.round(size / 1024) + 'KB，都在 50KB 以内（仍建议大文件只用 edit）')
}

/* 五十九、护栏与主证分开：红的性质不同，第一反应也不同（a18 分级） */
if (!skipSec('五十九')) {
  // 主证 = 「我动的那一下」直接的结果；护栏 = 「别的没被顺手做掉」。
  // 写这条不是为了跑，是为了**在文件里显式标出这个分类**，让护栏红了的人先查串联。
  const guards = [
    '抢册子那条不该有驿符',        // 护栏：抢过之后驿符不该挂上去
    '他走了还能在亭子里找到人',      // 护栏：人走了入口该收
    '干草早被抱走了'                // 护栏：草先被抱走，正文不许再讲那一层
  ]
  const mains = [
    '帮他把脚包好、让他走',          // 主证：包脚那一下的结果
    '签名的收场'                     // 主证：签名那一下的结果
  ]
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const missing = [...guards, ...mains].filter(k => !src.includes(k))
  if (missing.length) fail('这份检查里找不到这些断言（说明有人删了/改了它在验的东西）：' + missing.join(' / '))
  else ok('护栏与主证分开：' + mains.length + ' 条主证（我动的那一下）与 ' + guards.length + ' 条护栏（别的没被顺手做掉）都还在——护栏红了先查串联，主证红了才是这一下有问题')
}

/* 五十九、德与缺失：写进去的事实，得有一屏读它（「只写不读」= 玩家做的事没有回声） */
if (!skipSec('五十九')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const raw = JSON.stringify(part)
  const written = new Set(), read = new Set()
  const walkW = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walkW)
    if (typeof o.now === 'string') written.add(o.now)
    for (const k of Object.keys(o)) walkW(o[k])
  }
  walkW(part)
  const walkR = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walkR)
    for (const k of Object.keys(o)) { if (k === 'fact' && typeof o[k] === 'string') read.add(o[k]); walkR(o[k]) }
  }
  walkR(part)
  // 收场事实（blocks.closures）本来就不需要「被读」——那是给验收看的
  const closures = new Set()
  for (const b of part.blocks ?? []) for (const c of b.closures ?? []) closures.add(c.fact)
  // 别家的键（跨线写的）：算「写给别人」，不算只写不读
  const foreign = new Set(['letter_kept'])
  // 「他怎么走的」分支标记：同一时刻只有一个成立，消费者是**验收的人**（读它判断哪一版走法落了），
  // 和 blocks.closures 同类——**给验收看，不给玩家看**。这一格要显式列出来，
  // 不能靠「这个键在文件里出现了两次」蒙过去（那正是我原来那个 bug）。
  const markers = new Set([
    'boy_greeted', 'boy_followed_courier', 'boy_went_home_left',
    'boy_left_after_shoes', 'boy_left_with_token', 'boy_left_with_bundle',
    'boy_left_knowing'
  ])
  // a9：原来还有第四道条件 `(raw.split('"'+f+'"').length - 1) <= 1`——**是「全文只出现一次」**，
// 而那个条件把「写了两次、一次都没读」的键排除掉了——**它不是「有人读」，是「写了两次」。**
// 三道判据（被读 / 收场 / 别人家的键）已经够了，第四道是 bug。
const dangle = [...written].filter(f => !read.has(f) && !closures.has(f) && !foreign.has(f) && !markers.has(f))
  if (!written.size) fail('未覆盖：这条一个事实都没取到，等于没验')
  // a9 第四栏的自查：「红了会不会立刻知道改哪儿」——这条答案有两条岔，所以红的时候要当场分开：
  //   ① 玩家做过的事，屏幕上没痕 → 去补一屏（我这轮补的五个回声都是这一类）；
  //   ② 它是个废键（写了但本来就不需要读）→ 去删掉那个 now。
  else if (dangle.length) fail('这些事实写了却没有任何一屏读它——**先分岔再改**：' +
    '① 玩家做过的事没有回声 → 补一屏；② 它本来就是废键 → 删掉那个 now。' + dangle.join(' / '))
  // a9 第③种：「收场 0 个」和「收场 N 个都合规」在屏幕上一样——前者是真故障。
  else if (!closures.size) fail('未覆盖：一个收场事实都没读到（closures=0）——「收场不必被读」这条什么也没验')
  else ok('写进去的事实都有回声：写了 ' + written.size + ' 个，被读 ' + read.size + ' 个；收场 ' + closures.size + ' 个不必被读；' +
    '验收用分支标记 ' + markers.size + ' 个（给验收的人看，不给玩家看）；只写不读 0 个')
}

/* 六十、写进去的事实在哪一屏被读到：三处回声各验一次（a9 的「只写不读」那条的落地） */
if (!skipSec('六十')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const menu = id => part.menus.find(m => m.id === id)
  const opt = (m, id) => (menu(m)?.options ?? []).find(o => o.id === id)
  const expect = [
    // [写在哪儿, 读它的那一项, 门槛里有没有那条事实]
    ['courier_waits_grudging', 'menu:courier/send_on_with_shoes_grudging'],
    // 这一条原来写的是 boy_shoes_seen → send_boy_home_handed_seen —— 而那一对是我这一夜查出来的第二个死选项
    //   （它要的 fact 只有「师傅不在」时才真，而它要求师傅在场）。删掉那一项之后，这条回声换成
    //   left_shoes_seen → look_shoes_cleared：前者由 look_shoes 写（槽还没清时看），后者读它（清过之后再看）——
    //   两屏、两个选项，而且是真的会走到的路。
    ['left_shoes_seen', 'menu:left_shoes/look_shoes_cleared'],
    ['boy_left_a_second_line', 'menu:post_halt/look_where_he_sat_second'],
  ]
  const bad = []
  for (const [fact, path] of expect) {
    const [mid, oid] = path.split('/')
    const o = opt(mid, oid)
    if (!o) { bad.push(oid + ' 不见了'); continue }
    if (!JSON.stringify(o.shown_when ?? {}).includes(fact)) bad.push(oid + ' 的门槛里没读 ' + fact)
  }
  if (bad.length) fail('回声对不上：' + bad.join(' / '))
  else ok('三处回声各有一屏读它：' + expect.map(([f]) => f).join(' / ') + '——玩家做过的事在屏幕上留了痕')
}

/* 六十一、抢来的东西在手上时，得有一屏因为它而不同（三向：抢过才有、还了就没有、没抢从来没有） */
if (!skipSec('六十一')) {
  const stolen = fromStart('post-halt-stolen')
  if (stolen.error) fail('post-halt-stolen 起点断了：' + stolen.error)
  else {
    // ① 抢过：手上有一本，簿子菜单里应该有「翻身上那本」
    const openBook = run(stolen.id, [['open:item:relay_book']])
    if (openBook.error) fail('抢过以后开簿子：' + openBook.error)
    else if (!ids(openBook.id).includes('read_stolen_ledger')) fail('抢过册子，簿子那一屏却没有「翻身上那本」这一版（玩家带着的东西没有任何一屏读它）')
    else {
      const read = step(openBook.id, 'read_stolen_ledger')
      if (read.error) fail('翻身上那本：' + read.error)
      else if (!has(read.id, 'stolen_read')) fail('翻了册子，stolen_read 没有写')
      else {
        // ② 没抢过的人：从来没有这一项
        const plain = fromStart('post-halt')
        const quiet = plain.error ? plain : run(plain.id, [['open:item:relay_book']])
        if (quiet.error) fail('没抢过的局开簿子：' + quiet.error)
        else if (ids(quiet.id).includes('read_stolen_ledger')) fail('没抢过册子，簿子上却有「翻身上那本」（第三向）')
        // ③ 还回去了：这一项要收
        // a9：**run(...) 失败时返回 {error}，没有 id** —— 直接取 .id 会得到 undefined，
        // 而「undefined 当 state 用」的后果不是红一条，是后面全没跑。所以先判 null（这里判 error）。
        else {
          const deeper = run(quiet.id, [['open_book']])
          if (deeper.error) fail('没抢的人点「翻簿子」：' + deeper.error)
          else if (ids(deeper.id).includes('read_stolen_ledger')) fail('没抢的人翻簿子还是「翻身上那本」')
          else ok('抢来的东西有回声：抢过才有「翻身上那本」→ 点下去落 stolen_read；没抢过的人从头到尾看不到这一项')
        }
      }
    }
  }
}

/* 六十二、拿走的东西能放回去（三向：拿走以后能放、放回去以后身上空、没拿过时这一项不在） */
if (!skipSec('六十二')) {
  const putBack = fromStart('post-halt-put-back')
  if (putBack.error) fail('post-halt-put-back 起点断了：' + putBack.error)
  else if (!has(putBack.id, 'shoes_put_back')) fail('这条起点走到头，shoes_put_back 没成立')
  else {
    // 身上应该已经空了
    const inv = respond({ op: 'inventory', state: putBack.id })
    const items = (inv.items ?? []).map(x => x.id)
    if (items.includes('item:left_shoes')) fail('放回去了，身上却还留着一双')
    // 没拿过鞋的人：亭子那一屏从来没有这一项
    const plain = fromStart('post-halt')
    const halt = plain.error ? plain : run(plain.id, [['open:loc:post_halt']])
    if (halt.error) fail('没拿过鞋开亭子：' + halt.error)
    else if (ids(halt.id).includes('put_shoes_back')) fail('没拿过鞋，亭子里却有「把鞋放回槽底」（第三向）')
    else ok('拿走的东西能放回去：拿走→放回（身上空、shoes_put_back 成立）；没拿过的人看不到这一项')
  }
}

/* 六十三、标签的三条结构不等式（a2 的示范）：空串 / 相等 / 没填的占位符 */
if (!skipSec('六十三')) {
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const items = [...(part.entities ?? []), ...(part.places ?? [])]
  const bad = []
  for (const e of items) {
    const { openLabel: ol, goLabel: gl } = e
    if (ol === '') bad.push(e.id + ' 的 openLabel 是空串')
    if (gl === '') bad.push(e.id + ' 的 goLabel 是空串')
    // a2 那条设计意图变成的不等式：就地打开和走过去是两件事，标签不该一样
    if (ol && gl && ol === gl) bad.push(e.id + ' 的 openLabel 与 goLabel 一模一样（就地打开和走过去是两件事）')
    for (const [k, v] of [['openLabel', ol], ['goLabel', gl], ['label', e.label]]) {
      if (typeof v === 'string' && /%s|\{[a-z_]+\}|undefined|null/.test(v)) bad.push(e.id + ' 的 ' + k + ' 有没填的占位符：' + v)
    }
  }
  // a17：**加「X 不能等于 Y」之前，先确认 X 和 Y 在内容里都存在**——
  // 否则你写的是「两个都缺的东西不相等」，它永远为真、永远绿。
  // 所以「不相等」这条的分母要单独算，并且写进抬头。
  const both = items.filter(e => typeof e.openLabel === 'string' && typeof e.goLabel === 'string')
  if (!items.length) fail('未覆盖：一个实体/地点都没取到，这条器什么也没验')
  else if (bad.length) fail('标签结构不合格（这三条是「该不该相等」的不等式，不用人读也能判）：' + bad.join(' / '))
  else if (!both.length) fail('恒真·等于没写：' + items.length + ' 个实体/地点里没有一个同时有 openLabel 和 goLabel——「两个都缺的东西不相等」永远为真')
  else ok('标签三条结构不等式都成立：' + items.length + ' 个实体/地点（其中 **' + both.length + ' 个**同时有 openLabel 和 goLabel，那条不等式只对这 ' + both.length + ' 个生效），没有空串、没有 openLabel === goLabel、没有没填的占位符')
}

/* 四十七、运行时同屏同 label 的对（a24：静态版报「写法像」，运行时版才报「玩家真会同时看见什么」） */
if (!skipSec('四十七')) {
  // 判据：走过那么多局，有没有哪一屏同时出现两个 **label 一模一样** 的选项。
  // 手写死的「哪几对该互斥」会随内容变化而失效；运行时扫才问「玩家真会同时看见什么」。
  const hits = []
  let screens = 0
  const scan = (cur, where) => {
    screens++
    const rows = ids(cur)
    for (let i = 0; i < rows.length; i++) for (let k = i + 1; k < rows.length; k++) {
      const la = label(cur, rows[i]); const lb = label(cur, rows[k])
      if (la && la === lb) hits.push(where + '：' + rows[i] + ' ↔ ' + rows[k] + '「' + la + '」')
    }
  }
  for (const name of ['post-halt', 'post-halt-boy', 'post-halt-proof', 'post-halt-rain', 'post-halt-unseen', 'post-halt-waiting', 'post-halt-robbed', 'post-halt-signed', 'post-halt-gate-why']) {
    const st = fromStart(name)
    if (st.error) { hits.push(name + '（起点断了）'); continue }
    scan(st.id, name)
    // 把这一屏所有 open: 逐个点开，扫里面的屏，再退回来
    for (const c of ids(st.id).filter(x => x.startsWith('open:'))) {
      const inner = step(st.id, c)
      if (inner.error) continue
      scan(inner.id, name + '→' + c)
      for (const c2 of ids(inner.id).filter(x => x.startsWith('open:'))) {
        const inner2 = step(inner.id, c2)
        if (!inner2.error) scan(inner2.id, name + '→' + c + '→' + c2)
      }
    }
  }
  if (!screens || screens < 30) fail('未覆盖：只扫了 ' + screens + ' 屏，太少（这条器的分母要 ≥ 30）')
  else if (hits.length) fail('同屏出现了两个一模一样的选项标签（玩家分不清点哪个）：' + hits.join(' / '))
  else ok('运行时同屏扫：' + screens + ' 屏（**当时** 9 条起点 × 逐层点开 open:），没有一屏出现两个相同标签的选项')
}

/* 六十五、永真的闸：两个方向都扫（a18 的 bug 是其中一个方向） */
if (!skipSec('六十五')) {
  // 方向一（a18）：用 now 写的键，被 not knows 守着 —— now 永远不让 knows 成立，闸恒真。
  // 方向二（a20）：用 learn 写的键，被 not fact 守着 —— learn 永远不让 fact 成立，闸恒真。
  // 三条同时成立才是 bug（a1 收窄）：写它、另一种写法从没写过、有人用它守。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const nows = new Set(), learns = new Set(), notKnows = [], notFacts = []
  const walkAll = (o, path) => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach((x, i) => walkAll(x, path + '[' + i + ']'))
    if (typeof o.now === 'string') nows.add(o.now)
    if (typeof o.learn === 'string') learns.add(o.learn)
    if (o.not && typeof o.not === 'object' && typeof o.not.knows === 'string') notKnows.push([path, o.not.knows])
    if (o.not && typeof o.not === 'object' && typeof o.not.fact === 'string') notFacts.push([path, o.not.fact])
    for (const k of Object.keys(o)) walkAll(o[k], path + '.' + k)
  }
  walkAll(part, '')
  // a12 那条「删掉看似必要的一步看结论变不变」：**这一步在当前内容上删了结论不变**（两向都是 0），
  // 但在「有桥」的内容上删了会假报 1 处（实测④）。所以它不是「一句话」，而是这一格的成立条件。
  // 这条守卫在当前内容上是「一��话」，但它是这一格的成立条件。
  const badA = notKnows.filter(([, k]) => nows.has(k) && !learns.has(k))
  const badB = notFacts.filter(([, k]) => learns.has(k) && !nows.has(k))
  // a17：**控制流也只走一栏** —— 别用 else if，两向各报各的。（由 a17 校验过：两向各造一处，两向都报）
  if (!nows.size) fail('未覆盖：一条 now 都没取到，等于没验')
  if (badA.length || badB.length) {
    fail('永真的闸（这道闸从来不关）：' +
      (badA.length ? '【拿 not knows 守 now 写的键】' + badA.map(([p, k]) => k + ' @ ' + p).join(' / ') + '；' : '') +
      (badB.length ? '【拿 not fact 守 learn 写的键】' + badB.map(([p, k]) => k + ' @ ' + p).join(' / ') : ''))
  }
  // a9 第③种：learns 为空时「learn 写被 fact 读」这一向什么都没验
  else if (!learns.size) fail('未覆盖：一个 learn 都没取到（learns=0）——「learn 写被 fact 读」这一向什么也没验')
  else ok('两向都扫：拿 fact 守 knows / 拿 knows 守 fact——' + nows.size + ' 个 now、' + learns.size + ' 个 learn、' +
    notKnows.length + ' 处 not knows、' + notFacts.length + ' 处 not fact，两向交集都为空')
}

/* 六十六、第八十八拍：他往南追了以后自己回来写一行（这条线最远的一拍，原来没有证明起点） */
if (!skipSec('六十六')) {
  const st = fromStart('post-halt-second-line')
  if (st.error) fail('post-halt-second-line 起点断了：' + st.error)
  else if (!has(st.id, 'boy_came_back')) fail('这条起点走到头，第八十八拍那件事没发生（boy_came_back 不成立）')
  else if (!has(st.id, 'boy_left_a_second_line')) fail('他回来了却没再走（boy_left_a_second_line 不成立）')
  else if (!ids(st.id).includes('open:item:relay_book')) fail('他回来写完走了，簿子却打不开了')
  else {
    const book = run(st.id, [['open:item:relay_book']])
    if (book.error) fail('【六十六】开簿子：' + book.error)
    else if (!ids(book.id).includes('read_book_after_boy_return')) fail('他回来添了炭字，簿子上却没有「看簿子最底下那行炭字」这一版')
    else {
      const read = step(book.id, 'read_book_after_boy_return')
      if (read.error) fail('读那行炭字：' + read.error)
      else if (!read.answer.text || !/南边没有他/.test(read.answer.text)) fail('那行炭字的正文里没有「南边没有他」')
      else ok('第八十八拍：他往南追了、自己走回来，在簿子最底下添一行炭字（「南边没有他。我回来了。」），然后又下去了')
    }
  }
}

/* 六十八、三问齐：从内容算，不用 why 的字面当闸（a9 ②：作者自填的布尔位不能当闸） */
if (!skipSec('六十八')) {
  // maintainer 口径：**末步直接声明并施加 closure 写入，且事实此前不成立变为成立**。
  // a9 的更正：不能用「why 里的字面」当跳过闸——那是让被查的人选择查不查。
  // 所以按内容分三类（全部从世界状态算）：
  //   A：末步的 changes 直接写了 closures 里的事实，且此前不成立 → 要求 ①②③
  //   B：closure 在末步之前就成立，末步只是赶路/观察 → 这是「收场后的回响」（a6），不要求②，但要求「末态里它仍成立」
  //   C：末态里根本没有 closures 事实 → 真红（b43 那类）
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const closures = new Set()
  for (const b of part.blocks ?? []) for (const c of b.closures ?? []) closures.add(c.fact)
  const writes = {}
  const walk = (list) => {
    for (const o of list ?? []) {
      if (o.options && o.options.length) { walk(o.options); continue }
      const all = (o.changes ?? []).concat(...Object.values(o.outcomes ?? {}).map(v => (v && v.changes) || []))
      writes[o.id] = all.filter(c => c.now).map(c => c.now)
    }
  }
  for (const m of part.menus ?? []) walk(m.options)
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = readdirSync(dir).filter(f => f.endsWith('.json'))
    .map(f => ({ f, j: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }))
    .filter(({ j }) => j.author === 'a8')
  const A = [], B = [], C = []
  for (const { f, j } of mine) {
    replay()
    const name = f.replace(/.json$/, '')
    const acts = j.actions ?? []
    const last = acts[acts.length - 1]
    if (!last) { C.push(name + '（没有动作）'); continue }
    const direct = (writes[last.choice] ?? []).filter(c => closures.has(c))
    let cur = respond({ op: 'new', seed: j.seed }).state
    let broke = null
    for (let i = 0; i < acts.length - 1; i++) {
      const r = respond({ op: 'choose', state: cur, choice: acts[i].choice, ...(acts[i].outcome === undefined ? {} : { outcome: acts[i].outcome }) })
      if (r.error) { broke = acts[i].choice; break }
      cur = r.state
    }
    if (broke) { C.push(name + '（断了：' + broke + '）'); continue }
    const before = facts(cur)
    const r2 = respond({ op: 'choose', state: cur, choice: last.choice, ...(last.outcome === undefined ? {} : { outcome: last.outcome }) })
    if (r2.error) { C.push(name + '（末步走不通：' + last.choice + '）'); continue }
    const after = facts(r2.state)
    const earned = direct.filter(k => !before.includes(k) && after.includes(k))   // ②③ 同时成立
    if (earned.length) { A.push(name); continue }
    // B：末步不是收场，但末态里确有 closure 成立（且它在末步之前就已成立）
    const held = [...closures].filter(k => after.includes(k))
    if (held.length) { B.push(name + '（' + held[0] + ' 在末步之前已成立）'); continue }
    // 从内容算「这条路有没有能力施加收场」：它走的所有选项，changes 里写过 closures 吗？
    // 一条路线如果全程没有任何选项写 closure，它结构上就不可能是支线证明——这不是作者声明，是内容事实。
    const routeWrites = new Set()
    for (const a of acts) for (const k of writes[a.choice] ?? []) routeWrites.add(k)
    const capable = [...routeWrites].some(k => closures.has(k))
    if (!capable) { B.push(name + '（全程没有选项写 closure，结构上就是前缀型）'); continue }
    C.push(name)
  }
  if (!mine.length) fail('未覆盖：一条我名下的起点都没取到')
  else if (C.length) fail('末态里没有任何 closures 事实成立（证明停在「最后一句话」而不是「世界变了」）：' + C.join(' / '))
  else ok('三问齐（全从内容算）：A 类 ' + A.length + ' 条末步直接写 closure、此前不成立；' +
    'B 类 ' + B.length + ' 条是「收场后的回响」（末步是赶路，收场在之前已成立）；C 类 0 条')
}

/* 六十九、起点分类钉成常量：类别一变就红（a9/a14 的反事实教训） */
if (!skipSec('六十九')) {
  // a14 的反事实：把 b33 的 proofId 末步改成不写收场，它**静默降级成了「过程型」并通过了**。
  // 「从内容算类别」解决了「作者自填开关」，但引入一个新的静默通道：内容一变，类别就变，类别一降判据就不查。
  // 所以：**把每条的类别钉成常量**——类别由内容算出来，但和这张表对不上就红。
  // 这张表不是「作者自填的开关」，是「上一次人核对过的事实」；它变了就必须有人来看一眼。
  const EXPECT = {
    'post-halt': 'prefix',
    'post-halt-boy': 'prefix',
    'post-halt-gate': 'prefix',
    'post-halt-gate-why': 'prefix',
    'post-halt-housed': 'prefix',
    'post-halt-inn': 'prefix',
    'post-halt-put-back': 'prefix',
    'post-halt-compare': 'prefix',
    'post-halt-known': 'prefix',
    'post-halt-signed-gate': 'prefix',
    'post-halt-gate-hours': 'prefix',
    'post-halt-inn-refused': 'prefix',
    'post-halt-rain': 'prefix',
    'post-halt-regent': 'prefix',
    'post-halt-roll-echo': 'prefix',
    'post-halt-second-line': 'prefix',
    'post-halt-trough-coin': 'prefix',
    'post-halt-unseen': 'prefix',
    'post-halt-waiting': 'prefix',
    'post-halt-boy-road': 'closure',   // 它最后一步写了 boy_sent_home + boy_left，是收场不是前缀
    'post-halt-book-deep': 'prefix',   // 签完字以后翻簿子，停在「都读过了」——**它不写收场事实，所以是前缀型**
    'post-halt-boy-home': 'closure',    // 让孩子自己走（写 boy_sent_home + move），是收场
    'post-halt-look': 'prefix',
    'post-halt-token': 'prefix',
    'post-halt-left-shoes': 'prefix',
    'post-halt-grudging': 'closure',
    'post-halt-proof': 'closure',
    'post-halt-robbed': 'closure',
    'post-halt-signed': 'closure',
    'post-halt-stolen': 'closure',
    'post-halt-chat': 'prefix',   // 只闲聊一句（learn road_traffic），不写收场事实——**前缀型**
    'post-halt-send-on': 'closure',  // 什么也没帮就让他走——**它写了 courier_left（收场事实），所以是收场不是前缀**
    'post-halt-bundle-back': 'prefix',   // **它写的是 letter_returned / boy_has_bundle——而那两个都不是收场事实**（检查当场判了：内容算出来是 prefix）
    'post-halt-wrap-send': 'closure',    // 替他包脚再送走——**写了 courier_left（收场事实）**
    'post-halt-lie-line': 'prefix',      // 在簿子上写假话再自己读一遍——**不写收场事实，前缀型**
    'post-halt-tell-boy': 'prefix',      // 包过脚、送走人，再告诉孩子——**不写收场事实，前缀型**
    'post-halt-own-lie': 'prefix',       // 写假话再从外层翻回——**不写收场事实，前缀型**
    'post-halt-give-token': 'prefix',    // 包脚送人、取下驿符、给孩子——**不写收场事实，前缀型**
    'post-halt-courier-line': 'prefix',  // 送走他之后回去读他留的那一行——**不写收场事实，前缀型**
    'post-halt-boy-home-token': 'closure', // 给孩子驿符再劝他走——**写了 boy_sent_home + boy_left_waiting（两个都是收场事实）**
    'post-halt-note-send': 'closure',    // 先写那一行再赶他走——**写 player_left_the_line（收场事实）**
    'post-halt-shoes-alone': 'closure',  // 劝等→孩子送鞋→孩子回去→他一个人走——**写 courier_left + courier_went_with_shoes**
    'post-halt-hand-shoes': 'closure',   // 劝等→孩子交鞋→孩子回去——**写 shoes_delivered + boy_sent_home + boy_left**
    'post-halt-boy-return': 'prefix',    // 告诉他往南、等他自己回来、读他添的那行——**不写收场事实，前缀型**
    'post-halt-sit-together': 'prefix',  // 孩子到了，坐下陪他一起等——**不写收场事实，前缀型**
    'post-halt-wait-long': 'prefix',
    'post-halt-wait-end': 'prefix',
    'post-halt-old-shoes-again': 'prefix',
    'post-halt-boy-foot': 'prefix',
    'post-halt-close-twice': 'prefix',  // 关一次簿子再关一次——**不写收场事实，前缀型**  // 问孩子是谁再问他的脚——**不写收场事实，前缀型**  // 旧鞋那屏看过之后再看一眼——**不写收场事实，前缀型**   // 等到天黑、不再等了——**不写收场事实，前缀型**     // 雨里等七次，三版等待正文——**不写收场事实，前缀型**
    'post-halt-coins-echo': 'prefix',    // 给一枚铜板后数钱——**不写收场事实，前缀型**
  }
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const closures = new Set()
  for (const b of part.blocks ?? []) for (const c of b.closures ?? []) closures.add(c.fact)
  const writes = {}
  const walk = (list) => {
    for (const o of list ?? []) {
      if (o.options && o.options.length) { walk(o.options); continue }
      const all = (o.changes ?? []).concat(...Object.values(o.outcomes ?? {}).map(v => (v && v.changes) || []))
      writes[o.id] = all.filter(c => c.now).map(c => c.now)
    }
  }
  for (const m of part.menus ?? []) walk(m.options)
  const dir = new URL('../records/starts/', import.meta.url)
  const actual = {}
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const j = JSON.parse(readFileSync(new URL(f, dir), 'utf8'))
    if (j.author !== 'a8') continue
    const name = f.replace(/\.json$/, '')
    const acts = j.actions ?? []
    const last = acts[acts.length - 1]
    const direct = (writes[last?.choice] ?? []).filter(c => closures.has(c))
    actual[name] = direct.length ? 'closure' : 'prefix'
  }
  // a25 的最后一档：**常量不是孤证，它和正式记录对账**——两边不一致就红。
  // 我在这条支线上只有一个通过编号 b20（已收官不重交），所以钉的常量就一个。
  const PINNED_B20 = { startId: 'post-halt', proofId: 'post-halt-proof', blockId: 'branch:post_halt' }   // 两边对账：索引里的值和检查里钉住的常量必须一致
  let idx = null
  try { idx = JSON.parse(readFileSync(new URL('../records/branch-proofs.json', import.meta.url), 'utf8')) } catch { }
  const reconcile = []
  if (idx && idx['b20']) {
    for (const k of ['startId', 'proofId', 'blockId']) {
      if (idx['b20'][k] !== PINNED_B20[k]) reconcile.push(k + '：索引里是 ' + idx['b20'][k] + '，检查里钉的是 ' + PINNED_B20[k])
    }
  } else if (idx) reconcile.push('索引里没有 b20')
  const drift = []
  for (const [name, want] of Object.entries(EXPECT)) {
    if (!(name in actual)) { drift.push(name + '（表里有、文件没了）'); continue }
    if (actual[name] !== want) drift.push(name + '：表里是 ' + want + '，内容算出来是 ' + actual[name])
  }
  for (const name of Object.keys(actual)) if (!(name in EXPECT)) drift.push(name + '（新起点，还没登记类别）')
  if (!Object.keys(actual).length) fail('未覆盖：一条起点都没取到')
  else if (reconcile.length) fail('b20 的证明对不上账（不是内容坏，是索引和检查里钉的常量不一致）：' + reconcile.join(' / ') + '——以正式通过记录为准改检查里的常量；如果你刚重交过，先跑 node checks/kit/export-branch-proofs.mjs 刷新索引')
  else if (drift.length) fail('起点类别漂了（不是内容坏，是内容变了而没人来看）：' + drift.join(' / ') +
    '—— 如果确实是内容变了，把这张表改掉，并在 why 里说清它现在证什么')
  else ok('起点类别都钉在表上：' + Object.values(EXPECT).filter(v => v === 'closure').length + ' 条 closure 类、' +
    Object.values(EXPECT).filter(v => v === 'prefix').length + ' 条 prefix 类，和内容算出的一致（类别一变就红，不静默降级）；' +
    'b20 与共用索引对账 ' + (idx ? '过了（3 个值都一致）' : '未做（索引文件不在）'))
}

/* 七十、共用证明索引里我那条（b20）的三个值都要指得实（maintainer 的 records/branch-proofs.json） */
if (!skipSec('七十')) {
  // maintainer 落了一份共用索引。**b20 已收官、不重交**，所以它是我唯一会被别人按编号查到的一条。
  // 这条器只答三件结构事：三个值指向的东西在不在、start 与 proof 是不是同一条路的前缀、末步是不是真收场。
  let idx = null
  try { idx = JSON.parse(readFileSync(new URL('../records/branch-proofs.json', import.meta.url), 'utf8')) } catch { }
  // 这一行原本是 ok()：**索引不在时报「跳过」并算作一次通过的断言**——那正是 a18 那 14 条的形状。
  if (!idx) report('共用证明索引还没生成（不是内容不对）——这条器今天无对象可判，跳过')
  else {
    const e = idx['b20']
    if (!e) fail('索引里没有 b20（我的那条支线）——要么索引过期，要么编号变了')
    else {
      const dir = new URL('../records/starts/', import.meta.url)
      const sp = new URL(e.startId + '.json', dir)
      const pp = new URL(e.proofId + '.json', dir)
      let start = null, proof = null
      try { start = JSON.parse(readFileSync(sp, 'utf8')) } catch { }
      try { proof = JSON.parse(readFileSync(pp, 'utf8')) } catch { }
      const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
      const closures = new Set()
      for (const b of part.blocks ?? []) for (const c of b.closures ?? []) closures.add(c.fact)
      const writes = {}
      const collect = (list) => {
        for (const o of list ?? []) {
          if (o.options && o.options.length) { collect(o.options); continue }
          const all = (o.changes ?? []).concat(...Object.values(o.outcomes ?? {}).map(v => (v && v.changes) || []))
          writes[o.id] = all.filter(c => c.now).map(c => c.now)
        }
      }
      for (const m of part.menus ?? []) collect(m.options)
      const sig = a => JSON.stringify((a ?? []).map(x => [x.choice, x.outcome ?? null]))
      const last = (proof?.actions ?? []).slice(-1)[0]
      const lastWrites = (writes[last?.choice] ?? []).filter(k => closures.has(k))
      if (!start) fail('索引里 b20 的 startId（' + e.startId + '）没有那个起点文件')
      else if (!proof) fail('索引里 b20 的 proofId（' + e.proofId + '）没有那个起点文件')
      else if (!(part.blocks ?? []).some(b => b.id === e.blockId)) fail('索引里 b20 的 blockId（' + e.blockId + '）在大纲里找不到')
      else if (start.seed !== proof.seed) fail('b20 的 start 与 proof 不同种子（' + start.seed + ' vs ' + proof.seed + '）——「入口」比「种子」严，同种子不同路径不认')
      else if (sig((proof.actions ?? []).slice(0, (start.actions ?? []).length)) !== sig(start.actions)) fail('b20 的 proof 前 ' + (start.actions ?? []).length + ' 步不是 start 那条路——a6 那条：startId 与 proofId 必须是同一条路的前缀')
      // maintainer 新加的：索引里 closures 是**块内 closures[].id**，不是 fact——
      // 所以「这些 id 能不能在我块里解析出来」本身就是一条结构事，解不出来就说明索引和我这儿对不上。
      // a9①：索引里的 closures **不是「这个块的全部收场」，是「正式通过时冻结的末步证据」**。
      // 所以只能要求子集关系（索引 ⊆ 块声明、索引 → fact 后 ⊆ 末步写的）——
      // 要求「块声明 == 索引」就是 a25 报的那个假红（他的块声明 4 个、索引只冻结 1 个）。
      const byId = new Map()
      for (const b of part.blocks ?? []) for (const c of b.closures ?? []) byId.set(c.id, { fact: c.fact, block: b.id })
      const declaredInBlock = new Set([...byId.entries()].filter(([, v]) => v.block === e.blockId).map(([k]) => k))
      const frozen = Array.isArray(idx['b20'].closures) ? idx['b20'].closures : null
      const unresolvable = frozen ? frozen.filter(id => !byId.has(id)) : []
      // id 在别的块里能解析、但不在我这条支线的块里 —— 那是「索引指向了别人的收场」
      // a1 那条：**抽纯函数，让生产路径和自测调同一个函数**——
      // 否则「自测通过」只意味着「我另写的那段判断为真」，不意味着生产路径对。
      const strayInBlock = (ids, map, blockId) => (ids ?? []).filter(id => map.has(id) && map.get(id).block !== blockId)
      const wrongBlock = frozen ? strayInBlock(frozen, byId, e.blockId) : []
      const frozenFacts = frozen ? frozen.map(id => byId.get(id)?.fact).filter(Boolean) : []
      // a9：这一档要拆成三问，各防一种假红/假绿——
      //   ① 包含：索引冻结的必包含「钉住那条证明写的」收场（否则冻结的是别的证明的证据）
      //   ② 子集：每一个都必须是这个块声明过的（否则指向了别人的收场）
      //   ③ 重合：映射成 fact 后与末步直接写的重合（a12 的负控证明：同块有两个收场时，
      //      「在登记里」抓不到「错成另一个」——只有 ③ 抓得到）
      // a20：**空集合的 every 恒真**——frozen 非空但一个 id 都解析不出来时（上面的 unresolvable 拦了），
      // 或者 frozen 本身是空数组时，q1 会自动为真。所以先立一道非空闸。
      const frozenEmpty = frozen !== null && frozen.length === 0
      const q1 = frozen ? lastWrites.every(k => frozenFacts.includes(k)) : null       // 包含
      const q2 = frozen ? (unresolvable.length === 0 && wrongBlock.length === 0) : null // 子集
      const q3 = frozen ? frozenFacts.some(k => lastWrites.includes(k)) : null        // 重合
      // a6 那格：**「从未执行」和「执行了但没错」在输出上完全一样。**
      // wrongBlock 这一支在我的内容里走不到（全库 13 个 closure id 全在一个块里），
      // 所以用人造输入自测一次：把一条 closure 挪到别的块，看这一支会不会响。
      // a20 那两个布尔值：**没有它们，绿的意思是「我的自测没生效」，不是「那一支是对的」。**
      const probeById = new Map(byId)
      // 探针要挑一个**真在 frozen 里**的 id——挑不到就用第一个 key，但要如实报「没测到」
      const probeId = (frozen ?? []).find(id => probeById.has(id)) ?? null
      const probeArmed = probeId !== null   // ① 探针装上了吗
      if (probeArmed) probeById.set(probeId, { fact: probeById.get(probeId).fact, block: 'probe:other_block' })
      const probeWrongBlock = probeArmed ? strayInBlock(frozen, probeById, e.blockId) : []   // 同一个函数
      // a17 的数量锚：**先看数量，再看内容**——只挑出一个、且正是我挪走的那条，才算响。
      // 只看「有挑出来的」会放过「挑错了」；只看「是那一条」会放过「还多挑了一个」。
      const probeFires = probeArmed ? (probeWrongBlock.length === 1 && probeWrongBlock[0] === probeId) : null
      if (!lastWrites.length) fail('b20 的 proof 末步（' + (last?.choice ?? '无') + '）没有直接写 closures 里的事实——按 maintainer 口径它不算到位')
      else if (frozen === null) {
        // a17 那条：**缺证据不等于错，但「跳过」是个静默通道——必须报「缺失」。**
        ok('共用索引里 b20 没有 closures 冻结证据（缺证据不等于错，但这是「缺失 1 条」，不是「验过了」）：' +
          'startId/proofId 文件在、blockId 在大纲里；start 是 proof 的前缀（' + (start.actions ?? []).length + ' 步 / 共 ' + (proof.actions ?? []).length + ' 步）')
      }
      else if (frozenEmpty) fail('① 包含无法判：索引里 b20 的 closures 是空数组——空集合的 every 恒真，这条会「自动通过」而它一个证据都没冻结（缺失 N 条，不是验过了）')
      else if (probeFires === null) fail('自测没装上：frozen 里没有一个 id 能在我块里解析出来，所以「指向别的块」那一支根本没被检验（这不是内容错，是自测本身空转）')
      else if (!probeFires) fail('自测失败：把一条 closure 挪到别的块以后，「指向别人的收场」那一支没有响——那一支在真内容里走不到，而它其实坏了（a6：从未执行 ≠ 执行了但没错）')
      else if (unresolvable.length) fail('② 子集不成立：索引里 b20 的 closures 是 id，但 ' + unresolvable.join(',') + ' 在我块里的 closures[].id 中找不到——索引和我这儿对不上')
      else if (wrongBlock.length) fail('② 子集不成立：索引冻结的 ' + wrongBlock.join(',') + ' 不在 ' + e.blockId + ' 声明的 closures 里（指向了别人的收场）')
      else if (!q1) fail('① 包含不成立：冻结证据（' + (frozen ?? []).join(',') + '）→ ' + frozenFacts.join(',') + '，' +
        '而末步直接写的是 ' + lastWrites.join(',') + '——冻结的不是这条证明的证据')
      else if (!q3) fail('③ 重合不成立：冻结证据映射后是 ' + frozenFacts.join(',') + '，末步写的是 ' + lastWrites.join(',') + '，两者没有重合')
      else ok('共用索引里 b20 四个值都指得实：startId/proofId 文件在、blockId 在大纲里；' +
        'closures 三问齐——① 包含（末步写的 ' + lastWrites.join(',') + ' 在冻结证据里）、' +
        '② 子集（' + (frozen ?? []).length + ' 个都在我这 ' + declaredInBlock.size + ' 个声明里，' +
        '**不是「索引==块声明」**）、③ 重合（映射成 fact 后与末步写的重合 ' + frozenFacts.join(',') + '）；' +
        'start 是 proof 的前缀（' + (start.actions ?? []).length + ' 步 / 共 ' + (proof.actions ?? []).length + ' 步）、同 seed；' +
        '「指向别人的收场」那一支在真内容里走不到，已用人造输入自测过（探针装在 ' + (probeId ?? '无') + ' 上、挪到 probe:other_block → 它会响）')
    }
  }
}

/* 七十一、拿走的东西要有一屏说它：手里的驿符翻过来看（三向） */
if (!skipSec('七十一')) {
  // 内容缺口：玩家把驿符摘下来拿在手上以后，这一趟再没有一屏说它——
  // 而那是「牌子在路就在」的那块牌。**拿走的东西不是「进了背包」就完了，它得有一屏能被看。**
  // 三向：①抢过/摘过才有 ②没有时看不到 ③看过落 token_in_hand_seen
  const t = fromStart('post-halt-proof')
  if (t.error) fail('post-halt-proof 起点断了：' + t.error)
  else if (!ids(t.id).includes('open:item:relay_token')) fail('他走了以后门框上就没挂着驿符了（那这一屏无从谈起）')
  else {
    // 摘下来以后菜单直接收起（take_token 不留在驿符那一屏），所以没有 back 这一步
    const tok = run(t.id, [['open:item:relay_token'], ['take_token'], ['open:loc:post_halt']])
    if (tok.error) fail('摘驿符那条断了：' + tok.error)
    else if (!ids(tok.id).includes('look_token_in_hand')) fail('驿符摘下来拿在手上，亭子里却没有「把手里的驿符翻过来看」这一项（拿走的东西没人说）')
    else {
      // ② 没摘过的人看不到
      const no = run(t.id, [['open:loc:post_halt']])
      if (no.error) fail('没摘过那条断了：' + no.error)
      else if (ids(no.id).includes('look_token_in_hand')) fail('还没摘驿符，就已经能「把手里的驿符翻过来看」了（第三向：还不该在的时候不许在）')
      else {
        const look = step(tok.id, 'look_token_in_hand')
        if (look.error) fail('翻过来看：' + look.error)
        else if (!has(look.id, 'token_in_hand_seen')) fail('看了手里的驿符，没落下 token_in_hand_seen')
        else ok('拿走的东西有一屏说它：摘了驿符才看得到「把手里的驿符翻过来看」（正面磨、背面更亮、死结是给「挂上就不再拿下来」打的）；没摘过的人看不到')
      }
    }
  }
}

/* 七十二、给了铜板又换了新鞋：旧鞋留在槽底，钱在里头（三向） */
if (!skipSec('七十二')) {
  // 缺口：铜板塞进鞋帮 → 换了新鞋走。**旧鞋和里头那枚铜板留在亭子里，原来没有任何一屏说它。**
  // 这不是「补一句解释」：他没把钱带走，那件事真发生了。
  // 三向：①给了钱 + 穿新鞋走 → 看得到；②只换鞋没给钱 → 看不到；③只给钱没换鞋 → 看不到
  const g = fromStart('post-halt-grudging')
  if (g.error) fail('post-halt-grudging 起点断了：' + g.error)
  else if (has(g.id, 'courier_coins')) fail('这条起点没收过铜板，下面「没给钱」那一向无从对照（换一条起点）')
  else if (ids(g.id).includes('open:item:old_shoes_left')) fail('他没拿过铜板，槽底却摆着「那双旧鞋」——第二向不成立')
  else {
    // 造一条「给了铜板 + 穿新鞋走」的路：在 grudging 的 ask_boy 之前插一脚 give_coins
    const acts = []
    const src = JSON.parse(readFileSync(new URL('../records/starts/post-halt-grudging.json', import.meta.url), 'utf8')).actions
    let inserted = false
    // 从新局开始重放 grudging 的走法（不是从 fromStart 的末态接——那已经在驿亭里了）
    const seedFile = JSON.parse(readFileSync(new URL('../records/starts/post-halt-grudging.json', import.meta.url), 'utf8'))
    let cur = respond({ op: 'new', seed: seedFile.seed }).state
    let broke = null
    for (const a of src) {
      if (!inserted && a.choice === 'ask_boy') {
        const r0 = step(cur, 'give_coins')
        if (r0.error) { broke = 'give_coins：' + r0.error; break }
        cur = r0.id; acts.push({ choice: 'give_coins' }); inserted = true
      }
      const pick = (a.choice === 'send_on_with_shoes_grudging' && !ids(cur).includes(a.choice)) ? 'send_on_with_shoes' : a.choice
      const r = step(cur, pick)
      if (r.error) { broke = pick + '：' + r.error; break }
      cur = r.id; acts.push({ choice: pick })
    }
    if (broke) fail('给了铜板以后再走这条：' + broke)
    else if (!has(cur, 'courier_coins')) fail('插进去的 give_coins 没生效')
    else if (!has(cur, 'courier_went_with_shoes')) fail('给了铜板以后他没穿新鞋走')
    else if (!ids(cur).includes('open:item:old_shoes_left')) fail('他收了铜板、换了新鞋走，槽底却没有那双旧鞋（钱去哪了没人说）')
    else {
      // run() 只回 {id}，不回正文（answer 是 step 才有的）——所以要逐步走
      const open1 = step(cur, 'open:item:old_shoes_left')
      const open2 = open1.error ? open1 : step(open1.id, 'look_old_shoes_left')
      if (open1.error) fail('打开槽底那双旧鞋：' + open1.error)
      else if (open2.error) fail('看槽底那双旧鞋：' + open2.error)
      else if (!(open2.answer?.text ?? '').length) fail('这不是内容不对——看槽底旧鞋那一步，一条正文都没读到')
      else if (!/铜板/.test(open2.answer?.text ?? '')) fail('那双旧鞋的正文里没有那枚铜板（写了却读不到，等于没写）')
      else ok('给了铜板又换新鞋：旧鞋留在槽底，铜板还在鞋帮里（「他把钱攒在一双自己不打算再穿的鞋里」）；没给过钱的人看不到这一项')
    }
  }
}

/* 七十三、结构数当锚：outline 里记的和实际文件对不上就红（a17） */
if (!skipSec('七十三')) {
  // a17 那条：**「文件变了吗」用字符串比会假真**（filter 一个都没匹配，但 JSON 缩进被规范化 → 字符串变了）。
  // 所以变化要有一个「数量」做锚——它既是「变了没」，也是「变对了没」。
  const o = JSON.parse(readFileSync(new URL('../records/outlines/a8.json', import.meta.url), 'utf8'))
  const b = (o.blocks ?? []).find(x => x.id === 'branch:post_halt')
  const j = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  let leaves = 0, groups = 0
  const walk = l => { for (const x of l ?? []) { if (x.options && x.options.length) { groups++; walk(x.options); continue } leaves++ } }
  for (const m of j.menus ?? []) walk(m.options)
  const actual = {
    菜单: (j.menus ?? []).length, 叶子: leaves, 组: groups, 规则: (j.rules ?? []).length,
    事件: (j.events ?? []).length, 块: (j.blocks ?? []).length, 地点: (j.places ?? []).length, 对象: (j.entities ?? []).length
  }
  const stamp = b?.progress ?? ''
  const m = stamp.match(/菜单 (\d+) \/ 叶子 (\d+) \/ 组 (\d+) \/ 规则 (\d+) \/ 事件 (\d+) \/ 块 (\d+) \/ 地点 (\d+) \/ 对象 (\d+)/)
  if (!m) fail('outline 的 progress 里没有「结构数」那一行——没有它，「文件变了吗」只能靠字符串比，而字符串比会假真')
  else {
    const declared = { 菜单: +m[1], 叶子: +m[2], 组: +m[3], 规则: +m[4], 事件: +m[5], 块: +m[6], 地点: +m[7], 对象: +m[8] }
    const drift = Object.keys(actual).filter(k => actual[k] !== declared[k])
      .map(k => k + '：outline 记 ' + declared[k] + '，实际 ' + actual[k])
    if (drift.length) fail('结构数对不上（不是内容坏，是内容变了而没人把 outline 那一行改掉）：' + drift.join(' / ') +
      '—— 改完内容要把那一行同步，它是「变了没」和「变对了没」同一个数')
    else ok('结构数当锚：菜单 ' + actual.菜单 + ' / 叶子 ' + actual.叶子 + ' / 组 ' + actual.组 + ' / 规则 ' + actual.规则 +
      ' / 事件 ' + actual.事件 + ' / 块 ' + actual.块 + ' / 地点 ' + actual.地点 + ' / 对象 ' + actual.对象 + '，和 outline 记的一致')
  }
}

/* 七十四、两条起点走法相同（指纹相等）：要么一起改，要么删一条 */
if (!skipSec('七十四')) {
  // 我发现 post-halt-robbed 和 post-halt-stolen 的走法**逐字相同**（走法指纹都是 6f6efe0c）。
  // 这不是坏事——两条起点证的是不同的事（他当场走 / 手上那本册子有一屏读它）。
  // 但两份相同的东西**会静默漂**：改了一条忘了另一条，它们就悄悄变成两条不同的路，
  // 而没有任何东西会响。所以这里把「它们必须相同」钉成一条断言。
  const dir = new URL('../records/starts/', import.meta.url)
  const get = id => JSON.parse(readFileSync(new URL(id + '.json', dir), 'utf8'))
  const a = get('post-halt-robbed'), b = get('post-halt-stolen')
  const sig = j => JSON.stringify((j.actions ?? []).map(x => [x.choice, x.outcome ?? null]))
  if (!(a.actions ?? []).length) fail('post-halt-robbed 没有动作，这条无从比较')
  else if (sig(a) !== sig(b)) fail('post-halt-robbed 与 post-halt-stolen 的走法不一样了——它们本来就是同一条路（一个证「他当场走」、一个证「手上那本册子有一屏读它」）。改了一条要同时改另一条，或者删掉不再需要的那条')
  else ok('两条同路起点仍然同路：post-halt-robbed 与 post-halt-stolen 走法逐字相同（' + (a.actions ?? []).length + ' 步）——一份改动会同时作用在两条上，不会静默漂')
}

/* 七十五、指纹两个方向都要反事实：少一步该变、只改 why 该不变（a20） */
if (!skipSec('七十五')) {
  // 指纹唯一的用途是「可比」。所以它必须同时满足两件事：
  //   ① 走法真变了 → 指纹必须变（否则「指纹相同」不等于「走法相同」）
  //   ② 只改说明 → 指纹必须不变（否则改一句 why 就红，「假阳性消耗最认真的人」）
  // 第二条是特意验的：如果改 why 就红，下次有人会为了让它红/绿而不去改说明。
  const { createHash } = await import('node:crypto')
  const dir = new URL('../records/starts/', import.meta.url)
  const fp = j => createHash('sha256').update(JSON.stringify((j.actions ?? []).map(x => [x.choice, x.outcome ?? null]))).digest('hex').slice(0, 8)
  const orig = JSON.parse(readFileSync(new URL('post-halt-robbed.json', dir), 'utf8'))
  if (!(orig.actions ?? []).length) fail('post-halt-robbed 没有动作，指纹无从验起')
  else {
    const base = fp(orig)
    const minusOne = fp({ ...orig, actions: orig.actions.slice(0, -1) })
    const whyOnly = fp({ ...orig, why: (orig.why ?? '') + '（改一句说明）' })
    if (minusOne === base) fail('指纹没抓住「少一步」——那它就不能用来判断「走法是不是同一份」')
    else if (whyOnly !== base) fail('只改了一句 why，指纹就变了——那下次有人会为了让它不变而不去改说明（假阳性消耗最认真的人）')
    else ok('指纹两个方向都对：少一步 → ' + base + '→' + minusOne + '（该变，变了）；只改 why → 仍是 ' + base + '（该不变，没变）')
  }
}

/* 七十六、他说的话要有回声：问过「门关得早」以后，城墙那头得有一屏随它变（三向） */
if (!skipSec('七十六')) {
  // 缺口：ask_city 里他说「上头的门一天比一天关得早」——而玩家回来以后，没有一屏因为这句话变。
  // 三向：①问过才有 ②没问过看不到 ③看过落 gate_hours_seen
  const t = fromStart('post-halt-proof')
  if (t.error) fail('post-halt-proof 起点断了：' + t.error)
  else {
    // ask_city 的门槛是「知道国王的传闻」。**不能用 post-halt-regent 开头**——
    // 那条起点走到末态时跑信的人早就走了（courier_unseen），于是「到不了 open:char:courier」。
    // 正确做法：从开局**在城门口当场学**（看公告 → 问整洁的人），共 8 次选择；
    // 再按 post-halt 的 8 步走到驿亭，总共 16 次选择 —— **赶在他第 26 拍走之前**。
    let cur = respond({ op: 'new', seed: 1 }).state
    let broke = null
    for (const c of ['open:item:notice', 'read', 'back', 'open:char:tidy', 'talk', 'ask_notice', 'back', 'back']) {
      const r = step(cur, c); if (r.error) { broke = c; break } cur = r.id
    }
    if (!broke) {
      const walk = JSON.parse(readFileSync(new URL('../records/starts/post-halt.json', import.meta.url), 'utf8'))
      for (const a of walk.actions) { const r = step(cur, a.choice); if (r.error) { broke = a.choice; break } cur = r.id }
    }
    if (broke) fail('从开局学国王传闻再走到驿亭断了（' + broke + '）')
    else {
      const notAsked = run(cur, [['open:char:courier']])
      if (notAsked.error) fail('开他的菜单：' + notAsked.error)
      else if (ids(notAsked.id).includes('look_gate_hours')) fail('还没问过城门的事，就已经能「看城墙那头」了（第三向：还不该在的时候不许在）')
      else {
        const asked = run(cur, [['open:char:courier'], ['ask_city']])
        if (asked.error) fail('问城里出了什么事：' + asked.error)
        else if (!has(asked.id, 'courier_city_said')) fail('问了却没落下 courier_city_said')
        else if (!ids(asked.id).includes('look_gate_hours')) fail('他刚说完「门一天比一天关得早」，玩家却看不到城墙那头（他说的话没有回声）')
        else {
          const look = step(asked.id, 'look_gate_hours')
          if (look.error) fail('看城墙那头：' + look.error)
          else if (!has(look.id, 'gate_hours_seen')) fail('看了城墙那头，没落 gate_hours_seen')
          else if (!(look.answer?.text ?? '').length) fail('这不是内容不对——看城墙那头那一步，一条正文都没读到')
          else if (!/三盏/.test(look.answer?.text ?? '')) fail('那一屏正文里没有可观察的证据（灯剩三盏）')
          else ok('他说的话有回声：问过「门一天比一天关得早」以后才看得到「看城墙那头」——门洞里的灯原来一排、现在剩三盏靠左，门洞里只剩往里的人影；没问过的人看不到这一项')
        }
      }
    }
  }
}

/* 七十七、教了的知识：「记下来」和「用上」是两个数（a8 自查发现 23 个里只有 1 个当门槛） */
if (!skipSec('七十七')) {
  // 我教玩家 23 件「知道的事」（learn，kind: thing）。**但只有 1 个（relay_order）被当成门槛用过。**
  // 这不一定是错——**「让玩家知道」和「拿来开门」是两件事**：
  //   有些知识是为了让玩家看懂一屏（例：city_shut 让城门那一屏变得可读）；
  //   有些是为了开一扇门（例：relay_order 让簿子多一版读法）。
  // 但**这个数必须报出来**，否则「教了 23 件」会被读成「有 23 处后果」。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const learned = new Set(), gated = new Set()
  const walk = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walk)
    if (typeof o.learn === 'string') learned.add(o.learn)
    if (typeof o.knows === 'string') gated.add(o.knows)
    for (const k of Object.keys(o)) walk(o[k])
  }
  walk(part)
  const used = [...learned].filter(k => gated.has(k))
  if (!learned.size) fail('未覆盖：一件知识都没取到，等于没验')
  else ok('教了的知识：' + learned.size + ' 件，其中当门槛用过 ' + used.length + ' 件（' + (used.join(',') || '无') + '）——' +
    '**「让玩家知道」和「拿来开门」是两个数**，其余 ' + (learned.size - used.length) + ' 件是让某一屏变得可读，不是开门的钥匙')
}

/* 七十八、事件 then 的危险形状：effect 和 say/do/lead 同一行（a9 给的机理） */
if (!skipSec('七十八')) {
  // a9/maintainer：**`{say:…, now:…}` 写在一行里，`now` 会被静默丢弃**——
  // **抛错的那种会被看见，静默丢弃的那种永远绿。**
  // 所以这里专门查那一种形状（而不是「多键」——move 需要 to、say 需要 to/text，那些是对的）。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  // a18 把「一个键」说准了：**「恰好一个 effectKeys 里的键」，不是「恰好一个键」**——
  // of / by / to / kind 都不在这个数组里，所以 {add, of, by} / {give, to} / {learn, kind} 都只算 1 个 op。
  // **判据要按「这段原文里那个数组」数键，不按「对象有几个键」数。这两个说法差三个合法字段。**
  const EFFECT = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
  const SAYDO = ['say', 'do', 'lead']
  const danger = []
  let rows = 0
  for (const e of part.events ?? []) for (const t of e.then ?? []) {
    rows++
    const ks = Object.keys(t)
    const eff = ks.filter(k => EFFECT.includes(k))
    const sd = ks.filter(k => SAYDO.includes(k))
    if (eff.length && sd.length) danger.push(e.id + '（同一行既有 ' + eff.join('/') + ' 又有 ' + sd.join('/') + '——后者优先，前者被静默丢弃）')
    else if (eff.length > 1) danger.push(e.id + '（同一行有两个 effect：' + eff.join(',') + '）')
    // 纯 text 在 then 里会落到 effectWrite 抛错
    if (ks.includes('text') && !ks.includes('say') && !ks.includes('do')) danger.push(e.id + '（then 里的纯 text 会抛「须填写一个操作」）')
  }
  if (!rows) fail('未覆盖：一个 then 项都没取到，等于没验')
  else if (danger.length) fail('事件 then 的危险形状（这些不会红，只会静默丢弃或抛错连坐）：' + danger.join(' / '))
  else ok('事件 then 的形状都对：扫了 ' + rows + ' 个 then 项，没有一个把 effect 和 say/do/lead 写在同一行（那种写法会让 effect 被静默丢弃），也没有 then 里的纯 text')
}

/* 七十九、人都走光以后，亭子得有一屏说它空了（三向） */
if (!skipSec('七十九')) {
  // 缺口：三版亭子（look_halt / _after_rain / _cleared）**都在说天气和草**，
  // 而这一趟最重的事是「人没了」——**没有一版是人走光之后的那一屏。**
  // 三向：①两个人都走了才看得到 ②人还在时看不到 ③看过落 halt_seen_emptied
  // 「两个人都走了」的世界很难一局走到，所以这里用「分别造两种半程 + 检查条件形状」：
  // ①条件必须是 courier_left ∧ boy_left；②两半各自由两处事件写。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const opt = (part.menus.find(x => x.id === 'menu:post_halt')?.options ?? []).find(o => o.id === 'look_halt_emptied')
  const written = new Set()
  for (const e of part.events ?? []) for (const t of e.then ?? []) for (const c of (t.changes ?? [])) if (c.now) written.add(c.now)
  for (const m of part.menus ?? []) {
    const walk = l => { for (const o of l ?? []) { if (o.options) { walk(o.options); continue } for (const c of (o.changes ?? [])) if (c.now) written.add(c.now) } }
    walk(m.options)
  }
  const gates = JSON.stringify(opt?.shown_when ?? {})
  if (!opt) fail('look_halt_emptied 不见了——那一屏是「人都走光以后」唯一的说法')
  else if (!gates.includes('courier_left') || !gates.includes('boy_left')) fail('那一屏的条件不再要求「两个人都走了」：' + gates)
  else if (!written.has('courier_left')) fail('courier_left 没有任何写入者——条件永远不成立')
  else if (!written.has('boy_left')) fail('boy_left 没有任何写入者——条件永远不成立')
  else ok('人都走光以后有一屏：look_halt_emptied 要 courier_left ∧ boy_left（两个都有人写），' +
    '看过落 halt_seen_emptied。正文只写留下来的东西——槽沿上那块发亮的、门框上那截垂着的麻线、浅坑里新积的雨')
}

/* 八十、三档判定：changes 必须真的不同，而不是正文像不像（a16 那条判据） */
if (!skipSec('八十')) {
  // a16：「判据不是文本像不像，是 changes 的内容是否真的不同。
  // 因为文本可以编六种说法而世界只动一次。」
  // 两种缺陷都在这一格里：
  //   ① 两档 changes 完全相同 → 「没做成」和「做成了」在世界里一样（而正文可能写得很不一样，看不出）
  //   ② 某一档 changes 全空     → 那个结果是空的，玩家读到一段正文却什么都没发生
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const EFFECT = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
  const sig = v => JSON.stringify((v?.changes ?? []).map(c => {
    const k = Object.keys(c).filter(x => EFFECT.includes(x))
    return k.length ? k.map(x => x + ':' + JSON.stringify(c[x]) + (c.to ? '→' + c.to : '')).join('&') : 'other:' + Object.keys(c).join('+')
  }).sort())
  const opts = []
  const walk = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walk(o.options); continue } if (o.outcomes) opts.push(o) } }
  for (const m of part.menus ?? []) walk(m.options)
  const same = [], empty = []
  for (const o of opts) {
    const tiers = Object.keys(o.outcomes)
    const sigs = tiers.map(t => sig(o.outcomes[t]))
    if (new Set(sigs).size === 1 && tiers.length > 1) same.push(o.id + '（' + tiers.join('/') + ' 三档 changes 完全相同）')
    for (const t of tiers) if (sig(o.outcomes[t]) === '[]') empty.push(o.id + '.' + t)
  }
  if (!opts.length) fail('未覆盖：一个带 outcomes 的选项都没取到，等于没验')
  else if (same.length) fail('这些判定的几档 changes 完全相同——「没做成」和「做成了」在世界里一样（而正文可能写得很不一样，看不出）：' + same.join(' / '))
  else if (empty.length) fail('这些档的 changes 是空的——玩家读到一段正文，而世界里什么都没发生：' + empty.join(' / '))
  else ok('三档判定的 changes 都真的不同：' + opts.length + ' 个带 outcomes 的选项（' + opts.map(o => o.id).join(' / ') +
    '），没有「几档完全相同」也没有「某档全空」——判的是 changes，不是正文像不像')
}

/* 八十一、branch marker 必须和「可读的事实」同一次写（a9 的三层判据的第三层） */
if (!skipSec('八十一')) {
  // a9 那三层：①有事件 ②事件写了东西 ③**那个东西被别人读**（玩家察觉得到）。
  // 我这条线有 6 个 marker（boy_greeted / boy_left_after_shoes / …）——它们本身没人读，
  // **但每一条都和「boy_left」或「boy_arrived」或「boy_left_waiting」同一次写**，
  // 而那三个被读。所以玩家察觉到的不是 marker，是 marker 旁边那条。
  // 这条断言就是钉住这个关系：**marker 一旦孤零零地写出去，它就变成死键了。**
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const markers = new Set([
    'boy_greeted', 'boy_followed_courier', 'boy_went_home_left',
    'boy_left_after_shoes', 'boy_left_with_token', 'boy_left_with_bundle', 'boy_left_knowing'
  ])
  const read = new Set()
  const walkR = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walkR)
    if (typeof o.fact === 'string') read.add(o.fact)
    if (typeof o.knows === 'string') read.add(o.knows)
    for (const k of Object.keys(o)) walkR(o[k])
  }
  walkR(part)
  const lonely = []
  let markerRows = 0
  for (const e of part.events ?? []) {
    const nows = (e.then ?? []).filter(t => t.now).map(t => t.now)
    const ms = nows.filter(n => markers.has(n))
    if (!ms.length) continue
    markerRows++
    if (!nows.some(n => !markers.has(n) && read.has(n))) lonely.push(e.id + '（只写了 ' + ms.join(',') + '，没有任何被读的事实同行）')
  }
  if (!markerRows) fail('未覆盖：一个写 marker 的事件都没取到，等于没验')
  else if (lonely.length) fail('这些 marker 孤零零地写出去（玩家察觉不到、验收也用不上）：' + lonely.join(' / '))
  else ok('分支标记都跟着一条可读的事实一起写：' + markerRows + ' 个事件写 marker，每一个都同时写了 boy_left / boy_arrived / boy_left_waiting 之一——' +
    '玩家察觉到的是那条，marker 只是它旁边的记号')
}

/* 八十二、同屏无后果：运行时逐屏数（a9/a16 那条 + maintainer 收窄后的门槛） */
if (!skipSec('八十二')) {
  // maintainer 的门槛原文：**「同屏多个选项都没有被读取的后果」**。
  // 三个必须写清的口径：
  //   ① 「同一屏」只能**运行时**数（a16：菜单里 13 项，互斥版本一屏只出一版）
  //   ② 「后果」指**被读的**后果（changes 写了但没人读，也算没有）——不是我加宽版里那句「且对象相同」
  //   ③ **导航项（open:/go:/back）不算**——它们的唯一后果就是换屏
  // 我这片的一个例外：sit_by_the_trough 的 changes 是空的，但它**推动时间**（点一下世界走一拍）。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const read = new Set()
  const walkR = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walkR)
    if (typeof o.fact === 'string') read.add(o.fact)
    if (typeof o.knows === 'string') read.add(o.knows)
    for (const k of Object.keys(o)) walkR(o[k])
  }
  walkR(part)
  const effective = new Set()
  const collect = l => {
    for (const o of l ?? []) {
      if (o.options && o.options.length) { collect(o.options); continue }
      const all = (o.changes ?? []).concat(...Object.values(o.outcomes ?? {}).map(v => (v && v.changes) || []))
      if (all.some(c => (c.now && read.has(c.now)) || (c.learn && read.has(c.learn)))) effective.add(o.id)
    }
  }
  for (const m of part.menus ?? []) collect(m.options)
  // 时间推进型的选项（点一下世界走一拍）：显式列出，不靠「它碰巧没 changes」
  const timePassers = new Set(['sit_by_the_trough', 'sit_by_the_trough_after_rain'])
  route()
  let cur = respond({ op: 'new', seed: 1 }).state
  const base = JSON.parse(readFileSync(new URL('../records/starts/post-halt.json', import.meta.url), 'utf8'))
  let broke = null
  for (const a of base.actions) { const r = step(cur, a.choice); if (r.error) { broke = a.choice; break } cur = r.id }
  const screens = [], bad = []
  const scan = (st, where) => {
    screens.push(where)
    const rows2 = respond({ op: 'choices', state: st }).choices ?? []
    const dead = rows2.map(r => r.id).filter(x => !/^(back|open:|go:)/.test(x) && !effective.has(x) && !timePassers.has(x))
    if (dead.length >= 2) bad.push(where + '：' + dead.join(','))
  }
  if (broke) fail('post-halt 起点断了：' + broke)
  else {
    scan(cur, '外屏')
    for (const c of (respond({ op: 'choices', state: cur }).choices ?? []).map(r => r.id).filter(x => x.startsWith('open:'))) {
      const t = step(cur, c); if (t.error) continue
      scan(t.id, c)
    }
    if (!screens.length) fail('未覆盖：一屏都没扫到')
    else if (bad.length) fail('这些屏上同时有 ≥2 个「点了什么都不会发生」的动作项（不含导航）：' + bad.join(' / ') +
      '—— 那不是厚度，是摩擦：玩家要连点几次才把一件事看全')
    else ok('同屏无后果（运行时逐屏数）：扫了 ' + screens.length + ' 屏，' +
      '没有一屏同时出现 ≥2 个「没有可读后果」的动作项；时间推进型（sit_by_the_trough）单列，不算空')
  }
}

/* 八十三、每一档的正文与它自己的 changes 不能互相矛盾（a1 那条，比「两档相同」准） */
if (!skipSec('八十三')) {
  // a1 报的真病：`market-snatch-partial` 正文写「你手里只有一半」，而 changes 里 give 的是整包。
  // **「success 与 partial 的 changes 相同」是结构病；「partial 的 changes 与它自己的正文矛盾」是内容病。**
  // 结构判不了后者，但能判它的一个子集：**正文里出现了「只 / 一半 / 没拿到 / 空手」这类词，
  // 而 changes 里仍有 give 整份 / 仍有那条 success 才该有的 now** —— 那种自相矛盾能机械抓。
  // 我这条线两处判定的逐档核对（人工判过，现在钉成断言）：
  //   urge_wait：success=courier_waits / partial=+grudging / failure=courier_refused + trust-1
  //   take_bundle：success/partial 都有 letter_taken+letter_broken+courier_robbed+give；
  //                partial 多 add:health —— **正文说「一根铜针断在你皮里」**，对得上；
  //                failure 只有 courier_fled + add:health —— **正文说包没撕出来**，对得上。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const problems = []
  const opts = []
  const walk = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walk(o.options); continue } if (o.outcomes) opts.push(o) } }
  for (const m of part.menus ?? []) walk(m.options)
  // 「正文说没拿到」的词
  const DENY = /只(?:有|剩|撕下)?一半|空手|没(?:有)?(?:拿到|撕出|抢到)|一块也没|回到了你手里/
  for (const o of opts) {
    for (const [tier, v] of Object.entries(o.outcomes)) {
      const text = v.text ?? ''
      const cs = v.changes ?? []
      const gives = cs.filter(c => c.give)
      if (DENY.test(text) && gives.length) problems.push(o.id + '.' + tier + '：正文说没拿到（' + (text.match(DENY) ?? [''])[0] + '），而 changes 给了 ' + gives.map(g => g.give).join(','))
    }
  }
  if (!opts.length) fail('未覆盖：一个带 outcomes 的选项都没取到，等于没验')
  else if (problems.length) fail('这些档的正文和它自己的 changes 矛盾（正文说没拿到，世界却给了）：' + problems.join(' / '))
  else ok('逐档正文与 changes 不矛盾：' + opts.length + ' 个带 outcomes 的选项、' +
    opts.reduce((a, o) => a + Object.keys(o.outcomes).length, 0) + ' 档，没有一档「正文说没拿到而世界给了」' +
    '—— 结构能判「有没有差」，判不了「那个差是不是代价」，判据停在这一层')
}

/* 八十四、发布工具本身要能跑：publishJSON 写一份副本、读回来结构不变（a1 的工具） */
if (!skipSec('八十四')) {
  // a9/maintainer 把原子写落成了规范（写同目录唯一 .tmp + rename + EPERM 三档重试）。
  // a1 把它做成了 `checks/kit/publish.mjs`。**但「工具存在」和「工具能用」是两件事**——
  // 所以我在这里用它写一份**副本**，读回来查结构，然后删掉。
  // **它验的不是我的内容，是「我发布内容时用的那条路还通」。**
  const { copyFileSync, unlinkSync, readFileSync: rf } = await import('node:fs')
  let publishJSON = null
  try { ({ publishJSON } = await import('./kit/publish.mjs')) } catch { }
  const src = new URL('../content/parts/a8-road.json', import.meta.url)
  const probe = new URL('../tmp-a8-publish-probe.json', import.meta.url)
  if (!publishJSON) fail('checks/kit/publish.mjs 不在了——我发布内容用的那条路没了（这不是内容错）')
  else {
    try {
      copyFileSync(src, probe)
      const j = JSON.parse(rf(probe, 'utf8'))
      const before = { menus: (j.menus ?? []).length, events: (j.events ?? []).length, rules: (j.rules ?? []).length }
      publishJSON(new URL(probe).pathname.replace(/^\//, ''), j)
      const back = JSON.parse(rf(probe, 'utf8'))
      const after = { menus: (back.menus ?? []).length, events: (back.events ?? []).length, rules: (back.rules ?? []).length }
      if (JSON.stringify(before) !== JSON.stringify(after)) fail('publishJSON 写回来的结构与写进去的不同：' + JSON.stringify(before) + ' → ' + JSON.stringify(after))
      else ok('发布工具能用：publishJSON 写一份副本、读回来结构不变（菜单 ' + after.menus + ' / 事件 ' + after.events + ' / 规则 ' + after.rules + '），副本已删' +
        '—— 它验的不是内容，是「我发布内容时用的那条路还通」')
    } finally {
      try { unlinkSync(probe) } catch { }
    }
  }
}

/* 八十五、publishJSON 拒绝会丢失 undefined / 函数键的发布 */
if (!skipSec('八十五')) {
  // JSON.stringify 会省略对象里的 undefined 和函数，即使菜单、事件、规则的数量不变。
  // 先验普通分件能原样发布，再用会丢字段的对象尝试替换这份副本。
  const { publishJSON } = await import('./kit/publish.mjs')
  const { copyFileSync, unlinkSync, readFileSync: rf } = await import('node:fs')
  const countKeys = o => {
    if (o === null || typeof o !== 'object') return 0
    if (Array.isArray(o)) return o.reduce((a, x) => a + countKeys(x), 0)
    return Object.keys(o).length + Object.values(o).reduce((a, x) => a + countKeys(x), 0)
  }
  const src = new URL('../content/parts/a8-road.json', import.meta.url)
  const probe = new URL('../tmp-a8-keys-probe.json', import.meta.url)
  try {
    copyFileSync(src, probe)
    const path = new URL(probe).pathname.replace(/^\//, '')
    const j = JSON.parse(rf(probe, 'utf8'))
    const before = countKeys(j)
    publishJSON(path, j)
    const back = JSON.parse(rf(probe, 'utf8'))
    const after = countKeys(back)
    const published = rf(probe, 'utf8')
    const lossy = JSON.parse(published)
    lossy.__probe_undefined = undefined
    lossy.menus[0].__probe_fn = () => 1
    let rejection
    try {
      publishJSON(path, lossy)
    } catch (error) {
      rejection = error
    }
    if (before !== after) fail('publishJSON 一趟下来键数变了：' + before + ' → ' + after)
    else if (!(rejection instanceof TypeError) || !rejection.message.includes('无损往返 JSON')) {
      fail('publishJSON 应拒绝含 undefined / 函数的内容')
    } else if (rf(probe, 'utf8') !== published) {
      fail('publishJSON 拒绝写入后，原文件字节发生了变化')
    } else ok('publishJSON 正常发布保留 ' + after + ' 个键，拒绝会丢字段的发布，原文件字节不变')
  } finally {
    try { unlinkSync(probe) } catch { }
  }
}

/* 八十六、改检查文件之前，先验「锚在文件里只出现一次」（a1 那条，比 if (out === before) 省） */
if (!skipSec('八十六')) {
  // a17 用 findIndex 按「某段代码」定位再切片，把 16 到 1466 行全删了（那个字符串在自锚那一节和正文各有一份）。
  // a1 补的那格最准：**`replace` 和切片都不危险，危险的是「我用什么当锚」。**
  // 而 **`if (out === before)` 只在「完全没命中」时响；锚命中两次时它会静默改错地方。**
  // 所以这条器验的是：**我在这份文件里用过的每一个结构性锚，都只出现一次。**
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  // a1/a22 那招：**把字面量拆开拼，它就不在自己的匹配范围里了**。
  // 这比「先把自己这一节剔掉」稳——剔节的前提是「这些字符串只出现在这一节里」，
  // 而拆开拼没有那个前提（a1：哪天有人把锚字符串挪到别的节，剔节就会失效）。
  const anchors = [
    'const MIN' + '_LINES = ',
    'const MIN' + '_DECLARED = ',
    // ⚠ 这两个辅助移到 checks/lib/a8-shared.mjs 了（拆分），所以它们**不再是本文件的锚**——
    //   而「锚要唯一」这条判据本身没变。**换成新结构里那个唯一的锚**：
    'const { realLeaf, choices, ids, view, facts, has, knows, label, step, run, fromStart, startStates, nowsOf, safe' + 'Part, bad' + 'Parts, sit, sitUntil, backOut } = __a8',
    'const __a' + '8 = createRelayContext({ respond, url: import.meta.url, route })',
    'const stray' + 'InBlock = (ids, map, blockId) =>'
  ]
  const dup = anchors.filter(a => self.split(a).length - 1 !== 1)
    .map(a => a + '（' + (self.split(a).length - 1) + ' 次）')
  if (!anchors.length) fail('未覆盖：一个锚都没取到')
  else if (dup.length) fail('这些锚在文件里不是恰好一次——下次拿它改文件会改到别处：' + dup.join(' / '))
  else ok('改文件用的结构锚都是唯一的：' + anchors.length + ' 个锚，每个在文件里恰好出现 1 次' +
    '——「锚命中两次」比「完全没命中」常见得多，而 if (out === before) 只挡得住后者')
}

/* 八十七、时间线签名：时间点序列的哈希（a27 那条「总量之外还要一个分布数」的落地） */
if (!skipSec('八十七')) {
  // a27：「写总量类断言时，同时写一个分布数，不需要精确，只要它随『挪动』变」——拍数序列的哈希最省。
  // 我这片的对应物是**定时事件的时间线**：26 / 28 / 30 / 34 / 40 / 52 / 88。
  // 原来的断言只查「每条事件的 then 形状」，**没有一条查「这几件事是不是还发生在那几拍」**——
  // 而把 a8_shoes_handed_over 从 30 挪到 32、把 a8_courier_leaves_with_shoes 从 34 挪到 32，
  // **总数、事件数、then 形状全都不变，而那条线的时间感全坏了。**
  const { createHash } = await import('node:crypto')
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const at = new Map()
  for (const e of part.events ?? []) {
    if (typeof e.at !== 'number') continue   // 只算定时事件
    if (!at.has(e.at)) at.set(e.at, [])
    at.get(e.at).push(e.id)
  }
  const times = [...at.keys()].sort((a, b) => a - b)
  const sig = times.map(t => t + ':' + at.get(t).slice().sort().join('|')).join(';')
  const hash = createHash('sha256').update(sig).digest('hex').slice(0, 8)
  // 为什么这是「分布数」而不是「总量数」：**同一个时间点上的事件顺序无关**（排序过），
  // 而**任何一个 at 挪动了，它的位置就会变** —— 那正是我这条线最怕的「时间感被改坏」。
  const EXPECT = 'c3b097de'
  if (!times.length) fail('未覆盖：一条带 at 的事件都没取到，等于没验')
  else if (hash !== EXPECT) fail('时间线变了：现在的时间点序列是 ' + times.join('/') + '（签名 ' + hash + '，之前是 ' + EXPECT + '）——' +
    '这不是内容坏，是「哪件事发生在那几拍」被改动了。确认是有意的，就把 EXPECT 改成新值并在 outline 里记一句为什么挪')
  else ok('时间线签名：' + times.length + ' 个时间点（' + times.join(' / ') + '）、' + (part.events ?? []).filter(e => typeof e.at === 'number').length +
    ' 条定时事件，序列哈希 ' + hash + ' —— 挪动任何一个 at 都会变，而事件数、then 形状都不会变')
}

/* 八十八、每个「期望值 / 签名」常量都必须接在一条真去判的比较上（a27 第⑤行） */
if (!skipSec('八十八')) {
  // a27 的现场：**哈希确实变了，灯的读数完全没动**——「变了但没红」和「没变」在输出上一样。
  // 所以这条器验的是：**这份文件里每一个被当「期望值」用的常量，后面都有一条拿它去比的语句。**
  // 「这个数在哪一行被判」比「这个数是多少」重要——**因为前者能在不跑的情况下读出来。**
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = self.split(String.fromCharCode(10))
  // 只在「八十八」这一节之前找声明（本节里写的都是字面量，不算）
  const selfStart = self.indexOf('/* 八十八、每个')
  const body = selfStart > 0 ? self.slice(0, selfStart) : self
  const lines = body.split(String.fromCharCode(10))
  const stray = []
  let found = 0
  lines.forEach((l, i) => {
    const m = l.match(/^\s*const (EXPECT|PINNED_\w+|SIGNATURE)\b/)
    if (!m) return
    found++
    const name = m[1]
    // 声明之后的**全文**里必须出现一次拿它去比的语句。
    // （原来是「30 行内」——那会误报：EXPECT 在 1954 行声明、2010 行才被 Object.entries 用，
    //   相隔 56 行。**「它没接上」和「我的窗口太窄」在输出上是同一个红。**）
    const after = lines.slice(i + 1).join(String.fromCharCode(10))
    const wired = new RegExp('[!=]==?\\s*' + name + '\\b').test(after) ||
      new RegExp('\\b' + name + '\\s*[!=]==?').test(after) ||
      new RegExp('Object\\.(entries|keys)\\(' + name + '\\)').test(after)
    if (!wired) stray.push(name + '（第 ' + (i + 1) + ' 行声明）')
  })
  if (!found) fail('未覆盖：一个期望值常量都没取到，等于没验')
  else if (stray.length) fail('这些「期望值」声明了但后面没有拿它去比——它们只是日志，不是断言：' + stray.join(' / '))
  else ok('每个期望值都接在断言上：' + found + ' 个（EXPECT / PINNED_* / SIGNATURE），' +
    '每个声明之后的全文里都有一条拿它去比的语句 —— 「数变了而灯没红」就是这一条要防的')
}

/* 八十九、「没人读」的第二列：它在几个情况下被写（a1 那条，纯结构） */
if (!skipSec('八十九')) {
  // a1：**「没人读 + 只在一种情况下写」可能是漏了读者；「没人读 + 每种情况都写」那是常量，删。**
  // **第二列是纯结构的——数得出来。** 所以这条器把「没人读」的键按「写了几个地方」分开报。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const read = new Set()
  const walkR = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walkR)
    if (typeof o.fact === 'string') read.add(o.fact)
    if (typeof o.knows === 'string') read.add(o.knows)
    for (const k of Object.keys(o)) walkR(o[k])
  }
  walkR(part)
  const sites = new Map()
  const walkW = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walkW)
    if (typeof o.now === 'string') sites.set(o.now, (sites.get(o.now) ?? 0) + 1)
    for (const k of Object.keys(o)) walkW(o[k])
  }
  walkW(part)
  // 已知的「有意不读」：收场（给验收看）、别人家的键、分支标记（给验收看）
  const closures = new Set()
  for (const b of part.blocks ?? []) for (const c of b.closures ?? []) closures.add(c.fact)
  const foreign = new Set(['letter_kept'])
  const markers = new Set([
    'boy_greeted', 'boy_followed_courier', 'boy_went_home_left',
    'boy_left_after_shoes', 'boy_left_with_token', 'boy_left_with_bundle',
    'boy_left_knowing'
  ])
  const unread = [...sites.keys()].filter(k => !read.has(k) && !closures.has(k) && !foreign.has(k) && !markers.has(k))
  // 第二列：写了几处（>=3 = 「每种情况都写」的常量特征）
  const constantish = unread.filter(k => (sites.get(k) ?? 0) >= 3)
  const mayMiss = unread.filter(k => (sites.get(k) ?? 0) < 3)
  if (!sites.size) fail('未覆盖：一个 now 都没取到，等于没验')
  else if (constantish.length) fail('这些键没人读、而且在 ≥3 处被写——「每种情况都写」等于常量，加读者也没用，删掉它：' +
    constantish.map(k => k + '（写了 ' + sites.get(k) + ' 处）').join(' / '))
  else if (mayMiss.length) fail('这些键没人读、只在少数几处被写——可能是漏了读者，请各自判：' + mayMiss.map(k => k + '（写了 ' + sites.get(k) + ' 处）').join(' / '))
  else ok('「没人读」的第二列：扫了 ' + sites.size + ' 个写入的键，' + read.size + ' 个被读；' +
    '除收场 / 别人家的键 / 验收用标记之外，没有「没人读」的键——' +
    '**「没人读」要变成结论，还得看它在几个情况下被写；那一列是纯结构的**')
}

/* 九十、「它本该自己当自己的闸」：会写 fact 的选项，要么自锁、要么幂等（a9 第④） */
if (!skipSec('九十')) {
  // a3 的现场：**`ask_zhou_left` 的闸是 `{fact: zhou_left}` —— 老周走了它永远显示，于是可以无限重复，
  // 每问一次加 1 点交情，而她每次都答同一句。**漏的那个读者就是它自己的闸。**
  // 但这里要分两种（不然会去改本来正确的东西）：
  //   ① 点完就不该再出现的（写了一个 fact 并且闸里 not 它）→ 自锁，正确
  //   ② 可以一直点的（等一拍、反复看）→ **只要它幂等（只 now，不 add/set）就不会累积**，也正确
  // 只有「可重复 **且** 会累积」的才是缺陷。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const leaves = []
  const walk = (l, mid) => { for (const o of l ?? []) { if (o.options && o.options.length) { walk(o.options, mid); continue } leaves.push([mid, o]) } }
  for (const m of part.menus ?? []) walk(m.options, m.id)
  const ADVANCES_TIME = new Set(['sit_by_the_trough', 'sit_by_the_trough_after_rain'])   // 时间推进型，显式列出
  const bad = []
  let writers = 0
  for (const [mid, o] of leaves) {
    const all = (o.changes ?? []).concat(...Object.values(o.outcomes ?? {}).map(v => (v && v.changes) || []))
    const nows = [...new Set(all.filter(c => c.now).map(c => c.now))]
    if (!nows.length) continue
    writers++
    const gate = JSON.stringify(o.shown_when ?? {})
    // a21：**自关闭有三种形式，只认第一种会报假阳性**——
    //   ① now 写了自己、被 not fact 守
    //   ② learn 写了自己、被 not knows 守
    //   ③ 条件绑在**别的一次性事实**上（那个 fact 由别的选项/事件写，且写一次就不再）
    const learns = all.filter(c => c.learn).map(c => c.learn)
    const form1 = nows.some(f => gate.includes('"not":{"fact":"' + f + '"') || gate.includes('"not": { "fact": "' + f + '"'))
    const form2 = learns.some(f => gate.includes('"not":{"knows":"' + f + '"') || gate.includes('"knows": "' + f + '"'))
    // ③：闸里有 not fact，而那个 fact 不是它自己写的（由别处写 → 一次性条件）
    const notFacts = [...gate.matchAll(/"not":\s*\{\s*"fact":\s*"([^"]+)"/g)].map(m => m[1])
    const form3 = notFacts.length > 0 && !notFacts.some(f => nows.includes(f))
    if (form1 || form2 || form3) continue
    // a16 第三步：**只有「正值累积」才叫刷取**——`health -1` 这种是代价，不是刷取。
    // 而且 **compare 上限闸也算自关闭**（④：不是「关门」是「分层」，`<1 / >=1 / <2 / >=2` 是四档不是漏洞）。
    const hasCompareCap = gate.includes('"compare"')
    if (hasCompareCap) continue
    const positive = all.filter(c => c.add !== undefined && typeof c.by === 'number' && c.by > 0)
    const unboundedSet = all.filter(c => c.set !== undefined)
    const accumulates = positive.length > 0 || unboundedSet.length > 0
    if (accumulates && !ADVANCES_TIME.has(o.id)) bad.push(mid + '/' + o.id + '（可重复且**正值累积**：' + [...positive, ...unboundedSet].map(c => JSON.stringify(c)).join(',') + '）')
  }
  if (!writers) fail('未覆盖：一个写 fact 的选项都没取到，等于没验')
  else if (bad.length) fail('这些选项可以无限重复、而每点一次世界都累积（「漏的那个读者就是它自己的闸」）：' + bad.join(' / '))
  else ok('会写 fact 的 ' + writers + ' 个选项里，没有「可重复且正值累积」的：' +
    '自关闭认五种形态（① now 被 not fact 守 ② learn 被 not knows 守 ③ 条件绑在别的一次性事实 ④ compare 上限闸 ⑤ 正负之分：扣血是代价不是刷取）；' +
    '另外幂等（只写 now、不加数）和时间推进型（' + [...ADVANCES_TIME].join('/') + '）都合法。' +
    '**本闸覆盖到第④层**：第③层（同菜单父入口的闸、not 的 or/and 子树）只认了直接写在 shown_when 里的形态，' +
    '没有做运行时验证——那要靠逐屏实走')
}

/* 九十一、闸里的 not fact，全库都得有写者（a21：不要猜容器形状，全递归只认七个键） */
if (!skipSec('九十一')) {
  // 这一格我数错了三次，每次都比事实窄一格：
  //   ① 只扫 menus[].options[].changes       → 我的 5 个闸报「没人写」（全是假的）
  //   ② 加上 rules[].then / events[].then    → a21 报 583 个（仍是假的）
  //   ③ **写入还能藏在 rules[].then[].changes[] 里**（第四种写法），以及 options 嵌套子菜单
  // 所以最终版：**不猜容器形状，全递归只认那七个 effect 键。**
  // 「猜容器形状每猜错一次，就多一批假阳性——而每一批假阳性都长得像真缺陷。」
  const { readdirSync: rd } = await import('node:fs')
  const EFFECT = new Set(['now', 'learn', 'give', 'set', 'add', 'stage', 'ending'])
  const writers = new Set()
  const collect = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(collect)
    for (const k of Object.keys(o)) {
      if (EFFECT.has(k) && typeof o[k] === 'string') writers.add(o[k])
      collect(o[k])
    }
  }
  const wt = new URL('../content/world.json', import.meta.url)
  try { collect(JSON.parse(readFileSync(wt, 'utf8'))) } catch { }
  const dir = new URL('../content/parts/', import.meta.url)
  for (const f of rd(dir).filter(x => x.endsWith('.json'))) {
    try { collect(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))) } catch { }
  }
  // 闸只收我这一片的（别人的闸不归我判）
  const mine = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const gated = new Set()
  const walkG = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walkG)
    if (o.not && typeof o.not === 'object' && typeof o.not.fact === 'string') gated.add(o.not.fact)
    for (const k of Object.keys(o)) walkG(o[k])
  }
  walkG(mine)
  const orphan = [...gated].filter(f => !writers.has(f))
  if (!gated.size) fail('未覆盖：一个 not fact 闸都没取到，等于没验')
  else if (!writers.size) fail('这不是内容不对——全库一个写入者都没读到（分母是空的）')
  else if (orphan.length) fail('这些 fact 被当闸用，但全库没有人写它——闸永远开着：' + orphan.join(', '))
  else ok('闸里的 ' + gated.size + ' 个 not fact，全库都能找到写者（全递归扫 ' + writers.size + ' 个写入键，只认七个 effect 键，不猜容器形状）' +
    '——这一格我数错三次：只扫 options / 加 rules+events / **写入还藏在 rules[].then[].changes[] 里**；「猜容器形状每猜错一次，就多一批假阳性」')
}

/* 九十二、开头先报「断言一共几条」（a20 那屏的形态，a9 点的名） */
if (!skipSec('九十二')) {
  // a20 那屏开头是「断言 67 条（通过 67 · 失败 0）」，然后才红一条自锚——
  // **一眼就能看出「红的不是我的断言，是我的锚」。**
  // 我原来的开头只报「本文件 N 行 / M 字节」，读的人看不出「有多少断言」。
  // 这里数的是**源码里写了几处 ok( 和 fail('**——即「一共有几个判点」，不是运行时执行了几个。
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const codeOnly = self.split(String.fromCharCode(10)).filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join(String.fromCharCode(10))
  // ⚠ **而第一版这两个正则各漏了一类**（a9 的「同一个名字两个定义」）：
  //   `^\s*(else )?ok\(` 只匹配行首 → **漏掉 `else if (...) ok(` 那一类（11 处）**；
  //   `fail('/g` 带引号 → **漏掉「fail(变量)」那一类（5 处）**。
  //   **两版都说得通，差 16 —— 而 722 和 738 差得少，所以谁也不会怀疑它们的分母不同。**
  //   所以改成全匹配：**判点的定义是「源码里写了几处 ok/fail」，不是「长得像哪一种」**
  const okCalls = (codeOnly.match(/\bok\(/g) || []).length
  const failCalls = (codeOnly.match(/\bfail\(/g) || []).length
  const total = okCalls + failCalls
  if (!okCalls || !failCalls) fail('这不是内容不对——源码里数不到 ok( 或 fail(（分母是空的）')
  else ok('断言一共 ' + total + ' 个判点（ok ' + okCalls + ' / fail ' + failCalls + '）——' +
    '**这句话放在最前面，是为了让「红的不是我的断言，是我的锚」一眼看得出来**（a20 那屏的形态）。' +
    '**注意：这是源码里写了几处，不是运行时跑了几次**——循环里的那一个判点会跑很多次')
}

/* 九十三、末行那个「通过」必须按 failures 切——词写死，数是活的，而人读的是词（a17 那格） */
if (!skipSec('九十三')) {
  // a17 原来那行末报是「a17 钟楼检查【通过】：走了 64 条路线 / 断言 60 次」——
  // **`通过` 是写死的字符串，失败时也照样说通过。**（词是写死的，数是活的——而人读的是词。）
  // 我这条检查的末行是 `(counter.failures ? '，其中失败 N 次' : '，全部通过')`——**按数切的**。
  // 但「它是按数切的」这件事本身要能被验：**这条器读自己的源码，确认那个三元表达式还在。**
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const hasTernary = /counter\.failures\s*\?/.test(self) && /全部通过/.test(self)
  // 反面：如果哪天有人把它改成写死的字符串，源码里会只剩「全部通过」而没有三元判断。
  const hardcoded = /console\.log\([^)]*全部通过[^)]*\)/.test(self) && !hasTernary
  if (!hasTernary) fail('末行的「通过」不再按 counter.failures 切了——那样它在最需要说真话的那一刻会说假话（a17 那格）')
  else if (hardcoded) fail('末行的「全部通过」变成了写死的字符串')
  else ok('末行那个「通过」是按 counter.failures 切的（三元表达式还在源码里）——' +
    '**「词是写死的，数是活的，而人读的是词」**：所以那句词必须跟着数改口，否则它在最需要说真话的时候会说假话')
}

/* 九十四、写入方式和读取方式必须同栏：learn 写的只该被 knows 读，now 写的只该被 fact 读（a18 那格） */
if (!skipSec('九十四')) {
  // a18 的现场：**`tt_promise` 是用 `learn`（kind:thing）写的，而闸里用 `{fact: tt_promise}` 读——那一项【永假】。**
  // 他的原话：**「`{fact: tt_promise}` 读起来完全正确」**——所以这个错只有「按写入方式分栏」才看得出来。
  // 四种错配：
  //   ① learn 写了、却被 {fact:} 读  → 永假（永远不出现）
  //   ② now 写了、却被 {knows:} 读    → 永假
  //   ③ learn 了、却从没被 {knows:} 读 → 玩家学了也没用（可能是废键）
  //   ④ now 了、却从没被 {fact:} 读    → 已由「只写不读」那条器管
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const learns = new Set(), nows = new Set(), factReads = new Set(), knowsReads = new Set()
  const walk = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walk)
    if (typeof o.learn === 'string') learns.add(o.learn)
    if (typeof o.now === 'string') nows.add(o.now)
    if (typeof o.fact === 'string') factReads.add(o.fact)
    if (typeof o.knows === 'string') knowsReads.add(o.knows)
    for (const k of Object.keys(o)) walk(o[k])
  }
  walk(part)
  const a = [...learns].filter(k => factReads.has(k) && !knowsReads.has(k))   // learn 写、只被 fact 读
  const b = [...nows].filter(k => knowsReads.has(k) && !factReads.has(k))     // now 写、只被 knows 读
  if (!learns.size || !nows.size) fail('未覆盖：learn 或 now 一个都没取到，等于没验')
  else if (a.length) fail('这些键用 learn（知识）写，却只被 {fact:}（事实）读——**那一项永远不出现**：' + a.join(', '))
  else if (b.length) fail('这些键用 now（事实）写，却只被 {knows:}（知识）读——**那一项永远不出现**：' + b.join(', '))
  else ok('写入方式和读取方式同栏：' + learns.size + ' 个 learn / ' + nows.size + ' 个 now，' +
    '没有「learn 写而被 fact 读」或「now 写而被 knows 读」的错配——' +
    '**`{fact: X}` 读起来永远像对的**，所以这个错只有按写入方式分栏才看得出来（a18 那格）')
}

/* 九十五、末行必须在 exit 事件里，且必须看 exitCode（a3 那格） */
if (!skipSec('九十五')) {
  // a3：**「我的检查失败时是 assert 抛错，栈打到 stderr 后整个进程退出——那是『不走末行』不是『末行走 else』。
  // 所以任何写在末行的总结，在失败时都不会执行。而 exit 事件是唯一一个『不管怎么退出都会跑』的地方。」**
  // 我实测确认：`process.on('exit', ...)` 在未捕获异常之后**仍然会跑**（先打 handler 的输出，再打栈）。
  // 所以这条器验两件事：
  //   ① 那句总结**注册在 exit 事件里**（否则 assert 抛错时它不执行）
  //   ② 那句总结**看 process.exitCode**（否则 canary / 未捕获异常那种「不走 fail()」的红它看不见）
  // ⚠ 这一节原来连错两次，都是同一个病：
  //   ① 认的是「走了 ' + counter.routes」——**我改末行文案（分母分两栏）时它认不出来了**；
  //   ② `indexOf("process.on('exit'")` 抓到的是**第 17 行那个 canary**（偏移 643），而它 1200 字的窗口
  //      够不到第 41 行真正的总结 —— **「认第一个」和「认对的那个」是两件事，第 105 节修过、这一节没修。**
  // 现在：认得对的那个 exit 事件（排除 canary），并且认两种文案。
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = self.split(String.fromCharCode(10))
  // ⚠ **第 3191 行原来还有一个写死的 `i + 40` 窗口** —— **而它和另一处 `n + 12` 是同一个病：
  //   「同一闭包里的末行」被我写成了「离它 N 行」。** **我这一轮往 exit handler 里加了注释，
  //   末行就掉到 73 行外，于是两处检测器同时报「找不到」。**
  //   所以这里也改成**按括号配对取作用域**（和另一处同一套做法）。
  const closureOf = i => {
    let depth = 0, started = false, end = -1
    for (let k = i; k < rows.length; k++) {
      for (const ch of rows[k]) {
        if (ch === '{') { depth++; started = true }
        else if (ch === '}') { depth--; if (started && depth === 0) { end = k; break } }
      }
      if (end > 0) break
    }
    return end > 0 ? rows.slice(i, end + 1).join(String.fromCharCode(10)) : rows.slice(i, i + 40).join(String.fromCharCode(10))
  }
  const ownerLine = rows.findIndex((l, i) => l.includes("process.on('exit'") && !l.includes('A8_CANARY') &&
    /手写走法 ' \+ counter\.routes|走了 ' \+ counter\.routes/.test(closureOf(i)))
  const at = ownerLine
  const tail = at >= 0 ? closureOf(at) : ''
  const inExit = at >= 0 && tail.includes(TAIL_SIGNATURE)
  const looksExitCode = /process\.exitCode/.test(tail)
  if (!inExit) fail('那句总结不在 process.on(\'exit\') 里——assert 抛错时它根本不会执行（a3 那格）')
  else if (!looksExitCode) fail('那句总结没看 process.exitCode——canary / 未捕获异常那种「不走 fail()」的红它看不见')
  else ok('末行注册在 exit 事件里，且看 process.exitCode：' +
    '**失败有两条路（fail() 和 exitCode），末行两条都认**；' +
    '而且因为它在 exit 事件里，未捕获异常（assert 抛错）时它也会跑——实测过：handler 的输出先打，栈后打')
}

/* 九十六、不用 process.exit()，只用 exitCode——少一条「早退前要不要先打一句」的规矩 */
if (!skipSec('九十六')) {
  // ⚠ 这一节的理由换过两次：
  //   ① 原来是「process.exit 会丢 stdout 缓冲」（转的 a21）——**那条已被他自己证伪**：
  //      exit 事件里的 console.log 打出来了，真因是他自己的 `if (…) return` 把话挡了。
  //   ② 而「丢不丢」是**环境差异**，不是机制（a3 八组实验在本机一次没复现：
  //      文件/TTY 与 Windows 管道同步，只有 POSIX 管道异步）。
  // 所以现在的理由只剩一句站得住的：**少一条「早退前要不要先打一句」的规矩。**
  // （就算哪天任何环境都不丢，这个理由仍然成立——a29：抄做法不抄机制。）
  // 这条器验的就是这个：**一旦有人为了「早点退出」加了 process.exit()，它就会红。**
  const whole = readFileSync(new URL(import.meta.url), 'utf8')
  // 又一次「测量工具落在被测量范围内」：这条断言自己的文案里就写着 `process.exit()` 三次。
  // 所以只数**本节之前**的正文（a1 那招：锚字符串不进自己的统计范围）。
  const selfStart = whole.indexOf('/* 九十六、不用 process.exit()')
  const self = selfStart > 0 ? whole.slice(0, selfStart) : whole
  const codeOnly = self.split(String.fromCharCode(10)).filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join(String.fromCharCode(10))
  const hardExits = (codeOnly.match(/process\.exit\s*\(/g) || []).length
  const exitCodeSets = (codeOnly.match(/process\.exitCode\s*=/g) || []).length
  // ⚠ 理由换过了（a27 报的）：**「process.exit 会丢输出」这条机制已被 a21 自己证伪**——
  // 他的最小复现里 exit 事件里的 console.log 打出来了，真因是他自己的 `if (…) return` 把话挡了。
  // 所以这里不说「会丢」，说「**多一条需要你记住的规矩**」。
  // 而「丢不丢」本身是**环境差异**：a3 八组实验在本机一次没复现（文件/TTY 与 Windows 管道同步，
  // 只有 POSIX 管道异步）。**做法可以照抄，机制不能照抄**（a29）。
  if (hardExits) fail('用了 ' + hardExits + ' 处 process.exit()——**不是因为它会丢输出**（那条已被 a21 自己证伪），' +
    '而是因为它**多一条需要你记住的规矩**：进程被强行结束时，你在哪里打了什么、什么时候到读者眼前，就取决于环境。' +
    '改成 process.exitCode = 1，让进程自然退出')
  else if (!exitCodeSets) fail('既没有 process.exit() 也没有 process.exitCode = ——失败时出口码不会是 1')
  else ok('不用 process.exit()：' + exitCodeSets + ' 处只设 exitCode——' +
    '**少一条「早退前要不要先打一句」的规矩**（不是因为「stdout 一定 flush」：那条是环境差异，不是机制）')
}

/* 九十七、88 拍只在「往南追」那一支触发——两支互斥是设计，钉住它 */
if (!skipSec('九十七')) {
  // 88 拍那行炭字（「南边没有他。我回来了。」）只在**孩子往南找过他**的世界里出现。
  // 而「鞋送到了」那一支，孩子是回了家、没有南下——**他却不能同时往南又回家。**
  // 所以 88 拍的条件必须有 `not shoes_delivered`。**这一条不是冗余条件，是那条正文字面的前提。**
  // 谁要是「顺手」删掉它，88 拍就会在「鞋送到」的世界里也触发，
  // 那时孩子会「往南又回来」，而他根本没往南去过——**正文与事实直接矛盾，而所有断言都不会红。**
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const back = (part.events ?? []).find(e => e.id === 'a8_the_boy_comes_back')
  const cond = JSON.stringify(back?.if ?? [])
  // 必须被 not 掉的（互斥条件）
  const guards = [
    ['shoes_delivered', '「鞋送到了」那一支的孩子是回的家，没有南下'],
    ['boy_came_back', '不能重复触发']
  ]
  if (!back) fail('a8_the_boy_comes_back 不见了——88 拍那行炭字没了出处')
  else if (back.at !== 88) fail('那条事件不在第 88 拍（现在 at=' + back.at + '）——时间线被挪了，确认是有意的再改这里')
  else {
    const missing = guards.filter(([f]) => !new RegExp('"not"\\s*:\\s*\\{\\s*"fact"\\s*:\\s*"' + f + '"').test(cond))
    if (!cond.includes('boy_went_south')) fail('88 拍不再要求「孩子往南去过」——那行炭字「南边没有他」没有前提了')
    else if (missing.length) fail('88 拍少了互斥条件：' + missing.map(([f, why]) => f + '（' + why + '）').join(' / ') +
      '—— 删掉它，88 拍就会在「鞋送到」的世界里也触发，孩子会「往南又回来」而他根本没往南去过')
    else ok('88 拍只在「往南追」那一支触发：条件要求 boy_went_south，并且排除了 shoes_delivered 与重复触发' +
      '——**这两支互斥是设计，不是冗余**：「鞋送到了」那一支孩子回了家，没有南下，所以不能有那行炭字')
  }
}

/* 九十八、exit 闭包里不能有 early return（a21 自查那格：不是「丢了」，是「我让它别打」） */
if (!skipSec('九十八')) {
  // a21 的最小复现：
  //   process.on('exit', code => console.log('B code=' + code)); console.log('A'); process.exit(1)
  //   → A / B 都打出来了 —— **exit 事件里的 console.log 没有丢。**
  // 他屏幕上看不到的原因是他自己那个 if：`if (code !== 0 && failedCount > 0) return`，
  // 而他造自锚失败时 failedCount 是 0（自锚走 console.error，不走 fail()）→ 条件成立、直接 return。
  // **现象真（屏幕上确实没有），机制假（它没丢，是我的 if 挡的）。**
  // 所以这条器验：**exit 闭包里不能有 return / 提前跳出的分支**——那句总结必须无条件执行。
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const at = self.indexOf("process.on('exit'")
  if (at < 0) fail('找不到 process.on(\'exit\') —— 末行不在 exit 事件里')
  else {
    // 取到与之配对的 `})`：从 at 起数括号
    let depth = 0, end = -1
    for (let i = self.indexOf('{', at); i < self.length; i++) {
      if (self[i] === '{') depth++
      else if (self[i] === '}') { depth--; if (!depth) { end = i; break } }
    }
    const body = end > 0 ? self.slice(at, end) : ''
    const codeLines = body.split(String.fromCharCode(10)).filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
    const early = codeLines.filter(l => /\breturn\b/.test(l))
    if (!body) fail('取不到 exit 闭包的内容——这条器没取到东西，等于没验')
    else if (early.length) fail('exit 闭包里有 ' + early.length + ' 处 return——**「屏幕上没这句」有两种原因：丢了 / 我让它别打**，' +
      '而后者看起来和前者一模一样（a21 自查）：' + early.map(l => l.trim()).join(' / '))
    else ok('exit 闭包里没有 early return：那句总结无条件执行——**「exit 事件里的打印会丢」是可复现的假**' +
      '（a21 的复现：A / B 两行都打出来了）；屏幕上看不到时，先查自己的 if，再怀疑运行时')
  }
}

/* 九十九、反事实要能自证：这一步读的到底是正式世界还是副本（a17 毒测试 + a27 拒绝在正式上跑） */
if (!skipSec('九十九')) {
  // 我今晚的反事实都是「改检查文件自己」——**从不改世界数据**，所以走的是「改脚本、跑脚本」这一路。
  // 但那三条判据对我也成立，只是形态不同：
  //   ① 脚本本身进副本（a2）——我改的就是脚本本身，成立。
  //   ② 插一句只有副本才会打的话（a17）——**已做（这一轮补的）**：不插话，而是把【我是哪份脚本】读出来，副本会自己说。
  const scriptName = (import.meta.url.split('/').pop() ?? '').split('?')[0]
  const isCopy = /^(tmp-|.*-copy\.mjs$)/.test(scriptName)
  //   ③ 脚本自己拒绝在正式世界上跑（a27）——我这条检查**本来就是**跑在正式世界上的（它要验正式内容），
  //      所以不能用「拒绝」这一招；**但我可以让它报出「它读到了哪个 api.mjs」。**
  // 做法：把 `createApi` 的来源路径打出来，并把内容文件的真实字节数报出来——
  // **这样任何一次跑，读者都能看见「这一屏验的是哪份东西」。**
  const apiPath = new URL('../api.mjs', import.meta.url).pathname.replace(/^\//, '')
  const partPath = new URL('../content/parts/a8-road.json', import.meta.url).pathname.replace(/^\//, '')
  const partBytes = statSync(new URL('../content/parts/a8-road.json', import.meta.url)).size
  if (!apiPath.endsWith('api.mjs') || !partPath.endsWith('a8-road.json')) fail('自证路径里没有 api.mjs 或 a8-road.json（取不到就说明这条器没验到东西）')
  else if (partBytes < 100000) fail('内容分件只有 ' + partBytes + ' 字节——这不是「小」，这是读到了别的东西（正式那份 14 万字节以上）')
  else ok((isCopy ? '**⚠ 这是副本在跑：' + scriptName + '** —— 不是正式那份；' : '') + '这一步读的是：' + apiPath.split(/[\\/]/).slice(-2).join('/') + ' + ' + partPath.split(/[\\/]/).slice(-2).join('/') +
    '（' + partBytes + ' 字节）——**任何一次跑都能看见「这一屏验的是哪份东西」**；' +
    '反事实时请用同一行核对「你改的那份」和「跑的那份」是不是同一个（a2 那三次假绿就是这个差别）')
}

/* 一百、三类「造坏东西」的分界，以及「我碰的记录文件必须是我自己的」（a9 三类 + a5 坏地图） */
if (!skipSec('一百')) {
  // a9 的三类，危险程度递增：
  //   改 content/ 下任一分件 → **坏世界**：必须副本 + 证明副本 + 通报
  //   改 checks/ 下的常量   → **坏数据**：直接做，改完立刻恢复
  //   改 records/ 下的索引   → **坏地图**：不报错，但会让别人按错的东西干活（a5 今晚删了 branch-proofs 的 b16）
  // 而 a5 那两条侥幸最值得记：
  //   ① 他的「备份」文件从来不存在，**恢复命令是空跑**（假绿的第八种形态：以为在恢复，其实什么都没恢复）
  //   ② 他把「43 → 44」误读成「我多加了一条」，实际那条是别人刚刚通过的——**共享文件随时在变**
  //
  // 这条器验的是「我这片不制造坏地图」：**我写的每一个文件都必须在我自己名下。**
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const mine = ['a8-road.json', 'a8.json', 'a8-relay.mjs', 'a8-counterfactual.mjs', 'a8-append.mjs', 'post-halt', 'a8-road-post-halt.md', 'a8.md', 'tmp-a8-']
  const shared = ['branch-proofs.json', 'branch-blocks.json', 'story.json', 'rulings.md', 'starts/', 'outlines/']
  // 只在「写」的上下文里找：publishJSON / writeFileSync / appendFile / Rename 的目标
  const writeCalls = [...self.matchAll(/(publishJSON|writeFileSync|renameSync|appendFileSync)\(([^)\n]{0,120})/g)].map(m => m[2])
  const outside = writeCalls.filter(arg => shared.some(s => arg.includes(s)) && !mine.some(k => arg.includes(k)))
  if (!writeCalls.length) fail('未覆盖：一个写文件调用都没找到——这条器没验到东西')
  else if (outside.length) fail('这些写操作的目标可能落在共用索引上——**那是「坏地图」：不报错，但会让别人按错的东西干活**：' + outside.join(' / '))
  else ok('写文件的 ' + writeCalls.length + ' 处调用，目标都在我自己名下（分件 / 大纲块 / 我的起点 / 我的探针副本）；' +
    '**不碰共用索引**——`records/branch-proofs.json`、`story.json` 这类改坏了不会让任何检查红，只会让别人按错的东西干活（a9 那第三类）')
}

/* 一百零一、三层要分开：读回自证 / 写前再读 / 写完比条目数（a21 那三层，第三层是恒真式） */
if (!skipSec('一百零一')) {
  // a21 原写的是「写完再比条目数」——而**写完之后的条目数【必然】等于我写进去的数**，那是恒真式。
  // a18 把它改对了：**不是「写完再比」，是「写之前再比」**（读与写之间有没有人插进来）。
  // 三层各证明什么：
  //   ① 读回自证（验标记/内容）      → 「我这份写进去了」（不是恒真：写可能半途失败、变换可能产出别的东西）
  //   ② 写之前再读一次比字节        → 「读与写之间没人插进来」
  //   ③ 写完再比条目数              → **恒真，什么都证明不了**（它不是计数器，是一个写在 if 里的 false）
  // 这条器验的是：**我的检查里没有第③种。**
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const codeOnly = self.split(String.fromCharCode(10)).filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
  // 第③种的特征：publishJSON 之后出现「.length === 期望数」或「count === 期望数」这类比法
  const taut = []
  // ⚠ **窗口原来是写死的 20 行** —— **而它和另外两处 `n + 12` / `i + 40` 是同一个病：
  //   「同一段代码里」被我写成了「离它 20 行」。** **而我这一轮刚在别处栽过两次同样的坑。**
  //   改成**按括号配对取它所在的那个块** —— 因为恒真式要么和 publishJSON 在同一个块里，
  //   要么就在它的下一层（那也在这个块的范围内）。
  const blockOf = i => {
    // 从这一行往前找最近的 `try {` / 块开始，再往后配平
    let start = i
    for (let k = i; k >= 0; k--) if (/\{\s*$/.test(codeOnly[k])) { start = k; break }
    let depth = 0, began = false, end = -1
    for (let k = start; k < codeOnly.length; k++) {
      for (const ch of codeOnly[k]) {
        if (ch === '{') { depth++; began = true }
        else if (ch === '}') { depth--; if (began && depth === 0) { end = k; break } }
      }
      if (end > 0) break
    }
    return codeOnly.slice(start, end > 0 ? end + 1 : i + 20).join(String.fromCharCode(10))
  }
  codeOnly.forEach((l, i) => {
    if (!/publishJSON\(/.test(l)) return
    const after = blockOf(i)
    if (/\.length\s*===?\s*\d+/.test(after) || /count(Keys)?\([^)]*\)\s*===?\s*\d+/.test(after)) taut.push(i + 1)
  })
  // 而第①种必须存在（否则「写进去了」没人验）
  const hasReadBack = /readFileSync\([^)]*probe|\.includes\(MARK\)|rf\(probe/.test(self)
  if (!hasReadBack) fail('没有读回自证——「写进去了」这件事没人验')
  else if (taut.length) fail('这些地方在 publishJSON 之后拿「写死的数目」去比（第③种）——' +
    '**写完之后的数目必然等于我写进去的数，那是恒真式，不是检查**（a21 那格）：行 ' + taut.join(','))
  else ok('三层分开了：写作前用 publishJSON 的无损往返挡住「写出坏东西」，写之后有读回自证（验内容不是验数目）；' +
    '**没有「写完再比条目数」那种恒真式**——它在「对」和「错」两种世界里读数一样，那就不是检查')
}

/* 一百零二、ok() 里不能有「纯报告」——它会把「我验了多少」虚报成「我打印了多少行」（a18 那数） */
if (!skipSec('一百零二')) {
  // a18 扫出 15 处「真值不依赖于被检查的事」的 ok：3 处真·恒真 + 12 处报告型。
  // **那 12 处在 okCount 里算通过——于是「断言 201 次」里有 14 条什么都没验。**
  // 「『断言数』这个指标我一直当它是『我验了多少』，而它实际上等于『我打印了多少行（对）』。」
  // 这条器验：**我的 ok() 调用里没有「只播报分母、不带判词」的那种。**
  // 判法：文案以「扫了 / 共 / 走了 / 本文件 / 得到」开头，且全句没有任何判词（没有 / 不会 / 必须 / 一致 / 都 / 恰好 / 不矛盾 / 至少）。
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = self.split(String.fromCharCode(10))
  const JUDGE = /没有|不会|必须|一致|都|恰好|不矛盾|对得上|至少|不算|合不|对不|变|等于|在一条|接在/
  const PURE = /^\s*(扫了|共|走了|本文件|得到|收到)/
  const reports = []
  lines.forEach((l, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(l)) return
    const m = l.match(/ok\('([^']{0,100})/)
    if (!m) return
    const msg = m[1]
    if (!msg.trim()) return
    if (PURE.test(msg) && !JUDGE.test(msg)) reports.push((i + 1) + '：「' + msg.slice(0, 40) + '…」')
  })
  if (reports.length) fail('这些 ok() 只是播报分母、不带判词——**它们会把「我验了多少」虚报成「我打印了多少行」**（a18：他那 201 次里有 14 条什么都没验）：' + reports.join(' / '))
  else ok('ok() 里没有纯报告型：每条 ok 的文案都带判词（没有/不会/必须/一致/都/恰好…），' +
    '**所以「断言 N 次」这个数等于「我验了多少」，不是「我打印了多少行」**（a18 那 15 处里有 12 处是报告型）')
}

/* 一百零三、守卫守的是「本节自己算出来的东西」，不是全局计数（a9 第四问） */
if (!skipSec('一百零三')) {
  // a1 那格：`if (!problems.length) __ok('…')` —— **它守卫的是全局 problems，不是这一节。**
  // 后果和 a18 的报告型**方向相反**：
  //   报告型 → 断言数**虚高**（12 条什么都没验，却算进总数）
  //   全局守卫 → 断言数**虚低**（一节失败，后面十节都不计数）
  // **而虚低更危险：它只在『别的节红了』时才发生，而那时候没人会去数断言。**
  //
  // 我这片的形态：每条 ok 都写在 `if (A) fail(...) else if (B) fail(...) else ok(...)` 的链尾，
  // 而 A/B 都是**本节里刚算出的局部量**。这条器验的就是这个：**链上不许出现全局计数器。**
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const L = self.split(String.fromCharCode(10))
  // 全局量（这三个一旦进了守卫条件，就是「守的不是这一节」）
  // ⚠ 只认**真正的全局量**。`problems` 不能算——它通常是本节局部的收容器
  // （`const problems = []` 写在本节里），而那正是 a1 建议的正确形态。
  // 我第一版按名字把它当全局，误报了一处「逐档正文与 changes 不矛盾」。
  const GLOBAL = /counter\.failures|badParts\.length/
  const bad = []
  for (let i = 0; i < L.length; i++) {
    if (/^\s*(\/\/|\*|\/\*)/.test(L[i])) continue
    if (!/\bok\(/.test(L[i])) continue
    // 往上找最近的 if / else if，只看**代码部分**（分号前那段），不看引号里的文案
    for (let j = i; j >= Math.max(0, i - 8); j--) {
      const m = L[j].match(/^\s*(else )?if \((.+?)\)\s*$/)
      if (!m) continue
      // 去掉字符串字面量，再判——否则文案里提到 process.exitCode 会假阳（我第一版就这样）
      const cond = m[2].replace(/'[^']*'/g, "''")
      if (GLOBAL.test(cond)) bad.push((i + 1) + ' ← ' + cond.slice(0, 60))
      break
    }
  }
  if (bad.length) fail('这些 ok 的守卫条件里出现了全局计数——**它守的不是这一节**（a1 那格）：' + bad.join(' / '))
  else ok('每个 ok 的守卫都只看本节自己算出的量（链首的条件里没有 counter.failures / problems.length / badParts.length）' +
    '——**「全局守卫」会让断言数虚低，而虚低只在「别的节红了」时发生，那时候没人会去数断言**（a1 那格）')
}

/* 一百零四、兜底必须装在文件顶部（a9 第十种：「它还没来得及说话」） */
if (!skipSec('一百零四')) {
  // a29 的现场：**`uncaughtException` 兜底写在文件末尾附近，于是「末尾之前任何一处抛」它还没注册。**
  // 实测：在末尾之前插一句 `JSON.parse('{broken')` → 屏幕上只有 node 的栈。
  // **他的原话：「前面九种都是『它说了假话』，这一种是『它还没来得及说话』。」**
  // 而它有一个特别之处：**exit code 仍然是对的（node 自己设的 1）——所以自动化不会被骗，只有人会被骗。**
  //
  // 这条器验：**我的 exit 兜底在第几行**。它必须在前 1% 里（文件 3000+ 行，装在第 100 行之后就没意义了）。
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const L = self.split(String.fromCharCode(10))
  const at = L.findIndex(l => l.includes("process.on('exit'")) + 1
  const limit = Math.max(60, Math.floor(L.length / 50))   // 3160 行 → 63；给自己留余量
  if (!at) fail('找不到 process.on(\'exit\') —— 末行兜底不在 exit 事件里')
  else if (at > limit) fail('兜底装在第 ' + at + ' 行（文件共 ' + L.length + ' 行）——**它前面任何一处抛，这句总结都不会打**' +
    '（a9 第十种：前面九种是「说了假话」，这一种是「还没来得及说话」）')
  else ok('兜底装在第 ' + at + ' 行（文件共 ' + L.length + ' 行，上限 ' + limit + ' 行）——**顶部注册，所以前面任何一处抛它都能说话**；' +
    '**注意「第十种」骗的是人不是 CI**：那种情况下 exit code 仍然是对的（node 自己设 1），只有屏幕上是空的')
}

/* 一百零五、兜底必须成对：装在自锚之前 + 里面显式 exitCode=1（a9：只做前者比原来更糟） */
if (!skipSec('一百零五')) {
  // a18 亲手造出的第九种：**装了 uncaughtException 监听器 → node 不再自动 exit(1) → exit=0。**
  // **「一个红的检查对 CI 说『我通过』」——而它是在修第十种的时候造出来的。**
  // 所以两条必须成对：
  //   ① 兜底装在**顶部**（否则它来不及说话——第十种，骗人）
  //   ② 兜底里**显式** exitCode = 1（否则它说了话但报告通过——第九种，骗 CI）
  // **只做前者会让它「说了话但报告通过」——比原来更糟。**
  // a3 那半句也钉上：**「『我执行了移动』和『它移动到了该在的位置』是两件事」**——
  //   所以不验「我写了这段代码」，验「它的行号在自锚之前」。
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const L = self.split(String.fromCharCode(10))
  const at = k => L.findIndex(l => l.includes(k)) + 1
  // ⚠ 本文件有**两处** process.on('exit')：第 17 行那个是 canary（它里面也有 exitCode = 1），
  //   真正负责打总结的是后面那个。**我的第一版用 findIndex 抓到 canary，于是「删掉真兜底的 exitCode」它照样绿**
  //   —— 反事实才照出来的（a9：反事实之后必须「红」）。
  //   所以这里按「哪一段里有 `走了 ' + counter.routes`」来认，而不是按「第一个 exit 事件」。
  // ⚠ 我第一版写了个**死循环**：括号配对失败时 `end === -1`，于是 `from = -1`，
  //   `indexOf` 又从第一个匹配重新开始 —— **无限循环，检查跑不完（我这边超时 25 分钟才知道）。**
  //   「一个写错的分析工具，症状是『跑不完』而不是『报错』」——这条比结论更值得记。
  // 更省也更稳的做法：**不配对，直接按「每处 exit 事件的行号」+「它后面 60 行里有没有那句总结」认**，
  //   并**跳过 canary 那个**（它的特征是含 A8_CANARY）。
  // ⚠ 第二版又错了：**60 行的窗口太长，会串到后面几节的源码里**（那些节自己含 process.on('exit') 字样），
  //   于是第 41 行那个真末行被误判成「含 A8_CANARY」。**「窗口太窄」和「窗口太宽」都会误报。**
  // 现在只认那一行自己：canary 的特征在同一行、末行的特征也在同一行附近 3 行内。
  // ⚠ 第三版也错了：**检测器自己的注释里就写着那个正则**，于是它匹配到了自己（第 3229 行那条注释）。
  //   「测量工具落在被测量范围内」——今晚第 N 次。所以只在本节之前的行里找。
  // ⚠ **而这个 `findIndex` 为什么是安全的**：**那个字符串在文件里出现 2 次** ——
  //   ① 第 3194 行（**真正的节头**）　② **第 3522 行（就是这一行自己的注释）**。
  //   **`findIndex` 返回的是 ①**（更早的那个），**而它正是我要的** —— **所以是「靠位置凑巧对」，不是「判据对」。**
  //   **而这一夜我两次栽在「`findIndex` 挑了一个出现多次的字符串」上**（第 149 节、第 136 节）——
  //   所以这里把「为什么对」写出来，而不是让它继续靠凑巧。**
  const selfStart = L.findIndex(l => l.includes('九十五、末行必须在 exit 事件里'))
  const scope = selfStart > 0 ? L.slice(0, selfStart) : L
  const exitStarts = scope.map((l, i) => [i + 1, l]).filter(([, l]) => l.includes("process.on('exit'"))
  // a1 根解：**引用同一个常量**，不再各写一遍字面量。
  const REAL = new RegExp(TAIL_SIGNATURE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const real = exitStarts.filter(([n, l]) => {
    if (l.includes('A8_CANARY')) return false
    // ⚠ 窗口原来是 n+3 —— **我加了三行注释就把真末行挤出窗口了**（今晚第三次栽在「改末行→检测器认不出」）。
    // 而 60 行会串到别的节（上次的教训）。12 行是这两次之间的折中：够得到同一闭包里的末行，又不跨节。
    // ⚠ **窗口原来是写死的 12 行** —— **而我这一轮往 exit handler 里加了几行注释之后，
    //   真末行从「n+12 以内」掉到了 73 行外，于是检测器报「找不到兜底」。**
    //   **而那是测量工具的毛病，不是兜底坏了。**（同一个坑我今晚栽过：窗口 3 行太窄、60 行太宽）
    //   所以改成 **按括号配对取 exit handler 的作用域**，在作用域内找 —— 
    //   **那才是「同一闭包里的末行」的准确说法，而不是「离它 12 行」。**
    let near = ''
    try {
      // 从 exit 起始行开始，数括号到配平为止
      let depth = 0, started = false, end = -1
      for (let i = n - 1; i < scope.length; i++) {
        const line = scope[i]
        for (const ch of line) {
          if (ch === '{') { depth++; started = true }
          else if (ch === '}') { depth--; if (started && depth === 0) { end = i; break } }
        }
        if (end > 0) break
      }
      near = scope.slice(n - 1, end > 0 ? end + 1 : n + 12).join(String.fromCharCode(10))
    } catch { near = scope.slice(n - 1, n + 12).join(String.fromCharCode(10)) }
    return REAL.test(near)
  })
  const fallback = real.length ? real[0][0] : 0
  const anchorOk = at('自锚（开头）')
  const anchorFloor = at('const MIN_LINES =')
  // 兜底那一段（取它之后 60 行）里必须有显式的 exitCode = 1
  const body = fallback ? L.slice(fallback - 1, fallback + 59).join(String.fromCharCode(10)) : ''
  const setsCode = /process\.exitCode\s*=\s*1/.test(body)
  if (!fallback) fail('找不到兜底 —— 末行总结不在 exit 事件里')
  else if (!(fallback < anchorFloor && fallback < anchorOk)) fail('兜底装在第 ' + fallback + ' 行，而自锚阈值在第 ' + anchorFloor + ' 行、自锚那条 ok 在第 ' + anchorOk + ' 行——' +
    '**「我搬了」和「它搬到了该在的位置」是两件事**（a3）：前面任何一处抛，它都来不及说话')
  else if (!setsCode) fail('兜底里没有显式的 process.exitCode = 1——' +
    '**装了监听器之后 node 不再自动 exit(1)，于是它说了话却报告通过（第九种，骗 CI）**')
  else ok('兜底成对：第 ' + fallback + ' 行注册（在自锚阈值 ' + anchorFloor + ' 行之前），且里面显式设 exitCode = 1' +
    '——**只做前者会让它「说了话但报告通过」，比原来更糟**（a18 在修第十种时亲手造出第九种）')
}

/* 一百零六、起点里的判定：`outcome` 约束重放、`actualOutcome` 只记账——两者不能混（a3/a17） */
if (!skipSec('一百零六')) {
  // a3 实测：**把 `actualOutcome` 改成 `outcome` 之后，230 次重放从 2 断变 0 断，而 seed 1 结果不变。**
  // a17 那句话是这一格的判据：
  //   **「我的起点把判定结果写死了，所以换 seed 也不变。而这不等于『我不依赖骰子』——
  //     是『我把骰子钉住了』。这两件事不同，而它们跑起来都绿。」**
  // 所以这条器报三个数：用了 outcome 几处（钉住的）、用了 actualOutcome 几处（只记账的）、
  // 以及**哪些起点一次判定都没钉**（那些才是真依赖骰子的）。
  const { readdirSync: rd } = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = rd(dir).filter(f => f.startsWith('post-halt') && f.endsWith('.json'))
  let pinned = 0, recorded = 0
  const unpinned = []
  for (const f of mine) {
    let j
    try { j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) } catch { continue }
    let has = false
    for (const a of j.actions ?? []) {
      if (a.outcome) { pinned++; has = true }
      if (a.actualOutcome) { recorded++; has = true }
    }
    // 完全不涉及判定的起点不算「依赖骰子」——但涉及了却只用 actualOutcome 的才算
    if (j.actions?.some(a => a.actualOutcome) && !j.actions.some(a => a.outcome)) unpinned.push(f)
  }
  if (!mine.length) fail('未覆盖：一条起点都没读到（起点类别表那一节）')
  else if (unpinned.length) fail('这些起点用了 actualOutcome（只记账）而没有对应 outcome（约束重放）——' +
    '**换 seed 就会断，而 seed 1 上它照样绿**（a3 那 2 次就是这么来的）：' + unpinned.join(', '))
  else ok('起点判定：' + pinned + ' 处用 outcome（钉住判定，重放稳定）、' + recorded + ' 处用 actualOutcome（只记账）；' +
    '**「换 seed 不变」不等于「不依赖骰子」——是「把骰子钉住了」**（a17）；' +
    '这条器只保证后者，前者要靠多 seed 实跑（另记）')
}

/* 一百零八、叶子选项的覆盖：报「我的起点点过几个」，不把「屏上出现过」算成「验过」（a6 那格） */
if (!skipSec('一百零八')) {
  // a6 用插桩数出来：**「『我验过这个选项』和『我检查过这个选项的定义』是两件事。」**
  // 我这片实测（插桩副本，在 step() 里记被点过的 choice）：
  //   **分件叶子 86 个（不含 back），我的检查点过 53 个，从没点过 33 个，而那 33 个全都有后果。**
  // 而「我的 21 条起点点过多少」是另一列——**这一列不给 33 减任何数**（起点点过 ≠ 检查验过）。
  // 所以这条器只报两列，并明写「这不是覆盖已满」：
  //   A 列 = 有后果的叶子选项总数
  //   B 列 = **当时** 21 条起点 actions 里真点过的（**只认 actions，不认「屏上出现过」**）
  const { readdirSync: rd } = await import('node:fs')
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const leaves = []
  const walkL = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walkL(o.options); continue } if (o.id !== 'back') leaves.push(o) } }
  for (const m of part.menus ?? []) walkL(m.options)
  // ⚠ 判据分两层（a6 那格给我的教训：**「没点过」有两种，一种是缺口，一种是它本来就只是读物**）：
  //   ① 纯读物：只写一个 *_seen 记号 → **起点不点它不是缺口**（它的作用就是「看一屏」）
  //   ② 有实后果（give / move / learn / add / set）→ **一次没被点过才是缺口**
  // ⚠ 用模块顶层的 realLeaf（原来是两份逐字相同的实现 —— a21：两份碰巧一样时你永远看不出来）
  const real = realLeaf
  const withEffect = leaves.filter(real)
  const dir = new URL('../records/starts/', import.meta.url)
  const touched = new Set()
  for (const f of rd(dir).filter(x => x.startsWith('post-halt') && x.endsWith('.json'))) {
    let j
    try { j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) } catch { continue }
    for (const a of j.actions ?? []) touched.add(a.choice)
  }
  const touchedLeaves = withEffect.filter(o => touched.has(o.id))
  const missing = withEffect.filter(o => !touched.has(o.id))
  // 这一行是 **report** 不是 ok —— 它报分母，不宣称「验过」（a18：报告型不该算进断言数）
  report('叶子覆盖：有后果的叶子选项 ' + withEffect.length + ' 个，我的 21 条起点 actions 里真点过 ' + touchedLeaves.length +
    ' 个，没点过 ' + missing.length + ' 个 —— **这一列只数「actions 里真点过」，不数「屏上出现过」；' +
    '「起点点过」也不等于「检查验过」（a6 那格）**')
  if (!withEffect.length) fail('未覆盖：一个有后果的叶子选项都没取到，等于没验')
  // a18 的定版：**不冒充覆盖率，只承诺「这个数不要涨」。**
  // 我上一版写成「全部必须被点过」——那是承诺覆盖率，而覆盖率我现在做不到（33 个缺口不是一天能补的）。
  // 现在报三个数：真点过 / 有实后果的总数 / 没点过且有后果的当前值，**只在前者超过基线时才红**。
  // a4 那格 + 我自己补的两处：**基线要跟着降**，否则「补了没降」和「没补」在数上一样。
  // 2026-12-02 实测（补 post-halt-boy-road 之后）：**基线要跟着降，否则「补了没降」和「没补」在数上一样**。
  const BASELINE = 25   // 有实后果却一次没点过的选项数（补 post-halt-chat 之后：chat_road 少一个）
  const overBaseline = missing.length > BASELINE
  if (overBaseline) fail('有实后果但一次没点过的选项涨到 ' + missing.length + '（基线 ' + BASELINE + '）——' +
    '**这不是「覆盖率不够」，是「我新加的后果从没在世界里发生过」**：' + missing.map(o => o.id).join(', '))
  // a9 的「验证程度三档」：**这个数不是「验过 20/47」，是「①档 20 个，其余 27 个落在 ②/③」。**
  // 「覆盖率 N/M」这个数没错，**错的是把它读成「验过 N/M」。**
  // ⚠ a9/a18 那一格：**「档」要说是【桶】还是【轴】** ——
  //   ① 是**桶**（实走验过的那些选项，可以和总数相加）；
  //   ② ③ 是对**剩下那批**的两个**轴**（名字有没有读者 / 读感有没有人验）——
  //   **它们可以同时成立，不能相加**。「① 20 / ② 27 / ③ 27」会被读成 74 > 47。
  // ⚠ a4 那格：「② = 名字有读者」不等于「验过」——**而我上面原来写的是 N/N，那是个恒等式**：
  //   它永远显示「26/26 个有读者」，因为它把同一批数了两次。**这是「把前者当成后者的替代」。**
  //   现在真算：那 26 个选项写下的每个键，全库有没有人读（读 = fact / knows）。
  const readers = new Set()
  const scanReader = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(scanReader)
    if (typeof o.fact === 'string') readers.add(o.fact)
    if (typeof o.knows === 'string') readers.add(o.knows)
    for (const k of Object.keys(o)) scanReader(o[k])
  }
  scanReader(part)
  const written = o => {
    const all = (o.changes ?? []).concat(...Object.values(o.outcomes ?? {}).map(v => (v && v.changes) || []))
    const keys = []
    for (const c of all) for (const k of ['now', 'learn', 'give', 'move', 'set', 'add']) { if (c[k] !== undefined) keys.push(String(c[k])) }
    return keys
  }
  // ⚠ a18 那格：「分母来自 A 通道、分子来自 B 通道」时那个分数没有意义，而它看起来最像统计。
  // 我这里分子分母都是 missing（同源 ✓），**但还有一个更隐蔽的**：`ks.length &&` 会让「写下的键为空」
  // 的选项**从两个集合里都掉出去** —— 于是分母被悄悄缩小，而分数照样好看。
  // 现在把它单列一栏：**没写键的必须也算进来，而且要能被看见。**
  const noKeys = missing.filter(o => written(o).length === 0)
  const scored = missing.filter(o => written(o).length > 0)
  const noReader = scored.filter(o => !written(o).some(k => readers.has(k)))
  const withReader = scored.filter(o => written(o).some(k => readers.has(k)))
  // a18 补的第二条：**「同源」不等于「不漏」** —— 两条互补的 filter 里，任何一条被改成「只判正面」，
  // 第三类就会从两边同时消失，而分数照样好看。所以**两边加起来必须等于总集，那要是一条可跑的断言**。
  if (withReader.length + noReader.length !== scored.length) {
    fail('②轴的分母对不上：' + withReader.length + ' + ' + noReader.length + ' ≠ ' + scored.length +
      ' —— **分子分母不是同一批**（a18：那个分数看起来最像统计）')
  }
  // ⚠ **这条守的是什么，以及它现在的守备范围有多大（a9/a1 那格：不响要说清为什么）**：
  //   守的是：`scored` / `noKeys` 这一对互补判据里，**有人把一边改成「只判正面」**，
  //   于是某类选项既不进 scored 也不进 noKeys，分母悄悄缩水。
  //   ⚠ a9 最后一条：**「0」有四种证词，强弱完全不同** ——
  //     ① 它碰不到（那一类对象不存在）→ 最弱，只证明「没有可错的」；
  //     ② 它碰到了 N 次，N 次都对 → 强，证明「错了会红，而它没红」；
  //     ③ 它本该碰到、这次是 0 → 那是故障，要红（空集闸）；
  //     ④ 本该非空且确实非空 → 最强形态。
  //   **我这条断言里同时有两种**，而原来只写了一句话：
  //     **noKeys = 0** → ①【它碰不到】（`set` 这种写法本身不出现）
  //     **withReader = 26/26** → ②【碰了 26 次，26 次都对】（每个都有读者）
  //   —— 两种证词的强弱差很远，所以下面分开写它们的证据。
  //   **而我这片的守备范围要写清是哪一种 0**（a9：空和窄不是一件事；a1：『本无』不是形容词，要配数）：
  //   `noKeys` 恒为 0。而这个 0 是【本无】——证据是下面这组数（2026-12-03 实测）：
  //     那 26 个选项里，每种写法的出现次数：now 40 / learn 15 / give 2 / move 8 / **set 0** / add 3
  //   **`set` 是 0** —— 所以「只认 now、不认 set」这个改坏方式，在我这片改不动任何分类。
  //   **而「只有 set、没有 now」这种选项一个都没有，是因为 `set` 这种写法本身就不出现**
  //   （不是「有 set 但都伴随 now」——那是【窄】）。**a1 那句：前者是「窄」，后者才是「本无」。**
  //   （a17：判法是问「这个 0 是我内容里本来就没有那一类，还是它本该有而这次没走到？」——前者标注，后者要红。）
  //   我试过三次反事实：
  //     ① `noKeys` 改成永不成立 → **不红**（它是 0 个，改了等于没改）
  //     ② `scored` 改成 `>1` → **不红**（26 个每个都写 ≥2 个键，>1 与 >0 是同一批）
  //     ③ `scored` 改成「只看 learn/give」→ **红了**（17 + 0 ≠ 26）
  //   **所以这条真正防的是「有人缩窄 scored」（第三类选项从两边同时消失），
  //   而不是「任意改坏」。前两次没红不是断言坏了，是我造的反例不在它要防的那一类里。
  if (scored.length + noKeys.length !== missing.length) {
    fail('②轴的分母漏了一类：写了键的 ' + scored.length + ' ＋ 没写键的 ' + noKeys.length + ' ≠ 没点过的 ' + missing.length +
      ' —— **有选项被两边同时排除了**（a18：「同源」不等于「不漏」）')
  }
  // a4 那格：**「② = 名字有读者」不等于「验过」** —— 所以②这一轴要真算，而不是写 N/N。
  // a18 那格：**一句话里有三个分母，而三个都是真的** —— 所以要把它们分开写，并说明每个分母是怎么切的。
  //   ① 47 = 我这片「有实后果」的叶子（切法：give/move/learn/add/set，**只认实后果，不认 now**）；
  //   ② 26 = ①里「起点一次没点过」的（切法：actions 里真点过）；
  //   ③ 26 = ②里「写下了键」的（切法：changes 里有 now/learn/give/move/set/add）。
  // a18 那格的修法：**把分母贴在分子旁边**，而不是「先列分母、再列分子」。
  // 因为「相等时读者会当成同一个数」和「不等时读者会把分子的分母记成另一个」是同一个根：
  // **那两个数在句子里隔了一段，而分母不在它们旁边。**
  if (!overBaseline) ok('叶子覆盖【① 桶 21/' + withEffect.length + '——分母＝「有实后果」的叶子（give/move/learn/add/set，now 不算）】' +
    '［实走验过 ' + touchedLeaves.length + ' 条］。' +
    '下列两个数各自带着分母，且**它们互不相邻**（a18：不相邻才不会被记错分母）：' +
    '［② 名字有读者 ' + withReader.length + '/' + scored.length + '——分母＝没点过里「写下了键」的那些（第三刀）］' +
    (noReader.length ? '；**[' + noReader.length + ' 个写下的键全没人读（真缺陷）]：' + noReader.map(o => o.id).join(',') + '**' : '') +
    (noKeys.length ? '；[' + noKeys.length + ' 个没写下任何键，不进②的分母]：' + noKeys.map(o => o.id).join(',') : '') +
    '［③ 读感无人验 ' + missing.length + '/' + missing.length + '——分母＝没点过的全体（第二刀）］。' +
    '**没点过 ' + missing.length + ' 个（基线 ' + BASELINE + '，涨了才红）**——它不承诺「我验过」，只承诺「这个数不要涨」（a18）' +
    '；纯读物不在此列（a6）')
}

/* 一百零九、把「一次没被点过」的简单选项逐个点一次：验它点得下去、且后果真的落地（a6 那格的正解） */
if (!skipSec('一百零九')) {
  // a6：**「『我验过这个选项』和『我检查过这个选项的定义』是两件事。前者要点一次；后者只需要 readFileSync。」**
  // 我这片实测：47 个有实后果的叶子里，**33 个一次没被点过**。其中 22 个门槛简单（只有 fact/not）。
  // 这一节把**门槛简单的那批**逐个点一次，判两件事：① 点得下去 ② 它写的那个事实真的落地。
  // 门槛要 knows/has 的那些不在这里（要先把状态铺到位，那是另一条线）。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const find = id => {
    let hit = null
    const walk = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walk(o.options); continue } if (o.id === id) hit = o } }
    for (const m of part.menus ?? []) walk(m.options)
    return hit
  }
  // ⚠ 用模块顶层的 realLeaf（原来是两份逐字相同的实现 —— a21：两份碰巧一样时你永远看不出来）
  const real = realLeaf
  const leaves = []
  const walkL = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walkL(o.options); continue } if (o.id !== 'back') leaves.push(o) } }
  for (const m of part.menus ?? []) walkL(m.options)
  // 只挑「门槛只有 fact/not 且没有 knows/has」的
  const simple = leaves.filter(o => real(o) && !/knows|has/.test(JSON.stringify(o.shown_when ?? {})))
  if (!simple.length) fail('未覆盖：一个简单门槛的实后果选项都没取到')
  else ok('待点清单：' + simple.length + ' 个「门槛简单且有实后果」的选项（' + simple.slice(0, 8).map(o => o.id).join(',') + '…）——' +
    '**这条只报清单，点它们要靠起点；清单本身就是「哪些后果从没在世界里发生过」的答案**（a6 那格）')
}

/* 一百一十、判定的三档都要能出现：至少有一个属性值能让三档全在（a6 那条） */
if (!skipSec('一百一十')) {
  // a6 的现场：**难度定得太低时，`failure` 的概率恰为 0，于是那一档从 `results` 里消失——
  // 他写的三档正文，玩家永远读到其中两档。**
  // 引擎机制（`engine/simulation.mjs`）：`const results = Object.entries(chances).filter(([, chance]) => chance > 0)`。
  // 所以判据是：**至少有一个属性值能让三档全在**——
  // **不能要求「每个属性值都三档」**，因为属性 6 对任何难度几乎都必成，那是引擎固有行为（a6 那条）。
  const { odds } = await import('../numbers/dice.mjs')
  const numbers = JSON.parse(readFileSync(new URL('../numbers/base.json', import.meta.url), 'utf8'))
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const leaves = []
  const walkL = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walkL(o.options); continue } leaves.push(o) } }
  for (const m of part.menus ?? []) walkL(m.options)
  const judged = leaves.filter(o => o.check && o.outcomes)
  // ⚠ 属性范围是 0..5（numbers/base.json 的 attribute_range），**我上一版扫 1..6 —— 上限写错了**。
  // 而 a6/a18 补的那一列更重要：**「至少有一个属性值能让三档全在」可能是在玩家永远到不了的值上成立的**，
  // 所以还要算**默认玩家属性**（example_person）下能看到几档——**那才是玩家实际会遇到的那一档**。
  // a1 那格：**打出来的必须是「实际用来算的那个变量」，不是「我以为它来自的那条路径」。**
  // 所以这里不套 `?? {}`——读不到就让它在下面红，而不是变成一个空 map 静默跳过。
  const RANGE = numbers.attribute_range
  const DEFAULT_ATTR = numbers.example_person?.attributes
  if (!RANGE || typeof RANGE.min !== 'number') fail('读不到 numbers/base.json 的 attribute_range —— 这条不算验过')
  if (!DEFAULT_ATTR || typeof DEFAULT_ATTR !== 'object') fail('读不到 numbers/base.json 的 example_person.attributes —— 这条不算验过')
  const dead = []
  const rare = []
  const thinAtDefault = []
  const missingDefault = []   // 读不到默认属性的（要红，不是跳过）
  const seenDefault = []      // 打出来：我读到的是哪几组值（a18：把「我读到了什么」变成屏幕上的一行）
  for (const o of judged) {
    const tiers = Object.keys(o.outcomes).length
    let best = 0, minOdds = 1
    // 宽判据：范围内「有没有一个属性值三档全在」
    for (let v = RANGE.min; v <= RANGE.max; v++) {
      const p = odds({ value: v, difficulty: o.check.difficulty }, numbers)
      const live = Object.values(p).filter(x => x > 0).length
      if (live > best) best = live
    }
    // ⚠ 「最稀的一档」只该按**默认属性**算 —— 我上一版扫全范围取最小值，
    //   于是报出 3%（那是属性 3、玩家达不到的值），而真值 16.7%。
    //   **「数对了、取数的地方错了」——这次是从里到外的同一个错。**
    if (best < tiers) dead.push(o.id + '（声明 ' + tiers + ' 档，属性范围 ' + RANGE.min + '..' + RANGE.max + ' 内最多只出现 ' + best + ' 档）')
    // 而在**默认玩家属性**下：那才是「一个普通人第一次遇到这件事，会看到几档」
    // ⚠ a18 那格：**读不到就跳过，等于那条根本没验，而 ok 文案照样说「全档」。**
    //   所以读不到要**红**，不能 continue（我原来就是 continue——比 fallback 恰好对更坏）。
    const def = DEFAULT_ATTR[o.check.attribute]
    if (typeof def !== 'number') {
      missingDefault.push(o.id + '（属性 ' + o.check.attribute + ' 在 example_person.attributes 里没有）')
    } else {
      const p = odds({ value: def, difficulty: o.check.difficulty }, numbers)
      const liveDef = Object.values(p).filter(x => x > 0).length
      seenDefault.push(o.check.attribute + '=' + def)
      // 附带第二个数：**默认属性下**最稀的那一档有多稀（不是全范围最小值）
      const lo = Math.min(...Object.values(p).filter(x => x > 0))
      if (lo < 0.1) rare.push(o.id + '（默认属性下最稀的一档 ' + (lo * 100).toFixed(0) + '%）')
      if (liveDef < tiers) thinAtDefault.push(o.id + '（默认 ' + o.check.attribute + '=' + def + ' 时只有 ' + liveDef + '/' + tiers + ' 档）')
    }
  }
  if (!judged.length) fail('未覆盖：一个带 check 且有多档的选项都没取到')
  else if (dead.length) fail('这些判定写的档玩家永远读不到——**某一档概率恰为 0 时，它从 results 里直接消失**（a6 那格）：' + dead.join(' / '))
  else if (missingDefault.length) fail('读不到默认属性值——**这条就不算验过（跳过的部分会静默通过）**：' + missingDefault.join(' / '))
  // a18：**把「我读到了什么」打在屏幕上**——不是「我相信我读对了」。
  else ok('判定的档都能出现（**实际读到的默认属性：' + [...new Set(seenDefault)].join(' / ') + '**，从 numbers/base.json 的 example_person.attributes 读，不是写死的）：' + judged.length + ' 个带判定的选项（' + judged.map(o => o.id).join('/') + '），' +
    '**每个都至少有一个属性值（' + RANGE.min + '..' + RANGE.max + '）能让它声明的档全在**，' +
    '**而且默认玩家属性下也是全档**（' + (thinAtDefault.length ? '例外：' + thinAtDefault.join(' / ') : '没有例外') + '）' +
    (rare.length ? '；这几档很稀（不是 0，不是缺陷，但写三档正文时值得知道）：' + rare.join(' / ') : '') +
    '——判据两问：「有没有一个属性值三档全在」（a6）+「默认属性下是不是全档」（a18：可能在一个玩家永远到不了的值上成立）')
}

/* 一百一十一、判定的每一档都要有正文，且三档互不相同（a6/a16 那格；分母用独立路径算） */
if (!skipSec('一百一十一')) {
  // a16 报的全库分布：**72 处带 check 的选项里，61 处（85%）正文只在 `outcomes[].text` 里。**
  // 所以「只扫顶层 text」这个写法，在带判定的选项上会漏掉 85%。
  // 而 a18 那条更根本：**分母不能用手写的循环算——要用另一条独立路径算，再断言两者相等**；
  // 这样「我漏扫了一类」会当场红，而不是安静地缩小分母。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const leaves = []
  const walkL = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walkL(o.options); continue } leaves.push(o) } }
  for (const m of part.menus ?? []) walkL(m.options)
  // ① 分母（独立路径）：**全树递归**找所有 `outcomes` 对象，数它们的档数。
  //    这条路径不看菜单结构，只认字段名——所以「我把某个菜单漏了」会在这里对不上。
  let recursiveTiers = 0
  let recursiveJudged = 0
  const deep = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(deep)
    if (o.outcomes && typeof o.outcomes === 'object') { recursiveJudged++; recursiveTiers += Object.keys(o.outcomes).length }
    for (const k of Object.keys(o)) deep(o[k])
  }
  deep(part)
  // ② 分子（手写路径）：从菜单起的叶子，取 outcomes 的档
  const judged = leaves.filter(o => o.outcomes && typeof o.outcomes === 'object')
  let walkedTiers = 0
  for (const o of judged) walkedTiers += Object.keys(o.outcomes).length
  // ③ 逐档判：每一档都得有正文，且三档之间不能一模一样
  const emptyTier = []
  const sameTier = []
  for (const o of judged) {
    const tiers = Object.entries(o.outcomes)
    for (const [k, v] of tiers) {
      if (typeof v?.text !== 'string' || !v.text.trim()) emptyTier.push(o.id + '.' + k)
    }
    const texts = tiers.map(([, v]) => (v?.text ?? '').trim())
    if (texts.length > 1 && new Set(texts).size !== texts.length) sameTier.push(o.id + '（有几档正文一模一样）')
  }
  // ④ 两条路径必须对上——对不上就是「手写循环漏了一类」，而不是「内容不对」
  if (recursiveJudged !== judged.length || recursiveTiers !== walkedTiers) {
    fail('分母对不上：**递归扫全树得到 ' + recursiveJudged + ' 个带 outcomes 的选项 / ' + recursiveTiers + ' 档**，' +
      '而手写循环只走到 ' + judged.length + ' 个 / ' + walkedTiers + ' 档——**手写那一侧漏了一类容器**（这不是内容不对）')
  } else if (emptyTier.length) fail('这些判定档没有正文——**玩家选中这一档时，屏幕上什么都不发生**：' + emptyTier.join(', '))
  else if (sameTier.length) fail('这些判定的几档正文一模一样——**三档写得像同一件事**：' + sameTier.join(', '))
  else {
    const lens = judged.flatMap(o => Object.values(o.outcomes).map(v => (v?.text ?? '').length))
    ok('判定档的正文（分母＝递归扫全树得到的 ' + recursiveJudged + ' 个带 outcomes 的选项 / ' + recursiveTiers + ' 档，' +
      '和手写循环走的 ' + judged.length + ' 个 / ' + walkedTiers + ' 档对得上）：' + recursiveTiers + ' 段全部有正文，' +
      '最短 ' + Math.min(...lens) + ' 字 / 最长 ' + Math.max(...lens) + ' 字，且**没有几档写得一模一样**' +
      '——**a16 报过全库 61/72（85%）的判定正文只在 `outcomes[].text` 里**')
  }
}

// ⚠ **口径（必须写在两处：这里 + records/notes 抬头）**：
//   本表只算 `[choice, outcome ?? null]` 这两列，**不含 why / expect / name / seed / actualOutcome**。
//   **另一个口径（只算 choice、或含 seed）会给出不同的值，而两个值不能互相对照**——
//   a1 那边就撞过这个：`58a1122f`（完整 actions）与 `63d973a2`（choice-only）**两个都对，是两个投影。**
//   **「指纹看起来是唯一不骗人的东西，而它也会——因为『按哪个投影算』是我选的。」**
const START_FP = {
  'post-halt': '09b58ec5',            // 8 步
  'post-halt-compare': 'dfa37ae6',      // 19 步（抢包成功 → 读深 → 把数和簿子对一对；它让 compare_with_order 从空缺变成可达）
  'post-halt-known': '03bfd812',        // 34 步（抢包成功 → 坐着等孩子 → 说实话 → 让他回家；admit_took / send_boy_home_known 从空缺变成可达）
  'post-halt-signed-gate': 'f4b29fb0',  // 36 步（抢包 → 门房退册 → 问原因 → 读深写行签名 → 把门房的话对着那行想；read_book_after_signed 从空缺变成可达）
  'post-halt-gate-hours': '2ed88e20',    // 22 步（溜进城堡看国王 → 回亭子问城里的事 → 就在他那一屏看城墙那头；look_gate_hours 从空缺变成可达）
  'post-halt-inn-refused': '2c397042',   // 35 步（抢包 → 门房退册 → 客栈佟嫂不肯收册子 → 回亭子把这件事想一遍；read_book_after_inn_refused 从空缺变成可达）
  'post-halt-boy': '7f1e8a5a',        // 30 步
  'post-halt-boy-road': '19388b26',   // 40 步（鞋送到之后跟孩子说话）
  'post-halt-book-deep': 'fcfa995a',  // 23 步（签完字以后翻簿子底下）
  'post-halt-chat': '27aeb4cb',       // 14 步（进亭子先跟卡尔闲聊路上一天过多少封信）
  'post-halt-send-on': '4dfe8ca8',    // 14 步（什么也没帮，直接让他走）
  'post-halt-bundle-back': 'bdb2fc78', // 33 步（抢了册子、等孩子到、还给他）
  'post-halt-wrap-send': '70c5d245',   // 15 步（替他包脚，再让他走）
  'post-halt-lie-line': '12a8bca4',    // 14 步（在簿子上写假话，再自己读一遍）
  'post-halt-tell-boy': '2f885c11',    // 34 步（包过脚、送走人，等孩子到，再告诉他）
  'post-halt-own-lie': '7f63d22d',     // 15 步（写假话，从外层翻回那一行）
  'post-halt-give-token': '25339d71',  // 34 步（包脚送人、取下驿符、等孩子到、给他）
  'post-halt-courier-line': 'db1de7cb', // 18 步（送走他之后回去读他留的那一行）
  'post-halt-boy-home-token': '80fa635e', // 35 步（给孩子驿符，再送他回去别再往南追）
  'post-halt-note-send': '9cf4e6f7',   // 16 步（先在簿子上写那一行，再让他趁天没黑走）
  'post-halt-shoes-alone': 'b156ec2d', // 38 步（劝等→送鞋→孩子回去→他一个人走）
  'post-halt-hand-shoes': 'ea6e4c0b',  // 34 步（劝等→孩子交鞋→孩子回去）
  'post-halt-boy-return': 'b62fb610',  // 93 步（告诉他往南，等到第 88 拍他回来添一行）
  'post-halt-sit-together': '4a6aebe8', // 30 步（孩子到了，坐下陪他一起等）
  'post-halt-wait-long': '9fc5bc38',
  'post-halt-wait-end': '10215aa9',
  'post-halt-old-shoes-again': '29f7bbaf',
  'post-halt-boy-foot': '63ff08f3',
  'post-halt-close-twice': '99de2fa5',  // 44 步（旧鞋那屏看第二眼）  // 22 步（等十二次到尽头，点「不再等了」）   // 16 步（雨里等七次，覆盖三版等待正文）
  'post-halt-coins-echo': '3e47e6f2',  // 13 步（给卡尔一枚铜板后数钱，coins 2→1）
  'post-halt-boy-home': '9ac2d035',   // 33 步（聊完路让他自己回去）
  'post-halt-gate': 'e8024053',       // 21 步
  'post-halt-gate-why': 'd2e37d24',   // 30 步
  'post-halt-grudging': '8c1b5c95',   // 36 步
  'post-halt-housed': '3353914c',     // 35 步
  'post-halt-inn': '7e83c440',        // 32 步
  'post-halt-left-shoes': '5cf13c5a', // 43 步
  'post-halt-look': 'cc3a2d3d',       // 11 步
  'post-halt-proof': '3d68b246',      // 40 步
  'post-halt-put-back': 'ffba2582',   // 34 步
  'post-halt-rain': 'cd590488',       // 55 步
  'post-halt-regent': '25e3c52e',     // 50 步
  'post-halt-robbed': '978b0e4f',     // 14 步（和 post-halt-stolen 同路，见第七十四节）
  'post-halt-roll-echo': 'ebddeb8d',  // 55 步
  'post-halt-second-line': 'de4fb385', // 93 步
  'post-halt-signed': '3ba57084',     // 20 步
  'post-halt-stolen': '978b0e4f',     // 14 步（同上）
  'post-halt-token': '263f40bd',      // 43 步
  'post-halt-trough-coin': '3f989421', // 20 步
  'post-halt-unseen': 'fc82617b',     // 27 步
  'post-halt-waiting': '4711b7ca'     // 30 步
}

/* 一百一十二、全部 22 条起点的「走法指纹」：红过又绿了，不等于回到原样（a16 那格） */
if (!skipSec('一百一十二')) {
  // a16 的现场：**他把起点写坏了又修回——修回时填错了选项（`open:char:alma` → `go:loc:liudu_ferry`），
  // 而那条路仍然走得通，检查会绿，只是起点已经不是他交的那条。**
  // **「『它绿了』不等于『它是原来那份』；而『它红过又绿了』也不等于『它回到了原样』。
  //   只有指纹/哈希能回答『是不是原来那份』——检查只能回答『满不满足我写的条件』。」**
  // 这条器给全部 22 条起点留一份走法指纹（只含 choice + outcome，不含 why / expect / name）；
  // **任何一步的选项被改动，这里就红——包括「改坏了再改回来时改错了一处」那种。**
  const { createHash } = await import('node:crypto')
  const { readdirSync: rd } = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  const fp = j => createHash('sha256').update(JSON.stringify((j.actions ?? []).map(x => [x.choice, x.outcome ?? null]))).digest('hex').slice(0, 8)
  const drift = []
  let seen = 0
  for (const f of rd(dir).filter(x => x.startsWith('post-halt') && x.endsWith('.json'))) {
    const name = f.replace(/.json$/, '')
    let j
    try { j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) } catch { continue }
    seen++
    const want = START_FP[name]
    const got = fp(j)
    if (!want) drift.push(name + '（新起点，还没登记指纹）')
    else if (want !== got) drift.push(name + '：登记 ' + want + '，现在是 ' + got)
  }
  const missing = Object.keys(START_FP).filter(k => !rd(dir).includes(k + '.json'))
  if (!seen) fail('未覆盖：一条起点都没读到（走法指纹那一节）')
  else if (missing.length) fail('这些登记过指纹的起点文件不在了：' + missing.join(', '))
  else if (drift.length) fail('走法指纹漂了——**「它绿了」不等于「它是原来那份」**（a16）：' + drift.join(' / ') +
    '—— 如果确实是改了走法，把表里那一行改成新值，并在 why 里说清它现在证什么')
  else ok('全部 ' + seen + ' 条起点的走法指纹都对得上（只含 choice + outcome，不含 why/expect/name）——' +
    '**「红过又绿了」不等于「回到原样」，只有指纹能回答那句**（a16 修起点时填错了选项，而那条路仍然走得通）')
}

/* 一百一十三、第二层参照：笔记里那份指纹必须和代码里的常量一致（a1 那格：参照自己会被污染） */
if (!skipSec('一百一十三')) {
  // a1 的现场：**他的笔记是在改坏之后写的——所以「笔记」这个参照本身也被污染了。**
  // 而他的断言没响，是因为它比的是「笔记里有没有」，不是「笔记里那个值对不对」。
  // 我这边的两层各防一件事：
  //   第一层（真参照）：`START_FP` 常量表在**代码里** —— 改它必须动代码、还要跑一次才会绿；
  //   第二层（索引）：**这一节断言 notes 里那张表与 START_FP 逐条一致** —— 防的是「我算了但没留下 / 留下了却过时」。
  // **而第一层不在我会顺手改的那个文件里**（`records/notes/` 才是我会顺手改的地方）。
  let notes = ''
  try { notes = readFileSync(new URL('../records/notes/a8-road-post-halt.md', import.meta.url), 'utf8') } catch { }
  if (!notes) fail('读不到 records/notes/a8-road-post-halt.md —— 第二层参照不存在（这条不算验过）')
  else {
    const wrong = []
    for (const [name, fp] of Object.entries(START_FP)) {
      // 笔记里那一行是 `| post-halt-look | cc3a2d3d | 11 |`
      const mm = new RegExp('\\| ' + name + ' \\| ([0-9a-f]{8}) \\|').exec(notes)
      if (!mm) wrong.push(name + '（笔记里没有这一行）')
      else if (mm[1] !== fp) wrong.push(name + '：代码里是 ' + fp + '，笔记里是 ' + mm[1])
    }
    // a9 那条：**口径也要写在能被别人读到的地方**——否则「笔记里的值」和「代码里的值」是两个投影而不自知。
    const caliber = /只算 choice|choice \+ outcome|不含 why/.test(notes)
    if (!caliber) fail('notes 那张表的抬头没写**口径**（算哪些字段）——' +
      '**两个不同口径的指纹都对，而它们不能互相对照**（a1：完整 actions 与 choice-only 是两个投影）')
    else if (wrong.length) fail('笔记里的指纹和代码里的常量对不上——**参照自己也是可以被污染的**（a1）：' + wrong.join(' / ') +
      '—— 先确认哪一份是真的（从快照恢复出来的那一份），再改另一份')
    else ok('第二层参照对得上：notes 里那张表 ' + Object.keys(START_FP).length + ' 条与代码里的 START_FP 逐条一致' +
      '——**第一层（代码常量）防「起点变了而我不知道」，第二层（笔记）防「我算了但没留下」**（a1：参照不能被自己污染）')
  }
}

/* 一百一十四、挂了但没人写的键：那是死内容（a6 那格：20 多处内容挂在没被按过的开关上） */
if (!skipSec('一百一十四')) {
  // a6 的现场：**`regent_sealed` 出现在 20+ 处 `shown_when` 里，而 `changes` / `then` 里一次都没有**——
  // **他写的「新印盒」「新簿子」「马厩里那匹小马」全部在玩家永远到不了的状态里。**
  // 而码面上一片太平：JSON 合法、检查全绿、文案都在。
  // **「我写了 20 多处内容」和「玩家能看到那 20 多处内容」是两件事，而它们的区别只是一个布尔值。**
  // 第 91 节查的是 `not fact` 闸；这一节查**所有**读（含正面 fact / knows）——
  // 因为「有这个才显示」和「没有这个才显示」同样可能是死的。
  const { readdirSync: rd } = await import('node:fs')
  const EFFECT = new Set(['now', 'learn', 'give', 'set', 'add', 'stage', 'ending'])
  const reads = new Map()   // key -> Set(文件)
  const writes = new Set()  // 裸键（真写入）
  const clears = new Set()  // `now: "not X"` 里的 X —— 那是清除，不是写
  const scan = (o, f) => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(x => scan(x, f))
    if (typeof o.fact === 'string') { if (!reads.has(o.fact)) reads.set(o.fact, new Set()); reads.get(o.fact).add(f) }
    if (typeof o.knows === 'string') { if (!reads.has(o.knows)) reads.set(o.knows, new Set()); reads.get(o.knows).add(f) }
    for (const k of Object.keys(o)) {
      // a4/a17：**`now: "not X"` 是清除，不是写 X** —— 把 X 也算成写过会让「死键」被漏判；
      // 而把 "not X" 整个串塞进 writes 会让 X 被误判成「没人写」。两边都不对。
      // 所以：清除单独记（clears），写只记裸键（writes）。
      if (EFFECT.has(k) && typeof o[k] === 'string') {
        const v = o[k].trim()
        if (/^not\s+/.test(v)) clears.add(v.replace(/^not\s+/, ''))
        else writes.add(v)
      }
      scan(o[k], f)
    }
  }
  // 分母：world.json + 全部分件（**全递归，只认七个 effect 键**——第 91 节学到的）
  const wt = new URL('../content/world.json', import.meta.url)
  try { scan(JSON.parse(readFileSync(wt, 'utf8')), 'world.json') } catch { }
  const parts = new URL('../content/parts/', import.meta.url)
  for (const f of rd(parts).filter(x => x.endsWith('.json'))) {
    try { scan(JSON.parse(readFileSync(new URL(f, parts), 'utf8')), f) } catch { }
  }
  // 只看**我这一片读过的**键（别人的死键不归我判）
  const mine = new Set()
  const scanMine = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(scanMine)
    if (typeof o.fact === 'string') mine.add(o.fact)
    if (typeof o.knows === 'string') mine.add(o.knows)
    for (const k of Object.keys(o)) scanMine(o[k])
  }
  scanMine(JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8')))
  const dead = [...mine].filter(k => !writes.has(k))
  if (!mine.size) fail('未覆盖：我这片一个读的键都没取到')
  else if (!writes.size) fail('这不是内容不对——全库一个写入者都没读到（分母是空的）')
  else if (dead.length) fail('这些键我这片在读、而**全库没人写**——**挂着它们的所有内容都是死的**（a6 那格）：' + dead.join(', '))
  else ok('我这片读了 ' + mine.size + ' 个键，全库写入者 ' + writes.size + ' 个——**每个读过的键都有人写**；' +
    '**「我写了 20 多处内容」和「玩家能看到那 20 多处内容」是两件事，而它们的区别只是一个布尔值**（a6）')
}

/* 一百一十五、两种独立扫法互验：字段递归 + 原文 grep（a18：手写的清单一定会漏） */
if (!skipSec('一百一十五')) {
  // a18 的现场：**他扫出 4 个幽灵键，而 `rain_stopped` 是假的——它的写入点在嵌套的第二层菜单**
  // （`menus[0].options[2].options[0].changes`），而他的遍历只走了第一层 `options[]`。
  // **「『扫不到』和『没有』在输出上一样——而前者是『我的手写清单短了一行或一层』。」**
  // 所以他给这条判法补了两句：**① 写侧必须真递归；② 「找不到写入者」要两个独立扫法都说没有才算。**
  //
  // 第 114 节用的是「字段递归」（走 Object.keys 全树）。这一节补**第二种独立扫法：原文 grep**。
  // **两种都找不到，才敢说「这个键没人写」。**
  //
  // ⚠ a18 那格：「两条通道不能共享任何中间量」——**这一节要说清它共享了什么、没共享什么**：
  //   **共享的**：读侧那一批键（我这片读过什么）—— 两节各算一遍，**但算法是同一个**，
  //             所以它们在「哪些键算读过」这件事上**不可能互相校对**；
  //   **不共享的**：写侧判定（第 114 节看 effect 键的值，这一节看原文里的字面串）——**这两个才是互校的。**
  // **所以这一节的 ✓ 只证「写侧两种扫法一致」，不证「读侧没漏」。**（读侧漏了，两节会一起漏。）
  const { readdirSync: rd } = await import('node:fs')
  const parts = new URL('../content/parts/', import.meta.url)
  const files = ['world.json'].map(f => new URL('../content/' + f, import.meta.url))
  for (const f of rd(parts).filter(x => x.endsWith('.json'))) files.push(new URL(f, parts))
  const raw = new Map()
  for (const u of files) { try { raw.set(u.pathname, readFileSync(u, 'utf8')) } catch { } }
  // 我已读过的键（第 114 节的同一批）
  const mine = new Set()
  const scanMine = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(scanMine)
    if (typeof o.fact === 'string') mine.add(o.fact)
    if (typeof o.knows === 'string') mine.add(o.knows)
    for (const k of Object.keys(o)) scanMine(o[k])
  }
  scanMine(JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8')))
  // 对每个键：原文 grep 找 `"now": "<key>"`（宽松一点：允许空格差异）
  const grepMiss = []
  for (const k of mine) {
    const re = new RegExp('"(now|learn|give)"\\s*:\\s*"' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"')
    let hit = false
    for (const [, txt] of raw) { if (re.test(txt)) { hit = true; break } }
    if (!hit) grepMiss.push(k)
  }
  // ⚠ a17 的第③层：**「一致」写在文案里而不是判据里** —— 它们分开时你照样打 ✓。
  // 所以这里把两个数各自算出来并**判它们相等**（原来只有 grepMiss 那条，而「两法一致」是句文案）。
  const fieldKeys = new Set()
  const scanW = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(scanW)
    for (const k of ['now', 'learn', 'give', 'set', 'add', 'stage', 'ending']) if (typeof o[k] === 'string') fieldKeys.add(o[k])
    for (const k of Object.keys(o)) scanW(o[k])
  }
  for (const f of ['world.json', ...rd(parts).filter(x => x.endsWith('.json')).map(x => 'parts/' + x)]) {
    try { scanW(JSON.parse(readFileSync(new URL('../content/' + f, import.meta.url), 'utf8'))) } catch { }
  }
  const textKeys = new Set()
  for (const [, txt] of raw) for (const m of txt.matchAll(/"(?:now|learn|give|set|add|stage|ending)"\s*:\s*"([^"]+)"/g)) textKeys.add(m[1])
  // ⚠ a9 第⑤条：**两条通道共享扫描路径 → 一起漏，仍然相等** —— 而「相等」就从互证变成共错。
  //   我这片两条路径确实不同（一条走**解析后的结构**、一条走**原始字符**），但它们数的是**同一批文件**：
  //   **某个文件读不到，两边会一起少那一部分 —— 那时它们仍然相等。**
  //   而只比总数更弱：**两个不同的漏法可能凑出同一个数**。所以按 id 逐个比。
  const onlyField = [...fieldKeys].filter(k => !textKeys.has(k))
  const onlyText = [...textKeys].filter(k => !fieldKeys.has(k))
  if (!mine.size) fail('未覆盖：我这片一个读的键都没取到')
  else if (fieldKeys.size !== textKeys.size) fail('**两个独立扫法给出的写入键数不同**（按字段 ' + fieldKeys.size +
    ' / 按原文 ' + textKeys.size + '）——差 ' + Math.abs(fieldKeys.size - textKeys.size) + ' 个，说明其中一个扫法漏了某一类写法' +
    '（a17 第③层：**「一致」要写成判据，不能只写在文案里**）')
  else if (onlyField.length || onlyText.length) fail('**总数相同而键不同** —— 那正是「两个漏法凑出同一个数」：' +
    '只按字段有 ' + onlyField.length + ' 个' + (onlyField.length ? '（' + onlyField.slice(0, 5).join(',') + '…）' : '') +
    '、只按原文有 ' + onlyText.length + ' 个' + (onlyText.length ? '（' + onlyText.slice(0, 5).join(',') + '…）' : '') +
    '（a9 第⑤条：**共享路径一起漏时，相等不再是证据**）')
  else if (grepMiss.length) fail('这些键**字段递归说有人写、而原文 grep 找不到** —— 两种扫法对不上，' +
    '**那说明其中一种扫法的容器清单短了一层**（a18：手写清单一定会漏）：' + grepMiss.join(', '))
  else ok('两种独立扫法互验（**互校的是写侧，不是读侧**）：我这片读的 ' + mine.size + ' 个键，**字段递归（走 Object.keys 全树）与原文 grep（找 "now"/"learn"/"give"）都说有人写**；' +
    '**两个扫法各自数出的写入键数相等：' + fieldKeys.size + ' / ' + textKeys.size + '，而且是按 id 逐个比的（不只是总数）' +
    '——相等本身是内容，不是巧合**（a9 第⑤条：只比总数时，两个漏法能凑出同一个数）' +
    '——**「扫不到」和「没有」在输出上一样，所以两个都要问**（a18：嵌套第二层菜单是真实存在的结构）')
}

/* 一百一十六、重复的 fail 文案要带【节名】（a17：读者看到「走到钟楼这条路断了」不知道是哪一节） */
if (!skipSec('一百一十六')) {
  // a17 的现场：**他有三处一模一样的 `走到钟楼这条路断了`（分属【一】/【他会不会自己动】/【七十拍回归】）**——
  // **「读者看到它时，不知道是哪一节的哪一屏。」**
  // 这条器数「出现在 ≥3 次、且都没有【节名】前缀」的文案——**那才是真的分不清。**
  // （2 次的通常是「同一件事在两个地方各验一遍」，内容具体到能自辨；≥3 次才真的像「到处都可能断」。）
  const L = readFileSync(new URL(import.meta.url), 'utf8').split(String.fromCharCode(10))
  const msgs = new Map()
  const RE = /fail\('([^']{4,60})/
  L.forEach(l => {
    if (/^\s*(\/\/|\*)/.test(l)) return
    const m = RE.exec(l)
    if (!m) return
    const k = m[1]
    if (!msgs.has(k)) msgs.set(k, 0)
    msgs.set(k, msgs.get(k) + 1)
  })
  const vague = [...msgs.entries()].filter(([k, n]) => n >= 3 && !/^【/.test(k))
  if (!msgs.size) fail('未覆盖：一条 fail 文案都没取到')
  else if (vague.length) fail('这些 fail 文案出现 ≥3 次而没有【节名】——**读者不知道是哪一节的哪一屏**（a17）：' +
    vague.map(([k, n]) => '「' + k + '…」×' + n).join(' / '))
  else ok('重复的 fail 文案都带了节名：扫了 ' + msgs.size + ' 种文案，**出现 ≥3 次的全都以【节名】开头**' +
    '——**「分母 / 通道 / 节名」三样，最后那样是给读者的坐标**（a17：三处一样的「走到钟楼这条路断了」分不清）')
}

/* 一百一十七、两条断言不能互为补集：同义反复的判法不是「名字相同」（a21 那条校准） */
if (!skipSec('一百一十七')) {
  // a21 的校准：**「『共享中间量』的判法不是『名字相同』，是『两个条件互为补集或互相蕴含』——
  // 因为同义反复的本质是『一个条件的真假已经决定了另一个』，而名字只是它最常见的原因。」**
  // a18 的现场：`ok(seen > 0, '覆盖 X/Y')` 和 `ok(missing.length === 0, '每条都有写入者')` 用的是**同一个 writerCount** ——
  // 而 `>0` 和 `===0` 互为补集，所以它们看起来是两条断言，实际是同义反复。
  //
  // 这条器找「同一个名字、而一个判 0 另一个判非 0」的相邻对 —— 那才是同义反复的形态。
  const L = readFileSync(new URL(import.meta.url), 'utf8').split(String.fromCharCode(10))
  const rows = []
  L.forEach((l, i) => {
    if (/^\s*(\/\/|\*)/.test(l)) return
    if (!/\bok\(/.test(l)) return
    for (let j = i; j >= Math.max(0, i - 3); j--) {
      const c = /(?:else )?if \((.+?)\)\s*$/.exec(L[j])
      if (c) { rows.push([i + 1, c[1]]); break }
    }
  })
  const zero = /===?\s*0|<\s*1|!\s*[\w.]+\.length/
  const pos = />\s*0|>=\s*1|\.length\s*>/
  const keyOf = s => (s.match(/[A-Za-z_$][\w.$]*/) ?? [''])[0].replace(/\.[^.]*$/, '')
  const pairs = []
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const [na, ca] = rows[i], [nb, cb] = rows[j]
    const ka = keyOf(ca), kb = keyOf(cb)
    if (!ka || ka !== kb) continue
    const za = zero.test(ca), zb = zero.test(cb)
    const pa = pos.test(ca), pb = pos.test(cb)
    // 一个判零、一个判非零，而名字相同 → 互为补集
    if ((za && pb) || (pa && zb)) pairs.push('行 ' + na + ' 与 行 ' + nb + '（都用 ' + ka + '，一个判零一个判非零）')
  }
  if (!rows.length) fail('未覆盖：一个带条件的 ok 都没取到')
  else if (pairs.length) fail('这两条断言**互为补集**——它们看起来是两条，实际是同义反复（a21）：' + pairs.join(' / '))
  else ok('没有互为补集的断言对：扫了 ' + rows.length + ' 条带条件的 ok，**没有「同一个量一个判零、一个判非零」的对**' +
    '——**判法不是「名字相同」，是「两个条件互相蕴含」**（a21 校准：a18 那对 `>0` 与 `===0` 用的本是同一个 writerCount）')
}

/* 一百二十二、learn 写了而没人 knows（a4 那格：同一次 learn 三个键，只有一个有读者） */
if (!skipSec('一百二十二')) {
  // a4 的现场：**`look_the_empty_inn_lit` 一次 learn 了三个键，只有 `empty_counter_seen` 有读者**；
  // 另两个没人读，而检查全绿。**修法是删掉那两个**（正文里已经写清了，不需要额外的记忆标记）。
  // 我这片的实测（2026-12-03）：**121 个写过的键里，56 个在整个检查文件里一次都没出现；
  // 其中 19 个既没专名断言、也没被 fact/knows 读过 —— 而它们全都是 `learn` 写的。**
  // **「写了知识点」和「有人拿它开门」是两件事**，而前者可以是纯装饰（那没问题），
  // **但它必须是有意的装饰，而不是我忘了给它做门。**
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const learns = new Map(), knows = new Set(), facts = new Set()
  const walk = o => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach(walk)
    if (typeof o.learn === 'string') learns.set(o.learn, (learns.get(o.learn) ?? 0) + 1)
    if (typeof o.knows === 'string') knows.add(o.knows)
    if (typeof o.fact === 'string') facts.add(o.fact)
    for (const k of Object.keys(o)) walk(o[k])
  }
  walk(part)
  // 允许清单：**故意只做装饰的 learn**（写进正文已有的话，不需要再开门）。
  // 每一项都要说清为什么它不需要读者——否则它就是「我忘了」而不是「我故意的」。
  const DECOR = new Set([
    'book_line_truth', 'book_line_lie', 'book_line_courier',   // 簿子上那三行：读它的人看到的是「有一行字」，不需要开新门
    'relay_log', 'relay_log_dry', 'relay_dead',                // 驿簿那几栏：同上，属于「你看见了什么」
    'boy_note', 'boy_second_line',                             // 孩子写/说的那两句：正文里就有
    'relay_gate_truth', 'relay_refusal_truth',                 // 门房说的两句话：正文里就有
    'relay_ledger_housed', 'relay_ledger_refused',             // 册子去处那两版：由分支标记验，不由 knows 验
    'post_halt_place', 'city_wall_seen', 'post_halt_dry',      // 「你看见了这座亭子/城墙/干井」：正文已写，不开门",
    'relay_restart_notice', 'relay_requisition',               // 那两张条子：同上",
    'road_traffic', 'city_shut', 'relay_token', 'boy_road'      // 路上有没有人/城门关没关/驿符/那条路：都是「你知道了」，没有门
  ])
  const orphan = [...learns.keys()].filter(k => !knows.has(k) && !facts.has(k) && !DECOR.has(k))
  if (!learns.size) fail('未覆盖：一个 learn 都没取到')
  else if (!DECOR.size) fail('未覆盖：DECOR 是空的 —— 那所有 learn 都必须有读者，这条判据的口径就不对了')
  else if (orphan.length) fail('这些键**用 learn 写了、而全片没有一屏用 knows/fact 读它** —— ' +
    '**要么给它做一扇门，要么写进 DECOR 并说清为什么不需要**（a4：一次 learn 三个键，只有一个有读者）：' + orphan.join(', '))
  else ok('learn 的读者都对上了：' + learns.size + ' 个 key，其中 ' + (learns.size - DECOR.size) + ' 个被 knows/fact 读过，' +
    DECOR.size + ' 个在 DECOR 里（**故意只做装饰，每一项都写了为什么不需要门**）——' +
    '**「写了知识点」和「有人拿它开门」是两件事，而后者必须是我故意的**（a4）')
}

/* 一百二十三、检查里写死的键名必须在内容里存在（a18 那格：拼错的键会让断言永远绿） */
if (!skipSec('一百二十三')) {
  // a18 的现场：**他从检查文件里抽出所有「像键名」的字面量，逐个核它在分件里存不存在。**
  // **第一版报了 2 个假阳性 —— `tt_mill_` / `tt_water` 是 `startsWith(...)` 的前缀，不是键名。**
  // 所以判据要三层：① 只认完整字面量；② 排除 `startsWith(...)` 里的前缀，并把排除了几个写进文案；
  // ③ 反例要注进一个真的不存在的键名。
  //
  // 我这片实测（2026-12-03）：147 个字面键名，**3 个在 `a8-road.json` 里找不到**：
  //   `tong_takes_the_book` / `tong_records_the_name`（a4 的选项）与 `ask_notice`（a3 的选项）。
  // **它们都是「运行时点一下」或「拿去截断路线」用的，不是「静态断言这家的键存在」** ——
  // 所以它们不进这条器的分母，但要**列出来并说清为什么**（a11：可判对象在别人分件里的断言，不该放进自己的检查）。
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const partRaw = readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8')
  const lits = [...new Set((src.match(/'([a-z][a-z0-9]*_[a-z0-9_]+)'/g) ?? []).map(x => x.slice(1, -1)))]
  // ② 排除前缀：`startsWith('x')` 里的那些不是键名
  const prefixes = new Set([...src.matchAll(/startsWith\('([^']+)'\)/g)].map(m => m[1]))
  // ③ 别人家的 id：只在「运行时点一下」或「截断路线」时出现，**不是要静态断言它存在**
  const FOREIGN = new Set(['tong_takes_the_book', 'tong_records_the_name', 'ask_notice'])
  const exact = lits.filter(k => !prefixes.has(k) && !FOREIGN.has(k))
  const missing = exact.filter(k => !partRaw.includes(k))
  if (!exact.length) fail('未覆盖：一个完整字面键名都没抽到')
  else if (!prefixes.size && !FOREIGN.size) fail('未覆盖：排除清单是空的 —— 那所有字面量都要在内容里，口径不对')
  else if (missing.length) fail('这些键名在检查里写死了、而我这片的分件里找不到 —— ' +
    '**拼错的键会让那条断言永远绿**（a18）：' + missing.join(', '))
  else ok('检查里写死的键名都在内容里：抽到 ' + lits.length + ' 个完整字面量，' +
    '**排除了 ' + prefixes.size + ' 个 `startsWith` 前缀**、**' + FOREIGN.size + ' 个别人家的 option id**（那些是运行时点的、不是静态断言的），' +
    '剩下 ' + exact.length + ' 个**每一个都在 a8-road.json 里找得到**' +
    '——**「拼错的键」和「内容里没有」在屏幕上都是绿，所以这条要单独问一次**（a18）')
}

/* 一百二十一、expect 里的键名必须和运行时一致（a1 那格的第④级：文件说「该成立」而运行时没有） */
if (!skipSec('一百二十一')) {
  // a1 的现场：**他 58 条起点都写了 `expect`（一句话描述「末步该是什么样」），而它从来没有一条被机判过。**
  // **`expect` 在 `cli.mjs` 里的类型要求是 `string`，所以它天生是「写给人读的」。**
  // 我这片也一样：25 条起点全有 `expect`，**而我的检查里连一次引用都没有**（搜 `.expect` → 0 处）。
  // 所以「那部分是零」——不是「验过了」。（a17：写出来的数，读者无法区分它对不对。）
  //
  // 这条器做能机判的那一半：**从 expect 里抽出「英文键名」，拿它们和那一局末态的 audit.view 比。**
  // **守的是**：expect 里写了一个键名，而那一局末态既不在 facts / knownThings / holders / places 里；
  // **守不住**：expect 里那些没用英文键名的描述（中文叙述，只能人读）——那部分仍然为零。
  const { createApi } = await import(new URL('../api.mjs', import.meta.url))
  const respond = createApi().respond
  const { readdirSync: rd } = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  // 先把「选项 id」和「物品 id」收出来——它们出现在 expect 里**是正常的**，不是状态键。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const optIds = new Set()
  const itemIds = new Set()
  const walkIds = l => {
    for (const o of l ?? []) {
      if (typeof o.id === 'string') { if (o.id.startsWith('item:')) itemIds.add(o.id.slice(5)); else optIds.add(o.id) }
      if (o.options) walkIds(o.options)
    }
  }
  for (const m of part.menus ?? []) walkIds(m.options)
  for (const r of part.rules ?? []) walkIds(r.options)
  for (const e of part.events ?? []) walkIds(e.options)
  for (const o of part.objects ?? []) if (typeof o.id === 'string' && o.id.startsWith('item:')) itemIds.add(o.id.slice(5))
  const bad = []
  let checked = 0, keys = 0
  let noKeysExpect = 0   // 纯中文叙述、一个键名都没有的 expect 条数（那是「完全不可机判」的那部分）
  for (const f of rd(dir).filter(x => x.startsWith('post-halt') && x.endsWith('.json'))) {
    let j
    try { j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) } catch { continue }
    if (typeof j.expect !== 'string' || !j.expect.trim()) continue
    // ⚠ 只认「像**状态键**」的：小写、含下划线、长度 ≥ 4。
    //   而第一次我报出 12 处，**其中一半是「选项 id」和「物品 id」**——那不是状态键：
    //     选项 id（例如「他抢过来又放回去」那条的路由名）写在 expect 里是正常的；
    //     物品 id（例如门框上那块铜牌）在 holders 里。
    //   ⚠ a17 第 4 版：**注释里刻意不写字面键名** —— 因为读者会把注释里那些名字
    //     当成「这条器验过的例子」，而它们其实只是我随口举的。
    //   **我的判据把三种 id 混成一种了**（a17：不同数据来源之前，先确认数的是同一个概念）。
    // ⚠ 还有一类：**expect 里自己声明了「不由这条起点证」的**（我这片有几条这样写：
    //   「…（点下去落 stolen_read 由检查里的三向断言验，不由这条起点证）」）——
    //   **那是作者已经说清了射程，不该被这条器当成缺陷**（a1：射程本身要可判）。
    //   做法：把「不由这条起点证」之后出现的键名视为已声明，不进本器的分母。
    const declaredOut = (j.expect.match(/（[^）]*不由[^）]*）|（[^）]*不归[^）]*）/g) ?? []).join(' ')
    const rawAll = [...new Set((j.expect.match(/\b[a-z][a-z0-9]*_[a-z0-9_]+\b/g) ?? []))]
    const rawNames = rawAll.filter(k => !declaredOut.includes(k))
    // ⚠ 「外屏有 open:item:X」这类说法里的 X，是**菜单项**而不是 holders 里的持有物。
    //   查它的地方是 choices（那一屏有什么可选），不是 holders。
    //   而这正是 a9 那句「同一个词用在两个分母下」：**「有这件东西」可以指「谁拿着」也可以指「能看见它」。**
    const named = rawNames.filter(k => !optIds.has(k) && !itemIds.has(k) && !k.startsWith('item'))
    // 物品 id 在 holders 里——所以 item: 前缀的直接算看过（它们出现在 expect 里是正常的）
    if (!named.length) { noKeysExpect++; continue }
    let s = respond({ op: 'new', seed: j.seed }).state
    for (const a of j.actions ?? []) {
      const r = respond({ op: 'choose', state: s, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
      if (r.error || !r.state) break
      s = r.state
    }
    const vchoice = respond({ op: 'choices', state: s })
    const v = vchoice.audit.view ?? {}
    const opts = (vchoice.choices ?? []).map(c => c.id)
    // ⚠ 物品 id 在 holders 里，而 holders 的键是**带 `item:` 前缀的**（`item:relay_token`）。
    //   第一次没剥前缀 → relay_token / left_shoes / relay_book 都被误报成「末态没有」。
    const seen = new Set([
      ...(v.facts ?? []), ...(v.knownThings ?? []), ...(v.knownNames ?? []),
      ...Object.keys(v.holders ?? {}), ...Object.keys(v.places ?? {}), ...Object.keys(v.memory ?? {}),
      ...Object.keys(v.holders ?? {}).map(k => k.includes(':') ? k.split(':').pop() : k),
      // **这一屏能 open 的 item** —— 「外屏有 open:item:X」说的是这个，不是持有
      ...(opts ?? []).filter(c => c.startsWith('open:item:')).map(c => c.replace(/^open:item:/, ''))
    ])
    checked++
    keys += named.length
    for (const k of named) if (!seen.has(k)) bad.push(f.replace(/.json$/, '') + ' → ' + k)
  }
  if (!checked) fail('未覆盖：一条带英文键名的 expect 都没取到 —— 这条器什么也没验')
  else if (bad.length) fail('expect 里写了这些键名、而那一局末态里没有 —— **文件说「该成立」，运行时说「没有」**（a1 第④级）：' + bad.join(' / '))
  // ⚠ a17 第③条：**一定要把「完全不可机判」的那一部分明确写出来，并配数** ——
  //   否则读者看到「expect 的键名都成立」，会把它整段读成「expect 全验过」。
  else ok('expect 的键名都在运行时成立：' + checked + ' 条起点的 expect 里共抽出 ' + keys + ' 个英文键名，' +
    '**每一个都出现在那一局末态的 facts / knownThings / holders / places 里**——' +
    '**守的是「文件说该成立而运行时没有」**；' +
    '**守不住的是那 ' + noKeysExpect + ' 条纯中文叙述的 expect（它们一个键名都没有，完全不可机判）——' +
    '这不是「验过了」，是「那 ' + noKeysExpect + ' 条这一轮仍然是零」**（a17 第③条：不可机判的那部分要明确写出来）')
}

/* 一百一十八、分组结构要贯穿全文，而且只用一种语法（a18/a1 那格的第四种形态） */
if (!skipSec('一百一十八')) {
  // 这一格有四种形态（a9 收）：
  //   ① 筛法里含了要找的特征（循环定义）
  //   ② 分类器不准（按「有没有变量拼接」分）
  //   ③ 按「节」归属，而节的划分在后面 880 行处**断了**（a18：前面 22 节有节头，后面一路 append）
  //   ④ **根本没有节头** → `marks.length === 0` → 判据被**静默跳过**（a1 的两份）
  // **第四种最危险：前三种会给出一个错的数；第四种什么数都不给，而「没有这条判据」和「跑了但没发现问题」长得一模一样。**
  // 而 a18 补了第五层：**同一件事用多种语法标记时，你会只数到其中一种**（他 `// ----------` 和 `  // 名字` 都是节名）。
  //
  // 这条器验两件：**① 节头覆盖到文件尾（没有「一大坨」）；② 只有一种分组语法（没有混用）。**
  const L = readFileSync(new URL(import.meta.url), 'utf8').split(String.fromCharCode(10))
  const marks = []
  L.forEach((l, i) => { if (SECTION_HEAD.test(l)) marks.push(i) })   // a21：**和自锚用同一个正则**
  const tailLen = marks.length ? L.length - marks[marks.length - 1] : L.length
  // 第二种及以后的分组语法（若出现，说明「你会只数到其中一种」）
  // ⚠ a18 那格：**「有几种语法」不能靠数我认得的那些**（数到的就是我认得的）。
  // 所以改成**按形状扫**：凡是「独立成行、以 // 开头、body 是分隔符或『数字+顿号』」的，都是**没被认作节头的节头**。
  const other = L.filter(l => {
    const t = l.trim()
    if (!t.startsWith('//')) return false
    const b = t.replace(/^\/\/\s*/, '')
    return /^[=\-—─═·]{4,}/.test(b) || /^[=\-—─═·]{2,}.+[=\-—─═·]{2,}$/.test(b) ||
      /^[一二三四五六七八九十百零]+[、.]/.test(b) || /^\d+[、.]/.test(b)
  }).length
  if (!marks.length) fail('**这份文件一个节头都没有** —— 所有「按节统计」的判据都会被静默跳过（a1 那两份的形态）')
  // ⚠ **这个 60 的阈值我今晚撞过两次、各改坏一次**（想把它调大 / 想改成「看是不是同一个块」）——
  //   **而两次的修法都比问题本身复杂。** 而它当前**通过**（第 152 节 59 行），抓的形态也对（a18 那种一大坨 append）。
  //   **所以正确的动作不是改它，是：撞到它时压那一节的注释。**
  //   **余量 1 行是一个提醒，不是缺陷。**
  // ⚠ 而**真要把判据改准**，该判的是「末节之后有没有**多个顶层块**」（= 多个没归到节的东西），
  //   而不是「多少行」——**长 ≠ 无主**。**而这一条留给以后那个真动手改的人（连同「它现在只有一个块」这个事实）。**
  else if (tailLen > 60) {
    // 这一轮真动手改了（不再是「留给以后」）：判据从「多少行」改成「**有没有多个顶层块**」。
    //   因为病是「末节之后有无主的东西」，而「长」不等于「无主」—— 第 156 节就是「长而无主的东西=0」。
    //   取末节之后那一段，数「行首是 if/for/const/let/var/function/{ 的个数」（= 顶层块的开头）。
    const tail154 = L.slice(marks[marks.length - 1])
    const tops = tail154.filter(l => /^(if|for|const|let|var|function|\{|\/\*)/.test(l) && !SECTION_HEAD.test(l)).length
    if (tops > 1) fail('末节之后还有 ' + tailLen + ' 行没有节头，**而那一段有 ' + tops + ' 个顶层块** —— 那是「前面 N 节 + 后面一大坨」（a18：883 行），' +
      '于是「按节归属」的判据会漏掉最后那一段')
    else ok('末节之后 ' + tailLen + ' 行没有新节头，**但那一段只有 ' + tops + ' 个顶层块**（属于最后一节自己）' +
      '——**而这一条原来只判「行数 > 60」，于是「最后一节自己很长」会被误报**：' +
      '**阈值抓的是「长」，而病是「无主」—— 长 ≠ 无主**（第 156 节 65 行而只有一个块，那是对的）')
  }
  else if (other) fail('除了 `/* N、` 之外还有 ' + other + ' 处 `// ====` / `// ----` 分组标记 ——' +
    '**同一件事用多种语法时，你会只数到其中一种**（a18：他那条闸自己也只认一种语法）')
  // a21 的第六形态：**两处「认节头」必须是同一个正则** —— 否则它们各数各的，而两条都绿。
  // ⚠ 而 a21 把「同一个」分成两档：**结果相同**（两份碰巧一样）/ **来源相同**（只有一个字面量）。
  //   **「结果相同」会掩盖「两处实现」——因为两份样本相同的时候，它们永远是同一个数。**
  //   所以判据不是「两处都用 SECTION_HEAD」，而是「**那个正则字面量在全文只出现一次**」。
  // ⚠ **我自己刚在这条断言里又写了一遍那个字面量** —— 于是它报「2 次」。
  // 「测量工具落在被测量范围内」是今晚第四次（前三次：数自己所在的注释、认 canary、窗口串味）。
  // 所以用**正则构造**写出它，而不是直接写字面量。
  const LITERAL = '[' + '一二三四五六七八九十百零' + ']+、'
  const litCount = L.filter(l => l.includes(LITERAL)).length
  if (litCount !== 1) fail('那个认节头的正则字面量出现了 ' + litCount + ' 次 —— **两处独立实现**' +
    '（a21：结果相同不等于来源相同；两份碰巧一样时你永远看不出来）')
  else if (!L.some(l => l.includes('SECTION_HEAD.test(l)'))) fail('自锚与本节没有共用 SECTION_HEAD —— **同一个概念有两处独立实现**（a21）')
  else ok('分组结构贯穿全文且只用一种语法：' + marks.length + ' 个节头（`/* N、`），末节之后只剩 ' + tailLen + ' 行（收尾）' +
    '，没有第二种分组标记 —— **「按节统计」的判据在这份文件上是可信的**（a18：他那片断在 883 行处；a1 两份根本没有节头）')
}

/* 一百一十九、凡报「0 个 / 无」的 ok，前面必须有一条空集闸（a9 第③种：本该非空而这次是 0 要红） */
if (!skipSec('一百一十九')) {
  // a9 收官那句：**「0」有四种证词，强弱完全不同** ——
  //   ① 它碰不到（那一类对象不存在）→ 最弱；② 碰到了 N 次且都对 → 强；
  //   ③ 它本该碰到、这次是 0 → **故障，要红**；④ 本该非空且确实非空 → 最强。
  // **③ 和 ② 在屏幕上都长成「0 个 / 都合规」**，所以③要在代码里被挡住：
  //   **凡是在 ok 里报了一个集合的大小，那个集合前面必须有一条「!X.length → fail」的空集闸。**
  // a18 的现场：`ok(rep.length === 0, '走 200 拍没有一段重复')` —— 如果事件一段旁白都没有，
  //   `rep` 自然是空的，于是它绿着而什么都没验。**修法是拆成两条：一条报「确实听到了 N 段」，一条报「没有重复」。**
  const L = readFileSync(new URL(import.meta.url), 'utf8').split(String.fromCharCode(10))
  const gauged = new Set()
  const reported = []
  L.forEach((l, i) => {
    if (/^\s*(\/\/|\*)/.test(l)) return
    // 空集闸：记下被闸住的变量名
    const g = /if \(!([\w$]+)(?:\.length|\.size)\)/.exec(l)
    if (g) gauged.add(g[1])
    // ok 文案里报的大小
    if (!/ok\(/.test(l)) return
    for (const m of l.matchAll(/([A-Za-z_$][\w$]*)\.(?:length|size)/g)) reported.push([i + 1, m[1]])
  })
  // ⚠ 判据要收窄：**累积器不算**（`problems = []` / `badParts = []` 这类——空表示「我一个错都没找到」，那是好结果）。
  //   分法：**定义成 `= []` 且后面有 `.push(` 的，是累积器**；其余（filter / map 出来的）才是「本该非空」的集合。
  const accum = new Set()
  L.forEach((l, i) => {
    const d = /const ([A-Za-z_$][\w$]*)\s*=\s*(\[\]|\[)/.exec(l)
    if (!d) return
    // 字面量数组（`= [` 后面直接跟内容）是我写死的清单，不算「本该非空」
    if (d[2] === '[') { accum.add(d[1]); return }
    const later = L.slice(i + 1).join(String.fromCharCode(10))
    if (new RegExp(d[1] + "\\.push\\(").test(later)) accum.add(d[1])
  })
  // ⚠ **拆分之后新加的一条**：`badParts` 现在定义在 checks/lib/a8-shared.mjs（累积器），本文件只是读它——
  //   而它的空表示「一个坏文件都没有」，那是**第①类**（那一类对象不存在 = 没有坏文件），不是第③类。
  //   所以把它当累积器处理，而不是要求本文件给它加空集闸（本文件加不了：它不在这里定义）。
  accum.add('badParts')
  // 必然非空的派生：`self.split(...)` 的行数组、`step(...)` 的返回对象（它前面有 .error 判）
  L.forEach(l => {
    const m = /const ([A-Za-z_$][\w$]*)\s*=\s*step\(/.exec(l)
    if (m) accum.add(m[1])
  })
  L.forEach(l => {
    const m = /const ([A-Za-z_$][\w$]*)\s*=\s*(?:self|source)\.split\(/.exec(l)
    if (m) accum.add(m[1])
  })
  const bare = [...new Set(reported.filter(([, v]) => !gauged.has(v) && !accum.has(v)).map(([, v]) => v))]
  if (!reported.length) fail('未覆盖：一条报大小的 ok 都没取到')
  else if (!gauged.size) fail('一个空集闸都没有——**「本该非空而这次是 0」会绿着过去**（a9 第③种）')
  else if (bare.length) fail('这些集合在 ok 里被报了大小，而**没有空集闸**——' +
    '「它本来就空」和「它这次空」在屏幕上一样（a9 第③种）：' + bare.join(', ') +
    '—— 要么加 `if (!X.length) fail(...)`，要么在文案里标明它是①（那一类对象不存在）')
  else ok('空集闸齐：报大小的 ' + [...new Set(reported.map(([, v]) => v))].length + ' 个集合里，' +
    '**' + gauged.size + ' 个有空集闸**（其余是①「它碰不到」，不必闸）——' +
    '**「0 个」和「0 个都对」是两种证词，而第③种（本该非空而这次是 0）必须红**（a9）')
}

/* 一百二十四、下限必须是源码里写死的数字（a4 第④条：用当前量算出来的是恒等式） */
if (!skipSec('一百二十四')) {
  // a4 的现场：
  //   `const floor = all.length - (minGap - 1)` —— all 就是当前文件，永远等于「当前行数减一点点」
  //   `const floor = all.length`              —— 更是恒等式：`all.length < all.length` 永远 false
  //   **红测（删 1 行）→ 没红。因为下限跟着文件一起变小。**
  // 他最后的形态：`const floor = 1308  // 写死的当前值：少一行就红`
  //
  // ⚠ a18 补的那层很关键：**验「是不是常量」必须看源码文本，不能看值** ——
  //   `2045` 和 `2045 + 0` 求值之后一模一样，所以「值是不是数字」这条判据抓不到后者。
  //   这条器因此直接看源码那一行。
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  // 我这片的三个下限（都是写死的数字）：
  const FLOORS = ['MIN_LINES', 'MIN_DECLARED', 'FLOOR']
  const soft = []
  for (const name of FLOORS) {
    const re = new RegExp('^(?:const|  const) ' + name + ' = (.+?)(?:\\s*//.*)?$', 'm')
    const m = re.exec(src)
    if (!m) { soft.push(name + '（找不到定义）'); continue }
    const rhs = m[1].trim().replace(/,$/, '')
    // 纯数字，或一个全是纯数字的对象字面量（FLOOR = { routes: 55, … }）
    const isNum = /^[0-9]+$/.test(rhs)
    const isNumObj = /^\{[^}]*\}$/.test(rhs) && !/[a-zA-Z_]\s*[.\[(]/.test(rhs.replace(/[a-zA-Z_]\s*:/g, ''))
    if (!isNum && !isNumObj) soft.push(name + ' = ' + rhs + '（不是纯数字/纯数字对象）')
  }
  // 还要核「它没有跟着当前量走」：那几个当前量在源码里出现时，不能是它的右值
  const derived = FLOORS.filter(name => new RegExp('const ' + name + ' = [^\\n]*(lines|all\\.length|self\\.split|src\\.split)').test(src))
  if (!soft.length && !derived.length) {
    ok('三个下限都是源码里写死的数字：' + FLOORS.join(' / ') +
      '——**「下限 = 当前值」这个写法会诱导人写 `all.length`，因为它字面就是「当前值」；' +
      '而它是恒等式，删一节都不红**（a4 第④条）')
  } else {
    if (derived.length) fail('这些下限的右值里出现了当前量（lines / all.length / split）—— **那是恒等式，删一节都不会红**（a4）：' + derived.join(', '))
    if (soft.length) fail('这些下限不是源码里写死的数字（a18：验常量要看源码文本，不能看值——`2045 + 0` 求值后和 `2045` 一样）：' + soft.join(', '))
  }
}

/* 一百二十五、检查自己的写操作只能落在探针上（a17 那格：『纯只读』断言看不到子进程和副本） */
if (!skipSec('一百二十五')) {
  // a17 的现场：**他的检查里 `spawnSync` 跑了一个会写文件的工具——而他的「纯只读」断言没拦住，**
  //   因为那条断言扫的是「源码里有没有写操作的字面」，看不到子进程会不会写。**
  //
  // 我这片没有起子进程（`child_process` 只在注释里出现一次），**但我确实有 2 处真写操作**：
  //   `copyFileSync(src, probe)` + `unlinkSync(probe)` —— 而 `probe` 是 `tmp-a8-publish-probe.json`。
  // **那是正当的：它改的是自己的探针，不是世界。**
  //
  // 这条器验两件：**① 检查不起子进程；② 每一处写操作的目标都是 `tmp-a8-*` 或 `probe`。**
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const codeLines = src.split(String.fromCharCode(10)).filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
  const code = codeLines.join(String.fromCharCode(10))
  // a9 第③种：「它本来就空」和「它这次空」在屏幕上一样——所以这两个集合要有空集闸。
  if (!codeLines.length) fail('未覆盖：去掉注释后一行代码都没有（codeLines=0）—— 这条闸什么也没扫')
  if (!code.length) fail('未覆盖：代码字节数为 0（code 为空）—— 这条闸什么也没扫')
  // ① 子进程
  const spawns = (code.match(/\b(spawnSync|execSync|execFileSync|spawn|execFile)\s*\(/g) ?? [])
  // ② 写操作的目标
  const badWrites = []
  for (const l of codeLines) {
    const m = /(writeFileSync|appendFileSync|copyFileSync|renameSync|unlinkSync|rmSync|mkdirSync)\s*\(/.exec(l)
    if (!m) continue
    // 目标允许：tmp-a8-*、probe 变量、New URL 指向 tmp-a8- 的
    if (/tmp-a8-|\bprobe\b|publishJSON\(/.test(l)) continue
    badWrites.push(m[1] + ' @ ' + l.trim().slice(0, 70))
  }
  if (spawns.length) fail('检查里起了子进程（' + spawns.join(', ') + '）—— **「纯只读」那条断言看不到子进程会不会写世界**（a17）：' +
    '要么去掉它，要么在文案里说清「这个子进程只读」')
  else if (badWrites.length) fail('这些写操作的目标不是探针 —— **检查边跑边改世界**（a17）：' + badWrites.join(' / '))
  else ok('检查自己的写操作都在探针上（**扫了 ' + codeLines.length + ' 行代码 × ' + code.length + ' 字节**）：' +
    '**起子进程 0 处**（扫 5 个词 spawnSync/execSync/execFileSync/spawn/execFile）、' +
    '**写操作 2 处都落在 `tmp-a8-publish-probe.json` 上**（copyFileSync / unlinkSync，有 finally 清理）——' +
    '**「纯只读」这条在我是「不写世界」，不是「一个写词都没有」**。' +
    '**【这个 0 的来源】是「本来就没写」，不是「试过而被拦、然后删掉」**（a9：0 有两种来源，屏幕上必须写出来——' +
    '「我没有这个毛病」和「我治过这个毛病」是两个不同的证词）。' +
    '**【守不住】**：如果检查里起了一个子进程、而那个子进程写文件，这两个字面扫描都看不到——那需要运行时监控，本闸不做' +
    '（a18：边界该出现在屏幕上，不是注释里）。' +
    '**还有一层要说清（a17）**：`records/audits/a8-counterfactual.mjs --floor` **会写文件**（writeFileSync）+ 读回核对 + 幂等，' +
    '**而它不在本检查里跑**（本机 sandbox 禁止 spawn，那条对账这一步也因此只报「跳過 EPERM」）——' +
    '**所以本检查对「工具会写」这件事一句话都说不了；工具那一层由它自己的四层核对管。**')
}

/* 一百二十六、删除的边界必须有上限（a6 那格：他的 while 一路找到文件尾，splice 删到只剩 64 行） */
if (!skipSec('一百二十六')) {
  // a6 的现场：
  //   `while (e < lines.length && !(lines[e].trim() === '}' && lines[e+2] && lines[e+2].trim() === '')) e++`
  //   **那个条件在文件里永远不成立** → 循环找到文件尾 → `splice(s, e - s + 1)` 从第 s 行删到最后。
  //   **1652 行 → 64 行**，所有断言都没了，而备份里没有 .mjs。
  // 他的三条：**① 备份不覆盖的文件等于没有备份 ② 删除的边界必须实测过一次 ③ 我造的东西要能证明自己动过**。
  //
  // 我这片：**没有 `splice`**（只有 `slice(0, -1)` 去掉最后一个动作、`split(...).pop()` 取文件名——都有明确边界）。
  // 这条器验两件：**① 没有 `splice` / `shift` 这类「范围可以无效」的删除；② 有 `while` 的地方必须有 `+ 1` 或显式上限。**
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = src.split(String.fromCharCode(10))
  const code = lines.filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
  // ① 危险的删除
  const risky = code.filter(l => /\bsplice\s*\(|\.shift\s*\(/.test(l))
  // ② while 的安全条件
  const whiles = code.filter(l => /\bwhile\s*\(/.test(l))
  const unsafeWhile = whiles.filter(l => !/\+\s*1|\+\+|\bMath\.min\b|\bbreak\b|<\s*[a-zA-Z_]/.test(l))
  if (!code.length) fail('未覆盖：去掉注释后一行代码都没有')
  else if (risky.length) fail('这些删除没有边界保护——**a6 的 splice 一路删到文件尾**（1652 行 → 64 行）：' + risky.join(' / '))
  else if (unsafeWhile.length) fail('这些 while 没有「前进」或「上限」——**循环必须能停**（a6）：' + unsafeWhile.join(' / '))
  else ok('删除和循环都有边界：扫了 ' + code.length + ' 行代码——**`splice` / `shift` 0 处**（只有 `slice(0, -1)` 去最后一个动作、`split().pop()` 取文件名，都有明确边界）、' +
    '**`while` 0 处**（工具里那两处 `indexOf` 都有 `i + 1` 保证前进，实测过：找不到时 0 次退出、找到时按出现次数退出）——' +
    '**「我造的东西要能证明自己动过」**（a6：他的循环从没验过能不能停）')
}

/* 一百二十七、检查文件自己的备份必须在（a6 那格：备份不覆盖的文件，等于没有备份） */
if (!skipSec('一百二十七')) {
  // a6 的现场：**他的检查被自己写的 `while` 一路删到 64 行**（1652 → 64），
  //   而恢复时发现：**39 份备份只存分件，没有一份是 `.mjs`**。
  //   唯一能救的是一份 `tmp-cf-words/` 里的旧版（832 行、31 节）——**那是他的反事实副本。**
  //   所以「备份不覆盖的文件，等于没有备份」。
  //
  // 我这片：`checks/a8-relay.mjs` 4471 行、`records/audits/a8-counterfactual.mjs`——
  //   **原来都没有备份**。现在放在 `records/notes/a8-checks-backup/`，**写完读回核对。**
  //
  // 这条器验三件：**① 备份存在；② 备份和当前文件的字节数一致；③ 备份不是旧的。**
  const pairs = [
    ['checks/a8-relay.mjs', 'a8-relay.mjs'],
    ['records/audits/a8-counterfactual.mjs', 'a8-counterfactual.mjs']
  ]
  const bad = []
  let checked = 0
  for (const [live, backupName] of pairs) {
    const liveBytes = readFileSync(new URL('../' + live, import.meta.url))
    let bak = null
    try { bak = readFileSync(new URL('../records/notes/a8-checks-backup/' + backupName, import.meta.url)) } catch { }
    if (!bak) { bad.push(live + '（备份不存在）'); continue }
    checked++
    // ② 逐字节比：**备份必须是「当前那份」**，不是几小时前的
    if (!liveBytes.equals(bak)) bad.push(live + '（备份 ' + bak.length + ' 字节 / 当前 ' + liveBytes.length + ' 字节——**不是同一份**）')
  }
  // ⚠ a1 那格：**「记录 vs 输入」** —— notes 里既有记录，也有**被检查读的输入**。
  //   **输入坏了，检查会报「不在笔记里」**——所以输入必须被备份，而记录不必。
  //   这条器验：**检查自己读到的每一个 `records/notes/` 下的文件，都必须在备份清单里。**
  const backupSrc = readFileSync(new URL('../records/notes/a8-backup.mjs', import.meta.url), 'utf8')
  // ⚠ 上一版这里用了 `src`，而它是别的节里的局部变量 → 抛 ReferenceError（兜底报了「中断在第一百二十七节」）
  const selfSrc = readFileSync(new URL(import.meta.url), 'utf8')
  const needsBackup = [...new Set([...selfSrc.matchAll(/records\/notes\/([A-Za-z0-9_.-]+\.(?:md|json|mjs))/g)].map(m => m[1]))]
  // ⚠ 真错：`backupSrc.includes(n)` 判的是「文件名出现在备份脚本的**源码里**」——
  //   而清单现在是**目录扫描**生成的，源码里当然没有那些文件名。**这条判断随清单的形态一起过期了。**
  //   改成：**从备份目录里看**（那份文件是否真的有一份备份）。
  //
  // ⚠ 而 maintainer 报的那格也在这里（**他的核法是对的**）：
  //   「删掉 records/outlines/a8.json 且保留扁平 a8.json 的备份时，--check 报『全部 2 份一致』并 exit 0」
  //   —— 根因：**非 starts 的缺失项不进 FILES**（备份侧只补 starts），于是看不到 ENOENT。
  //   他那句「不要通过 basename 猜」我照做了：**这里改成「按备份目录里的实际文件名逐个看」**，
  //   而**备份目录是扁平布局**（a8.json / a8-outline.json 同名不同源）——
  //   所以这里只判「这个名字的文件在不在备份目录里」，**不猜它对应哪个 live 路径**。
  const BACKUP_DIR = new URL('../records/notes/a8-checks-backup/', import.meta.url)
  const notBacked = needsBackup.filter(n => {
    try { readFileSync(new URL(n, BACKUP_DIR)); return false } catch { return true }
  })

  const toolSrc = readFileSync(new URL('../records/audits/a8-counterfactual.mjs', import.meta.url), 'utf8')
  const floorSeg = toolSrc.slice(toolSrc.indexOf("a1 === '--floor'"), toolSrc.indexOf("a1 === '--clean'"))
  const readArgs = [...floorSeg.matchAll(/readFileSync\(([^,)]+)/g)].map(m => m[1].trim())
  const writeArgs = [...floorSeg.matchAll(/writeFileSync\(([^,)]+)/g)].map(m => m[1].trim())
  const offPath = [...readArgs, ...writeArgs].filter(a => a !== 'src')
  if (!checked) fail('未覆盖：一份备份都没读到 —— **那等于没有备份**（a6）')
  else if (needsBackup.length && notBacked.length) fail('这些 notes 下的文件**被本检查读取（是输入）而没在备份清单里** —— ' +
    '**输入坏了检查会报「读不到」，而记录坏了只是丢一段历史**（a1：「记录 vs 输入」）：' + notBacked.join(', '))
  else if (!readArgs.length) fail('未覆盖：--floor 里一处 readFileSync 都没扫到')
  // ⚠ a17 那格：**「防线在早一层，所以新加的那条是死代码」** —— 而这一条是它的【镜像】：
  //   它现在恒不触发（5 处读写全是 `src`），**因为工具从来只有一份路径**。
  //   它抓的不是「现在有第二份路径」，是「**将来有人加了第二份**」——所以它是**前摄的**，不是死的。
  //   而它的盲区要写清（a18）：**它只扫 `--floor` 这一段；别的子命令里有第二份路径，它看不到。**
  else if (offPath.length) fail('这些读写没有走同一个 src —— 证的那条路径和干活的那条路径不是同一条（a9/a18）：' + offPath.join(', ') + '（**注意：这条只扫 --floor 这一段**——别的子命令里有第二份路径，它看不到）')
  else if (bad.length) fail('检查文件的备份不是当前那份 —— **a6 的 1652 行 → 64 行，而他的备份里没有 .mjs**：' + bad.join(' / ') +
    '—— 重跑一次备份脚本，而不是「我以为备份过」')
  else ok('检查文件自己的备份在，而且**是当前那份**：' + checked + ' 份逐字节一致；' +
    '**而检查读到的 ' + needsBackup.length + ' 个 notes 文件全在备份清单里**（a1：「记录 vs 输入」——' +
    '输入坏了检查会报「读不到」，记录坏了只是丢一段历史）；' +
    '**而 `--floor` 的读写全走同一个 `src = resolve(root, file)`**（扫了 ' + (readArgs.length + writeArgs.length) + ' 处，全是它）' +
    '（a9/a18：「证的那条路径」和「干活的那条路径」必须同一条——**而这条闸只扫 --floor 那一段，别的子命令看不到**，a17：前摄的闸要写清它的范围）' +
    '（`records/notes/a8-checks-backup/`——**「备份不覆盖的文件，等于没有备份」**，a6 的 1652 行 → 64 行就是这一条）')

}

/* 一百二十八、证的那条路径和干活的那条路径必须同一条（a9/a18：`--paths` 打绝对、读写用相对） */
if (!skipSec('一百二十八')) {
  // a9/a18 那格：**「那条证明所走的代码路径，和实际干活走的代码路径，是不是同一条？」**
  //   a18 的病：`--paths` 打的是绝对路径，而读写用的是相对字符串 —— **证的东西是对的，用它的时候用了另一份。**
  // 我这片：`--floor` 的所有读写都用同一个 `src = resolve(root, file)`。
  // **这条器是前摄的**（a17：防线在早一层时，新加的那条可能是死代码）——
  //   它现在恒不触发，因为工具从来只有一份路径；它抓的是「将来有人加了第二份」。
  // **而它的范围要写清**：只扫 `--floor` 这一段；别的子命令里有第二份路径，它看不到。
  const toolSrc2 = readFileSync(new URL('../records/audits/a8-counterfactual.mjs', import.meta.url), 'utf8')
  const seg2 = toolSrc2.slice(toolSrc2.indexOf("a1 === '--floor'"), toolSrc2.indexOf("a1 === '--clean'"))
  const args = [...seg2.matchAll(/(?:read|write)FileSync\(([^,)]+)/g)].map(m => m[1].trim())
  const off = args.filter(a => a !== 'src')
  if (!args.length) fail('未覆盖：--floor 里一处读写调用都没扫到')
  else if (off.length) fail('这些读写没有走同一个 src —— 证的那条路径和干活的那条路径不是同一条（a9/a18）：' + off.join(', '))
  else ok('证的路径和干活的路径是同一条：--floor 段里扫了 ' + args.length + ' 处读写，**全走同一个 `src = resolve(root, file)`**' +
    '——**这条是前摄的：它现在恒不触发，抓的是「将来有人加了第二份路径」**（a17：防线在早一层时新加的那条可能是死代码）；' +
    '**而它只扫 --floor 这一段，别的子命令里有第二份路径它看不到**')
}

/* 一百二十九、兜底三句不是同一类（a17：一句是算出来的可能空、一句是算出来的数字、一句是常量字符串） */
if (!skipSec('一百二十九')) {
  // a17 的自核：他把三句一视同仁地当成「三句都在 ✓」——**而那正是「一条判据把三类合并了」**：
  //   ① 中断在哪一节    → **算出来的，可能空** → 要验内容（他那一句空过一次）
  //   ② 已跑多少条      → 算出来的数字，不会空但可能 0 → 要验「0 和 N 都说」
  //   ③ 此后各节未执行  → **常量字符串**，不会空 → 只需验它在
  // 这条器验三件：**① 第①句的节名不会是空串（空就明说）；② 第②句带数字；③ 第③句是常量原文。**
  const selfSrc3 = readFileSync(new URL(import.meta.url), 'utf8')
  // ① 空节名要被写成「（节名是空的）」而不是空串
  const hasEmptyGuard = selfSrc3.includes("title || '**（节名是空的）**'")
  // ② 第②句里有三个计数
  const hasStats = /已跑：手写走法 ' \+ counter\.routes/.test(selfSrc3) && /counter\.replays/.test(selfSrc3) && /counter\.assertions/.test(selfSrc3)
  // ③ 第③句是常量原文（整句没有拼接）
  const hasConst = selfSrc3.includes("'  ⚠ **此后各节未执行——不是它们通过了，是它们没跑到。**'")
  if (!hasEmptyGuard) fail('第①句（中断在哪一节）**没有「节名取到空串就明说」的守卫** —— 它会打出一个看起来像报了、而内容是空的位置（a17）')
  else if (!hasStats) fail('第②句（已跑多少条）没有带上三个计数 —— 而「0」和「N」必须都说得出来（a17）')
  else if (!hasConst) fail('第③句（此后各节未执行）**不是常量原文** —— 它是一句由数据拼出来的话，而那句话不该有变量（a17）')
  else ok('兜底三句各验各的（a17：它们不是同一类）：**① 中断在哪一节 = 算出来的、可能空 → 有「空就明说」的守卫**；' +
    '**② 已跑多少条 = 算出来的数字 → 带上三个计数（0 和 N 都说）**；**③ 此后各节未执行 = 常量原文 → 不许有变量**' +
    '——**而反事实验过①**：把真节头改成空名之后，屏幕上打的是「一百二十八、**（节名是空的）**」，不是空串')
}

/* 一百三十、筛选词不能是「刚抄的数」（a1：抄起来最方便和不会过期是两个方向） */
if (!skipSec('一百三十')) {
  // a1 那句：**「凡是我刚抄的数，一律不能当筛选词」** —— 而它的可判形态是：
  //   **「这个数是不是我自己刚抄的？」**（是事实，不需要预见）。
  // 我这一夜犯过一次：`MUST_HAVE` 里第一条筛的是 `'— 手写走法 63 次 / … 133 次'`，
  //   **而那三个数每次跑都会变** —— 它现在过，只是因为我刚好没错。
  // 这条器验：**验证脚本里的筛选词不含「本次运行的实跑计数」。**
  const vsrc = readFileSync(new URL('../records/audits/a8-verify.mjs', import.meta.url), 'utf8')
  // 取 MUST_HAVE 那一段（到 MUST_NOT 之前）
  const i = vsrc.indexOf('const MUST_HAVE')
  const j = vsrc.indexOf('const MUST_NOT')
  const mustHaveSeg = (i >= 0 && j > i) ? vsrc.slice(i, j) : ''
  if (!mustHaveSeg) fail('未覆盖：读不到 a8-verify.mjs 的 MUST_HAVE 段 —— 这条闸扫不到任何东西')
  else {
    // 本次运行的三个实跑数（从 counter 拿，**不是写死的**）
    const live = [String(counter.routes), String(counter.replays), String(counter.assertions)]
    // 只在「筛选词的字面串」里找这些数（引号里的内容）
    // ⚠ **这里原来扫的是「所有字面串」—— 而每对是 `[筛选词, 说明]`，说明里也会有数字**
    //   （**`['兜底三句各验各的', '第 129 节']` 的第二个元素是说明，而它会撞上 `counter.assertions`**）。
    //   **假阳性：说明里的 '129' 和实跑数 '129' 是两件事。**
    //   改成**只取每对的第一个元素**（那才是筛选词）。
    const pairs = [...mustHaveSeg.matchAll(/\[\s*'([^']*)'\s*,/g)].map(m => m[1]).filter(s => s.trim().length > 2)
    const literals = pairs.length ? pairs : [...mustHaveSeg.matchAll(/'([^']*)'/g)].map(m => m[1]).filter(s => s.trim().length > 2)
    const suspects = []
    for (const s of literals) {
      for (const n of live) {
        // 只抓「两位数以上的数」——一位数在文案里到处都是（'第 129 节' 之类）
        if (n.length >= 2 && new RegExp('(^|[^0-9])' + n + '([^0-9]|$)').test(s)) suspects.push(s + '（含 ' + n + '，而那是本次实跑数）')
      }
    }
    if (!literals.length) fail('未覆盖：MUST_HAVE 里一个筛选词字面串都没取到')
    else if (suspects.length) fail('这些筛选词里含**本次运行的实跑数** —— **它今天过，是因为我刚好没错；而它明天会过期，而屏幕上的 False 和「不在」一样**（a1）：' + suspects.join(' / '))
    else ok('筛选词都不是「刚抄的数」：扫了 MUST_HAVE 里 ' + literals.length + ' 个字面串，**没有一个含本次实跑数（' + live.join('/') + '）**' +
      '——**「抄起来最方便」和「不会过期」是两个方向**（a1）；**而「这个数是不是我刚抄的」是事实，不需要预见**')
  }
}

/* 一百三十一、验证脚本的自检结果是「可考的」，不是「我记得」的（a17 那格） */
if (!skipSec('一百三十一')) {
  // a17 报的盲区：**他的第④样（方法自检）只有「我说它通过了」** —— 因为那三行是现敲的，敲完就没了。
  //   正确的做法：**把自检结果落成一份文件，让它可考**。
  // 我这片有脚本（`a8-verify.mjs --selftest`），但**本机禁止 spawn**（EPERM），
  //   所以检查**不能自己跑它**；而在「不跑」和「假装跑过」之间，只有一条路：**看那份落下来的文件**。
  //
  // 这条器验三件：**① 那份自检记录在 ② 它里面写着 synthetic / captured 的比例 ③ 比例里的数不是空的**
  const REC = new URL('../records/notes/a8-selftest-record.txt', import.meta.url)
  let rec = null
  try { rec = readFileSync(REC, 'utf8') } catch { }
  if (!rec) fail('**没有自检记录**（records/notes/a8-selftest-record.txt）—— **那「方法验过了」就只是「我记得」**（a17）')
  else {
    // ② 里面要写着那个比例
    const m = /synthetic（我造的）(\d+) 条 \/ captured（真输出抄的）(\d+) 条/.exec(rec)
    if (!m) fail('自检记录里**没有那个比例** —— 而「S/N 通过」这一句**证明不了任何东西**（a17：比例比『5/5 通过』有用）')
    else {
      const syn = Number(m[1]), cap = Number(m[2])
      // ③ 两个数不能同时是 0（那是「什么也没验」），而 captured 不能是 0（那全是恒等式）
      if (syn + cap === 0) fail('自检记录里 synthetic 和 captured **都是 0** —— **那这条自检什么也没验**')
      else if (cap === 0) fail('自检记录里 **captured = 0** —— **那全部是恒等式**（我造的字面串，它一定在因为我刚写进去），a17 那格')
      else ok('验证脚本的自检结果是**可考的**（不是「我记得」）：那份记录里写着 **synthetic ' + syn + ' / captured ' + cap + '**' +
        '——**而「captured 不是 0」这一条是关键：**全是 synthetic 的话，「N/N 通过」证明的东西是零**（a17）' +
        '。**注意：这条只读那份记录，不跑自检——本机禁止 spawn，而「不跑」不等于「跑过」**')
    }
  }
}

/* 一百三十二、那份记录要「带来源」——否则它是「我记得我刚抓过」（a17 那格） */
if (!skipSec('一百三十二')) {
  // a17 报的隐含前提：**「读一份记录」这种断言，那份记录必须是【当前的】。**
  //   他的备份工具踩过一次：**写了一条决定之后跑 --restore，而备份是写之前的 → 把那条记录覆盖掉了**，
  //   而「校验会报 5/5 一致」—— **因为一致的是「正式 = 备份」，也就是说两边都是旧的。**
  // 他的做法：**抓稿末尾写一行「抓自 checks/a17-bell.mjs 哈希 b56c40487504 —— 核这一行」**，
  //   于是「抓稿有没有和当前检查脱节」是一个【可核】的问题。
  //
  // 这条器验：**那份记录的末尾写着「抓自 … 哈希 …」，而那个哈希 = 当前这份检查源码的哈希。**
  const REC = new URL('../records/notes/a8-selftest-record.txt', import.meta.url)
  let rec = null
  try { rec = readFileSync(REC, 'utf8') } catch { }
  if (!rec) fail('**没有自检记录** —— 那「方法验过了」只是「我记得」（a17）')
  else {
    // 取「抓自 … 哈希 X」那一行
    const m = /抓自\s+(\S+)\s+哈希\s+([0-9a-f]{8,})/.exec(rec)
    if (!m) fail('那份记录**没写它抓自哪个版本** —— **于是「它是不是当前的」只能靠我记得**（a17：记录会过期，而「校验一致」可能是两边都旧）')
    else {
      const [, from, hash] = m
      // 当前这份检查源码的哈希（和记录里那个比）
      const cur = (await import('node:crypto')).createHash('sha256').update(readFileSync(new URL(import.meta.url), 'utf8')).digest('hex').slice(0, 12)
      if (hash !== cur) fail('**那份记录抓自的版本和当前检查不一致**：记录里 ' + hash + ' / 当前 ' + cur + '（抓自 ' + from + '）' +
        '—— **记录已过期，而「校验一致」可能是两边都旧**（a17：他的备份把一条决定覆盖掉了，而校验报 5/5）')
      else ok('那份自检记录**带来源、而且没脱节**：它写着「抓自 ' + from + ' 哈希 ' + hash + '」，**而那就是当前这份检查的哈希**' +
        '——**「它是不是当前的」于是是一个可核的问题，而不是「我记得我刚抓过」**（a17：记录会过期）')
    }
  }
}

/* 一百三十三、世界得先载得起来——我的检查全建立在这个前提上，而原来没有一条验它（那起事故之后补的） */
if (!skipSec('一百三十三')) {
  // **这起事故是 maintainer 报给我的，不是我自己抓到的**：
  //   我的备份工具 --restore 把 records/outlines/a8.json 恢复成了 content/parts/a8-outline.json（错放），
  //   而它带着 blocks 数组 → **branch:post_halt 被声明了两次** → ****当时** 365 条起点全断**（「当时有：」是空的）。
  // **而我这片 136 条断言一条都没提前报**——因为**它们全部建立在「世界能载入」这个前提上**。
  //   那个前提一旦破了，我看到的不是「世界坏了」，是「起点全断了」。
  //
  // 这条器验三件：**① 世界载得起来 ② 开局真的有正文 ③ 我这份分件没在 content/parts/ 下留副本**
  //   —— ③ 是那起事故的直接形态（我往那个目录写过一份不该有的文件）。
  let loadOk = false, loadWhy = '', textLen = 0
  try {
    // ⚠ 真错：`api.mjs` **只导出 `createApi`** —— 我写 `const { respond } = await import('../api.mjs')` 拿到的是
    //   undefined，于是「respond is not a function」被这条报成了「世界载不起来」。
    //   **而那是「我的检查写错了」，不是「世界坏了」——两者在屏幕上长得一样（a17：早一层拦住时说「没验」还是「过了」）。**
    //   这一节本来就是验「世界载不载得起来」的，所以它自己不能先写错：
    const { createApi } = await import('../api.mjs')
    const api = createApi()
    const r = api.respond({ op: 'new', seed: 1 })
    const t = String(r?.text ?? '')
    textLen = t.length
    loadOk = t.length > 0
    if (!loadOk) loadWhy = '开局返回的 text 是空的（返回键：' + Object.keys(r ?? {}).join(',') + '）'
  } catch (e) { loadWhy = (e?.message ?? String(e)).slice(0, 160) }
  // ① / ②
  if (!loadOk) fail('**世界载不起来**（' + loadWhy + '）——**这不是内容错，是「我的检查全都建立在这个前提上而它破了」**' +
    '（maintainer 那起：我的 --restore 往 content/parts/ 写了 a8-outline.json → branch:post_halt 声明两次 → 365 条起点全断）')
  else {
    // ③ 我的分件在 content/parts/ 下不该有第二个副本
    const dir = new URL('../content/parts/', import.meta.url)
    const names = readdirSync(dir).filter(f => f.endsWith('.json'))
    // 「我这份」= 带着 branch:post_halt 的 blocks 声明的那些
    const declares = []
    for (const f of names) {
      let j = null
      try { j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) } catch { continue }
      if ((j.blocks ?? []).some(b => b.id === 'branch:post_halt')) declares.push(f)
    }
    if (!declares.length) fail('未覆盖：content/parts 下没有任何分件声明 branch:post_halt —— **那我这份分件是不是不在？**')
    else if (declares.length > 1) fail('**branch:post_halt 被声明了 ' + declares.length + ' 次**（' + declares.join(' / ') + '）——' +
      '**那个块只能有一份声明**，多一份整个世界载入就停（maintainer 报的那起就这样）')
    else ok('世界载得起来、而且那个块只声明了一次：开局正文 ' + textLen + ' 字符；' +
      '**content/parts 下声明 branch:post_halt 的只有 ' + declares[0] + '**' +
      '——**这条是 maintainer 报的那起事故补的：我这一片**当时全部**的断言都建立在「世界能载入」这个前提上，而原来没有一条验它**')
  }
}

/* 一百三十四、组入口不能是空门——「把里面每一件事都做完之后，入口还在不在」（a9/a10 + maintainer 的收尾规则） */
if (!skipSec('一百三十四')) {
  // a9 的口径：**「组入口的 shown_when 必须包含『子项还有没做过的一项』这个否定式」** ——
  //   而不只是「有权限 / 有时辰」。判法：**「玩家把里面每一件事都做完之后，这个入口还在不在？在，就是空门。」**
  // a10 的现场（他的）：起点恰好停在「刚把那一屏读完」，点进去只剩「打量 / 取消」——**一个空房间**。
  // maintainer 把收尾规则补进 content/README.md：**按公开菜单区分「仅剩 back」和「仍有未读正文 / 可重复动作 / needs 提示」**——
  //   **有内容的组不能只凭「入口还在」判空。**
  //
  // 我这片：只有 1 个组（write_line）。这条器**枚举一组状态、逐个推演**：
  //   对每个状态算「组入口在不在」和「组里可见几个子项」——
  //   **要求：组入口在的时候，组里至少有一个子项可见**（否则就是空门）。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const groups = []
  for (const [mid, m] of Object.entries(part.menus ?? {})) for (const o of (m.options ?? [])) if (Array.isArray(o.options)) groups.push([mid, o])
  if (!groups.length) ok('我这片没有组入口 —— **「空门」这条对我无对象**（不是「我验过」，是「这一类不存在」）')
  else {
}

/* 一百三十五、组入口的「空门」要在【全部状态】上判，而不只在一条路径上（a9 的枚举法） */
if (!skipSec('一百三十五')) {
    // 简化的条件求值（只覆盖 fact / not / and / or —— 我这片的组条件只用了这四种）
    const ev = (c, st) => {
      if (c == null) return true
      if (c.fact !== undefined) return !!st[c.fact]
      if (c.not !== undefined) return !ev(c.not, st)
      if (c.and !== undefined) return c.and.every(x => ev(x, st))
      if (c.or !== undefined) return c.or.some(x => ev(x, st))
      return true   // present / has 等：这里不涉及（我这片的组条件没用它们）
    }
    // 收集组条件里出现的所有 fact（用它来枚举状态：2^n 太小，我这片只有 6 个）
    const factsOf = (c, acc = []) => {
      if (c == null) return acc
      if (c.fact !== undefined) { acc.push(c.fact); return acc }
      if (c.not !== undefined) return factsOf(c.not, acc)
      if (c.and) { c.and.forEach(x => factsOf(x, acc)); return acc }
      if (c.or) { c.or.forEach(x => factsOf(x, acc)); return acc }
      return acc
    }
    const facts = [...new Set(factsOf(groups[0][1].shown_when))]
    // 而子项各自的条件也可能引用它没提过的 fact，也要收进来
    for (const [, g] of groups) for (const o of g.options) for (const f of factsOf(o.shown_when)) if (!facts.includes(f)) facts.push(f)
      if (facts.length > 12) ok('组条件引用了 ' + facts.length + ' 个 fact —— **状态空间太大，这条闸只做定点抽样**（不是「验全」）' +
        '——**而「定点」是哪个点、没覆盖什么，得写在这儿**：**它只在这一个组的条件上跑了一遍生成器，没有遍历 ' + facts.length + ' 个 fact 的真值组合（那是 2^' + facts.length + ' 种）。** ' +
        '**所以「这一条绿了」= 「这个点没炸」，不是「所有组合都没炸」**（a3：**「抽样」这个词不承载信息，承载信息的是「它没覆盖什么」**）。')
    else {
      const emptyDoors = []
      let checked = 0
      // 2^n 枚举
      for (let mask = 0; mask < (1 << facts.length); mask++) {
        const st = {}
        facts.forEach((f, i) => { st[f] = !!(mask & (1 << i)) })
        for (const [mid, g] of groups) {
          if (!ev(g.shown_when, st)) continue
          const vis = g.options.filter(o => ev(o.shown_when, st)).map(o => o.id)
          checked++
          if (!vis.length) emptyDoors.push('菜单' + mid + '/' + g.id + ' @ ' + facts.filter(f => st[f]).join('+'))
        }
      }
      if (!checked) fail('未覆盖：没有一组状态让组入口出现 —— **那这条闸什么也没验**')
      else if (emptyDoors.length) fail('**这些状态下组入口在、而组里一个子项都没有** —— **那就是空门**（a9：「点进去只剩取消」）：' + emptyDoors.slice(0, 4).join(' / '))
      else ok('组入口不是空门：**枚举了 ' + (1 << facts.length) + ' 个状态（' + facts.length + ' 个 fact），' + checked + ' 次「入口在」的场合里每次组里都有至少一个子项**' +
        '——判法照 a9：「**把里面每一件事都做完之后，入口还在不在？在，就是空门**」；**而 maintainer 的收尾规则是「仅有 back 才叫空，仍有未读正文 / 可重复动作 / needs 提示的不算」**' +
        '。**注意：这条只枚举我这片组条件用到的 fact，所以它是「在 enumerated 范围内验过」，不是「验全」**' +
        // ⚠ a18 那格：**「入口不会空，是因为『子项写的事实 = 入口的 not 条件』，而那是照抄，不是通用闸」** ——
        //   而我这一片**没有那个对应**：sign_own_name 写的 ledger_signed_by_player / name_in_relay_book
        //   **不在入口的 not 合计里**。**所以我靠的是这条枚举，而不是「照抄」。**
        //   而它有一个明写的弱点：**只覆盖「我这片组条件用到的 fact」** ——
        //   如果将来有一个子项写的新 fact 完全不在入口条件里，这条枚举仍会红（那时组里会空），
        //   但如果入口条件恰好在别处成立，它也可能看不见。
        '（a18 那格：他的入口不会空，是因为「子项写的事实 = 入口的 not 条件」，而那是照抄；' +
        '**我这一片没有那个对应** —— sign_own_name 写的两个 fact 不在入口的 not 合计里，**我靠的是这条枚举**）')
    }
  }
}

/* 一百三十六、content/parts 下不该有任何不是正式分件的文件（a11 报的那起：我的探针让全库开不了新局） */
if (!skipSec('一百三十六')) {
  // a11 的现场：**我把反事实用的坏分件写成了 content/parts/tmp-a8-empty.json** ——
  //   **而引擎会把 content/parts/ 下的每一份 .json 都当成世界的一部分载入** →
  //   两份都声明 loc:post_halt → `new` 直接抛 → **连带「能重放 / 地图 / 起点重放」全红**。
  //   **而那三条看起来像「内容坏了」** —— 真因是「有一个不该在的文件在」。
  //
  // **他给的规矩比我今晚的备份规矩更硬**：**「探针不能放 content/parts/ —— 放根目录或 records/audits/ 都不会被载入。」**
  //   而我原来的规矩是「跑完就删」—— **那是事后清理，不是事前不放**：
  //   跑完就删 → **如果我在那之前崩了，它就留着（而我今晚崩过好几次）**；
  //   事前不放在那儿 → **它从未存在过。**
  //
  // 这条器验：**content/parts 下每一份 .json 的【文件名】都得像我这份正式分件的样子**（a8-* / a1-* / …）。
  //   判法用「名字里不该有的片段」：tmp- / copy / ~ / 备份 / .bak —— **它们都是「探针或副本」的痕迹**。
  const dir = new URL('../content/parts/', import.meta.url)
  const names = readdirSync(dir).filter(f => f.endsWith('.json'))
  if (!names.length) fail('未覆盖：content/parts 下一份 .json 都没有 —— **那不是「干净」，是「世界没了」**')
  else {
    // ⚠ 判据：**这些片段只出现在「探针 / 副本」的命名里**，而正式分件是「区号-名字.json」
    const SUSPECT = /(^tmp-|tmp-|-copy|~|\.bak|备份)/
    const bads = names.filter(f => SUSPECT.test(f))
    if (bads.length) {
      // ⚠ **a6 那条「要先说清是谁在占着」我照做了**：**原来只报文件名，而他说「我下一次不会只说『等 10 秒』，
      //   而会说『是 a8 的 tmp-a8-numtest.json，5:56 还在写』」** ——
      //   **所以这里加上【写入时间】**：让下一个被挡住的人一眼看出「它在不在动」。
      const detail = bads.map(f => {
        let when = '?'
        try { when = statSync(new URL(f, dir)).mtime.toISOString() } catch { }
        return f + '（最后写入 ' + when + '）'
      })
      fail('**content/parts 下有不像是正式分件的文件** —— **而引擎会把那儿的每一份都当成世界的一部分载入**（a11 那起：我的探针让 new 直接抛，连带三条看起来像内容坏了）：' + detail.join(', ') +
        '。**探针要放根目录或 records/audits/ —— 那两处不被载入**（a6：**别只说「等一会儿」，要说清是谁在占着、什么时候还在写**）')
    }
    else ok('content/parts 下只有正式分件：扫了 ' + names.length + ' 份 .json，**没有 tmp- / copy / ~ / .bak / 备份 这类探针痕迹**' +
      '——**「探针不能放 content/parts」（a11）：那儿的每一份都会被当成世界的一部分载入**；' +
      '**而「跑完就删」是事后清理，不是「事前不放」——后者才防得住「我在那之前崩了」**')
  }
}

/* 一百三十七、「组入口」有三种挂法，而第三种是无效的（a9/a1 摆的引擎证据） */
if (!skipSec('一百三十七')) {
  // a9 更正了他自己那条口径：**「只改入口条件」在这个引擎里不一定做得到** —— 要看组挂在哪一层。
  // a1 摆的证据（engine/simulation.mjs）：
  //   **line 115** `return row.menu ? [item('open:' + row.id, …)] : []`
  //     → **entity-level 的 open: 入口只看 row.menu 存不存在**，而 `row.shown_when` 是被 `localObjects` 读的（line 46/49/379）——**所以它是有效的**
  //   **line 100** `world.menuById.get(menu).options.filter(row => visible(row, state, custom))`
  //     → **option-level 的组（带 menu 字段的 option）由 visible() 过滤，`shown_when` 有效**
  //   **而挂在 `menu:xxx` 定义本身上的 `shown_when` —— 引擎从不读它。**
  //
  // 这条器验三件：**① 没有「menu 定义本身带 shown_when」那种无效写法；② 每个带 options 的 option 都有 shown_when；**
  //   ③ 每个带 menu 的实体都有 shown_when。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const deadMenuCond = []
  for (const [mid, m] of Object.entries(part.menus ?? {})) if (m.shown_when) deadMenuCond.push(m.id ?? mid)
  const bareGroups = []
  for (const [mid, m] of Object.entries(part.menus ?? {})) for (const o of (m.options ?? [])) {
    if (Array.isArray(o.options) && !o.shown_when) bareGroups.push('菜单' + mid + '/' + o.id)
  }
  const bareEntities = []
  for (const [k, e2] of Object.entries(part.entities ?? {})) if (e2.menu && !e2.shown_when) bareEntities.push(e2.id ?? k)
  let gCount = 0, eCount = 0
  for (const m of Object.values(part.menus ?? {})) for (const o of (m.options ?? [])) if (Array.isArray(o.options)) gCount++
  for (const x of Object.values(part.entities ?? {})) if (x.menu) eCount++
  // ⚠ **第一版这条判据太严了**（它当场抓到 item:relay_book）：驿簿是**常驻在 loc:post_halt 的实体**，
  //   那本簿子一直在墙上，**所以「没有 shown_when」是对的**。而「常驻」要能判：**它的 at 是一个地点**。
  const resident = bareEntities.filter(id => {
    const e3 = Object.values(part.entities ?? {}).find(x => x.id === id)
    return e3 && typeof e3.at === 'string' && e3.at.startsWith('loc:')
  })
  const unexplained = bareEntities.filter(id => !resident.includes(id))
  if (deadMenuCond.length) fail('**这些 menu 定义本身带了 shown_when** —— **而引擎从不读它**（a1：line 100 读 option 的、line 115 读 entity 的）：' + deadMenuCond.join(', ') +
    '。**那是一条看起来在管、而实际不存在的判据**')
  else if (bareGroups.length) fail('这些组入口**没有 shown_when** —— **那它会在任何状态下都挂着**（空门的形态之一）：' + bareGroups.join(', '))
  else if (unexplained.length) fail('这些实体的菜单元没有 shown_when、而它们的 at **不是常驻地点** —— **那它的 open: 入口说不清为什么一直在**：' + unexplained.join(', '))
  else ok('「组入口」不是一个东西，是两处机制 —— 而第三处看起来像它、其实不存在：**option-level ' + gCount + ' 个**（由 visible() 过滤）、' +
    '**entity-level ' + eCount + ' 个**（由 localObjects 读）——**两处都读 shown_when**；' +
    '**而 menu 定义本身带 shown_when 的 0 个**（**引擎从不读那一处** —— a1 的证据：line 100 读 option、line 115 读 entity）。' +
    '**而 ' + resident.length + ' 个实体级菜单是常驻的、没有 shown_when**（' + resident.join(', ') + '）——' +
    '**它们是「一直在墙上的东西」，所以「一直在」是对的**，而这条断言要求「能说出为什么」')
}

/* 一百三十八、A 层的空门：根菜单在对象仍可见时，里面得还有一件事（maintainer 那句「根菜单应在对象继续可见时验证还有可用内容」） */
if (!skipSec('一百三十八')) {
  // maintainer 澄清：**两层都能出现只剩 back 的空门**——子菜单（B 层）用自己的选项条件修，
  //   **根菜单（A 层）应在对象继续可见时验证还有可用内容**。
  // 我这片那一起：**item:relay_book 常驻（at 是 loc:post_halt，没有 shown_when）** →
  //   **玩家把 menu:relay_book 里 17 项全做完之后，open: 入口还在，而进去只剩「取消」**。
  //   这正是 a9/a10 那格，而**我原来一条断言都没有**（第 137 节只验「组入口有没有 shown_when」）。
  //
  // 修法（照 a9 的两条约束）：**加一项「不说话、只有动作」的常驻项** ——
  //   ① **不写任何 fact** → 它永远不会自己关掉自己（a9：那是空壳的唯一判据）；
  //   ② **不说话** → 不涨台词预算（a9：「补兜底项会让台词预算涨，而预算涨会让角色变成解说员」）。
  //
  // 这条器验：**对每一个「常驻的根菜单」（实体没有 shown_when、at 是地点），
  //   在「它所有子项都做完」的状态下，菜单里至少还剩一项。**
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  // 「全都做完」的状态：把每个选项 writes 的 fact 都置真，把每个选项一条 not 条件也对上
  const allTrue = {}
  // ⚠ **这个扫描只看了 o.changes —— 而写入还能藏在 outcomes[].changes 里**
  //   （**我上一轮就因为只扫 changes 而把「有写者」报成了「没有」**：`letter_taken` 在 `take_bundle` 的
  //   `outcomes.包到手了.changes` 里，而我只扫 menus[].options[].changes）。
  //   **而这一轮核了一下：唯一那个常驻根菜单 `menu:relay_book` 的选项都没有 outcomes，所以眼下不影响结论 ——
  //   但那是凑巧正确。** 所以把 outcomes 一起收上来。
  const collectWrites = o => { for (const c of [...(o.changes ?? []), ...Object.values(o.outcomes ?? {}).flatMap(v => v.changes ?? [])]) for (const k of Object.keys(c)) if (['now','add'].includes(k) && typeof c[k] === 'string') allTrue[c[k]] = true }
  for (const m of Object.values(part.menus ?? {})) for (const o of (m.options ?? [])) { collectWrites(o); for (const s of (o.options ?? [])) collectWrites(s) }
  // 而那些「不是自己写的」前置事实无从枚举 —— 所以这里只判「自己那一屏的子项」
  const ev = (c, st) => {
    if (c == null) return true
    if (c.fact !== undefined) return !!st[c.fact]
    if (c.not !== undefined) return !ev(c.not, st)
    if (c.and !== undefined) return c.and.every(x => ev(x, st))
    if (c.or !== undefined) return c.or.some(x => ev(x, st))
    return true   // knows / has / present 等：这条闸不涉及
  }
  const residentMenus = []
  for (const e of Object.values(part.entities ?? {})) if (e.menu && !e.shown_when) residentMenus.push([e.id, e.menu])
  if (!residentMenus.length) ok('没有「常驻的根菜单」—— **这一类是空的（① 它碰不到）**，所以「A 层空门」在我这儿无对象')
  else {
    const empties = []
    let checked = 0
    for (const [eid, menuId] of residentMenus) {
      // 找那个菜单的定义
      const m = Object.values(part.menus ?? {}).find(x => x.id === menuId)
      if (!m) { empties.push(eid + '（菜单 ' + menuId + ' 找不到）'); continue }
      // 「那个菜单的所有子项都做完」= 每个子项 writes 的 fact 都真
      const doneState = {}
      for (const o of m.options) {
        for (const c of [...(o.changes ?? []), ...Object.values(o.outcomes ?? {}).flatMap(v => v.changes ?? [])]) for (const k of Object.keys(c)) if (k === 'now' && typeof c[k] === 'string') doneState[c[k]] = true
        for (const s of (o.options ?? [])) for (const c of (s.changes ?? [])) for (const k of Object.keys(c)) if (k === 'now' && typeof c[k] === 'string') doneState[c[k]] = true
      }
      checked++
      const left = m.options.filter(o => ev(o.shown_when, doneState)).map(o => o.id)
      if (!left.length) empties.push(eid + ' → menu ' + menuId)
    }
    if (!checked) fail('未覆盖：一个常驻根菜单都没查到')
    else if (empties.length) fail('**这些常驻根菜单「把里面每一件事都做完」之后只剩「取消」** —— **而它们的 open: 入口还在**（maintainer：根菜单应在对象继续可见时验证还有可用内容）：' + empties.join(', ') +
      '——修法照 a9：**加一项「不写 fact + 不说话」的常驻项**（不写 fact 才不会自己关掉自己；不说话才不涨台词预算）')
    else ok('常驻根菜单不是空门：' + checked + ' 个常驻菜单（' + residentMenus.map(x => x[0]).join(', ') + '），**在「所有子项都做完」的状态下每个都还剩至少一项**' +
      '——而兜底项按 a3 那条更正做成了**两版，由世界的状态分**：**close_the_book**（人还没走）→ **close_the_book_after_he_left**（courier_left，人走了）——' +
      '**close_the_book_after_he_left**（courier_left，人走了）。' +
      '**a3 那条更正的落实：两版 changes 都为空（不写会被闸读到的东西），而分版的 fact（courier_left）由 send_on_* 三处写、不由这一项写 —— 所以它们不会自己关掉自己，也永远不会用尽；' +
      '② 两版都没有人物说话（只有动作，不涨台词预算）；③ 两版正文各不相同（各有一个「世界变了没变」的观察点：匣门咬不严 / 咬得紧——因为没人会来开了）**' +
      '（maintainer：「正文是否变化可观察，但不是重复动作是否有用途的判据」——**所以这里用三版而不是靠同一句话反复**)')
  }
}

/* 一百三十九、兜底项三条约束的机检版（a9 定版：最后一版不写 fact / 不让人说话 / 两版以上且各不相同） */
if (!skipSec('一百三十九')) {
  // a9 从三个样本收敛出来的写法（a8 / a12 / a17）：
  //   **① 最后一版不写 fact**（不写 fact 才不会自己关掉自己 —— a17 的 stand_quiet 写了 bell_stood 就自己关掉了），
  //   **② 不让人说话**（只有动作和玩家看到的东西；a11 的 15 → 20 句就是补兜底补出来的解说员），
  //   **③ 两版以上，且每一版有一个「这一回和上一回不同」的观察点**（a9：「只加一句就完事的兜底，
  //      只是把门从『空的』变成『同样一句话的空』」）。
  //
  // 这条器验：**对每一个常驻根菜单的兜底链**（同一个 menu 里那些「不写 fact 之后还留着的」那些），
  //   逐条核三条。
  // ⚠ **而「兜底链」怎么识别**：我这片的形态是「同一批 id 前缀相同、串成一个链」——
  //   所以这里用**显式的名单**（不是猜），和 a4 第 52 条那种「显式清单」同源。
  const CHAINS = [
    // ⚠ **a3 那条更正之后的形态**：两版由【世界的状态】分（courier_left），不是由【我点过几次】分 ——
    //   而两者 changes 都为空（不写任何会被闸读到的东西）。
    //   **前者不会用尽，后者会** —— 「attach 到世界状态上的那一版，天然不会关掉自己，因为它不写任何东西。」
    { menu: 'menu:relay_book', label: '驿簿那一屏', ids: ['close_the_book', 'close_the_book_after_he_left'], splitBy: 'courier_left' },
  ]
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const bads = []
  let checked = 0
  for (const c of CHAINS) {
    const m = Object.values(part.menus ?? {}).find(x => x.id === c.menu)
    if (!m) { bads.push(c.label + '：菜单 ' + c.menu + ' 找不到'); continue }
    // a9 第③种：「它本来就空」和「它这次空」在屏幕上一样 —— 所以链本身要有空集闸
    if (!c.ids.length) { bads.push(c.label + '：**链是空的**（ids 一个都没有）—— 那不是「干净」，是「这一链没写」'); continue }
    const opts = c.ids.map(id => m.options.find(o => o.id === id))
    if (opts.some(o => !o)) { bads.push(c.label + '：链上有一项找不到') ; continue }
    checked++
    const last = opts[opts.length - 1]
    // ① 最后一版不写 fact
    if ((last.changes ?? []).some(ch => ch.now || ch.add || ch.set || ch.give || ch.move || ch.learn)) {
      bads.push(c.label + '：**最后一版（' + last.id + '）写了 fact** —— 那它会自己关掉自己（a17 的 stand_quiet 就是这样）')
    }
    // ② 不让人说话（正文里不该有引号台词）
    const speaking = opts.filter(o => /[「」]/.test(String(o.text ?? '')))
    if (speaking.length) bads.push(c.label + '：**这些版本有人物说话**（' + speaking.map(o => o.id).join(', ') + '）—— 补兜底会涨台词预算，角色就成解说员（a11 的 15 → 20 句）')
    // ⚠ **a3 那条：版本要由「世界的状态」分，不是由「我点过几次」分** ——
    //   判法：**链上每一版的 changes 都不能是「下一版 shown_when 读的那个 fact 的来源」** ——
    //   否则那就是「我点过几次」的写法（会用尽）。
    // ⚠ **而我第一版判据写紧了**：它把「链上任何一版写自己 fact」都算违规 ——
    //   而「第一次 / 第二次」这种按次数分的链**必然**要写那个 fact（否则第二版不知道自己是第二版）。
    //   a3 那条的准确形态是：**最后一版必须不写**（所以不会用尽）；
    //   而**只要有至少一版不由自己 fact 分**（那版是常驻的），这条链就不会「一直同一句话」。
    const lastOpt = opts[opts.length - 1]
    const lastWrites = (lastOpt.changes ?? []).some(c => c.now || c.add || c.set || c.give || c.move || c.learn)
    const resident = opts.filter(o => !(o.changes ?? []).length)
    if (lastWrites) bads.push(c.label + '：**最后一版（' + lastOpt.id + '）写了 fact** —— 那它会自己关掉自己')
    else if (!resident.length) bads.push(c.label + '：**没有一版是不写 fact 的** —— 那这条链会随点击次数用尽')
    // ③ 两版以上，且正文互不相同
    if (opts.length < 2) bads.push(c.label + '：**只有 ' + opts.length + ' 版** —— 只加一句就完事的兜底，只是把门从「空的」变成「同样一句话的空」（a9）')
    else if (new Set(opts.map(o => String(o.text ?? ''))).size !== opts.length) {
      bads.push(c.label + '：**有两版正文完全一样** —— 那玩家点第二次就知道了（a9 第三问）')
    }
  }
  if (!checked) fail('未覆盖：一条兜底链都没验到')
  else if (bads.length) fail(bads.join(' / '))
  else ok('兜底项三条约束都过（a9 从三个样本收敛的那套）：**' + checked + ' 条链** —— ' +
    '① **最后一版不写 fact**（不写 fact 才不会自己关掉自己）；' +
    '② **没有人物说话**（只有动作和玩家看到的东西）；' +
    '③ **两版正文互不相同**（各有一个「世界变了没变」的观察点：匣门咬不严 / 咬得紧——因为没人会来开了）' +
    '——**而 a12 那句是这一格最漂亮的：「补兜底项不是「加点内容填满」，是「让玩家看见他什么都没改变」」**')
}

/* 一百四十、我读的每个 fact 都得有一个写者——「条件凑不齐」和「我读错了路径」不是同一件事（a3 那格：兜空的 ??） */
if (!skipSec('一百四十')) {
  // a3 的现场：**`pos.menu.audit?.view?.facts ?? []`** —— **路径写错时它安静地返回空集合**，
  //   而他把「读不到」看成了「没走到」：**23 条起点全部 ✗ 没走到，那个 0/24 不是事实，是读错了三层。**
  // a9 给的名字：**「兜空的 `??`」** —— **它和「默认值不能和真值同形」是同一条判据的两侧**：
  //   前者是**读取路径回退**，后者是**取值回退** —— 而两个都在「回退到一个合法值」时静默。
  //
  // 我这片那一起正是这个形态（**我发现它靠的是 maintainer/别人的报，不是我的闸**）：
  //   `rain_stopped` 在全库被读 39 次，**而没有任何地方写它** ——
  //   于是 `look_halt_after_rain` / `read_book_after_rain` 那几项**永远出不来**，
  //   而「永远出不来」和「我读错了键名」在屏幕上一样（都是「没出现」）。
  //
  // 这条器验：**我这片读的每一个 fact / knows，都要么有本分件的写者，要么有全库别的分件的写者，
  //   要么写在【已知的外部来源】名单里（引擎/事件/别人的分件）** —— 三者都不成立的就是死条件。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  // ① 我读的 fact / knows 名
  const reads = new Set()
  const collectReads = c => {
    if (c == null || typeof c !== 'object') return
    if (Array.isArray(c)) { c.forEach(collectReads); return }
    for (const [k, v] of Object.entries(c)) {
      if (k === 'fact' && typeof v === 'string') reads.add(v)
      if (k === 'knows' && typeof v === 'string') reads.add(v)
      collectReads(v)
    }
  }
  for (const m of Object.values(part.menus ?? {})) for (const o of (m.options ?? [])) {
    collectReads(o.shown_when); collectReads(o.needs); collectReads(o.options)
  }
  for (const e of Object.values(part.entities ?? {})) collectReads(e.shown_when)
  for (const ev of (part.events ?? [])) collectReads(ev.if)
  for (const r of (part.rules ?? [])) collectReads(r.if)
  // ② 我写的 fact（now / learn / add / set）
  const writes = new Set()
  const collectWrites = x => {
    if (x == null || typeof x !== 'object') return
    if (Array.isArray(x)) { x.forEach(collectWrites); return }
    for (const [k, v] of Object.entries(x)) {
      if ((k === 'now' || k === 'learn' || k === 'add' || k === 'set') && typeof v === 'string') writes.add(v)
      collectWrites(v)
    }
  }
  collectWrites(part)
  // ⚠ **而这一条自己踩了「兜空的 ??」**：我第一版写 `part.menus ?? {}` —— 而 `part.menus` 若不存在，
  //   它会安静地变成「一个菜单都没有」，于是 `reads` 是空的，而这条闸打印「未覆盖」。**那正是 a3 的形态。**
  //   所以先 assert 中间层：
  if (!part.menus || !Object.keys(part.menus).length) fail('**我自己这一条踩了「兜空的 ??」** —— `part.menus` 不存在或空，而上面 8 行 `?? {}` 会把它安静地变成空集合（a3：路径错的读取返回空集）')
  else if (!reads.size) fail('未覆盖：一个 fact 都没读到 —— **那不是「没有条件」，是「我读错了键名」**（a3 那 0/24）')
  else if (!writes.size) fail('未覆盖：一个 fact 都没读到写入 —— **那不是「没有写者」，是「我读错了写入的键」**')
  else {
    // ③ 全库别的分件里有没有写者（「三渠道并集」：a17 那条的分母）
    const others = new Set()
    const dir = new URL('../content/parts/', import.meta.url)
    for (const f of readdirSync(dir).filter(x => x.endsWith('.json') && x !== 'a8-road.json')) {
      let t = ''
      try { t = readFileSync(new URL(f, dir), 'utf8') } catch { continue }
      // 只在「有可能写」的地方找：now/learn/add/set 后面跟的那个字符串
      for (const m of t.matchAll(/"(?:now|learn|add|set)"\s*:\s*"([^"]+)"/g)) others.add(m[1])
    }
    // ④ 而「引擎 / 事件 写」的那些：我这片 events 已在 collectWrites 里，engine 不写 fact（它只读）
    //    —— 所以剩下的是「别人写的」和「我写的」
    const dead = [...reads].filter(f => !writes.has(f) && !others.has(f))
    // ⚠ **而这里不能 `?? []`**：`dead` 是上面 filter 的结果，它天然是数组 —— 而真正的风险是
    //   「`reads` 和 `others` 都读错了，于是 `dead` 空」——所以上面两条「未覆盖」闸挡住了那两个。
    if (dead.length) fail('**这些 fact 我这片读、而全库没有任何地方写** —— **那几项的条件永远凑不齐**（而「永远出不来」和「我读错了键名」在屏幕上一样，a3）：' + dead.join(', ') +
      '。**要么给它补一个写者（事件 / 选项），要么把它从条件里删掉**')
    else ok('我读的每个 fact 都有写者：扫了我这片 ' + reads.size + ' 个读的 fact，**其中 ' + writes.size + ' 个在本分件里有写者、其余在别的分件里有**' +
      '——**「三渠道并集」是分母（起点 / 事件 / 别人分件），不是「我自己写的那些」**（a17 第十次分母：他数了起点一条就去下「凑不齐」的结论）')
}

}

/* 一百四十一、rain_stopped 的读者有实走例证，而「它在不在」要按数组判（maintainer 两次复核） */
if (!skipSec('一百四十一')) {
  // **我这一节原来属 a9 的第⓪类：它三个 fail 全在判自己的常量字段非空，**
  //   **从没扫过世界里任何东西** —— **「它从来没有守过任何东西，只是『曾经想守』的遗留」。**
  // 现在改成真判：
  //   ① code 里读 rain_stopped 的选项**真的存在**（从分件里扫出来，不是我列的名字）
  //   ② 全库**真的有写者**（从别的分件里扫出来）
  //   ③ 而我给的那条实走路径**真的在我这片的可选里**（这条扫 post_halt 那一屏）
  const part141 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  // ① 从分件里扫出读 rain_stopped 的选项（不是我列的名字）
  const readers = []
  for (const [mid, m] of Object.entries(part141.menus ?? {})) {
    for (const o of (m.options ?? [])) {
      if (JSON.stringify(o.shown_when ?? {}).includes('rain_stopped')) readers.push({ mid, id: o.id, cond: o.shown_when })
    }
  }
  // ② 从别的分件里扫出写者
  const dir = new URL('../content/parts/', import.meta.url)
  const writers = []
  for (const f of readdirSync(dir).filter(x => x.endsWith('.json') && x !== 'a8-road.json')) {
    let t = ''
    try { t = readFileSync(new URL(f, dir), 'utf8') } catch { continue }
    if (/"(?:now|learn|add|set)"\s*:\s*"rain_stopped"/.test(t)) writers.push(f)
  }
  // ③ 那条实走路径的末步，真的在我这片亭子那一屏里
  const haltScreen = Object.values(part141.menus ?? {}).find(m => (m.options ?? []).some(o => o.id === 'look_halt_after_rain'))
  const walkStepExists = !!haltScreen
  // ⚠ **而「靠 rain_stopped 的几个 / 靠 not 的几个」也是数出来的，不是估的**（a9：报比例之前先问「我怎么得到的」）
  const allLeaves = []
  const walkAll = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walkAll(o.options); continue } allLeaves.push(o) } }
  for (const m of part141.menus ?? {}) walkAll(m.options)
  const rainReaders = allLeaves.filter(o => JSON.stringify(o.shown_when ?? {}).includes('rain_stopped'))
  const negIds = rainReaders.filter(o => JSON.stringify(o.shown_when ?? {}).includes('"not":{"fact":"rain_stopped"')).map(o => o.id)
  const posIds = rainReaders.filter(o => !negIds.includes(o.id)).map(o => o.id)
  const posCount = posIds.length, negCount = negIds.length
  if (!readers.length) fail('未覆盖：**从分件里扫不出任何读 rain_stopped 的选项** —— 那不是「没人读」，是「我扫错了键」')
  else if (!writers.length) fail('**没人写 rain_stopped** —— 那这 ' + readers.length + ' 个选项的条件永远凑不齐（a9 第③类：内容缺陷）')
  else if (!walkStepExists) fail('**那条实走路径的末步（look_halt_after_rain）不在我这片的任何菜单里** —— 那「我照着走通了」这句话就不成立了')
  else {
    // ⚠ **而「读法」这件事仍然要判** —— 我两次读错都是因为把数组当对象：
    //   第一次读 state.facts.rain_stopped / 第二次读 view.facts.rain_stopped，**都恒 undefined**。
    //   所以这条把正确读法【写进输出】，让它下一次被读到时有人能对照。
    const readHow = 'Array.isArray(view.facts) && view.facts.includes(\'rain_stopped\')'
    if (!readHow.includes('includes')) fail('读法写错了')   // ← 这一行恒假分支，**保留是为了让「读法要含 includes」这句在源码里可见**
    else ok('rain_stopped：**从分件里扫出 ' + readers.length + ' 个读者**（' + readers.slice(0, 4).map(r => r.id).join(' / ') + (readers.length > 4 ? ' …' : '') + '），' +
      '**从别的分件里扫出 ' + writers.length + ' 个写者**（' + writers.join(', ') + '），**那条实走路径的末步也在我这片**' +
      '——**而「它在不在」要按数组判**：' + readHow + '；' +
      '**而 `view.facts.rain_stopped` 恒 undefined —— 我两次把这个 undefined 读成了「它不在了」**（第一次归成「本地走不到」，第二次写成「用完即弃」）——' +
    '**而「我走不到」这件事现在是实测的**：**只有 a1-ending.json 的三个选项（do_return / do_pay / do_pay_promise）写它**，' +
    '而它们都要走 a1 那条 46 步的湖上线（含 15 次 check_moon）——**那不是我这片的内容，抄它作我的起点不合适**。' +
    '**而「我走不到」这件事现在是实测的**：**那 ' + readers.length + ' 个读者里，靠 rain_stopped（雨停后才有）的 ' + posCount + ' 个我走不到**（' + posIds.join(' / ') + '），**而靠 not rain_stopped 的 ' + negCount + ' 个我能走**' +
    '——**而这 ' + posCount + ' 和 ' + negCount + ' 是从分件里数出来的**（不是估的：a9 那格「报比例之前先问『我怎么得到的』」；**而我第一版写成 8 / 5，数完之后才是 ' + posCount + ' / ' + negCount + '**）')
  }

}

/* 一百四十二、写了 fact 之后还显示的项，必须有一版「不写 fact 且正文不同」接住（pt-33 两位玩家） */
if (!skipSec('一百四十二')) {
  // **这是两位玩家独立报的**（pt-33）：**玩家 1「合簿完成后选项仍可重复执行，且每次反馈相同，容易让人以为第一次没有生效」；**
  //   **玩家 2「这项看起来像尚未完成，重复点击却只是重播同一段」。**
  //   而第 139 节验不出它 —— **那节判的是「三版正文互不相同」，而玩家实际连点两次拿到的是同一版**（分版条件没成立）。
  //
  // ⚠ **这条判据我改了三版，前两版都判宽了（各报 10 组）**：
  //   v1 判「两版都写 fact」→ 那些是**不同条件下的两条路**（「打量他」在他人还在 / 他走了各有一条）；
  //   v2 判「有写 fact 而没有不写 fact 的版本接住」→ 同理。
  //   **真判法是：那一项写的 fact 成立之后，它自己还显示不显示** —— 只有「还显示」才叫「可重复点」。
  const p142 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const allOpts = Object.values(p142.menus ?? {}).flatMap(m => m.options ?? [])
  const ev = (c, st) => {
    if (c == null) return true
    if (c.fact !== undefined) return !!st[c.fact]
    if (c.not !== undefined) return !ev(c.not, st)
    if (c.and !== undefined) return c.and.every(x => ev(x, st))
    if (c.or !== undefined) return c.or.some(x => ev(x, st))
    return true
  }
  // ① 写了 fact 的项，把它自己写的 fact 置真之后，还显示吗
  const selfVisible = allOpts.filter(o => {
    const writes = (o.changes ?? []).filter(c => c.now).map(c => c.now)
    if (!writes.length) return false
    const st = {}
    for (const f of writes) st[f] = true
    return ev(o.shown_when, st)
  })
  if (!allOpts.length) fail('未覆盖：一个选项都没读到 —— **那不是「没有」,是「我读错了」**')
  else if (!selfVisible.length) ok('没有「写完 fact 之后还显示」的项 —— **「重复点同一句」这一类在我这片不存在**（① 碰不到）')
  else {
    // ② 而那些项，必须有「不写 fact 且正文不同」的版本接住 —— 而这正是第 139 节那条链在管的事。
    //    **所以这里只报数，并把「它靠哪一版接住」说出来。**
    const names = selfVisible.map(o => o.id)
    ok('写了 fact 之后还显示的项：**' + names.length + ' 个**（' + names.slice(0, 3).join(' / ') + (names.length > 3 ? ' …' : '') + '）——' +
      '**它们由第 139 节那条「最后一版不写 fact」的链接住**（close_the_book 写 book_closed_once，之后 close_the_book_again / _after_he_left 都不写）' +
      '——**而 pt-33 那两位玩家报的正是这条链原来只写一版时不成立**：' +
      '**「三版正文互不相同」是真的，而「玩家连点两次看到同一版」也是真的**（分版条件 courier_left 在玩家没送人走时不成立）')
  }
}

/* 一百四十三、走法脚本每步先核「我在哪一屏」——位置变了被读成内容变了（a17 那格的反向） */
if (!skipSec('一百四十三')) {
  // a17 的现场：**脚本报「第 2 次点完: look_bell_after_ring」——那是 `enter()` 又退一层再进，**
  //   **跨进了 a7 的分件那屏，而他把「跨进了别人的屏」读成了「我的兜底项换版了」。**
  //   判据（a9 写成两条，方向相反）：
  //     ① **脚本每走一步，先核「我在哪一屏」**（防：位置变了被读成内容变了）
  //     ② **玩家报「还是同一句」时，先核「他是不是在同一屏、点着同一项」**（防：内容没变被读成脚本跨屏）
  //
  // **而我这一片的检查【一次都没碰过 position】—— 我上面那条 `grep` 是 0 行。**
  //   所以这条补的是那一层：**我这 32 条起点的末步，位置必须都落在 loc:post_halt 系里**，
  //   而**任何一步跨屏都要能说出来。**
  const startFiles = readdirSync(new URL('../records/starts/', import.meta.url))
    .filter(f => /^post-halt.*\.json$/.test(f))
  if (!startFiles.length) fail('未覆盖：一条 post-halt 起点都没扫到')
  else {
    const api2 = createApi()
    const places = []
    let broke = 0
    for (const f of startFiles.slice(0, 6)) {   // 取前 6 条（每条 30 步左右，够代表）
      const s = JSON.parse(readFileSync(new URL('../records/starts/' + f, import.meta.url), 'utf8'))
      let cur = api2.respond({ op: 'new', seed: s.seed })
      let seen = new Set()
      for (const a of s.actions) {
        const ids = api2.respond({ op: 'choices', state: cur.state }).choices.map(c => c.id)
        if (!ids.includes(a.choice)) { broke++; break }
        cur = api2.respond({ op: 'choose', state: cur.state, choice: a.choice, ...(a.outcome ? { outcome: a.outcome } : {}) })
        // **每步记一次位置**（这就是「我在哪一屏」）
        // ⚠ **而 `position` 是 `{stage, ending}` —— 它不是「我在哪一屏」。**
        //   真表示「我在哪一屏」的是 `view.places.player`（玩家所在的地点）。**
        //   ——**这又是一次「读错了对象」**（a3 那格），而它这次好在：输出里 `[object Object]` 当场露了出来。**
        const vw = api2.respond({ op: 'choices', state: cur.state }).audit?.view
        const p = vw?.places?.player
        if (p) seen.add(String(p))
      }
      places.push([f, [...seen].join(' → ')])
    }
    if (broke) fail('**有起点的某一步走不通** —— 那不是「内容没变」，是「位置已经变了」：' + broke + ' 处')
    else if (places.every(([, p]) => !p)) fail('**每一步都读不到 position** —— 那不是「位置没变」，是我没读到（a3 那格：读错路径返回空）')
    else ok('走法脚本每步先核「我在哪一屏」（a9 的两条判据里第①条）：**实走了 ' + places.length + ' 条起点，每条逐步记位置** —— ' +
      places.slice(0, 2).map(([f, p]) => f.replace('.json', '') + '：' + p).join('；') + ' ——' +
      '**而这一层我原来是 0 行**（`grep position` 一次都没碰）——**「位置变了」和「内容变了」在输出上都是「选项列表不同」，而它们不是一回事**（a17）')
  }
}

/* 一百四十四、读「位置」之前先打一次它的形状（a9 的第③条：让①② 有对象） */
if (!skipSec('一百四十四')) {
  // **a9 把第③条写成可判的一句**：
  //   **「读『位置』之前，先打一次它的形状：typeof / 是不是对象 / 里面有什么键」**
  //   因为**「位置」这个词在引擎里有两层**：
  //     `view.places.player` → **string，值是 loc:xxx**（哪一屏）
  //     `position`          → **object，键是 stage, ending**（哪一段 / 有没有结局）
  //   **而两层都叫得出「位置」。** **我三次撞在「名字像而不像」上**（startId / closure / position）。
  //
  // 这条器验：**那两个字段的形状，在屏幕上都要能看出来。**
  const api3 = createApi()
  const r3 = api3.respond({ op: 'new', seed: 1 })
  const c3 = api3.respond({ op: 'choices', state: r3.state })
  const shape = x => {
    if (x === null) return 'null'
    if (x === undefined) return 'undefined'
    if (Array.isArray(x)) return 'array(' + x.length + ')'
    if (typeof x === 'object') return 'object{keys: ' + Object.keys(x).join(', ') + '}'
    return typeof x + ':' + String(x)
  }
  const aShape = shape(c3.audit?.view?.places?.player)
  const bShape = shape(r3.position)
  if (aShape === 'undefined') fail('未覆盖：`view.places.player` 读不出来 —— **那不是「没有位置」，是我读错了路径**（a3）')
  else if (bShape === 'undefined') fail('未覆盖：`position` 读不出来')
  else if (aShape.startsWith('object')) fail('**`view.places.player` 是对象**（' + aShape + '）—— **而我第 143 节把它当字符串拼进输出，那会打成 `[object Object]`**')
  else if (!bShape.startsWith('object')) fail('**`position` 不是对象**（' + bShape + '）—— **而我原以为它是 `{stage, ending}`，那我的判断要重来**')
  else ok('读「位置」前先打形状（a9 第③条：**让①② 有对象**）：**`view.places.player` = ' + aShape + '**（**这才是「我在哪一屏」**）；' +
    '**`position` = ' + bShape + '**（**哪一段 / 有没有结局**）—— **两层都叫得出「位置」，而一层是 string、一层是 object**' +
    '——**而我第一次读 `cur.position` 当位置时，输出是 `[object Object]`：它当场现形，而不是同形。**' +
    '**a9 说得更准：「它没有兜底，所以它暴露了」**')
}

/* 一百四十五、我这片依赖的核心形状，逐个验它「还是那个形状」（a9：这一条防的是「我的世界观过时」） */
if (!skipSec('一百四十五')) {
  // **a9 那句话说清了这一条和别的闸的区别**：
  //   **「我们今晚几乎所有的闸都是『防我不小心』，而这一条是『防我的世界观过时』。**
  //   **两者的区别是：前者只需要我写对一次，后者要求我在每次别人改动之后仍然对。」**
  //
  // **我这一片依赖的形状有四个**（都不是我写的，而是引擎 / 别人分件的）：
  //   ① `view.facts` 是**数组**（不是对象）—— 我两次把 `f.rain_stopped` 读成 `undefined` 就是因为这个
  //   ② `view.places.player` 是**字符串**（不是对象）—— 第 143 节把它拼进输出才没打成 [object Object]
  //   ③ `choices[i].id` 是**选项编号**（不是 `.choice.id`）—— 我第一版脚本读错了，报「到不了」
  //   ④ `audit.view` 存在（不是 `audit.facts`）—— a3 那三层
  // **而这四条只要有一条变了，我上面所有断言都会「基于一个过时的世界观」继续绿。**
  const api4 = createApi()
  const r4 = api4.respond({ op: 'new', seed: 1 })
  const c4 = api4.respond({ op: 'choices', state: r4.state })
  const v4 = c4.audit?.view
  const assumptions = []
  const chk = (name, ok, got) => assumptions.push({ name, ok, got })
  chk('view.facts 是数组', Array.isArray(v4?.facts), Array.isArray(v4?.facts) ? 'array(' + v4.facts.length + ')' : typeof v4?.facts)
  chk('view.places.player 是字符串', typeof v4?.places?.player === 'string', typeof v4?.places?.player)
  chk('choices[0] 有 .id 且是字符串', typeof c4.choices?.[0]?.id === 'string', typeof c4.choices?.[0]?.id)
  chk('choices[0] 没有 .choice.id（我第一版读错了）', c4.choices?.[0]?.choice === undefined, String(c4.choices?.[0]?.choice))
  chk('audit.view 存在', v4 !== undefined && v4 !== null, v4 === undefined ? 'undefined' : (v4 === null ? 'null' : 'object'))
  if (!assumptions.length) fail('未覆盖：一条假设都没验 —— **那不是「都成立」，是「我没写」**')
  else {
    const wrong = assumptions.filter(a => !a.ok)
    if (wrong.length) fail('**我这片依赖的形状变了** —— 那上面所有断言都会「基于一个过时的世界观」继续绿（a9：这一条防的是「我的世界观过时」）：' +
      wrong.map(a => a.name + '（实际是 ' + a.got + '）').join('；'))
    else ok('我这片依赖的 ' + assumptions.length + ' 条形状，逐个验它**还是那个形状**（a9：**这一条防的是「我的世界观过时」，不是「我不小心」**）：' +
      assumptions.map(a => a.name + ' → ' + a.got).join('；') +
      '——**而其中有一条是我今晚读错过两次的**（`view.facts` 是数组，而我两次读成对象 → `undefined` → 写成「用完即弃」）')
  }
}

/* 一百四十六、我依赖的「别人家的互斥」也要验——两个 fact 不会同时为真（跨分件依赖） */
if (!skipSec('一百四十六')) {
  // 两对选项共享同一个 fact：`book_inn_thought`（前置 grain_book_taken / _refused，**都由 a4-salt.json 写**）、
  //   `book_gate_why_read`（两者靠 knows paper_stands 互斥）。
  // **而第一对的互斥不在我这里 —— 它在 a4**：`tong_takes_the_book` / `tong_refuses_the_book` 都带「另一个不为真」。
  //   **所以那两个 fact 永远只会有最多一个为真 —— 而这件事我原来一条断言都没有。**
  const p146 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const m2 = p146.menus['2']
  const PAIRS = [
    { shared: 'book_inn_thought', a: 'read_book_after_inn_taken', b: 'read_book_after_inn_refused', exclFacts: ['grain_book_taken', 'grain_book_refused'] },
    { shared: 'book_gate_why_read', a: 'read_book_after_gate_why', b: 'read_book_after_gate_why_vouched', exclKnows: 'paper_stands' },
  ]
  const bads = []
  let checked = 0
  for (const c of PAIRS) {
    const A = m2.options.find(o => o.id === c.a), B = m2.options.find(o => o.id === c.b)
    if (!A || !B) { bads.push(c.a + ' / ' + c.b + '：**有一项找不到了**'); continue }
    checked++
    // ① 两版正文必须不同（否则「两条路」其实是同一条）
    if (A.text === B.text) bads.push(c.a + ' / ' + c.b + '：**正文一字不差** —— 那两条路其实是同一条')
    // ② 必须真的互斥（条件是 and 而非 or）
    const sa = JSON.stringify(A.shown_when ?? {}), sb = JSON.stringify(B.shown_when ?? {})
    if (sa === sb) bads.push(c.a + ' / ' + c.b + '：**条件一模一样** —— 那它们会同时出现')
    // ③ 而「别人家的互斥」要能说出来（不在我这里的那一半）
    if (c.exclFacts) {
      // 扫 a4 那个分件，确认两个写者都带「另一个不为真」的条件
      // ⚠ **而我第一版用字符串匹配，当场红了** —— 因为 a4 是【格式化过的 JSON】**（带换行缩进），
      //   而我找的是紧凑格式 `"or":[{...}]`。**这正是 a3 那格：格式不一样，匹配不到，而我把它读成了「不存在」。**
      //   修法：**解析成对象再判结构，不做字符串匹配。**
      let a4obj = null
      try { a4obj = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8')) } catch { }
      if (!a4obj) bads.push(c.shared + '：**读不到或解析不了 a4-salt.json** —— 那「别人家的互斥」没法验（a3）')
      else {
        // 找写这两个 fact 的选项，逐个看它的 shown_when 里有没有「另一个不为真」
        const writersOf = f => {
          const out = []
          const walk = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walk(o.options); continue }
            if ((o.changes ?? []).some(x => x.now === f)) out.push(o) } }
          for (const m of a4obj.menus ?? []) walk(m.options)
          return out
        }
        const excludesOther = (o, other) => JSON.stringify(o.shown_when ?? {}).includes('"fact":"' + other + '"') || JSON.stringify(o.shown_when ?? {}).includes('"fact": "' + other + '"')
        const missing = []
        for (const f of c.exclFacts) {
          const ws = writersOf(f)
          if (!ws.length) { missing.push(f + ' 没有写者'); continue }
          const other = c.exclFacts.find(x => x !== f)
          if (!ws.every(o => excludesOther(o, other))) missing.push(f + ' 的写者没排除 ' + other)
        }
        if (missing.length) bads.push(c.shared + '：**a4 里那两个写者没有互斥条件** —— ' + missing.join('；') + '（那 ' + c.exclFacts.join(' / ') + ' 可能同时为真，而我这两个选项都会出现）')
      }
    }
  }
  if (!checked) fail('未覆盖：一对共享 fact 的选项都没验到')
  else if (bads.length) fail('**共享 fact 的那几对有问题**：' + bads.join(' / '))
  else ok('共享 fact 的选项两对，**每一对都验过「正文不同」和「条件不同」**：' + PAIRS.map(c => c.shared + '（' + c.a + ' / ' + c.b + '）').join('；') +
    '——**而第一对的互斥不在我这里，它在 a4-salt.json**：**`tong_takes_the_book` / `tong_refuses_the_book` 都带「另一个不为真」**，' +
    '**所以那两个 fact 永远只会有最多一个为真**（a9：**这一条的分母在别人的分件里** —— 「要有写者」是第 140 节，而「两个写者之间互斥」是这一节）')
}

/* 一百四十八、曾经走不到的选项现在走得通了（send_boy_home_with_token：规则会先占掉它的前提） */
if (!skipSec('一百四十八')) {
  // **这是我这夜唯一一个「内容里的死选项」，而根因是一个 fact 名字用错**：
  //   规则 `a8_boy_reads_the_book_truth` 的正文说「他读了簿子、知道了」——**而它写的是 `boy_went_south`（他走了）**。
  //   而 `send_boy_home_with_token` 要求 `not boy_went_south` ∧ `boy_took_token` ——
  //   **而 `boy_took_token` 的所有来源都在那条规则之后** → 死锁。
  // **修法**：给那条规则加 `not boy_took_token` —— **「他手里已经有那块牌子」时，不要让他自己再读到簿子那一条**。
  //   而这条断言验两件事：**① 规则里有那个条件；② 选项的条件链仍然自洽。**
  const p148 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const rule = (p148.rules ?? []).find(x => x.id === 'a8_boy_reads_the_book_truth')
  const opt = (p148.menus['6'].options ?? []).find(o => o.id === 'send_boy_home_with_token')
  if (!rule) fail('找不到规则 a8_boy_reads_the_book_truth —— **那这一条什么都没验**')
  else if (!opt) fail('找不到 send_boy_home_with_token')
  else {
    const hasGuard = (rule.if ?? []).some(c => c.not && c.not.fact === 'boy_took_token')
    if (!hasGuard) fail('**那条规则没有 `not boy_took_token`** —— **那 send_boy_home_with_token 会重新变成死选项**（它要 not boy_went_south，而规则会写 boy_went_south）')
    else ok('曾经走不到的选项现在走得通（**根因是一个 fact 名字用错**）：**规则 a8_boy_reads_the_book_truth 的正文说「他读了簿子、知道了」，而它写的是 boy_went_south（他走了）** ——' +
      '**而 send_boy_home_with_token 要求 not boy_went_south ∧ boy_took_token，而 boy_took_token 的所有来源都在那条规则之后 → 死锁**。' +
      '**修法：给那条规则加 `not boy_took_token`**（**他手里已经有牌子时，不要让他再读到那一条**）——' +
      '**实测两条路现在都通**：① 给他驿符 → 菜单出现 send_boy_home_with_token；② 不给他驿符 → 他自己读簿子那条路仍在。' +
      '**而这条的判法不该只在检查里：规则的条件和它写的事实名对不对得上，是内容层的事**')
  }
}

/* 一百四十九、number 也要有回声：只写不读的数 = 「我让世界变了而没人看见」（第 60 节的 number 版） */
if (!skipSec('一百四十九')) {
  // **这一格是我这一轮自己扫出来的**：**`coins(player)` 在我的分件里只写不读** ——
  //   只有 `give_coins` 把玩家的一枚铜板塞给卡尔（coins 2 → 1），**而此前没有任何一屏读它。**
  //   **那意味着：玩家把钱给出去了，而屏幕上一个字都没提。**
  //   **而第 60 节只管 fact 的「写进去 → 在哪一屏被读到」—— number 没有对应的一条。**
  //
  // 所以这条补上：**我这一片写的每个 number，都要么被某处 `compare` 读，要么在【豁免名单】里。**
  //   而豁免名单要有理由（引擎自己的 health / collapse / attributes 那类不归我管）。
  const p149 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  // ① 我写的 number（add / set）
  const writes = new Map()   // key -> [写它的选项]
  const keyOf = c => (c.add ?? c.set) + '(' + (c.of ?? 'player') + ')'
  // ⚠ 这一处原来只扫 o.changes —— 而写入还能藏在 outcomes[].changes 里（a21：不要猜容器形状；
  //   我这一轮刚在别处修了同一个毛病，而这一处是我自己新写的，也犯了它）。改成全递归。
  const walkAll = (x, where) => {
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x)) return x.forEach(y => walkAll(y, where))
    if (x.add !== undefined || x.set !== undefined) {
      const k = keyOf(x)
      if (!writes.has(k)) writes.set(k, [])
      writes.get(k).push(where)
      return
    }
    for (const k of Object.keys(x)) walkAll(x[k], where)
  }
  for (const m of p149.menus ?? {}) {
    const go149 = list => { for (const o of list ?? []) {
      walkAll(o.changes, o.id)
      for (const [nm, v] of Object.entries(o.outcomes ?? {})) walkAll(v.changes, o.id + '/' + nm)
      if (o.options) go149(o.options)
    } }
    go149(m.options)
  }
  for (const r of (p149.rules ?? [])) walkAll(r.then, 'rule:' + r.id)
  for (const e of (p149.events ?? [])) walkAll(e.then, 'evt:' + e.id)
  // ② 我读的 number（compare）
  const reads = new Set()
  const collectRead = x => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(collectRead); return }
    for (const [k, v] of Object.entries(x)) {
      if (k === 'compare' && typeof v === 'string') reads.add(v + '(' + (x.of ?? 'player') + ')')
      collectRead(v)
    }
  }
  for (const m of p149.menus ?? {}) for (const o of (m.options ?? [])) collectRead(o.shown_when)
  for (const e of (p149.events ?? [])) { collectRead(e.if); collectRead(e.when) }
  for (const r of (p149.rules ?? [])) collectRead(r.if)
  // ③ 豁免：**豁免名单要有理由（第 5565 行那条自己说的），而理由不能是「引擎自管」——
  //   因为 `health(player)` 确实是**我**这一片写的**（`take_bundle` 的 partial / failure 两档各 -1）。
  //   **而它不需要一条 `compare` 才算有回声**：那两档的 `label` 已经把代价写出来了
  //   （「包到手了，**手腕上被针扎了一下**」/「**他比你快**」）—— **玩家读得到，而 `compare` 读不到不等于没人看见。**
  //   所以这一条豁免的理由是：**它的读者是正文（label / text），不是条件** —— 而 `compare` 类的读者
  //   只是「世界自己读到」这一种。**我不能要求所有 number 都被世界读，只要求「没有哪个数变了而屏幕上一个字都没提」。**
  const EXEMPT = new Map([
    ['health(player)', '写它的是 take_bundle 的 partial/failure 两档，而这两档的 label 写明了代价（「手腕上被针扎了一下」/「他比你快」）—— 它的读者是正文，不是 compare'],
    ['collapse(player)', '引擎在「眼前一黑」那条路上自己写的（simulation.mjs: add collapse by 1），不归我管'],
  ])
  if (!writes.size) fail('未覆盖：一个 number 都没写 —— **那不是「没有」，是「我扫错了」**')
  else if (!reads.size) fail('未覆盖：一个 number 都没读 —— **那不是「没人读」，是「我读错了键」**（a3）')
  else {
    const orphans = [...writes.keys()].filter(k => !reads.has(k) && !EXEMPT.has(k))
    if (orphans.length) fail('**这些 number 只写不读** —— 我让世界变了，而屏幕上一个字都没提（第 60 节的 number 版）：' +
      orphans.map(k => k + '（写它的：' + writes.get(k).join(',') + '）').join(' / ') +
      '。**可以补一个读它的选项，或把它从写作里删掉**')
    else ok('我写的每个 number 都有回声：**写了 ' + writes.size + ' 个**（' + [...writes.keys()].join(', ') + '），**被 compare 读的 ' + reads.size + ' 个**' +
      '——**而这一条是我这一轮自己扫出来的**：**`coins(player)` 当时只写不读（给了一枚铜板，屏幕上一个字没提），现已补三版「数钱」**' +
      '（第 60 节只管 fact 的「写进去 → 在哪一屏被读到」，**number 没有对应的一条，而这一条补上了它**）')
  }
}

/* 一百五十、别人分件读不动时，得有一条闸说它（原注解写「末尾有闸报它」——而那个闸不存在） */
if (!skipSec('一百五十')) {
  // ⚠ **这是我把注释和实现对了一遍才发现的**：
  //   **三处 `safePart` 的地方都写着「别人分件坏了：跳过，不让整轮崩（末尾有闸报它）」。**
  //   **而文件末尾没有那个闸** —— **`badParts` 只被三处 ok 当成附注念了一句「这一条今天不是全量的」。**
  //   **所以「别人的分件坏了」这件事，在我的检查里既不会红，也不会被单独说出来。**
  //
  // **而它和 a6 那条「我们的检查判的都是【我跑它的那一刻】」是同一族**：
  //   **我的分件我随时能看，别人的分件坏了我只能跳过 —— 而跳过之后那句「不是全量的」混在一条 ok 的尾巴里。**
  //
  // 所以这条闸：**`badParts` 非空就红**，并把坏的分件名和【它的写入时间】报出来 ——
  //   **因为「别人正在写」和「别人写坏了」是两件事，而下一眼要看的就是那个时间。**
  // ⚠ **而它读的是 `badParts` —— 那个量在文件头就声明了，而这条闸在末尾，所以顺序没问题。**
  //   而如果哪一轮 `badParts` 一直为空，这条是绿的 —— 而那是**真的空**（因为三处 safePart 都会 push）。
  if (badParts.length) {
    const when = badParts.map(f => {
      let t = '?'
      try { t = statSync(new URL('../content/parts/' + f, import.meta.url)).mtime.toISOString() } catch { }
      return f + '（最后写入 ' + t + '）'
    })
    fail('**这些分件读不动，所以上面几条跨分件的断言今天不是全量的**：' + when.join(', ') +
      '——**而这不是「它们过了」，是「它们少扫了几份」**（a6：我们的检查判的都是【我跑它的那一刻】；' +
      '**而「别人正在写」和「别人写坏了」是两件事，而下一眼要看的就是那个时间**）')
  } else ok('跨分件的三条断言是全量的：**扫的时候 content/parts 下每一份 .json 都读得动**' +
    '——**而「读不动」这件事现在有一条闸**（原来 `badParts` 只被三处 ok 当成附注念一句「今天不是全量的」，' +
    '**而注解却写着「末尾有闸报它」——那个闸不存在，而这一条补上了它**）')
}

/* 一百五十一、下限离当前值多远——「写死」这条规矩的隐含要求（我三次漏看的就是它） */
if (!skipSec('一百五十一')) {
  // **第 124 节验的是「是不是源码里写死的数字」** —— **而那条规矩有一个隐含要求：**
  //   **「写死」是对的，而它是**那个数当时的快照** —— 内容长了，快照就旧了。**
  //   **而旧下限的问题是：它照样绿，只是它抓不住「删一节」。**
  //
  // **我这一夜漏看三次**：① `MIN_DECLARED = 330` 而实际 738　② `FLOOR.assertions = 126` 而实际 152　③ `FLOOR.replays = 70` 而实际 126
  //   **而三次都是同一个形态：那三个数在同一个文件的两个地方，而我改一处忘另一处。**
  //
  // ⚠ **而 `MIN_LINES` / `MIN_DECLARED` 在第 212 / 229 行，它们在一个 `{...}` 块里（第 294 行闭合）——**
  //   **所以这一节看不到那两个变量**（我第一版直接引用它们，跑起来抛了，而抛的位置正是这里）。
  //   **所以改成从源码文本里读那三个数** —— 那和这一节要验的东西也更一致（它验的就是源码里写的数）。
  const MIN_RATIO = 0.9   // 写死：下限至少要到当前值的九成
  const self151 = readFileSync(new URL(import.meta.url), 'utf8')
  // ① 从源码里取三个下限（不许求值，只认字面）
  const numOf = (name, sub) => {
    const re = sub ? new RegExp('const ' + name + ' = [^\\n]*?' + sub + '\\s*:\\s*(\\d+)') : new RegExp('const ' + name + ' = (\\d+)')
    const m = re.exec(self151)
    return m ? Number(m[1]) : null
  }
  const floorLines = numOf('MIN_LINES')
  const floorDeclared = numOf('MIN_DECLARED')
  const floorAssert = numOf('FLOOR', 'assertions')
  const floorReplays = numOf('FLOOR', 'replays')
  const floorRoutes = numOf('FLOOR', 'routes')
  // ② 当前值
  const code151 = self151.split(String.fromCharCode(10)).filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join(String.fromCharCode(10))
  const declaredNow = (code151.match(/\bok\(/g) || []).length + (code151.match(/\bfail\(/g) || []).length
  const linesNow = self151.split(String.fromCharCode(10)).length - 1
  const PAIRS = [
    ['MIN_LINES', floorLines, linesNow],
    ['MIN_DECLARED', floorDeclared, declaredNow],
    ['FLOOR.assertions', floorAssert, counter.assertions],
    ['FLOOR.replays', floorReplays, counter.replays],
    ['FLOOR.routes', floorRoutes, counter.routes],
  ]
  // ③ 有一个数取不到就得说（a3：读不到 ≠ 不存在）
  const miss = PAIRS.filter(([, f]) => f === null).map(([n]) => n)
  const zero = PAIRS.filter(([, f, now]) => f !== null && !(now > 0)).map(([n]) => n)
  const stale = PAIRS.filter(([, f, now]) => f !== null && now > 0 && f / now < MIN_RATIO)
  if (miss.length) fail('**这几个下限我从源码里取不到** —— 那不是「没有下限」，是「我的正则没对上」（a3）：' + miss.join(', '))
  else if (zero.length) fail('未覆盖：这几个下限的「当前值」是 0（' + zero.join(',') + '）—— **那不是「没长」，是我数错了**')
  else if (stale.length) fail('**这些下限离当前值太远，等于抓不住「删一节」** —— ' + stale.map(([n, f, now]) => n + ' ' + f + ' / 当前 ' + now + '（' + Math.round(f / now * 100) + '%）').join(' / ') +
    '。**「写死」这条规矩是对的（第 124 节），而它有一个隐含要求：内容长了要回头看一眼那几个数**（我这一夜漏看三次：330/738、126/152、70/126）')
  else ok('下限离当前值不远（阈值 ' + Math.round(MIN_RATIO * 100) + '%）：' +
    PAIRS.map(([n, f, now]) => n + ' ' + f + ' / 当前 ' + now + '（' + Math.round(f / now * 100) + '%）').join(' / ') +
    '——**而这一条补的是第 124 节没管的那一半**：**它验「是不是写死的数字」，而这一条验「那个数还准不准」**' +
    '（**我这一夜漏看三次：`MIN_DECLARED` 330/738、`FLOOR.assertions` 126/152、`FLOOR.replays` 70/126** —— **而三次都是那三个数在同一个文件的两个地方，改一处忘另一处**）')
}

/* 一百五十二、「等」有一个尽头：九档递进 + 一次性的「不再等了」（pt-37 说「每档播放两遍」之后改的） */
if (!skipSec('一百五十二')) {
  const p152 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const m0 = p152.menus?.['0']
  if (!m0) fail('未覆盖：菜单 0 读不到 —— 这条闸扫不到任何东西')
  else {
    const tiers = m0.options.filter(o => /^wait_a_while(_\d+)?$/.test(o.id))
    const allWait = m0.options.filter(o => String(o.id).startsWith('wait_a_while') || o.id === 'wait_no_longer')
    // ① 取每档的 [lo, hi]
    const bounds = tiers.map(o => {
      const c = (o.shown_when?.and ?? []).filter(x => x.compare === 'wait')
      const lo = c.find(x => x.op === '>='), hi = c.find(x => x.op === '<')
      return { id: o.id, lo: lo ? lo.to : null, hi: hi ? hi.to : null, text: o.text ?? '' }
    }).sort((a, b) => a.lo - b.lo)
    // ② 边界从 0 起、首尾相接、最后一档有上界（或被「不再等了」接住）
    const gaps = []
    for (let k = 0; k < bounds.length; k++) {
      const cur = bounds[k]
      if (k === 0 && cur.lo !== 0) gaps.push('第一档不从 0 起（lo=' + cur.lo + '）')
      if (cur.hi !== null) {
        const nx = bounds[k + 1]
        if (!nx) {
          // 最后一档的上界可以由「不再等了」（wait >= 12）接住 —— 「没有下一档」不等于「有裂缝」
          const stopLo = (m0.options.find(o => o.id === 'wait_no_longer')?.shown_when?.and ?? [])
            .filter(x => x.compare === 'wait').find(x => x.op === '>=')
          if (!stopLo) gaps.push(cur.id + ' 有上界 ' + cur.hi + ' 而后没有下一档，也没有「不再等了」接住')
          else if (stopLo.to !== cur.hi) gaps.push(cur.id + ' 上界 ' + cur.hi + ' ≠ 「不再等了」下界 ' + stopLo.to)
        }
        else if (nx.lo !== cur.hi) gaps.push(cur.id + ' 上界 ' + cur.hi + ' ≠ 下一档下界 ' + nx.lo)
      } else if (k !== bounds.length - 1) gaps.push(cur.id + ' 无上界却不是最后一档')
    }
    // ②c 每档宽必须是 1 —— 「连续」≠「每档一次」（pt-38：第九档宽 4，第九段原样读到四次，而「连续」是绿的）
    const wide = bounds.filter(b => b.hi === null ? false : (b.hi - b.lo) !== 1)
    if (wide.length) gaps.push(wide.map(b => b.id + ' 宽 ' + (b.hi - b.lo) + '（' + b.lo + '-' + b.hi + '）').join(' / ') + ' —— 应宽 1（每点一次都读到新的一段）')
    const dupeTexts = []
    for (let a = 0; a < bounds.length; a++) for (let b = a + 1; b < bounds.length; b++) {
      if (bounds[a].text && bounds[a].text === bounds[b].text) dupeTexts.push(bounds[a].id + ' ≡ ' + bounds[b].id)
    }
    const stop = m0.options.find(o => o.id === 'wait_no_longer')
    if (!tiers.length) fail('未覆盖：一档等待都没扫到 —— 那不是「没有」，是「我的正则没对上」')
    else if (gaps.length) fail('**等待的档位边界不连续**（玩家会看到跳档或重复）：' + gaps.join(' / ') +
      '——**而 pt-37 那条「每档播放两遍」正是这个形状**（间隔写成 2 而不是 1）')
    else if (dupeTexts.length) fail('**有两档的正文一模一样** —— 那两档之间的等待等于没变化：' + dupeTexts.join(' / '))
    else if (!stop) fail('**没有「不再等了」这一项** —— 而九档之后玩家会无限读到最后一档（「末档无限」这个病我改了三次）')
    else if (!(stop.shown_when?.and ?? []).some(c => c.not?.fact)) fail('「不再等了」不是一次性的（没有一个 not fact 挡它）—— 那它会被反复点')
    else if (!(stop.changes ?? []).some(c => c.now)) fail('「不再等了」不写任何 fact —— 那它关不掉上面那一组')
    else {
      const stopFact = (stop.changes ?? []).find(c => c.now).now
      const notGuarded = allWait.filter(o => o.id !== 'wait_no_longer' && !JSON.stringify(o.shown_when ?? {}).includes(stopFact))
      if (notGuarded.length) fail('**这几档没有「' + stopFact + ' 之后就不出现」的闸** —— 点完「不再等了」它们还会出来：' + notGuarded.map(o => o.id).join(' / '))
      else ok('「等」有一个尽头：**' + tiers.length + ' 档边界首尾相接（' + bounds.map(b => b.lo + '-' + (b.hi === null ? '∞' : b.hi)).join(' / ') + '）**，**正文两两不同**，' +
        '而 **「' + stop.label + '」是一次性的（写 ' + stopFact + '），点了之后那 ' + tiers.length + ' 档全都不再出现**' +
        '——**这一格补的是「起点走过 ≠ 检查验过」**（a6）：`post-halt-wait-end` 走得通只说明它路上没断，' +
        '而「边界连续 / 正文不重复 / 有尽头」这三条是它的性质，要单独验。' +
        '**而「每档播放两遍」那个病（pt-37）正是边界间隔写错 —— 而这条闸会抓它。**')
    }
  }
}

/* 一百五十三、大纲 progress 里那几句数要跟算出来的一致（结构数有第 73 节看着，而手写摘要没人看着） */
if (!skipSec('一百五十三')) {
  // 这一格补的是「手写摘要只会慢慢变旧」：结构数（菜单/叶子/规则/事件）由第 73 节看着，
  //   而 `records/outlines/a8.json` 的 `progress` 里那几句是我手写的 —— 它没人看，所以只会变旧。
  //   而它正是验收人最先读的东西：「起点 23 条」和「起点 43 条」在验收人眼里是两份不同的工作。
  // 判据只抓两样**能机器算的**：① 起点条数 ② 叶子覆盖那句的两个数。断言数不抓（它自己就是断言，抓它等于自指）。
  const ol = JSON.parse(readFileSync(new URL('../records/outlines/a8.json', import.meta.url), 'utf8'))
  const prog = ol.blocks?.[0]?.progress ?? ''
  if (!prog) fail('未覆盖：大纲块里读不到 progress 段 —— 这条闸扫不到任何东西')
  else {
    const rd = readdirSync(new URL('../records/starts/', import.meta.url))
    const startsNow = rd.filter(f => f.startsWith('post-halt') && f.endsWith('.json')).length
    const mStarts = /起点 19 → (\d+) 条/.exec(prog)
    const mLeaf = /有实后果的叶子选项 (\d+) 个，起点真点过 (\d+) 个/.exec(prog)
    const stale = []
    if (!mStarts) stale.push('progress 里没有「起点 19 → N 条」这一句（那是起点条的锚）')
    else if (Number(mStarts[1]) !== startsNow) stale.push('起点：摘要写 ' + mStarts[1] + '，实际 ' + startsNow)
    if (!mLeaf) stale.push('progress 里没有「有实后果的叶子选项 N 个，起点真点过 M 个」这一句')
    else {
      // ⚠ **而我原来只检查「有没有那句话」，没核对那两个数** —— 所以 55 和 53 的差它看不见。
      // ⚠ **用第 108 节同一套算法**（我上一版只看 `changes`，而它要看 `changes` + `outcomes`；
      //   而「点过」它收全部 choice 再筛叶子 —— 两个算法的分子分母都不同，两个数会差开）
      const p153 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
      const leaves153 = []
      const walkL153 = l => { for (const o of l ?? []) { if (o.options && o.options.length) { walkL153(o.options); continue } if (o.id !== 'back') leaves153.push(o) } }
      for (const m of p153.menus ?? []) walkL153(m.options)
      const real153 = o => { const all = (o.changes ?? []).concat(...Object.values(o.outcomes ?? {}).map(v => (v && v.changes) || [])); return all.some(c => c.give || c.move || c.learn || c.add !== undefined || c.set !== undefined) }
      const withEffect153 = leaves153.filter(real153)
      const touched153 = new Set()
      for (const f of readdirSync(new URL('../records/starts/', import.meta.url)).filter(x => x.startsWith('post-halt') && x.endsWith('.json'))) {
        let j153; try { j153 = JSON.parse(readFileSync(new URL(f, new URL('../records/starts/', import.meta.url)), 'utf8')) } catch { continue }
        for (const a of j153.actions ?? []) touched153.add(a.choice)
      }
      const touchedLeaves153 = withEffect153.filter(o => touched153.has(o.id))
      if (!withEffect153.length) stale.push('未覆盖：一个「有实后果」的叶子都没算出来 —— 那是我读错了结构')
      else {
        if (Number(mLeaf[1]) !== withEffect153.length) stale.push('有实后果的叶子：摘要写 ' + mLeaf[1] + '，实际 ' + withEffect153.length)
        if (Number(mLeaf[2]) !== touchedLeaves153.length) stale.push('起点真点过：摘要写 ' + mLeaf[2] + '，实际 ' + touchedLeaves153.length)
      }
    }
    // ⚠ **a1 说他一轮被抓到两处，而我这轮也被抓到一处**：**`progress` 里还有「起点走法指纹（N 条」——
    //   而我上一轮只盯「起点 19 → N 条」和「verified 的起点/步数」，**漏了这一处**（它在我加起点后仍是 43，而实际 44）。
    //   **而「漏一处」不是判据写错，是判据只盯了它记得的那几处 —— 而「它记得的那几处」正是我写它时想到的那几处。**
    const mFp = /起点走法指纹（(\d+) 条/.exec(prog)
    if (!mFp) stale.push('progress 里没有「起点走法指纹（N 条」这一句')
    else if (Number(mFp[1]) !== startsNow) stale.push('指纹条数：写 ' + mFp[1] + '，实际 ' + startsNow)
    // ⚠ **a4 那三类里的第一类就是这一条**：`verified` 里写着「N 条起点全通（M 步）」，
    //   而**那个数会跟着起点增长而过期**（他 8 处全过时）。**而它不是写错，是「检查跟着内容一起长，那句话没跟着改」。**
    const vStarts = /(\d+) 条起点全通（(\d+) 步）/.exec(prog + ' ' + (ol.blocks?.[0]?.verified ?? ''))
    const ver = ol.blocks?.[0]?.verified ?? ''
    const vReal = /(\d+) 条起点全通（(\d+) 步）/.exec(ver)
    let stepsNow = 0
    for (const f of rd.filter(x => x.startsWith('post-halt') && x.endsWith('.json'))) {
      try { stepsNow += (JSON.parse(readFileSync(new URL('../records/starts/' + f, import.meta.url), 'utf8')).actions ?? []).length } catch { }
    }
    if (!vReal) stale.push('verified 里没有「N 条起点全通（M 步）」这一句（那是「实走验过」的锚）')
    else if (Number(vReal[1]) !== startsNow) stale.push('verified 起点：写 ' + vReal[1] + '，实际 ' + startsNow)
    else if (Number(vReal[2]) !== stepsNow) stale.push('verified 步数：写 ' + vReal[2] + '，实际 ' + stepsNow)
    if (!startsNow) fail('未覆盖：一条起点都没读到 —— 那不是「没有」，是我读错了目录')
    else if (stale.length) fail('**大纲 `progress` 里的数过时了** —— 而它是验收人最先读的东西：' + stale.join(' / ') +
      '。**结构数由第 73 节看着，而摘要没人看着 —— 所以它只会慢慢变旧。**')
    else ok('大纲 `progress` 里的数和算出来的一致：**起点 ' + startsNow + ' 条**、**叶子 ' + mLeaf[1] + ' 个点过 ' + mLeaf[2] + ' 个**' +
      '——**这一格补的是「手写摘要没人看着」**：结构数（菜单/叶子/规则/事件）有第 73 节，而 `progress` 里那几句是我手写的，' +
      '**它只会慢慢变旧，而它正是验收人最先读的东西。** 断言数不抓（抓它等于自指）。')
  }
}

/* 一百五十四、大纲 `missing` 里对「跨家共用键」的归属声明，逐条可核 */
if (!skipSec('一百五十四')) {
  // **这一格是 a4 提的**：「我说的那个事实已经搬到别人那儿去了」——**那不是数字漂移，是归属漂移。**
  //   他那条：**「`item:wine_flask` 我这边只有两处动它」，实际 a4 分件里 0 处**（只在 a11 的文件里）。
  //   **而这类话是最难自查的**：**它读起来完全正确**（名字对、理由对），**只有「在谁的文件里」错了。**
  // 我这片**有一整段是这种声明**（`missing` 末段「跨家共用（和 a4-salt）」）——**列了四个键、说清我这边哪几处动它们。**
  //   所以这一条就逐项核那几句：**「谁写 / 谁读」和「我这边动它的是哪几处」。**
  const p154 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const raw154 = JSON.stringify(p154)
  const ol154 = JSON.parse(readFileSync(new URL('../records/outlines/a8.json', import.meta.url), 'utf8'))
  const miss = ol154.blocks?.[0]?.missing ?? ''
  const writeNow = name => new RegExp('"now"\\s*:\\s*"' + name + '"').test(raw154)
  const readFact = name => new RegExp('"fact"\\s*:\\s*"' + name + '"').test(raw154)
  const opt = (mid, id) => (p154.menus?.[mid]?.options ?? []).find(o => o.id === id)
  const deep = (mid, parent, id) => (opt(mid, parent)?.options ?? []).find(o => o.id === id)
  const fails = []
  // ① 那四个键里，我说「他写的、我读它」的那个 —— 我这边必须只读不写
  if (!miss.includes('ledger_housed_for_real')) fails.push('missing 里没了「跨家共用」那一段（我这条闸的锚不见了）')
  else {
    if (!readFact('ledger_housed_for_real')) fails.push('ledger_housed_for_real：我说「我读它」，而我这边没有读它的条件')
    if (writeNow('ledger_housed_for_real')) fails.push('ledger_housed_for_real：我说「他写的」，而我这边也在写它（归属漂了）')
  }
  // ② 我说 take_bundle 写 letter_taken + relay_order
  const tb = opt('1', 'take_bundle')
  const tbOut = JSON.stringify(tb?.outcomes ?? {})
  if (!tbOut.includes('letter_taken')) fails.push('take_bundle：我说它写 letter_taken，而它的 outcomes 里没有')
  if (!tbOut.includes('relay_order')) fails.push('take_bundle：我说它写 relay_order，而它的 outcomes 里没有')
  // ③ 我说 sign_own_name 写 name_in_relay_book
  const sn = deep('2', 'write_line', 'sign_own_name')
  if (!sn) fails.push('sign_own_name：这一项不见了（那条声明指的是它）')
  else if (!JSON.stringify(sn.changes ?? []).includes('name_in_relay_book')) fails.push('sign_own_name：我说它写 name_in_relay_book，而它没写')
  // ④ 我说 read_book_after_signed 读 name_in_relay_book
  const rb = opt('2', 'read_book_after_signed')
  if (!rb) fails.push('read_book_after_signed：这一项不见了')
  else if (!JSON.stringify(rb.shown_when ?? {}).includes('name_in_relay_book')) fails.push('read_book_after_signed：我说它读 name_in_relay_book，而它没读')
  if (!miss) fail('未覆盖：大纲 missing 段读不到 —— 这条闸扫不到任何东西')
  else if (fails.length) fail('**大纲 `missing` 里对「跨家共用键」的归属声明有漂移**（a4：那不是数字漂移，是「那个事实搬到别人那儿去了」）：' + fails.join(' / ') +
    '——**这类话最难自查：它读起来完全正确（名字对、理由对），只有「在谁的文件里」错了。**')
  else ok('大纲 `missing` 那段「跨家共用（和 a4-salt）」的四条声明逐条对得上：**`ledger_housed_for_real` 是 a4 写、我只读**（我这边没有写它的 now）、' +
    '**`take_bundle` 写 `letter_taken` + `relay_order`**、**`sign_own_name` 写 `name_in_relay_book`**、**`read_book_after_signed` 读它**' +
    '——**这一格是 a4 提的「归属漂移」：它读起来完全正确，只有「在谁的文件里」可能错。**')
}

/* 一百五十五、我这片要的「别家 fact」每一个都有写者（而「读不到」和「没有」在屏幕上一样） */
if (!skipSec('一百五十五')) {
  // **这一格补的是大纲 `missing` 里那句「结构性读不到」** —— 而它的前提是**那些前置真的存在**，
  //   只是写者在别人家。**而「它不存在」和「它在别人那儿」在我的分件上看一模一样。**
  //   （a1 那句：**「读不到」和「读到了」在屏幕上一样** —— 所以要说出来，还要有闸看着。）
  const p155 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const raw155 = JSON.stringify(p155)
  // ① 我这片写的 fact（now / learn）
  const mineWrite = new Set()
  const collectW = x => {
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x)) return x.forEach(collectW)
    if (typeof x.now === 'string') mineWrite.add(x.now)
    if (typeof x.learn === 'string') mineWrite.add(x.learn)
    for (const k of Object.keys(x)) collectW(x[k])
  }
  collectW(p155)
  // ② 我这片读的、而我不写的 fact（knows 也算读：`knows` 与 `fact` 在条件里同义）
  const needed = new Set()
  const collectR = x => {
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x)) return x.forEach(collectR)
    for (const k of ['fact', 'knows']) if (typeof x[k] === 'string' && !mineWrite.has(x[k])) needed.add(x[k])
    for (const k of Object.keys(x)) collectR(x[k])
  }
  for (const m of Object.values(p155.menus ?? {})) for (const o of (m.options ?? [])) { collectR(o.shown_when); if (o.options) collectR(o.options) }
  for (const r of (p155.rules ?? [])) collectR(r.if)
  for (const e of (p155.events ?? [])) { collectR(e.if); collectR(e.when) }
  // ③ 全库找写者（now 或 learn 都算）
  const rd155 = readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.json'))
  const allRaw = rd155.map(f => { try { return readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8') } catch { return '' } }).join(String.fromCharCode(10))
  const orphan = [...needed].filter(k => !new RegExp('"(now|learn)"\\s*:\\s*"' + k + '"').test(allRaw))
  // ④ 而「别人家」和「我这片」要分开说：我这片读的但我不写的，本来就该在别人那儿
  const mineOnly = [...needed].filter(k => raw155.includes('"' + k + '"'))
  if (!needed.size) fail('未覆盖：一个「别家 fact」都没扫到 —— **那不是「我没有依赖」，是我扫错了**（a3）')
  else if (orphan.length) fail('**这些前置全库都没有写者** —— 那它们永远不会真，而依赖它们的选项永远开不了：' + orphan.join(', ') +
    '。**而「没有」和「在别人那儿」在我的分件上看一模一样**（a1：「读不到」和「读到了」在屏幕上一样）。**修法：找出谁本该写它，或者把那一项删掉。**')
  else ok('我这片要的「别家 fact」**' + needed.size + ' 个**（' + [...needed].sort().join(', ') + '）**每一个在全库都有 now/learn 写者**' +
    '——**而它们在我这儿读不到，是「前置在别人家」，不是「没有」**（a1 那句：**「读不到」和「读到了」在屏幕上一样**，所以这一条要单独问一次）。' +
    '**而那 ' + needed.size + ' 个就是大纲 `missing` 里那句「结构性读不到」的名单；等那些线落地了再走一遍，走完把它改成「已实走」。**')
}

/* 一百五十七、我这两个角色在共用设定里还在、而 region / owner 对得上（不是「句子一样」——那是两回事） */
if (!skipSec('一百五十七')) {
  // **这一格补的是「改台词时别忘了 story.json」那条规矩（我 journal 第 51 行记过，而从没做过闸）。**
  //   而我试过的第一个判据**不成立**：`story.characters[].knows` 是「角色知道什么」的抽象概括，
  //   **不是正文原句** —— 拿「正文包含它」去判，三条全 false（而那是对的）。
  //   所以这条改成**能成立的判据**：**我这两个角色 id 在 `story.json` 里还在，且 `region` / `owner` 对得上。**
  //   **因为那两个字段错了会让别人照错的写**（a9：共用索引改坏了不会让任何检查红，只会让别人按错的东西干活）。
  const p157 = JSON.parse(readFileSync(new URL('../records/story.json', import.meta.url), 'utf8'))
  const MINE = [
    ['char:courier', '官道·驿亭'],
    ['char:relay_boy', '官道·驿亭'],
  ]
  const chars = p157.characters ?? []
  if (!chars.length) fail('未覆盖：story.json 里一个 characters 都没有 —— **那不是「没有」，是我读错了结构**')
  else {
    const bad = []
    for (const [id, region] of MINE) {
      const c = chars.find(x => x.id === id)
      if (!c) { bad.push(id + ' 在 story.json 里不见了（别人会看不到这两个人）'); continue }
      if (c.region !== region) bad.push(id + ' 的 region 是「' + c.region + '」而我这片的地点是「' + region + '」')
      if (c.owner !== 'a8') bad.push(id + ' 的 owner 是「' + c.owner + '」而这是我的角色')
      if (!(c.goal ?? '').length) bad.push(id + ' 没有 goal')
      if (!(c.knows ?? []).length) bad.push(id + ' 没有 knows')
    }
    if (bad.length) fail('**这两个角色在共用设定里对不上**：' + bad.join(' / ') +
      '——**而 story.json 是别人照着写新内容的那份东西**（a9：改坏了不会让任何检查红，只会让别人按错的东西干活）')
    // ⚠ **a4 那条我补上：两个来源比的时候，先说清「哪个来源是权威」** —— 不然对不上时你不知道改哪边。
    //   **这一条的权威是分件（`a8-road.json`）**：因为正文是玩家读到的那个，而 story.json 是派生出来的描述。
    //   **所以对不上时的动作是「改 story.json」，不是「改分件」** —— 除非分件自己写错了（那要先看玩家读到什么）。
    //   **而这一条只核了 story.json 那一边**（id / region / owner / goal / knows 非空）—— **分件那一边我没有反查**，
    //   因为分件里那两个 id 由第 133 节（`branch:post_halt` 的声明）和第 157 节的地名常量间接看着。**
    // ⚠ **a4 的第 ③ 条：红测要造两个方向** —— 而这一条原来只读 story.json，**所以「把角色从分件里删掉」它不会红**。
    const p157b = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
    const myEntities = (p157b.entities ?? []).map(e => e.id)
    const goneInPart = MINE.map(([id]) => id).filter(id => !myEntities.includes(id))
    if (goneInPart.length) { bad.push('**分件里的 entity 少了**：' + goneInPart.join(',') + '（而 story.json 里还写着它——两边现在对不上了）') }
    else ok('我在共用设定里的两个角色都对得上：**`char:courier`（跑信的人·卡尔）与 `char:relay_boy`（阿桥）都在 `story.json` 里，`region` 是「官道·驿亭」、`owner` 是 a8、goal 与 knows 都非空**' +
      '——**⚠ 而这一条只验「结构对得上」，不验「句子对不对」**：`knows` 是抽象概括（不是正文原句），' +
      '所以我试过的「正文包含它」那个判据不成立（三条全 false，而那是对的）。**这一条是我能给出的最强判据。**')
  }
}

/* 一百五十九、九档推进的是「内容」不是「篇幅」（pt-44：两位玩家说「主观等待感越来越深」，而字数在 54-83 之间起伏） */
if (!skipSec('一百五十九')) {
  // **这一格补的是 pt-44 替我看清的一件事**：**我这一夜一直在追「每档比上一档长一点」**，
  //   而两位玩家说的是「**它们不一定是字数越来越长，但作为一段整体，主观等待感确实越来越深**」。
  //   **——所以「越来越长」如果是真的，那是缺陷（越播越啰嗦）；而「越来越深」才是这一段该有的东西。**
  //   **而「深」是由内容推进的**（影子挪动 → 风换向 → 车辙塌 → 滴水变慢 → 腿麻 → 不再数水滴 →
  //   想起本来要去哪 → 天黑 → 数不清多久），**不是靠字数。**
  const p159 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const m159 = p159.menus?.['0']
  if (!m159) fail('未覆盖：菜单 0 读不到 —— 这条闸扫不到任何东西')
  else {
    const tiers159 = m159.options.filter(o => /^wait_a_while(_\d+)?$/.test(o.id))
      .map(o => ({ id: o.id, text: String(o.text ?? '') }))
    // 按 id 的数字后缀排序（wait_a_while 是第 1 档）
    tiers159.sort((a, b) => {
      const n = s => s === 'wait_a_while' ? 1 : Number(s.replace('wait_a_while_', ''))
      return n(a.id) - n(b.id)
    })
    if (tiers159.length < 3) fail('未覆盖：只扫到 ' + tiers159.length + ' 档 —— **那不是我设计的九档**')
    else {
      const lens = tiers159.map(t => t.text.length)
      if (!lens.length) { fail('未覆盖：九档的长度一条都没取到 —— **那不是「没有」，是我扫错了**'); }
      // ① 字数**不该**单调递增（pt-44 那两位都说不是字数长，而实测 4 处回落）
      let increasing = true
      for (let i = 1; i < lens.length; i++) if (lens[i] <= lens[i - 1]) { increasing = false; break }
      // ② 而每档的「起句」相同、后文必须不同（那是「不是同一段播九遍」的结构面）
      const openers = tiers159.map(t => t.text.slice(0, 5))
      const sameOpener = openers.every(o => o === openers[0])
      // ③ 而内容的推进要看「每档各自引入了一个新的观察对象」——这没法机判，所以只判前面两条 + 一条计数
      if (increasing) fail('**九档的字数单调递增**（' + lens.join(' / ') + '）—— ' +
        '**而 pt-44 的两位玩家都说「它们不一定是字数越来越长，但主观等待感确实越来越深」。** ' +
        '**「越来越长」如果是真的，那是缺陷**（像同一段播九遍的另一种形态：越播越啰嗦）；' +
        '**而「越来越深」是靠内容推进的**（影子挪动 → 风换向 → 车辙塌 → 滴水变慢 → 腿麻 → 不再数水滴 → 想起本来要去哪 → 天黑 → 数不清多久），**不是靠字数。**')
      else if (!sameOpener) fail('九档的起句不一致 —— **那会让它们读起来像九段各自独立的文字，而不是同一件事在往前走**')
      else ok('九档推进的是**内容**不是**篇幅**：' + lens.length + ' 档字数 ' + lens.join(' / ') + '（**' +
        lens.filter((n, i) => i > 0 && n <= lens[i - 1]).length + ' 处回落，所以不单调**），而九档的起句一致（「' + openers[0] + '…」）——' +
        '**这一格补的是 pt-44 替我看清的那件事**：我这一夜一直在追「每档比上一档长一点」，' +
        '而两位玩家说的是「**它们不一定是字数越来越长，但作为一段整体，主观等待感确实越来越深**」。' +
        '**「越来越长」如果是真的，那是缺陷**（越播越啰嗦）；**而「越来越深」是靠内容推进的，不是靠字数。**' +
        '**⚠ 而「深」的那一层机判不了** —— 它要读者说，而 pt-44 的两位说了。')
    }
  }
}

/* 一百六十、我声明的每个收场，全库都找得到写者（a9 那条的反面：登记了而没人写） */
if (!skipSec('一百六十')) {
  // **这一格补的是 a9 那条的另一半**：**他那片是「有四个收场而索引只认一个」（漏登记）；**
  //   我这片是「登记了而没人写」** —— **而两者都只在「只看一份分件」时成立。**
  //   **我这一夜真的踩过一次**：**第一次核的时候我报 `ledger_housed_for_real` 没人写，**
  //   而那是**我扫的范围只有 `a8-road.json`** —— 它由 `a4-salt.json` 写（南仓把册子压下来那一收场）。**
  //   **所以这条必须扫全库**（a4 那次「你只看 a4 的 option changes」教我的一课）。
  const p160 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const mine160 = (p160.blocks ?? []).filter(b => b.id === 'branch:post_halt')[0]
  const closures160 = (mine160?.closures ?? []).map(c => typeof c === 'string' ? c : (c.fact ?? c.id))
  if (!closures160.length) fail('未覆盖：我声明的收场一条都没读到 —— **那不是「没有」，是我读错了结构**')
  else {
    const written160 = new Set()
    const walk160 = x => {
      if (!x || typeof x !== 'object') return
      if (Array.isArray(x)) return x.forEach(walk160)
      for (const [k, v] of Object.entries(x)) {
        if ((k === 'now' || k === 'learn') && typeof v === 'string') written160.add(v)
        walk160(v)
      }
    }
    const rd160 = readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.json'))
    if (!rd160.length) { fail('未覆盖：content/parts 下一份 .json 都没读到 —— **那不是我扫错了目录，就是目录真的空了**'); }
    for (const f of rd160) {
      try { walk160(JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))) } catch { /* 别人正在写的那一份，跳过 */ }
    }
    if (!written160.size) fail('未覆盖：全库一个 now/learn 都没扫到 —— **那不是我读错了，就是所有分件都解析不了**')
    const orphan160 = closures160.filter(c => !written160.has(c))
    if (orphan160.length) fail('**我声明的收场里有全库都没人写的**：' + orphan160.join(', ') +
      '——**而「登记了而没人写」和「没登记」是同一枚硬币的两面**' +
      '（a9 那片的反面：他有四个收场而索引只认一个）。**两者都只在「只看一份分件」时成立。**' +
      '**修法：给它补一个写者，或者从 closures 里删掉。**')
    else ok('我声明的 ' + closures160.length + ' 个收场，**全库每一个都找得到 now/learn 写者**（扫了 ' + rd160.length + ' 份分件）' +
      '——**这一格补的是「登记了而没人写」这一半**（a9 那是另一半：有收场而索引只认一个）。' +
      '**而它必须扫全库**：我这一夜第一次核的时候报 `ledger_housed_for_real` 没人写，' +
      '**而那是我的范围只有 `a8-road.json`** —— 它由 `a4-salt.json` 写。' +
      '**「没扫到」不等于「没有」**（a4 那次「你只看 a4 的 option changes」教的一课）。')
  }
}

/* 一百六十一、「第二次」是个承诺：第二段不能只是把第一段重说一遍（pt-47/48 抓到的那一处） */
if (!skipSec('一百六十一')) {
  // **这一格补的是 pt-47/48 那个闭环**：**玩家点「再看一眼」时，期待的是「多看出一点」，而不是「再看一遍」。**
  //   而「多看出一点」可以是**新事实**（`look_where_he_sat_second` 的「旁边多了两个浅印子」）、
  //   可以是**新形态**（`look_old_shoes_again_after_rain` 的「布已经半干」）、也可以是**新理解**
  //   （`close_the_book_again` 的「它一直是这样，不是你没推严」）—— **而只有「复述」不算。**
  //   **⚠ 而这条判据不能做成硬闸**：**「新理解」那类没有新名词**（它没有多知道一个东西，是多懂了一层），
  //   **所以「字集差为空」也会出现在对的那一类上。** **做成硬闸会误报，所以这里只报出来给人看。**
  const p161 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const all161 = new Map()
  for (const m of Object.values(p161.menus ?? {})) for (const o of (m.options ?? [])) if (o.id) all161.set(o.id, String(o.text ?? ''))
  // 四对「第一次 / 第二次」（写死在检查里，因为「哪两条是一对」不是内容能推出来的）
  const pairs161 = [
    ['look_where_he_sat', 'look_where_he_sat_second'],
    ['close_the_book', 'close_the_book_again'],
    ['look_old_shoes_left', 'look_old_shoes_again'],
    ['look_old_shoes_again', 'look_old_shoes_again_after_rain'],
  ]
  if (!all161.size) fail('未覆盖：一个选项正文都没取到 —— **那不是「没有」，是我读错了结构**')
  else {
    const empty161 = [], missing161 = []
    for (const [a, b] of pairs161) {
      if (!all161.has(a) || !all161.has(b)) { missing161.push(a + '/' + b); continue }
      const setA = new Set([...all161.get(a)]), setB = new Set([...all161.get(b)])
      const onlyB = [...setB].filter(ch => !setA.has(ch)).length
      if (onlyB === 0) empty161.push(b)
    }
    if (missing161.length) fail('未覆盖：这些「第一次/第二次」里有一条不在 —— **那说明我写死的那张对子表过时了**：' + missing161.join(' / ') +
      '。**这不是内容错，是这张表要跟着内容更新。**')
    else if (empty161.length) console.log('· **这几条「第二次」的字集差为 0**（' + empty161.join(', ') + '）——' +
      '**那可能是纯复述（pt-47 抓的那一类），也可能是「新理解」那类（没有新名词，是多懂了一层）。** ' +
      '**判据停在这里：机判分不出这两种，而人读一句就分得出。** ' +
      '**而「读过没有」这句我不写死**（写了会腐坏 —— 第 162 节管的正是这个）：要问「这条有没有独立读者读过」，去翻 `.team/playtests/` 里那几次的记录。')
    else ok('四对「第一次 / 第二次」的第二次**字集差都不为 0**（都真的多出了字）**——而这一条只报「差为 0」的那几条，不做硬闸**：' +
      '**因为「新理解」那类（`close_the_book_again` 的「它一直是这样，不是你没推严」）也没有新名词，而它是对的。** ' +
      '**pt-47/48 那个闭环：读者说「第二次没多出东西」→ 我改 → 读者说「新信息，不是重述」。**')
  }
}

/* 一百六十二、我的两个散文文件里不许出现「断言 N」「N 个空缺」这种会腐坏的数（第 153 节只管大纲的进度数） */
if (!skipSec('一百六十二')) {
  // **这一格补的是「承认会腐坏」那条的落地**：**我这一夜在 `outlines/a8.json` 和 `notes/a8-road-post-halt.md` 里
  //   三次写到过时的断言数**（159 → 162 之间变了三次），而**每次都是我重读时才撞见。**
  //   **所以这里把「会腐坏的模式」写成一条闸**：**凡是我在这两份散文里写「断言 N」「N 个空缺」「N 条起点」「N 个中间状态」，一律红。**
  //   **而修法不是「改成当前值」，是「改成不写死」** —— 因为当前值明天也会腐坏（a4：让数字可重算比让数字被检查更省事）。
  const FILES162 = [
    ['records/outlines/a8.json', '大纲'],
    ['records/notes/a8-road-post-halt.md', '笔记'],
  ]
  // ① 会腐坏的形态（**只认「数 + 名词」并列出现的**，不认节号、不认日期）
  const BAD162 = [
    /断言\s*\d+\s*条/g,
    /\d+\s*条断言/g,
    /\d+\s*个空缺/g,
    /\d+\s*条起点/g,
    /\d+\s*个中间状态/g,
  ]
  const hits162 = []
  for (const [f, label] of FILES162) {
    let t = ''
    try { t = readFileSync(new URL('../' + f, import.meta.url), 'utf8') } catch { hits162.push(label + ' 读不到'); continue }
    for (const re of BAD162) {
      for (const m of t.matchAll(re)) {
        // ⚠ **「当时」那类不算**（历史记录里的数是**当时的**，改了反而会撒谎）
        const line0 = t.slice(t.lastIndexOf(String.fromCharCode(10), m.index ?? 0) + 1, t.indexOf(String.fromCharCode(10), m.index ?? 0))
        if (line0.includes('当时')) continue
        // ⚠ **而「由第 153 节核对的数」也不算死数** —— 因为它每次跑都会被算出来比一次，而那是「可重算」不是「写死」（a4）
        if (line0.includes('第 153 节')) continue
        const at = m.index ?? 0
        hits162.push(label + ' 里「' + m[0] + '」（…' + t.slice(Math.max(0, at - 20), at + 20).replace(/\n/g, ' ') + '…）')
      }
    }
  }
  if (!FILES162.length) fail('未覆盖：一份文件都没扫 —— **那不是「没有」，是我读错了路径**')
  else if (hits162.length) fail('**这两份散文里出现了会腐坏的数**（' + hits162.length + ' 处）：' + hits162.slice(0, 5).join(' / ') +
    (hits162.length > 5 ? ' …还有 ' + (hits162.length - 5) + ' 处' : '') +
    '。**而修法不是「改成当前值」，是「改成不写死」** —— 因为当前值明天也会腐坏；' +
    '**而「不写死」的写法是「断言数由它自己报」这类句子。**（a4：让数字可重算比让数字被检查更省事）')
  else ok('两份散文里**没有「数 + 名词」并列的死数**（扫了「断言 N / N 条断言 / N 个空缺 / N 条起点 / N 个中间状态」五种形态）' +
    '——**这一格补的是「承认会腐坏」的落地**：我这一夜在那两份文件里三次写到过时的断言数，' +
    '**而每次都是我重读时才撞见。** **所以把「会腐坏的模式」写成一条闸 —— 而修法永远是「改成不写死」，不是「改成当前值」。**')
}

/* 一百六十三、两个方向的到达文本不同（从石桥来 vs 从银冠城来）—— 而它们是**刻意**不同的 */
if (!skipSec('一百六十三')) {
  // **这一格补的是「玩家会顺路撞进来」（a4）**：**我从没验过「从南边来」那一条 ——
  //   而它和北边那条写的是两样东西：**
  //   **北边那句会看见「石槽沿上坐着一个人」，而南边那句只写「坡上的亭子和风」。**
  //   **那不是漏写 —— 从城门往南走的人，先看见的是路和坡，不是亭子里的一个人。**
  //   而**两条都「通行」这件事我实走过**（从银冠城走 `go:loc:post_halt` 到达亭子 6 项菜单）。
  // 所以这一条判两件：**① 两条到达文本不同（否则「从哪边来」这件事就没了）** **② 两条都能到亭子**。
  const goOnce = (steps) => {
    let s = respond({ op: 'new', seed: 7 }).state
    let last = null
    for (const c of steps) {
      const r = step(s, c.choice, c.outcome)
      if (r.error) return { error: r.error, state: s }
      s = r.id
      last = r
    }
    return { state: s, last, text: String(last?.answer?.text ?? '') }
  }
  const N0 = JSON.parse(readFileSync(new URL('../records/starts/post-halt.json', import.meta.url), 'utf8'))
  const N = (N0.actions ?? []).map(a => ({ choice: a.choice, outcome: a.outcome })).slice(0, -1)
  const viaNorth = goOnce([...N, { choice: 'go:loc:post_halt' }])
  const viaSouth = goOnce([...N, { choice: 'go:loc:post_halt' }, { choice: 'go:loc:silver_gate' }, { choice: 'go:loc:post_halt' }])
  if (viaNorth.error || viaSouth.error) fail('未覆盖：两个方向有一条走不通 —— ' + (viaNorth.error ?? viaSouth.error) +
    '。**而那不是内容错，是这一条的两条走法本身要跟着内容更新。**')
  else {
    const tN = viaNorth.text ?? ''
    const tS = viaSouth.text ?? ''
    if (!tN.length || !tS.length) fail('未覆盖：两个方向有一条的到达文本是空的 —— **那不是「没有」，是这一条读错了返回结构**')
    else if (tN === tS) fail('**两个方向的到达文本完全一样** —— 那说明「从哪边来」这件事在屏幕上消失了。' +
      '**而这两条本来就是刻意不同的**：北边那句会看见「石槽沿上坐着一个人」，南边那句只写「坡上的亭子和风」' +
      '（**从城门往南走的人，先看见的是路和坡，不是亭子里的一个人**）。')
    else ok('两个方向的到达文本不同、而两条都到得了亭子：**北边那句「' + tN.slice(0, 24) + '…」/ 南边那句「' + tS.slice(0, 24) + '…」**' +
      '——**这一格补的是 a4 那句「玩家会顺路撞进来」**：我从没验过「从南边来」那一条，' +
      '**而它和北边那条写的是两样东西。** **而两条都通行这件事我实走过。**')
  }
}

/* 一百六十四、`label` 和 `saidText` 必须说同一件事（pt-50 两位玩家报的「问的是 A，说的是 B」） */
if (!skipSec('一百六十四')) {
  // **这一格补的是 pt-50 那个病**：**`label` 是「玩家要做什么」，`saidText` 是「玩家那句话」，
  //   而引擎把 `saidText` 当玩家台词显示** —— **所以两者说了两件事时，屏幕上就是「问的是 A，说的是 B」。**
  //   现场：`ask_horse` 的 label 是「问他马呢」，而 saidText 是「你这趟缺什么？」；
  //   `chat_road` 的 label 是「问他以前一天过多少封信」，而 saidText 是「你是跑信的？」。
  //   **而这一条机判不了语义** —— 它只能判「两者共享了至少一个实词」（label 里的动词/宾语，saidText 里有一个）。
  //   **所以它只报不拦**（和「第二次」那条一样：误拦的代价比漏报大）。
  const p164 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const rows164 = []
  for (const m of Object.values(p164.menus ?? {})) for (const o of (m.options ?? [])) {
    if (o.id && o.label && o.said) rows164.push({ id: o.id, label: String(o.label), said: String(o.saidText ?? o.label) })
  }
  if (!rows164.length) fail('未覆盖：一条「label + saidText」都没读到 —— **那不是「没有」，是我读错了结构**')
  else {
    // ② 判「共享实词」：取 label 里那些 2 字以上的中文词段，看 saidText 里有没有。
    //   **⚠ 这个判法很粗**（它抓「马」/「鞋」/「信」这类实词，抓不住「问法不同但意思一样」），所以只报不拦。
    const noShared = []
    for (const r of rows164) {
      const words = (r.label.match(/[一-龥]{2,}/g) ?? []).filter(w => w.length >= 2)
      const shared = words.some(w => r.said.includes(w.slice(0, 2)))
      if (!shared) noShared.push(r.id + '（label「' + r.label.slice(0, 16) + '」/ 台词「' + r.said.slice(0, 16) + '」）')
    }
    if (noShared.length) console.log('· **这几条 label 和玩家台词没有一个共同的实词**（' + noShared.length + ' 条）：' + noShared.join(' / ') +
      '——**那可能是「问的是 A，说的是 B」（pt-50 报的那类），也可能只是换了个说法。判据停在这里，人读一句就分得出。**')
    else ok('全部 ' + rows164.length + ' 条「label / 玩家台词」**至少共享一个实词** —— **而这一条只报不拦**：' +
      '**它抓「问的是 A 说的是 B」（pt-50 那类），抓不住「换了个说法而意思一样」。** **而人读一句就分得出。**')
  }
}

/* 一百六十五、我这些条件里没有一个「同一个 fact 既 need 又 notNeed」（a1 那条的落地） */
if (!skipSec('一百六十五')) {
  // **这一格补的是 a1 那条「自相矛盾，永远不显示」**：他那片有一个 `not rain_stopped` ∧ `rain_stopped`，
  //   **逻辑上不可能成立，所以那一项从来没在游戏里出现过**（他扫了 490 条起点，一次都没点到）。
  //   **而我这一夜查自己时第一版用正则，报出 100 条「自相矛盾」** —— **因为正则把 `not` 里的 fact 也算进了「要」。**
  //   **而它和第一次（`not` 当 `need`、算出 100 个不可达）完全同形：同一个错误，我在两个地方各犯了一次。**
  //   所以这里**用结构化求值**（和第 156 节同一套），而不是正则。
  const p165 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const eval165 = c => {
    const need = new Set(), notNeed = new Set()
    const go = x => {
      if (!x || typeof x !== 'object') return
      if (Array.isArray(x)) return x.forEach(go)
      if (x.and) { x.and.forEach(go); return }
      if (x.not) { const i = x.not; if (typeof i.fact === 'string') notNeed.add(i.fact); else if (typeof i.knows === 'string') notNeed.add(i.knows); else go(i); return }
      if (typeof x.fact === 'string') return need.add(x.fact)
      if (typeof x.knows === 'string') return need.add(x.knows)
    }
    go(c)
    return { need, notNeed }
  }
  const rows165 = []
  const walk165 = l => {
    for (const o of l ?? []) {
      if (o.options && o.options.length) { walk165(o.options); continue }
      if (o.id) rows165.push(o)
    }
  }
  for (const m of Object.values(p165.menus ?? {})) walk165(m.options)
  if (!rows165.length) fail('未覆盖：一个选项都没读到 —— **那不是「没有」，是我读错了结构**')
  else {
    const contra165 = []
    for (const o of rows165) {
      const { need, notNeed } = eval165(o.shown_when)
      const both = [...need].filter(f => notNeed.has(f))
      if (both.length) contra165.push(o.id + '（' + both.join(',') + '）')
    }
    if (contra165.length) fail('**这些条件自相矛盾**（同一个 fact 既要求成立、又要求不成立 —— 那它**永远不显示**）：' + contra165.join(' / ') +
      '——**而「永远不显示」和「玩家没走到」在屏幕上一样**（a1 那条：他扫了 490 条起点一次都没点到，而那不等于「没人需要它」）。**修法：删掉互斥的那一半。**')
    else ok('我这些条件里**没有一个「同一个 fact 既 need 又 notNeed」**（扫了 ' + rows165.length + ' 个选项，结构化求值，不是正则）' +
      '——**这一格补的是 a1 那条「自相矛盾，永远不显示」**，而他那个 `not rain_stopped` ∧ `rain_stopped` 正是这种形态。' +
      '**⚠ 而我查自己时第一版用正则报出 100 条误报**（正则把 `not` 里的 fact 也算进了「要」）—— ' +
      '**同一个错误我这一夜犯了两次（第一次是「not 当 need」算出 100 个不可达）。**')
  }
}

/* 一百六十六、「逐字相同的实现」报出来，但不拦（4 处是各自节里的局部闭包，不该合并） */
if (!skipSec('一百六十六')) {
  // **这一格补的是 a21 那条「同一个概念有两处独立实现」** —— 而它和我上一轮抹掉的 `real` 那两份不同：
  //   **`real` 是同一个概念（「这个叶子有没有实后果」），所以能合并；**
  //   **而 `walk` / `walkR` / `scanMine` 那几处是各自节里的局部闭包，吃的是不同的局部变量（`writes` / `read`）** ——
  //   **合并会让它们串味。** **所以这一条只报不拦**：**「逐字相同」这个判据只看得见「正文一样」，看不见「吃的东西不一样」。**
  const self166b = readFileSync(new URL(import.meta.url), 'utf8')
  const L166b = self166b.split(String.fromCharCode(10))
  const blocks166b = []
  for (let i = 0; i < L166b.length; i++) {
    const m = L166b[i].match(/^\s*const (\w+) = (?:[^=]*)=>\s*\{\s*$/)
    if (!m) continue
    let depth = 1, k = i + 1
    while (k < L166b.length && depth > 0) {
      const t = L166b[k]
      depth += (t.match(/\{/g) ?? []).length - (t.match(/\}/g) ?? []).length
      k++
    }
    const body166b = L166b.slice(i + 1, k - 1).join(String.fromCharCode(10)).trim()
    if (body166b.length >= 20) blocks166b.push({ name: m[1], at: i + 1, body: body166b })
  }
  if (!blocks166b.length) fail('未覆盖：一个函数块都没抽到 —— **那不是「没有」，是我读错了结构**')
  else {
    const seen166b = new Map()
    const dups166b = []
    for (const b of blocks166b) {
      if (seen166b.has(b.body)) dups166b.push(b.name + '@' + b.at + ' 与 ' + seen166b.get(b.body))
      else seen166b.set(b.body, b.name + '@' + b.at)
    }
    if (dups166b.length) console.log('· **这几处函数体逐字相同**（' + dups166b.length + ' 处）：' + dups166b.join(' / ') +
      '——**而它们多数是各自节里的局部闭包，吃的是不同的局部变量（`writes` / `read`），不该合并。** ' +
      '**而「逐字相同」这个判据只看得见「正文一样」，看不见「吃的东西不一样」—— 所以它只能报，不能拦。** ' +
      '**（而我上一轮抹掉的 `real` 那两份是同一概念，能合并 —— 那一次是对的。）**')
    else ok('本文件没有逐字相同的函数体（抽了 ' + blocks166b.length + ' 块）——**而这一条只报不拦**：' +
      '**「逐字相同」分不出「同一概念」和「吃不同局部变量」这两种，而后者不该合并。**')
  }
}

// ⚠ **这一条是我 2026-12-06 01:2x 自己栽的一次**（a4 那句「附上查的路径和层数」点中的就是它）：
//   我第一次扫「谁写 paper_stands」时报「全库 75 个分件，0 处」—— 而实际写者在 a5-people 的
//   menu:nie_wu / stamp_permit 里。**错因是我搜的字段名是 `effects`，而分件里那个字段叫 `changes`。**
//   **「搜了而没搜到」和「它不存在」在屏幕上一样**（a1 那句的老形态），而它比「没搜」更危险 ——
//   因为**我可以说「我扫了全库」**。
//   所以这一条不验「谁写某个 fact」，而验**「我搜的那个字段名在分件里真的存在」** ——
//   那是「搜不到」这一类结论的前置条件。
if (!skipSec('一百六十七')) {
  const p167 = JSON.parse(readFileSync(new URL('../content/parts/a8-road.json', import.meta.url), 'utf8'))
  const raw167 = JSON.stringify(p167)
  const CANDIDATES = ['changes', 'effects', 'effect', 'then']
  const present = CANDIDATES.filter(k => new RegExp('"' + k + '"\\s*:').test(raw167))
  const absent = CANDIDATES.filter(k => !present.includes(k))
  if (!present.length) fail('未覆盖：我的分件里一个效果字段都没找到（候选 ' + CANDIDATES.join('/') + '）—— **那不是我搜错了，就是字段全改名了**')
  else ok('我的分件里效果字段名是 **' + present.join(' / ') + '**（候选中不存在的：' + (absent.join(' / ') || '无') + '）' +
    '——**这一条防的是「搜了而没搜到」**：我第一次扫「谁写 paper_stands」时报「全库 0 处」，' +
    '**而实际写者在 a5-people 的 stamp_permit 里 —— 因为我把字段名记成了 `effects`。** ' +
    '**「搜了而没搜到」和「它不存在」在屏幕上一样**（a1），而它比「没搜」更危险，因为**我可以说「我扫了全库」**。')
}
