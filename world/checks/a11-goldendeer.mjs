import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { openGame, openRegistered, walk, choose } from './kit/index.mjs'

const problems = []
let assertions = 0
let routes = 0
const skipped = []
const ok = (cond, label) => { assertions += 1; if (!cond) problems.push(label) }
// 自锚（a13/a6/a14）：锚在开头；余量必须**小于**最小的一节；锚自己看着自己，不用人调
const FLOOR_LINES = 1104
const FLOOR_BYTES = 82379
{
  const { readFileSync: rf, statSync: st } = await import('node:fs')
  const self = new URL(import.meta.url)
  const text = rf(self, 'utf8')
  const own = text.split('\n').length
  const bytes = st(self).size
  if (own < FLOOR_LINES) {
    console.error('✗ 自锚（行数变少：可能被截断）：本文件 ' + own + ' 行 / ' + bytes + ' 字节；下限 ' + FLOOR_LINES + ' 行——尾部被截断过，检查已不完整')
    process.exit(1)
  }
  // 最小节有多行？扫分节标题的间距自己重算（a6：不用人去数）
  const marks = []
  text.split('\n').forEach((line, i) => { if (/^\/\/ \d+\./.test(line.trim())) marks.push(i) })
  // 只统计「真的有正文」的节：两个标题紧挨着（中间没有正文）不算一节，因为那节没有可删的东西
  const gaps = marks.slice(1).map((n, i) => n - marks[i]).filter(g => g >= 3)
  if (marks.length) { const tailGap = own - marks[marks.length - 1]; if (tailGap >= 3) gaps.push(tailGap) }
  const minGap = gaps.length ? Math.min(...gaps) : 0
  const margin = own - FLOOR_LINES
  if (minGap > 0 && margin >= minGap) {
    console.error('✗ 锚已失效（余量变大：我加东西了，不是被截断）：余量 ' + margin + ' 行 ≥ 最小的一节 ' + minGap + ' 行——请把 FLOOR_LINES 提到 ' + (own - minGap + 1) + '（本文件 ' + own + ' 行 / ' + bytes + ' 字节）')
    process.exit(1)
  }
  if (process.env.A11_ANCHOR_VERBOSE) console.log('✓ 自锚：本文件 ' + own + ' 行 / ' + bytes + ' 字节；余量 ' + margin + ' < 最小的一节 ' + minGap + ' 行')
}
const api = await openGame()

async function run(startId, actions, label) {
  routes += 1
  const start = await openRegistered(api, startId)
  const done = await walk(api, start.position, actions, label)
  return done.position
}
const has = (p, id) => p.menu.choices.some(row => row.id === id)
const changes = p => (p.record?.changes ?? []).join(' | ')
const text = p => p.record?.text ?? ''
// 读正文时先验真（a1 第②条）：兜底之后必须确认读到东西，否则「读错地方」会静默变成「内容不对」
const textSure = (p, label) => {
  const body = p.record?.text
  ok(typeof body === 'string' && body.trim().length > 0, label + '：这一屏根本没读到正文（多半是走法不对，不是内容不对）')
  return typeof body === 'string' ? body : ''
}

// 1. 入口：从西门一条 1 拍的路进店，店堂一眼交代桌子与伙计
const fromGate = [{ choice: 'go:loc:silver_gate' }, { choice: 'golden_deer_in_early' }]
const arrival = await run('castle', fromGate, '金鹿到场')
ok(/鹿角|招牌/.test(textSure(arrival, '到场')), '到场正文没有交代门口那块招牌')
ok(has(arrival, 'open:char:chip'), '店里没有伙计奇普')
ok(has(arrival, 'open:char:corner_table'), '最里面那张桌子挂不上人')
ok(has(arrival, 'open:char:golden_deer_keeper'), '柜台后面没有掌柜的')
ok(has(arrival, 'go:loc:silver_gate'), '出不了店门')
ok(has(arrival, 'go:loc:golden_deer_landing'), '上楼的路不见了')

// 2. 早段两条收场互斥，各自写自己的事实
const kept = await run('golden-deer', [{ choice: 'ask_table_who' }, { choice: 'promise_quiet' }], '答应奇普')
ok(changes(kept).includes('chip_told_and_kept'), 'promise_quiet 没有写 chip_told_and_kept')
const named = await run('golden-deer', [{ choice: 'ask_table_who' }, { choice: 'tell_loud' }], '当场抬出来')
ok(changes(named).includes('chip_told_and_named'), 'tell_loud 没有写 chip_told_and_named')
ok(changes(named).includes('chip_afraid_of_you'), 'tell_loud 没有写 chip_afraid_of_you')
ok(new Set([changes(kept), changes(named)]).size === 2, '答应和抬出来写下的东西一样')

// 3. 答应之后店堂多一屏热的；抬出来之后那一项不再出现
const bowl = await run('golden-deer-proof', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }], '答应的后一屏')
ok(has(bowl, 'bowl_of_water'), '答应以后店堂里没有那碗热的')
ok(!has(bowl, 'look_chip_after'), '答应以后不该换成「只看门口」那一版')
const afraid = await run('golden-deer-named', [{ choice: 'back' }, { choice: 'open:char:chip' }], '抬出来之后')
ok(has(afraid, 'look_chip_after'), '抬出来以后没有「看他现在怎么站着」那一版')
ok(!has(afraid, 'ask_table_who'), '抬出来以后那句「谁坐那儿」还能再问')

// 4. 端水：桌子那边的人认住你，楼上那间房的碗被挪过
const noRoom = await run('golden-deer', [{ choice: 'back' }], '没住店时的店堂')
ok(!has(noRoom, 'go:loc:golden_deer_room'), '一天都没住下，店堂里就有「回自己那间房」')
ok(has(noRoom, 'go:loc:golden_deer_landing'), '没住下就上不了二楼走廊（上楼这件事凭空消失）')
const afterWater = await run('golden-deer-water', [{ choice: 'back' }, { choice: 'open:char:chip' }], '端水以后回来问奇普')
ok(has(afterWater, 'ask_about_room'), '端水以后奇普没有「他是不是问过我住哪间」这一项')
const water = await run('golden-deer-lodged', [], '端水又住下以后上楼')
ok(has(water, 'ask_room_notice'), '住下以后那间房里没有「碗被挪过」')
ok(has(water, 'ask_room_notice'), 'table_asked_room 之后楼上那间房没有多出「那只碗被挪过」')
const notNoticed = await run('golden-deer', [{ choice: 'back' }, { choice: 'go:loc:golden_deer_landing' }], '没住下也上二楼')
ok(!has(notNoticed, 'open:loc:golden_deer_room'), '没住下，走廊上就能进客房')
ok(has(notNoticed, 'open:loc:golden_deer_landing'), '没住下，走廊自己的看项也没有')

// 5. 晚段（换主之后）：先问出他为什么走，再两条去向
const lateEntry = await run('regent-after', [{ choice: 'back' }, { choice: 'go:loc:silver_gate' }, { choice: 'golden_deer_in_late' }], '晚段到场')
ok(/空着/.test(textSure(lateEntry, '换主以后到场')), '换主以后到场正文没说那张桌子空了')
ok(!has(lateEntry, 'open:char:corner_table'), '换主以后那张桌子还坐着人')
ok(has(lateEntry, 'open:char:chip'), '换主以后伙计不见了')
const whySealed = await run('golden-deer-late', [{ choice: 'ask_what_now_sealed' }], '换主后问桌子')
ok(changes(whySealed).includes('chip_why_sealed'), '晚段没有写「他为什么走了」')
const leftPaid = await run('golden-deer-late-left', [], '给钱那一拍')
ok(changes(leftPaid).includes('chip_left_town'), '给钱以后没写下 chip_left_town')
const left = await run('golden-deer-late-left', [{ choice: 'go:loc:silver_gate' }, { choice: 'golden_deer_in_empty' }], '他走了以后回店')
ok(text(left).includes('柜台后头没有人'), '奇普走了，再进店却没换成「柜台后头没有人」那一版正文')
ok(!has(left, 'open:char:chip'), '给钱以后奇普还能搭话')
ok(has(left, 'open:char:golden_deer_keeper'), '奇普走了以后掌柜的也走了')
const warns = await run('golden-deer-late-warns', [{ choice: 'open:loc:golden_deer' }], '让他留下')
ok(has(warns, 'hear_warning'), '让他留下以后店堂里没有「听他怎么跟下一个人说」')

// 6. 晚段（揭发仓空之后）：另一句解释，读的是同一个菜单
const whyExposed = await run('golden-deer-exposed', [{ choice: 'ask_what_now_exposed' }], '揭发后问桌子')
ok(changes(whyExposed).includes('chip_why_exposed'), '揭发那一版没有写出他为什么走')
ok(!changes(whyExposed).includes('chip_why_sealed'), '揭发那一版和换主那一版写成了同一句')

// 7. 掌柜的有自己的道理；桌子那边的人不说心事
const keeperWhy = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:char:golden_deer_keeper' }, { choice: 'ask_why_kept' }], '掌柜的讲那张桌子')
ok(/月钱|桌子就是他的/.test(textSure(keeperWhy, '掌柜的那一屏')), '掌柜的没有讲他为什么让那张桌子白坐')
const silent = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:char:corner_table' }, { choice: 'ask_king' }], '问桌子那边的人国王的事')
ok(!/「/.test(text(silent).split('你等不到话')[0].replace(/「./g, '')), '桌子那边的人替玩家把心事说出来了')

// 8. 留白守卫：这一带的留白答案不许出现在金鹿任何一屏（正文、台词、菜单标签）
const screens = [arrival, kept, named, bowl, afraid, noRoom, water, notNoticed, lateEntry, whySealed, left, warns, whyExposed, keeperWhy]
const blankAnswers = ['巴托', '玛尔塔', '沉船', '骨哨', '笼子', '上游', '埃德', '戒指', '马厩', '那匹马', '南边']
const saidByHim = (position) => {
  const words = text(position)
  const said = words.match(/「[^」]*」/g) ?? []
  return said.length
}
for (const [index, position] of screens.entries()) {
  const surface = [text(position), ...position.menu.choices.map(row => row.label ?? '')].join(' ')
  for (const word of blankAnswers) ok(!surface.includes(word), '第' + (index + 1) + ' 屏出现了留白答案：' + word)
}

// 9. 买一壶酒：先教名字再给东西，铜板少一枚，之后柜台边多一句
const wine = await run('golden-deer-wine', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }], '买酒之后')
ok(has(wine, 'wine_in_hand'), '买了酒以后柜台边没有「把酒壶搁在柜台上」那一句')
const wineBought = await run('golden-deer-wine', [], '买酒那一拍')
ok(changes(wineBought).includes('name:item:wine_flask'), '买酒没有先教名字（标签里的「酒」会永远不显示）')
ok(changes(wineBought).includes('holder:item:wine_flask = "player"'), '买酒没有把壶交到玩家手上')
const again = await run('golden-deer-wine', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }], '买过以后再回店堂')
ok(!has(again, 'buy_wine'), '手上已经有酒，买酒那一项还在（能买第二壶）')

// 10. 空门守卫（a9-19 / a9-20）：每个入口各开一局、只点那一下，点进去不能只剩「取消」
// 分母要打出来（a3/a18：被统计的集合空了，输出也是一句漂亮的绿）
let doorEntries = 0
for (const id of ['golden-deer', 'golden-deer-late', 'golden-deer-exposed', 'golden-deer-wine']) {
  let base
  // 分支类别：第①类（今天还在发生——a26 的 then 坏 / a30 的裸换行都让起点打不开过）
try { base = await openRegistered(api, id) } catch (error) { ok(false, '空门守卫的起点 ' + id + ' 打不开：' + String(error.message).split('。')[0] + '（多半是载入坏了，不是内容坏了）'); continue }
  // 我这四条起点都停在某个菜单里（首屏没有 open: 项），所以先退到走动屏再取入口——
  // 原来直接读首屏，entries 永远是空的，内层循环一次都没执行过
  const walkScreen = base.position.menu.choices.some(c => c.id === 'back')
    ? await choose(api, base.position, base.position.menu.choices.find(c => c.id === 'back'))
    : base.position
  const entries = (walkScreen.menu.choices ?? [])
    .filter(c => c.id.startsWith('open:char:') || c.id.startsWith('open:loc:'))
    .map(c => c.id)
  // 非空闸必须在循环外面：entries 空时下面的 for 一次都不执行，写在里面等于没写（a22）
  ok(entries.length > 0, '空门守卫：起点 ' + id + ' 那一屏一个入口都没有——内层循环一次都不会执行')
  doorEntries += entries.length
  for (const entry of entries) {
    const reopened = await openRegistered(api, id)
    const freshPosition = reopened.position.menu.choices.some(c => c.id === 'back')
      ? await choose(api, reopened.position, reopened.position.menu.choices.find(c => c.id === 'back'))
      : reopened.position
    const row = freshPosition.menu.choices.find(c => c.id === entry)
    if (!row) { skipped.push(id + '/' + entry + '（走动屏上没有这个入口，跳过）'); continue }
    const opened = await choose(api, freshPosition, row)
    const usable = opened.menu.choices.filter(c => c.id !== 'back' && !c.disabled)
    ok(usable.length > 0, id + ' 里 ' + entry + ' 点进去只剩取消（空门）')
  }
}
// 11. 桌子那边的人不说话：他一句台词都没有，只有挪杯子这一类动作
const quietTexts = [
  (await run('golden-deer-water', [], '端水那一拍')).record,
  (await run('golden-deer', [{ choice: 'back' }, { choice: 'open:char:corner_table' }, { choice: 'ask_king' }], '问他国王的事')).record,
  (await run('golden-deer', [{ choice: 'back' }, { choice: 'open:char:corner_table' }, { choice: 'offer_water' }], '替他添水')).record
]
for (const [i, row] of quietTexts.entries()) {
  const said = ((row?.text ?? '').match(/「[^」]*」/g) ?? []).join('')
  ok(!/你住哪间|知道了/.test(said), '第' + (i + 1) + ' 屏里桌子那边的人开口了：' + said)
}

// 12. 「他没说过一句话」：把 content 里那棵菜单树的每一句正文抽出来，凡带引号就红
const part = JSON.parse(await readFile('content/parts/a11-goldendeer.json', 'utf8'))
const cornerMenu = part.menus.find(m => m.id === 'menu:corner_table')
const quoted = []
const collect = (opts) => {
  for (const o of opts ?? []) {
    const words = [o.text, o.saidText].filter(v => typeof v === 'string').join(' ')
    const lines = words.match(/「[^」]*」/g) ?? []
    if (lines.length) quoted.push(o.id + '：' + lines.join(''))
    if (o.options) collect(o.options)
  }
}
collect(cornerMenu.options)
ok(cornerMenu.options.length > 0, '桌边那张菜单一项都没有——下面「有没有台词」判的是零个对象（可判对象 0）')
ok(quoted.length === 0, '桌子那边那个人的菜单里有台词（判了 ' + cornerMenu.options.length + ' 项）：' + quoted.join(' / '))
const hisWays = part.ways.filter(w => /他没抬头|他没有抬头/.test(w.text ?? ''))
ok((part.ways ?? []).length > 0, 'part.ways 是空的——下面「到场文字里有没有写他在看人」判的是零条路（可判对象 0）')
ok(hisWays.length === 0, '他的到场文字里写了他在看人（判了 ' + (part.ways ?? []).length + ' 条路）')

// 13. 按状态少一格：晚段两个局面下，店堂里能打开的人只剩两个（桌子那边的人必须不在）
for (const [id, actions, label] of [
  ['regent-after', [{ choice: 'back' }, { choice: 'go:loc:silver_gate' }, { choice: 'golden_deer_in_late' }], '换主以后'],
  ['golden-deer-exposed', [{ choice: 'back' }], '揭发以后']
]) {
  const here = await run(id, actions, label)
  const people = here.menu.choices.filter(c => c.id.startsWith('open:char:')).map(c => c.id)
  // 下面三条在 people 为空时都恒真/恒假，先报「这一屏到底有几个人」
  ok(people.length > 0, label + ' 店堂里一个可打开的人都没有——下面三条判断无从判起')
  ok(!people.includes('open:char:corner_table'), label + ' 那张桌子还坐得下去（他该消失了）')
  ok(people.includes('open:char:golden_deer_keeper'), label + ' 掌柜的不在店里')
  ok(people.includes('open:char:chip'), label + ' 奇普不在店里（他还没走，要等玩家给钱或留人）')
  ok(people.length === 2, label + ' 店堂可打开的人数不是两个：' + people.join(','))
}
const earlyHere = await run('golden-deer', [{ choice: 'back' }], '早段店堂')
ok(earlyHere.menu.choices.filter(c => c.id.startsWith('open:char:')).length === 3, '早段店堂可打开的人数不是三个')

// 14. 载入期就崩的那类：我这片若有 say/said 结构化句子，必须能被解析器读通（JSON.parse 通过 ≠ 能载入）
const grammar = JSON.parse(await readFile('grammar/base.json', 'utf8'))
const { parse } = await import('../grammar/parse.mjs')
const spoken = []
const collectSpoken = (rows) => {
  for (const row of rows ?? []) {
    for (const key of ['said', 'say']) {
      const value = row?.[key]
      if (typeof value === 'string' && value.trim().startsWith('{')) spoken.push([row.id ?? '?', key, value])
    }
    if (row?.options) collectSpoken(row.options)
  }
}
for (const menu of part.menus) collectSpoken(menu.options)
collectSpoken(part.events)
for (const [id, key, value] of spoken) {
  // 分支类别：第②类（前摄）——我这片现在没有 say/said 句子，所以它现在不响；有人加一句就会响
try { parse(value, grammar) } catch (error) { ok(false, id + ' 的 ' + key + ' 解析不了：' + error.message) }
}

// 15. 重放自己名下的登记起点（a9：按 author 过滤、不读 expect、分母要打出来、N=0 报未跑）
const startFiles = (await readdir('records/starts')).filter(f => f.endsWith('.json'))
// 16. 第 1 次试玩的两条意见钉死（r1-a1 / r1-a2）
const bowlAfterLeft = await run('golden-deer-late-left', [{ choice: 'open:loc:golden_deer' }], '他走了以后再看店堂')
ok(!has(bowlAfterLeft, 'bowl_of_water'), 'r1-a1 复发：奇普已经走了，店堂还端得出他倒的那碗热的')
const midWalk = [{ choice: 'back' }, { choice: 'go:loc:castle_gate' }, { choice: 'go:loc:silver_gate' }, { choice: 'golden_deer_in_early' }, { choice: 'open:loc:golden_deer' }, { choice: 'sit_across' }, { choice: 'back' }, { choice: 'open:char:corner_table' }]
const midTable = await run('queen-word', midWalk, '他还在时看桌边')
ok(!has(midTable, 'look_cup_after'), 'r1-a2 复发：人还坐着，就出现「看他走了以后那只杯子」')

// 17. 有效 block 断言（a8 第 42 条）：写 closures 事实的选项，按继承链算出的有效 block 必须就是那个支线块
const closures = part.blocks.find(b => b.id === 'branch:golden_deer').closures.map(row => row.fact)
const menuBlock = new Map(part.menus.map(m => [m.id, m.block]))
const leaves = []
for (const menu of part.menus) (function walk(rows) {
  for (const o of rows ?? []) {
    leaves.push({ menu: menu.id, option: o })
    if (o.options) walk(o.options)
  }
})(menu.options)
let closureWriters = 0
for (const { menu, option } of leaves) {
  const writes = (option.changes ?? []).map(c => c.now).filter(v => typeof v === 'string')
  const hits = writes.filter(v => closures.includes(v.replace(/^not\s+/, '')))
  if (!hits.length) continue
  closureWriters += 1
  const effective = option.block ?? menuBlock.get(menu) ?? 'branch:golden_deer'
  ok(effective === 'branch:golden_deer', option.id + ' 写收场事实 ' + hits.join('/') + ' 但有效 block 是 ' + effective)
}
// a18 那条：不只要下限，还要「每条收场各自有没有写入者」——分母要能被人复核
const writtenClosures = new Set()
for (const { option } of leaves) {
  for (const c of option.changes ?? []) {
    if (typeof c.now === 'string') {
      const fact = c.now.replace(/^not\s+/, '')
      if (closures.includes(fact)) writtenClosures.add(fact)
    }
  }
}
ok(writtenClosures.size === closures.length, '写收场事实的选项只覆盖 ' + writtenClosures.size + '/' + closures.length + ' 条收场（缺：' + closures.filter(c => !writtenClosures.has(c)).join(',') + '）')

// 21. 静态形状断言（a23）：读 `{fact:X}` 的，X 必须真的有人用 `now` 写；读 `{knows:X,kind}` 的，X 必须真的有人用 `learn` 写
//     不 grep 词，逐字段比形状——这正是「写 learn 读 fact」那一类错唯一能被机器抓住的地方
const writtenFacts = new Set(), learnedThings = new Set(), learnedNames = new Set()
const collectEffects = (node) => {
  if (Array.isArray(node)) return node.forEach(collectEffects)
  if (!node || typeof node !== 'object') return
  for (const [key, value] of Object.entries(node)) {
    if (key === 'now' && typeof value === 'string') writtenFacts.add(value.replace(/^not\s+/, '').trim())
    if (key === 'learn' && typeof value === 'string') {
      const kind = node.kind
      if (kind === 'name') learnedNames.add(value.trim())
      else learnedThings.add(value.trim())
    }
    collectEffects(value)
  }
}
// 写入方要扫全库：我读的六个键（regent_sealed / granary_exposed / kings_sleep / kings_sleep_suspected / lake_dark / flat_marks）
// 是 a1 与 a3 写的，只扫我自己的文件会全部误报
for (const file of await readdir('content/parts')) {
  if (!file.endsWith('.json')) continue
  try { collectEffects(JSON.parse(await readFile('content/parts/' + file, 'utf8'))) } catch { /* 别人正在写的中间态跳过 */ }
}
try { collectEffects(JSON.parse(await readFile('content/world.json', 'utf8'))) } catch { /* 同上 */ }
const readFacts = new Set(), readKnows = new Set()
const collectReads = (node) => {
  if (Array.isArray(node)) return node.forEach(collectReads)
  if (!node || typeof node !== 'object') return
  if (typeof node.fact === 'string') readFacts.add(node.fact.replace(/^not\s+/, '').trim())
  if (typeof node.knows === 'string') readKnows.add(node.knows.trim())
  for (const value of Object.values(node)) collectReads(value)
}
collectReads(part)
for (const key of readFacts) ok(writtenFacts.has(key), '读了事实 ' + key + '，但没有任何选项用 now 写它')
// 这里保留「或」，是 a9 判据允许的那一种：两个来源属于**同一次判定**（一个键要么是 learn kind:"thing"、
// 要么是 learn kind:"name"，二者互斥且都合法）。拆成两条会让每一条都必然红——那是假拆，不是真拆。
for (const key of readKnows) ok(learnedThings.has(key) || learnedNames.has(key),
  '读了知识 ' + key + '，但既没有 learn kind:"thing" 也没有 learn kind:"name" 写过它')

// 22. 「先验非空，再验内容」（a19 的三层假绿）：读正文的断言，不能只在「读到东西」时才判
//     `(x || '').includes(...)` 这种写法会把「没读到」静默变成「读到了、但不是我要的」
const readText = async (startId, actions, label) => {
  const position = await run(startId, actions, label)
  const body = position.record?.text
  ok(typeof body === 'string' && body.trim().length > 0, label + '：这一屏根本没读到正文（不是内容错，是读法错）')
  return typeof body === 'string' ? body : ''
}
const sayNeverDrinks = await readText('golden-deer-proof', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }, { choice: 'bowl_of_water' }], '端起那碗热的')
ok(sayNeverDrinks.includes('那人从不喝'), '那碗热的端上来以后，正文里没有「那人从不喝」')
const hereWords = await readText('golden-deer', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }, { choice: 'look_room' }], '看这间店堂')
ok(hereWords.includes('铜壶'), '店堂正文里没有「铜壶」——这间店的门口第一眼没立住')

// 23. 第三层（a8）：玩家不在场时发生的事，回来要有一处痕迹能说出它
//     这里用「夜晚回声」那条链条验：他没问过那张桌子 → 夜里他还坐着 → 第二天桌面上有一圈浅印
const idleNight = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }], '夜里之前')
ok(!has(idleNight, 'look_table_next_day'), '玩家还没等到那一夜，「第二天再看一眼」已经出现了')
const bowlTrace = await run('golden-deer-lodged', [], '住下那一屏（碗已经端回去过）')

// 24. 换主扫描（a9）：最早的钩子换主以后必须有新版
const earlySeen = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }, { choice: 'look_room' }], '早段看店堂')
ok(/三张空着/.test(earlySeen.record?.text ?? ''), '早段店堂正文没有「三张空着」')
const lateSeen = await run('regent-after', [{ choice: 'back' }, { choice: 'go:loc:silver_gate' }, { choice: 'golden_deer_in_late' }, { choice: 'open:loc:golden_deer' }, { choice: 'look_room_after' }], '换主以后看店堂')
ok(/四张都空着/.test(lateSeen.record?.text ?? ''), '换主以后店堂没有换成「四张都空着」那一版（最早的钩子没跟着变）')
ok(!/三张空着/.test(lateSeen.record?.text ?? ''), '换主以后还在说「三张空着」——那是开头那一版')

// 25. 地窖那个人（独立分件 a11-cellar.json）：三向断言 + 自锁守卫 + 块归属
//     这一节是补的：内容落了半天，检查里一条断言都没有——那等于没验
const cellar = async (actions, label) => run('golden-deer', [
  { choice: 'back' }, { choice: 'go:loc:silver_gate' }, { choice: 'go:loc:big_chapel' },
  { choice: 'go:loc:chapel_cellar' }, ...actions
], label)

// 还不该在：没进地窖、没见过他，他的菜单项一项都不该出现
const beforeCellar = await run('golden-deer', [{ choice: 'back' }], '还没去地窖')
ok(!has(beforeCellar, 'open:char:a11_cellar_clerk'), '还没走到地窖，那个老杂役就在屏幕上')

// 该在：走到地窖，能和他搭话
const atCellar = await cellar([], '走到地窖')
ok(has(atCellar, 'open:char:a11_cellar_clerk'), '走到大教堂地窖，那一屏没有「和看库的老杂役打交道」')

// 该在：开屏至少两项（打量他 + 别的），不是只剩取消
const clerkFirst = await cellar([{ choice: 'open:char:a11_cellar_clerk' }], '打开他的菜单')
ok(clerkFirst.menu.choices.filter(c => c.id !== 'back').length >= 1, '老杂役的菜单开屏就只剩取消（空门）')

// 该在：问过空架以后问得出「最底下那层」——这是他那半句被动句的唯一出口
const clerkAsked = await cellar([{ choice: 'open:char:a11_cellar_clerk' }, { choice: 'look_clerk' }, { choice: 'ask_empty_shelf' }], '问过那格空架')
ok(has(clerkAsked, 'ask_low_shelf'), '问过空架以后，「最底下那层为什么不能动」没出现')

// 不该在：自锁必须真的锁住（问过一次就该消失——a16 抓到的那处 fact/knows 混用就是这个）
const clerkAgain = await cellar([{ choice: 'open:char:a11_cellar_clerk' }, { choice: 'look_clerk' }, { choice: 'ask_empty_shelf' }], '再进他的菜单一次')
ok(!has(clerkAgain, 'ask_empty_shelf'), 'ask_empty_shelf 问完还在（自锁失效：not 里用了 fact，而那个键是 learn 写的）')

// 该在：纸那一条要先看过 a7 的钉子才问得出（跨作者的「先看过再问」）
const clerkPaper = await cellar([{ choice: 'open:loc:chapel_cellar' }, { choice: 'look_nail' }, { choice: 'back' }, { choice: 'open:char:a11_cellar_clerk' }, { choice: 'look_clerk' }, { choice: 'ask_empty_shelf' }], '看过钉子再问他纸')
ok(has(clerkPaper, 'ask_paper'), '看过墙上的钉子以后，「那种纸城里买得到吗」没出现')

// 静默守卫：他不许替玩家或替别人说心事（他的菜单树里只该有他自己的行当话）
const clerkSilent = await cellar([{ choice: 'open:char:a11_cellar_clerk' }], '他的菜单树')
// 注意：运行时 menu.choices 里只有 id/label，没有 text——从内容清单里取他菜单树的所有正文
const cellarPart = JSON.parse(await readFile('content/parts/a11-cellar.json', 'utf8'))
const clerkSaid = []
;(function walk(rows) {
  for (const row of rows ?? []) {
    clerkSaid.push(...((row.text ?? '').match(/「[^」]*」/g) ?? []))
    if (row.options) walk(row.options)
  }
})((function () {
  // a3 的「兜空的 ??」：find 失败时 ?.options ?? [] 会静默变成空集合，
  // 而那条「他不许说够不到的东西」的断言就永远在判零项——所以先 assert 这一层存在
  const menu = (cellarPart.menus ?? []).find(m => m.id === 'menu:a11_cellar_clerk')
  ok(!!menu, '找不到 menu:a11_cellar_clerk（改名了？）——下面的静默断言会判零项')
  ok(Array.isArray(menu?.options) && menu.options.length > 0, 'menu:a11_cellar_clerk 的 options 是空的或不是数组')
  return menu?.options ?? []
})())
ok(clerkSilent.menu.choices.some(c => c.id.startsWith('look_clerk') || c.id.startsWith('ask_')), '地窖老杂役那一屏里一项他自己的话都没有（菜单是空的）')
// 空集合恒真（a20）：他没开口过时，下面那条会假装验过——先报出他到底说了几句
ok(clerkSaid.length > 0, '老杂役在一局里一句话都没说过——下面那条静默断言无从判起（空集合恒真）')
ok(clerkSaid.every(s => !/上面|王城|总管|戒指|巴托/.test(s)), '老杂役的台词里出现了他够不到的东西：' + clerkSaid.filter(s => /上面|王城|总管|戒指|巴托/.test(s)).join(' / '))

// 26. 奇普会自己动（a9/maintainer：character 必须是真正行动的那个人，不是为了变绿）
//     三向：还没到那一拍时那一项不该在 / 到了该在 / 看过以后痕迹在
const chipEarly = await run('golden-deer', [], '刚进店，奇普还没擦到那个点')
ok(!has(chipEarly, 'look_his_hands'), '刚进店就能看见「看他的手」（那一拍还没发生）')
// 在店里坐着把拍数推到 34 以后（@34/16 才第一次擦），再看他的手
// a18 那条⑤：走一段再看现象的断言，必须先断言「走了多少拍」——0 拍会让后面所有断言失去意义
// 打烊（man_stayed_late）以后菜单里换成 wait_counter_late——所以 34 拍里后段要点另一个 id
// 路线前面有 back + open:loc 两步，所以第 19 步 = 第 17 个等待选择
const chipWaits = Array.from({ length: 34 }, (_, i) => ({ choice: i < 16 ? 'wait_counter' : 'wait_counter_late' }))
ok(chipWaits.length === 34, '这一段的走法只有 ' + chipWaits.length + ' 拍（应为 34），后面所有断言都无从谈起')
const chipWaiting = await run('golden-deer', [
  { choice: 'back' }, { choice: 'open:loc:golden_deer' },
  ...chipWaits,
  { choice: 'back' }, { choice: 'open:char:chip' }
], '店里等到 34 拍以后再看奇普')
ok(has(chipWaiting, 'look_his_hands'), '拍数过了 34（他擦过柜台角），奇普菜单里没有「看他的手」')

// 27. `knows[].from` 的三层结构断言（a9 定的：①②纯结构，③退到关键词近似）
//     为什么值得加：knows 从字符串数组变成对象数组后，基础检查的格式校验仍然接受——
//     也就是说这种格式现在没有任何校验，而没有校验的东西会慢慢变形
const story = JSON.parse(await readFile('records/story.json', 'utf8'))
const myStory = (story.characters ?? []).filter(c => c.owner === 'a11')
const optionTexts = new Map()
;(function collect(part) {
  for (const menu of part.menus ?? []) (function walk(rows) {
    for (const row of rows ?? []) {
      if (row.id) optionTexts.set(row.id, (row.text ?? '') + ' ' + (row.label ?? ''))
      if (row.options) walk(row.options)
    }
  })(menu.options)
})(part)
;(function collect(part) {
  for (const menu of part.menus ?? []) (function walk(rows) {
    for (const row of rows ?? []) {
      if (row.id) optionTexts.set(row.id, (row.text ?? '') + ' ' + (row.label ?? ''))
      if (row.options) walk(row.options)
    }
  })(menu.options)
})(JSON.parse(await readFile('content/parts/a11-cellar.json', 'utf8')))

ok(myStory.length === 4, 'story.json 里我的人物不是四条：' + myStory.length)
// 恒真闸（a3/a8）：下面第③层的断言在「knows 为空」时是 0 === 0 = 真。
// char:corner_table 的 knows 本来就是空的（他一个字都不说）——所以这条闸判的是
// 「这层断言有没有在工作」，不是「内容对不对」。
ok(myStory.some(person => person.knows.length > 0), '我名下所有人物 knows 都为空——③层断言无从判起（等于没写）')
for (const person of myStory) {
  // 基础检查要求 knows 每一项是字符串——所以 from 存在平行数组 knowsFrom 里，不塞进 knows
  ok(Array.isArray(person.knows) && person.knows.every(k => typeof k === 'string'), person.id + ' 的 knows 有不字符串项（会破坏基础检查）')
  const froms = person.knowsFrom ?? []
  // ① 每一个人物的 knows 与 knowsFrom 必须等长
  ok(froms.length === person.knows.length, person.id + ' 的 knows 与 knowsFrom 不等长：' + person.knows.length + ' vs ' + froms.length)
  for (let i = 0; i < person.knows.length; i++) {
    const from = froms[i]
    // ② from 指向的选项必须真实存在
    ok(typeof from === 'string' && optionTexts.has(from), person.id + ' 第 ' + (i + 1) + ' 条 knows 的 from 指向不存在的选项：' + from)
    if (typeof from !== 'string' || !optionTexts.has(from)) continue
    // ③ 那一项正文里必须真的出现这条 knows 的内容（取前四个字，关键词近似）
    const key = String(person.knows[i]).slice(0, 4)
    ok(optionTexts.get(from).includes(key), person.id + ' 的 knows「' + key + '…」在 ' + from + ' 的正文里找不到')
  }
}

// 28. 引用别人的键要有断言看着（a12 的补法）：我读 a7 的 nail_seen——
//     他哪天改名，这条会红，而且文案自己会指出「写入者在哪份文件里」
const foreignWriters = new Map()
for (const file of await readdir('content/parts')) {
  if (!file.endsWith('.json')) continue
  let j
  try { j = JSON.parse(await readFile('content/parts/' + file, 'utf8')) } catch { continue }
  const walkLearns = (node) => {
    if (Array.isArray(node)) return node.forEach(walkLearns)
    if (!node || typeof node !== 'object') return
    // now（事实）与 learn（知识）两种写入都记，并记下是哪一种——同名键在不同写法下是不同的东西
    for (const [field, tag] of [['now', '(now)'], ['learn', '(learn)']]) {
      if (typeof node[field] !== 'string') continue
      const key = node[field].replace(/^not\s+/, '').trim()
      if (!foreignWriters.has(key)) foreignWriters.set(key, new Set())
      foreignWriters.get(key).add(file + tag)
    }
    for (const v of Object.values(node)) walkLearns(v)
  }
  walkLearns(j)
}
for (const key of ['nail_seen', 'shelf_seen', 'cellar_seen']) {
  const writers = foreignWriters.get(key)
  ok(!!writers, '引用了 a7 的键 ' + key + '，但全库找不到任何 learn 写入者（他改名了，或者我读错了键名）')
  if (writers) ok([...writers].some(f => f.startsWith('a7-')), '引用 a7 的键 ' + key + '，但写入者不在 a7 的分件里（实际在：' + [...writers].join(',') + '）')
  // 这几条读的都是 knows（知识），所以必须由 learn 写；若只剩 (now) 写法，说明它被改成事实了
  if (writers) ok([...writers].some(f => f.endsWith('(learn)')), '引用 a7 的键 ' + key + ' 是当知识读的，但全库只有 now（事实）写法：' + [...writers].join(','))
}

// 29. proofId 钉成常量（a14 的反事实：让「从内容算类别」有静默降级通道）
//     b29 提交时登记的 proofId 是 golden-deer-proof——它不是作者自填的开关，
//     是提交记录里写死、maintainer 能独立核对的那个值。
// 两个来源对账（a25 的写法）：检查里钉死的常量 + records/branch-proofs.json 里的正式记录。
// 两者不一致就红——「过期会红」不再靠我记不记得我交的是哪条。
const PROOF_ID = 'golden-deer-proof'
const PROOF_CLOSURE = 'chip_told_and_kept'
const proofIndex = JSON.parse(await readFile('records/branch-proofs.json', 'utf8'))
const b29 = proofIndex['b29'] ?? proofIndex.b29
ok(!!b29, 'records/branch-proofs.json 里没有 b29（我的金鹿支线）——索引过期了，跑 node checks/kit/export-branch-proofs.mjs')
if (b29) {
  ok(b29.proofId === PROOF_ID, '索引里的 proofId（' + b29.proofId + '）与检查里钉死的常量（' + PROOF_ID + '）不一致')
  ok(b29.blockId === 'branch:golden_deer', '索引里的 blockId 不是 branch:golden_deer：' + b29.blockId)
  // 索引里冻结的末步证据，必须与「内容侧那个块的 closures[].id」对得上（maintainer 新加的字段）
  ok(Array.isArray(b29.closures) && b29.closures.length > 0, '索引没给 b29 冻结末步证据（closures 缺失或为空）——导出时会是 null，说明通过记录里没冻上')
  // 索引的 closures 不是「这个块的全部收场」，是「正式通过时冻结的末步证据」（A 类证明只写一个）。
  // 所以正确的关系是两半：① 索引冻结的必须包含钉住那条证明写的收场；② 每一个都必须是这个块声明过的（子集）。
  const blockClosureRows = (part.blocks ?? []).find(b => b.id === 'branch:golden_deer')?.closures ?? []
  const blockIds = blockClosureRows.map(c => c.id)
  const frozenIds = b29.closures ?? []
  ok(frozenIds.includes(PROOF_CLOSURE), '索引冻结的收场里没有 ' + PROOF_CLOSURE + '（钉住那条证明写的正是它）：' + frozenIds.join(','))
  for (const frozen of frozenIds) {
    ok(blockIds.includes(frozen), '索引冻结的收场「' + frozen + '」不是 branch:golden_deer 声明过的（内容改了，索引还记着旧的）')
  }
  // ②索引值是 closures[].id，不是 fact——比对前要先做 id → fact 映射，否则拿 id 去比末步写的 fact 永远不等
  const frozenFacts = frozenIds.map(id => blockClosureRows.find(c => c.id === id)?.fact ?? id)
  ok(frozenFacts.includes(PROOF_CLOSURE), '索引冻结的收场做 id→fact 映射以后对不上末步写的 ' + PROOF_CLOSURE + '：' + frozenFacts.join(','))
}
const proofStart = JSON.parse(await readFile('records/starts/' + PROOF_ID + '.json', 'utf8'))
const proofLast = (proofStart.actions ?? []).at(-1)?.choice
const proofWrites = (() => {
  for (const menu of part.menus ?? []) {
    const find = (rows) => {
      for (const row of rows ?? []) {
        if (row.id === proofLast) return (row.changes ?? []).filter(c => typeof c.now === 'string').map(c => c.now.replace(/^not\s+/, ''))
        if (row.options) { const hit = find(row.options); if (hit) return hit }
      }
      return null
    }
    const hit = find(menu.options)
    if (hit) return hit
  }
  return null
})()
ok(proofLast !== undefined, 'proofId 那条起点一步都没有')
ok(proofWrites !== null, 'proofId 的末步 "' + proofLast + '" 在内容里找不到（改名了？）')
ok(Array.isArray(proofWrites) && proofWrites.includes(PROOF_CLOSURE), 'proofId 的末步没直接写 ' + PROOF_CLOSURE + '（它写的：' + (proofWrites ?? []).join(',') + '）')
// 末步这一拍确实让那个事实新成立（②③：直接写 + 由不成立变成立）
const proofEnd = await openRegistered(api, PROOF_ID)
const endChanges = proofEnd.position.record?.changes ?? []
ok(endChanges.some(x => x === 'fact:' + PROOF_CLOSURE + ' = true'), 'proofId 末步这一拍没有把 ' + PROOF_CLOSURE + ' 写成 true（末态里有，但末步没写它）')
// 过程型/入口型的其余起点：只报信息，不当豁免
const infoStarts = ['golden-deer', 'golden-deer-exposed', 'golden-deer-late', 'golden-deer-lodged', 'golden-deer-water', 'golden-deer-wine', 'golden-deer-exposed-proof']
for (const id of infoStarts) {
  const s = JSON.parse(await readFile('records/starts/' + id + '.json', 'utf8'))
  const prefix = /不单独证明|入口起点|公共前缀/.test(String(s.why ?? ''))
  ok(prefix, id + ' 既没到收场、why 里也没声明「不单独证明/入口起点/公共前缀」（读的人会以为它是条证明）')
}

// 30. 报错分支自测（a6：从未执行 和 执行了但没错，在输出上完全一样）
//     这三处 catch 在真内容里永远走不到——所以拿人造输入打它们一次，看它们会不会说话
{
  // ① grammar parse 的 catch：塞一句解析不了的话
  let parseThrew = false
  try { parse('{不是一句话}', grammar) } catch { parseThrew = true }
  ok(parseThrew, '自测：grammar parse 对一段垃圾输入没有抛错——那第 232 行的 catch 是个死分支')
  // ② 起点打不开的 catch：拿一个不存在的起点 id
  let openThrew = false
  try { await openRegistered(api, '__a11_self_test_no_such_start__') } catch { openThrew = true }
  ok(openThrew, '自测：openRegistered 对不存在的起点没有抛错——那第 147 行的 catch 是个死分支')
  // ③ 重放失败的 catch：拿一个动作序列走不通的临时起点（不写盘，只测 kit 的行为）
  let walkThrew = false
  try {
    const probe = await openRegistered(api, 'golden-deer')
    await choose(api, probe.position, { id: '__no_such_option__', label: '不存在', kind: 'pick' })
  } catch { walkThrew = true }
  ok(walkThrew, '自测：choose 一个不存在的选项没有抛错——那第 569 行的 catch 是个死分支')
}

// 36.（已删）原本想扫「正文里有没有裸换行」，但那条断言恒真：
//     JSON.parse 成功就已经证明文件里没有未转义的控制字符——入口已经挡住了，它永不可能命中。
//     真正的防线是「不只手拼字符串」（a3 那次的错法：「read 工具读出文本 → 手改 → 整份写回」）。
//     我这边所有读写都走 readFileSync → JSON.parse → 改对象 → stringify → writeFileSync，这条路上不会出现裸换行。

// 40. chip 的第二屏（a9 派的首项）：他手上有个数——账上第二间那行是老板亲手划的
//     三向成对：该在第一屏 / 还不该在（没问过他之前）/ 二屏之后第一屏消失
const chipW = 'golden-deer-water'
const beforeLedger = await run(chipW, [], '还没问过 chip 的奇普菜单')
ok(!has(beforeLedger, 'ask_ledger_room'), '还没问过他，就先能问账（那一项该等他先开口）')
const askedWho = await run(chipW, [{ choice: 'ask_table_who' }], '问过那个『总管那边的』以后')
ok(has(askedWho, 'ask_ledger_room'), '问过他以后，没有「柜台上那本账翻的是哪一页」这一项（第二屏的入口没了）')
const ledger1 = await run(chipW, [{ choice: 'ask_table_who' }, { choice: 'ask_ledger_room' }], '问了账')
ok(has(ledger1, 'ask_ledger_room_more'), '问了账以后没有追问项')
ok(has(ledger1, 'ask_ledger_room_stop'), '问了账以后没有「不问了」这条路（只剩一个方向，等于逼玩家问下去）')
ok(!has(ledger1, 'ask_ledger_room'), '问过账了，第一句还挂在那儿（应换屏）')
const ledger2 = await run(chipW, [{ choice: 'ask_table_who' }, { choice: 'ask_ledger_room' }, { choice: 'ask_ledger_room_more' }], '追问了那个数')
ok(!has(ledger2, 'ask_ledger_room_more'), '追问完了，那一句还挂着（该换屏）')
// 三条分支都要有不同后果（不是三条路走完一样）
const stopped = await run(chipW, [{ choice: 'ask_table_who' }, { choice: 'ask_ledger_room' }, { choice: 'ask_ledger_room_stop' }], '不问了')
ok(!has(stopped, 'ask_ledger_room_more'), '闭口以后追问项还挂着（他没说不问，玩家还能接着问）')

// 读者①：掌柜的那句「这店里不查房」有裂纹
const keeperCrack = await run('golden-deer-proof', [{ choice: 'ask_ledger_room' }, { choice: 'ask_ledger_room_more' }, { choice: 'back' }, { choice: 'open:char:golden_deer_keeper' }, { choice: 'ask_room_price' }], '问过账又问了房价')
ok(has(keeperCrack, 'ask_room_rule_again'), '玩家已经知道那个数了，掌柜的却没有可问的那一句（那件事没有落到别人身上）')
// 反向：没问过账时，掌柜的菜单里不许出现这一项
const keeperClean = await run('golden-deer-proof', [{ choice: 'back' }, { choice: 'open:char:golden_deer_keeper' }, { choice: 'ask_room_price' }], '没问过账的掌柜的')
ok(!has(keeperClean, 'ask_room_rule_again'), '还没人告诉玩家那个数，掌柜的就已经能问账上第二间')

// 41. 客房墙上那一格读 chip_ledger_second_room（a9 选甲）
//     玩家听过「写了三个月，一天一笔，一笔一枚」以后，那半边墨迹才对得上
const WALL_ROUTE = ['back', 'go:loc:golden_deer', 'open:char:chip', 'ask_table_who', 'ask_ledger_room', 'ask_ledger_room_more', 'back', 'go:loc:golden_deer_landing', 'go:loc:golden_deer_room', 'open:loc:golden_deer_room']
const wallHeard = await run('golden-deer-lodged', WALL_ROUTE, '听过那个数以后回客房')
ok(has(wallHeard, 'look_ledger_wall'), '听过「写了三个月」了，墙上没有「看墙上那排钉子的最上一格」')
// 正文要在「点了它之后」的那一屏读（record.text 是选项之前那一屏的）
const wallRead = await run('golden-deer-lodged', [...WALL_ROUTE, { choice: 'look_ledger_wall' }], '看墙上那一格')
ok(/三个月/.test(wallRead.record?.text ?? ''), '墙上那格的正文没有接上他说的「三个月」——那这一格不知道玩家刚听过什么')
// 反向：没听过那个数，这一格不许出现（住过店也一样）
const wallDeaf = await run('golden-deer-lodged', ['back', 'go:loc:golden_deer_landing', 'go:loc:golden_deer_room', 'open:loc:golden_deer_room'], '没听过那个数的客房')
ok(!has(wallDeaf, 'look_ledger_wall'), '还没人告诉玩家那个数，墙上那格就能看（它读的是玩家知道了什么）')

// 45-B. 兜底项的版本必须由【世界状态】分，不是由【我点过几次】分（a3 的定版）
//       a3 的错法二：他补的 sit_beside 带闸 + 自己写 learn → 一次性就没了，等于没补
//       判据：兜底项的 shown_when 只许读「世界状态」，不许读任何由这条链自己写的东西
{
  const kb = (part.menus ?? []).find(m => m.id === 'menu:golden_deer_keeper')
  const ASH_IDS = ['look_keeper_ash', 'look_keeper_ash_paid', 'look_keeper_ash_changed']
  const ashRows = ASH_IDS.map(id => kb?.options?.find(o => o.id === id)).filter(Boolean)
  ok(kb && Array.isArray(kb.options), 'kb（掌柜的菜单）读不到——ashRows 会是空数组，下面的「应有 3 版」会变成 0≠3 而看不出真因')
  ok(ashRows.length === 3, '兜底项应是三版（coins 两档 + 换主/仓空一档），实际 ' + ashRows.length + ' 版')
  const cond = JSON.stringify(ashRows.map(r => r.shown_when ?? {}))
  // 这条链自己写的那几个 fact（keeper_broke_step1/2/3）都不许出现在兜底项的条件里
  const CHAIN_WRITES = ['keeper_broke_step1', 'keeper_broke_step2', 'keeper_broke_step3']
  for (const w of CHAIN_WRITES) {
    ok(!cond.includes(w), '兜底项的条件读了 ' + w + '——那是「我点过几次」，不是「世界变了什么」。点完就没了')
  }
  for (const r of ashRows) ok((r.changes ?? []).length === 0, '兜底项 ' + r.id + ' 自己写了 changes——它会把自己关掉（a3 的错法二）')
  // 正向：它必须读至少一个真·世界状态（不是只读常量）
  ok(/keeper_rule_told|room_price_known|coins|regent_sealed|granary_exposed/.test(cond), '兜底项的条件没读任何世界状态：' + cond)
  const ashTexts = ashRows.map(r => r.text ?? '')
  ok(new Set(ashTexts).size === 3, '三版兜底里有正文重复——那只是把一句话换了个说法')
  ok(cond.includes('regent_sealed') || cond.includes('granary_exposed'), '没有一版兜底项跟着换主/仓空变——那它就不是「回头看那件已经变了的事」')
  // 三版必须互斥：换主那一版出现时，另外两版不许同时出现（否则玩家会看到三个「看那堆灰」）
  // 换主那一版出现时，另两版必须各带一条「没换主」的否定，否则三版会同时出现
  for (const id of ['look_keeper_ash', 'look_keeper_ash_paid']) {
    const row = kb?.options?.find(o => o.id === id)
    const c = JSON.stringify(row?.shown_when ?? {})
    ok(c.includes('"not"') && c.includes('regent_sealed') || c.includes('granary_exposed'), id + ' 没有「没换主/没仓空」的否定条件——它会和换主那一版同时出现')
  }
  // 实际走一遍：换主以后那一屏上，三个「看那堆灰」只该出现一个
  {
    let pos2 = (await openRegistered(api, 'golden-deer-late')).position
    for (const a of ['back', 'open:char:golden_deer_keeper', 'ask_room_price']) {
      const row = pos2.menu.choices.find(c => c.id === a)
      if (!row) break
      pos2 = await choose(api, pos2, row)
    }
    const ashes = pos2.menu.choices.filter(c => c.id.startsWith('look_keeper_ash')).map(c => c.id)
    ok(ashes.length === 1, '换主以后那一屏出现了 ' + ashes.length + ' 个「看那堆灰」：' + ashes.join(' ') + '（三版互斥，只该有一个）')
  }
}

// 45-A. 所有指向都在（a6 的建议）：实体指向的菜单必须存在，否则引擎开局就抛
//       这一条是我原来没有的；反事实时引擎比我先拦住，所以我把它记成「第二道防线」不是唯一防线
{
  for (const [where, j] of [['金鹿', part], ['地窖', cellarPart]]) {
    const menuIds = new Set((j.menus ?? []).map(m => m.id))
    const placeIds = new Set((j.places ?? []).map(p => p.id))
    for (const e of j.entities ?? []) {
      if (e.menu) ok(menuIds.has(e.menu), where + ' ' + e.id + ' 指向不存在的菜单 ' + e.menu)
    }
    for (const pl of j.places ?? []) {
      if (pl.menu) ok(menuIds.has(pl.menu), where + ' ' + pl.id + ' 指向不存在的菜单 ' + pl.menu)
    }
    for (const m of j.menus ?? []) {
      for (const o of m.options ?? []) {
        if (o.menu) ok(menuIds.has(o.menu), where + ' ' + m.id + '/' + o.id + ' 展开的子菜单 ' + o.menu + ' 不存在')
      }
    }
  }
  ok((part.menus ?? []).length === 6, '金鹿的菜单数不是 6：' + (part.menus ?? []).length)
  ok((cellarPart.menus ?? []).length === 1, '地窖的菜单数不是 1：' + (cellarPart.menus ?? []).length)
}

// 45. 兜底项必须「点不死」（a17 的教训：我以为我有兜底，而那是两段一次性内容）
//     判法：把菜单里每件都做完，然后连点剩下的那一项三次——三次之后它必须还在
{
  let pos = (await openRegistered(api, 'golden-deer')).position
  pos = await choose(api, pos, pos.menu.choices.find(c => c.id === 'back'))
  pos = await choose(api, pos, pos.menu.choices.find(c => c.id === 'open:char:golden_deer_keeper'))
  for (const leaf of ['look_keeper', 'ask_why_kept', 'ask_room_price', 'look_keeper_broke', 'look_keeper_board', 'look_keeper_stool']) {
    const row = pos.menu.choices.find(c => c.id === leaf)
    if (row && !row.disabled) pos = await choose(api, pos, row)
  }
  const survivors = pos.menu.choices.filter(c => c.id !== 'back' && !c.disabled).map(c => c.id)
  ok(survivors.length > 0, '掌柜的那屏全做完以后什么都剩不下——空门')
  let clicks = 0
  for (let i = 0; i < 3; i += 1) {
    const id = survivors[0]
    const row = pos.menu.choices.find(c => c.id === id && !c.disabled)
    if (!row) break
    pos = await choose(api, pos, row)
    clicks += 1
  }
  ok(clicks === 3, '兜底项第 ' + (clicks + 1) + ' 次点不动了——那不是兜底项，是一次性内容')
  const stillThere = pos.menu.choices.filter(c => c.id !== 'back' && !c.disabled)
  ok(stillThere.length > 0, '连点三次兜底项以后没内容了——它自己把自己关掉了')
}

// 44. 覆盖：我片里每一个「会出正文」的选项，至少要在一条路线上出现过
//     a17 的缺口：把「没被点过」解释成「路线没覆盖到」还是「条件凑不齐」，两者没有判据
//     这里只判第一半（路线覆盖），第二半（条件能不能凑齐）需要知道全部状态，内容层做不到——如实标明
{
  // 逐屏扫描：每条起点「刚开局那一屏」+ 沿途每一屏都记下来
  // 原来只记起点那一屏，于是 45 项「只在中途出现」的被误报成没覆盖
  const COVER_SAMPLES = [
    ['golden-deer', []],
    ['golden-deer', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }]],
    ['golden-deer', [{ choice: 'back' }, { choice: 'open:char:corner_table' }]],
    ['golden-deer', [{ choice: 'back' }, { choice: 'open:char:golden_deer_keeper' }]],
    ['golden-deer', [{ choice: 'back' }, { choice: 'go:loc:golden_deer_landing' }]],
    ['golden-deer-proof', []],
    ['golden-deer-named', []],
    ['golden-deer-late', []],
    ['golden-deer-late-left', []],
    ['golden-deer-late-warns', []],
    ['golden-deer-exposed', []],
    ['golden-deer-wine', []],
    ['golden-deer-water', []],
    ['golden-deer-water', [{ choice: 'ask_table_who' }]],
    ['golden-deer-water', [{ choice: 'ask_table_who' }, { choice: 'ask_ledger_room' }]],
    ['golden-deer-lodged', []],
    ['golden-deer-lodged', [{ choice: 'back' }, { choice: 'go:loc:golden_deer_landing' }, { choice: 'go:loc:golden_deer_room' }, { choice: 'open:loc:golden_deer_room' }]],
    ['golden-deer-lodged', [{ choice: 'back' }, { choice: 'go:loc:golden_deer' }, { choice: 'open:char:chip' }, { choice: 'ask_table_who' }, { choice: 'ask_ledger_room' }, { choice: 'ask_ledger_room_more' }]],
    // b52 完整链的第二半：听过那个数 → 掌柜的裂纹屏 → 回客房看墙上那格
    ['golden-deer-lodged', [{ choice: 'back' }, { choice: 'go:loc:golden_deer' }, { choice: 'open:char:chip' }, { choice: 'ask_table_who' }, { choice: 'ask_ledger_room' }, { choice: 'ask_ledger_room_more' }, { choice: 'back' }, { choice: 'open:char:golden_deer_keeper' }]],
    ['golden-deer-lodged', [{ choice: 'back' }, { choice: 'go:loc:golden_deer' }, { choice: 'open:char:chip' }, { choice: 'ask_table_who' }, { choice: 'ask_ledger_room' }, { choice: 'ask_ledger_room_more' }, { choice: 'back' }, { choice: 'go:loc:golden_deer_landing' }, { choice: 'go:loc:golden_deer_room' }, { choice: 'open:loc:golden_deer_room' }]]
  ]
  const seen = new Set()
  let screens = 0
  for (const [id, actions] of COVER_SAMPLES) {
    let pos
    try {
      const opened = await openRegistered(api, id)
      pos = opened.position
      for (const a of actions) {
        const row = pos.menu.choices.find(c => c.id === a.choice)
        if (!row) { pos = null; break }
        pos = await choose(api, pos, row)
      }
    } catch { pos = null }
    if (!pos) continue
    screens += 1
    for (const row of pos.menu.choices) seen.add(row.id)
    // 沿途每一屏也记（从起点重新走一遍，每步都收集）
    let probe
    try {
      const reopened = await openRegistered(api, id)
      probe = reopened.position
      for (const row of probe.menu.choices) seen.add(row.id)
      for (const a of actions) {
        const row = probe.menu.choices.find(c => c.id === a.choice)
        if (!row) break
        probe = await choose(api, probe, row)
        for (const r of probe.menu.choices) seen.add(r.id)
      }
    } catch { /* 走不通就算了 */ }
  }
  ok(screens === COVER_SAMPLES.length, '覆盖扫描只走到 ' + screens + '/' + COVER_SAMPLES.length + ' 屏')
  const allLeaves = [...(part.menus ?? []), ...(cellarPart.menus ?? [])].flatMap(m => (m.options ?? []).filter(o => o.text).map(o => o.id))
  const neverSeen = allLeaves.filter(id => !seen.has(id))
  // 只报数量与名单，不判红：条件是否能凑齐，内容层判不了（a17 那半格如实留着）
  // 只打提示，不判红（a9：判词类只提示不配 exitCode）
  // 为什么不能判红：这 33 项里绝大多数是「只在特定局面才出现」——那是设计，不是缺陷。
  // 「条件凑不齐」和「我的样本屏没覆盖到」在我这层分不开（a17 那半格），所以这里只报数。
  console.log('· 覆盖提示：' + allLeaves.length + ' 个会出正文的选项，其中 ' + neverSeen.length + ' 项不在这 ' + screens + ' 个样本屏里')
  // 但有一条能判：B52 那条链的六项必须都出现过（它是我刚验证过的完整链）
  const B52_CHAIN = ['ask_ledger_room', 'ask_ledger_room_more', 'ask_ledger_room_stop', 'ask_room_rule_again', 'look_ledger_wall']
  for (const id of B52_CHAIN) ok(seen.has(id), 'b52 那条链的 ' + id + ' 在样本屏里从没出现过')
}

// 43. content/parts/ 下不许有临时文件（a8 报的：一个 tmp- 分件让全库 new 抛，连带全线红）
//     「跑完就删」是事后清理；「事前不放那儿」才是规则——因为我崩过好几次，那时它就留着
{
  const { readdirSync } = await import('node:fs')
  const parts = readdirSync('content/parts')
  ok(parts.length > 60, 'content/parts 只读到 ' + parts.length + ' 份（应是全库 70+）')
  // 这条断言的边界（我实测过）：如果那个 tmp 文件的内容和正式分件冲突，
  // loadWorld() 会先抛「对象的编号重复」，我的检查根本跑不到这一行。
  // 那时症状是「全库开不了局」，不是这条红——所以它只覆盖「文件名可疑但内容恰好不冲突」那一类。
  const suspicious = parts.filter(f => /^tmp[-_]|[-_]copy\d*\.json$|~|\.bak$|^test[-_]/i.test(f))
  ok(suspicious.length === 0, 'content/parts 下有不该在的文件（引擎会把每一份都当成世界的一部分载入；判了 ' + parts.length + ' 份）：' + suspicious.join(' '))
}

// 42. 组入口不许变成空房间（a9 的口径 + maintainer 的收尾规则）
//     判法：「玩家把里面每一件事都做完之后，这个入口还在不在？在，且点进去只剩取消，就是空门」
//     注意 maintainer 那句：仅剩 back 才算空；仍有未读正文 / 可重复动作 / needs 提示的组不算
const groupNoEmpty = async (id, pre, entry, leaves, label) => {
  let pos = (await openRegistered(api, id)).position
  for (const a of pre) {
    const row = pos.menu.choices.find(c => c.id === a)
    if (!row) return null
    pos = await choose(api, pos, row)
  }
  const gate = pos.menu.choices.find(c => c.id === entry)
  if (!gate) return null
  pos = await choose(api, pos, gate)
  for (const leaf of leaves) {
    const row = pos.menu.choices.find(c => c.id === leaf)
    if (row && !row.disabled) pos = await choose(api, pos, row)
  }
  const usable = pos.menu.choices.filter(c => c.id !== 'back' && !c.disabled)
  ok(usable.length > 0, label + '：那一屏每一件都做完了，点进去只剩「取消」——这是空门，不是一条路')
  return usable.length
}
const keeperRest = await groupNoEmpty('golden-deer', ['back'], 'open:char:golden_deer_keeper', ['look_keeper', 'ask_why_kept', 'ask_room_price'], '掌柜的那扇门')
ok(keeperRest !== null, '掌柜的那扇门走不到（前置断了）')
// a9 的第③问：没钱时那一串不是「一句话的空壳」，而是三段不同的正文（每次看到的不一样）
const keeperChain = ['look_keeper_broke', 'look_keeper_board', 'look_keeper_stool']
const keeperTexts = keeperChain.map(id => (part.menus ?? []).find(m => m.id === 'menu:golden_deer_keeper')?.options?.find(o => o.id === id)?.text ?? '')
ok(keeperTexts.every(x => x.length > 0), '掌柜的没钱时那三环里有一环没有正文：' + keeperChain.filter((_, i) => !keeperTexts[i]).join(','))
ok(new Set(keeperTexts).size === 3, '那三环的正文有重复——那只是把「一句话的空壳」写成了「三句一样的空壳」')
// 前两环是一次性的（读过就走），第三环常驻（可以一直看）——这正是「兜底读物」该有的形状
// a3 的「兜空的 ??」：这两条是深路径 + 兜空，find 失败时会静默变 undefined，下面两条断言就白判了
const KM = (part.menus ?? []).find(m => m.id === 'menu:golden_deer_keeper')
ok(!!KM, '找不到 menu:golden_deer_keeper——下面关于兜底链的两条断言会判零项')
ok(Array.isArray(KM?.options) && KM.options.length > 6, 'menu:golden_deer_keeper 的选项只有 ' + (KM?.options?.length ?? 0) + ' 项——下层断言会判空')
const step1 = (part.menus ?? []).find(m => m.id === 'menu:golden_deer_keeper')?.options?.find(o => o.id === 'look_keeper_broke')
const step3 = (part.menus ?? []).find(m => m.id === 'menu:golden_deer_keeper')?.options?.find(o => o.id === 'look_keeper_stool')
ok(JSON.stringify(step1?.shown_when ?? {}).includes('not'), '第一环没有「读过就走」的条件——它会和第三环一起一直挂着')
ok(!JSON.stringify(step3?.shown_when ?? {}).includes('keeper_stool_seen'), '最后一环被自己「看过」的条件关掉了——那点完又变空门（这正是我第一版犯的错）')
// a8 的更正：约束①的准确说法是「最后一版写不写、会不会关掉自己」，不是「每版都不写 fact」
// 前两版各写一个推进 fact + 一条 not（读过就走）；最后一版可以写 fact，但它的 shown_when 不许读它
const ring = ['look_keeper_broke', 'look_keeper_board', 'look_keeper_stool']
  .map(id => (part.menus ?? []).find(m => m.id === 'menu:golden_deer_keeper')?.options?.find(o => o.id === id))
ok(ring.slice(0, 2).every(o => JSON.stringify(o?.shown_when ?? {}).includes('not')), '前两环没有「读过就走」的 not——那三环会一起挂着，玩家看到的是一堆重复')
ok(ring.every(o => o), '三环里有一环不在菜单里（改名了？）')

// 39. 闸里的键必须有写者（a21/a3 的判据）：没有写者的 `not` 闸 = 永远开着
//     我这片 7 个键是跨分件读别人的，所以「我这边没有写者」是正常的——但全库必须有
{
  const GATE_KEYS = {
    'fact:regent_sealed': 'fact', 'fact:granary_exposed': 'fact',
    'knows:kings_sleep': 'knows', 'knows:kings_sleep_suspected': 'knows',
    'knows:lake_dark': 'knows', 'knows:flat_marks': 'knows', 'knows:nail_seen': 'knows'
  }
  const written = new Set()
  const collect = (node) => {
    if (Array.isArray(node)) return node.forEach(collect)
    if (!node || typeof node !== 'object') return
    if (typeof node.now === 'string') written.add('fact:' + node.now.replace(/^not\s+/, ''))
    if (typeof node.learn === 'string') written.add('knows:' + node.learn)
    for (const v of Object.values(node)) collect(v)
  }
  // 全库扫（world.json + content/parts/*.json），不是只扫我自己两份——分母自己划窄是今晚反复出现的一类
  const { readdirSync } = await import('node:fs')
  const partFiles = readdirSync('content/parts').filter(f => f.endsWith('.json'))
  let scanned = 0
  for (const f of partFiles) {
    try { collect(JSON.parse(await readFile('content/parts/' + f, 'utf8'))); scanned += 1 } catch { /* 别人正在写，跳过 */ }
  }
  try { collect(JSON.parse(await readFile('content/world.json', 'utf8'))); scanned += 1 } catch { /* 同上 */ }
  ok(scanned > 60, '闸键普查只扫到 ' + scanned + ' 个文件（应是全库 70+）')
  for (const [key] of Object.entries(GATE_KEYS)) {
    ok(written.has(key), '闸里的 ' + key + ' 全库没有写者——那个 `not` 闸永远开着（选项永不消失）')
  }
  // 第二节（a8 的拆法）：「有写者」≠「本地走得到」——把这 7 个键的可达性显式写出来，
  // 而不是让「上面那条绿了」被读成「玩家都能走到它们」
  // 写者是谁（全库扫出来的，不是我这两份）——这条只报信息，不判红
  // a9 的三类：① 别人的起点能实走到（有例证）② 条件能凑齐但没人实走过 ③ 条件凑不齐
  const REACHABLE_NOT_LOCAL = {
    'fact:regent_sealed': '① 我这片 late/exposed 两条起点能实走到',
    'fact:granary_exposed': '① 我这片 exposed 一条能实走到',
    'knows:kings_sleep': '② a3-priest 写；我没实走过 a3 的线，所以是推断不是例证',
    'knows:kings_sleep_suspected': '② a1-queen 写；推断',
    'knows:lake_dark': '② a3-lake 写；推断',
    'knows:flat_marks': '② a3-lake 写；推断',
    'knows:nail_seen': '① a7-chapel 写；a7 的起点能实走到那一屏（我读过他的分件）'
  }
  for (const key of Object.keys(GATE_KEYS)) {
    const note = REACHABLE_NOT_LOCAL[key]
    ok(!!note, key + ' 没有写明「本地走不走得到」——那上面那条绿会被读成「玩家都能走到」')
    ok(/^[①②③]/.test(note ?? ''), key + ' 的说明没有标类别（①有实走例证 / ②推断 / ③缺陷）——那读的人分不出“走过”和“按条件能走”')
  }
}

// 38. 同屏无后果（咬门槛原文）——但这片实测：**我 42 个观察项每一个都写 changes**，
//     所以「无后果」只剩两个等待项，而等待就是「什么都不做」——那是它的定义，不是缺陷。
//     判据改成：「动作项」（非 look_/ask_）里，同屏出现 ≥2 个 changes 空的
const ACTION_PREFIX = /^(look_|ask_)/
// 分母要包含我全部两个分件（分母自己划窄是今晚反复出现的一类）
const ALL_MENUS = [...(part.menus ?? []), ...(cellarPart.menus ?? [])]
ok(ALL_MENUS.length === 7, '扫的菜单只有 ' + ALL_MENUS.length + ' 个（金鹿 6 + 地窖 1 = 7）')
const barrenActions = ALL_MENUS.flatMap(m => (m.options ?? [])
  .filter(o => !ACTION_PREFIX.test(o.id) && !(o.changes && o.changes.length) && !o.outcomes && !o.check)
  .map(o => m.id + '/' + o.id))
ok(barrenActions.length <= 2, '动作项里无后果的有 ' + barrenActions.length + ' 个：' + barrenActions.join(' ') + '（等待项可以有，超过就是摩擦）')
// 反向：观察项必须写 changes（否则「看过」这件事没被记住，同一项会一直挂着）
// 反向：观察项必须写 changes —— 但「可重复动作」是例外（a9/maintainer：可重复动作的组不算空）
// 可重复动作的特征：name 以 _again 结尾，或 label 里写明「还站在那儿 / 再」之类
// 无 changes 的两类合法形态（a8/a9 定版）：
//   ① 可重复动作（_again/_more/_repeat）
//   ② 兜底链的最后一环——不写 fact 才不会自己关掉自己（这一条不是命名能判的，下面单独列）
const REPEATABLE = /_again$|_more$|_repeat$/
const FALLBACK_LAST = new Set(['look_keeper_ash', 'look_keeper_ash_paid', 'look_keeper_ash_changed'])   // 兜底链的最后一环（三版由 coins / 换主仓空 分）：有意不写 changes
const looksWithoutChange = ALL_MENUS.flatMap(m => (m.options ?? [])
  .filter(o => ACTION_PREFIX.test(o.id) && o.text && !(o.changes && o.changes.length) && !o.check && !REPEATABLE.test(o.id) && !FALLBACK_LAST.has(o.id))
  .map(o => m.id + '/' + o.id))
ok(looksWithoutChange.length === 0, '这些观察项没写 changes（看过不会被记住）：' + looksWithoutChange.join(' '))

// 37. 桌边那个人从不开口（这条线的边界），以及台词预算
//     判据要排除「否定」——「他没有回答」不是转述，是「没说话」的正面写法
const SILENT = 'char:corner_table'
const silentMenu = (part.menus ?? []).find(m => m.id === 'menu:corner_table')
let cornerLines = 0
for (const o of silentMenu.options ?? []) {
  const quoted = (o.text ?? '').match(/「[^」]*」/g) ?? []
  cornerLines += quoted.length
  ok(quoted.length === 0, '桌边那个人开口了（判了 ' + silentMenu.options.length + ' 项）：' + o.id + ' 里有 ' + quoted.join(''))
  // 「他说…」这类转述也要禁；但「他没有回答」「没有声音」这类否定是允许的
  const narrates = (o.text ?? '').split('。').filter(s => /他(说|答道|开口|低声说|回道)/.test(s) && !/没有|没|不/.test(s))
  ok(narrates.length === 0, '桌边那个人被转述了话：' + o.id + ' 里「' + narrates.join('') + '」')
}
ok(cornerLines === 0, '桌边那个人总共说了 ' + cornerLines + ' 句话')

// 台词预算：奇普能说，但掌柜的不该被写成解说员（a9 采纳的那条判断）
const budget = {}
for (const m of part.menus ?? []) budget[m.id] = (m.options ?? []).reduce((s, o) => s + ((o.text ?? '').match(/「/g) ?? []).length, 0)
ok(budget['menu:chip'] > 40, '奇普的台词太少（他是这条线唯一会说话的人）：' + budget['menu:chip'])
ok(budget['menu:golden_deer_keeper'] < 20, '掌柜的台词 ' + budget['menu:golden_deer_keeper'] + ' 句——超过 20 就是在让他当解说员')

// 35. then 的合法形状（a1 实测的边界，不是转述）
//     允许： {say} / {do} / {lead} / {now}（恰好一个 effect 键）/ {say, text, changes}
//     危险： {say, now} / {say, move} …（说 + 裸 effect 同行）→ effect 静默丢弃
//     错误： 纯 {text} → 抛「须填写一个操作」
//     为什么难：{say, changes:[{now}]} 对，{say, now} 静默丢——两者只差一层容器，读起来一模一样
const EFFECT_KEYS = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
const SPEECH_KEYS = ['say', 'do', 'lead']
// a18：要按「effectKeys 里有几个」数，不是按「对象有几个键」数
// of / by / to / kind 是 effect 的参数，不在 effectKeys 里——{add, of, by} 只算 1 个 op
const EFFECT_PARAMS = ['of', 'by', 'to', 'kind']
let thenRows = 0
for (const [where, evs] of [['金鹿', part.events ?? []], ['地窖', cellarPart.events ?? []]]) {
  for (const e of evs) {
    for (const [index, row] of (e.then ?? []).entries()) {
      thenRows += 1
      const keys = Object.keys(row ?? {})
      const label = where + ' ' + e.id + ' then[' + index + ']'
      ok(keys.length > 0, label + ' 是空行')
      const speaks = keys.some(k => SPEECH_KEYS.includes(k))
      const bareEffects = keys.filter(k => EFFECT_KEYS.includes(k))
      if (speaks) {
        // 说/做行：允许带 text / changes；禁的是「说 + 裸 effect 同行」
        ok(bareEffects.length === 0, label + ' 把 ' + SPEECH_KEYS.find(k => keys.includes(k)) + ' 与裸 ' + bareEffects.join('/') + ' 写在同一行——那个 effect 会被静默丢弃（要改就用 changes:[{now:…}]）')
      } else {
        // 纯 effect 行：恰好一个 effectKeys 里的键（of/by/to/kind 可以同行）
        const strangers = keys.filter(k => !EFFECT_KEYS.includes(k) && !EFFECT_PARAMS.includes(k))
        ok(strangers.length === 0, label + ' 有既不是 effect 也不是其参数的键：' + strangers.join('/'))
        ok(bareEffects.length === 1, label + ' 有 ' + bareEffects.length + ' 个 effect 键：' + bareEffects.join('/') + '（同时改几件事要用 changes 或拆成多行）')
      }
      // 纯 text 行（只有 text，既不说也不改）会抛错
      ok(!(keys.length === 1 && keys[0] === 'text'), label + ' 是纯 {text}——它会落到 effectWrite 抛「须填写一个操作」')
    }
  }
}
ok(thenRows > 0, '我片里一条 then 都没有——上面那些断言在判空')

// 34. story.json 人物三层（maintainer 口径：不能只有「有事件」）
//     ① 有以他为 character 的定时事件  ② 那个事件真的写了东西  ③ 那个事实有读者（可察觉）
const myPeople = ['char:chip', 'char:golden_deer_keeper', 'char:corner_table', 'char:a11_cellar_clerk']
const myEvents = [...(part.events ?? []), ...(cellarPart.events ?? [])]
let eventFacts = 0, factsWithReader = 0
for (const id of myPeople) {
  const own = myEvents.filter(e => e.character === id)
  ok(own.length > 0, id + ' 在 story.json 里，但没有以他为 character 的定时事件（那和「玩家不管他，世界也会自己动」不符）')
  const written = own.flatMap(e => (e.then ?? []).filter(x => typeof x.now === 'string').map(x => x.now.replace(/^not\s+/, '')))
  ok(written.length > 0, id + ' 的定时事件一条都没写东西（有事件 ≠ 有事发生）')
  for (const fact of written) {
    eventFacts += 1
    // ③ 有没有人 {fact: 它} 读它
    let read = 0
    for (const j of [part, cellarPart]) {
      ;(function walk(node) {
        if (Array.isArray(node)) return node.forEach(walk)
        if (!node || typeof node !== 'object') return
        if (node.fact === fact) read += 1
        for (const v of Object.values(node)) walk(v)
      })(j)
    }
    if (read > 0) factsWithReader += 1
    ok(read > 0, id + ' 的事件写了 ' + fact + '，但没有任何地方 {fact: 它} 读它——玩家察觉不到')
  }
}
ok(eventFacts > 0, '我这片一条事件事实都没收到（分母是 0，上面那些断言都在判空）')
ok(factsWithReader === eventFacts, '有 ' + eventFacts + ' 条事件事实，只有 ' + factsWithReader + ' 条有读者')

// 33. 打烊以后换一个等待项（playtest 第 29 次：反复点同一个「站一会儿」会让环境段落重复）
const earlyWait = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }], '还没打烊的店堂')
ok(has(earlyWait, 'wait_counter'), '还没打烊，没有「在炉子边站一会儿」')
ok(!has(earlyWait, 'wait_counter_late'), '还没打烊，就出现了打烊版的「看店里人走完」')
// 前 16 拍用早段那句，之后打烊版接上（第 19 步不可选，与上面同一条边界）
const lateWaits = Array.from({ length: 20 }, (_, i) => ({ choice: i < 16 ? 'wait_counter' : 'wait_counter_late' }))
const lateWait = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }, ...lateWaits, { choice: 'back' }, { choice: 'open:loc:golden_deer' }], '打烊以后的店堂')
ok(has(lateWait, 'wait_counter_late'), '打烊以后没有「看店里人走完」这一项（那时人等不走，站着的文本会重复）')
ok(!has(lateWait, 'wait_counter'), '打烊以后还在用早段那句「掌柜的把铜壶往炉圈上挪了挪」——火都压了，壶不会响')
// 两个等待项的文本必须不同（否则等于没换）
const gdMenu = part.menus.find(m => m.id === 'menu:golden_deer')
const wEarly = gdMenu.options.find(o => o.id === 'wait_counter')
const wLate = gdMenu.options.find(o => o.id === 'wait_counter_late')
ok(wEarly.text !== wLate.text, '两个等待项的正文一模一样——等于没换')
// 「铜壶」本身不算错（压了火它就安静了）——禁的是「炉子还旺」的那几个动作
ok(!/挪了挪|磨出一声|抖了抖伞|冒白气/.test(wLate.text), '打烊版里还写着炉子旺、有人进门抖伞（那时门早关了）')
ok(/压了火|不响/.test(wLate.text), '打烊版没有写出「火已经压了」——那它和早段那句就没区别了')

// 19. 三向成对（a9 定版）：该在的要有「该在」，还要有「还不该在的时候不许在」
const freshHall = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }], '还没端过水的店堂')
ok(!has(freshHall, 'look_pushed_cup'), '还没端过水，「看那张桌子边上那把壶」就出现了')
ok(!has(freshHall, 'look_keeper_bowl'), '掌柜的还没收过碗，「看柜台下头那口锅」就出现了')
ok(!has(freshHall, 'bowl_of_water'), '还没答应他，「那碗热的」就出现了')
const freshChip = await run('golden-deer', [], '还没人起身时的奇普')
ok(!has(freshChip, 'ask_man_stands'), '那个人还没起身过，奇普已经在说「他一天总有一回站起来」')
const freshTable = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:char:corner_table' }], '还没坐过的桌边')
ok(!has(freshTable, 'look_how_long'), '还没坐下来过，「看桌面上那圈印子」就出现了')

// 18. 反向断言（a12）：新落的观察项在满足条件之后必须真的出现（不然「知识写成事实」那类静默失败查不出来）
const afterSit = await run('queen-word', [{ choice: 'back' }, { choice: 'go:loc:castle_gate' }, { choice: 'go:loc:silver_gate' }, { choice: 'golden_deer_in_early' }, { choice: 'open:loc:golden_deer' }, { choice: 'sit_across' }, { choice: 'back' }, { choice: 'open:char:corner_table' }], '坐过以后看桌边')
ok(has(afterSit, 'look_how_long'), 'table_man_waited 之后「看桌面上那圈印子」没出现（知识写成了事实读）')
const lodgedRoom = await run('golden-deer-lodged', [], '住下以后看房门')
ok(has(lodgedRoom, 'look_key_hook'), 'inn_room_taken 之后「看门后那只钉子上挂的钥匙」没出现（知识写成了事实读）')
const bowlSeen = await run('golden-deer-proof', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }], '答应以后再进店堂')
ok(has(bowlSeen, 'bowl_of_water'), 'chip_told_and_kept 之后那碗热的没出现')
const bowlWords = await run('golden-deer-proof', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }, { choice: 'bowl_of_water' }], '端起那碗热的')
ok(/那人从不喝/.test(bowlWords.record?.text ?? ''), '那碗热的端上来以后，正文里没有「那人从不喝」这一句')
const beforeAsk = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }], '还没问过他时的店堂')
ok(!has(beforeAsk, 'bowl_of_water'), '还没问过奇普，那碗热的已经端上来了（断言问不出「不写条件会怎么错」）')
const nightOut = await run('golden-deer', [{ choice: 'back' }, { choice: 'open:loc:golden_deer' }], '还没到夜里')
ok(!has(nightOut, 'look_table_next_day'), '没等到晚上，「第二天再看一眼」已经出现了')

let mineStarts = 0
for (const file of startFiles) {
  let entry
  try { entry = JSON.parse(await readFile('records/starts/' + file, 'utf8')) } catch { skipped.push(file + '（起点文件读不了，跳过）'); continue }
  if (entry.author !== 'a11') continue
  mineStarts += 1
  const startId = file.slice(0, -5)
  try {
    const doneStart = await openRegistered(api, startId)
    ok(!!doneStart.position.menu, startId + ' 重放到最后没有局面')
  } catch (error) {
    // 分支类别：第①类（今天还在发生——a13 的 cloak-left-alone 断在第 22 步）
      ok(false, startId + ' 重放失败：' + String(error.message).split('。')[0])
  }
}
ok(mineStarts > 0, '自己名下一条登记起点都没重放到（未跑）')

const skipNote = skipped.length ? ' / 跳过 ' + skipped.length + ' 处（' + skipped.slice(0, 3).join('；') + (skipped.length > 3 ? ' 等' : '') + '）' : ''
// 31. 开关式自测（a2 的形态）：让那三处 catch 真的执行一次。
//     平时不跑（会故意造错）；A11_SELFTEST=1 时才跑。
//     为什么必须开关：它造的是假数据，平时挂着就成了「一直在跑的假测试」。
if (process.env.A11_SELFTEST === '1') {
  // ① grammar parse：a1 的 threw()——不吞错，把错交回来，然后断言「错的名字」
  const threw = (fn) => { try { fn(); return null } catch (error) { return error } }
  {
    const { parse: p2 } = await import('../grammar/parse.mjs')
    const error = threw(() => p2('{不是一句话}', grammar))
    ok(error !== null, '自测①：parse 对垃圾输入没抛错，catch 分支没走到')
    if (error) ok(error.name === 'SyntaxError', '自测①：parse 抛的是 ' + error.name + ' 而不是 SyntaxError（ReferenceError 说明变量没定义，不是垃圾输入被拒）')
  }
  // ② 起点打不开的 catch：openRegistered 一个不存在的 id
  {
    const error = await (async () => { try { await openRegistered(api, '__a11_selftest_missing_start__'); return null } catch (e) { return e } })()
    ok(error !== null, '自测②：不存在的起点没抛错，catch 分支没走到')
    if (error) ok(String(error.name).length > 0, '自测②：起点打不开抛的是 ' + error.name)
  }
  // ③ 重放失败的 catch：choose 一个不存在的选项
  {
    const error = await (async () => {
      try {
        const probe = await openRegistered(api, 'golden-deer')
        await choose(api, probe.position, { id: '__a11_selftest_missing_option__', label: '不存在', kind: 'pick' })
        return null
      } catch (e) { return e }
    })()
    ok(error !== null, '自测③：不存在的选项没抛错，catch 分支没走到')
    if (error) ok(String(error.name).length > 0, '自测③：重放失败抛的是 ' + error.name)
  }
} else {
  ok(true, '自测三处 catch：未开启（A11_SELFTEST=1 时才跑，避免平时挂假数据）')
}

// 32. 起点走法指纹（a3/a1 的形态）：逐条列，因为报告一定会指名单条
//     层要写进输出：actions 层（why 改了不算变），不是整份 JSON 层
const myStartRows = []
for (const file of startFiles) {
  let entry
  try { entry = JSON.parse(await readFile('records/starts/' + file, 'utf8')) } catch { continue }
  if (entry.author !== 'a11') continue
  const id = file.slice(0, -5)
  myStartRows.push([id, (entry.actions ?? []).length, createHash('sha256').update(JSON.stringify(entry.actions ?? [])).digest('hex').slice(0, 12)])
}
myStartRows.sort((a, b) => (a[0] < b[0] ? -1 : 1))
const fpAgg = createHash('sha256')
for (const [id, , h] of myStartRows) fpAgg.update(id + ':' + h + ';')
const mySteps = myStartRows.reduce((s, [, n]) => s + n, 0)
ok(myStartRows.length === 12, '起点指纹只收到 ' + myStartRows.length + ' 条（我名下应为 12 条）')
// b52 的末步证据：golden-deer-ledger-proof 末步必须直接写 chip_told_and_kept，且由不成立变成立
const LEDGER_PROOF = 'golden-deer-ledger-proof'
const ledgerStart = JSON.parse(await readFile('records/starts/' + LEDGER_PROOF + '.json', 'utf8'))
ok(ledgerStart.actions?.at(-1)?.choice === 'promise_quiet', 'b52 的证明起点末步不是 promise_quiet：' + ledgerStart.actions?.at(-1)?.choice)
const ledgerEnd = await openRegistered(api, LEDGER_PROOF)
ok((ledgerEnd.position.record?.changes ?? []).some(c => c === 'fact:chip_told_and_kept = true'), 'b52 的证明起点末步没有把 chip_told_and_kept 写成 true')
ok((ledgerStart.actions ?? []).some(a => a.choice === 'ask_ledger_room_more'), 'b52 的证明起点没有走第二屏（ask_ledger_room_more）——那它证的不是这一件')
if (process.env.A11_FINGERPRINT === '1') {
  console.log('· 起点指纹（actions 层，非整份 JSON 层）：' + myStartRows.length + ' 条 / ' + mySteps + ' 步 → sha256 前 12 位 ' + fpAgg.digest('hex').slice(0, 12))
  for (const [id, n, h] of myStartRows) console.log('  ' + id + ':' + h + ' (' + n + ' 步)')
}

const done = '走了 ' + routes + ' 条路线 / 断言 ' + assertions + ' 次 / 重放自己名下起点 ' + mineStarts + ' 条（全量，全库 ' + startFiles.length + ' 条）'
  + ' / 空门守卫检查了 ' + doorEntries + ' 个入口 / 收场写入者 ' + closureWriters + ' 个 / story 人物 ' + myStory.length + ' 人' + skipNote
console.log((problems.length ? problems.join('\n') + '\n' : '') + '金鹿：入口、早段两条收场、端水、晚段两种局面、掌柜的与沉默都对上了。' + '（' + done + '）')
if (problems.length) process.exitCode = 1