/*
 * 核实「南街钉死的门」：开门与替她把门钉着是两种由选择造成的收场；
 * 开门要她先信你（交情到 2）；她天黑了去客栈以后，玩家还能把门撬开，
 * 玛尔塔在客栈里对两种收场各说各的。
 */
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { openGame, openRegistered, choose } from './kit/index.mjs'
import { writeSync } from 'node:fs'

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
  const floor = 227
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
const replyOf = position => {
  const said = (position.record.replies ?? []).map(row => row.text).join('\n')
  assert.ok(said.length > 0, '没读到回话（先确认这一拍真的有人开口，再判内容）')
  return said
}
const leaveMenu = async position => {
  while (position.menu.choices.some(row => row.id === 'back')) position = await choose(api, position, pick(position, 'back'))
  return position
}

// 一、她信你以后，当她的面把门打开
let opened = (await openRegistered(api, 'door')).position
opened = await go(opened, ['look', 'back', 'open:char:liu_shen', 'talk', 'ask_door'])
assert.ok(!opened.menu.choices.some(row => row.id === 'ask_open'), '交情还不够时不该能让她开门')
assert.ok(opened.menu.choices.some(row => row.id === 'keep_nailed'), '还没答应过，就该能答应她把门钉着（该在的一条）')
opened = await go(opened, ['ask_boots'])
assert.ok(opened.menu.choices.some(row => row.id === 'ask_open'), '交情到 2 以后，求她开门这一项应当出现（该在的一条）')
opened = await go(opened, ['ask_open'])
assert.ok(opened.menu.choices.some(row => row.id === 'sit'), '她还在门口时，该有门口那句闲聊（该在的一条）')
assert.ok(view(opened).facts.includes('liu_permits'), '交情到 2 以后应能让她答应')
opened = await go(opened, ['back', 'back', 'open:item:door', 'open_door'])
assert.ok(view(opened).facts.includes('door_opened'), '当面开门应写入收场 door_opened')
assert.ok(view(opened).knownThings.includes('son_letter'), '开门应看到桌上那张纸')
assert.equal(view(opened).places['char:liu_shen'], 'loc:liu_room', '开门以后她应进屋坐下')
const inside = await go(opened, ['go:char:liu_shen', 'open:char:liu_shen', 'talk'])
assert.ok(inside.menu.choices.some(row => row.id === 'sit_inside'), '屋里应有屋里的闲聊')
assert.ok(!inside.menu.choices.some(row => row.id === 'sit'), '屋里不该再用门口那句闲聊')
const insideWord = await choose(api, inside, pick(inside, 'ask_inn_word'))
assert.ok(view(insideWord).facts.includes('liu_word_sent'), '开门以后应能替她带句话给玛尔塔')
let word = await leaveMenu(insideWord)
word = await go(word, ['go:loc:liudu_inn', 'open:char:marta', 'talk', 'ask_liu_word'])
assert.match(replyOf(word), /碗筷/, '玛尔塔应说给她留了碗筷')

// 二、答应她：门就这么钉着
let kept = (await openRegistered(api, 'door')).position
kept = await go(kept, ['look', 'back', 'open:char:liu_shen', 'talk', 'ask_door', 'keep_nailed'])
assert.ok(view(kept).facts.includes('door_kept'), '答应她应写入收场 door_kept')
assert.ok(!view(kept).facts.includes('door_opened'), '答应她就不该开门')
assert.ok(!kept.menu.choices.some(row => row.id === 'ask_open'), '答应她以后不该还能让她开门')
assert.ok(!kept.menu.choices.some(row => row.id === 'keep_nailed'), '答应过就不该能再答应一次')
const keptDoor = await go(kept, ['back', 'back', 'open:item:door'])
assert.ok(!keptDoor.menu.choices.some(row => row.id === 'open_door'), '门钉着时不该能把它打开')
assert.ok(keptDoor.menu.choices.some(row => row.id === 'look_kept'), '门钉着时还该能看一眼')

// 三、天黑了去客栈（at:20）以后，迟到的玩家还能把门撬开
let late = (await openRegistered(api, 'door')).position
late = await go(late, ['back'])
let doorTicks = 0
for (let step = 0; step < 20; step++) {
  const choices = late.menu.choices
  const door = choices.find(row => row.id === 'go:loc:liudu_south') ?? choices.find(row => row.id === 'go:loc:liudu_gate')
  if (!door) break
  late = await choose(api, late, door)
  doorTicks++
}
// a18 ⑤：先断言「我真的走了」，否则后面所有「没读到」都是废话
assert.ok(doorTicks > 0, '这一段断言没走动（0 步）——下面「她不在了」的报错不指向真因')
assert.ok(view(late).facts.includes('liu_gone'), '第二十拍她应已经去了客栈')
assert.equal(view(late).places['char:liu_shen'], 'loc:liudu_inn', '她应在客栈')
if (view(late).places.player !== 'loc:liudu_south') late = await choose(api, late, pick(late, 'go:loc:liudu_south'))
late = await go(late, ['open:item:door'])
assert.ok(!late.menu.choices.some(row => row.id === 'open_door'), '她不在门口时不该还能当她的面开门')
late = await choose(api, late, pick(late, 'pry_door'))
assert.ok(view(late).facts.includes('opened_without_her'), '她走了以后撬门应记下不是当她面开的')
late = await go(late, ['go:loc:liudu_inn', 'open:char:liu_shen', 'talk'])
assert.ok(late.menu.choices.some(row => row.id === 'tell_opened'), '门刚撬开、还没告诉她时，应该能说这件事（该在的一条）')
assert.ok(!late.menu.choices.some(row => row.id === 'keep_nailed'), '她在客栈里不该还能答应把门钉着')
assert.ok(!late.menu.choices.some(row => row.id === 'ask_open'), '她在客栈里不该还能求她开门')
late = await go(late, ['tell_opened'])
assert.ok(!late.menu.choices.some(row => row.id === 'tell_opened'), '门开了这件事只该说一次')
assert.match(replyOf(late), /我钉了三年/, '告诉她门开了，她应说得出这句话')

// 四、两种收场在玛尔塔那里说得出差别
const marta = async position => {
  position = await leaveMenu(position)
  position = await go(position, ['go:loc:liudu_inn', 'open:char:marta', 'talk', 'ask_door_woman'])
  return replyOf(position)
}
const openedReply = await marta(opened)
const keptReply = await marta(kept)
assert.match(openedReply, /进去了/, '开门以后玛尔塔应说她进屋了')
assert.match(keptReply, /还坐着/, '门钉着时玛尔塔应说她还坐在门口')
assert.notEqual(openedReply, keptReply, '两种收场在客栈里要说得出差别')


// 屋里那张纸和那件外袍：只写观察，不替玩家断定三年是谁的三年
let roomMore = (await openRegistered(api, 'door-open')).position
roomMore = await go(roomMore, ['go:loc:liu_room', 'open:loc:liu_room'])
assert.ok(roomMore.menu.choices.some(row => row.id === 'look_room_more'), '屋里该能细看桌上那张纸和外袍（该在的一条）')
const roomRead = await go(roomMore, ['look_room_more'])
assert.ok(view(roomRead).knownThings.includes('room_table'), '看过以后应记下 room_table')
assert.ok(!roomRead.menu.choices.some(row => row.id === 'look_room_more'), '看过一次就该收起')
const roomText = roomRead.record?.text ?? ''
assert.ok(roomText.length > 0, '这一屏是观察项（look_room_more），该有正文却没读到')
assert.ok(!/她想|她要留|她舍不得/.test(roomText), '旁白不许替六婶说出她的心思（只写叠法、压痕、擦到一半的痕）')

// 六婶去了客栈以后的第七问（问她打算住多久）：要她走了才出现、问过就收、回话要给出期限而不是空话
{
  let inn = (await openRegistered(api, 'door')).position
  while (inn.menu.mode !== 'walk' && inn.menu.choices.some(row => row.id === 'back')) inn = await choose(api, inn, pick(inn, 'back'))
  // 在村口来回走到 liu_gone（她 at:20 自己去客栈）
  let 走了 = 0
  for (let i = 0; i < 25; i++) {
    const door = inn.menu.choices.find(row => row.id === 'go:loc:liudu_south') ?? inn.menu.choices.find(row => row.id === 'go:loc:liudu_gate')
    if (!door) break
    inn = await choose(api, inn, door)
    走了++
    if (view(inn).facts.includes('liu_gone')) break
  }
  assert.ok(走了 > 0, `这一段没走动（${走了} 步）——后面「她该在客栈」的报错不指向真因`)
  assert.ok(view(inn).facts.includes('liu_gone'), '走到第二十拍她应自己去了客栈')
  inn = await go(inn, ['go:loc:liudu_inn', 'open:char:liu_shen', 'talk'])
  assert.ok(inn.menu.choices.some(row => row.id === 'ask_inn_stay'), '她到了客栈以后，该能问她打算住多久（该在的一条）')
  const stayReply = await choose(api, inn, pick(inn, 'ask_inn_stay'))
  const staySaid = (stayReply.record?.replies ?? []).map(row => row.text).join('')
  assert.ok(staySaid.length > 0, '没读到回话（先确认这一拍真的有人开口）')
  assert.match(staySaid, /入冬|地窖/, '她该给出期限（住到入冬 / 地窖腾地方），而不是「再说吧」这种空话')
  assert.match(staySaid, /别当没看见/, '她该把「以后在南街再看见我」这件事说出来——那是她自己给自己留的后路')
  assert.ok(!stayReply.menu.choices.some(row => row.id === 'ask_inn_stay'), '问过一次就该收起')

  // 同一族的另外几道（都是「她已经搬到客栈」这个前提下才有的）：打量她 / 问她住不住得惯
  let 又 = (await openRegistered(api, 'door')).position
  while (又.menu.mode !== 'walk' && 又.menu.choices.some(row => row.id === 'back')) 又 = await choose(api, 又, pick(又, 'back'))
  for (let i = 0; i < 25; i++) {
    const d = 又.menu.choices.find(row => row.id === 'go:loc:liudu_south') ?? 又.menu.choices.find(row => row.id === 'go:loc:liudu_gate')
    if (!d) break
    又 = await choose(api, 又, d)
    if (view(又).facts.includes('liu_gone')) break
  }
  又 = await go(又, ['go:loc:liudu_inn', 'open:char:liu_shen'])
  assert.ok(又.menu.choices.some(row => row.id === 'look_inn'), '她到了客栈以后，该能打量她（客栈里那一版）')
  const 看 = await choose(api, 又, pick(又, 'look_inn'))
  const 看文 = 看.record?.text ?? ''
  assert.ok(看文.length > 0, '这一屏是观察项（look_inn），该有正文却没读到')
  assert.match(看文, /靴子/, '她该还把那双靴子带在身边——那是她男人的')
  assert.match(看文, /不再背对门|这里没有她的门/, '客栈里她不用再背对门——这一句是这一版的区别')
  assert.ok(!看.menu.choices.some(row => row.id === 'look_inn'), '看过一次就该收起')
  又 = await go(看, ['back', 'open:char:liu_shen', 'talk'])
  assert.ok(又.menu.choices.some(row => row.id === 'ask_inn'), '该能问她住不住得惯')
  const 惯 = await choose(api, 又, pick(又, 'ask_inn'))
  const 惯话 = (惯.record?.replies ?? []).map(row => row.text).join('')
  assert.ok(惯话.length > 0, '没读到回话（先确认这一拍真的有人开口）')
  assert.match(惯话, /玛尔塔/, '她该提到玛尔塔——把她带出南街的是她')
}
// A 层空门（maintainer 报的）：look 学完 door_nails 会把自己关掉，而那一刻门没开、她没许可 —— 那一屏必须还有一项。
{
  let 门 = (await openRegistered(api, 'door')).position
  while (门.menu.mode !== 'walk' && 门.menu.choices.some(row => row.id === 'back')) 门 = await choose(api, 门, pick(门, 'back'))
  门 = await choose(api, 门, pick(门, 'open:item:door'))
  assert.ok(门.menu.choices.some(row => row.id === 'look'), '还没看过时，该能看那扇门')
  门 = await choose(api, 门, pick(门, 'look'))
  assert.ok(view(门).knownThings.includes('door_nails'), '看过门以后应记下 door_nails')
  assert.ok(门.menu.choices.some(row => row.id === 'look_nailed_before'), '看过门以后，那一屏不能只剩 back——该有一条按世界状态分版的兜底项')
  const 看 = await choose(api, 门, pick(门, 'look_nailed_before'))
  assert.ok((看.record?.text ?? '').length > 0, '这一屏是兜底项，该有正文却没读到')
  assert.ok(看.menu.choices.some(row => row.id === 'look_nailed_before'), '兜底项不能自己关掉自己——读完该还在')
}
console.log('南街的门：开门（door_opened）与替她把门钉着（door_kept）由不同选择造成；开门要先到交情 2；她去了客栈以后撬门也算，且玛尔塔对两种收场各说各的。')