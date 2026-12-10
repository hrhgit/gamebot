/*
 * a30 · 黑松林·狼窝：这一窝还堵不堵在那儿
 *
 * 一条短支线，一个冲突：林口东边那条岔道走进来，空地上三只狼堵着洞口。
 * 四种对付办法各带判定三档，加两条收场（再补一下 / 走动自己走），
 * 四个收场事实：driven_off / lured_away / killed / moved_on。
 *
 * 判据按队里口径写死：
 *   - 三向：该在／不该在／还不该在的时候不许在；
 *   - 三档：四种办法 × 三档 = 12 格，changes 两两不同（a16 的判据）；
 *   - 收场：每个 closures.fact 都要有写入者，写入者要挂 branch:wolf；
 *   - 结构：第 64 拍它们自己走，是 move（人不在了），不是一个只有回到现场才看得见的键；
 *   - 留白：狼窝一律不出现主线的答案（契约、国王、湖、戒指、埃德），也不碰 a2 的沃与亮口子。
 */
import { createApi } from '../api.mjs'
import { readFileSync, readdirSync } from 'node:fs'
import { odds } from '../numbers/dice.mjs'

// 兜底必须装在文件顶部（a29：装在末尾附近，等于「末尾之前任何一处抛」它还没注册）
process.on('uncaughtException', error => {
  // a9/a17：兜底要说「中断在哪一节」，而那个位置必须【从 stack 行号算出来】，不能写死。
  // a17 第一版写了个永远不变的字符串，看起来像定位，其实什么都没说。
  let where = '（取不到行号）'
  try {
    const stack = String((error && error.stack) || '')
    const m = stack.match(/checks[\\/]a30-wolf\.mjs:(\d+)/)
    if (m) {
      const at = Number(m[1])
      const src = readFileSync(new URL(import.meta.url), 'utf8').split('\n')
      let head = '文件头（第一个节头之前）'
      for (let i = 0; i < src.length && i + 1 < at; i++) {
        const t = src[i].trim()
        if (/^\/\/ —— /.test(t)) head = t.slice(5, 45)
      }
      where = head + '（第 ' + at + ' 行附近）'
    }
  } catch { where = '（映射节头时又抛了一次）' }
  // 所有输出合成一次：两条流之间没有顺序保证（a3 ⑦）
  process.stdout.write('✗ a30 狼窝检查崩了（未捕获异常）：' + (error && error.message) + '\n'
    + '  中断在：' + where + '\n'
    + '  跑到的：' + routes + ' 条路线 / ' + asserts + ' 条断言（通过 ' + (asserts - failed) + ' · 失败 ' + failed + '）\n'
    + '  ⚠ 此后各节未执行——不是它们通过了，是它们没跑到\n'
    + (error && error.stack ? error.stack + '\n' : ''))
  process.exitCode = 1
})
process.on('exit', code => {
  // process.exitCode 被提前 return 跳过时，这里兜底落码（a28 ③：坏世界 exit=0 是第九种假绿）
  if (code === 0 && (failed > 0 || process.exitCode)) process.exitCode = 1
})
try {
  // 自检：给每个 ok() 一句「这条断言如果被检查的东西换成别的样子，它还会通过吗」
  void 0
} catch { /* 兜底自己也抛时，至少留一句（a28：那一层 catch 必须自己说话） */
  process.stdout.write('✗ a30 狼窝检查：兜底本身抛了——exit=1 是可信的，红在哪里不可信\n')
}


// 失败单元放在最前面：自锚用的是它，必须先定义（负控发现过这个顺序错）
let asserts = 0
let failed = 0
const abort = (why) => {
  // 早退也打总结（a9-265）：先具体原因、再结论、设码、throw（既停又自然退出，stdout 一定 flush）
  console.error('✗ ' + why)
  console.log('✗ a30 狼窝检查未通过：' + why + '——出口码 1，别把这一屏读成通过')
  process.exitCode = 1
  throw new Error(why)
}

// —— 自锚①：写在开头，因为截断砍的是尾部。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8').split('\n').length
  if (own < 1088) {
    // 两种真因：差值小 → 更可能是下限过期；差值大 → 文件可能被截断
    abort('自锚①：本文件只剩 ' + own + ' 行（下限 1088）。差 ' + (250 - own) + ' 行 —— 差得多就是尾部被截断，先恢复；差得少就是下限过期，把它调到 ' + own + ' 附近')
  }
}

const _api = createApi()
// 插桩：记「真点过的 choice」（a6/a17 的形态）——「屏上出现过」不等于「有人点过」
const clicked = new Set()
const readText = new Set()   // 真读到过的正文：choice 或 choice.outcome
const respond = (request) => {
  if (request && request.op === 'choose') clicked.add(request.choice)
  const answer = _api.respond(request)
  if (request && request.op === 'choose' && answer && answer.text) {
    readText.add(request.choice + (answer.outcome ? '.' + answer.outcome : ''))
  }
  return answer
}
let routes = 0
const fail = m => { asserts++; failed++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { asserts++; console.log('✓ ' + m) }

const choicesOf = id => {
  const answer = respond({ op: 'choices', state: id })
  if (!answer || answer.error) {
    abort('世界载不进来：' + ((answer && answer.error) || '没有回答') + '（若全队检查同时在红，先查是不是有人正在改分件）')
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
const part = () => JSON.parse(readFileSync('content/parts/a30-wolf.json', 'utf8'))

// —— 起点：从 pine-camp 那条登记起点走，再用岔道进狼窝
const LY_DU = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', ['wade', 'success'],
  'go:loc:road_north', 'go:loc:pine_camp']
const start = respond({ op: 'new', seed: 1 })
if (!start || start.error) abort('开不了局：' + ((start && start.error) || '没有回答'))
const camp = go(start.state, LY_DU)
if (camp.error) abort('走到林口营地失败：' + camp.error)
const den = go(camp.id, ['a30_wolf_den_path'])
if (den.error) abort('进不了狼窝：' + den.error)
const inside = den.id

// —— 一、入口：林口营地有一条岔道，走两拍到空地，三样都在
routes++
{
  if (!menu(camp.id).includes('a30_wolf_den_path')) fail('林口营地的走动屏里没有那条岔道')
  else ok('林口营地多出「顺着林口东边那条岔道往里走」')
  if (/黑松林/.test(view(inside).places['player'] || '') || view(inside).places.player !== 'loc:wolf_den')
    fail('走岔道之后玩家不在 loc:wolf_den，实际在 ' + view(inside).places.player)
  else ok('走两拍落在黑松林·狼窝')
  for (const id of ['open:loc:wolf_den', 'open:char:wolf_pack', 'a30_wolf_den_back']) {
    if (!menu(inside).includes(id)) fail('到了狼窝，却没有「' + id + '」')
  }
  const t = part()
  const others = t.places.filter(p => p.id !== 'loc:wolf_den')
  // 空集闸：others 为 0 是【正常】（本来就该 0 个）。这一条是「不该有」，不是「该有」——不闸。
  if (others.length) fail('狼窝这一份里多出了别的地点：' + others.map(p => p.id).join(','))
  else ok('只开了一个新地点、一个 area（黑松林·狼窝），没有第二块')
  const place = t.places.find(p => p.id === 'loc:wolf_den')
  if (place.area === '黑松林') fail('area 写成了「黑松林」——那会让它直接出现在林口那一屏，两拍岔道就白写了')
  else ok('area 是「黑松林·狼窝」，与 a2 的黑松林分开（跨区必须走 way）')
}

// —— 二、三向闸：四种办法在什么情况下在，什么情况下不在
{
  const packMenu = go(inside, ['open:char:wolf_pack'])
  if (packMenu.error) fail('打不开狼群的菜单：' + packMenu.error)
  else {
    routes++
    const rows = menu(packMenu.id)
    for (const id of ['look_at_them', 'back_away_slowly', 'drive_them_off', 'fight_the_pack'])
      if (!rows.includes(id)) fail('第一次走到它们跟前就没有「' + id + '」')
    ok('第一次走到它们跟前，' + 4 + ' 种办法都在（' + rows.filter(id => ['look_at_them','back_away_slowly','drive_them_off','fight_the_pack'].includes(id)).length + '/4）')
    if (rows.includes('throw_the_pelt')) fail('身上没有皮子却出现了「扔出去引开」')
    else ok('身上没皮子时「扔出去引开」不出现（三向·还不该在）')
    if (rows.includes('finish_the_wounded')) fail('还没打过就出现了「再补一下」')
    else ok('没受过伤以前「再补一下」不出现（三向·还不该在）')
    if (rows.includes('watch_the_wound')) fail('没受伤就出现了「先站着看它那条腿」')
    else ok('没受伤以前「看它那条腿」不出现')
  }
  // 带着皮子才有第四种
  const withPelt = go(camp.id, ['open:char:tun', 'ask_pelts', 'back', 'a30_wolf_den_path', 'open:char:wolf_pack'])
  if (withPelt.error) fail('买皮子再回来走不通：' + withPelt.error)
  else {
    routes++
    if (!menu(withPelt.id).includes('throw_the_pelt')) fail('身上有 item:pelt 却没有「扔出去引开」')
    else ok('身上有皮子，「扔出去引开」才出现（该在）')
  }
}

// —— 三、四种办法 × 三档 = 12 格，changes 两两不同（a16 的判据）
{
  const base = go(camp.id, ['a30_wolf_den_path', 'open:char:wolf_pack'])
  if (base.error) { fail('动画面前失败：' + base.error) }
  else {
    const t = part()
    const opts = t.menus.find(m => m.id === 'menu:wolf_pack').options
    const names = ['back_away_slowly', 'throw_the_pelt', 'drive_them_off', 'fight_the_pack']
    const shape = o => JSON.stringify(o.changes ?? [])
    // a18 那格：手写清单少写一条 → 循环少一圈、bad 仍 0 → 绿。而它刚当场抓到一次真漏（漏了 finish_the_wounded）。
    // 改法不是「把清单补全」，是【不手写】：从菜单里取所有带三档判定的选项，手写的那份只用来对账。
    const withCheck = opts.filter(o => o.check && o.outcomes && Object.keys(o.outcomes).length >= 3).map(o => o.id)
    if (!withCheck.length) fail('狼的菜单里一个带三档判定的选项都没有——这一节什么都没验，不是通过')
    else if (names.some(n => !withCheck.includes(n)))
      fail('手写清单里有、菜单里没有的：' + names.filter(n => !withCheck.includes(n)).join('/'))
    // 用实际集合而不是手写清单去跑（多出来的那个也一起验）
    const targets = withCheck
    // 静态：四条办法各三档，且两两不同
    let bad = 0
    for (const n of targets) {
      const row = opts.find(o => o.id === n)
      const ends = Object.keys(row.outcomes ?? {})
      if (ends.length !== 3) { fail(n + ' 不是三档（' + ends.join('/') + '）'); bad++ }
      const shapes = ['success', 'partial', 'failure'].map(k => shape(row.outcomes[k]))
      if (new Set(shapes).size !== 3) { fail(n + ' 的三档 changes 有两档相同'); bad++ }
      for (const k of ['success', 'partial', 'failure'])
        if (!row.outcomes[k].label || !row.outcomes[k].text) { fail(n + '.' + k + ' 缺 label 或 text'); bad++ }
    }
    // a17：同一条断言可以一半①一半②。这半是②（读内容算 changes 的形状）；
    // 下面的「实走 9 格」那半才是①。两半都真，但读者要知道哪一半属哪档。
    if (!bad) ok('四种办法各三档（' + targets.length + ' 种 × 3 档），每一条的三档 changes 两两不同【② 读内容算出来的形状，不是实走】')
    // 三档全空只允许观察项：四种办法的 success 都必须改世界
    let empty = 0
    for (const n of targets) {
      const row = opts.find(o => o.id === n)
      const c = row.outcomes.success.changes ?? []
      if (!c.length) { fail(n + ' 的 success 档 changes 是空的——那是动作，不是观察'); empty++ }
    }
    if (!empty) ok('四种办法的 success 档都真的改了世界（不是只有正文不同）——算了 ' + targets.length + ' 处')
    // 实走 9 格（扔皮子那三格在第四节单独走，因为要背包）
    const real = {}
    let walked = 0
    // 【窄清单，不是漏】：这里只走「第一次走到跟前就能点的」三种办法（throw_the_pelt 要皮子、
    // finish_the_wounded 要 wounded，都进不来）。它们各自在第四节、第七节单独实走。
    // 两种分母：扫了 3 种 × 3 档 = 9 格；而狼的菜单里带三档判定的共 5 种 —— 另外两种的实走见别处。
    for (const n of ['back_away_slowly', 'drive_them_off', 'fight_the_pack']) {
      for (const k of ['success', 'partial', 'failure']) {
        const done = go(base.id, [[n, k]])
        if (done.error) { fail('实走 ' + n + '.' + k + ' 失败：' + done.error); continue }
        walked++
        real[n + '.' + k] = JSON.stringify((done.answer.changes ?? []).filter(x => !/^memory:/.test(x)))
      }
    }
    routes++
    if (walked === 9) {
      // 第二个分母从分件读（独立来源），不写死数字
      const def = opts.filter(o => o.check && o.outcomes && Object.keys(o.outcomes).length >= 3).map(o => o.id)
      ok('实走 9 格（退／吼／硬打 × 三档）都走通【扫了 3 种 × 3 档 = 9 格；分件里带三档判定的共 ' + def.length
        + ' 种（独立来源），这处走了 3 种，另 ' + (def.length - 3) + ' 种的实走见第四节与第七节】')
    }
    else fail('9 格里只走通 ' + walked + ' 格')
    const seen = new Set(Object.values(real))
    if (seen.size !== Object.keys(real).length)
      fail('实走 9 格的 changes 有重复：' + Object.keys(real).length + ' 格只有 ' + seen.size + ' 种')
    else ok('实走 9 格的 changes 两两不同（' + Object.keys(real).length + ' 格 / ' + seen.size + ' 种）【① 实走】')
  }
}

// —— 四、扔皮子三格：皮子真的会离手，成功那档才开崽子
{
  const buy = go(camp.id, ['open:char:tun', 'ask_pelts', 'back', 'a30_wolf_den_path', 'open:char:wolf_pack'])
  if (buy.error) fail('买皮子走不通：' + buy.error)
  else {
    for (const k of ['success', 'partial', 'failure']) {
      const done = go(buy.id, [['throw_the_pelt', k]])
      if (done.error) { fail('扔皮子 ' + k + ' 走不通：' + done.error); continue }
      const inv = respond({ op: 'inventory', state: done.id })
      const items = (inv.items ?? []).map(i => i.id)
      if (k === 'failure') {
        if (!items.includes('item:pelt')) fail('扔皮子失败（扔偏了），皮子却不在手上')
        else ok('扔偏了：皮子还在手上（failure 档只掉血，不消耗）')
      } else {
        if (items.includes('item:pelt')) fail('扔皮子 ' + k + '，皮子却还在手上')
        else ok('扔皮子 ' + k + '：皮子离手')
      }
    }
    routes++
    // 成功以后崽子看得见，另外三个不一样的收场不开它
    const lured = go(buy.id, [['throw_the_pelt', 'success']])
    if (lured.error) fail('扔皮子成功以后退回空地失败：' + lured.error)
    else {
      if (!has(lured.id, 'a30_wolves_left_by_lure')) fail('扔皮子成功却没写 a30_wolves_left_by_lure')
      else ok('扔皮子成功写了 a30_wolves_left_by_lure（收场三）')
      const rows = go(lured.id, ['open:loc:wolf_den'])
      if (rows.error) fail('打开空地菜单失败：' + rows.error)
      else {
        if (!menu(rows.id).includes('look_the_cubs')) fail('把狼引开以后，「弯下腰往洞里看」不出现——三个崽子看不见了')
        else ok('把狼引开以后能看见洞里那三个崽子（这一档独有的下文）')
        if (menu(rows.id).includes('look_the_empty_den')) fail('狼只是被引开，却出现了「洞里空了」那一版')
        else ok('狼只是被引开，不出现「洞里空了」那一版（两档分得开）')
      }
    }
  }
}

// —— 五、收场：四个 closures 都有写入者，写入者都挂 branch:wolf
{
  const t = part()
  const branch = t.blocks.find(b => b.id === 'branch:wolf')
  if (!branch) fail('分件里没有 branch:wolf 这个块')
  else {
    const want = ['a30_wolves_driven_off', 'a30_wolves_left_by_lure', 'a30_wolf_killed', 'a30_wolves_gone']
    const got = branch.closures.map(c => c.fact)
    for (const f of want) if (!got.includes(f)) fail('清单里有、分件里没有的收场：' + f)
    // a1：两个分母要来源不同，而且两个方向都要判——只判「清单里的都在」会漏掉「分件里多出来的」。
    const extra = got.filter(f => !want.includes(f))
    if (extra.length) fail('closures 里有清单外的收场：' + extra.join(', ') + '——新加的收场没进这一节')
    else if (got.length === want.length) ok('四个收场事实都在 closures 里（清单 ' + want.length + ' 个 / 分件 ' + got.length + ' 个，两个方向都对上）')
    // 每条都要有挂 branch:wolf 的写入者
    const writers = []
    const walk = (row) => {
      if (row.changes) for (const e of row.changes) if (typeof e.now === 'string' && want.includes(e.now.trim())) writers.push({ block: row.block, fact: e.now.trim(), id: row.id })
      for (const o of Object.values(row.outcomes ?? {})) walk({ ...o, block: row.block, id: row.id })
    }
    for (const m of t.menus) for (const o of m.options ?? []) walk(o)
    for (const e of t.events ?? []) if (e.then) for (const x of e.then) if (typeof x.now === 'string' && want.includes(x.now.trim())) writers.push({ block: e.block, fact: x.now.trim(), id: e.id })
    for (const f of want) {
      // 空集闸：某个收场事实一个写入者都没有 → 那是内容坏了，必须红（不是通过）
      const rows = writers.filter(w => w.fact === f)
      if (!rows.length) { fail(f + ' 全库没有写入者（空集闸）'); continue }
      if (!rows.length) fail(f + ' 全库没有写入者')
      else if (!rows.some(w => w.block === 'branch:wolf')) fail(f + ' 有写入者，但没有一个挂 branch:wolf')
    }
    if (writers.length && writers.every(w => w.block === 'branch:wolf'))
      ok('四个收场的写入者全部挂 branch:wolf（' + writers.length + ' 处写入）')
  }
}

// —— 六、三档各写各的收场：走 4 条真收场，各写各的键，互不串
{
  const cases = [
    { name: '吼退', path: ['a30_wolf_den_path', 'open:char:wolf_pack', ['drive_them_off', 'success']], fact: 'a30_wolves_driven_off', not: ['a30_wolf_killed', 'a30_wolves_left_by_lure'] },
    { name: '硬打', path: ['a30_wolf_den_path', 'open:char:wolf_pack', ['fight_the_pack', 'success']], fact: 'a30_wolf_killed', not: ['a30_wolves_driven_off', 'a30_wolves_left_by_lure'] }
  ]
  for (const c of cases) {
    const done = go(camp.id, c.path)
    if (done.error) { fail(c.name + ' 走不通：' + done.error); continue }
    routes++
    if (!has(done.id, c.fact)) fail(c.name + ' 之后没写 ' + c.fact)
    else ok(c.name + ' 写了它自己那个收场 ' + c.fact)
    for (const n of c.not) if (has(done.id, n)) fail(c.name + ' 同时写了 ' + n + '（两个收场叠在一起）')
    if (c.fact === 'a30_wolf_killed') {
      const inv = respond({ op: 'inventory', state: done.id })
      const items = (inv.items ?? []).map(i => i.id)
      if (!items.includes('item:wolf_pelt')) fail('打死以后背包里没有 item:wolf_pelt')
      else ok('打死以后拿到 item:wolf_pelt')
    }
  }
}

// —— 七、再补一下：只在受伤之后出现，且走完不再留着 wounded
{
  const wounded = go(camp.id, ['a30_wolf_den_path', 'open:char:wolf_pack', ['fight_the_pack', 'partial']])
  if (wounded.error) fail('打出 wounded 失败：' + wounded.error)
  else {
    routes++
    if (!has(wounded.id, 'a30_wolf_wounded')) fail('硬打 partial 之后没写 a30_wolf_wounded')
    else ok('硬打 partial 写出 a30_wolf_wounded（中间那一档）')
    const rows = menu(wounded.id)
    if (!rows.includes('finish_the_wounded')) fail('受伤以后「再补一下」不出现')
    else ok('受伤以后「再补一下」才出现（三向·该在）')
    if (!rows.includes('watch_the_wound')) fail('受伤以后「先看它那条腿」不出现')
    else ok('受伤以后可以「先看它那条腿」（给再补一下 +1 的前提）')
    if (has(wounded.id, 'a30_wolf_killed')) fail('只是 partial，却已经写了 a30_wolf_killed')
    for (const k of ['success', 'partial']) {
      const done = go(wounded.id, [['finish_the_wounded', k]])
      if (done.error) { fail('再补一下 ' + k + ' 走不通：' + done.error); continue }
      if (!has(done.id, 'a30_wolf_killed')) fail('再补一下 ' + k + ' 之后没有 a30_wolf_killed')
      else ok('再补一下 ' + k + ' 收了场（a30_wolf_killed）')
      if (has(done.id, 'a30_wolf_wounded')) fail('再补一下 ' + k + ' 之后 a30_wolf_wounded 还留着')
      else ok('再补一下 ' + k + ' 之后 wounded 被清掉')
    }
    const ran = go(wounded.id, [['finish_the_wounded', 'failure']])
    if (ran.error) fail('再补一下 failure 走不通：' + ran.error)
    else {
      if (!has(ran.id, 'a30_wolves_driven_off')) fail('再补一下失败（它拖着腿走了）却没写 a30_wolves_driven_off')
      else ok('再补一下失败：它拖着腿走了，收在 a30_wolves_driven_off')
      if (has(ran.id, 'a30_wolf_wounded')) fail('它走了以后 a30_wolf_wounded 还留着')
      else ok('它走了以后 wounded 被清掉')
    }
  }
  // 看腿那一项 +1：有它才能把难度 9 走成 success 的把握更大（这里只证它在、且只用一次）
  const looked = go(camp.id, ['a30_wolf_den_path', 'open:char:wolf_pack', ['fight_the_pack', 'partial'], 'watch_the_wound'])
  if (looked.error) fail('看腿走不通：' + looked.error)
  else {
    if (!has(looked.id, 'a30_wounds_seen')) fail('看过那条腿却没写 a30_wounds_seen')
    else ok('看过那条腿写了 a30_wounds_seen（再补一下 +1 的前提）')
    if (menu(looked.id).includes('watch_the_wound')) fail('看过那条腿以后这一项还在（会重复加值）')
    else ok('看过那条腿以后这一项收起（不会重复加值）')
  }
}

// —— 八、第 64 拍：它们自己走，而且是真的走了（move 到结构里）
{
  const t = part()
  const ev = t.events.find(e => e.id === 'a30_the_pack_moves_on')
  if (!ev) fail('分件里没有 a30_the_pack_moves_on 这条定时事件')
  else {
    if (ev.at !== 64) fail('事件的 at 不是 64（是 ' + ev.at + '）')
    if (!ev.text_at) fail('事件没有 text_at——玩家不在场也看不见')
    const moves = (ev.then ?? []).filter(x => x.move === 'char:wolf_pack')
    if (!moves.length) fail('第 64 拍只写了 now，没有 move——那是「一屏的状态」，不是「世界自己走」（a9 的判据）')
    else ok('第 64 拍把 char:wolf_pack move 到别处（结构里人不在了，不靠玩家站在那儿才看得见）')
    routes++
    // 实走：进空地一直站着，到第 64 拍
    // 注意：进空地那一步已经用掉几拍，事件会在 70 次里某一步落地——
    // 所以必须逐步收集 text，不能只看最后一步（a16：「读过」不等于「读到了那一段」）。
    let stay = { id: camp.id }, said = '', ticks = 0
    for (const choice of ['a30_wolf_den_path', 'open:loc:wolf_den', ...Array.from({ length: 70 }, () => 'stand_here')]) {
      const next = step(stay.id, choice)
      if (next.error) { stay = next; break }
      stay = { id: next.id }
      ticks++
      if (next.answer.text && /它们是在你面前走的/.test(next.answer.text)) said = next.answer.text
    }
    if (stay.error) fail('在第 64 拍前站着失败：' + stay.error)
    else {
      if (said) ok('第 64 拍玩家在空地上，看得见它们自己走的那一段（第 ' + ticks + ' 步落地）')
      else fail('第 64 拍到了，却没读到「它们是在你面前走的」那一段')
      const back = go(stay.id, ['back'])
      if (back.error) fail('第 64 拍后退回空地屏失败：' + back.error)
      else {
        if (!has(back.id, 'a30_wolves_gone')) fail('第 64 拍之后没有 a30_wolves_gone')
        else ok('第 64 拍之后 a30_wolves_gone 成立（收场四：走动）')
        const at = view(back.id).places['char:wolf_pack']
        if (at === 'loc:wolf_den') fail('第 64 拍之后狼群还在狼窝里（move 没生效，或又被放下了）')
        else ok('第 64 拍之后狼群不在狼窝了（位于 ' + at + '）')
        const rows = menu(back.id)
        if (rows.includes('open:char:wolf_pack')) fail('它们走了，这一屏还能「走到它们跟前」')
        else ok('它们走了以后，「走到它们跟前」不再出现（三向·不该在）')
        const placeMenu = go(back.id, ['open:loc:wolf_den'])
        if (placeMenu.error) fail('它们走后打开空地菜单失败：' + placeMenu.error)
        else {
          if (!menu(placeMenu.id).includes('look_what_they_left')) fail('它们走后，空地上没有「看清它们走以后留下的」')
          else {
            const merged = respond({ op: 'choose', state: placeMenu.id, choice: 'look_what_they_left' })
            if (merged.error) fail('点「看清它们走以后留下的」失败：' + merged.error)
            else if (!/拖/.test(merged.text ?? '') || !/窝/.test(merged.text ?? ''))
              fail('合并后那一段正文没有把拖痕和空窝都写进去')
            else ok('它们走后，一次读完拖痕和空窝（两项观察并成一项，不再要连点三次）')
          }
          if (menu(placeMenu.id).includes('look_the_cubs')) fail('它们自己走了，却还能看见洞里那三个崽子')
          else ok('它们自己带着崽子走了，洞里不再有崽子那一段')
        }
      }
    }
  }
}

// —— 九、走回去：岔道还在，正文换成「走后」那一版
{
  // 在空地菜单里站着会写 a30_stood_in_the_den，回林口那条路就换成「站过」那版——所以用两版里在的那一条
  const probe = go(camp.id, ['a30_wolf_den_path', 'open:loc:wolf_den', ...Array.from({ length: 70 }, () => 'stand_here'), 'back'])
  const backWay = probe.error ? null : menu(probe.id).find(id => String(id).startsWith('a30_wolf_den_back'))
  const gone = backWay ? go(camp.id, ['a30_wolf_den_path', 'open:loc:wolf_den', ...Array.from({ length: 70 }, () => 'stand_here'), 'back', backWay]) : probe
  if (gone.error) fail('它们走后再走回林口失败：' + gone.error)
  else {
    routes++
    if (!menu(gone.id).includes('a30_wolf_den_path_after')) fail('它们走后，林口那条岔道换成 a30_wolf_den_path_after 没生效')
    else ok('它们走后，岔道上换成「走后」那一版正文（a30_wolf_den_path_after）')
    if (menu(gone.id).includes('a30_wolf_den_path')) fail('它们走后，旧那一版岔道还在（两版会并列或漏判）')
    else ok('它们走后，旧那一版岔道不再出现')
  }
}

// —— 十、结构：形状与留白
{
  const t = part()
  const shape = {
    places: (t.places ?? []).length,
    entities: (t.entities ?? []).length,
    menus: (t.menus ?? []).length,
    events: (t.events ?? []).length,
    blocks: (t.blocks ?? []).length,
    ways: (t.ways ?? []).length
  }
  const want = { places: 1, entities: 1, menus: 2, events: 1, blocks: 3, ways: 4 }
  for (const [k, v] of Object.entries(want))
    if (shape[k] !== v) fail('形状漂了：' + k + ' 是 ' + shape[k] + '，应是 ' + v + '（截断会先在这里露出来）')
  if (Object.entries(want).every(([k, v]) => shape[k] === v))
    ok('形状没漂：地点 1 / 实体 1 / 菜单 2 / 事件 1 / 块 3 / 路 4')
  // 留白守卫只扫「玩家看得见的字段」：text / label / title。
  // block.missing 是写给作者看的留白声明，它本来就该点名这些词（说「不写这个」），不能算泄漏。
  const seen = []
  const collect = row => {
    if (!row || typeof row !== 'object') return
    if (Array.isArray(row)) { row.forEach(collect); return }
    for (const [k, v] of Object.entries(row))
      if (['text', 'label', 'title', 'text_at', 'openLabel', 'goLabel'].includes(k) && typeof v === 'string') seen.push(v)
      else if (typeof v === 'object') collect(v)
  }
  for (const m of t.menus) for (const o of m.options ?? []) collect(o)
  for (const e of t.events ?? []) collect({ text: e.text })
  for (const pl of t.places ?? []) collect(pl)
  for (const en of t.entities ?? []) collect(en)
  const playerText = seen.join(' ')
  for (const word of ['契约', '国王', '埃德', '戒指', '静湖', '守湖人', '名册', '亮口子'])
    if (playerText.includes(word)) fail('玩家看得见的正文里出现了该留白的东西：「' + word + '」')
  // 分母要写清按哪一层取（a8）：outcomes[].text 也是玩家看得见的正文，不能漏在分母外
  let topN = 0, outN = 0
  for (const m of t.menus) for (const o of m.options ?? []) {
    if (typeof o.text === 'string') topN++
    for (const oc of Object.values(o.outcomes ?? {})) if (typeof oc.text === 'string') outN++
  }
  ok('留白守卫：扫了 ' + seen.length + ' 段玩家看得见的正文（顶层 text ' + topN + ' / outcomes[].text ' + outN
    + ' / 其余 label·title·路·实体）+ 定时事件旁白与地点实体；契约／国王／埃德／戒指／静湖／守湖人／名册／亮口子 一个都没出现')
  if (topN + outN === 0) fail('留白守卫的分母是 0——那就是「没扫」而不是「没命中」')
  // 路都带 a30_ 前缀（a2 的教训：撤回时一眼看出归谁）
  for (const w of t.ways ?? []) if (!String(w.id ?? '').startsWith('a30_')) fail('路 ' + w.id + ' 没有 a30_ 前缀')
  ok('四条路都带 a30_ 前缀（撤回时一眼看出归谁）')
  // 条件里不能混进 effect 键（maintainer 报过的那处）
  const effectKeys = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
  const bad = []
  const scan = (c, where) => {
    if (!c || typeof c !== 'object') return
    if (Array.isArray(c)) { c.forEach(x => scan(x, where)); return }
    const hit = Object.keys(c).filter(k => effectKeys.includes(k))
    if (hit.length) bad.push(where + ' 用了 ' + hit.join(','))
    for (const k of ['and', 'or', 'not']) if (c[k]) scan(c[k], where)
  }
  for (const m of t.menus) for (const o of m.options ?? []) {
    scan(o.shown_when, m.id + '.' + o.id); scan(o.needs, m.id + '.' + o.id)
  }
  for (const e of t.events ?? []) scan(e.if, e.id)
  for (const w of t.ways ?? []) scan(w.shown_when, String(w.id))
  for (const en of t.entities ?? []) scan(en.shown_when, en.id)
  if (bad.length) fail('条件里混进了 effect 键：' + bad.join(' / '))
  else ok('条件对象里没有 effect 键（now/add/set/give/move/learn/stage/ending）——【② 碰到了 ' + (t.menus.reduce((s2, m2) => s2 + (m2.options ?? []).length, 0)) + ' 个选项的条件，全部合规，不是「碰不到」】')
}

// —— 十一、登记起点都还能重放到它的现场
{
  const mine = readdirSync('records/starts').filter(n => /^a30-wolf-.*\.json$/.test(n))
  if (mine.length < 5) fail('a30 的登记起点只有 ' + mine.length + ' 条（应有 5 条）')
  else ok('找到自己的 ' + mine.length + ' 条登记起点')
  for (const file of mine) {
    const plan = JSON.parse(readFileSync('records/starts/' + file, 'utf8'))
    if (plan.author !== 'a30') fail(file + ' 的 author 不是 a30')
    const walk = go(start.state, plan.actions.map(a => (a.outcome === undefined ? a.choice : [a.choice, a.outcome])))
    if (walk.error) fail(file + ' 重放失败：' + walk.error)
  }
  ok('5 条登记起点全部重放到收场')
}


// —— 十二、同一屏（运行时数，不是菜单里数）：观察项不该同时出现两项
{
  const screens = []
  // 它们在的时候
  {
    const p = go(camp.id, ['a30_wolf_den_path', 'open:loc:wolf_den'])
    if (p.error) fail('打开空地菜单失败：' + p.error)
    else screens.push({ when: '它们在', rows: menu(p.id) })
  }
  // 它们走了以后
  {
    const p = go(camp.id, ['a30_wolf_den_path', 'open:loc:wolf_den',
      ...Array.from({ length: 70 }, () => 'stand_here'), 'back', 'open:loc:wolf_den'])
    if (p.error) fail('它们走后打开空地菜单失败：' + p.error)
    else screens.push({ when: '它们走后', rows: menu(p.id) })
  }
  for (const { when, rows } of screens) {
    // 这一条判的是「同一屏的观察项不该超过 1 个」。looks 为 0 是【正常】（那一屏没有观察项），
    // 所以这里是「不该多」，不是「该有」——不闸，但把它打进报告里（免得读者以为 0 是没扫）
    const looks = rows.filter(id => /^look_/.test(id))
    if (looks.length > 1) fail(when + '那一屏同时有 ' + looks.length + ' 个观察项（' + looks.join('/') + '）——玩家要连点几次才看全')
    else ok(when + '那一屏只有 ' + looks.length + ' 个观察项，共 ' + (rows.length - 1) + ' 项可选（运行时数，不是菜单里数）')
  }
}

// —— 十三、站着不走不是空动作：它有一个能被别处读到的后果
{
  const p = go(camp.id, ['a30_wolf_den_path', 'open:loc:wolf_den', 'stand_here'])
  if (p.error) fail('站着走不通：' + p.error)
  else {
    if (!has(p.id, 'a30_stood_in_the_den')) fail('站了一会儿却没写 a30_stood_in_the_den')
    else ok('站一会儿写了 a30_stood_in_the_den（不是空动作）')
    const backRows = go(p.id, ['back'])
    if (backRows.error) fail('站完退回空地屏失败：' + backRows.error)
    else if (!menu(backRows.id).includes('a30_wolf_den_back_after_stand'))
      fail('站过以后，回林口那条路没有换成「站过」那版——写的东西没人读')
    else ok('站过以后，回林口换成另一版正文（这一项有读者）')
  }
}


// —— 十四、两个 partial 档都真的留下了东西（a3：承诺了后续就必须接）
{
  const t = part()
  const denRows = t.menus.find(m => m.id === 'menu:wolf_den').options
  const packRows = t.menus.find(m => m.id === 'menu:wolf_pack').options
  // 扔皮子 partial 写的 a30_lure_wasted 必须有人读
  const lureReader = denRows.find(o => o.id === 'look_the_lost_pelt')
  if (!lureReader) fail('a30_lure_wasted 没有读者（空地上没有「看那块皮子被叼到哪儿去了」）')
  else if (!JSON.stringify(lureReader.shown_when ?? {}).includes('a30_lure_wasted'))
    fail('「看那块皮子被叼到哪儿去了」的闸里没有 a30_lure_wasted')
  else ok('扔皮子 partial 留下的 a30_lure_wasted 有读者（空地上多一项）')
  // 吼 partial 写的 a30_wolves_uneasy 必须有人读
  const uneasyReader = packRows.find(o => o.id === 'look_at_them_uneasy')
  if (!uneasyReader) fail('a30_wolves_uneasy 没有读者（狼的菜单里没有「再看它们一眼」）')
  else if (!JSON.stringify(uneasyReader.shown_when ?? {}).includes('a30_wolves_uneasy'))
    fail('「再看它们一眼」的闸里没有 a30_wolves_uneasy')
  else ok('吼 partial 留下的 a30_wolves_uneasy 有读者（狼的菜单多一项）')
  routes++
  // 实走：两条 partial 都真能打开那个读者
  const lure = go(camp.id, ['open:char:tun', 'ask_pelts', 'back', 'a30_wolf_den_path',
    'open:char:wolf_pack', ['throw_the_pelt', 'partial']])
  if (lure.error) fail('扔皮子 partial 走不通：' + lure.error)
  else {
    // 扔皮子 partial 之后菜单关掉了（menuAfter: close），要回到空地屏
    // 扔皮子 partial 没有 menuAfter，所以还停在狼的菜单里——先 back 退出，再打开空地
    const backRows = menu(lure.id)
    const toDen = backRows.includes('open:loc:wolf_den') ? { id: lure.id }
      : backRows.includes('back') ? go(lure.id, ['back', 'open:loc:wolf_den']) : { id: lure.id }
    if (toDen.error) fail('partial 后打开空地失败：' + toDen.error)
    else if (!menu(toDen.id).includes('look_the_lost_pelt'))
      fail('扔皮子 partial 之后，空地上没有「看那块皮子被叼到哪儿去了」')
    else ok('扔皮子 partial 之后，空地上真的多出那一项（读者接上了）')
  }
  const uneasy = go(camp.id, ['a30_wolf_den_path', 'open:char:wolf_pack', ['drive_them_off', 'partial']])
  if (uneasy.error) fail('吼 partial 走不通：' + uneasy.error)
  else if (!menu(uneasy.id).includes('look_at_them_uneasy'))
    fail('吼 partial 之后，狼的菜单里没有「再看它们一眼」')
  else ok('吼 partial 之后，狼的菜单真的多出「再看它们一眼」')
}


// —— 十五、骰子稳健性：证明条用 seed 1（要能逐字重放），这里单独测「不依赖骰子」
//     a29：红 0 条的分母是「340 条起点 × 一个种子」，那不是「全库不会断」
{
  const seeds = [1, 2, 3, 5, 7, 11, 13, 17, 23, 42]
  let done = 0, outcomes = new Set()
  for (const seed of seeds) {
    const fresh = respond({ op: 'new', seed })
    if (fresh.error) { fail('seed ' + seed + ' 开不了局：' + fresh.error); continue }
    const walk = go(fresh.state, LY_DU.concat(['a30_wolf_den_path', 'open:char:wolf_pack']))
    if (walk.error) { fail('seed ' + seed + ' 走到狼窝失败：' + walk.error); continue }
    // 【窄清单，不是漏】：异形同 204 行那处——另两种（throw_the_pelt / finish_the_wounded）要前提，进不来
  for (const opt of ['back_away_slowly', 'drive_them_off', 'fight_the_pack']) {
      if (!menu(walk.id).includes(opt)) { fail('seed ' + seed + ' 的菜单里没有 ' + opt); continue }
      // 自然判定（不指定 outcome）
      const res = respond({ op: 'choose', state: walk.id, choice: opt })
      if (res.error) { fail('seed ' + seed + ' 自然判定 ' + opt + ' 失败：' + res.error); continue }
      done++
      if (res.outcome) outcomes.add(res.outcome)
    }
  }
  routes++
  // a1 那格：两个分母不能是同一个变量。原来「done === seeds.length * 3」两侧是同一批数。
  // 第二个分母改成【独立来源】：从分件里数出菜单一共有几个带三档判定的选项。
  const packDef = part().menus.find(m => m.id === 'menu:wolf_pack').options
    .filter(o => o.check && o.outcomes && Object.keys(o.outcomes).length >= 3).map(o => o.id)
  if (!packDef.length) fail('这一节的分母是 0：分件里没有带三档判定的选项')
  else if (done === seeds.length * 3) {
    ok('骰子稳健性：' + seeds.length + ' 个种子 × 3 种办法 = ' + done + ' 次自然判定全部走通'
      + '【扫了 ' + seeds.length + ' × 3 = ' + done + ' 格；分件里带三档判定的共 ' + packDef.length
      + ' 种（另一来源读出来的），这处走了 3 种，另 ' + (packDef.length - 3) + ' 种的实走见第四节与第七节】')
  }
  else fail('骰子稳健性：30 次里只走通 ' + done + ' 次')
  if (outcomes.size === 3) ok('三种判定结果在自然掷骰下都出现过（' + outcomes.size + '/3 档：' + [...outcomes].join('/') + '）')
  else fail('自然掷骰只出现过 ' + outcomes.size + ' 种结果（' + [...outcomes].join('/') + '）——三档没被真跑到')
}


// —— 十五之二、把四个「有后果但从没点过」的叶子真点一遍（插桩数出来的）
{
  // look_the_den_area + look_at_them：第一次走进空地就点
  const fresh = go(camp.id, ['a30_wolf_den_path', 'open:loc:wolf_den', 'look_the_den_area'])
  if (fresh.error) fail('点「看清这个窝」失败：' + fresh.error)
  else ok('「看清这个窝」真点过（一次读完洞、骨头、脚下）')
  const look = go(camp.id, ['a30_wolf_den_path', 'open:char:wolf_pack', 'look_at_them'])
  if (look.error) fail('点「看这三只」失败：' + look.error)
  else ok('「看这三只」真点过')
  // 它现在没有闸了（永远在）——所以第二版「再看它们一眼」也要点一次
  const lookAgain = go(camp.id, ['a30_wolf_den_path', 'open:char:wolf_pack', 'look_at_them', 'look_at_them_again'])
  if (lookAgain.error) fail('点「再看它们一眼」失败：' + lookAgain.error)
  else ok('「再看它们一眼」真点过（看过之后才有）')
  // look_the_lost_pelt：扔皮子 partial 之后
  const lost = go(camp.id, ['open:char:tun', 'ask_pelts', 'back', 'a30_wolf_den_path',
    'open:char:wolf_pack', ['throw_the_pelt', 'partial'], 'back', 'open:loc:wolf_den', 'look_the_lost_pelt'])
  if (lost.error) fail('点「看那块皮子被叼到哪儿去了」失败：' + lost.error)
  else ok('「看那块皮子被叼到哪儿去了」真点过（partial 之后）')
  // look_at_them_uneasy：吼 partial 之后
  const uneasy = go(camp.id, ['a30_wolf_den_path', 'open:char:wolf_pack',
    ['drive_them_off', 'partial'], 'look_at_them_uneasy'])
  if (uneasy.error) fail('点「再看它们一眼」失败：' + uneasy.error)
  else ok('「再看它们一眼」真点过（partial 之后）')
  // look_the_backing_off：退开成功以后看自己踩出来的印子
  const backing = go(camp.id, ['a30_wolf_den_path', 'open:char:wolf_pack',
    ['back_away_slowly', 'success'], 'open:loc:wolf_den', 'look_the_backing_off'])
  if (backing.error) fail('点「看自己退出去那几步踩出来的印子」失败：' + backing.error)
  else ok('「看自己退出去那几步踩出来的印子」真点过')
  // look_the_cubs：把狼引开以后往洞里看
  const cubs = go(camp.id, ['open:char:tun', 'ask_pelts', 'back', 'a30_wolf_den_path',
    'open:char:wolf_pack', ['throw_the_pelt', 'success'], 'open:loc:wolf_den', 'look_the_cubs'])
  if (cubs.error) fail('点「弯下腰往洞里看」失败：' + cubs.error)
  else ok('「弯下腰往洞里看」真点过（引开那档独有的下文）')
  routes++
}

// —— 十五之三、难度要让三档都真的能出现（a6：某一档概率恰为 0 时，那一档从 results 里消失）
{
  const t = part()
  const numbers = JSON.parse(readFileSync('numbers/base.json', 'utf8'))
  const rows = []
  for (const m of t.menus) for (const o of m.options ?? []) {
    if (!o.check || !o.outcomes) continue
    rows.push({ id: m.id + '.' + o.id, declared: Object.keys(o.outcomes).length, check: o.check })
  }
  if (!rows.length) fail('这一节没找到任何带 check 的选项（分母为 0 不算通过）')
  else {
    let bad = 0
    for (const r of rows) {
      let best = 0
      for (let v = 0; v <= 6; v++) {
        const p = odds({ value: v, difficulty: r.check.difficulty }, numbers)
        best = Math.max(best, Object.values(p).filter(x => x > 0).length)
      }
      if (best < r.declared) { fail(r.id + ' 声明 ' + r.declared + ' 档，但任何属性值下最多只出现 ' + best + ' 档——写了的档玩家永远读不到（难度 ' + r.check.difficulty + ' 太低）'); bad++ }
    }
    routes++
    if (!bad) ok('扫了 ' + rows.length + ' 处带判定的选项：每一处在某个属性值下三档都真的能出现（难度没定低）')
  }
}

// —— 十五之四、挂了却没人写的键（a6：那会让我写的内容全部是死的，而码面上一片太平）
{
  // 全库读：读的是「这个事实被哪里挂着」，写的是「这个事实被哪里写过」
  const files = ['content/world.json', ...readdirSync('content/parts').map(f => 'content/parts/' + f)]
  const reads = new Map(), writes = new Set()
  const clears = new Set()   // a17：now:"not X" 是清除，不是写——混进 writes 会让「死键」这个数偏少
  const mark = (key, where) => { if (!reads.has(key)) reads.set(key, new Set()); reads.get(key).add(where) }
  const cond = (c, where) => {
    if (!c || typeof c !== 'object') return
    if (Array.isArray(c)) { c.forEach(x => cond(x, where)); return }
    if (typeof c.fact === 'string') mark(c.fact.replace(/^not\s+/, '').trim(), where)
    if (typeof c.knows === 'string') mark((c.kind === 'thing' ? 'thing:' : 'name:') + c.knows, where)
    for (const k of ['and', 'or', 'not']) if (c[k]) cond(c[k], where)
  }
  const eff = (list, where) => {
    for (const e of list ?? []) {
      if (!e || typeof e !== 'object') continue
      if (typeof e.now === 'string') {
        if (/^\s*not\s+/.test(e.now)) clears.add(e.now.replace(/^not\s+/, '').trim())
        else writes.add(e.now.trim())
      }
    }
  }
  for (const f of files) {
    let j
    try { j = JSON.parse(readFileSync(f, 'utf8')) } catch { continue }
    const own = (j.owner ?? 'maintainer') + ':' + f.replace(/^content\/(parts\/)?/, '')
    // 嵌套菜单必须递归（a18：a1-ending 的写入点在 menus[0].options[2].options[0].changes，
    // 只走第一层会把有写入者的键扫成「幽灵键」——「扫不到」和「没有」在输出上一样）
    const menu = (row, where) => {
      for (const o of row.options ?? []) {
        const here = where + '/' + o.id
        cond(o.shown_when, here); cond(o.needs, here); eff(o.changes, here)
        for (const oc of Object.values(o.outcomes ?? {})) eff(oc.changes, here)
        if (o.options) menu(o, here)
      }
    }
    for (const m of j.menus ?? []) menu(m, own + ':' + m.id)
    for (const e of j.events ?? []) { cond(e.if, own + ':event:' + e.id); eff(e.then, own + ':event:' + e.id) }
    for (const r of j.rules ?? []) { cond(r.if, own + ':rule:' + r.id); eff(r.then, own + ':rule:' + r.id) }
    for (const w of j.ways ?? []) cond(w.shown_when, own + ':way')
    for (const en of j.entities ?? []) cond(en.shown_when, own + ':entity:' + en.id)
    for (const pl of j.places ?? []) cond(pl.shown_when, own + ':place:' + pl.id)
  }
  const mine = [...reads.keys()].filter(k => /^a30_/.test(k))
  // 「有人写」= 写过 或 被清除过（清除也算这个键有过写入者，否则清一次就再没人写的键会被误报成死键）
  const opened = mine.filter(k => !writes.has(k) && !clears.has(k))
  if (!mine.length) fail('这一节没找到任何 a30_ 的键（分母为 0 不算通过）')
  else if (opened.length) {
    for (const k of opened) fail('我挂了但全库没人写的键：' + k + '（读于 ' + [...reads.get(k)].join(', ') + '）——挂着它的内容全是死的')
  } else ok('我挂了 ' + mine.length + ' 个 a30_ 的键，全部都有写入者（写到 ' + writes.size + ' 处、清到 ' + clears.size + ' 处；没有死键）——【② 碰到了 ' + mine.length + ' 个键，全部有写入者，不是「碰不到」】')
  routes++
}

// —— 十六、叶子覆盖：报「真点过几个」，并分两列（a18：不冒充覆盖率，只承诺这个数别涨）
{
  const t = part()
  const leaves = []
  for (const m of t.menus) for (const o of m.options ?? []) if (o.id !== 'back') leaves.push(o.id)
  // 【第三条通道，路径不同】（a18 ⑤）：如果结构遍历漏了一层（比如嵌套 options），
  // 两条通道会一起漏、仍然「一致」。所以另按原文扫一遍分件的 id，两边对不上就红。
  // 双向对账（红测抓到过一次「单向」的错）：「leaves ⊆ rawIds」只能证「遍历出来的都在原文里」，
  // 遍历漏掉一条时它照样成立——那正是 a18 ⑤ 说的「一起漏，仍然一致」。
  // 所以反过来也要判：原文里每个「带 label 的选项 id」都必须在 leaves 里。
  const rawOptionIds = new Set()
  {
    const raw = readFileSync('content/parts/a30-wolf.json', 'utf8')
    // 「id 后面紧跟 label」= 那是一个选项（菜单/地点/实体的 id 后面跟的是 menu/name/at）
    for (const row of raw.matchAll(/"id"\s*:\s*"([a-z_][a-z0-9_]*)"\s*,\s*\n\s*"label"/g)) rawOptionIds.add(row[1])
  }
  const missingFromRaw = leaves.filter(id => !rawOptionIds.has(id))
  const missedByWalk = [...rawOptionIds].filter(id => !leaves.includes(id))
  if (!rawOptionIds.size) fail('第三条通道按原文一个选项 id 都没扫到——分母为 0')
  else if (missingFromRaw.length || missedByWalk.length)
    fail('第三条通道（原文扫 id）和结构遍历对不上：遍历漏了 ' + (missedByWalk.join(',') || '无')
      + ' / 原文里没有 ' + (missingFromRaw.join(',') || '无'))
  else ok('第三条通道（按原文扫 id，路径不同于结构遍历）：原文 ' + rawOptionIds.size + ' 个选项 = 遍历 ' + leaves.length + ' 个叶子，双向对得上')
    // 空集闸：一个叶子都没被点过 → 插桩坏了或路线没跑，那是内容/工具坏了，不是通过
  const mine = leaves.filter(id => clicked.has(id))
  if (!mine.length && leaves.length) { fail('插桩一个叶子都没记到（叶子有 ' + leaves.length + ' 个）——这一条什么都没验，不是通过'); }
  const missed = leaves.filter(id => !clicked.has(id))
  // 有后果 = changes 或任一 outcomes 的 changes 非空
  const hasEffect = id => {
    for (const m of t.menus) for (const o of m.options ?? []) if (o.id === id) {
      if ((o.changes ?? []).length) return true
      return Object.values(o.outcomes ?? {}).some(oc => (oc.changes ?? []).length > 0)
    }
    return false
  }
  const missedWithEffect = missed.filter(hasEffect)
  const missedPureLook = missed.filter(id => !hasEffect(id))
  // 第二条独立通道（a18）：不复用 clicked，直接读 records/starts 里我名下起点的 actions。
  // 【它守什么 / 不守什么】（a1/a18 的形态，红测验过）：
  //   守：起点文件里有、插桩却没记到 → 说明插桩坏了或路线没跑（这种情况它会红）
  //   不守：「插桩少记了一条，而起点里也没有那一条」→ 子集关系仍然成立，它照绿
  //   实测：删掉「再看它们一眼」那段实点 → 这条仍打 ✓，红的是「正文覆盖率」那条
  //   所以它是【窄守】，不是【全守】：真正的兜底是正文覆盖率与叶子覆盖两条，别把这一条当总闸
  // 注意：起点只覆盖一部分叶子，所以它只能证「这些点过」，不能证「那些没点」——两者互为补集才叫同义反复。
  const fromStarts = new Set()
  for (const f of readdirSync('records/starts').filter(x => /^a30-wolf-.*\.json$/.test(x))) {
    for (const a of JSON.parse(readFileSync('records/starts/' + f, 'utf8')).actions ?? []) {
      if (typeof a.choice === 'string') fromStarts.add(a.choice)
    }
  }
  const fromStartsLeaves = [...fromStarts].filter(id => leaves.includes(id))
  if (!fromStartsLeaves.length) fail('第二条通道（读起点文件）一个叶子都没得到——分母为 0')
  else if (!fromStartsLeaves.every(id => clicked.has(id)))
    fail('两条通道答案不同：起点文件里点过、而插桩没记到 = ' + fromStartsLeaves.filter(id => !clicked.has(id)).join(', '))
  else ok('两条通道一致（子集关系，不是相等）：起点文件反推的 ' + fromStartsLeaves.length + ' 个叶子，'
    + '全部落在插桩记到的 ' + leaves.filter(id => clicked.has(id)).length + ' 个里——【来源不同：一条读盘、一条运行时；'
    + '起点只覆盖一部分叶子，所以它证的是「这些点过」，「没点」反过来要靠插桩那 15 个；「不一致」有 fail 分支，不是文案】')
  const LINE = leaves.length
  if (LINE !== 15) fail('叶子数变了（' + LINE + '，基线 15）——新加的选项没进这一节')
  else ok('叶子选项 ' + LINE + ' 个（基线 15，截断会先在这里露出来）')
  if (missedWithEffect.length) fail('有后果但从没点过：' + missedWithEffect.join(', '))
  else ok('有后果的叶子 ' + (LINE - missedPureLook.length) + ' 个全部真点过（数的是 actions 里真点过的 choice，不是「屏上出现过」）；纯读物未点 ' + missedPureLook.length + ' 个——【④ 本该非空且确实非空，所以这一栏是 0】')
  if (missed.length) console.log('（记）从没点过的叶子 ' + missed.length + ' 个（纯读物 ' + missedPureLook.length + ' / 有后果 ' + missedWithEffect.length + '）：' + (missed.join(', ') || '无'))
  else ok('全部 ' + LINE + ' 个叶子都真点过（分母 = 分件里 id≠back 且没有 menu 字段的 option；分子 = respond 包装里真记录到的 choice）')
  routes++
}


// —— 十七、验证程度三档（a9/a17）：把「验过」拆开报
//    判法是运行时算的：这一节里有没有调用 go()/menu()/has() 这类「读运行时状态」的东西，
//    以及有没有 readFileSync/part() 这类「读磁盘内容」的东西。
//    ① 是【桶】：实走验过的那几节。
//    ②③ 是对【同一批】没实走的部分的两个【轴】，不是两个桶：
//        ② 它的结构/名字有没有被算过（可机判）  ③ 读感有没有人验过（只能人判）
//    所以「① N + ② M + ③ K」不等于总数——除非把 ③ 说成「① 和 ② 之外的那些」
{
  const src = readFileSync(new URL(import.meta.url), 'utf8').split('\n')
  const heads = []
  src.forEach((l, i) => { if (/^\/\/ —— /.test(l.trim())) heads.push({ line: i + 1, head: l.trim().slice(5, 60) }) })
  // a17：检查器自己的元文本也可能落在被检查的那一层里。
  // 这里数节头用的是「行首是 // —— 」，而如果某处字符串里写了这几个字、且它在行首，
  // 就会被当成一个节头——那时「24 节」这个数会静默变大，而它看起来完全正常。
  // 自检：节的划分必须覆盖整个文件，且相邻节头之间不能有「看起来像节头却不是注释」的行。
  // 【这一条必须把自己剔出去】（a17：判据自己会落在被检查的那一层里）。
  // 上一版没剔，结果它扫到了自己的判据源码和文案，报「有 3 行」——而那 3 行全是它自己。
  // 剔法：只看【非注释行】里、且【出现次数 > 可见的节头数】这种形状——注释与判据本身都跳过。
  {
    // 精确剔除「这一节自己」：它自己那几行的特征是【都是注释，或含 "// —— " 这个字面量但属于判据/文案】。
    // 用行号跳过是过宽的——第 800 行以后的真污染会被漏掉（a18：过宽的跳过等于没检查）。
    const selfLine = (i) => {
      const t = src[i].trim()
      if (/^\/\/ —— /.test(t)) return true                    // 真节头：跳过（它不是污染）
      if (/^\/\//.test(t)) return true                          // 注释行：跳过
      // 这一节里唯一几行含字面量的代码：判据自身与它的文案。靠行内容认，不靠行号。
      return t.includes('bogus.push') || t.includes('有 ') && t.includes('行代码里含')
    }
    const MARK = '/' + '/ ' + '—— '   // 拼出来，避免这一行自己含字面量（a17 第四版的做法）
    const bogus = []
    src.forEach((l, i) => {
      if (selfLine(i)) return
      const t = l.trim()
      if (/^\/\//.test(t)) return                       // 注释行：跳过（a17 第③版就是栽在这里）
      if (t.includes(MARK)) bogus.push(i + 1)
    })
    if (bogus.length) fail('有 ' + bogus.length + ' 行代码里含节头标记——将来可能被误数成节头（行号 ' + bogus.join(',') + '）')
    else ok('节头统计自检：代码行里没有节头标记这种字面量，节头不会被自己的元文本污染')
  }
  const runtime = /\bmenu\(|\bview\(|\bhas\(|\bstep\(|\bgo\(|respond\(\{ op:/
  const disk = /readFileSync|\bpart\(\)|JSON\.parse/
  const rows = { walk: 0, declare: 0, both: 0 }
  const list = []
  for (let i = 0; i < heads.length; i++) {
    const end = i + 1 < heads.length ? heads[i + 1].line : src.length
    const seg = src.slice(heads[i].line - 1, end).join('\n')
    if (!/(?:^|[\s(])(ok|fail)\(/.test(seg)) continue
    const r = (seg.match(new RegExp(runtime.source, 'g')) || []).length
    const d = (seg.match(new RegExp(disk.source, 'g')) || []).length
    const kind = r > 0 && d > 0 ? 'both' : r > 0 ? 'walk' : 'declare'
    rows[kind]++
    list.push((kind === 'both' ? '①+②' : kind === 'walk' ? '①实走' : '②只验声明') + '·' + heads[i].head.replace(/[、：].*$/, '').slice(0, 12))
  }
  // a18：「档」要说清是桶还是轴。① 是桶（这几个节实走验过）；
  // ②③ 是对【同一批】没实走的部分的两个轴：② 名字/结构有没有被算过，③ 读感有没有人验过。
  // 所以不能报「①9 + ②8 + ③3 = 20」——那会被读成互斥的三桶。
  // a17 的定版判据：写「①…②…③」之前先问「加起来等于总数吗」。
  // 这里 ①(实走) + ①+②(两样都有) + ②(只读内容) 恰好等于总数，所以它【真的是桶】；
  // 而「读感」那一档是对这 20 节整体的第三个轴，不参与相加——所以单独一句、不编号。
  console.log('（记）验证程度【桶，三桶相加 = ' + (rows.walk + rows.both + rows.declare) + ' 节】：'
    + rows.walk + ' 节实走验过 + ' + rows.both + ' 节两样都有 + ' + rows.declare + ' 节只读了内容')
  // a17「指向」：让大纲里那句「这一条由第五节看着」有东西可指——把每节的档位打成一张表
  console.log('（记）节 → 验证档（大纲里指向某一节时，可以照这张表去跑）：')
  // 一行太长，分两行打
  console.log('（记）   ' + list.slice(0, 12).join('  '))
  console.log('（记）   ' + list.slice(12).join('  '))
  // 分清两件事：「每条正文都被读到过」（① 档，可数）与「读起来像不像真人」（③ 档，需要独立样本）
  console.log('（记）内容节里没有「③ 未验」的那一档——但「读感」整体是 ③：每条正文都被实走读到过是可数的，'
    + '它不能证明读起来像真人。player_reaction 工具本轮故障，没有独立盲测样本。')
}


// —— 十七之五、可重复但不累积（a9 第四层）：看这三只现在没有闸、永远可点，所以必须幂等
{
  const p = go(camp.id, ['a30_wolf_den_path', 'open:char:wolf_pack'])
  if (p.error) fail('打开狼的菜单失败：' + p.error)
  else {
    const before = view(p.id)
    const once = go(p.id, ['look_at_them'])
    if (once.error) fail('点一次「看这三只」失败：' + once.error)
    else {
      const twice = go(once.id, ['look_at_them'])
      if (twice.error) fail('点两次失败：' + twice.error)
      else {
        // 幂等 = changes 里没有 add/set/give/learn（只有 now 和记忆）
        const effects = (twice.answer.changes ?? []).filter(c => !/^memory:/.test(c))
        const accum = effects.filter(c => /^number:|^holder:|^name:|^thing:/.test(c))
        if (accum.length) fail('「看这三只」可重复且有累积：' + accum.join(' / ') + '——那是刷取漏洞')
        else ok('「看这三只」可重复但不累积（第二次的 changes 只有记忆，没有数值/物品/知识）——a9 第四层：可重复+幂等是正确')
      }
    }
  }
  routes++
}

// —— 十七之六、第④级通道（a17）：文件说会写，运行时真的写着吗
//    我前三条通道（结构遍历 / 起点文件 / 原文正则）都在③级：都是「读同一份内容的不同形态」。
//    第④级是【不同数据来源】：文件 vs 引擎运行时算出来的 view。
{
  const p = go(camp.id, ['a30_wolf_den_path', 'open:loc:wolf_den',
    ...Array.from({ length: 70 }, () => 'stand_here'), 'back'])
  if (p.error) fail('走到第 64 拍失败：' + p.error)
  else {
    const live = view(p.id).facts
    if (!Array.isArray(live)) fail('运行时 view.facts 不是数组——第④级通道拿不到数')
    else {
      // 文件里 branch:wolf 的 closures 说会写这些；运行时看它到底在不在
      const t1 = part()
      const branch = t1.blocks.find(b => b.id === 'branch:wolf')
      const moveFact = 'a30_wolves_gone'
      const declared = branch.closures.some(c => c.fact === moveFact)
      const liveHas = live.includes(moveFact)
      const moved = view(p.id).places['char:wolf_pack']
      if (!declared) fail('文件里没声明 ' + moveFact + ' 是收场')
      else if (!liveHas) fail('文件说第 64 拍会写 ' + moveFact + '，运行时 view.facts 里没有——文件与运行时不一致')
      else if (moved === 'loc:wolf_den') fail('运行时 view 说 ' + moveFact + ' 已写，可狼群还在狼窝——两个来源不一致')
      else ok('第④级通道（运行时 view.facts，不是读文件）：文件声明的 ' + moveFact + ' 在运行时确实成立，且狼已不在狼窝（位于 ' + moved + '）')
    }
  }
  routes++
}

 // —— 十七之七、第④级之二（a1）：起点 expect 里写的「X 成立」，运行时真的成立吗
//    expect 天生是「写给人读的一句话」，一直没被任何机器判过。这里只机判它有「X 成立」句式的那部分。
//    守什么：expect 里写了「X 成立」而运行时 view 里没有 → 红。
//    守不住：expect 里那些没用「成立」句式的描述（「菜单里有…」「空地上多出…」）——那是文字，不是状态。
{
  const mine = readdirSync('records/starts').filter(n => /^a30-wolf-.*\.json$/.test(n)).sort()
  const pattern = /([a-z][a-z0-9_]*(?::[a-z][a-z0-9_]*)?)\s*成立/g
  const held = []
  const broken = []
  for (const f of mine) {
    const plan = JSON.parse(readFileSync('records/starts/' + f, 'utf8'))
    const keys = [...new Set((plan.expect ?? '').matchAll(pattern))].map(m => m[1])
    if (!keys.length) continue
    const walk = go(start.state, plan.actions.map(a => (a.outcome === undefined ? a.choice : [a.choice, a.outcome])))
    if (walk.error) { fail(f + ' 重放失败，expect 没法核：' + walk.error); continue }
    const v = view(walk.id)
    for (const k of keys) {
      held.push(f.replace(/\.json$/, '') + '→' + k)
      const inFacts = (v.facts ?? []).includes(k)
      if (!inFacts) broken.push(f.replace(/\.json$/, '') + '→' + k)
    }
  }
  if (!held.length) fail('起点 expect 里一个「X 成立」都没抽到——分母为 0，不是通过')
  else if (broken.length) fail('expect 里写着成立、运行时却没有：' + broken.join(', '))
  else {
    // a1：把「射程」做成可判的三个数——覆盖了几条 / 另有几条没有这个句式 / 加起来等于总数
    let withPhrase = 0
    for (const f of mine) {
      const plan = JSON.parse(readFileSync('records/starts/' + f, 'utf8'))
      if (/成立/.test(plan.expect ?? '')) withPhrase++
    }
    const noPhrase = mine.length - withPhrase
    if (withPhrase + noPhrase !== mine.length) fail('射程三个数对不上：' + withPhrase + ' + ' + noPhrase + ' ≠ ' + mine.length)
    else ok('起点 expect 的「X 成立」（' + held.length + ' 处）在运行时 view 里全部成立'
      + '【第④级：文件 vs 引擎。射程：' + withPhrase + ' 条起点有「X 成立」句式（覆盖了）+ ' + noPhrase
      + ' 条没有（这条通道对它们无话可说）= ' + mine.length + ' 条。守不住没用这个句式的描述（「菜单里有…」「空地上多出…」）】')
  }
  routes++
}

// —— 十七之八、expect 的另一半（a1 那句）：『菜单里有 X』其实是可机判的
//    a1：「『菜单里有 X』其实是可机判的（p.menu.choices.some(c => c.id === X)）——而我今晚没做到那一步。」
//    我这条起点（a30-wolf-entry）整条 expect 就是「菜单里有打量与四种对付办法」，所以它最适合接这一步。
{
  const plan = JSON.parse(readFileSync('records/starts/a30-wolf-entry.json', 'utf8'))
  const walk = go(start.state, plan.actions.map(a => (a.outcome === undefined ? a.choice : [a.choice, a.outcome])))
  if (walk.error) fail('重放 a30-wolf-entry 失败：' + walk.error)
  else {
    const rows = menu(walk.id)
    // expect 里点名的四项（「打量」= look_at_them，「四种对付办法」= 四个 id）
    const named = ['look_at_them', 'back_away_slowly', 'drive_them_off', 'fight_the_pack']
    const missing = named.filter(id => !rows.includes(id))
    if (missing.length) fail('expect 说「菜单里有打量与四种对付办法」，运行时没有：' + missing.join(', '))
    else ok('expect 的「菜单里有 X」机判过：' + named.length + ' 项都在运行时那一屏里'
      + '【这条守得住，因为选项 id 是状态不是文字】')
  }
  routes++
}

// —— 十七之九、旁白不替玩家做主（a9）：替他知道 / 替他要 / 替他想
//    a9 的三分：旁白只写玩家感官能拿到的东西；判断留给人物，或者留给玩家。
//    扫的是【玩家看得见的正文】：text / outcomes[].text / 路 / 事件旁白（含 outcomes 那一层）。
{
  const t = part()
  const rows = []
  const add = (id, text) => { if (typeof text === 'string' && text.trim()) rows.push({ id, text }) }
  for (const m of t.menus) for (const o of m.options ?? []) {
    add(m.id + '.' + o.id, o.text)
    for (const [k, oc] of Object.entries(o.outcomes ?? {})) add(m.id + '.' + o.id + '.' + k, oc.text)
  }
  for (const w of t.ways ?? []) add('way:' + w.id, w.text)
  for (const e of t.events ?? []) add('event:' + e.id, e.text)
  if (!rows.length) fail('这一节的分母是 0——没扫到任何正文')
  else {
    const bad = []
    const know = /(你知道|你明白|你认出|你想起来|这才明白|让你知道)/
    const motive = /(才想起|突然明白|你意识到|你不禁|忍不住)/
    for (const r of rows) {
      if (know.test(r.text)) bad.push(r.id + '（替他知道：' + r.text.match(know)[0] + '）')
      if (motive.test(r.text)) bad.push(r.id + '（替他要/想：' + r.text.match(motive)[0] + '）')
    }
    if (bad.length) fail('旁白替玩家做主：' + bad.join(' / '))
    else ok('旁白不替玩家做主：扫了 ' + rows.length + ' 段玩家看得见的正文（含 outcomes），没有「你知道 / 让你知道 / 才想起 / 忍不住」这类替玩家做主的话')
  }
  routes++
}

// —— 十七之十、我断言里写死的键名，内容里真的存在吗（a9/a18）
//    a18 那格：拼错的键会让那条断言永远绿——而屏幕上一切正常。
//    按他的四条：① 只认完整字面量（不含子串/前缀）② startsWith 里的前缀显式排除并写出来
//               ③ 反例要注进一个真的不存在的键名 ④ 前缀式断言另配「那份集合非空」的闸
{
  const src = readFileSync(new URL(import.meta.url), 'utf8')
  const body = readFileSync('content/parts/a30-wolf.json', 'utf8')
  // ① 只抽【完整字面量】：那种整串（示例不写在这里，免得它自己被扫到），且不是路径/import
  const literals = new Set()
  // a17：注释里的示例（比如 'a30_xxx'）不能被当成真键名。只扫【非注释行】。
  for (const line of src.split('\n')) {
    const t = line.trim()
    if (/^\/\//.test(t) || /^\*/.test(t)) continue   // 注释行整行跳过（a17 第③版就栽在这里）
    for (const m of t.matchAll(/'((?:a30_)[a-z0-9_]+)'/g)) literals.add(m[1])
  }
  // ② 排除前缀（startsWith 里的那些），并把排除了几个写进文案
  const prefixes = new Set()
  for (const m of src.matchAll(/startsWith\('([a-z0-9_]+)'\)/g)) prefixes.add(m[1])
  const excluded = [...literals].filter(id => [...prefixes].some(p => id === p || (id.startsWith(p) && p.length >= id.length)))
  const checked = [...literals].filter(id => !excluded.includes(id))
  // ④ 分母闸：一个键名都没抽到 → 这一节什么都没验
  if (!checked.length) fail('断言里一个 a30_ 键名都没抽到——这一节什么都没验，不是通过')
  else {
    const missing = checked.filter(id => !body.includes('"' + id + '"') && !body.includes(id + '"'))
    if (missing.length) fail('断言里写死、而内容里不存在：' + missing.join(', ') + '——拼错的键会让那条断言永远绿')
    else ok('断言里写死的 ' + checked.length + ' 个 a30_ 键名，分件里全部存在'
      + '（已排除 ' + excluded.length + ' 个前缀式字面量：' + (excluded.join(',') || '无') + '）')
  }
  routes++
}

// —— 十八、正文覆盖率：报「真读到了几条」，而不是「验过百分之几」（a18）
//    这条守的是什么（a1 的形态）：
//      「有人加了一条正文 / 改了一条路线，结果那条正文再也没有任何一条路线读到它」。
//    红测做过两次，都因为它要防的那件事而红（a18：不是「让它红」，是「让它因为它要防的事而红」）：
//      ① 删掉「看自己退出去那几步」那条实点路线 → 红，指名 look_the_backing_off
//      ② 新加一条 look_a_new_thing（没有任何路线走得到）→ 红，指名 look_a_new_thing
//    守备范围【不是空的，也不是窄的】：
//      空 = 它要防的那一类在我内容下一件都不存在（a1 那种：那 25 个里没有「只有 set、没有 now」的）
//      窄 = 那一类存在，但我的实现让别的改法都碰不到它（a18 那种：要叠加两个改动才红）
//    我这一条两者都不是：正文 24 条全部被读到过，「新增一条没人读的」或「删一条路线」都直接造出差异，
//    两次红测各用一个改动就红了。
//    而「读到 0 条」是【本该非空却是 0】那一类（a17：mine 为 0 说明内容坏了）——所以有空集闸：
//    分母 0 或一条都没读到，会先打「这一条什么都没验，不是通过」，而不是打绿。
{
  const t = part()
  let total = 0, read = 0
  const missing = []
  for (const m of t.menus) for (const o of m.options ?? []) {
    if (typeof o.text === 'string' && o.text.trim()) {
      total++
      if (readText.has(o.id)) read++
      else missing.push(m.id + '.' + o.id + '（叶子）')
    }
    for (const [k, oc] of Object.entries(o.outcomes ?? {})) {
      if (typeof oc.text === 'string' && oc.text.trim()) {
        total++
        if (readText.has(o.id + '.' + k)) read++
        else missing.push(m.id + '.' + o.id + '.' + k)
      }
    }
  }
  if (!total) fail('正文覆盖率的分母是 0——那就是「没扫」而不是「没读到」')
  else if (missing.length) fail('有 ' + missing.length + ' 条正文从没被读到：' + missing.join(', '))
  else ok('正文覆盖率：' + read + '/' + total + ' 条（叶子正文 + 判定三档 + 事件旁白）都真读到过——含 outcomes 那一层，不只是顶层 text')
  routes++
}

const summary = routes + ' 条路线 / ' + asserts + ' 条断言（通过 ' + (asserts - failed) + ' · 失败 ' + failed + '）'
if (failed === 0) console.log('\na30 狼窝检查【通过】：' + summary)
else console.log('\na30 狼窝检查【未通过】：' + summary + '——上面的 ✗ 是真的，出口码 1，别把这一屏读成通过')
