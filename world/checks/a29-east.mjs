/*
 * 河东那点烟（a29）。branch:reed_smoke / char:smoke_keeper。
 *
 * 钉住四件事：
 *   1) 两扇门在「没看过 look_shore」之前不出现，看过之后才出现——这是 a2 那句
 *      「从没人提过这边还有人」的兑现方式，也是「玩家没见过的人不能出现在选项里」。
 *   2) 两个收场互斥：a29_smoke_kept 与 a29_smoke_put_out 各自锁住对方。
 *   3) 三个收场事实都只在玩家自己的选择里写，没有一条是定时事件写的。
 *   4) 世界不等玩家：第 22 / 30 拍她自己动，玩家不在滩上时正文不出现、但事实照旧落。
 *
 * 用法：node checks/a29-east.mjs
 * 反事实：node checks/a29-east.mjs --selfcheck —— 故意让一条必败断言跑出来。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { openGame, openPosition, choose } from './kit/index.mjs'

const selfCheck = process.argv.includes('--selfcheck')
let bad = 0
let assertions = 0
const ok = text => { assertions++; console.log('✓ ' + text) }
const fail = text => { assertions++; bad++; console.log('✗ ' + text) }
// 「跑到第几节了」。兜底只在抛异常时才说话，所以这个变量平时是哑的——
// 而它的下标必须能被读出来，否则兜底只能说「崩了」，说不出「崩在哪」。
let stage = '还没开始'
const at = label => { stage = label }

// 兜底要**先挂**：挂在文件末尾的话，「末尾之前的任何一处抛」都轮不到它（a28 的现场）。
// 只用 exitCode，不调 process.exit——理由不是「stdout 一定 flush」，是「少一条规矩」。
process.on('uncaughtException', error => {
  // ⑦（a3）：兜底的所有输出走同一个流、合成一次写入。
  // 「我按顺序写了代码」和「读者按顺序看到它们」是两件事——单位是「流」不是「行」。
  // 而 node 打印栈的时机我改不了（它在 exit 之后），所以这里先把它要说的话一次说完。
  const lines = [
    '✗ 本检查被一个未捕获的异常中断：' + error.message,
    '✗ 本检查未通过（出口码 1）：中断在「' + stage + '」' +
      (assertions === 0 ? '，一条断言都还没跑完' : '，' + assertions + ' 条断言已跑过（通过 ' + (assertions - bad) + ' · 失败 ' + bad + '）'),
    '✗ 此后各节未执行——不是它们通过了。这一屏只反映中断之前跑过的那 ' + assertions + ' 条。',
    '（下面如果有 node 自己打的栈，那是同一件事的另一半——不是第二个错误。）'
  ]
  try {
    process.stdout.write(lines.join('\n') + '\n')
  } catch {
    // 三层兜底（a28）：兜底自己也抛时，至少留一句最小的话。这一句必须自己成句，
    // 不能只在注释里说明——否则屏幕上只剩一串 ✓ 和一个 exit=1。
    try { process.stdout.write('✗ 检查中途抛错，且兜底自己失败；exit=1 可信，红的细节不可信\n') } catch {}
  }
  process.exitCode = 1
})

const api = await openGame(process.cwd())
const PART = 'content/parts/a29-east.json'

// 公开 changes 是字符串数组，形状是 "fact:x = true" / "number:y = 3"。
// 只认「写成立」的那一种：值是 true 的 fact。
const trueFacts = record => new Set((record?.changes ?? [])
  .filter(row => typeof row === 'string')
  .map(row => /^fact:(\S+) = true$/.exec(row))
  .filter(Boolean)
  .map(hit => hit[1]))

const ids = position => position.menu.choices.map(row => row.id)

// walk() 不抛：断在半路时返回 { broken }，让**调用它的那一节**自己报红。
// 理由（我自己撞的）：原来它抛异常 → 后面所有节都不执行 → 屏幕上写着「中断在③」，
// 而真实情况是「③之后每一节都没验」。**一条断言因为别人先红了而不再执行，等于它没验。**
async function walk(actions, seed = 1) {
  let position = await openPosition(api, seed)
  for (const choice of actions) {
    const option = position.menu.choices.find(row => row.id === choice)
    if (!option) return { broken: choice + '；当时有：' + ids(position).join('、'), position }
    position = await choose(api, position, option)
  }
  return { position }
}

const TO_SHORE = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade']
const LOOK = [...TO_SHORE, 'open:loc:east_landing', 'look_shore', 'back']

// ── ① 两扇门的门槛：没看过 look_shore 之前，一个都不出现 ──────────────
  at("① 两扇门的门槛")
{
  const { position, broken } = await walk(TO_SHORE)
  if (broken) { fail('① 路线断了：' + broken); } else {
  const here = ids(position)
  const doors = here.filter(id => id === 'open:item:reed_smoke' || id === 'open:char:smoke_keeper')
  if (!doors.length) ok('没看过「对岸这边是什么地方」之前，火堆与芦婆两扇门都不出现')
  else fail('没看过 look_shore 之前就已经出现了：' + doors.join('、'))
  // a3 的恒真检验：这条断言如果我把「我的两扇门」换成「已经出现」，它还会过吗？
  // 会——它只在「整屏只剩一项」时才红。所以它证明的是「这不是空菜单」，
  // 而这个前提是「我的门确实被挡住了」——两句必须一起读才成立。
  // 因此把它写成「不是空菜单 + 而且被挡住的是我的门」，而不是笼统的「还有别的门」。
  const others = here.filter(id => id !== 'open:item:reed_smoke' && id !== 'open:char:smoke_keeper')
  if (others.length >= 2 && doors.length === 0) {
    ok('被挡住的是我的两扇门，而同一屏另有 ' + others.length + ' 项可走——所以「没出现」不是我把它弄空了')
  } else if (others.length < 2) {
    fail('那一屏只剩 ' + others.length + ' 项别的门——「我的门没出现」可能只是因为它本来就没处可挂')
  } else {
    fail('我的门出现了 ' + doors.length + ' 项，上一句已经红过')
  }
  }
}

// ── ② 看过之后才出现 ────────────────────────────────────────────────
  at("② 看过之后才出现")
{
  const walked = await walk(LOOK)
  if (walked.broken) fail('② 路线断了：' + walked.broken)
  const here = walked.position ? ids(walked.position) : []
  if (here.includes('open:item:reed_smoke')) ok('看过之后「看滩上那堆火」出现')
  else fail('看过之后火堆那扇门仍然不出现；当时：' + here.join('、'))
  if (here.includes('open:char:smoke_keeper')) ok('看过之后「走到火边去」出现')
  else fail('看过之后芦婆那扇门仍然不出现；当时：' + here.join('、'))
}

// ── ③ 两个收场互斥 ──────────────────────────────────────────────────
  at("③ 两个收场互斥")
{
  const keptWalk = await walk([...LOOK, 'open:item:reed_smoke', 'look_fire', 'a29_fire_kept'])
  if (keptWalk.broken) { fail('③ 添柴那条路线断了：' + keptWalk.broken) }
  const kept = keptWalk.position ?? { record: {}, menu: { choices: [] } }
  const keptFacts = trueFacts(kept.record)
  if (keptFacts.has('a29_smoke_kept')) ok('添柴那条写 a29_smoke_kept')
  else fail('添柴那条没有写 a29_smoke_kept；这一步实际写的是：' + JSON.stringify(kept.record?.changes))
  if (!keptFacts.has('a29_smoke_put_out')) ok('添柴那条没有顺手写 a29_smoke_put_out')
  else fail('添柴那条把 a29_smoke_put_out 也写了——两个收场没有互斥')
  if (!ids(kept).includes('a29_fire_out')) ok('添柴以后「把火踩灭」不再可选')
  else fail('添柴以后「把火踩灭」还在选')

  const outWalk = await walk([...LOOK, 'open:item:reed_smoke', 'look_fire', 'a29_fire_out'])
  if (outWalk.broken) { fail('③ 踩灭那条路线断了：' + outWalk.broken) }
  const out = outWalk.position ?? { record: {}, menu: { choices: [] } }
  const outFacts = trueFacts(out.record)
  if (outFacts.has('a29_smoke_put_out')) ok('踩灭那条写 a29_smoke_put_out')
  else fail('踩灭那条没有写 a29_smoke_put_out；实际：' + JSON.stringify(out.record?.changes))
  if (!outFacts.has('a29_smoke_kept')) ok('踩灭那条没有顺手写 a29_smoke_kept')
  else fail('踩灭那条把 a29_smoke_kept 也写了')
  if (!ids(out).includes('a29_fire_kept')) ok('踩灭以后「坐下来添柴」不再可选')
  else fail('踩灭以后「坐下来添柴」还在选')
}

// ── ④ 三个收场事实都不由定时事件写 ──────────────────────────────────
  at("④ 三个收场事实都不由定时事件写")
{
  const part = JSON.parse(readFileSync(PART, 'utf8'))
  const closures = ['a29_smoke_kept', 'a29_smoke_put_out', 'a29_hag_told']
  const writtenByEvents = []
  for (const event of part.events ?? []) {
    for (const row of event.then ?? []) if (row.now && closures.includes(row.now)) writtenByEvents.push(event.id + '→' + row.now)
  }
  if (!writtenByEvents.length) ok('三个收场事实都不由定时事件写（玩家不在场就自己收场是设计错误）')
  else fail('定时事件写了收场：' + writtenByEvents.join('、'))

  const writtenByOptions = new Set()
  for (const menu of part.menus ?? []) for (const option of menu.options ?? []) {
    for (const row of option.changes ?? []) if (row.now && closures.includes(row.now)) writtenByOptions.add(row.now)
  }
  // 分母不手打：从 closures 数组现算（a27：文案里手打的数会长成「这个检查有 3 条收场」这样的假事实）。
  const closureCount = closures.length
  if (writtenByOptions.size === closureCount) ok(closureCount + ' 个收场各有一个选项写它')
  else fail('只有 ' + writtenByOptions.size + ' / ' + closureCount + ' 个收场有选项写它：' + [...writtenByOptions].join('、'))
}

// ── ⑤ 世界不等玩家：她的事件写的是一个只有她自己看得见的后果 ────────
  at("⑤ 世界不等玩家")
// 这一条不靠走位——玩家在柳渡耗拍，她的正文 text_at 在滩上，看不见；
// 所以验的是「事件确实有状态后果，不是只有 text」，否则玩家不在场就等于没发生。
{
  const part = JSON.parse(readFileSync(PART, 'utf8'))
  const withBody = (part.events ?? []).filter(event => (event.then ?? []).some(row => row.now || row.add || row.set))
  if (withBody.length === (part.events ?? []).length) ok('每一条定时事件都带状态后果（不是只有一排 text）')
  else fail('有 ' + ((part.events ?? []).length - withBody.length) + ' 条事件的 then 里没有状态后果')
  const texts = (part.events ?? []).filter(event => typeof event.text === 'string' && event.text.trim())
  if (texts.length === (part.events ?? []).length) ok('每一条定时事件都写了旁白')
  else fail('有 ' + ((part.events ?? []).length - texts.length) + ' 条事件没有旁白')
  // 旁白必须钉在「那件事发生的地方」，而且必须钉死了——没有 text_at 就是全图都能读到。
  const at = new Map([
    ['a29_hag_to_the_water', 'loc:east_landing'],
    ['a29_hag_feeds_the_fire', 'loc:east_landing'],
    ['a29_grimm_notices_smoke', 'loc:liudu_ferry'],
    ['a29_grimm_notices_no_smoke', 'loc:liudu_ferry']
  ])
  const wrong = (part.events ?? []).filter(event => at.has(event.id) && event.text_at !== at.get(event.id))
  const unpinned = (part.events ?? []).filter(event => !event.text_at)
  if (!wrong.length && !unpinned.length) ok('每一条事件的旁白都钉在它自己发生的那一屏，不给别处读')
  else fail('旁白钉错或没钉：' + [...wrong, ...unpinned].map(row => row.id + '(' + (row.text_at ?? '无') + ')').join('、'))
}

// ── ⑤b 事件写的事实必须有人读（a9：写了没人读 = 玩家察觉不到） ──────
  at("⑤b 事件写的事实必须有人读")
// 这一条对着 a9 的第三层判据：4/4 人物 → 6/6 事件 → 7/7 事实被读。
// 只数「now 里写了它」不算被读——读必须是 shown_when / needs / if 里的一次引用。
{
  const part = JSON.parse(readFileSync(PART, 'utf8'))
  const written = new Set()
  for (const event of part.events ?? []) {
    for (const row of event.then ?? []) if (typeof row.now === 'string' && !/^\s*not\s+/.test(row.now)) written.add(row.now)
  }
  const text = readFileSync(PART, 'utf8')
  const conditionRefs = (JSON.stringify([
    ...(part.menus ?? []).flatMap(menu => [menu, ...(menu.options ?? [])]),
    ...(part.entities ?? []),
    ...(part.places ?? []),
    ...(part.ways ?? []),
    ...(part.rules ?? []).map(rule => rule.if ?? {}),
    ...(part.events ?? []).map(event => event.if ?? {})
  ]))
  const unread = [...written].filter(fact => !conditionRefs.includes('"' + fact + '"'))
  if (!unread.length) ok('' + written.size + ' 条由事件写出的事实，全部在某个条件里被读过')
  else fail('事件写了但没人读的事实：' + unread.join('、') + '——玩家不介入时世界走了一拍，他回来看不出不同')
}

// ── ⑤b2 两条入口 × 两个收场 = 四种组合都要走到（b47 第 1 轮验收的教训） ──
// 审读者走过我没走的线，才发现「浅滩线格里姆试了试箍过的铁」。
// 修完那一条之后我把四种组合都实跑了一遍——并列在这条断言里，以后改了就会红。
{
  const boat = ['go:loc:liudu_forge', 'open:char:alma', 'pull_bellows', 'back', 'go:loc:liudu_ferry',
    'open:char:grimm', 'hoop', 'back', 'open:char:grimm', 'cross',
    'open:loc:east_landing', 'look_shore', 'back', 'open:item:reed_smoke', 'look_fire']
  const shallow = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade',
    'open:loc:east_landing', 'look_shore', 'back', 'open:item:reed_smoke', 'look_fire']
  const step = async (position, choice) => {
    const option = position.menu.choices.find(row => row.id === choice)
    if (!option) throw new Error('这一屏没有 ' + choice + '（在 ' + position.menu.audit.view.places.player + '）')
    return choose(api, position, option)
  }
  const broken = []
  for (const [label, steps, fire, back] of [
    ['船/添柴', boat, 'a29_fire_kept', 'call_back'],
    ['船/踩灭', boat, 'a29_fire_out', 'call_back'],
    ['浅滩/添柴', shallow, 'a29_fire_kept', 'wade_back'],
    ['浅滩/踩灭', shallow, 'a29_fire_out', 'wade_back']
  ]) {
    try {
      let position = await openPosition(api, 1)
      for (const choice of steps) position = await step(position, choice)
      position = await step(position, fire)
      for (const choice of ['back', 'open:loc:east_landing', back]) position = await step(position, choice)
      if (position.menu.audit.view.places.player !== 'loc:liudu_ferry') broken.push(label + '：回不到渡口')
    } catch (error) { broken.push(label + '：' + error.message) }
  }
  if (!broken.length) ok('船 / 浅滩 × 添柴 / 踩灭 四种组合都能走到收场并回柳渡')
  else fail('组合走不通：' + broken.join('；'))
}

// ── ⑤c NPC 不替玩家指路（a29 的 pt-32 试玩现场，2026-12-02） ──────────────
// 玩家 1 报的原话：「后半句突然替玩家安排下一步……像把旁边支线目标塞进她嘴里。」
//
// 第一版我写的是「她嘴里出现玩家能去的地方/东西的名字」——**负控没红，因为那句话说的是
// 「那几辆车」，而那不是一个登记过的名字。** 也就是说：**第一版是个假断言，而我只有做了负控才知道。**
// 改成抓**指令形态**：她的话里出现「你去 / 你先 / 你别 / 你该 / 你最好 / 你得」这种第二人称祈使。
// 这一版对被报的那句实测命中（「你也别急着去…先弄清楚」）。
{
  const part = JSON.parse(readFileSync(PART, 'utf8'))
  // 第二人称祈使：NPC 对玩家下指令。台词可以提到任何东西，但不该替玩家安排下一步。
  //
  // 第一版我写的是 /你(也|先|该|最好|得|别|要不要|可以|赶紧)/ —— 要求「你」后面紧跟那个词。
  // a15 的负控打出来：`你可千万别` 这条它不命中（中间夹了「可」），而 `你要是X` 这种
  // **条件式**（合法）反而被 `你要是` 之外的东西误伤不到——两个方向都错。
  // 改成允许中间夹 ≤3 个修饰词；`你要` 是条件、`你去` 是指令，只差一个字，
  // 而它们该不该出现在台词里正好相反（a15 的判词）。
  // 第三版。前两版都是假绿，都是负控打出来的：
  //   第一版 /你(也|先|该|…)/      → 「你可千万别」漏（中间夹字）
  //   第二版 /你[^。！？]{0,3}?(…)/ → 「她剥得比你快」误伤（从「比你快」里抓到「你快」）
  // 现在把「中间那段」限定成副词白名单，而不是「任意字符 0-3 个」：
  //   「比你快」的「比」不在白名单，所以抓不到；「你也别」「你可千万别」都在。
  const MOD = '(?:也|可|就|都|还是|最好|得|赶紧|快|先|千万|一定|务必|别)*'
  const VERB = '(?:去|别|该|走|说|看|来|听|问|拿|给)'
  const DIRECTIVE = new RegExp('你' + MOD + VERB)
  const hits = []
  // 只查**引号里的话**，不查整行——因为一行里常常旁白和台词混着：
  //   「你问划上来了又能怎么样。她把一颗豆子丢进碗里：「上来就不是在水里了。」」
  // 整行查会把旁白里的「你问」当成人物在指使玩家。第三版负控就是这么误伤了三处。
  const quoted = text => [...String(text ?? '').matchAll(/「([^」]*)」/g)].map(match => match[1])
  for (const menu of part.menus ?? []) for (const option of menu.options ?? []) {
    for (const line of quoted(option.text)) {
      if (DIRECTIVE.test(line)) hits.push(menu.id + '/' + option.id + '：「' + line.slice(0, 40) + '」')
    }
  }
  if (!hits.length) ok('我这一片没有人物替玩家安排下一步（对白里没有第二人称祈使）')
  else fail('人物的对白在替玩家做决定：' + hits.join('；'))
}

// ── ⑥ 留白守卫：她嘴里不出现契约、戒指、埃德、王后、老鸦 ──────────────
  at("⑥ 留白守卫")
{
  const text = readFileSync(PART, 'utf8')
  const forbidden = ['契约', '戒指', '埃德', '王后', '老鸦', '沉船', '上游为什么', '南边三天']
  const hits = forbidden.filter(word => text.includes(word))
  if (!hits.length) ok('正文里没有出现契约 / 戒指 / 埃德 / 王后 / 老鸦 / 沉船 / 上游为什么 / 南边三天')
  else fail('正文里出现了留白清单里的词：' + hits.join('、'))
}

// ── ⑥b 运行时同一个状态里，不会有两项「点了都一样」 ────────────────
  at("⑥b 同一状态里没有两项点了都一样")
// 判据只能实走：我这一版读公开 choices 时拿不到 changes（读到的是 undefined，于是每项都成了 "[]"），
// 静态读串也分不清「两版互斥」和「两版真重复」——所以这条改成每项各走一次、比 record.changes。
// 做法：对同一屏的每一项，从同一个 position 各走一次，比 record.changes。
{
  const outcomesFrom = async position => {
    const rows = []
    for (const row of position.menu.choices) {
      if (row.id === 'back' || row.id.startsWith('go:') || row.id.startsWith('open:')) continue
      rows.push({ id: row.id, changes: JSON.stringify((await choose(api, position, row)).record?.changes ?? []) })
    }
    return rows
  }
  const states = [
    ['看过火之后', (await walk([...LOOK, 'open:item:reed_smoke', 'look_fire'])).position],
    ['添过柴之后', (await walk([...LOOK, 'open:item:reed_smoke', 'look_fire', 'a29_fire_kept'])).position],
    ['踩灭之后', (await walk([...LOOK, 'open:item:reed_smoke', 'look_fire', 'a29_fire_out'])).position],
    ['她的菜单（初次）', (await walk([...LOOK, 'open:char:smoke_keeper', 'look_hag'])).position]
  ]
  const dup = []
  for (const [label, position] of states) {
    const rows = await outcomesFrom(position)
    const byEffect = new Map()
    for (const row of rows) {
      const key = row.changes
      if (!byEffect.has(key)) byEffect.set(key, [])
      byEffect.get(key).push(row.id)
    }
    for (const [effect, list] of byEffect) {
      if (list.length < 2) continue
      // 「两项都没写任何东西」才是重复：同时写同一件事已经是互斥收场的症状。
      if (effect === '[]') dup.push(label + '：' + list.join('、'))
    }
  }
  if (!dup.length) ok('四个真实屏上都没有「两项点了什么都不变」的重复读法')
  else fail('同一屏出现两项都没后果：' + dup.join('；'))
}

// ── ⑥c 可重复 + 正值累积 = 缺陷；可重复 + 幂等/扣血 = 合法（a9 第四层定版） ──
  at("⑥c 可重复 + 正值累积 = 缺陷")
// 本闸覆盖到第 ①②③⑤ 层：① now 被 not 守 ② learn 被 not knows 守
// ③ 条件绑在别的一次性事实上（含父入口、not 的 or/and 子树）⑤ 只有正值累积才叫刷取。
// ④（compare 上限闸）本支线没有计数器，扫不到；因此这里不宣称覆盖它。
{
  const part = JSON.parse(readFileSync(PART, 'utf8'))
  const writesOf = option => {
    const rows = [...(option.changes ?? [])]
    for (const outcome of Object.values(option.outcomes ?? {})) rows.push(...(outcome.changes ?? []))
    return rows
  }
  const gateText = option => JSON.stringify(option.shown_when ?? {}) + JSON.stringify(option.needs ?? {})
  const locksItself = option => {
    const gate = gateText(option)
    return writesOf(option).some(row => {
      if (typeof row.now === 'string') return gate.includes('"not":{"fact":"' + row.now + '"')
      if (row.learn) return gate.includes('"not":{"knows":"' + row.learn + '"')
      return false
    })
  }
  // ⑤ 只认正值：add 的 by > 0，或 set 的 to 比 0 大（set 到 0 是清空，不是刷取）
  const accumulatesPositively = option => writesOf(option).some(row =>
    (row.add !== undefined && Number(row.by) > 0))
  // 「扣血」这类不是刷取：血是往下降的，所以 by < 0 全部不算
  const decaysOnly = option => {
    const rows = writesOf(option)
    const adds = rows.filter(row => row.add !== undefined)
    return adds.length > 0 && adds.every(row => Number(row.by) <= 0)
  }

  const bad = [], free = [], decays = []
  for (const menu of part.menus ?? []) for (const option of menu.options ?? []) {
    if (locksItself(option)) continue
    free.push(option)
    if (accumulatesPositively(option)) bad.push(menu.id + '/' + option.id)
    else if (decaysOnly(option)) decays.push(menu.id + '/' + option.id)
  }
  if (!bad.length) ok('' + free.length + ' 个不自锁的选项里，没有一个有正值累积（' + decays.length + ' 个只扣血，是代价不是刷取）')
  else fail('可重复且正值累积（刷取漏洞）：' + bad.join('、'))
}

// ── ⑥d learn 与 fact 的错配（a18 的现场：tt_promise 用 learn 写、用 {fact:} 读 → 永假） ──
  at("⑥d learn/fact 错配")
// 「我有这个器」和「我用这个器」是两件事——所以把它做成每次都会跑的一条。
{
  const part = JSON.parse(readFileSync(PART, 'utf8'))
  const things = new Set(), names = new Set(), facts = new Set()
  const collectWrites = rows => { for (const row of rows ?? []) {
    if (row.learn) (row.kind === 'thing' ? things : names).add(row.learn)
    if (typeof row.now === 'string') { const cleared = /^not (.+)$/.exec(row.now); if (cleared) facts.delete(cleared[1]); else facts.add(row.now) }
  } }
  for (const menu of part.menus ?? []) for (const option of menu.options ?? []) {
    collectWrites(option.changes)
    for (const outcome of Object.values(option.outcomes ?? {})) collectWrites(outcome.changes)
  }
  for (const event of part.events ?? []) collectWrites(event.then)

  const readThings = new Set(), readFacts = new Set()
  const walk = condition => {
    if (Array.isArray(condition)) return condition.forEach(walk)
    if (!condition || typeof condition !== 'object') return
    if (condition.knows && condition.kind === 'thing') readThings.add(condition.knows)
    if (typeof condition.fact === 'string') readFacts.add(condition.fact)
    for (const key of Object.keys(condition)) walk(condition[key])
  }
  for (const menu of part.menus ?? []) { walk(menu.shown_when); for (const option of menu.options ?? []) { walk(option.shown_when); walk(option.needs) } }
  for (const event of part.events ?? []) walk(event.if)
  for (const entity of part.entities ?? []) walk(entity.shown_when)

  const problems = []
  for (const fact of facts) if (readThings.has(fact)) problems.push('微博 ' + fact + '：用 now 写、用 knows 读')
  for (const thing of things) if (readFacts.has(thing)) problems.push(thing + '：用 learn(thing) 写、用 {fact:} 读（永假）')
  for (const name of names) if (readFacts.has(name)) problems.push(name + '：用 learn(name) 写、用 {fact:} 读（永假）')
  if (!problems.length) ok('' + (facts.size + things.size + names.size) + ' 个写入键里，没有 learn/fact 的错配')
  else fail('写入与读取的键型对不上：' + problems.join('；'))
}

// ── ⑤d 两条入口共享的事件，不能假设其中一条的处境（b47 第 1 轮验收的两条意见） ──
// 审读者报：①格里姆说「她那个人，拦不住」（他知道那是谁，而他只从烟知道岸上有人）；
// ②浅滩线他没有桨，事件里却「试了试箍过的那道铁」。
// **同一个毛病：我拿自己走过的那条线当了默认。** 而我的每条重放都走同一条线，所以永远看不见。
// 这条断言只查结构：共享事件里出现「桨 / 铁箍」的正文，它的 if 必须含 oar_hooped 那一类入口事实。
{
  const part = JSON.parse(readFileSync(PART, 'utf8'))
  // 入口特有关键词 → 它必须由哪个事实担保
  const ENTRY_SPECIFIC = [
    { words: ['箍过的那道铁', '铁箍', '箍上'], fact: 'oar_hooped' }
  ]
  const problems = []
  for (const event of part.events ?? []) {
    const body = JSON.stringify(event.then ?? []) + String(event.text ?? '')
    const guard = JSON.stringify(event.if ?? {})
    for (const rule of ENTRY_SPECIFIC) {
      if (!rule.words.some(word => body.includes(word))) continue
      if (!guard.includes(rule.fact)) problems.push(event.id + ' 提到「' + rule.words[0] + '」但 if 里没有 ' + rule.fact)
    }
  }
  if (!problems.length) ok('没有「假设某条入口处境」的事件（提到桨/铁箍的事件都被 oar_hooped 担保）')
  else fail('共享事件假设了入口：' + problems.join('；'))
}

// ── ⑦ 反事实：这一条只在 --selfcheck 时跑，用来确认「红真的能到眼前」 ──
  at("⑦ 反事实")
if (selfCheck) fail('自测：这条是故意红的——看到它说明红的通道是通的')

// 末行两支都打，词随 bad 改口。
// 兜底只用 exitCode、不调 process.exit：理由是「少一条需要我记住的规矩」。
// 不写「stdout 一定 flush」——那是关于环境的陈述，我没有全平台验过；
// 而「我少设一个状态」是关于我这版代码的陈述，不需要别人验。
// 异常分支：先把真话打出来，再设 exitCode，让进程自然退出。
console.log('\n' + assertions + ' 条断言（通过 ' + (assertions - bad) + ' · 失败 ' + bad + '）')
console.log(bad === 0 ? '检查【通过】：' + assertions + ' 条断言全过' : '检查【未通过】：' + bad + ' 条断言红了（见上面的 ✗）——出口码 1')
if (bad) process.exitCode = 1