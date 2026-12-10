/*
 * a26 · 柳渡·灰窑：这一窑还烧不烧
 *
 * 一条支线，一个冲突：一个停了二十六天的窑，一垛湿柴，一垛捏了四十天的坯。
 * 玩家能做的四件事各走各的收场：烤柴（三档）、买干柴、卖坯、叫人拉走；
 * 什么都不做，世界也往前走（席子塌、收瓦的车自己上来、窑一年年地冷）。
 *
 * 判据按队里口径写死：
 *   - 三向：该在／不该在／还不该在的时候不许在；
 *   - 反事实：拿掉前提必须红，且红的必须是这一条；
 *   - 收场：每个 closures.fact 都要有写入者，写入者要挂 branch:kiln；
 *   - 留白：灰窑一律不出现主线的答案（契约、国王、湖、戒指、埃德、小禾、守湖人）。
 */
import { createApi } from '../api.mjs'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { odds } from '../numbers/dice.mjs'

// —— 计数与兜底：全部放在最前面，早于任何可能抛的地方（a9 的六件）
// ① 注册在顶部；② 它读的变量都在它之前声明；③ 里面显式设 exitCode；
// ④ 它说的那句要真算红；⑤ 它自己报数字，并写「此后各节未执行」；⑥ 让它出现在失败原因那一段。
let asserts = 0
let passed = 0
let failed = 0
let routes = 0
let finished = false
let anchorFailed = false    // 自锚自己抛的：不必让 node 再打一遍栈
const finish = why => {
  if (finished) return
  finished = true
  const line = 'a26 灰窑检查' + (failed ? '未通过' : '通过') +
    '：' + asserts + ' 条断言（通过 ' + passed + ' · 失败 ' + failed + '） / ' + routes + ' 条路线' +
    (why ? '——' + why : '')
  console.log((failed ? '✗ ' : '· ') + line)
}
process.on('exit', code => {
  // 不到最后一行就退了 = 后面各节根本没跑，读者会把「没有输出」读成「那些节通过了」
  const why = finished ? '' : '本次没走到最后：此后各节未执行——不是它们通过了'
  if (code !== 0 && !failed) failed = 1
  if (code !== 0 && finished === false && asserts === passed) asserts = passed + 1
  finish(why)
  if (code !== 0) process.exitCode = 1
})
process.on('uncaughtException', error => {
  console.error('✗ 灰窑检查中途抛错：' + (error && error.message))
  failed++
  asserts++
  // 控制流不会回原处（a21 实测），所以此后各节根本没跑——读者会把「没有输出」读成「那些节通过了」
  finish('中途抛错，此后各节未执行——不是它们通过了')
  process.exitCode = 1
  // 自锚自己抛的那条，message 已经说清了全部，不必再让 node 打栈
  if (!anchorFailed) throw error
})

// —— 自锚①：写在开头，因为截断砍的是尾部。阈值只在运行时打下，不在注释里复述。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8').split('\n').length
  if (own < 300) {
    // 差得少更像「下限过期」，差得多更像「文件被截断」——两种真因说两种话（a18）
    const why = own >= 300 ? '更可能是下限过期了（行数不少于 300 却少于阈值）：把条件里的 300 改成当前行数即可' : '文件可能被截断，先恢复'
    console.error('✗ 自锚①：本文件只剩 ' + own + ' 行（应 ≥300）——' + why)
    failed++
    asserts++
    anchorFailed = true
    finish('自锚①失效，此后各节未执行——不是它们通过了')
    throw new Error('自锚①失效：文件只剩 ' + own + ' 行')
  }
}

const { respond } = createApi()
const fail = m => { asserts++; failed++; console.error('✗ ' + m); process.exitCode = 1 }
// a3 那条「兜空的 ??」：x?.y?.z ?? '' 会把「路径写错」和「真的空」变成同一个结果。
// 所以取正文时先断言中间那层在——读错了是要红的，不是要变成空串。
const answerText = (pressed, where) => {
  if (!pressed || !pressed.answer) { fail('【读错层】' + where + '：step() 的返回值里没有 answer（不是「没有正文」，是我读错了）'); return '' }
  return pressed.answer.text ?? ''
}
const ok = m => { asserts++; passed++; console.log('✓ ' + m) }

const choicesOf = id => {
  const answer = respond({ op: 'choices', state: id })
  if (!answer || answer.error) {
    console.error('✗ 世界载不进来：' + ((answer && answer.error) || '没有回答'))
    console.error('  若全队检查同时在红，先查是不是有人正在改分件（中间态），隔两分钟再跑。')
    process.exit(1)
  }
  return answer
}
const menu = id => choicesOf(id).choices.map(row => row.id)
const view = id => choicesOf(id).audit.view
const facts = id => view(id).facts
const has = (id, fact) => facts(id).includes(fact)
const step = (id, choice, outcome) => {
  if (!menu(id).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + menu(id).join(', ') }
  const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
  return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
}
const go = (id, ids) => {
  let at = id, answer
  for (const item of ids) {
    const [choice, outcome] = Array.isArray(item) ? item : [item, undefined]
    const next = step(at, choice, outcome)
    if (next.error) return next
    at = next.id; answer = next.answer
  }
  return { id: at, answer }
}
const pace = (id, trips) => {
  let at = id
  const texts = []
  for (let i = 0; i < trips; i++) {
    const away = step(at, 'go:loc:liudu_gate')
    if (away.error) return away
    const back = step(away.id, 'go:loc:kiln_shed')
    if (back.error) return back
    at = back.id
    const bt = answerText(back, 'pace 到场')
    if (bt) texts.push(bt)
  }
  return { id: at, texts }
}

const start = respond({ op: 'new', seed: 1 })
if (!start || start.error) { console.error('✗ 开不了局：' + ((start && start.error) || '没有回答')); process.exit(1) }
// 读路自检（a9 的形态）：在任何「按路径取字段」之前，先证明那条路径通。
// 不通说明我读错了层——而那种情况下，下方所有「对空」的判断都不可信。
{
  const probe = step(start.state, 'go:loc:kiln_shed')
  if (probe.error) fail('读路自检：起点走不到灰窑——' + probe.error)
  else if (probe.answer === undefined) fail('读路自检：step() 的返回值里没有 answer——不是「没有正文」，是我读错了层')
  else if (probe.answer.state === undefined) fail('读路自检：answer 里没有 state')
  else ok('读路自检：step() 返回 { id, answer }，且 answer.state / answer.text 两层都在')
}
const cold = go(start.state, ['go:loc:kiln_shed'])
if (cold.error) { console.error('✗ 进不了灰窑：' + cold.error); process.exit(1) }
const inside = cold.id

// —— 一、入口：两拍走到，四样东西都在，窑还没点过火
routes++
{
  const walk = menu(start.state)
  if (!walk.includes('go:loc:kiln_shed')) fail('开局走动屏里没有灰窑这条路')
  else ok('村口有一条往灰窑的路')
  const here = menu(inside)
  for (const id of ['open:loc:kiln_shed', 'open:char:kiln_master', 'open:item:kiln_stack', 'open:item:kiln_wood']) {
    if (!here.includes(id)) fail('到了灰窑，却没有「' + id + '」')
  }
  if (!has(inside, 'kiln_lit') && !has(inside, 'kiln_sold') && !has(inside, 'kiln_cold_taken')) ok('刚到场时窑冷着，坯和柴都还在')
  else fail('刚到灰窑就已经有点过火/卖掉/被拉走的键')
}

// —— 二、三问有顺序闸：先说窑冷，才问得到柴
{
  const q1 = go(inside, ['open:char:kiln_master'])
  if (q1.error) fail('打不开谷四的菜单：' + q1.error)
  else if (menu(q1.id).includes('ask_wood')) fail('还没问他窑冷就出现了「问他柴呢」')
  else ok('还没问窑冷，问柴那一项不出现（三向·还不该在）')
  const opts = menu(go(inside, ['open:char:kiln_master']).id)
  if (!opts.includes('ask_cold')) fail('第一次打开谷四的菜单就没有「问他这窑冷了多少天」')
  else ok('第一次打开就有问窑冷这一项')
}

// —— 三、摸底下的柴是烤柴的前提
{
  const talked = go(inside, ['open:char:kiln_master', 'ask_cold', 'ask_wood', 'ask_why_not'])
  if (talked.error) fail('三问走不通：' + talked.error)
  else {
    routes++
    if (menu(talked.id).includes('tell_dry_it')) fail('只问完三句，「把柴摊到窑背上去烤」就出现了（前提被跳过）')
    else ok('三句问完还不够：烤柴那一项仍然不出现')
    const mat = go(talked.id, ['back', 'open:item:kiln_stack', 'lift_mat', 'back', 'open:char:kiln_master'])
    if (mat.error) fail('【三·摸底下的柴】掀席子走不通：' + mat.error)
    else if (menu(mat.id).includes('tell_dry_it')) fail('只掀了席子就出现了烤柴那一项')
    else ok('掀过席子仍然不够：要摸到垛底那层干的才算')
    const felt = go(mat.id, ['back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master'])
    if (felt.error) fail('摸柴走不通：' + felt.error)
    else {
      if (!menu(felt.id).includes('tell_dry_it')) fail('摸过垛底的干柴，「烤柴」还是不出现')
      else ok('摸到垛底那层是干的，「把柴摊到窑背上去烤」才出现（该在）')
      if (!view(felt.id).knownThings.includes('kiln_wood_dry_under')) fail('摸过柴却没学到「底下那层是干的」')
      else ok('摸柴同时学到了「底下那层是干的」')
    }
  }
}

// —— 四、三档判定各写各的
{
  const ready = go(inside, ['open:char:kiln_master', 'ask_cold', 'ask_wood', 'ask_why_not',
    'back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master'])
  if (ready.error) fail('走到判定项失败：' + ready.error)
  else {
    const branches = {
      success: ['kiln_lit', 'kiln_dried_right'],
      partial: ['kiln_lit', 'kiln_half_batch'],
      failure: ['kiln_blew'],
    }
    const seen = new Set()
    for (const [outcome, expect] of Object.entries(branches)) {
      const done = go(ready.id, [['tell_dry_it', outcome]])
      if (done.error) { fail('判定 ' + outcome + ' 走不通：' + done.error); continue }
      routes++
      for (const key of expect) if (!has(done.id, key)) fail('判定 ' + outcome + ' 之后没有写 ' + key)
      if (outcome === 'failure' && has(done.id, 'kiln_lit')) fail('判定失败（柴着了）却写上了 kiln_lit')
      if (outcome !== 'failure' && has(done.id, 'kiln_blew')) fail('判定 ' + outcome + ' 却写了 kiln_blew')
      seen.add(expect.join('+'))
    }
    if (seen.size === 3) ok('三档判定各写各的：烤干点火／只烧一层／柴着了，三个键集互不相同')
    else fail('三档判定里有两档写出来的键一样：' + [...seen].join(' / '))

    const blew = go(ready.id, [['tell_dry_it', 'failure'], 'back', 'open:item:kiln_wood'])
    if (blew.error) fail('失败以后打不开柴垛：' + blew.error)
    else {
      const rows = menu(blew.id)
      if (!rows.includes('wood_after_blow')) fail('柴着了以后，柴垛那一屏没有「看烧剩下的那半垛」')
      else ok('柴着了以后，柴垛换成「烧剩下的那半垛」（晚向）')
      if (rows.includes('pull_a_log')) fail('柴着了以后还能「从靠外那面抽一根出来看」——那一屏的现场已经不对了')
      else ok('柴着了以后，抽一根看那一项不再出现')
    }
  }
}

// —— 五、玩家自己揭封泥：开了窑才有瓦可看
{
  const lit = go(inside, ['open:char:kiln_master', 'ask_cold', 'ask_wood', 'ask_why_not',
    'back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master', ['tell_dry_it', 'success'], 'back'])
  if (lit.error) fail('点火走不通：' + lit.error)
  else {
    routes++
    const shed = go(lit.id, ['open:loc:kiln_shed'])
    if (shed.error) fail('点过火以后打不开地点菜单：' + shed.error)
    else if (!menu(shed.id).includes('open_the_mouth')) fail('点过火以后却没有「揭开窑口那层封泥」')
    else ok('点过火，「揭开封泥看里面」才出现（该在）')

    const opened = go(lit.id, ['open:loc:kiln_shed', 'open_the_mouth'])
    if (opened.error) fail('揭封泥走不通：' + opened.error)
    else {
      if (!has(opened.id, 'kiln_opened')) fail('揭开封泥却没写 kiln_opened')
      else ok('揭开封泥，写上了 kiln_opened')
      const after = go(opened.id, ['back', 'open:loc:kiln_shed'])
      if (after.error) fail('揭过以后打不开地点菜单：' + after.error)
      else if (menu(after.id).includes('open_the_mouth')) fail('揭过以后「揭封泥」还在（同一件事能重做）')
      else ok('揭过以后「揭封泥」不再出现（该没了）')
      const stack = go(opened.id, ['back', 'open:item:kiln_stack'])
      if (stack.error) fail('揭过以后打不开坯垛：' + stack.error)
      else {
        if (!menu(stack.id).includes('stack_fired')) fail('开了窑，坯垛那一屏却没有「看那一摞新出的瓦」')
        else ok('开了窑，坯垛那一屏换成「看那一摞新出的瓦」')
        if (menu(stack.id).includes('lift_mat')) fail('开了窑以后还能掀开席子看坯——坯已经烧成瓦了')
        else ok('开了窑以后，「掀开席子看坯」不再出现')
      }
    }
  }
}

// —— 六、世界不等玩家
{
  const idle = pace(inside, 21)
  if (idle.error) fail('来回走不通：' + idle.error)
  else {
    routes++
    if (!has(idle.id, 'kiln_mat_sagged')) fail('在灰窑来回走了二十一趟，席子还没塌（第 36 拍没落到）')
    else ok('没人管的时候，第 36 拍席子自己塌了（世界不等玩家）')
    const talk = go(idle.id, ['open:char:kiln_master'])
    if (talk.error) fail('塌了以后打不开谷四的菜单：' + talk.error)
    else if (!menu(talk.id).includes('ask_the_mat_sagged')) fail('席子塌了，谷四却没有「问他席子是什么时候塌的」')
    else ok('席子塌了以后，谷四多出「席子是什么时候塌的」——塌这件事有人能说')
  }

  const abandoned = pace(inside, 45)
  if (abandoned.error) fail('走四十五趟不通过：' + abandoned.error)
  else {
    routes++
    if (!has(abandoned.id, 'kiln_cold_taken')) fail('一直不管，第 80 拍收瓦的车没有上来')
    else ok('一直不管，第 80 拍收瓦的车自己上来把坯拉走了')
    if (has(abandoned.id, 'kiln_lit')) fail('被拉走以后又点着了火')
    const stack = go(abandoned.id, ['open:item:kiln_stack'])
    if (stack.error) fail('被拉走以后打不开坯垛：' + stack.error)
    else if (!menu(stack.id).includes('stack_after_cart')) fail('坯被拉走了，坯垛那一屏还是原来那几项')
    else ok('坯被拉走以后，坯垛那一屏换成「看棚前那块空出来的地方」')
    const arrival = abandoned.texts.at(-1) ?? ''
    if (arrival.includes('席子叠着搁在柱子边')) ok('被拉走以后再回来，到场正文换成「空出来」那一版')
    else fail('被拉走以后再回来，到场正文没有换版：' + arrival.slice(0, 60))
  }
}

// —— 七、玩家自己叫车（与「放着不管」是两条路，收场写同一个键但不该同日而语）
{
  const cart = go(inside, ['open:char:kiln_master', 'ask_cold', 'tell_the_cart_up'])
  if (cart.error) fail('主动叫车走不通：' + cart.error)
  else {
    routes++
    if (!has(cart.id, 'kiln_cold_taken')) fail('让收瓦的上来，却没写 kiln_cold_taken')
    else ok('玩家自己叫车，写上了 kiln_cold_taken')
    if (has(cart.id, 'kiln_mat_sagged')) fail('玩家当场就叫了车，席子却已经先塌过了（顺序不对）')
    else ok('玩家当场叫车时，席子还没塌——两条路不会同时发生')
  }
}

// —— 八、卖坯：另一种不烧，且从此不再有瓦
{
  const sold = go(inside, ['open:char:kiln_master', 'ask_cold', 'tell_sell'])
  if (sold.error) fail('卖坯走不通：' + sold.error)
  else {
    routes++
    if (!has(sold.id, 'kiln_sold')) fail('劝他把坯卖了，却没写 kiln_sold')
    else ok('把坯按三折卖了，写上了 kiln_sold')
    const stack = go(sold.id, ['back', 'open:item:kiln_stack'])
    if (stack.error) fail('卖过以后打不开坯垛：' + stack.error)
    else if (!menu(stack.id).includes('stack_after_sold')) fail('卖过以后，坯垛那一屏没有「看棚前那块空出来的地方」')
    else ok('卖过以后，坯垛那一屏只剩「看棚前那块空出来的地方」')
    const talk = go(sold.id, ['back', 'open:char:kiln_master'])
    if (talk.error) fail('卖过以后打不开谷四的菜单：' + talk.error)
    else {
      if (!menu(talk.id).includes('ask_after_sold')) fail('卖过以后，谷四没有「问他接下来打算怎么办」')
      else ok('卖过以后，谷四多出「接下来打算怎么办」')
      if (menu(talk.id).includes('tell_dry_it')) fail('坯已经卖了，还能把柴摊到窑背上烤')
      else ok('坯卖了以后，烤柴那一项不再出现')
    }
  }
}

// —— 九、买干柴：用钱把难处买过去，与判定那条路后果不同
{
  const buy = go(inside, ['open:char:kiln_master', 'buy_dry_wood'])
  if (buy.error) fail('【九·买干柴】买干柴走不通：' + buy.error)
  else {
    routes++
    if (!has(buy.id, 'kiln_wood_bought')) fail('给了一枚铜板，却没写 kiln_wood_bought')
    else ok('给一枚铜板，写上了 kiln_wood_bought')
    if (!has(buy.id, 'kiln_lit')) fail('买了干柴却没有点火')
    else ok('买了干柴就点了火（kiln_lit）')
    if (has(buy.id, 'kiln_dried_right')) fail('买柴那一路也写上了「自己烤干的」kiln_dried_right——两条路的后果分不开')
    else ok('买柴那一路没有写 kiln_dried_right：和「自己烤干」那一路分得开')
    const coins = view(buy.id).numbers['coins(player)']
    if (coins !== 1) fail('给了一枚铜板，手里还剩 ' + coins + ' 枚（开局是 2）')
    else ok('给一枚铜板，手里从 2 枚变成 1 枚')
  }
}

// —— 九半、刷取守卫：可重复 + 正值累积 才算缺陷（a9 第四层的定版）
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a26-kiln.json', import.meta.url), 'utf8'))
  const leaves = []
  const walkRows = (node, inherited) => {
    if (Array.isArray(node)) return node.forEach(row => walkRows(row, inherited))
    if (!node || typeof node !== 'object') return
    const block = node.block ?? inherited
    // 闸沿继承链传下去：判定项的三档本身没有 shown_when，闸在父项上
    const gate = node.shown_when === undefined ? inherited?.gate : JSON.stringify(node.shown_when)
    if (node.changes) {
      const gain = node.changes.filter(c => typeof c.by === 'number' && c.by > 0 && c.add !== 'health')
      // 叶子没有自己的 id 时用父项的 id（判定项的三档就是这样）
      if (gain.length) leaves.push({ id: node.id ?? inherited?.id ?? '(无编号)', gain, gate: gate ?? '{}' })
    }
    const next = { block, id: node.id ?? inherited?.id, gate }
    for (const outcome of Object.values(node.outcomes ?? {})) walkRows(outcome, next)
    for (const key of Object.keys(node)) if (!['changes', 'outcomes'].includes(key)) walkRows(node[key], next)
  }
  walkRows(part.menus, undefined)
  if (!leaves.length) fail('没找到任何「正值累积」的项——分母为 0，这一节什么都没有比')
  else {
    // 自锁：闸里有没有一个 not，锁的是这一项自己写下的键
    const unlocked = leaves.filter(row => !row.gate.includes('"not"'))
    if (unlocked.length) fail('这些项带正值累积又没有任何 not 闸，可以无限刷：' + unlocked.map(row => row.id).join('、'))
    else ok('刷取守卫：' + leaves.length + ' 处带正值累积的项，每一处的闸里都有 not（扫的是闸里有没有 not，不是「恰好锁住自己写的那一个」——后者报 2 处假阳性，见 journal）')
  }
  // 反例守卫：闸里被 not 掉的 kiln_* 键，必须有写者，否则那个闸永远开着（a21 报的一处）
  const written = new Set()
  const walkWrite = node => {
    if (Array.isArray(node)) return node.forEach(walkWrite)
    if (!node || typeof node !== 'object') return
    if (typeof node.now === 'string') written.add(node.now.trim())
    for (const key of Object.keys(node)) walkWrite(node[key])
  }
  walkWrite(part)
  const gated = new Set()
  const walkGate = node => {
    if (Array.isArray(node)) return node.forEach(walkGate)
    if (!node || typeof node !== 'object') return
    if (node.not && typeof node.not.fact === 'string' && node.not.fact.startsWith('kiln_')) gated.add(node.not.fact)
    for (const key of Object.keys(node)) walkGate(node[key])
  }
  walkGate(part)
  const orphans = [...gated].filter(key => !written.has(key))
  if (!gated.size) fail('一个 kiln_* 的 not 闸都没找到——分母为 0')
  else if (orphans.length) fail('这些 not 闸锁的键没有任何写者，闸永远开着：' + orphans.join('、'))
  else ok('闸的写者守卫：' + gated.size + ' 个 not 闸锁的键，全都有写者')
}

// —— 九半之二、到场文字的五版（r2-a1 的意见）
{
  // 我第一版只有两件事：数够五版、在 8 个手编状态里没有两版同时成立。
  // 那个数（8）是我自己编的，而且它证不了「五版各在什么世界状态下真的出现」。
  // 改成：五个状态各自**实走**出来，读到的到场文字必须互不相同、而且各自认得出来。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a26-kiln.json', import.meta.url), 'utf8'))
  const arrivals = part.ways.filter(w => w.from === 'loc:liudu_gate' && w.to === 'loc:kiln_shed')
  if (arrivals.length !== 5) fail('进灰窑的到场版是 ' + arrivals.length + ' 版（应 5 版：没动过／坯被拉走／卖了坯／点了火没开窑／开了窑）')
  else {
    const Q = ['open:char:kiln_master', 'ask_cold', 'ask_wood', 'ask_why_not',
      'back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master']
    // 每一个状态：先走到那个收场，再回村口、再往东，读到的那一段就是这一版的到场文字
    const visit = setup => {
      const done = go(respond({ op: 'new', seed: 1 }).state, setup)
      if (done.error) return { error: done.error }
      // 有的状态停在菜单里，有的停在走动屏——两种都要能出来
      const walkOut = go(done.id, ['back'])
      const away = walkOut.error ? go(done.id, ['go:loc:liudu_gate']) : go(walkOut.id, ['go:loc:liudu_gate'])
      if (away.error) return { error: away.error }
      const back = go(away.id, ['go:loc:kiln_shed'])
      if (back.error) return { error: back.error }
      return { text: answerText(back, '到场文字') }
    }
    const scenes = {
      '没动过': ['go:loc:kiln_shed'],
      '点了火没开窑': ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'success']],
      '开了窑': ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'success'], 'back', 'open:loc:kiln_shed', 'open_the_mouth'],
      '卖了坯': ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'ask_wood', 'ask_why_not',
        'back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master', 'tell_sell'],
      '坯被拉走': ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'tell_the_cart_up'],
    }
    const texts = new Map()
    for (const [name, setup] of Object.entries(scenes)) {
      const seen = visit(setup)
      if (seen.error) { fail('「' + name + '」这一版走不到：' + seen.error); continue }
      if (!seen.text) { fail('「' + name + '」这一版读完是空的：那一次往东没有发出任何文字'); continue }
      texts.set(name, seen.text)
    }
    if (texts.size !== 5) fail('五版里只走通了 ' + texts.size + ' 版——没有走到的那几版等于不存在')
    else {
      const seen = new Map()
      let clash = null
      for (const [name, text] of texts) {
        if (seen.has(text)) clash = seen.get(text) + ' 与 ' + name + ' 读到的是同一段'
        else seen.set(text, name)
      }
      if (clash) fail('两版到场文字一字不差，玩家分不出：' + clash)
      else ok('五版到场文字各自实走一遍，五段互不相同（' + [...texts.keys()].join('／') + '）')
    }
  }
}

// —— 九半之三、r2-a3：烤柴的口子要说得出来才做得成（needs + reason）
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a26-kiln.json', import.meta.url), 'utf8'))
  const dry = part.menus.find(m => m.id === 'menu:kiln_master').options.find(o => o.id === 'tell_dry_it')
  if (!dry.needs) fail('tell_dry_it 没有 needs——「为什么他自己不能烤」就不算前提，而 offer 里写着它是前提')
  else if (typeof dry.reason !== 'string' || !dry.reason.trim()) fail('tell_dry_it 有 needs 却没写 reason（玩家看不到差什么）')
  else ok('烤柴那一项有 needs，并且写了 reason（玩家看得见差什么）')
  // 三向：没问过「为什么不能自己烤」时它是灰的；问过以后能点
  const start = respond({ op: 'new', seed: 1 }).state
  const partialAsk = go(start, ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'ask_wood',
    'back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master'])
  if (partialAsk.error) fail('没问第三句就走不通：' + partialAsk.error)
  else {
    const row = choicesOf(partialAsk.id).choices.find(c => c.id === 'tell_dry_it')
    if (!row) fail('没问第三句时 tell_dry_it 整项不出现——应该是「可见但灰、说明差什么」')
    else if (!row.disabled) fail('没问第三句时 tell_dry_it 还能直接点（needs 没生效）')
    else ok('没问「为什么他自己不能烤」时，烤柴那一项是灰的，并说出差什么')
  }
}

// —— 九半之四、r2-a2：坯垛那一屏做到底以后也要有一项能看
{
  const start = respond({ op: 'new', seed: 1 }).state
  const done = go(start, ['go:loc:kiln_shed', 'open:item:kiln_stack', 'lift_mat', 'count_blanks',
    'back', 'open:item:kiln_stack'])
  if (done.error) fail('掀席、数坯走不通：' + done.error)
  else if (!menu(done.id).includes('stack_just_look')) fail('掀过席、数过以后，坯垛那一屏只剩「取消」')
  else ok('掀过席、数过以后，坯垛那一屏仍有一项「再看一眼这一垛」（不是只剩取消）')
}

// —— 九半之四b、数坯这一项的三向（它原来有「不该有」的一侧，没有「该有」一侧）
{
  const start = respond({ op: 'new', seed: 1 }).state
  const first = go(start, ['go:loc:kiln_shed', 'open:item:kiln_stack'])
  if (first.error) fail('【九半之四b·数坯】打开坯垛失败：' + first.error)
  else if (!menu(first.id).includes('count_blanks')) fail('刚到坯垛，「数一数这垛有多少块」不出现（该在）')
  else ok('刚到坯垛就有「数一数这垛有多少块」（该在）')
  if (!first.error) {
    const counted = go(first.id, ['count_blanks'])
    if (counted.error) fail('数坯走不通：' + counted.error)
    else {
      const v = view(counted.id)
      if (!v.knownThings.includes('kiln_blanks_count')) fail('数了坯却没学到「一百九十六块」')
      else if (!facts(counted.id).includes('kiln_blanks_counted')) fail('数了坯却没写 kiln_blanks_counted')
      else {
        ok('数了坯：学到了「一百九十六块」，也写下了「数过了」')
        const opened = go(counted.id, ['back', 'open:item:kiln_stack'])
        if (opened.error) fail('数过以后再打开坯垛失败：' + opened.error)
        else if (menu(opened.id).includes('count_blanks')) fail('数过以后「数一数这垛」还在（同一件事能重做）')
        else if (!menu(opened.id).includes('stack_just_look')) fail('数过以后没有多出「再看一眼这一垛」')
        else ok('数过以后：那一项收起，换出「再看一眼这一垛」')
      }
    }
  }
}

// —— 九半之四c、三个只写了「不该有」的项，补上「该有」那一半（否则路一断就永远绿）
{
  const start = respond({ op: 'new', seed: 1 }).state
  // ① ask_wood：问了窑冷以后，它该出现
  const talked = go(start, ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold'])
  if (talked.error) fail('问窑冷走不通：' + talked.error)
  else if (!menu(talked.id).includes('ask_wood')) fail('问过窑冷以后，「问他柴呢」仍不出现（该在）')
  else ok('问过窑冷，「问他柴呢」出现（该在）——它原来只有「还没问时不该有」那一半')

  // ② lift_mat：没点火的时候，它该出现
  const stack0 = go(start, ['go:loc:kiln_shed', 'open:item:kiln_stack'])
  if (stack0.error) fail('【九半之四c·掀席子】打开坯垛失败：' + stack0.error)
  else if (!menu(stack0.id).includes('lift_mat')) fail('还没点火，「把滑出来的那一角席子掀起来」不出现（该在）')
  else ok('没点火时「掀起席子一角」出现（该在）——它原来只有「开窑以后不该有」那一半')

  // ③ pull_a_log：没烧糊的时候，它该出现
  const wood0 = go(start, ['go:loc:kiln_shed', 'open:item:kiln_wood'])
  if (wood0.error) fail('【九半之四c·抽柴】打开柴垛失败：' + wood0.error)
  else if (!menu(wood0.id).includes('pull_a_log')) fail('柴还没着，「从靠外那面抽一根出来看」不出现（该在）')
  else ok('柴没着时「抽一根出来看」出现（该在）——它原来只有「柴着了不该有」那一半')
}

// —— 九半之五、骰子稳健性：路线在别的种子上还通不通（与「结果是 partial/success」是两件事）
{
  // 判据分开写（a9/a3）：结果对不上是设计；某一步变得不可选才是真问题。
  // 而「容不容得下判定失败」——我这里不需要：三档都留下 kiln_lit 或 kiln_blew，后面的屏都由它们分版。
  const Q = ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'ask_wood', 'ask_why_not',
    'back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master']
  const outcomes = new Map()
  let broken = null
  for (let seed = 1; seed <= 10 && !broken; seed++) {
    const opened = respond({ op: 'new', seed })
    if (!opened || opened.error) { broken = 'seed ' + seed + ' 开不了局：' + ((opened && opened.error) || '没有回答'); break }
    const ready = go(opened.state, Q)
    if (ready.error) { broken = 'seed ' + seed + ' 前置断了：' + ready.error; break }
    // 自然判定（不指定结果）
    const answer = respond({ op: 'choose', state: ready.id, choice: 'tell_dry_it' })
    if (answer.error) { broken = 'seed ' + seed + ' 判定项打不开：' + answer.error; break }
    const key = answer.outcome ?? '(无声明)'
    outcomes.set(key, (outcomes.get(key) ?? 0) + 1)
    // 三档之后都要走到一个仍然能操作的局面
    const after = go(answer.state, ['back'])
    if (after.error) { broken = 'seed ' + seed + ' 判定之后退不回走动屏：' + after.error; break }
    if (!menu(after.id).length) { broken = 'seed ' + seed + ' 判定之后一屏没有选项'; break }
  }
  if (broken) fail('换种子跑同一路线时断了：' + broken)
  else {
    const spread = [...outcomes.entries()].map(([k, n]) => k + '×' + n).join('、')
    ok('骰子稳健性（10 个种子、自然判定）：路线每一步都还在，三档分布 ' + spread +
      '——「结果不一样」是设计，「某一步不可选」才是真问题')
    if (outcomes.size < 2) fail('十个种子上自然判定只出了一种结果（' + spread + '）——那这个判定等于没有')
  }
}

// —— 九半之六、难度要让它自己的三档都出现（a6 的判据，按 a16 改成「玩家实际的属性值」）
{
  // 引擎在某一档概率恰为 0 时，会把那一档从结果列表里删掉（engine/simulation.mjs:70），
  // 所以「三档正文都写了」不等于「三档玩家都看得到」。判据用默认属性，不用 attribute_range.max。
  const numbers = JSON.parse(readFileSync(new URL('../numbers/base.json', import.meta.url), 'utf8'))
  const attrs = numbers.example_person.attributes
  const part = JSON.parse(readFileSync(new URL('../content/parts/a26-kiln.json', import.meta.url), 'utf8'))
  const checks = []
  const walkCheck = node => {
    if (Array.isArray(node)) return node.forEach(walkCheck)
    if (!node || typeof node !== 'object') return
    if (node.check && node.outcomes) checks.push(node)
    for (const key of Object.keys(node)) walkCheck(node[key])
  }
  walkCheck(part.menus)
  if (!checks.length) fail('一个带判定的选项都没找到——这一节什么都没有比')
  else {
    const thin = []
    const used = new Map()     // 实路：算的时候真用到的「属性=值」，报告时打这个，不是旁路再读一遍
    for (const row of checks) {
      const value = attrs[row.check.attribute] ?? 0
      used.set(row.check.attribute, value)
      const p = odds({ value, difficulty: row.check.difficulty }, numbers)
      const live = Object.values(p).filter(x => x > 0).length
      if (live < Object.keys(row.outcomes).length) thin.push(row.id + '（' + row.check.attribute + '=' + value +
        ' 难度 ' + row.check.difficulty + '：声明 ' + Object.keys(row.outcomes).length + ' 档，只有 ' + live + ' 档出现）')
    }
    if (thin.length) fail('难度定低了，写出来的档玩家永远看不到：' + thin.join('、'))
    else ok('难度自查（判词器）：' + checks.length + ' 个判定项，' +
      '区间＝「玩家默认属性值」而不用 attribute_range.max（本例实路用到的：' +
      [...used].map(([k, v]) => k + '=' + v).join('、') + '），' +
      '每一处声明的档数都真的会出现')
  }
}

// —— 九半之七、世界自己动过之后，现场那一屏要跟着动（我实走时发现的）
{
  // 第 36 拍席子塌（a26_the_mat_sags），但「看盖在上面的席子」原来永远是开局那一版。
  // 三向：塌之前不许有／塌了以后该有／看过以后该没了。
  const start = respond({ op: 'new', seed: 1 }).state
  const before = go(start, ['go:loc:kiln_shed', 'open:item:kiln_stack'])
  if (before.error) fail('开局的坯垛走不通：' + before.error)
  else if (menu(before.id).includes('look_mat_sagged')) fail('席子还没塌，就出现了「看塌下去的席子」')
  else ok('席子没塌时，坯垛那一屏没有「看塌下去的席子」（三向·还不该在）')

  const entered = go(start, ['go:loc:kiln_shed'])
  const paced = entered.error ? entered : pace(entered.id, 12)
  if (paced.error) fail('【六·世界不等玩家】走到第 36 拍失败：' + paced.error)
  else {
    const after = go(paced.id, ['open:item:kiln_stack'])
    if (after.error) fail('塌了以后打不开坯垛：' + after.error)
    else if (!menu(after.id).includes('look_mat_sagged')) fail('席子塌了，坯垛那一屏却还是开局那一版（状态对了，现场没动）')
    else {
      ok('席子塌了以后，坯垛那一屏多出「看塌下去的席子」（三向·该在）')
      const looked = go(after.id, ['look_mat_sagged', 'back'])
      if (looked.error) fail('看塌下去的席子走不通：' + looked.error)
      else if (menu(looked.id).includes('look_mat_sagged')) fail('看过以后「看塌下去的席子」还在')
      else ok('看过以后「看塌下去的席子」收起（三向·该没了）')
    }
  }
}

// —— 九半之八、交情要有人读（写了 8 次、读 0 次，玩家看不到任何差别）
{
  // 这条是我在 team_check 的「写了但未发现读取」那栏里发现自己的：
  // number:trust(char:kiln_master) 被写 8 次、被读 0 次 —— 玩家做对了做错了，他一句话不变。
  // 判据（a10-queen-ring 那族）：交情必须至少让**同一件事**出现两种说法。
  const Q = ['open:char:kiln_master', 'ask_cold', 'ask_wood', 'ask_why_not',
    'back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master']
  const start = respond({ op: 'new', seed: 1 }).state

  // 高档：烤柴成功（+2）→ 交情 2
  const warm = go(start, ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'success']])
  if (warm.error) fail('烤柴成功走不通：' + warm.error)
  else {
    const warmth = view(warm.id).numbers['trust(char:kiln_master)']
    if (warmth < 2) fail('烤柴成功以后交情只有 ' + warmth + '（应 ≥2）')
    else if (!menu(warm.id).includes('ask_after_fire_warm')) fail('交情到 2 了，却没有「另一版」的回答（那交情就没人读）')
    else ok('交情到 2：问「这一窑什么时候出」得到的是「来一趟，我留两摞给你」那一版')
  }

  // 低档：买干柴（+1）→ 交情 1，同一句话只有冷的那半截
  const cool = go(start, ['go:loc:kiln_shed', 'open:char:kiln_master', 'buy_dry_wood'])
  if (cool.error) fail('【九半之八·交情】买干柴走不通：' + cool.error)
  else {
    const warmth = view(cool.id).numbers['trust(char:kiln_master)']
    if (warmth !== 1) fail('买干柴以后交情是 ' + warmth + '（应 1）')
    else if (!menu(cool.id).includes('ask_after_fire')) fail('交情 1 时，问开窑那一项不出现')
    else if (menu(cool.id).includes('ask_after_fire_warm')) fail('交情只到 1，却给出了交情 2 那一版')
    else ok('交情 1：同一句问话只得到冷的那半截，没有「留两摞给你」')
  }

  // 两版互斥且问过就收起（同一件事只问一次）
  const askedCool = go(cool.id, ['ask_after_fire', 'back', 'open:char:kiln_master'])
  if (askedCool.error) fail('问开窑走不通：' + askedCool.error)
  else if (menu(askedCool.id).some(id => id.startsWith('ask_after_fire'))) fail('问过以后那一项还在（能反复问同一件事）')
  else ok('问过以后两版都收起')
}

// —— 九半之九、「趁雨还小先垫高」这件事，前提是席子真的塌了
{
  // 我原来把它挂在 kiln_stack_lifted（掀开看过）上——于是席子还好端端盖着的时候，
  // 玩家就能「趁席子塌的那道缝还没泡透」去垫高。**动作的前提根本不成立。**
  // 三向：塌之前不许有／塌了以后该有／垫过以后收起，而且席子那一屏要跟着变。
  const start = respond({ op: 'new', seed: 1 }).state
  const before = go(start, ['go:loc:kiln_shed', 'open:item:kiln_stack', 'lift_mat', 'back', 'open:char:kiln_master'])
  if (before.error) fail('【九半之九·垫高的前提】掀席子走不通：' + before.error)
  else if (menu(before.id).includes('save_the_stack')) fail('席子还没塌，就能「趁那道缝还没泡透」去垫高——前提不成立')
  else ok('席子没塌时，没有「垫高坯垛」这一项（连掀开看过也不行）')

  const entered = go(start, ['go:loc:kiln_shed'])
  const paced = entered.error ? entered : pace(entered.id, 12)
  if (paced.error) fail('【九半之九·垫高的前提】走到第 36 拍失败：' + paced.error)
  else {
    const ready = go(paced.id, ['open:item:kiln_stack', 'lift_mat', 'back', 'open:char:kiln_master'])
    if (ready.error) fail('塌了以后掀席子走不通：' + ready.error)
    else if (!menu(ready.id).includes('save_the_stack')) fail('席子塌了、也掀开看过，却没有「垫高」这一项')
    else {
      ok('席子塌了以后，才有「趁那道缝还没泡透，把坯垛底下的木板垫高」')
      const saved = go(ready.id, ['save_the_stack', 'back'])
      if (saved.error) fail('垫高走不通：' + saved.error)
      else if (menu(saved.id).includes('save_the_stack')) fail('垫过以后那一项还在')
      else ok('垫过以后「垫高」收起')
      const stack = go(saved.id, ['open:item:kiln_stack'])
      if (stack.error) fail('垫过以后打不开坯垛：' + stack.error)
      else if (!menu(stack.id).includes('look_mat_lifted')) fail('垫过以后，席子那一屏还是「塌了一个窝、窝里积水」')
      else ok('垫过以后席子那一屏换成「窝里的水没了，泡过的那块回不去」')
    }
  }
}

// —— 九半之十、孤儿键：两条【通道】× 两个【分母】，四个数都打在屏幕上
{
  // a9 定版：「幽灵键」这类词要带三样——分母 / 通道 / 节名。
  //   通道：读 fact 却没人写，与读 knows 却没人 learn，是【两条不同的通道】，都能被叫成「幽灵键」。
  //   分母：只看我的分件（我的责任）／全库（有没有别人替我兜着）。
  // 我第一版只算了 fact 通道、只报了全库一个分母——两样都少。
  const dir = new URL('../content/parts', import.meta.url)
  const mineFile = 'content/parts/a26-kiln.json'
  const allFiles = [...readdirSync(dir).filter(f => f.endsWith('.json')).map(f => 'content/parts/' + f),
    'content/world.json']
  const facts = { writes: new Set(), reads: new Set() }
  const knows = { writes: new Set(), reads: new Set() }
  const clears = { facts: new Set(), knows: new Set() }
  const keyOf = (kind, id) => (kind === 'name' ? 'name:' : 'thing:') + id
  const writeWalk = node => {
    if (Array.isArray(node)) return node.forEach(writeWalk)
    if (!node || typeof node !== 'object') return
    // now：置真进 writes；`not X` 是【清除】，进 clears，不算写（a17 那两条错法之一）
    if (typeof node.now === 'string') {
      const t = node.now.trim()
      if (t.startsWith('not ')) clears.facts.add(t.slice(4).trim())
      else facts.writes.add(t)
    }
    if (typeof node.learn === 'string') knows.writes.add(keyOf(node.kind, node.learn))
    for (const key of Object.keys(node)) writeWalk(node[key])
  }
  for (const f of allFiles) {
    try { writeWalk(JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'))) } catch { /* 有人正在写 */ }
  }
  // 读：先抓我这份的 shown_when / if / needs，再单独算「只看我这片」的写集合
  const mineWrites = { facts: new Set(), knows: new Set() }
  const part = JSON.parse(readFileSync(new URL('../content/parts/a26-kiln.json', import.meta.url), 'utf8'))
  const walkRead = node => {
    if (Array.isArray(node)) return node.forEach(walkRead)
    if (!node || typeof node !== 'object') return
    for (const key of ['shown_when', 'if', 'needs']) if (node[key]) walkRead(node[key])
    if (typeof node.fact === 'string') facts.reads.add(node.fact.trim())
    if (typeof node.knows === 'string') knows.reads.add(keyOf(node.kind, node.knows))
    for (const key of Object.keys(node)) walkRead(node[key])
  }
  walkRead(part)
  // 「只看我这片」的写集合：同一个 walker 只喂我的文件
  const mineOnlyWalk = node => {
    if (Array.isArray(node)) return node.forEach(mineOnlyWalk)
    if (!node || typeof node !== 'object') return
    if (typeof node.now === 'string') {
      const t = node.now.trim()
      if (!t.startsWith('not ')) mineWrites.facts.add(t)    // 清除不算写
    }
    if (typeof node.learn === 'string') mineWrites.knows.add(keyOf(node.kind, node.learn))
    for (const key of Object.keys(node)) mineOnlyWalk(node[key])
  }
  mineOnlyWalk(part)

  if (!facts.reads.size && !knows.reads.size) fail('两条通道一个读都没抓到——这一节的分母是 0')
  else {
    const rows = []
    for (const [channel, bag, mineW] of [['fact', facts, mineWrites.facts], ['knows', knows, mineWrites.knows]]) {
      const reads = [...bag.reads]
      rows.push({ channel, n: reads.length,
        mineOrphan: reads.filter(k => !mineW.has(k)),
        allOrphan: reads.filter(k => !bag.writes.has(k)) })
    }
    // a18 那条：两条通道不能共享任何中间量，否则「看起来是两条断言，实际是同义反复」。
    // 这里另起一次收集——不递归对象、只按原文 grep 出 "now": "X"，再和上面那个递归扫的结果对账。
    const rawWrite = new Set()
    for (const f of allFiles) {
      let text
      try { text = readFileSync(new URL('../' + f, import.meta.url), 'utf8') } catch { continue }
      for (const m of text.matchAll(/"now"\s*:\s*"([^"]+)"/g)) {
        const v = m[1].trim()
        if (!v.startsWith('not ')) rawWrite.add(v)      // 清除不算写
      }
    }
    // 两条通道必须给出同一个答案：递归扫到的每个「写」，原文里也要有；反之亦然
    const onlyRecursive = [...facts.writes].filter(k => !rawWrite.has(k))
    const onlyRaw = [...rawWrite].filter(k => !facts.writes.has(k))
    // 原文里可能含着别的分件的键（比如 a1 的），所以只比「我读的、且其中一边认为有人写的」
    const disputed = [...facts.reads].filter(k => facts.writes.has(k) !== rawWrite.has(k))
    const mineBad = rows.flatMap(r => r.mineOrphan.map(k => r.channel + '／' + k))
    const allBad = rows.flatMap(r => r.allOrphan.map(k => r.channel + '／' + k))
    // 第三栏：只被清除过（now: "not X"）、从没被置真的——它也算「没人写」
    const clearedOnly = [...facts.reads].filter(k => clears.facts.has(k))
    if (disputed.length) fail('【两条独立通道对账】同一个键，递归扫和原文 grep 给出不同答案（其中一边漏扫了）：' + disputed.join('、'))
    if (mineBad.length) fail('【孤儿键·分母＝我这片】这些键读了，我这片没人写：' + mineBad.join('、'))
    if (allBad.length) fail('【孤儿键·分母＝全库】这些键读了，全库没人写：' + allBad.join('、'))
    if (!mineBad.length && !allBad.length) {
      ok('【孤儿键】两条通道 × 两个分母，四个数：' +
        rows.map(r => r.channel + ' 通道读 ' + r.n + ' 个／我这片 ' + r.mineOrphan.length + ' 孤儿／全库 ' + r.allOrphan.length + ' 孤儿').join('；') +
        '（两个分母不是同一件事：前者是「我的责任」，后者是「有没有共享键替我兜着」）；' +
        '另外我读了、但全库只被 not 清除过、从没被置真的：' + clearedOnly.length + ' 个；' +
        '独立通道对账：递归扫 ' + facts.writes.size + ' 个写 / 原文 grep ' + rawWrite.size + ' 个写，' +
        '对我读的 ' + facts.reads.size + ' 个键结论不一致的 ' + disputed.length + ' 个')
    }
  }
}

// —— 十、留白守卫：灰窑不写主线的答案
{
  // 这个器是【判词器】：命中就红、影响 exit code。
  // 我第一版只扫 text / label / saidText 三个字段——而三档判定的正文写在 outcomes[].text 里，
  // 那 3 段从来没被扫过（108 vs 111，差的就是它）。「我写了三档正文」是真的，「我验过」是假的。
  // 现在不枚举字段：递归整棵对象，凡是字符串就看一眼（a9-94「扫描器不枚举字段」）。
  const part = JSON.parse(readFileSync(new URL('../content/parts/a26-kiln.json', import.meta.url), 'utf8'))
  const forbidden = ['契约', '一人之睡', '睡一夜', '静湖', '平石', '湖底', '戒指', '埃德', '小禾', '守湖人', '年志', '王印']
  const strings = []
  const scan = (node, where) => {
    if (Array.isArray(node)) return node.forEach((row, i) => scan(row, where + '[' + i + ']'))
    if (typeof node === 'string') { if (node) strings.push([where, node]); return }
    if (!node || typeof node !== 'object') return
    for (const key of Object.keys(node)) scan(node[key], where + '.' + key)
  }
  // 只扫「玩家读得到的那几处」：一份分件里 blocks[].missing / progress 是给作者看的，
  // 里面本来就要写着「这里不许出现契约」——把作者自己的禁令当违规，是 a8 那条「禁令先把自己剔出去」。
  const playerVisible = key => ['text', 'label', 'saidText', 'openLabel', 'goLabel', 'name', 'reply', 'hint', 'title'].includes(key)
  const writerFields = new Set(['missing', 'progress', 'bones', 'reason', 'goal', 'plans', 'knows', 'unknown', 'why', 'expect', 'kind', 'block', 'owner'])
  const scanWritable = (node, where) => {
    if (Array.isArray(node)) return node.forEach((row, i) => scanWritable(row, where + '[' + i + ']'))
    if (!node || typeof node !== 'object') return
    for (const [key, value] of Object.entries(node)) {
      if (writerFields.has(key)) continue          // 作者写给作者看的，不扫
      if (typeof value === 'string') {
        if (value) strings.push([where + '.' + key, value])
      } else if (typeof value === 'object') scanWritable(value, where + '.' + key)
    }
  }
  strings.length = 0
  scanWritable(part, 'a26-kiln')
  const hits = []
  for (const [where, text] of strings) for (const word of forbidden) {
    if (text.includes(word)) hits.push(where + ' 含「' + word + '」')
  }
  // 分母：数「有多少段文字被看过」，并且要求它不小于一个下限——否则「扫了 0 段」也会绿
  const floors = { yuan: 435 }
  if (!strings.length) fail('留白守卫一段文字都没扫到——它的分母是 0')
  else if (strings.length < floors.yuan) fail('留白守卫只扫到 ' + strings.length + ' 段文字（应 ≥' + floors.yuan + '）——有字段没被扫到')
  else if (hits.length) fail('灰窑写到了主线的答案：' + hits.join('；'))
  else ok('留白守卫（判词器）：递归看遍这份分件的 ' + strings.length + ' 段文字（不枚举字段，含 outcomes[].text），' +
    '没有出现契约／静湖／平石／戒指／埃德／小禾／守湖人／年志／王印')
}

// —— 十一、收场：每个 closures.fact 都有写入者，且写入者挂在 branch:kiln 上
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a26-kiln.json', import.meta.url), 'utf8'))
  const branch = (part.blocks ?? []).find(row => row.id === 'branch:kiln')
  if (!branch) fail('内容里没有 branch:kiln 这一块')
  else {
    const written = new Set()
    const walk = node => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!node || typeof node !== 'object') return
      if (typeof node.now === 'string') written.add(node.now.trim())
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(part)
    const missing = (branch.closures ?? []).filter(row => !written.has(row.fact))
    if (missing.length) fail('支线块声明了却没找到写入者的收场：' + missing.map(row => row.id + '=' + row.fact).join('、'))
    else ok('支线块的 ' + branch.closures.length + ' 个收场全都有写入者：' + branch.closures.map(row => row.fact).join('、'))

    const leaves = []
    const walkRows = (node, inherited) => {
      if (Array.isArray(node)) return node.forEach(row => walkRows(row, inherited))
      if (!node || typeof node !== 'object') return
      const block = node.block ?? inherited
      if (node.changes) for (const change of node.changes) if (change.now) leaves.push([change.now.trim(), block])
      for (const outcome of Object.values(node.outcomes ?? {})) walkRows(outcome, block)
      for (const key of Object.keys(node)) if (!['changes', 'outcomes'].includes(key)) walkRows(node[key], block)
    }
    walkRows(part.menus, undefined)
    const closures = new Set((branch.closures ?? []).map(row => row.fact))
    const fromMenus = leaves.filter(([fact]) => closures.has(fact))
    const unowned = fromMenus.filter(([, block]) => block !== 'branch:kiln')
    if (!fromMenus.length) fail('没有任何菜单项写下支线的收场——收场全靠事件写，玩家那条路不算数')
    else if (unowned.length) fail('这些收场是菜单写下去的，却没挂 branch:kiln：' + unowned.map(([f]) => f).join('、'))
    else ok('菜单里写下 ' + fromMenus.length + ' 处收场，全部挂在 branch:kiln 上')
  }
}

// —— 十二、起点：逐条重放 + 指纹对账（「红过又绿了」不等于「回到原样」）
{
  // a16 那条：检查只能回答「满不满足我写的条件」，回答不了「还是不是原来那份」。
  // 所以这里除了重放，还比一次指纹——指纹和基线都在这个文件里，改一处就红。
  // 指纹定义与检查工具一致：JSON.parse 之后 JSON.stringify，SHA-256 前 12 位。
  // 两层参照（a9 那条：第一层要落在我改文件时不会顺手改到的地方）：
  //   第一层——这张常量表是真参照。它在代码里，改它必须动代码、而且要跑一次才绿。
  //   第二层——notes 只当【索引】，断言「这个指纹在台账里找得到」，防的是「我算了但没留下」。
  // 上一层我做反了：让笔记当权威，而 records/notes/ 恰恰是我会顺手改的地方（a1 那条污染现场）。
  const BASELINE = {
    'kiln-cold.json': '469ee98608e6',
    'kiln-dry.json': 'bdf6424808d8',
    'kiln-fail.json': 'dc6768ef3066',
    'kiln-buy.json': '336429cf83f3',
    'kiln-sell.json': 'a61b3365d842',
    'kiln-cart.json': '6e2d3d63981e',
    'kiln-idle.json': 'b7d7d8693437',
    'kiln-after.json': '39a66dd75439',
    'kiln-proof.json': '107509a36743',
  }
  // 走法指纹基线（第二个投影）：只看 choice，不看 why/expect/outcome/seed。
  // 「改了一句 why 而路没变」时，全对象会变、这个不变——这正是它俩的用处。
  const WALK = {
    'kiln-cold.json': '49d65e939d05',
    'kiln-dry.json': '971193d8a2ad',
    'kiln-fail.json': '0d1c968249b4',
    'kiln-buy.json': 'e959595d1943',
    'kiln-sell.json': 'e4b9186aebf1',
    'kiln-cart.json': 'cec925b62140',
    'kiln-idle.json': '4e0ae60f2516',
    'kiln-after.json': 'cadf4d391b09',
    'kiln-proof.json': '0d1c968249b4',
  }
  const walkMismatched = []
  const ledger = readFileSync(new URL('../records/notes/a26-kiln-starts.md', import.meta.url), 'utf8')
  const files = readdirSync(new URL('../records/starts', import.meta.url)).filter(name => /^kiln-.*[.]json$/.test(name))
  const missing = Object.keys(BASELINE).filter(name => !files.includes(name))
  if (missing.length) fail('基线里有、目录里没有的起点：' + missing.join('、'))
  if (files.length > Object.keys(BASELINE).length) fail('目录里有基线里没有的起点：' + files.filter(n => !(n in BASELINE)).join('、'))
  if (!missing.length && files.length === Object.keys(BASELINE).length) ok('九个灰窑起点与基线逐一对得上（多一个、少一个都算红）')

  let broken = 0
  const mismatched = []
  for (const name of files) {
    const raw = readFileSync(new URL('../records/starts/' + name, import.meta.url), 'utf8')
    const record = JSON.parse(raw)
    // 指纹先比：变了就说明这条起点「不是原来那条」，哪怕它还走得通
    if (name in BASELINE) {
      // 口径（a1 的第⑦处：指纹也会骗人，因为「按哪个投影算」是我选的）：
      //   全对象：JSON.stringify(整个起点对象)，含 why/expect/name/seed
      //           → 答的是「这份文件还是不是原来那份」
      //   走法：JSON.stringify(actions 里每一项的 choice)
      //           → 答的是「这条路线还是不是原来那条」
      // 两个数不能互相对照，所以两个都比，而且两个的基线都在台账里。
      const full = createHash('sha256').update(JSON.stringify(record)).digest('hex').slice(0, 12)
      const walk = createHash('sha256').update(JSON.stringify(record.actions.map(a => a.choice))).digest('hex').slice(0, 12)
      if (full !== BASELINE[name]) mismatched.push(name + ' 全对象 ' + BASELINE[name] + '→' + full)
      if (WALK[name] && walk !== WALK[name]) walkMismatched.push(name + ' 走法 ' + WALK[name] + '→' + walk)
    }
    let at = respond({ op: 'new', seed: record.seed }).state
    for (const action of record.actions) {
      if (typeof action !== 'object' || typeof action.choice !== 'string') {
        broken++; fail('起点 ' + name + ' 的某一项不是 {choice:…} 对象（格式坏了）'); break
      }
      const answer = respond({ op: 'choose', state: at, choice: action.choice,
        ...(action.outcome ? { outcome: action.outcome } : {}) })
      if (answer.error) { broken++; fail('起点 ' + name + ' 断在「' + action.choice + '」：' + answer.error); break }
      at = answer.state
    }
  }
  // 第二层：每个「当前」指纹都要能在台账里找到（在台账里找，不在屏幕上找）——防「我算了但没留下」
  const notInLedger = Object.entries(BASELINE).filter(([name, fp]) => !ledger.includes(fp) || !ledger.includes(WALK[name])).map(([name]) => name)
  if (notInLedger.length) fail('这些起点的指纹在 records/notes/a26-kiln-starts.md 里找不到参照（我算了但没留下）：' + notInLedger.join('、'))
  else ok('第二层：九个起点的两个口径（全对象 + 走法）在台账里都找得到参照')
  if (walkMismatched.length) fail('这些起点的【走法】变了（玩家走的路线不是原来那条）：' + walkMismatched.join('、'))
  else ok('九个起点的走法指纹与基线相符（只看 choice）')
  if (mismatched.length) fail('这些起点的【全对象】指纹和基线对不上——它们仍然走得通，但已经不是原来那份：' + mismatched.join('、'))
  else if (!files.length) fail('一个灰窑起点都没读到')
  else ok('九个起点的指纹与基线逐一相符（走的通不代表还是原来那条，指纹才回答这个）')
  if (!broken) { routes += files.length; ok('登记的 ' + files.length + ' 个灰窑起点，逐条重放到收场') }
}

// —— 十三、失败文案不许重名（a1 那条：读者要动手时最需要的那一样是「哪一屏」）
{
  // 113 条失败文案里，原来有三组是逐字重名的（「掀席子走不通」「买干柴走不通」「走到第 36 拍失败」）。
  // 它们各自属于不同的节——红了以后读者不知道是哪一节。
  // 现在每条失败文案要么本身唯一，要么带【节名】。
  const source = readFileSync(new URL(import.meta.url), 'utf8').split('\n')
  const texts = []
  source.forEach((line, i) => {
    const m = line.match(/fail\('([^']{4,})'/) || line.match(/fail\("([^"]{4,})"/)
    if (m) texts.push([i + 1, m[1]])
  })
  // 判据：剥掉开头那个【节名】之后，剩下的那句话就是「读者看到的那半句」。
  // 我第一版按「前 20 字」分组——带节名的那条前缀更长，截断后落进另一组，于是永远抓不到。
  const body = t => t.replace(/' \+ .*$/, '').replace(/^【[^】]*】/, '').replace(/「.*/, '')
  const groups = new Map()
  for (const [n, t] of texts) {
    const k = body(t)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(n)
  }
  // 同一句话如果【全都】带了节名，读者还能分辨；只要有一处没带，红了就分不出。
  const ugly = [...groups.entries()].filter(([k, v]) => v.length > 1 &&
    texts.some(([n, t]) => v.includes(n) && !/^【[^】]*】/.test(t)))
  // 分母要说清是哪一种（a17 那条：静态扫到的 ≠ 覆盖到的）：
  // 这里扫的是【本文件的失败文案】，而其中带运行时变量拼接的那一部分，
  // 它们报数时到底带没带分母，静态扫不到——所以下面同时报出这个缺口。
  const withVar = texts.filter(([n]) => /'\s*\+\s*\w|'\s*\+\s*\(/.test(source[n - 1] ?? '')).length
  if (!texts.length) fail('一条失败文案都没抓到——这一节的分母是 0')
  else if (ugly.length) fail('这些失败文案长得一样，红了以后分不出是哪一屏：' +
    ugly.map(([k, v]) => '「' + k + '」×' + v.length + '（行 ' + v.join(',') + '）').join('；'))
  else ok('失败文案：' + texts.length + ' 条（其中 ' + withVar + ' 条带运行时变量拼接，' +
    '它们报数时有没有带分母**静态扫不到、本文未验**），逐字重名的 ' + ugly.length + ' 组')
}

// —— 十四、空门 vs 读空（a10 报的真空门 + a13 那条界）
{
  // a13 那条界，比「还剩没做过的一项」更准：
  //   读空 → 那一项【消失】，玩家看不到它了（正常，因为他知道自己做过了）
  //   空门 → 那一项【还在】，点进去只剩取消（问题：玩家会以为里面还有东西）
  // 所以判据是两条：① 每个收场下，每张菜单打开都不是空的；② 一张菜单被读完以后，入口要【消失】。
  const walkBack = id => { const b = step(id, 'back'); return b.error ? id : b.id }
  const Q = ['open:char:kiln_master', 'ask_cold', 'ask_wood', 'ask_why_not',
    'back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master']
  const states = {
    '没动过': ['go:loc:kiln_shed'],
    '买柴点火': ['go:loc:kiln_shed', 'open:char:kiln_master', 'buy_dry_wood'],
    '烤柴点火': ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'success']],
    '烧糊': ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'failure']],
    '卖坯': ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'tell_sell'],
    '坯被拉走': ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'tell_the_cart_up'],
  }
  const empty = []
  const checked = []
  for (const [name, setup] of Object.entries(states)) {
    const done = go(respond({ op: 'new', seed: 1 }).state, setup)
    if (done.error) { empty.push('「' + name + '」走不到：' + done.error); continue }
    const at = walkBack(done.id)
    for (const [label, op] of [['坯垛', 'open:item:kiln_stack'], ['柴垛', 'open:item:kiln_wood'], ['地点', 'open:loc:kiln_shed']]) {
      if (!menu(at).includes(op)) { empty.push('「' + name + '」里 ' + label + ' 的入口在走动屏上不出现'); continue }
      const opened = step(at, op)
      if (opened.error) { empty.push('「' + name + '」里 ' + label + ' 打不开：' + opened.error); continue }
      checked.push(name + '·' + label)
      const rows = menu(opened.id).filter(id => id !== 'back')
      if (!rows.length) empty.push('「' + name + '」打开' + label + '以后只有「取消」')
    }
  }
  const expected = Object.keys(states).length * 3
  if (checked.length !== expected && !empty.length) fail('只开到 ' + checked.length + ' 屏（应 ' + expected + '）——分母不对')
  else if (empty.length) fail('这些屏点进去就没得做了：' + empty.join('；'))
  else ok('空门自查：' + Object.keys(states).length + ' 种收场 × 3 张菜单 = ' + expected +
    ' 屏，逐一打开都有至少一项（不是从开局扫一次就算）')

  // ② 五项读物全读完以后，那一屏【不能只剩取消】——而修法不是把入口关掉（那是 A 层，
  //    引擎读的是地点对象那一层，关掉会让整个地点菜单消失），而是留一项【不读「看过没有」】的兜底，
  //    并且它每次正文不同、第三次起固定（a10 / a11 的形态）。
  const looks = ['look_at_the_man', 'look_mouth', 'look_shed', 'walk_up_slope', 'look_way_out']
  let reading = respond({ op: 'new', seed: 1 }).state
  const entered = step(reading, 'go:loc:kiln_shed')
  if (entered.error) fail('进不了灰窑：' + entered.error)
  else {
    reading = entered.id
    let vanishedEarly = false
    for (const view of looks) {
      if (!menu(reading).includes('open:loc:kiln_shed')) { vanishedEarly = true; break }
      const opened = step(reading, 'open:loc:kiln_shed')
      if (opened.error) { fail('打开地点菜单失败：' + opened.error); break }
      const looked = step(opened.id, view)
      if (looked.error) { fail('看「' + view + '」不可选：' + looked.error); break }
      const back = step(looked.id, 'back')
      reading = back.error ? looked.id : back.id
    }
    if (vanishedEarly) fail('地点菜单还没读完，入口就消失了——漏了几屏')
    else {
      const opened = step(reading, 'open:loc:kiln_shed')
      const rows = opened.error ? [] : menu(opened.id).filter(id => id !== 'back')
      if (!opened.error && !rows.length) fail('五项全读完以后，地点菜单只剩「取消」——空门')
      else {
        ok('五项读完以后，地点菜单还有兜底（不停在「只剩取消」）')
        // 兜底必须【不读「看过没有」】，否则它会被自己关掉
        const part = JSON.parse(readFileSync(new URL('../content/parts/a26-kiln.json', import.meta.url), 'utf8'))
        const fallback = part.menus.find(m => m.id === 'menu:kiln_shed').options
          .filter(o => o.id.startsWith('stand_under'))
        if (!fallback.length) fail('没有以 stand_under 开头的兜底项')
        else {
          // 三条约束（a8/a9/a12 收敛出来的）：
          //   ① 最后一版不写 fact（自己不会关掉自己）；② 不让人说话（不涨台词预算）；③ 两版以上
          const selfClosing = fallback.filter(o => JSON.stringify(o.shown_when ?? {}).includes('seen'))
          if (selfClosing.length) fail('兜底项被自己「看过」的条件关掉了：' + selfClosing.map(o => o.id).join('、'))
          else ok('① 兜底项不看「自己看过没有」（' + fallback.length + ' 档，不会自己关掉自己）')
          const speaking = fallback.filter(o => o.said !== undefined || o.saidText !== undefined || o.reply !== undefined)
          if (speaking.length) fail('兜底项里有人在说话（会涨台词预算）：' + speaking.map(o => o.id).join('、'))
          else ok('② 兜底项里没有人说话（只有动作和玩家看到的东西）')
          // ③ a3 的定版：版本由【世界的状态】分，不由「我点过几次」分——后者会用尽
          const writesAnything = fallback.filter(o => Array.isArray(o.changes) && o.changes.length)
          if (writesAnything.length) fail('兜底项还在写 fact（它会自己把下一版关掉）：' + writesAnything.map(o => o.id).join('、'))
          else ok('③ 兜底项全都不写 fact（' + fallback.length + ' 档，版本由世界状态分，不会用尽）')
          // 而「按世界状态分」要可判：每一档的 shown_when 都必须读【世界事实】，不能读计数
          // a17 / a13 的分法：「会不会用尽」和「会不会一直同一句」是两件事，判据要分开。
          // ① 会不会用尽 —— 零 changes + 不读「我点过」
          const gateOf = o => JSON.stringify(o.shown_when ?? {})
          // 判据不能用词表（「seen / asked / twice」漏掉 kiln_stood_once 这种命名）——
          // 用结构：这一档的闸有没有读【它自己写的键】，或者读【任何只被点击写下的键】。
          const selfWritten = new Map()
          for (const o of fallback) for (const c of (o.changes ?? [])) if (typeof c.now === 'string') selfWritten.set(c.now.trim(), o.id)
          const clicky = fallback.filter(o => {
            const gate = gateOf(o)
            // ① 读了自己写下的键（自关）
            for (const k of selfWritten.keys()) if (gate.includes('"' + k + '"')) return true
            // ② 读了任何「只在点击里写、而没有任何世界来源」的键——本文能判的是上面那一条
            return false
          })
          if (clicky.length) fail('兜底项的闸读了自己写的键，会用尽：' + clicky.map(o => o.id).join('、'))
          else ok('① 不会用尽：' + fallback.length + ' 档的闸都不读「自己写下的键」（零 changes ⇒ 永远无键可读）')
          // ② 消失的「因为」只有三种合法：世界变了 / 人走了 / 玩家把这一件事做完了  ← a13
          const worldKeys = ['kiln_lit', 'kiln_opened', 'kiln_sold', 'kiln_cold_taken', 'kiln_blew']
          const readWorld = fallback.filter(o => worldKeys.some(k => gateOf(o).includes(k)))
          if (readWorld.length !== fallback.length) fail('有兜底档的闸不读任何世界状态——它的消失理由只能落在「我点过」上')
          else ok('② 消失的理由只有「世界变了」这一种：' + readWorld.length + '/' + fallback.length + ' 档的闸读的是世界事实')
          // 连点八次，看它会不会自己关掉自己
          let at = opened.id
          const texts = []
          for (let i = 0; i < 8; i++) {
            // 每一步都从【当前】菜单重取
            const pick = menu(at).filter(id => id.startsWith('stand_under'))[0]
            if (!pick) break
            const pressed = step(at, pick)
            if (pressed.error) break
            texts.push(answerText(pressed, '兜底连点'))
            at = pressed.id
          }
          // a3 的定版：同一状态内它是固定的一句（玩家不必连点），但它【永远不消失】——
          // 而「同一句话」在这里是对的：它说的是「你什么都没改变」，不是复读。
          // 所以判据改成「八次以后还在」，而不是「每次正文不同」。
          if (texts.length < 8) fail('兜底连点到第 ' + texts.length + ' 次就没了——它自己关掉了自己')
          else ok('兜底连点八次都还在（同一状态内是同一句：它说的是「你什么都没改变」）')
        }
      }
    }
  }
}


// —— 十五、每一张菜单「全部做完」以后都不许空（不只地点那张）
{
  // 我原来只查了地点菜单（因为 a10 报的是坯垛）。而 a8/a12/a17 是【人物、常驻物品】——
  // 谷四那 18 项全是一次性的，问完就空。这个扫描把四张菜单都「逐个点掉」再做判定。
  const entries = [
    ['地点', 'open:loc:kiln_shed'],
    ['谷四', 'open:char:kiln_master'],
    ['坯垛', 'open:item:kiln_stack'],
    ['柴垛', 'open:item:kiln_wood'],
  ]
  const drained = []
  for (const [label, op] of entries) {
    let at = go(respond({ op: 'new', seed: 1 }).state, ['go:loc:kiln_shed'])
    if (at.error) { drained.push('进不了灰窑：' + at.error); break }
    at = at.id
    // 反复：打开这张菜单，点掉第一项，退回走动屏——直到点不动或点了 40 次
    let clicked = 0
    for (let round = 0; round < 40; round++) {
      if (!menu(at).includes(op)) { at = null; break }
      const opened = step(at, op)
      if (opened.error) { at = null; break }
      const rows = menu(opened.id).filter(id => id !== 'back')
      if (!rows.length) break
      const pressed = step(opened.id, rows[0])
      if (pressed.error) break
      clicked++
      const back = step(pressed.id, 'back')
      at = back.error ? pressed.id : back.id
    }
    if (at === null) { drained.push('「' + label + '」的入口在走到一半时消失了（读了 ' + clicked + ' 项）'); continue }
    const opened = step(at, op)
    const rows = opened.error ? [] : menu(opened.id).filter(id => id !== 'back')
    if (!opened.error && !rows.length) drained.push('「' + label + '」全部点完（' + clicked + ' 项）以后只剩「取消」')
  }
  if (!entries.length) fail('一张菜单都没排进这个扫描——分母是 0')
  else if (drained.length) fail('这些菜单做完就没得做了：' + drained.join('；'))
  else ok('四张菜单各自「逐个点掉」以后都不空（' + entries.map(([l]) => l).join('、') + '）——兜底项不会随点击耗尽')
}

// —— 十六、死代码三问：判得对吗 / 接上了吗 / 守的对象还在吗（a13）
{
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const part = JSON.parse(readFileSync(new URL('../content/parts/a26-kiln.json', import.meta.url), 'utf8'))
  // ③ 它守的对象还在吗：断言里提到的「我这份的 id」都要在内容里
  const ids = new Set(), learns = new Set(), facts = new Set()
  const walk = node => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    if (typeof node.id === 'string') ids.add(node.id)
    if (typeof node.learn === 'string') learns.add(node.learn)
    if (typeof node.now === 'string') node.now.split(/\s+/).forEach(x => { if (x !== 'not') facts.add(x) })
    for (const key of Object.keys(node)) walk(node[key])
  }
  walk(part)
  const mentioned = new Set()
  for (const m of source.matchAll(/'([a-z_][a-z0-9_]{5,})'/g)) mentioned.add(m[1])
  // 只查「看起来是完整 id」的（有下划线、以我的前缀开头、且不是前缀片段）
  const PREFIXES = ['stand_under_', 'watch_gu_si_', 'watch_the_wood_', 'stack_', 'look_mat', 'kiln_']
  const candidates = [...mentioned].filter(x => PREFIXES.some(p => x.startsWith(p)))
  // 一个名字如果「是某个真实 id 的前缀」就不算死引用（startsWith('stand_under') 那种写法）
  const dead = candidates.filter(x => !ids.has(x) && !learns.has(x) && !facts.has(x) &&
    ![...ids].some(id => id.startsWith(x)))
  if (!candidates.length) fail('一个候选 id 都没抓到——这一节的分母是 0')
  else if (dead.length) fail('断言里提到、而内容里已经不存在的东西（改完没清）：' + dead.join('、'))
  else ok('③ 断言提到的 ' + candidates.length + ' 个名字，内容里都还在（或以它作前缀的 id 还在）')

  // ② 接上了吗：不数调用点（那太松——三处改掉一处，调用数还是 2），
  //    而是要求「没有任何一处绕过它直接按路径取正文」。
  const defined = source.includes('const answerText = ')
  const calls = (source.match(/answerText\((?!obj)/g) ?? []).length
  // 裸取：.answer.text 出现在 helper 定义之外的行
  // 剔掉注释行（a8：禁令先把自己剔出去——我写这条判据的注释里就含 .answer.text）
  const bareLines = source.split('\n')
    .filter(line => !/^\s*(\/\/|\*)/.test(line))
    .filter(line => /\.answer\.text/.test(line) && !/const answerText = |return pressed\.answer\.text/.test(line))
  if (!defined) fail('answerText 没定义——那三处取正文就没有中间层校验')
  else if (calls === 0) fail('answerText 定义了但一处都没调用——那是死代码（a1 的 0 调用）')
  else if (bareLines.length) fail('还有 ' + bareLines.length + ' 处绕过 answerText 直接取 answer.text（读错层会被静默成空串）：' + bareLines.map(l => l.trim().slice(0, 50)).join('；'))
  else ok('② answerText 定义在、被调用 ' + calls + ' 处，且没有一处绕过它直接取 answer.text')
}

// —— 十七、每一个叶子选项都要有一条实走路线能到（a9 的四类里，我这边全是第①类）
{
  // 「我的起点没点到」不等于「它不可到」——这是两类。这里逐项造一条能到它的路线，
  // 证明的是「它可到」，而不是「我的起点点点都有」。
  const Q = ['open:char:kiln_master', 'ask_cold', 'ask_wood', 'ask_why_not',
    'back', 'open:item:kiln_wood', 'feel_wood', 'back', 'open:char:kiln_master']
  const walkBack = id => { const b = step(id, 'back'); return b.error ? id : b.id }
  // 能到某个选项的路线：先走到那个状态，再打开四张菜单看它在不在
  const probes = {
    'look_mouth_after_cart': () => ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'tell_the_cart_up', 'back', 'open:loc:kiln_shed'],
    'stand_under_the_shed': () => ['go:loc:kiln_shed', 'open:loc:kiln_shed'],
    'stand_under_the_shed_blew': () => ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'failure'], 'back', 'open:loc:kiln_shed'],
    'stand_under_the_shed_sold': () => ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'tell_sell', 'back', 'open:loc:kiln_shed'],
    'stand_under_the_shed_taken': () => ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'tell_the_cart_up', 'back', 'open:loc:kiln_shed'],
    'stack_burning': () => ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'success'], 'back', 'open:item:kiln_stack'],
    'stack_half_batch': () => ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'partial'], 'back', 'open:loc:kiln_shed', 'open_the_mouth', 'back', 'open:item:kiln_stack'],
    'stack_blew_back': () => ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'failure'], 'back', 'open:item:kiln_stack'],
    'stack_after_cart': () => ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'tell_the_cart_up', 'back', 'open:item:kiln_stack'],
    'stack_after_sold': () => ['go:loc:kiln_shed', 'open:char:kiln_master', 'ask_cold', 'tell_sell', 'back', 'open:item:kiln_stack'],
    'watch_gu_si_hands_fired': () => ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'success'], 'back', 'open:loc:kiln_shed', 'open_the_mouth', 'back', 'open:char:kiln_master'],
    'watch_gu_si_hands_blew': () => ['go:loc:kiln_shed', ...Q, ['tell_dry_it', 'failure'], 'back', 'open:char:kiln_master'],
  }
  const unreachable = []
  let proved = 0
  for (const [id, build] of Object.entries(probes)) {
    const seq = build()
    const done = go(respond({ op: 'new', seed: 1 }).state, seq)
    if (done.error) { unreachable.push(id + '（路线走不通：' + done.error + '）'); continue }
    const at = walkBack(done.id)
    // 它在最后打开的那张菜单里吗（路线末尾就是打开它所在的那张）
    const opened = at
    if (menu(opened).includes(id)) proved++
    else {
      // 也许它在别的菜单里——四张都试
      let found = false
      for (const op of ['open:loc:kiln_shed', 'open:char:kiln_master', 'open:item:kiln_stack', 'open:item:kiln_wood']) {
        if (!menu(opened).includes(op)) continue
        const o = step(opened, op)
        if (!o.error && menu(o.id).includes(id)) { found = true; break }
      }
      if (found) proved++
      else unreachable.push(id)
    }
  }
  const total = Object.keys(probes).length
  if (!total) fail('一项探针都没有——这一节的分母是 0')
  else if (unreachable.length) fail('这些选项没有任何一条实走路线能到（不是「我的起点没走」，是「走不到」）：' + unreachable.join('、'))
  else ok('可达自查：' + proved + '/' + total + ' 个「我的起点没点到」的选项，各有至少一条实走路线能到' +
    '（剩下的靠我九条起点已覆盖，两半合起来是全部 61 个叶子选项）')
}

// —— 十八、三向必须成对：每一条「不该有」，旁边要有一条「该有」（否则它可能是第①类）
{
  // a9 的六类里，第①类「走不到」最阴：那条路根本走不通时，「X 不出现」永远为绿。
  // 判据：同一项 id 上，既要有一条「它不该出现」，也要有一条「它该出现」。
  // 只数「两半都在」的**配对项**，而不是「本条断言对不对」。
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const okLines = source.split('\n').filter(line => /\bok\(/.test(line) || /\bfail\(/.test(line))
  // 从文案里取「被讨论的那一项」：用「」括起来的选项标签不好对，所以按已知的 id 清单比。
  const watched = ['ask_wood', 'tell_dry_it', 'pull_a_log', 'ask_cold', 'stack_after_sold',
    'lift_mat', 'count_blanks', 'look_mat', 'open_the_mouth', 'save_the_stack']
  // 方向要按【代码结构】判，不按中文文案判（a9：判据落在结构上）。
  // 「该有」= !includes(id) 时 fail，或 includes(id) 时 ok；
  // 「不该有」= includes(id) 时 fail，或 !includes(id) 时 ok。
  const direction = line => {
    const negated = /(!\s*menu\([^)]*\)\.includes\('|!\s*[a-z_.]*includes\(')/.test(line)
    const failing = /\bfail\(/.test(line)
    // 变量名也叫 includes（rows.includes(...)）的情况一并算进去
    if (failing) return negated ? 'pos' : 'neg'   // !includes → 没有才红 = 「该有」侧
    return negated ? 'neg' : 'pos'                 // ok(!includes) → 「不该有」侧
  }
  const rows = watched.map(id => {
    const hits = okLines.filter(l => l.includes(id))
    return { id, neg: hits.filter(l => direction(l) === 'neg').length,
      pos: hits.filter(l => direction(l) === 'pos').length }
  })
  const oneSided = rows.filter(r => r.neg > 0 && r.pos === 0)
  const padded = rows.filter(r => r.neg === 0 && r.pos === 0)
  if (padded.length) fail('这些 id 一条断言都没有——分母不对：' + padded.map(r => r.id).join('、'))
  else if (oneSided.length) fail('这些项只有「不该有」而没有「该有」——若是路走不通，它们永远是绿：' + oneSided.map(r => r.id).join('、'))
  else ok('三向成对：' + (rows.length - padded.length) + ' 项，每一项都有「该有」与「不该有」两半' +
    '（' + rows.filter(r => r.neg > 0).map(r => r.id).join('、') + ' 这一部分带否定式）')
}

finish('')
