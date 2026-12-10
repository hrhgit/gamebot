/*
 * a27 · 月升等待：等的时候，玩家能看见「还在等」，还是看见同一句话？
 *
 * 为什么要有这一份（r1-全局 / r2-全局 的第一条）：
 *   两位独立审读者都实走到了静湖平石、都连点了 check_moon——
 *   r1 的原话是「连续 15 次查看月亮只得到未升起提示」，r2 是「十余次重复相同的等待说明；
 *   界面位置始终显示『上路』，没有时辰、行动数或剩余等待提示」。
 *
 * 这一份只证三件「玩家能看见的事」，不证「哪句话写得好」：
 *   ① 连点 check_moon，每一次给玩家的正文都和上一次不同（19 次，19 段不同的话）；
 *   ② 等的时候世界自己在走——期间有别的人离开、别的事发生（changes 里看得到）；
 *   ③ 月升仍落在原来那一下：从石滩走进 menu:ending 的那个状态数过去，第 19 次之后
 *      check_moon 收掉、return_ring 出现；事件表里 at=30 / every=24 / text_at 没有被挪过。
 *
 * 明确不证：那 19 段话读起来好不好、能不能让玩家算出还剩几次（那是玩家的事，不是断言的事）。
 * 也刻意**不**钉任何词：「水线爬到第二道印」这类写法随时会改，钉词只会让人不敢改正文。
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
  writeSync(1, '✗ 月升等待检查未通过（出口码 ' + code + '）：中断在「' + stage + '」，'
    + '已 ok 过 ' + (typeof checked === 'number' ? checked : '?') + ' 条、记了 '
    + (typeof problems === 'object' && problems ? problems.length : '?') + ' 条问题——'
    + '此后各节未执行（不是它们通过了）。上面的抛错是真的，别把这一屏读成通过\n')
}
process.on('exit', code => verdict(code))

reached('① 进平石菜单')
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

// --- 一、从开局走到平石那一夜（与 r1/r2 审读者走过的同一条前缀）
const toEnding = ['go:loc:liudu_ferry', 'open:char:grimm', 'back', 'go:loc:liudu_forge', 'open:char:alma',
  'pull_bellows', 'back', 'go:loc:liudu_ferry', 'open:char:grimm', 'hoop', 'cross',
  'way_lake_east', 'go:loc:lake_hut', 'open:char:laoya', 'talk', 'back', 'back',
  'open:item:ring', 'take_ring', 'back', 'go:loc:lake_flat', 'open:loc:lake_flat', 'the_last_night']
let position = (await openPosition(api, 1))
position = (walked++, (await walk(api, position, toEnding, '石滩上那一夜')).position)
need(!!find(position.menu, 'check_moon'), '走进平石菜单后找不到 check_moon：' + position.menu.choices.map(c => c.id).join(','))
need(!find(position.menu, 'return_ring'), '月还没升，return_ring 就已经出现在菜单里了')
report('走进了 menu:ending，月未升：check_moon 在、return_ring 不在')

// --- 二、连点：每次看到的正文都得是新的
const texts = []
const changes = []
for (let i = 0; i < 40 && find(position.menu, 'check_moon'); i++) {
  position = await choose(api, position, find(position.menu, 'check_moon'))
  texts.push(position.record.text ?? '')
  changes.push(...(position.record.changes ?? []))
}
need(texts.length > 0, '一次 check_moon 都没点成')
const distinct = new Set(texts)
need(distinct.size === texts.length, '连点了 ' + texts.length + ' 次，只有 ' + distinct.size + ' 段不同的正文——又回到「同一句话」了')
ok('连点 ' + texts.length + ' 次，' + distinct.size + ' 段不同的正文')
if (texts.length > 1) {
  for (let i = 1; i < texts.length; i++) {
    if (texts[i] === texts[i - 1]) { need(false, '第 ' + (i + 1) + ' 次和上一次一模一样'); break }
  }
}

// 相邻两次之间必须真的不同（set 已经保证），再钉一次「不是只有首尾不同」
need(new Set(texts.slice(1)).size >= texts.length - 1, '除第一句外仍有重复')

// --- 三、等的不是玩家一个人：期间世界里有人动了、有事发生
const othersMoved = changes.filter(change => typeof change === 'string' && /^place:char:/.test(change) && !change.startsWith('place:char:player'))
need(othersMoved.length > 0, '等月升的这 ' + texts.length + ' 拍里，没有任何别的角色挪过地方——世界没有在等玩家')
ok('等待期间别的角色挪动 ' + othersMoved.length + ' 次（' + [...new Set(othersMoved.map(c => c.split('.')[0]))].slice(0, 4).join('、') + '…）')

// --- 四、月升仍落在原来那一下：第 19 次之后换菜单
need(texts.length === 19, '从石滩走进 menu:ending 数过去，check_moon 可点的次数变成了 ' + texts.length + ' 次（a1 的结构是 at=12…29 共 19 拍；月升的拍数若被挪过，这里会变）')
need(!find(position.menu, 'check_moon'), '月升以后 check_moon 还挂在菜单上')
need(!!find(position.menu, 'return_ring'), '月升以后菜单里没有 return_ring：' + position.menu.choices.map(c => c.id).join(','))
ok('第 ' + texts.length + ' 次之后月升：check_moon 收掉，return_ring 出现')

// --- 五、每一拍那条天色旁白都得真的到场（事件在 at=12…29 各一条，text_at 指着平石）
// 只数「总拍数」不够：一条事件的 at 被挪到 31、另一条被挪到 11，总数不变但中间会空一拍，
// 而空出来的那一拍玩家看到的就只有 check_moon 本身——正是 r2 说的「十余次重复同一句」。
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a1-ending.json', import.meta.url), 'utf8'))
  const alone = part.events.find(row => row.id === 'sky_dusk')
  const skies = part.events.filter(row => row.id.startsWith('sky_') || ['moon_rises'].includes(row.id))
  const at = new Set(skies.map(row => row.at))
  const missing = []
  for (let beat = (alone?.at ?? 10) + 1; beat < 30; beat++) if (!at.has(beat)) missing.push(beat)
  need(missing.length === 0, '第 ' + missing.join('、') + ' 拍没有任何天色事件到场——那一拍的玩家只会看见 check_moon 自己那句')
  need(!!alone && alone.at === 10, 'sky_dusk 不在第 10 拍：' + JSON.stringify(alone?.at))
  if (alone) need(alone.every === 24 && alone.text_at === 'loc:lake_flat', 'sky_dusk 的 every / text_at 被改过')
  ok('第 11～29 拍每一拍都有一条天色旁白在平石到场（' + skies.length + ' 条事件，无空拍）')

  // 同一路线重走一遍，数出来的次数必须一样
  let fresh = await openPosition(api, 1)
  fresh = (await walk(api, fresh, toEnding, '石滩上那一夜（重走核对拍数）')).position
  let before = fresh
  let reached = 0
  for (let i = 0; i < 40 && find(before.menu, 'check_moon'); i++) {
    before = await choose(api, before, find(before.menu, 'check_moon'))
    reached++
  }
  need(reached === texts.length, '同一条路线两次数到的次数不同：' + reached + ' vs ' + texts.length)
  need(!find(before.menu, 'check_moon') && !!find(before.menu, 'return_ring'), '重走那一遍，月升之后菜单不对')
  ok('同一路线重走：仍是 ' + reached + ' 次，月升后 check_moon 收掉')
}

// --- 六、事件结构没被挪：at / every / text_at / then 还是原样
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a1-ending.json', import.meta.url), 'utf8'))
  const events = new Map(part.events.map(row => [row.id, row]))
  const moon = events.get('moon_rises')
  need(!!moon, 'a1-ending.json 里找不到 moon_rises 事件')
  if (moon) {
    need(moon.at === 30, 'moon_rises 的 at 变成了 ' + moon.at + '（原来是 30）')
    need(moon.every === 24, 'moon_rises 的 every 变成了 ' + moon.every)
    need(moon.text_at === 'loc:lake_flat', 'moon_rises 的 text_at 不是 loc:lake_flat')
    need(JSON.stringify(moon.then) === JSON.stringify([{ now: 'moon_rise' }]), 'moon_rises 的 then 被改过：' + JSON.stringify(moon.then))
  }
  const beats = part.events.filter(row => row.id.startsWith('sky_') && row.at < 30)
  need(beats.length === 20, '第 10～29 拍的天色事件只剩 ' + beats.length + ' 条（原 20 条：sky_dusk + 11/12/13/14/15/16/17/18/19/20/21/22/23/24/25/26/27/28/29）')
  const wrong = beats.filter(row => row.every !== 24 || row.text_at !== 'loc:lake_flat' || (row.then ?? []).length !== 0)
  need(wrong.length === 0, '有些天色事件的 every / text_at / then 被改过：' + wrong.map(row => row.id).join('、'))
  const nasty = beats.filter(row => (row.then ?? []).some(effect => effect.now === 'moon_rise'))
  need(nasty.length === 0, '月升被别的天色事件提前写出来了：' + nasty.map(row => row.id).join('、') + '——玩家会看到月升与旁白打架')
  report('事件表：20 条天色事件仍在 at 10～29 / every 24 / text_at 平石，then 全空；moon_rises 仍在 30')
}

// --- 七、同一段正文不能出现在两条天色事件里（复制粘贴的痕迹）
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a1-ending.json', import.meta.url), 'utf8'))
  const beats = part.events.filter(row => row.id.startsWith('sky_'))
  const seen = new Map()
  let dup = 0
  for (const beat of beats) {
    if (!beat.text) continue
    if (seen.has(beat.text)) { dup++; need(false, beat.id + ' 和 ' + seen.get(beat.text) + ' 的正文一字不差') }
    seen.set(beat.text, beat.id)
  }
  if (!dup) ok(beats.length + ' 条天色事件正文两两不同')
  else console.log('（本节有问题，这一条不打（对）——见上面这一节的 ✗）')
}


// --- 八、分布而不是总量：把二十条天色事件的 at 排成序列报哈希
// 为什么加这条（a8 的第三格）：只报「共 20 条、at 落在 10～29」时，
// 「at 12 和 13 对调」这种两个错互相抵消的情形，读数一模一样。
// 序列哈希会变——它不需要解释，只要随「挪动」变。
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a1-ending.json', import.meta.url), 'utf8'))
  const skies = part.events.filter(row => row.id.startsWith('sky_') || row.id === 'moon_rises')
    .sort((a, b) => a.at - b.at)
    .map(row => row.at + ':' + row.id)
  const { createHash } = await import('node:crypto')
  const digest = createHash('sha1').update(skies.join('|')).digest('hex').slice(0, 12)
  const gaps = skies.slice(1).map((row, i) => Number(row.split(':')[0]) - Number(skies[i].split(':')[0]))
  ok('二十条天色事件的拍序指纹 ' + digest + '（间隔 ' + gaps.join(',') + '）')
  need(skies.length === 21, '天色事件序列长度变成 ' + skies.length + '（原 21：sky_dusk + 11～29 + moon_rises）')
  need(gaps.every(gap => gap === 1), '天色事件的拍序不再是连续的一拍一条：间隔 ' + gaps.join(',') + '——有人调过 at 的顺序')
  // 光报哈希不算断言：「对调两个 at」时哈希变了，但没有人拿它跟谁比，检查照样绿。
  // 所以要把「哪一拍是哪一条」钉死——这一列就是 a1 写着的那份拍序，
  // 改它必须是有意的（那时改这一行，并且知道自己在改什么）。
  const order = ['sky_dusk', 'sky_beat_11', 'sky_beat_12', 'sky_beat_13', 'sky_beat_14', 'sky_dark_fall',
    'sky_beat_16', 'sky_beat_17', 'sky_village_sleeps', 'sky_beat_19', 'sky_beat_20', 'sky_lamps_out',
    'sky_beat_22', 'sky_wind_stops', 'sky_beat_24', 'sky_beat_25', 'sky_lightens', 'sky_beat_27',
    'sky_ridge_dark', 'sky_water_moves', 'moon_rises']
  // 这个 EXPECT_ORDER 接在下面那条 need() 上——写在这里是为了「数在哪一行被判」一眼看得出（a8）。
  const actual = skies.map(row => row.split(':')[1])
  const wrongAt = order.map((id, i) => actual[i] === id ? null : '第 ' + (i + 10) + ' 拍该是 ' + id + '，实际是 ' + actual[i]).filter(Boolean)
  need(wrongAt.length === 0, '拍序被换过：' + wrongAt.join('；'))
  if (!wrongAt.length) report('拍序逐条对上：第 10～30 拍依次是 sky_dusk → … → moon_rises，一条不差')
}

reached('② 断言与兜底')
// 断言次数下限（a3 的做法）：只防「某一段整段没跑」，不防「本来写少了一个断言」。
// 文案引用常量本身——门槛改了文案自动跟着改（原来手写「应 >= 10」，改成 99 时它还说 10）。
const MIN_ASSERTIONS = 7
need(checked >= MIN_ASSERTIONS, '断言只跑了 ' + checked + ' 次（应 >= ' + MIN_ASSERTIONS + '）——说明有整段没执行')

// 末行必须两种情况下都出现，而且「通过 / 未通过」这个词要按 problems.length 切——
// 写死的「通过」在失败时也会说通过（a17 今晚的现场：「词是写死的，数是活的，而人读的是词」）。
printedVerdict = true
if (problems.length) {
  for (const problem of problems) console.log('问题：' + problem)
  console.log('a27 月升等待检查未通过：' + problems.length + ' 条问题（走了 ' + walked + ' 条路线 / 断言 ' + checked + ' 条 + 只打印 ' + reported + ' 条）')
  process.exitCode = 1
} else {
  console.log('a27 月升等待检查通过：连点 ' + texts.length + ' 次给玩家 ' + texts.length + ' 段不同的正文，等待期间世界在动，月升仍在第 ' + texts.length + ' 次之后。（走了 ' + walked + ' 条路线 / 断言 ' + checked + ' 条 + 只打印 ' + reported + ' 条——只打印的不算验证）')
}