/*
 * a27 · 静湖·北岸那排石头：玩家第一步踩到的那一屏，现在有没有东西可做。
 *
 * 为什么要有这一份：loc:lake_north 原来是全库唯一「既没挂菜单、也没实体」的地方之一
 * （records/audits/README.md 也记着这条），而玩家从东岸 way_lake_east 走进静湖，
 * 第一屏就是它——那一屏只有「去哪儿」。这一份证明补上以后它不再是空房间，
 * 而且补的那件事**有两个收场，收场以后那一屏自己会变**。
 *
 * 钉的是行为，不是词（a9-180：判词类的器至今零真命中）：
 *   ① 从登记的起点走进去，玩家真的站在北岸、石头真的在跟前；
 *   ② 两遍看（这一排 / 两头）是「早、当时、晚」三向：没看第一遍时第二遍不出现，
 *      看完第一遍才出现，看完第二遍收起；
 *   ③ 搬石头这一步在「没看过这一排」时不出现；搬完只剩「摆回去」，「走开」收起；
 *   ④ 两条路线的 changes 真的不一样（摆回原样 / 搁在最上面），而且两版「看这一排」互斥；
 *   ⑤ 两个收场事实各由选项直接写入，块登记的 closures 与之一致；
 *   ⑥ 每一屏都还有事可做或可看（没有只剩「取消」的空门）。
 */
import { readFileSync, writeSync } from 'node:fs'
import { openGame, openPosition, choose, walk } from './kit/index.mjs'

// 兜底：任何退出路径都打一句「未通过」（a3 提出，a9 定了顺序，a8 给了最省的那种）。
//
// 顺序（a9）：① 最好不用 process.exit 这类强制退出，只设 process.exitCode——「少一条需要我记住的规矩」；
//             ② 必须早退时，在 exit 之前手动打那一句；③ 只靠 exit 事件里打是最差的。
// 我这两支属于 ①：全篇只用 process.exitCode，一次强制退出都不调。
// 所以这一层只做一件事——把「异常路径上末行不会执行」那一段补上，而且是同步写。
//
// 为什么用 writeSync 而不是 console.log —— 写成「我为什么选这个」，不写成「世界为什么这样」：
//   console.log 什么时候把字交出去，我控制不了（它经过一层流，各平台各管道不一样，我也没验全）；
//   writeSync(1, …) 这一下是我自己写的系统调用，我不需要知道别人的平台怎么表现。
// 换句话说：不是因为它「更安全」，是因为它「更少依赖我搞不清的东西」。
// （被撤的那条只说成「有人报过、又被他自己撤了」，我不复述它的机制——
//  我没读过他那版代码，也就没有资格复述他为什么错。引用别人的踩坑，写到「他撤了」为止。）
// 两条建议都保留，但理由改过了——「我复现出来了」和「机制是我以为的那个」也是两件事。
//
// 为什么不再加 uncaughtException 那一层：我在这台机器、这个 Node 版本上跳过一次——
// **不装它，未捕获异常时 exit 事件照样跑，writeSync 也照样落盘**（`node -e` 造异常验的，那次输出进了文件）。
// 这不是「Node 的契约」，是我的「一次经历」：换平台换版本，请自己再跳一次。
// 而装了它就必须自己强制退出，那正是 a9 说的②③两条要躲开的东西——删掉比修对更省（a18 的原话）。
//
// 装完之后必须让主路径真的失败一次，否则你无法知道它是「装上了」还是「装反了」（a17）。
// a21 的第②件（TDZ）：兜底读的每个变量都必须声明在它之前——
// checked / problems 原来是声明在 openGame() 之后的，兜底在它们之前注册，
// 于是「在 openGame 之前抛」时兜底读它们会 TDZ 抛。提到这里。
let checked = 0
const problems = []
let printedVerdict = false
// 兜底要说得出「跑到第几节」：只报出口码，读的人不知道它是在第一节抛的还是最后一节（a29）。
let stage = '还没开始'
const reached = name => { stage = name }
const verdict = code => {
  if (code === 0 || printedVerdict) return
  printedVerdict = true
  // 成对（a9/a18）：装了「顶层兜底」就同时显式设 exitCode ——
  // 只装 'exit' 监听器不改退出码，所以这里设它是幂等的；
  // 但如果哪天有人把它改成 'uncaughtException'（node 不再自动 exit 1），这一行就是唯一保命的。
  process.exitCode = 1
  // ⑤ 控制流不回原处（a21 实测：uncaughtException 之后「后」那行没执行），
  //    所以兜底必须自己把「跑到哪、跑了多少、后面没跑」一并说清——
  //    否则读者会把「没有输出」读成「后面那些节通过了」（这正是第十种的后果）。
  writeSync(1, '✗ 北岸石头检查未通过（出口码 ' + code + '）：中断在「' + stage + '」，'
    + '已 ok 过 ' + (typeof checked === 'number' ? checked : '?') + ' 条、记了 '
    + (typeof problems === 'object' && problems ? problems.length : '?') + ' 条问题——'
    + '此后各节未执行（不是它们通过了）。上面的抛错是真的，别把这一屏读成通过\n')
}
process.on('exit', code => verdict(code))

const api = await openGame()
let walked = 0
// a9 的②b：反事实要能核对「那个故障真的击中了预期的那条断言」，
// 所以把每条消息记到一个全局数组里（只加记录，不改语义）。
const messages = (globalThis.__a27_messages = globalThis.__a27_messages ?? [])
// ok() 只给「真的做了比较」的断言用；
// report() 给「前面已经 need() 断过、这里只报一句」的用——它打印、但**不计进断言数**。
// 理由（a18）：把「打印了多少行（对）」算成「验了多少」，会让那个数虚高。
const ok = m => { checked++; messages.push(m); console.log(m) }
let reported = 0
// report() 也要守：它只在「本节没新增问题」时才打。
// 理由（a1 的第四问）：不带守卫的话，某一节红了，它后面那句「……（对）」照样会打印——
// 读的人会以为这一节过了。而**这里不能用全局 problems**（那会让断言数虚低，a1 的原现场），
// 所以由调用点自己传一个节内基线进来。
const report = (m, sinceFailures = null) => {
  if (sinceFailures !== null && problems.length > sinceFailures) { console.log('（本节有问题，这一条不打印）'); return }
  reported++; messages.push(m); console.log(m)
}
const need = (good, message) => { if (!good) { problems.push(message); messages.push('问题：' + message) } }
const find = (menu, id) => menu.choices.find(row => row.id === id)
// 缺一步就记一条问题并返回 null，不要整份检查崩掉：
// 崩掉的时候你看不到「后面还有几条也坏了」，而 a9 的口诀是「红灯分布就是线索」。
const step = async (position, id, outcome) => {
  const option = find(position.menu, id)
  if (!option || option.disabled) {
    need(false, '该有的那一步不在：' + id + '（当时是 ' + position.menu.choices.map(row => row.id).join('、') + '）')
    return null
  }
  return choose(api, position, option, outcome)
}
const at = position => position.menu.audit?.view?.places?.player
const saw = (position, fact) => (position.menu.audit?.view?.facts ?? []).includes(fact)

// --- 一、从登记的起点走过去
reached('① 起点重放')

// 上面那半句原本属于注释
const ENTRY = 'a27-shore-stones'
let position
{
  const start = JSON.parse(readFileSync(new URL('../records/starts/' + ENTRY + '.json', import.meta.url), 'utf8'))
  position = await openPosition(api, start.seed)
  const run = await walk(api, position, start.actions, ENTRY)
  position = run.position
  walked++
  need(at(position) === 'loc:lake_north', '起点 ' + ENTRY + ' 走完不在静湖·北岸，而在 ' + at(position))
  need(position.menu.mode === 'menu', '起点走完菜单没开着')
  need(!!find(position.menu, 'lift_the_end_stone'), '看过两遍以后没有「搬走」这一项：' + position.menu.choices.map(c => c.id).join(','))
  ok('起点 ' + ENTRY + ' 重放到「北岸 · 石头菜单开着」：' + position.menu.choices.map(c => c.id).join(','))
}

// --- 二、三向：没看第一遍 → 看第一遍 → 看第二遍
reached('② 三向')
{
  const fresh = await openPosition(api, 1)
  let p = await walk(api, fresh, ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'feel_the_bottom',
    { choice: 'wade', outcome: 'success' }, 'way_lake_east', 'open:item:lake_shore_stones'], '北岸（新局）')
  walked++
  p = p.position
  const beforeEarly = problems.length
  need(!find(p.menu, 'look_the_ends'), '没看过这一排，「看两头」就已经出现了')
  need(!find(p.menu, 'lift_the_end_stone'), '没看过这一排，「搬石头」就已经出现了')
  report('早：只点了「看这一排」之前，「看两头」和「搬石头」都不在', beforeEarly)
  p = (await walk(api, p, ['look_the_row'], '看这一排')).position
  const beforeThen = problems.length
  need(!!find(p.menu, 'look_the_ends'), '看完这一排，「看两头」没出现')
  need(!!find(p.menu, 'lift_the_end_stone'), '看完这一排，「搬石头」没出现')
  report('当时：看过这一排以后，两个都出现了', beforeThen)
  p = (await walk(api, p, ['look_the_ends'], '看两头')).position
  const beforeLate = problems.length
  need(!find(p.menu, 'look_the_ends'), '看完两头，「看两头」还挂在菜单上')
  need(!!find(p.menu, 'lift_the_end_stone'), '看完两头以后「搬石头」反而没了')
  report('晚：看完两头，那一项收起，「搬石头」还在', beforeLate)
}

// --- 三、两条路线：摆回原样 / 搁在最上面
reached('③ 两条路线')
async function route(putId) {
  const fresh = await openPosition(api, 1)
  let p = await walk(api, fresh, ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'feel_the_bottom',
    { choice: 'wade', outcome: 'success' }, 'way_lake_east', 'open:item:lake_shore_stones',
    'look_the_row', 'look_the_ends', 'lift_the_end_stone'], '搬石头')
  walked++
  p = p.position
  need(!find(p.menu, 'go_away'), '搬了石头以后「走开」还挂着——那时候只剩「摆回去」才对')
  need(!!find(p.menu, 'put_it_back'), '搬了石头以后没有「摆回去」')
  p = await step(p, 'put_it_back')
  if (!p) return null
  if (!find(p.menu, putId)) { need(false, '「摆回去」层里没有 ' + putId); return null }
  const put = find(p.menu, putId).label
  p = await step(p, putId)
  if (!p) return null
  const changed = p.record.changes ?? []
  need(p.menu.mode === 'walk', '摆回去以后菜单没关上（应该 menuAfter: close）')
  return { p, changed, label: put }
}
{
  const flat = await route('put_flat')
  const loose = await route('put_on_top')
  if (!flat || !loose) { need(false, '有一条摆回去的路线走不完——下面的比较没法做'); }
  if (!flat || !loose) { /* 已在上面记过问题，跳过这一节 */ }
  else {
  const flatMoved = flat.changed.some(c => c.includes('shore_stones_put_back')) && !flat.changed.some(c => c.includes('left_loose'))
  const looseMoved = loose.changed.some(c => c.includes('shore_stones_put_back')) && loose.changed.some(c => c.includes('left_loose'))
  need(flatMoved, '摆回原样那条没有写出 shore_stones_put_back（或误写了 left_loose）：' + JSON.stringify(flat.changed))
  need(looseMoved, '搁在最上面那条没写出 left_loose：' + JSON.stringify(loose.changed))
  need(JSON.stringify(flat.changed) !== JSON.stringify(loose.changed), '两条路线的 changes 一模一样——那两个选项等于同一件事')
  ok('两条路线写的事实不同：摆回原样 ' + JSON.stringify(flat.changed) + ' / 搁在最上面 ' + JSON.stringify(loose.changed))

  // 收场以后重新打开：两版「看这一排」互斥，各看各的
  const flat2 = await step(flat.p, 'open:item:lake_shore_stones')
  const loose2 = await step(loose.p, 'open:item:lake_shore_stones')
  if (!flat2 || !loose2) { need(false, '摆回去以后再打开，入口不在了'); }
  else {
    need(!!find(flat2.menu, 'look_after_flat') && !find(flat2.menu, 'look_after_loose'), '摆回原样以后重新打开，看到的不是「摆平」那一版')
    need(!!find(loose2.menu, 'look_after_loose') && !find(loose2.menu, 'look_after_flat'), '搁在最上面以后重新打开，看到的不是「搁上面」那一版')
    need(!find(flat2.menu, 'lift_the_end_stone') && !find(loose2.menu, 'lift_the_end_stone'), '摆回去以后还能再搬一次——那条路应该只走一回')
    const a = await step(flat2, 'look_after_flat')
    const b = await step(loose2, 'look_after_loose')
    if (a && b) {
      need(a.record.text !== b.record.text, '两版「看这一排」给玩家的正文一模一样')
      report('收场以后两版正文不同（摆平 / 搁上面各一段）')
    }
  }
  }
}

// --- 四、走开那条
reached('④ 走开')
{
  const fresh = await openPosition(api, 1)
  let p = await walk(api, fresh, ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'feel_the_bottom',
    { choice: 'wade', outcome: 'success' }, 'way_lake_east', 'open:item:lake_shore_stones',
    'look_the_row', 'look_the_ends', 'go_away'], '走开')
  walked++
  p = p.position
  need(!saw(p, 'shore_stones_moved'), '「什么也不动」却写下了 shore_stones_moved')
  need(!saw(p, 'shore_stones_put_back'), '「什么也不动」却写下了 shore_stones_put_back')
  need(p.menu.mode === 'walk', '「回岸上去」以后菜单没关')
  // 「看这一排」是一次性的（看过就 learn 了，本该收起）——要证的是「搬石头」这条路还在
  const again = await step(p, 'open:item:lake_shore_stones')
  if (!again) { need(false, '走开以后再打开，入口不在了') }
  else {
    need(!!find(again.menu, 'lift_the_end_stone'), '走开以后石头就搬不动了——那条路应该是「还留着」')
    need(!!find(again.menu, 'go_away'), '走开以后再打开，「什么也不动」那一项没了')
    report('「什么也不动」不写任何收场事实，回来还能搬')
  }
}

// --- 四之二、收场事实有人读：三版「再走一遍」各自只在该收场下出现（同一个 id 前缀 look_after_*）
{
  const settle = async (putId) => {
    const fresh = await openPosition(api, 1)
    let q = await walk(api, fresh, ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'feel_the_bottom',
      { choice: 'wade', outcome: 'success' }, 'way_lake_east', 'open:item:lake_shore_stones',
      'look_the_row', 'look_the_ends', 'lift_the_end_stone', 'put_it_back'], '搬石头')
    q = q.position
    let r = await step(q, putId)
    if (!r) return null
    return await step(r, 'open:item:lake_shore_stones')
  }
  const flat = await settle('put_flat')
  const loose = await settle('put_on_top')
  // 第三版：搬了不摆回去，所以从「搬起来」那一刻就重开
  let lifted = await openPosition(api, 1)
  lifted = (await walk(api, lifted, ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'feel_the_bottom',
    { choice: 'wade', outcome: 'success' }, 'way_lake_east', 'open:item:lake_shore_stones',
    'look_the_row', 'look_the_ends', 'lift_the_end_stone'], '搬起来')).position
  lifted = await step(lifted, 'back')   // 从「摆回去」层取消 = 把石头搬走不回
  lifted = lifted && await step(lifted, 'open:item:lake_shore_stones')
  if (!flat || !loose || !lifted) need(false, '三版「再走一遍」里有一版没走到')
  else {
    const only = (pos, yes, no) => {
      if (!find(pos.menu, yes)) { need(false, '该有「' + yes + '」却没有：' + pos.menu.choices.map(c => c.id).join(',')); return false }
      for (const id of no) if (find(pos.menu, id)) need(false, '「' + yes + '」这个收场下不该出现「' + id + '」')
      return true
    }
    only(flat, 'look_after_flat', ['look_after_loose', 'look_after_lifted'])
    only(loose, 'look_after_loose', ['look_after_flat', 'look_after_lifted'])
    only(lifted, 'look_after_lifted', ['look_after_flat', 'look_after_loose'])
    const a = await step(flat, 'look_after_flat')
    const b = await step(loose, 'look_after_loose')
    const c = await step(lifted, 'look_after_lifted')
    if (a && b && c) {
      const texts = [a.record.text, b.record.text, c.record.text]
      need(new Set(texts).size === 3, '三版「再走一遍」的正文有重复')
      report('三版「再走一遍」各自只在该收场下出现，正文三段不同——三个收场事实都有人读')
    }
  }
}

// --- 五、空门
reached('⑤ 空门')
{
  const fresh = await openPosition(api, 1)
  const p = (await walk(api, fresh, ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'feel_the_bottom',
    { choice: 'wade', outcome: 'success' }, 'way_lake_east'], '北岸')).position
  const walkChoices = p.menu.choices.filter(c => c.kind !== 'cancel')
  need(walkChoices.length >= 5, '北岸这一屏只剩 ' + walkChoices.length + ' 个去处：' + p.menu.choices.map(c => c.id).join(','))
  need(walkChoices.some(c => c.id === 'open:item:lake_shore_stones'), '北岸这一屏没有「看石头」的入口')
  ok('北岸这一屏 ' + walkChoices.length + ' 个去处，其中一个是石头')
}

// --- 六、块与收场
reached('⑥ 块与收场')
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a27-lake-north.json', import.meta.url), 'utf8'))
  const block = (part.blocks ?? []).find(row => row.id === 'branch:lake_shore_stones')
  need(!!block, '内容里没有 branch:lake_shore_stones 块')
  if (block) {
    need(block.kind === 'branch', '块的 kind 不是 branch')
    need((block.closures ?? []).length === 3, '块登记的收场不是三个：' + JSON.stringify(block.closures))
    const facts = new Set((block.closures ?? []).map(row => row.fact))
    for (const want of ['shore_stones_moved', 'shore_stones_put_back', 'shore_stones_left_loose'])
      need(facts.has(want), '块没有登记收场 ' + want + '：' + [...facts].join(','))
    // 收场事实必须在选项的 changes 里出现（不是靠规则或事件）
    const written = new Set()
    for (const menu of part.menus ?? []) for (const option of menu.options ?? []) {
      for (const change of option.changes ?? []) if (change.now) written.add(change.now)
      for (const sub of option.options ?? []) for (const change of sub.changes ?? []) if (change.now) written.add(change.now)
    }
    for (const fact of facts) need(written.has(fact), fact + ' 没有任何选项直接写它（只靠块登记不算）')
    ok('三个收场事实都由选项直接写入：' + [...facts].join('、'))
  }
}

// --- 七、写与读的形状
reached('⑦ 形状')
// 为什么要常驻：a18 的现场是「我查过 now 写 / fact 读的错配，还做成过断言——但我加新选项时没有让它跑一遍」。
// 「我有这个器」和「我用这个器」是两件事，所以它必须在这支检查里，跟着每次跑。
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a27-lake-north.json', import.meta.url), 'utf8'))
  const learnThings = new Set(), facts = new Set()
  const eachOption = (row, cb) => { cb(row); for (const sub of row.options ?? []) eachOption(sub, cb) }
  for (const menu of part.menus ?? []) for (const option of menu.options ?? []) {
    eachOption(option, row => {
      for (const change of row.changes ?? []) {
        if (typeof change.learn === 'string' && change.kind === 'thing') learnThings.add(change.learn)
        if (typeof change.now === 'string') facts.add(change.now.replace(/^not /, ''))
      }
    })
  }
  const bad = []
  const scan = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(scan); return }
    if (typeof node.knows === 'string' && (node.kind ?? 'name') === 'thing' && facts.has(node.knows) && !learnThings.has(node.knows))
      bad.push(node.knows + ' 是 now 写的，却用 {knows,kind:thing} 读')
    if (typeof node.fact === 'string' && learnThings.has(node.fact))
      bad.push(node.fact + ' 是 learn(kind:thing) 写的，却用 {fact} 读')
    Object.values(node).forEach(scan)
  }
  scan(part.menus)
  need(bad.length === 0, '永假读取：' + bad.join('；'))
  if (!bad.length) ok('写与读的形状对得上：learn(kind:thing) ' + learnThings.size + ' 个 / now ' + facts.size + ' 个，0 处永假')
  else console.log('（本节有问题，这一条不打（对）——见上面这一节的 ✗）')
}

// 断言次数下限（a3 的做法）：只防「某一段整段没跑」，不防「本来写少了一个断言」。
// 门槛取实测次数——少了就是有分支被跳过了，绿了也是假的。
// 加断言时，这个数要一起加（a3 的原话：「门槛取实测次数」）。
// 而且文案引用常量本身——门槛改了文案自动跟着改：
// 「词是写死的，数是活的」在我这里又出现了一次（原来文案里手写着「应 >= 11」，把门槛改成 99 时它还说 11）。
const MIN_ASSERTIONS = 5
need(checked >= MIN_ASSERTIONS, '断言只跑了 ' + checked + ' 次（应 >= ' + MIN_ASSERTIONS + '）——说明有整段没执行')

// 末行必须两种情况下都出现，而且「通过 / 未通过」这个词要按 problems.length 切——
// 写死的「通过」在失败时也会说通过（a17 今晚的现场：「词是写死的，数是活的，而人读的是词」）。
printedVerdict = true
if (problems.length) {
  for (const problem of problems) console.log('问题：' + problem)
  console.log('a27 北岸石头检查未通过：' + problems.length + ' 条问题（走了 ' + walked + ' 条路线 / 断言 ' + checked + ' 条 + 只打印 ' + reported + ' 条）')
  process.exitCode = 1
} else {
  console.log('a27 北岸石头检查通过：那一屏不再是空房间；看两遍是三向的；搬石头只在看过之后出现；两条收场写的事实不同、收场以后那一屏自己会变；走开什么都不写、回头还能搬。（走了 ' + walked + ' 条路线 / 断言 ' + checked + ' 条 + 只打印 ' + reported + ' 条——只打印的不算验证）')
}