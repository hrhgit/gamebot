/*
 * 核实「静湖」这条线：戒指取走（ring_taken）与答应不动（ring_left）是两个互斥的选择；
 * 小禾的名字要靠发带、她自己的话和守湖人的话拼起来；
 * 布兰在没有任何线索时不肯说，只在玩家把湖畔或年志的事摆到他面前时才开口。
 */
import assert from 'node:assert/strict'
import { readFileSync, readFileSync as readPart } from 'node:fs'

// a9 ①：失败时也要有一句总结——否则读者看到的是「这一行没出现」，而不是「他失败了」。
// 用 exit 事件保证任何退出路径（含 assert 抛出的未捕获异常）都打这一句。
process.on('exit', code => { if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / AssertionError 是真的，别把这一屏读成通过') })
// 兜底之外的兜底：exit 事件在未捕获异常时会跑（实测三条路都跑），但如果哪天默认行为变了，uncaughtException 是更早的一站。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 置失败 + 退出。否则崩溃会变成 exit 0。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 退出。
// 而栈要用 fs.writeSync 同步写——console.error 后紧跟 process.exit 会把缓冲丢掉（实测）。
process.on('uncaughtException', error => {
  // a9 ⑦：两句话合成一次写入——stderr 和 stdout 是两条流，各自的顺序有保证、它们之间的顺序没有。
  // 一次 writeSync 内部不会被打断，所以读者看到的顺序就是这里写的顺序。
  try {
    const stack = error && error.stack ? String(error.stack) : String(error)
    // a21 ③：栈是线索，位置是现状——把第一处 at …:行:列 单独拎出来放在最前。
    const where = (stack.match(/\(?([^()\s]+:\d+:\d+)\)?/) ?? [])[1]
    writeSync(2, '✗ 抛错位置：' + (where ?? '（栈里取不到行号）') + '\n'
      + stack + '\n'
      + '✗ 上面这一处抛错之后的节全部没有执行——不是它们通过了，是这一支在抛错处就结束了。\n')
  } catch {}
  process.exitCode = 1  // 让进程自然退出：没有「早退」这个状态
})

// 自锚：写在开头（截断砍的是尾部）。它自己盯着自己——余量涨到最小节那么大时报出建议值，不用人调。
// 【职责只有一条】护「本检查文件自己」的行数形状：低于下限 = 被截断；余量 >= 最小节 = 阈值过期。
// 【它不护内容文件】分件被截断的闸是引擎载入那一刻的 JSON.parse。2026-12-02 抽验：把 a3-bank.json
// 截掉 30% -> 先响的是「公开接口拒绝 new · 不是合法 JSON」，我这 15 支自锚一支都没响。
{
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = source.split('\n')
  const own = rows.length
  const floor = 214
  // 最小的一节有多少行（按 // 一、二、三… 分节标题的间距自己算）
  const marks = []
  rows.forEach((row, i) => { if (/^\/\/ [一二三四五六七八九十]/.test(row.trim())) marks.push(i) })
  const gaps = marks.slice(1).map((row, i) => row - marks[i])
  // a11：标题紧挨标题的是排版，不是节——只算「真的有正文」的那一段（间隙 ≥ 3 行）
  const real = gaps.filter(n => n >= 3)
  // a8：真删掉一整节只少 (间距 − 1) 行（切片边界落在下一个标题上），所以最小可删行数要减 1
  const minGap = real.length ? Math.min(...real) - 1 : 0
  // a18：行数 < 下限有两种真因（真截断 / 下限被调高），按差得多少分开说。
  if (own < floor) {
    const shortfall = floor - own
    const why = (minGap > 0 && shortfall <= minGap)
      ? '更可能是下限过期（差得比最小的一节还少）——把下限调到 ' + own + ' 附近'
      : '文件可能被截断（差得超过最小的一节）——先恢复内容，再谈下限'
    throw new Error('自锚：本文件只剩 ' + own + ' 行（下限 ' + floor + '）——' + why)
  }
  const margin = own - floor
  if (minGap && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' ≥ 最小的一节 ' + minGap + '。说明文件比阈值长了 ' + margin + ' 行以上，而判据要求余量小于 ' + minGap + '。')
    console.error('  解一（默认）：把下限提到 ' + (own - minGap + 1) + ' 行；')
    console.error('  解二：若刚删过一节、或本次就是要缩短文件，那下限保持不动，但必须写明「为什么余量可以 ≥ 最小节」。')
    throw new Error('自锚失效')  // 抛而不早退：stdout 不会丢，且这一支真的停住
  }
}
import { openGame, openRegistered, choose } from './kit/index.mjs'
import { writeSync } from 'node:fs'




const api = await openGame()
const view = position => position.menu.audit.view
const pick = (position, id) => {
  const option = position.menu.choices.find(row => row.id === id)
  assert.ok(option, `找不到选项 ${id}：${position.menu.choices.map(row => row.id).join('、')}`)
  return option
}
const go = async (position, ids) => {
  for (const id of ids) position = await choose(api, position, pick(position, id))
  return position
}
const leaveMenu = async position => {
  while (position.menu.choices.some(row => row.id === 'back')) position = await choose(api, position, pick(position, 'back'))
  return position
}

// 一、把戒指收进怀里
let taken = (await openRegistered(api, 'lake')).position
assert.equal(view(taken).places.player, 'loc:lake_stones', '入口应在石滩')
taken = await go(taken, ['go:loc:lake_hut', 'open:item:ring', 'look', 'take_ring'])
assert.ok(view(taken).facts.includes('ring_taken'), '拿走戒指应写入收场 ring_taken')
assert.equal(view(taken).holders['item:ring'], 'player', '戒指应在玩家手上')
// a8：`closures` 是归属表不是约束表——这条判的是「这一局的两个事实不能并存」，不借用「收场互斥」的语境
assert.ok(!view(taken).facts.includes('ring_left'), '拿走了戒指这一局，不该同时记着「答应不动」')

// 二、答应他不动那枚戒指
let left = (await openRegistered(api, 'lake')).position
left = await go(left, ['go:loc:lake_hut', 'open:item:ring', 'look', 'back', 'open:char:laoya', 'talk', 'ask_ring', 'leave_ring'])
assert.ok(view(left).facts.includes('ring_left'), '答应不动应写入收场 ring_left')
// a17 + a8：写「不相等」类断言时，同时写一条「两边都存在」的闸——
// 前者判内容，后者判「前者有没有在工作」。
assert.ok('item:ring' in (view(left).places ?? {}), '恒真闸：places 里必须有 item:ring，否则下面那条等于没写')
assert.ok('item:ring' in (view(taken).holders ?? {}), '恒真闸：holders 里必须有 item:ring，否则下面那条等于没写')
assert.equal(view(left).places['item:ring'], 'loc:lake_hut', '答应不动以后，戒指应还在守湖人屋里')
assert.equal(view(taken).places['item:ring'], 'loc:lake_hut', '拿走以后 places 里它仍记着原来的地方（去处看 holders）')
assert.equal(view(taken).holders['item:ring'], 'player', '拿走以后戒指应在玩家手上（这一条两侧都有值）')
left = await go(left, ['back', 'back', 'open:item:ring'])
assert.ok(!left.menu.choices.some(row => row.id === 'take_ring'), '答应过不动，就不该还能把戒指拿走')

// 二·五、客栈那一版的第四问（问她愿不愿意回去）：要问过爹那一问才出现、问过就收、回话不许重复上一问
{
  // 走 a3-name 里那条已经验过的路：name 起点 → take_girl → 回北岸 → 进客栈 → 找她
  let inn = (await openRegistered(api, 'name')).position
  inn = await go(inn, ['take_girl', 'go:loc:lake_north', 'way_lake_west', 'open:loc:east_landing', 'wade_back',
    'go:loc:liudu_inn', 'open:char:girl', 'talk_dry'])
  assert.ok(inn.menu.choices.some(row => row.id === 'chat_dry_father'), '客栈那一版该能问她爹（先确认这一格是对的）')
  assert.ok(!inn.menu.choices.some(row => row.id === 'chat_dry_leave'), '还没问过她爹那一问时，这一问不该出现（第三向）')
  inn = await choose(api, inn, pick(inn, 'chat_dry_father'))
  const fatherSaid = (inn.record?.replies ?? []).map(row => row.text).join('')
  assert.ok(fatherSaid.length > 0, '没读到她那句关于爹的回话（先确认这一拍真的有人开口）')
  assert.ok(inn.menu.choices.some(row => row.id === 'chat_dry_leave'), '问过爹以后，该能问她愿不愿意回去（该在的一条）')
  inn = await choose(api, inn, pick(inn, 'chat_dry_leave'))
  const leaveSaid = (inn.record?.replies ?? []).map(row => row.text).join('')
  assert.ok(leaveSaid.length > 0, '没读到她的回话（先确认这一拍真的有人开口）')
  assert.notEqual(leaveSaid, fatherSaid, '这一问不许把她上一问说过的话再说一遍')
  assert.match(leaveSaid, /该回去等|这儿等/, '她该把「回去等还是在这儿等」这件事交回给玩家')
  assert.ok(!inn.menu.choices.some(row => row.id === 'chat_dry_leave'), '问过一次就该收起')
}
// 三、小禾的名字：发带半个字、她自己的话、守湖人的话
let name = (await openRegistered(api, 'lake')).position
name = await go(name, ['open:item:hairband', 'look', 'back', 'open:char:girl', 'talk', 'ask_name'])
assert.ok(view(name).knownThings.includes('name_second'), '她应说出第二个字要等爹叫')
name = await go(name, ['back', 'back', 'go:loc:lake_hut', 'open:char:laoya', 'talk', 'ask_lake', 'show_band'])
assert.ok(view(name).knownThings.includes('girl_name'), '守湖人应叫出小禾')
name = await go(name, ['back', 'back', 'go:loc:lake_stones', 'open:char:girl', 'talk', 'call_name'])
assert.ok(view(name).facts.includes('girl_called'), '叫出名字以后她应回过头来')

// 四、布兰没有线索时不开口
const fresh = await api.opening(1)
let state = fresh.state
const step = async id => {
  const menu = await api.choices(state)
  const option = menu.choices.find(row => row.id === id)
  assert.ok(option, `布兰这一路找不到选项 ${id}`)
  state = (await api.choose(state, option)).state
}
for (const id of ['open:item:notice', 'read', 'back', 'go:loc:liudu_chapel', 'open:char:bran', 'talk']) await step(id)
const quiet = await api.choices(state)
assert.ok(quiet.choices.some(row => row.id === 'tell_village'), '应该能把村里的事说给他听')
await step('tell_village')
const stillQuiet = await api.choices(state)
assert.ok(!stillQuiet.choices.some(row => row.id === 'ask_king'), '手里没有湖畔或年志的线索时，他不该说出旧约')

// 五、戒指拿走了，他第四十拍会自己走到水线边；戒指留着，他留在屋里
const waitToForty = async position => {
  position = await leaveMenu(position)
  let ticks = 0
  for (let step = 0; step < 40; step++) {
    const choices = position.menu.choices
    const door = choices.find(row => row.id === 'go:loc:lake_stones') ?? choices.find(row => row.id === 'go:loc:lake_north')
    if (!door) break
    position = await choose(api, position, door)
    ticks++
  }
  // a18 ⑤：先断言「我真的走了」——0 步时后面所有「他该已经走到」的报错都不指向真因
  assert.ok(ticks > 0, `这一段没走动（${ticks} 步）——后面「他应走到水线边」的报错不指向真因`)
  return position
}
const takenLater = await waitToForty(taken)
assert.equal(view(takenLater).places['char:laoya'], 'loc:lake_stones', '戒指拿走以后，他应自己走到水线边上')
const leftLater = await waitToForty(left)
assert.equal(view(leftLater).places['char:laoya'], 'loc:lake_hut', '戒指留着，他就还留在屋里')

// 六、布兰说完旧约，主线从「查原因」进「了结」
const mainline = [
  ['open:item:notice', undefined], ['read', undefined], ['back', undefined],
  ['open:char:tidy', undefined], ['talk', undefined], ['ask_notice', undefined], ['back', undefined], ['back', undefined],
  ['go:loc:liudu_ferry', undefined], ['open:char:grimm', undefined], ['talk', undefined], ['ask_stopped', undefined], ['back', undefined], ['back', undefined],
  ['go:loc:liudu_forge', undefined], ['open:char:alma', undefined], ['ask_son', undefined], ['promise_son', undefined], ['back', undefined],
  ['go:loc:liudu_ferry', undefined], ['open:char:grimm', undefined], ['hoop', undefined], ['cross', undefined],
  ['way_lake_east', undefined], ['go:loc:lake_flat', undefined], ['open:loc:lake_flat', undefined], ['look_flat', undefined], ['back', undefined],
  ['go:loc:lake_north', undefined], ['way_lake_west', undefined], ['open:loc:east_landing', undefined], ['call_back', undefined],
  ['go:loc:liudu_chapel', undefined], ['open:char:bran', undefined], ['talk', undefined], ['tell_village', undefined], ['ask_king', undefined], ['ask_undo', undefined]
]
let main = (await api.opening(1)).state
for (const [id] of mainline) {
  const menu = await api.choices(main)
  const option = menu.choices.find(row => row.id === id)
  assert.ok(option, `布兰主线走查：${id} 不可选（${menu.choices.map(row => row.id).join('、')}）`)
  main = (await api.choose(main, option)).state
}
const mainView = (await api.choices(main))
assert.equal(mainView.position.stage.id, 'ending', '布兰说完旧约以后，主线应进「了结」')
assert.ok(mainView.audit.view.knownThings.includes('kings_sleep'), '应学到 kings_sleep')
assert.ok(mainView.audit.view.knownThings.includes('undo_hint'), '应知道该怎么还')

// 七、从静湖回来，小蒂把那个包袱拿出来
let bundle = (await openRegistered(api, 'lake')).position
bundle = await go(bundle, ['go:loc:lake_hut', 'open:item:ring', 'take_ring', 'back'])
bundle = await go(bundle, ['go:loc:lake_north', 'way_lake_west', 'open:loc:east_landing', 'wade_back', 'go:loc:liudu_gate', 'open:char:tidy', 'talk', 'ask_bundle'])
assert.ok(view(bundle).facts.includes('tidy_bundle'), '从静湖回来以后，小蒂应把包袱拿出来')
bundle = await go(bundle, ['back', 'back', 'open:item:mothers_bundle', 'look'])
assert.equal(bundle.menu.mode, 'menu', '包袱应可以查看')


// 木屋墙角那堆旧东西：只写观察、可复用的痕迹；看过一次就收起
let hutPile = (await openRegistered(api, 'lake')).position
hutPile = await go(hutPile, ['go:loc:lake_hut', 'open:loc:lake_hut'])
assert.ok(hutPile.menu.choices.some(row => row.id === 'look_pile'), '木屋里该能细看墙角那堆旧东西（该在的一条）')
const pileRead = await go(hutPile, ['look_pile'])
assert.ok(view(pileRead).knownThings.includes('hut_pile'), '看过以后应记下 hut_pile')
assert.ok(!pileRead.menu.choices.some(row => row.id === 'look_pile'), '看过一次就该收起')
const pileText = (pileRead.record?.text ?? '')
assert.ok(pileText.length > 0, '这一屏是观察项（look_pile），该有正文却没读到')
assert.ok(!/他每天|她每天|一直挂着|一直留着/.test(pileText), '旁白不许替玩家断定这东西挂了多少年、留了多久（只写磨白的印与灰）')

console.log('静湖：戒指的取与不取是两个互斥收场；小禾的名字要靠发带、她的话和守湖人的话拼；布兰没有线索时不肯开口；戒指拿走了他才会走到水线边上；布兰说完旧约，主线从「查原因」进「了结」；从静湖回来，小蒂把柜子里的包袱拿出来。')

// 布兰那句：读过石板的人才听得见；只说「十年」，不把「十天」说出来

const priestText = readPart('content/parts/a3-priest.json', 'utf8')
assert.ok(priestText.includes('上头写的是十年'), '布兰那句应还在')
assert.ok(!priestText.includes('十天'), '布兰那句里不该出现「十天」（那是玩家自己对出来的）')