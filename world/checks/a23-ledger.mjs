/*
 * 三年画押的账卷（branch:a23_ledger）：a10 的 promise_hold 把 item:a10_ledger_roll 交给玩家，
 * 全库没有第二个读者。这一支把纸卷摊在佟嫂的柜台上：她只认纸、不问内容；
 * 问出她自己那本账也这么写以后，你才说得出口；两条收场互斥，老陈照常来翻账那一趟各出一版。
 * 边界：只读不写 a10 的键；不写 a4 的键；不新增人物与地点；那卷纸任何一支都留在玩家手上。
 */
import { readFileSync } from 'node:fs'
import { createApi } from '../api.mjs'
// 自锚①：本文件应有 ≥377 行（真实 392 行 − 15）。写在开头，因为截断砍的是尾部。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lineCount = own.split('\n').length
  if (lineCount < 377) {
    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥377，原 392 行 / 24025 字节）——尾部被截断过，检查已不完整')
    process.exit(1)
  }
}

const { respond } = createApi()
let routes = 0, assertions = 0, failures = 0
const fail = m => { assertions++; failures++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { assertions++; console.log('✓ ' + m) }

const routeOf = id => JSON.parse(readFileSync(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8')).actions.map(row => row.choice)
const fork = routeOf('a23-ledger')
const toldRoute = routeOf('a23-ledger-told')
const hushRoute = routeOf('a23-ledger-hush')

// createApi() 不包 try：载入坏了要原样抛出来（trace 顶上就是 api.mjs），
// 否则「环境坏了」会被写成「我的路线断了」，人会去改自己的内容（a21）。
function play (route, seed = 1) {
  routes++
  let answer = respond({ op: 'new', seed })
  const trail = [answer]
  let n = 0
  for (const spec of route) {
    n++
    // route 里既可以是「choice」也可以写成 {choice, outcome}（跟登记起点同形），不要让它变成 [object Object]
    const raw = typeof spec === 'string' ? spec : String(spec?.choice ?? spec)
    const [choice, outcome] = raw.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    if (screen.error) return { trail, error: '第 ' + n + ' 步「' + choice + '」：取选项时接口报错（' + screen.error + '）' }
    const found = (screen.choices ?? []).find(row => row.id === choice)
    if (!found) return { trail, error: '第 ' + n + ' 步「' + choice + '」不可选，当时有：' + (screen.choices ?? []).map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: '第 ' + n + ' 步「' + choice + '」被拒绝：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail }
}
const screen = answer => respond({ op: 'choices', state: answer.state })
const ids = answer => (screen(answer).choices ?? []).map(row => row.id)
const view = answer => screen(answer).audit?.view
const facts = answer => view(answer)?.facts ?? []
const known = answer => view(answer)?.knownThings ?? []
const named = answer => view(answer)?.knownNames ?? []
const pack = answer => (respond({ op: 'inventory', state: answer.state }).items ?? []).map(row => row.id)
// a19 的三层假绿：读不到正文时，\`?? ''\` 会把 undefined 兜成空串，后面的 includes 就永远不成立／永远「通过」。
// 所以正文一律过这一道：先报「没读到」，再由调用方断言内容。
const bodyOf = (answer, where) => {
  const text = answer.text
  if (typeof text !== 'string' || !text.trim()) { fail(where + '：这一步没读到正文（text 为空或不是字符串）'); return '' }
  return text
}

// 一、没有那卷纸的人看不到入口（对照组：从开局走到南仓车马店）
{
  const control = play(['go:loc:liudu_ferry', 'open:char:grimm', 'coin', 'talk', 'ask_price', 'back', 'back',
    'go:loc:liudu_forge', 'open:char:alma', 'pull_bellows@partial', 'back',
    'go:loc:liudu_ferry', 'open:char:grimm', 'hoop', 'cross',
    'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate',
    'go:loc:capital_inn', 'open:char:tong_sao', 'tong_ask_accounts'])
  if (control.error) fail('对照组走不到南仓车马店：' + control.error)
  else if (ids(control.answer).includes('a23_roll')) fail('手里没有那卷纸，却看见了「跟佟嫂说那卷纸」')
  else ok('手里没有那卷纸的人看不到这一项（背包：' + (pack(control.answer).length ? pack(control.answer).join('、') : '空') + '）')
}

// 二、起点：怀里有纸卷，屏幕上是「摊开」与一项站着不动的读物
{
  const run = play(fork)
  if (run.error) fail('起点 a23-ledger 没走到：' + run.error)
  else {
    const here = ids(run.answer)
    if (pack(run.answer).includes('item:a10_ledger_roll')) ok('起点落在佟嫂柜台前，那卷纸在背包里')
    else fail('起点上背包里没有 item:a10_ledger_roll')
    if (here.includes('a23_lay')) ok('第一屏有「把纸卷放在柜台上」')
    else fail('第一屏缺「把纸卷放在柜台上」：' + here.join('、'))
    if (here.includes('a23_wait')) ok('第一屏有「站着，听檐上的水」')
    else fail('第一屏缺「站着，听檐上的水」：' + here.join('、'))
    if (!here.includes('a23_tell') && !here.includes('a23_hush')) ok('还没摊开，两条收场都不出现')
    else fail('还没摊开就出现了收场项')
  }
}

// 三、摊开 → 问她自己那本账 → 才说得出口
{
  const run = play([...fork, 'a23_lay'])
  if (run.error) fail('摊不开：' + run.error)
  else {
    const here = ids(run.answer)
    if (known(run.answer).includes('a23_roll_seen')) ok('摊开以后记住这卷纸的封口与压印（a23_roll_seen）')
    else fail('摊开以后没有记住封口')
    if (!here.includes('a23_lay')) ok('摊开以后「把纸卷放在柜台上」收起')
    else fail('摊开过了，屏幕还挂着「把纸卷放在柜台上」')
    if (here.includes('a23_ask_own')) ok('摊开以后出现「问她：你这院子的账，也这么写？」')
    else fail('摊开以后缺「问她：你这院子的账」：' + here.join('、'))
    if (here.includes('a23_hush')) ok('摊开以后出现「什么也不说，把纸卷收起来」')
    else fail('摊开以后缺「什么也不说」：' + here.join('、'))
    if (!here.includes('a23_tell')) ok('还没问过她自己的账，说不出口')
    else fail('没问过她自己的账就能说出实情')
  }
  const asked = play([...fork, 'a23_lay', 'a23_ask_own'])
  if (asked.error) fail('问她自己的账没走到：' + asked.error)
  else {
    const here = ids(asked.answer)
    if (facts(asked.answer).includes('a23_tong_own')) ok('她承认自己那本账也这么写（a23_tong_own）')
    else fail('问过以后没有记下 a23_tong_own')
    if (here.includes('a23_tell')) ok('问过以后才出现「告诉她：这是从堡里带出来的」')
    else fail('问过以后仍没有「告诉她」：' + here.join('、'))
    if (!here.includes('a23_ask_own')) ok('同一问收起（问过就不再出现）')
    else fail('问过了，「问她：你这院子的账」还挂着：' + here.join('、'))
  }
}

// 四、收场甲：她说出口以后，另一条收起；留下的那一问只有这一版
{
  const run = play(toldRoute)
  if (run.error) fail('收场甲没走到：' + run.error)
  else {
    if (facts(run.answer).includes('a23_roll_told')) ok('收场甲落地（a23_roll_told）')
    else fail('没有 a23_roll_told')
    if (screen(run.answer).mode === 'walk') ok('收场以后菜单关回院子')
    else fail('收场以后菜单没关')
    // 收场那一拍菜单已经关了（walk 屏），这一句只在重新打开以后判（见下面 back 那一段）
    if (pack(run.answer).includes('item:a10_ledger_roll')) ok('说出口以后那卷纸仍在玩家手上')
    else fail('说出口以后纸卷不见了')
  }
  const back = play([...toldRoute, 'open:char:tong_sao', 'tong_ask_accounts', 'a23_roll'])
  if (back.error) fail('收场甲以后再打开那一屏没走到：' + back.error)
  else {
    const here = ids(back.answer)
    if (here.includes('a23_after_told')) ok('再打开有「往后我还拿着它，该怎么办」这一问')
    else fail('再打开没有「往后怎么办」：' + here.join('、'))
    if (!here.includes('a23_tell')) ok('收场甲以后「告诉她」不在')
    else fail('已经说过一次，「告诉她」还在：' + here.join('、'))
    if (!here.includes('a23_hush')) ok('收场甲以后「什么也不说」不在')
    else fail('已经说出口，「什么也不说」还在：' + here.join('、'))
    if (!here.includes('a23_lay')) ok('收场甲以后「摊开」不在')
    else fail('已经摊过，「摊开」还在：' + here.join('、'))
  }
  const asked = play([...toldRoute, 'open:char:tong_sao', 'tong_ask_accounts', 'a23_roll', 'a23_after_told'])
  if (asked.error) fail('那一问点不动：' + asked.error)
  else {
    const toldText = bodyOf(asked.answer, '甲版那一问')
    if (toldText.includes('我不认识你')) ok('甲版那一问：她说到了那天她不认识你')
    else fail('甲版那一问的正文里没有那句：' + toldText.slice(0, 60))
    if (facts(asked.answer).includes('a23_roll_asked')) ok('甲版那一问留下 a23_roll_asked')
    else fail('甲版那一问问过了，却没有 a23_roll_asked')
    if (!ids(asked.answer).includes('a23_after_told')) ok('甲版那一问问过即收起')
    else fail('甲版那一问问过了还挂着')
  }
}

// 五、收场乙：另一条收起；那一问是另一版，互斥
{
  const run = play(hushRoute)
  if (run.error) fail('收场乙没走到：' + run.error)
  else {
    if (facts(run.answer).includes('a23_roll_hushed')) ok('收场乙落地（a23_roll_hushed）')
    else fail('没有 a23_roll_hushed')
    if (!facts(run.answer).includes('a23_roll_told')) ok('收场乙没有顺手写收场甲')
    else fail('收场乙同时写了 a23_roll_told')
    if (pack(run.answer).includes('item:a10_ledger_roll')) ok('什么也不说以后那卷纸在手上')
    else fail('乙收场以后纸卷不见了')
  }
  const back = play([...hushRoute, 'open:char:tong_sao', 'tong_ask_accounts', 'a23_roll'])
  if (back.error) fail('收场乙以后再打开没走到：' + back.error)
  else {
    const here = ids(back.answer)
    if (here.includes('a23_after_hush')) ok('再打开有乙版那一问')
    else fail('再打开没有乙版那一问：' + here.join('、'))
    if (!here.includes('a23_tell')) ok('收场乙以后「告诉她」不在')
    else fail('还没说过实情，「告诉她」却在：' + here.join('、'))
    if (!here.includes('a23_hush')) ok('收场乙以后「什么也不说」不在')
    else fail('已经收起来过，「什么也不说」还在：' + here.join('、'))
  }
  // 第四向：收场乙之后，再问她自己的账，也还不该说得出口（那个 not 是给这条守着的）
  const afterHushAsked = play(hushRoute.concat(['open:char:tong_sao', 'tong_ask_accounts', 'a23_roll', 'a23_ask_own']))
  if (afterHushAsked.error) fail('乙收场以后问她自己的账没走到：' + afterHushAsked.error)
  else if (ids(afterHushAsked.answer).includes('a23_tell')) fail('乙收场以后再问她自己的账，就说得出口了（那条 not a23_roll_hushed 没守住）')
  else ok('乙收场以后再问她自己的账，仍然说不出口')
  const asked = play([...hushRoute, 'open:char:tong_sao', 'tong_ask_accounts', 'a23_roll', 'a23_after_hush'])
  if (asked.error) fail('乙版那一问点不动：' + asked.error)
  else {
    const hushText = bodyOf(asked.answer, '乙版那一问')
    if (hushText.includes('别赶晌午出门')) ok('乙版那一问：她说的是老陈晌午来翻账')
    else fail('乙版那一问的正文里没有那句：' + hushText.slice(0, 60))
    if (!ids(asked.answer).includes('a23_after_hush')) ok('乙版那一问问过即收起')
    else fail('乙版那一问问过了还挂着')
  }
  if (known(asked.answer).includes('a23_tong_advice_hushed')) ok('乙版记下 a23_tong_advice_hushed')
  else fail('乙版没有记 a23_tong_advice_hushed')
  if (!known(asked.answer).includes('a23_tong_advice_told')) ok('乙版没有把甲版的读物混进来')
  else fail('乙版把 a23_tong_advice_told 也记下了（两版混了）')
}

// 六、老陈照常来翻账那一趟：两条各出一版，且只出一次
for (const [route, needle, otherNeedle] of [
  [toldRoute, '站到柜台前说了几句', '他问你打哪儿来'],
  [hushRoute, '他问你打哪儿来', '站到柜台前说了几句']
]) {
  let seen = null, wrong = false
  for (let n = 1; n <= 5; n++) {
    const run = play([...route, 'open:char:tong_sao', 'tong_ask_accounts', 'a23_roll', ...Array(n).fill('a23_wait')])
    if (run.error) { fail('续拍到第 ' + n + ' 拍没走到：' + run.error); break }
    const text = run.trail.map(row => row.text ?? '').join('\n')
    if (text.includes(otherNeedle)) wrong = true
    if (facts(run.answer).includes('a23_round_seen')) { seen = text; break }
  }
  if (!seen) fail('五拍以内老陈那一趟没有出现（a23_round_seen 未落地）')
  else if (!seen.trim()) fail('老陈那一趟只落了状态，没有读到正文')
  else if (wrong) fail('同一支里出现了另一版的正文')
  else if (seen.includes(needle)) ok('老陈来翻账那一趟按这一版说：' + needle)
  else fail('正文里没有「' + needle + '」')
}

// 六·五、老陈那一趟只在你在院子里时出：走开两拍不会在别处发生，回来那一拍才出
{
  // 离开至少四拍（事件每四拍才查一次，四拍保证一定查到一次），那几拍人不在院子里
  const awayRoute = ['go:loc:silver_gate', 'go:loc:castle_gate', 'go:loc:silver_gate', 'go:loc:castle_gate', 'go:loc:silver_gate']
  const away = play([...toldRoute, ...awayRoute])
  if (away.error) fail('收场以后走出院子没走到：' + away.error)
  else if (facts(away.answer).includes('a23_round_seen')) fail('人不在院子里，老陈那一趟却在别处发生了')
  else ok('离开院子的五拍里，老陈那一趟没有在别处发生')

  const back = play([...toldRoute, ...awayRoute, 'go:loc:capital_inn'])
  if (back.error) fail('再走回院子没走到：' + back.error)
  else {
    if (facts(back.answer).includes('a23_round_seen')) ok('走回院子那一拍，a23_round_seen 落地')
    else fail('走回院子以后 a23_round_seen 没有落地')
    const backText = bodyOf(back.answer, '走回院子那一拍')
    if (backText.includes('站到柜台前说了几句')) ok('走回院子那一拍的正文里，老陈站到柜台前')
    else fail('走回院子那一拍正文里没有老陈：' + backText.slice(0, 60))
  }
}

// 七、那一趟只出一次：再站五拍不会再来一次
{
  const run = play([...toldRoute, 'open:char:tong_sao', 'tong_ask_accounts', 'a23_roll',
    'a23_wait', 'a23_wait', 'a23_wait', 'a23_wait', 'a23_wait', 'a23_wait', 'a23_wait', 'a23_wait'])
  if (run.error) fail('续站没走到：' + run.error)
  else {
    const trailText = run.trail.map(row => row.text ?? '').join('\n')
    const hits = (trailText.match(/站到柜台前说了几句/g) ?? []).length
    if (!trailText.trim()) fail('八拍内没有读到任何正文（只读到状态）')
    else if (hits === 1) ok('老陈那一趟只出一次（八拍内命中 ' + hits + ' 次）')
    else fail('老陈那一趟出现 ' + hits + ' 次（该恰好 1 次）')
  }
}

// 八、续篇：老陈那一趟来过以后，同一屏多出两条路（留给她 / 带出城）
const afterFork = routeOf('a23-ledger-after')
const underRoute = routeOf('a23-ledger-under')
const carryRoute = routeOf('a23-ledger-carry')
{
  // 还没等到老陈那一趟：两条路都还不该在
  const early = play([...toldRoute, 'open:char:tong_sao', 'tong_ask_accounts', 'a23_roll'])
  if (early.error) fail('续篇的「早」那一屏没走到：' + early.error)
  else if (!facts(early.answer).includes('a23_round_seen')) {
    if (!ids(early.answer).includes('a23_under_counter')) ok('老陈那一趟还没来，「压在她柜台底下」不出现')
    else fail('老陈那一趟还没来，「压在她柜台底下」就出现了')
    if (!ids(early.answer).includes('a23_carry_out')) ok('老陈那一趟还没来，「带着它出城」不出现')
    else fail('老陈那一趟还没来，「带着它出城」就出现了')
  } else fail('这一屏上 a23_round_seen 已经成立，测不到「早」那一版')

  const forkAfter = play(afterFork)
  if (forkAfter.error) fail('续篇起点 a23-ledger-after 没走到：' + forkAfter.error)
  else {
    if (ids(forkAfter.answer).includes('a23_under_counter')) ok('老陈那一趟来过以后，「压在她柜台底下」出现')
    else fail('老陈那一趟来过以后，缺「压在她柜台底下」')
    if (ids(forkAfter.answer).includes('a23_carry_out')) ok('老陈那一趟来过以后，「带着它出城」出现')
    else fail('老陈那一趟来过以后，缺「带着它出城」')
  }

  // 甲：纸到她手上，背包里没了；再进「问账和钱」也不再有这一项
  const under = play(underRoute)
  if (under.error) fail('收场甲（续）没走到：' + under.error)
  else {
    if (facts(under.answer).includes('a23_roll_left_under')) ok('续篇收场甲落地（a23_roll_left_under）')
    else fail('没有 a23_roll_left_under')
    if (bodyOf(under.answer, '甲版收场').includes('掖了一下')) ok('甲版收尾有那一下掖角（点数那一趟要回扣它）')
    else fail('甲版正文里没有掖角那一下，点数那一趟就回扣不上')
    if (!pack(under.answer).includes('item:a10_ledger_roll')) ok('压进租条底下以后，那卷纸不在背包里了')
    else fail('说压进去了，背包里还有那卷纸')
    if (facts(under.answer).includes('a23_roll_carried')) fail('收场甲顺手写了收场乙')
    else ok('收场甲没有顺手写收场乙')
  }
  const underReopen = play([...underRoute, 'open:char:tong_sao', 'tong_ask_accounts'])
  if (underReopen.error) fail('收场甲以后再进「问账和钱」没走到：' + underReopen.error)
  else if (ids(underReopen.answer).includes('a23_roll')) fail('纸已经不在手上，那一项却还挂着')
  else ok('纸不在手上以后，「跟佟嫂说那卷纸」不再出现')

  // 乙：纸还在，多出半枚剪开的铜钱；甲那条路不在
  const carry = play(carryRoute)
  if (carry.error) fail('收场乙（续）没走到：' + carry.error)
  else {
    if (facts(carry.answer).includes('a23_roll_carried')) ok('续篇收场乙落地（a23_roll_carried）')
    else fail('没有 a23_roll_carried')
    if (facts(carry.answer).includes('a23_roll_left_under')) fail('收场乙顺手写了收场甲')
    else ok('收场乙没有顺手写收场甲')
    if (pack(carry.answer).includes('item:a10_ledger_roll')) ok('带出城那一条，那卷纸仍在背包里')
    else fail('带出城以后纸不见了')
    if (bodyOf(carry.answer, '乙版收场').includes('塞进你手里')) ok('乙版正文写明那半枚塞进玩家手里（不是她收回去）')
    else fail('乙版正文没有「塞进你手里」——审读 r1-a1 那处会再犯')
    if (pack(carry.answer).includes('item:a23_half_coin')) ok('她给的那半枚剪开的铜钱进了背包')
    else fail('背包里没有 item:a23_half_coin')
    if (named(carry.answer).includes('item:a23_half_coin')) ok('那半枚的名字是学到的（不是编号）')
    else fail('那半枚没有学名')
  }
  const carryReopen = play([...carryRoute, 'open:char:tong_sao', 'tong_ask_accounts', 'a23_roll'])
  if (carryReopen.error) fail('收场乙以后再打开那一屏没走到：' + carryReopen.error)
  else {
    if (ids(carryReopen.answer).includes('a23_ask_half')) ok('收场乙以后能问她那半枚算什么')
    else fail('收场乙以后没有「那半枚算什么」这一问')
    if (!ids(carryReopen.answer).includes('a23_under_counter')) ok('收场乙以后「压在她柜台底下」不在')
    else fail('收场乙以后「压在她柜台底下」还在（两条收场没互斥）')
  }
  const half = play([...carryRoute, 'open:char:tong_sao', 'tong_ask_accounts', 'a23_roll', 'a23_ask_half'])
  if (half.error) fail('那半枚那一问没走到：' + half.error)
  else {
    const halfText = bodyOf(half.answer, '那半枚那一问')
    if (halfText.includes('剪开的两半对得上')) ok('那半枚那一问：她说的是剪开结账的规矩')
    else fail('那半枚那一问的正文不对：' + halfText.slice(0, 60))
    if (known(half.answer).includes('a23_half_coin_meaning')) ok('那半枚那一问记下了它的意思')
    else fail('那半枚那一问没有记下意思')
    if (!ids(half.answer).includes('a23_ask_half')) ok('那半枚那一问问过即收起')
    else fail('那半枚那一问问过了还挂着')
  }
}

// 九、上面来点数的人：两条收场各出一版，只出一次，且不早于收场
{
  const bounce = ['go:loc:silver_gate', 'go:loc:capital_inn', 'go:loc:silver_gate', 'go:loc:capital_inn']

  const before = play([...afterFork, 'back', 'back', 'back', ...bounce])
  if (before.error) fail('续篇起点上走一趟没走到：' + before.error)
  else if (facts(before.answer).includes('a23_counting_seen')) fail('还没做收场，点数的人就来了')
  else ok('还没做收场，点数的人不会来')

  for (const [route, needle, other] of [
    [underRoute, '手指在那道掖过的角上停了一下', '我这儿干净'],
    [carryRoute, '我这儿干净', '手指在那道掖过的角上停了一下']
  ]) {
    const run = play([...route, ...bounce])
    if (run.error) fail('点数那一趟没走到：' + run.error)
    else {
      const text = run.trail.map(row => row.text ?? '').join('\n')
      if (!facts(run.answer).includes('a23_counting_seen')) fail('收场以后走一趟，点数的人没有来')
      else if (!text.trim()) fail('点数那一趟没有读到正文')
      else if (text.includes(other)) fail('点数那一趟说成了另一版')
      else if (text.includes(needle)) ok('点数那一趟按这一版说：' + needle.slice(0, 12) + '…')
      else fail('点数那一趟的正文里没有这一版的话')
    }
  }

  const twice = play([...underRoute, ...bounce, ...bounce])
  if (twice.error) fail('续走没走到：' + twice.error)
  else {
    const trailText = twice.trail.map(row => row.text ?? '').join('\n')
    const hits = (trailText.match(/我这儿只有租条/g) ?? []).length
    if (!trailText.trim()) fail('续走八拍里没有读到任何正文')
    else if (hits === 1) ok('点数的人只来一趟（八拍里「我这儿只有租条」命中 1 次）')
    else fail('点数的人来了 ' + hits + ' 趟')
  }
}

// 十、乙版的跨作者回响：a8 那条线上，孩子看见包袱里的纸角问一句（他只读我的键，我不写他的）
{
  const echo = play(routeOf('post-halt-roll-echo'))
  if (echo.error) fail('a8 的 post-halt-roll-echo 没走到：' + echo.error)
  else {
    const said = bodyOf(echo.answer, '孩子那一问')
    if (said.includes('纸有什么好跑的')) ok('乙版在驿亭有回响：孩子问「纸有什么好跑的」')
    else fail('孩子那一问的正文不对：' + said.slice(0, 60))
    if (facts(echo.answer).includes('boy_roll_seen')) ok('那一问落下 boy_roll_seen（a8 的键，我不写）')
    else fail('那一问没有落下 boy_roll_seen')
    if (facts(echo.answer).includes('a23_roll_carried')) ok('走到驿亭时那条纸仍记在玩家身上（a23_roll_carried）')
    else fail('走到驿亭时 a23_roll_carried 不成立了')
  }
}

if (failures === 0) console.log('三年画押的账卷：入口只在有那卷纸时出现；摊开 → 问她自己的账 → 两条收场互斥；' +
  '两条各留一问、各出一版老陈；那卷纸始终在玩家手上。续篇：老陈那一趟以后才出现「留给她／带出城」，' +
  '两条互斥，点数那一趟各出一版且只出一趟。走了 ' + routes + ' 条路线 / ' + assertions + ' 次断言。')
else console.log('三年画押的账卷：' + failures + ' 处不成立（走了 ' + routes + ' 条路线 / ' + assertions + ' 次断言）。')