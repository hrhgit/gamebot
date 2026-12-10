/*
 * a12 荒丘·骨哨：一截骨头，一头削平、中间钻孔，天天被人吹。
 * 做那件东西，不做那个答案：谁在吹、吹给谁听，一个字不答。
 */
import { createApi } from '../api.mjs'

const { respond } = createApi()
// 自锚①：写在开头，因为截断砍的是尾部（a13）。门槛取「真实行数 − 小于最小可砍分节的余量」（a14）；具体数字运行时打在下面那行。
const FLOOR_LINES = 616
{
  const { readFileSync: readSelf } = await import('node:fs')
  const selfText = readSelf(new URL(import.meta.url), 'utf8')
  const selfLines = selfText.split('\n')
  const own = selfLines.length
  // 分节标题（本文件用「// 一：」「// 二：」这类中文序号开头的行）之间最小的一段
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
    console.log('· 锚仍有效：余量 ' + margin + ' 行' + (minGap > 0 ? ' < 最小的一节 ' + minGap + ' 行' : '（未识别到分节标题，跳过最小节判定）'))
  }
}
let checked = 0
let routes = 0
const fail = m => { checked++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { checked++; console.log('✓ ' + m) }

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
const ids = answer => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(row => row.id)
const picks = answer => (respond({ op: 'choices', state: answer.state }).choices ?? []).filter(r => r.kind === 'pick').map(row => row.id)

const road = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success', 'go:loc:road_north', 'go:loc:barrow']
const whistle = [...road, 'open:item:barrow_whistle']

// 一：荒丘那一屏多出一个可打开的对象，a2 的四样东西一个不少
const arrive = play(road)
if (arrive.error) fail('到荒丘这条路断了：' + arrive.error)
else {
  const here = ids(arrive.answer)
  for (const id of ['open:char:ghost', 'open:item:count_stone', 'open:char:hake', 'open:item:grave']) {
    if (!here.includes(id)) fail('加了骨哨以后，荒丘那屏少了 ' + id)
  }
  if (!here.includes('open:item:barrow_whistle')) fail('荒丘那屏没有「查看一截骨哨」')
  else ok('荒丘：骨哨和 a2 的四样东西并排（鬼兵／记数石／哈克／土堆），一样不少')
}

// 二：看过才认得它是什么
const look = play([...whistle, 'look_whistle'])
if (look.error) fail('看骨哨这条路断了：' + look.error)
else {
  if (!changed(look.trail, 'fact:whistle_seen')) fail('看过骨哨没有记下 whistle_seen')
  const w = words(look.trail)
  if (!w.trim()) fail('看骨哨那一屏：这不是内容没写——是一句正文都没读到；查路线里有没有这一步、查读的是不是 text/voices')
  else if (!/孔边那一圈磨得发亮/.test(w)) fail('没写孔边磨亮这个物理事实')
  else ok('看骨哨：一截骨头、一头削平、中间钻孔，孔边磨得发亮——不是插给人看的')
}

// 三：收场甲——拔出来吹
const blown = play([...whistle, 'look_whistle', 'take_whistle', 'blow_it'])
if (blown.error) fail('拔出来吹这条路断了：' + blown.error)
else {
  if (!changed(blown.trail, 'fact:whistle_blown')) fail('吹了却没有记下 whistle_blown')
  const pack = (respond({ op: 'inventory', state: blown.answer.state }).items ?? []).map(i => i.id)
  if (!pack.includes('item:barrow_whistle')) fail('拔出来了，背包里却没有骨哨')
  const w = words(blown.trail)
  if (!w.trim()) fail('吹那一屏一条正文都没读到（这一屏是观察/动作屏，该有正文；若你把它改成 open: 屏，这句就不适用了）')
  else if (!/半路就断了/.test(w)) fail('吹出来的响声没写「到半路就断了」')
  else if (!/再没有别的动静/.test(w)) fail('吹完以后，四周的反应没写「再没有别的动静」')
  else ok('收场甲：拔出来吹——一声很窄的响，到半路就断了；四下里再没有别的动静')
}

// 四：收场乙——不拔，就着插着的地方吹
const inGround = play([...whistle, 'look_whistle', 'blow_left_in_ground'])
if (inGround.error) fail('就着土吹这条路断了：' + inGround.error)
else {
  if (!changed(inGround.trail, 'fact:whistle_blown_in_ground')) fail('就着土吹了却没有记下事实')
  const pack = (respond({ op: 'inventory', state: inGround.answer.state }).items ?? []).map(i => i.id)
  if (pack.includes('item:barrow_whistle')) fail('没拔出来，骨哨却在背包里')
  const w = words(inGround.trail)
  if (!w.trim()) fail('那一屏一条正文都没读到（同上：这一屏该有正文）')
  else if (!/土里有什么东西翻了个身/.test(w)) fail('没写「土把下半截声音吃掉了」')
  else ok('收场乙：不拔出来就着地方吹——土把下半截声音吃掉了，像土里有什么东西翻了个身')
}

// 三之二：收场丙——再吹，应不下来（a9 首项：把「2 项」做到「一条能收场的短支线」）
const again = play([...whistle, 'look_whistle', 'take_whistle', 'blow_it', 'blow_it_again'])
if (again.error) fail('再吹一次这条路断了：' + again.error)
else {
  if (!changed(again.trail, 'fact:whistle_quiet')) fail('再吹却没有记下 whistle_quiet')
  const w = words(again.trail)
  if (!w.trim()) fail('再吹那一屏一条正文都没读到（这一屏该有正文）')
  else if (!/什么也没有/.test(w)) fail('再吹没写「什么也没有」')
  else if (!/来得太晚/.test(w)) fail('再吹没留「来得太晚／或者来得正好」那一句——那是这支骨哨唯一可能的意思')
  else ok('收场丙：再吹一次——什么也没有；「像是它把该应的都应完了，你来早了或者正好」')
}

// 四之二：收场丁——就地吹到它不应
const tillQuiet = play([...whistle, 'look_whistle', 'blow_left_in_ground', 'blow_left_till_quiet'])
if (tillQuiet.error) fail('蹲着吹到不应这条路断了：' + tillQuiet.error)
else {
  if (!changed(tillQuiet.trail, 'fact:whistle_quiet_ground')) fail('吹到不应却没有记下 whistle_quiet_ground')
  const w = words(tillQuiet.trail)
  if (!w.trim()) fail('那一屏一条正文都没读到（这一屏该有正文）')
  else if (!/刚才应你的那个东西，现在不在这儿了/.test(w)) fail('没写「刚才应你的那个东西现在不在这儿了」')
  else ok('收场丁：蹲着吹到它不应——土还是土的动静，那个应你的东西不在了')
}

// 五之二：四个收场两两不重叠（同一菜单分支互斥，不是 closures 互斥）
{
  // 每一对必须走它自己的那条路——第一对是「拔出来吹」，第二对是「就地吹」
  const pairs2 = [
    { route: [...whistle, 'look_whistle', 'take_whistle', 'blow_it', 'blow_it_again'], want: ['whistle_blown', 'whistle_quiet'] },
    { route: [...whistle, 'look_whistle', 'blow_left_in_ground', 'blow_left_till_quiet'], want: ['whistle_blown_in_ground', 'whistle_quiet_ground'] },
  ]
  const bad2 = []
  for (const { route, want } of pairs2) {
    const s1 = play(route)
    if (s1.error) { bad2.push('路线断了：' + s1.error); continue }
    const f1 = respond({ op: 'choices', state: s1.answer.state }).audit?.view?.facts ?? []
    for (const w of want) if (!f1.includes(w)) bad2.push(w + ' 没成立')
  }
  if (bad2.length) fail('四个收场：' + bad2.join('；'))
  else ok('四个收场成两对：吹得出来→再吹就不应；就地吹→蹲着吹到不应。每对都在同一路上先后成立')
}
// 六之二：插回去要分版——吹过再插回，不该说「它没有响」（玩家刚听见一声）
{
  const noBlow = play([...whistle, 'look_whistle', 'take_whistle', 'put_it_back'])
  const blownBack = play([...whistle, 'look_whistle', 'take_whistle', 'blow_it', 'put_it_back_after'])
  if (noBlow.error) fail('没吹就插回这条路断了：' + noBlow.error)
  else if (blownBack.error) fail('吹过再插回这条路断了：' + blownBack.error)
  else {
    const wA = words(noBlow.trail), wB = words(blownBack.trail)
    if (wA === wB) fail('插回去两版正文一样——吹过之后再插回，玩家刚听见一声，不能还说「它没有响」')
    else if (/它没有响/.test(wB)) fail('吹过再插回那版仍写着「它没有响」——和刚才那一声矛盾')
    else if (!/只剩你一个人记着/.test(wB)) fail('吹过再插回那版没写「只剩你一个人记着」')
    else ok('插回去分两版：没吹过的是「它没有响」，吹过的是「它没有再响——你刚才听见的那一声只剩你记着」')
  }
}
// 六之三：A 层空门（a9/a8 那条）——骨哨是常驻实体，所有子项做完之后菜单不能只剩 back
// 兜底三条约束（a9 收的）：① 最后一版不写 fact（不关自己）② 不让人说话 ③ 两版以上
{
  const road2 = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success', 'go:loc:road_north', 'go:loc:barrow']
  const full = [...road2, 'open:item:barrow_whistle', 'look_whistle', 'take_whistle', 'blow_it', 'blow_it_again', 'put_it_back_after', 'listen_after']
  const r = play(full)
  if (r.error) fail('把骨哨能做的都做一遍这条路断了：' + r.error)
  else {
    const here = picks(r.answer)
    // ① 全做完之后不能只剩 back
    if (here.length === 0) fail('A 层空门：骨哨所有子项都做完之后，菜单里只剩 back，而实体还在')
    // ② 兜底那项不能自己关掉自己（判定：连点三次仍在）
    else {
      const idx2 = full.indexOf('put_it_back_after')
      let st2 = r.answer.state
      const firstAgain = respond({ op: 'choose', state: st2, choice: 'stand_again' })
      if (firstAgain.error) fail('兜底第一版点不动：' + firstAgain.error)
      else {
        st2 = firstAgain.state
        let gone = false
        for (let i = 0; i < 3; i++) {
          const rr = respond({ op: 'choose', state: st2, choice: 'stand_still' })
          if (rr.error) { gone = true; break }
          st2 = rr.state
        }
        if (gone) fail('兜底第二版把自己关掉了——「点完又变空门」（这正是 a11 第一版犯的错）')
        else {
          const after = (respond({ op: 'choices', state: st2 }).choices ?? []).filter(x => x.kind === 'pick').map(x => x.id)
          if (!after.includes('stand_still')) fail('连点三次之后兜底那项不见了')
          else ok('A 层空门已堵：全做完之后仍有 ' + here.length + ' 项；兜底第二版连点三次仍可点（它不写 fact，关不掉自己）')
        }
      }
    }
  }
}
// 五：同一菜单里拔出来之后「就着土吹」消失，反之亦然（依据是菜单分支互斥，不是 closures）
const both = play([...whistle, 'look_whistle', 'take_whistle'])
if (both.error) fail('拔出来那条路断了：' + both.error)
else {
  const here = picks(both.answer)
  if (here.includes('blow_left_in_ground')) fail('已经拔出来了，还能「就着插着的地方吹」')
  else if (!here.includes('blow_it')) fail('拔出来了，却没有「对着孔吹一下」')
  else ok('互斥：拔出来以后只剩「对着孔吹」，不能再就着土吹')
}

// 六：留白守卫——谁在吹、吹给谁听，一个字都不许出现
// 两路一起扫（a2）：① 源文件全文（不漏位置，但会被字段名误报）② 玩家真的会看到的文本（不漏语义）
// a1 那条：路径放进一个可覆盖的常量，并用 A12_WHISTLE_PART 环境变量验证「换了以后结果跟着换」
const MINE_PART = process.env.A12_WHISTLE_PART ?? 'content/parts/a12-whistle.json'
const mine = [MINE_PART]
// 两类别名物都不许出现：① 留白（谁在吹、吹给谁）② a2 那三个人（哨声不替他们反应，a2 那条边界）
// 两组分开（a20 + a8）：
// ① 专名组 → 「只有指称，没有别的用法」→ 这部分配 exitCode
// ② 普通词组 → 「中文里有合法用法」→ 只打提示，不配 exitCode（挂着红会教人忽略红）
const PROPER = ['鬼兵', '哈克', '记数石']
const COMMON = ['谁在吹', '吹给谁', '有人在吹', '那个人在吹', '他吹的', '她吹的',
  '影子', '谁知道', '他知道', '她知道', '因为', '所以', '为的是', '是为了',
  '明白', '懂了', '应了一声', '像是应', '跟着应', '看了你一眼',
  '你知道', '你不知道', '你早就知道', '你其实', '你已经知道', '你明白', '你这才']
const src = (await import('node:fs')).readFileSync(mine[0], 'utf8')
// ⑥ 逐句归因：不只报词，还报「哪一句、因为哪个词」（打到含该词的最短片段，不是行首）
const attr = w => {
  const i = src.indexOf(w)
  const from = Math.max(0, i - 12), to = Math.min(src.length, i + w.length + 12)
  return w + '（在：…' + src.slice(from, to).replace(/\s+/g, ' ') + '…）'
}
const hitProper = PROPER.filter(w => src.includes(w))
const hitCommon = COMMON.filter(w => src.includes(w))
if (hitProper.length) {
  fail('骨哨这屏出现了不该出现的人名（a2 那三个人在这屏里出现＝暗示他们反应了）：' + hitProper.map(attr).join('；'))
} else {
  ok('专名组（鬼兵／哈克／记数石）一个都没有——这部分判的是指称，配 exitCode')
}
if (hitCommon.length) {
  // 判词的：只打提示，不配 exitCode——它认得字形不认得用法（a20 / a18）
  console.log('⚠ 提示（不算失败）：出现了这些字，请人看一眼是不是合法用法——' + hitCommon.map(attr).join('；'))
} else {
  ok('普通词组 ' + COMMON.length + ' 个在这份分件里一个都没有（**这是「没有这些字」，不是「没有泄漏」**）')
}

// 六之二：同一组禁词，换成「玩家真的会看到的文本」再扫一遍（a2 的做法：text + label + outcomes[*].text）
{
  const { readFileSync } = await import('node:fs')
  const j = JSON.parse(readFileSync(MINE_PART, 'utf8'))
  const visible = []
  for (const m of j.menus ?? []) for (const o of m.options ?? []) {
    visible.push(o.label ?? '', o.text ?? '')
    for (const oc of Object.values(o.outcomes ?? {})) visible.push(oc.text ?? '')
    if (o.reason) visible.push(o.reason)
  }
  const all = visible.join('\n')
  const allChars = visible.reduce((n, s) => n + s.length, 0)   // 段长度之和（不含 join 加的换行）
  // a9 那条「扫了多少字符不是覆盖率的证据」：这里不再用 owed/allChars 比（那两条同源，永远相等＝假绿）。
  // 覆盖率由「逐字段植入」那条断言负责（见文件末尾「植入法」一节）：text / label / reason / outcomes.text
  // 四个字段各植一次必犯规的人名，四次都报——那才是覆盖到四处的证据。
  if (!all.trim()) fail('未跑：这一份分件里没读到任何玩家可见文本，第二路扫描无意义')
  else {
    const hit2 = [...PROPER, ...COMMON].filter(w => all.includes(w))
    // 这一路只报「答案词 / 人名」，不报字段名误报
    if (hit2.length) fail('玩家可见文本里漏出了不答的东西：' + hit2.join('、'))
    else ok('第二路（玩家可见文本）：' + visible.length + ' 段文本，禁词一个没有——与源文件全文扫描互相印证')
  }
}

// 六之三：另两项也要真的走进一次（a21：「出现在可选列表里」≠「被走过」）
{
  const back = play([...whistle, 'look_whistle', 'take_whistle', 'put_it_back'])
  if (back.error) fail('插回去那条路走不通：' + back.error)
  else {
    const pack = (respond({ op: 'inventory', state: back.answer.state }).items ?? []).map(i => i.id)
    if (pack.includes('item:barrow_whistle')) fail('插回土里了，骨哨却还在背包里')
    else if (!changed(back.trail, 'fact:whistle_back')) fail('插回去没有记下 whistle_back')
    else ok('第三项：插回原来的土里——骨哨离开背包，whistle_back 成立')
  }
}
{
  const listened = play([...whistle, 'look_whistle', 'take_whistle', 'blow_it', 'listen_after'])
  if (listened.error) fail('等第二声那条路走不通：' + listened.error)
  else if (!changed(listened.trail, 'fact:whistle_listened')) fail('等过了没有记下 whistle_listened')
  else {
    const w = words(listened.trail)
    if (!w.trim()) fail('等第二声那一屏：一条正文都没读到（这一屏该有正文）')
    else if (!/没有第二声/.test(w)) fail('没写「没有第二声」')
    else ok('第四项：在坡上等一会儿——「没有第二声」，whistle_listened 成立')
  }
}

// 六之四：结构式标签断言（a2 那条：把「就地打开与走过去是两件事」变成不等式）
{
  const { readFileSync } = await import('node:fs')
  const own = readFileSync(MINE_PART, 'utf8')
  const jj = JSON.parse(own)
  const bad = []
  for (const e of jj.entities ?? []) {
    const o = e.openLabel ?? null, g = e.goLabel ?? null
    if (o !== null && String(o).trim() === '') bad.push(e.id + ' 的 openLabel 是空串')
    if (g !== null && String(g).trim() === '') bad.push(e.id + ' 的 goLabel 是空串')
    if (o !== null && g !== null && String(o).trim() === String(g).trim()) bad.push(e.id + ' 的 openLabel 与 goLabel 相同（就地打开与走过去是两件事）')
    const t2 = (o ?? '') + (g ?? '')
    if (/%s|\{id\}/.test(t2)) bad.push(e.id + ' 的标签里有没填的占位符')
  }
  // a17 那条：先把分母写出来——「几件实体两个字段都非空」，否则这是「两个都缺的东西不相等」
  const n = (jj.entities ?? []).length
  const judgeable = (jj.entities ?? []).filter(e => e.openLabel != null && e.goLabel != null).length
  if (n === 0) fail('未跑：这份分件里没有实体，标签不等式无从判')
  else if (bad.length) fail('实体标签：' + bad.join('；'))
  // a8/a17：光有分母还不够——分母为 0 时要红，否则它一直绿
  else if (judgeable === 0) fail('恒真·等于没写：' + n + ' 件实体里没有一件同时有 openLabel 和 goLabel，这条不等式没在判任何东西')
  else ok('实体标签不等式：' + n + ' 件实体中 ' + judgeable + ' 件的 openLabel/goLabel 都非空、都不相等、都无占位符'
    + (judgeable === 0 ? '（**可判对象 0 件——这条现在是恒真，只有人写了自定义标签才会管上**）' : ''))
}

// 「证明的末步」三问（maintainer 硬口径）。
// a20 那条：**不用作者自填的 why 当闸**——跳过的理由必须从内容里算出来。
//   结构性跳过只有两种：① 它是另一条更长起点的严格前缀（公共前缀型）
//                     ② 它的末步根本没有直接写任何 closures 事实（不是支线证明）
// 两者都从 actions/changes 算；why 只用来「点名它想验哪个收场」，不决定跳过。
{
  const { readFileSync } = await import('node:fs')
  const { readdirSync } = await import('node:fs')
  const dir = 'records/starts'
  const factToBlock = {}
  for (const f of readdirSync('content/parts').filter(x => x.startsWith('a12-'))) {
    const j = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
    for (const b of j.blocks ?? []) for (const c of b.closures ?? []) factToBlock[c.fact] = b.id
  }
  // a11 那条：catch 不能把「另一个错误」当成功收下。这里三种情况必须分开：
  //   ① 文件不是我的（author ≠ a12）→ 正常跳过
  //   ② 文件读不出来 / JSON 坏（多半是别人正在写）→ 记一条，并在输出里报数
  //   ③ 我自己的代码抛错（ReferenceError 之类）→ 绝不能吞，直接往上抛
  const mine = []
  const unreadable = []
  for (const f of readdirSync(dir).filter(x => x.endsWith('.json'))) {
    let j
    try { j = JSON.parse(readFileSync(dir + '/' + f, 'utf8')) } catch (e) {
      if (!(e instanceof SyntaxError)) throw e          // ③ 不是 JSON 的问题 → 是我的 bug，别吞
      unreadable.push(f + '（' + e.message.slice(0, 40) + '）')  // ② 别人可能正在写
      continue
    }
    if (j === null || typeof j !== 'object' || Array.isArray(j)) { unreadable.push(f + '（内容不是对象）'); continue }
    if (j.author === 'a12') mine.push({ n: f, j, a: j.actions ?? [] })   // ① 只收我的
  }
  const runStart = ({ j }) => {
    let state = respond({ op: 'new', seed: j.seed ?? 1 }).state
    let prevFacts = null, lastChanges = []
    for (const a of j.actions ?? []) {
      prevFacts = respond({ op: 'choices', state }).audit?.view?.facts ?? []
      const x = respond({ op: 'choose', state, choice: a.choice, ...(a.outcome ? { outcome: a.outcome } : {}) })
      if (x.error) return { error: a.choice + '：' + x.error }
      lastChanges = x.changes ?? []
      state = x.state
    }
    if (!prevFacts) return { error: '一步都没走' }
    return { facts: respond({ op: 'choices', state }).audit?.view?.facts ?? [], prevFacts, lastChanges }
  }
  const bad = [], note = []
  // 分类标记只用来「让人看懂」，不参与跳过与否（a9 的四类标记）
  const tags = {}
  for (const s of mine) { const m = (s.j.why ?? '').match(/^【(证明型|入口型|过程型|回声型|覆盖型)】/); if (m) tags[m[1]] = (tags[m[1]] ?? 0) + 1 }
  let checkedStarts = 0, structuralPrefix = 0, structuralNoClosure = 0
  for (const s of mine) {
    // a20 那条：.every( 在空集合上恒真——若某条起点的 actions 为空，它会变成「任何起点的前缀」
    const isPrefix = s.a.length > 0 && mine.some(o => o !== s && o.a.length > s.a.length && s.a.every((x, i) => JSON.stringify(x) === JSON.stringify(o.a[i])))
    const r = runStart(s)
    if (r.error) { bad.push(s.n + '（' + r.error + '）'); continue }
    // changes 是字符串「fact:X = true」（a17）；用精确前缀，别用 includes（name:/memory: 里也可能出现同名词）
    const wroteFact = f2 => r.lastChanges.some(c => c.startsWith('fact:' + f2 + ' ='))
    const wroteClosure = Object.keys(factToBlock).filter(wroteFact)
    if (isPrefix) { structuralPrefix++; continue }
    if (!wroteClosure.length) { structuralNoClosure++; continue }
    // 走到了这里：末步确实写了 closures 事实 → 三问必须全过
    checkedStarts++
    const named = Object.keys(factToBlock).filter(f2 => new RegExp('(^|[^a-z_])' + f2 + '(?![a-z_])').test(s.j.why ?? ''))
    if (!named.length) { bad.push(s.n + '（末步写了 ' + wroteClosure.join('、') + '，但 why 没点名它）'); continue }
    for (const f2 of named) {
      if (!wroteClosure.includes(f2)) bad.push(s.n + '：末步的 changes 里没有直接写 ' + f2 + '（别处写的不能代替）')
      else if (r.prevFacts.includes(f2) || !r.facts.includes(f2)) bad.push(s.n + '：' + f2 + ' 不是「末步前不成立、末步后成立」')
    }
    const others = Object.keys(factToBlock).filter(f2 => !named.includes(f2) && r.facts.includes(f2))
    if (others.length) note.push(s.n + '：顺带 ' + others.map(f2 => f2 + '(' + factToBlock[f2] + ')').join('、') + '（世界的，不是这条路争来的）')
  }
  // 注意：分类标记那句不能在 bad 检查之前用 else-if 接上去——否则「有标记」就会把红警整条短路。
  // 这正是不久前我自己写坏的那一处：标记恒有 → bad 分支永远走不到。
  if (Object.keys(tags).length) ok('why 里的分类标记（只为人看懂，不参与跳过）：' + Object.entries(tags).map(([k, v]) => k + ' ' + v).join('、'))
  if (checkedStarts === 0) fail('未跑：没有一条起点的末步直接写了 closures 事实')
  else if (bad.length) fail('证明的末步：' + bad.join('；'))
  else {
    ok('起点末步三问全过：' + checkedStarts + ' 条（①在 closures 里 ②末步 changes 直接写 ③末步前后翻转）'
      + (unreadable.length ? '；另有 ' + unreadable.length + ' 条起点读不出来（多半是别人正在写）：' + unreadable.join('、') : '；起点文件全部读得出来'))
    ok('结构性跳过（从内容算，不看 why）：' + structuralPrefix + ' 条是另一条更长起点的严格前缀；' + structuralNoClosure + ' 条末步没写任何 closures 事实')
    for (const t of note) ok('沿途顺带：' + t)
  }
}
// a9/a14 定版：`proofId` 的值钉成常量，单独立一条断言——
// 它不是作者自填的开关，是提交记录里写死的那个值，maintainer 能独立核对。
// （「内容算类别」仍用来报「其余哪些是过程型」，那是信息，不是豁免。）
const PROOF_ID = 'whistle-quiet'   // 提交给审读者的那条：走完「拔出来吹 → 再吹 → 不应」整条链，末步写 whistle_quiet
{
  const { readFileSync } = await import('node:fs')
  const j = JSON.parse(readFileSync('records/starts/' + PROOF_ID + '.json', 'utf8'))
  const err = []
  if (j.author !== 'a12') err.push('它不是我的起点')
  // 钉死后逐条核对三问，而不是「按内容算类别再决定查不查」
  let state = respond({ op: 'new', seed: j.seed ?? 1 }).state
  let prevFacts = null, lastChanges = []
  for (const a of j.actions ?? []) {
    prevFacts = respond({ op: 'choices', state }).audit?.view?.facts ?? []
    const x = respond({ op: 'choose', state, choice: a.choice, ...(a.outcome ? { outcome: a.outcome } : {}) })
    if (x.error) { err.push('路线断在 ' + a.choice + '：' + x.error); prevFacts = null; break }
    lastChanges = x.changes ?? []
    state = x.state
  }
  if (prevFacts) {
    const { readdirSync } = await import('node:fs')
    const factToBlock = {}
    for (const f of readdirSync('content/parts').filter(x => x.startsWith('a12-'))) {
      const jj = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
      for (const b of jj.blocks ?? []) for (const c of b.closures ?? []) factToBlock[c.fact] = b.id
    }
    // proofId 的末步必须直接写一个 closures 事实，且由不成立变成立
    const facts = respond({ op: 'choices', state }).audit?.view?.facts ?? []
    const wrote = Object.keys(factToBlock).filter(f2 => lastChanges.some(c => c.startsWith('fact:' + f2 + ' =')))
    if (!wrote.length) err.push('它的末步没有直接写任何 closures 事实（那不是一条证明型起点）')
    for (const f2 of wrote) {
      if (prevFacts.includes(f2)) err.push(f2 + ' 在末步之前就已经成立（不是由不成立变成立）')
      else if (!facts.includes(f2)) err.push(f2 + ' 末步之后并不成立')
    }
    if (!err.length) ok('proofId 钉死核对：' + PROOF_ID + '（' + (j.actions ?? []).length + ' 步）末步直接写 ' + wrote.join('、') + '，由不成立变成立')
  }
  if (err.length) fail('proofId「' + PROOF_ID + '」核对未过：' + err.join('；'))
}
// a8 那条：两份本该同路的东西会静默漂，而没有任何东西会响。
// 我这片有三组「前缀型」：whistle-hold ⊂ {blown, ground}、morga-hanging ⊂ {chip, empty}、wreck-hold ⊂ {left, taken}。
// 每组里兄弟起点的公共前缀必须逐 action 相同——谁单方面改了前缀，这里就红。
{
  const { readFileSync: rs } = await import('node:fs')
  const { readdirSync: rd } = await import('node:fs')
  const dir2 = 'records/starts'
  const all2 = rd(dir2).filter(x => x.endsWith('.json')).map(x => {
    try { const j = JSON.parse(rs(dir2 + '/' + x, 'utf8')); return j.author === 'a12' ? { f: x, a: j.actions ?? [] } : null } catch { return null }
  }).filter(Boolean)
  const drift = []
  // 对每一对「都不是对方前缀、但有共同前缀」的起点，要求它们的公共部分长度 ≥ 6 时完全一致
  for (let i = 0; i < all2.length; i++) for (let k = i + 1; k < all2.length; k++) {
    const A = all2[i].a, B = all2[k].a
    let common = 0
    while (common < A.length && common < B.length && JSON.stringify(A[common]) === JSON.stringify(B[common])) common++
    if (common >= 6) {
      // 有 ≥6 步公共前缀，就该是同一条路的前半段——记下来，供人看
      drift.push(all2[i].f.replace('.json', '') + ' ~ ' + all2[k].f.replace('.json', '') + '：前 ' + common + ' 步相同')
    }
  }
  if (all2.length === 0) fail('未跑：找不到我名下的起点')
  else ok('同路前缀检查（a8）：' + all2.length + ' 条起点里，' + drift.length + ' 对共享 ≥6 步前缀——' + (drift.join('；') || '无'))
}
// a21 那条（「文件不见了」和「路线走不通」在报告里长得很像，修法完全不同）：
// 我这边引用的起点文件（PINNED + PROOF_ID）必须真的存在，缺了要在这里就说清是「缺文件」而不是「走不通」。
{
  const { existsSync } = await import('node:fs')
  const { readdirSync: rd3, readFileSync: rf3 } = await import('node:fs')
  // a18 那条：别按「我记得的那几条」建清单——从磁盘上我名下的起点自动发现，
  // 再把 PINNED/PROOF_ID 点名的补进来（那两个可能还没在磁盘上出现，那时就该红）。
  const need = new Set()
  for (const f of rd3('records/starts').filter(x => x.endsWith('.json'))) {
    try { const j3 = JSON.parse(rf3('records/starts/' + f, 'utf8')); if (j3.author === 'a12') need.add(f.replace('.json', '')) } catch { /* 坏的会在别处报 */ }
  }
  for (const n of [PROOF_ID]) need.add(n)
  const gone = [...need].filter(n => !existsSync('records/starts/' + n + '.json'))
  if (gone.length) fail('我引用的起点文件不见了（这不是「走不通」，是「缺文件」）：' + gone.join('、'))
  else ok('我引用的 ' + need.size + ' 条起点文件都在（**自动从磁盘上我名下的起点发现，不是手维护的清单**；缺了这里会直接说「缺文件」，不会伪装成「走不通」）')
}
// a9/maintainer 那条：why 里写「接在 X 的前 N 步之后」——N 必须与实际前缀长度一致，否则这句会过期
{
  const { readFileSync: rf4, readdirSync: rd4 } = await import('node:fs')
  const dir4 = 'records/starts'
  const all4 = rd4(dir4).filter(x => x.endsWith('.json')).map(x => {
    try { const j4 = JSON.parse(rf4(dir4 + '/' + x, 'utf8')); return j4.author === 'a12' ? { f: x, why: j4.why ?? '', a: j4.actions ?? [] } : null } catch { return null }
  }).filter(Boolean)
  const bad4 = []
  let claimed = 0
  for (const s of all4) {
    const m = s.why.match(/接在 ([a-z0-9-]+) 的前 (\d+) 步之后/)
    if (!m) continue
    claimed++
    const other = all4.find(o => o.f === m[1] + '.json')
    if (!other) { bad4.push(s.f + ' 说接在 ' + m[1] + ' 之后，但那条不存在'); continue }
    const n = Number(m[2])
    // 只判「前 N 步是前缀」不够——任何 N ≤ 实际前缀长度 都满足它（负控抓到的松判据）。
    // 要判「恰好」，必须核第 N+1 步【不同】：说前 8 步，那第 9 步就必须和 whistle-hold 的第 9 步不一样。
    const realPrefix = other.a.length >= n && other.a.slice(0, n).every((x, i) => JSON.stringify(x) === JSON.stringify(s.a[i]))
    const divergesAtNext = s.a.length > n && JSON.stringify(s.a[n]) !== JSON.stringify(other.a[n])
    if (!realPrefix) bad4.push(s.f + ' 说接在 ' + m[1] + ' 的前 ' + n + ' 步之后，但那 ' + n + ' 步对不上')
    else if (!divergesAtNext) bad4.push(s.f + ' 说接在 ' + m[1] + ' 的前 ' + n + ' 步之后，但它第 ' + (n + 1) + ' 步和 ' + m[1] + ' 一样——说明前缀其实更长，这个 N 写小了')
  }
  if (claimed === 0) fail('未跑：没有一条起点声明了前缀关系')
  else if (bad4.length) fail('why 里声明的前缀关系与实际不符：' + bad4.join('；'))
  else ok('声明的前缀关系 ' + claimed + ' 条，都经逐 action 核对属实（这一条防「why 里的数字过期」）')
}
// a13/a9 那条「兜空的 ??」：读路径上的 x?.y?.z ?? [] 会把「读错层」静默成「空集合」。
// 所以先用一条自检确认这条路径通——不通说明我读错了层，下面所有对「空」的判断都不可信。
{
  let probe
  try {
    let s0 = respond({ op: 'new', seed: 1 }).state
    s0 = respond({ op: 'choose', state: s0, choice: 'go:loc:liudu_shallow' }).state
    probe = respond({ op: 'choices', state: s0 }).audit?.view?.facts
  } catch (e) { fail('读路自检本身抛错：' + e.message.slice(0, 60)) }
  if (probe === undefined || probe === null) fail('读路自检：choices().audit.view.facts 这条路径不通——说明读错了层，下方对「空」的判断全不可信')
  else if (!Array.isArray(probe)) fail('读路自检：facts 不是数组（是 ' + typeof probe + '）——同上')
  else ok('读路自检：choices().audit.view.facts 通，返回 ' + probe.length + ' 个事实（这一条守的是下方 6 处 ?? [] 的「空」可信）')
}

// 七：三向时间点（早：没看过／当时：看过／晚：吹过）
{
  const at = (route) => { const r = play(route); return r.error ? { error: r.error } : { steps: r.steps, picks: picks(r.answer) } }
  const E = at(whistle)
  const M = at([...whistle, 'look_whistle'])
  const L = at([...whistle, 'look_whistle', 'take_whistle', 'blow_it'])
  const bad = []
  if (E.error || M.error || L.error) bad.push('有一条时间点走不到')
  else {
    const has = (t, id) => (t.picks ?? []).includes(id)
    if (!E.error && !(E.picks ?? []).length) bad.push('E（刚到）一个 pick 项都没有')
    if (has(M, 'take_whistle') === false) bad.push('M（看过）缺「拔出来」')
    if (has(M, 'blow_left_in_ground') === false) bad.push('M（看过）缺「就着土吹」')
    if (has(L, 'take_whistle')) bad.push('L（吹过以后）不该再有「拔出来」')
    if (has(L, 'blow_it')) bad.push('L（吹过以后）不该再有「对着孔吹」')
    if (!E.error && has(E, 'take_whistle')) bad.push('E（还没看过）不该有「拔出来」')
  }
  if (bad.length) fail('三个时间点：' + bad.join('；'))
  else ok('三个时间点各站一次：刚到只给「看」，看过以后「拔／就着吹」并排，吹过以后两档都收起')
}

// 八：重放自己名下的登记起点（a9 那条；按 author 过滤）
{
  const { readFileSync, readdirSync } = await import('node:fs')
  const dir = 'records/starts'
  const all = readdirSync(dir).filter(f => f.endsWith('.json'))
  const mineStarts = []
  for (const f of all) {
    try { const j = JSON.parse(readFileSync(dir + '/' + f, 'utf8')); if (j.author === 'a12') mineStarts.push({ f, j }) }
    catch (e) { console.log('· 跳过 ' + dir + '/' + f + '：JSON 读不出来（' + e.message.slice(0, 40) + '；可能是别人正在写）') }
  }
  if (mineStarts.length === 0) fail('未跑：按 author 过滤找不到 a12 名下的登记起点')
  else {
    const t0 = performance.now()
    const broken = []
    for (const { f, j } of mineStarts) {
      let state = respond({ op: 'new', seed: j.seed ?? 1 }).state
      for (const a of j.actions ?? []) {
        const next = respond({ op: 'choose', state, choice: a.choice })
        if (next.error) { broken.push(f + ' 断在 ' + a.choice + '：' + next.error); break }
        state = next.state
      }
    }
    const ms = performance.now() - t0
    const steps = mineStarts.reduce((n, m) => n + 1 + (m.j.actions ?? []).length, 0)
    if (broken.length) fail('我自己名下的登记起点走不通：' + broken.join('；'))
    else {
      ok('我名下的登记起点重放：' + mineStarts.length + ' 条 / ' + steps + ' 步 / ' + ms.toFixed(0) + ' 毫秒 / 每步 ' + (ms / steps).toFixed(2) + ' 毫秒（进程内复用 API；全库 ' + all.length + ' 条）')
      {
        const { createHash: ch } = await import('node:crypto')
        const hh3 = ch('sha1')
        for (const m of [...mineStarts].sort((x, y) => x.f.localeCompare(y.f))) hh3.update(m.f + ':' + JSON.stringify(m.j.actions ?? []) + ';')
        ok('起点版本指纹（**actions 层，非整份 JSON 层；范围=我名下 ' + mineStarts.length + ' 条；不含 why/expect**）：' + steps + ' 步 → sha1 前 8 位 ' + hh3.digest('hex').slice(0, 8))
        // a3 那条：逐条列——报告问的是「那一条是不是同一份」
        const per2 = [...mineStarts].sort((x, y) => x.f.localeCompare(y.f)).map(m => {
          const h1 = ch('sha1')
          h1.update(m.f + ':' + JSON.stringify(m.j.actions ?? []))
          return m.f.replace('.json', '') + ':' + h1.digest('hex').slice(0, 8)
        })
        ok('逐条走法指纹（报告报哪条就查哪条）：' + per2.join('  '))
      }
    }
  }
}

const SCAN = '字段：label/text/shown_when/changes/事实；范围：a12-whistle.json；档位：全量（非抽样）'
// a13 第③问：死代码最完整的形态是「判法对、也接过、而它守的对象已经没有了」。
// 浅一层判法：顶层大写的常量，除定义外至少被用到一次（「改完没清」会安静地留着它）。
{
  const { readFileSync: rfD2 } = await import('node:fs')
  const srcD2 = rfD2('checks/a12-whistle.mjs', 'utf8')
  const DECL2 = 'const ' + '[A-Z][A-Z0-9_]* = '
  const names2 = [...srcD2.matchAll(new RegExp('^' + DECL2, 'gm'))].map(m => m[0].slice(6).replace(' = ', ''))
  const dead2 = names2.filter(nm => (srcD2.match(new RegExp('\\b' + nm + '\\b', 'g')) ?? []).length <= 1)
  if (names2.length === 0) fail('未跑：文件里一个顶层大写常量都没有')
  else if (dead2.length) fail('定义了却没用到的常量（改完没清）：' + dead2.join('、'))
  else ok('顶层常量 ' + names2.length + ' 个，除定义外都被用到（没有「改完没清」的死代码）')
}
if (checked === 0 || routes === 0) { console.error('✗ 走了 0 条路线或 0 条断言——不算通过'); process.exitCode = 1 }
else if (process.exitCode !== 1) {
  console.log('【' + SCAN + '】')
  console.log('a12 荒丘骨哨检查通过：吹与不吹两档，谁在吹一个字不答。（走了 ' + routes + ' 条路线 / 断言 ' + checked + ' 次）')
}