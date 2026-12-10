import { openGame, openRegistered, walk } from './kit/index.mjs'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'

// 兜底六件（a9 定版）：① 装在最顶部 ② 它读的变量先初始化 ③ 显式 exitCode = 1
// ④ 那句话真的算红 ⑤ 自己报数并说清「此后各节未执行」 ⑥ 落在「失败原因」那一段
// ⚠ 覆盖面（a9-409，a1 实测）：兜底只能保证「它被注册之后的任何失败都能说话」。
//   import 求值那一小段没有兜底（ESM 的 import 必须先生效），要兜住得放进 checks/kit/index.mjs——那不是我的文件。
//   这一格我不声称「一定能说话」。
let problems = []
let checked = 0
let stage = '还没开始'
process.on('uncaughtException', error => {
  process.exitCode = 1
  console.error('✗ 大厅这条线中途抛错（不是断言失败）：' + (error?.message ?? error))
  console.log('✗ 大厅这条线未通过：中断在「' + stage + '」，已跑 ' + checked + ' 条断言、' + problems.length + ' 条失败')
  console.log('✗ 此后各节未执行——不是它们通过了。上面的栈是真的，这一屏不是通过。')
})

const registeredClosures = () => {
  try { return JSON.parse(readFileSync('records/branch-proofs.json', 'utf8')).b25?.closures ?? [] } catch { return [] }
}
// 分件自检（a8 的形状）：不依赖 loadWorld，世界坏掉时这是第一屏唯一说得上话的一条。
// 只读自己的分件，查「同一个 id 在本分件里出现两次」和「菜单/选项 id 前缀对不对」。
const selfPartCheck = () => {
  const part = JSON.parse(readFileSync('content/parts/a9-hall.json', 'utf8'))
  const seen = new Map()
  const dup = []
  const visit = (list, kind) => {
    if (!Array.isArray(list)) return
    for (const row of list) {
      if (!row || typeof row.id !== 'string') continue
      const key = kind + ':' + row.id
      if (seen.has(key)) dup.push(key)
      seen.set(key, true)
    }
  }
  visit(part.places, 'place'); visit(part.entities, 'entity')
  visit(part.menus, 'menu'); visit(part.rules, 'rule'); visit(part.events, 'event')
  for (const menu of part.menus ?? []) visit(menu.options, 'option')
  return { dup, counts: { places: part.places?.length ?? 0, menus: part.menus?.length ?? 0, rules: part.rules?.length ?? 0, events: part.events?.length ?? 0 } }
}
const ok = (cond, label) => { checked += 1; if (!cond) { problems.push(label); console.error('✗ ' + label) } }
{
  const part = selfPartCheck()
  ok(part.dup.length === 0, '我的分件里没有重复 id（' + part.dup.join('、') + '）——世界坏掉时这条也要能说话')
  ok(part.counts.menus === 2 && part.counts.events === 1,
    '我的分件结构没变：菜单 ' + part.counts.menus + ' 个 / 事件 ' + part.counts.events + ' 个（期望 2 / 1）')
}
const api = await openGame()

async function run(startId, actions, label) {
  stage = label
  const start = await openRegistered(api, startId)
  const done = await walk(api, start.position, actions, label)
  return done.position
}
const has = (p, id) => p.menu.choices.some(row => row.id === id)

const changes = p => (p.record?.changes ?? []).join(' | ')

const toHall = [{ choice: 'hall_in_open' }]
const face = [...toHall, { choice: 'open:char:adrian' }]
const sealTalk = [...face, { choice: 'ask_paper' }, { choice: 'ask_seal' }]

// 1. 到场：大厅与三张纸
const arrival = await run('castle', toHall, '大厅到场')
ok(/三张纸/.test(arrival.record?.text ?? ''), '到场正文没有交代案上三张纸')
ok(has(arrival, 'open:loc:castle_hall'), '大厅的地点菜单没挂上')
ok(has(arrival, 'go:loc:castle_gate'), '回外庭的路不见了')
// 「兜空的 ??」的自查（a9-447，a3）：下面那些 `?? []` / `?? ''` 只有在「上一层确实存在」时
// 才代表「真的空」。所以先验一次这些路径通不通——不通就是「我读错了」，而不是「空」。
{
  const probe = arrival
  ok(Boolean(probe?.menu?.choices), '读路自检：arrival.menu.choices 这条路径通（不通说明读错了层，而下方对「空」的判断全不可信）')
  ok(Boolean(probe?.record && typeof probe.record === 'object'), '读路自检：arrival.record 存在（它是 changes / text 的上一层）')
}

// 2. 两次看：大厅 → 长案
const looked = await run('castle', [...toHall, { choice: 'open:loc:castle_hall' }, { choice: 'look_hall' }, { choice: 'look_seal_table' }], '大厅与长案')
ok(/印盒/.test(looked.record?.text ?? ''), '长案正文没有印盒')
ok(changes(looked).includes('seal_table_seen'), '长案没有记下 seal_table_seen')

// 3. 三条收场各自写自己的事实，且互斥
const left = await run('castle', [...sealTalk, { choice: 'tell_seal_never' }], '印不会落')
ok(changes(left).includes('adrian_left'), 'tell_seal_never 没有写 adrian_left')
ok(has(left, 'look_at_door'), '他说完以后没有「看他在门口」那一项')
const waits = await run('castle-in', [{ choice: 'back' }, { choice: 'go:loc:castle_gate' }, ...toHall, { choice: 'open:char:adrian' }, { choice: 'ask_paper' }, { choice: 'tell_king_wont_wake' }], '告诉他国王不会醒')
ok(changes(waits).includes('adrian_waits'), '看过国王以后 tell_king_wont_wake 仍不出现，或没写 adrian_waits')
ok(has(waits, 'ask_waiting'), 'adrian_waits 以后没有后续问话')
const alone = await run('castle', [...face, { choice: 'say_nothing' }], '陪他站着')
ok(changes(alone).includes('adrian_alone'), 'say_nothing 没有写 adrian_alone')

// 4. 收场一变，下一拍人就出了大厅；角落有自己的一版
const gone = await run('castle', [...sealTalk, { choice: 'tell_seal_never' }, { choice: 'back' }, { choice: 'open:loc:castle_hall' }, { choice: 'wait_hall' }, { choice: 'wait_hall_after' }, { choice: 'back' }], '等两拍，人走了')
ok(!has(gone, 'open:char:adrian'), '一拍以后阿德里安还能搭话（adrian_gone 没成立）')
const corner = await run('castle', [...sealTalk, { choice: 'tell_seal_never' }, { choice: 'back' }, { choice: 'open:loc:castle_hall' }], '看收场后的角落')
ok(has(corner, 'look_corner_left'), '收场后没有「看角落」那一版')

// 5. 什么都不说，第五十六拍他自己走（等的那一项随局面换版）
let pos = await run('castle', [...face, { choice: 'say_nothing' }, { choice: 'back' }, { choice: 'open:loc:castle_hall' }], '开口陪站')
for (let i = 0; i < 60; i++) {
  const waitId = ['wait_hall', 'wait_hall_sits', 'wait_hall_after'].find(id => has(pos, id))
  if (!waitId) break
  pos = (await walk(api, pos, [{ choice: waitId }], '陪站第' + (i + 1) + '拍')).position
}
ok(has(pos, 'look_corner_gone'), '第五十六拍以后角落没有换版（adrian_gone 未成立）')

// 6. 三条收场写下的东西彼此不同
// a9-406（maintainer 指出）：空串也算「第三个不同的值」，所以先判三组都非空，再说互异。
// 不先判非空的话，这条会替一条「某条收场什么都没写」的路作保。
const threeWrites = [['印不会落', changes(left)], ['告诉他国王不会醒', changes(waits)], ['陪他站着', changes(alone)]]
const emptyOnes = threeWrites.filter(([, t]) => t.trim() === '').map(([n]) => n)
ok(emptyOnes.length === 0, '三条收场各自都写下了变化（没写下的：' + (emptyOnes.join('、') || '无') + '）——空的那一条必须先红，否则下面「三条互异」会拿空串当第三个值')
ok(new Set(threeWrites.map(([, t]) => t)).size === 3, '三条收场写下的变化彼此不同（三组都非空，且两两不同）')


// 7. 第四条路：在金鹿买一壶酒，回大厅推给他，纸到他手上
const wine = await run('castle', [
  { choice: 'go:loc:silver_gate' }, { choice: 'golden_deer_in_early' },
  { choice: 'open:loc:golden_deer' }, { choice: 'buy_wine' }, { choice: 'back' },
  { choice: 'go:loc:silver_gate' }, { choice: 'go:loc:castle_gate' }, { choice: 'hall_in_open' },
  { choice: 'open:char:adrian' }, { choice: 'give_wine' }
], '买酒换纸')
ok(changes(wine).includes('adrian_gave_paper'), 'give_wine 没有写 adrian_gave_paper')
ok(changes(wine).includes('item:petition_blank'), 'give_wine 没有把那张纸给玩家')
const paper = await run('castle', [
  { choice: 'go:loc:silver_gate' }, { choice: 'golden_deer_in_early' },
  { choice: 'open:loc:golden_deer' }, { choice: 'buy_wine' }, { choice: 'back' },
  { choice: 'go:loc:silver_gate' }, { choice: 'go:loc:castle_gate' }, { choice: 'hall_in_open' },
  { choice: 'open:char:adrian' }, { choice: 'give_wine' }, { choice: 'back' }, { choice: 'open:loc:castle_hall' }, { choice: 'look_petition' }
], '摊开那张纸')
ok(has(paper, 'wait_hall') || has(paper, 'back'), '摊纸之后大厅菜单不见了')
ok(changes(paper).includes('petition_blank_seen'), 'look_petition 没有记下 petition_blank_seen')

// 7b. b25 的两条正式复验硬伤（主人报的）：
//   ① 换纸以后「陪站」与「劝离」仍能选 = 五条收场没有统一互斥
//   ② 完全不介入时他不会自己走 = 第 56 拍事件错把 adrian_alone 当前提
// 两条都按【实走】核，不按读 JSON 核。

// ① 问出印的去处之后再买酒换纸 —— 这时 tell_seal_never 原本还挂着（叠加）
const stacked = await run('castle', [
  { choice: 'hall_in_open' }, { choice: 'open:char:adrian' },
  { choice: 'ask_paper' }, { choice: 'ask_seal' }, { choice: 'back' },
  { choice: 'go:loc:castle_gate' }, { choice: 'go:loc:silver_gate' },
  { choice: 'golden_deer_in_early' }, { choice: 'open:loc:golden_deer' }, { choice: 'buy_wine' }, { choice: 'back' },
  { choice: 'go:loc:silver_gate' }, { choice: 'go:loc:castle_gate' }, { choice: 'hall_in_open' },
  { choice: 'open:char:adrian' }, { choice: 'give_wine' }
], '问印+买酒换纸')
ok(stacked.menu.audit.view.facts.includes('adrian_gave_paper'), '买酒换纸这条路没有写 adrian_gave_paper')
ok(!has(stacked, 'tell_seal_never'),
  '换纸之后「告诉他那枚印不会替他落」还能选——那是把「交纸」和「劝离」叠在一起（五条收场必须互斥）')
ok(!has(stacked, 'say_nothing'),
  '换纸之后「什么都不说，陪他站一会儿」还能选——那是把「交纸」和「陪站」叠在一起（五条收场必须互斥）')
ok(!has(stacked, 'give_wine'), '换纸之后 give_wine 还能再选一次')

// ② 完全不介入：只进大厅，然后一直等，不跟他说一句话
{
  let quiet = await run('castle', [...toHall, { choice: 'open:loc:castle_hall' }], '不介入·进大厅')
  for (let i = 0; i < 80; i++) {
    const wid = ['wait_hall', 'wait_hall_sits', 'wait_hall_after'].find(id => has(quiet, id))
    if (!wid) break
    quiet = (await walk(api, quiet, [{ choice: wid }], '不介入·等' + (i + 1))).position
  }
  const quietFacts = quiet.menu.audit.view.facts
  ok(quietFacts.includes('adrian_gone'),
    '一句话都没问他，等到第 56 拍以后他也没走——第 56 拍事件不该要求先选过「陪站」（adrian_alone）')
  ok(!quietFacts.includes('adrian_alone'),
    '不介入这条路把 adrian_alone 写上了——那说明「陪站」不是玩家的选择，而是默认')
  ok(has(quiet, 'look_corner_gone'), '他走了以后角落没有换版（不介入这条路）')
  // pt-45 玩家 2 报的：无人介入走到第 56 拍时没有【登记】的无介入收场（索引只登记 adrian_left）。
  // 现在事件同时写 adrian_quiet，而它登记进 records/branch-proofs.json 的 closures。
  ok(quietFacts.includes('adrian_quiet'),
    '不介入走到第 56 拍时没有写下 adrian_quiet——「他走了」有了，而「这段事收束了」没有登记')
  // a8 那条的形状：只看一份分件时，「声明成收场」和「真的有人写」长得一样（他第一次就报错了范围）。
  // 所以扫全库：登记的每个 closure 都必须至少有一处写入。
  {
    const files = ['content/world.json', ...readdirSync('content/parts').filter(n => n.endsWith('.json')).map(n => 'content/parts/' + n)]
    const corpus = files.map(f => readFileSync(f, 'utf8'))
    const writerCount = key => corpus.reduce((n, text) => n + text.split('\n').filter(line => line.includes(key) && /"(now|learn|set|add|give|move)"\s*:/.test(line)).length, 0)
    const orphan = registeredClosures().filter(key => writerCount(key) === 0)
    ok(orphan.length === 0, 'b25 登记的每个收场在全库都找得到写者（没有写者的：' + orphan.join('、') + '）——只看一份分件时，声明和有人写长得一样')
  }
  ok(registeredClosures().includes('adrian_quiet'),
    'records/branch-proofs.json 里 b25 的 closures 没登记 adrian_quiet（索引只认 adrian_left 时，无介入收场不算收场）')
}

// ③ 主动陪站那条仍然成立（改事件不能把原来这条弄丢）
{
  let stood = await run('castle', [...face, { choice: 'say_nothing' }, { choice: 'back' }, { choice: 'open:loc:castle_hall' }], '陪站·进大厅')
  for (let i = 0; i < 80; i++) {
    const wid = ['wait_hall', 'wait_hall_sits', 'wait_hall_after'].find(id => has(stood, id))
    if (!wid) break
    stood = (await walk(api, stood, [{ choice: wid }], '陪站·等' + (i + 1))).position
  }
  const stoodFacts = stood.menu.audit.view.facts
  ok(stoodFacts.includes('adrian_gone'), '主动陪站以后等到第 56 拍他没走（原来那条路被改坏了）')
  ok(stoodFacts.includes('adrian_alone'), '主动陪站这条路没写下 adrian_alone')
}

// 8. 起点指纹基线（a18：『我算了』和『我留了参照』是两件事——指纹只打在屏幕上，等于没留下；
//    屏幕会滚过去，records/notes/ 才是别人能查的地方。所以这一节读 notes，不读终端。）
{
  const NOTES = 'records/notes/a9-triage.md'
  const BASELINE = [
    ['castle-hall', '9fc069e954c3', 'acfabd953f83', 27],
    ['castle-hall-seal', '4c4d9590dd85', 'b8effc871fd4', 32],
    ['castle-hall-king', '4161f4c37cea', '7f60ba79a9c4', 34],
    ['castle-hall-wine', 'b901bb57688a', '86525017b146', 39],
  ]
  // 口径必须写在能被别人读到的地方（a9-320 / a1：58a1122f 与 63d973a2 两个都对，是两个投影）。
  // 我这一版的口径：对象层 = sha256(JSON.stringify(整个起点对象)) 前 12 位；
  //               走法   = sha256(JSON.stringify(actions)) 前 12 位 —— 含 choice / outcome / actualOutcome 全部字段；
  //               不含 notes 里的说明文字。换口径会得到不同的值，两个投影不能互相对照。
  const notes = readFileSync(NOTES, 'utf8')
  const CALIBER = /走法\(actions\)sha256|只算 choice 与 outcome|不含 choice 以外的字段|含 choice \/ outcome \/ actualOutcome/
  ok(CALIBER.test(notes), 'notes 那张指纹表的抬头写了「按哪些字段算」——两个不同口径的指纹都对，而它们不能互相对照')
  // 我这条检查提到的 castle/adrian/petition 类键名，必须真的在内容里存在（a17 那条：检查器自己的元文本也在被检查的那一层里）。
  // 我这份不扫自己的源码（只白名单比），所以不会扫到注释里的例子——这一点写在这里，免得下一个人以为它扫了。
  {
    const world = JSON.parse(readFileSync('content/world.json', 'utf8'))
    const parts = []
    for (const name of readdirSync('content/parts')) if (name.endsWith('.json')) parts.push(JSON.parse(readFileSync('content/parts/' + name, 'utf8')))
    const corpus = JSON.stringify([world, ...parts])
    const wanted = ['adrian_left', 'adrian_waits', 'adrian_alone', 'adrian_gave_paper', 'petition_blank_seen', 'seal_table_seen', 'adrian_turns', 'adrian_gone']
    const missing = wanted.filter(k => !corpus.includes('"' + k + '"'))
    ok(missing.length === 0, '我断言里写死的 8 个键名都在内容里真的存在' + (missing.length ? '（缺：' + missing.join('、') + '）' : '') + '——写错键名时这条会红，而不是等到某条断言莫名其妙地绿')
  }
  const sha = value => createHash('sha256').update(value).digest('hex').slice(0, 12)
  const drift = []
  for (const [id, objectLayer, actionsLayer, steps] of BASELINE) {
    const entry = JSON.parse(readFileSync('records/starts/' + id + '.json', 'utf8'))
    const actual = { object: sha(JSON.stringify(entry)), actions: sha(JSON.stringify(entry.actions)), steps: entry.actions.length }
    // 第三条通道（a1：指纹只答「同不同一条路」，不答「同不同一个结果」）：把 outcome 也算进指纹。
    // ✅ 只报数、不参与上面的基线比对 —— 因为基线表与 notes 索引都是 choice-only 口径，改了会断。
    // 我这四条起点 0 步带 outcome，所以两条口径碰巧等价；而那是巧合，不是判据。
    const withOutcome = sha(JSON.stringify(entry.actions.map(a => [a.choice, a.outcome ?? a.actualOutcome ?? null])))
    if (actual.object !== objectLayer || actual.actions !== actionsLayer || actual.steps !== steps)
      drift.push(id + '：基线 ' + objectLayer + '/' + actionsLayer + '/' + steps + ' 步，现在 ' + actual.object + '/' + actual.actions + '/' + actual.steps + ' 步')
    else if (!notes.includes(actual.actions))
      drift.push(id + '：走法指纹 ' + actual.actions + ' 在 ' + NOTES + ' 里找不到参照（改过而没更新基线？只打在屏幕上不算）')
  }
  // 绿的时候也要看得见数（a1：算了而不报，和没算在屏幕上一样）。
  console.log('· 前两条通道的实测值（对象层 / 走法 choice-only）：' + BASELINE.map(([id]) => id + '=' + sha(JSON.stringify(JSON.parse(readFileSync('records/starts/' + id + '.json', 'utf8')))) + '/' + sha(JSON.stringify(JSON.parse(readFileSync('records/starts/' + id + '.json', 'utf8')).actions))).join(' / '))
  ok(drift.length === 0, '四条起点的指纹与 notes 基线一致：' + (drift.join('；') || '四条都对上'))
  // 默认值不能和真值同形（a9-404）：这里匹配不到时是 undefined → Number 得 NaN，
  // 而 NaN 不在「合法条数」域里，所以下面那条断言会红——不是静默通过。
  const declared = Number((notes.match(/我的(\d+)条起点指纹基线/) ?? [])[1])
  console.log('· 第三条通道（含 outcome 的走法指纹）：' + BASELINE.map(([id]) => id + '=' + sha(JSON.stringify(JSON.parse(readFileSync('records/starts/' + id + '.json', 'utf8')).actions.map(a => [a.choice, a.outcome ?? a.actualOutcome ?? null])))).join(' / '))
  ok(declared === BASELINE.length,
    'notes 抬头写的条数（' + (Number.isFinite(declared) ? declared : '未写') + '）= 表里的条数（' + BASELINE.length + '）——抬头那个数字也要有闸，否则它漂了没人知道')
}

  // 断言数与源文件对账（a1：『你这份检查里，有几条断言，就有几个数』）。
  // 数的是「源文件里那类断言调用的行数」，而不是计数器自己 —— 两个数对不上，就是计数器漏了一整类。
  // 只认「以断言调用开头」的行（含 0 缩进）：定义行是 `const ok = (`，注释行以斜杠开头，都不算（a17：判据会扫到自己的元文本）。
  // 必须读 import.meta.url 而不是写死路径——否则跑副本时它验的是原件，任何「副本红测」都会被静默通过。
  {
    const self = readFileSync(new URL(import.meta.url), 'utf8')   // 读【自己】，不是写死的路径——否则副本里的自检验的是原件
    const declaredCalls = self.split(String.fromCharCode(10)).filter(line => /^\s*ok\(/.test(line) && !/const ok =/.test(line)).length
    ok(declaredCalls === checked + 1,
      '源文件里断言调用的行数（' + declaredCalls + '）= 本屏已跑的断言数 + 这条自己（' + (checked + 1) + '）——对不上就是计数器漏了一整类')
  }

console.log(problems.length
  ? '. 大厅这条线未通过：断言 ' + checked + ' 条（通过 ' + (checked - problems.length) + ' · 失败 ' + problems.length + '）—— 出口码 1，别把这一屏读成通过'
  : '. 大厅这条线通过：断言 ' + checked + ' 条（通过 ' + checked + ' · 失败 0）/ 四条起点指纹与 notes 基线一致')
if (problems.length) process.exitCode = 1
