/*
 * 【器分型】(a13/a9)：报通过时分两栏——「验过了」与「布了防线」，别用「全绿」这个词。
 *   验过了（诊断型·有据／或结构类零命中——a17：结构类器零命中 = 内容的状态，等下一次内容变化就会响）：
 *     三十二 第三向「还不该在时不许在」／三十六 反事实（拿掉 feel_cart 的前提它必须出现）／
 *     三十九 世界替你走的收场 block／四十 界碑那一屏两项／四十三 刚进去只有 1 项。
 *   布了防线（防守型·说不清触发条件，只说明「我这片没有这些字」）：
 *     留白守卫（界碑以西那批词）。
 *   结构类·零命中·判得动（a16/a21 第三格）：零命中时不说「验过了」，说「判得动」——
 *     分件清单（6=6）／空门（28 入口 0 处）／刚进去 1 项（19 入口 0 处）／标签不等式（15 实体，其中 6 个两个标签都有，fail 分支能被执行）。
 *     识别法：**这条断言的 fail 分支，在这片内容里能不能被执行一次？** 能 → 判得动；不能 → 等于没写。
 * a5 西关外：一条路关上的那一天。
 * 1. 修好车、替她做保拿路引 → 人和车都过界（sang_across_whole）。
 * 2. 车修不好，劝她丢下车先走 → 人过界、车和织机留下（sang_across_alone）。
 * 3. 条子到了、聂五把桌子交给你：放人、写名字、拦下、拿钱四档后果各不相同。
 * 4. 被拦下以后，两枚铜板还能把人送过去；卖织机能换两枚。
 * 5. 劝聂五别收：三档各落一处（不收／压三天／照收）。
 * 6. 玩家一直不回来：第四十八拍绳子立起来，阿桑被拦在碑边。
 *
 * 【三种断言各管一件事】(a9/a23) 非空闸＝这一拍有没有一个字；内容断言＝有没有那句话；计数/形状＝几次、什么形状。
 * 别压成一条——压了以后「读错了地方」和「内容没写」长得一样。
 *
 * 【扫的范围】二十九条断言：① 四个收场与不介入（实走）；② 看桌子四档、劝聂五三档；
 * ③ 老焦第 64 拍走、碑边卖织机、换主摘牌子；④ 雨停入口不许写「昨天夜里」；
 * ⑤ 小满三件事与睡着、三棵树他也会动；⑥ 聂五的账分四档；⑦ 留白守卫（界碑以西/海/上游、小满零引号）；
 * ⑧ 空门守卫（第一层）；⑨ 载入期语法（六个分件的 say 全过解析器）；⑩ 重放我名下 13 条起点。
 */
import { createApi } from '../api.mjs'
import { readFileSync as readSelf, writeSync } from 'node:fs'

// a3：exit 钩子必须注册在**最前面**——中途抛错时，写在末尾的钩子还没注册。
// 平台差异（a3 实测八组，含 20 万行 5.4MB）：文件/TTY(POSIX) 同步、管道(Windows) 同步、管道(POSIX) 异步。
// **我们全队都在 Windows 管道的这一台上，所以「我这儿不丢」不等于「不会丢」。**
// 最好的形态是不用 process.exit()——但它对，理由不是「stdout 一定 flush」，
// 而是「少一条需要我记住的规矩」：exitCode 让进程自然退出，就没有「早退」这个状态。
// a3：任何退出路径都打这一句——assert 抛错、未捕获异常都不会走末行，
// 而 exit 事件是唯一一个「不管怎么退出都会跑」的地方。
process.on('exit', code => {
  if (code !== 0) {
    // a9/a18/a21/a28：兜底六件——①在顶部 ②读的变量也在此之前初始化 ③显式 exitCode=1
    // ④真算红 ⑤自己报数字 + 写「此后各节未执行」 ⑥进「失败原因」那一段
    // ②的解法：用 typeof 探测（而不是直接读 let 声明的变量，那会抛 TDZ）
    process.exitCode = 1
    // ②的解法：包一层 try/catch——`typeof` 对 let 的 TDZ 也会抛（我实测过），所以不能靠 typeof。
    // 这样兜底彻底不依赖声明顺序。
    let counts = ''
    try {
      counts = ' · 断言 ' + (passed + failed) + ' 条（通过 ' + passed + ' · 失败 ' + failed + '）'
    } catch (error) {
      counts = ' · 计数变量还没初始化（这次是「没走到最后」）'
    }
    // a3：说明打到 **stderr**（和栈同一个流），顺序才可控——否则 stdout/stderr 交错不确定，
    // 读者可能先看到我那句、再看到栈，会以为「未通过」是另一件事。
    // writeSync 的理由不是「防丢」，是「不依赖 stdout 的缓冲时机」（a3：少一个假设）。
    writeSync(2, '✗ a5 西关外检查失败（出口码 ' + code + '）· ' + counts + '——**此后各节未执行，不是它们通过了**；上面的 ✗ 都是真的；如果是未捕获异常，**真因是紧跟着的这一段栈**（不是另一件事）——别把这一屏读成通过\n')
  }
})

/* 自锚（a13/a9 定版）：为什么放开头——截断砍的是尾部，锚放末尾会一起被砍掉，于是文件被砍了检查还绿。
 * 为什么用 >= 而不是 ==——正常加内容不误红，被砍必红。
 * 余量会随加断言而变大，所以这里自己重算「最小的一节」，余量 >= 它就在失效时报出建议值（a9 最后一版）。 */
const SELF_LINES = 2338
import { readFileSync, readdirSync } from 'node:fs'

const { respond } = createApi()
let passed = 0, failed = 0
const fail = m => { console.error('✗ ' + m); failed++; process.exitCode = 1 }
const selfRaw = readSelf(new URL(import.meta.url)).toString()
const selfLines = selfRaw.split('\n').length
const selfBytes = Buffer.byteLength(selfRaw, 'utf8')
const ok = m => { passed++; console.log('✓ ' + m) }
// a18：报告不等于断言。只打印分母、没有任何 fail 分支的，用 report——
// 否则「断言 N 条」里混着「我打印了多少行」。
let reported = 0
const report = m => { reported++; console.log('（记） ' + m) }
// 判词的器只打提示、不配 exitCode（a9：误报的守卫挂着红，就会教人忽略红）
const note = m => console.log('· ' + m)
const menu = id => (respond({ op: 'choices', state: id }).choices ?? []).map(row => row.id)
const view = id => respond({ op: 'choices', state: id }).audit.view
const facts = id => view(id).facts
const has = (id, fact) => facts(id).includes(fact)
const knows = (id, thing) => (view(id).knownThings ?? []).includes(thing)

function step (id, choice, outcome) {
  if (!menu(id).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + menu(id).join(', ') }
  const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
  return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
}
function path (id, route) {
  let current = id
  for (const spec of route) {
    const [choice, outcome] = Array.isArray(spec) ? spec : [spec, undefined]
    const next = step(current, choice, outcome)
    if (next.error) return next
    current = next.id
  }
  return { id: current }
}
if (selfLines < SELF_LINES) {
  // a18：行数 < 下限**有两种真因**——真截断，或下限被调高过。两句分开说，别让读者只想到一种。
  const shortBy = SELF_LINES - selfLines
  fail('自锚①：本文件只剩 ' + selfLines + ' 行（应 ≥' + SELF_LINES + '，差 ' + shortBy + ' 行）——' +
    (shortBy <= 12
      ? '**差值很小，更可能是下限过期**（我刚加过内容？把它调到 ' + (selfLines - 9) + ' 附近再跑）'
      : '**差值很大，文件更可能被截断**——先恢复，别急着调下限'))
  // a17 的统一形态：先 console.error 具体原因（fail 已做）、再 console.log 一句「未通过」、
  // 再设 exitCode（fail 已做）、最后 throw。
  // 为什么是 throw（a3/a8/a17 三家独立发现）：exitCode 只设码不停；process.exit 停但会丢缓冲（在某些平台）；
  // **throw 既停、又让进程自然退出**。
  // 而「不用 process.exit」的理由**不是**「stdout 一定 flush」（a3 实测这台机器两种都不丢），
  // 是「少一条需要我记住的规矩」——exitCode 让进程自然退出，就没有「早退」这个状态。
  console.log('✗ a5 西关外检查未通过：自锚①失效（行数低于下限）——出口码 1，别把这一屏读成通过；先看上面那句是「下限过期」还是「文件被截断」')
  throw new Error('自锚失效，后面的断言不再执行')
}
/* 锚仍有效吗：最小的一节自己重算（扫分节标题的间距），余量 >= 它说明锚已悄悄失效 */
const anchorHeads = selfRaw.split('\n').map((l, i) => /^\/\* [一二三四五六七八九十百]+、/.test(l) ? i : -1).filter(i => i >= 0)
/* 最小节的量法（a11 定版）：一个分节标题到下一个标题之间、真的有正文的那一段（间隙 >= 3 行）。
 * 标题紧挨标题的是排版，不是节——不排除它会让 minGap 小到 1~2，锚在完好文件上天天喊失效。 */
const anchorGaps = anchorHeads
  .map((h, k) => (k + 1 < anchorHeads.length ? anchorHeads[k + 1] : selfLines) - h)
  .filter(gap => gap >= 3)
const anchorMinGap = anchorGaps.length ? Math.min(...anchorGaps) : selfLines
const anchorMargin = selfLines - SELF_LINES
ok('自锚①：本文件 ' + selfLines + ' 行 / ' + selfBytes + ' 字节（下限 ' + SELF_LINES + ' 行）')
if (anchorMargin >= anchorMinGap) {
  fail('锚已失效：余量 ' + anchorMargin + ' 行 ≥ 最小的一节 ' + anchorMinGap + ' 行——请把下限提到 ' + (selfLines - anchorMinGap + 1))
} else {
  ok('锚仍有效：余量 ' + anchorMargin + ' 行 < 最小的一节 ' + anchorMinGap + ' 行（行数增长不用调阈值，这条会自己看着）')
}

const atStartOrNull = startId => { const s = fromStart(startId); return s.error ? null : s.id }
// 起点断了要立刻报出来——**不能吞成 null 让后面报别的东西**（a9/a11：catch 把另一个错误当成功收下）
const WEST_ROAD_STATE = (() => {
  const s = fromStart('west-road')
  if (s.error) fail('west-road 这条公共前缀读不到：' + s.error)
  return s.error ? null : s.id
})()
const atWestRoad = WEST_ROAD_STATE
const openChar = (id, who) => {
  let cur = id
  if (menu(cur).includes('open:' + who)) return { id: step(cur, 'open:' + who).id }
  if (menu(cur).includes('go:' + who)) { const walked = step(cur, 'go:' + who); if (walked.error) return walked; cur = walked.id }
  if (menu(cur).includes('open:' + who)) return { id: step(cur, 'open:' + who).id }
  return { error: '到不了 ' + who + '；当时有：' + menu(cur).join(', ') }
}
const backOut2 = id => { let cur = id; for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return cur }
function fromStart (startId) {
  // a3：先确认这个名字在库里有几条近邻，再查文件在不在——Test-Path 只回答「现在在不在」，
  // 不回答「它该不该在」。文件不在时，把近邻一起报出来（改名/删/重建/时窗，四者的报错原来一样）。
  let raw
  try { raw = readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8') }
  catch (error) {
    const dir = new URL('../records/starts/', import.meta.url)
    const all = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''))
    const near = all.filter(n => n.startsWith(startId.slice(0, 4)) || startId.startsWith(n.slice(0, 4))).slice(0, 5)
    return { error: '起点 ' + startId + ' 读不到（' + error.code + '）——库里有 ' + all.length + ' 条，近邻：' + (near.join('、') || '无') + '。**文件不在 ≠ 路走不通**：可能是改名/重建/或枚举与读取之间的时窗' }
  }
  const file = JSON.parse(raw)
  let id = respond({ op: 'new', seed: file.seed }).state
  for (const action of file.actions) {
    const next = step(id, action.choice, action.outcome)
    if (next.error) return next
    id = next.id
  }
  return { id }
}
/* 从剪短的 west-toll（只证到「刚进西关外」）等拍走到「立绳 + 她被拦下」——a24：时间推移不必占一条起点。
 * 九个地方原来各自整跑 49 步，现在都走这里。 */
function atToll () {
  // a22：步数多 ≠ 耗时多——直接用 49 步的起点重放，比「短起点 + 每拍等」便宜（实测 6.5 秒 vs 8.9 秒）
  return fromStart('west-toll')
}
function till (id, fact, limit = 80) {
  let current = id
  let known = facts(current)          // 每拍只多调这一次，之后从 choose 的返回里读
  for (let i = 0; i < limit; i++) {
    if (known.includes(fact)) return { id: current }
    if (menu(current).includes('back')) {
      const back = step(current, 'back')
      if (back.error) return back
      current = back.id
      known = facts(current)
      continue
    }
    const target = menu(current).includes('go:loc:milestone') ? 'go:loc:milestone'
      : menu(current).includes('go:loc:west_road') ? 'go:loc:west_road' : null
    if (!target) return { error: '停住了，等不到 ' + fact + '；当时有：' + menu(current).join(', ') }
    const next = step(current, target)
    if (next.error) return next
    current = next.id
    known = facts(current)
  }
  return { error: '走了 ' + limit + ' 步，' + fact + ' 还没成立' }
}

function meetSang (id) {
  let current = id
  if (menu(current).includes('back')) {
    if (menu(current).includes('open:char:a_sang') || menu(current).includes('go:char:a_sang')) {
      const back = step(current, 'back')
      if (back.error) return back
      current = back.id
    } else return { id: current }
  }
  if (menu(current).includes('go:char:a_sang')) {
    const walk = step(current, 'go:char:a_sang')
    if (walk.error) return walk
    current = walk.id
  }
  if (!menu(current).includes('open:char:a_sang')) return { error: '这一屏找不到阿桑：' + menu(current).join(', ') }
  return step(current, 'open:char:a_sang')
}

/* 提交记录里写死的 proofId —— 常量，不是从内容算的类别，也不是作者自填的 why（a9/a14/a20）。
 * 提交记录：b16 → startId west-road / proofId west-permit-proof；b22 → north-gate / north-quiet-proof。 */
const SUBMITTED_PROOFS = [
  { branch: 'b16', startId: 'west-road', proofId: 'west-permit-proof', closure: 'sang_across_whole', block: 'branch:west_toll' },
  { branch: 'b22', startId: 'north-gate', proofId: 'north-quiet-proof', closure: 'north_quiet', block: 'branch:north_delivery' }
]

/* 纯函数：给定索引和提交记录，挑出「索引里缺的 / 值不对的 / 冻结收场不符的」。
 * 生产代码和自测**共用它**——所以「自测通过」意味着生产路径用的那个函数是对的（a1）。 */
const proofProblems = (index, rows) => {
  const problems = []
  for (const row of rows) {
    const known = index?.[row.branch]
    if (!known) { problems.push({ kind: 'missing', branch: row.branch }); continue }
    if (known.startId !== row.startId || known.proofId !== row.proofId || known.blockId !== row.block) {
      problems.push({ kind: 'mismatch', branch: row.branch, known }); continue
    }
    if (!Array.isArray(known.closures)) { problems.push({ kind: 'no-frozen', branch: row.branch }); continue }
  }
  return problems
}

/* 四十八、九个分母一条总闸（a22）：每个分母都写出来，并逐个断言它非零。
 * 这同时是「那块代码执行了没有」的探针——分母是 0 说明那一块根本没跑。 */
{
  const fs2 = await import('node:fs')
  const mineStarts = fs2.readdirSync(new URL('../records/starts/', import.meta.url)).filter(f => f.endsWith('.json'))
    .map(f => JSON.parse(fs2.readFileSync(new URL(f, new URL('../records/starts/', import.meta.url)), 'utf8')))
    .filter(row => row.author === 'a5')
  const partFiles = fs2.readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.startsWith('a5-') && f.endsWith('.json'))
  const index = JSON.parse(fs2.readFileSync(new URL('../records/branch-proofs.json', import.meta.url), 'utf8'))
  const denominators = [
    ['我名下的登记起点', mineStarts.length],
    ['磁盘上的 a5- 分件', partFiles.length],
    ['索引里的分支条目', Object.keys(index).length],
    ['我的证明条目（b16／b22）', SUBMITTED_PROOFS.filter(row => index[row.branch]).length],
    // 这三个原来是我写死的数——按 a25 那条「小工具输出的位置只能当线索」，写死的分母会和内容脱节。
    // 改成从分件现算：有写入的 fact 数 / learn 数 / not knows 处数。
    ['写过的 fact', (() => {
      const set = new Set()
      const walk = node => {
        if (Array.isArray(node)) { node.forEach(walk); return }
        if (!node || typeof node !== 'object') return
        for (const row of [...(node.changes ?? []), ...(node.then ?? [])]) if (typeof row.now === 'string') set.add(row.now)
        Object.values(node).forEach(walk)
      }
      for (const f of partFiles) walk(JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
      return set.size
    })()],
    ['写过的 learn', (() => {
      const set = new Set()
      const walk = node => {
        if (Array.isArray(node)) { node.forEach(walk); return }
        if (!node || typeof node !== 'object') return
        for (const row of [...(node.changes ?? []), ...(node.then ?? [])]) if (typeof row.learn === 'string') set.add(row.learn)
        Object.values(node).forEach(walk)
      }
      for (const f of partFiles) walk(JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
      return set.size
    })()],
    // a16：分母闸能抓「扫错层级」，前提是分母是「扫到了多少」。所以「容器数」和「扫到的数」要成对出现——
    // 层级一错，扫到的数会掉（比如扫到分组而不是叶子，201 会变成个位数），而容器数永远对。
    (() => {
      let menus = 0, options = 0
      for (const f of partFiles) {
        const j = JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
        menus += (j.menus ?? []).length
        options += (j.menus ?? []).reduce((k, m) => k + (m.options ?? []).length, 0)
      }
      // a16：平均每菜单项数掉到 1 附近就说明「扫到的是分组不是叶子」——给它一个下限
      const perMenu = menus ? options / menus : 0
      if (perMenu < 2) return ['扫到的选项数（**平均每个菜单只有 ' + perMenu.toFixed(1) + ' 项——像扫到了分组而不是叶子**）', 0]
      return ['扫到的选项数（容器 ' + menus + ' 个菜单，平均每个 ' + perMenu.toFixed(1) + ' 项）', options]
    })(),
    ['not knows 处数', (() => {
      let n = 0
      const walk = node => {
        if (Array.isArray(node)) { node.forEach(walk); return }
        if (!node || typeof node !== 'object') return
        if (node.not && typeof node.not.knows === 'string') n++
        Object.values(node).forEach(walk)
      }
      for (const f of partFiles) walk(JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
      return n
    })()]
  ]
  const zero = denominators.filter(([, n]) => !n).map(([k]) => k)
  if (zero.length) fail('分母为 0（那块没执行）：' + zero.join('、'))
  else ok('九个分母：' + denominators.map(([k, n]) => k + ' ' + n).join('／') + '——没有一个为 0')
}

/* 一、修好车、做保、拿路引 */
{
  const start = fromStart('west-permit-proof')
  if (start.error) fail('west-permit-proof 起点断了：' + start.error)
  else if (!has(start.id, 'sang_across_whole')) fail('修车＋路引之后 sang_across_whole 不成立')
  else if (!has(start.id, 'sang_took_cart')) fail('人和车过了界，sang_took_cart 却没写')
  else if (menu(start.id).some(id => id.includes('item:cart'))) fail('车跟着人过了界，还能在界碑这边看见那辆车')
  else ok('修车＋做保＋路引：人和车都过了界，织机还在她车上（sang_across_whole）')
}

/* 二、丢下车先走 */
{
  const start = fromStart('west-road')
  const go = start.error ? start : path(start.id, ['open:char:a_sang', 'look_sang', 'ask_sang_go', 'ask_sang_cart', 'tell_sang_go'])
  if (go.error) fail('丢下车那条断了：' + go.error)
  else if (!has(go.id, 'sang_across_alone')) fail('劝她丢下车先走，没有写 sang_across_alone')
  else if (menu(go.id).some(id => id.includes('char:a_sang'))) fail('她过界了，菜单里还找得到她')
  else if (!has(go.id, 'cart_fixed') && !menu(go.id).some(id => id.includes('item:cart'))) fail('车没修，却在西关外看不见那辆车了')
  else ok('劝她丢下车先走：人过了界，车和织机留在西关·驿道（sang_across_alone）')
}

/* 三、聂五把桌子交给你：四档后果各不相同 */
{
  const start = atToll()
  const opened = start.error ? start : step(start.id, 'open:char:nie_wu')
  const at = opened
  if (start.error) fail('west-toll 起点断了：' + start.error)
  else if (opened.error) fail('在界碑打开聂五：' + opened.error)
  else {
    const results = {}
    for (const choice of ['wave_alone', 'stamp_alone', 'turn_back', 'take_box']) {
      const open = step(at.id, 'mind_desk')
      if (open.error) { fail('展开看桌子：' + open.error); break }
      const pick = step(open.id, choice)
      if (pick.error) { fail('看桌子选 ' + choice + '：' + pick.error); continue }
      results[choice] = pick
    }
    if (Object.keys(results).length === 4) {
      if (!results.wave_alone || !has(results.wave_alone.id, 'ledger_wave') || !has(results.wave_alone.id, 'sang_across_alone')) fail('放她过去那一档没写成：簿子上不留名字、人先过')
      if (!results.stamp_alone || !has(results.stamp_alone.id, 'sang_permit') || has(results.stamp_alone.id, 'ledger_wave')) fail('写名字放行那一档没写成：簿子上有名字，人先过')
      if (!results.turn_back || !has(results.turn_back.id, 'sang_stopped') || !has(results.turn_back.id, 'west_toll_stands')) fail('拦下那一档没写成：她被拦、绳子立起来')
      if (!results.take_box || !has(results.take_box.id, 'toll_box_taken')) fail('拿钱那一档没写成 toll_box_taken')
      // a9：`row.answer.changes` 在 `answer` 是 undefined 时会抛——那会让后面全部断言变成「没跑」，
      // 而屏幕上看不出「没跑」，只看得出「没红」（TypeError 也算红，但后面的都没了）。
      // 先判 null，再判内容。
      const broken = Object.entries(results).filter(([, row]) => !row.answer).map(([k]) => k)
      if (broken.length) fail('看桌子四档：这些档没拿到 answer（是 error 分支）——' + broken.join('、'))
      else {
        const wrote = Object.values(results).map(row => JSON.stringify(row.answer.changes.filter(change => !/memory:/.test(change)))).join(' ')
        if (new Set(Object.values(results).map(row => JSON.stringify(row.answer.changes))).size !== 4) fail('看桌子四档的后果有重复')
        if (!/coins/.test(JSON.stringify(results.turn_back.answer.changes)) || !/coins/.test(JSON.stringify(results.take_box.answer.changes))) fail('拦下和拿钱那两档都该动铜板')
        else ok('看桌子：放人／写名字／拦下／拿钱四档，后果各不相同（拦下和拿钱都动了铜板）')
      }
    }
  }
}

/* 四、被拦下以后：两枚铜板还能把人送过去 */
{
  const at = fromStart('west-stopped')
  if (at.error) fail('west-stopped 起点断了：' + at.error)
  else if (!has(at.id, 'sang_stopped') || !has(at.id, 'west_toll_stands')) fail('west-stopped 那一屏不是被拦下的局面')
  else {
    const pay = step(at.id, 'pay_her_toll_alone')
    if (pay.error) fail('替她交钱：' + pay.error)
    else if (!has(pay.id, 'sang_across_alone')) fail('交了钱，她没过去（sang_across_alone 不成立）')
    else if (view(pay.id).numbers['coins(player)'] !== view(at.id).numbers['coins(player)'] - 2) fail('交钱没有扣两枚铜板')
    else ok('被拦下以后替她交两枚：人过了界，铜板少两枚（sang_across_alone）')
  }
}

/* 五、劝聂五别收：三档各落一处 */
{
  const at = fromStart('west-order')
  if (at.error) fail('west-order 起点断了')
  else {
    const back = step(at.id, 'back')
    if (back.error) fail('回走动：' + back.error)
    else {
      const all = {}
      for (const outcome of ['success', 'partial', 'failure']) {
        const reopen = step(back.id, 'open:char:nie_wu')
        const pick = reopen.error ? reopen : step(reopen.id, 'persuade_refuse', outcome)
        if (pick.error) { fail('劝他 ' + outcome + '：' + pick.error); continue }
        all[outcome] = pick.id
      }
      if (all.success && !has(all.success, 'west_toll_refused')) fail('劝成那一档没写 west_toll_refused')
      if (all.partial && !has(all.partial, 'toll_delayed')) fail('勉强那一档没写 toll_delayed')
      if (all.failure && !knows(all.failure, 'nie_obeys')) fail('失手那一档没写 nie_obeys（他照收）')
      if (all.success && all.failure && has(all.success, 'west_toll_stands')) fail('劝成了，绳子还是立起来了')
      if (all.failure && has(all.failure, 'west_toll_stands')) fail('失手那一档提前把绳子立起来了（应当留到第四十八拍）')
      if (all.success && all.partial && all.failure) ok('劝聂五别收：不收／压三天／照收各落一处，劝成了绳子就不立，失手也要等第四十八拍')
    }
  }
}

/* 六、什么都不做：第四十八拍绳子立起来，她被拦下 */
{
  const start = fromStart('west-road')
  const later = start.error ? start : till(start.id, 'sang_stopped')
  if (later.error) fail('不介入那条断了：' + later.error)
  else if (!has(later.id, 'west_toll_stands')) fail('她被拦下了，出关钱却没立起来')
  else if (view(later.id).places['char:a_sang'] !== 'loc:milestone') fail('她被拦下了，人却不在界碑边上（读到的 places[char:a_sang] = ' + JSON.stringify(view(later.id).places['char:a_sang']) + '，若为 undefined 是我读错了字段而不是她没被拦下）')
  else ok('玩家一直不回来：绳子立起来、她被拦在碑边（sang_stopped＋west_toll_stands），车留在驿道上')
}

/* 七、织机换出关钱 */
{
  const start = fromStart('west-road')
  let current = start.error ? start : path(start.id, ['open:char:a_sang', 'look_sang', 'ask_sang_go', 'ask_sang_cart', 'ask_sang_loom', 'back', 'go:loc:post_stop', 'open:item:old_pin', 'take_pin', 'go:loc:west_road'])
  if (!current.error) {
    const fix = meetSang(current.id)
    const done = fix.error ? fix : step(fix.id, 'help_cart', 'success')
    current = done
  }
  if (current.error) fail('织机那条断了：' + current.error)
  else {
    let step0 = current.id
    if (menu(step0).includes('back')) step0 = step(step0, 'back').id
    const jiao = path(step0, ['go:char:lao_jiao', 'open:char:lao_jiao', 'ask_jiao_loom', 'back'])
    if (jiao.error) fail('问老焦收不收织机：' + jiao.error)
    else {
      const shut = till(jiao.id, 'west_toll_stands')
      if (shut.error) fail('等绳子立起来：' + shut.error)
      else {
        const her = meetSang(shut.id)
        if (her.error) fail('回去找她：' + her.error)
        else {
          const sell = step(her.id, 'tell_sang_sell')
          if (sell.error) fail('劝她卖织机：' + sell.error)
          else if (!has(sell.id, 'sang_across_light')) fail('织机卖了，没有写 sang_across_light')
          else if (!has(sell.id, 'jiao_loom')) fail('织机卖了，老焦车上没有这台织机')
          else ok('绳子立起来以后卖织机：人和车过了界，织机上了老焦的车（sang_across_light）')
        }
      }
    }
  }
}

/* 八、被拦下以后：路引不算数、丢车也过不去 */
{
  const at = fromStart('west-stopped')
  const list = at.error ? [] : menu(at.id)
  if (at.error) fail('west-stopped 起点断了：' + at.error)
  else if (list.includes('tell_sang_go')) fail('绳子立起来以后，还能靠「丢下车先走」过界')
  else if (list.includes('show_permit')) fail('没有路引的人，菜单里不该有「把路引给她」')
  else ok('被拦下以后：路引不顶用、丢车也走不过去，只剩交钱／卖织机／留下')
}

/* 九、拿钱以后聂五的差事有下文 */
{
  const start = atToll()
  const opened = start.error ? start : step(start.id, 'open:char:nie_wu')
  const at = opened
  const desk = at.error ? at : step(at.id, 'mind_desk')
  const box = desk.error ? desk : step(desk.id, 'take_box')
  if (box.error) fail('拿钱那一档断了：' + box.error)
  else {
    const back = step(box.id, 'back')
    const talk = back.error ? back : (menu(back.id).includes('ask_after_box') ? back : step(back.id, 'open:char:nie_wu'))
    const ask = talk.error ? talk : (menu(talk.id).includes('ask_after_box') ? step(talk.id, 'ask_after_box') : { error: '拿了钱以后，聂五没有「问他箱子的事」' })
    if (ask.error) fail(ask.error)
    else if (!has(ask.id, 'nie_dismissed')) fail('问过箱子，没有写 nie_dismissed（他的差事保不住）')
    else ok('把铜板拢走以后：聂五当面被点数，nie_dismissed 成立——那三枚铜板有它的下文')
  }
}

/* 十、从没问过三枚的价钱：卖织机另有一版 */
{
  const start = fromStart('west-road')
  let cur = start.error ? start : path(start.id, ['open:char:a_sang', 'look_sang', 'ask_sang_go', 'ask_sang_cart', 'ask_sang_loom', 'back', 'go:loc:post_stop', 'open:item:old_pin', 'take_pin', 'go:loc:west_road'])
  if (!cur.error) {
    const her = meetSang(cur.id)
    const fixed = her.error ? her : step(her.id, 'help_cart', 'success')
    cur = fixed
  }
  const shut = cur.error ? cur : till(cur.id, 'west_toll_stands')
  let jiao = shut
  if (!jiao.error && !menu(jiao.id).includes('open:char:lao_jiao')) {
    const walk = step(jiao.id, 'go:char:lao_jiao')
    jiao = walk.error ? walk : step(walk.id, 'open:char:lao_jiao')
  } else if (!jiao.error) {
    jiao = step(jiao.id, 'open:char:lao_jiao')
  }
  const ask = jiao.error ? jiao : (menu(jiao.id).includes('ask_jiao_loom_shut') ? step(jiao.id, 'ask_jiao_loom_shut') : { error: '立绳以后没有「问他收不收织机」的两枚版' })
  const back = ask.error ? ask : step(ask.id, 'back')
  const meet = back.error ? back : meetSang(back.id)
  const list = meet.error ? [] : menu(meet.id)
  if (ask.error) fail(ask.error)
  else if (!list.includes('tell_sang_sell_plain')) fail('没问过三枚、只听过两枚，卖织机那一项不出来（或出成了「改了口」那版）')
  else {
    const sold = step(meet.id, 'tell_sang_sell_plain')
    if (sold.error) fail('卖织机（两枚版）：' + sold.error)
    else if (!has(sold.id, 'sang_across_light')) fail('两枚版卖了织机，没有写 sang_across_light')
    else ok('立绳后才第一次问老焦：她听到的是两枚（tell_sang_sell_plain），没有被说成「改了口」')
  }
}

/* 十一、收场以后再从城门走进来：入口正文按收场分版 */
{
  const proof = fromStart('west-permit-proof')
  const backToRoad = proof.error ? proof : (menu(proof.id).includes('go:loc:west_road') ? step(proof.id, 'go:loc:west_road') : { id: proof.id, skipped: true })
  const out = backToRoad.error ? backToRoad : step(backToRoad.id, 'go:loc:silver_gate')
  const back = out.error ? out : step(out.id, 'go:loc:west_road')
  if (back.error) fail('收场以后回西关外：' + back.error)
  else if (!(back.answer?.text)) fail('她人车都过了界，再从城门进来——这一屏没读到任何正文')
      else if (!/坑/.test(back.answer.text)) fail('她人车都过了界，再从城门进来，入口正文还在写路边的板车')
  else if (menu(back.id).some(id => id.includes('item:cart'))) fail('板车已经跟人走了，这一屏还看得到车')
  else ok('收场以后再从西门进来：入口那一屏写的是空下来的车辙坑，板车不在了')
}

/* 十二、放行与写名字都各有一句下文 */
{
  const at = atToll()
  const open = at.error ? at : step(at.id, 'open:char:nie_wu')
  const desk = open.error ? open : step(open.id, 'mind_desk')
  const wave = desk.error ? desk : step(desk.id, 'wave_alone')
  const stamp = desk.error ? desk : step(desk.id, 'stamp_alone')
  const waveList = wave.error ? [] : menu(wave.id)
  const stampList = stamp.error ? [] : menu(stamp.id)
  if (!waveList.includes('ask_after_wave')) fail('放人过去以后，聂五不说簿子上少一个名字')
  else if (!stampList.includes('ask_after_stamp')) fail('替他写了名字以后，聂五不说那一行字')
  else ok('放人与写名字各有一句下文：簿子上少一行／多一行，他都认')
}

/* 十三、第 64 拍老焦走了：碑边空出一块地方，卖织机那两条也不在了 */
{
  const at = atToll()
  if (at.error) fail('west-toll 起点断了：' + at.error)
  else {
    let cur = at.id
    for (let i = 0; i < 40 && !facts(cur).includes('jiao_left'); i++) {
      const target = menu(cur).includes('go:loc:milestone') ? 'go:loc:milestone' : 'go:loc:west_road'
      cur = step(cur, target).id
    }
    if (!facts(cur).includes('jiao_left')) fail('第 64 拍老焦没走')
    else if (menu(cur).some(id => id.includes('lao_jiao'))) fail('老焦走了，碑边还站着他')
    else {
      const place = step(cur, 'open:loc:milestone')
      if (place.error) fail('看碑边：' + place.error)
      else if (!menu(place.id).includes('look_road_left')) fail('碑边空出来的那块地方没有一版正文')
      else {
        const sang = step(place.id, 'back')
        const open = sang.error ? sang : step(sang.id, 'open:char:a_sang')
        if (open.error) fail('找阿桑：' + open.error)
        else if (!menu(open.id).includes('tell_sang_sell_gone')) fail('收东西的人走了，她那儿没有那一句')
        else if (menu(open.id).includes('tell_sang_sell')) fail('老焦走了，还能把织机卖给他')
        else ok('第 64 拍老焦往西走了：碑边空出一块地方（木箱印子、泡软的瓜子壳、一枚没人捡的铜板），卖织机那两条收起，她改说「走了……织机我带着」')
      }
    }
  }
}

/* 十四、碑边把织机卖给老焦：人过界，车留在驿道 */
{
  const at = fromStart('west-stopped')
  const sang = at.error ? at : (menu(at.id).includes('tell_sang_sell_stone') ? at : step(at.id, 'open:char:a_sang'))
  const sold = sang.error ? sang : step(sang.id, 'tell_sang_sell_stone')
  if (sold.error) fail('碑边卖织机：' + sold.error)
  else if (!facts(sold.id).includes('sang_across_light')) fail('碑边卖了织机，却没写 sang_across_light')
  else if (!facts(sold.id).includes('sang_across')) fail('碑边卖了织机，人没算过界')
  else if (facts(sold.id).includes('sang_stopped')) fail('碑边卖了织机，sang_stopped 还挂着（两个收场同真）')
  else if (!facts(sold.id).includes('jiao_loom')) fail('碑边卖了织机，没写 jiao_loom')
  else ok('碑边把织机卖给老焦：人过了界、织机上了他的车，车还在驿道上（sang_across_light）')
}

/* 十五、换主以后：他把出关钱那块牌子摘下来 */
{
  const at = fromStart('regent-after')
  if (at.error) fail('regent-after 起点断了：' + at.error)
  else {
    let cur = at.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    for (const place of ['go:loc:silver_gate', 'go:loc:west_road']) if (menu(cur).includes(place)) cur = step(cur, place).id
    for (let i = 0; i < 30 && !facts(cur).includes('west_toll_stands'); i++) {
      const target = menu(cur).includes('go:loc:milestone') ? 'go:loc:milestone' : 'go:loc:west_road'
      cur = step(cur, target).id
    }
    if (!facts(cur).includes('west_toll_stands')) fail('换主以后绳子没立起来，牌子也就没得摘')
    else {
      if (menu(cur).includes('go:char:nie_wu')) cur = step(cur, 'go:char:nie_wu').id
      if (menu(cur).includes('open:char:nie_wu')) cur = step(cur, 'open:char:nie_wu').id
      if (!menu(cur).includes('take_down_sign')) fail('换了人，他那儿没有「把牌子摘了」；当时有：' + menu(cur).join(', '))
      else {
        const down = step(cur, 'take_down_sign')
        if (down.error) fail('摘牌子：' + down.error)
        else if (!facts(down.id).includes('toll_sign_down')) fail('摘了牌子，没写 toll_sign_down')
        else {
          let back = down.id
          for (let i = 0; i < 4 && menu(back).includes('back'); i++) back = step(back, 'back').id
          if (menu(back).includes('go:loc:milestone')) back = step(back, 'go:loc:milestone').id
          if (menu(back).includes('open:loc:milestone')) back = step(back, 'open:loc:milestone').id
          if (!menu(back).includes('read_rope_down')) fail('牌子摘了，碑边还是旧的那版绳与木牌')
          else ok('换主以后：他把出关钱那块牌子解下来抱在怀里，碑边只剩两个钉眼（toll_sign_down）')
        }
      }
    }
  }
}

/* 十六、雨停以后从西门进来：入口写「雨停了」，不写「昨天夜里」 */
{
  const flat = fromStart('flat')
  if (flat.error) fail('flat 起点断了：' + flat.error)
  else {
    let cur = flat.id
    const night = path(cur, ['the_last_night'])
    if (night.error) fail('进不到最后一夜：' + night.error)
    else {
      cur = night.id
      for (let i = 0; i < 20 && !menu(cur).includes('return_ring'); i++) cur = step(cur, 'check_moon').id
      if (!menu(cur).includes('return_ring')) fail('等不到还戒指那一项')
      else {
        cur = step(cur, 'return_ring').id
        if (menu(cur).includes('do_return')) cur = step(cur, 'do_return').id
        for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
        let entry = ''
        for (const place of ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:west_road']) {
          if (!menu(cur).includes(place)) continue
          const moved = step(cur, place)
          if (moved.error) { fail(place + '：' + moved.error); break }
          cur = moved.id
          if (place === 'go:loc:west_road') entry = moved.answer?.text ?? ''
        }
        if (!facts(cur).includes('rain_stopped')) fail('没走到雨停以后：rain_stopped 不成立')
        else if (!entry) fail('进西关外那一屏没读到正文')
        else if (!/雨停了|天没有下雨|几夜之间/.test(entry)) fail('雨停以后的入口正文没有写出雨已经停了：' + entry.slice(0, 60))
        else if (/昨天夜里|一夜之间/.test(entry)) fail('雨停以后的入口还写着「昨天夜里／一夜之间」——玩家可能等过好几个昼夜')
        else ok('雨停以后从西门进来：入口写「雨已经停了」，不写「昨天夜里」（玩家可能等过几个昼夜）')
      }
    }
  }
}

/* 十七、小满：他没有话，但三件事各留一个后果 */
{
  const at = fromStart('west-road')
  if (at.error) fail('west-road 起点断了：' + at.error)
  else {
    const runs = [
      { id: 'settle_horse', fact: 'boy_horse_settled', line: 'ask_sang_boy_back', what: '把木马摆正' },
      { id: 'point_gate', fact: 'boy_gate_pointed', line: 'ask_sang_boy_gate', what: '指给他看城门' },
      { id: 'squat_pebbles', fact: 'boy_pebble', line: 'ask_sang_boy_stone', what: '一起抠石子' }
    ]
    let bad = null
    for (const run of runs) {
      let cur = at.id
      if (menu(cur).includes('open:char:xiao_man')) cur = step(cur, 'open:char:xiao_man').id
      if (menu(cur).includes('look_xm')) cur = step(cur, 'look_xm').id
      if (!menu(cur).includes(run.id)) { bad = '小满那儿没有「' + run.what + '」；当时有：' + menu(cur).join(', '); break }
      const did = step(cur, run.id)
      if (did.error) { bad = run.what + '：' + did.error; break }
      cur = did.id
      for (let i = 0; i < 3 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
      if (!facts(cur).includes(run.fact) && !knows(cur, run.fact)) { bad = run.what + ' 没写 ' + run.fact; break }
      if (menu(cur).includes('go:char:a_sang')) cur = step(cur, 'go:char:a_sang').id
      if (menu(cur).includes('open:char:a_sang')) cur = step(cur, 'open:char:a_sang').id
      if (!menu(cur).includes(run.line)) { bad = run.what + ' 之后阿桑没有那一句（' + run.line + '）'; break }
    }
    if (bad) fail(bad)
    else ok('小满那三件事各留一个后果：木马摆正→她「他给你看，就是认你」；指城门→「他问你会不会回来」；抠石子→「三颗，这是第四颗」')
  }
}

/* 十八、劝成了、绳子不立：到第五十拍小满睡着了 */
{
  const at = fromStart('west-order')
  if (at.error) fail('west-order 起点断了：' + at.error)
  else {
    const back = step(at.id, 'back')
    const nie = back.error ? back : step(back.id, 'open:char:nie_wu')
    const won = nie.error ? nie : step(nie.id, 'persuade_refuse', 'success')
    if (won.error) fail('劝成那一档：' + won.error)
    else {
      let cur = won.id
      for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
      for (let i = 0; i < 40 && !facts(cur).includes('boy_tired'); i++) {
        const target = menu(cur).includes('go:loc:milestone') ? 'go:loc:milestone' : 'go:loc:west_road'
        if (!menu(cur).includes(target)) break
        cur = step(cur, target).id
      }
      if (!facts(cur).includes('boy_tired')) fail('第五十拍小满没困（boy_tired 不成立）')
      else {
        let back2 = cur
        if (menu(back2).includes('open:char:a_sang')) back2 = step(back2, 'open:char:a_sang').id
        const boy = menu(back2).includes('open:char:xiao_man') ? step(back2, 'open:char:xiao_man') : null
        if (boy) {
          for (const id of ['settle_horse', 'point_gate', 'squat_pebbles']) {
            if (menu(boy.id).includes(id)) fail('小满睡着了，「' + id + '」还挂在他菜单上')
          }
        }
        else if (!menu(back2).includes('ask_sang_boy_tired')) fail('小满睡着了，阿桑那儿没有那句')
        else ok('劝成了、绳子不立：到第五十拍小满睡着（boy_tired），阿桑说「他睡着的时候不攥那只马。醒着才攥」')
      }
    }
  }
}

/* 十九、替她交钱以后，聂五的账跟着改：八枚、四个人 */
{
  const at = fromStart('west-stopped')
  const sang = at.error ? at : (menu(at.id).includes('pay_her_toll_alone') ? at : step(at.id, 'open:char:a_sang'))
  const paid = sang.error ? sang : step(sang.id, 'pay_her_toll_alone')
  if (paid.error) fail('替她交钱：' + paid.error)
  else {
    let cur = paid.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    if (menu(cur).includes('open:char:nie_wu')) cur = step(cur, 'open:char:nie_wu').id
    if (!menu(cur).includes('ask_after_shut_paid')) fail('替她交钱以后，聂五那儿没有「八枚、四个人」那一版；当时有：' + menu(cur).join(', '))
    else if (menu(cur).includes('ask_after_shut')) fail('替她交钱以后，他还说「六枚、三个人、剩下的回头了」')
    else ok('替她交钱以后聂五改口：八枚、四个人都过去了——「那两枚不是她的」')
  }
}

/* 二十、拿织机抵钱以后，聂五的账也记得住 */
{
  const at = atToll()
  const sang = at.error ? at : (menu(at.id).includes('tell_sang_sell_stone') ? at : step(at.id, 'open:char:a_sang'))
  const sold = sang.error ? sang : step(sang.id, 'tell_sang_sell_stone')
  if (sold.error) fail('碑边卖织机：' + sold.error)
  else {
    let cur = sold.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    if (menu(cur).includes('open:char:nie_wu')) cur = step(cur, 'open:char:nie_wu').id
    if (!menu(cur).includes('ask_after_shut_loom')) fail('拿织机抵钱以后，聂五那儿没有那一版；当时有：' + menu(cur).join(', '))
    else ok('拿织机抵钱以后聂五也有一句：「有一个是拿织机抵的。钱进了箱子，我就记一笔」')
  }
}

/* 二十一、留白守卫：界碑以西不写，小满不说话 */
{
  const fs = await import('node:fs')
  const files = ['a5-west.json', 'a5-people.json', 'a5-west-events.json']
  const texts = files.map(f => fs.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')).join('\n')
  // 「海」「上游」是单字/常见搭配（「海碗」「逆流而上」都合法），扫全文会误报——换成更精确的词形（a16 的正控）。
  const forbidden = ['界碑以西', '别的王国', '王国那头', '出海', '往上游去', '上游的', '山那边']
  const hit = forbidden.filter(word => texts.includes(word))
  if (hit.length) note('留白守卫（判词·不配 exitCode）：正文里出现了这几个字，人看一遍：' + hit.join('、'))
  else {
    const west = JSON.parse(fs.readFileSync(new URL('../content/parts/a5-west.json', import.meta.url), 'utf8'))
    const boy = west.menus.find(m => m.id === 'menu:xiao_man')
    const speaks = (boy?.options ?? []).filter(o => o.say || o.said || o.changes?.some(ch => ch.say))
    if (speaks.length) fail('留白守卫：小满开了口（' + speaks.map(o => o.id).join('、') + '）')
    else ok('留白守卫（当提示，不当结论）：扫的是三个分件**文件全文**（' + texts.length + ' 字——你说的每个键都在里面：正文、标签、id、条件、恢复语、收场登记，因为它扫的是字符流不是字段清单；但**不是「玩家能看到的正文」**）——没有出现 ' + forbidden.join('／') + '；小满那三件事谁开口都不是他。它说明「我这三个文件里没有这些字」，不等于「这一片没泄漏」')
  }
}

/* 二十二、老焦认骨片：只在手里有它时才问得出口 */
{
  const fs = await import('node:fs')
  const people = JSON.parse(fs.readFileSync(new URL('../content/parts/a5-people.json', import.meta.url), 'utf8'))
  const jiao = people.menus.find(m => m.id === 'menu:lao_jiao')
  const option = jiao?.options.find(o => o.id === 'ask_jiao_chip')
  const text = option?.text ?? ''
  const gated = JSON.stringify(option?.shown_when ?? '').includes('item:morga_chip')
  if (!option) fail('老焦那儿没有认骨片那一项')
  else if (!gated) fail('认骨片那一项没有「手里有 item:morga_chip」的条件')
  else if (!text.includes('脖子上挂过的，不是摊上卖的')) fail('认骨片那一项的台词不是那句')
  else ok('老焦认骨片：押过的东西，脖子上挂过的，不是摊上卖的——只读 a12 的骨片，不收')
}

/* 二十三、空门守卫：从每个登记起点，把这一屏的人与东西逐个点开，不能只剩取消
 * 注意扫的是「走动那一屏」上的入口（open:char: / go:char: / open:item: / go:item:），
 * 不是「查看这一屏」里面的 look 项——第一版扫错了层，checked 恒为 0，是假绿（a9 ①/a18 的教训）。 */
{
  const starts = ['west-road', 'west-permit-proof', 'west-order', 'west-toll', 'west-stopped', 'west-rain', 'west-boy']
  const empties = []
  const skipped = []
  let checked = 0
  const entryIds = id => menu(id).filter(x =>
    x.startsWith('open:char:') || x.startsWith('go:char:') || x.startsWith('open:item:') || x.startsWith('go:item:'))
  for (const name of starts) {
    const at = fromStart(name)
    if (at.error) { fail('起点 ' + name + ' 断了：' + at.error); continue }
    // ① 走动那一屏上的入口
    for (const entry of entryIds(at.id)) {
      const opened = step(at.id, entry)
      if (opened.error) { skipped.push(name + ' → ' + entry + '（点不开：' + opened.error + '）'); continue }
      checked++
      if ((respond({ op: 'choices', state: opened.id }).choices ?? []).length === 0) skipped.push(name + ' → ' + entry + '（点开后连取消都没有——读空了）')
          else if (menu(opened.id).filter(id => id !== 'back').length === 0) empties.push(name + ' → ' + entry)
    }
    // ② 这一屏的「查看」里若是地方，再扫它里面的人和东西
    const place = menu(at.id).find(x => x.startsWith('open:loc:'))
    if (place) {
      const opened = step(at.id, place)
      if (!opened.error) for (const entry of entryIds(opened.id)) {
        const inner = step(opened.id, entry)
        if (inner.error) { skipped.push(name + ' → ' + place + ' → ' + entry + '（点不开）'); continue }
        checked++
        if (menu(inner.id).filter(id => id !== 'back').length === 0) empties.push(name + ' → ' + place + ' → ' + entry)
      }
    }
  }
  if (empties.length) fail('有空门（点进去只剩取消）：' + empties.join('、'))
  else if (skipped.length) fail('空门守卫：有入口点不开，没验到（点开 ' + checked + ' 个、跳过 ' + skipped.length + ' 个）：' + skipped.join('、'))
  else if (checked === 0) fail('空门守卫：一个入口都没扫到（扫错层了）')
  else ok('空门守卫：七个起点上点开 ' + checked + ' 个入口（跳过 0 个），没有只剩取消的一屏')
}

/* 二十四、不说话的人：小满一句台词都没有（照 a11 的三层写法） */
{
  const fs2 = await import('node:fs')
  const parts = ['a5-west.json', 'a5-people.json', 'a5-west-events.json']
    .map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const west = parts[0]
  const boy = west.menus.find(m => m.id === 'menu:xiao_man')
  const quoted = []
  const collect = opts => {
    for (const o of opts ?? []) {
      const words = [o.text, o.saidText].filter(v => typeof v === 'string').join(' ')
      const said = words.match(/「[^」]*」/g) ?? []
      if (said.length) quoted.push(o.id + '：' + said.join(''))
      if (o.options) collect(o.options)
    }
  }
  collect(boy?.options)
  const speakers = []
  for (const part of parts) {
    for (const menu of part.menus ?? []) for (const o of menu.options ?? []) {
      if (JSON.stringify(o.say ?? '').includes('char:xiao_man')) speakers.push(menu.id + '/' + o.id)
    }
    for (const rule of part.rules ?? []) {
      if (rule.who === 'char:xiao_man') speakers.push('rule:' + rule.id)
      for (const t of rule.then ?? []) if (JSON.stringify(t.say ?? '').includes('char:xiao_man')) speakers.push('rule:' + rule.id)
    }
    for (const event of part.events ?? []) {
      if (event.character === 'char:xiao_man' && /「/.test(event.text ?? '')) speakers.push('event:' + event.id)
    }
  }
  if (!boy) fail('小满的菜单不见了')
  else if (quoted.length) fail('小满开了口：' + quoted.join(' / '))
  else if (speakers.length) fail('小满在别处被写成说话的人：' + speakers.join('、'))
  else ok('不说话的人：小满菜单里零引号、没有任何 say 挂在他名下、那条定时事件也只是一句旁白')
}

/* 二十五、过了界、在三棵树：她在渠边，小满在井台，两个人各有话说 */
{
  const at = fromStart('west-permit-proof')
  if (at.error) fail('west-permit-proof 起点断了：' + at.error)
  else if (!facts(at.id).includes('sang_across')) fail('这条起点没有让她过界')
  else {
    let cur = at.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    for (const place of ['go:loc:milestone', 'go:loc:three_trees']) if (menu(cur).includes(place)) cur = step(cur, place).id
    if (!view(cur).places.player.includes('three_trees')) fail('过界以后走不到三棵树；当时在 ' + view(cur).places.player)
    else if (!menu(cur).some(id => id.includes('char:a_sang_tt'))) fail('到了三棵树，她在驿道那边的实体已经收起，这边却没有她')
    else {
      const sang = step(cur, 'open:char:a_sang_tt')
      if (sang.error) fail('跟她说话：' + sang.error)
      else if (!menu(sang.id).includes('ask_tt_water')) fail('三棵树版没有「问她渠边在弄什么」')
      else {
        const boy = step(backOut2(sang.id), 'open:char:xiao_man_tt')
        if (boy.error) fail('三棵树那头小满不见了：' + boy.error)
        else if (boy.id && /「/.test(JSON.stringify((respond({ op: 'choices', state: boy.id }).choices ?? []).map(r => r.label)))) fail('小满在三棵树开口了')
        else ok('过了界、在三棵树：她在渠边堵塌口（有她自己的六句话），小满在井台边（一句话没有）')
      }
    }
  }
}

/* 二十六、三棵树的小满也会自己动（第 14 拍走到渠边） */
{
  const at = fromStart('west-permit-proof')
  if (at.error) fail('west-permit-proof 起点断了：' + at.error)
  else {
    let cur = at.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    for (const place of ['go:loc:milestone', 'go:loc:three_trees']) if (menu(cur).includes(place)) cur = step(cur, place).id
    for (let i = 0; i < 20 && !facts(cur).includes('tt_boy_went'); i++) {
      const target = menu(cur).includes('go:loc:tt_head') ? 'go:loc:tt_head' : 'go:loc:three_trees'
      if (!menu(cur).includes(target)) break
      cur = step(cur, target).id
    }
    if (!facts(cur).includes('tt_boy_went')) fail('三棵树那头小满没有自己动（tt_boy_went 不成立）')
    else ok('三棵树的小满也会自己动：第 14 拍他抱着木马走到渠边（tt_boy_went）')
  }
}

/* 二十七、入口标签读得懂：没有「和某某打交道」这种默认口气，也没有含糊的「走到某某跟前」 */
{
  const fs2 = await import('node:fs')
  const parts = ['a5-west.json', 'a5-north.json'].map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const vague = []
  for (const part of parts) {
    for (const e of part.entities ?? []) {
      const label = e.openLabel ?? e.goLabel ?? ''
      if (!label) continue
      if (/打交道$/.test(label)) vague.push(e.id + '：' + label)
      if (/^走到[^，]{0,6}跟前$/.test(label)) vague.push(e.id + '：' + label)
    }
  }
  const rows = respond({ op: 'choices', state: atWestRoad }).choices ?? []
  const opens = rows.filter(r => r.id.startsWith('open:char:') || r.id.startsWith('go:char:'))
  const bad = opens.filter(r => /^和.*打交道$/.test(r.label ?? ''))
  if (vague.length) fail('标签还是默认口气：' + vague.join('、'))
  else if (bad.length) fail('西关外还有「和某某打交道」：' + bad.map(r => r.label).join('、'))
  else ok('入口标签都写明了：跟阿桑说话／蹲下来看小满／去看看那辆板车——没有「和某某打交道」')
}

/* 二十八、载入期语法：每个 say 都能被解析器读出来（a15 那条教训） */
{
  try {
    const parse = await import('../grammar/parse.mjs')
    const fs2 = await import('node:fs')
    const grammar = JSON.parse(fs2.readFileSync(new URL('../grammar/base.json', import.meta.url), 'utf8'))
    const bad = []
    for (const f of ['a5-west.json', 'a5-people.json', 'a5-west-events.json', 'a5-north.json', 'a5-north-people.json', 'a5-north-events.json']) {
      const part = JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
      const rows = [...(part.rules ?? []), ...(part.events ?? [])]
      for (const row of rows) for (const t of row.then ?? []) {
        if (!t.say) continue
        try { parse.parse(t.say, grammar) } catch (error) { bad.push(f + ' · ' + row.id + ' · ' + t.say + ' · ' + error.message) }
      }
    }
    if (bad.length) fail('载入期语法：' + bad.join(' / '))
    else ok('载入期语法：六个分件的 say 都能被解析器读出来（JSON 合法不等于能载入）')
  } catch (error) {
    fail('语法自查跑不起来：' + error.message)
  }
}

/* 二十九、重放自己名下的登记起点（按 author 过滤；不读 expect；分母打出来） */
{
  const fs2 = await import('node:fs')
  const dirUrl = new URL('../records/starts/', import.meta.url)
  const all = fs2.readdirSync(dirUrl).filter(f => f.endsWith('.json'))
  const mine = []
  let total = 0
  for (const f of all) {
    let row
    try { row = JSON.parse(fs2.readFileSync(new URL(f, dirUrl), 'utf8')) } catch { continue }
    total++
    if (row.author === 'a5') mine.push({ f, row })
  }
  if (!mine.length) fail('未跑：records/starts/ 里没有 author 为 a5 的起点')
  else {
    const broken = []
    for (const { f, row } of mine) {
      let id = respond({ op: 'new', seed: row.seed }).state
      for (const [i, a] of (row.actions ?? []).entries()) {
        const next = step(id, a.choice, a.outcome)
        if (next.error) { broken.push(f + ' 第 ' + (i + 1) + ' 步：' + next.error); break }
        id = next.id
      }
    }
    if (broken.length) fail('我名下的登记起点走不通：' + broken.join(' / '))
    else ok('重放自己名下的登记起点：走了 ' + mine.length + ' 条 / 全库 ' + total + ' 条，全部走通')
  }
}

/* 三十、一进门就有事可做：五处「人/东西」的门里至少两项，且第一项不是打量 */
{
  const cases = [
    ['north-gate', ['go:char:ge_liu', 'open:char:ge_liu'], '葛六'],
    ['north-gate', ['open:item:north_stone'], '门底下那块石头'],
    ['west-road', ['open:char:a_sang'], '阿桑'],
    ['west-toll', ['open:char:lao_jiao'], '老焦'],
    ['west-toll', ['open:item:ledger'], '过所簿']
  ]
  const thin = []
  for (const [start, path, name] of cases) {
    const at = start === 'west-toll' ? atToll() : fromStart(start)
    if (at.error) { thin.push(name + '：起点断了'); continue }
    let cur = at.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    for (const target of path) if (menu(cur).includes(target)) cur = step(cur, target).id
    const items = menu(cur).filter(id => id !== 'back')
    if (items.length < 2) thin.push(name + '：只有 ' + items.join(','))
    else if (/^打量/.test((respond({ op: 'choices', state: cur }).choices ?? []).find(r => r.id === items[0])?.label ?? '')) thin.push(name + '：第一项还是打量')
  }
  if (thin.length) fail('一进门就有事可做：' + thin.join(' / '))
  else ok('一进门就有事可做：葛六的木板／石头的缝／阿桑的车辕／老焦的车斗／簿子摊开那页——五处都摸得到，不是只打量')
}

/* 三十附、老焦那扇门第一次进去有三件（a9-88：看得见的地方该有第二件事），
 * 而且第一件是「能问的」，不是「打量」——他那儿原来只有「看车斗」和「打量车」两件看得的。 */
{
  const at = atToll()
  if (at.error) fail('老焦那扇门：起点断了')
  else {
    const opened = step(at.id, 'open:char:lao_jiao')
    if (opened.error) fail('老焦那扇门：' + opened.error)
    else {
      const inner = menu(opened.id).filter(id => id !== 'back')
      const firstLabel = (respond({ op: 'choices', state: opened.id }).choices ?? []).find(r => r.id === inner[0])?.label ?? ''
      const asked = step(opened.id, 'ask_jiao_where')
      if (inner.length < 3) fail('老焦那扇门第一次进去只有 ' + inner.length + ' 件：' + inner.join('、'))
      else if (/^打量/.test(firstLabel)) fail('老焦那扇门第一件还是打量（' + firstLabel + '）')
      else if (asked.error) fail('问他车往哪儿去：' + asked.error)
      else if (!knows(asked.id, 'jiao_where_told')) fail('问了没写 jiao_where_told')
      else if (menu(asked.id).includes('ask_jiao_where')) fail('问过了那一项还挂着')
      else ok('老焦那扇门第一次进去有三件：问车往哪儿去／看车斗里收着什么／打量他这辆车——问完收起，写 jiao_where_told')
    }
  }
}

/* 三十一、那五件活不但要在，还得写下一个记号（该在 + 该写，两条） */
{
  const cases = [
    ['north-gate', ['go:char:ge_liu', 'open:char:ge_liu'], 'look_board', 'board_seen'],
    ['north-gate', ['open:item:north_stone'], 'feel_crack', 'crack_felt'],
    ['west-road', ['open:char:a_sang'], 'feel_cart', 'cart_steady_told'],
    ['west-toll', ['open:char:lao_jiao'], 'look_load', 'cart_jiao_load'],
    ['west-toll', ['open:item:ledger'], 'look_open_page', 'open_page_seen']
  ]
  const bad = []
  for (const [start, path, id, key] of cases) {
    const at = start === 'west-toll' ? atToll() : fromStart(start)
    if (at.error) { bad.push(id + '：起点断了'); continue }
    let cur = at.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    // a4：path 走不进去和「id 不在那一屏」在输出上一样——分开报
    // path 是「能走就走」的序列（第二项可能是第一项打开之后屏里的动作，也可能已经在里面了）
    // a4：真正要分开报的是「一项都走不进去」，不是「某一项不在」——后者是正常的多层写法
    let walkedCount = 0
    for (const target of path) {
      const actual = menu(cur).includes(target) ? target
        : menu(cur).includes(target.replace(/^open:/, 'go:')) ? target.replace(/^open:/, 'go:')
        : menu(cur).includes(target.replace(/^go:/, 'open:')) ? target.replace(/^go:/, 'open:') : null
      if (!actual) continue
      cur = step(cur, actual).id
      walkedCount++
    }
    if (walkedCount === 0) { bad.push(id + '：路径一项都走不进去（不是 id 不在那一屏）'); continue }
    if (!menu(cur).includes(id)) { bad.push(id + ' 不在那一屏'); continue }
    const did = step(cur, id)
    if (did.error) { bad.push(id + ' 点不动：' + did.error); continue }
    if (!knows(did.id, key)) bad.push(id + ' 没写 ' + key)
    else if (menu(did.id).includes(id)) bad.push(id + ' 做完了还挂在菜单上')
  }
  if (bad.length) fail('五件活：' + bad.join(' / '))
  else ok('五件活各写了记号：木板→board_seen、缝→crack_felt、车辕→cart_steady_told、车斗→cart_jiao_load、簿子→open_page_seen，做完各收起')
}

/* 三十二、第三向：还不该在的时候，不许在（真走到那一屏再判，不靠「点不到就跳过」）
 * 实证：①help_cart 成功后 feel_cart 不在；②north-gate 首屏无布包；③封石后石头菜单只剩 look_stone_sealed。 */
{
  const wrong = []

  // ① 车修好以后，阿桑那儿不该再让人试车辕
  {
    const at = fromStart('west-road')
    const pre = at.error ? at : path(at.id, ['open:char:a_sang', 'look_sang', 'ask_sang_go', 'ask_sang_cart', 'ask_sang_loom', 'back', 'go:loc:post_stop', 'open:item:old_pin', 'take_pin', 'go:loc:west_road'])
    const sang = pre.error ? pre : openChar(pre.id, 'char:a_sang')
    const mend = sang.error ? sang : step(sang.id, 'help_cart', 'success')
    if (mend.error) wrong.push('修车那条：' + mend.error)
    else if (!facts(mend.id).includes('cart_fixed')) wrong.push('修车那条没写 cart_fixed')
    else {
      const again = openChar(backOut2(mend.id), 'char:a_sang')
      if (again.error) wrong.push('修完车找不到她：' + again.error)
      else if (menu(again.id).includes('feel_cart')) wrong.push('车修好了还让人「把手按在车辕上试」')
    }
  }

  // ② 没问过墙根之前，门边那个布包不该在
  {
    const at = fromStart('north-gate')
    if (at.error) wrong.push('north-gate 起点断了')
    else if (menu(at.id).some(id => id.includes('north_bundle'))) wrong.push('没问过墙根就有布包')
  }

  // ③ 石头封了以后，石头那儿不该再能伸手试缝
  {
    const at = fromStart('north-shed')
    const shed = at.error ? at : (() => { const b = backOut2(at.id); return b.error ? b : step(b, 'open:loc:north_watch') })()
    const heard = shed.error ? shed : step(shed.id, 'ask_shed_wall')
    const tell = heard.error ? heard : step(heard.id, 'tell_stone')
    if (tell.error) wrong.push('封石那条：' + tell.error)
    else {
      let cur = backOut2(tell.id)
      if (menu(cur).includes('go:loc:north_gate')) cur = step(cur, 'go:loc:north_gate').id
      if (menu(cur).includes('open:item:north_stone')) cur = step(cur, 'open:item:north_stone').id
      else wrong.push('封石以后走不到石头跟前')
      if (facts(cur).includes('north_stone_shut') && menu(cur).includes('feel_crack')) wrong.push('石头封了还能伸手试缝')
    }
  }

  if (wrong.length) fail('第三向：' + wrong.join(' / '))
  else ok('第三向：车修好以后不再让人试车辕、没问过墙根没有布包、石头封了没法再试缝——还不该在的都不在')
}

/* 三十三、车斗那件活跟着世界变：卖了织机以后，车斗里就多出织机 */
{
  const at = atToll()
  const sang = at.error ? at : (menu(at.id).includes('tell_sang_sell_stone') ? at : step(at.id, 'open:char:a_sang'))
  const sold = sang.error ? sang : step(sang.id, 'tell_sang_sell_stone')
  if (sold.error) fail('碑边卖织机：' + sold.error)
  else {
    let cur = backOut2(sold.id)
    const jiao = openChar(cur, 'char:lao_jiao')
    if (jiao.error) fail('卖完织机找不到老焦：' + jiao.error)
    else if (!menu(jiao.id).includes('look_load_loom')) fail('卖了织机，车斗里还是只有锅和钉子的那一版')
    else if (menu(jiao.id).includes('look_load')) fail('卖了织机，两版车斗同时出现')
    else {
      const saw = step(jiao.id, 'look_load_loom')
      if (saw.error) fail('看车斗：' + saw.error)
      else if (!saw.answer?.text) fail('看车斗那一屏没读到正文')
      else if (!/织机/.test(saw.answer.text)) fail('那一版正文没写织机')
      else ok('车斗那件活跟着世界变：卖了织机，车斗里多出「四条腿朝上、两条绳十字绑住」，旧的那版收起')
    }
  }
}

/* 三十四、葛六走了以后，不能再看他膝上那块木板 */
{
  const at = fromStart('north-report')
  const shed = at.error ? at : (() => { const b = backOut2(at.id); return b.error ? b : step(b, 'go:loc:north_watch') })()
  const inside = shed.error ? shed : step(shed.id, 'open:loc:north_watch')
  const heard = inside.error ? inside : step(inside.id, 'ask_shed_wall')
  const tell = heard.error ? heard : step(heard.id, 'tell_all')
  if (tell.error) fail('报发那条：' + tell.error)
  else {
    const cur = backOut2(tell.id)
    const ge = openChar(cur, 'char:ge_liu')
    if (ge.error) fail('报发以后找不到葛六：' + ge.error)
    else if (!menu(ge.id).includes('look_board') && knows(ge.id, 'board_seen')) fail('看过木板的人，那一项却不见了')
    else {
      const gone = menu(ge.id).includes('ask_after_dismissed') ? step(ge.id, 'ask_after_dismissed') : { error: '没有「问他还在不在这儿看门」' }
      if (gone.error) fail('问他还在不在这儿看门：' + gone.error)
      else {
        const after = backOut2(gone.id)
        if (menu(after).some(id => id.includes('char:ge_liu'))) fail('他说完走了，人还留在那一屏')
        else ok('葛六走了以后，那一屏不再有他，也就没有「看他膝上那块木板」')
      }
    }
  }
}

/* 三十五、paper_stands：写它的那几处必须按「知识」的形状写（{learn, kind}），白放的两处不许碰 */
{
  const fs2 = await import('node:fs')
  const people = JSON.parse(fs2.readFileSync(new URL('../content/parts/a5-people.json', import.meta.url), 'utf8'))
  const nie = people.menus.find(m => m.id === 'menu:nie_wu')
  const shape = id => {
    const changes = nie.options.find(o => o.id === id)?.changes ?? []
    return changes.filter(c => c.learn === 'paper_stands' || c.now === 'paper_stands' || c.set === 'paper_stands')
  }
  const wrong = []
  for (const id of ['stamp_permit', 'stamp_here', 'stamp_alone']) {
    const rows = shape(id)
    if (rows.length !== 1) { wrong.push(id + ' 写了 ' + rows.length + ' 次'); continue }
    if (rows[0].learn !== 'paper_stands' || rows[0].kind !== 'thing') wrong.push(id + ' 不是 {learn, kind:"thing"} 的形状：' + JSON.stringify(rows[0]))
  }
  for (const id of ['wave_through', 'wave_alone']) if (shape(id).length) wrong.push(id + ' 白放却写了 paper_stands')
  if (wrong.length) fail('paper_stands：' + wrong.join(' / '))
  else ok('paper_stands：三条各按 {learn:"paper_stands", kind:"thing"} 写一次；两条白放的没碰——形状对，不只是「有这个词」')
}

/* 三十六、反事实：拿掉 feel_cart 的前提后，它必须出现（证明那条断言不是假绿） */
{
  try {
    const { loadWorld } = await import('../engine/data.mjs')
    const sim = await import('../engine/simulation.mjs')
    const fs2 = await import('node:fs')
    const world = loadWorld()
    const ids = st => (sim.getChoices(world, st) ?? []).map(r => r.choice.id)
    const walk = (st, choice, outcome) => {
      const pick = (sim.getChoices(world, st) ?? []).find(r => r.choice.id === choice)
      if (!pick) throw new Error('到不了 ' + choice)
      const res = sim.play(world, st, pick, outcome === undefined ? {} : { outcome })
      if (res.error) throw new Error(choice + '：' + res.error)
      return res.state
    }
    const route = JSON.parse(fs2.readFileSync(new URL('../records/starts/west-road.json', import.meta.url), 'utf8'))
    const runOnce = () => {
      let st = sim.start(world, route.seed).state
      for (const a of route.actions) st = walk(st, a.choice, a.outcome)
      for (const choice of ['open:char:a_sang', 'look_sang', 'ask_sang_go', 'ask_sang_cart', 'ask_sang_loom', 'back', 'go:loc:post_stop', 'open:item:old_pin', 'take_pin', 'go:loc:west_road']) {
        if (ids(st).includes(choice)) st = walk(st, choice)
      }
      if (ids(st).includes('open:char:a_sang')) st = walk(st, 'open:char:a_sang')
      st = walk(st, 'help_cart', 'success')
      for (let i = 0; i < 4 && ids(st).includes('back'); i++) st = walk(st, 'back')
      if (ids(st).includes('open:char:a_sang')) st = walk(st, 'open:char:a_sang')
      return { feel: ids(st).includes('feel_cart'), fixed: st.view.facts.includes('cart_fixed') }
    }
    const baseline = runOnce()
    const option = world.menuById.get('menu:a_sang').options.find(o => o.id === 'feel_cart')
    const original = option.shown_when            // 改之前先留住原值（a18：恢复必须和修改在同一次执行里）
    let counter
    try {
      const cut = JSON.parse(JSON.stringify(original))
      cut.and = cut.and.filter(row => !(row.not && row.not.fact === 'cart_fixed'))
      option.shown_when = cut
      counter = runOnce()
    } finally {
      option.shown_when = original               // 异常也还原
    }
    if (!baseline.fixed) fail('反事实：基准局没修好车，前提无从谈起')
    else if (baseline.feel) fail('反事实：正常情况下 feel_cart 就出现了（第三十二那条断言本来就无效）')
    else if (!counter.feel) fail('反事实：拿掉前提它还是不出现——那条断言什么也没证明')
    else ok('反事实：拿掉「车还没修」这个前提后，feel_cart 真出现了——第三十二那条断言确实在看它')
  } catch (error) {
    fail('反事实跑不起来：' + error.message)
  }
}

/* 三十七、paper_stands 的行为两侧：学到的人读得到，白放的人读不到 */
{
  // ① 学过：替她求路引（stamp_permit）
  const at = fromStart('west-road')
  const nie = at.error ? at : (() => {
    const walked = path(at.id, ['open:char:a_sang', 'look_sang', 'ask_sang_go', 'ask_sang_cart', 'ask_sang_why_wait', 'back', 'go:loc:post_stop', 'open:char:nie_wu', 'look_nie', 'ask_post', 'ask_leaving'])
    return walked.error ? walked : walked
  })()
  const stamped = nie.error ? nie : step(nie.id, 'stamp_permit')
  if (stamped.error) fail('求路引那条：' + stamped.error)
  else if (!knows(stamped.id, 'paper_stands')) fail('求过路引的人没学到 paper_stands')
  else {
    // ② 没学过：白放她过去（wave_through）——同一条线里另一条路
    const other = atToll()
    const desk = other.error ? other : (() => {
      const walked = path(other.id, ['open:char:nie_wu', 'mind_desk', 'back'])
      return walked.error ? walked : walked
    })()
    const sang2 = desk.error ? desk : (menu(desk.id).includes('wave_through') ? desk : (() => {
      const walked = path(desk.id, ['open:char:nie_wu'])
      return walked.error ? walked : walked
    })())
    const pick = sang2.error ? null : (menu(sang2.id).includes('wave_alone') ? 'wave_alone' : (menu(sang2.id).includes('wave_through') ? 'wave_through' : null))
    const waved = (sang2.error || !pick) ? { error: '没有白放那一项' } : step(sang2.id, pick)
    if (waved.error) fail('白放那条：' + waved.error)
    else if (knows(waved.id, 'paper_stands')) fail('没写名字白放的人，却学到了「纸要有人担」这条规矩')
    else ok('paper_stands 行为两侧：求路引的人学得到；不写名字白放的人学不到——规矩不是从「人过去了」学来的')
  }
}

/* 三十八、第三层：老焦走了以后，不只是「痕迹在」，还得「有人能说」 */
{
  const at = atToll()
  if (at.error) fail('west-toll 起点断了：' + at.error)
  else {
    let cur = at.id
    for (let i = 0; i < 40 && !facts(cur).includes('jiao_left'); i++) {
      const target = menu(cur).includes('go:loc:milestone') ? 'go:loc:milestone' : 'go:loc:west_road'
      if (!menu(cur).includes(target)) break
      cur = step(cur, target).id
    }
    if (!facts(cur).includes('jiao_left')) fail('等到收摊那一步失败')
    else {
      // ① 痕迹：碑边那一版
      let look = cur
      if (menu(look).includes('go:loc:milestone')) look = step(look, 'go:loc:milestone').id
      const place = menu(look).includes('open:loc:milestone') ? step(look, 'open:loc:milestone') : { error: '开不了碑边' }
      const seen = place.error ? place : step(place.id, 'look_road_left')
      if (seen.error) fail('碑边那处痕迹：' + seen.error)
      // ② 有人能说：阿桑
      else {
        let back = seen.id
        for (let i = 0; i < 4 && menu(back).includes('back'); i++) back = step(back, 'back').id
        const sang = menu(back).includes('open:char:a_sang') ? step(back, 'open:char:a_sang') : { error: '找不到阿桑' }
        if (sang.error) fail('老焦走了以后找阿桑：' + sang.error)
        else if (!menu(sang.id).includes('ask_sang_jiao_left')) fail('老焦走了，只有痕迹没有人能说')
        else {
          const told = step(sang.id, 'ask_sang_jiao_left')
          if (told.error) fail('问她收东西的上哪儿去了：' + told.error)
          else if (!/收了摊|往西去了/.test(told.answer?.text ?? '')) fail('她那句没说出他走了')
          else ok('第三层：老焦走了以后，碑边有痕迹（木箱印子、瓜子壳、一枚铜板），阿桑也能说「他收了摊往西去了」')
        }
      }
    }
  }
}

/* 三十九、世界替你走的收场：规则/事件里写收场的，block 必须等于它所属的支线块
 * 分母照实写：扫了 N 条规则、M 条事件，其中写收场的 K 处；K=0 时报「未覆盖」，不报「通过」。 */
{
  const fs2 = await import('node:fs')
  const closure = new Map([
    ['sang_across', 'branch:west_toll'], ['sang_across_whole', 'branch:west_toll'],
    ['sang_across_light', 'branch:west_toll'], ['sang_across_alone', 'branch:west_toll'],
    ['sang_stopped', 'branch:west_toll'],
    ['north_quiet', 'branch:north_delivery'], ['north_funded', 'branch:north_delivery'],
    ['north_reported', 'branch:north_delivery'], ['north_sealed', 'branch:north_delivery'],
    ['north_moved', 'branch:north_delivery'], ['north_cleared', 'branch:north_delivery']
  ])
  const files = ['a5-west-events.json', 'a5-north-events.json']
  let rules = 0, events = 0, writes = 0
  const wrong = []
  const nowsOf = node => {
    const out = []
    const walk = o => {
      if (Array.isArray(o)) { o.forEach(walk); return }
      if (!o || typeof o !== 'object') return
      if (typeof o.now === 'string') out.push(o.now)
      for (const v of Object.values(o)) walk(v)
    }
    walk(node)
    return out
  }
  for (const file of files) {
    const part = JSON.parse(fs2.readFileSync(new URL('../content/parts/' + file, import.meta.url), 'utf8'))
    for (const row of part.rules ?? []) {
      rules++
      for (const hit of nowsOf(row.then).filter(n => closure.has(n))) {
        writes++
        if (row.block !== closure.get(hit)) wrong.push('rule:' + row.id + ' 写 ' + hit + ' → ' + (row.block ?? '无') + '（应 ' + closure.get(hit) + '）')
      }
    }
    for (const row of part.events ?? []) {
      events++
      for (const hit of nowsOf(row.then).filter(n => closure.has(n))) {
        writes++
        if (row.block !== closure.get(hit)) wrong.push('event:' + row.id + ' 写 ' + hit + ' → ' + (row.block ?? '无') + '（应 ' + closure.get(hit) + '）')
      }
    }
  }
  if (wrong.length) fail('世界替你走的收场：' + wrong.join(' / '))
  else if (!writes) ok('世界替你走的收场：规则 ' + rules + ' 条、事件 ' + events + ' 条，其中写收场 0 处——**规则／事件侧未覆盖**（我的三条规则只写知识，没有可归的收场）')
  else ok('世界替你走的收场：规则 ' + rules + ' 条、事件 ' + events + ' 条，其中写收场 ' + writes + ' 处，block 全对')
}

/* 四十、界碑那一屏一进去就两件事：看正面，和蹲下去摸底座上那排横杠 */
{
  const at = atToll()
  const stone = at.error ? at : (() => {
    const target = menu(at.id).includes('open:item:boundary_stone') ? 'open:item:boundary_stone'
      : (menu(at.id).includes('go:item:boundary_stone') ? 'go:item:boundary_stone' : null)
    return target ? step(at.id, target) : { error: '到不了界碑' }
  })()
  if (stone.error) fail('进碑那一屏：' + stone.error)
  else if (!menu(stone.id).includes('feel_base')) fail('界碑那一屏只有「看正面」，没有摸得到的第二件')
  else {
    const felt = step(stone.id, 'feel_base')
    if (felt.error) fail('摸底座：' + felt.error)
    else if (!knows(felt.id, 'milestone_base')) fail('摸过了没写 milestone_base')
    else if (menu(felt.id).includes('feel_base')) fail('摸过了那一项还挂着')
    else if (!/五个一组|石屑/.test(felt.answer?.text ?? '')) fail('那一屏没写出摸到的东西')
    else ok('界碑那一屏一进去就两件事：看正面，或者蹲下去摸底座那排横杠——五个一组，第二组就断，新刻的那几道边上还有石屑')
  }
}

/* 四十一、人车都过界以后，驿道那屏还有两件事可做（不是只剩「看这条路」） */
{
  const at = fromStart('west-permit-proof')
  const loose = at.error ? at : (() => { let cur = at.id; for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return { id: cur } })()
  const place = loose.error ? loose : (menu(loose.id).includes('open:loc:west_road') ? step(loose.id, 'open:loc:west_road') : { error: '进不了驿道' })
  if (place.error) fail('过界以后进驿道：' + place.error)
  else if (!menu(place.id).includes('look_road_empty')) fail('人车都走了，驿道那屏只剩「看这条路」，没有「看路上还有没有人」')
  else {
    const look = step(place.id, 'look_road_empty')
    if (look.error) fail('看路上还有没有人：' + look.error)
    else if (!knows(look.id, 'road_empty_seen')) fail('看过了没写 road_empty_seen')
    else if (!/车快，人快不了|包袱/.test(look.answer?.text ?? '')) fail('那一屏没写路上还剩什么人')
    else ok('人车都过界以后，驿道那屏还有两件事：看这条路（车辙断在压平的泥地上）、看路上还有没有人——车快，人快不了')
  }
}

/* 四十二、分件清单守卫：content/parts 里出现的 a5- 分件，必须都在我的扫描清单里
 * （a1 那条：写死的清单在正常扫描里永远看不出漏，只有拿目录真比一次才露） */
{
  const fs2 = await import('node:fs')
  const dir = new URL('../content/parts/', import.meta.url)
  const onDisk = fs2.readdirSync(dir).filter(f => f.startsWith('a5-') && f.endsWith('.json')).sort()
  const declared = ['a5-west.json', 'a5-people.json', 'a5-west-events.json', 'a5-north.json', 'a5-north-people.json', 'a5-north-events.json'].sort()
  const missing = onDisk.filter(f => !declared.includes(f))
  const stale = declared.filter(f => !onDisk.includes(f))
  if (missing.length) fail('分件清单没跟上：磁盘上有但清单里没有 ' + missing.join('、'))
  else if (stale.length) fail('分件清单里有已经不存在的：' + stale.join('、'))
  else ok('分件清单对得上：磁盘上 ' + onDisk.length + ' 个 a5- 分件，清单里也 ' + declared.length + ' 个')
}

/* 四十三、刚进去只有 1 项的门：从十三条起点把每一处「点开」都走一遍（分母要报，a4/a18） */
{
  const starts43 = ['west-road', 'west-toll', 'west-stopped', 'west-rain', 'west-boy', 'west-order', 'west-permit-proof',
    'north-gate', 'north-shed', 'north-camp', 'north-wall', 'north-report', 'north-quiet-proof']
  let doors = 0
  const thin = []
  const seen43 = new Set()
  for (const name of starts43) {
    const at = fromStart(name)
    if (at.error) { fail('起点 ' + name + ' 断了：' + at.error); continue }
    const walk43 = (state, depth) => {
      if (depth > 2) return
      for (const row of (respond({ op: 'choices', state }).choices ?? []).filter(r => r.id.startsWith('open:') && r.id !== 'back')) {
        const key = name + '|' + row.id + '|' + depth
        if (seen43.has(key)) continue
        seen43.add(key)
        const next = step(state, row.id)
        if (next.error) { thin.push(name + ' → ' + row.id + ' 点不开'); continue }
        doors++
        const inner = menu(next.id).filter(id => id !== 'back')
        if (inner.length === 1) thin.push(name + ' → ' + row.id + '（' + row.label + '）里只有 ' + inner[0])
        walk43(next.id, depth + 1)
      }
    }
    walk43(at.id, 0)
  }
  if (thin.length) fail('刚进去只有 1 项：' + thin.join(' / '))
  else if (doors === 0) fail('刚进去只有 1 项：一个入口都没扫到（扫错层了）')
  else ok('刚进去只有 1 项：扫了 ' + doors + ' 个「点开」入口，没有一屏是一进去只有一件事的（**这条判的是「点了之后屏上还有几件事」——不是「那个选项的正文对不对」**，a6：「验过这个选项」和「检查过它的定义」是两件事）（数的是**玩家能看见几件事**，不是玩家走了几件——a21 那两个口径不是一回事）')
}

/* 四十四、标签不等式（a2 那个「把语义变成不等式」的写法）
 * ① openLabel / goLabel 不能是空串 ② 两个都有时不能相等（就地打开与走过去是两件事）
 * ③ 不能有没填的模板占位符 */
{
  const fs2 = await import('node:fs')
  const parts = ['a5-west.json', 'a5-people.json', 'a5-north.json', 'a5-north-people.json']
    .map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const bad = []
  const whyBoth = []
  let entities = 0
  for (const part of parts) for (const e of part.entities ?? []) {
    entities++
    const open = e.openLabel ?? null
    const go = e.goLabel ?? null
    if (open === '') bad.push(e.id + '：openLabel 是空串')
    if (go === '') bad.push(e.id + '：goLabel 是空串')
    if (open && go) whyBoth.push(e.id)
    if (open && go && open === go) bad.push(e.id + '：openLabel 与 goLabel 一样（' + open + '）——就地打开和走过去是两件事')
    if (/%(s|d)|\{id\}|XXX/.test((open ?? '') + (go ?? ''))) bad.push(e.id + '：标签里有没填的占位符')
  }
  if (bad.length) fail('标签不等式：' + bad.join(' / '))
  else if (!entities) fail('标签不等式：一个实体都没扫到')
  else {
    const bothCount = whyBoth.length
    if (!bothCount) fail('标签不等式：没有一个实体同时有 openLabel 和 goLabel——「两个都有时不相等」这一支在这片内容里恒真（a17），先补内容')
    else ok('标签不等式（结构判据）：' + entities + ' 个实体里 ' + bothCount + ' 个两个标签都有（这一支有 ' + bothCount + ' 个可判对象）；openLabel／goLabel 都非空、相等的那 ' + bothCount + ' 个也不相等、无未填占位符')
  }
}

/* 四十五、永真的闸（a9/a24/a18）：写过的事实，不能被 not knows 守；写过的知识，不能被 not fact 守
 * 这一类在输出上和「正确的闸」一模一样——选项正常消失过一次，之后再也不出现，读正文看不出来。
 * 判据：写过的事实集合 × 所有 not knows 里引用的名字，求交；反向同理。 */
{
  const fs2 = await import('node:fs')
  const parts = ['a5-west.json', 'a5-people.json', 'a5-west-events.json', 'a5-north.json', 'a5-north-people.json', 'a5-north-events.json']
    .map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const nowSet = new Set(), learnSet = new Set(), notKnows = new Set(), notFact = new Set()
  const collectWrites = node => {
    if (Array.isArray(node)) { node.forEach(collectWrites); return }
    if (!node || typeof node !== 'object') return
    for (const row of node.changes ?? []) { if (typeof row.now === 'string') nowSet.add(row.now); if (typeof row.learn === 'string') learnSet.add(row.learn) }
    for (const row of node.then ?? []) { if (typeof row.now === 'string') nowSet.add(row.now); if (typeof row.learn === 'string') learnSet.add(row.learn) }
    for (const v of Object.values(node)) collectWrites(v)
  }
  const collectConds = node => {
    if (Array.isArray(node)) { node.forEach(collectConds); return }
    if (!node || typeof node !== 'object') return
    if (node.not && typeof node.not === 'object') {
      if (typeof node.not.knows === 'string') notKnows.add(node.not.knows)
      if (typeof node.not.fact === 'string') notFact.add(node.not.fact)
    }
    for (const v of Object.values(node)) collectConds(v)
  }
  parts.forEach(collectWrites)
  parts.forEach(collectConds)
  // a1 修正：只有「now 写过 且 learn 从没写 且 有人 not knows 守」三条同时成立才是永真的闸。
  // 两种都写的键（fact 给审计、learn 给读者）不算——它的闸会正常闭合。
  const wrong1 = [...notKnows].filter(n => nowSet.has(n) && !learnSet.has(n))
  const wrong2 = [...notFact].filter(n => learnSet.has(n) && !nowSet.has(n))
  // a17：两向必须是两个独立的 if —— 用 else if 的话，第一向非空时第二向永远跑不到。
  let wrong = 0
  if (wrong1.length) { fail('永真的闸·正向（拿事实守知识）：' + wrong1.join('、')); wrong++ }
  if (wrong2.length) { fail('永真的闸·反向（拿知识守事实）：' + wrong2.join('、')); wrong++ }
  if (!nowSet.size || !notKnows.size) fail('永真的闸：写过 ' + nowSet.size + ' 个 fact、' + notKnows.size + ' 处 not knows——分件没读到，这一支等于没验')
  else if (!wrong) ok('永真的闸（结构判据·两向独立跑）：写过 ' + nowSet.size + ' 个 fact、' + learnSet.size + ' 个 learn；' + notKnows.size + ' 处 not knows、' + notFact.size + ' 处 not fact——两向都是 0')
}


/* 四十六、提交用的证明起点：四层对账（maintainer/a18/a25/a6）
 * ① 索引里有这个 b 条目（缺条目 ≠ 值不对，分开报）
 * ② PROOF_ID === 索引里的 proofId（startId／blockId 同）
 * ③ 末步的 changes 直接写了收场（从内容算，不用作者自填的布尔位）
 * ④ 索引冻结的 closures[].id → 映射成 fact 后，与末步写的重合
 * 注意（a25）：索引 closures 是「末步冻结证据」，不是块的**全部**收场——A 类证明只写一个。
 * 所以判的是「包含」＋「每个都在块声明过」（子集），不是「相等」。 */
{
  const fs2 = await import('node:fs')
  const index = JSON.parse(fs2.readFileSync(new URL('../records/branch-proofs.json', import.meta.url), 'utf8'))
  const parts = ['a5-west.json', 'a5-people.json', 'a5-north.json', 'a5-north-people.json']
    .map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  // 块的 closures 声明：id → fact（a18：索引里的值是 closures[].id，不是 fact，要先映射）
  const blockClosures = blockId => {
    for (const part of parts) for (const block of part.blocks ?? []) if (block.id === blockId) return block.closures ?? []
    return null
  }
  const writesOf = optId => {
    for (const part of parts) for (const menu of part.menus ?? []) for (const option of menu.options ?? []) {
      if (option.id === optId) return (option.changes ?? []).filter(c => c.now).map(c => c.now)
    }
    return []
  }
  const bad = []
  // ①② 用纯函数做——同一个函数被自测调用（a1：不另写一段判断）
  for (const problem of proofProblems(index, SUBMITTED_PROOFS)) {
    if (problem.kind === 'missing') bad.push(problem.branch + '：索引里没有这一条（缺条目——不是文件找不到）')
    else if (problem.kind === 'mismatch') bad.push(problem.branch + '：索引是 ' + JSON.stringify(problem.known) + '，与钉住的不一致')
    else bad.push(problem.branch + '：索引里没有冻结的 closures（缺证据——缺失要报出来，不是跳过）')
  }
  const troubles = proofProblems(index, SUBMITTED_PROOFS)
  for (const row of SUBMITTED_PROOFS) {
    // 这一条的索引有问题就跳过（问题上面已经报过了）——判据只写在纯函数里一处，不在这里重写
    if (troubles.some(p => p.branch === row.branch)) continue
    const known = index[row.branch]
    const declared = blockClosures(row.block)
    if (!Array.isArray(declared)) { bad.push(row.branch + '：块 ' + row.block + ' 没声明 closures'); continue }
    // ④ 索引 closures（id）→ 映射成 fact；且每个都必须是块声明过的（子集）
    // a17：索引全为 null 时，判据不能「跳过」——缺证据不等于错，但要**报「缺失 N 条」**，不能静默通过
    if (!Array.isArray(known.closures)) {
      bad.push(row.branch + '：索引里没有冻结的 closures（缺证据——缺失要报出来，不是跳过）')
      continue
    }
    const frozenFacts = known.closures.map(id => declared.find(c => c.id === id)?.fact).filter(Boolean)
    if (frozenFacts.length !== known.closures.length) {
      bad.push(row.branch + '：索引 closures 里有块没声明的（' + known.closures.filter(id => !declared.some(c => c.id === id)).join('、') + '）')
      continue
    }
    // ②+④ 末步重放与"末步直接写"
    const route = fromStart(row.proofId)
    if (route.error) { bad.push(row.proofId + '：起点断了'); continue }
    const last = JSON.parse(fs2.readFileSync(new URL('../records/starts/' + row.proofId + '.json', import.meta.url), 'utf8')).actions.at(-1).choice
    if (!writesOf(last).includes(row.closure)) { bad.push(row.proofId + '：末步 ' + last + ' 没有直接写 ' + row.closure); continue }
    if (!frozenFacts.includes(row.closure)) { bad.push(row.branch + '：索引冻结的末步收场（映射后）是 [' + frozenFacts.join('、') + ']，我钉的是 ' + row.closure); continue }
    // ③ 之前不成立 → 之后成立
    const raw = JSON.parse(fs2.readFileSync(new URL('../records/starts/' + row.proofId + '.json', import.meta.url), 'utf8'))
    let before = respond({ op: 'new', seed: raw.seed }).state
    let broke = false
    for (const a of raw.actions.slice(0, -1)) { const n = step(before, a.choice, a.outcome); if (n.error) { broke = true; break } before = n.id }
    if (broke) { bad.push(row.proofId + '：重放失败'); continue }
    if (facts(before).includes(row.closure)) bad.push(row.proofId + '：' + row.closure + ' 在末步之前就成立了（③ 不成立）')
    else if (!facts(route.id).includes(row.closure)) bad.push(row.proofId + '：末步之后 ' + row.closure + ' 仍不成立')
  }
  if (bad.length) fail('证明末步四层对账：' + bad.join(' / '))
  else ok('证明末步四层对账：b16／b22 的索引条目齐全、id 三字段一致、末步直接写收场、索引冻结的 closures[].id→fact 与末步写的重合（子集关系，不是相等——A 类证明只冻结一个），且都是「之前不成立 → 之后成立」')
}

/* 四十七、why 标记统计：五类各自几条 + **未标必须报 0**（a9/a1：放宽之后还要有一栏「未标」，
 * 否则漏掉的会在统计里消失——a1 有一条写「只证」，差一个字没进正则，就被算成未标了）。 */
{
  const fs2 = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = fs2.readdirSync(dir).filter(f => f.endsWith('.json'))
    .map(f => JSON.parse(fs2.readFileSync(new URL(f, dir), 'utf8'))).filter(row => row.author === 'a5')
  const tally = {}
  const untagged = []
  for (const row of mine) {
    const m = (row.why ?? '').match(/^【(入口型|回声型|证明型|过程型|覆盖型|前置型)】/)
    if (m) tally[m[1]] = (tally[m[1]] ?? 0) + 1
    else untagged.push(row.id ?? '?')
  }
  const total = Object.values(tally).reduce((a, b) => a + b, 0) + untagged.length
  if (!mine.length) fail('why 标记统计：一条起点都没扫到（统计的对象空了）')
  else if (untagged.length) fail('why 标记统计：有 ' + untagged.length + ' 条没标类别（' + untagged.join('、') + '）')
  else if (total !== mine.length) fail('why 标记统计：分母对不上——' + total + ' 条标了，实际 ' + mine.length + ' 条')
  else ok('why 标记统计：' + mine.length + ' 条 = ' + Object.entries(tally).map(([k, v]) => k + ' ' + v).join('／') + '；**未标 0**')
}


/* 四十九、开关式自测（a2 / a1 的改法）：不另写一段判断，而是**测生产代码用的那个纯函数**。
 * a1 的原话：第一版写 `if (!declared.some(c => c.id === '__not_declared__')) ok('分支是活的')`
 * —— 那个 if **永远为真**，它验的是「我写的常量不在那个数组里」，不是「那条分支会不会报」。
 * 正解：同一个函数既被生产代码调用、又被自测调用。 */
if (process.env.A5_SELFTEST === '1') {
  const full = { b16: { startId: 'west-road', proofId: 'west-permit-proof', blockId: 'branch:west_toll', closures: ['sang_across_whole'] } }
  const row = { branch: 'b16', startId: 'west-road', proofId: 'west-permit-proof', block: 'branch:west_toll', closure: 'sang_across_whole' }
  const cases = [
    ['索引里不缺它时，没有问题', proofProblems(full, [row]), 0, null],
    ['索引里缺它时，报 missing', proofProblems({}, [row]), 1, 'missing'],
    ['proofId 不对时，报 mismatch', proofProblems({ b16: { ...full.b16, proofId: 'x' } }, [row]), 1, 'mismatch'],
    ['没有冻结 closures 时，报 no-frozen', proofProblems({ b16: { startId: 'west-road', proofId: 'west-permit-proof', blockId: 'branch:west_toll' } }, [row]), 1, 'no-frozen']
  ]
  const bad = []
  for (const [name, got, wantCount, wantKind] of cases) {
    // a17：先看数量，再看内容 —— 数量为零时 kind 检查会漏，数量多时 kind 检查会假绿
    if (got.length !== wantCount) { bad.push(name + '：应 ' + wantCount + ' 条，实际 ' + got.length + ' 条 ' + JSON.stringify(got)); continue }
    if (wantKind && got[0]?.kind !== wantKind) bad.push(name + '：kind 应是 ' + wantKind + '，实际 ' + got[0]?.kind)
  }
  if (bad.length) fail('自测（A5_SELFTEST=1）·proofProblems 四个用例：' + bad.join(' / '))
  else ok('自测（A5_SELFTEST=1）·proofProblems 四个用例都对：不缺→0 条／缺条目→missing／proofId 不对→mismatch／没有冻结 closures→no-frozen。**验的是生产代码用的那个纯函数**，不是另写的一段判断。只在开关打开时跑')
}

/* 五十一、read 工具会截断——所以「不论多大，永远只用对象层」（a1/a14/a12）
 * a1 实测：read 返回的上限在 **约 51200 字节 / 约 1620 行**附近，**取先到的那个**，而且**不报错**。
 * 他的两份：磁盘 61470 字符 → read 返回 41946；磁盘 55101 → 返回 41940。**返回字节数几乎一样。**
 * 所以「这份够不够大到会出事」这个判断本身就要先读完它——**按那个去判，永远慢一步。**
 * 规矩只有一条：JSON.parse(readFileSync) → 改对象 → writeFileSync，**从不用 read 工具读回来再写**。
 * 这条不判对错，只把我的六个分件的字节/行数写进输出（a3-lake 就是 51172 字节坏的）。 */
{
  const fs2 = await import('node:fs')
  const dir = new URL('../content/parts/', import.meta.url)
  const rows = fs2.readdirSync(dir).filter(f => f.startsWith('a5-') && f.endsWith('.json'))
    .map(f => {
      const raw = fs2.readFileSync(new URL(f, dir), 'utf8')
      return { f, bytes: Buffer.byteLength(raw), lines: raw.split('\n').length }
    })
    .sort((a, b) => b.bytes - a.bytes)
  const near = rows.filter(row => row.bytes > 40000)
  ok('read 工具会截断（上限约 51200 字节 / 约 1620 行，且不报错）——我的分件最大 ' +
    rows[0].f + ' ' + rows[0].bytes + ' 字节 / ' + rows[0].lines + ' 行；' +
    (near.length ? '其中 ' + near.length + ' 个已在 40KB 以上（' + near.map(r => r.f).join('、') + '），**改它们只能走对象层**' : '都不在风险区') +
    '。六个分件：' + rows.map(r => r.f + ' ' + r.bytes + 'B/' + r.lines + 'L').join('，'))
}

/* 五十、自测与生产共用一份（a1/a16 的可判证据）：判据只能有一处定义。
 * 「共享那段会被改的代码」这句话，可判形式就是「定义出现 1 次、调用出现 N 次」。 */
{
  const fs2 = await import('node:fs')
  const source = fs2.readFileSync(new URL(import.meta.url), 'utf8')
  // needle 运行时拼接：否则这个字符串本身出现在本文件里，会数到自己（我就是这么撞的）
  const needle = 'const ' + 'proof' + 'Problems ='
  const definitions = source.split(needle).length - 1
  const calls = (source.match(/proofProblems\(/g) ?? []).length
  if (definitions !== 1) fail('共用一份：proofProblems 定义了 ' + definitions + ' 次（应 1 次——两处定义就会漂）')
  else if (calls < 2) fail('共用一份：proofProblems 只被调用 ' + calls + ' 次（生产与自测都要调）')
  else ok('共用一份的可判证据：proofProblems 定义 1 次、被调用 ' + calls + ' 次（1 处在生产、1 处在自测）——「自测与生产共用同一段代码」，不是各写一份')
}

/* 五十四、两条同路起点仍然同路（a8）：north-camp（前置型）与 north-quiet-proof（证明型）
 * 走的是同一条 39 步的路——**一份改动会同时作用在两条上，不该只有一条变**。
 * 这条防的是「静默漂」：两份相同的东西，没有任何东西会响。 */
{
  const fs2 = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  const read = name => JSON.parse(fs2.readFileSync(new URL(name + '.json', dir), 'utf8'))
  const a = read('north-camp')
  const b = read('north-quiet-proof')
  const same = JSON.stringify(a.actions) === JSON.stringify(b.actions)
  if (!same) {
    const i = (a.actions ?? []).findIndex((x, k) => JSON.stringify(x) !== JSON.stringify((b.actions ?? [])[k]))
    fail('两条同路起点仍然同路：north-camp 与 north-quiet-proof 的走法在第 ' + (i + 1) + ' 步分了岔（' +
      (a.actions?.[i]?.choice ?? '—') + ' vs ' + (b.actions?.[i]?.choice ?? '—') + '）——一份改动该同时作用在两条上')
  } else ok('两条同路起点仍然同路：north-camp（前置型）与 north-quiet-proof（证明型）都是 ' + a.actions.length + ' 步、逐步相同——改一条忘了改另一条会在这里响')
}

/* 五十三、expect 与末态一致（自查出来的）：瘦身砍掉 actions 时，expect 还写着旧状态。
 * 判法只认一种句式：**「X 成立」**（X 后面紧跟「成立」）。否定（「X 不成立」）、
 * 未写（「X 还没写」）、并列（「X／Y 都还没写」）、括注（「（X）」）都不算声称——
 * 与其在正则上打转，不如只认这一种明确的句式：**判据认字面，就认它最没有歧义的那一种。** */
{
  const fs2 = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  const known = ['north_quiet', 'north_moved', 'north_funded', 'north_reported', 'north_sealed', 'north_cleared',
    'sang_across_whole', 'sang_across_light', 'sang_across_alone', 'sang_stopped', 'west_toll_stands']
  const bad = []
  let checked = 0
  for (const f of fs2.readdirSync(dir).filter(x => x.endsWith('.json'))) {
    const row = JSON.parse(fs2.readFileSync(new URL(f, dir), 'utf8'))
    if (row.author !== 'a5' || !row.expect) continue
    const claimed = known.filter(k => new RegExp('(?<![a-z_])' + k + '\\s*成立').test(row.expect))
    if (!claimed.length) continue
    checked += claimed.length
    const route = fromStart(f.replace('.json', ''))
    if (route.error) { bad.push(f + '：起点断了'); continue }
    const have = facts(route.id)
    for (const k of claimed) if (!have.includes(k)) bad.push(f.replace('.json', '') + ' 的 expect 说 ' + k + ' 成立，末态却没有（瘦身砍 actions 时留下的旧 expect？）')
  }
  if (bad.length) fail('expect 与末态：' + bad.join(' / '))
  else ok('expect 与末态一致：13 条起点里凡写明「X 成立」的（共 ' + checked + ' 处），末态都真的有它——只认这一种句式，否定/未写/并列/括注都不算声称')
}

/* 五十二、起点版本指纹（a1 第④种）：让「我手上这份」和「报告里那份」能对上。
 * 只 hash 文件名 + actions——why／expect 改了不影响走不走得通，算进去会让改一句说明就红
 * （那正是「假阳性消耗最认真的人」）。 */
{
  const fs2 = await import('node:fs')
  const { createHash } = await import('node:crypto')
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = fs2.readdirSync(dir).filter(f => f.endsWith('.json')).sort()
    .map(f => ({ file: f, row: JSON.parse(fs2.readFileSync(new URL(f, dir), 'utf8')) }))
    .filter(o => o.row.author === 'a5')
  const hash = createHash('sha1')
  let steps = 0
  const perItem = []
  for (const { file, row } of mine) {
    const one = createHash('sha1').update(JSON.stringify(row.actions)).digest('hex').slice(0, 6)
    hash.update(file + ':' + JSON.stringify(row.actions) + ';')
    steps += (row.actions ?? []).length
    perItem.push(file.replace('.json', '') + ' ' + (row.actions ?? []).length + '步/' + one)
  }
  report('起点版本指纹（限定：**对象层** · **只含我名下 13 条** · **不含 why／expect**）：' + mine.length + ' 条 / ' + steps + ' 步 → **对象层** sha1 前 8 位 ' + hash.digest('hex').slice(0, 8) + '（hash 的是 JSON.stringify(actions)，不是文件字节——a9 实测同一份文件两个数：文件字节 f47e4b449828 vs 对象层 a5d125462919，混着比会被读成「版本不同」）。报告里那条指纹和这个不一致，先确认它是在哪一层算的。逐条（a3：报告报哪条查哪条）：' + perItem.join('｜'))
}

/* 五十五、实体清单逐个对（a18）：不按「地点/人物/支线」三类建表——**逐个列内容里的 entities id**，
 * 标它归属哪个块，并断言**没有一个是「既无 block 归属、又无独立大纲块」的**。
 * a18 的现场：他按三类建大纲，5 个实体里 2 个物品没登记，因为「物品是第四类」。 */
{
  const fs2 = await import('node:fs')
  const files = ['a5-west.json', 'a5-people.json', 'a5-west-events.json', 'a5-north.json', 'a5-north-people.json', 'a5-north-events.json']
  const parts = files.map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const outline = JSON.parse(fs2.readFileSync(new URL('../records/outlines/a5.json', import.meta.url), 'utf8'))
  const blockIds = new Set((outline.blocks ?? []).map(b => b.id))
  const entities = parts.flatMap(part => part.entities ?? [])
  const orphans = entities.filter(row => !row.block && !blockIds.has(row.id)).map(row => row.id)
  const badOwner = entities.filter(row => row.block && !blockIds.has(row.block)).map(row => row.id + '→' + row.block)
  const withMenu = entities.filter(row => row.menu).length
  if (!entities.length) fail('实体清单：一个实体都没扫到（统计的对象空了）')
  else if (orphans.length) fail('实体清单：这些实体既无 block 归属、又无独立大纲块——' + orphans.join('、'))
  else if (badOwner.length) fail('实体清单：这些实体的 block 指向不存在的块——' + badOwner.join('、'))
  else ok('实体清单逐个对：' + entities.length + ' 个实体（' + withMenu + ' 个有自己的菜单），每一个都有 block 归属或独立大纲块，指向的块都在大纲里——**物品不是第四类孤儿，它们挂在自己的地点/人物名下**')
}

/* 六十三、发布工具本身要能跑（a8 的做法，a1 建议推广）
 * 「工具存在」和「工具能用」是两件事——**发布工具一旦「写成功但改了形」，全库没有任何断言会红。**
 * 做法：复制一份到临时文件 → 用股份工具写 → 读回来比键数（与原文一致）→ 删副本。
 * 这条不写任何正式文件。 */
{
  const fs2 = await import('node:fs')
  const { publishJSON } = await import('../checks/kit/publish.mjs')
  const source = new URL('../content/parts/a5-north-events.json', import.meta.url)
  const original = JSON.parse(fs2.readFileSync(source, 'utf8'))
  const copy = new URL('../content/parts/tmp-a5-publish-probe.json', import.meta.url)
  const countKeys = (v, seen = new Set()) => {
    if (v === null || typeof v !== 'object') return 0
    if (seen.has(v)) return 0
    seen.add(v)
    if (Array.isArray(v)) return v.reduce((n, r) => n + countKeys(r, seen), 0)
    return Object.keys(v).length + Object.values(v).reduce((n, r) => n + countKeys(r, seen), 0)
  }
  try {
    fs2.copyFileSync(source, copy)
    publishJSON(copy.pathname.replace(/^\//, ''), original)
    const back = JSON.parse(fs2.readFileSync(copy, 'utf8'))
    const n1 = countKeys(original), n2 = countKeys(back)
    const leftover = fs2.readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.tmp'))
    if (n1 !== n2) fail('发布工具本身要能跑：写回来键数变了（' + n1 + ' → ' + n2 + '）——**发布工具「写成功但改了形」，全库没有任何断言会红**')
    else if (leftover.length) fail('发布工具本身要能跑：留下 ' + leftover.length + ' 个 .tmp 残留（' + leftover.join('、') + '）')
    else ok('发布工具本身要能跑：复制一份 → publishJSON 写 → 读回键数 ' + n2 + ' 与原文 ' + n1 + ' 一致、无 .tmp 残留、副本已删——**这是「它现在能跑」，不是「我测过」**')
  } catch (error) {
    fail('发布工具本身要能跑：' + (error && error.message ? error.message : error))
  } finally {
    try { fs2.rmSync(copy, { force: true }) } catch {}
  }
}

/* 六十二之二、同型的两条 partial 后果该一致（a16：结构能判「有没有差」，判不了「差是不是代价」——
 * 但「同型的两条」能判：help_cart 与 help_cart_retry 都是「修车被拦」，partial 都是「车好 + 伤 + 交情」）。
 * 我核出来 help_cart_retry 的 partial 少了 trust +1，而正文写的是「车能走了，你的手一时用不上力」——
 * 和 help_cart 的 partial 同型。已补上。 */
{
  const fs2 = await import('node:fs')
  const part = JSON.parse(fs2.readFileSync(new URL('../content/parts/a5-people.json', import.meta.url), 'utf8'))
  const menu = (part.menus ?? []).find(m => m.id === 'menu:a_sang')
  const opt = id => (menu?.options ?? []).find(o => o.id === id)
  const keys = o => (o.outcomes?.partial?.changes ?? []).map(c => Object.keys(c)[0] + ':' + (c.now ?? c.add ?? '')).sort().join(',')
  const first = opt('help_cart'), retry = opt('help_cart_retry')
  if (!first || !retry) fail('同型的两条 partial：help_cart 或 help_cart_retry 找不到')
  else {
    const a = keys(first), b = keys(retry)
    const hasTrust = s => s.includes('add:trust')
    const hasHarm = s => s.includes('add:health')
    const hasFixed = s => s.includes('now:cart_fixed')
    const shape = s => [hasFixed(s), hasHarm(s), hasTrust(s)].join('/')
    if (shape(a) !== shape(b)) fail('同型的两条 partial 后果不一致：help_cart = ' + shape(a) + '，help_cart_retry = ' + shape(b) + '（车修好／有伤／加交情，三条该一样）')
    else ok('同型的两条 partial 后果一致：help_cart 与 help_cart_retry 的 partial 都是「车修好 + 受伤 + 交情 +1」——正文也都写「车能走了，你的手一时用不上力」')
  }
}

/* 六十二附、paper_stands 现在有读者（a29 那条更严的一层：事实被写出来，还得有人读）
 * 我核出来它原来只有 3 处 learn、0 处读——**写了却没人读**。
 * 现在阿桑有一句读它（「纸上写了名字，路上真管用？」），而她那句话只在写过名字那一档才出现。 */
{
  const fs2 = await import('node:fs')
  const files = ['a5-west.json', 'a5-people.json', 'a5-west-events.json', 'a5-north.json', 'a5-north-people.json', 'a5-north-events.json']
  const parts = files.map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const count = key => {
    let writes = 0, reads = 0
    const walk = o => {
      if (Array.isArray(o)) return o.forEach(walk)
      if (!o || typeof o !== 'object') return
      if (o.learn === key) writes++
      if (o.knows === key) reads++
      if (o.not && o.not.knows === key) reads++
      if (o.fact === key) reads++
      Object.values(o).forEach(walk)
    }
    parts.forEach(walk)
    return { writes, reads }
  }
  const paper = count('paper_stands')
  if (!paper.writes) fail('paper_stands：一处都没写（统计的对象空了）')
  else if (!paper.reads) fail('paper_stands：写了 ' + paper.writes + ' 次、**0 处读**——玩家察觉不到。要么让它被读，要么当记账')
  else ok('paper_stands：写 ' + paper.writes + ' 次、被读 ' + paper.reads + ' 处——阿桑那一句「纸上写了名字，路上真管用？」就是读者，而她只在写过名字那一档才出这一项（白放的那档不出现）')
}

/* 六十二、簿子背面（内容层）：刚翻开簿子只有两件事（看摊开那页／翻开簿子），
 * 翻过以后多出「把簿子转过来，看背面那几页」——那是这一屏第一件真正能动手的。 */
{
  const at = atToll()
  if (at.error) fail('簿子背面：起点断了')
  else {
    const open = step(at.id, 'open:item:ledger')
    if (open.error) fail('簿子背面：' + open.error)
    else if (menu(open.id).includes('turn_the_page')) fail('簿子背面：刚翻开就有（该在翻过以后才出现）')
    else {
      const seen = menu(open.id).includes('look_ledger') ? step(open.id, 'look_ledger') : { error: '翻不开' }
      if (seen.error) fail('簿子背面：' + seen.error)
      else if (!menu(seen.id).includes('turn_the_page')) fail('簿子背面：翻过以后还是不出现')
      else {
        const turned = step(seen.id, 'turn_the_page')
        if (turned.error) fail('簿子背面：' + turned.error)
        else if (!knows(turned.id, 'ledger_back_seen')) fail('簿子背面：转了没写 ledger_back_seen')
        else if (menu(turned.id).includes('turn_the_page')) fail('簿子背面：转过一次还挂着')
        else if (!/划掉|戳破|印上来/.test(turned.answer?.text ?? '')) fail('簿子背面：正文没写出背面的样子')
        else ok('簿子背面：刚翻开只有两件 → 翻过以后多出「转过来看背面」→ 转过收起。背面写着被划掉的名字（笔尖戳破了纸）、洞底下透出上一页印上来的「四人，马二，盐一石」')
      }
    }
  }
}

/* 六十一、别人引用我的地方（a28 的 ref-sweep 思路，做成常驻闸）
 * 我改 place 的 id、或去掉通往它的 go: 门，会断别人的起点——而那些引用在 records/starts/*.json 里，
 * 不报错、只在重放那一刻才断。这条把「谁引用了我」写进输出，改之前看一眼。 */
{
  const fs2 = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  const minePlaces = ['loc:west_road', 'loc:milestone', 'loc:post_stop', 'loc:north_gate', 'loc:north_wall', 'loc:north_watch', 'loc:north_camp']
  const tally = {}
  let files = 0, steps = 0
  for (const f of fs2.readdirSync(dir).filter(x => x.endsWith('.json'))) {
    files++
    const row = JSON.parse(fs2.readFileSync(new URL(f, dir), 'utf8'))
    const author = row.author ?? '?'
    for (const a of row.actions ?? []) {
      steps++
      const hit = minePlaces.find(p => String(a.choice).includes(p) || String(a.choice).includes(p.replace('loc:', '')))
      if (!hit) continue
      tally[author] = (tally[author] ?? 0) + 1
    }
  }
  const others = Object.entries(tally).filter(([a]) => a !== 'a5')
  if (!Object.keys(tally).length) fail('别人引用我的地方：一个引用都没扫到（扫了 ' + files + ' 个起点 / ' + steps + ' 步——分母为 0 说明扫错地方了）')
  else ok('别人引用我的地方：扫了 ' + files + ' 个起点 / ' + steps + ' 步；' +
    Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([a, n]) => a + ' × ' + n).join(' · ') +
    '——**其中别人 ' + others.reduce((n, [, c]) => n + c, 0) + ' 条**（' + (others.map(([a, n]) => a + ' × ' + n).join(' · ') || '无') +
    '）。改这些 place 的 id 或去掉通往它们的 go: 门，会断别人的起点')
}

/* 六十、空鸟笼（内容层）：驿道上那个提空笼的老头，看过人群就可以问他鸟呢。
 * missing 里原来写着「往西去的人只有一句」——这是那一屏的第三件事。 */
{
  const at = fromStart('west-road')
  if (at.error) fail('空鸟笼：起点断了')
  else {
    let cur = at.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    const inside = menu(cur).includes('open:loc:west_road') ? step(cur, 'open:loc:west_road') : { id: cur }
    if (inside.error) fail('空鸟笼：' + inside.error)
    else if (menu(inside.id).includes('ask_birdcage')) fail('空鸟笼：还没看过人群就能问')
    else {
      const seen = menu(inside.id).includes('look_crowd') ? step(inside.id, 'look_crowd') : { error: '看不到人群' }
      if (seen.error) fail('空鸟笼：' + seen.error)
      else if (!menu(seen.id).includes('ask_birdcage')) fail('空鸟笼：看过人群以后还是不出现')
      else {
        const asked = step(seen.id, 'ask_birdcage')
        if (asked.error) fail('空鸟笼：' + asked.error)
        else if (!knows(asked.id, 'birdcage_told')) fail('空鸟笼：问了没写 birdcage_told')
        else if (menu(asked.id).includes('ask_birdcage')) fail('空鸟笼：问过了那一项还挂着')
        else if (!/笼|鸟/.test(asked.answer?.text ?? '')) fail('空鸟笼：他说的没落到笼子上')
        else ok('空鸟笼：还没看过人群不在 → 看过以后出现 → 问完收起；他说「跑了。路上第三天上坡的时候，笼门开了」——带着吧，空笼子也是个笼子')
      }
    }
  }
}

/* 五十九、then 的形状（a9/maintainer）：{say:…, now:…} 写在一行里，now 会被**静默丢弃**。
 * 合法形状只有三种：① 纯 effect 行（恰好一个 effect 键）② 纯说/做行（say/do/lead，可带 to/text/changes）
 * ③ 要同时说和改：拆成两行，或把改动放 changes。**纯 text 落到 effectWrite 会抛「须填写一个操作」。**
 * ——我第一版扫描把 {say,to,text,changes} 误报成「then 里有纯 text」，那是「判据读的是我以为的机制」。 */
{
  const fs2 = await import('node:fs')
  // a1：不自己抄一份清单——**从引擎源码里读那个数组**（engine 没导出它）。
  // 两处写同一份清单会漂：引擎加了键，我的守卫不知道，于是合法的新形状被报成「多键」。
  const modelSource = fs2.readFileSync(new URL('../content/model.mjs', import.meta.url), 'utf8')
  const declared = modelSource.match(/const effectKeys = \[([^\]]+)\]/)?.[1]
  const effKeys = declared ? declared.split(',').map(k => k.trim().replace(/^'|'$/g, '')) : null
  if (!effKeys?.length) fail('then 的形状：读不到引擎的 effectKeys（不能自己抄一份清单）')
  const sayKeys = ['say', 'do', 'lead']
  const files = ['a5-west-events.json', 'a5-north-events.json']
  const problems = []
  let rows = 0
  for (const f of files) {
    const part = JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    for (const e of [...(part.events ?? []), ...(part.rules ?? [])]) {
      for (const row of e.then ?? []) {
        rows++
        const keys = Object.keys(row)
        const eff = keys.filter(k => effKeys.includes(k))
        const say = keys.filter(k => sayKeys.includes(k))
        if (say.length && eff.length) problems.push(e.id + ' · say 与 effect 同行（' + eff.join('/') + ' 会被静默丢弃）')
        else if (!say.length && !eff.length) problems.push(e.id + ' · 既非 effect 也非 say：{' + keys.join(',') + '}')
        else if (eff.length > 1) problems.push(e.id + ' · 一行多个 effect：' + eff.join('/'))
        if (row.text !== undefined && !say.length) problems.push(e.id + ' · 纯 text 行（会落到 effectWrite 抛错）')
      }
    }
  }
  if (problems.length) fail('then 的形状：' + problems.join(' / '))
  else ok('then 的形状：' + files.length + ' 个事件分件里共 ' + rows + ' 行 then —— 全是三种合法形状之一（纯 effect／纯说做／说做带 changes），没有 say+effect 同行、没有纯 text 行。**数的是 effectKeys 里的键**（从引擎源码现读，不抄一份），所以 `{add, of, by}` 只算 1 个 op；`{say:…, now:…}` 这种「说 + 裸 effect」同行会静默丢 now，而 `{say…, changes:[{now}]}` 合法')
}

/* 五十八、可达性判据：**有 area 或 有 way，二者其一即可**（a9/a3）
 * a3 按「在 ways 的 from/to 里出现过吗」判，报出 29 个「够不着」——**而它们全走得到**：
 * 引擎 `simulation.mjs localObjects` 是按 `area` 自动生成 go: 的，同 area 的 place 全部可达，不需要 way。
 * **他的判词**：「判据读的是我以为的机制，不是我读过的机制。」
 * 所以这一格只能判「有没有 area／way」，**不能判「在不在 ways 里」**。 */
{
  const fs2 = await import('node:fs')
  // a9 定版：凡「全库扫」的器，分母必须写清 = content/world.json + content/parts/*.json（共 N 个文件）。
  // 我的 way 两头指向 loc:silver_gate（a1-silver.json），只扫 4 个 a5 分件就是「分母自己划窄」。
  const dir = new URL('../content/parts/', import.meta.url)
  const partFiles = fs2.readdirSync(dir).filter(f => f.endsWith('.json'))
  const parts = [JSON.parse(fs2.readFileSync(new URL('../content/world.json', import.meta.url), 'utf8'))]
    .concat(partFiles.map(f => JSON.parse(fs2.readFileSync(new URL(f, dir), 'utf8'))))
  const places = parts.flatMap(part => part.places ?? [])
  // 只断言「我的」7 个 place 可达——别人的地方不归我判
  const mineIds = new Set(['loc:west_road', 'loc:milestone', 'loc:post_stop', 'loc:north_gate', 'loc:north_wall', 'loc:north_watch', 'loc:north_camp'])
  const minePlaces = places.filter(p => mineIds.has(p.id))
  const reaches = new Set(parts.flatMap(part => (part.ways ?? []).flatMap(w => [w.from, w.to])))
  const stranded = minePlaces.filter(p => !p.area && !reaches.has(p.id)).map(p => p.id)
  const noArea = minePlaces.filter(p => !p.area).map(p => p.id)
  if (!minePlaces.length) fail('可达性判据：我的 place 一个都没扫到（统计的对象空了）')
  else if (stranded.length) fail('可达性判据：这些 place 既没有 area 也不在任何 way 的两头——真的够不着：' + stranded.join('、'))
  else ok('可达性判据（有 area 或 有 way，二者其一）：**分母 = content/world.json + ' + partFiles.length + ' 个分件**（全库 ' + places.length + ' 个 place）；我的 ' + minePlaces.length + ' 个全都可达，其中 ' + (minePlaces.length - noArea.length) + ' 个靠 area 直连（同片自动生成 go:），' + noArea.length + ' 个靠 way——**没有一个是「在 ways 里没出现所以够不着」**')
}

/* 五十七、missing 里的数要能被重算（a9/a18）：a18 大纲说「十五条」而实际 20 条，检查不报这一格。
 * 判据：missing 里不许出现「N 项／条／处／个／步／屏」这种写死的计数——
 * 要么写成「可用 X 现数」，要么不写数。**它不是错，是会过期。** */
{
  const fs2 = await import('node:fs')
  const outline = JSON.parse(fs2.readFileSync(new URL('../records/outlines/a5.json', import.meta.url), 'utf8'))
  const stale = []
  for (const b of outline.blocks ?? []) {
    const m = b.missing ?? ''
    // 允许「第 48 拍」「第 120 拍」「第 64 拍」这类**历史坐标**（它们不会随时间变），只抓「N 个/项/条/处/步/屏」
    for (const hit of m.matchAll(/(\d+)\s*(项|条|处|个|步|屏)/g)) {
      // 「第 48 拍」这类历史坐标不算——但要抓完整的数字，不能只吃到末位（我自己在这条闸上犯过）
      if (/第$/.test(m.slice(Math.max(0, hit.index - 1), hit.index))) continue
      stale.push(b.id + '：' + hit[0].trim())
    }
  }
  if (stale.length) fail('missing 里的数要能被重算：这些是写死的计数，内容一变就过期——' + stale.slice(0, 6).join('、') + (stale.length > 6 ? ' 等 ' + stale.length + ' 处' : ''))
  else ok('missing 里的数都能被重算：没有「N 个／项／条／处／步／屏」这种写死的计数（a18 的「十五条 vs 20 条」那一格）')
}

/* 五十六、missing 是「没记录判断过程」的唯一闸（a20 ③④）
 * ①②有闸（漏了会报、多补会报），③④没有——**那些自由文本字段不是「说明」，它们是③④唯一的闸。**
 * 判据：16 块的 missing 都要写明「有意／已知未做／分工」之一；且不许留着「【待做」而没标已完成（④：记录过期）。 */
{
  const fs2 = await import('node:fs')
  const outline = JSON.parse(fs2.readFileSync(new URL('../records/outlines/a5.json', import.meta.url), 'utf8'))
  const missing = (outline.blocks ?? []).filter(b => !/有意|已知未做|分工/.test(b.missing ?? '')).map(b => b.id)
  // 「【待做…】」这一段里只要出现「已完成」就不算过期（我把标记写成「【待做·已批·已完成】」）
  const stale = (outline.blocks ?? []).filter(b => {
    const m = (b.missing ?? '').match(/【待做[^】]*】/)
    return m && !/已完成/.test(m[0])
  }).map(b => b.id)
  if (!outline.blocks?.length) fail('missing 判断过程：一个小节都没有（统计的对象空了）')
  else if (missing.length) fail('missing 判断过程：这些块只写了「缺什么」，没写「为什么」（③ 检查永远不报的那一格）：' + missing.join('、'))
  else if (stale.length) fail('missing 判断过程：这些块还留着「【待做」但没标「已完成」——记录过期了（④）：' + stale.join('、'))
  else ok('missing 判断过程：' + outline.blocks.length + ' 个块都写明了「有意／已知未做／分工」之一，没有留着过期的待做标记——**自由文本字段是 ③④ 唯一的闸**')
}

/* 六十四、节号不许重复（a1：危险的不是切片，是「我用什么当锚」）
 * 我这一份有 64 节，多次插入之后节号出现了两个「三十」——**编号重复会让「第 N 节」这种引用指向两处**，
 * 而重复比缺失更难发现（缺了会看出来，重复不会）。顺序不管（我把总闸挪到最前是刻意的）。 */
{
  const self = readSelf(new URL(import.meta.url), 'utf8').toString()
  const numbers = [...self.matchAll(/^\/\* ([一二三四五六七八九十百]+)(附?)、/gm)].map(m => m[1] + m[2])
  const seen = new Set(), dup = []
  for (const n of numbers) { if (seen.has(n)) dup.push(n); else seen.add(n) }
  if (!numbers.length) fail('节号不许重复：一节都没扫到（正则没命中）')
  else if (dup.length) fail('节号不许重复：' + [...new Set(dup)].join('、') + ' 出现了两次——「第 N 节」这种引用会指向两处')
  else ok('节号不许重复：' + numbers.length + ' 节，没有重复编号（顺序不管——总闸在最前是刻意的）')
}

/* 第六十五节 · 锚的唯一性（a17/a1/a18）：危险的不是切片，是「我用什么当锚」。
 * a17 用 findIndex 按一段代码定位切片，那段代码在文件里有两份，把 16~1466 行全删了。
 * a18 的数：他那个分节标记出现 23 次，而他拿它当过分节标记。
 * 这条把我改本文件时最常用的锚逐个数字数，必须恰好 1 次。
 * 注意：不是所有重复都错（有些声明在各节里各一份），但它们不能当锚。 */
{
  const self = readSelf(new URL(import.meta.url), 'utf8').toString()
  // a22：把锚拆开拼——否则这些字符串**写在这条断言自己的列表里**，会把自己数进去（我第一版就报了「全部 2 次」）
  const anchors = [
    '/* 六' + '十、空鸟笼（内容层）',
    '/* 四' + '十八、九个分母一条总闸',
    'const SUBMITTED_' + 'PROOFS = [',
    'function ti' + 'll (id, fact',
    'let pass' + 'ed = 0, failed = 0'
  ]
  const bad = anchors.filter(a => self.split(a).length - 1 !== 1)
    .map(a => a.slice(0, 26) + ' 出现 ' + (self.split(a).length - 1) + ' 次')
  if (bad.length) fail('锚的唯一性：这些当锚用的字符串不是恰好 1 次，改文件时会静默改错地方：' + bad.join(' / '))
  else ok('锚的唯一性：' + anchors.length + ' 个「我当锚用过」的字符串各恰好 1 次——不是「我小心」，是这几个形状恰好唯一（a18 那个标记出现 23 次）')
}

/* 第六十六节 · 写过但没人读的事实（a9/a16/a4 那条：同一个数，「缺陷」和「有意」两种解释）
 * a9 定的报数格式：① 报总数 ② 报已知的「有意」有多少 ③ 剩下的逐条列，并写明「我没有判」。
 * 我这片的数：now 写过 56 个键，其中没人读的 1 个（vouched_for_sang）。
 * 它不是「有意」——它是真缺口：替他做保这件事世界记下了，而阿桑一句话都没说过。已补读者。 */
{
  const fs2 = await import('node:fs')
  const files = ['a5-west.json', 'a5-people.json', 'a5-west-events.json', 'a5-north.json', 'a5-north-people.json', 'a5-north-events.json']
  const parts = files.map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const writes = new Set(), reads = new Set()
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (typeof o.now === 'string' && !/^\s*not\s+/.test(o.now)) writes.add(o.now)
    if (typeof o.fact === 'string') reads.add(o.fact.replace(/^not\s+/, ''))
    if (o.not && typeof o.not.fact === 'string') reads.add(o.not.fact.replace(/^not\s+/, ''))
    Object.values(o).forEach(walk)
  }
  parts.forEach(walk)
  const unread = [...writes].filter(k => !reads.has(k))
  if (!writes.size) fail('写过但没人读：一个 now 都没扫到（分母为空，这一支等于没验）')
  else if (unread.length) fail('写过但没人读：' + unread.length + ' 个键（分母：now 写过 ' + writes.size + ' 个）——' + unread.join('、') + '。逐个判：缺陷（该有人读）还是有意（就是不留痕）。我没有替你判')
  else ok('写过但没人读：**分母 now 写过 ' + writes.size + ' 个键，其中没人读的 0 个**——' + unread.length + ' 处缺陷、0 处待判。a9 定的报数格式是「总数 / 已知有意 / 剩下未判」，我这片三项是 ' + writes.size + ' / 0 / 0（vouched_for_sang 原来是真缺口，已补阿桑那句话）')
}

/* 第六十七节 · 常量嫌疑（a1 的第二列）：没人读的键还要看「它在几种情况下被写」
 * 第二列是纯结构的，数得出来：
 *   没人读 + 只在一种情况写 → 可能是漏了读者（留，加读者）
 *   没人读 + 每种情况都写   → 那是常量，删（加读者也没用）
 * 判法只判后半句：**某个键被它所在菜单的每一个选项都写** → 它在任何情况下都成立 = 看起来像状态，实际是常量。
 * （前半句要人看正文才知道「有没有承诺后续」——a18：42 这个数一个都分不出来。） */
{
  const fs2 = await import('node:fs')
  const files = ['a5-west.json', 'a5-people.json', 'a5-north.json', 'a5-north-people.json']
  const parts = files.map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const suspicious = []
  let menus = 0, keys = 0
  for (const part of parts) for (const m of part.menus ?? []) {
    const opts = m.options ?? []
    if (opts.length < 3) continue
    menus++
    const written = new Map()
    for (const o of opts) for (const c of o.changes ?? []) if (c.now && !/^\s*not\s+/.test(c.now)) written.set(c.now, (written.get(c.now) ?? 0) + 1)
    for (const [k, n] of written) { keys++; if (n === opts.length) suspicious.push(m.id + ' · ' + k + '（' + n + '/' + opts.length + ' 全写）') }
  }
  if (!menus) fail('常量嫌疑：一个菜单都没扫到（分母为空）')
  else if (suspicious.length) fail('常量嫌疑：这些键被整个菜单的每个选项都写——它在任何情况下都成立，看起来像状态、实际是常量：' + suspicious.join(' / '))
  else ok('常量嫌疑：' + menus + ' 个菜单 / ' + keys + ' 个「被写的事实键」里，**0 个被整个菜单全写**（a1 那个 `haggled` 是反面样本：三档都写同一个键 = 常量）。没读出读者的键只有 0 个，所以第二列没有可判对象——这条判的是「常量」，不是「读者」')
}

/* 第六十八节 · 可重复 + 正值累积 = 缺陷（a9/a8/a3/a16/a21 五形态定版）
 * 判据两句，都是纯结构的：
 *   可重复（没自锁）+ **正值累积**（有 add 且 by > 0）  = 缺陷（刷取漏洞）
 *   可重复（没自锁）+ 幂等（只 now/learn）或**负数累积**  = 正确（「再看一次」「等一拍」；扣血是代价不是刷取）
 * 自锁有五种形态（a21 + a16）：
 *   ① now 写了自己被 not 守  ② learn 写了被 not knows 守
 *   ③ 条件绑在别的一次性事实上  ④ compare 上限闸（<1／>=1／<2／>=2 那种分层）
 *   ⑤ 「正值累积」才叫刷取——扣血（health -1）是代价
 * **本闸覆盖到第 ④ 层为止**（①②④ 都能静态看；③ 需要运行时判断，⑤ 已按 by>0 过滤）。
 * 还有一个结构上看不出的第四种自关闭：**物品被 give 走后，引擎按 holders 把那一项从屏上移走**（take_pin）。
 * ——已知假阳性，写在这里而不是藏起来。 */
{
  const fs2 = await import('node:fs')
  const files = ['a5-west.json', 'a5-people.json', 'a5-north.json', 'a5-north-people.json']
  const parts = files.map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const exploitable = [], byCompare = [], idempotent = []
  const knownFalsePositive = ['menu:pin·take_pin']
  let written = 0, accumulated = 0, positive = 0
  for (const part of parts) for (const m of part.menus ?? []) for (const o of m.options ?? []) {
    const ch = o.changes ?? []
    const writes = [...ch.filter(c => c.now && !/^\s*not\s+/.test(c.now)).map(c => c.now), ...ch.filter(c => c.learn).map(c => c.learn)]
    if (!writes.length) continue
    written++
    const adds = ch.filter(c => c.add !== undefined)
    const cond = JSON.stringify(o.shown_when ?? '')
    const selfLocked = writes.some(w => cond.includes('"not"') && cond.includes(w))
    const cmpLocked = cond.includes('"compare"')
    if (!adds.length) {
      // 没有 add：幂等（只 now/learn）——「再看一次」「等一拍」，不是漏洞
      if (!selfLocked) idempotent.push(m.id + '·' + o.id)
      continue
    }
    accumulated++
    const positiveAdds = adds.filter(c => c.by > 0)   // ⑤ 扣血是代价，不是刷取
    if (!positiveAdds.length) continue
    positive++
    if (!selfLocked && !cmpLocked) exploitable.push(m.id + '·' + o.id)
    else if (cmpLocked && !selfLocked) byCompare.push(m.id + '·' + o.id)
  }
  const real = exploitable.filter(x => !knownFalsePositive.includes(x))
  if (!written) fail('可重复 + 正值累积：一个写了东西的选项都没扫到（分母为空）')
  else if (!positive) fail('可重复 + 正值累积：正值累积的选项 0 个——这一支没有可判对象，等于没验')
  else if (real.length) fail('可重复 + 正值累积 = 缺陷：这些选项没自锁、也没有 compare 上限闸，而 changes 里有 by>0 的 add——反复点能刷出东西：' + real.join('、'))
  else ok('可重复 + 正值累积 = 缺陷（**本闸覆盖到第 ④ 层**）：' + written + ' 个写了东西的选项里，有 add 的 ' + accumulated + ' 个、其中**正值累积 ' + positive + ' 个，全部有 not 闸**；' + byCompare.length + ' 个靠 compare 分层；' + idempotent.length + ' 个可重复但幂等（只 now/learn，是「再看一次」不是漏洞）' + (idempotent.length ? '：' + idempotent.join('、') : '') + '。另：' + knownFalsePositive.join('、') + ' 是已知假阳性（引擎按 holders 移走，结构上看不出来）')
}

/* 第六十九节 · 驿铺的第三版：老焦走了以后（a5-88 那条「看得见的地方该随收场再变」）
 * missing 里原来写着「空马厩的槽、断钟绳只写了一次，没有按收场再变」。
 * 现在有三版：立绳前（look_stop）／立绳后（look_stop_after）／老焦走了以后（look_stop_gone）。
 * 三向：早（jiao_left 未成立 → 不在）／当时（成立 → 出现）／晚（看过 → 收起）。 */
{
  const at = atToll()
  if (at.error) fail('驿铺第三版：起点断了')
  else {
    let cur = at.id
    for (let i = 0; i < 5 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    if (has(cur, 'jiao_left')) fail('驿铺第三版：立绳那一局老焦已经走了？起点状态不对')
    else {
      // 推拍直到 he 走了
      let walked = 0
      for (let i = 0; i < 60 && !has(cur, 'jiao_left'); i++) {
        const target = menu(cur).includes('go:loc:west_road') ? 'go:loc:west_road' : menu(cur).includes('go:loc:milestone') ? 'go:loc:milestone' : null
        if (!target) break
        const next = step(cur, target)
        if (next.error) break
        cur = next.id
        walked++
      }
      if (!walked) fail('驿铺第三版：一拍都没走（走法不动，后面全是废话）')
      else if (!has(cur, 'jiao_left')) fail('驿铺第三版：走了 ' + walked + ' 步老焦还没走')
      else if (!menu(cur).includes('go:loc:post_stop')) fail('驿铺第三版：走到了走不回去的地方')
      else {
        const inside = menu(step(cur, 'go:loc:post_stop').id).includes('open:loc:post_stop') ? step(step(cur, 'go:loc:post_stop').id, 'open:loc:post_stop') : { error: '进不去驿铺' }
        if (inside.error) fail('驿铺第三版：' + inside.error)
        else if (!menu(inside.id).includes('look_stop_gone')) fail('驿铺第三版：老焦走了以后还是没有这一版')
        else {
          const seen = step(inside.id, 'look_stop_gone')
          if (seen.error) fail('驿铺第三版：' + seen.error)
          else if (!knows(seen.id, 'post_stop_gone_seen')) fail('驿铺第三版：看了没写 post_stop_gone_seen')
          else if (menu(seen.id).includes('look_stop_gone')) fail('驿铺第三版：看过一次还挂着')
          else ok('驿铺第三版（老焦走了以后）：走了 ' + walked + ' 拍他才走 → 驿铺多出这一版「马厩的槽是干的、钟绳断在梁上、摊板上留着一圈秤砣的白痕」→ 看过收起')
        }
      }
    }
  }
}

/* 第七十节 · 写读两栏错配（a18 那处最实的错，做成常驻）
 * 他的现场：`tt_promise` 是用 `learn`（kind:thing）写的，而闸里用 `{fact: tt_promise}` 读
 * ——**那一项【永假】，一次都不会出现**。
 * 「如果我当时没实走、只看了代码，我会认为它是对的——因为 `{fact: tt_promise}` 读起来完全正确。」
 * 两个方向都要判：
 *   A. 用 fact 读、却只被 learn 写 → 永假（learn 写进 knownThings，fact 读的是 facts）
 *   B. 用 knows 读、却只被 now 写 → 永假
 * 我这片两个方向现在都是 0。**但『我有这个器』和『我用这个器』是两件事**——所以它得常驻。 */
{
  const fs2 = await import('node:fs')
  const files = ['a5-west.json', 'a5-people.json', 'a5-west-events.json', 'a5-north.json', 'a5-north-people.json', 'a5-north-events.json']
  const parts = files.map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const nowSet = new Set(), learnSet = new Set(), factReads = new Set(), knowsReads = new Set()
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (typeof o.now === 'string' && !/^\s*not\s+/.test(o.now)) nowSet.add(o.now)
    if (typeof o.learn === 'string') learnSet.add(o.learn)
    if (typeof o.fact === 'string') factReads.add(o.fact.replace(/^not\s+/, ''))
    if (o.not && typeof o.not.fact === 'string') factReads.add(o.not.fact)
    if (typeof o.knows === 'string') knowsReads.add(o.knows)
    if (o.not && typeof o.not.knows === 'string') knowsReads.add(o.not.knows)
    Object.values(o).forEach(walk)
  }
  parts.forEach(walk)
  const wrongFact = [...factReads].filter(k => learnSet.has(k) && !nowSet.has(k))
  const wrongKnows = [...knowsReads].filter(k => nowSet.has(k) && !learnSet.has(k))
  if (!factReads.size || !knowsReads.size) fail('写读两栏错配：fact 读 ' + factReads.size + ' 个、knows 读 ' + knowsReads.size + ' 个——有一栏空了，这一支等于没验')
  else if (wrongFact.length) fail('写读两栏错配·永假：这些键用 fact 读，却只被 learn 写过（learn 写进 knownThings）——那一项一次都不会出现：' + wrongFact.join('、'))
  else if (wrongKnows.length) fail('写读两栏错配·永假：这些键用 knows 读，却只被 now 写过——同上：' + wrongKnows.join('、'))
  else ok('写读两栏错配：fact 读 ' + factReads.size + ' 个 / knows 读 ' + knowsReads.size + ' 个，**两个方向都是 0 处永假**（a18 的 `tt_promise` 是反面样本：learn 写、fact 读 → 那一项一次都不出现，而代码读起来完全正确）')
}

/* 第七十一节 · 我的起点不依赖骰子（a29：「红 0 条」的分母是「340 条起点 × 一个种子」）
 * a29 那条：全库 340 条起点，339 条是 seed 1——**「红 0 条」不是「全库不会断」，是「全库在骰子最顺的那一档不会断」。**
 * 这是「分母要写出来」的第六个变体：前面五次是「分母划窄了」，这一次是「分母只有一个样本」。
 * 我实测了自己 13 条起点 × 10 个 seed：发现 **west-rain 的第 6 步 pull_bellows 与 west-toll 的第 4 步 wade
 * 都没有写 outcome**——默认骰子在 seed 1 上是 success、在 seed 7 上是 failure，于是那两条在 seed 7 断。
 * 修法：给两步补显式 outcome:'success'（证明条要能逐字重放，不能靠默认骰子）。
 * 这条断言：① 每条起点在 10 个 seed 上都能走完 ② 每一步都不依赖默认骰子。 */
{
  const fs2 = await import('node:fs')
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = fs2.readdirSync(dir).filter(f => f.endsWith('.json')).filter(f => {
    try { return JSON.parse(fs2.readFileSync(new URL(f, dir), 'utf8')).author === 'a5' } catch { return false }
  })
  const diceSteps = [], seedBreaks = [], pinned = []
  const clicked = new Set()   // a8：「屏上出现过」≠「有人点过」——这个集合记的才是点过的
  let attempts = 0
  for (const f of mine) {
    const route = JSON.parse(fs2.readFileSync(new URL(f, dir), 'utf8'))
    // ② 有没有「依赖默认骰子」的步：同一局面下三种 outcome 会分岔、而这一步没写 outcome
    let current = respond({ op: 'new', seed: route.seed }).state
    for (let k = 0; k < route.actions.length; k++) {
      const a = route.actions[k]
      if (a.outcome !== undefined) pinned.push(f + '.' + a.choice + '=' + a.outcome)
      if (a.outcome === undefined) {
        const seen = new Set()
        for (const o of ['success', 'failure', 'partial']) {
          const probe = respond({ op: 'choose', state: current, choice: a.choice, outcome: o })
          if (!probe.error) seen.add(JSON.stringify([probe.state.view?.places?.player, probe.state.view?.facts]))
        }
        if (seen.size > 1) diceSteps.push(f + ' 第 ' + (k + 1) + ' 步 ' + a.choice + '（' + seen.size + ' 种结局）')
      }
      const next = respond({ op: 'choose', state: current, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
      if (next.error) break
      current = next.state
    }
    // ① 跑几个 seed（a9/a3：证明条的定义是「seed 1 那一次」，多 seed 是另一件事——所以默认只跑 3 个：
    // 1 = 记录的那一次；7 = 我实测会断的那个；5 = 全库唯一一条用 seed 5 的。全 10 个设 A5_ALL_SEEDS=1）
    const seeds = process.env.A5_ALL_SEEDS ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [1, 5, 7]
    for (const seed of seeds) {
      attempts++
      let st2 = respond({ op: 'new', seed }).state
      let broke = null
      for (const a of route.actions) {
        if (seed === 1) clicked.add(a.choice)
        const r2 = respond({ op: 'choose', state: st2, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
        if (r2.error) { broke = a.choice; break }
        st2 = r2.state
      }
      if (broke) seedBreaks.push(f + ' seed ' + seed + ' 断在 ' + broke)
    }
  }
  if (!mine.length || !attempts) fail('起点不依赖骰子：一条起点都没读到（分母为空）')
  else if (diceSteps.length) fail('起点不依赖骰子：这些步没写 outcome，而它们的结局会分岔——换一个 seed 就断：' + diceSteps.join(' / '))
  else if (seedBreaks.length) fail('起点不依赖骰子：这些起点在 seed 1 以外的种子上断了（『红 0 条』的分母只有一个种子）：' + seedBreaks.join(' / '))
  else ok('起点不依赖骰子：**分母 = ' + mine.length + ' 条起点 × ' + (process.env.A5_ALL_SEEDS ? 10 : 3) + ' 个 seed = ' + attempts + ' 次**，全过；没有一步依赖默认骰子（**但注意：这不等于「我不依赖骰子」——是「我把骰子钉住了」，钉住 ' + pinned.length + ' 处：' + (pinned.join('、') || '无') + '」，a17）（a29：全库 340 条里 339 条是 seed 1，「红 0 条」只是「骰子最顺那一档不会断」）')
  // a8：「屏上出现过」≠「有人点过」。这条**只报数、不判**——因为「没点过」不等于缺陷：
  // 起点证的是「一条具体路线」，不是「覆盖每一屏」。要的是分母，不是结论。
  {
    const opts = []
    for (const f of ['a5-west.json', 'a5-people.json', 'a5-north.json', 'a5-north-people.json']) {
      const part = JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
      for (const m of part.menus ?? []) for (const o of m.options ?? []) opts.push(o.id)
    }
    const un = opts.filter(id => !clicked.has(id))
    // a18 定版①：不冒充覆盖率——分两列（有后果 / 纯读物）
    const byId = new Map()
    for (const f of ['a5-west.json', 'a5-people.json', 'a5-north.json', 'a5-north-people.json']) {
      const part = JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
      for (const m of part.menus ?? []) for (const o of m.options ?? []) byId.set(o.id, o)
    }
    const hasEffect = id => { const o = byId.get(id); return (o?.changes ?? []).length > 0 || !!o?.then || !!o?.check }
    const unEffective = un.filter(hasEffect)
    report('实点覆盖（a18 定版：不冒充覆盖率）：我的选项 ' + opts.length + ' 个，13 条起点 seed 1 那一次**真点过 ' + (opts.length - un.length) + ' 个**；没点过 ' + un.length + ' 个，其中**有后果的 ' + unEffective.length + ' 个**、纯读物 ' + (un.length - unEffective.length) + ' 个（**这一列是 0 不是判据错**：我这片的每个选项都写了 changes——「看一眼」也 `learn` 一个念头，好让「看过」可判）。**这个数只说明「我的起点没走那些分支」，不说明它们是空的**')
    // a18 定版③：回归基线——不承诺「我验过」，只承诺「这个数不要涨」
    const COVERAGE_BASELINE = 203
    if (un.length > COVERAGE_BASELINE) fail('实点覆盖回归：没点过的选项从基线 ' + COVERAGE_BASELINE + ' 涨到 ' + un.length + '——我新加的选项没被任何起点走到（a18：「不承诺我验过，只承诺这个数不要涨」）')
    else report('实点覆盖回归：没点过 ' + un.length + ' 个（基线 ' + COVERAGE_BASELINE + '）——**不承诺「我验过」，只承诺「这个数不要涨」**（a18）')
  }
}

/* 第七十三节 · 难度要让它自己的档都能出现（a6 的判据）
 * 机制（`engine/simulation.mjs` + `numbers/dice.mjs` 的 `odds()`）：**某一档概率恰为 0 时，那一档直接从 results 里消失。**
 * a6 的现场：难度 5 对 wits，wits 3 以上 100% success——**他写了三档正文，另外两档玩家永远读不到，而码面上一切正常。**
 * 判据（a6 ①）：**至少有一个属性值能让三档全在**——不能要求「每个属性值都三档」
 *   （属性 5 对任何难度几乎都必成，那是引擎固有行为）。
 * 我的属性范围从 `numbers/base.json` 读（0~5），不写死——写死就会在下一次改数值时变成假绿。 */
{
  const fs2 = await import('node:fs')
  const numbers = JSON.parse(fs2.readFileSync(new URL('../numbers/base.json', import.meta.url), 'utf8'))
  const { odds } = await import('../numbers/dice.mjs')
  const lo = numbers.attribute_range?.min ?? 0, hi = numbers.attribute_range?.max ?? 5
  // a18/a17：**「我读到了什么」要打在屏幕上**——这条判据读的是 example_person.attributes 这一层，
  // 而 example_person 和 example_person.attributes 是两层，取错了层会 fallback 到一个恰好对的默认值。
  // （我第一版就取错层，得到 undefined → fallback 1 → 也「过」，那是运气不是判据。）
  const defaults = numbers.example_person?.attributes
  // a1：**打出来的必须是「实际用来算的那个变量」**，不是「我以为它来自的那条路径」。
  // 所以这里不打 defaults，而是打下面循环里**真的用到的**那些值（usedValues）。
  const usedValues = new Set()
  const parts = ['a5-west.json', 'a5-people.json', 'a5-north.json', 'a5-north-people.json']
    .map(f => JSON.parse(fs2.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')))
  const dead = []
  let checked = 0
  for (const part of parts) for (const m of part.menus ?? []) for (const o of m.options ?? []) {
    if (!o.check) continue
    const declares = ['success', 'partial', 'failure'].filter(k => o.outcomes && k in o.outcomes).length
    if (declares < 2) continue
    checked++
    // a16/a18 改正：**宽判据「存在一个属性值」太松**——那个值玩家可能永远达不到。
    // 全库 add/set 属性名 0 处，numbers/base.json 的 example_person 是恒定的 →
    // 所以要用**玩家实际的默认属性**（窄判据），那才是玩家开局的样子。
    if (!defaults || defaults[o.check.attribute] === undefined) {
      // a18：「fallback 值恰好等于正确值」会让判据变成运气——所以读不到就明确报，不 fallback
      dead.push(m.id + '·' + o.id + '（读不到玩家默认的 ' + o.check.attribute + '）')
      continue
    }
    const realValue = defaults[o.check.attribute]
    usedValues.add(o.check.attribute + '=' + realValue)   // a1：记下实际用到的值
    const p = odds({ value: realValue, difficulty: o.check.difficulty }, numbers)
    const live = ['success', 'partial', 'failure'].filter(k => o.outcomes && k in o.outcomes && p[k] > 0).length
    if (live < declares) dead.push(m.id + '·' + o.id + '（声明 ' + declares + ' 档，难度 ' + o.check.difficulty + '，玩家默认 ' + o.check.attribute + '=' + realValue + ' 下只出 ' + live + ' 档）')
  }
  // a1：这句打的是 usedValues——**实际参与计算的那些值**，不是「我打算从哪儿读」。
  report('窄判据实际用到的玩家属性值（不是「我以为它来自 example_person.attributes」，是循环里真的用了的）：' +
    (usedValues.size ? [...usedValues].join('、') : '**一个都没用到（分母为空）**'))
  if (!checked) fail('档位都能出现：一个带 check 且 ≥2 档的选项都没扫到（分母为空）')
  else if (dead.length) fail('档位都能出现：这些选项写了 N 档正文，而有些档的概率恒为 0——玩家永远读不到：' + dead.join('、'))
  else ok('档位都能出现（a6）：分母 = ' + checked + ' 个带 check 的选项（属性范围 ' + lo + '~' + hi + '、从 numbers/base.json 读），**在玩家实际的默认属性下（`numbers/base.json` 的 `example_person`），每一档都还能出现**——a16/a18 改正：宽判据「存在一个属性值」太松，那个值玩家可能永远达不到')
  // a6 ②：三档都能出现，但值得知道**哪一档稀有**——3% 不是 0，不是缺陷，写正文时该知道。
  {
    const rare = []
    for (const part of parts) for (const m of part.menus ?? []) for (const o of m.options ?? []) {
      if (!o.check) continue
      const p = odds({ value: (lo + hi) / 2, difficulty: o.check.difficulty }, numbers)
      const min = ['success', 'partial', 'failure'].filter(k => o.outcomes && k in o.outcomes)
        .map(k => [k, p[k]]).sort((a, b) => a[1] - b[1])[0]
      if (min) rare.push(m.id.replace('menu:', '') + '·' + o.id + ' 最稀的是 ' + min[0] + ' ' + (min[1] * 100).toFixed(0) + '%（属性取中值 ' + (lo + hi) / 2 + '）')
    }
    report('哪一档稀有（a6 ②：3% 不是 0，不是缺陷，但写三档正文时该知道）：' + rare.join('；'))
  }
}

/* 第七十四节 · 写了重试分支，就得有一条路能走到它（a6 那条判据的兄弟）
 * 我的现场：`help_cart.failure` 原来写 `{give: item:old_pin, to: null}`（**从世界移走**），
 * 而 `help_cart_retry` 的条件要 `has: item:old_pin of player`——
 * **失败之后玩家永远没有销子 → 那条重试分支永远不可达，而它的三档正文我写了。**
 * 判据：一个「只在某个失败态下出现」的选项，它的前提必须能被那个失败态满足。
 * ——这是「内容写了但玩家看不到」的第二类（第一类是 a6 的概率恒为 0）。 */
{
  const fs2 = await import('node:fs')
  const people = JSON.parse(fs2.readFileSync(new URL('../content/parts/a5-people.json', import.meta.url), 'utf8'))
  const sang = people.menus.find(m => m.id === 'menu:a_sang')
  // 只判「起手选项」：它的出现**不要求**「先有一个失败态」——否则那是终点分支，
  // 它自己失败后车彻底废了（销子废了、轴孔变形）**是收场，不是缺陷**。
  // 判法必须区分正向与否定：help_cart 的条件里也有 'cart_sprung'，但它在 `not` 之下（「还没坏」）。
  // 我第一版用 includes('cart_sprung')，把 help_cart 也算成了终点分支 → 分母变成 0。
  const requiresPositive = (node, fact) => {
    if (Array.isArray(node)) return node.some(n => requiresPositive(n, fact))
    if (!node || typeof node !== 'object') return false
    if (node.fact === fact) return true
    if (node.not) return false            // not 之下的不算「要求」
    return Object.entries(node).some(([k, v]) => k !== 'not' && requiresPositive(v, fact))
  }
  const isOpener = o => o.check && !requiresPositive(o.shown_when, 'cart_sprung')
  const starters = (sang.options ?? []).filter(isOpener)
  const unreachable = []
  for (const starter of starters) {
    // 这个 starter 的某个档「从世界移走」了某个东西，而后面又有选项要「玩家手里有它」
    for (const [tier, out] of Object.entries(starter.outcomes ?? {})) {
      const removed = (out.changes ?? []).filter(c => c.give && c.to === null).map(c => c.give)
      for (const gone of removed) {
        const needs = (sang.options ?? []).filter(o => o.id !== starter.id
          && JSON.stringify(o.shown_when ?? {}).includes('"has":"' + gone + '"'))
        if (needs.length) unreachable.push(starter.id + '.' + tier + ' 把 ' + gone + ' 从世界移走，而 ' + needs.map(o => o.id).join('、') + ' 要玩家手里有它')
      }
    }
  }
  if (!starters.length) fail('重试分支要能走到：一个「起手选项」都没扫到（分母为空——这一支等于没验）')
  else if (unreachable.length) fail('重试分支要能走到：' + unreachable.join(' / '))
  else ok('重试分支能走到：' + starters.length + ' 个带 check 的**起手**选项里，**没有一档「把某个东西从世界移走」而后面又有选项「要玩家手里有它」**——`help_cart.failure` 原来正是这个形状（拿走旧销子 → `help_cart_retry` 永远不可达，而它的三档正文我写了）')
}

// 末行按结果分两版（a17：词是写死的，数是活的——而人读的是词）
const counts = '断言 ' + (passed + failed) + ' 条（通过 ' + passed + ' · 失败 ' + failed + '）+ 事实 ' + reported + ' 条（只打印、不判）'
if (process.exitCode === 1) console.log('a5 西关外检查未通过：' + counts + '——**出口码 1，别把这一屏读成通过**；上面每一条 ✗ 都是真的')
else console.log('a5 西关外检查通过：' + counts + '——三条过界的路、一条硬路、一条不介入，后果各落一处')
