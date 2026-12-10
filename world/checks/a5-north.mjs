/*
 * 【改完四段】(a9/a1)：改 → 验改动在不在（取和验用同一个字面量）→ 跑自己的检查 → 跑 team_check。
 * 【器分型】(a13/a9)：报通过时分两栏——「验过了」与「布了防线」，别用「全绿」这个词。
 *   验过了（诊断型·有据／或结构类零命中——a17：结构类器零命中 = 内容的状态）：
 *     十四 戚九一进去就有两件事（改前提前它是红的）／十五 布包那屏两项／十六 空营四座粮囤。
 *   布了防线（防守型）：留白守卫（许诺收成那批词）——只说明「我这片没有这些字」。
 *   其余结构类零命中（四版看地、空门、留白之外的）也进「验过了」。
 * a5 银冠城·北门：四斤粗盐和两把米。
 * 1. 坡上那条绕出去的路，只有他肯说才开。
 * 2. 答应不说 → north_quiet；第 120 拍他们搬走（north_moved），棚子空了、阿筲收起。
 * 3. 给两枚铜板 → north_funded；同样在第 120 拍搬走。
 * 4. 巡夜棚里全说 → north_reported，当场两枚赏钱；巡夜的人当拍就清了墙根、葛六丢差事。
 * 5. 什么都不做 → 第 120 拍巡夜自己找上来，墙根被清、葛六被撤。
 * 7. 只说那块石头是松的 → north_sealed：天亮前封了石缝，墙根一个人没少，葛六还在长凳上，门边不再有布包。
 *
 * 【扫的范围】十三条断言：① 绕出去的路要问出来；② 四档收场与不介入；
 * ③ 布包、搬到空营、营墙外那块地三条走法与封石后的地；④ 留白守卫（不许诺收成）；
 * ⑤ 空门守卫（第一层）；⑥ 阿筲／戚九会自己动。
 */
import { createApi } from '../api.mjs'
import { readFileSync as readSelf, writeSync } from 'node:fs'

// a3：exit 钩子必须注册在**最前面**——中途抛错时，写在末尾的钩子还没注册。
// 平台差异（a3 实测八组，含 20 万行 5.4MB）：文件/TTY(POSIX) 同步、管道(Windows) 同步、管道(POSIX) 异步。
// **我们全队都在 Windows 管道的这一台上，所以「我这儿不丢」不等于「不会丢」。**
// 最好的形态是不用 process.exit()——但它对，理由不是「stdout 一定 flush」，
// 而是「少一条需要我记住的规矩」：exitCode 让进程自然退出，就没有「早退」这个状态。
// a3：任何退出路径都打这一句——assert 抛错、未捕获异常都不会走末行，
// 而 exit 事件是唯一一个「不管怎么退出都会跑」的地方。
process.on('exit', code => {
  if (code !== 0) {
    // a9/a18/a21/a28：兜底六件——①在顶部 ②读的变量也在此之前初始化 ③显式 exitCode=1
    // ④真算红 ⑤自己报数字 + 写「此后各节未执行」 ⑥进「失败原因」那一段
    // ②的解法：用 typeof 探测（而不是直接读 let 声明的变量，那会抛 TDZ）
    process.exitCode = 1
    // ②的解法：包一层 try/catch——`typeof` 对 let 的 TDZ 也会抛（我实测过），所以不能靠 typeof。
    // 这样兜底彻底不依赖声明顺序。
    let counts = ''
    try {
      counts = ' · 断言 ' + (passed + failed) + ' 条（通过 ' + passed + ' · 失败 ' + failed + '）'
    } catch (error) {
      counts = ' · 计数变量还没初始化（这次是「没走到最后」）'
    }
    // a3：说明打到 **stderr**（和栈同一个流），顺序才可控——否则 stdout/stderr 交错不确定，
    // 读者可能先看到我那句、再看到栈，会以为「未通过」是另一件事。
    // writeSync 的理由不是「防丢」，是「不依赖 stdout 的缓冲时机」（a3：少一个假设）。
    writeSync(2, '✗ a5 北门检查失败（出口码 ' + code + '）· ' + counts + '——**此后各节未执行，不是它们通过了**；上面的 ✗ 都是真的；如果是未捕获异常，**真因是紧跟着的这一段栈**（不是另一件事）——别把这一屏读成通过\n')
  }
})

/* 自锚（a13/a9 定版）：为什么放开头——截断砍的是尾部，锚放末尾会一起被砍掉，于是文件被砍了检查还绿。
 * 为什么用 >= 而不是 ==——正常加内容不误红，被砍必红。
 * 余量会随加断言而变大，所以这里自己重算「最小的一节」，余量 >= 它就在失效时报出建议值（a9 最后一版）。 */
const SELF_LINES = 554
import { readFileSync } from 'node:fs'

const { respond } = createApi()
let passed = 0, failed = 0
const fail = m => { console.error('✗ ' + m); failed++; process.exitCode = 1 }
const selfRaw = readSelf(new URL(import.meta.url)).toString()
const selfLines = selfRaw.split('\n').length
const selfBytes = Buffer.byteLength(selfRaw, 'utf8')
if (selfLines < SELF_LINES) {
  // a18：行数 < 下限**有两种真因**——真截断，或下限被调高过。两句分开说，别让读者只想到一种。
  const shortBy = SELF_LINES - selfLines
  fail('自锚①：本文件只剩 ' + selfLines + ' 行（应 ≥' + SELF_LINES + '，差 ' + shortBy + ' 行）——' +
    (shortBy <= 12
      ? '**差值很小，更可能是下限过期**（我刚加过内容？把它调到 ' + (selfLines - 9) + ' 附近再跑）'
      : '**差值很大，文件更可能被截断**——先恢复，别急着调下限'))
  // a17 的统一形态：先 console.error 具体原因（fail 已做）、再 console.log 一句「未通过」、
  // 再设 exitCode（fail 已做）、最后 throw。
  // 为什么是 throw（a3/a8/a17 三家独立发现）：exitCode 只设码不停；process.exit 停但会丢缓冲（在某些平台）；
  // **throw 既停、又让进程自然退出**。
  // 而「不用 process.exit」的理由**不是**「stdout 一定 flush」（a3 实测这台机器两种都不丢），
  // 是「少一条需要我记住的规矩」——exitCode 让进程自然退出，就没有「早退」这个状态。
  console.log('✗ a5 北门检查未通过：自锚①失效（行数低于下限）——出口码 1，别把这一屏读成通过；先看上面那句是「下限过期」还是「文件被截断」')
  throw new Error('自锚失效，后面的断言不再执行')
}
/* 锚仍有效吗：最小的一节自己重算（扫分节标题的间距），余量 >= 它说明锚已悄悄失效 */
const anchorHeads = selfRaw.split('\n').map((l, i) => /^\/\* [一二三四五六七八九十百]+、/.test(l) ? i : -1).filter(i => i >= 0)
/* 最小节的量法（a11 定版）：一个分节标题到下一个标题之间、真的有正文的那一段（间隙 >= 3 行）。
 * 标题紧挨标题的是排版，不是节——不排除它会让 minGap 小到 1~2，锚在完好文件上天天喊失效。 */
const anchorGaps = anchorHeads
  .map((h, k) => (k + 1 < anchorHeads.length ? anchorHeads[k + 1] : selfLines) - h)
  .filter(gap => gap >= 3)
const anchorMinGap = anchorGaps.length ? Math.min(...anchorGaps) : selfLines
const anchorMargin = selfLines - SELF_LINES
const ok = m => { passed++; console.log('✓ ' + m) }
const note = m => console.log('· ' + m)
ok('自锚①：本文件 ' + selfLines + ' 行 / ' + selfBytes + ' 字节（下限 ' + SELF_LINES + ' 行）')
if (anchorMargin >= anchorMinGap) {
  fail('锚已失效：余量 ' + anchorMargin + ' 行 ≥ 最小的一节 ' + anchorMinGap + ' 行——请把下限提到 ' + (selfLines - anchorMinGap + 1))
} else {
  ok('锚仍有效：余量 ' + anchorMargin + ' 行 < 最小的一节 ' + anchorMinGap + ' 行（行数增长不用调阈值，这条会自己看着）')
}
const menu = id => (respond({ op: 'choices', state: id }).choices ?? []).map(row => row.id)
const view = id => respond({ op: 'choices', state: id }).audit.view
const facts = id => view(id).facts
const knows = (id, thing) => (view(id).knownThings ?? []).includes(thing)
const has = (id, fact) => facts(id).includes(fact)

function step (id, choice, outcome) {
  if (!menu(id).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + menu(id).join(', ') }
  const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
  return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
}
function fromStart (startId) {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  let id = respond({ op: 'new', seed: file.seed }).state
  for (const action of file.actions) {
    const next = step(id, action.choice, action.outcome)
    if (next.error) return next
    id = next.id
  }
  return { id }
}
const openChar = (id, who) => {
  let cur = id
  if (menu(cur).includes('open:' + who)) return { id: step(cur, 'open:' + who).id }
  if (menu(cur).includes('go:' + who)) { const walked = step(cur, 'go:' + who); if (walked.error) return walked; cur = walked.id }
  if (menu(cur).includes('open:' + who)) return { id: step(cur, 'open:' + who).id }
  return { error: '到不了 ' + who + '；当时有：' + menu(cur).join(', ') }
}
const backOut = id => { let cur = id; for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return { id: cur } }
/* 从剪短的 north-camp（只证到分叉口）等拍走到空营——a24：时间推移不必占一条起点 */
function atCamp () {
  const start = fromStart('north-camp')
  if (start.error) return start
  const moved = till(start.id, 'north_moved')
  if (moved.error) return moved
  if (!moved.steps) return { error: '等拍那一步都没走（steps = 0）——a18：后面所有「没读到」都是废话' }
  const back = backOut(moved.id)
  let cur = back.id
  if (back.error) return back
  // 「去空营」的入口在墙根那一屏，不在北门——先走过去
  if (!menu(cur).includes('go:loc:north_camp') && menu(cur).includes('go:loc:north_wall')) cur = step(cur, 'go:loc:north_wall').id
  const walk = menu(cur).includes('go:loc:north_camp') ? step(cur, 'go:loc:north_camp') : { id: cur }
  if (walk.error) return walk
  const inside = menu(walk.id).includes('open:loc:north_camp') ? step(walk.id, 'open:loc:north_camp') : { id: walk.id }
  return inside.error ? inside : { id: inside.id, steps: moved.steps }
}
function till (id, fact, limit = 200) {
  const start = backOut(id)
  if (start.error) return start
  let current = start.id
  let steps = 0   // a18：走法本身一步都没走时，后面所有「没读到」都是废话——把步数带出去
  for (let i = 0; i < limit; i++) {
    if (facts(current).includes(fact)) return { id: current, steps }
    const target = menu(current).includes('go:loc:silver_gate') ? 'go:loc:silver_gate'
      : menu(current).includes('go:loc:north_gate') ? 'go:loc:north_gate'
      : menu(current).includes('go:loc:north_wall') ? 'go:loc:north_wall' : null
    if (!target) return { error: '走不动了，等不到 ' + fact + '；当时有：' + menu(current).join(', ') }
    const next = step(current, target)
    if (next.error) return next
    current = next.id
    steps++
  }
  return { error: '走了 ' + limit + ' 步，' + fact + ' 仍不成立' }
}


/* 一、路要他说才开 */
{
  const start = fromStart('north-gate')
  if (start.error) fail('north-gate 起点断了：' + start.error)
  else if (menu(start.id).some(id => id.includes('north_wall'))) fail('还没问过墙根，坡上那条路就已经在了')
  else {
    const known = step(start.id, 'open:char:ge_liu')
    const asks = known.error ? known : [ 'look_ge_liu', 'ask_gate', 'ask_paper', 'ask_leg', 'back' ].reduce((acc, c) => acc.error ? acc : step(acc.id, c), known)
    const stone = asks.error ? asks : step(asks.id, 'open:item:north_stone')
    const loo = stone.error ? stone : step(stone.id, 'look_stone')
    const out = loo.error ? loo : step(loo.id, 'back')
    const ge = out.error ? out : step(out.id, 'open:char:ge_liu')
    const told = ge.error ? ge : [ 'ask_stone', 'ask_wall', 'offer_path', 'back' ].reduce((acc, c) => acc.error ? acc : step(acc.id, c), ge)
    if (told.error) fail('问墙根那条断了：' + told.error)
    else if (!menu(told.id).some(id => id.includes('north_wall'))) fail('他说了绕出去的路，坡上那条路却没开')
    else ok('坡上那条绕出去的路，只有他肯说才开（问出墙根之前没有）')
  }
}

/* 二、答应不说：他们搬走 */
{
  const at = fromStart('north-quiet-proof')
  if (at.error) fail('north-quiet-proof 起点断了：' + at.error)
  else if (!has(at.id, 'north_quiet') || !has(at.id, 'north_gate_delivery')) fail('答应不说那一屏没写 north_quiet／north_gate_delivery')
  else {
    const later = till(at.id, 'north_moved')
    if (later.error) fail('保密以后等不到搬走：' + later.error)
    else if (has(later.id, 'north_cleared')) fail('他们自己搬走了，却被当成被清走')
    else if (menu(later.id).some(id => id.includes('char:a_shao'))) fail('棚子空了，阿筲还在地图上')
    else ok('答应不说：第 120 拍他们自己搬走（north_moved），棚子空了、阿筲收起')
  }
}

/* 三、给两枚铜板：同样搬走 */
{
  const at = fromStart('north-wall')
  const give = at.error ? at : step(at.id, 'give_food')
  if (give.error) fail('给她两枚：' + give.error)
  else if (!has(give.id, 'north_funded')) fail('给了两枚，没写 north_funded')
  else if (view(give.id).numbers['coins(player)'] !== view(at.id).numbers['coins(player)'] - 2) fail('给钱没扣两枚铜板')
  else {
    const later = till(give.id, 'north_moved')
    if (later.error) fail('给了钱以后等不到搬走：' + later.error)
    else ok('给她两枚：够买一袋粗盐，第 120 拍他们照样搬走（north_funded → north_moved）')
  }
}

/* 四、去巡夜棚说一声 */
{
  const at = fromStart('north-report')
  const coinsBefore = at.error ? 0 : view(at.id).numbers['coins(player)']
  const loose = at.error ? at : (() => { let cur = at.id; for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return { id: cur } })()
  const walked = loose.error ? loose : step(loose.id, 'go:loc:north_watch')
  const shed = walked.error ? walked : step(walked.id, 'open:loc:north_watch')
  const heard = shed.error ? shed : step(shed.id, 'ask_shed_wall')
  const rep = heard.error ? heard : step(heard.id, 'tell_all')
  if (rep.error) fail('报发那条：' + rep.error)
  else if (!has(rep.id, 'north_reported')) fail('报了没说 north_reported')
  else if (view(rep.id).numbers['coins(player)'] !== coinsBefore + 2) fail('报发没有赏那两枚')
  else if (!has(rep.id, 'north_cleared') || !has(rep.id, 'ge_liu_dismissed')) fail('报了以后墙根没清、葛六没撤')
  else {
    const next = backOut(rep.id)
    const ge = openChar(next.id, 'char:ge_liu')
    if (ge.error) fail('回去找葛六：' + ge.error)
    else if (!menu(ge.id).includes('ask_after_dismissed')) fail('葛六被撤了，却没有「问他还在不在这儿看门」')
    else if (menu(ge.id).includes('ask_gate')) fail('葛六被撤了，还在讲这条门怎么走')
    else ok('巡夜棚里全说：当场两枚赏钱，墙根被清、葛六丢了差事，他的菜单换成那一句')
  }
}

/* 五、什么都不做 */
{
  const at = fromStart('north-gate')
  const later = at.error ? at : till(at.id, 'north_cleared')
  if (later.error) fail('不介入那条断了：' + later.error)
  else if (!has(later.id, 'ge_liu_dismissed')) fail('墙根被清了，葛六却没被撤')
  else ok('什么都不做：第 120 拍巡夜自己找上来，墙根被清、葛六被撤')
}

/* 六、只说石头：封了石缝，墙根不受牵连 */
{
  const at = fromStart('north-shed')
  const walked = at.error ? at : backOut(at.id)
  const shed = walked.error ? walked : step(walked.id, 'open:loc:north_watch')
  const heard = shed.error ? shed : step(shed.id, 'ask_shed_wall')
  const tell = heard.error ? heard : step(heard.id, 'tell_stone')
  if (tell.error) fail('只说石头那条：' + tell.error)
  else if (!has(tell.id, 'north_sealed')) fail('说了石头，没写 north_sealed')
  else if (view(tell.id).numbers['coins(player)'] !== view(at.id).numbers['coins(player)']) fail('只说石头却给了赏钱')
  else {
    const later = till(tell.id, 'north_stone_shut')
    if (later.error) fail('石头封上那一句等不到：' + later.error)
    else if (has(later.id, 'north_cleared')) fail('只封了石头，墙根却被清走')
    else {
      const back = backOut(later.id)
      const ge = openChar(back.id, 'char:ge_liu')
      if (ge.error) fail('回去找葛六：' + ge.error)
      else if (!menu(ge.id).includes('ask_after_sealed')) fail('石头封了，葛六没有那一句')
      else if (menu(ge.id).includes('ask_bundle')) fail('石头封了，他还说「等天黑从石头底下递出去」')
      else if (menu(back.id).some(x => x.includes('north_bundle'))) fail('石头封了，门边那个布包还摆着')
      else ok('只说石头是松的：天没亮就封了，墙根一个人没少，葛六还在长凳上，门边不再有布包')
    }
  }
}

/* 七、布包要问过才看得见 */
{
  const at = fromStart('north-gate')
  if (at.error) fail('north-gate 起点断了')
  else if (menu(at.id).some(id => id.includes('north_bundle'))) fail('还没问墙根，门边的布包就摆在那儿')
  else {
    const rep = fromStart('north-report')
    const walk = rep.error ? rep : backOut(rep.id)
    if (walk.error) fail('回到走动：' + walk.error)
    else if (!menu(walk.id).some(id => id.includes('north_bundle'))) fail('问过墙根了，门边的布包还看不见')
    else ok('门边那个布包，问过墙根的事才摆出来（朝向「今天这一包」）')
  }
}

/* 八、搬走以后她不在墙根，在北边那座空营 */
{
  const at = fromStart('north-quiet-proof')
  const later = at.error ? at : till(at.id, 'north_moved')
  if (later.error) fail('搬到空营那条断了：' + later.error)
  else {
    let cur = backOut(later.id).id
    if (!menu(cur).includes('go:loc:north_wall')) fail('不在墙根附近，走不到空营；当时有：' + menu(cur).join(', '))
    else {
      cur = step(cur, 'go:loc:north_wall').id
      if (!menu(cur).includes('go:loc:north_camp')) fail('墙根走不到北边那座空营')
      else {
        cur = step(cur, 'go:loc:north_camp').id
        const seen = step(cur, 'open:loc:north_camp')
        const shao = seen.error ? seen : openChar(backOut(seen.id).id, 'char:a_shao')
        if (shao.error) fail('空营里找不到她：' + shao.error)
        else if (!menu(shao.id).includes('ask_camp_how')) fail('她搬到了空营，却没有在那边说的话')
        else ok('搬走以后她不在墙根：人在北边那座空营，粮囤、井台、马槽都看得到，她在那儿说「住得下」')
      }
    }
  }
}

/* 九、空营外那块地：三条走法各改了什么 */
{
  const runs = [
    { id: 'help_dig', fact: 'camp_strip', what: '翻一条垄' },
    { id: 'test_seeds', fact: 'seeds_kept', what: '试菜籽（浮的不要，沉的留到明年）' },
    { id: 'look_well_camp', fact: 'well_low', what: '看井（够喝不够浇）' }
  ]
  for (const run of runs) {
    const at = atCamp()
    const did = at.error ? at : step(at.id, run.id)
    if (did.error) fail('空营那块地：' + run.what + '：' + did.error)
    else if (!facts(did.id).includes(run.fact)) fail(run.what + ' 没写 ' + run.fact)
    else {
      const again = backOut(did.id)
      const ask = again.error ? again : step(again.id, 'open:loc:north_camp')
      if (ask.error) fail(run.what + ' 之后走不动：' + ask.error)
      else if (!menu(ask.id).includes('ask_camp_after')) fail(run.what + ' 之后没有「问她今年怎么办」')
      else if (menu(ask.id).includes(run.id)) fail(run.what + ' 做完了，那一项还挂着')
      else ok(run.what + '：写了 ' + run.fact + '，那一项收起，她说「今年就这一条」')
    }
  }
}

/* 十、那块地在不同收场里是三种样子 */
{
  const at = fromStart('north-shed')
  const done = at.error ? at : backOut(at.id)
  const shed = done.error ? done : step(done.id, 'open:loc:north_watch')
  const heard = shed.error ? shed : step(shed.id, 'ask_shed_wall')
  const tell = heard.error ? heard : step(heard.id, 'tell_stone')
  if (tell.error) fail('封石那条：' + tell.error)
  else {
    let cur = backOut(tell.id).id
    for (const place of ['go:loc:north_gate', 'go:loc:north_wall', 'go:loc:north_camp']) if (menu(cur).includes(place)) cur = step(cur, place).id
    if (!menu(cur).includes('open:loc:north_camp')) fail('封石以后走不到空营外那块地；当时有：' + menu(cur).join(', '))
    else {
      const land = step(cur, 'open:loc:north_camp')
      if (land.error) fail('看那块地：' + land.error)
      else if (!menu(land.id).includes('look_field_sealed')) fail('封石以后那块地没有「野兔旧痕」那一版')
      else ok('封石那一局：营墙外的地没有人，只有一排野兔的旧痕——人还在墙根，没有搬过来')
    }
  }
}

/* 十一、留白守卫：北边那片地不写收成 */
{
  const fs = await import('node:fs')
  const files = ['a5-north.json', 'a5-north-people.json', 'a5-north-events.json']
  const texts = files.map(f => fs.readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')).join('\n')
  const forbidden = ['丰收', '收成好', '一定能长', '年年有余', '另一个王国', '山那边']
  const hit = forbidden.filter(word => texts.includes(word))
  if (hit.length) note('留白守卫（判词·不配 exitCode）：这几个字在我这片正文里出现了，人看一遍：' + hit.join('、'))
  else ok('留白守卫（当提示，不当结论）：扫的是三个分件**文件全文**（' + texts.length + ' 字——每个键都在里面，因为它扫的是字符流不是字段清单）——没有出现 ' + forbidden.join('／') + '。它说明「我这三个文件里没有这些字」，不等于「这一片没泄漏」')
}

/* 十二、没有空门：从每个登记起点退到走动屏，把人与东西逐个点开，不能只剩取消
 * 第一版只扫「当前那一屏」——多数起点落在人物菜单上，扫到 0 个入口还报绿（a9 ①/a18 的教训）。 */
{
  const starts = ['north-gate', 'north-wall', 'north-report', 'north-shed', 'north-camp', 'north-quiet-proof']
  const empties = []
  const skipped = []
  let checked = 0
  const entryIds = id => menu(id).filter(x =>
    x.startsWith('open:char:') || x.startsWith('go:char:') || x.startsWith('open:item:') || x.startsWith('go:item:'))
  for (const name of starts) {
    const at = fromStart(name)
    if (at.error) { fail('起点 ' + name + ' 断了：' + at.error); continue }
    let cur = at.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    for (const entry of entryIds(cur)) {
      const opened = step(cur, entry)
      if (opened.error) { skipped.push(name + ' → ' + entry + '（点不开：' + opened.error + '）'); continue }
      checked++
      if ((respond({ op: 'choices', state: opened.id }).choices ?? []).length === 0) skipped.push(name + ' → ' + entry + '（点开后连取消都没有——读空了）')
          else if (menu(opened.id).filter(id => id !== 'back').length === 0) empties.push(name + ' → ' + entry)
    }
  }
  if (empties.length) fail('有空门（点进去只剩取消）：' + empties.join('、'))
  else if (skipped.length) fail('空门守卫：有入口点不开，没验到（点开 ' + checked + ' 个、跳过 ' + skipped.length + ' 个）：' + skipped.join('、'))
  else if (checked === 0) fail('空门守卫：一个入口都没扫到（扫错层了）')
  else ok('没有空门：六个起点退到走动屏以后点开 ' + checked + ' 个入口（跳过 0 个），点进去都有可做的')
}

/* 十三、不站着的人：阿筲提水、戚九挂绳子 */
{
  const at = fromStart('north-quiet-proof')
  const later = at.error ? at : till(at.id, 'shao_water_drawn', 60)
  if (later.error) fail('阿筲提水那一下等不到：' + later.error)
  else ok('阿筲会自己动：第 20 拍她提桶往坡下去（shao_water_drawn）')

  const rep = fromStart('north-report')
  if (rep.error) fail('north-report 起点断了：' + rep.error)
  else {
    let cur = rep.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    const walkIn = menu(cur).includes('go:loc:north_watch') ? step(cur, 'go:loc:north_watch') : { error: '走不到棚里' }
    const heard = walkIn.error ? walkIn : step(walkIn.id, 'open:loc:north_watch')
    const told = heard.error ? heard : step(heard.id, 'ask_shed_wall')
    const reported = told.error ? told : step(told.id, 'tell_all')
    if (reported.error) fail('报发那条：' + reported.error)
    else if (!facts(reported.id).includes('qi_rope_taken')) fail('报发了，戚九却没扛绳子（qi_rope_taken 不成立）')
    else ok('戚九会自己动：报了以后他扛绳子往坡上去（qi_rope_taken）')
  }
}

/* 十四、戚九第一次见面就有事可做：问他在盯什么（不是只有「打量」） */
{
  const at = fromStart('north-shed')
  const walked = at.error ? at : (() => { let cur = at.id; for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return { id: cur } })()
  const visit = walked.error ? walked : (menu(walked.id).includes('go:char:qi_watch') ? step(walked.id, 'go:char:qi_watch') : step(walked.id, 'open:char:qi_watch'))
  if (visit.error) fail('见戚九：' + visit.error)
  else if (!menu(visit.id).includes('ask_qi_watching')) fail('第一次见戚九，除了「打量」没有可做的事')
  else {
    const asked = step(visit.id, 'ask_qi_watching')
    if (asked.error) fail('问他在盯什么：' + asked.error)
    else if (!knows(asked.id, 'qi_watching_told')) fail('问过了没写 qi_watching_told')
    else if (menu(asked.id).includes('ask_qi_watching')) fail('问过了那一项还挂在菜单上')
    else if (!/墙根底下那条沟|天亮前又走回去/.test(asked.answer?.text ?? '')) fail('他那句没说出他盯的是什么')
    else if (menu(visit.id).includes('look_qi') && !/^打量/.test((respond({ op: 'choices', state: visit.id }).choices ?? []).find(r => r.id === 'ask_qi_watching')?.label ?? '')) ok('戚九一进去就有两件事：打量他，或者直接问他在盯什么——「我不管他们。我管的是有没有人从坡上下来、天亮前又走回去」')
  }
}

/* 十五、布包那屏：看一眼之后，还能提起来掂一掂（四斤的分量在底下） */
{
  const at = fromStart('north-report')
  const walked = at.error ? at : (() => { let cur = at.id; for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return { id: cur } })()
  const way = walked.error ? null : menu(walked.id).find(x => x.includes('north_bundle'))
  const opened = !way ? { error: '走动屏上没有布包' } : step(walked.id, way)
  if (opened.error) fail('走到布包：' + opened.error)
  else {
    if (!menu(opened.id).includes('weigh_bundle')) fail('一进布包那屏只有「看看这个包」，提不起来')
    else {
      const lifted = step(opened.id, 'weigh_bundle')
      if (lifted.error) fail('掂布包：' + lifted.error)
      else if (!knows(lifted.id, 'bundle_weighed')) fail('掂过了没写 bundle_weighed')
      else if (!menu(lifted.id).includes('untie_bundle')) fail('掂过以后没有「解开绳结看里头怎么码的」——看得见的东西该有第三件事')
      else {
        const untied = step(lifted.id, 'untie_bundle')
        if (untied.error) fail('解布包：' + untied.error)
        else if (!knows(untied.id, 'bundle_untied')) fail('解开了没写 bundle_untied')
        else if (menu(untied.id).includes('untie_bundle')) fail('解开一次还挂着')
        else if (!/盐在底下|米是新碾的|越拉越紧/.test(untied.answer?.text ?? '')) fail('没写出里头怎么码的')
        else ok('布包那屏一进去就两件事：看看这个包，或者直接提起来掂——四斤上下，分量全在底下；掂过以后还能解开绳结看里头：**盐在底下压得实，上面铺布、布上两把米（带糠，和盐不是一处来的），绳结是越拉越紧那种打法**')
      }
    }
  }
}

/* 十六、空营那一屏：四座粮囤是这一屏最显眼的东西，看得见 */
{
  const at = atCamp()
  if (at.error) fail('等拍走到空营：' + at.error)
  else if (!menu(at.id).includes('look_granaries')) fail('空营那一屏没有「看那四座粮囤」——那是这一屏最显眼的东西')
  else {
    const seen = step(at.id, 'look_granaries')
    if (seen.error) fail('看粮囤：' + seen.error)
    else if (!knows(seen.id, 'granaries_seen')) fail('看过了没写 granaries_seen')
    else if (menu(seen.id).includes('look_granaries')) fail('看过了那一项还挂着')
    else if (!/两座塌了顶|席子压过的印子/.test(seen.answer?.text ?? '')) fail('那一屏没写出囤的样子')
    else ok('空营那一屏：看得见四座粮囤——两座塌了顶（慢慢泡塌的，不是砸的），剩下两座里有席子压过的印子、一块被坐热的干草：人走了，印子还在')
  }
}

/* 十七、四版「看营墙外那块地」是结构可判的：齐全、归属同一个块、能到的局面只开一版
 * （a9/a3：加器优先加结构类——这条不用词表，判的是 id 与 block 归属） */
{
  const fs2 = await import('node:fs')
  const part = JSON.parse(fs2.readFileSync(new URL('../content/parts/a5-north.json', import.meta.url), 'utf8'))
  const camp = part.menus.find(m => m.id === 'menu:north_camp')
  const versions = camp.options.filter(o => o.id.startsWith('look_field'))
  const expected = ['look_field', 'look_field_moved', 'look_field_sealed', 'look_field_cleared']
  const missing = expected.filter(id => !versions.some(o => o.id === id))
  const wrongBlock = versions.filter(o => (o.block ?? camp.block) !== 'loc:north_camp')
  const reached = atCamp()
  const live = reached.error ? [] : menu(reached.id).filter(id => id.startsWith('look_field'))
  if (missing.length) fail('四版看地：缺了 ' + missing.join('、'))
  else if (wrongBlock.length) fail('四版看地：有版本没落在 loc:north_camp 上（' + wrongBlock.map(o => o.id).join('、') + '）')
  else if (live.length !== 1) fail('四版看地：搬过去那一局同时可选 ' + live.length + ' 版（' + live.join('、') + '）')
  else ok('四版看地（结构判据）：四版齐全、都落在 loc:north_camp；搬过去那一局只开 ' + live[0] + ' 一版')
}

/* 十八、补鞋底的那个能单独问（a9-88：看得见的地方该有第二件事；missing 里原来写着「只有一句」）
 * 三向：早（刚进棚没有）／当时（问过值夜以后出现）／晚（问一次就收）。 */
{
  const at = fromStart('north-shed')
  if (at.error) fail('补鞋底的那个：起点断了')
  else {
    let cur = at.id
    for (let i = 0; i < 4 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
    const opened = menu(cur).includes('open:loc:north_watch') ? step(cur, 'open:loc:north_watch') : { id: cur }
    const seen = opened.error ? opened : step(opened.id, 'look_shed')
    const duty = seen.error ? seen : step(seen.id, 'ask_shed_duty')
    if (duty.error) fail('补鞋底的那个：' + duty.error)
    else if (menu(opened.id).includes('ask_cobbler')) fail('补鞋底的那个：刚进棚就有——它该在问过值夜以后才出现')
    else if (!menu(duty.id).includes('ask_cobbler')) fail('补鞋底的那个：问过值夜以后还是不出现')
    else {
      const asked = step(duty.id, 'ask_cobbler')
      if (asked.error) fail('问补鞋底的那个：' + asked.error)
      else if (!knows(asked.id, 'cobbler_told')) fail('问了没写 cobbler_told')
      else if (menu(asked.id).includes('ask_cobbler')) fail('问过了那一项还挂着')
      else if (!/草绳编的|鞋底/.test(asked.answer?.text ?? '')) fail('他说的没落到鞋底这件事上')
      else ok('补鞋底的那个能单独问：刚进棚不在 → 问过值夜以后出现 → 问完收起，写 cobbler_told；他说的是「墙根那些人鞋底是草绳编的」')
    }
  }
}

/* 十九、巡夜棚的「人走了以后」那一版（a5-88：看得见的地方该随收场再变）
 * 这块地原来只有一版：不管人走没走，都只有「看这个棚子」。
 * 现在两版：north_moved 之后多出「地上有四个铺位的痕迹、草帘子被人走时特意卷起来」。
 * 三向：早（north_moved 未成立 → 不在）／当时（成立 → 出现）／晚（看过收起）。 */
{
  const fs2 = await import('node:fs')
  const route = JSON.parse(fs2.readFileSync(new URL('../records/starts/north-camp.json', import.meta.url), 'utf8'))
  let cur = respond({ op: 'new', seed: route.seed }).state
  let broke = null
  for (const a of route.actions) {
    const r = respond({ op: 'choose', state: cur, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
    if (r.error) { broke = a.choice; break }
    cur = r.state
  }
  for (let i = 0; i < 5 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id
  if (broke) fail('巡夜棚人走后那一版：起点断了（' + broke + '）')
  else {
    let ticks = 0
    for (let i = 0; i < 170 && !has(cur, 'north_moved'); i++) {
      const go = menu(cur).find(x => x.startsWith('go:'))
      if (!go) break
      const n = step(cur, go)
      if (n.error) break
      cur = n.id
      ticks++
      for (let k = 0; k < 5 && menu(cur).includes('back'); k++) cur = step(cur, 'back').id
    }
    if (!has(cur, 'north_moved')) fail('巡夜棚人走后那一版：推了 ' + ticks + ' 步他们还没搬走')
    else {
      for (const dest of ['go:loc:north_wall', 'go:loc:north_gate']) {
        if (menu(cur).includes(dest)) cur = step(cur, dest).id
      }
      const way = menu(cur).find(x => x.includes('north_watch'))
      if (!way) fail('巡夜棚人走后那一版：走到了走不进棚子的地方')
      else {
        let inside = step(cur, way).id
        if (menu(inside).includes('open:loc:north_watch')) inside = step(inside, 'open:loc:north_watch').id
        if (!menu(inside).includes('look_shed_after')) fail('巡夜棚人走后那一版：他们搬走了，棚子还是那一句')
        else {
          const seen = step(inside, 'look_shed_after')
          if (seen.error) fail('巡夜棚人走后那一版：' + seen.error)
          else if (!knows(seen.id, 'shed_after_seen')) fail('巡夜棚人走后那一版：看了没写 shed_after_seen')
          else if (menu(seen.id).includes('look_shed_after')) fail('巡夜棚人走后那一版：看过一次还挂着')
          else ok('巡夜棚的人走后那一版：推 ' + ticks + ' 拍他们搬走 → 棚子里多出这一版「草帘子被人特意卷起来、地上四个铺位的痕迹、墙根那条沟填过、棚顶漏处用碎瓦压了草」→ 看过收起')
        }
      }
    }
  }
}

if (process.exitCode === 1) console.log('a5 北门检查未通过：断言 ' + (passed + failed) + ' 条（通过 ' + passed + ' · 失败 ' + failed + '）——上面每一条 ✗ 都是真的')
else console.log('a5 北门检查通过：断言 ' + passed + ' 条（通过 ' + passed + ' · 失败 0）——四斤粗盐和两把米，保密的搬走、给钱的也搬走、报发的被清、不管的也被清')
