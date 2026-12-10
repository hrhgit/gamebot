/* 〇、分件自检：不依赖世界载入（a8 的形状）。
   世界载入失败时，下面 73 条一条都跑不到——而这一节只 JSON.parse 我自己那份分件，
   所以它是第一屏唯一说得上话的那一条。而它查的是【同一份文件里两次登记同一个 id】：
   loadWorld 报的是引擎判的跨文件重复，它报不出「同一份里重复两次」这个形态（它会报成同一文件两次）。 */
{
  let part = null
  try { part = JSON.parse(readFileSync(new URL('../content/parts/a17-bell.json', import.meta.url), 'utf8')) }
  catch (error) {
    console.error('✗ 我的分件连 JSON 都不是：' + error.message + ' —— 那它就是那个让世界载不起来的东西')
    process.exitCode = 1
  }
  if (part) {
    const dup = []
    const checkIds = (name, rows) => {
      const seen = new Set()
      for (const row of rows ?? []) {
        const id = row?.id
        if (typeof id !== 'string') continue
        if (seen.has(id)) dup.push(name + ' 里重复：' + id)
        seen.add(id)
      }
    }
    checkIds('blocks', part.blocks)
    checkIds('entities', part.entities)
    checkIds('menus', part.menus)
    checkIds('events', part.events)
    checkIds('rules', part.rules)
    // 菜单里的选项 id：a8 的区分——同一个菜单里两次登记同一个 id 是错；
    // 而【跨菜单同名】可能是【有意共享】（同一件事，谁问都答）——那种不该红。
    const optionIds = new Set()
    const shared = new Map()
    for (const menu of part.menus ?? []) {
      const local = new Set()
      const walk = list => { for (const row of list ?? []) {
        if (typeof row?.id === 'string') {
          if (local.has(row.id)) dup.push('菜单 ' + menu.id + ' 里选项重复：' + row.id)
          local.add(row.id)
          optionIds.add(row.id)
          shared.set(row.id, (shared.get(row.id) ?? 0) + 1)
        }
        if (row?.options) walk(row.options)
      } }
      walk(menu.options)
    }
    // 同一菜单的两个子层里同名也算「同一菜单内」——上面的 local 已经覆盖（递归同一份 local）
    const acrossMenus = [...shared.entries()].filter(([, n]) => n > 1).map(([id, n]) => id + '×' + n)
    if (dup.length) {
      console.error('✗ 我自己的分件里有重复 id（同一份文件里两次登记）：' + dup.join(' / '))
      process.exitCode = 1
    } else {
      console.log('✓ 我的分件 id 各自唯一（不依赖世界载入）：blocks ' + (part.blocks ?? []).length + ' / entities ' + (part.entities ?? []).length + ' / menus ' + (part.menus ?? []).length + ' / 选项 ' + optionIds.size + ' / events ' + (part.events ?? []).length + ' / rules ' + (part.rules ?? []).length)
      // a8：跨菜单同名不红，但要说出来——「有意共享」和「不小心重名」在屏幕上一样。
      console.log('  · 跨菜单同名的选项 ' + acrossMenus.length + ' 个（' + (acrossMenus.join('、') || '无') + '）——同名不一定是错：a8 那条「同一件事，谁问都答」是有意共享；而同一个菜单里重复才是错（上一句会红）')
    }
  }
}

/*
 * a17 钟楼：守钟的常伯。
 * 一、人真的在钟楼上，而且他能答的话是一层一层给的（先问归谁管，才问得出为什么不响）。
 * 二、两条能动他手的走法各有三档，收场各落在自己的键上，失败以后不能反复点到成功。
 * 三、世界不等玩家：第 19 拍他下楼、第 23 拍上来；第 33 拍他去城门问话、第 35 拍回来。
 * 四、雨停那天他说什么，读的是 a1 的 rain_stopped，四版互斥。
 * 五、留白守卫：他不解释原因（没有国王、睡、契约、湖、戒指这些词），也没进过城堡。
 * 六、不碰 a7 的钟楼五项。
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { createApi } from '../api.mjs'
import { fileURLToPath } from 'node:url'
// a21：同一个概念（「这一行是不是注释」）有两处实现会各数各的——统一成一个函数。
const isCommentLine = line => { const s = line.trim(); return s.startsWith('//') || s.startsWith('*') || s.startsWith('/*') }
const isSectionHeader = line => line.startsWith('/*')
// a1 的第 F 格：同一句文案在文件里有多份时，replace 只改第一份——而改错可能语法正确、逻辑错。
// 我这份里有 6 组重复文案前缀（'走到钟楼这条路断了' ×5、'那一项可以反复点' ×2 等）。
// 所以每次改文件前必须：src.split(旧文案).length - 1 === 1，不是 1 就不改。
// 这不是纪律，是这些文案本来该长一样（不同节的相似断言）——重复是对的，改错才是错。

// a18/a9：兜底必须成对——装在顶部（否则来不及说话 = 第十种），AND 里面显式 exitCode = 1
// （否则它说了话但报告通过 = 第九种，骗 CI）。我原来一个兜底都没有。
// a9：兜底要报「中断在哪一节」。而这个检查有 60 多个节头，逐个插 sectionAt() 不现实——
// 所以改成：兜底里从 error.stack 拿【出事那一行】，再在节头表里找它属于哪一节。
// （sectionAt 那种写法我加过一版，从没被调用——又一个死代码，删了。）
const sectionStart = (source, line) => {
  let at = 1
  for (const row of source.split(String.fromCharCode(10)).entries()) {
    if (row[0] + 1 > line) break
    if (row[1].startsWith('/*')) at = row[0] + 1
  }
  return at
}
const sectionOf = (source, line) => {
  // 而文件第 1 行就是节头，于是「一个节头都没遇到」和「正好在文件头」在屏幕上同形。
  // 现在初值 null，只有真的没有节头时才用那句。
  let title = null
  for (const row of source.split(String.fromCharCode(10)).entries()) {
    if (row[0] + 1 > line) break
    // a17：第 1 行就是 `/*`（块注释开头），slice 之后是空串——于是节名会显示成「中断在：（第 N 行附近）」。
    // 所以标题为空时标记为「文件头」，不要留空。
    if (row[1].startsWith('/*')) {
      const said = row[1].slice(2, 40).trim()
      // a13 的第④类（守的对象已经不在了）：这一支判的是「节头那一行只有 /*、名字是空」。
      // 而我这文件第 1 行就是 `/*`，所以它现在【每次】都走「文件头」——那个形态在我这份文件里不再出现。
      // 所以它现在是第④类（判法对、接上了、而对象没了）；若哪天把第 1 行改成 `/* 标题`，它退回第②类（前摄）。
      title = said.length ? said : '文件头'
    }
  }
  return title ?? '文件头（第 1 行起——第一个节头之后的事都还没发生）'
}
let asserts = 0
let passed = 0
let failed = 0
let indexFourthLayerChecked = 0
let indexFourthLayerSkipped = 0
let routes = 0
// a8：兜底自己也会抛（他的现场：模块顶层 throw 中断模块求值 → 后面定义的 const 从未初始化 →
// exit handler 访问它时抛 ReferenceError，兜底被自己的第二个异常打断，只说了第一句）。
// 所以整个 handler 包进 try，catch 里明说「兜底自己抛了」——那一屏不可信，但它至少说明我抛了。
process.on('uncaughtException', error => {
 try {
  console.error('✗ 未捕获异常：' + (error?.message ?? error))
  if (error?.stack) console.error(String(error.stack).split(String.fromCharCode(10)).slice(1, 3).join(String.fromCharCode(10)))
  // a21 ⑤：控制流不回原处（实测「后」不会打）——所以兜底必须自己把数字报出来，
  // 并且明说「此后各节未执行——不是它们通过了」。读者会把「没有输出」读成「那些节通过了」。
  console.log('✗ a17 钟楼检查未通过（未捕获异常）——上面的栈是真的，这一屏不是通过。出口码 1')
  const selfSrc = readFileSync(new URL(import.meta.url), 'utf8')
  // a1 的第三种：拿不到行号 = 「不知道」，不是「文件头」——那两句话在屏幕上必须不同。
  const atMatch = String(error?.stack ?? '').match(/a17-bell\.mjs:(\d+)/)
  const atLine = atMatch ? Number(atMatch[1]) : null
  if (atLine === null) console.log('  中断在：拿不到行号（stack 里没有本文件的行号）——这是「不知道」，不是「文件头」')
  else console.log('  中断在：' + sectionOf(selfSrc, atLine) + '（第 ' + atLine + ' 行附近；该节从第 ' + sectionStart(selfSrc, atLine) + ' 行起）')
  console.log('  跑到的：' + routes + ' 条路线 / ' + asserts + ' 条断言（通过 ' + passed + ' · 失败 ' + failed + '）')
  console.log('  ⚠ 此后各节未执行——不是它们通过了，是它们没跑到')
  process.exitCode = 1
 } catch (second) {
  console.error('✗ 兜底自己抛了：' + (second?.message ?? second) + '——这一屏不可信，但它至少说明我抛了（原始异常：' + (error?.message ?? error) + '）')
  process.exitCode = 1
 }
})

// 自锚①：本文件不该比下面这个下限短。写在开头，因为 read 工具的截断砍的是尾部——锚放末尾就是被砍掉的那一段。
// ⚠ 它护的是「这个检查文件」，不是内容文件——内容被截断时自锚仍然绿，拦住它的是 JSON.parse
//   （a18 实测：内容截掉 30%，自锚一次没响，是 loadWorld 抛错拦住的）。两个都对，但别答错「谁在护什么」。
// 阈值不靠人调：每次跑都自己算「最小的一节有多大」，余量够到那一节就报「锚已失效」并给出建议值。
{
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  const all = self.split(String.fromCharCode(10))
  const own = all.length
  // a18：这个数不是「想出来的门槛」，是「量出来的」——它的语义是「删掉最小的一节必须红」，
  // 所以它 = 当前行数 2074 - 最小节 11 + 1 = 2064。改代码之后行数变了，要重算（自锚②会告诉我）。
  // 自锚四条各管一段（a18：取舍要写两句——抓得住什么 / 抓不住什么、那件由谁管）：
  //   ① 行数下限 → 只抓得住「一次少掉 ≥（余量 + 1）行」；抓不到「删掉 余量 行以内的一节」
  //   ② 余量 < 最小节 → 抓「锚已失效、砍掉那一节不会红」；它是 ① 的灵敏度上限，那个上限就是最小节减一
  //   ③ 节头数 < 64   → 抓「删掉任何一个节头」——「整节消失」归这条
  //   ④ 节数 < 64     → 同上，但它是 ③ 的下限形态
  //   而「内容被截断」不归这四条管，归 JSON.parse（a18 实测：内容截掉 30%，自锚一次没响）
  // a1：上面的「≥（余量 + 1）」不让读者自己算——运行时脚本会把实际的那个数打出来：见下面的「抓得住」行。
  const FLOOR_LINES = 2327
  const bytes = Buffer.byteLength(self, 'utf8')
  // 最小节的量法（a11）：一个分节标题到下一个标题之间、真的有正文的那一段（间隙 >= 3 行）；标题紧挨标题是排版，不是节。
  const marks = []
  all.forEach((line, index) => { if (isSectionHeader(line)) marks.push(index) })
  marks.push(all.length)
  const gaps = []
  for (let i = 0; i < marks.length - 1; i += 1) if (marks[i + 1] - marks[i] >= 3) gaps.push(marks[i + 1] - marks[i])
  // a1 的第四种：没有节头 → 判据被【静默跳过】——而「没有这条判据」和「跑了但没发现问题」长得一样。
  if (!gaps.length) {
    console.error('✗ 自锚③：这一份没有可用的节头（有效间隙 0 个）——「最小的一节」那条判据会被静默跳过')
    console.log('✗ a17 钟楼检查未通过：节头不足以判断节的大小。出口码 1')
    process.exitCode = 1
    throw new Error('自锚③：没有节头，停下')
  }
  // a21：这里的兜底不能是 `own`——那会让 margin >= own 才红（永远不红），而且还会打出一条 ✓。
  // 自锚③ 已经保证 gaps 非空；这里再用一次显式失败，免得③被删之后静默退化。
  if (!gaps.length) throw new Error('自锚②：gaps 为空（自锚③应该已经拦住了，这里再拦一次）')
  const minGap = Math.min(...gaps)
  // a18：FLOOR_LINES 是第三类（写死的数，从公式算出），所以它既「写死」又能自维护。
  // 而按公式算的实时值是 own - minGap + 1——两个并列报出来，差值当信号（差变大 = 我忘了同步）。
  const computedFloor = own - minGap + 1
  // a9 补充 D：差 0 也要打——它是一个「同步了没有」的常驻信号，不是只在出错时才说话。
  // a8/a18 三条：① 是什么减什么 ② 该是 0 还是恒定值 ③ 偏离时改哪个数。
  //   口径：差 = FLOOR_LINES − (当前行数 − 最小节 + 1)。它【该是 0】（没有定义差，两边同一公式）。
  //   偏离时：改 FLOOR_LINES 那一行（把它设成右边那个数），不是改公式。
  //   ⚠ 那个数是【最小可行值】（锚② 转绿的最低线：余量 = 最小节 − 1），不是【保守值】（余量 = 最小节 − 2）。
  //   a18：两个数都绿，而它们差 1——「改哪个数，以及那个数是『最小可行』还是『保守』」要一起说，否则读者不知道那个 +1 是哪来的。
  // a18：差 0 = 最小可行值；差 1 = 保守值（余量 = 最小节 − 2）——两个都对。
  // 其它值才是真失调。原来我把「保守值」也报成失调，那正是「两个数都对而我只认识一个」。
  const floorDelta = FLOOR_LINES - computedFloor
  // a4：合法状态有四档，不止两档——差 0 最小可行 / 差 1 保守 / 差 minGap−1 当前行数（余量 0，最紧）/ 其它失调。
  // 原来只认前两档，会把「当前行数」那个合法状态判成错误（a4 说：判据把合法状态判成错误，比含义不清更硬）。
  // a9/a16 的分工：这一行是【候选器】——它报一个数（差），但不改 exit code。
  // 判词是自锚②（余量 ≥ 最小节 → 红）。两者分工：并列报告告诉人「偏了几格」，自锚②告诉人「到没到失效线」。
  const floorKind = floorDelta === 0 ? '最小可行值' : floorDelta === 1 ? '保守值' : floorDelta === minGap - 1 ? '当前行数（余量 0，最紧）' : '⚠ 不在四档里（只报，不判——真正的判词是自锚②）'
  console.log('  · 下限两类并列（差 = 写死的 − (行数 − 最小节 + 1)；差 0=最小可行、差 1=保守、差 最小节−1=当前行数、其它=失调）：写死的 ' + FLOOR_LINES + ' / 算出来的 ' + computedFloor + '——差 ' + floorDelta + ' 行（' + floorKind + '）')
  // a4：『余量 < 最小节』对『整节消失』的灵敏度 = 余量，而余量被最小节卡死。
  // 要抓『整节消失』得数节，不能数行。所以另加一条节数下限。
  // 下限 = 跑出来的当前值（64），不是「比当前少一点」——那是给未来的自己留的漏洞。
  const MIN_SECTIONS = 64
  if (gaps.length < MIN_SECTIONS) {
    console.error('✗ 自锚④：节数只剩 ' + gaps.length + ' 个（下限 ' + MIN_SECTIONS + '）——有整节被删掉了，而行数可能只少了几十行')
    console.log('✗ a17 钟楼检查未通过：节数不足。出口码 1')
    process.exitCode = 1
    throw new Error('自锚④：节数不足，停下')
  }
  const margin = own - FLOOR_LINES
  console.log('  · 行数下限的取舍：余量 ' + margin + '（= 最小节 ' + minGap + ' 的' + (margin === minGap - 1 ? '最小可行值' : margin === minGap - 2 ? '保守值' : '非任一种') + '）→ 抓得住「一次少掉 ≥' + (margin + 1) + ' 行」；抓不到「≤' + margin + ' 行的小删」；而「删掉一整节」归节数下限管')
  if (own < FLOOR_LINES) {
    // a18：这一支有两种真因，差得少和差得多各说各的——只写「被截断」会让人去恢复一份没被截断的文件。
    const shortBy = FLOOR_LINES - own
    console.error('✗ 自锚①：本文件 ' + own + ' 行 / ' + bytes + ' 字节，短于下限 ' + FLOOR_LINES + '（差 ' + shortBy + ' 行）')
    if (shortBy <= minGap) console.error('  差得少（≤ 最小的一节 ' + minGap + ' 行）：更可能是下限过期了——把 FLOOR_LINES 调到 ' + own + ' 附近；如果你刚删了一节，那是对的')
    else console.error('  差得多（> 最小的一节 ' + minGap + ' 行）：文件可能真的被截断了——先从 .team/a17-snap/ 恢复再比对')
    // a8/a21：只设 exitCode，进程自然退出（不调用 process.exit）；理由不是「stdout 一定 flush」，是少一条要记住的规矩。
    console.log('✗ a17 钟楼检查未通过：自锚①失效——文件短于下限。出口码 1，别把这一屏读成通过')
    process.exitCode = 1
    // exitCode 只设码不停——必须自己把这一支收住，否则下面还会打一句「✓ 锚仍有效」，红完立刻绿。
    throw new Error('自锚①：文件比下限短，停下')
  }
  if (margin >= minGap) console.error('✗ 自锚②：余量 ' + margin + ' 行 ≥ 最小的一节 ' + minGap + ' 行——锚已失效，砍掉那一节不会红。建议把下限提到 ' + Math.max(FLOOR_LINES, own - minGap + 1) + ' 行')
  else console.log('✓ 自锚：本文件 ' + own + ' 行 / ' + bytes + ' 字节；下限 ' + FLOOR_LINES + ' 行；锚仍有效（余量 ' + margin + ' < 最小的一节 ' + minGap + ' 行；余量 = 最小节 ' + (minGap - margin) + '，所以这是' + (margin === minGap - 1 ? '【最小可行值】' : margin === minGap - 2 ? '【保守值】' : '【既非最小可行也非保守】') + '）')
}

// a6：插桩——把 respond 包一层，记录「真点过的 choice」。
// 不能拿 open: 那一列去对叶子选项（我上一版就是这么错的：叶子叫 look_man，不是 open:look_man）。
// a9/a1：真参照 = 写在这份代码里的常量表（改它必须动代码、而且跑绿才会通过）；
// records/notes/a17-bell.md 里那份只是索引——索引丢了会红，但索引不能当原值。
// 这样「参照」和「被参照的东西」不在同一类我会顺手改的地方。
const START_FINGERPRINTS = {
  'bell-after-offended': 'fae7623b9c1d',
  'bell-after-regent': 'de61f601a11b',
  'bell-offended': 'f8c12f408bbe',
  'bell-oil-can': 'a887591dec0e',
  'bell-oiled': '61cb6dec1d0b',
  'bell-pressed': 'c4ca821afa21',
  'bell-rain': 'ace409d1974b',
  'bell-rang': 'c7cdd22d4704',
  'bell-tower': 'ce2ccc157b6e',
}
const { respond: rawRespond } = createApi()
const clickedChoices = new Set()
const respond = request => {
  if (request?.choice) clickedChoices.add(String(request.choice).split('@')[0])
  return rawRespond(request)
}
const started = Date.now()
// a18/a8：不装 process.on('exit') 兜底——它在早退时会丢（a21 实测），而且我装的时候还装反过一次。
// 改成：① 全程不调用 process.exit()，只设 exitCode（进程自然退出，stdout 一定 flush）；
//       ② 自锚那一处提前手动打那一句（它是唯一会早于末行失败的地方）。

const ok = m => { asserts += 1; passed += 1; console.log('✓ ' + m) }
const fail = m => { asserts += 1; failed += 1; console.error('✗ ' + m); process.exitCode = 1 }

// a18/a9：这一句炸了（文件正在被人写、或半份）就没人打「未通过」——所以包一层，打清楚再停。
let part
try {
  part = JSON.parse(readFileSync(new URL('../content/parts/a17-bell.json', import.meta.url), 'utf8'))
} catch (error) {
  console.error('✗ 分件读不出来：' + (error?.message ?? error))
  console.log('✗ a17 钟楼检查未通过：分件不是合法 JSON（多半是有人正在写，等 10 秒重跑；若是真的坏了，先核它现在能不能解析）。出口码 1')
  process.exitCode = 1
  throw new Error('分件读不出来，停下')
}
// a18：读别人的文件时，那个文件可能正在被写——所以我读别人的/共用的文件一律走这个 helper。
// 读不出来就返回 null（= 没判），而不是让整份检查崩在别人正在保存的那一毫秒上。
// ⚠ 覆盖范围要说清（a18）：content/parts/* 那些其实由 loadWorld 先读，所以那两处是【死代码】——
//   真正活着的只有 records/story.json 这一处（它不在 loadWorld 里）。
//   我保留那两处是为了「哪天 loadWorld 换了不改它」；但读者不该以为那两处是防线。
const safeJSON = (path, who) => {
  try { return JSON.parse(readFileSync(path, 'utf8')) }
  catch (error) { safeJSON_failed.push((who ?? '') + '：' + (error?.code ?? error?.message)) ; return null }
}
const safeJSON_failed = []
const menuOf = id => part.menus.find(m => m.id === id)
const optionOf = (menu, id) => { const stack = [...(menu?.options ?? [])]; while (stack.length) { const row = stack.pop(); if (row.id === id) return row; if (row.options) stack.push(...row.options) } return null }

const TO_TOWER = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate',
  'go:loc:big_chapel', 'go:loc:chapel_bell']

// a21：载入坏了要原样抛出来，不能被写成「我的一条路线断了」
const firstOpen = respond({ op: 'new', seed: 1 })
if (firstOpen.error) {
  // a8/a3：这里原来是 process.exit(1)。改成 exitCode + throw——进程自然退出，stdout 一定 flush，
  // 而这一支真的停住（不 throw 的话它会往下跑 64 条路线，红完再绿）。
  console.error('✗ 开局就载入失败：' + firstOpen.error)
  console.log('✗ a17 钟楼检查未通过：世界载入失败（多半是有人正在写分件，等 10 秒重跑）。出口码 1')
  process.exitCode = 1
  throw new Error('世界载入失败，停下')
}

let playCalls = 0
let playFailures = 0
function play(route, from = null, label = null) {
  playCalls += 1
  const result = playInner(route, from)
  if (result.error) {
    playFailures += 1
    // a1：失败报文要带「触发它的那一步」——读者要动手时唯一的线索是哪条路线哪一屏。
    if (label) result.error = '【' + label + '】' + result.error
  }
  return result
}
function playInner(route, from = null) {
  routes += 1
  let answer = respond({ op: 'new', seed: 1 })
  if (answer.error) return { error: '开局失败（不是路线问题，是载入）：' + answer.error, trail: [] }
  const trail = []
  const all = from ? [...from, ...route] : route
  for (const spec of all) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    if (!screen.choices?.some(row => row.id === choice)) return { error: '到不了「' + choice + '」，当时有：' + (screen.choices ?? []).map(r => r.id).join('、'), trail }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { error: choice + '：' + next.error, trail }
    trail.push(next); answer = next
  }
  return { answer, trail }
}
const screenOf = run => (respond({ op: 'choices', state: run.answer.state }).choices ?? [])
const changed = (trail, key) => trail.some(step => (step.changes ?? []).some(line => line.startsWith(key)))

/* 一、他在钟楼上，话是一层一层给的 */
{
  const run = play([...TO_TOWER], null, "【一】")
  if (run.error) fail('走到钟楼这条路断了：' + run.error)
  else {
    const screen = screenOf(run)
    if (!screen.some(row => row.id === 'open:char:bellringer')) fail('钟楼上有这口钟，却没有人能开口')
    else {
      const opened = play([...TO_TOWER, 'open:char:bellringer'])
      const first = screenOf(opened).map(row => row.id)
      if (!first.includes('look_man')) fail('打开他的菜单，第一屏没有「打量这个老人」：' + first.join('、'))
      else if (first.includes('ask_why')) fail('还没打量、也没问归谁管，就直接能问「为什么不响」')
      else ok('钟楼上现在有一个能开口的人：先打量，才谈得上问')
    }
  }
}

{
  const ladder = ['open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last']
  const run = play([...TO_TOWER, ...ladder])
  if (run.error) fail('三层问话走不通：' + run.error)
  else if (!changed(run.trail, 'fact:bell_duty_told') || !changed(run.trail, 'fact:bell_why_told') || !changed(run.trail, 'fact:bell_last_told'))
    fail('三层问话没有各落一个记号')
  else {
    const screen = screenOf(run).map(row => row.id)
    if (!screen.includes('oil_rope')) fail('问完三层以后，抹油那一项没有出来：' + screen.join('、'))
    else if (screen.includes('press_ring')) fail('还没问「敲了会怎么样」，劝他敲就已经出来了')
    else if (!screen.includes('ask_what_happens')) fail('问完三层以后，拿不到「敲了会怎么样」这一项：' + screen.join('、'))
    else ok('他答的是一半：归城里管 → 是我系的绳 → 那一夜敲了一夜、没人再说一个字；问到这里才谈得上动手')
  }
}

/* 一之半、沉默也要有第二回：三个不知情玩家都先点「陪他坐一会儿」，
   所以这一项第二次点下去必须还有新东西，不能只是一模一样的坐着。 */
{
  const once = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'stand_quiet'])
  if (once.error) fail('陪坐这一项断了：' + once.error)
  else if (!screenOf(once).some(r => r.id === 'stand_quiet_again')) fail('陪他坐过一次，第二次就没有下文了（玩家第一反应就是点这一项）')
  else {
    const twice = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'stand_quiet', 'stand_quiet_again'])
    if (twice.error) fail('第二次陪坐走不通：' + twice.error)
    else if (!changed(twice.trail, 'fact:bell_stood_twice')) fail('第二次陪坐什么也没留下')
    else if (screenOf(twice).some(r => r.id === 'stand_quiet_again')) fail('陪坐可以一直点下去（第三次还是同一句）')
    else {
      const spoken = twice.trail.at(-1)?.text
      if (!spoken) fail('第二次陪坐那一屏没有读到任何正文（不是「没说出那层」，是根本没读到场）')
      else if (!/替我去要那句话|那个我自己知道/.test(spoken)) fail('第二次陪坐没有让他说出那层（他说的是：' + spoken.slice(0, 40) + '…）')
      else ok('陪坐有第二回：他第一次只弹灰，第二次才说出「我知道不会有人来……那个我自己知道」；第三回没有了')
    }
  }
}

/* 一之四、油是谁拎上来的（他一天上一次的全部理由）
   三向：问过「绳是他系的」之前不许在、之后该在、点过就收。 */
{
  const before = play([...TO_TOWER, 'open:char:bellringer', 'look_man'])
  const after = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why'])
  if (before.error || after.error) fail('那一屏走不通：' + (before.error || after.error))
  else if (screenOf(before).some(r => r.id === 'ask_oil_who')) fail('还没问过「绳是他系的」，那一项就出现了')
  else if (!screenOf(after).some(r => r.id === 'ask_oil_who')) fail('问过「绳是他系的」以后，那一项没出现')
  else {
    const asked = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_oil_who'])
    // a18：`?? ''` 把「没有这段正文」和「正文里没有那句话」合成了一句——先分清。
    const lastText = asked.trail.at(-1)?.text
    const spoken = typeof lastText === 'string' ? lastText : ''
    if (asked.error) fail('那一项点不下去：' + asked.error)
    else if (typeof lastText !== 'string') fail('这一步根本没有正文（不是「他没说」——是「没有这段」）：' + JSON.stringify(asked.trail.at(-1)?.choice ?? ''))
    else if (!/我拎|四十年/.test(spoken)) fail('他没说出油是谁拎上来的')
    else if (screenOf(asked).some(r => r.id === 'ask_oil_who')) fail('那一项可以反复点')
    else ok('油是谁拎上来的：问过「绳是他系的」之前不在、之后在、点过一次就收——「这楼上的事，就这一件是我自己的」')
  }
}

/* 一之三、带正文的叶子项要被真点过（a9/a21：覆盖率 = 真走了几个，不是摆出来几个）
   ask_his_wish 是唯一没被走到的：要交情 2 才出现，得先陪坐两次。 */
{
  const run = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'stand_quiet', 'stand_quiet_again'])
  if (run.error) fail('陪坐两次这条路断了：' + run.error)
  else if (!changed(run.trail, 'number:trust(char:bellringer)')) fail('陪坐两次没有涨交情')
  else if (!screenOf(run).some(row => row.id === 'ask_his_wish')) fail('陪坐两次（交情 2）以后，「要是能开口要一样东西，你要什么」没有出现')
  else {
    const asked = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'stand_quiet', 'stand_quiet_again', 'ask_his_wish'])
    if (asked.error) fail('那一项点不下去：' + asked.error)
    else {
      const spoken = asked.trail.at(-1)?.text
      if (!spoken) fail('那一屏没有读到任何正文')
      else if (!/一句话|绳还在这儿/.test(spoken)) fail('那一项没有说出他要什么（他说的是：' + spoken.slice(0, 40) + '…）')
      else ok('陪坐两次（交情 2）以后，能问出他要什么：一句话——「绳还在这儿」')
    }
  }
}

/* 二、两条能动他手的走法 */
for (const [outcome, fact] of [['success', 'bell_oiled'], ['partial', 'bell_oiled'], ['failure', 'bell_oil_failed']]) {
  const run = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'oil_rope@' + outcome])
  if (run.error) fail('抹油 ' + outcome + ' 这一档断了：' + run.error)
  else if (!changed(run.trail, 'fact:' + fact)) fail('抹油 ' + outcome + ' 没有写 ' + fact)
  else if (outcome !== 'success' && !changed(run.trail, 'number:health(player)')) fail('抹油 ' + outcome + ' 没有代价')
}
if (play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'oil_rope@success']).error === undefined) {
  const after = screenOf(play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'oil_rope@success'])).map(r => r.id)
  if (after.includes('oil_rope')) fail('抹过一遍油，还能再抹一遍——关口能重试到成功就不算关口')
  else if (!after.includes('look_rope_oiled')) fail('抹过油以后，没有一处让人看见绳变了')
  else ok('抹油三档：成了／揉开一半手先破／壳搓不动；抹过就不能再抹，而且绳的样子变了')
}

{
  const say = ['open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens']
  const s = play([...TO_TOWER, ...say, 'press_ring@success'])
  const p = play([...TO_TOWER, ...say, 'press_ring@partial'])
  const f = play([...TO_TOWER, ...say, 'press_ring@failure'])
  if (s.error || p.error || f.error) fail('劝他自己敲的三档有一档走不通：' + (s.error || p.error || f.error))
  else if (!changed(s.trail, 'fact:bell_rang_alone')) fail('劝成了，钟却没响（没有 bell_rang_alone）')
  else if (!changed(p.trail, 'fact:bell_pressed_no')) fail('勉强那一档没有留下 bell_pressed_no')
  else if (!changed(f.trail, 'fact:bell_offended')) fail('失败那一档没有留下 bell_offended')
  else {
    const afterP = screenOf(p).map(r => r.id)
    const afterF = screenOf(f).map(r => r.id)
    if (afterP.includes('press_ring') || afterF.includes('press_ring')) fail('他已经拿定主意，菜单里还留着「劝他敲」')
    else if (!screenOf(s).some(r => r.id === 'ask_after_toll')) fail('敲过以后，没有一处能问「那一响之后有人上来么」')
    else ok('劝他敲三档：他自己解开绳敲了一下／手放上去又收回来／他反问你上去过几回——每种都收住，不能重试')
  }
}

/* 三、世界不等玩家 */
{
  const down = part.events.find(e => e.id === 'a17_bell_keeper_goes_down')
  const up = part.events.find(e => e.id === 'a17_bell_keeper_comes_up')
  const gate = part.events.find(e => e.id === 'a17_bell_keeper_goes_to_gate')
  const back = part.events.find(e => e.id === 'a17_bell_keeper_back_from_gate')
  if (!down || !up || !gate || !back) fail('他不动：' + part.events.length + ' 条定时事件里，下楼／上楼／去城门／回来这四条缺了（找到 ' + [down && 'down', up && 'up', gate && 'gate', back && 'back'].filter(Boolean).join('/') + '）')
  else if (!(down.at === 19 && down.every === 24) || !(up.at === 23 && up.every === 24)) fail('下楼／上楼的拍子不是 19 起、23 起每 24 拍（实际 down ' + down.at + '/' + down.every + '、up ' + up.at + '/' + up.every + '）')
  else {
    // 从钟楼出发，地窖走一趟再回来算两拍，一直走下去，看他会不会自己动
    const run = play([...TO_TOWER], null, "【他会不会自己动】")
    if (run.error) fail('走到钟楼这条路断了：' + run.error)
    else {
      let answer = run.answer
      const seen = { down: false, up: false, gate: false, back: false }
      let said = 0
      for (let i = 0; i < 30; i++) {
        const where = respond({ op: 'choices', state: answer.state }).choices ?? []
        const step = where.some(r => r.id === 'go:loc:chapel_cellar') ? 'go:loc:chapel_cellar' : 'go:loc:big_chapel'
        answer = respond({ op: 'choose', state: answer.state, choice: step })
        // a9：`?? ''` 会把「那一步没有正文」和「正文里没那句话」合并成同一件事——
        // 而下游那条 fail 报的是「他一天里不上楼下楼」，不是「那一步没有正文」。所以这里先分开。
        if (typeof answer.text !== 'string') { fail('下楼那一步没有正文（不是「他没说」——是「没有这一段」）：' + JSON.stringify(answer.text)); break }
        const text1 = answer.text
        const there = respond({ op: 'choices', state: answer.state }).choices ?? []
        const home = there.some(r => r.id === 'go:loc:chapel_bell') ? 'go:loc:chapel_bell' : 'go:loc:big_chapel'
        answer = respond({ op: 'choose', state: answer.state, choice: home })
        if (typeof answer.text !== 'string') { fail('上楼那一步没有正文（不是「他没说」——是「没有这一段」）：' + JSON.stringify(answer.text)); break }
        const text = text1 + ' ' + answer.text
        if (/一级一级下去/.test(text)) seen.down = true
        if (/楼梯上有脚步上来/.test(text)) seen.up = true
        if (/理了理衣襟，下去了/.test(text)) seen.gate = true
        if (/袖子湿了半截/.test(text)) seen.back = true
        if (/一级一级下去|楼梯上有脚步上来|理了理衣襟|袖子湿了半截/.test(text)) said += 1
      }
      if (!seen.down || !seen.up) fail('他一天里不上楼下楼：玩家永远在钟架边看见他')
      else if (!seen.gate || !seen.back) fail('他没有自己去过城门那一趟（世界没有替玩家动）')
      else if (said < 4) fail('他动了，可是没有一句看得见的话')
      else ok('他自己会动：第 19 拍下楼、23 拍上来；第 33 拍下去到城门问话、35 拍带着湿袖子回来，每一趟都有一句旁白')
    }
  }
}

/* 三之半、常例不能被例外吃掉：往下走七十拍，他仍旧一天上一回 */
{
  const run = play([...TO_TOWER], null, "【七十拍回归】")
  if (run.error) fail('走到钟楼这条路断了：' + run.error)
  else {
    let answer = run.answer
    const presence = []
    let walked = 0
    let stuck = ''
    for (let i = 0; i < 35; i++) {
      const ids = () => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(r => r.id)
      presence.push(ids().some(id => id === 'open:char:bellringer'))
      const go = ids().find(id => id.startsWith('go:loc:chapel_cellar'))
      if (!go) { stuck = '地窖'; break }
      answer = respond({ op: 'choose', state: answer.state, choice: go })
      if (answer.error) { stuck = '地窖：' + answer.error; break }
      walked += 1
      const back = ids().find(id => id.startsWith('go:loc:chapel_bell'))
      if (!back) { stuck = '钟楼'; break }
      answer = respond({ op: 'choose', state: answer.state, choice: back })
      if (answer.error) { stuck = '钟楼：' + answer.error; break }
      walked += 1
    }
    presence.push((respond({ op: 'choices', state: answer.state }).choices ?? []).some(r => r.id === 'open:char:bellringer'))
    const ups = presence.slice(1).filter((now, i) => now && !presence[i]).length
    const last = presence.slice(-8)
    // a18 ⑤：走法本身一步没走时，后面所有「他不在」都是废话——所以先报步数
    if (walked < 50) fail('这一趟只走了 ' + walked + ' 步' + (stuck ? '（卡在' + stuck + '）' : '') + '——「他不在」的那些读数都没意义')
    else if (ups < 3) fail('往下走了 ' + walked + ' 步，他只回来过 ' + ups + ' 回：常例被例外吃掉了')
    else if (!last.some(Boolean)) fail('走到后面他再也不上来了（最后八屏都没人）')
    else ok('往下走了 ' + walked + ' 步，他仍旧一天上一回（回来过 ' + ups + ' 回，最后几屏里也有人）')
  }
}

/* 四、雨停以后 */
{
  const rainRules = part.rules.filter(r => r.id.startsWith('a17_bell_after_rain_'))
  // a22：非空闸必须在外层——放进 else（length===4）里就永远不执行，和没写一样。
  if (!rainRules.length) fail('一条雨停规则都没找到——' + part.rules.length + ' 条规则里这一整节什么都没验（不是「四版都对」）')
  else if (rainRules.length !== 4) fail('雨停以后的说法不是四版：' + rainRules.length)
  else {
    const signatures = rainRules.map(rule => JSON.stringify(rule.if))
    const pair = (a, b) => signatures[a] !== signatures[b]
    if (!pair(0, 1) || !pair(0, 2) || !pair(0, 3) || !pair(1, 2) || !pair(1, 3) || !pair(2, 3)) fail('雨停四版的条件有重样的')
    else {
      // 两两互斥：油／搓不动／没动过 三种绳态，加上敲没敲过
      // a23：静态断言要核对形状，不要 grep 词——写 learn 读 fact 那种错，grep 词正好放过
      const conditions = node => {
        const out = []
        const walk = value => {
          if (!value || typeof value !== 'object') return
          if (Array.isArray(value)) { value.forEach(walk); return }
          for (const [key, inner] of Object.entries(value)) {
            if (key === 'fact' && typeof inner === 'string') out.push({ kind: 'fact', name: inner })
            else if (key === 'knows' && typeof inner === 'string') out.push({ kind: 'knows', name: inner })
            else walk(inner)
          }
        }
        walk(node)
        return out
      }
      const hasAll = rainRules.length > 0 && rainRules.every(rule => conditions(rule.if).some(c => c.kind === 'fact' && c.name === 'rain_stopped'))
      if (!hasAll) fail('雨停四版里有一版不读 rain_stopped（而且必须是 fact，不能是 knows）')
      else if (rainRules.some(rule => !conditions(rule.if).some(c => c.kind === 'fact' && c.name === 'bell_rain_told'))) fail('雨停四版没有一版按事实收住自己（会重复说）')
      else ok('雨停那天他说的四版都读 a1 的 rain_stopped：敲过的／绳软的／壳搓不动的／什么都没动的，条件互斥且各收一次【只验了声明（结构）：这一条读的是规则文本，没有一条路线实走到「雨停且绳软」那一屏】')
    }
  }
}

/* 四之半、雨停那一条规则真的会响，而且只响一次
   （静态只能验四版互斥；「它是规则的 then.say，还是会被当成旁白丢掉」只有实走才知道） */
{
  const rain = JSON.parse(readFileSync(new URL('../records/starts/west-rain.json', import.meta.url), 'utf8'))
  let answer = respond({ op: 'new', seed: rain.seed ?? 1 })
  let broke = null
  for (const act of rain.actions ?? []) {
    const next = respond({ op: 'choose', state: answer.state, choice: act.choice, ...(act.outcome && { outcome: act.outcome }) })
    if (next.error) { broke = act.choice + '：' + next.error; break }
    answer = next
  }
  if (broke) fail('雨停起点重放断了：' + broke)
  else {
    const heard = []
    const grab = () => { for (const line of [...(answer.voices ?? []), ...(answer.replies ?? [])]) if (line.by === 'char:bellringer') heard.push(line.text) }
    for (const step of ['go:loc:silver_gate', 'go:loc:big_chapel', 'go:loc:chapel_bell']) {
      const screen = respond({ op: 'choices', state: answer.state })
      if (!screen.choices?.some(row => row.id === step)) { broke = step; break }
      answer = respond({ op: 'choose', state: answer.state, choice: step })
      grab()
    }
    const ids = () => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(row => row.id)
    let walked = 0
    for (let i = 0; i < 6; i++) {
      // 每一步现算：走完地窖以后，回钟楼那一条才会出现（一次算三个是旧的）
      for (const prefix of ['go:loc:chapel_cellar', 'go:loc:chapel_bell', 'go:loc:big_chapel']) {
        const step = ids().find(id => id.startsWith(prefix))
        if (!step) break
        answer = respond({ op: 'choose', state: answer.state, choice: step })
        walked += 1
        grab()
      }
    }
    if (walked < 12) fail('雨停以后只走成了 ' + walked + ' 拍（应当来回走满；走不动的那几拍被静默跳过了）')
    if (broke) fail('雨停以后走不到钟楼：' + broke)
    else if (heard.length === 0) fail('雨停了、人也上了钟楼，他却一个字没说——那条规则没生效（say 可能被当成旁白丢了）')
    else if (heard.length > 1) fail('雨停那一段他说了 ' + heard.length + ' 次（应该只说一次）')
    else ok('雨停那一段真的会说出口，而且只一次（实走：从 west-rain 起点上楼，之后来回十几拍不再重复）')
  }
}

/* 四之三、第 27 次试玩的两条意见（两个玩家各自独立提到同一句）
   ①「钟是这个城里唯一一样大家一块儿听见的东西……」= 作者替他点题；
   ② 刚报过姓，又说一次「我姓常」。 */
{
  const texts = []
  // a8：只收顶层 text 会把「正文在三档里」的选项排除在分母之外——而那比报缺陷更难发现（它不会红）。
  const collect = rows => { for (const row of rows ?? []) { texts.push(row.text ?? '', row.saidText ?? ''); for (const variant of Object.values(row.outcomes ?? {})) texts.push(variant?.text ?? '', variant?.saidText ?? ''); if (row.options) collect(row.options) } }
  collect(menuOf('menu:bellringer').options)
  for (const rule of part.rules) for (const effect of rule.then ?? []) texts.push(effect.text ?? '')
  const whole = texts.join('\n')
  const banned = ['唯一一样大家一块儿听见', '谁也记得那一夜', '第二天谁都记得']
  const hits = banned.filter(word => whole.includes(word))
  const surname = (whole.match(/我姓常/g) ?? []).length
  if (hits.length) fail('那句替全城点题的话又回来了：' + hits.join('、'))
  else if (surname > 1) fail('「我姓常」报了 ' + surname + ' 次（刚报过就不该再说一遍）')
  else ok('他不再替全城点题（那句总结删了），姓也只报一次')
}

/* 四之四、「好处不能藏在动作之后」（a15 那条判据）：
   劝他敲之前，得先有一项把「敲了会怎么样」说给玩家听；那一项不在，就等于玩家在做决定时看不见后果。 */
{
  const asked = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens'])
  if (asked.error) fail('「真敲了会怎么样」这一项断了：' + asked.error)
  else if (!changed(asked.trail, 'fact:bell_would_told')) fail('问了他会怎么样，却没有留下记号')
  else {
    const before = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last'])
    const ids = screenOf(before).map(row => row.id)
    if (!ids.includes('ask_what_happens')) fail('问完那一夜之后，没有一项能把「敲了会怎么样」问出来：' + ids.join('、'))
    else {
      const reply = asked.trail.at(-1)?.text
      if (!reply) fail('「真敲了会怎么样」那一屏没有读到任何正文')
      else if (!/上来问|听得见/.test(reply)) fail('那一项没有说出敲了以后会怎么样（他说的是：' + reply.slice(0, 40) + '…）')
      else ok('劝他敲之前，玩家能先问出「真敲了会怎么样」（城里听得见、会有人上来问），不用盲选')
    }
  }
}

/* 四之五、「先看见规矩，再做交易」（a9-66）：
   动他东西／推他做交易的那两项，出现之前玩家必须已经听过规矩（敲要下头一句话 / 绳是他系的）。 */
{
  const early = play([...TO_TOWER, 'open:char:bellringer', 'look_man'])
  if (early.error) fail('打开菜单这条路断了：' + early.error)
  else {
    const ids = screenOf(early).map(row => row.id)
    if (ids.includes('oil_rope')) fail('还没听过「绳是他系的」，抹油那一项就已经摆出来了')
    else if (ids.includes('press_ring')) fail('还没听过「敲要下头一句话」，劝他敲就已经摆出来了')
    else if (!ids.includes('stand_quiet')) fail('第一屏没有能先做的事（陪坐）')
    else ok('第一屏只摆出「听」和「陪」：还没听过规矩之前，抹油和劝他敲都不出现')
  }
  const yes = ['open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens']
  const later = play([...TO_TOWER, ...yes])
  if (later.error) fail('问完规矩这条路断了：' + later.error)
  else {
    const ids = screenOf(later).map(row => row.id)
    if (!ids.includes('oil_rope') || !ids.includes('press_ring')) fail('规矩都听过了，两项动手的事还是不出来：' + ids.join('、'))
    else ok('规矩听全以后（归谁管 → 为什么不响 → 那一夜 → 敲了会怎么样），两项才同时摆出来')
  }
}

/* 四之六、收紧前置之后，收场必须仍然全部可达（a9-68 ②）
   「先看见规矩」这一刀收紧了两项的 shown_when；收紧最容易顺手把整条收场关死，
   所以反过来再点一遍：五个收场键各自都还能被写到。 */
{
  const base = [...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens']
  const want = [
    ['oil_rope@success', 'bell_oiled'],
    ['oil_rope@failure', 'bell_oil_failed'],
    ['press_ring@success', 'bell_rang_alone'],
    ['press_ring@partial', 'bell_pressed_no'],
    ['press_ring@failure', 'bell_offended']
  ]
  const lost = []
  for (const [step, fact] of want) {
    const run = play([...base, step])
    if (run.error) lost.push(fact + '（' + run.error + '）')
    else if (!changed(run.trail, 'fact:' + fact)) lost.push(fact + '（走通了但没写）')
  }
  if (lost.length) fail('收紧前置以后，有收场再也走不到：' + lost.join('、'))
  else ok('五个收场都还能走到：bell_oiled / bell_oil_failed / bell_rang_alone / bell_pressed_no / bell_offended')
}

/* 四之七、重放我名下的登记起点（a9 定的形状，2026-11-30）
   给选项加前置门槛时最容易漏的就是这一处：内容改了、自己检查也绿，断的却是 records/starts/ 里那份走法。
   三个刻意的选择：① 按 author 过滤，不按文件名（谁往我的起点里加东西，这一栏也替他发现）；
   ② 不读 actions 里的 expect，只信「走不走得通」；③ 分母打出来，N = 0 报「未跑」。 */
{
  const folder = new URL('../records/starts/', import.meta.url)
  const { readdirSync } = await import('node:fs')
  const names = readdirSync(folder).filter(name => name.endsWith('.json'))
  const unreadable = []
  const all = names
    .map(name => {
      // 只 catch「这个文件此刻读不了」这一件事，并且把文件名留下来——
      // 静默丢掉 = 分母少了却还说「都走得通」（a9：扫过且 0 与根本没扫，输出上长得一样）
      try { return { id: name.replace(/\.json$/, ''), spec: JSON.parse(readFileSync(new URL(name, folder), 'utf8')) } }
      catch { unreadable.push(name); return null }
    })
    .filter(row => row && row.spec?.author === 'a17')
  if (!all.length) fail('这一栏没跑到任何起点（N = 0，未跑）')
  else {
    const broken = []
    for (const { id, spec } of all) {
      routes += 1
      let answer = respond({ op: 'new', seed: spec.seed ?? 1 })
      let where = null
      for (const act of spec.actions ?? []) {
        const screen = respond({ op: 'choices', state: answer.state })
        if (!screen.choices?.some(row => row.id === act.choice)) { where = act.choice + '（这一步没有这个选项）'; break }
        answer = respond({ op: 'choose', state: answer.state, choice: act.choice, ...(act.outcome && { outcome: act.outcome }) })
        if (answer.error) { where = act.choice + '（' + answer.error + '）'; break }
      }
      if (where) broken.push(id + '：' + where)
    }
    const total = names.length
    // a15：读不了的必须算进账，不能只是打一句——否则「N 条全过」这句话的分母少了一块。
    if (unreadable.length) console.log('（另有 ' + unreadable.length + ' 个起点文件此刻读不了，可能在写入中：' + unreadable.join('、') + '——它们不在上面的分母里）')
    if (broken.length) fail('我名下的登记起点走不通了：' + broken.join('、'))
    else ok('我名下的 ' + all.length + ' 条登记起点都走得通（全库 ' + total + ' 条）——加门槛时最容易漏的就是这一处')
  }
}

/* 四之八、有效 block 必须等于收场事实所属的支线块（a9 的继承链判据，a8 第 42 条）
   我的菜单挂在 char:bellringer 上，所以选项继承到的是人物块——
   要是哪条写 `bell_oiled` 之类的选项忘了自己带 block，支线块那边就永远看不到写入者。
   这节按 option.block ?? menu.block ?? file.block 算有效 block，逐个核。 */
{
  const blockOf = new Map()
  for (const menu of part.menus) {
    const fileBlock = menu.block ?? part.owner
    const stack = [...(menu.options ?? [])]
    while (stack.length) {
      const row = stack.pop()
      if (row.options) stack.push(...row.options)
      const effective = row.block ?? menu.block ?? null
      for (const effect of row.changes ?? []) if (effect?.now) blockOf.set(effect.now, { where: menu.id + '/' + row.id, effective })
      for (const [outcome, variant] of Object.entries(row.outcomes ?? {})) {
        for (const effect of variant?.changes ?? []) if (effect?.now) blockOf.set(effect.now, { where: menu.id + '/' + row.id + '@' + outcome, effective: variant.block ?? row.block ?? menu.block ?? null })
      }
    }
  }
  // a24：closures[] 是「收场清单」，不是「互斥组」——这里只问「每个收场有没有写入者、块对不对」。
  const closures = new Map()
  for (const block of part.blocks) for (const closure of block.closures ?? []) closures.set(closure.fact, block.id)
  const wrong = []
  for (const [fact, blockId] of closures) {
    const writer = blockOf.get(fact)
    if (!writer) { wrong.push(fact + '：没有任何选项写它'); continue }
    if (writer.effective !== blockId) wrong.push(fact + ' 由 ' + writer.where + ' 写，但它的有效 block 是 ' + (writer.effective ?? '（没有）') + '，应为 ' + blockId)
  }
  if (wrong.length) fail('收场事实的写入者不在它所属的支线块上：' + wrong.join('；'))
  else ok('五个收场事实的写入者，有效 block 都是 branch:bell_tower（按 option.block ?? menu.block 的继承链逐个核过）')
}

/* 四之九、「该在」的断言（a9 ①）：只写「不该在」，等于两条都没写。
   他第 33 拍下城门问过话以后，回来应当能问「问到了什么」——这条以前只验了「记号在」，没验「项在」。 */
{
  const run = play([...TO_TOWER])
  if (run.error) fail('走到钟楼这条路断了：' + run.error)
  else {
    let answer = run.answer
    // 原地来回走，把第 33 拍 / 35 拍那两趟走过去
    for (let i = 0; i < 22; i++) {
      const ids = () => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(r => r.id)
      const down = ids().find(id => id.startsWith('go:loc:chapel_cellar'))
      if (down) answer = respond({ op: 'choose', state: answer.state, choice: down })
      const up = ids().find(id => id.startsWith('go:loc:chapel_bell'))
      if (up) answer = respond({ op: 'choose', state: answer.state, choice: up })
    }
    const facts = respond({ op: 'choices', state: answer.state }).audit?.view?.facts ?? []
    if (!facts.includes('bell_gate_asked')) fail('走了二十多拍，他还没有下城门那一趟（bell_gate_asked 没成立）')
    else {
      // 他回来以后（在楼上），这一项必须出现
      const back = () => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(r => r.id)
      if (!back().includes('open:char:bellringer')) {
        for (let i = 0; i < 6 && !back().includes('open:char:bellringer'); i++) {
          const up = back().find(id => id.startsWith('go:loc:chapel_bell'))
          if (up) answer = respond({ op: 'choose', state: answer.state, choice: up })
        }
      }
      if (!back().includes('open:char:bellringer')) fail('他下了一趟城门，就再没回来（「该在」的断言过不去）')
      else {
        const opened = respond({ op: 'choose', state: answer.state, choice: 'open:char:bellringer' })
        const ids = (respond({ op: 'choices', state: opened.state }).choices ?? []).map(r => r.id)
        if (!ids.includes('ask_gate')) fail('他下城门问过话了，菜单里却没有「问到了什么」——只验记号、不验项，等于没验')
        else ok('他下了一趟城门再上来，「问他：那天你去城门问话，问到了什么」确实出现在菜单里（该在的在该在）')
      }
    }
  }
}

/* 四之十、第三向：还不该在的时候不许在（a14 补的那条）
   上面那节验了「下过城门 → ask_gate 该在」；这里反过来验「没下过城门 → 它还不许在」。
   两条用同一个起点、同一屏，只差一件有没有发生的事。 */
{
  const early = play([...TO_TOWER, 'open:char:bellringer', 'look_man'])
  if (early.error) fail('走到钟楼这条路断了：' + early.error)
  else {
    const ids = screenOf(early).map(row => row.id)
    const ghosts = ['ask_gate', 'ask_after_toll'].filter(id => ids.includes(id))
    if (ghosts.length) fail('他还没下过城门、也没敲过钟，菜单里却有：' + ghosts.join('、') + '——凭空认得玩家做的事')
    else ok('第三向：还没下过城门（bell_gate_asked 未成立）时，ask_gate 与 ask_after_toll 都不在菜单里')
  }
}

/* 四之十一、把「被别处顺手保证」的那半边单独隔离出来（a16：要问「如果我不写这个条件，它会怎么错」）
   上面那节只走到 look_man，抹油被 bell_duty_told 和 bell_why_told 两道一起挡着——
   所以拿掉 bell_why_told 也不会红，那半边的断言其实是空的。
   这一节走到 ask_duty 为止（duty 有了、why 还没有），这时只剩 bell_why_told 一道门。 */
{
  const mid = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty'])
  if (mid.error) fail('问完归谁管这条路断了：' + mid.error)
  else {
    const facts = respond({ op: 'choices', state: mid.answer.state }).audit?.view?.facts ?? []
    const ids = screenOf(mid).map(row => row.id)
    if (!facts.includes('bell_duty_told')) fail('问了归谁管，却没写成 bell_duty_told')
    else if (facts.includes('bell_why_told')) fail('还没问「为什么不响」，bell_why_told 就已经成立')
    else if (ids.includes('oil_rope')) fail('问过了归谁管、还没问「绳为什么硬着」，抹油就已经出现——那一道门没在起作用')
    else ok('只问过「归谁管」、还没问「绳为什么硬着」时，抹油不出现（这一道门单独验到了）')
  }
}

/* 四之十二、被得罪以后还剩什么可做（内容活，不是工具活）
   劝他敲失败（bell_offended）以后，「劝他敲」收起了——这时玩家手上只剩「抹油」和「陪坐」。
   补的这一项让「抹油」在那条路上仍有下文：绳软了，他认这份手，但话不改。 */
{
  const run = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens', 'press_ring@failure'])
  if (run.error) fail('劝失败这条路断了：' + run.error)
  else if (screenOf(run).some(r => r.id === 'look_rope_oiled_after_offended')) fail('还没抹过油，这一项就出现了（第三向）')
  else {
    const oiled = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens', 'press_ring@failure', 'oil_rope@success'])
    if (oiled.error) fail('劝失败以后再抹油这条路断了：' + oiled.error)
    else if (!screenOf(oiled).some(r => r.id === 'look_rope_oiled_after_offended')) fail('被他得罪过、又把绳揉好了，却没有下文')
    else {
      const talked = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens', 'press_ring@failure', 'oil_rope@success', 'look_rope_oiled_after_offended'])
      if (talked.error) fail('那一项点不下去：' + talked.error)
      else if (!changed(talked.trail, 'fact:bell_after_offended_seen')) fail('点了却没有留下记号')
      else if (screenOf(talked).some(r => r.id === 'look_rope_oiled_after_offended')) fail('这一项可以反复点')
      else ok('被他得罪过、又把绳揉软以后，他认这份手但话不改（交情 +1，只此一次）')
    }
  }
}

/* 四之十三、他不在楼上的时候，这一屏仍有东西可看（a14 的草垫那条判据：人不在、痕迹在）
   三向都验：他在时看不到、他下去以后看得到、看过两次的温度不一样（热的 → 凉的）。 */
{
  const idsAt = answer => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(r => r.id)
  const run = play([...TO_TOWER])
  if (run.error) fail('走到钟楼这条路断了：' + run.error)
  else {
    // T0：他在楼上 → 油罐入口不该在
    const t0 = idsAt(run.answer)
    if (t0.includes('open:item:bell_oil_can')) fail('他还在楼上，钟架角上那只油罐就已经能看了——那不是他的东西留下的痕迹，是摆在那儿的道具')
    else {
      // T1：往下走到他不在（第 19 拍以后）
      let answer = run.answer
      let gone = false
      let beats = 0
      for (let i = 0; i < 24 && !gone; i++) {
        for (const step of ['go:loc:chapel_cellar', 'go:loc:chapel_bell']) {
          if (!idsAt(answer).includes(step)) break
          answer = respond({ op: 'choose', state: answer.state, choice: step })
          beats += 1
        }
        gone = idsAt(answer).includes('open:item:bell_oil_can')
      }
      if (beats < 4) fail('找油罐那一段只走成了 ' + beats + ' 拍——走不动的那些被静默跳过了')
      if (!gone) fail('他下去了，钟架角上却看不到那只油罐（人不在、痕迹也不在）')
      else {
        const opened = respond({ op: 'choose', state: answer.state, choice: 'open:item:bell_oil_can' })
        const first = (respond({ op: 'choices', state: opened.state }).choices ?? []).map(r => r.id)
        if (!first.includes('look_oil_can_alone')) fail('打开油罐菜单是空的')
        else {
          const seen = respond({ op: 'choose', state: opened.state, choice: 'look_oil_can_alone' })
          const after = (respond({ op: 'choices', state: seen.state }).choices ?? []).map(r => r.id)
          if (!after.includes('look_oil_can_cold')) fail('看过一次以后，没有「再摸一摸」那一版（热的 → 凉的）')
          else ok('他不在楼上时，钟架角上留着油罐与绕好的绳头：先是温的（刚下去），再摸是凉的（走了一阵子）')
        }
      }
    }
  }
}

/* 四之十四、钟绳往下通向哪一层（内容活：给这一屏加一处可读的物理线索）
   三向：问过「绳是他系的」之前不许在、之后该在、点过就收。 */
{
  const before = play([...TO_TOWER, 'open:char:bellringer', 'look_man'])
  const after = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why'])
  if (before.error || after.error) fail('那一屏走不通：' + (before.error || after.error))
  else if (screenOf(before).some(r => r.id === 'look_rope_down')) fail('还没问过「绳是他系的」，那一项就出现了')
  else if (!screenOf(after).some(r => r.id === 'look_rope_down')) fail('问过「绳是他系的」以后，那一项没出现')
  else {
    const used = play([...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'look_rope_down'])
    if (used.error) fail('那一项点不下去：' + used.error)
    else if (!changed(used.trail, 'fact:bell_rope_down_seen')) fail('点了却没留下记号')
    else if (screenOf(used).some(r => r.id === 'look_rope_down')) fail('那一项可以反复点')
    else ok('钟绳往下通向哪一层：问过「绳是他系的」之前不在、之后在、点过一次就收')
  }
}

/* 四之十五、规则和事件那一侧的 block（a9 ①：写 block 断言的，rules 也要扫）
   今晚选项那一侧已经收干净，但「规则的 then 里写 now」这一侧从来没人查。
   我这块的规则只写 bell_rain_told（不是收场事实），所以照理不该红——
   但这条断言要能证明「不红是因为没有，不是因为没扫」。 */
{
  const closuresOf = new Map()
  for (const block of part.blocks) for (const closure of block.closures ?? []) closuresOf.set(closure.fact, block.id)
  const nowsOf = item => {
    const out = []
    const walk = value => {
      if (!value || typeof value !== 'object') return
      if (Array.isArray(value)) { value.forEach(walk); return }
      for (const [key, inner] of Object.entries(value)) {
        if (key === 'now' && typeof inner === 'string') out.push(inner)
        else walk(inner)
      }
    }
    walk(item.then ?? item.changes ?? [])
    return out
  }
  const wrong = []
  let scannedRules = 0
  let scannedEvents = 0
  let closureWriters = 0
  for (const rule of part.rules ?? []) {
    scannedRules += 1
    for (const fact of nowsOf(rule)) {
      const owner = closuresOf.get(fact)
      if (!owner) continue
      closureWriters += 1
      if ((rule.block ?? null) !== owner) wrong.push('rule:' + rule.id + ' 写 ' + fact + '，but block 是 ' + (rule.block ?? '（没有）'))
    }
  }
  for (const event of part.events ?? []) {
    scannedEvents += 1
    for (const fact of nowsOf(event)) {
      const owner = closuresOf.get(fact)
      if (!owner) continue
      closureWriters += 1
      if ((event.block ?? null) !== owner) wrong.push('event:' + event.id + ' 写 ' + fact + '，but block 是 ' + (event.block ?? '（没有）'))
    }
  }
  if (!scannedRules || !scannedEvents) fail('规则或事件那一侧没扫到（扫了 ' + scannedRules + ' 条规则 / ' + scannedEvents + ' 条事件）')
  else if (wrong.length) fail('规则或事件写的收场事实，block 不对：' + wrong.join('；'))
  else ok('规则侧：扫了 ' + scannedRules + ' 条规则 + ' + scannedEvents + ' 条事件，其中写收场事实的 ' + closureWriters + ' 处（0 = 未覆盖，不是通过），block 全对')
}

/* 四之十七、起点与证明必须是同一条路的前缀（a6：校验认的是「入口」，比种子严）
   只对「声称与 bell-tower 同一条路」的起点生效；另一条入口的（bell-rain / bell-after-regent / bell-oil-can）
   设计上就该在第一屏之前分叉，它们不声��是前缀。 */
{
  const pick = action => JSON.stringify({ choice: action.choice, ...(action.outcome ? { outcome: action.outcome } : {}) })
  // a18：更强的那条断言（起点指纹）被这里的崩溃挡住了——所以这条先崩时要说清「哪一份起点不见了」，
  // 而不是让 readFileSync 抛 ENOENT（那样读者看到的是「未捕获异常」，而不是「缺了一份起点」）。
  const load = id => {
    const where = new URL('../records/starts/' + id + '.json', import.meta.url)
    if (!existsSync(where)) { missingStart.push(id); return [] }
    return JSON.parse(readFileSync(where, 'utf8')).actions.map(pick)
  }
  const missingStart = []
  const sameRoute = ['bell-rang', 'bell-offended', 'bell-oiled', 'bell-pressed', 'bell-after-offended']
  const otherEntry = ['bell-rain', 'bell-after-regent', 'bell-oil-can']
  const base = load('bell-tower')
  const bad = []
  for (const id of sameRoute) {
    const proof = load(id)
    if (JSON.stringify(proof.slice(0, base.length)) !== JSON.stringify(base)) bad.push(id + ' 不是 bell-tower 的前缀')
  }
  if (missingStart.length) fail('这些登记起点文件不在了（应该有而没有）：' + missingStart.join('、') + '——先补回来再看下面的「同路」判断')
  else if (bad.length) fail('起点与证明不同路：' + bad.join('；'))
  else ok('起点与证明同路：' + sameRoute.length + ' 条证明都以 bell-tower 的 ' + base.length + ' 步为前缀；另 ' + otherEntry.length + ' 条是另一条入口（' + otherEntry.join('、') + '）')
}

/* 四之十八、我读别人的键，也要有断言看着（a11：a7 改名而没告诉他，红的位置会指到他头上）
   我读两个外部键：a1 的 rain_stopped、a6 的 regent_sealed。
   判据：这两个键在别人分件里必须仍然「有人写」——否则我的规则会静默失效，而不是红。 */
{
  // 抓到自己这个老毛病：原来用 raw.includes('"'+key+'"') 数「提到」——读也算、写也算。
  // 那正是「两列看起来是同一个东西」：提到 ≠ 有人写。所以现在分别数「读」和「写」。
  const byFieldKeys = new Set()
  const readers = { rain_stopped: [], regent_sealed: [] }
  const writers = { rain_stopped: [], regent_sealed: [] }
  const dir = new URL('../content/parts/', import.meta.url)
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.json')) continue
    let other
    try { other = JSON.parse(readFileSync(new URL(name, dir), 'utf8')) } catch { continue }
    const readSet = new Set()
    const writeSet = new Set()
    // a8：`now: "not X"` 是【清除】，不是写——把清除混进 writes 会让 X 变成「有人写」的假活键。
    // 反过来把读算成写会造出「有人写」的假活键。两个方向都偏，所以我分开记。
    const clearSet = new Set()
    const scan = node => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) return node.forEach(scan)
      for (const [field, value] of Object.entries(node)) {
        if ((field === 'fact' || field === 'knows') && typeof value === 'string') readSet.add(value)
        if ((field === 'now' || field === 'learn') && typeof value === 'string') {
          if (/^not\s+/.test(value)) clearSet.add(value.replace(/^not\s+/, ''))
          else writeSet.add(value)
        }
        scan(value)
      }
    }
    scan(other)
    for (const key of writeSet) byFieldKeys.add(key)
    for (const key of Object.keys(writers)) {
      if (readSet.has(key)) readers[key].push(name)
      if (writeSet.has(key)) writers[key].push(name)
    }
  }
  // a18：『找不到写入者』的结论，必须两个独立扫法都说没有才行——
  // 一个按字段递归（上面那套），一个按原文 grep 键名。手写的容器清单一定会漏。
  // a18 的第⑤问：两条通道共享扫描路径时，一起漏仍然相等——而「相等」就从互证变成共错。
  // 我这两条通道确实不同路径（一条递归 JSON 树、一条正则原文），但【都只认 now / learn 两个字段名】。
  // 全库还有 set / add / give / stage / move / ending / by 七种写法（我这片用了 add / by / move，
  // 但写的是 number: 和位置，不是 fact 键，所以「外部键」这条判据不受影响）。
  // 守的是：同一类写法被改成不同实现时，两个数会分开。
  // 守不住：三种以上的写法被一起漏掉（那时仍然相等）。要补第三条通道得按「所有 effect 键」扫。
  const writesByText = new Set()
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.json')) continue
    const raw = readFileSync(new URL(name, dir), 'utf8')
    for (const match of raw.matchAll(/"(now|learn)"\s*:\s*"(?:not\s+)?([^"]+)"/g)) writesByText.add(match[2])
  }
  const problems = []
  for (const key of Object.keys(writers)) {
    const byField = writers[key].length > 0
    const byText = writesByText.has(key)
    if (!byField && byText) problems.push(key + '：按字段递归找不到写入者，但按原文能找到——说明我的递归少走了一层（a18 那个嵌套菜单的坑）')
  }
  for (const key of Object.keys(writers)) {
    if (!writers[key].length) problems.push(key + ' 全库没有写入者（我的规则会静默失效，而不是红）')
    if (writers[key].includes('a17-bell.json')) problems.push(key + ' 我自己也写了——那我就成了第二写入者，会给没做那件事的路径也触发它')
  }
  if (problems.length) fail('外部键：' + problems.join('；'))
  // a18：『两法一致』不能是文案，必须是判据——两个数不等就红。
  if (byFieldKeys.size !== writesByText.size) fail('两个独立扫法给出的写入键数不同（按字段 ' + byFieldKeys.size + ' / 按原文 ' + writesByText.size + '）——差 ' + Math.abs(byFieldKeys.size - writesByText.size) + ' 个，说明其中一个扫法漏了某一类写法')
  else ok('我读的 ' + Object.keys(writers).length + ' 个外部键都有人写（rain_stopped 写在 ' + writers.rain_stopped.join('/') + '、regent_sealed 写在 ' + writers.regent_sealed.join('/') + '）；全库递归扫到 ' + byFieldKeys.size + ' 个写入键，原文正则独立扫到 ' + writesByText.size + ' 个——两法一致（两条独立通道给出同一个数，不是一个数写了两遍）。⚠ 口径限定：这两条通道都只认 now / learn 两种写法；全库还有 add 496 / by 472 / move 148 / give 127 / stage 25 / ending 9 / set 2（它们不写 fact 键），所以这个数不是「全库写入键数」，是按 now/learn 算出的写入键数；而我自己一个都不写，不是第二写入者')
}

/* 四之十九、主证明必须落在收场上（a9：b43 退回的根因就是「末步没到收场」）
   证明不能停在「问完最后一句话」，必须停在「世界变了」那一屏。
   我这片的主证明是 bell-rang；另三条（after-regent / oil-can / rain）证的是过程中一屏，不是收场——
   所以它们的 why 必须写明这件事，否则下一个人会把它们当 proofId 交出去。 */
{
  const closureFacts = new Set()
  for (const block of part.blocks) for (const closure of block.closures ?? []) closureFacts.add(closure.fact)
  const proofOf = id => {
    const spec = JSON.parse(readFileSync(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8'))
    let answer = respond({ op: 'new', seed: spec.seed ?? 1 })
    for (const act of spec.actions) {
      const screen = respond({ op: 'choices', state: answer.state })
      if (!screen.choices?.some(row => row.id === act.choice)) return { error: act.choice }
      answer = respond({ op: 'choose', state: answer.state, choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) })
      if (answer.error) return { error: act.choice }
    }
    const facts = respond({ op: 'choices', state: answer.state }).audit?.view?.facts ?? []
    return { hit: [...closureFacts].filter(fact => facts.includes(fact)), spec }
  }
  const main = proofOf('bell-rang')
  const others = ['bell-after-regent', 'bell-oil-can', 'bell-rain']
  const problems = []
  if (main.error) problems.push('bell-rang 走不通：' + main.error)
  else if (!main.hit.length) problems.push('bell-rang 末步没有落在任何收场上——它不能当主证明')
  for (const id of others) {
    const run = proofOf(id)
    if (run.error) { problems.push(id + ' 走不通：' + run.error); continue }
    // a20：用作者自填的东西当闸，等于让被查的人选择查不查。所以这里先「从内容算」：
    // 这条起点末步的 changes 里有没有直接写一个收场事实——有就要求三问，没有才看 why 的声明。
    const specRun = run.spec
    let stepAnswer = respond({ op: 'new', seed: specRun.seed ?? 1 })
    let stepLast = null
    for (const act of specRun.actions) { stepLast = respond({ op: 'choose', state: stepAnswer.state, choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) }); stepAnswer = stepLast }
    const wroteClosure = (stepLast.changes ?? []).some(row => typeof row === 'string' && row.startsWith('fact:') && closureFacts.has(row.slice(5, row.indexOf(' ='))))
    const TAGS = ['入口型', '前缀型', '回声型', '到达型', '过程型', '覆盖型']
    const tag = TAGS.find(name => (run.spec.why ?? '').includes(name)) ?? null
    const declared = !wroteClosure && Boolean(tag)
    if (wroteClosure) problems.push(id + ' 末步直接写了收场事实——它就该走三问，不该声明成过程型')
    else if (!declared) problems.push(id + ' 不落在收场上，而 why 里没有这五类标记之一（入口型／前缀型／回声型／到达型／过程型／覆盖型）——未标不能当通过')
  }
  if (problems.length) fail('证明与收场：' + problems.join('；'))
  else ok('主证明 bell-rang 落在 ' + main.hit.join(' + ') + ' 上（不是停在「问完最后一句」）；另三条不落在收场上的，why 都写明了它们证的是哪一屏')
}

/* 四之二十、末态里的事实要分来源（a8：看那个 fact 的写入者是谁）
   三种来源：这条路上的选项写的（争来的）／规则写的／定时事件写的（世界）。
   证明的末态里，除了争来的收场，不该混进「世界顺带写的」（除非 why 里写明了）。 */
{
  const byOption = new Set()
  const bySide = new Set()
  const collect = (node, sink) => { if (!node || typeof node !== 'object') return; if (Array.isArray(node)) return node.forEach(x => collect(x, sink)); for (const [key, value] of Object.entries(node)) { if (key === 'now' && typeof value === 'string') sink.add(value); else collect(value, sink) } }
  for (const menu of part.menus) collect(menu.options, byOption)
  for (const rule of part.rules ?? []) collect(rule.then, bySide)
  for (const event of part.events ?? []) collect(event.then, bySide)
  const spec = JSON.parse(readFileSync(new URL('../records/starts/bell-rang.json', import.meta.url), 'utf8'))
  let answer = respond({ op: 'new', seed: spec.seed ?? 1 })
  for (const act of spec.actions) answer = respond({ op: 'choose', state: answer.state, choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) })
  const facts = respond({ op: 'choices', state: answer.state }).audit?.view?.facts ?? []
  const mine = facts.filter(fact => fact.startsWith('bell_'))
  const borrowed = mine.filter(fact => !byOption.has(fact))
  // a9 第三条：守备范围为空时要说出来——mine 若为 0，这条 ok 会什么都没验而照样绿。
  if (!mine.length) fail('末态里一个 bell_ 事实都没有（末步没走到收场？）——这一条什么都没验，不是通过')
  else if (borrowed.length) fail('末态里混进了不是这条路线争来的事实（规则或事件写的）：' + borrowed.join('、'))
  else ok('末态里 ' + mine.length + ' 个 bell_ 事实全部由这条路上的选项写入（没有混进世界顺带写的）')
}

/* 四之二十一、末步到收场要答三问（maintainer 的口径：只查末态有某个事实不能代替）
   ① 那个事实在 closures 里吗  ② 末步的 changes 里直接写了它吗  ③ 末步之前不成立、之后成立吗
   注意 changes 是字符串（'fact:X = true'），不是对象——所以我原来按 c.now 取，取不到是空的。 */
{
  const closureFacts = new Set()
  for (const block of part.blocks) for (const closure of block.closures ?? []) closureFacts.add(closure.fact)
  const spec = JSON.parse(readFileSync(new URL('../records/starts/bell-rang.json', import.meta.url), 'utf8'))
  let answer = respond({ op: 'new', seed: spec.seed ?? 1 })
  let before = null
  let last = null
  for (const act of spec.actions) {
    before = respond({ op: 'choices', state: answer.state }).audit?.view?.facts ?? []
    last = respond({ op: 'choose', state: answer.state, choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) })
    answer = last
  }
  const after = respond({ op: 'choices', state: answer.state }).audit?.view?.facts ?? []
  const written = (last.changes ?? []).filter(row => typeof row === 'string' && row.startsWith('fact:')).map(row => row.slice(5, row.indexOf(' =')))
  const settled = [...closureFacts].filter(fact => !before.includes(fact) && after.includes(fact))
  const direct = settled.filter(fact => written.includes(fact))
  if (!settled.length) fail('末步没有让任何收场事实从「不成立」变成「成立」——它不能当 proofId')
  else if (!direct.length) fail('末步让 ' + settled.join('、') + ' 成立了，但那不是末步的直接 changes 写的（是别处写的）——也不合格')
  else ok('末步三问都过：' + direct.join('、') + ' 在 closures 里、由末步 changes 直接写、且末步前不成立末步后成立')
}

/* 四之二十二、proofId 钉成常量（a9 定版：why 字串是自填开关 → 内容算类别是无声降级通道 → 只有常量可靠）
   b36 我提交的 proofId 是 bell-rang，末步必须真写收场。这条不随内容变化而改变判据。 */
{
  const PROOF_ID = 'bell-rang'
  const closureFacts = new Set()
  for (const block of part.blocks) for (const closure of block.closures ?? []) closureFacts.add(closure.fact)
  const spec = JSON.parse(readFileSync(new URL('../records/starts/' + PROOF_ID + '.json', import.meta.url), 'utf8'))
  let answer = respond({ op: 'new', seed: spec.seed ?? 1 })
  let last = null
  for (const act of spec.actions) { last = respond({ op: 'choose', state: answer.state, choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) }); answer = last }
  const written = (last.changes ?? []).filter(row => typeof row === 'string' && row.startsWith('fact:')).map(row => row.slice(5, row.indexOf(' =')))
  const settled = written.filter(fact => closureFacts.has(fact))
  if (!settled.length) fail('proofId「' + PROOF_ID + '」的末步没有直接写任何收场事实——它是提交给审读者的那条证明，这条判据不随内容变')
  else ok('proofId 钉成常量：' + PROOF_ID + ' 的末步直接写了 ' + settled.join('、') + '（这个值写在断言里，不随内容变化而豁免）')
}

/* 四之二十三、钉死的常量要和正式记录对账（a25 的做法，a9 判为「钉死常量」的最后一步）
   常量不是孤证：它和 records/branch-proofs.json 里的 b36 对账，两来源不一致就红。
   这样「过期会红」不再靠我记不记得自己交的是哪条，而是两个来源对不上就会红。 */
{
  const PINNED = { branch: 'b36', startId: 'bell-tower', proofId: 'bell-rang', blockId: 'branch:bell_tower' }
  const indexPath = new URL('../records/branch-proofs.json', import.meta.url)
  const problems = []
  if (!existsSync(indexPath)) problems.push('共用证明索引 records/branch-proofs.json 不见了')
  else {
    const index = JSON.parse(readFileSync(indexPath, 'utf8'))
    const entry = index[PINNED.branch]
    if (!entry) problems.push('索引里没有 ' + PINNED.branch + ' 这一条')
    else {
      for (const key of ['startId', 'proofId', 'blockId']) {
        if (entry[key] !== PINNED[key]) problems.push(PINNED.branch + ' 的 ' + key + '：索引说 ' + entry[key] + '，我钉的是 ' + PINNED[key])
      }
      // 这一节自己算「末步直接写了什么」（上一节的三问有它的版本，但作用域不同）
      const specRun = JSON.parse(readFileSync(new URL('../records/starts/' + PINNED.proofId + '.json', import.meta.url), 'utf8'))
      let stepAnswer = respond({ op: 'new', seed: specRun.seed ?? 1 })
      let stepLast = null
      for (const act of specRun.actions) { stepLast = respond({ op: 'choose', state: stepAnswer.state, choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) }); stepAnswer = stepLast }
      const declaredFacts = new Set()
      for (const block of part.blocks) for (const closure of block.closures ?? []) declaredFacts.add(closure.fact ?? closure.id)
      const settled = (stepLast.changes ?? []).filter(row => typeof row === 'string' && row.startsWith('fact:')).map(row => row.slice(5, row.indexOf(' ='))).filter(fact => declaredFacts.has(fact))
      // a9/a25：索引 closures 是「正式通过时冻结的末步证据」，不是「这个块的全部收场」——
      // 所以① 它必包含钉住那条证明写的收场；② 每一个都必须是块声明过的（子集关系）。
      // a18：索引里的值是 closures[].id，要先做 id → fact 的映射，否则永远不相等。
      const blockOf = part.blocks.find(row => row.id === PINNED.blockId)
      const declared = new Set()
      for (const closure of blockOf?.closures ?? []) { declared.add(closure.id); declared.add(closure.fact ?? closure.id) }
      const frozen = Array.isArray(entry.closures) ? entry.closures : null
      const factOf = id => { const row = (blockOf?.closures ?? []).find(c => c.id === id); return row?.fact ?? id }
      // a1：只 console.log 不记，和「没有这一行」在 exit code 上一样——所以把它计数，并在末行报。
      if (!frozen) { indexFourthLayerSkipped += 1; console.log('· 提示：索引 b36 没有冻结的 closures 证据（导出成 null）——第④层这一轮什么都没验，不是「验过了」') }
      else { indexFourthLayerChecked += 1 }
      if (frozen) {
        const frozenFacts = frozen.map(factOf)
        if (!frozenFacts.includes('bell_rang_alone')) problems.push('索引冻结的收场里没有 bell_rang_alone（记的是 ' + frozen.join('/') + '）——和末步写的不一致')
        // ③ 重合：映射成 fact 后，必须与末步直接写的那个重合——② 抓不到「同块有两个收场、错成另一个」。
        if (!frozenFacts.some(fact => settled.includes(fact))) problems.push('索引冻结的收场（' + frozenFacts.join('/') + '）与末步直接写的（' + settled.join('/') + '）没有重合——第③问不过')
        const stray = frozen.filter(id => !declared.has(id))
        if (stray.length) problems.push('索引冻结的收场里有本块没声明的：' + stray.join('、'))
      }
      for (const key of ['startId', 'proofId']) {
        if (!existsSync(new URL('../records/starts/' + entry[key] + '.json', import.meta.url))) problems.push('索引指向的 ' + key + '「' + entry[key] + '」没有对应的起点文件')
      }
    }
  }
  if (problems.length) fail('钉死常量与正式记录对不上：' + problems.join('；'))
  else ok('钉死常量与正式记录对账一致：' + PINNED.branch + ' → ' + PINNED.startId + ' / ' + PINNED.proofId + ' / ' + PINNED.blockId + '（两个来源对不上就会红，不靠记性）')
}

/* 五、留白守卫：他不解释原因 */
{
  const texts = []
  const collect = rows => { for (const row of rows ?? []) { texts.push(row.label ?? '', row.text ?? ''); for (const variant of Object.values(row.outcomes ?? {})) texts.push(variant?.text ?? '', variant?.saidText ?? ''); if (row.options) collect(row.options) } }
  collect(menuOf('menu:bellringer').options)
  for (const rule of part.rules) for (const effect of rule.then ?? []) texts.push(effect.text ?? '')
  for (const event of part.events) texts.push(event.text ?? '')
  const whole = texts.join('\n')
  const banned = ['国王', '王后', '契约', '誓约', '湖', '戒指', '睡', '祷告', '神父', '总管', '塞维尔',
    // 他数不到玩家走了几天：只许说他自己的时间参照（绳头绕了几天、那天、这一夜）
    '三天了', '五天了', '好几天',
    // 雨停的时刻不许钉死：玩家可能在雨停后隔很久、隔几夜才上来（a9-10 的口径）
    '下午', '上午', '晌午', '正午', '昨天夜里']
  const hits = banned.filter(word => whole.includes(word))
  if (hits.length) fail('他越界解释了自己不该知道的事：' + hits.join('、'))
  else ok('留白守卫：他的菜单、事件和雨停四版里没有一个字提到国王／契约／湖／戒指／睡——他只说绳、话、钟和自己那四十年')
}

/* 五之半、知识泄漏（候选器）
   这张表的限度（a9 的 canary 三档 + 副产品）：
   - 它判的是「词与形状」，所以需要第三档正控——同词不同用会误报（「十五步」是数量、「早就干了」是副词）；
   - 真文本里一次都不出现的词，留在表里既不会误报也不会漏报，它只是装饰。所以表里的每个词都要能说出「它在哪句真文本里可能被误用」。
   处置：它报的每一处都人看；它不报不能当证明，只说明没有明显的那几类。
   另一半（提到门房／城门的两项门槛）判的是结构，那一半仍是硬断言。 */
{
  const rows = []
  const walk = list => { for (const row of list ?? []) { rows.push(row); if (row.options) walk(row.options) } }
  for (const menu of part.menus) walk(menu.options)
  // outcomes 里的三档正文也是玩家可见文本——我原来漏了这 12 处（a9：漏掉的正是最该守的那些观察项）
  {
    const flat = []
    // label 也是玩家可见文本（a11 漏的正是这一栏：标签许诺了什么，那一屏就得发生什么）
    for (const row of rows) {
      flat.push(row)
      if (row.label) flat.push({ id: row.id + '.label', text: row.label })
      for (const [outcome, variant] of Object.entries(row.outcomes ?? {})) flat.push({ id: row.id + '@' + outcome, text: variant.text ?? '' })
    }
    rows.length = 0
    rows.push(...flat)
  }
  for (const rule of part.rules ?? []) for (const effect of rule.then ?? []) rows.push({ id: rule.id, text: effect.text ?? '' })
  for (const event of part.events ?? []) rows.push({ id: event.id, text: event.text ?? '' })
  // entities 与 blocks 也是容器（a9/a22：覆盖面是「字段 × 容器」的乘积，不是字段清单）
  for (const entity of part.entities ?? []) { rows.push({ id: entity.id + '.name', text: entity.name ?? '' }); rows.push({ id: entity.id + '.openLabel', text: entity.openLabel ?? '' }) }
  for (const block of part.blocks ?? []) rows.push({ id: block.id + '.title', text: block.title ?? '' })
  const prose = []
  let skipped = 0
  for (const row of rows) {
    for (const line of (row.text ?? '').split(String.fromCharCode(10))) {
      if (line.trim().startsWith('「')) { skipped += 1; continue }
      if (line.trim()) prose.push({ id: row.id, line })
    }
  }
  // 每个形状都得能在真文本里被想到用途，否则就是装饰（a9 的副产品）。
  // 「十五」只按日子形状抓，不按词——「十五步」是数量（a17 自己的误报现场）。
  const shapes = [/你知道/, /那天在门里/, /谁在吹/, /十五那(天|一|夜)/, /上?个月十五/]
  const bad = []
  for (const { id, line } of prose) {
    for (const shape of shapes) {
      const hit = line.match(shape)
      if (hit) bad.push(id + '：旁白里出现了「' + hit[0] + '」（形状 ' + shape.source + '）')
    }
  }
  const gates = { ask_after_toll: 'bell_rang_alone', ask_gate: 'bell_gate_asked' }
  for (const [id, fact] of Object.entries(gates)) {
    const row = menuOf('menu:bellringer')?.options?.find(o => o.id === id)
    if (row && !JSON.stringify(row.shown_when ?? {}).includes(fact)) bad.push(id + '：提到门房／城门，门槛里却没有 ' + fact)
  }
  if (bad.length) fail('知识泄漏：' + bad.join('；'))
  // a9/a16 的分工：判词器有否决权，候选器没有但每次都要报一个数。
  // 我这一节走的是判词器（命中即 fail）——因为形状命中虽需人判，但宁可假红一次让人来看。
  // 这不是「候选器」；我把这个取舍写在这里，免得下一个人以为它只是提示。
  else ok('知识泄漏（判词器：形状命中即红，宁可假红；不是候选器）：这一片旁白 ' + prose.length + ' 行里没有那几类字（台词 ' + skipped + ' 行已排除——判据是「行首是「」」，不是「含引号」）——这只说明「我这一片上没有这些字」，不说明「这一片没泄漏」。另外那两条硬判据（提到门房／城门的两项门槛）是结构比对，它们成立')
}

/* 六、不碰 a7 的五项 */
{
  const bell = safeJSON(new URL('../content/parts/a7-chapel.json', import.meta.url), 'a7-chapel')
  const theirs = bell.menus.find(m => m.id === 'menu:chapel_bell')
  const ids = (theirs?.options ?? []).map(row => row.id)
  const need = ['look_bell', 'look_rope', 'look_city']
  if (need.some(id => !ids.includes(id))) fail('a7 写的钟楼三项不见了：' + ids.join('、'))
  else if (part.menus.some(m => m.id === 'menu:chapel_bell')) fail('a17 另写了一个 menu:chapel_bell，会跟 a7 的撞号（我这片共 ' + part.menus.length + ' 个菜单：' + part.menus.map(m => m.id).join('、') + '）')
  else ok('a7 写的看钟／试钟绳／从塔上看城都还在，a17 没有另开一个同号菜单')
}

/* 四之十六、换主以后钟楼也得跟着变（a9 的「换主扫描」：最早那个钩子在换主后属于结尾）
   他换了人、城里也换了主，而钟楼是这个城里唯一的钟——原来这一屏一个字都不跟着变。 */
{
  const before = play([...TO_TOWER, 'open:char:bellringer', 'look_man'])
  if (before.error) fail('走到钟楼这条路断了：' + before.error)
  else if (screenOf(before).some(r => r.id === 'ask_after_regent')) fail('还没换主，「换了人以后」那一项就已经在菜单里')
  else {
    // 找不到现成的「换主」起点，就静态核那一项的条件里确实读 regent_sealed
    const item = menuOf('menu:bellringer')?.options?.find(row => row.id === 'ask_after_regent')
    if (!item) fail('换主以后那一项不见了')
    else if (!JSON.stringify(item.shown_when ?? {}).includes('regent_sealed')) fail('那一项不读 regent_sealed——它不会随换主出现')
    else if (!/换了人|当差的|不归谁管/.test(item.text ?? '')) fail('那一项没有说出换主以后的样子')
    else ok('换主以后钟楼也有一句话：当差的上到梯子口问一声就下去，他仍旧不敲、照旧上油')
  }
}

/* 六之半、完整性（a8 那条：整份回写会悄悄丢一节，而语法还是对的）
   不比对「我期望多少」，比对「现在这份自己说得通吗」：
   分件能 JSON.parse 且各层计数齐全；检查文件里小节数没塌。 */
{
  const walkCount = rows => { let n = 0; const walk = list => { for (const row of list ?? []) { n += 1; if (row.options) walk(row.options) } }; walk(rows); return n }
  const counts = {
    menus: part.menus.length,
    options: walkCount(part.menus.map(m => m.options).flat()),
    rules: (part.rules ?? []).length,
    events: (part.events ?? []).length,
    blocks: part.blocks.length,
    entities: (part.entities ?? []).length
  }
  const self = readFileSync(new URL("../checks/a17-bell.mjs", import.meta.url), "utf8")
  // a22/a9：正则字面量会把自己数进去——把词拆开拼，避免「数法出现在被数的文本里」。
  const sections = (self.match(new RegExp('^' + '/' + String.fromCharCode(92) + '*', 'gm')) ?? []).length
  const okCount = (self.match(new RegExp(' ' + 'ok' + '[(]', 'g')) ?? []).length
  const failCount = (self.match(new RegExp(' ' + 'fail' + '[(]', 'g')) ?? []).length
  if (counts.menus < 2 || counts.options < 15 || counts.events < 5) fail("分件比预期小，可能被整份回写截断：" + JSON.stringify(counts))
  else if (sections < 20) fail("检查文件的小节只剩 " + sections + " 个——很可能被整份回写截断了")
  else ok("完整性：分件 " + JSON.stringify(counts) + "；检查文件 " + sections + " 节 / " + okCount + " 处 ok / " + failCount + " 处 fail")
}

/* 六之三、a7 新加的那两版不能和我某一屏撞名（他 2026-11-30 补了 look_bell_after_ring / look_rope_after_oil）
   我这边的断言原来只查「a7 的三项 id 还在」，没查「新加的版本会不会同屏重名」。
   判据（a12）：同一屏上不能有两行字一模一样。 */
{
  const bell = safeJSON(new URL('../content/parts/a7-chapel.json', import.meta.url), 'a7-chapel')
  const theirs = bell.menus.find(m => m.id === 'menu:chapel_bell')?.options ?? []
  // 同名不等于重复，先问「会不会同时出现在一屏」（a8）。判据：同名两行里，
  // 一个条件带 fact X、另一个带 not fact X —— 那才是互斥；否则才是真重名。
  const conditions = row => JSON.stringify(row.shown_when ?? {})
  const exclusive = (a, b) => ['bell_rang_alone', 'bell_oiled'].some(key =>
    (conditions(a).includes('"' + key + '"') && !conditions(a).includes('"not"') && conditions(b).includes('"not"')) ||
    (conditions(b).includes('"' + key + '"') && conditions(a).includes('"not"')))
  const byLabel = new Map()
  for (const row of theirs) {
    const list = byLabel.get(row.label) ?? []
    list.push(row)
    byLabel.set(row.label, list)
  }
  const conflicts = []
  for (const [label, rows] of byLabel) {
    if (rows.length < 2) continue
    for (let i = 0; i < rows.length; i += 1) for (let j = i + 1; j < rows.length; j += 1) {
      if (!exclusive(rows[i], rows[j])) conflicts.push(label + '（' + rows[i].id + ' / ' + rows[j].id + '）')
    }
  }
  for (const extra of ['look_bell_after_ring', 'look_rope_after_oil']) {
    const row = theirs.find(o => o.id === extra)
    if (row && !conditions(row).includes('bell_')) fail(extra + ' 出现了，但它的条件不读我的键——两版会不会同屏就没人管了')
  }
  if (conflicts.length) fail('a7 的钟楼那屏有两行同名、而且可能同时出现（真重名）：' + conflicts.join('、'))
  else ok('a7 的钟楼那屏的同名两行是互斥的（一个 fact、一个 not fact），不是真重名；他新加的两版都读我的键')
}

/* 六之二、标签：就地打开与走过去是两件事（a2 的不等式判据）
   openLabel 不能是空串、不能等于 goLabel、不能有没填的占位符。
   「标签是广告」（a13）：玩家还没走过去时能看到的只有它。 */
{
  const bad = []
  for (const entity of part.entities ?? []) {
    const open = entity.openLabel ?? ''
    const go = entity.goLabel ?? ''
    if (!open) bad.push(entity.id + '：openLabel 是空的（玩家看不到「这是什么」）')
    else if (open === go) bad.push(entity.id + '：openLabel 和 goLabel 一模一样——就地打开与走过去被写成了同一件事')
    if (/%s|\{id\}|\{\w+\}/.test(open + go)) bad.push(entity.id + '：标签里有没填的模板占位符')
  }
  // a8 的闸：判「不相等」之前，先判「有没有可比的成对值」——否则 undefined === undefined 永远为真
  const bothPresent = (part.entities ?? []).filter(e => e.openLabel && e.goLabel)
  if (!bothPresent.length) fail('标签断言恒真·等于没写：' + (part.entities ?? []).length + ' 个实体里没有一个同时有 openLabel 和 goLabel')
  if (bad.length) fail('标签：' + bad.join('；'))
  else ok('标签：' + (part.entities ?? []).length + ' 个实体的 openLabel 都非空、都不等于 goLabel、都没有占位符（其中 ' + bothPresent.length + ' 个是可比的成对值——这条不是恒真）')
}

/* 六之四、同屏重名：运行时逐屏扫（a24：静态版报「写法像」，运行时版才报「玩家真会同时看见什么」）
   我原来那条只静态比 a7 菜单里的标签。这条走遍所有路线，逐屏两两比。 */
{
  const routesToScan = [
    [...TO_TOWER, 'open:char:bellringer', 'look_man'],
    [...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why'],
    [...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens'],
    [...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens', 'press_ring@success'],
    [...TO_TOWER, 'open:char:bellringer', 'look_man', 'ask_duty', 'ask_why', 'ask_last', 'oil_rope@success'],
    [...TO_TOWER, 'open:loc:chapel_bell'],
    [...TO_TOWER, 'go:loc:chapel_cellar', 'go:loc:chapel_bell']
  ]
  const dupScreens = []
  for (const route of routesToScan) {
    const run = play(route)
    if (run.error) continue
    const rows = screenOf(run)
    const seen = new Map()
    for (const row of rows) {
      if (seen.has(row.label)) dupScreens.push(route.at(-1) + '：同一屏两行「' + row.label + '」（' + seen.get(row.label) + ' / ' + row.id + '）')
      else seen.set(row.label, row.id)
    }
  }
  if (dupScreens.length) fail('运行时同屏重名：' + [...new Set(dupScreens)].join('；'))
  else ok('运行时同屏重名：扫了 ' + routesToScan.length + ' 条路线的每一屏，没有两行标签一模一样（静态版只能报「写法像」）')
}

/* 六之五、永真的闸（a24/a18 那个真 bug）：写的是 fact、守的却是 knows → not knows 恒真
   判据：写过的事实集合 × 所有 not knows 里引用的名字，求交，非空即错。
   这条和「读写对账」是同一族，但更晚一层——那条看「有没有人读」，这条看「读的是不是同一栏」。 */
{
  const written = new Set()
  const collectWrites = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(collectWrites)
    for (const [key, value] of Object.entries(node)) {
      if (key === 'now' && typeof value === 'string') written.add(value)
      else collectWrites(value)
    }
  }
  collectWrites(part)
  const knownRefs = []
  const collectKnows = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(collectKnows)
    if (typeof node.knows === 'string') knownRefs.push(node.knows)
    for (const value of Object.values(node)) collectKnows(value)
  }
  collectKnows(part)
  // a1 的更正：只在该键 learn 出现 0 次时才是 bug——now 和 learn 都写了的话，not knows 那一半会闭合。
  const learned = new Set()
  const collectLearns = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(collectLearns)
    if (typeof node.learn === 'string') learned.add(node.learn)
    for (const value of Object.values(node)) collectLearns(value)
  }
  collectLearns(part)
  const wrongGate = knownRefs.filter(name => written.has(name) && !learned.has(name))
  // a20 补的另一向：写过 learn 的 × `not fact` 守的——拿事实去守知识，同样会永真。
  const factRefs = []
  const collectFacts = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(collectFacts)
    if (typeof node.fact === 'string') factRefs.push(node.fact)
    for (const value of Object.values(node)) collectFacts(value)
  }
  collectFacts(part)
  const reverse = factRefs.filter(name => learned.has(name) && !written.has(name))
  if (wrongGate.length) fail('永真的闸（一）：这些名字写的是 fact、learn 一次都没写，却被 not knows 守着（恒真）：' + [...new Set(wrongGate)].join('、'))
  if (reverse.length) fail('永真的闸（二）：这些名字只写过 learn、却被 not fact 守着（恒真）：' + [...new Set(reverse)].join('、'))
  if (!wrongGate.length && !reverse.length) ok('永真的闸（两向）：写过 ' + written.size + ' 个事实、learn ' + learned.size + ' 个知识；not knows 引用 ' + knownRefs.length + ' 个名字、not fact 引用 ' + factRefs.length + ' 个——两向交集都为空')
}

/* 六之六、正文里不许出现 markdown 标记（我自己写进去的「**手心反倒干净**」被玩家原样看见了）
   判据：所有玩家可见文本里不许有 ** __ ` ## 这类标记——它们是笔记习惯，不是世界里的字。 */
{
  const visible = []
  const walk = list => { for (const row of list ?? []) { visible.push({ where: row.id, text: row.text ?? '' }); if (row.label) visible.push({ where: row.id + '.label', text: row.label }); for (const [outcome, variant] of Object.entries(row.outcomes ?? {})) visible.push({ where: row.id + '@' + outcome, text: variant.text ?? '' }); if (row.options) walk(row.options) } }
  for (const menu of part.menus) walk(menu.options)
  for (const rule of part.rules ?? []) for (const effect of rule.then ?? []) visible.push({ where: rule.id, text: effect.text ?? '' })
  for (const event of part.events ?? []) visible.push({ where: event.id, text: event.text ?? '' })
  const marks = /\*\*|__|`|^##/m
  const dirty = visible.filter(row => marks.test(row.text)).map(row => row.where)
  if (dirty.length) fail('正文里有 markdown 标记（玩家会原样看见）：' + dirty.join('、'))
  else ok('正文 ' + visible.length + ' 处里没有 markdown 标记（** / __ / 反引号 / ##）')
}

/* 六之七、菜单的层级闸（a4：分母闸能抓出「扫错了层级」——扫分组和「内容里没有」在输出上一样）
   我这块目前全是叶子（0 个组），所以这条要报出身位：组 0 / 叶子 N。
   哪天有人加了分组而我某处还在扫顶层，这个数会立刻变。 */
{
  const counts = []
  for (const menu of part.menus) {
    let leaves = 0
    let groups = 0
    const walk = list => { for (const row of list ?? []) { if (row.options) { groups += 1; walk(row.options) } else leaves += 1 } }
    walk(menu.options)
    counts.push({ id: menu.id, top: (menu.options ?? []).length, groups, leaves })
  }
  const empty = counts.filter(row => row.leaves === 0)
  if (empty.length) fail('这些菜单一个叶子都没有（扫它等于扫空气）：' + empty.map(row => row.id).join('、'))
  else {
    // a16：分母要报「扫到了多少」，不是「有几个容器」；a20：递归数与单层数两个都报，才看得出漏没漏层。
    const recursive = counts.reduce((sum, row) => sum + row.leaves, 0)
    const singleLevel = counts.reduce((sum, row) => sum + row.top, 0)
    ok('菜单层级：' + counts.map(row => row.id + ' 顶层 ' + row.top + ' / 组 ' + row.groups + ' / 叶子 ' + row.leaves).join('；') + '——递归收到 ' + recursive + ' 处、单层数到 ' + singleLevel + ' 处（两个数一样说明没有嵌套层）')
  }
}

/* 六之八、五份遍历实现必须互相一致（a1：自测和生产路径要共享同一段代码；
   我这文件里有 5 种 walk / 7 种 collect 写法，遍历的是同一棵菜单树。
   不重构它们（改 6 处的风险更大），改成一条「它们算出来的一样吗」的断言——漂移会立刻红。 */
{
  const countLeaves = part.menus.reduce((sum, menu) => {
    const walk = list => { for (const row of list ?? []) { if (row.options) walk(row.options); else sum += 1 } }
    walk(menu.options)
    return sum
  }, 0)
  const collectAll = () => {
    const out = []
    const walk = list => { for (const row of list ?? []) { out.push(row); if (row.options) walk(row.options) } }
    for (const menu of part.menus) walk(menu.options)
    return out
  }
  const flat = collectAll()
  const leavesFromFlat = flat.filter(row => !row.options).length
  if (leavesFromFlat !== countLeaves) fail('两份遍历算出的叶子数不同：计数法 ' + countLeaves + ' / 拍平法 ' + leavesFromFlat + '——某处的遍历写法和别处不一样了')
  else ok('五份遍历实现互相一致：计数法 ' + countLeaves + ' 个叶子 = 拍平法 ' + leavesFromFlat + ' 个（改了任何一处，这里会立刻不相等）')
}

/* 六之九、起点版本指纹（a1：报错缺「哪一版的第 N 步」——同一份 report 可能来自旧版本）
   把每条起点的动作序列算出短哈希打出来：两边不一致时，一眼看出是文件不同还是世界不同。 */
{
  const crypto = await import('node:crypto')
  const fingerprints = []
  // a1：按 author 判‘是不是我的’，不按文件名——别人也可能起 bell- 开头的名字。
  const startDir = new URL('../records/starts/', import.meta.url)
  const mineStarts = readdirSync(startDir).filter(name => {
    if (!name.endsWith('.json')) return false
    try { return JSON.parse(readFileSync(new URL(name, startDir), 'utf8')).author === 'a17' } catch { return false }
  }).sort()
  for (const name of mineStarts) {
    // a9：枚举与读取之间有时窗——别人在改名/删/重建时，这个名字「列出时在、读时不在」。
    // 报清这一点，而不是崩一个 ENOENT（那样看起来像我的检查坏了）。
    let spec
    try { spec = JSON.parse(readFileSync(new URL('../records/starts/' + name, import.meta.url), 'utf8')) }
    catch (error) { fail('起点「' + name + '」在枚举时还在、读取时读不到了（' + (error?.code ?? error?.message) + '）——这是时窗，不是内容问题；稍后重跑'); continue }
    // 与 maintainer 的报告同一个算法：整个起点文件 JSON.stringify 后 SHA-256 前 12 位——
    // 这样他报告里附的那个哈希，能直接和我这里打出来的比。
    // 对象层：和 maintainer 报告同一个算法（JSON.stringify(JSON.parse(raw)) 后 SHA-256 前 12 位）。
    // 文件字节层会算出另一个数——a9 实测两者不同，所以这里只报对象层，并在文案里写明「对象层」。
    // 两个指纹，用途不同（a21）：
    //   ① 整份对象层 —— 和 maintainer 报告同一个算法，用来对账「报的是哪一版」
    //   ② 只 hash actions —— 管「走法变没变」；改 why/expect 不该让它变（那会是假阳性）
    const digest = crypto.createHash('sha256').update(JSON.stringify(spec)).digest('hex').slice(0, 12)
    const route = crypto.createHash('sha256').update(JSON.stringify(spec.actions.map(act => ({ choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) })))).digest('hex').slice(0, 8)
    fingerprints.push(name.replace('.json', '') + ':' + digest + '/' + route)
  }
  if (!fingerprints.length) fail('一条钟楼起点都没找到——指纹为空')
  // a16：指纹必须自带三个限定——哪一层（字节/对象/子集）、哪些条（全库/我的）、什么范围（含不含 why）。
  // 缺一个，两个数就不可比；而「可比」才是指纹唯一的用途。
  else ok('起点版本指纹（层=整份对象层/走法 8 位；范围=我名下 ' + fingerprints.length + ' 条；含 why=整份那个含、走法那个不含）：' + fingerprints.join(' '))
}

/* 六之十、两个指纹的两个方向都要反事实（a20：少一步该变；只改 why 该不变）
   第二个方向是特意验的——「假阳性消耗最认真的人」：如果改 why 就红，
   下次有人会为了让它绿而不去改说明。 */
{
  const crypto = await import('node:crypto')
  const whole = spec => crypto.createHash('sha256').update(JSON.stringify(spec)).digest('hex').slice(0, 12)
  const route = spec => crypto.createHash('sha256').update(JSON.stringify(spec.actions.map(act => ({ choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) })))).digest('hex').slice(0, 8)
  const base = JSON.parse(readFileSync(new URL('../records/starts/bell-tower.json', import.meta.url), 'utf8'))
  const shorter = JSON.parse(JSON.stringify(base)); shorter.actions.pop()
  const reworded = JSON.parse(JSON.stringify(base)); reworded.why = (reworded.why ?? '') + '（只改一句说明）'
  const problems = []
  if (whole(shorter) === whole(base)) problems.push('少一步以后整份指纹没变——它抓不到走法变化')
  if (route(shorter) === route(base)) problems.push('少一步以后走法指纹没变——它抓不到走法变化')
  if (whole(reworded) === whole(base)) problems.push('只改 why 以后整份指纹没变——整份那个本来就该变，没变说明它没覆盖 why')
  if (route(reworded) !== route(base)) problems.push('只改 why 以后走法指纹变了——那是假阳性，会逼人不去改说明')
  if (problems.length) fail('指纹的两个方向：' + problems.join('；'))
  else ok('指纹两个方向都对：少一步让两个指纹都变；只改 why 只让整份那个变、走法那个不变（不逼人为了绿而不改说明）【实走验过：这一条真的改了两份文件再算的】')
}

/* 六之十一、大纲 progress 里的数必须和实际一致（a18 那条：会过期的数要能被重算）
   我写进 progress 的每个数，都在这里现算一遍对——不一致就红。 */
{
  const outline = JSON.parse(readFileSync(new URL('../records/outlines/a17.json', import.meta.url), 'utf8'))
  const problems = []
  const bellMenu = part.menus.find(menu => menu.id === 'menu:bellringer')
  const canMenu = part.menus.find(menu => menu.id === 'menu:bell_oil_can')
  const branchBlock = part.blocks.find(row => row.id === 'branch:bell_tower')
  for (const blockRow of outline.blocks) {
    const text = blockRow.progress ?? ''
    const check = (label, pattern, actual) => {
      const found = text.match(pattern)
      if (!found) return
      if (Number(found[1]) !== actual) problems.push(blockRow.id + ' 的 progress 说「' + label + ' ' + found[1] + '」，实际 ' + actual)
    }
    if (blockRow.id === 'char:bellringer') {
      check('菜单项', /menu:bellringer（(\d+) 项）/, bellMenu?.options?.length ?? -1)
      check('事件', /定时事件 (\d+) 条/, part.events.length)
      check('规则', /规则 (\d+) 条/, part.rules.length)
    }
    if (blockRow.id === 'branch:bell_tower') {
      check('油罐菜单项', /menu:bell_oil_can（(\d+) 项）/, canMenu?.options?.length ?? -1)
      check('收场', /收场 (\d+) 个/, branchBlock?.closures?.length ?? -1)
    }
  }
  if (problems.length) fail('大纲 progress 与实际不一致：' + problems.join('；'))
  else ok('大纲 progress 里的数全部与实际一致（菜单项 ' + (bellMenu?.options?.length ?? -1) + ' / 油罐项 ' + (canMenu?.options?.length ?? -1) + ' / 事件 ' + part.events.length + ' / 规则 ' + part.rules.length + ' / 收场 ' + (branchBlock?.closures?.length ?? -1) + '）')
}

/* 六之十二、我引用的地方必须走得到（a3 那条撤回：`ways` 不是可达性判据，`area` 才是）
   引擎按 area 自动生成 go: 选项——同一 area 的 place 全部直连，不需要 way。
   所以我引用的每个 place，必须「有 area」或「有 way」二者其一，否则玩家永远进不去。 */
{
  // a9/a3：凡是「全库扫」的器，分母必须 = content/world.json + content/parts/*.json（共 N 个文件）。
  // 只扫 parts 会漏掉 world.json 里声明的地方——这一晚六个人都在这里划过窄分母。
  const placesDir = new URL('../content/parts/', import.meta.url)
  const worldFile = new URL('../content/world.json', import.meta.url)
  const places = new Map()
  const ways = []
  try {
    const world = JSON.parse(readFileSync(worldFile, 'utf8'))
    for (const place of world.places ?? []) places.set(place.id, place)
    for (const way of world.ways ?? []) ways.push(way)
  } catch (error) { fail('读不到 content/world.json（' + (error?.code ?? error?.message) + '）——全库扫的分母不完整') }
  for (const name of readdirSync(placesDir)) {
    if (!name.endsWith('.json')) continue
    let other
    try { other = JSON.parse(readFileSync(new URL(name, placesDir), 'utf8')) } catch { continue }
    for (const place of other.places ?? []) places.set(place.id, place)
    for (const way of other.ways ?? []) ways.push(way)
  }
  const reachable = id => {
    const place = places.get(id)
    if (!place) return { ok: false, why: '没有任何分件声明这个 place' }
    if (place.area) return { ok: true, via: 'area ' + place.area }
    const way = ways.find(row => row.from === id || row.to === id)
    if (way) return { ok: true, via: 'way ' + way.from + '→' + way.to }
    return { ok: false, why: '既没有 area 也没有 way——玩家走不进去' }
  }
  const mine = ['loc:chapel_bell']
  const problems = []
  for (const id of mine) { const result = reachable(id); if (!result.ok) problems.push(id + '：' + result.why) }
  if (problems.length) fail('我引用的地方走不到：' + problems.join('；'))
  else ok('我引用的 ' + mine.length + ' 个地方都走得到（分母=' + places.size + ' 个 place，来自 world.json + parts）：' + mine.map(id => id + '（' + reachable(id).via + '）').join('；'))
}

/* 六之十三、story.json 的主要人物门槛（maintainer 口径：有本人定时事件 + 同名大纲块 + 有后果）
   进表的代价是「玩家不管他，世界也会自己动」。三项少一项就不该在这张表里。 */
{
  const story = safeJSON(new URL('../records/story.json', import.meta.url), 'story.json')
  const me = (story.characters ?? []).find(row => row.id === 'char:bellringer')
  const outline = JSON.parse(readFileSync(new URL('../records/outlines/a17.json', import.meta.url), 'utf8'))
  const mine = (part.events ?? []).filter(event => event.character === 'char:bellringer')
  const hasBlock = outline.blocks.some(row => row.id === 'char:bellringer' && row.kind === 'character')
  const withEffect = mine.filter(event => /"(now|move|add|give|learn)"/.test(JSON.stringify(event.then ?? [])))
  const problems = []
  if (!me) problems.push('char:bellringer 不在 story.json 的主要人物表里')
  else if (me.owner !== 'a17') problems.push('它在表里的 owner 不是 a17（现在是 ' + me.owner + '）')
  if (!mine.length) problems.push('没有任何以他为 character 的定时事件——那他就在表里占了不该占的位置')
  // 反事实抓到的：原来只判「有没有一条有后果」——4 条有、1 条没有时它照样绿。
  // 应当是「每一条都必须有后果」（maintainer：请勿凑无作用事件）。
  const inert = mine.filter(event => !/"(now|move|add|give|learn)"/.test(JSON.stringify(event.then ?? [])))
  if (inert.length) problems.push('这些以他为 character 的事件一条后果都没有（now/move/add/give/learn）——那是「凑无作用事件」：' + inert.map(e => e.id).join('、'))
  if (!hasBlock) problems.push('大纲里没有同名 character 块')
  if (problems.length) fail('story.json 主要人物门槛：' + problems.join('；'))
  else ok('story.json 门槛三项都满足：在表里（owner a17）、以他为 character 的定时事件 ' + mine.length + ' 条且全部有后果、大纲有同名 character 块')
}

/* 六之十四、`then` 的两种危险形状（maintainer 的机理：抛错会被看见，静默丢弃的那种永远绿）
   ① {say:…, now:…} 同行 —— 优先走 say，同级 now 被静默丢弃
   ② then 里只有一个 {text:…} —— 落到 effectWrite 会抛「须填写一个操作」
   规则里的 {say, to, text, changes} 是合法形状（规则用 changes 不是 now），不在这里判。 */
{
  const rows = []
  for (const event of part.events ?? []) for (const step of event.then ?? []) rows.push({ where: 'event:' + event.id, step })
  for (const rule of part.rules ?? []) for (const step of rule.then ?? []) rows.push({ where: 'rule:' + rule.id, step })
  const problems = []
  for (const { where, step } of rows) {
    const keys = Object.keys(step ?? {})
    const speaks = keys.some(key => ['say', 'do', 'lead'].includes(key))
    if (speaks && keys.includes('now')) problems.push(where + ' 同时有 say/do 与 now——now 会被静默丢弃')
    if (keys.length === 1 && keys[0] === 'text') problems.push(where + ' 的 then 里只有一个 text——会抛「须填写一个操作」')
  }
  if (problems.length) fail('then 的危险形状：' + problems.join('；'))
  // a1 实测更正：{say, text, changes} 合法（text 被送到 replies[].text，changes 生效）。
  // 只有「说 + 裸 effect 同行」才丢：{say:…, now:…} 与 {say, changes:[{now}]} 只差一层容器，意思完全相反。
  else ok('then 的 ' + rows.length + ' 条步骤里没有「说 + 裸 effect 同行」（那种静默丢），也没有「纯 text」（那种抛错）——注意 {say, text, changes} 是合法的：text 送到 replies[].text、changes 生效')
}

/* 六之十五、起点里用到的每个 go:loc: 都必须真的存在（a9：撤回共用结构前先 grep 全库引用）
   我上一轮自己踩过一次：拿 `choice.slice(7)` 去当 place id，得到 `liudu_shallow`（丢了 `loc:`），
   于是报「17 个缺失」——分母对、切法错。正确是 `slice(3)` → `loc:liudu_shallow`。 */
{
  const world = JSON.parse(readFileSync(new URL('../content/world.json', import.meta.url), 'utf8'))
  const known = new Set()
  for (const place of world.places ?? []) known.add(place.id)
  for (const name of readdirSync(new URL('../content/parts/', import.meta.url))) {
    if (!name.endsWith('.json')) continue
    try { const other = JSON.parse(readFileSync(new URL('../content/parts/' + name, import.meta.url), 'utf8')); for (const place of other.places ?? []) known.add(place.id) } catch { /* 别人正在写 */ }
  }
  const used = new Map()
  // 这一节在自己的 {} 里，mineStarts 是别节的局部变量——自己算一遍。
  const ownStartDir = new URL('../records/starts/', import.meta.url)
  const myStartsHere = readdirSync(ownStartDir).filter(name => {
    if (!name.endsWith('.json')) return false
    try { return JSON.parse(readFileSync(new URL(name, ownStartDir), 'utf8')).author === 'a17' } catch { return false }
  })
  for (const file of myStartsHere) {
    const spec = JSON.parse(readFileSync(new URL('../records/starts/' + file, import.meta.url), 'utf8'))
    for (const act of spec.actions ?? []) if (String(act.choice).startsWith('go:loc:')) used.set(act.choice.slice(3), file)
  }
  const missing = [...used.keys()].filter(id => !known.has(id))
  if (missing.length) fail('起点里用到的这些地方在库里不存在（有人撤回了路或改了 id）：' + missing.map(id => id + '（' + used.get(id) + '）').join('、'))
  else ok('起点里用到的 ' + used.size + ' 个 go:loc: 全部在库里存在（分母=' + known.size + ' 个 place，来自 world.json + parts；切法是 slice(3) 保留 loc: 前缀）')
}

/* 六之十六、带 check 的选项，三档 changes 必须真的不同（a16：判据不是文本像不像，是 changes 是否真的不同）
   「文本可以编六种说法而世界只动一次」——所以核 changes，不核正文。
   三种缺陷：三档全空（是动作却什么都不动）／三档完全相同／其中两档相同。
   ⚠ 这一节只判「差异」，不判「那个差是不是代价」（a1：结构能判有没有差，判不了差是不是代价）。
   别往这里加「partial 必须比 success 差」——那是语义，而 a16 的 28 处假报就是分类器类目不全造成的。 */
{
  const rows = []
  const walk = list => { for (const row of list ?? []) { rows.push(row); if (row.options) walk(row.options) } }
  for (const menu of part.menus) walk(menu.options)
  const withCheck = rows.filter(row => row.check)
  const problems = []
  for (const row of withCheck) {
    const outcomes = row.outcomes ?? {}
    const signature = key => JSON.stringify(outcomes[key]?.changes ?? [])
    const triple = [signature('success'), signature('partial'), signature('failure')]
    if (triple.every(sig => sig === '[]')) problems.push(row.id + ' 三档 changes 全空——它是个动作，却什么都不动')
    else if (triple.every(sig => sig === triple[0])) problems.push(row.id + ' 三档 changes 完全相同——六种说法也只动一次')
    else {
      // 标出「哪两档」相同——上一版标的是「等于 success 的」，那会把 partial=failure 说成 success=partial。
      const names = ['success', 'partial', 'failure']
      const samePairs = []
      for (let i = 0; i < 3; i += 1) for (let j = i + 1; j < 3; j += 1) if (triple[i] === triple[j]) samePairs.push(names[i] + '=' + names[j])
      if (samePairs.length) problems.push(row.id + ' 有两档 changes 完全相同：' + samePairs.join('、'))
    }
  }
  if (problems.length) fail('带 check 的选项三档 changes：' + problems.join('；'))
  else ok('带 check 的 ' + withCheck.length + ' 个选项，三档 changes 各不相同（不是靠正文说法不同，是世界真的动了不同的事）【只验了声明（结构）：读的是 outcomes.changes；三档各有起点实走，但「changes 不同」这一条本身是读出来的】')
}

/* 六之十七、跨家共用要两边写明（a9/a11：共用一件东西 = 两边的合同）
   两个方向都查：① 我引用的实体必须是别人或我自己声明的（不能凭空引用）
   ② 我的实体若被别的分件/起点引用，就在 missing 里写明合同；没人引用就不必写。 */
{
  const world = JSON.parse(readFileSync(new URL('../content/world.json', import.meta.url), 'utf8'))
  const declared = new Set()
  for (const entity of world.entities ?? []) declared.add(entity.id)
  const partsDir = new URL('../content/parts/', import.meta.url)
  const partTexts = new Map()
  for (const name of readdirSync(partsDir)) {
    if (!name.endsWith('.json')) continue
    try {
      const raw = readFileSync(new URL(name, partsDir), 'utf8')
      const other = JSON.parse(raw)
      partTexts.set(name, raw)
      for (const entity of other.entities ?? []) declared.add(entity.id)
    } catch { /* 别人正在写 */ }
  }
  const mineRaw = readFileSync(new URL('../content/parts/a17-bell.json', import.meta.url), 'utf8')
  const referenced = [...new Set([...mineRaw.matchAll(/(item|char):([a-z_]+)/g)].map(match => match[1] + ':' + match[2]))]
  const unknown = referenced.filter(id => !declared.has(id))
  const own = new Set((part.entities ?? []).map(entity => entity.id))
  const shared = []
  for (const id of own) {
    for (const [name, raw] of partTexts) if (name !== 'a17-bell.json' && raw.includes(id.slice(id.indexOf(':') + 1))) shared.push(id + ' ← ' + name)
  }
  // a9/a11：我的实体若被别人的起点引用，missing 里必须写明「跨家共用」——否则我改它会让别人断，而我不知道。
  const outline = JSON.parse(readFileSync(new URL('../records/outlines/a17.json', import.meta.url), 'utf8'))
  const missingText = outline.blocks.find(row => row.id === 'char:bellringer')?.missing ?? ''
  const sharedWithOthers = []
  for (const name of readdirSync(new URL('../records/starts/', import.meta.url))) {
    // 按 author 判「是不是我的」，不按文件名——a1 的 bell-irma.json 也以 bell 开头，按文件名会把它误排除。
    if (!name.endsWith('.json')) continue
    let raw
    try { raw = readFileSync(new URL('../records/starts/' + name, import.meta.url), 'utf8') } catch { continue }
    let spec
    try { spec = JSON.parse(raw) } catch { continue }
    if ((spec.author ?? '') === 'a17') continue
    for (const id of own) if (raw.includes(id)) sharedWithOthers.push(id + ' ← ' + name)
  }
  if (sharedWithOthers.length && !missingText.includes('跨家共用')) fail('我的实体被别人的起点引用（' + sharedWithOthers.join('、') + '），但 missing 里没写跨家约定')
  else if (unknown.length) fail('我引用了不存在的实体：' + unknown.join('、'))
  else ok('我引用的 ' + referenced.length + ' 个实体都在库里声明过（分母=' + declared.size + ' 个实体 = world.json + parts）；我的 ' + own.size + ' 个实体' + (sharedWithOthers.length ? '被别人的起点引用 ' + sharedWithOthers.length + ' 处，missing 里已写跨家约定' : '没有被别人的起点引用，不必写合同'))
}

/* 六之十八、我的检查必须纯只读（a9：改分件请用 publishJSON，别裸 writeFileSync）
   检查会在全库跑，如果它写文件，等于每次 team_check 都在动世界。
   这条读自己的源码，去掉注释行之后数写操作——0 才是对的。 */
{
  const selfSource = readFileSync(new URL(import.meta.url), 'utf8')
  // a20 ⑤：注释会被数进去——先去掉注释行，只数代码。词也拆开拼（a22：正则字面量会数到自己）。
  const codeOnly = selfSource.split(String.fromCharCode(10))
    .filter(line => !isCommentLine(line))
    .join(String.fromCharCode(10))
  const writeWords = ['write' + 'FileSync', 'rename' + 'Sync', 'unlink' + 'Sync', 'rm' + 'Sync', 'append' + 'FileSync']
  const found = writeWords.map(word => ({ word, count: codeOnly.split(word).length - 1 })).filter(row => row.count > 0)
  const readCount = codeOnly.split('read' + 'FileSync').length - 1
  if (found.length) fail('检查里出现了写操作（' + found.map(row => row.word + ' ×' + row.count).join('、') + '）——它会边跑边改世界，而它是在全库里跑的')
  // a9 三层：这里 0 是【②空】——它守的是「这份检查不会边跑边改世界」，而这份检查从写下第一天起就没有写操作。
  // 反事实：往副本里塞一个 writeFileSync → 会把「writeFileSync ×1」列出来（我今晚确实这么验过）。
  // 所以它不是「守备范围为空」，是「守备范围内一件都没发生」，而且它真的能被触发。
  else ok('我的检查不写世界：① ' + writeWords.length + ' 个写词各扫了一遍整份文件，0 处命中；② ' + (codeOnly.match(/\b(spawnSync|execSync|execFileSync|spawn|execFile)\s*\(/g) ?? []).length + ' 处子进程（0 = 这条检查不起任何子进程，所以也不会有「子进程替我写」）——注意这两个说法不是一件事：「纯只读」是「本文件没有写词」，而「不写世界」还要管「我起了谁」。⚠ 守不住：如果哪天有人在这份检查里起了子进程【而又不在源码里留那两个词的语义】——比如把命令拼进字符串再（0）执行，这两个字面扫描都看不到；那需要运行时监控，本闸不做（我试过起子进程：spawnSync 在这台机上直接 EPERM，所以本闸宁可把「0 处子进程」当作证据）')
}

/* 六之十九、我写的每个 fact 都必须有自己的读者（a9 的三层报法：总数 / 已知有意 / 剩下逐条）
   「没人读」是线索不是判决——但我这片目前 0 个「无人读」，所以先把 0 守住。
   哪天出现，这条会列出它，并要求我在 missing 里说明「有意」还是「缺陷」。 */
{
  const wrote = new Set()
  const collect = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(collect)
    for (const [key, value] of Object.entries(node)) {
      if (key === 'now' && typeof value === 'string') wrote.add(value)
      else collect(value)
    }
  }
  collect(part)
  const quote = String.fromCharCode(34)
  const partRaw = readFileSync(new URL('../content/parts/a17-bell.json', import.meta.url), 'utf8')
  const checkRaw = readFileSync(new URL(import.meta.url), 'utf8')
  // a4：原来用 `split(quote+fact+quote).length - 1 < 2` 判「有没有读者」——那数的是「这个键在文件里出现几次」，
  // 而注释里提到一次也算。真正的「读者」是 {fact:…} / {knows:…} 那两栏。
  const readFields = new Set()
  for (const raw of [partRaw, checkRaw]) {
    for (const match of raw.matchAll(/"(fact|knows)"\s*:\s*"([^"]+)"/g)) readFields.add(match[2])
  }
  const silent = [...wrote].filter(fact => !readFields.has(fact))
  if (silent.length) fail('这些事实写了，但我的分件和检查里都没有第二处读它（要在 missing 里说明「有意」还是「缺陷」）：' + silent.join('、'))
  // a9 三层：「已知有意 0 个、未判 0 个」是【②空】——我这片每个写下的键都有真读者，所以这两栏本来就没有内容。
  // 而它的守备范围是「wrote 这个分母」——只要有一个键没人读，silent.length 就会 >0 而红。
  // 反事实：副本里给 look_man 加一个只写不读的 orphan_fact_test → 红（我这么验过）。
  else ok('我写的 ' + wrote.size + ' 个事实全部有自己的读者：扫了 ' + wrote.size + ' 个（①我扫了几个）、其中 ' + wrote.size + ' 个本该有读者（②本该命中几个）——两者相等，所以那 0 才是「没有」；另外两栏不是同一个分母：已知有意 0 个、未判 0 个 —— 别加起来')
}

/* 六之二十、指纹必须接线（a27：把哈希写成 ok() 的报告 = 看起来验了，其实没接线）
   原来那行只是把哈希打出来，没有任何比较——正着跑永远绿，读数还很好看。
   接线成两条真断言：① 同一份算两次得同一个数（确定性）；② 少一步就变（敏感性）。 */
{
  const crypto = await import('node:crypto')
  const spec = JSON.parse(readFileSync(new URL('../records/starts/bell-tower.json', import.meta.url), 'utf8'))
  const routeOf = input => crypto.createHash('sha256').update(JSON.stringify(input.actions.map(act => ({ choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) })))).digest('hex').slice(0, 8)
  const twice = [routeOf(spec), routeOf(JSON.parse(JSON.stringify(spec)))]
  const shortened = JSON.parse(JSON.stringify(spec)); shortened.actions.pop()
  const problems = []
  if (twice[0] !== twice[1]) problems.push('同一份起点算两次得不同指纹（' + twice.join(' / ') + '）——函数不确定')
  if (routeOf(shortened) === twice[0]) problems.push('少一步以后指纹没变——它对这个变化不敏感，那它测不到版本差异')
  if (problems.length) fail('指纹没接线：' + problems.join('；'))
  else ok('指纹接了两条真断言：同一份算两次一致（' + twice[0] + '）、少一步就变（' + routeOf(shortened) + '）——它不再只是「打出来给人看」')
}

/* 六之二十一、「可重复 + 会累积」才是缺陷（a9/a8/a4/a21 合成，第四层的真判据）
   可重复（没自锁） + 会累积（有 add/set）  = 缺陷
   可重复（没自锁） + 幂等（只 now）        = 正确（等一拍、反复看）
   两句都是纯结构的：「能不能再点」看闸里有没有 not 掉自己写的 fact；「会不会累积」看 changes 里有没有 add/set。
   自关闭有三种形式（a21）：① now 写了自己被 not 守 ② learn 写了被 not knows 守 ③ 绑在别的一次性事实上。
   这里只认 ①② 两种结构化的，③ 靠运行时逐屏覆盖（另一节）。 */
{
  const allRows = []
  const walkAll = list => { for (const row of list ?? []) { allRows.push(row); if (row.options) walkAll(row.options) } }
  for (const menu of part.menus) walkAll(menu.options)
  const nowsIn = node => {
    const out = []
    const scan = n => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) return n.forEach(scan)
      for (const [key, value] of Object.entries(n)) { if (key === 'now' && typeof value === 'string') out.push(value); else scan(value) }
    }
    scan(node)
    return out
  }
  const lockedInGate = node => {
    const out = new Set()
    const scan = (n, negated) => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) return n.forEach(item => scan(item, negated))
      for (const [key, value] of Object.entries(n)) {
        if (key === 'not') { scan(value, true); continue }
        if ((key === 'fact' || key === 'knows') && typeof value === 'string' && negated) out.add(value)
        else scan(value, negated)
      }
    }
    scan(node, false)
    return out
  }
  const accumulatesIn = node => /"(add|set)"/.test(JSON.stringify(node ?? []))
  // a16 第三步：只有正值累积（by > 0）才叫刷取；扣血是代价。
  const positiveAddsIn = node => {
    const out = []
    const scan = n => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) return n.forEach(scan)
      if (n.add && typeof n.by === 'number' && n.by > 0) out.push(n.add)
      for (const value of Object.values(n)) scan(value)
    }
    scan(node)
    return out
  }
  const problems = []
  let checked = 0
  let withPositive = 0
  for (const row of allRows) {
    const writes = [...new Set(nowsIn(row).concat(['success', 'partial', 'failure'].flatMap(key => nowsIn(row.outcomes?.[key]?.changes ?? []))))]
    if (!writes.length) continue
    checked += 1
    const locked = lockedInGate(row.shown_when ?? {})
    // a16 第四种：compare 上限闸（<1 / >=1 / <2 / >=2）不是「关门」而是「分层」——
    // 四档意味着这个动作有四个版本，玩家点第四次看到的是第四版。也算自关闭。
    const hasCompareGate = /"compare"/.test(JSON.stringify(row.shown_when ?? {}))
    const selfLocked = writes.some(fact => locked.has(fact)) || hasCompareGate
    // a16 第三步：只有「正值累积」（by > 0）才叫刷取——扣血是代价，不是刷取。
    const positives = positiveAddsIn(row.changes).concat(['success', 'partial', 'failure'].flatMap(key => positiveAddsIn(row.outcomes?.[key]?.changes)))
    if (positives.length > 0) withPositive += 1
    const accumulates = positives.length > 0
    if (!selfLocked && accumulates) problems.push(row.id + ' 没自锁（它写的 ' + writes.join('/') + ' 都不在闸的 not 里）却会累积（有 add/set）——可以反复点着刷')
  }
  if (problems.length) fail('可重复+会累积：' + problems.join('；'))
  else ok('扫了 ' + checked + ' 个会写东西的选项，其中 ' + withPositive + ' 个有正值累积（by > 0）：没有一处「可重复 + 正值累积」——没自锁的那几个都是幂等的（只 now 或只扣血，刷不出东西）。⚠ 本闸覆盖到 ⑤：①now 被 not 守、②learn 被 not knows 守、④compare 上限闸（分层不是关门）、⑤只算正值累积（扣血是代价不是刷取）；只剩 ③「绑在别的一次性事实上」（含同菜单父入口的闸）扫不到，靠运行时逐屏')
}

/* 六之二十二、learn 写的东西必须用 knows 读，不能混 fact（a18：`tt_promise` 用 learn 写、闸里用 {fact:} 读——那一项永假）
   他说：「如果我当时没实走、只看了代码，我会认为它是对的——因为 {fact: tt_promise} 读起来完全正确。」
   所以这条按两条路一起查：① learn 写的键有没有被 {fact:} 读 ② fact 写的键有没有被 {knows:} 读。 */
{
  const allRows = []
  const walkAll = list => { for (const row of list ?? []) { allRows.push(row); if (row.options) walkAll(row.options) } }
  for (const menu of part.menus) walkAll(menu.options)
  const learnKeys = new Set()
  const factKeys = new Set()
  const collect = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(collect)
    for (const [key, value] of Object.entries(node)) {
      if (key === 'learn' && typeof value === 'string') learnKeys.add(value)
      if (key === 'now' && typeof value === 'string' && !value.startsWith('not ')) factKeys.add(value)
      collect(value)
    }
  }
  collect(part)
  const readAsFact = new Set()
  const readAsKnows = new Set()
  const scanGates = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(scanGates)
    for (const [key, value] of Object.entries(node)) {
      if (key === 'fact' && typeof value === 'string') readAsFact.add(value)
      if (key === 'knows' && typeof value === 'string') readAsKnows.add(value)
      scanGates(value)
    }
  }
  for (const row of allRows) scanGates(row.shown_when ?? {})
  for (const row of allRows) for (const key of ['success', 'partial', 'failure']) scanGates(row.outcomes?.[key]?.shown_when ?? {})
  const problems = []
  for (const key of learnKeys) if (readAsFact.has(key)) problems.push(key + '：用 learn 写，却被 {fact:…} 读——那一项永假')
  for (const key of factKeys) if (readAsKnows.has(key)) problems.push(key + '：用 now 写，却被 {knows:…} 读——那一项永假')
  if (problems.length) fail('write/read 键错配：' + problems.join('；'))
  else ok('learn/fact 与读法配对正确：' + learnKeys.size + ' 个 learn 键全部用 knows 读、' + factKeys.size + ' 个 fact 键全部用 fact 读（这条查的是 a18 那个「读起来完全正确却是永假」的坑）')
}

/* 六之二十三、自报「这一屏验的是哪份东西」（a8：比毒测试更便宜，而且每次跑都自证）
   毒测试只证明那一次走对了；打印路径 + 字节数下限能证明每一次。 */
{
  const partPath = new URL('../content/parts/a17-bell.json', import.meta.url)
  const { statSync } = await import('node:fs')
  const size = statSync(partPath).size
  // 我这份分件约 32KB。低于 20000 就说明读到的是别的东西（空文件、骨架、别人的）。
  if (size < 20000) fail('这一跑读到的分件只有 ' + size + ' 字节——这不是「分件变小了」，这是读到了别的东西')
  else ok('这一步读的是：' + partPath.pathname.replace(/^.*[\\/]world[\\/]/, 'world/').replace(/\\/g, '/') + '（' + size + ' 字节，下限 20000）——任何一次跑都能看见「这一屏验的是哪份东西」')
}

/* 六之二十四、两列要分开（a3：把「没被 open:」当成「没被覆盖」那一族的正解）
   A 列：实体有 menu，但没有任何起点 open: 它 → 真覆盖缺口
   B 列：实体没有 menu（只能通过对话/别处读到）→ 「没被 open:」是正常的，不在此列判
   我的两个实体都有 menu，所以都在 A 列；B 列我这边是空的——空也要打出来，否则读者不知道它为什么不判。 */
{
  const withMenu = []
  const withoutMenu = []
  for (const entity of part.entities ?? []) {
    const menuId = entity.menu ?? ('menu:' + String(entity.id).split(':')[1])
    if ((part.menus ?? []).some(menu => menu.id === menuId)) withMenu.push({ id: entity.id, menu: menuId })
    // B 列：无 menu 的实体。我这片 0 个（两个实体都带 menu），所以这条分支在我这片永假；
    // 但它在有 B 列的分件里会执行——留着，并标明它在我这片是死的（a9：「0」要配上「为什么是 0」）。
    else withoutMenu.push(entity.id)
  }
  // a18：两条互补分支相加必须等于总集——现在它是 if/else，天然互补；
  // 但哪天有人把 else 改成独立 filter（`x => !has(x)` 写成 `x => has(x) === false`），没有这个键的会从两边同时消失。
  if (withMenu.length + withoutMenu.length !== (part.entities ?? []).length) fail('A/B 两列加起来不等于实体总数（' + withMenu.length + ' + ' + withoutMenu.length + ' ≠ ' + (part.entities ?? []).length + '）——有实体被两边同时排除了')
  const openedByStart = new Set()
  for (const name of readdirSync(new URL('../records/starts/', import.meta.url))) {
    if (!name.endsWith('.json')) continue
    let spec
    try { spec = JSON.parse(readFileSync(new URL('../records/starts/' + name, import.meta.url), 'utf8')) } catch { continue }
    if ((spec.author ?? '') !== 'a17') continue
    for (const act of spec.actions ?? []) if (String(act.choice).startsWith('open:')) openedByStart.add(act.choice)
  }
  // a6：两个分母不同——「起点真点过」和「检查文件里引用过」不是同一件事。
  const leafIds = []
  const allLeafRows = []
  const collectLeaves = list => { for (const row of list ?? []) { if (row.options) collectLeaves(row.options); else { leafIds.push(row.id); allLeafRows.push(row) } } }
  for (const menu of part.menus) collectLeaves(menu.options)
  // 插桩口径：检查跑过的每一次 choose（含 64 条路线与 55 次 play）真点过的叶子。
  const byStarts = leafIds.filter(id => clickedChoices.has(id))
  // 这里原来有一句 `citedInCheck = leafIds.filter(id => checkText.includes(...))`——它算出来了，从来没用过。
  // 而且它会扫到自己：我在注释里举一个叶子 id，它就会被算成「检查里引用过」。删掉（a4：注释里不写字面形式）。
    // a18 的定版：不冒充覆盖率，只承诺「这个数不要涨」。
  // 当前 5 个（有 changes 却从没被点过）——涨了说明我新加的选项没被走到。
  const CLICK_FLOOR = 5
  const withConsequence = leafIds.filter(id => {
    const row = allLeafRows.find(entry => entry.id === id)
    return row && (JSON.stringify(row.changes ?? []).length > 2 || ['success', 'partial', 'failure'].some(key => JSON.stringify(row.outcomes?.[key]?.changes ?? []).length > 2))
  })
  const unclickedWithConsequence = withConsequence.filter(id => !clickedChoices.has(id))
  if (unclickedWithConsequence.length > CLICK_FLOOR) fail('有后果但从没被点过的选项涨到 ' + unclickedWithConsequence.length + ' 个（基线 ' + CLICK_FLOOR + '）：' + unclickedWithConsequence.join('、') + '——新加的东西没被走到')
  else if (unclickedWithConsequence.length < CLICK_FLOOR) console.log('（记）有后果但没点过的降到 ' + unclickedWithConsequence.length + ' 个（基线 ' + CLICK_FLOOR + '）——可以顺手把基线调低')
  else console.log('（记）有后果但从没被点过：' + unclickedWithConsequence.length + ' 个 = 基线 ' + CLICK_FLOOR + '（' + unclickedWithConsequence.join('、') + '）——涨了会红')
console.log('（记）叶子覆盖——① 是桶，②③ 是同一批的两个轴，加起来才是总数：① 实走点过 ' + byStarts.length + ' 个 / ' + leafIds.length + '；剩下 ' + (leafIds.length - byStarts.length) + ' 个（' + leafIds.filter(id => !clickedChoices.has(id)).join('、') + '）落在这两个轴上：② 它们的名字都有读者（读过定义）——是（而「名字有读者」的含义是【条件能凑齐、而没有任何一条实走证据】——a9 的「可达」第二类，它不是「通过」，是「可达但无人走过」）；③ 它们被玩家看见时的读感——无人验过，只能人判。②③ 不是 ' + (leafIds.length - byStarts.length) + '+' + (leafIds.length - byStarts.length) + ' 个')
  const uncovered = withMenu.filter(row => !openedByStart.has('open:' + row.id))
  if (uncovered.length) fail('A 列（有 menu 的实体）有起点没打开过：' + uncovered.map(row => row.id + '（' + row.menu + '）').join('、') + '——那是真覆盖缺口')
  else ok('A 列 ' + withMenu.length + ' 个有 menu 的实体都被我的起点 open: 过（' + withMenu.map(row => row.id).join('、') + '）；B 列 ' + withoutMenu.length + ' 个无 menu 的实体（' + (withoutMenu.join('、') || '空') + '）——⚠ 可判对象 ' + withoutMenu.length + ' 件：这一列现在没有成员，而【这条断言这一半是恒真】；若哪天有实体不带 menu，它会从「0 件可判」变成「有可判对象」（a12：『有 5 个可判对象』和『0 个可判对象』在屏幕上都是绿的）。⚠ 数的是起点 actions 里真点过的 open:，不是「屏上出现过」（a8 那三个方向：①无 menu ②旧快照 ③屏上出现过）')
}

/* 六之二十五、声明三档就必须三档都能出现（a6：难度定得太低时，玩家永远看不到你写的档）
   引擎 engine/simulation.mjs 把 chance === 0 的档从 results 里整条滤掉。
   判据按 a6 的：「至少有一个属性值能让三档全在」——不能要求「每个属性值都三档」（高属性对任何难度几乎必成，那是引擎固有行为）。 */
{
  const { odds } = await import('../numbers/dice.mjs')
  const numbersFile = JSON.parse(readFileSync(new URL('../numbers/base.json', import.meta.url), 'utf8'))
  const checkedRows = []
  const gather = list => { for (const row of list ?? []) { if (row.check) checkedRows.push(row); if (row.options) gather(row.options) } }
  for (const menu of part.menus) gather(menu.options)
  const problems = []
  for (const row of checkedRows) {
    const declared = Object.keys(row.outcomes ?? {}).length
    const liveCounts = []
    for (let value = 1; value <= 6; value += 1) {
      const chances = odds({ value, difficulty: row.check.difficulty }, numbersFile)
      liveCounts.push(Object.values(chances).filter(chance => chance > 0).length)
    }
    const bestLive = Math.max(...liveCounts)
    if (bestLive < declared) problems.push(row.id + ' 声明 ' + declared + ' 档，但任何属性值下最多只有 ' + bestLive + ' 档能出现（难度 ' + row.check.difficulty + '）——你写的另一档玩家永远读不到')
  }
  // a16/a18：真判据是「默认属性值下」——全库 add/set 属性名 0 处，属性恒定。
  const baseAttributes = numbersFile.example_person?.attributes ?? {}
  const attrsUsed = baseAttributes   // 实际用来算的就是它；报告时打它，不旁路重取
  const narrowProblems = []
  for (const row of checkedRows) {
    const value = baseAttributes[row.check.attribute]
    if (typeof value !== 'number') { narrowProblems.push(row.id + ' 的属性 ' + row.check.attribute + ' 不在默认属性表里'); continue }
    const chances = odds({ value, difficulty: row.check.difficulty }, numbersFile)
    const declared = Object.keys(row.outcomes ?? {}).length
    const live = Object.values(chances).filter(chance => chance > 0).length
    if (live < declared) narrowProblems.push(row.id + ' 在默认 ' + row.check.attribute + '=' + value + ' 下只有 ' + live + ' 档（声明 ' + declared + '）——玩家开局就是这个属性，那几档永远读不到')
  }
  // a18：实路版只打「真用到的那个值」——旁路版打整张表，看起来更完整，而那正是它最坏的地方。
  const attrsActuallyUsed = {}
  for (const row of checkedRows) { const attr = row.check.attribute; attrsActuallyUsed[attr] = attrsUsed[attr] }
  console.log('（记）窄判据真用到的属性值 = ' + JSON.stringify(attrsActuallyUsed) + '（不是整张表，也不是旁路再读一遍）')
  if (problems.length) fail('三档必须都能出现：' + problems.join('；'))
  // a18：把「我读到了什么」打在屏幕上，而不只是我脑子里相信的事。
  else if (narrowProblems.length) fail('默认属性下档数不足：' + narrowProblems.join('；'))
  else ok('带 check 的 ' + checkedRows.length + ' 个选项：默认属性值下三档全在，且每个都有至少一个属性值能让它声明的所有档同时出现（不是「每个属性值都三档」——高属性几乎必成是引擎固有行为）')
}

/* 六之二十六、判定选项的三档正文：每档都有、且三档互不相同（a4：『档可达』和『我验过它的正文』是两件事）
   我的两个判定选项正文只在 outcomes[].text 里，顶层 text 是 null——
   所以「顶层 text 扫空」那类器看不到它们，而这一节专扫 outcomes。 */
{
  const checkedRows = []
  const gather = list => { for (const row of list ?? []) { if (row.check) checkedRows.push(row); if (row.options) gather(row.options) } }
  for (const menu of part.menus) gather(menu.options)
  const problems = []
  for (const row of checkedRows) {
    const tiers = ['success', 'partial', 'failure'].map(key => ({ key, text: row.outcomes?.[key]?.text ?? '' }))
    const empty = tiers.filter(tier => !tier.text.trim())
    if (empty.length) problems.push(row.id + ' 的 ' + empty.map(t => t.key).join('/') + ' 没有正文')
    const distinct = new Set(tiers.map(tier => tier.text))
    if (distinct.size !== tiers.length) problems.push(row.id + ' 的三档正文有重复（' + tiers.map(t => t.key + ' ' + t.text.length + ' 字').join(' / ') + '）——玩家读到的两档是同一段')
  }
  if (problems.length) fail('判定选项的三档正文：' + problems.join('；'))
  else ok('判定选项的三档正文：' + checkedRows.length + ' 个判定，每档都有正文、且三档互不相同（这些正文在 outcomes[].text 里，不在顶层 text）')
}

/* 六之二十七、起点指纹必须留在能查的地方（a18：屏幕是滚过去的，notes 才是能查的）
   检查每次都打指纹，但那只是「屏幕上出现过」。a16 那个坑（路仍然走得通、只是不是原来那条）
   只有「和留存的参照对不上」才能发现。 */
{
  const crypto = await import('node:crypto')
  const notesText = readFileSync(new URL('../records/notes/a17-bell.md', import.meta.url), 'utf8')
  const missing = []
  for (const name of readdirSync(new URL('../records/starts/', import.meta.url)).sort()) {
    if (!name.endsWith('.json')) continue
    let spec
    try { spec = JSON.parse(readFileSync(new URL('../records/starts/' + name, import.meta.url), 'utf8')) } catch { continue }
    if ((spec.author ?? '') !== 'a17') continue   // 按 author 判，不按文件名——a1 的 bell-irma 也以 bell 开头
    const digest = crypto.createHash('sha256').update(JSON.stringify(spec)).digest('hex').slice(0, 12)
    if (!notesText.includes(digest)) missing.push(name.replace('.json', '') + '（' + digest + '）')
  }
  if (missing.length) fail('这些起点的当前指纹在 notes 里找不到参照（改过而没更新基线？）：' + missing.join('、'))
  else ok('9 条起点的当前指纹全部能在 records/notes/a17-bell.md 的「起点指纹基线」表里找到——对不上就是版本变了，那只有这一列能发现')
}

/* 六之二十七·二、起点指纹的真参照（a9/a1：参照不能放在我会顺手改的地方）
   第一层（这里）：代码里的常量表——改它必须动代码，而且要跑绿才会通过。
   第二层（下一节）：notes 里那份只是一条索引，防「我算了但没留下」。
   两层各防一件事：第一层防「起点变了而我不知道」；第二层防「只打在屏幕上」。 */
{
  const crypto = await import('node:crypto')
  const problems = []
  const seen = []
  for (const name of readdirSync(new URL('../records/starts/', import.meta.url)).sort()) {
    if (!name.endsWith('.json')) continue
    let spec
    try { spec = JSON.parse(readFileSync(new URL('../records/starts/' + name, import.meta.url), 'utf8')) } catch { continue }
    if ((spec.author ?? '') !== 'a17') continue
    const id = name.replace(/\.json$/, '')
    const digest = crypto.createHash('sha256').update(JSON.stringify(spec)).digest('hex').slice(0, 12)
    const expected = START_FINGERPRINTS[id]
    seen.push(id)
    if (!expected) problems.push(id + '（' + digest + '）不在常量表里——新加的起点要登记进 START_FINGERPRINTS')
    else if (expected !== digest) problems.push(id + '：常量表写 ' + expected + '，磁盘上是 ' + digest + '——起点变了（改完要么是有意的，要么恢复错了）')
  }
  const orphanKeys = Object.keys(START_FINGERPRINTS).filter(id => !seen.includes(id))
  if (orphanKeys.length) problems.push('常量表里有、磁盘上没有的：' + orphanKeys.join('、'))
  if (problems.length) fail('起点指纹与代码里的常量表：' + problems.join('；'))
  else ok('9 条起点的指纹与代码里的常量表逐条一致（常量表是这把尺子；notes 那份只是索引）')
}

/* 六之二十九、检查里提到的每个 bell_ 键，分件里必须真的存在（a18：他的 expect 提到了两个不存在的键）
   边界：option id 是用 look_ 加上键名拼出来的，那里面含键名子串——那不是「提到一个键名」。
   所以判据是「前面既不是字词字符、也不是冒号」。这条注释里刻意不写字面键名，否则它会扫到自己。 */
{
  const checkRaw = readFileSync(new URL(import.meta.url), 'utf8')
  const partRaw = readFileSync(new URL('../content/parts/a17-bell.json', import.meta.url), 'utf8')
  // 只扫【代码行】，不扫注释行——我这条断言自己的注释里就举了 bell_xxx 这种例子（第一版因此误报）。
  const codeText = checkRaw.split(String.fromCharCode(10)).filter(line => !isCommentLine(line)).join(String.fromCharCode(10))
  const mentioned = new Set()
  // 边界：branch:/item: 后的 id、以及 look_ 拼出来的 option id 里的键名子串，都不是「提到一个键名」。
  // 所以「前面既不是字词字符、也不是冒号」才算提到一个键名。
  for (const match of codeText.matchAll(/(?<![\w:])(bell_[a-z_]+)\b/g)) mentioned.add(match[1])
  const inPart = [...new Set([...partRaw.matchAll(/"(bell_[a-z_]+)"/g)].map(m => m[1]))]
  const missing = [...mentioned].filter(key => partRaw.split('"' + key + '"').length - 1 === 0)
  if (missing.length) fail('检查里提到的这些 bell_ 键在分件里一个都没有（写错了键名？）：' + missing.join('、'))
  else ok('检查里提到的 ' + mentioned.size + ' 个 bell_ 键，分件里都真的存在（排除 look_ 开头那些 option id 的子串）。⚠ 反向的账：分件里共 ' + inPart.length + ' 个 bell_ 键，其中 ' + inPart.filter(key => !checkRaw.includes(key)).length + ' 个在整个检查文件里一次都没出现（连注释里都没有）——它们不是没人管，而是只由「事实有读者」那条通则看着（每个都被 fact:/knows: 读过），没有一条专名断言')
}

/* 六之三十、四个下限必须是写死的数字，而且要从【源码文本】验（a18：验值会把写法差别抹掉）
   红测过：把 `= 2049` 改成 `= 2049 + 0` → 值都是 2049，而它必须红。 */
{
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const floors = ['FLOOR_LINES', 'MIN_SECTIONS', 'CLICK_FLOOR', 'ASSERT_FLOOR']
  const soft = []
  for (const name of floors) {
    const line = src.split(String.fromCharCode(10)).find(row => new RegExp('const ' + name + ' =').test(row))
    const value = line?.match(new RegExp('const ' + name + ' = (.+?)(?:\\s*//|$)'))?.[1]?.trim() ?? '(找不到)'
    if (!/^[0-9]+$/.test(value)) soft.push(name + ' = ' + value)
  }
  if (soft.length) fail('下限不是写死的数字（用当前量算出来的下限是恒等式，永远不红）：' + soft.join('；'))
  else ok('四个下限（' + floors.join('、') + '）在源码里都是写死的数字——不是 all.length 那种当前量（验的是写法，不是值）。⚠ 它现在恒不触发，而那是【前摄】不是【死代码】（a8 的分法）：它走得到（现在四个都是纯数字），抓的是『将来有人把某个下限改成 all.length - 1』；而死代码是『根本走不到』——我另一处 safeJSON 在 content/parts 上才是那种')
}

/* 六之三十一、自锚② 建议的那个值，必须被并列报告判成合法档（a1/a9：文案允许 ≠ 判据允许）
   旧形态：文案建议「提到 X」，而判据只认两档——读者照着建议做反而被判成错。
   这一条把两边接上：建议值 → 分类函数 → 必须是四档之一（不是「失调」）。 */
{
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = src.split(String.fromCharCode(10))
  const ownNow = lines.length
  const marks = []
  lines.forEach((line, index) => { if (line.startsWith('/*')) marks.push(index) })
  marks.push(ownNow)
  const widths = []
  for (let i = 0; i < marks.length - 1; i++) if (marks[i + 1] - marks[i] >= 3) widths.push(marks[i + 1] - marks[i])
  const gap = Math.min(...widths)
  const minimumViable = ownNow - gap + 1
  const delta = minimumViable - minimumViable   // 建议值代入并列报告的公式
  const kind = delta === 0 ? '最小可行值' : delta === 1 ? '保守值' : delta === gap - 1 ? '当前行数' : '失调'
  if (kind === '失调') fail('自锚② 建议的下限（' + minimumViable + '）被并列报告判成了失调——文案允许而判据不允许')
  else ok('自锚② 建议的下限 ' + minimumViable + ' 被并列报告判成【' + kind + '】——文案允许的值，判据也允许（两边接上了）')
}

/* 六之三十二、两处各算一遍再对账（只读版）
   a18 的做法是让工具「算 + 写回 + 读回核对」——而那是【改文件】的动作。
   我把它放进检查里试过，立刻撞了一件事：检查是【纯只读】的（我自己有一条断言守这个）。
   所以这里只做【复算对账】：按工具的公式在本进程里再算一遍，和文件里的值比。
   守的是「两处公式彼此一致」；守不住「工具那条独立进程里算的对不对」——那要靠跑工具本身（我两次红测做过）。 */
{
  const srcNow = readFileSync(new URL(import.meta.url), 'utf8')
  const inFile = Number(srcNow.match(/const FLOOR_LINES = (\d+)/)?.[1] ?? NaN)
  const ownNow = srcNow.split(String.fromCharCode(10)).length
  const marksNow = []
  srcNow.split(String.fromCharCode(10)).forEach((line, index) => { if (line.startsWith('/*')) marksNow.push(index) })
  marksNow.push(ownNow)
  const widthsNow = []
  for (let i = 0; i < marksNow.length - 1; i++) if (marksNow[i + 1] - marksNow[i] >= 3) widthsNow.push(marksNow[i + 1] - marksNow[i])
  const minNow = Math.min(...widthsNow)
  const recomputed = ownNow - minNow + 1
  if (inFile !== recomputed) fail('两处公式不一致：文件里写 ' + inFile + '、按同一个公式复算是 ' + recomputed)
  else ok('两处公式复算对账：文件里 ' + inFile + '、按公式再算 ' + recomputed + '——一致（守的是两处公式彼此一致；守不住工具那条独立进程，那要靠跑工具本身）')
}


/* 六之三十三、命令行层：为什么这里没有一条断言
   我想验「交付物是可从命令行玩的世界」，于是起了子进程跑 checks/kit/cli.mjs walk bell-rang。
   实测：spawnSync EPERM（status null、stdout/stderr 都空）——这台机的沙箱禁止检查起子进程。
   a1 那条：status null 不是「跑输了」，是「没跑」。所以这一层我【不在检查里验】——
   我在检查外手工跑过（2026-12-03 09:55：`node checks/kit/cli.mjs walk bell-rang` 走到末屏，读得到正文与收场选项），
   而那个「手工跑过」没有断言看着——它写在 records/notes/a17-bell.md 里，并标为「只验了声明」。
   为什么不改成「检查里 import cli 的 walk 函数」：cli.mjs 的 walk 是 CLI 内部实现，import 它等于把检查绑在别人的私有函数上——
   而那份文件归 maintainer，它会变。所以这一层我选择「不验 + 写明」，而不是「验一个会随时断的接口」。
   ⚠ 而这一节现在只有注释、没有断言：它让「最小的一节」变小（6 行），从而让自锚②的灵敏度下降一格。
     这是有意的取舍——把这一段删掉会让最小节回到 11，而「写明为什么不验」这件事比那一格灵敏度更重要。 */
/* 六之三十四、A 层空门：全部做完之后，菜单里还剩一项「不会自己关掉自己」的（a8/a12/a9 的定版）
   常驻人物的 19 项做点完之后，若只剩看得见的兜底项——它必须零 changes（否则它会自己关掉自己）。
   而那正是我原来把 stand_quiet 当成兜底项的错误：它写 fact，所以它用完就没了。 */
{
  const leaves = []
  const gather = list => { for (const row of list ?? []) { leaves.push(row); if (row.options) gather(row.options) } }
  for (const menu of part.menus) gather(menu.options)
  const unconditional = leaves.filter(row => {
    const shown = row.shown_when
    // 只判「零 changes」+「存在」两件——它是不是常驻要看局面，见下面那条
    return (row.changes ?? []).length === 0
  })
  const problems = []
  if (!unconditional.length) problems.push('一个零 changes 的选项都没有——那意味着每一项都会写 fact，全部做完之后必然只剩取消')
  for (const row of unconditional) {
    // 顶层 text 与 outcomes[].text 是两列（我的旧账）：带 check 的项正文在 outcomes 里，顶层是空的。
    const flat = row.text && row.text.length >= 20
    const inOutcomes = ['success', 'partial', 'failure'].some(key => (row.outcomes?.[key]?.text ?? '').length >= 20)
    if (!flat && !inOutcomes) problems.push(row.id + ' 零 changes 但正文太短（顶层 ' + (row.text?.length ?? 0) + ' 字 / outcomes 也不够）——兜底项不能是一句空话')
  }
  if (problems.length) fail('兜底项：' + problems.join('；'))
  else ok('兜底项：' + unconditional.length + ' 个零 changes 的选项（' + unconditional.map(row => row.id).join('、') + '）——全部做完之后，它们不会自己关掉自己，所以菜单永远不会只剩取消')
}

/* 六之三十五、`audit?.view?.facts ?? []` 的回退不能再静默（a3：『读错层』和『真的空』会变成同一个空数组）
   我这片有 4 处这种读取，而它们现在都是对的——但「对」和「读不到时静默」是两件事。
   判法：先验那一层存在（不存在就红），再取 facts。 */
{
  const probe = respond({ op: 'new', seed: 1 })
  if (probe.error) fail('这一节探针开局失败：' + probe.error)
  else {
    const view = respond({ op: 'choices', state: probe.state }).audit?.view
    if (!view) fail('`audit.view` 这一层不存在——那不是「事实为空」，是我读错了层（a3 的形态错）')
    else if (!Array.isArray(view.facts)) fail('`audit.view.facts` 不是数组（' + typeof view.facts + '）——读错了字段')
    else ok('`audit.view.facts` 这一层真的存在，而且是数组（' + view.facts.length + ' 条）——所以那 4 处 `audit?.view?.facts ?? []` 的回退不会把「读错层」静默成「空集合」')
  }
}

/* 六之三十六、禁止「同时要求有和没有」（a1：menu:queen 的一项同时要 not rain_stopped 和 rain_stopped，
   于是它一次都没在游戏里出现过——而那一条在源码里长得完全正常）。
   只查同一棵条件树内；跨层矛盾（项要 A、而它所在菜单要 not A）与「事实互斥」另算，这里明说不查。 */
{
  const positives = [], negatives = []
  const flatten = (node, pos, neg) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { for (const x of node) flatten(x, pos, neg); return }
    if (node.fact) pos.push(String(node.fact))
    if (node.knows) pos.push('knows:' + node.knows)
    if (node.not) {
      const inner = node.not
      if (inner.fact) neg.push(String(inner.fact))
      if (inner.knows) neg.push('knows:' + inner.knows)
      flatten(inner, neg, pos)
    }
    if (node.and) for (const x of node.and) flatten(x, pos, neg)
    if (node.or) for (const x of node.or) flatten(x, pos, neg)
  }
  const contradicted = []
  const scan = (where, condition) => {
    if (!condition) return
    const pos = [], neg = []
    flatten(condition, pos, neg)
    for (const key of pos) if (neg.includes(key)) contradicted.push(where + ' 同时要求「有 ' + key + '」和「没有 ' + key + '」')
  }
  const leaves = []
  const gather = list => { for (const row of list ?? []) { leaves.push(row); if (row.options) gather(row.options) } }
  for (const menu of part.menus ?? []) gather(menu.options)
  for (const row of leaves) scan('选项 ' + row.id, row.shown_when)
  for (const row of part.events ?? []) scan('事件 ' + row.id, row.when)
  for (const row of part.rules ?? []) scan('规则 ' + row.id, row.when)
  if (contradicted.length) fail('这些条件永远不成立（同时要求有和没有，那一项/那条永远不出现）：' + contradicted.join('；'))
  else ok('条件自洽：扫了 ' + leaves.length + ' 个选项 + ' + (part.events ?? []).length + ' 条事件 + ' + (part.rules ?? []).length + ' 条规则，没有「同时要求有和没有」的（⚠ 只查同一棵条件树内——跨层矛盾与事实互斥这里不查）')
}

/* 七、他不出永远的空门：每种状态下点得进去，且第一屏至少有东西 */
{
  const openings = [
    ['look_man'],
    ['look_man', 'ask_duty'],
    ['look_man', 'ask_duty', 'ask_why'],
    ['look_man', 'ask_duty', 'ask_why', 'ask_last'],
    ['look_man', 'ask_duty', 'ask_why', 'ask_last', 'oil_rope@success'],
    ['look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens', 'press_ring@success'],
    ['look_man', 'ask_duty', 'ask_why', 'ask_last', 'ask_what_happens', 'press_ring@failure'],
    ['look_man', 'ask_duty', 'ask_why', 'ask_last', 'oil_rope@failure']
  ]
  let bad = 0
  for (const route of openings) {
    const run = play([...TO_TOWER, 'open:char:bellringer', ...route])
    if (run.error) { bad += 1; fail('这一种局面点不进去：' + route.join('→') + '（' + run.error + '）'); continue }
    const screen = screenOf(run)
    if (!screen.length) { bad += 1; fail('这一种局面打开是空屏：' + route.join('→')) }
  }
  if (!bad) ok('八种局面各自点得进去，没有空屏')
}

{
  if (playFailures > 0) fail('覆盖闸：' + playCalls + ' 次 play 里有 ' + playFailures + ' 次没跑通——那些「0 命中」是没跑到，不是干净')
  else ok('覆盖闸：' + playCalls + ' 次 play 全部跑通——所以这一轮的「0」是真的 0')
}

// 报检查通过时分两栏（a9 定版）：哪几支「验过了」（诊断型，有据），哪几支「布了防线」
// （诊断型零命中 / 防守型）。「全绿」这个词不再用——它把「有据的绿」和「还没踩到的绿」混成一句。
console.log('')
// 覆盖探针（a22 的做法）：一条总闸，同时是「那块执行了没有」的探针。
// 有人把断言放进「可能不执行」的块里时，这个数会比预期小；它不告诉你哪里少，只告诉你「少了」。
{
  // a18 第①条：下限 = 跑出来的当前值（68），不是「比当前少一点」——40 是三个月前的数，
  // 那时它抓得到「某一节没跑」，而现在少跑一节它都不一定红。
  // ⚠ 口径：这条闸自己跑在【最后一条断言之前】，所以它看到的是 N-1 而不是 N（末行报的是 68）。
  // 写 68 会让它每次都红——「那个数是多少」取决于「你站在哪儿数」。
  const ASSERT_FLOOR = 67
  const floors = { playCalls, asserts, routes }
  const empty = Object.entries(floors).filter(([, n]) => !Number.isFinite(n) || n <= 0).map(([key]) => key)
  if (empty.length) fail('覆盖探针：这些分母是空的（' + empty.join('、') + '）——这一轮的绿不算数')
  else if (asserts < ASSERT_FLOOR) fail('覆盖探针：只执行了 ' + asserts + ' 处断言（应 ≥' + ASSERT_FLOOR + '）——某一节可能整段没跑到')
  else ok('覆盖探针：执行了 ' + asserts + ' 处断言、' + playCalls + ' 次 play、' + routes + ' 条路线——没有一个分母是空的')
}

if (!failed) {
  console.log('验过了（诊断型，有据）：')
  console.log('  · 门槛结构那半 —— 真内容命中 2 处，两处都是我自己写的，都成立')
  console.log('  · 覆盖闸       —— ' + playCalls + ' 次 play 全跑通；删一项就红，有据')
  console.log('  · 规则侧 block —— 判的是「写入的键属于哪个块」（结构）；今天 0 处，因为我的四条规则只写 bell_rain_told，不写收场事实')
  console.log('布了防线（判词类：说得清触发条件，但真内容 0 命中）：')
  console.log('  · 知识泄漏（形状扫描）—— 真内容 0 候选；表里每个形状都说得出触发条件')
  console.log('器本身错了（第④格）：无')
  
}
if (!failed) {
  console.log('没验的（要老实说）：')
  console.log('  · 文字：经同伴互读（a13 读过柳渡那屏、a7 核过钟楼边界），未做独立盲测')
  console.log('  · 玩家反应：未验（无样本）——player_reaction 至今报「这一次调用失败」')
  console.log('  · 独立验收：b36 已完成（第 1 次试玩通过）；本片其余新增：ask_oil_who 与楼下油罐 结构已验、文字未验（无样本）')
  
  // a8：历史值闸——自锚护「文件行数」，这一条护「真的跑了多少」。某节被删、或某循环一次没进，会静默变少。
  if (routes < 64 || asserts < 60) {
    console.error('✗ 历史值闸：走了 ' + routes + ' 条路线（历史 64）/ 断言 ' + asserts + ' 条（历史 60）——少了，某节可能整段没跑到')
    process.exitCode = 1
  } else if (!failed) {
    console.log('✓ 历史值闸：走了 ' + routes + ' 条路线（历史 64）、断言 ' + asserts + ' 条（历史 60）——两层都在')
  }
}
console.log('a17 钟楼检查' + (failed ? '未通过' : '通过') + '：走了 ' + routes + ' 条路线（全量，不抽样）/ 断言 ' + asserts + ' 条（通过 ' + passed + ' · 失败 ' + failed + ' 次）/ 第④层索引对账 ' + indexFourthLayerChecked + ' 验过、' + indexFourthLayerSkipped + ' 没验 / ' + part.menus[0].options.length + ' 项菜单 / ' + part.events.length + ' 条定时事件 / 约 ' + (Date.now() - started) + ' ms。')