/*
 * a12 南边沼泽·巫婆屋：门梁上那串骨头和铜片。
 * 换过的就不还：押一枚铜板换到一小片骨 / 空着手什么也换不到。她只答一句，不给来处。
 */
import { createApi } from '../api.mjs'

const { respond } = createApi()
// 自锚①：写在开头，因为截断砍的是尾部（a13）。门槛取「真实行数 − 小于最小可砍分节的余量」（a14）；具体数字运行时打在下面那行。
const FLOOR_LINES = 630
{
  const { readFileSync: readSelf } = await import('node:fs')
  const selfText = readSelf(new URL(import.meta.url), 'utf8')
  const selfLines = selfText.split('\n')
  const own = selfLines.length
  const marks = []
  selfLines.forEach((l, i) => { if (/^\/\/ [一二三四五六七八九十]/.test(l)) marks.push(i) })
  // a11：一个标题到下一个标题之间、真的有正文的那一段（间隙 ≥ 3 行）——标题紧挨标题的是排版，不是节
  const gaps = marks.map((m, i) => (marks[i + 1] ?? own) - m).filter(g => g >= 3)
  const minGap = gaps.length ? Math.min(...gaps) : 0
  // a1 那条：`-Infinity` 是数字，但不在「行数下限」这个域里——域检查必须显式写出来
  if (!Number.isInteger(FLOOR_LINES) || FLOOR_LINES <= 0) {
    console.error('✗ 自锚①：FLOOR_LINES 不是正整数（' + FLOOR_LINES + '）——它虽然是数字，但不在「行数下限」的合法域里')
    process.exit(1)
  }
  if (!Number.isInteger(minGap) || minGap < 0) {
    console.error('✗ 自锚①：minGap 不是非负整数（' + minGap + '）——同上')
    process.exit(1)
  }

  if (own < FLOOR_LINES) {
    console.error('✗ 自锚①：本文件只剩 ' + own + ' 行（下限 ' + FLOOR_LINES + '）——尾部被截断过，检查已不完整')
    process.exit(1)
  }
  const margin = own - FLOOR_LINES
  // 真删一节实测：少的行数 == minGap（标题间距），所以判据不用留格
  if (minGap > 0 && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' ≥ 最小的一节 ' + minGap + ' 行——请把 FLOOR_LINES 提到 ' + (own - minGap + 1))
    process.exitCode = 1
  } else {
    console.log('· 自锚①：本文件 ' + own + ' 行 / ' + Buffer.byteLength(selfText, 'utf8') + ' 字节；下限 ' + FLOOR_LINES + ' 行')
    console.log('· 锚仍有效：余量 ' + margin + ' 行' + (minGap > 0 ? ' < 最小的一节 ' + minGap + ' 行' : '（未识别到分节标题）'))
  }
}
// 输出抬头写明「扫了什么」：字段／范围／档位（a11 那条：扫过且 0 与 根本没扫，在输出上长得一样）
const SCAN_STATIC = '字段：label/text/reason/shown_when/changes/规则台词；范围：我名下全部分件（磁盘上 a12-*.json 自动发现）；档位：全量（非抽样）'
let checked = 0
let replayMs = 0
const fail = m => { checked++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { checked++; console.log('✓ ' + m) }

let routes = 0
function play (route, seed = 1) {
  routes++
  let answer = respond({ op: 'new', seed })
  const trail = []
  // a18 ⑤：走法本身可能是空的（steps = 0）——那时后面所有「没读到」都是废话
  if (!Array.isArray(route) || route.length === 0) return { trail, error: '这条路一步都没有（空集合）', steps: 0 }
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    if (screen.error) return { trail, error: 'choices：' + screen.error }
    const found = (screen.choices ?? []).find(row => row.id === choice)
    if (!found) return { trail, error: '到不了「' + choice + '」，当时有：' + (screen.choices ?? []).map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail, steps: trail.length }
}
const changed = (trail, key) => trail.some(step => (step.changes ?? []).some(line => line.startsWith(key)))
const rawWords = trail => trail.flatMap(a => [a.text, ...(a.replies ?? []).map(r => r.text), ...(a.voices ?? []).map(v => v.text)])
const words = trail => rawWords(trail).filter(v => typeof v === 'string' && v.trim()).join(' ')
// a9 那条②：先验「读到的东西非空」，再验内容——否则 /re/.test(undefined 兜成空串) 会一直过
const textOf = (trail, name) => {
  const w = words(trail)
  if (!w.trim()) { fail(name + '：这不是内容问题——这一步一条正文都没读到。先问「这一屏该不该有正文」（open: 是动作屏不该有；look_ 才有），再查路线里有没有这一步、读的是不是 text/voices'); return '' }
  return w
}
const ids = answer => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(row => row.id + (row.disabled ? '(灰)' : ''))
const MINE = (respond({ op: 'content' }).menus ?? []).find(row => row.id === 'menu:morga_hanging')
const contentText = id => (MINE?.options ?? []).find(row => row.id === id)?.text ?? ''

const hut = ['go:loc:marsh_edge', 'go:loc:witch_hut']
const bones = [...hut, 'open:item:morga_bones']

// 一：门梁上那串东西在巫婆屋就能打开，和莫尔佳本人并排
const arrive = play(hut)
if (arrive.error) fail('到巫婆屋这条路断了：' + arrive.error)
else {
  const here = ids(arrive.answer)
  if (!here.includes('open:item:morga_bones')) fail('巫婆屋走模式下没有「门梁上那串骨头和铜片」')
  else if (!here.includes('open:char:morga')) fail('加重了东西以后，莫尔佳本人打不开了')
  else ok('巫婆屋：门梁上那串东西和莫尔佳本人并排，两样都打得开')
}

// 二：她只答一句——问骨头，问到「换的人多了」就停
const askBones = play([...bones, 'look_hanging', 'ask_hanging'])
if (askBones.error) fail('问门梁那条断了：' + askBones.error)
else {
  if (!changed(askBones.trail, 'fact:hanging_asked')) fail('问过以后没有记下 hanging_asked')
  if (!changed(askBones.trail, 'thing:hanging_rule')) fail('没有学到「换过的就不还」')
  const wBones = textOf(askBones.trail, '问门梁')
  if (!wBones) { /* 已由 textOf 报过 */ }
  else if (!/只进不出/.test(wBones)) fail('她没有说「我这儿只进不出」')
  if (!/换的人多了/.test(words(askBones.trail))) fail('再问是谁挂的，她没有把话推回去')
  else ok('问门梁：换过的就不还、这儿只进不出；再问是谁挂的，她只说「换的人多了」')
}

// 三：绿烟——她说烟怎么认东西，不给来处
const smoke = play([...bones, 'look_hanging', 'ask_hanging', 'ask_smoke'])
if (smoke.error) fail('问绿烟那条断了：' + smoke.error)
else {
  if (!changed(smoke.trail, 'thing:hanging_smoke')) fail('没有学到烟怎么认东西')
  if (!/烟认东西，不认人/.test(words(smoke.trail))) fail('她没有说「烟认东西，不认人」')
  else ok('问绿烟：烟认东西不认人，往哪边倒她就往哪边收')
}

// 四：互憎只给一句——她怎么看湖那边那个人
const keeper = play([...bones, 'look_hanging', 'ask_hanging', 'ask_keeper'])
if (keeper.error) fail('问湖那边那条断了：' + keeper.error)
else {
  if (!changed(keeper.trail, 'fact:hanging_keeper')) fail('没有记下 hanging_keeper')
  const w = words(keeper.trail)
  if (!/九年了/.test(w)) fail('她没有说九年')
  if (/老鸦|守湖人|静湖/.test(w)) fail('她把那个人指名道姓说出来了（不该）')
  else ok('问湖那边：只说「有个人，九年了，一样东西也没往我这儿挂过」，不指名字')
}

// 五：没先问门梁，绿烟和湖那两句都不出现
const early = play(bones)
if (early.error) fail('到门梁那条断了：' + early.error)
else {
  const here = ids(early.answer)
  if (here.includes('ask_smoke')) fail('还没问门梁，就能问绿烟')
  if (here.includes('ask_keeper')) fail('还没问门梁，就能问湖那边')
  else ok('没先问门梁的时候，绿烟和湖那边两句都不出现（话要一句一句换）')
}

// 五之二：押掉的两枚是真的没有——之后连一张皮子都买不起
const poor = play([...bones, 'look_hanging', 'hang_coin', 'back', 'go:loc:marsh_edge', 'go:loc:liudu_gate',
  'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:pine_camp', 'open:char:tun'])
if (poor.error) fail('押完铜板去见图恩这条路断了：' + poor.error)
else {
  const here = respond({ op: 'choices', state: poor.answer.state }).choices ?? []
  const buy = here.find(row => row.id === 'ask_pelts')
  if (!buy) fail('图恩那儿没有买皮子那一项')
  else if (!buy.disabled) fail('押掉两枚以后还能买得起皮子（代价被稀释了）')
  else ok('押掉那两枚是真的：走到林口，图恩那张两枚的皮子已经买不起了')
}

// 五之三：读完了再回来看，那一屏至少还有一件带正文的事可做（不是空白屏）
const reread = play([...bones, 'look_hanging', 'ask_hanging', 'ask_smoke', 'ask_keeper', 'count_hanging', 'hang_coin', 'look_chip', 'back'])
if (reread.error) fail('读完之后退出再进来这条路断了：' + reread.error)
else {
  const reopened = play([...bones, 'look_hanging', 'ask_hanging', 'ask_smoke', 'ask_keeper', 'count_hanging', 'hang_coin', 'look_chip', 'back', 'open:item:morga_bones'])
  if (reopened.error) fail('再打开门梁那条路断了：' + reopened.error)
  else {
    const here = respond({ op: 'choices', state: reopened.answer.state }).choices ?? []
    const withText = here.filter(row => row.kind === 'pick' && (row.label ?? '') && (contentText(row.id) ?? '').trim().length > 0)
    if (!withText.length) fail('全都读完了以后再打开门梁，只剩取消')
    else ok('全都读过以后再进来：至少还有一件带正文的事可做（数一数那串／站到绳子底下），不是空白屏')
  }
}

// 五之四：第二次进来还有没有新东西（a9-28：判一项死不死，看它第二次点还有没有新东西）
const rereadState = play([...bones, 'look_hanging', 'count_hanging', 'ask_hanging', 'ask_smoke', 'ask_keeper', 'back', 'open:item:morga_bones'])
if (rereadState.error) fail('读完再进来这条路断了：' + rereadState.error)
else {
  const again = respond({ op: 'choices', state: rereadState.answer.state }).choices ?? []
  let fresh = 0
  const tried = []
  const skipped = []
  const allPicks = again.filter(r => r.kind === 'pick')
  for (const row of allPicks) {
    const step = respond({ op: 'choose', state: rereadState.answer.state, choice: row.id })
    if (step.error) { skipped.push(row.id + '（' + step.error + '）'); continue }
    tried.push(row.id + '：' + (step.changes ?? []).length)
    if ((step.changes ?? []).length > 0) fresh++
  }
  if (skipped.length) console.log('· 扫这些项时跳过了 ' + skipped.length + ' 个（点到了会报错的项）：' + skipped.join('、'))
  if (allPicks.length === 0) fail('未跑：这一屏一个 pick 项都没有，无从判')
  else if (fresh === 0) fail('读完再进来，每一项点下去都不改变任何东西（这一屏是死的）：' + tried.join('、'))
  else ok('第二次进来还有新东西：' + tried.join('、'))
}

// 五之五：补了 entities 之后，没有多出「查看一小片骨」这种空入口
const kept = play([...bones, 'look_hanging', 'hang_coin', 'back'])
if (kept.error) fail('拿到骨片后退出菜单这条路断了：' + kept.error)
else {
  const here = respond({ op: 'choices', state: kept.answer.state }).choices ?? []
  const zombie = here.filter(row => /morga_chip/.test(row.id ?? '') || /一小片骨/.test(row.label ?? ''))
  if (zombie.length) fail('拿到骨片以后，走模式里多出一个空入口：' + zombie.map(r => r.id).join(', '))
  else ok('补了 entities 以后没有多出空入口：巫婆屋走模式仍是那三行（人／门梁／去边缘）')
}

// 五之六：两档收场在玩家还不知道规矩时不该先摆出来（先看，才谈换）
const early2 = play(bones)
if (early2.error) fail('到门梁那条断了：' + early2.error)
else {
  const here = respond({ op: 'choices', state: early2.answer.state }).choices ?? []
  if (here.some(r => r.id === 'hang_coin') || here.some(r => r.id === 'hang_empty')) {
    fail('还没看过门梁那串东西，两档收场就已经摆出来了')
  } else ok('还没看过的时候，只有「看」和「数」——换与不换要看过才出现')
}

// 五之七：反过来也要成立——看过门梁之后，两档必须都出得来（不能因为收紧条件把收场关死）
const afterLook = play([...bones, 'look_hanging'])
if (afterLook.error) fail('看过门梁以后这条路断了：' + afterLook.error)
else {
  const here = respond({ op: 'choices', state: afterLook.answer.state }).choices ?? []
  const has = (id) => here.some(r => r.id === id)
  if (!has('hang_coin') || !has('hang_empty')) fail('看过门梁以后，两档收场没有一起出现（收紧条件把收场关死了）')
  else ok('看过门梁以后，押钱与空手两档一起出现——顺序对了，路也没关死')
}

// 五之八：标签是许诺，那一屏就得发生（a9 那条）——带「说／问／告诉」的项，正文里必须真有一句话
const promised = (label, text) => {

  // 我的分件用弯引号 “ ”，不是「」——判据要按实际用字
  return (text.match(/[“「][^”」]*[”」]/g) ?? []).length > 0 || /你没说出口|话到嘴边/.test(text)
}
const talkIds = ['ask_hanging', 'ask_smoke', 'ask_smoke_cold', 'ask_keeper', 'say_chip_back']
const talkRows = (MINE?.options ?? []).filter(o => talkIds.includes(o.id))
if (!talkRows.length) fail('找不到那五个对白类选项（内容清单没读到）')
else {
  const empty = talkRows.filter(o => !promised(o.label ?? '', o.text ?? ''))
  if (empty.length) fail('标签许诺了说话，正文里没有台词：' + empty.map(o => o.id).join(', '))
  else ok('标签是许诺：五条「问她……」，正文里五句都是她说的话（扫了 ' + talkRows.length + ' 条）')
}

// 五之九：三个时间点（a9 定版：早一点／当时／晚一点，不是三条并列断言）
{
  const at = (route) => {
    const r = play(route)
    if (r.error) return { error: r.error }
    // a18 ⑤：「走一段再看现象」的断言，必须先断言「走了多少拍」
    return { steps: r.steps, picks: (respond({ op: 'choices', state: r.answer.state }).choices ?? []).filter(x => x.kind === 'pick').map(x => x.id) }
  }
  const T0 = at(bones)                                        // 早一点：刚到，什么都没做过
  const T1 = at([...bones, 'look_hanging'])                   // 当时：看过那串东西
  const T3 = at([...bones, 'look_hanging', 'ask_hanging', 'hang_coin'])  // 晚一点：押过铜板
  const bad = []
  if (T0.error || T1.error || T3.error) bad.push('有一条时间点走不到：' + (T0.error ?? T1.error ?? T3.error))
  else {
    const has = (t, id) => (t.picks ?? []).includes(id)
    // 早一点：这些后来才该有的，现在都不许在
    for (const id of ['ask_hanging', 'ask_smoke', 'ask_keeper', 'hang_coin', 'hang_empty', 'look_chip', 'say_chip_back'])
      if (has(T0, id)) bad.push('T0（刚到）不该有 ' + id)
    // 当时：看过之后，问和换必须一起长出来
    for (const id of ['ask_hanging', 'hang_coin', 'hang_empty'])
      if (!has(T1, id)) bad.push('T1（看过）缺 ' + id)
    // 晚一点：押过之后，两档收场收起、骨片能看
    for (const id of ['hang_coin', 'hang_empty'])
      if (has(T3, id)) bad.push('T3（押过）不该再有 ' + id)
    for (const id of ['look_chip'])
      if (!has(T3, id)) bad.push('T3（押过）缺 ' + id)
  }
  if (bad.length) fail('三个时间点：' + bad.join('；'))
  else ok('三个时间点各站一次：早一点只给「看／数／站」，看过之后问与换一起长出来，押过之后两档收起、骨片能看')
}

// 五之九之二：三向成对——上一节的细项（保留）
{
  const fresh = play(bones)
  if (fresh.error) fail('到门梁那条断了：' + fresh.error)
  else {
    const here = respond({ op: 'choices', state: fresh.answer.state }).choices ?? []
    const has = (id) => here.some(r => r.id === id)
    // 第三向：还没看过骨片之前，"看手里刚解下来的那一小片骨"不许在
    if (has('look_chip')) fail('还没换到骨片，「看手里刚解下来的那一小片骨」就已经出现了')
    // 第三向：还没押过，两个收场里「解下来的还能不能挂回去」不许在
    else if (has('say_chip_back')) fail('还没换到骨片，「解下来的还能不能挂回去」就已经出现了')
    // 第二向（该在）：刚到那屏必须有「看」这一项，否则整条线没有入口
    else if (!has('look_hanging')) fail('刚到门梁那屏，「看这根绳子上挂着什么」没有出现')
    // 「站到绳子底下」这一项从头到尾都在（唯一无后果的观察项）
    else if (!has('stand_under')) fail('刚到门梁那屏，缺了「站到绳子底下，听那串骨头响」')
    else ok('三向成对：该在的都在（看／站到绳子底下），还不该在的都不在（看骨片／问她能不能挂回去）')
  }
}

// 六：收场一——押两枚铜板，换到一小片骨
const coin = play([...bones, 'look_hanging', 'ask_hanging', 'ask_keeper', 'hang_coin'])
if (coin.error) fail('押铜板那条断了：' + coin.error)
else {
  if (!changed(coin.trail, 'fact:hanging_chip_taken')) fail('押了铜板，没有记下 hanging_chip_taken')
  if (!changed(coin.trail, 'holder:item:morga_chip')) fail('押了铜板，骨头没有到她手上')
  if (!changed(coin.trail, 'number:coins(player)')) fail('押了铜板，钱没有少')
  const pack = (respond({ op: 'inventory', state: coin.answer.state }).items ?? []).map(row => row.id)
  if (!pack.includes('item:morga_chip')) fail('背包里没有这一小片骨')
  const here = ids(coin.answer)
  if (here.includes('hang_empty')) fail('押过铜板，还能再空手站一次（收场被改写）')
  if (!here.includes('look_chip')) fail('换到骨片以后，没有「摊在手心看」')
  else ok('收场一：押两枚铜板换到一小片骨，钱全花光、骨在她手上，空手那条永久收起')
}

// 七：收场二——空着手，什么也没换到，而且她换一种说法
const empty = play([...bones, 'look_hanging', 'ask_hanging', 'hang_empty', 'ask_smoke_cold'])
if (empty.error) fail('空手那条断了：' + empty.error)
else {
  if (!changed(empty.trail, 'fact:hanging_empty')) fail('空手站着没有记下 hanging_empty')
  if (!/没有一样是送的/.test(words(empty.trail))) fail('她没有说「我这儿没有一样是送的」')
  if (/烟认东西，不认人/.test(words(empty.trail))) fail('空手以后她还按原来的说法讲绿烟')
  if (!/烟不是给你看的/.test(words(empty.trail))) fail('空手以后问绿烟，没有换成更冷的说法')
  const pack = (respond({ op: 'inventory', state: empty.answer.state }).items ?? []).map(row => row.id)
  if (pack.includes('item:morga_chip')) fail('空手站着也拿到了骨片（两收场没分开）')
  else ok('收场二：空着手什么也没换到；之后问绿烟，她只说「烟不是给你看的」')
}

// 八：同一菜单里先点「空手」之后，「押铜板」那一项消失，反过来也一样（依据是菜单分支互斥，不是 closures）
const both = play([...bones, 'look_hanging', 'hang_empty'])
if (both.error) fail('空手那条断了：' + both.error)
else if (ids(both.answer).includes('hang_coin')) fail('空手站过以后，还能回头押铜板（收场被改写）')
else ok('两收场互斥：空手站过以后，押铜板那一项永久收起')

// 九：身上没钱的时候，押铜板那一项点不动
// 真正的「没钱」路线：先在林口花两枚买皮子，再绕东路回沼泽到门梁
const broke = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford',
  'wade@success', 'go:loc:road_north', 'go:loc:pine_camp', 'open:char:tun', 'ask_pelts',
  'back', 'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success',
  'go:loc:liudu_gate', 'go:loc:marsh_edge', 'go:loc:witch_hut',
  'open:item:morga_bones', 'look_hanging', 'hang_coin'])
// a14 那条：先分清「被拒绝」和「路线没跑通」——只用 error 有值判「拒绝」，路线断了会被当成拒绝
// a14 那条：先分清「被拒绝」和「路线没跑通」——路线断了 error 也有值，会被当成「拒绝」
if (broke.error === undefined) fail('钱花光了，还是把铜板押出去了')
else if (!changed(broke.trail, 'fact:hanging_seen')) fail('没走到门梁就去点押铜板了——这条路线没跑通：' + broke.error)
else if (!/铜板/.test(broke.error)) fail('路线断在这里，不是「没钱被拒」：' + broke.error)
else ok('钱花光以后，「压两枚铜板」点不动，理由说的是铜板')

// 九之二：骨片换回来以后，能在门梁底下摊开手看
const look = play([...bones, 'look_hanging', 'hang_coin', 'look_chip'])
if (look.error) fail('换到骨片以后看它这条路断了：' + look.error)
else if (!/孔里还卡着/.test(words(look.trail))) fail('骨片摊开看，没有写出孔边和绳头')
else ok('换了骨片以后摊开手看：孔边磨亮，孔里卡着一小截绳头')

// 十：这片骨要有一处用处——老呱看见它
const frog = play([...bones, 'look_hanging', 'hang_coin', 'back', 'go:loc:marsh_edge', 'open:char:frog', 'look_frog'])
if (frog.error) fail('带着骨片去看老呱这条路断了：' + frog.error)
else {
  if (!changed(frog.trail, 'fact:hanging_chip_frog')) fail('老呱没看见这片骨')
  const said = (frog.trail.flatMap(step => step.voices ?? []).map(v => v.text)).filter(v => typeof v === 'string' && v.trim()).join(' ')
  if (!said.trim()) fail('老呱那一拍：这不是内容没写——是一句台词都没读到；查这一拍有没有 voices、查老呱是否在场')
  else if (!/解下来的/.test(said)) fail('老呱看见了骨片，但什么都没说')
  else ok('骨片的回响之一：老呱看见它，「串上解下来的。解下来的，泥就不唱它了」')
}

// 十一：骨片的第二处回响——林口的图恩认得这种骨
const tun = play([...bones, 'look_hanging', 'hang_coin', 'back', 'go:loc:marsh_edge', 'go:loc:liudu_gate',
  'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:pine_camp', 'open:char:tun', 'ask_woods'])
if (tun.error) fail('带着骨片去见图恩这条路断了：' + tun.error)
else {
  if (!changed(tun.trail, 'fact:hanging_chip_tun')) fail('图恩没看见这片骨')
  const said = (tun.trail.flatMap(step => step.voices ?? []).map(v => v.text)).filter(v => typeof v === 'string' && v.trim()).join(' ')
  if (!said.trim()) fail('图恩那一拍：这不是内容没写——是一句台词都没读到；查这一拍有没有 voices、查是否走到了林口')
  else if (!/沼泽那边的/.test(said)) fail('图恩看见了骨片，但没认出来')
  else ok('骨片的回响之二：图恩认得「沼泽那边的，钻孔的，挂过很久」')
}

// 十二：她解下来的东西不接第二回——但那条要先去老呱那儿露过
const giveBack = play([...bones, 'look_hanging', 'hang_coin', 'back', 'go:loc:marsh_edge', 'open:char:frog', 'look_frog',
  'back', 'go:loc:witch_hut', 'open:item:morga_bones', 'say_chip_back'])
if (giveBack.error) fail('回去问能不能挂回去这条路断了：' + giveBack.error)
else if (!/不接第二回/.test(words(giveBack.trail))) fail('她没说解下来的不接第二回')
else ok('解下来的不接第二回：要还，就留给下一个人')

// 十二之二：带着骨片回到她跟前，她自己先开口——三个字，不问不讨
const firstWord = play([...bones, 'look_hanging', 'hang_coin', 'look_chip', 'back', 'open:char:morga', 'watch_beans'])
if (firstWord.error) fail('带着骨片回去见她这条路断了：' + firstWord.error)
else {
  const said = (firstWord.trail.flatMap(step => step.voices ?? []).map(v => v.text)).filter(v => typeof v === 'string' && v.trim()).join(' ')
  if (!changed(firstWord.trail, 'fact:morga_saw_chip_kept')) fail('带着骨片站在她跟前，她没有先开口')
  else if (!said.trim()) fail('带着骨片站在她跟前：这不是内容没写——是一句台词都没读到；查这一拍有没有 voices、查 hanging_chip_seen 是否成立')
  if (!said.trim()) fail('她先开口这条：这不是内容问题——是一句台词都没读到；查这一拍有没有 voices、查 morga_saw_chip_kept 是否成立')
  else if (!/你还拿着/.test(said)) fail('她先开口了，可说的不是「你还拿着」')
  else ok('带着骨片回到门梁底下：她自己先开口「你还拿着」——不问，也不讨')
}
const secondWord = play([...bones, 'look_hanging', 'hang_coin', 'look_chip', 'back', 'open:char:morga', 'watch_beans', 'watch_beans'])
const saidTwice = (secondWord.trail.flatMap(step => step.voices ?? []).map(v => v.text ?? '')).join(' ')
if ((saidTwice.match(/你还拿着/g) ?? []).length > 1) fail('「你还拿着」说了不止一次（该只说一回）')
else ok('这句只说一回：再看她剥豆子，她不再提那三个字')

// 十二之三：顺序——他还没看过手里那片骨，她不该抢先开口
const beforeLook = play([...bones, 'look_hanging', 'hang_coin'])
if (beforeLook.error) fail('押铜板那条断了：' + beforeLook.error)
else {
  const said = JSON.stringify(beforeLook.trail.at(-1).voices ?? [])
  if (/你还拿着/.test(said)) fail('押铜板那一拍她就说了「你还拿着」——玩家还没看到自己换到什么')
  else ok('顺序对：押完铜板那一拍她不出声，先让玩家自己看手里那片骨')
}

// 十三：她把该说的都说了，不该说的一句没有
const all = play([...bones, 'look_hanging', 'ask_hanging', 'ask_smoke', 'ask_keeper', 'hang_coin'])
if (!all.error) {
  const w = words(all.trail)
  const leaks = ['沉船', '骨哨', '上游', '王城', '国王', '戒指']
  const hit = leaks.filter(word => w.includes(word))
  if (hit.length) fail('她嘴里漏出了不该说的东西：' + hit.join('、'))
  else ok('这一屏里没有沉船、骨哨、上游、王城、国王、戒指——留白一个没动')
}

// ── 抬头第三个数字 + 有效 block（a9 定版：递归整棵对象找 now，不枚举字段）──
{
  const { readFileSync } = await import('node:fs')
  // 自动发现我名下所有分件（原来是写死的两个，漏了 whistle —— a9「范围错」那条）
  // 再加第四份时不用改这里；而下面那条「磁盘上几份、检查里几份」会替我说出来
  const { readdirSync: readOwnParts } = await import('node:fs')
  const files = readOwnParts('content/parts').filter(x => x.startsWith('a12-') && x.endsWith('.json')).map(x => 'content/parts/' + x)
  if (files.length === 0) fail('未跑：磁盘上找不到我名下的任何分件')
  const closures = new Map()
  const hits = []   // { fact, where }
  let options = 0
  let nestedOptions = 0   // a4 那条：嵌套层级的分母也要数出来
  let rules = 0
  let topOnlyOptions = 0   // a20 ④：只扫单层的数，与递归数对比
  const collect = (o, ctx, sink) => {
    if (Array.isArray(o)) return o.forEach(x => collect(x, ctx, sink))
    if (o && typeof o === 'object') {
      if (typeof o.now === 'string') sink.push({ fact: o.now.trim(), where: ctx })
      for (const v of Object.values(o)) collect(v, ctx, sink)
    }
  }
  for (const f of files) {
    const j = JSON.parse(readFileSync(f, 'utf8'))
    const fileBlock = j.block ?? null
    for (const b of j.blocks ?? []) for (const c of b.closures ?? []) closures.set(c.fact, b.id)
    // a4 那条：分母要数「所有叶子选项」，不只是顶层——扫错层级和内容里没有，输出上完全一样
    const countOpts = (opts, depth) => {
      for (const o of opts ?? []) {
        options++
        if (depth > 1) nestedOptions++
        countOpts(o.options, depth + 1)
      }
    }
    // a20 ④：两个数都打出来——递归收到 N 处 vs 只扫单层 M 处；不同就说明有嵌套层（那层会不会被漏掉，一眼看得出）
    const countTopOnly = (opts) => { for (const o of opts ?? []) { topOnlyOptions++; collect(o, 'x', []) } }
    for (const m of j.menus ?? []) {
      const menuBlock = m.block ?? fileBlock
      countOpts(m.options, 1)
      countTopOnly(m.options)
      for (const o of m.options ?? []) {
        const block = o.block ?? menuBlock
        const sink = []
        collect(o, m.id + '/' + o.id, sink)
        for (const h of sink) hits.push({ ...h, block })
      }
    }
    for (const rr of j.rules ?? []) {
      rules++
      const sink = []
      collect(rr.then, '规则 ' + rr.id, sink)
      for (const h of sink) hits.push({ ...h, block: rr.block ?? fileBlock })
    }
  }
  if (rules === 0) fail('未跑：这份分件里一条规则都没有，规则侧的分母是 0（不算通过）')
  const closing = hits.filter(h => closures.has(h.fact))
  const wrong = closing.filter(h => closures.get(h.fact) !== h.block)
  if (options === 0 || closing.length === 0) fail('未跑：递归扫了 ' + options + ' 个菜单项 + ' + rules + ' 条规则，写收场的 0 处')
  else if (wrong.length) fail('有效 block 与收场所属块不符：' + wrong.map(h => h.where + ' 写 ' + h.fact + '，块=' + h.block).join('；'))
  else {
    {
      const ruleClosing = closing.filter(h => h.where.startsWith('规则'))
      ok('递归扫了 ' + options + ' 个菜单项（其中嵌套 ' + nestedOptions + ' 个；只扫单层是 ' + topOnlyOptions + ' 个——两个数差 ' + (options - topOnlyOptions) + ' 就是嵌套层数）+ ' + rules + ' 条规则，找到 ' + hits.length + ' 处 now，其中写收场的 ' + closing.length + ' 处（' + closing.map(h => h.fact).join(', ') + '）——全部落在 ' + [...new Set(closing.map(h => h.block))].join('/') + ' 上')
      ok('规则侧这个 0 是什么：' + rules + ' 条规则里写收场事实的 ' + ruleClosing.length + ' 条——我这三条规则写的是过程事实（他看见了／她说过了），不是收场，所以这一侧本来就该是 0')
    }
  }
}

// 实体标签不等式（a2 那条：把「就地打开与走过去是两件事」变成字符串不等式）
{
  const { readFileSync } = await import('node:fs')
  const { readdirSync } = await import('node:fs')
  const parts = readdirSync('content/parts').filter(x => x.startsWith('a12-') && x.endsWith('.json'))
  const bad = []
  let n = 0, missingClosure = 0
  for (const f of parts) {
    const jj = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
    for (const e of jj.entities ?? []) {
      n++
      const o = e.openLabel ?? null, g = e.goLabel ?? null
      if (o !== null && String(o).trim() === '') bad.push(e.id + ' 的 openLabel 是空串')
      if (g !== null && String(g).trim() === '') bad.push(e.id + ' 的 goLabel 是空串')
      if (o !== null && g !== null && String(o).trim() === String(g).trim()) bad.push(e.id + ' 的 openLabel 与 goLabel 相同')
      if (/%s|\{id\}/.test((o ?? '') + (g ?? ''))) bad.push(e.id + ' 的标签里有没填的占位符')
    }
  }
  // a17：分母写出来——「几件的两个字段都非空」，否则是「两个都缺的东西不相等」
  if (n === 0) fail('未跑：我名下分件里一件实体都没有，标签不等式无从判')
  else if (bad.length) fail('实体标签：' + bad.join('；'))
  else {
    let judgeable = 0
    for (const f2 of parts) {
      const jj2 = JSON.parse(readFileSync('content/parts/' + f2, 'utf8'))
      judgeable += (jj2.entities ?? []).filter(e => e.openLabel != null && e.goLabel != null).length
    }
    ok('实体标签不等式：' + n + ' 件实体中 ' + judgeable + ' 件的 openLabel/goLabel 都非空、都不相等、都无占位符'
      + (judgeable === 0 ? '（**可判对象 0 件——这条现在是恒真**）' : ''))
  }
}
// a25 那招：检查里钉死的常量 + records/branch-proofs.json 里那条记录，两者不一致就红。
// 常量不是孤证——它和正式记录对账。
const PINNED = {
  'b30': { startId: 'morga-hanging', proofId: 'morga-chip', blockId: 'branch:morga_hanging' },
  'b31': { startId: 'wreck-hold', proofId: 'wreck-taken', blockId: 'branch:wreck_hold' }
}
{
  const { readFileSync: readIdx } = await import('node:fs')
  const idx = JSON.parse(readIdx('records/branch-proofs.json', 'utf8'))
  const bad = []
  let n = 0
  let missingClosure = 0   // a17：缺证据要报数，不能静默跳过
  for (const [bid, want] of Object.entries(PINNED)) {
    n++
    const got = idx[bid]
    if (!got) { bad.push(bid + ' 在 records/branch-proofs.json 里找不到（索引过期，跑 node checks/kit/export-branch-proofs.mjs）'); continue }
    for (const k of ['startId', 'proofId', 'blockId']) {
      if (got[k] !== want[k]) bad.push(bid + ' 的 ' + k + '：索引是 ' + got[k] + '，检查里钉的是 ' + want[k])
    }
    // 索引里的 closures[] 是块内 closures[].id（maintainer 口径：查状态事实用对应条目的 fact）
    // 「永不为真」的静默通道（a17）：缺证据要报「缺失 N 条」，不是跳过
    if (!Array.isArray(got.closures) || got.closures.length === 0) {
      missingClosure++
      bad.push(bid + ' 的 closures[] 缺失或为空（冻结证据没导出，跑 node checks/kit/export-branch-proofs.mjs）')
      continue
    }
    const jm = JSON.parse(readIdx('content/parts/a12-morga.json', 'utf8'))
    const jw = JSON.parse(readIdx('content/parts/a12-wreck.json', 'utf8'))
    const blockDecl = [...(jm.blocks ?? []), ...(jw.blocks ?? [])].find(b2 => b2.id === want.blockId)
    const declIds = blockDecl?.closures?.map(c => c.id) ?? []
    const idToFact = {}
    for (const c of blockDecl?.closures ?? []) idToFact[c.id] = c.fact ?? c.id
    // ② 子集：每一个都必须是这个块声明过的
    for (const cid of got.closures) if (!declIds.includes(cid)) bad.push(bid + ' 的 closures 里有 ' + cid + '，但它不在 ' + want.blockId + ' 的声明里')
    // ③ 重合：映射成 fact 后，与 proofId 末步直接写的重合
    const wantFacts = got.closures.map(cid => idToFact[cid] ?? cid)
    const pj = JSON.parse(readIdx('records/starts/' + want.proofId + '.json', 'utf8'))
    let state2 = respond({ op: 'new', seed: pj.seed ?? 1 }).state
    let prev2 = null, lastChanges2 = []
    for (const a of pj.actions ?? []) {
      prev2 = respond({ op: 'choices', state: state2 }).audit?.view?.facts ?? []
      const x2 = respond({ op: 'choose', state: state2, choice: a.choice, ...(a.outcome ? { outcome: a.outcome } : {}) })
      if (x2.error) { prev2 = null; break }
      lastChanges2 = x2.changes ?? []
      state2 = x2.state
    }
    if (!prev2) { bad.push(bid + ' 的 proofId「' + want.proofId + '」这条路走不通，无法核对 closures 是否与末步一致')
    } else {
      const wrote2 = wantFacts.filter(f2 => lastChanges2.some(c => c.startsWith('fact:' + f2 + ' =')))
      if (wrote2.length === 0) {
        bad.push(bid + ' 的 closures[' + got.closures.join('/') + ']（映射成 fact：' + wantFacts.join('/') + '）与 proofId「' + want.proofId + '」末步实际写的没有重合（末步写的是 ' + (lastChanges2.filter(c => c.startsWith('fact:')).join('、') || '无') + '）')
      }
    }
  }
  if (bad.length) fail('已通过的支线，证明索引与检查钉死的常量对不上：' + bad.join('；'))
  else ok('证明索引对账（三问全过）：' + n + ' 条已通过支线，startId/proofId/blockId 与检查里钉的一致；'
    + 'closures[] ① 包含（映射成 fact 后与末步写的重合）② 子集（都在各自 blockId 的声明里）③ 无缺失（缺失 ' + missingClosure + ' 条）'
    + '（' + Object.keys(PINNED).map(b => idx[b].closures.join('/')).join('、') + '）')
}
// ── 重放自己名下的登记起点（a9 那条；按 author 过滤，不按文件名）──
{
  const { readFileSync, readdirSync } = await import('node:fs')
  const dir = 'records/starts'
  const all = readdirSync(dir).filter(f => f.endsWith('.json'))
  const mine = []
  for (const f of all) {
    // a11 那条：三种情况必须分开——不是我的 / 读不出来（别人正在写） / 我自己的代码抛错（不能吞）
    let j
    try { j = JSON.parse(readFileSync(dir + '/' + f, 'utf8')) } catch (e) {
      if (!(e instanceof SyntaxError)) throw e
      console.log('· 跳过 ' + dir + '/' + f + '：JSON 坏了（' + e.message.slice(0, 40) + '；可能是别人正在写）')
      continue
    }
    if (j === null || typeof j !== 'object' || Array.isArray(j)) { console.log('· 跳过 ' + dir + '/' + f + '：内容不是对象'); continue }
    if (j.author === 'a12') mine.push({ f, j })
  }
  if (mine.length === 0) fail('未跑：按 author 过滤找不到 a12 名下的登记起点')
  else {
    const t0 = performance.now()
    const broken = []
    for (const { f, j } of mine) {
      let state = respond({ op: 'new', seed: j.seed ?? 1 }).state
      for (const a of j.actions ?? []) {
        const next = respond({ op: 'choose', state, choice: a.choice, ...(a.outcome ? { outcome: a.outcome } : {}) })
        if (next.error) { broken.push(f + ' 断在 ' + ((j.actions ?? []).indexOf(a) + 1) + ' / ' + (j.actions ?? []).length + ' 步（' + a.choice + '）：' + next.error); break }
        state = next.state
      }
    }
    // 这里的 mine.length === 0 已在上面那个 else 判过，恒假——删掉（第四类：写了也不改变结果）
    if (broken.length) fail('我自己名下的登记起点走不通：' + broken.join('；'))
    else {
      replayMs = performance.now() - t0
      const steps = mine.reduce((n, m) => n + 1 + (m.j.actions ?? []).length, 0)
      ok('我名下的登记起点重放：' + mine.length + ' 条 / ' + steps + ' 步 / ' + replayMs.toFixed(0) + ' 毫秒 / 每步 ' + (replayMs / steps).toFixed(2) + ' 毫秒（进程内复用 API；全库 ' + all.length + ' 条）')
      // a1 那条：报错缺「哪一版」。只 hash 文件名 + actions，不含 why/expect——
      // 那两个字段改了不影响走不走得通，算进去的话改一句说明就会红（假阳性消耗最认真的人）。
      {
        const { createHash } = await import('node:crypto')
        const hh = createHash('sha1')
        for (const m of [...mine].sort((x, y) => x.f.localeCompare(y.f))) hh.update(m.f + ':' + JSON.stringify(m.j.actions ?? []) + ';')
        ok('起点版本指纹（**actions 层，非整份 JSON 层；范围=我名下 ' + mine.length + ' 条；不含 why/expect**）：' + steps + ' 步 → sha1 前 8 位 ' + hh.digest('hex').slice(0, 8))
        // a3 那条：总数指纹只答「整批是不是同一份」；报告问的是「那一条是不是同一份」→ 逐条列
        const per = [...mine].sort((x, y) => x.f.localeCompare(y.f)).map(m => {
          const h1 = createHash('sha1')
          h1.update(m.f + ':' + JSON.stringify(m.j.actions ?? []))
          return m.f.replace('.json', '') + ':' + h1.digest('hex').slice(0, 8)
        })
        ok('逐条走法指纹（报告报哪条就查哪条；对不上=版本不同，指纹同而结果不同=世界不同）：' + per.join('  '))
      }
    }
  }
}

// a13 第③问：死代码最完整的形态是「判法对、也接过、而它守的对象已经没有了」。
// 浅一层判法：顶层大写的常量，除定义外至少被用到一次（「改完没清」会安静地留着它）。
{
  const { readFileSync: rfD2 } = await import('node:fs')
  const srcD2 = rfD2('checks/a12-morga.mjs', 'utf8')
  const DECL2 = 'const ' + '[A-Z][A-Z0-9_]* = '
  const names2 = [...srcD2.matchAll(new RegExp('^' + DECL2, 'gm'))].map(m => m[0].slice(6).replace(' = ', ''))
  const dead2 = names2.filter(nm => (srcD2.match(new RegExp('\\b' + nm + '\\b', 'g')) ?? []).length <= 1)
  if (names2.length === 0) fail('未跑：文件里一个顶层大写常量都没有')
  else if (dead2.length) fail('定义了却没用到的常量（改完没清）：' + dead2.join('、'))
  else ok('顶层常量 ' + names2.length + ' 个，除定义外都被用到（没有「改完没清」的死代码）')
}
if (checked === 0 || routes === 0) { console.error('✗ 走了 0 条路线或 0 条断言——不算通过，要显式报未跑'); process.exitCode = 1 }
else if (process.exitCode !== 1) {
  console.log('【' + SCAN_STATIC + '】')
  console.log('a12 门梁上的那串东西检查通过：两个收场用「换」分开，她只答一句。（走了 ' + routes + ' 条路线 / 断言 ' + checked + ' 次）')
}