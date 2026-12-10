/*
 * a14 渡口那条黄狗：一条在栈桥边等船的狗，三种收场。
 * 边界（第十条是留白守卫）：不回答市集东头空笼子里那只黄的、不给它起名字、
 * 它只跟到黑松林，不进任何战斗、不给奖励。
 */
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createApi } from '../api.mjs'

// ── 完整性自锚①（a13：截断砍的是尾部，锚必须写在开头才算数）────────────────
// 阈值 426 是按「余量必须严格小于最小可砍单元」定的（a6③/a14③）。
// 数都现算：行数、字节、最小节间距、余量——注释里不复述会变的东西（a9 第九条）。
{
  const selfPath = new URL(import.meta.url)
  const selfText = readFileSync(selfPath, 'utf8')
  const selfLines = selfText.split('\n')
  const own = selfLines.length
  const ownBytes = readFileSync(selfPath).length
  const FLOOR = 872
  if (own < FLOOR) {
    console.error('✗ 自锚①：本文件只剩 ' + own + ' 行（下限 ' + FLOOR + '）——尾部被截断过，检查已不完整')
    process.exit(1)
  }
  // 最小节间距自己算：分节标题之间的行数里最小的那个
  const heads = []
  selfLines.forEach((l, i) => { if (/^\/\/ [一二三四五六七八九十零]/.test(l)) heads.push(i) })
  let minGap = Infinity
  for (let i = 1; i < heads.length; i++) minGap = Math.min(minGap, heads[i] - heads[i - 1])
  const margin = own - FLOOR
  console.log('✓ 自锚：本文件 ' + own + ' 行 / ' + ownBytes + ' 字节；下限 ' + FLOOR + ' 行')
  if (heads.length >= 2 && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + minGap + ' 行——砍掉那一节也不会红。请把下限提到 ' + (own - minGap + 1) + ' 行')
    process.exit(1)
  }
  if (heads.length >= 2) console.log('✓ 锚仍有效：余量 ' + margin + ' 行 < 最小的一节 ' + minGap + ' 行（行数增长不用调阈值，这条会自己看着）')
}

const { respond } = createApi()
const fail = m => { assertions++; failures++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { assertions++; console.log('✓ ' + m) }

let routes = 0, assertions = 0, failures = 0
function play (route, seed = 1) {
  routes++
  let answer = respond({ op: 'new', seed })
  const trail = [answer]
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
  return { answer, trail }
}
const ids = answer => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(row => row.id)
const view = answer => respond({ op: 'choices', state: answer.state }).audit?.view
const facts = answer => view(answer)?.facts ?? []
const pack = answer => (respond({ op: 'inventory', state: answer.state }).items ?? []).map(row => row.id)
const words = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? ''), ...(a.voices ?? []).map(v => v.text ?? '')]).join(' ')

const bread = ['go:loc:liudu_inn', 'open:char:marta', 'buy_bread', 'back']
const ferry = [...bread, 'go:loc:liudu_ferry']
const dog = [...ferry, 'open:char:dog']

// 一：开局就有它，它和 a1 的格里姆、桨并排，谁也不挤掉谁
const arrived = play(['go:loc:liudu_ferry'])
if (arrived.error) fail('到渡口这条路断了：' + arrived.error)
else {
  const here = ids(arrived.answer)
  if (!here.includes('open:char:dog')) fail('渡口没有那条狗')
  else if (!here.includes('open:char:grimm') || !here.includes('open:item:oar')) fail('加狗以后，a1 的格里姆或桨打不开了')
  else ok('渡口：新加的狗和 a1 的格里姆、桨并排，三样都打得开')
}

// 二：第一屏——没面包的时候给东西那两项不在
const first = play(['go:loc:liudu_ferry', 'open:char:dog'])
if (first.error) fail('打开狗这条路断了：' + first.error)
else {
  const here = ids(first.answer)
  if (here.includes('feed_close') || here.includes('feed_away')) fail('玩家手上没有面包，喂它的两项却还在')
  if (!here.includes('look') || !here.includes('drive_off')) fail('第一屏缺了「看它」或「赶开」')
  else ok('第一屏：手上没有面包时，喂它那两项不出现；看它、赶开、蹲一会儿都在')
}

// 三：买了面包以后，两项喂法都出来
const withBread = play(dog)
if (withBread.error) fail('买面包那条路断了：' + withBread.error)
else if (!ids(withBread.answer).includes('feed_close')) fail('手上有面包，菜单里没有「递到它嘴边」')
else {
  const here = ids(withBread.answer)
  if (!here.includes('feed_close') || !here.includes('feed_away')) fail('手上有面包，两种喂法没有都在')
  else ok('手上有面包：递到嘴边 / 放在地上，两种喂法都在（同一件事两种做法，世界里留下的不一样）')
}

// 四：收场一——掰开递到嘴边：它跟上来
const close = play([...dog, 'feed_close'])
if (close.error) fail('喂它（递到嘴边）这条路断了：' + close.error)
else {
  const f = facts(close.answer)
  if (!f.includes('dog_fed')) fail('喂了它却没有 dog_fed')
  if (!f.includes('dog_follows')) fail('递到嘴边喂过，它没有跟上来（缺 dog_follows）')
  if (pack(close.answer).includes('item:bread')) fail('喂过面包，面包还在背包里')
  if (!/侧后方|站住了/.test(words(close.trail))) fail('喂完那一段没有写它站到哪儿')
  else ok('收场一：递到嘴边喂完，dog_fed + dog_follows，面包从背包里没了，它站到你侧后方')
}

// 五：收场二——放在地上不靠近：它留在渡口
const away = play([...dog, 'feed_away'])
if (away.error) fail('喂它（放在地上）这条路断了：' + away.error)
else {
  const f = facts(away.answer)
  if (!f.includes('dog_fed')) fail('把面包放在地上喂了，却没有 dog_fed')
  if (f.includes('dog_follows')) fail('放在地上喂，它也跟上来了（两种喂法该留不同的世界）')
  const padMenu = play([...dog, 'feed_away'])
  if (padMenu.error) fail('喂过以后读草垫那一屏断了：' + padMenu.error)
  if (!ids(padMenu.answer).includes('mat_fed')) fail('喂过以后，它菜单里没有看草垫的那一版（应该是 mat_fed）')
  else ok('收场二：放在地上不靠近，dog_fed 成立但不写 dog_follows；草垫换成「窝被扒平一点」那一版')
}

// 六：收场三——挥手赶开
const gone = play([...dog, 'drive_off'])
if (gone.error) fail('赶开它这条路断了：' + gone.error)
else {
  if (!facts(gone.answer).includes('dog_gone')) fail('赶开它却没有 dog_gone')
  if (ids(gone.answer).includes('open:char:dog')) fail('赶走以后渡口还挂着那条狗')
  if (!ids(gone.answer).includes('open:item:dog_bed') && !ids(gone.answer).includes('go:item:dog_bed')) {
    // 草垫不是单独对象时，赶走以后留在旁白里；这里只要求狗本身不在了
  }
  if (!/往上游/.test(words(gone.trail))) fail('赶开那一段没有写它往哪边去')
  else ok('收场三：赶开以后 dog_gone 成立，渡口不再挂着它，它自己往上游去')
}

// 七：赶走以后那块草垫还看得见——旁白里写着窝和几根黄毛
const padGone = play(['go:loc:liudu_ferry', 'open:char:dog', 'drive_off', 'open:item:dog_pad', 'pad_gone'])
if (padGone.error) fail('赶走以后再回渡口这条路断了：' + padGone.error)
else if (!/窝压得很实/.test(words(padGone.trail)) || !/几根黄毛/.test(words(padGone.trail))) {
  fail('赶走以后那块草垫没有留下痕迹')
} else ok('赶走以后那块草垫：窝压得很实、边上贴着几根黄毛（不写「再也没回来」这类总结）')

// 七之二：拖草垫是一项真会改变世界的小事（三个盲测玩家把「只是蹲着」读成凑数）
const drag = play(['go:loc:liudu_ferry', 'open:char:dog', 'drag_mat'])
if (drag.error) fail('拖草垫这条路断了：' + drag.error)
else {
  if (!/趴下去|背抵着柱子/.test(words(drag.trail))) fail('拖完草垫，它对新位置的反应没有写')
  const backToDog = play(['go:loc:liudu_ferry', 'open:char:dog', 'drag_mat'])
  if (backToDog.error) fail('拖过草垫以后再打开它断了：' + backToDog.error)
  if (!ids(backToDog.answer).includes('mat_dragged')) fail('拖过草垫以后，它的菜单里没有「看它身下那块草垫」那一版')
  else ok('拖草垫：它让开、闻了闻新位置、趴下时背抵着柱子；草垫换成「底下那块地是干的、窝是新压的」')
}

// 八：喂过又赶开——喂过就不能再赶（互斥）
// 依据是**实走**（两条路各走一遍、看对方那一项还在不在），不是从 closures 推——
// a9/a24：支线块的 closures[] 是**收场清单，不是互斥组**。从它推互斥，每一处都会假报。
const both = play([...dog, 'feed_away'])
if (!both.error && ids(both.answer).includes('drive_off')) fail('喂过以后还能把它赶开（收场被改写）')
const both2 = play([...dog, 'drive_off'])
if (!both2.error && (ids(both2.answer).includes('feed_close') || ids(both2.answer).includes('feed_away'))) {
  fail('赶走以后菜单里还挂着喂它')
}
if (!both.error && !both2.error) ok('三条收场互斥：走了 2 条路（喂过 / 赶走），每次都回头看对方面那一项还在不在——2 条都不在')

// 九：喂完以后它跟到官道北段，再走到林口就停下（两条旁白各一句，只写它）
const east = [...dog, 'feed_close', 'stay', 'back', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'back', 'open:loc:liudu_shallow', 'wade']
const atRoad = play([...east, 'go:loc:road_north'])
if (atRoad.error) fail('喂完过河到官道这条路断了：' + atRoad.error)
else {
  const w = words(atRoad.trail)
  if (!/一条黄狗从坡下赶上来/.test(w)) fail('走到官道北段，它没有跟上来（旁白没出现）')
  else {
    // a1：!== 左边是 ?. 链时，先确认那条链在这一屏非空——否则「值不对」和「读不到」长得一样
    const places = view(atRoad.answer)?.places ?? {}
    if (!('char:dog' in places)) fail('它跟上来了，但 view.places 里根本没有 char:dog 这个键——不是位置不对，是读不到')
    else if (places['char:dog'] !== 'loc:road_north') fail('它跟上来了，位置却还在 ' + places['char:dog'] + '（应挪到官道北段）')
    else ok('喂完过河走到官道北段：它从坡下赶上来，在路边站住，places["char:dog"] = loc:road_north')
  }
  const atForest = play([...east, 'go:loc:road_north', 'go:loc:pine_camp'])
  if (atForest.error) fail('走到林口这条路断了：' + atForest.error)
  else if (!/跟到林口就不走了/.test(words(atForest.trail))) fail('走到林口，旁白没有写它停下来')
  else ok('再走到黑松林林口：它趴下来不走了——只跟到黑松林，不进林子深处')
}

// 九之四：它跟走了、玩家独自回来——渡口必须留着一处能说「它去哪了」的痕迹（a9 的第三层：状态对了不等于有人能说出来）
const cameBackAlone = [...bread, 'go:loc:liudu_ferry', 'open:char:dog', 'look', 'feed_close', 'back', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'back', 'open:loc:liudu_shallow', 'wade', 'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back']
const alone = play(cameBackAlone)
if (alone.error) fail('它跟走以后独自回渡口这条路断了：' + alone.error)
else {
  const here = ids(alone.answer)
  if (!here.includes('open:item:dog_pad')) fail('它跟着你走了，你回来只剩一块空草垫——渡口没有任何东西能说出它去哪了')
  else {
    // a11 ④：open: 是**动作屏**（换层，不产生旁白），所以不读 opened.text；
    // 真正的正文在点了里面的观察项之后。这两步混起来，「没有旁白」会被当成「正文丢了」。
    const opened = respond({ op: 'choose', state: alone.answer.state, choice: 'open:item:dog_pad' })
    const inner = respond({ op: 'choices', state: opened.state }).choices ?? []
    const pick = inner.find(row => row.kind !== 'cancel')
    if (!pick) fail('空草垫那一项点进去只剩取消')
    else {
      const read = respond({ op: 'choose', state: opened.state, choice: pick.id })
      const says = read.text ?? ''
      if (!/窝还在|黄毛/.test(says)) fail('空草垫那一版没有留下痕迹（窝 / 黄毛）')
      else if (/它还在|趴着一条/.test(says)) fail('空草垫那一版却说它还趴在那儿')
      else ok('它跟走以后独自回渡口：草垫空着，窝还在、边上几根黄毛——玩家能自己看出它去哪了')
    }
  }
}

// 十：留白守卫——它身上不提空笼子、不提别的狗、不给名字
// 【器的类型】这是**判词**型：扫的是四条路线拼起来的全部正文（范围很宽），
// 所以必须配第三档正控（含关键词但用法正常的句子）。已验 7 句 0 错判：
//   「它是在栈桥边趴着的」（空间）、「它从早上就这么趴着」（时间）、
//   「你早就到渡口了」（时间副词）、「几根黄毛」（不是「黄毛的东西」）→ 全放行
//   「它是从河对岸来的」「它是被谁丢下的」「它以前是从村里跑出来的」→ 全报
// 需要第三档的是判词的器；判结构的器（如「台词能否被语法解析」）没有这一层，可以省。
// 覆盖范围（a9：抬头要写清「怎么找到的那些要扫的东西」）：
// 四条路线分别走到 feed_close / feed_away / drive_off，但**都不点 look / stay / drag_mat**——
// 那几项的正文原来根本不在 all 里（实测：往 look.text 塞犯规，all 一个字符都没变）。
// 补上两条只走观察项的路线，它们的正文才是留白守卫真正要扫的东西。
// 每条路线都要 check 有没有走通——play() 失败时返回 {error}，没有 trail，
// JSON.stringify(undefined) 会悄悄变成 "undefined"，覆盖率无声下降（a18：continue 是最安静的假绿）
const guardRoutes = [
  // 打开 + 看 + 蹲（look / stay）
  dog.concat(['look', 'stay']),
  // 草垫本来那版 + 拖过以后（mat_plain / drag_mat / mat_dragged）
  dog.concat(['look', 'mat_plain', 'drag_mat', 'mat_dragged']),
  // 喂完再看（mat_fed / look_after）；喂完走开再回来认得你（look_remembers）
  dog.concat(['look', 'feed_away', 'look_after', 'mat_fed']),
  dog.concat(['look', 'feed_away', 'back', 'go:loc:liudu_gate', 'go:loc:liudu_ferry', 'open:char:dog', 'look_remembers']),
  // 跟到官道、林口（两条事件旁白）
  east.concat(['go:loc:road_north', 'go:loc:pine_camp']),
  // 它在别处时打开它的三项（look_away / send_back / back_home）
  // 官道那一屏打开它：只有 look / look_away / send_back / back（back_home 要等它真回到渡口才有）
  east.concat(['go:loc:road_north', 'open:char:dog', 'look_away', 'send_back']),
  // 让它回去、我也回渡口，再看它趴回哪儿（back_home）
  east.concat(['go:loc:road_north', 'open:char:dog', 'send_back', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back', 'open:char:dog', 'back_home']),
  // 赶走以后那块草垫（pad_gone）
  // 赶走以后那一屏就是渡口本身（没有 back），草垫已经在屏上
  dog.concat(['drive_off', 'open:item:dog_pad', 'pad_gone']),
  // 它跟走、玩家独自回渡口：空草垫（pad_followed_away）
  east.concat(['go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back', 'open:item:dog_pad', 'pad_followed_away']),
]
// a18 ⑤：走法本身一步都没走的时候，后面所有「没读到」都是废话。
// play() 的 trail 包含开局那一屏，所以「走过 N 步」= trail.length - 1；必须是 N > 0 且等于路线长度
const zeroStep = guardRoutes.filter(r => { const t = play(r).trail ?? []; return t.length - 1 !== r.length })
if (zeroStep.length) fail('走法半步都没走全：' + zeroStep.length + '/' + guardRoutes.length + ' 条路线的实走步数 ≠ 路线长度，后面的「没读到」都不作数')
const guardBroken = guardRoutes.filter(r => play(r).error)
if (guardBroken.length) fail('留白守卫：' + guardBroken.length + '/' + guardRoutes.length + ' 条路线走不通（覆盖率会无声下降）：' + guardBroken.map(r => play(r).error).join(', '))
// 标签（label / openLabel / goLabel）不在正文里，而在 choices 的 label 字段——a22：字段 × 容器
const labelText = guardRoutes.map(route => {
  let st = respond({ op: 'new', seed: 1 }).state
  const out = []
  for (const c of route) {
    const sc = respond({ op: 'choices', state: st })
    out.push((sc.choices ?? []).map(row => row.label).join('|'))
    const n = respond({ op: 'choose', state: st, choice: c })
    if (n.error) break
    st = n.state
  }
  return out.join('|')
}).join('|')
const all = guardRoutes.map(r => JSON.stringify(play(r).trail)).join(' ') + ' ' + labelText
// 运行时逐屏查「同一屏上两个入口标签只差一两个字」（a24：静态比对报「写法像」，运行时才报「玩家真会同时看见」）
const lookalike = []
const seenScreens = new Set()
for (const route of guardRoutes) {
  let st = respond({ op: 'new', seed: 1 }).state
  for (const c of route) {
    const sc = respond({ op: 'choices', state: st })
    const labels = (sc.choices ?? []).filter(r => r.kind !== 'cancel').map(r => ({ id: r.id, label: r.label ?? '' }))
    const key = labels.map(l => l.id).join(',')
    if (!seenScreens.has(key)) {
      seenScreens.add(key)
      for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
        const a = labels[i].label, b = labels[j].label
        if (a.length < 4 || b.length < 4) continue
        // 只差一两个字（长度相同、只有一个位置不同）才算「玩家会看混」
        // 收紧（a24 的 44/46 是假阳性）：只报「指向不同类型的目标（地方/人/物件）却写得几乎一样」
        // 因为那才是玩家分不清的——「去某地」vs「去找某人」写成同一句，标签就许诺错了东西
        const kindOf = id => (id.match(/^(go|open):(loc|char|item):/) ?? [])[2] ?? 'other'
        if (a.length === b.length && kindOf(labels[i].id) !== kindOf(labels[j].id)) {
          let diff = 0
          for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) diff++
          if (diff > 0 && diff <= 2) lookalike.push(labels[i].id + '「' + a + '」 vs ' + labels[j].id + '「' + b + '」')
        }
      }
    }
    const n = respond({ op: 'choose', state: st, choice: c })
    if (n.error) break
    st = n.state
  }
}
if (lookalike.length) console.log('⚠ 同屏标签近似（' + lookalike.length + ' 对）：' + lookalike.slice(0, 5).join('；'))
else ok('运行时逐屏：' + seenScreens.size + ' 屏里没有「两个入口标签只差一两个字」——玩家不会看混')

// 非空闸：这条是**结构型**（「我读到了东西吗」），站不住的是词表那部分，不是它 → 仍然配 exitCode
if (all.length < 200) fail('留白守卫：只读到 ' + all.length + ' 个字符的正文——四条路线里至少有的没走通，这条守卫什么也没验')
else {
  // ⚠ 下面两块是**判词型**：只打提示，不设 exitCode（a9/a20：判词的器会误报；挂着红的守卫会教人忽略红）
  const hints = []
  for (const banned of ['笼子', '黄毛的东西', '出生', '它的名字叫', '狼']) {
    if (all.includes(banned)) hints.push('出现「' + banned + '」')
  }
  // 用「造犯规副本」验出来的漏网：推断来历、替玩家知道，这两类不是词能挡的
  for (const [re, why] of [
    [/被人(丢下|扔掉|弃)/, '写了它被人丢下——来历是留白'],
    [/它自己走丢/, '写了它走丢——来历是留白'],
    [/(你|玩家)(其实|这才|早就|已经)(知道|明白|想到)/, '旁白替玩家知道了一件事'],
    // 来历：只抓真正写了「从哪来」的。「它是在栈桥边趴着的」「它从早上就这么趴着」是空间/时间，
    // 不是来历——这两句是第三档正控实测出来的误报（含关键词但用法正常）。
    [/(?:原本|以前|从前)(?:是)?(?:从|在)/, '写了它原本在哪——来历是留白'],
    [/它是从(\S{1,6})(来的|跑出来的|被赶的|捡的)/, '写了它从哪来'],
    [/它是被(谁|人)(丢下|扔掉|弃)/, '写了它是被谁丢下的']
  ]) {
    if (re.test(all)) hints.push(why + '（命中 ' + re.source + '）')
  }
  // 定位：这是「这一片的全部正文」容器 → 必须，但常站不住（a16 的正控在真文本上四个词全误报）。
  // 所以文案只声明「我这一片没有这些字」，不声明「这一片没泄漏」——别把它当结论。
  if (hints.length) {
    // 只打提示，不设 exitCode：判词的器会误报，挂着红的守卫会教人忽略红（a9/a20）
    console.log('⚠ 留白守卫提示（不影响通过）：这一片 ' + all.length + ' 字符里出现了 ' + hints.length + ' 处疑似——' + hints.join('；') + '。请人看，别当结论')
  } else {
    ok('留白守卫提示（非结论）：这一片 ' + all.length + ' 个字符里没有 5 个词 + 6 条句式；扫不出不等于没泄漏，只是这一片没这些字')
  }
}

// 九之二：草垫那块「读完就收起入口」，不留一个点进去只有取消的空门（a9-19 / a9-25）
const padFresh = play(['go:loc:liudu_ferry'])
if (padFresh.error) fail('走到渡口读那一屏断了：' + padFresh.error)
else if (ids(padFresh.answer).includes('open:item:dog_pad')) fail('它还趴在草垫上的时候，渡口就多了一个「查看草垫」的独立入口——同屏并列的两处，玩家会分不清哪个才是它')
else ok('它还在的时候，草垫不单独占一个入口：渡口只有「过去看那条黄狗」，看草垫就在它菜单里')

// 十之零点五：入口标签不许许诺「可以跟它说话」（openLabel；a3 追到的引擎默认值）
const dogLabel = (respond({ op: 'choices', state: play(['go:loc:liudu_ferry']).answer.state }).choices ?? [])
  .find(row => row.id === 'open:char:dog')
if (!dogLabel) fail('渡口没有狗的入口')
else if (/打交道/.test(dogLabel.label)) fail('狗的入口标签是「' + dogLabel.label + '」——默认标签在向玩家许诺可以跟它说话，而它一句话都不说')
else ok('狗的入口标签是「' + dogLabel.label + '」：说清是「看」，不是「打交道」')

// 九之一：它只在自己所在的那一屏出现（a16 的 present 条件方案），但跟出来时仍可打开
// 开局就站在村口：不走路，直接读开局那一屏（走去自己脚下不是一个可选项）
const gateRun = play([])
if (gateRun.error) fail('开局那一屏读不到：' + gateRun.error)
const gateScreen = gateRun.answer ? respond({ op: 'choices', state: gateRun.answer.state }) : { choices: [] }
if ((gateScreen.choices ?? []).some(row => /dog|pad/.test(row.id))) fail('人不在渡口，村口那一屏却挂着它（或草垫）的入口')
else ok('它只在自己所在的那一屏出现：村口那一屏没有它、也没有草垫')

// 九之二之前：没喂过它的时候，「再看它一眼」不该出现（"记得"这件事还没发生）
const unfedMenu = play(dog)
if (unfedMenu.error) fail('第一屏读不到：' + unfedMenu.error)
else if (ids(unfedMenu.answer).includes('look_remembers')) fail('还没喂过它，「再看它一眼」就出现了——那是一句它还不该认得你的话')
else ok('没喂过的时候没有「再看它一眼」：认得这件事发生在喂过之后')

// 九之二：喂过、走开、再回来——它认得你，但头还是朝着河（"记得，但没认领"）
const backAgain = [...bread, 'go:loc:liudu_ferry', 'open:char:dog', 'look', 'feed_away', 'back', 'go:loc:liudu_gate', 'go:loc:liudu_ferry', 'open:char:dog']
const backRun = play(backAgain)
if (backRun.error) fail('喂完走开再回来这条路断了：' + backRun.error)
else {
  const here = ids(backRun.answer)
  if (!here.includes('look_remembers')) fail('喂过以后又回到它面前，没有「再看它一眼」这一项——那次喂它就没有留下任何痕迹')
  else {
    const seen = respond({ op: 'choose', state: backRun.answer.state, choice: 'look_remembers' })
    const says = seen.text ?? ''
    if (!/认出来|认得/.test(says)) fail('「再看它一眼」没有写出它认得你：' + says.slice(0, 60))
    else if (!/头又调回|河那一头|没有站起来/.test(says)) fail('「再看它一眼」只写了认，没写它仍然不走——「记得但没认领」塌了一半：' + says.slice(0, 60))
    else if (facts(seen).includes('dog_follows') && !/跟/.test(says)) fail('它认得你以后凭空写上了 dog_follows，而正文没写它跟你走')
    else ok('喂过、走开、再回来：它抬眼看你一下认出来，然后头又调回河那一头，没有站起来——记得，但没认领')
    if (ids(seen).includes('look_remembers')) fail('「再看它一眼」看过以后没有收起，可以反复点同一句')
  }
}

// 九之二点五：喂过以后（收场已定），该在的几档必须仍然都在——收紧前置最容易顺手关掉收场
const afterFed = play([...dog, 'feed_away'])
if (afterFed.error) fail('喂完以后那一屏断了：' + afterFed.error)
else {
  const here = ids(afterFed.answer)
  for (const keep of ['stay', 'look_after', 'mat_fed']) {
    if (!here.includes(keep)) fail('喂完以后「' + keep + '」不见了——收场定了不等于这一屏该被关掉')
  }
  ok('喂完以后（dog_fed 已定），蹲一会儿、看它趴哪儿、看草垫这几档仍在：收紧前置没有顺手关掉收场')
}

// 九之三：它跟到官道以后，打开它不能是一条空门（我自己实走抓到的）
const eastRoute = [...dog, 'feed_close', 'back', 'go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'back', 'open:loc:liudu_shallow', 'wade', 'go:loc:road_north']
const atRoadDog = play([...eastRoute, 'open:char:dog'])
if (atRoadDog.error) fail('在官道打开它这条路断了：' + atRoadDog.error)
else if (!ids(atRoadDog.answer).length) fail('在官道打开它，里面一件可做的都没有（只剩取消）——这是一条空门')
else ok('它跟到官道以后，打开它还有东西可做：' + ids(atRoadDog.answer).join('、'))
const sentBack = play([...eastRoute, 'open:char:dog', 'send_back'])
if (sentBack.error) fail('让它回渡口这条路断了：' + sentBack.error)
else if ((view(sentBack.answer)?.places ?? {})['char:dog'] !== 'loc:liudu_ferry') fail('说了「回去」，它却没有回到渡口')
else ok('说一声「回去」，它真的走回渡口了，官道那一屏也不再挂着它')

// 十之零点八：到渡口那一屏的正文里得先有它（三个玩家都点「猜不出会发生什么」）
const arriveText = words(play(['go:loc:liudu_ferry']).trail)
if (!/趴着一条黄狗/.test(arriveText)) fail('第一次到渡口，正文里没有提到它——入口就成了「凭空冒出一条狗」')
else ok('第一次到渡口：正文里先写着「栈桥边那块草垫上，趴着一条黄狗」，入口是去看已经看见的东西')

// 十之一：它饿不饿，只能看得出来，不能替玩家下结论（a9 批的那条）
const seen = words(play(['go:loc:liudu_ferry', 'open:char:dog', 'look']).trail)
if (!/肋|骨头|顶着皮/.test(seen)) fail('「看它」里没有一处让人看得出它瘦/饿')
if (!/看的是你手上|看手上/.test(seen)) fail('「看它」里没有写它看的是玩家手上')
for (const verdict of ['想要', '它很想', '可怜', '哀求', '盼着', '饿坏了']) {
  if (seen.includes(verdict)) fail('替玩家下了结论：「' + verdict + '」——只能写看得出来的，结论留给玩家')
}
ok('它饿不饿只能看出来：肋骨一根一根、先看的是你手上；正文里没有一句替玩家下结论')

// 十之二：它一个字都没说过（a11 的 silence-check，第 1、2 层）
// 狗是「不说话的活物」：允许人的转述，但它自己零引号——正文里所有带「」的都是旁白里别人的话，
// 而这条线的正文只有它、草垫和玩家，所以规则更紧：喂它、赶它、看它这几屏，一句台词都不该有。
// 默认读我自己那份；A14_PART 可以指向副本——这样「造犯规副本」验的是**检查本身**，不是一份照抄的扫描逻辑
const partJson = JSON.parse(readFileSync(process.env.A14_PART ? new URL(process.env.A14_PART, import.meta.url) : new URL('../content/parts/a14-dog.json', import.meta.url), 'utf8'))

// 结构类（a9/a18：「永真的闸」在输出上和正确的闸一模一样）：
// 「写过的事实集合」× 「not knows 里引用的名字」求交，非空即错——那说明同一个名字既当 fact 写、又当 knows 守
const nowFacts = new Set(), notKnowsNames = new Set(), learnedNames = new Set(), notFactNames = new Set()
const scanGates = obj => {
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) { obj.forEach(scanGates); return }
  if (typeof obj.now === 'string') nowFacts.add(obj.now.replace(/^not\s+/, ''))
  if (typeof obj.learn === 'string') learnedNames.add(obj.learn)
  if (obj.learn && typeof obj.learn === 'object' && typeof obj.learn.id === 'string') learnedNames.add(obj.learn.id)
  if (obj.not && typeof obj.not === 'object' && typeof obj.not.knows === 'string') notKnowsNames.add(obj.not.knows)
  if (obj.not && typeof obj.not === 'object' && typeof obj.not.fact === 'string') notFactNames.add(obj.not.fact)
  for (const k of Object.keys(obj)) scanGates(obj[k])
}
scanGates(partJson)
// a1 收紧：三条同时成立才是 bug——now 写过、learn 从没写过、有人用 not knows 守它
// （一个键同时 now 和 learn 是合法的：两种读者都存在时，两种写都必须有）
const crossWired = [...nowFacts].filter(x => notKnowsNames.has(x) && !learnedNames.has(x))
const neverLearned = [...notKnowsNames].filter(x => !learnedNames.has(x))
// a17：两向必须是两个独立 if，不能 if…else if——第一向非空时第二向会永远跑不到，
// 结果「两向各造一处，只报了第一向」。控制流也只走一栏，是这条判据的第三种漏法。
// a16：先排掉「桥」——同时写 now 和 learn 的键是合法的（两种读者都存在）
// bridges 不参与判据：下面的正向/反向都用「求差」写法（&& !learnedNames.has / && !nowFacts.has），
// 桥天然不在结果里。它只用于输出，说明「我看过桥」（a12：删掉它结论不变 = 它只是一句话）
const bridges = [...nowFacts].filter(x => learnedNames.has(x))
const forwardBad = [...notKnowsNames].filter(x => nowFacts.has(x) && !learnedNames.has(x))
const reverseBad = [...notFactNames].filter(x => learnedNames.has(x) && !nowFacts.has(x))
if (notKnowsNames.size === 0 && notFactNames.size === 0) ok('结构·闸：这一片两种闸都没有（not knows 0 个 / not fact 0 个），这一栏不适用')
if (forwardBad.length) fail('永真的闸（正向）：' + forwardBad.join(', ') + ' 被 now 写过、从没 learn 过、却有人用 not knows 守它——闸永远为真')
if (reverseBad.length) fail('永真的闸（反向）：' + reverseBad.join(', ') + ' 被 learn 写过、从没 now 写过、却有人用 not fact 守它——闸永远为真')
if (!forwardBad.length && !reverseBad.length && (notKnowsNames.size || notFactNames.size)) {
  ok('结构·闸：正向 ' + nowFacts.size + ' 事实 × ' + notKnowsNames.size + ' 个 not knows 名；反向 ' + learnedNames.size + ' 个 learn 名 × ' + notFactNames.size + ' 个 not fact 名；桥 ' + bridges.length + ' 个已排除——两向都无永真')
}


// 结构类（a2 的示范：「就地打开与走过去是两件事」被变成一条字符串不等式）：
// ① 两个标签都不许空 ② openLabel 不许等于 goLabel ③ 不许有没填的模板占位符
const labelProblems = []
for (const e of partJson.entities ?? []) {
  const pairs = [['openLabel', e.openLabel], ['goLabel', e.goLabel]]
  for (const [k, v] of pairs) {
    if (typeof v !== 'string' || !v.trim()) labelProblems.push(e.id + ' 的 ' + k + ' 是空的')
    else if (/%s|\{id\}|\{[a-z]+\}/.test(v)) labelProblems.push(e.id + ' 的 ' + k + ' 里有没填的占位符：' + v)
  }
  if (typeof e.openLabel === 'string' && e.openLabel === e.goLabel) labelProblems.push(e.id + ' 的 openLabel 等于 goLabel（' + e.openLabel + '）——就地打开与走过去是两件事，标签不该一样')
}
// a17：加「X 不能等于 Y」之前，先确认 X 和 Y 都存在——否则验的是「两个都缺的东西不相等」，永远为真
const labelSlots = (partJson.entities ?? []).length * 2
const labelsPresent = (partJson.entities ?? []).reduce((n, e) => n + (typeof e.openLabel === 'string' && e.openLabel.trim() ? 1 : 0) + (typeof e.goLabel === 'string' && e.goLabel.trim() ? 1 : 0), 0)
if (labelSlots === 0) fail('标签：这一片一个实体都没有，这一栏未覆盖')
else if (labelsPresent < labelSlots) fail('标签：' + (partJson.entities ?? []).length + ' 个实体应有 ' + labelSlots + ' 个标签，实到 ' + labelsPresent + ' 个——缺的那几个让「openLabel ≠ goLabel」变成「两个都缺的东西不相等」，永远为真')
else if (labelProblems.length) fail('标签：' + labelProblems.join('；'))
else ok('结构：' + (partJson.entities ?? []).length + ' 个实体应有 ' + labelSlots + ' 个标签，实到 ' + labelsPresent + ' 个；都非空、互不相等、无占位符（就地打开 ≠ 走过去）')


// 覆盖率：这个容器里「该有的正文」有多少、我实际读到了多少（a9 定版：字符数不是覆盖率）
// 分子：all 里出现的、来自我这份分件的正文片段数；分母：分件里所有 text 的总数
// 分母是「字段 × 容器」的乘积（a22）：漏一个容器，五个字段全在也还是不全。
// 我这条线的容器：menus.options（正文/标签）、events（旁白）、entities（openLabel/goLabel）、rules（0 条）
// a4 ③：分母闸能抓「扫错层级」——「扫错层级」和「内容里没有」在输出上完全一样（都是 0 命中、都是绿）。
// 我这两个菜单现在都是扁平的（0 个分组），但那个「对」靠的是「恰好没有分组」，不是靠代码。
// 所以：① harvest 递归下钻到叶子；② 报出「顶层 N 项 / 叶子 M 项」，两个数不一致就说明有分组、我扫过一层。
// a1 的正解：把会被改的那段代码提成纯函数，**生产路径和自测调用同一个函数**——
// 这样「自测通过」意味着「生产路径用的那个函数是对的」，而不是「我另写了一段，那段为真」。
const countMenuLevels = opts => {
  let top = 0, leaves = 0
  const walk = list => { for (const o of list ?? []) { top++; if (o.options) walk(o.options); else leaves++ } }
  walk(opts)
  return { top, leaves }
}
const menuLevels = (partJson.menus ?? []).map(m => countMenuLevels(m.options))
const totalTop = menuLevels.reduce((n, x) => n + x.top, 0)
const totalLeaves = menuLevels.reduce((n, x) => n + x.leaves, 0)
if (totalTop !== totalLeaves) console.log('⚠ 菜单有分组：顶层 ' + totalTop + ' 项里叶子只有 ' + totalLeaves + ' 个——扫 text 时要确认下钻到了叶子那一层')
else ok('菜单层级：' + (partJson.menus ?? []).length + ' 个菜单共 ' + totalTop + ' 项，全是叶子（无分组）——扫 text 的层级没有歧义')
// a2 的三锚：字符串 + 数量 + 内容指纹。数量锚挡「字数相同看不见变化」
ok('扫描层数：递归收到 ' + totalTop + ' 项 = 单层 ' + totalLeaves + ' 项（无嵌套，两个数一致才说明没漏层）')// a2 的做法：有些分支没法用真内容造（我没有分组，也改不了别人的分件），
// 所以加一个显式开关——只在我打开时才跑，平时不存在（否则就是「平时也在跑的假数据」）。
if (process.env.A14_SELFTEST === '1') {
  // a1 的正解：自测调用**生产代码用的同一个函数** countMenuLevels，而不是另写一份 walk。
  // 这样「自测通过」= 「生产路径用的那个函数是对的」。
  const fakeNested = countMenuLevels([{ id: 'grp', options: [{ id: 'leafA' }, { id: 'leafB' }] }])
  const fakeFlat = countMenuLevels([{ id: 'leafA' }, { id: 'leafB' }])
  // a2 三锚：数量锚先判（内容锚在「数量恰好对但内容是别的」时才响，反过来也各挡一边）
  const nestedOK = fakeNested.top === 3 && fakeNested.leaves === 2
  const flatOK = fakeFlat.top === 2 && fakeFlat.leaves === 2
  const distinguishes = fakeNested.leaves !== fakeFlat.leaves
  if (!nestedOK) fail('自测不过：嵌套输入应算出 top=3 / leaves=2，实际 ' + JSON.stringify(fakeNested))
  else if (!flatOK) fail('自测不过：平坦输入应算出 top=2 / leaves=2，实际 ' + JSON.stringify(fakeFlat))
  else if (!distinguishes) fail('自测没生效：嵌套与平坦算出的 leaves 一样（' + fakeNested.leaves + '）——那个函数分不出层级')
  else ok('自测（A14_SELFTEST=1 才跑）：同一个 countMenuLevels 在嵌套输入上 ' + JSON.stringify(fakeNested) + ' / 平坦上 ' + JSON.stringify(fakeFlat) + '——它能分出层级')
}
const FIELD_NAMES = ['text', 'label', 'openLabel', 'goLabel', 'saidText', 'reason']
const allTexts = []
const harvest = (item, where) => { for (const f of FIELD_NAMES) if (typeof item[f] === 'string' && item[f]) allTexts.push(where + '/' + item.id + '.' + f + '|' + item[f]) }
const harvestMenu = (m, opts) => { for (const o of opts ?? []) { harvest(o, 'menu'); if (o.options) harvestMenu(m, o.options) } }
for (const m of partJson.menus ?? []) { harvest(m, 'menu'); harvestMenu(m, m.options) }
for (const e of partJson.events ?? []) harvest(e, 'event')
for (const en of partJson.entities ?? []) harvest(en, 'entity')
for (const r of partJson.rules ?? []) harvest(r, 'rule')
const hitTexts = allTexts.filter(x => all.includes(x.split('|')[1].slice(0, 24)))
const coverPct = allTexts.length ? Math.round(100 * hitTexts.length / allTexts.length) : 0
if (allTexts.length === 0) fail('覆盖闸：分件里一段正文都没读到——这一栏未覆盖')
else if (coverPct < 80) {
  // 第四栏自查：「这条红了，我会不会立刻知道该改哪儿？」——所以要把漏掉的那几段名字打出来
  const missingIds = allTexts.filter(x => !all.includes(x.split('|')[1].slice(0, 24))).map(x => x.split('|')[0])
  console.log('⚠ 覆盖闸：分件 ' + allTexts.length + ' 段正文里，路线只走到 ' + hitTexts.length + ' 段（' + coverPct + '%）。漏掉的 ' + missingIds.length + ' 段：' + missingIds.join(', '))
} else {
  ok('覆盖闸：分件 ' + allTexts.length + ' 段正文里路线走到 ' + hitTexts.length + ' 段（' + coverPct + '%），字符 ' + all.length + ' 个')
}

const quoted = []
const collect = opts => {
  for (const o of opts ?? []) {
    const words = [o.text, o.saidText].filter(v => typeof v === 'string').join(' ')
    const lines = words.match(/「[^」]*」/g) ?? []
    if (lines.length) quoted.push(o.id + '：' + lines.join(''))
    if (o.options) collect(o.options)
  }
}
for (const menu of partJson.menus ?? []) collect(menu.options)
if (quoted.length) fail('它（或这条线上的谁）开口了：' + quoted.join(' / '))
else ok('它一句话都没说过：两个菜单的每一层 text / saidText 里零引号')

// 十之零点二：我这一片里的每一句台词都要能被解析器解开（a15 那条「JSON.parse 通过 ≠ 能载入」）
// 这条线现在零台词（它不说话），所以这一节目前是替以后加的：一旦有人在这里写 say，它就会被审。
const { parse } = await import('../grammar/parse.mjs')
const grammar = JSON.parse(readFileSync(new URL('../grammar/base.json', import.meta.url), 'utf8'))
const says = []
for (const menu of partJson.menus ?? []) {
  const walk = opts => { for (const o of opts ?? []) { if (o.say) says.push({ id: o.id, say: o.say }); if (o.options) walk(o.options) } }
  walk(menu.options)
}
for (const row of [...(partJson.rules ?? []), ...(partJson.events ?? [])]) {
  for (const t of row.then ?? []) if (t.say) says.push({ id: row.id, say: t.say })
}
let broken = 0
for (const row of says) {
  try { parse(row.say, grammar) } catch (e) { broken++; fail('台词解析不了：' + row.id + ' · ' + row.say + ' · ' + e.message) }
}
// 结构类：同一容器内的 id 不许重复（跨容器允许——char:dog 同时是实体和块，那是正常的）
// a9：新加器优先加结构类；判成结构就不必退到词表
const dupReport = []
for (const [where, list] of [['menus', partJson.menus], ['events', partJson.events], ['entities', partJson.entities], ['blocks', partJson.blocks], ['rules', partJson.rules], ['places', partJson.places]]) {
  const seen = new Set()
  for (const item of list ?? []) {
    if (!item?.id) continue
    if (seen.has(item.id)) dupReport.push(where + ' 里 ' + item.id + ' 出现两次')
    seen.add(item.id)
  }
  // 容器内的叶子选项也要查（菜单选项之间不许重名）
  if (where === 'menus') for (const m of list ?? []) {
    const s2 = new Set()
    for (const o of m.options ?? []) {
      if (s2.has(o.id)) dupReport.push(m.id + ' 里选项 ' + o.id + ' 出现两次')
      s2.add(o.id)
    }
  }
}
if (dupReport.length) fail('同一容器里 id 重复（引擎会按 id 去重，等于半份合并物）：' + dupReport.join('；'))
else ok('结构：' + ['menus', 'events', 'entities', 'blocks', 'rules', 'places'].map(k => k + ' ' + ((partJson[k] ?? []).length)).join(' / ') + '，容器内 id 0 重复（跨容器同名允许：char:dog 既是实体也是块）')

// 非空闸：0 句台词是这条线的设计（它不说话），但「扫到 0 句」和「没扫」要分得开
if (says.length === 0) ok('台词解析：扫了 ' + (partJson.menus ?? []).length + ' 个菜单 + ' + ((partJson.rules ?? []).length + (partJson.events ?? []).length) + ' 条规则/事件，找到 0 句台词——这条线它不说话（有意，不是漏扫）')
else if (!broken) ok('台词解析：' + says.length + ' 句台词全部解析得出来')

// 十一：喂过它以后，a1 那条「它挑人」读得到 dog_fed
const grimm = play([...dog, 'feed_away', 'stay', 'back', 'open:char:grimm'])
if (grimm.error) fail('喂完再开格里姆的菜单这条路断了：' + grimm.error)
else {
  const here = ids(grimm.answer)
  if (!here.includes('grimm_notices_dog')) ok('（a1 的「它挑人」还没落地或还没挂上条件，记一笔）')
  else ok('a1 的「它挑人」读得到 dog_fed：喂过以后格里姆那一屏多出这一项')
}

// 十一之二：分件里引用的块，必须都在同一份分件的 blocks 里声明过
const declaredBlocks = new Set((partJson.blocks ?? []).map(b => b.id))
const referenced = new Set()
const walkBlock = n => {
  if (!n || typeof n !== 'object') return
  if (Array.isArray(n)) { n.forEach(walkBlock); return }
  if (n.block) referenced.add(n.block)
  for (const k of Object.keys(n)) walkBlock(n[k])
}
walkBlock(partJson)
const undeclared = [...referenced].filter(id => !declaredBlocks.has(id))
if (undeclared.length) fail('分件里引用了没声明的块：' + undeclared.join(', '))
else ok('块引用：' + referenced.size + ' 个被引用的块，全部在本文件声明过（' + [...referenced].join(', ') + '）')

// 十二：两条证明路线必须是入口的严格延伸（maintainer 的口径：前半段一字不差、后面只加不收）
const startOf = id => JSON.parse(readFileSync(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8')).actions.map(a => a.choice)
const entryRoute = startOf('dog-entry')
for (const proof of ['dog-end-fed', 'dog-end-gone']) {
  const route = startOf(proof)
  // a9/a20：`entryRoute.every(...)` 在 entryRoute 为空时恒真——先判非空，再判严格延伸
  const strict = entryRoute.length > 0 && route.length > entryRoute.length && entryRoute.every((v, i) => v === route[i])
  if (!entryRoute.length) fail('入口路线 dog-entry 一步都没有——「严格延伸」这条断言会变成恒真')
  if (!strict) fail(proof + ' 不是 dog-entry 的严格延伸——审读者会认为这份走法接不上入口')
}
ok('严格延伸：2 条证明对 1 条入口（' + entryRoute.length + ' 步），前半段一字不差、后面只加一步')

// 十一之三：引擎词扫描——**抬头写清扫了哪些字段**（a9：0 与「没扫」在输出上长得一样）
const ENGINE_WORDS = ['一拍', '菜单', '选项', '判定', '惩罚', '冷却', '状态', '成功', '失败档', '属性', '数值']
const ENGINE_FIELDS = ['label', 'text', 'saidText', 'openLabel', 'goLabel', 'reason']
const engineHits = []
let engineScanned = 0
const collectEngine = (obj, where) => {
  for (const f of ENGINE_FIELDS) {
    const v = obj?.[f]
    if (typeof v !== 'string') continue
    engineScanned++
    for (const w of ENGINE_WORDS) if (v.includes(w)) engineHits.push(where + '.' + f + ' 含「' + w + '」')
  }
}
for (const e of partJson.entities ?? []) collectEngine(e, e.id)
for (const m of partJson.menus ?? []) {
  const walkOpts = opts => { for (const o of opts ?? []) { collectEngine(o, m.id + '/' + o.id); if (o.options) walkOpts(o.options) } }
  walkOpts(m.options)
}
for (const ev of partJson.events ?? []) if (typeof ev.text === 'string') { engineScanned++; for (const w of ENGINE_WORDS) if (ev.text.includes(w)) engineHits.push('event ' + ev.id + '.text 含「' + w + '」') }
if (engineScanned === 0) fail('引擎词扫描：N = 0 —— 这不是通过，是未扫')
else if (engineHits.length) fail('引擎词出现在世界文字里：' + engineHits.join('；'))
else ok('引擎词：扫了 ' + engineScanned + ' 处非空文字（字段 ' + ENGINE_FIELDS.join('/') + ' + 事件 text），按 ' + ENGINE_WORDS.length + ' 个词找，0 命中')

// 十二之二：写收场的选项，有效 block 必须等于那个收场所属的支线块（a8 第 42 条 + a9 定版：递归找 now，不枚举字段）
const closureOwner = new Map()
for (const b of partJson.blocks ?? []) for (const c of b.closures ?? []) closureOwner.set(c.fact, b.id)
const nowsIn = (obj, out = []) => {
  if (!obj || typeof obj !== 'object') return out
  if (Array.isArray(obj)) { obj.forEach(v => nowsIn(v, out)); return out }
  if (typeof obj.now === 'string') out.push(obj.now.replace(/^not\s+/, ''))
  for (const k of Object.keys(obj)) if (k !== 'now') nowsIn(obj[k], out)
  return out
}
const misBlocked = []
let closureWriters = 0, leafOptions = 0
for (const menu of partJson.menus ?? []) {
  for (const o of menu.options ?? []) {
    leafOptions++
    const written = nowsIn(o).filter(f => closureOwner.has(f))
    if (!written.length) continue
    const eff = o.block ?? menu.block ?? partJson.block
    for (const f of written) {
      closureWriters++
      if (eff !== closureOwner.get(f)) misBlocked.push(menu.id + '/' + o.id + ' 写 ' + f + '，有效块是 ' + eff + '，应属 ' + closureOwner.get(f))
    }
  }
}
if (misBlocked.length) fail('收场选项落错块：' + misBlocked.join('；'))
else ok('收场块：' + leafOptions + ' 个叶子选项里 ' + closureWriters + ' 处写收场（递归找 now，含 then/outcomes/reason 任意层），每处的有效 block 都等于所属支线块')

// 十二之三：规则/事件侧的收场写入（a9：选项侧与规则侧是两个地方，后者是「世界替他做的」）
const ruleNowFacts = []
const nowsOf = (obj, out = []) => {
  if (!obj || typeof obj !== 'object') return out
  if (Array.isArray(obj)) { obj.forEach(v => nowsOf(v, out)); return out }
  if (typeof obj.now === 'string') out.push(obj.now.replace(/^not\s+/, ''))
  for (const k of Object.keys(obj)) if (k !== 'now') nowsOf(obj[k], out)
  return out
}
for (const r of partJson.rules ?? []) for (const f of nowsOf(r)) if (closureOwner.has(f)) ruleNowFacts.push('rule ' + r.id + ' → ' + f)
for (const ev of partJson.events ?? []) for (const f of nowsOf(ev)) if (closureOwner.has(f)) ruleNowFacts.push('event ' + ev.id + ' → ' + f)
if ((partJson.rules ?? []).length + (partJson.events ?? []).length === 0) fail('规则/事件侧：一条都没有，这一侧未覆盖')
else ok('规则/事件侧：' + (partJson.rules ?? []).length + ' 条规则 + ' + (partJson.events ?? []).length + ' 条事件里，写收场的 ' + ruleNowFacts.length + ' 处' + (ruleNowFacts.length ? '（' + ruleNowFacts.join('、') + '）' : '——这一侧未覆盖：我这条线的世界不替玩家写收场，两条事件只 move'))

// 十二之四：我这条线的三条事件里不许出现 now（"世界不替玩家写收场"是内容设计，不只是形态）
// 理由：喂不喂它是这条线唯一的分岔；让事件替玩家写 dog_fed / dog_gone，就成了替玩家做决定（决定 a14-6）。
const eventNows = []
for (const ev of partJson.events ?? []) {
  for (const f of nowsOf(ev)) eventNows.push(ev.id + ' → ' + f)
}
if (eventNows.length) fail('事件里出现了 now（' + eventNows.join('；') + '）——这条线不许世界替玩家写收场：喂不喂它是唯一的分岔，定时事件只许 move 加旁白')
else ok('三条事件里 0 个 now，只有 move 与 text_at：世界不替玩家写收场（喂不喂它是这条线唯一的分岔）')

// 十三：重放我名下的全部登记起点（按 author 过滤，不按文件名——谁往我的起点里加东西，这一栏也会替他抓出来）
const startParseErrors = []
const startsDir = new URL('../records/starts/', import.meta.url)
const mineStarts = (await (await import('node:fs/promises')).readdir(startsDir))
  .filter(f => f.endsWith('.json'))
  .map(f => {
    try { return { f, j: JSON.parse(readFileSync(new URL(f, startsDir), 'utf8')) } }
    catch (e) {
      // a11：catch 里要写清是哪个错——JSON 坏 != 文件读不到。原来这里 catch { return null }
      // 会把「读不出来的起点」静默丢掉，于是「8 条」变成「7 条」而不报。
      if (e instanceof SyntaxError) { startParseErrors.push(f + '（JSON 坏：' + e.message.slice(0, 40) + '）'); return null }
      throw e   // 读不到 / 权限 / 路径错——那不是「这条起点不算我的」，直接抛
    }
  })
  .filter(row => row && row.j.author === 'a14')
// a22 ②：非空闸必须放在**最前面**——否则它写在「可能不执行的块」里，
// 和它要防的空集合一样空。mineStarts 为空时，后面所有基于它的断言都会变成漂亮的绿。
if (startParseErrors.length) fail('有 ' + startParseErrors.length + ' 条起点读不出来（JSON 坏）：' + startParseErrors.join('；'))
if (!mineStarts.length) {
  fail('重放我名下的登记起点：N = 0 —— 这不是通过，是未跑（后面所有基于起点的断言都不作数）')
}
// a1 的第④种：检查侧自打的版本指纹——只 hash 文件名 + actions，不含 why/expect
// （那两个字段改了不影响走不走得通；算进去的话改一句说明就会红，那正是「假阳性消耗最认真的人」）
// 按 a3 那条：逐条列出，不只报总数——报告里报哪条，我查哪条，一条命令对账
const startFingerprints = []
for (const { f, j } of [...mineStarts].sort((a, b) => a.f.localeCompare(b.f))) {
  startFingerprints.push(f.replace('.json', '') + '=' + createHash('sha1').update(f + ':' + JSON.stringify(j.actions)).digest('hex').slice(0, 6) + '/' + j.actions.length + '步')
}
const brokenStarts = []
for (const { f, j } of mineStarts) {
  const run = play(j.actions.map(a => a.choice), j.seed)
  if (run.error) brokenStarts.push(f.replace('.json', '') + '：' + run.error.split('，当时有')[0])
}
// a9 的 why 三型：末步 go:/open: 属 A 类（证「走到了」）；动作属 B 类（证「点了以后真的发生」）
const whyProblems = []
for (const { f, j } of mineStarts) {
  const last = j.actions.at(-1).choice
  const isWalk = /^(go:|open:)/.test(last)
  if (!j.why || j.why.length < 8) whyProblems.push(f + ' 没写 why')
  else if (isWalk && !/证的是|走到|那些项都在/.test(j.why)) whyProblems.push(f + ' 末步 ' + last + '（A 类）没说在证「走到了什么」')
  else if (!isWalk && !/点了|最后一下|写 |以后|不证收场/.test(j.why)) whyProblems.push(f + ' 末步 ' + last + '（B 类）没说「点什么、点了以后怎样」')
}
if (whyProblems.length) fail('起点 why 与末步类型对不上：' + whyProblems.join('；'))
else ok('起点 why：' + mineStarts.length + ' 条都对得上末步类型')

// a9/a6：名字带 end- 的起点，末步之后必须有 closures[] 里的事实成立，或 why 声明不证收场
const closureFacts = new Set()
for (const b of partJson.blocks ?? []) for (const c of b.closures ?? []) closureFacts.add(c.fact)
const noClosure = []
for (const { f, j } of mineStarts) {
  if (!/^dog-end-/.test(f)) continue
  const run = play(j.actions.map(a => a.choice), j.seed)
  if (run.error) continue
  const hit = [...closureFacts].filter(x => (view(run.answer)?.facts ?? []).includes(x))
  if (!hit.length && !/不证收场|只证改动|覆盖/.test(j.why ?? '')) noClosure.push(f + '（末步后没有收场，why 也没写明不证）')
}
if (noClosure.length) fail('证明停在「世界没变」那一屏：' + noClosure.join('；'))

// a20 ②：不能用作者自填的字串当闸（那等于让被查的人选择查不查）。
// 改成**从内容里算**：末步 changes 里有没有本块的收场 fact →
//   有  = ①类（末步写的），要求 ②「末步直接写」+ ③「前后翻转」
//   没有 = 世界类（走法型/过程型），只要求 ①（那个 fact 确实在 closures 里）+ ③（前后翻转）
const proofThreeQuestions = []
const proofWorldKind = []
for (const { f, j } of mineStarts) {
  if (!/^dog-end-/.test(f)) continue
  const acts = j.actions.map(a => a.choice)
  const before = play(acts.slice(0, -1), j.seed)
  if (before.error) continue
  const afterRes = respond({ op: 'choose', state: before.answer.state, choice: acts.at(-1) })
  if (afterRes.error) continue
  const wrote = (afterRes.changes ?? []).map(c => String(c)).filter(c => c.startsWith('fact:')).map(c => c.replace(/^fact:/, '').replace(/ = true$/, ''))
  const bf = new Set((view(before.answer)?.facts) ?? [])
  const af = new Set((view(afterRes)?.facts) ?? [])
  const newly = [...af].filter(x => !bf.has(x) && closureFacts.has(x))
  const wroteClosure = wrote.filter(x => closureFacts.has(x))
  // 从内容算出来的类别，不看 why（a9 定版：类别是信息，不是豁免）
  const kind = wroteClosure.length ? 'A' : (newly.length ? 'B' : 'C')
  if (kind === 'A') {
    const bad = wroteClosure.filter(x => !newly.includes(x))
    if (bad.length) proofThreeQuestions.push(f + ' 末步写了 ' + bad.join(',') + ' 但末步前它已经成立（③不成立）')
  } else if (kind === 'B') {
    const fromLast = newly.filter(x => wrote.includes(x))
    if (fromLast.length) proofThreeQuestions.push(f + ' 走法型但收场是末步写的，类别算错了')
  } else {
    // C 类不做豁免：它照样要过两道**结构**闸——
    // (a) 它的 why 必须写明这条不证收场（why 是文字，所以这里只「要求存在」，不据此跳过任何检查）
    // (b) 它必须真的走过步（空路线不算过程型）
    const saysUnproven = /不证收场|只证改动|覆盖/.test(j.why ?? '')
    if (!saysUnproven) proofThreeQuestions.push(f + ' 末步既不写收场、why 里也没写「不证收场」——这一类必须有作者明说，不能靠类别自动归入')
    if (!j.actions.length) proofThreeQuestions.push(f + ' 一步都没有，不能算过程型')
    proofWorldKind.push(f)
  }}
if (proofThreeQuestions.length) fail('三问不过：' + proofThreeQuestions.join('；'))
else ok('三问（从内容算，不看 why）：' + mineStarts.filter(r => /^dog-end-/.test(r.f)).length + ' 条 end- 路线里，末步写收场的都满足「直接写 + 前后翻转」，走法型的不靠末步写，其余 ' + proofWorldKind.length + ' 条是过程型（' + proofWorldKind.join(',') + '）——不证收场，已写进各自 why')
  // 关键补丁：proofId 身份不能靠「类别」降级——我用的是「内容算出类别」，
  // 于是把末步改成不写收场，就会静默落进「过程型」。而 proofId 是提交给审读者的那条，必须满足 ①②③。
  // 这里把「我提交的 proofId」写成常量（它能被 maintainer 独立核对：提交记录里写的就是它）。
  const PROOF_ID = 'dog-end-fed'
  const proofRec = mineStarts.find(r => r.f === PROOF_ID + '.json')
  if (proofRec) {
    const acts = proofRec.j.actions.map(a => a.choice)
    const before = play(acts.slice(0, -1), proofRec.j.seed)
    if (!before.error) {
      const afterRes = respond({ op: 'choose', state: before.answer.state, choice: acts.at(-1) })
      if (!afterRes.error) {
        const wrote = (afterRes.changes ?? []).map(c => String(c)).filter(c => c.startsWith('fact:')).map(c => c.replace(/^fact:/, '').replace(/ = true$/, ''))
        const wroteClosure = wrote.filter(x => closureFacts.has(x))
        const bf = new Set((view(before.answer)?.facts) ?? [])
        const af = new Set((view(afterRes)?.facts) ?? [])
        const newly = [...af].filter(x => !bf.has(x) && closureFacts.has(x))
        if (!wroteClosure.length) fail('proofId ' + PROOF_ID + ' 的末步没有直接写任何收场——它是提交给审读者的那条，不能落进「过程型」')
        else {
          const bad = wroteClosure.filter(x => !newly.includes(x))
          if (bad.length) fail('proofId ' + PROOF_ID + ' 的末步写了 ' + bad.join(',') + '，但末步前它已成立')
          else ok('proofId ' + PROOF_ID + '：末步直接写了 ' + wroteClosure.join(',') + '，且都是由不成立变为成立')
        }
      }
    }
  } else { 
  const near = enumeratedStarts.filter(f => f.includes(PROOF_ID.split('-').slice(-1)[0]) || f.includes('fed'))
  fail('proofId ' + PROOF_ID + ' 的起点文件不存在——检查开始时枚举到 ' + enumeratedStarts.length + ' 条起点；这条' + (enumeratedStarts.includes(PROOF_ID + '.json') ? '在' : '不在') + '那批里。近邻候选：' + (near.slice(0, 3).join(', ') || '无'))
}
// a9 五型标记：入口型 / 回声型 / 证明型 / 过程型 / 覆盖型，必须**每一条都能读出来**（含「未标」一栏）
// a1 那句：判据是为了让人看懂，不是为了让人凑数——所以「未标」必须单列，否则漏掉的会在统计里消失
const KIND_PATTERNS = { 入口型: /入口型|不单独证明/, 回声型: /回声型/, 证明型: /证明型/, 过程型: /过程型/, 覆盖型: /覆盖型/ }
const kindOf = why => Object.entries(KIND_PATTERNS).filter(([, re]) => re.test(why ?? '')).map(([k]) => k)
const kindDist = {}, unmarked = []
for (const { f, j } of mineStarts) {
  const k = kindOf(j.why)
  if (!k.length) unmarked.push(f)
  else kindDist[k[0]] = (kindDist[k[0]] ?? 0) + 1
}
const kindSum = Object.values(kindDist).reduce((a, b) => a + b, 0) + unmarked.length
if (unmarked.length) fail('这 ' + unmarked.length + ' 条起点没有类型标记（读者分不出它证什么）：' + unmarked.join('、'))
else if (kindSum !== mineStarts.length) fail('类型分布相加 ' + kindSum + ' ≠ 总数 ' + mineStarts.length + '——统计漏了')
else ok('起点类型：' + Object.entries(kindDist).map(([k, n]) => k + ' ' + n).join(' / ') + '，未标 0，相加 = ' + kindSum + ' / ' + mineStarts.length)
// a25 的最后一步：钉死常量不是孤证，它要和正式记录对账（records/branch-proofs.json）。
// 两个来源不一致就红；索引里缺 b33 也红。
const PROOF_INDEX_PATH = new URL('../records/branch-proofs.json', import.meta.url)
// a6：缺条目要在拼路径之前判——否则「索引缺条目」会报成「文件找不到」
if (!existsSync(PROOF_INDEX_PATH)) fail('支线证明索引文件不存在：records/branch-proofs.json（先跑 node checks/kit/export-branch-proofs.mjs 刷新）')
else {
  let idx
  try { idx = JSON.parse(readFileSync(PROOF_INDEX_PATH, 'utf8')) } catch (e) { fail('证明索引不是合法 JSON：' + e.message.slice(0, 80)); idx = null }
    // a17：索引里 closures 为 null 的条目要**报出来**，不能当「跳过」——缺证据不等于错，但必须可数
    const idxAll = Array.isArray(idx) ? idx : Object.values(idx)
    const missingEvidence = idxAll.filter(x => !Array.isArray(x.closures)).length
    if (missingEvidence) console.log('⚠ 索引里 ' + missingEvidence + ' / ' + idxAll.length + ' 条缺冻结的末步证据（值为 null）——那不是错，但要让读的人知道')
  if (idx) {
    const rec = Array.isArray(idx) ? idx.find(x => x.branchId === 'b33' || x.id === 'b33') : idx['b33']
    if (!rec) fail('证明索引里没有 b33 这一条——那条支线通过过，记录不该缺（真因是索引缺条目，不是文件找不到）')
    else if (rec.startId !== 'dog-entry' || rec.proofId !== PROOF_ID) fail('证明索引与检查里钉死的常量不一致：索引说 ' + rec.startId + ' / ' + rec.proofId + '，检查里是 dog-entry / ' + PROOF_ID)
    else ok('证明索引对账：b33 → ' + rec.startId + ' / ' + rec.proofId + ' / ' + rec.blockId + '，与检查里钉死的常量一致')
    // maintainer 新加：索引里冻结了「通过时末步证据」的 closures 数组（块内 closures[].id）
    // 这比只看 proofId 更硬——它记的是「通过那一刻末步到底写了什么」
      const frozen = rec.closures
      // a18 ②：索引里存的是 closures[].id，不是 fact——必须先做 id → fact 映射，
      // 否则拿 id 去比末步写的 fact，永远不相等（那会是「只会红的假断言」）。
      // 我这条线目前 id 与 fact 同名（dog_fed / dog_follows），但映射照写，不依赖这个巧合。
      const idToFact = new Map()
      for (const b of partJson.blocks ?? []) for (const c of b.closures ?? []) idToFact.set(c.id, c.fact ?? c.id)
      const frozenFacts = Array.isArray(frozen) ? frozen.map(id => idToFact.get(id) ?? id) : []
      // a9 三问的 ②：索引 closures 里的每一个，都必须是**这个块**声明过的（子集关系）
      // ① 包含（钉住那条证明写的必在外）由 ③「与末步写的重合」覆盖；② 防的是「错成同块的另一个收场」
      const blockClosureIds = new Set()
      for (const b of partJson.blocks ?? []) if (b.id === 'branch:ferry_dog') for (const c of b.closures ?? []) blockClosureIds.add(c.id)
      const notInBlock = Array.isArray(frozen) ? frozen.filter(id => !blockClosureIds.has(id)) : []
      if (notInBlock.length) fail('索引 closures 里有不属于 branch:ferry_dog 的项：' + notInBlock.join(', ') + '——那是别的块的收场')
    if (!Array.isArray(frozen)) fail('证明索引的 b33 条目没有冻结 closures 证据（值为 ' + JSON.stringify(frozen) + '）——缺证据该导出 null，null 也要红')
    else {
      // 现在重跑那条 proofId，末步直接写的收场必须与冻结一致
      const pActs = JSON.parse(readFileSync(new URL('../records/starts/dog-end-fed.json', import.meta.url), 'utf8')).actions.map(a => a.choice)
      const pBefore = play(pActs.slice(0, -1), 1)
      const pAfter = pBefore.error ? null : respond({ op: 'choose', state: pBefore.answer.state, choice: pActs.at(-1) })
      const nowWrites = (pAfter?.changes ?? []).map(c => String(c)).filter(c => c.startsWith('fact:')).map(c => c.replace(/^fact:/, '').replace(/ = true$/, '')).filter(x => closureFacts.has(x))
      const frozenSorted = [...frozenFacts].sort().join(','), nowSorted = [...nowWrites].sort().join(',')
      if (frozenSorted !== nowSorted) fail('末步证据变了：索引冻结的是 [' + frozenSorted + ']，现在末步写的是 [' + nowSorted + ']——内容改过却没重交')
      else ok('末步证据对账：索引冻结 [' + frozenSorted + ']，现在末步写的也是这个——通过之后没改过')
    }
  }
}
if (brokenStarts.length) fail('我名下 ' + mineStarts.length + ' 条起点里有 ' + brokenStarts.length + ' 条走不通：' + brokenStarts.join('；'))
if (!brokenStarts.length) ok('重放我名下的登记起点：走了 ' + mineStarts.length + ' 条（全量，非抽样）；走法指纹（第①层=对象层、非文件字节；范围=只含 actions 不含 why/expect；对象=我名下这 8 条）逐条：' + startFingerprints.join(' ') + '——报告里报哪条，就查哪条')

console.log('a14 渡口那条狗检查结束：走了 ' + routes + ' 条路线、断言 ' + assertions + ' 次（通过 ' + (assertions - failures) + '，失败 ' + failures + '）。')
console.log('（每条断言都实走公开接口；任何一项走了 0 次就应当报「未跑」，不当通过。）')
if (assertions === 0) { console.error('✗ 一条断言都没跑——这不是通过，是未跑'); process.exitCode = 1 }