/*
 * a20 的纤道检查：陶五那根空绳的四条收场。
 *
 * 判据（a9 那一套，落到这一条线上）：
 *   - 四档收场各写自己的事实，互斥（写了一条，另外三条的入口要收起来）；
 *   - 拿走的绳真的进背包；拉成功真的给铁环；
 *   - 人物走了以后，那一屏换成木桩，且**有人能说出他走了**（不是只剩「入口收起来」）；
 *   - 玩家不来：第 88 拍世界自己把绳收走（tow_line_taken）；
 *   - 留白不碰：收钱的是谁、船哪天真开、绳算不算他的、上游怎么了，正文里一处都不许答。
 *
 * 三向断言（a9 定版）：早一点（还不该在）／当时（该在）／晚一点（不该在）。
 */
import { createApi } from '../api.mjs'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { readStart, readStartAuthor } from './lib/starts.mjs'
import { readdirSync } from 'node:fs'

// ── 自锚①（a13/a6）：写在**开头**，因为截断砍的是尾部；并且**自己看着自己**──────────
// 两件事一起管：① 行数掉了 → 尾部被截断过；② 余量涨到 ≥ 最小的一节 → 锚已失效。
// ② 是关键：每加一条断言余量就变大，而「余量必须小于最小可砍单元」是硬条件——
//    锚自己重算最小节，失效时报出建议下限，不用人去数。
const FLOOR_LINES = 532
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = own.split('\n')
  const lineCount = lines.length
  // 最小的一节：相邻两个顶层块（起于空行后、止于行首 }）里最小的那个
  const blocks = []
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== '}') continue
    let s = i; while (s > 0 && lines[s - 1].trim() !== '') s--
    if (i - s + 1 > 2) blocks.push(i - s + 1)
  }
  const minGap = blocks.length ? Math.min(...blocks) : 0
  const margin = lineCount - FLOOR_LINES
  console.log('· 自锚：本文件 ' + lineCount + ' 行 / ' + Buffer.byteLength(own, 'utf8') + ' 字节；下限 ' + FLOOR_LINES + ' 行')
  // a12 那条：三个判断互相独立，不能写成 if/else if——截断时「锚已失效」那条永远走不到。
  // 用两个独立的 if，各判各的。
  if (lineCount < FLOOR_LINES) {
    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（下限 ' + FLOOR_LINES + '）——尾部被截断过')
    process.exitCode = 1
  }
  if (minGap && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + minGap + ' 行——请把下限提到 ' + (lineCount - Math.max(1, Math.floor(minGap / 2))))
    process.exitCode = 1
  }
  if (lineCount >= FLOOR_LINES && !(minGap && margin >= minGap)) {
    console.log('✓ 锚仍有效：余量 ' + margin + ' 行 < 最小的一节 ' + minGap + ' 行（行数增长不用调阈值）')
  }
}



const { respond } = createApi()
// a17 的范本：报「变了没」和「变对了没」两个数。
// 原来只数通过（assertions++ 在 ok 里），所以「断言总数」这个锚根本不存在——
// 坏副本红了一条，通过数 48、总数仍报 48，看起来「只是少了一条」，看不出「本该 49」。
let assertions = 0, passed = 0, failed = 0, routes = 0
const fail = m => { assertions++; failed++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { assertions++; passed++; console.log('✓ ' + m) }
const check = (cond, m) => cond ? ok(m) : fail(m)
const screen = id => respond({ op: 'choices', state: id })
const ids = async id => (await screen(id)).choices.map(r => r.id)
const disabled = async id => (await screen(id)).choices.filter(r => r.disabled).map(r => r.id)
const facts = async id => (await screen(id)).audit.view.facts
const step = async (id, choice, outcome) => {
  if (!(await ids(id)).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + (await ids(id)).join(', ') }
  const answer = await respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
  return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
}
const walk = async (route) => {
  const opened = await respond({ op: 'new', seed: 1 })
  if (opened.error) return { error: '开局失败（载入期，不是这条路线的问题）：' + opened.error }
  let id = opened.state
  for (const spec of route) {
    const [choice, outcome] = String(spec).split('@')
    const next = await step(id, choice, outcome)
    if (next.error) return next
    id = next.id
  }
  return { id }
}
// a3 把沿河分成了四个区（芦苇/小径/旧营/南头），各自只靠 way 相连——
// 原来同区直连生成的 go:loc:riverbank_path 已经没有了，改走 way_bank_reeds_path。
const ENTRY = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade', 'way_bank_in', 'way_bank_reeds_path']
const ASKED = [...ENTRY, 'open:char:tow_five', 'look_tow', 'ask_what', 'ask_line', 'ask_shallow']

/* 一、入口：走到小径，人和路都在；问之前，三档后果不出现（早） */
{
  const at = await walk(ENTRY)
  if (at.error) fail('走到小径：' + at.error)
  else {
    const list = await ids(at.id)
    check(list.includes('open:char:tow_five'), '小径上开着「跟那个拖绳的人搭话」')
    const menu = await walk([...ENTRY, 'open:char:tow_five'])
    const inside = await ids(menu.id)
    check(inside.includes('look_tow') && inside.includes('wait_here'), '他的菜单里有打量和「在纤道上站一会儿」')
    check(!inside.includes('pull_with_him') && !inside.includes('send_him_home') && !inside.includes('take_the_line'),
      '【早】还没问过绳是谁的，三档后果一项都不出现')
    const after = await walk(ASKED)
    const later = await ids(after.id)
    check(later.includes('pull_with_him') && later.includes('send_him_home') && later.includes('take_the_line'),
      '【当时】问过绳是谁的以后，三档后果一起出现')
  }
}

/* 二、拉成功：铁环进背包、交情 +2、另三档收起 */
{
  const at = await walk([...ASKED, 'pull_with_him@success'])
  if (at.error) fail('替他拉一趟（成功）：' + at.error)
  else {
    const f = await facts(at.id)
    check(f.includes('tow_pulled_with_him'), '拉成功写出 tow_pulled_with_him')
    const inv = await respond({ op: 'inventory', state: at.id })
    check(inv.items.some(row => row.id === 'item:tow_ring'), '拉成功以后铁环在背包里')
    const list = await ids(at.id)
    check(!list.includes('send_him_home') && !list.includes('take_the_line'), '拉过以后，劝他收绳与拿走绳都不再出现')
    const again = await walk([...ASKED, 'pull_with_him@success', 'open:char:tow_five'])
    check((await ids(again.id)).includes('look_after_pull'), '拉过以后再找他，多一项「看他坐上地上以后的样子」')
    check(!(await facts(again.id)).includes('tow_sent_home'), '拉成功与劝收绳两条收场互斥')
  }
}

/* 二之二：trust 有读者——一起拉过一趟（+2）以后多出「问他再往上游是什么」 */
{
  const before = await walk(ASKED)
  if (before.error) fail('走到问完三问：' + before.error)
  else {
    const list = await ids(before.id)
    check(!list.includes('ask_ahead'), '【早】还没一起拉过（trust < 2），「问他再往上游是什么」不出现')
    const after = await walk([...ASKED, 'pull_with_him@success', 'open:char:tow_five'])
    if (after.error) fail('拉过以后再找他：' + after.error)
    else {
      const done = await ids(after.id)
      check(done.includes('ask_ahead'), '【当时】一起拉过一趟以后（trust = 2），这项出现——交情真的有读者')
      const pre = await walk([...ASKED, 'pull_with_him@success', 'open:char:tow_five'])
      const read = pre.error ? pre : await step(pre.id, 'ask_ahead')
      const text = read.error ? '' : (read.answer?.text ?? '')
      check(/河窄，两边是石/.test(text), '点上以后，他说的是一段往上游的实情，不是空话')
      const again = await walk([...ASKED, 'pull_with_him@success', 'open:char:tow_five', 'ask_ahead'])
      check(!(await ids(again.id)).includes('ask_ahead'), '【晚】问过一次以后，这一项收起')
    }
  }
}


/* 三、劝他收绳：他走了，绳留桩上，木桩能说话 */
{
  const at = await walk([...ASKED, 'send_him_home'])
  if (at.error) fail('劝他收绳：' + at.error)
  else {
    const f = await facts(at.id)
    check(f.includes('tow_sent_home'), '劝收绳写出 tow_sent_home')
    const list = await ids(at.id)
    check(!list.includes('open:char:tow_five'), '他走了以后，小径上不再有他')
    check(list.includes('open:item:tow_post'), '小径上换成那根木桩')
    const post = await walk([...ASKED, 'send_him_home', 'open:item:tow_post'])
    const inside = await ids(post.id)
    check(inside.includes('look_after_home'), '木桩菜单里有「看那根绕了绳的木桩」——玩家回来能看见他走了')
    const before = await walk([...ASKED, 'send_him_home', 'open:item:tow_post'])
    const read = before.error ? before : await step(before.id, 'look_after_home')
    // walk()/step() 只在成功时带 answer；失败时只有 error
    const text = read.error ? '' : (read.answer?.text ?? '')
    check(/脚印朝着东边/.test(text), '那一眼说出的是「他往东走了、没有回来」，不是替他下结论')
  }
}

/* 四、拿走绳：绳进背包、交情掉、他走 */
{
  const at = await walk([...ASKED, 'take_the_line'])
  if (at.error) fail('拿走绳：' + at.error)
  else {
    const f = await facts(at.id)
    check(f.includes('tow_line_taken_by_player'), '拿走绳写出 tow_line_taken_by_player')
    const inv = await respond({ op: 'inventory', state: at.id })
    check(inv.items.some(row => row.id === 'item:tow_line'), '拿走以后那盘绳在背包里')
    const list = await ids(at.id)
    check(!list.includes('open:char:tow_five'), '拿走以后他不在了')
    const post = await walk([...ASKED, 'take_the_line', 'open:item:tow_post'])
    check((await ids(post.id)).includes('look_after_take'), '木桩菜单换成「看那根空了的木桩」')
    check(!(await facts(post.id)).includes('tow_sent_home'), '拿走绳与劝收绳两条收场互斥')
  }
}

/* 五、【晚】动手之前那一项不该出现 */
{
  const at = await walk([...ENTRY, 'open:char:tow_five'])
  const inside = await ids(at.id)
  check(!inside.includes('look_after_pull') && !inside.includes('look_after_home') && !inside.includes('look_after_take'),
    '【晚】还没动手，三种「后来」的读物一项都不出现')
}

/* 六、世界自己走：谁都不管，第 88 拍船行把绳收走 */
{
  const seq = ['way_bank_path_camp', 'way_bank_camp_path']
  // a9 第⑤格：先断言「走了多少拍」——0 拍的空集合会让后面所有断言失去意义
  const route = ENTRY.concat(Array.from({ length: 100 }, (_, i) => seq[i % 2]))
  const at = await walk(route)
  if (at.error) fail('走够拍数：' + at.error)
  else {
    // a9 第⑤格：先判「走了多少拍」。0 拍的空集合会让后面所有断言失去意义。
    check(route.length === ENTRY.length + 100, '这一段真的走了 ' + (route.length - ENTRY.length) + ' 步（不是 0 步的空集合）')
    const f = await facts(at.id)
    check(f.includes('tow_line_taken'), '玩家一直不来，第 88 拍 tow_line_taken 成立（世界不等玩家）')
    const list = await ids(at.id)
    check(list.includes('go:item:tow_post') || list.includes('open:item:tow_post'), '绳被收走以后，小径上只剩木桩')
    check(!list.includes('open:char:tow_five'), '绳被收走以后，拖绳的人也不在了')
  }
}

/* 六之二：「往上游看」那两档——写一次就收起，别让它能反复点 */
// 这一格原先完全没有断言：两个选项写了 now 却没有读者、也没有 not knows 闸，
// 而「写了但没读者」这一族默认是绿的（a24 报过、我自己读到过两次却当成「分版键」）。
{
  const at = await walk([...ASKED, 'send_him_home'])
  if (at.error) fail('劝收绳以后走到小径：' + at.error)
  else {
    const post = await walk([...ASKED, 'send_him_home', 'open:item:tow_post'])
    if (post.error) fail('打开木桩菜单：' + post.error)
    else {
      check((await ids(post.id)).includes('not_coming_back'), '【早】他走了以后，木桩菜单里有「顺着纤道往上游看」')
      // walk() 的返回值里没有 answer——正文要用 step() 单独走最后一步取（我今天已踩过一次）。
      const pre = await walk([...ASKED, 'send_him_home', 'open:item:tow_post'])
      const looked = pre.error ? pre : await step(pre.id, 'not_coming_back')
      const text = looked.error ? '' : (looked.answer?.text ?? '')
      check(/没有脚印回来/.test(text), '那一看说出的是「再往前，没有脚印回来」——不是替他下结论')
      check(!(await ids(looked.id)).includes('not_coming_back'), '【晚】看过一次以后，这一项收起（不是能反复点的读物）')
    }
  }
  // 拿走绳之后那一版：脚印是往上去的，没有下来
  const pre2 = await walk([...ASKED, 'take_the_line', 'open:item:tow_post'])
  const took = pre2.error ? pre2 : await step(pre2.id, 'not_coming_back_after_take')
  if (took.error) fail('拿走绳以后往上游看：' + took.error)
  else {
    check(/往上去的，没有再下来/.test(took.answer?.text ?? ''), '拿走以后那一看说出的是「边上多了一串脚印，是往上去的」')
    check(!(await ids(took.id)).includes('not_coming_back_after_take'), '【晚】那一版也是点一次就收起')
  }
}

/* 七、留白提示（不是结论）：这四个问题，正文里不该出现断言式的回答 */
// 按 a9 的三格：这条扫的是「整份分件的文本」，容器最大，所以它一定会误报。
// 第三档正控实测：造四句合法台词（「绳子是他的，我借的」「上游去年发过大水」…）→ 三条被误报。
// 所以它只打提示、不进 exitCode；红留给判结构的断言（四档互斥、三向）。
{
  const blanks = [
    /船行(就)?是(?!谁)[^，。；\n]{0,10}(的|人)/,
    /船.{0,4}(今天|明天|哪一天|几时)[^，。；\n]{0,3}开/,
    /(这)?绳(子)?是他的/,
    /上游(那边)?(去年|今年|出了|死了|干了)/,
  ]
  const text = readFileSync('content/parts/a20-tow.json', 'utf8')
  // 按 a14 那条：把「扫了什么」和「该扫的有多少」并排写——all.length 只说读到多少，不说该读的有多少。
  const visible = []
  const collect = (o) => {
    if (Array.isArray(o)) return o.forEach(collect)
    if (!o || typeof o !== 'object') return
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string' && ['text', 'saidText', 'label', 'openLabel', 'goLabel', 'reason'].includes(k)) visible.push(v)
      collect(v)
    }
  }
  collect(JSON.parse(text))
  const chars = visible.reduce((n, s) => n + s.length, 0)
  const hits = blanks.filter(re => re.test(text)).map(re => re.source)
  const where = '读完 a20-tow.json 整份文本 ' + text.length + ' 字符（含 id 与键名）；玩家看得见的字段 ' + visible.length + ' 处 / ' + chars + ' 字符'
  if (hits.length) {
    console.log('· 留白提示：' + where + '；命中 ' + hits.length + ' 处，需人读一遍（这条会误报，不当结论）：' + hits.join(' | '))
  } else {
    console.log('· 留白提示：' + where + '；四个正则无命中（不等于没泄漏，只说明这四个没认出来）')
  }
}

/* 七之二：正文里没有 markdown 标记——玩家会原样看见 ** 和行首 ##（a17 发现的） */
{
  const part = JSON.parse(readFileSync('content/parts/a20-tow.json', 'utf8'))
  const texts = []
  const collect = (o) => {
    if (Array.isArray(o)) return o.forEach(collect)
    if (!o || typeof o !== 'object') return
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string' && ['text', 'saidText', 'label', 'openLabel', 'goLabel', 'reason'].includes(k)) texts.push(v)
      collect(v)
    }
  }
  collect(part)
  const bad = texts.filter(t => /\*\*|__|`|^##/m.test(t))
  check(!bad.length, '正文 ' + texts.length + ' 处里没有 markdown 标记（玩家不会看见 ** 或行首 ##）')
  // a4 的「扫错层级」格：把「递归收到 N 处」和「只扫一层 M 处」都打出来比较。
  // 两者不等 → 这棵树有嵌套；若判据只扫一层，就会静默漏掉差的那些。
  const oneLayer = []
  for (const m of part.menus ?? []) for (const o of m.options ?? []) {
    for (const k of ['text', 'saidText', 'label', 'openLabel', 'goLabel', 'reason']) if (typeof o[k] === 'string') oneLayer.push(o[k])
  }
  console.log('· 深度核对：递归收到 ' + texts.length + ' 处正文 / 只扫一层 ' + oneLayer.length + ' 处（差 ' + (texts.length - oneLayer.length) + ' 处是 outcomes[].text 与 events[].text）')
  check(texts.length > 0, '正文收集非空（' + texts.length + ' 处），后面的断言才有意义')
}


// 索引对账的纯函数：生产代码和自测调的是同一个（a1 的做法）。
const auditIndex = (pinned, declared, wanted) => {
  if (pinned === undefined) return { red: '缺条目', why: '索引里没有这一条' }
  const frozen = pinned.closures ?? []
  if (frozen.length === 0) return { red: '冻结为空', why: '缺冻结证据' }
  if (!frozen.includes(wanted)) return { red: '不含', why: '冻结的收场里没有 ' + wanted }
  const stray = frozen.filter(id => !declared.some(c => c.id === id))
  if (stray.length) return { red: '越界', why: '冻结里有这块没声明的 ' + JSON.stringify(stray) }
  const asFact = frozen.map(id => declared.find(c => c.id === id)?.fact)
  if (!asFact.includes(wanted)) return { red: '映射不上', why: 'id 映射成 fact 后没有 ' + wanted }
  return null
}


/* 七之三：每条证明的末步都必须到达收场（a9 的可自查一行 + maintainer 的三问） */
// 三问：① 那个事实在 closures 里吗 ② 末步的 changes 里直接写了吗 ③ 末步前不成立、末步后成立吗
//
// 两条来路都走过，都不能用：
//   · 作者自填的布尔位 → 填错就静默跳过 ②③（a20 的负控1 实证）
//   · 从内容算类别     → 内容一变类别就降级，而降级就不查（a14 的反事实：把 b33 的 proofId 末步改成不写收场，它静默降级成「过程型」并通过）
// 所以这里钉死的是**提交记录里写死的那个 proofId 与它该证的收场**——常量可被独立核对，不由作者现场判断。
{
  // 前两条来自 records/branch-proofs.json（maintainer 的共用证明索引，可独立核对），
  // 后两条是我自己的过程证明。索引里没有的，才由这里补——不是反过来。
  const INDEX = JSON.parse(readFileSync('records/branch-proofs.json', 'utf8'))
  const pinned = INDEX['b42']
  // a6 的边界：先判「索引里有没有这一条」，再去用它的字段——
  // 否则 opts?.proofId 是 undefined，报出来会像「文件找不到」，而真因是「索引缺条目」。
  check(pinned !== undefined, '共用证明索引里能找到 b42 这一条（缺条目 ≠ 值不对，先判有没有）')
  if (pinned !== undefined) {
    check(pinned.startId === 'tow-entry', '索引里 b42 的 startId 仍是 tow-entry（实得 ' + pinned.startId + '）')
    check(pinned.proofId === 'tow-pulled', '索引里 b42 的 proofId 仍是 tow-pulled（实得 ' + pinned.proofId + '）')
    check(pinned.blockId === 'branch:tow_line', '索引里 b42 的 blockId 仍是 branch:tow_line（实得 ' + pinned.blockId + '）')
    // 四问走 auditIndex——和自测调的是同一个函数（a1：自测和生产必须共享那段会被改的代码）。
    const declared = JSON.parse(readFileSync('content/parts/a20-tow.json', 'utf8')).blocks.find(b => b.id === 'branch:tow_line')?.closures ?? []
    const verdict = auditIndex(pinned, declared, 'tow_pulled_with_him')
    // 四条独立断言，但每条都走 auditIndex 判出的那一格——粒度不丢，且和自测共用同一份判断。
    // （a16 的可判证据：`const auditIndex =` 只该命中 1 次，生产与自测各调 1 次。）
    const noIdx = (red) => verdict === null || verdict.red !== red
    check(noIdx('缺条目'), '① 索引里有 b42 这一条（缺条目 ≠ 值不对）')
    check(noIdx('冻结为空'), '② 冻结了至少一个收场证据（缺证据会导出 null）')
    check(noIdx('不含'), '③ 冻结的收场包含钉住那条证明写的 tow_pulled_with_him')
    check(noIdx('越界'), '④ 冻结的每一个都是这块声明过的（子集关系）')
    check(noIdx('映射不上'), '⑤ id 映射成 fact 后，与末步写的那个事实重合')
    check(verdict === null, '索引对账五问全过' + (verdict === null ? '' : '；判红在 ' + verdict.red + '——' + verdict.why))
  }
  const PROOFS = [
    ['tow-pulled', 'tow_pulled_with_him'],      // b42 的 proofId（索引已核对）
    ['tow-sent-home', 'tow_sent_home'],
    ['tow-taken', 'tow_line_taken_by_player'],
    ['tow-line-gone', 'tow_line_taken'],        // 世界自走：收场由定时事件写，见下方 else 支
  ]
  const started = []
  for (const [id, wanted] of PROOFS) {
    const route = readStart(process.cwd(), id)
    started.push(id)
    let state = (await respond({ op: 'new', seed: route.seed })).state
    let before = [], last = null, lastWrites = [], broke = null
    for (const action of route.actions) {
      before = (await screen(state)).audit.view.facts
      const spec = action.outcome === undefined ? action.choice : action.choice + '@' + action.outcome
      const next = await step(state, ...String(spec).split('@'))
      if (next.error) { broke = id + ' 走不通：' + next.error; break }
      last = next
      // 注意：顶层 changes 是字符串数组（'fact:x = true'），audit.changes 才是对象数组。
      // 读错会把每一项的 .now 读成 undefined，于是「末步没写收场」被误判（a17/a9 的现场）。
      lastWrites = (next.answer.audit?.changes ?? []).filter(c => typeof c?.now === 'string').map(c => c.now)
      state = next.id
    }
    if (broke) { fail(broke); continue }
    const after = (await screen(last.id)).audit.view.facts
    check(after.includes(wanted), id + '：① 末步之后这个收场成立（' + wanted + '）')
    if (lastWrites.includes(wanted)) {
      check(!before.includes(wanted), id + '：③ 末步之前它不成立（不是早就成立了）')
    } else {
      // 末步没写它 → 只可能是定时事件写的。要求「末步之前就成立」，否则说明事件还没到。
      check(before.includes(wanted), id + '：收场由定时事件写，末步之前就成立——末步只负责把玩家带回能看见它的那一屏')
    }
  }
  check(started.length === PROOFS.length, '四条证明都真的跑了（' + started.length + '/' + PROOFS.length + '），没有一条被跳过')
}




/* 七之五：自测与生产共用一份的可判证据（a16 的 grep 数，a22 的「别把自己数进去」） */
// 数「定义几处 / 调用几处」时，必须先排掉注释行——
// 因为写判据的人会把判据本身写进注释，而注释里的字样和真代码长得一样（我踩过：2 次，真值是 1）。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8').split('\n')
  const code = own.filter(line => !line.trim().startsWith('//') && !line.trim().startsWith('*') && !line.trim().startsWith('/*'))
  // a22 那条：测量工具本身会落在测量范围内——这条断言里的正则字面量，
  // 正好包含它自己要数的字样。把词拆开拼，让正则字面量不匹配自己。
  const NAME = 'aud' + 'itIndex'
  const definition = new RegExp('const ' + NAME + ' =')
  const invocation = new RegExp(NAME + '\\(')
  // a9 的两条：① 拼出来的正则先打 .source 看长什么样；② 数出来的值要在合理范围。
  // 反面样本：a17 的 new RegExp('^' + '/' + '*') 拼成 ^/* —— * 变成量词，于是「每一行都匹配」，报「1245 节 / 1245 行」。
  // 那种错的形状是「没报错、格式正确、数荒谬」，而「节数 == 行数」本身就是信号。
  console.log('· 两条正则的 source：' + JSON.stringify(definition.source) + ' / ' + JSON.stringify(invocation.source))
  const defs = code.filter(line => definition.test(line)).length
  const calls = code.filter(line => invocation.test(line)).length
  console.log('· 共用核对：auditIndex 定义 ' + defs + ' 处 / 调用 ' + calls + ' 处（调用含生产 1 + 自测 1）')
  check(defs === 1, 'auditIndex 只定义一处（实得 ' + defs + '）——定义两份意味着自测和生产各跑一份代码')
  check(calls === 2, 'auditIndex 被调用两处（生产 1 + 自测 1，实得 ' + calls + '）——少一处说明有一边没走这个函数')
  // 上界不能设成「小于文件行数」——a17 那种坏法会匹配到 359 行，那个数仍然小于 438。
  // 正确的上界是「这两个数本该是个位数」：定义一份、调用两处。所以设成「各不超过行数的十分之一」。
  const cap = Math.max(3, Math.floor(own.length / 10))
  check(defs <= cap && calls <= cap, '两个数都在合理范围（' + defs + ' / ' + calls + '，上限 ' + cap + '）——超出说明正则匹配到了不该匹配的东西')
}


/* 七之四：索引对账的「红支」自测（a2 的开关式 + a1 的「抽纯函数再测它」） */
// 真内容里索引是完好的，所以「缺条目 / 冻结为 null / 不匹配」这几支永远走不到——
// 而「从未执行」和「执行了但没错」在输出上一样。
//
// 关键：自测**调用生产代码用的同一个函数**，不另写一份判断。
// 我第一版是「复刻四问、喂假数据」——那验的是「我抄的那份对不对」，不是「生产路径对不对」（a1 的现场）。
if (process.env.A20_SELFTEST === '1') {
  const declared2 = JSON.parse(readFileSync('content/parts/a20-tow.json', 'utf8'))
    .blocks.find(b => b.id === 'branch:tow_line')?.closures ?? []
  const W = 'tow_pulled_with_him'
  // a17 的数量锚：先看「挑出了几个」，再看「挑的是不是那一个」。
  // 只看内容的话，空集合时 got[0] 是 undefined（会红），但「挑多了」时 got[0] 可能仍对（假绿）。
  const cases = [
    ['缺条目', undefined, '缺条目'],
    ['冻结为 null', { closures: null }, '冻结为空'],
    ['冻结成别人的收场', { closures: ['tow_sent_home'] }, '不含'],
    ['冻结里有这块没声明的', { closures: [W, 'not_declared'] }, '越界'],
    ['好的索引', { closures: [W] }, null],
  ]
  for (const [name, pinned2, want] of cases) {
    const got = auditIndex(pinned2, declared2, W)
    const red = got === null ? null : got.red
    check(red === want, '自测·' + name + '：auditIndex 判成 ' + JSON.stringify(red) + '（应 ' + JSON.stringify(want) + '）')
  }
  // a11 那条诚实：说清验什么、不验什么。
  console.log('· 自测跑了 ' + cases.length + ' 个假索引——验的是 auditIndex 遇到坏数据会判红，' +
    '不验真索引本身对不对（那由前面用真索引的几条断言负责）')
}



/* 七之六：大纲里那个「会过期的数」，把它变成「能被重算的数」（a18 的写法 + 这里真去核对） */
// 大纲的 progress 写「已写 menu:tow_five 共 N 条」。N 会过期（我今晚就让它过期了：写 11、实际 12）。
// a18 的修法是「把会过期的数改成能被重算的数」——但那只把责任交给读者。
// 这里再加一步：检查真去数一遍，对不上就红。
{
  const part3 = JSON.parse(readFileSync('content/parts/a20-tow.json', 'utf8'))
  const outline3 = JSON.parse(readFileSync('records/outlines/a20.json', 'utf8'))
  const said = /共 (\d+) 条/.exec(outline3.blocks.find(b => b.id === 'char:tow_five')?.progress ?? '')
  const real = part3.menus.find(m => m.id === 'menu:tow_five')?.options.length ?? 0
  check(said !== null, '大纲里写了「共 N 条」这个数（没写就没得核）')
  if (said) check(Number(said[1]) === real, '大纲说的 ' + said[1] + ' 条与实际 menu:tow_five 的 ' + real + ' 条一致')
}
/* 八、重放我自己登记的起点（全量，按 author 过滤） */
{
  const all = readdirSync('records/starts').filter(name => name.endsWith('.json'))
  let mine = 0, broken = []
  for (const file of all) {
    const id = file.replace(/.json$/, '')
    if (readStartAuthor(process.cwd(), id) !== 'a20') continue
    mine++
    let entry
    // a9 那条「枚举与读取之间的时窗」：这个名字在开始时枚举到了（在 all 里），
    // 但到读取时文件没了——那不是「走不通」，是「那一刻不在」（别人正在改名/删/重建）。
    // 报错里要带「它在那批里吗」，否则 ②文件没了 / ③名字写错 / ④时窗 三者长得一样。
    try { entry = readStart(process.cwd(), id) } catch (error) {
      broken.push(id + ' 读不出（枚举时有它，读取时不在——时窗或改名，不是走不通）：' + error.message)
      continue
    }
    let state = (await respond({ op: 'new', seed: entry.seed })).state
    for (const [i, action] of entry.actions.entries()) {
      const next = await step(state, action.choice, action.outcome)
      if (next.error) { broken.push(id + ' 第 ' + (i + 1) + ' 步：' + next.error); break }
      state = next.id
    }
    routes++
  }
  check(mine > 0, '按作者找到我名下 ' + mine + ' 条登记起点（全库 ' + all.length + ' 条）')
  check(!broken.length, '我名下 ' + mine + ' 条起点全部重放得通' + (broken.length ? '：' + broken.join('；') : ''))
  // 起点版本指纹：必须是**对象层**的 sha256（JSON.stringify(JSON.parse(raw))），
  // 和 maintainer 报告用的同一层——否则同一份文件会算出两个数，被读成「版本不同」（a9 实测过）。
  // 只 hash actions，不含 why/expect：那两个字段改了不影响走不走得通。
  // a3 那条：从一个总数指纹改成逐条列出——
  // 总数只能回答「整批是不是同一份」；而报告里问的是「那一条是不是同一份」。逐条列出后，报哪条查哪条。
  // 层：只 hash actions，不含 why/expect（那两个字段改了不影响走不走得通，算进去就是假阳性）。
  const byId = sorted => sorted.slice().sort((a, b) => (a[0] < b[0] ? -1 : 1))
  const rows = byId(all.filter(f => readStartAuthor(process.cwd(), f.replace(/.json$/, '')) === 'a20')
    .map(f => {
      const id = f.replace(/.json$/, '')
      const row = readStart(process.cwd(), id)
      const fp = createHash('sha256').update(JSON.stringify(row.actions)).digest('hex').slice(0, 8)
      return [id, fp, row.actions.length]
    }))
  // a9 那条：撤回共用结构之前要先 grep 全库有没有人引用它——
  // 而「引用」最常躺在 records/starts 里，那里不报错，只在重放时才断。
  // 所以我这里反过来：把「我引用的 id 都还存在」钉成断言，别人改了我就红。
  const ways = new Set(JSON.parse(readFileSync('content/parts/a3-bank.json', 'utf8')).ways?.map(w => w.id) ?? [])
  const placesKnown = new Set(Object.keys((await respond({ op: 'content' })).places ?? {}))
  const missingRefs = []
  for (const [id] of rows) {
    for (const a of readStart(process.cwd(), id).actions) {
      const c = a.choice ?? a
      if (/^way_/.test(c) && !ways.has(c)) missingRefs.push(id + ' → ' + c)
    }
  }
  check(!missingRefs.length, '我 5 条起点引用的 way 都还在（' + missingRefs.join('；') + '）')
  // a1 的三个限定：哪一层（actions 层，非整份 JSON 层）、哪些条（只我名下，非全库）、什么范围（只 actions，不含 why）。缺一个，两个数就不可比。
  console.log('· 起点版本指纹（actions 层 / 只我名下 ' + mine + ' 条 / 不含 why 与 expect）——报告里报哪条，就查哪条：')
  for (const [id, fp, steps] of rows) console.log('    ' + id.padEnd(18) + fp + '  ' + steps + ' 步')
  check(rows.length === mine, '逐条指纹覆盖 ' + rows.length + ' / ' + mine + ' 条（对不上说明有起点没算进指纹）')
  // a8 那条：两份相同的东西会静默漂，而没有任何东西会响。
  // 我的三条证明共享 tow-entry 的前 7 步——那是「同一条入口」，必须一字不差；
  // tow-line-gone 是例外（它不打开菜单，第 7 步走去营地），所以它单独登记为「前缀不同」。
  const ENTRY_PREFIX = readStart(process.cwd(), 'tow-entry').actions.map(a => a.choice ?? a)
  for (const id of ['tow-pulled', 'tow-sent-home', 'tow-taken']) {
    const act = readStart(process.cwd(), id).actions.map(a => a.choice ?? a)
    check(ENTRY_PREFIX.every((c, k) => act[k] === c),
      id + '：前 ' + ENTRY_PREFIX.length + ' 步与 tow-entry 一字不差（改了入口没改证明 → 这里会红）')
  }
  const goneAct = readStart(process.cwd(), 'tow-line-gone').actions.map(a => a.choice ?? a)
  check(goneAct[ENTRY_PREFIX.length - 1] !== ENTRY_PREFIX[ENTRY_PREFIX.length - 1],
    'tow-line-gone 第 ' + ENTRY_PREFIX.length + ' 步**故意**不是打开菜单（它不惊动他，直接走过去等世界自走）——前缀不同是设计，不是漂移')
}

// a11 那格：失败的一条会把后面几条一起带走，而「失败 1」里看不见。
// 所以报「本该有多少条」——对不上就说明有断言根本没执行。
const EXPECTED = 49
if (assertions < EXPECTED) console.log('⚠ 只跑了 ' + assertions + ' 条，应跑 ' + EXPECTED + ' 条——少掉的 ' + (EXPECTED - assertions) + ' 条很可能在某个 else 支里没执行')

console.log('')
// 三个数一起报：总数（变了没）、通过（变对了没）、失败（哪一半坏的）
console.log('a20 纤道检查：断言 ' + assertions + ' 条（通过 ' + passed + ' · 失败 ' + failed + '）/ 重放 ' + routes + ' 条登记起点')
// a17：词是写死的、数是活的，而人读的是词。所以末行必须按 failed 改口。
if (failed === 0) console.log('a20 纤道检查【通过】：四条收场各写各的、早/当时/晚三向都验了、人走后有人能说出他走了、世界自己把绳收走')
else console.log('a20 纤道检查【未通过】：' + failed + ' 条断言红了（见上面的 ✗）——出口码 1，别把这一屏读成通过')