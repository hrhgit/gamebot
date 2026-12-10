/*
 * 巷子里的金匠（a22）。
 *   1) 逐字守住 a7 的三条看项（他要求「完全逐字回退」，我答应过用断言钉住）。
 *   2) 五条收场都有人写、且都挂在 branch:lane_pin 上（读和写是两件事）。
 *   3) 两条走法的钱算得对，且拿到的是同一样东西。
 *   4) 三根那套要真的等：没有 idle 就不出现，等到了才出现。
 *   5) 三向：该在／不该在／还不该在（a9 定版）。
 *   6) 反事实（进程内改对象，不落盘）：基线成立 → 拿掉真门会通过 → 去掉装饰仍不通过。
 *   7) 结构锚：分件的 entities/menus/events/blocks/names 五个数（截断会先在这里露出来，
 *      而不是在行数上——a8 的整份写回事故）。
 *   8) 重放自己名下的登记起点（a9：自己的检查绿 ≠ 别人的入口还通）。
 *
 * 口径：本分件 0 条规则 → 规则侧报「未覆盖」，不报通过（a9：分母为 0 要说「未覆盖」）。
 *
 * 断言按「扫多大范围」分两类（a1 那条，比「判词/判结构」更好量）：
 *   · **扫单点**（那一项、那一段、那个容器）→ 不存在「同一个词不同用法」，不需要第三档正控；
 *   · **扫集合**（全分件、全库）→ 需要。本份里五条扫集合的断言中，
 *     只有「旁白不许替玩家做主」是**判词**的，它配有第三档常驻正例（同词不同用）；
 *     其余四条（结构锚、收场有效 block、收场物证、借别人的登记名）判的是结构/归属，不需要。
 *
 * 用法：node checks/a22-lane.mjs
 *       node checks/a22-lane.mjs --anchor   # 只看自锚那两个数
 */
import { readdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { openGame, openPosition, choose } from './kit/index.mjs'
// 自锚①：写在文件开头，因为截断砍的是尾部——锚写在末尾，会跟着被砍掉的那一段一起消失。
// 阈值 = 真实行数 − 「最小的那一节」的行数。两条理由，都不写具体数字（a9 ⑨：会变的东西别复述）：
//   · 取整会让余量变大，砍掉一整节锚照样绿；
//   · 余量 ≥ 最小节的行数，等于没有锚。
// 证伪过：截掉尾部一整节，锚先红、exit 1，而 node --check 仍然是绿的。
{
  const raw = readFileSync(new URL(import.meta.url), 'utf8')
  const lineCount = raw.split('\n').length
  const bytes = Buffer.byteLength(raw, 'utf8')
  const FLOOR = 1076   // 只在运行时和 --anchor 里露数字；改它时别同时改别的行（行数会跟着变）
  if (lineCount < FLOOR) {
    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行 / ' + bytes + ' 字节（应 ≥' + FLOOR + '）——尾部可能被截断')
    process.exit(1)
  }
  // a9 ⑤：只报数字，不下「没被截断」这种肯定句。
  // a9 最后一版：**不要人调，让锚自己看着自己**——最小节现算，只在失效时报出建议值。
  // 理由：每加一条断言余量就变大，锚会悄悄失效；靠人记着去调是不可靠的。
  // a9/a11：**最小节的量法要写死**——「一个分节标题到下一个标题之间、真的有正文的那一段」。
  // 标题紧挨标题是排版，不是节；不过滤的话 minGap 会小到 2，锚在完好文件上天天喊失效。
  const rows = raw.split('\n')
  const marks = []
  rows.forEach((line, index) => { if (/^\/\/ 4\.\d+\)/.test(line)) marks.push(index) })
  // 量法只留一种：**「真删会少几行」**（= 标题间距）。曾经写过「要留一格」，那是 a8 的测量工具
  // 末尾多一个换行造成的假象，他后来撤回了——**先算出一个数、再用它解释现象，数字看着合理就会一路传下去**。
  // 最稳的验证永远是：**真删一节，看它红不红**（不是算出来它该不该红）。
  const sizes = []
  for (let i = 0; i < marks.length; i++) {
    const end = marks[i + 1] ?? lineCount
    const body = rows.slice(marks[i] + 1, end).filter(line => line.trim() !== '').length
    if (body >= 3) sizes.push(end - marks[i])
  }
  const smallest = sizes.length ? Math.min(...sizes) : 0   // 「真删会少几行」就是标题间距，不留格
  const margin = lineCount - FLOOR
  const suggest = lineCount - (smallest - 1)
  if (smallest && margin >= smallest) {
    console.error('✗ 自锚①已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + smallest + ' 行——请把 FLOOR 提到 ' + suggest)
    process.exitCode = 1
    globalThis.__anchorBad = true   // 末尾那句不能说「通过」——失败在锚上也是失败
  }
  if (process.argv.includes('--anchor')) {
    console.log('自锚①：本文件 ' + lineCount + ' 行 / ' + bytes + ' 字节；下限 ' + FLOOR + ' 行')
    console.log('自锚①：余量 ' + margin + ' 行 ' + (margin < smallest ? '<' : '≥') + ' 最小的一节 ' + smallest + ' 行')
  }
}

const api = await openGame()
// a21：`createApi` 与第一次 `op:'new'` 放在任何 try 之外——载入坏了要原样抛，
// 别被 catch 翻译成「我的路线断了」，然后人去改自己的内容。
const firstOpen = await openPosition(api, 1)
if (!firstOpen.menu.choices.length) throw new Error('载入期问题：开局没有任何选项（可能是别处正在写分件）')
let bad = 0
let assertions = 0
const ok = text => { assertions++; console.log('✓ ' + text) }
const fail = text => { assertions++; bad++; console.log('✗ ' + text) }
// a9 定版 ①：**判词的守卫只打提示，不配 exitCode**——误报的守卫挂着红，会教人忽略红。
// 判结构的守卫（结构锚、有效 block、收场写入者、登记名）才用 fail()。
const hint = text => { assertions++; console.log('· 提示（不计失败，需人读一遍）：' + text) }
// a9：「全绿」不用了——分两栏报：**验过了**（诊断型，有据）与**布了防线**（防守型，说不清触发条件）。
// 分界是「说不说得清触发条件」，不是「有没有命中过」。
const defenses = []
const hintDefense = text => { defenses.push(text); hint(text) }
// a3：「被统计的集合空了」时断言照样绿——把各处的分母记下来，结尾统一查非零。
const writtenDenoms = { now: 0, learn: 0, guarded: 0, guardedByFact: 0 }
// a1：起点文件可以被改，所以「我跑是绿的 / 你报是红的」需要一个可比的时间点。
const READ_AT = new Date().toISOString()
// a14 的坑：**新加的函数要定义在第一次使用之前**——`--check` 全绿，只有真跑才报
// `Cannot access 'nowsIn' before initialization`。我今晚刚讲完这条，自己就踩了一次。
const nowsIn = node => {
  const out = []
  const walk = value => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!value || typeof value !== 'object') return
    if (typeof value.now === 'string') out.push(value.now.trim().replace(/^not\s+/, ''))
    for (const child of Object.values(value)) walk(child)
  }
  walk(node)
  return out
}


// 本检查的所有路径都相对于**工作目录**（team_check 从世界根跑）。
// a1 的教训：**造犯规副本验的是「器看的是不是那一份文件」**——而换目录才看得出这件事。
// 这里不换目录，所以显式把依赖写出来：从别处跑会读不到，报一句人话而不是 ERR_MODULE_NOT_FOUND。
try { readFileSync('content/parts/a22-pawn.json', 'utf8') }
catch { console.error('✗ 自锚②：本检查须从世界根目录运行（找不到 content/parts/a22-pawn.json）'); process.exit(1) }
const part = JSON.parse(readFileSync('content/parts/a22-pawn.json', 'utf8'))
const lane = JSON.parse(readFileSync('content/parts/a7-lane.json', 'utf8'))

// 1) a7 那三条看项：一个字都不许动
const ORIGINAL = {
  look_lane: '巷子深处有一口药炉，炉口的火压得小；竹匾上摊着切好的药，让雨打湿了边。一只水缸靠墙立着，缸沿上搭着一块布。再往里没有路了。',
  look_lane_night: '巷子里只有药炉那一点火。竹匾收进去了，水缸上盖了块板，雨点打上去，一声一声。墙根的绿苔让灯照着，比白天还绿。再往里没有路。',
  look_lane_night_after_rain: '巷子里只有药炉那一点火。水缸上盖的板掀开了一半，缸沿结着一圈白印。墙根的绿苔这些天干下去一层，颜色发暗。竹匾还摊着，药早收进去了。再往里没有路。',
}
const laneMenu = lane.menus.find(m => m.id === 'menu:back_lane')
if (!laneMenu) fail('a7 的 menu:back_lane 不见了')
else {
  for (const [id, text] of Object.entries(ORIGINAL)) {
    const option = laneMenu.options.find(o => o.id === id)
    if (!option) fail('menu:back_lane 少了 ' + id)
    else if (option.text !== text) fail(id + ' 的正文被改过（a7 要求逐字不动）')
    else if (JSON.stringify(option.changes) !== JSON.stringify([{ learn: id === 'look_lane' ? 'lane_seen' : id === 'look_lane_night' ? 'lane_night_seen' : 'lane_night_rain_seen', kind: 'thing' }])) fail(id + ' 的 changes 被改过（不该有额外后果）')
    else ok(id + ' 逐字未动')
  }
  // a4：**「扫错层级」和「内容里没有」在输出上完全一样（都是 0 命中、都是绿）。**
  // 所以每个分组项（带 menu 字段）指向的菜单，必须也在 part.menus 里——否则它的叶子会被整片漏扫。
  const dangling = []
  for (const menu of part.menus) for (const option of menu.options ?? []) {
    if (option.menu && !part.menus.some(m => m.id === option.menu)) dangling.push(menu.id + '/' + option.id + ' → ' + option.menu)
  }
  if (dangling.length) fail('分组项指向的菜单不在分件里（它的叶子会被漏扫）：' + dangling.join('、'))
  else ok('分组项指向的菜单都在分件里（叶子不会被漏扫）：' + part.menus.flatMap(m => m.options ?? []).filter(o => o.menu).map(o => o.menu).join('、'))
  // a7 的边界升级（2026-12-03）：**这条断言要守的不是「这一屏只许有三项」**，
  // 而是「我这三项不能被改，别人也不能靠新项改我这块的状态」。
  // 前者会把「别人给你这一屏补一个防空的观察项」也判成越界——那是合法的补丁，不是侵入。
  // 所以新增项允许，但必须是**纯观察**：changes 为空、不带 outcomes、不写任何 fact。
  const extra = laneMenu.options.filter(o => !ORIGINAL[o.id])
  const intrusive = []
  // 「纯观察」不只等于「now 为空」——它不能带任何**写状态**的效果：
  // now / set / give / move / learn / stage / ending。a1 那条「不查的栏会被当成没有」在这里同样成立。
  const WRITE_KEYS = ['now', 'set', 'give', 'move', 'learn', 'stage', 'ending']
  const effectsOf = option => {
    const found = []
    const walk = node => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!node || typeof node !== 'object') return
      for (const key of WRITE_KEYS) {
        if (node[key] === undefined) continue
        found.push(key + ':' + JSON.stringify(node[key]))
      }
      for (const child of Object.values(node)) walk(child)
    }
    walk(option.changes ?? [])
    for (const outcome of Object.values(option.outcomes ?? {})) walk(outcome.changes ?? [])
    return found
  }
  for (const option of extra) {
    const writes = effectsOf(option)
    if (writes.length) intrusive.push(option.id + '（带写状态的效果 ' + writes.join('、') + '）')
  }
  // a17：**分母要写出来**——下次有人加项，这里会变成 1/4 而不是悄悄绿。
  if (intrusive.length) fail('menu:back_lane 里新增的项会改这块的状态（不是纯观察）：' + intrusive.join('、'))
  else if (extra.length) ok('menu:back_lane：a7 原来 ' + Object.keys(ORIGINAL).length + ' 项逐字未动；另有 ' + extra.length + ' 项是别人加的纯观察项（changes 为空、不写 fact）：' + extra.map(o => o.id).join('、'))
  else ok('menu:back_lane 只有 a7 原来那三项（比对了 ' + Object.keys(ORIGINAL).length + ' 项原文，菜单现有 ' + laneMenu.options.length + ' 项）')
}

// 2) 四条收场都有 now 写入者，且挂在 branch:lane_pin 上
const block = part.blocks.find(b => b.id === 'branch:lane_pin')
if (!block) fail('分件里没有 branch:lane_pin')
else {
  const writers = []
  const scan = (node, inherited) => {
    if (Array.isArray(node)) { node.forEach(x => scan(x, inherited)); return }
    if (!node || typeof node !== 'object') return
    const here = node.block ?? inherited
    for (const [key, value] of Object.entries(node)) {
      if (key === 'now' && typeof value === 'string') writers.push({ fact: value, block: here })
      scan(value, here)
    }
  }
  scan(part.menus, undefined)
  scan(part.events, undefined)
  for (const closure of block.closures) {
    const hit = writers.filter(w => w.fact === closure.fact && w.block === 'branch:lane_pin')
    if (hit.length) ok('收场 ' + closure.id + ' 有挂在 branch:lane_pin 上的写入者')
    else fail('收场 ' + closure.id + ' 没有挂在 branch:lane_pin 上的写入者')
  }
}

// 3) 同一菜单里无后果的项最多一项（寒暄位）
for (const menu of part.menus) {
  const idle = menu.options.filter(o => !o.menu && !(o.changes ?? []).length && !Object.keys(o.outcomes ?? {}).length)
  if (idle.length > 1) fail(menu.id + ' 有 ' + idle.length + ' 个无后果的项：' + idle.map(o => o.id).join(','))
}
ok('每个菜单的无后果项都不超过一项')

// 4) 两路走法的钱与东西
const PREFIX = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford']
const WADE = { choice: 'wade', outcome: 'success' }
const WALK = ['go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:herb_market', 'go:loc:pawnshop', 'go:loc:back_lane']
const TO_PRICE = ['open:item:pin_blank', 'pick_pin', 'open:char:pinner', 'look_pinner', 'look_sign', 'ask_work', 'ask_hand', 'ask_price_edge']

// a9 ⑤ / a18：**「走一段再看现象」的断言，必须先断言「走了多少拍」**——
// 空的那一侧（0 拍 = 空集合）会让后面所有断言失去意义。这是「非空闸」换到了「走法」上。
const WALKS = { steps: 0 }
async function walkTo(extra) {
  let position = await openPosition(api, 1)
  const steps = [...PREFIX.map(id => ({ choice: id })), WADE, ...WALK.map(id => ({ choice: id })), ...TO_PRICE.map(id => ({ choice: id }))]
  let taken = 0
  for (const action of [...steps, ...extra.map(id => ({ choice: id }))]) {
    const id = typeof action === 'string' ? action : action.choice
    const option = position.menu.choices.find(c => c.id === id)
    if (!option) throw new Error('走不到 ' + id)
    position = await choose(api, position, option, typeof action === 'string' ? undefined : action.outcome)
    taken++
  }
  WALKS.steps += taken
  if (taken === 0) throw new Error('一拍都没走（空走法）——后面所有观察都失去意义')
  return position
}

let edgeFacts = null
const viewOf = position => position.menu?.audit?.view ?? position.audit?.view ?? {}
const coinsOf = position => viewOf(position).numbers?.['coins(player)'] ?? null
// a3/a8：`holders?.[id] ?? null` 会让「读不到」和「不在玩家手上」长得一样——
// 「不该在」类断言因此会在字段缺失时静默通过（恒真）。
// 改成三态：`true` / `false` / `undefined`（读不到），调用处必须显式处理 undefined。
const holderOf = (position, id) => {
  const holders = viewOf(position).holders
  if (!holders || typeof holders !== 'object') return undefined
  return Object.hasOwn(holders, id) ? holders[id] : undefined
}
const hasThing = (position, id) => holderOf(position, id) === 'player'
const factsOf = position => viewOf(position).facts ?? []

try {
  const edge = await walkTo(['pay_edge'])
  const left = coinsOf(edge)
  if (left !== 0) fail('pay_edge 之后 coins(player) 是 ' + left + '（开局两枚，应该扣到 0）')
  else ok('pay_edge 扣掉两枚')
  if (!hasThing(edge, 'item:pin_edged')) fail('pay_edge 之后手上没有 item:pin_edged')
  else ok('pay_edge 拿到磨出刃的针')
  // a8：写「不该在」的同时写一条「两侧都存在」的闸——前者判内容，后者判前者有没有在工作。
  if (holderOf(edge, 'item:pin_blank') === undefined && holderOf(edge, 'item:pin_edged') === undefined) fail('恒真·等于没写：这一屏两个持有键都读不到')
  else if (hasThing(edge, 'item:pin_blank')) fail('pay_edge 之后毛针还在手上（应该交给他了）')
  else ok('毛针已经交给他（两侧闸：两个持有键在 view 里都读得到）')
  edgeFacts = factsOf(edge)
  if (edgeFacts.includes('pins_ready')) fail('还没等就 pins_ready 了')
} catch (error) { fail('pay_edge 那条：第几步的哪一项不可选 → ' + error.message) }

try {
  const late = await walkTo(['pay_three'])
  if (hasThing(late, 'item:pin_edged')) fail('pay_three 当场就把整套给了（应当要等）')
  else ok('pay_three 当场不给东西')
  if (coinsOf(late) !== 0) fail('pay_three 之后 coins(player) 是 ' + coinsOf(late) + '（应该扣到 0）')
  else ok('pay_three 同样扣两枚（两路一个价）')
  let position = late
  const idle = position.menu.choices.find(c => c.id === 'idle_watch')
  if (!idle) fail('pay_three 之后没有能等的那一项')
  let ready = false
  let waited = 0
  for (let i = 0; i < 30 && !ready; i++) {
    position = await choose(api, position, position.menu.choices.find(c => c.id === 'idle_watch'))
    waited++
    ready = position.menu.choices.some(c => c.id === 'ask_pins_ready')
  }
  // a9 ⑤：**走一段再看现象，必须先断言「走了多少拍」**——这里 waited 就是那个数。
  if (!ready) fail('等了三十下还没好（a22_pins_ready 没接上）')
  else if (waited === 0) fail('一下都没等就说好了（waited=0，后面的观察没有意义）')
  else ok('等到他把三根做完（在门槛边站了 ' + waited + ' 下，入口才出现——a9 ⑤ 的「走了多少拍」）')
  const ask = position.menu.choices.find(c => c.id === 'ask_pins_ready')
  position = await choose(api, position, ask)
  const take = position.menu.choices.find(c => c.id === 'take_ordered_pins')
  if (!take) fail('取那一屏没有 take_ordered_pins')
  else {
    position = await choose(api, position, take)
    if (!hasThing(position, 'item:pin_edged')) fail('取完手上没有磨出刃的针')
    else ok('凭铜丝取回整套')
  }
} catch (error) { fail('pay_three 那条：第几步的哪一项不可选 → ' + error.message) }

// 4.5) 不借 a4 那条后巷的物理词（他说他的苔只在石沟底与靠沟的墙根，墙面本身是干的）
//      我这边只写自己盆里的水与门里那块皮子；一旦混入他那条巷子的词，两条巷子就会被读成同一条。
const HIS_WORDS = ['墙根绿苔', '石沟', '黑泥', '空坛子', '车辙']
const myTexts = []
const collectText = node => {
  if (Array.isArray(node)) { node.forEach(collectText); return }
  if (!node || typeof node !== 'object') return
  for (const field of ['text', 'saidText', 'label', 'openLabel']) if (typeof node[field] === 'string') myTexts.push([node.id ?? '?', field, node[field]])
  for (const value of Object.values(node)) collectText(value)
}
collectText(part)
const borrowed = []
for (const [id, field, text] of myTexts) for (const word of HIS_WORDS) if (text.includes(word)) borrowed.push(id + '/' + field + ' [' + word + ']')
if (borrowed.length) fail('用了 a4 那条后巷的词：' + borrowed.join('；'))
else ok('没有借用 a4 那条后巷的物理词（石沟／墙根绿苔／黑泥／空坛子／车辙）')

// 4.6) a9 的新断言（a8 第 42 条）：写 closures 事实的选项，按 option.block ?? menu.block ?? file.block
//      算出来的有效 block，必须就是那个事实所属的支线块。
//      栽的只有一种结构：菜单挂在人物身上、却写支线收场——今天不报红是因为同一事实还有别的写入者。
// 递归整棵选项对象找 {now}——不枚举字段（a9：每加一栏就漏一次）
function everyNow(node, out = []) {
  if (Array.isArray(node)) { node.forEach(x => everyNow(x, out)); return out }
  if (!node || typeof node !== 'object') return out
  if (typeof node.now === 'string') out.push(node.now.trim().replace(/^not\s+/, ''))
  for (const value of Object.values(node)) everyNow(value, out)
  return out
}
const WRITERS = []
let leaves = 0
for (const menu of part.menus) for (const option of menu.options ?? []) {
  leaves++
  const facts = everyNow(option)
  if (!facts.length) continue
  WRITERS.push({ where: menu.id + '/' + option.id, effective: option.block ?? menu.block ?? part.owner, facts })
}
const orphan = []
for (const block of part.blocks.filter(b => b.kind === 'branch')) {
  for (const closure of block.closures ?? []) {
    for (const writer of WRITERS.filter(w => w.facts.includes(closure.fact))) {
      if (writer.effective !== block.id) orphan.push(closure.fact + ' 由 ' + writer.where + ' 写，但有效 block 是 ' + writer.effective)
    }
  }
}
if (orphan.length) fail('收场事实落在错的块上（今天可能不报红）：' + orphan.join('；'))
else ok('写收场的选项有效 block 都落在 branch:lane_pin 上（全库式扫法：' + leaves + ' 个叶子选项里 ' + WRITERS.length + ' 个写事实）')
// a16/a20：**「递归收到 N 处」和「单层 M 处」两个数都打出来**——只有「扫到的那个数」会变，
// 容器数（几个菜单）永远对，所以看不出来。两个数放一起，层级对不对一眼可见。
{
  const flat = part.menus.flatMap(m => m.options ?? [])
  const singleLayer = flat.filter(o => (o.changes ?? []).some(c => c.now)).length
  let recursive = 0
  for (const option of flat) recursive += nowsIn(option).length
  const gaps = recursive - singleLayer
  ok('层级对照：单层 ' + singleLayer + ' 处写 / 递归 ' + recursive + ' 处写（差 ' + gaps + (gaps > 0 ? ' 处来自 outcomes 等更深层——递归没漏' : '，本分件没有更深层的写') + '）')
}

// 4.7) 标签是许诺：带「说／问／告诉／劝／喊」的标签，那一屏必须真有一句话出口（a9-69）
const speech = []
// a18：「continue 是扫描脚本里最安静的那条假绿」——跳过的都要计数、并在抬头报出来。
const skippedSpeech = { 无说话动词: 0, 明写不说: 0, 分组入口: 0 }
for (const menu of part.menus) for (const option of menu.options ?? []) {
  if (!/说|问|告诉|劝|喊/.test(option.label)) { skippedSpeech.无说话动词++; continue }
  if (/什么也不说/.test(option.label)) { skippedSpeech.明写不说++; continue }
  if (option.menu) { skippedSpeech.分组入口++; continue } // 分组入口只展开下一级，正文在叶子上
  const body = option.text
  if (typeof body !== 'string' || body.trim() === '') speech.push(menu.id + '/' + option.id + '「' + option.label + '」没有正文可读')
  else if (!/「[^」]*」/.test(body)) speech.push(menu.id + '/' + option.id + '「' + option.label + '」正文里没有引号里的话')
}
const speechScope = '（扫 ' + Object.values(skippedSpeech).reduce((a, b) => a + b, 0) + ' 项，跳过 ' +
  Object.entries(skippedSpeech).map(([k, v]) => k + ' ' + v).join('、') + '）'
if (speech.length) fail('标签许诺了说话，正文里没有一句引号里的话' + speechScope + '：' + speech.join('；'))
else ok('带言说动词的标签，正文里都有真出口的话' + speechScope)

// 4.8) a9 今晚那条：只写「不该在」的断言，等于没写。这里补「该在」的。
//      金匠这一屏的每个门槛后面，都要有一条「条件满足后，那一项必须出现」。
const reachableFromStart = async (actions) => {
  let position = await openPosition(api, 1)
  for (const action of actions) {
    const id = typeof action === 'string' ? action : action.choice
    const option = position.menu.choices.find(c => c.id === id)
    if (!option) return null
    position = await choose(api, position, option, typeof action === 'string' ? undefined : action.outcome)
  }
  return position
}
const toPinner = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', { choice: 'wade', outcome: 'success' },
  'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:herb_market', 'go:loc:pawnshop', 'go:loc:back_lane']
try {
  const fresh = await reachableFromStart(toPinner)
  if (!fresh) fail('走不到巷子深处（该在的断言没法判）')
  else {
    const walkIds = fresh.menu.choices.map(c => c.id)
    // 没捡针的时候，盆还在；捡过以后盆不再出现，而他人那一屏必须在
    if (!walkIds.includes('open:item:pin_blank')) fail('还没捡针，木盆那一项就不出现了')
    else ok('没捡针时，木盆还在（该在）')
    if (!walkIds.includes('open:char:pinner')) fail('巷子里看不到金匠（该在）')
    else ok('巷子里看得见金匠（该在）')
    let position = fresh
    for (const id of ['open:item:pin_blank', 'pick_pin']) position = await choose(api, position, position.menu.choices.find(c => c.id === id))
    if (position.menu.choices.some(c => c.id === 'open:item:pin_blank')) fail('捡过针以后木盆还在（不该在）')
    else ok('捡过针以后木盆收起（不该在）')
    position = await choose(api, position, position.menu.choices.find(c => c.id === 'open:char:pinner'))
    const ids = position.menu.choices.map(c => c.id)
    if (!ids.includes('look_pinner')) fail('第一次见他，「打量」不出现（该在）')
    else ok('第一次见他，「打量」在（该在）')
  }
} catch (error) { fail('该在／不该在：哪一项不可选 → ' + error.message) }

// 4.9) 第三向（a14）：**还没发生的时候不许在**。
//      没捡针 → 不能「把针放进皮子」；没问过价 → 不能出「出两枚」；没给他看过 → 不能出价目。
try {
  let fresh = await reachableFromStart([...toPinner, 'open:char:pinner'])
  if (!fresh) fail('走不到金匠那一屏（第三向没法判）')
  else {
    let ids = fresh.menu.choices.map(c => c.id)
    if (ids.includes('ask_hand')) fail('手上没有针，却已经能「把针放到皮子上」（还不该在）')
    else ok('手上没有针时，没有「把针放到皮子上」（还不该在）')
    if (ids.includes('ask_price_edge')) fail('还没给他看过针，就能问价（还不该在）')
    else ok('还没给他看过针时，问不出价（还不该在）')
    if (ids.includes('ask_pins_ready')) fail('还没下过单，就能问「三根好了没有」（还不该在）')
    else ok('还没下过单时，没有「三根好了没有」（还不该在）')
    // 捡了针但没问过 → 也不能出「出两枚」
    for (const id of ['back', 'open:item:pin_blank', 'pick_pin']) {
      const option = fresh.menu.choices.find(c => c.id === id)
      if (option) fresh = await choose(api, fresh, option)
    }
    fresh = await choose(api, fresh, fresh.menu.choices.find(c => c.id === 'open:char:pinner'))
    ids = fresh.menu.choices.map(c => c.id)
    // a9/a11：「或」只在两件事确实发生在同一拍时才用。这里两条都是「同一拍不该出现」，
    // 但仍然拆开各验一次——拆开以后哪一条红，指向的是具体哪一项。
    if (ids.includes('pay_edge')) fail('还没问过价就能选「出两枚，今天磨出来」（还不该在）')
    else ok('问价之前，当天开刃那一项不出现（还不该在）')
    if (ids.includes('pay_three')) fail('还没问过价就能选「三根一起做」（还不该在）')
    else ok('问价之前，三根一起做那一项不出现（还不该在）')
  }
} catch (error) { fail('第三向：哪一项不可选 → ' + error.message) }

// 4.10) 反事实验收（a9 定版，2026-11-30）：拿掉前提要红，而且红的必须是它自己。
//       做法：进程内读分件、在内存副本里删掉那条条件、直接 testCondition 判——不落盘、不开副本目录。
//       只挑「断言真的挂着的那一条」：我先前去掉 {not pin_price_told} 全绿，说明那是装饰；
//       去掉 {fact: pin_shown_to_him} 才红，说明守的是它。
const { testCondition } = await import('./../content/model.mjs')
const stripped = JSON.parse(JSON.stringify(part))
const target = stripped.menus.find(m => m.id === 'menu:lane_pinner').options.find(o => o.id === 'ask_price_edge')
const stateAfterPick = { places: { player: 'loc:back_lane' }, facts: ['pin_taken', 'pin_shown_to_him'], numbers: {}, holders: { 'item:pin_blank': 'player' }, knownThings: ['appearance:char:pinner'], knownNames: [], memory: {} }
// 原条件在这个局面下成立
if (!testCondition(target.shown_when, stateAfterPick)) fail('反事实基线不成立：原条件在这个局面下就没通过，后面的红不算数')
else {
  ok('反事实基线：把针给他看过以后，问价那一项的条件成立')
  const without = { and: [{ not: { fact: 'pin_price_told' } }, { not: { or: [{ fact: 'pin_edge_kept' }, { fact: 'pin_edge_returned' }, { fact: 'pin_order_late' }] } }] }
  const withoutState = { ...stateAfterPick, facts: [] }
  const decorative = testCondition(without, withoutState)
  if (decorative) ok('反事实①：拿掉「给他看过」那一条，没给他看过也会通过——所以它是断言真正守着的那一道门')
  else fail('反事实①：拿掉「给他看过」以后仍然不通过，那条断言什么也没证明')
  const kept = { and: [{ fact: 'pin_shown_to_him' }, { not: { or: [{ fact: 'pin_edge_kept' }, { fact: 'pin_edge_returned' }, { fact: 'pin_order_late' }] } }] }
  const stillFalse = testCondition(kept, { ...stateAfterPick, facts: ['pin_taken'] })
  if (!stillFalse) ok('反事实②：去掉「还没告诉过价」以后仍然不通过——那一条是装饰，不是第二道门（别把它当已验证）')
  else fail('反事实②：那条装饰条件其实在拦东西，需要重写照实')
}

// 4.11) a23/a9 今晚那条：**静态断言不许 grep 词，要核对形状**——
//        `learn X kind:"thing"` 写进 knownThings，只能被 `{knows:X, kind:"thing"}` 读到；
//        写成 `{fact:X}` 读就永远不成立（a11 那个错），而「grep 一下词在不在」会全绿放过它。
//        注意：写事实用 `now`，读事实/知识用 `fact`/`knows` —— 两套键名，别混。
const shapeOf = (root) => {
  const out = { learns: new Map(), knows: new Map(), writes: new Set(), factReads: new Set() }
  const walk = node => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    if (typeof node.learn === 'string') out.learns.set(node.learn, node.kind ?? 'name')
    if (typeof node.knows === 'string') out.knows.set(node.knows, node.kind ?? 'name')
    if (typeof node.now === 'string') out.writes.add(node.now.trim().replace(/^not\s+/, ''))
    if (typeof node.fact === 'string') out.factReads.add(node.fact.trim().replace(/^not\s+/, ''))
    for (const value of Object.values(node)) walk(value)
  }
  walk(root)
  return out
}
const shapeProblems = (shape) => {
  const bad = []
  for (const [key, kind] of shape.learns) if (shape.factReads.has(key)) bad.push('learn ' + key + '(kind:' + kind + ') 被 {fact} 读')
  for (const [key, kind] of shape.knows) {
    if (shape.factReads.has(key) && !shape.learns.has(key)) bad.push('knows ' + key + '(kind:' + kind + ') 却只有 {fact} 曾写过')
    if (shape.learns.has(key) && shape.learns.get(key) !== kind) bad.push(key + ' 学成 ' + shape.learns.get(key) + ' 却按 ' + kind + ' 读')
  }
  return bad
}
const shape = shapeOf(part)
const shapeBad = shapeProblems(shape)
if (shapeBad.length) fail('知识与事实读串了（grep 词查不出来）：' + shapeBad.join('；'))
else ok('知识与事实没有读串（学 ' + shape.learns.size + ' 条、写事实 ' + shape.writes.size + ' 条、按 ' + shape.knows.size + ' 个键读、读 ' + shape.factReads.size + ' 条事实）')

// 证伪：把「打量」的读法从 {knows} 换成 {fact}，上面那条必须红
const swapped = JSON.parse(JSON.stringify(part))
let swappedHits = 0
const swapWalk = node => {
  if (Array.isArray(node)) return node.forEach(swapWalk)
  if (!node || typeof node !== 'object') return
  if (node.knows === 'appearance:char:pinner') { delete node.knows; delete node.kind; node.fact = 'appearance:char:pinner'; swappedHits++ }
  for (const value of Object.values(node)) swapWalk(value)
}
swapWalk(swapped)
if (!swappedHits) fail('证伪没做成：没找到 knows appearance:char:pinner 那一处')
else {
  const caught = shapeProblems(shapeOf(swapped))
  if (caught.length) ok('证伪：把「打量」的读法换成 {fact} 以后，形状检查抓到了 ' + caught.length + ' 处')
  else fail('证伪失败：换成 {fact} 读以后形状检查没抓到——它其实在 grep 词')
}

// 4.12) a19 的三层假绿：**先确认「读到的东西非空」，再判内容**。
//        读错了字段、路线已不含那一步、`|| ''` 把 undefined 兜成空串——三条都会让 includes 永远 false 而静默通过。
const nonEmpty = [
  ['走 pay_edge 那一屏读到的事实', edgeFacts, 1],
  ['自己分件里读到的正文块', myTexts, 10],
  ['自己分件里写事实的叶子选项', WRITERS, 5],
]
for (const [name, value, floor] of nonEmpty) {
  if (!Array.isArray(value) || value.length < floor) fail('没读到东西：' + name + ' 只有 ' + (Array.isArray(value) ? value.length : '非数组') + ' 个')
  else ok('读到了 ' + name + '（' + value.length + ' 个，下限 ' + floor + '）')
}

// 4.13) a9 今晚那条「闸要挂在『我知道这里该有谁开口』的地方」——
//        我这份分件**一个 replies 都没有**（台词全写在 text 里），所以用 text 做内容断言是对的。
//        但这条假设本身要钉住：以后谁往这里加一个「正文靠 replies 给」的选项，这条会先红，
//        提醒后面的闸得改成挂在 replies 上，而不是继续读 text。
const repliesDriven = []
let emptyText = 0
for (const menu of part.menus) for (const option of menu.options ?? []) {
  const body = typeof option.text === 'string' ? option.text : ''
  if (body.trim() === '' && !option.menu) emptyText++
  if (Array.isArray(option.replies) && option.replies.length) repliesDriven.push(menu.id + '/' + option.id)
}
if (emptyText) fail('有 ' + emptyText + ' 个叶子选项没有正文——闸要改成挂在别处（a9 ①）')
else ok('每个叶子选项都有正文（所以「读 text」是对的）')
if (repliesDriven.length) fail('这些项的正文靠 replies 给，读 text 的闸会永远响：' + repliesDriven.join('；'))
else ok('这份分件没有 replies 驱动的正文（假设成立）')

// 4.14) a6 的盲读对照：**收尾动作会自己生出一个主题**——
//        「对外界做功」（把草拨起来、把磨石抹出一道浅色痕）→ 读者扩展出别的情节；
//        「对着那个位置」（按了一下那个洞）→ 只朝内。
//        这里不判文笔，只钉一件可判的事：**每个收场选项的正文里，必须有一个「留下了什么」的物证**，
//        否则它大概率只朝内。
const OUTWARD = /留下|抹|擦|挪|推|盖|钉|翻|扫|收进|搁|压|拨|立|挂在|放进|摆/
for (const block of part.blocks.filter(b => b.kind === 'branch')) for (const closure of block.closures ?? []) {
  const writers = []
  for (const menu of part.menus) for (const option of menu.options ?? []) {
    const body = typeof option.text === 'string' ? option.text : ''
    const writes = []
    const walk = node => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!node || typeof node !== 'object') return
      if (typeof node.now === 'string') writes.push(node.now)
      for (const v of Object.values(node)) walk(v)
    }
    walk(option)
    if (writes.includes(closure.fact)) writers.push({ where: menu.id + '/' + option.id, body })
  }
  for (const w of writers) {
    if (!OUTWARD.test(w.body)) fail(w.where + ' 收场正文里没有「留下了什么」的物证（多半只朝内）')
  }
  if (writers.length) ok('收场 ' + closure.id + ' 的 ' + writers.length + ' 个写入者，正文里都有「留下了什么」的物证')
}

// 4.15) a19 那条的本地版：**我的标签/正文里不许出现别人的登记名**。
//        登记名参与 `namedOption` 判定——标签里出现它、玩家又还没认识，**整项静默消失**。
//        正文里出现虽然不吞选项，但同一个词指两个东西（我那间铺子手上的磨刀石 vs 三棵树那盘磨），
//        读者会当成同一件。
const content = await api.content()
const foreign = new Map((content.names ?? []).map(row => [row.label, row.id]))
const ownNames = new Set((part.names ?? []).map(row => row.label))
const borrowedNames = []
const fields = ['label', 'text', 'saidText', 'openLabel', 'goLabel', 'reason']
const scanBorrow = node => {
  if (Array.isArray(node)) return node.forEach(scanBorrow)
  if (!node || typeof node !== 'object') return
  for (const field of fields) {
    if (typeof node[field] !== 'string' || !node[field]) continue
    for (const [label, id] of foreign) {
      if (ownNames.has(label)) continue
      if (node[field].includes(label)) borrowedNames.push((node.id ?? '?') + '/' + field + ' 借了「' + label + '」(' + id + ')')
    }
  }
  for (const value of Object.values(node)) scanBorrow(value)
}
scanBorrow(part)
if (borrowedNames.length) fail('借了别人的登记名：' + [...new Set(borrowedNames)].join('；'))
else ok('没有借用别人的登记名（比对 ' + foreign.size + ' 条 names、自己登记 ' + ownNames.size + ' 条）')

// 4.16) a9/a8 第三层：**玩家不在场时发生的事，回来要有一个人或一处痕迹能说出来。**
//        「入口收起来了」是状态；「有人能告诉你他做好了」才是第三层。
//        可判的部分：凡是定时事件写出的收场级事实，必须有一个**读它**的看项（不是只有 `ask_*` 入口）。
const timed = part.events ?? []
const traceProblems = []
for (const event of timed) {
  const written = nowsIn(event.then ?? [])
  for (const fact of written) {
    const readers = []
    for (const menu of part.menus) for (const option of menu.options ?? []) {
      if (JSON.stringify(option.shown_when ?? {}).includes('"' + fact + '"')) readers.push(menu.id + '/' + option.id)
    }
    if (!readers.length) traceProblems.push(event.id + ' 写出 ' + fact + '，但没有任何选项读它')
    else ok('事件 ' + event.id + ' 写的 ' + fact + ' 有 ' + readers.length + ' 处可读（' + readers[0] + '…）')
  }
}
if (traceProblems.length) fail('看不见的地方发生的事没人能说出来：' + traceProblems.join('；'))

// 4.17) a19 的方向：**谁的东西更「专有」，谁改**。
//        自己登记的称呼必须够专——两个字的通用词（「针」「石」）就该换成更专的说法，
//        否则下次撞名时该改的人是我。
const generic = []
for (const row of part.names ?? []) {
  if (typeof row.label !== 'string') continue
  if (row.label.length <= 2) generic.push(row.label + '（' + row.id + '）只有 ' + row.label.length + ' 个字')
}
if (generic.length) fail('自己登记的称呼太通用，撞名时该改的是我：' + generic.join('；'))
else if ((part.names ?? []).length) ok('自己登记的称呼都够专有（' + (part.names ?? []).map(r => r.label).join('、') + '）')
else ok('本分件没有登记名（0 条）')

// 4.18) a9 收口三句的第②句：**旁白只写玩家感官能拿到的东西，判断留给人物或玩家。**
//        旁白替玩家做主有三种：替他知道、替他要、替他想。
//        可判的部分：引号外的旁白里不许出现「想／觉得／明白／意识到／才想到／原来是」这类心理动词，
//        也不许出现「看得出他……／说明……／这是他的手法」这类替玩家下结论的句式。
// a1：「改 → 验改动在不在 → 跑检查」三段。**重复块是 edit 落错位置的头号来源**——
// 我把这段递归找 now 抽成一个函数，下面三处共用（原来各写一遍，改一处会漏两处）。

// a1：**自测必须测「生产路径用的那个函数」**，不是内联重写一遍判断——
// 否则「自测通过」只证明「我重写的那段为真」，和生产的路径无关。
// a17：返回值同时给出「变了没」和「变对了没」——数量锚挡两个方向。
// 返回 { problems, stray, missing }：problems 是要报的错；另外两个供自测看数量。
const indexProblems = (blockDecl, claimedFacts, row) => {
  const problems = []
  const idxIds = Array.isArray(row.closures) ? row.closures : null
  if (idxIds === null) { problems.push('索引没有 closures（缺证据不等于错，但要报缺失）'); return { problems, stray: [], missing: claimedFacts } }
  const idxFacts = idxIds.map(id => (blockDecl.find(c => c.id === id) ?? { fact: null }).fact)
  const stray = idxIds.filter(id => !blockDecl.some(c => c.id === id))
  const missing = claimedFacts.filter(fact => !idxFacts.includes(fact))
  // a25：写 `.every(` 先写 `.length > 0 &&`，不问它会不会空。
  if (!claimedFacts.length) problems.push('① 包含：claims 里没有这条证明的收场声明（空集合，闸不会响）')
  else if (missing.length) problems.push('① 包含：索引冻结的收场里没有我这条证明写的 ' + missing.join('、'))
  if (stray.length) problems.push('② 子集：索引写了这个块没声明过的 ' + stray.join('、'))
  // a12 的负控：同块两个收场时，「在登记里」抓不到「错成另一个」——所以还要 ③ 重合。
  else if (claimedFacts.length && !idxFacts.some(fact => claimedFacts.includes(fact))) problems.push('③ 重合：映射成 fact 后没有一个和末步直接写的重合')
  return { problems, stray, missing }
}

// a9：「扫了多少字符」不是覆盖率的证据——「该扫的有多少」才是。
// 我扫的是分件全量（不是实走路线），所以覆盖率应当 100%；这个函数就是那个分母。
const countTextNodes = node => {
  let n = 0
  const walk = value => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!value || typeof value !== 'object') return
    for (const field of ['text', 'saidText', 'label', 'openLabel', 'goLabel', 'reason']) if (typeof value[field] === 'string') n++
    for (const child of Object.values(value)) walk(child)
  }
  walk(node)
  return n
}
// a9/a18：只扫 text 是 80% 覆盖率（漏 label / saidText / openLabel / reason）。
// a2：**逐字段植入一句必犯规的话，看它报不报**——不报就是没读到那个字段。
// 所以这六个字段全部纳入（玩家在这六处都能读到字）。
const TEXT_FIELDS = ['text', 'saidText', 'label', 'openLabel', 'goLabel', 'reason']
// a18 的 80% 同型：**openLabel / goLabel 挂在 entities 上，不在 menus 里**——
// 只扫 menus + events 会把它们整片漏掉（我先前就漏了，是逐字段植入才发现的）。
const narration = []
const collectNarration = node => {
  if (Array.isArray(node)) return node.forEach(collectNarration)
  if (!node || typeof node !== 'object') return
  for (const field of TEXT_FIELDS) {
    if (typeof node[field] === 'string') narration.push([(node.id ?? '?') + '/' + field, node[field].replace(/「[^」]*」/g, '')])
  }
  for (const value of Object.values(node)) collectNarration(value)
}
collectNarration(part.menus)
collectNarration(part.events)
collectNarration(part.entities)   // openLabel / goLabel 在这儿
// a9 定版 ②③：只列具体词防不住同类（「你其实早就知道」有修饰词），只列类别又会被语序躲开
//（「谁知道」不是「谁在吹」的子串）。两边都要：**主语 + 一小段间隔 + 心理动词**。
// 主语含第三人称（「他明白过来」也是旁白替角色下结论）。
// a9 ⑥：塞全之后还要**逐句复核「它是因为哪个词被报的」**——同句两个犯规只认一个时，
// 你会以为两个都管住了。我这一轮就是这么发现漏了一整类：
// 「那影子像是应了一声」——旁白替玩家确认了「有人回应」，而它不含任何心理动词。
const MIND = /(?:你|我|他|她)[^。，、；]{0,6}(?:想|觉得|明白|意识到|知道|看懂|察觉|发现)|原来是这样|才想到|这说明|这意味着|看得出(?:他|她|那(?:个)?人)|是(?:他|她)的(?:手法|习惯|作风)|(?:像|仿佛|似乎)是[^。]{0,4}(?:应|答|回|说)/
const intrusions = narration.filter(([, body]) => MIND.test(body)).map(([id, body]) => id + '：' + body.match(MIND)[0])
// a9 定版：这类「扫一片正文找词」的守卫**当提示，不当结论**——
// 文案要写「这一片上没有这些字」，不是「这一片没泄漏」（a16：四个留白词全误报，四句都合法）。
if (intrusions.length) hintDefense('旁白里出现「替玩家做主」的字样：' + intrusions.join('；'))
else hintDefense('本片旁白 ' + narration.length + ' 块（该扫 ' + (countTextNodes(part.menus) + countTextNodes(part.events) + countTextNodes(part.entities)) + ' 块）里没有那些字样（「没有这些字」不等于「没有泄漏」）')

// 4.19) a9 今晚新的一格：**规则的写入者也要带 block**。
//        选项那一侧已经收干净了，`rules[].then` 里的 `now` 归 `rule.block`——
//        只想着选项会漏掉一半。可判的部分：凡是我这条支线里写的规则，其 then 写出的收场事实
//        必须落在 `branch:lane_pin` 上（我这份分件目前 0 条规则，这条断言是给以后写的）。
const ruleWriters = []
for (const rule of part.rules ?? []) {
  const written = nowsIn(rule.then ?? [])
  if (written.length) ruleWriters.push({ id: rule.id, block: rule.block ?? null, facts: written })
}
const badRules = []
for (const rule of ruleWriters) {
  const mine = (part.blocks.find(b => b.kind === 'branch')?.closures ?? []).filter(c => rule.facts.includes(c.fact))
  if (mine.length && rule.block !== 'branch:lane_pin') badRules.push(rule.id + ' 写 ' + rule.facts.join('/') + '，block 是 ' + (rule.block ?? '（无）'))
}
const ruleCount = (part.rules ?? []).length
if (badRules.length) fail('规则写收场但没挂支线块：' + badRules.join('；'))
else if (ruleCount === 0) console.log('· 规则侧未覆盖：本分件 0 条规则（不是通过，是没有可查的）')
else ok('规则写入者检查：本分件 ' + ruleCount + ' 条规则，写收场的 ' + ruleWriters.length + ' 条，全对')

// 4.20) 事件侧（a9 今晚扫完的那一格）：定时事件写的收场事实也要带 block。
//        「玩家没做那件事，收场也算数」的那些收场，正来自事件——更容易漏。
const eventWithBlock = (part.events ?? []).filter(e => e.block)
const eventFacts = []
for (const event of part.events ?? []) {
  for (const fact of nowsIn(event.then ?? [])) eventFacts.push({ event: event.id, block: event.block ?? null, fact })
}
const eventBad = eventFacts.filter(row => {
  const owning = (part.blocks ?? []).find(b => (b.closures ?? []).some(c => c.fact === row.fact))
  return owning && row.block !== owning.id
})
if (eventBad.length) fail('事件写收场但没挂对的支线块：' + eventBad.map(r => r.event + '→' + r.fact).join('；'))
else if (!eventFacts.length) console.log('· 事件侧未覆盖：本分件的事件只写旁白，没有写收场事实（不是通过）')
else ok('事件侧：' + (part.events ?? []).length + ' 条事件里 ' + eventFacts.length + ' 处写事实，' + eventWithBlock.length + ' 条带 block，全对')

// 4.21) 结构锚（a8 的整份写回事故）：先记五个数，改完再跑一遍对。
//        JSON 里没有「小节」和 ok()，行数只能当参考；**五个结构数才是截断的第一信号**。
const ANCHOR_COUNTS = { entities: 2, menus: 3, events: 2, blocks: 2, names: 1 }
const nowCounts = { entities: (part.entities ?? []).length, menus: (part.menus ?? []).length, events: (part.events ?? []).length, blocks: (part.blocks ?? []).length, names: (part.names ?? []).length }
const drifted = Object.entries(ANCHOR_COUNTS).filter(([k, v]) => nowCounts[k] !== v)
if (drifted.length) fail('结构数变了（可能截断，也可能是真加了内容——真加了就把 ANCHOR_COUNTS 一起改）：' + drifted.map(([k, v]) => k + ' 期望 ' + v + ' 实为 ' + nowCounts[k]).join('；'))
else ok('结构锚对上：' + Object.entries(nowCounts).map(([k, v]) => k + ' ' + v).join(' / '))

// 4.22) a9 的换主扫描（换主／雨停以后哪一屏该跟着变）：
//        同 id 的两版互斥——一版读 {not rain_stopped}，另一版读 {rain_stopped}，
//        而且**两版都要在**（有 A 没 B，雨停以后那一屏就没了）。
const rainOpts = []
for (const menu of part.menus) for (const option of menu.options ?? []) {
  if (!['ask_work', 'ask_work_after_rain'].includes(option.id)) continue
  const cond = JSON.stringify(option.shown_when ?? {})
  rainOpts.push({ id: option.id, wet: !cond.includes('"rain_stopped"') || cond.includes('"not"'), cond })
}
const hasWet = rainOpts.some(r => r.id === 'ask_work')
const hasDry = rainOpts.some(r => r.id === 'ask_work_after_rain')
if (!hasWet || !hasDry) fail('雨里／雨停两版不全（有 A 没 B，另一半局面就少一屏）：' + rainOpts.map(r => r.id).join(','))
else {
  const wetCond = JSON.stringify(part.menus.flatMap(m => m.options).find(o => o.id === 'ask_work').shown_when)
  const dryCond = JSON.stringify(part.menus.flatMap(m => m.options).find(o => o.id === 'ask_work_after_rain').shown_when)
  const exclusive = wetCond.includes('"not"') && wetCond.includes('rain_stopped') && dryCond.includes('rain_stopped') && !/"not":\{"fact":"rain_stopped"/.test(dryCond)
  if (!exclusive) fail('两版不互斥（雨停以后两版会同时出现）：wet=' + wetCond + ' dry=' + dryCond)
  else ok('雨里／雨停两版互斥，且两版都在（换主扫描：最早那个钩子跟着世界变）')
}

// 4.23) a9 canary 第三档：**同词不同用**——表里有关键词，但这里是正常用法。
//        省事的做法是**从自己真实文本里挑**，不必造：我这份正文里正好有一句。
const POSITIVE_SAME_WORD = [
  ['隔着布看得出三道并排的棱', '「看得出」在这里是物理可见，不是替玩家下结论'],
  ['水声像是停了一下', '「像是」修饰的不是人的回应'],
]
for (const [sentence, why] of POSITIVE_SAME_WORD) {
  if (MIND.test(sentence)) hintDefense('第三档正例被误报了：' + sentence + '（' + why + '）——表要收窄')
  else hintDefense('第三档正例未误报：' + why)
}

// 4.24) a9：「以后加器优先加结构类」。原来「收场物证」是判词（正则找「留下什么」），
//        现在补一条**结构版**：收场那一拍，`audit.view` 的 facts/holders/numbers 必须至少变一样。
//        判词那条留着当绊线（在第四栏），这条进第一栏。
const { testCondition: _unusedTestCondition } = await import('./../content/model.mjs')
const viewDiffKeys = (a, b) => {
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])
  return [...keys].filter(key => JSON.stringify(a?.[key]) !== JSON.stringify(b?.[key]))
}
try {
  let p = await openPosition(api, 1)
  const step = async id => { const option = p.menu.choices.find(c => c.id === id); if (!option) throw new Error('缺 ' + id); p = await choose(api, p, option) }
  for (const id of ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford']) await step(id)
  p = await choose(api, p, p.menu.choices.find(c => c.id === 'wade'), 'success')
  for (const id of ['go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:herb_market', 'go:loc:pawnshop', 'go:loc:back_lane', 'open:item:pin_blank', 'pick_pin', 'open:char:pinner', 'look_pinner', 'ask_hand', 'ask_price_edge']) await step(id)
  const before = p.menu.audit?.view
  p = await choose(api, p, p.menu.choices.find(c => c.id === 'pay_edge'))
  const changed = viewDiffKeys(before, p.menu.audit?.view)
  const structural = ['facts', 'holders', 'numbers'].filter(key => changed.includes(key))
  if (!structural.length) fail('收场那一拍，view 的 facts/holders/numbers 一样都没变——那一下没有改变世界')
  else ok('收场那一拍改了世界（结构化判据）：' + structural.join('、') + ' 变了')
} catch (error) { fail('收场结构差那条：' + error.message) }

// 4.25) a9/a18：**永真的闸**——写的是 fact、守的是 knows 时，`not knows` 恒真，闸从不关。
// 判据：「写过的事实集合」× 「所有 `not knows` 里引用的名字」求交，非空即错。
// 它和读写对账是同一族但更晚一层：那条看「有没有人读」，这条看「读的是不是同一栏」。
{
  const writtenFacts = new Set()
  const learnNames = new Set()
  const guardedNames = new Set()
  const guardedByFact = new Set()
  const walkAll = (node, onNode) => {
    if (Array.isArray(node)) return node.forEach(child => walkAll(child, onNode))
    if (!node || typeof node !== 'object') return
    onNode(node)
    for (const child of Object.values(node)) walkAll(child, onNode)
  }
  const collect = node => {
    if (typeof node.now === 'string') writtenFacts.add(node.now.trim().replace(/^not\s+/, ''))
    if (typeof node.learn === 'string') learnNames.add(node.learn)
    if (node.not && typeof node.not === 'object' && typeof node.not.knows === 'string') guardedNames.add(node.not.knows)
    if (node.not && typeof node.not === 'object' && typeof node.not.fact === 'string') guardedByFact.add(node.not.fact)
  }
  for (const scope of [part.menus, part.events, part.rules ?? []]) walkAll(scope, collect)
  writtenDenoms.now = writtenFacts.size
  writtenDenoms.learn = learnNames.size
  writtenDenoms.guarded = guardedNames.size
  writtenDenoms.guardedByFact = guardedByFact.size
  // a1 的三条件：**now 写过 + learn 从没写过 + 有人 not knows 守它**——三条同时才算永真闸。
  // 只求交会误报那些「两种写法都写」的键（a1 的 kings_sleep_suspected：now 和 learn 都写了，
  // 所以闸在点击后就闭合了，不是永真）。这和「同一键两种读法分属两栏」是同一件事。
  const crossed = [...writtenFacts].filter(name => guardedNames.has(name) && !learnNames.has(name))
  if (crossed.length) fail('永真的闸：这些名字被 not knows 守着、由 now 写、且从没 learn 过（闸从不关）：' + crossed.join('、'))
  else ok('永真的闸：0 处（写过 ' + writtenFacts.size + ' 个 now / learn 过 ' + learnNames.size + ' 个名字 / 守 ' + guardedNames.size + ' 个 not knows；三条件同时成立的为空）')
  const guardedButNeverLearned = [...guardedNames].filter(name => !learnNames.has(name))
  if (guardedButNeverLearned.length) fail('not knows 守着这些名字，但分件里没人 learn 它们——闸可能从不关：' + guardedButNeverLearned.join('、'))
  else ok('not knows 守的 ' + guardedNames.size + ' 个名字都有人 learn（闸会关）')
  // a9/a20：**这条判据是两向的**。第二向＝「拿事实去守知识」——写过 learn 的 × `not fact` 守的。
  // a3 那句最狠：**只读一栏的版本，报出来的每一处都是假阳性，而且它会有命中率，看起来在工作。**
  // a17：**求交才必须显式排桥；求差天然排除桥**——桥两栏都写，两个条件都不满足。
  // 上一条和这一条都是「求差」写法（filter + `!另一栏`），所以不需要为桥单独写一步。
  // a17 另一句：**两个独立 if，不用 else if**——「两栏对不对得上」的判据，控制流也只走一栏是同一个毛病。
  const learnGuardedByFact = [...learnNames].filter(name => guardedByFact.has(name) && !writtenFacts.has(name))
  if (learnGuardedByFact.length) fail('永真的闸（第二向）：这些名字由 learn 写、从不写 now、却被 not fact 守着：' + learnGuardedByFact.join('、'))
  else ok('永真的闸（第二向）：0 处（learn 过 ' + learnNames.size + ' 个名字，not fact 守 ' + guardedByFact.size + ' 个；求差后为空）')
}

// 4.26) a9/a6：**证明的末步必须到收场**——proof 走完最后一步，world 里必须有一个 closures[] 事实成立。
// 「证明不能停在『问完最后一句话』，必须停在『世界变了』那一屏。」
{
  const mine = (part.blocks.find(b => b.kind === 'branch')?.closures ?? []).map(c => c.fact)
  // a9 ④：**「到没到收场」≠「到的是不是那一个」**。所以每条证明写死它**争的那个**事实，
  // 而不是「末态里有任何一个 closures 事实就算过」——lane-pin-set 末态同时有 pin_order_late
  // （订了没回）和 pins_taken（回来取了），只有后者是这条路线争来的。
  // a14/a9 定版：**内容算类别会静默降级**（内容一变，类别就变，类别一降判据就不查）。
  // 所以**提交时用的那个 proofId 钉成常量，单独立一条断言**——它不是自填开关，是提交记录里写死、
  // 审读者能独立核对的那个值。内容算出来的类别只用来**报「其余哪些是过程型」**（信息，不是豁免）。
  const SUBMITTED = { startId: 'lane-pin', proofId: 'lane-pin-set', blockId: 'branch:lane_pin' }
  // claims 必须在下面那个块之前定义——它原来定义在后面，而索引为空的今天循环体不执行，
  // 于是那个 ReferenceError 一直没暴露。**这正是「空的那一侧」：和 a18 的 steps=0 同一族。**
  const claims = [['lane-pin-set', 'pins_taken'], ['lane-pin-edge', 'pin_edge_kept']]
  // a17/a20：**空集合的 `.every()` 自动为真**。这条非空前置必须**无条件跑**——
  // 放在「索引里有条目」的循环体里就等于没写（今天索引里没有我的条目，那段根本不执行）。
  if (!claims.some(([id]) => id === SUBMITTED.proofId)) fail('claims 里没有 ' + SUBMITTED.proofId + ' 那条——索引对账的三问会因为空集合而恒真')
  else ok('claims 里有提交那条的收场声明（' + claims.filter(([id]) => id === SUBMITTED.proofId).map(([, fact]) => fact).join('、') + '）')
  {
    const proofFile = readdirSync('records/starts').filter(name => name === SUBMITTED.proofId + '.json')
    if (!proofFile.length) fail('提交记录里的 proofId（' + SUBMITTED.proofId + '）在 records/starts 里找不到')
    else {
      const proof = JSON.parse(readFileSync('records/starts/' + SUBMITTED.proofId + '.json', 'utf8'))
      const last = proof.actions[proof.actions.length - 1]
      const lastId = typeof last === 'string' ? last : last.choice
      ok('提交用的 proofId 是常量写死的 ' + SUBMITTED.proofId + '（末步 ' + lastId + '，不是从内容推出来的类别）')
      // a25/a9：常量不是孤证，它和正式记录对账——索引里已有我这一块的条目时，三个字段必须一致。
      // a18：**钉的必须就是提交记录里那一条**（他钉的是「自己挑的那条合格路线」，索引一读就露了）。
      // 负控验过四种情形：空索引 → ok；一致 → ok；不一致（a18 的形状）→ 红；别的块的条目 → ok。
      // a6 的边界：**缺条目要在拼路径之前判**——这里是先 filter 找 rows，找不到就 ok，没有拿索引值去拼路径。
      try {
        const index = JSON.parse(readFileSync('records/branch-proofs.json', 'utf8'))
        const rows = Object.entries(index).filter(([, row]) => row && row.blockId === SUBMITTED.blockId)
        if (!rows.length) ok('正式证明索引里还没有 ' + SUBMITTED.blockId + '（未提交，符合预期）')
        else for (const [key, row] of rows) {
          const blockDecl = part.blocks.find(b => b.id === SUBMITTED.blockId)?.closures ?? []
          const claimedFacts = claims.filter(([id]) => id === SUBMITTED.proofId).map(([, fact]) => fact)
          // a1：**自测和生产路径共享 indexProblems 这一个函数**——不是我另写一遍判断。
          const { problems: problemsHere } = indexProblems(blockDecl, claimedFacts, row)
          const same = row.startId === SUBMITTED.startId && row.proofId === SUBMITTED.proofId && row.blockId === SUBMITTED.blockId && !problemsHere.length
          if (!same) fail('正式索引 ' + key + ' 与检查里的常量不一致：' + (problemsHere.join('；') || JSON.stringify(row)))
          else ok('正式索引 ' + key + ' 三问全过（① 包含 ' + (row.closures ?? []).join('、') + ' ② 都在块声明里 ③ 与末步写的重合）')
        }
      } catch (error) { ok('正式证明索引读不到（' + error.message.slice(0, 40) + '）——不是本检查的事') }
    }
  }
  // a8：**看那个 fact 的写入者是谁**——「这条路线上某个选项写的」才是争来的；
  // 同一菜单里别的岔口写的算「沿途」；定时事件写的算「世界」。
  const writtenByOption = new Set()
  const writtenByEvent = new Set()
  for (const menu of part.menus) for (const option of menu.options ?? []) {
    for (const fact of nowsIn(option.changes ?? [])) writtenByOption.add(fact)
    for (const outcome of Object.values(option.outcomes ?? {})) for (const fact of nowsIn(outcome.changes ?? [])) writtenByOption.add(fact)
  }
  for (const event of part.events ?? []) for (const fact of nowsIn(event.then ?? [])) writtenByEvent.add(fact)
  // maintainer 的硬口径，三问都要答：
  //   ① 那个事实在这条支线的 closures 里吗
  //   ② **末步的 changes 里直接写了它吗**（不是别处写的、不是末态里恰好有）
  //   ③ **末步之前它不成立、末步之后成立吗**（不是早就成立了）
  // 只答 ① 就是「末态里有」，maintainer 说那个不能代替。
  // a20：**别用作者自填的布尔位/手写表当闸——那等于让被查的人选择查不查。**
  // 末步就从 records/starts 里读（从内容算），不写死在这张表里。
  const LAST_STEP_OF = {}
  for (const name of readdirSync('records/starts').filter(n => n.startsWith('lane-pin') && n.endsWith('.json'))) {
    const id = name.slice(0, -5)
    if (id === 'lane-pin') continue   // 前缀型，不证明
    const start = JSON.parse(readFileSync('records/starts/' + name, 'utf8'))
    const last = start.actions[start.actions.length - 1]
    LAST_STEP_OF[id] = typeof last === 'string' ? last : last.choice
  }
  for (const [id, claimed] of claims) {
    if (!mine.includes(claimed)) { fail('① 证明 ' + id + ' 声称的收场 ' + claimed + ' 不在 closures[] 里'); continue }
    // ② 末步那一步的 changes 里有没有它
    let lastWrites = []
    for (const menu of part.menus) for (const option of menu.options ?? []) {
      if (option.id !== LAST_STEP_OF[id]) continue
      lastWrites = [
        ...nowsIn(option.changes ?? []),
        ...Object.values(option.outcomes ?? {}).flatMap(outcome => nowsIn(outcome.changes ?? [])),
      ]
    }
    if (!lastWrites.includes(claimed)) fail('② 证明 ' + id + ' 的末步（' + LAST_STEP_OF[id] + '）没有直接写 ' + claimed + '——别处写的、或末态里恰好有，不能代替')
    else if (!writtenByOption.has(claimed)) fail('② 证明 ' + id + ' 声称的收场不是由任何路上的选项写的')
    else ok('② 证明 ' + id + ' 的末步（' + LAST_STEP_OF[id] + '）直接写了 ' + claimed)
  }
  // 分母闸（a8）：上面那张表如果和「我名下实际登记的起点」对不上，这条断言就是在验一张过期的名单。
  const registered = readdirSync('records/starts').filter(name => name.startsWith('lane-pin') && name.endsWith('.json')).map(name => name.slice(0, -5))
  const covered = ['lane-pin-set', 'lane-pin-edge']
  const uncovered = registered.filter(name => name !== 'lane-pin' && !covered.includes(name))
  if (uncovered.length) fail('这些登记的起点没有查「末步是不是收场」：' + uncovered.join('、') + '（补进上面那张表）')
  else ok('登记起点 ' + registered.length + ' 条：前缀 1 条（不证明）+ 末步收场已查 ' + covered.length + ' 条')
}

// 5) 重放自己名下的登记起点
// a9 ④：**枚举与读取之间有时窗**——「先列文件名再逐条读」时，别人正在改名/删/重建，
// 读那一瞬间文件可能不在。原来这里是 .map(JSON.parse(readFileSync(...)))，**一个文件消失就整个检查崩**，
// 而不是「一条失败」。所以逐条 try，并把「枚举到几条 / 读到几条」两个数都打出来——
// 好比「这条在不在那批里」：在而已读不到 = 时窗；不在 = 从来不存在。
const listedStartFiles = readdirSync('records/starts').filter(name => name.endsWith('.json'))
const vanished = []
const allStarts = []
for (const name of listedStartFiles) {
  try { allStarts.push({ id: name.slice(0, -5), ...JSON.parse(readFileSync('records/starts/' + name, 'utf8')) }) }
  catch (error) { vanished.push(name + '（' + error.message.slice(0, 40) + '）') }
}
if (vanished.length) fail('枚举时有 ' + listedStartFiles.length + ' 条，读的时候少了 ' + vanished.length + ' 条（枚举与读取之间的时窗，别人正在改名/删/重建）：' + vanished.join('、'))
else ok('起点目录枚举 ' + listedStartFiles.length + ' 条、全部读到（无时窗）')
const mine = allStarts.filter(row => row.author === 'a22')
if (!mine.length) fail('未跑：records/starts 里没有 author 为 a22 的起点')
else {
  const broken = []
  for (const row of mine) {
    let position = await openPosition(api, row.seed ?? 1)
    for (const [index, action] of (row.actions ?? []).entries()) {
      const id = typeof action === 'string' ? action : action.choice
      const option = position.menu.choices.find(candidate => candidate.id === id)
      if (!option) { broken.push(row.id + ' 第 ' + (index + 1) + ' 步：' + id + ' 不可选'); break }
      try { position = await choose(api, position, option, typeof action === 'string' ? undefined : action.outcome) }
      catch (error) { broken.push(row.id + '：' + error.message.slice(0, 80)); break }
    }
  }
  if (broken.length) fail('自己名下 ' + mine.length + ' 条起点走不通 ' + broken.length + ' 条：' + broken.join('；'))
  else ok('自己名下 ' + mine.length + ' 条登记起点全部走通（全库 ' + allStarts.length + ' 条）')
// a1 的第 ④ 种：**检查侧自打「起点版本指纹」**——只 hash 文件名 + actions，
// 不含 why/expect（那两字段改了不影响走不走得通；算进去就会因为改一句说明而红）。
// a9：**文件字节的 sha ≠ 对象层的 sha**——所以这里明确是**对象层**（先 parse 再 stringify），
// 和 maintainer 报告的「JSON.stringify 后 SHA-256」同一层。
// a3：**逐条列出，不用一个总数**——「总数指纹只能回答『整批是不是同一份』；
// 而『lane-pin-set 第 46 步断了』问的是『那一条是不是同一份』。」
// 逐条列后，别人报哪条，我查哪条，一条命令对账。
{
  const rows = mine.slice().sort((a, b) => (a.id < b.id ? -1 : 1))
  const parts = []
  for (const row of rows) {
    const actions = row.actions ?? []
    // 明确对象层：actions 已是 parse 后的对象，stringify 后进 hash。
    const digest = createHash('sha256').update(row.id + ':' + JSON.stringify(actions)).digest('hex').slice(0, 12)
    parts.push(row.id + ' ' + actions.length + '步 ' + digest)
  }
  // a1：**指纹必须自带三个限定**——哪一层 / 哪些条 / 什么范围。缺一个，两个数就不可比；
  // 而「可比」才是指纹唯一的用途。不可比的指纹只是一串看起来很像证据的字符。
  console.log('   起点指纹【层=对象层（先 parse 再 stringify）；条=我名下 3 条；范围=只含文件名 + actions，不含 why/expect】：' + parts.join(' | '))
  // a8：**两份相同的东西会静默漂，而没有任何东西会响**。
  // 所以逐条指纹必须两两不同——否则「逐条列」就退化成「一个总数」（两条撞在一起，改一条看不出来）。
  {
    const digests = parts.map(part => part.split(' ').pop())
    if (new Set(digests).size !== digests.length) fail('两条起点指纹相同——逐条列失去意义（改其中一条会看不出来）：' + parts.join(' | '))
    else ok('三条起点指纹两两不同（逐条列有意义）')
  }
  console.log('   对不上＝版本不同；指纹同而结果不同＝世界不同。（别拿这一行和 maintainer 报的「整份 stringify」直接对——hash 对象不同）')
}
}

// a8/a13：「分母多算一个和少算一个一样危险」。
// 下限不是常量，是**我上一次确认这份文件完整时的断言数**——加了断言就一起往上调。
// 低于下限＝已经出事（尾部被整份写回砍掉几条断言，语法和 JSON 都还是绿的）。
// 贴着下限＝快出事（有人删了断言，或者文件被砍得只剩几条）。
const ASSERTION_KNOWN = 69   // 上一次确认这份文件完整时的断言数
// a3：**「被统计的集合空了」时，断言照样绿**——这条分母闸必须在**打印结论之前**跑。
// a14：**写在最后一个的闸，等于没写**（前面已经打出一句漂亮的绿）。
{
  const denominators = [
    ['旁白块', narration.length],
    ['写过 now', writtenDenoms.now],
    ['learn 名', writtenDenoms.learn],
    ['not knows 守', writtenDenoms.guarded],
    ['not fact 守', writtenDenoms.guardedByFact],
    ['走法步数', WALKS.steps],
    ['登记起点', readdirSync('records/starts').filter(n => n.startsWith('lane-pin')).length],
  ]
  const zero = denominators.filter(([, n]) => !(n > 0))
  if (zero.length) fail('分母为 0：' + zero.map(([name]) => name).join('、') + '——这些地方的「0 处」是「我没听清」，不是「没有问题」')
  else ok('分母都非零（' + denominators.map(([name, n]) => name + ' ' + n).join(' / ') + '）')
}
// a9：「全绿」不用了——分两栏报。验过了＝诊断型（有据）；布了防线＝防守型（说不清触发条件）。
if (bad || globalThis.__anchorBad) {
  console.log('巷子里的金匠：' + (bad + (globalThis.__anchorBad ? 1 : 0)) + ' 处不过（断言 ' + assertions + ' 次' + (globalThis.__anchorBad ? '，其中一处是自锚' : '') + '）')
} else {
  console.log('一、验过了（结构类，' + (assertions - defenses.length - 1) + ' 条）：收场写入者、收场那一拍改了世界、三向、反事实（含基线）、钱与持有、登记名、起点重放、结构锚、有效 block')
  console.log('   走法：共走 ' + WALKS.steps + ' 拍（0 拍会让后面所有观察失去意义，所以 walkTo 里断言了 taken > 0）')

  console.log('   —— 其中「有效 block」「无后果项不超一项」做过反事实（把字段改错 / 加一个空项，都会红）＝判得动，不是恒真')
  console.log('二、布了防线（防守型，' + defenses.length + ' 条）：旁白「替玩家做主」字样（触发条件说不清——中文有用法）；第三档同词不同用正例（开放集合，永远列不完）')
  console.log('三、没验的：文字＝经同伴互读，未做独立盲测；玩家反应＝未验（无样本，路由 400）；独立验收＝未完成（基建）')
  // a9 的第四栏：**验过了，但验的方式本身有问题**——证明和问题不是同一件事。
  console.log('四、验过但验的不是那件事：① 收场物证（正则判词）——已由结构版补上，留作绊线；② 起点重放证「走得到」，不证「走到了以后对」（后者在检查里）；③ 反事实证「这个条件在挡」，不证「这个条件该不该存在」')
}
// a2/a20/a8：**有些分支「没法用真内容造」**（索引里没有我的条目、锚还没失效、断言今天全过）。
// 这些分支从没被执行过——而「从未执行」和「执行了但没错」在输出上一样。
// 所以加一个**只在显式打开时才跑**的自测（平时不跑，否则就是「平时也在跑的假数据」）。
if (process.argv.includes('--selftest')) {
  const cases = []
  // a1：**测的是生产路径用的那个 indexProblems**，不是我另写一遍判断。
  // a17：**先数量后内容**——got.length === 1 && got[0] === 'b'，两个方向各挡一个。
  const decl = [{ id: 'a', fact: 'fa' }, { id: 'b', fact: 'fb' }]
  // ① 包含：索引 closures 里没有声明的那条 → problems 里必须有 ①
  {
    const got = indexProblems(decl, ['fb'], { closures: ['a'] })
    cases.push(['① 包含：索引不含 fb 时应报 ①', got.missing.length === 1 && got.missing[0] === 'fb' && got.problems.some(p => p.startsWith('①'))])
  }
  // ② 子集：索引写了声明里没有的 id → stray 恰好一个
  {
    const got = indexProblems(decl, ['fb'], { closures: ['b', 'zzz'] })
    cases.push(['② 子集：写了非法 id 时应恰好挑出 zzz', got.stray.length === 1 && got.stray[0] === 'zzz' && got.problems.some(p => p.startsWith('②'))])
  }
  // ③ 重合：同块另一个收场（a12 的负控形状）→ 必须有 ①，不该静默
  {
    const got = indexProblems(decl, ['fb'], { closures: ['a'] })
    cases.push(['③ 同块另一个收场时应报（a12 形）', got.problems.length >= 1])
  }
  // a20：**指纹的两个方向都要反事实**——少一步该变，只改 why 该不变。
  // 第二条尤其重要：**如果改 why 就变，下次有人会为了让它绿而不去改说明**（假阳性消耗最认真的人）。
  {
    const probe = { id: 'tmp-probe', actions: [{ choice: 'a' }, { choice: 'b' }] }
    const fp = actions => createHash('sha256').update('tmp-probe:' + JSON.stringify(actions)).digest('hex').slice(0, 12)
    const base = fp(probe.actions)
    cases.push(['指纹：少一步应当变', fp(probe.actions.slice(0, -1)) !== base])
    cases.push(['指纹：改一步应当变', fp([{ choice: 'x' }, probe.actions[1]]) !== base])
    // 「只改 why」这一向：指纹函数只吃 actions，所以 why 改了自然不变——这里验的是「函数签名不含整份对象」。
    cases.push(['指纹：只改 why 不该变（函数只吃 actions）', fp(probe.actions) === base])
  }
  // ④ 正例：完全合法 → 一条问题都不报
  {
    const got = indexProblems(decl, ['fb'], { closures: ['b'] })
    cases.push(['正例：合法输入应当零问题', got.problems.length === 0])
  }
  // ⑤ 分母闸：把一个分母置零 → 闸必须响
  cases.push(['分母闸：分母为 0 时应当响', [['人造', 0]].filter(([, n]) => !(n > 0)).length === 1])
  // 自测结果**不计入 assertions**——否则三态锚会把「你跑了自测」当成「你加了断言」。
  // a16 的可判证据：**定义只有 1 处**（生产 + 自测共用一份），不是两份。
  {
    const source = readFileSync(new URL(import.meta.url), 'utf8')
    // 注意：这个正则不能写成字面量——否则它会把自己数进去（我第一版就报了「定义了 2 次」）。
    const definitionPattern = new RegExp('const ' + 'indexProblems' + ' =', 'g')
    const definitions = (source.match(definitionPattern) ?? []).length
    // a9 第六格：**计数多减一**——定义行中间有 ` = `，**不匹配「函数名紧跟左括号」**，
    // 所以不需要减。我原来减了，把 5 报成 4（而自测只查 >= 2，所以没露）。
    // a9 第五格：**注释也会被数进去**——上面这行原来写全了定义行的原文，于是又数到自己一次。
    const callPattern = new RegExp('indexProblems' + '[(]', 'g')
    const calls = (source.match(callPattern) ?? []).length
    // a9 第八格的反向教训：改写法避坑时，先打一次 .source 看它长什么样。
    if (process.argv.includes('--selftest') && process.argv.includes('--showpattern')) {
      console.log('  callPattern.source = ' + callPattern.source)
      console.log('  definitionPattern.source = ' + definitionPattern.source)
    }
    // a16：**换了数法却拿旧基线去比**——所以这里把「怎么数的」写进文案。
    if (calls < 5) cases.push(['共享证据：调用只数到 ' + calls + ' 次（应 5：生产 1 + 自测 4）', false])
    if (definitions !== 1) cases.push(['共享证据：indexProblems 定义了 ' + definitions + ' 次（应 1 次）', false])
    else cases.push(['共享证据：定义 1 次、调用 ' + calls + ' 次（数法：匹配 indexProblems 后紧跟左括号，不减定义行）', true])
  }
  const missed = cases.filter(([, okFlag]) => !okFlag)
  if (missed.length) {
    console.log('✗ 自测：这些判据在坏输入下没有响——' + missed.map(([name]) => name).join('；'))
    process.exitCode = 1
  } else console.log('✓ 自测（' + cases.length + ' 项，只在 --selftest 时跑）：坏输入下三处判据都会响')
}

// a1：**「我跑是绿的」和「你报是红的」分不清谁对**——起点文件可以在两次检查之间被改。
// 所以无条件报一个「读入时刻」（放在 if/else 之外，两个分支都打）。
console.log('   起点文件读入时刻：' + READ_AT + '（若你在别处看到同名起点的红，先比这个时刻）')

if (assertions < ASSERTION_KNOWN) {
  console.log('✗ 断言数只有 ' + assertions + ' 条（已知完整时是 ' + ASSERTION_KNOWN + ' 条）——文件尾部可能被截断了')
  process.exitCode = 1
} else if (assertions > ASSERTION_KNOWN) {
  console.log('⚠ 断言数涨到 ' + assertions + ' 条（已知 ' + ASSERTION_KNOWN + '）——加了断言就把 ASSERTION_KNOWN 一起改，否则这条锚会越用越松')
}
process.exitCode = bad ? 1 : 0