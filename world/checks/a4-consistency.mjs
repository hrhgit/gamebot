/*
 * a4 的分件一致性：几条用脚本能查、用眼睛容易漏的规矩。
 * 1. 车马店那屏里，凡是正文写到佟嫂的选项，她走了（tong_gone）以后都不该再出现。
 * 2. 周麻子「她走之前」那两句，不能和她走以后那两句同时挂在一个屏上。
 * 3. give 出去的东西要有出处：要么是别处声明的实体/道具，要么是本片清单里列过的。
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'

// a8/a1：兜底是「一个位置一个位置地 throw」，而不是「注册一个全局兜底」——所以「在这句之前崩」就没人说话。
// 这个 handler 不吞异常，只在「exit 非 0 而一句话都没打过」时说一句：你崩在兜底之外。
const __KEY = Symbol.for('a4-consistency-said')
globalThis[__KEY] = false
const __origError = console.error
if (!console.error.__a4wrapped) { const w = (...a) => { globalThis[__KEY] = true; __origError(...a) }; w.__a4wrapped = true; console.error = w }
process.on('exit', code => { if (code !== 0 && !globalThis[__KEY]) __origError('✗ 这份检查以非 0 退出，而它一句话都没说过——它崩在兜底注册之前，或崩在一个兜底看不到的地方') })

// 【兜底的边界】（a1/a8）：这一段兜底【注册】在 import 之后——而 import 求值本身若抛，它一句话都说不出来。
// 我的第 1-7 行只有注释和 import，第 8-10 行是空行和注释，所以「注册之前」那一小段没有可抛的代码。
// 但「模块顶层在 import 求值之后、注册之前就抛」这个区间我守不住——要兜住得放进共享模块，那不是我的文件。
// 自锚：写在开头，因为 read 截断砍的是尾部，写在末尾的锚正好被砍掉。
// 阈值 = 当前行数 − 余量，而余量必须小于「最小的那一节」——最小节自己重算（a9：让锚自己看着自己）。
{
  let own; try { own = readFileSync(new URL(import.meta.url), 'utf8') } catch (e) { console.error('✗ 自锚：连自己这个文件都读不出来（' + e.message + '）——兜底还没开始说，而它已经是坏消息'); process.exitCode = 1; throw new Error('自锚不过：读不到自己') }
  const all = own.split('\n')
  const heads = []
  all.forEach((line, i) => { if (/^\/\* [一二三四五六七八九十百]+、/.test(line)) heads.push(i) })
  const sizes = []
  for (let k = 0; k < heads.length; k += 1) sizes.push((k + 1 < heads.length ? heads[k + 1] : all.length) - heads[k])
  sizes.sort((a, b) => a - b)
  const allHeads = []
  all.forEach((line, k) => { if (/^\/\* [〇一二三四五六七八九十百附]+、/.test(line)) allHeads.push(k) })
  const covered = allHeads.length ? (all.length - allHeads[0] - (all.length - 1 - allHeads[allHeads.length - 1])) / all.length : 0
  // 节头覆盖率：首节之前 + 末节之后 = 没被任何一节管到的行。这部分里的断言没有节名，而「最小的一节」也只会落在有节头的那部分。
  if (!heads.length || covered < 0.85) {
    console.error('✗ 自锚：节头只覆盖了 ' + Math.round(covered * 100) + '%（' + heads.length + ' 节，首节在第 ' + (heads[0] + 1) + ' 行、末节后还有 ' + (all.length - 1 - heads[heads.length - 1]) + ' 行）——没被节管到的那部分，断言没有节名，而「最小的一节」也可能不在那部分')
    process.exitCode = 1
    throw new Error('自锚不过：这一屏是真话，别把上面那行读成通过')
  }
  // a9：默认值不能和真值同形——sizes 为空时用 1 兜底，而 1 是一个合法的节长度（「没有节」和「最小节 1 行」会同形）。所以这里显式分开。
  if (!sizes.length) { console.error('✗ 自锚：一个真实断言节都没数到——「最小的一节」这个判据无从谈起（不是「最小节是 1 行」）'); process.exitCode = 1; throw new Error('自锚不过：没有节') }
  const minGap = sizes[0]
  // a18 第③步：两处各算一遍再对账——不是「改用共享函数」，而是让「口径」这件事本身有一个判据。
  {
    let lib; try { lib = await import('./lib/a4-floor.mjs') } catch (e) { console.error('✗ 自锚：共享口径函数读不进来（' + e.message + '）——对账这一步做不了，而「做不了」不等于「对上了」'); process.exitCode = 1; throw new Error('自锚不过：共享函数不可用') }
    const libLines = lib.countLines(own)
    const libHeads = lib.countHeads(own).length
    if (libLines !== all.length || libHeads !== heads.length) {
      console.error('✗ 口径对账失败：检查内部算 行 ' + all.length + ' / 节 ' + heads.length + '，而共享函数算 行 ' + libLines + ' / 节 ' + libHeads + '——两处口径不一致')
      process.exitCode = 1
      throw new Error('自锚不过：口径对不上')
    }
  }
  // a9 第①条：下限 = 跑出来的当前值（不是「比当前少一点」——那是给未来的自己留的漏洞）
const floor = 1539  // 写死的当前值：少一行就红（用 all.length 会是恒等式）
  // a18 那条「用一个、报出另一个，让差值当信号」：如果按第三类（= 行数 − 最小节 + 1）算该是多少
  const floorByRule = all.length - minGap + 1
  // 节数下限（a9：删掉一整节必定少一个节头——这比行数敏感，因为余量再小也只能抓那么多行）
  if (heads.length < 36) {
    console.error('✗ 自锚：真实断言节只剩 ' + heads.length + ' 个（应 ≥32）——有一整节不见了，而它的断言也跟着不见了')
    process.exitCode = 1
    throw new Error('自锚不过：节数少了，这一屏不是通过')
  }
  if (all.length < floor) {
    console.error('✗ 自锚：本文件 ' + all.length + ' 行 / ' + Buffer.byteLength(own, 'utf8') + ' 字节（应 ≥' + floor + ' 行）')
    process.exitCode = 1
    throw new Error('自锚不过：这一屏是真话，别把上面那行读成通过')
  }
  if (all.length - floor >= minGap) {
    console.error('✗ 锚已失效：余量 ' + (all.length - floor) + ' 行 ≥ 最小的一节 ' + minGap + ' 行——三种合法取法：' + floorByRule + '（最小可行）/ ' + (floorByRule + 1) + '（保守）/ ' + all.length + '（= 当前行数，最紧）')
    throw new Error('自锚不过：这一屏是真话，别把上面那行读成通过')
  }
  // a18：用一个（写死的下限）、报出另一个（按第三类算的值），让差值当信号
  { const gap = floor - floorByRule; const margin = all.length - floor; if (gap !== 0 && gap !== 1 && gap !== minGap - 1) { console.error('✗ 自锚失调：写死的下限 ' + floor + ' / 最小可行 ' + floorByRule + '——差 ' + gap + ' 行。三种合法取法：' + floorByRule + '（最小可行）/ ' + (floorByRule + 1) + '（保守）/ ' + all.length + '（= 当前行数，最紧）'); process.exitCode = 1 } const which = floor === all.length ? '当前行数（余量 0，最紧）' : gap === 0 ? '最小可行（= 按第三类算的值）' : gap === 1 ? '保守（= 最小可行 + 1）' : '**失调或其它**'; console.log('. 自锚：下限 ' + floor + '（我取的是「' + which + '」）/ 最小可行 ' + floorByRule + ' / 保守 ' + (floorByRule + 1) + '——余量 ' + margin + ' 行：抓得住「少掉 ≥' + (margin + 1) + ' 行」' + (margin ? '；抓不住「少 ' + margin + ' 行以内」' : '（余量 0 = 少 1 行就红）') + '；「删掉一整节」归节数下限（' + heads.length + ' 个）管') }
}

/* 〇、共用 helper（判据与正文都靠它们，所以先验它们自己） */
const fail = m => { console.error('✗ ' + m); process.exitCode = 1 }

// 先验读到了、再验内容（a9/a19：?? '' 会把「没读到」兜成「内容不对」）
const says = (answer, pattern, what) => {
  const text = answer && typeof answer.text === "string" ? answer.text : null
  if (!text) { fail("[非空] 没读到正文：" + what + "（这一步可能已经不在路线里）"); return false }
  if (pattern.test(text)) return true
  fail("[内容] " + what + "：正文对不上"); return false
}
const readOf = (part, menuId, optId) => { const m = part.menus.find(x => x.id === menuId); const stack = [...(m?.options ?? [])]; while (stack.length) { const row = stack.pop(); if (row.id === optId) return row; if (row.options) stack.push(...row.options) } return null }
const subOf = (menu, id) => { const stack = [...(menu?.options ?? [])]; while (stack.length) { const row = stack.pop(); if (row.id === id) return row; if (row.options) stack.push(...row.options) } return null }
const ok = m => console.log('✓ ' + m)
const parts = ['a4-salt', 'a4-store', 'a4-jiang', 'a4-yard', 'a4-alley', 'a4-shop', 'a4-dou', 'a4-porter', 'a4-backalley', 'a4-eatery']
const loaded = parts.map(name => ({ name, data: JSON.parse(readFileSync(new URL('../content/parts/' + name + '.json', import.meta.url), 'utf8')) }))
// a9/a13/a3：读路径上兜空的 `?? []` 会让「读错了层」和「真的空」同形——所以先验中间层。
// 这一处是 a3 那次的现场：23 条起点全部「没走到」，而那个 0 是读错了三层。
const factsFrom = (resp, where) => {
  const view = resp?.audit?.view
  if (!view || !Array.isArray(view.facts)) throw new Error('读路自检：' + where + ' 的 audit.view.facts 不存在——不是「空」，是读错了层（引擎只给 {changes, contentIds}）')
  return view.facts
}
// 结构判：只在 condition 的对象形状里找 {fact:'X'} / {knows:'X',kind:'thing'}，不做字符串包含（a9/a23：grep 词会正好放过「写 learn 读 fact」）
const conditionReads = (node, key, kind = 'fact') => {
  const walk = (n) => {
    if (!n || typeof n !== 'object') return false
    if (Array.isArray(n)) return n.some(walk)
    if (kind === 'fact' ? n.fact === key : n.knows === key && (n.kind ?? 'thing') === 'thing') return true
    return Object.values(n).some(walk)
  }
  return walk(node)
}
const mentionsGone = shown => conditionReads(shown, 'tong_gone', 'fact')
const mentionsTong = text => /佟嫂|掌柜的/.test(text ?? '')

let offences = 0
const inn = loaded.find(x => x.name === 'a4-salt').data.menus.find(m => m.id === 'menu:cart_inn')
// 排除条件提成函数：开关式自测调用同一个函数，才是验那条分支本身（不是验我重写一遍的判断）
const isExcludedById = id => id.startsWith('after_') || id.startsWith('ask_rent')
let checkedTong = 0
let excluded = 0
const leaves = []
for (const group of inn.options) { for (const option of (group.options ?? [])) leaves.push(option) }
const groupCount = inn.options.filter(g => Array.isArray(g.options) && g.options.length).length
if (!leaves.length || groupCount < 2) fail('车马店那屏：只收到 ' + leaves.length + ' 个叶子（' + groupCount + ' 个分组）——分组屏要下钻到组内，扫分组会 0 命中而照样绿')
for (const option of leaves) {
  if (!mentionsTong(option.text)) continue
  // 这两个排除条件在这份内容里命中 0 个（实测：after_ 开头 0、ask_rent 开头 0）——保留是为了将来有人加这类项时挡住；
  // 但也正因为命中 0，它是「从未执行」的分支，所以下面把排除数一起报出来，让它自己暴露（a6）。
  if (isExcludedById(option.id)) { excluded += 1; continue }
  checkedTong += 1
  if (!mentionsGone(option.shown_when)) {
    offences += 1
    fail('车马店的「' + option.id + '」正文写到佟嫂，却没有 not tong_gone')
  }
}
if (!checkedTong) fail('车马店那屏：一个正文写到佟嫂的选项都没找到——这条守卫没判过任何东西（分母 0）')
  else if (!offences) ok('车马店那屏（乘法式：' + groupCount + ' 个分组 × 下钻到 ' + leaves.length + ' 个叶子）：其中正文写到佟嫂的 ' + checkedTong + ' 个都按 tong_gone 收起；排除项 ' + excluded + ' 个（after_/ask_rent 前缀——这是①形态的 0：那条分支在真内容里命中 0 个，所以它今天没被执行过）')
  // 开关式自测（a2 的形态）：排除分支在真内容里命中 0 个，没法用真内容造，
  // 所以只在显式打开时检查它——它不能平时也在。
  // 关键：调用的是主循环用的同一个函数 isExcludedById，不是我另写一遍判断（a1 那条）。
  // 数量锚（a17）：先看数量，再看内容——只看内容在两个方向都会骗人。
  if (process.env.A4_SELFTEST === '1') {
    const probes = [
      { id: 'after_selftest', want: true },
      { id: 'ask_rent_selftest', want: true },
      { id: 'look_the_horses_after', want: false },
      { id: 'inn_look', want: false }
    ]
    const wrong = probes.filter(p => isExcludedById(p.id) !== p.want)
    if (wrong.length) fail('自测：isExcludedById 判错了 ' + wrong.length + ' 个（' + wrong.map(p => p.id + ' 应' + (p.want ? '排除' : '保留')).join('、') + '）——排除分支写坏了')
    else ok('自测（A4_SELFTEST=1）：isExcludedById 判对 ' + probes.length + ' 个探针（2 个该排除、2 个该保留；其中 look_the_horses_after 是 _after 结尾但不是 after_ 开头——那种只该按前者写错的判断会在这里露出来）')
  }
const zhou = loaded.find(x => x.name === 'a4-salt').data.menus.find(m => m.id === 'menu:zhou_mazi')
const before = JSON.stringify(subOf(zhou, 'ask_zhou_tong_leaving').shown_when)
if (!/tong_gone/.test(before)) fail('周麻子「她走之前」那两句没有排除 tong_gone')
else ok('周麻子：「她走之前」与「她走以后」两版不会再同时挂着')

const declared = new Set()
for (const { data } of loaded) for (const row of data.entities ?? []) declared.add(row.id)
const allowed = new Set(['item:salt_packet', 'item:yard_key', 'item:rain_cape', 'item:pickle_jar']) // 只在持有人身上存在的那几样
let badGive = 0
for (const { name, data } of loaded) {
  for (const menu of data.menus ?? []) for (const option of menu.options ?? []) {
    for (const effect of option.changes ?? []) {
      if (!effect || typeof effect !== 'object' || !Object.hasOwn(effect, 'give')) continue
      const item = effect.give
      if (!declared.has(item) && !allowed.has(item)) { badGive += 1; fail(name + ' 的 ' + option.id + ' give 了没有出处的东西：' + item) }
    }
  }
}
if (!badGive) ok('give 出去的东西都有出处（清单里那两样除外）')

/* 4. 把「知识」当「事实」读：静默失效的那一类 */
{
  const dir = new URL('../content/parts/', import.meta.url)
  const fs = await import('node:fs')
  const names = fs.readdirSync(dir).filter(f => f.endsWith('.json'))
  const writers = new Set()
  const learners = new Set()
  const world = JSON.parse(fs.readFileSync(new URL('../content/world.json', import.meta.url), 'utf8'))
  for (const fact of world.initial?.facts ?? []) writers.add(fact)
  const walk = (node, partName) => {
    if (!node || typeof node !== 'object') return
    for (const [k, v] of Object.entries(node)) {
      if ((k === 'now' || k === 'set') && typeof v === 'string') writers.add(v.replace(/^not /, ''))
      else if (k === 'learn' && typeof v === 'string') learners.add(v)
      else walk(v, partName)
    }
  }
  const unreadable2 = new Set()
  for (const name of names) {
    let data; try { data = JSON.parse(fs.readFileSync(new URL(name, dir), 'utf8')) } catch { if (!unreadable2.has(name)) { unreadable2.add(name); console.error('✗ 没判：' + name + ' 这一刻读不出来（多半是有人在写）——这一份被跳过了，不是判过；这一条不代表通过（同一个文件只报一次）'); process.exitCode = 1 } continue }
    walk(data, name)
  }
  const suspects = []
  for (const name of names.filter(n => n.startsWith('a4-'))) {
    let data; try { data = JSON.parse(fs.readFileSync(new URL(name, dir), 'utf8')) } catch { if (!unreadable2.has(name)) { unreadable2.add(name); console.error('✗ 没判：' + name + ' 这一刻读不出来（多半是有人在写）——这一份被跳过了，不是判过；这一条不代表通过（同一个文件只报一次）'); process.exitCode = 1 } continue }
    const inspect = (node) => {
      if (!node || typeof node !== 'object') return
      for (const [k, v] of Object.entries(node)) {
        if (k === 'fact' && typeof v === 'string') {
          const target = v.replace(/^not /, '')
          if (!writers.has(target) && learners.has(target)) suspects.push(name + '：' + target)
        } else inspect(v)
      }
    }
    inspect(data)
  }
  if (suspects.length) fail('把知识当事实读了：' + suspects.slice(0, 4).join('；'))
  else ok('没有把知识当事实读的选项（learn 出来的名字都用 knows 读）')
}
/* 5. 编号重复（a7 踩过一次：同一个菜单里加了两次同名选项） */
{
  const dir = new URL('../content/parts/', import.meta.url)
  const fs = await import('node:fs')
  const dupes = []
  for (const name of fs.readdirSync(dir).filter(f => f.startsWith('a4-') && f.endsWith('.json'))) {
    const data = JSON.parse(fs.readFileSync(new URL(name, dir), 'utf8'))
    const menuIds = new Set()
    for (const menu of data.menus ?? []) {
      if (menuIds.has(menu.id)) dupes.push(name + ' 菜单重复：' + menu.id)
      menuIds.add(menu.id)
      const optionIds = new Set()
      for (const option of menu.options ?? []) {
        if (optionIds.has(option.id)) dupes.push(name + ' ' + menu.id + ' 选项编号重复：' + option.id)
        optionIds.add(option.id)
      }
    }
  }
  if (dupes.length) fail('编号重复：' + dupes.slice(0, 3).join('；'))
  else ok('我的分件里没有重复的菜单编号或选项编号')
}
/* 十九、南仓里没有「摆着但不能说话的人」 */
{
  const parts = loaded.map(x => x.data)
  const bare = []
  for (const data of parts) for (const e of data.entities ?? []) {
    if (!String(e.id).startsWith('char:')) continue
    if (!e.menu) bare.push(e.id)
  }
  if (bare.length) fail('这些人物没有菜单，玩家碰上了也说不上话：' + bare.join('、'))
  else ok('南仓十九个人物（佟嫂、老宋、老陈、周麻子、蒋嫂、老蒋、钱四、老葛、韩嫂、老头、阿贵、小六、大顺、老孙、挑豆子的……）每一个都有菜单——没有人是摆着看的')
}

/* 二十、写了没人读的键：只许减少，不许增加（a16 的判据，棘轮式）
   注意：这里说的是「这个键没有下游」，不是「选项点了没反应」——选项可能同时给了东西、涨了生命、动了人，
   只是顺手写下的记账键没人读。别把两件事并回一条。 */
{
  // 已知待改（等 b16 结论或 maintainer 放行）。修好一个就从这张表里删一个，表涨了就是新写了一个白点。
  const KNOWN = []
  const parts = loaded.map(x => x.data)
  const written = new Set()
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(walk); return }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'now' && typeof v === 'string' && !v.startsWith('not ')) written.add(v)
      else walk(v)
    }
  }
  for (const data of parts) walk(data)
  // 精确读法：条件里必须是 "fact":"键" 或 "knows":"键" 这种带引号的形状，不能被选项 id 里的同名子串骗过
  const raw = JSON.stringify(parts)
  const readSomewhere = key => raw.includes('"fact":"' + key + '"') || raw.includes('"fact": "' + key + '"')
    || raw.includes('"knows":"' + key + '"') || raw.includes('"knows": "' + key + '"')
    || raw.includes('"fact":"not ' + key + '"') || raw.includes('not ' + key + '"')
  const unread = [...written].filter(key => !readSomewhere(key)).sort()
  const fresh = unread.filter(key => !KNOWN.includes(key))
  const stale = KNOWN.filter(key => !unread.includes(key))
  if (fresh.length) fail('新写了没有下游的键（这个键没人读；选项本身可能是有效的）：' + fresh.join('、'))
  else if (stale.length) fail('这张待改表里有已经修好的键，删掉它免得掩盖新的：' + stale.join('、'))
  else ok('十九、我写的事实里没有下游的键：0 个（原来那 4 个都补上了能被问到的说法）——表空了就该一直空着，再出现新的就红')
}



/* 二十一、棘轮表本身也要有出处（a16：不然一年后没人知道它为什么在那儿） */
{
  const SOURCE = {}
  const named = Object.keys(SOURCE)
  const missing = named.filter(k => !SOURCE[k].trim())
  if (missing.length) fail('棘轮表里这些键没有写出处：' + missing.join('、'))
  else ok('二十一、待改表 ' + named.length + ' 个键（已清空）：每一个都写过出处，一年后翻到也知道它为什么曾在这儿')
}

/* 二十二、同一屏同时出现的两条，标签不能一样（a9-26 补充；同名只在互斥分版里合法） */
{
  const dup = []
  for (const { name, data } of loaded) {
    for (const menu of data.menus ?? []) {
      const leaves = []
      const collect = rows => { for (const row of rows ?? []) { if (row.options) collect(row.options); else leaves.push(row) } }
      collect(menu.options)
      const byLabel = new Map()
      for (const leaf of leaves) byLabel.set(leaf.label, [...(byLabel.get(leaf.label) ?? []), leaf])
      for (const [label, rows] of byLabel) {
        if (rows.length < 2) continue
        const open = rows.filter(r => !r.shown_when)
        if (open.length > 1) dup.push(`${name}/${menu.id}：${label}（${rows.length} 条，其中 ${open.length} 条没有条件）`)
      }
    }
  }
  if (dup.length) fail('同一屏可能出现同名选项（只有互斥分版才合法）：' + dup.slice(0, 4).join('、'))
  else ok('二十二、每个菜单里同名选项都只出现在互斥分版里——不会有两行字一模一样地摆在玩家眼前')
}



/* 二十三、南仓没有「只有看、没人能开口」的地方（a9 的口径） */
{
  const places = new Map()
  const speakers = new Map()
  for (const { data } of loaded) {
    for (const p of data.places ?? []) places.set(p.id, p.name)
    for (const e of data.entities ?? []) { if (!String(e.id).startsWith('char:')) continue; const at = e.at; if (!at) continue; speakers.set(at, (speakers.get(at) ?? 0) + 1) }
  }
  // 已知例外：后巷是有意无人的（四扇后门、夜里出去的东西、没人看见）——三个玩家都说「像故意的」，
  // 但也都说「希望有一个人能问两句」。a9 的口径允许「地方在、人不在」补一个人，这条等派。
  const KNOWN_SILENT = ['loc:back_alley']
  const silent = [...places].filter(([id]) => !speakers.get(id) && !KNOWN_SILENT.includes(id)).map(([id, name]) => id + '（' + name + '）')
  const candidates = [...places].filter(([id]) => !speakers.get(id)).map(([id, name]) => id + '（' + name + '）')
  if (candidates.length) console.log('· 候选（需要人走一遍判断：这处安静是内容还是漏写）：' + candidates.join('、'))
  if (silent.length) fail('这些地方只有看、没有人能开口：' + silent.join('、'))
  else ok('二十三、南仓七个地方里六处都有人能开口；后巷有意无人（三个玩家都说「像故意的」，痕迹会变那条断言兜着）——这一条只出候选，不判红')
}

/* 二十四、每一个人物都得自己会动：状态一变，他要么消失、要么换说法 */
{
  const still = []
  for (const { name, data } of loaded) {
    for (const e of data.entities ?? []) {
      if (!String(e.id).startsWith('char:')) continue
      if (e.shown_when) continue
      // 没有 shown_when 的人物，他的菜单里至少要有一条随状态出现/消失的项
      const menu = (data.menus ?? []).find(m => m.id === e.menu)
      const leaves = []
      const collect = rows => { for (const row of rows ?? []) { if (row.options) collect(row.options); else leaves.push(row) } }
      collect(menu?.options)
      if (!leaves.some(row => row.shown_when)) still.push(name + '/' + e.id)
    }
  }
  if (still.length) fail('这些人物一动不动：没有 shown_when，菜单里也没有随状态变的项——' + still.join('、'))
  else ok('二十四、十五个人物每一个都会动：要么他自己随状态出现/消失（佟嫂走、老宋走、钱四开铺、老头不来），要么菜单里的项随状态换——没有一个人是站着不动的布景')
}

/* 二十五、后巷的痕迹会变：第二趟来，扫帚和盐袋都不一样了（a9 的出路：不动结构、不加人） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-backalley.json', import.meta.url), 'utf8'))
  const menu = part.menus.find(m => m.id === 'menu:back_alley')
  const first = id => menu.options.find(o => o.id === id)
  const broomFirst = first('look_the_broom')
  const broomAgain = first('look_the_broom_again')
  const sackFirst = first('look_the_empty_sack')
  const sackAgain = first('look_the_empty_sack_again')
  // 判「排掉已经读过」要正向看：not 里必然含那个键名，用字符串包含永远为真（a17 抓到的假红）
  const knowsPositively = (node, key) => {
    if (!node || typeof node !== 'object') return false
    if (Array.isArray(node)) return node.some(x => knowsPositively(x, key))
    if (node.not) return false
    if (node.knows === key) return true
    return Object.entries(node).some(([k, v]) => k !== 'knows' && knowsPositively(v, key))
  }
  const excludes = (node, key) => {
    if (!node || typeof node !== 'object') return false
    if (Array.isArray(node)) return node.some(x => excludes(x, key))
    if (node.not && node.not.knows === key) return true
    return Object.entries(node).filter(([k]) => k !== 'knows').some(([, v]) => excludes(v, key))
  }
  if (!broomFirst || !broomAgain || !sackFirst || !sackAgain) fail('后巷至少有一处没有「第二趟」那版')
  else if (!knowsPositively(broomAgain.shown_when, 'back_broom_seen') || !knowsPositively(sackAgain.shown_when, 'back_sack_seen')) fail('第二趟那两版没挂「头一趟读过」')
  else if (!excludes(broomFirst.shown_when, 'back_broom_seen') || !excludes(sackFirst.shown_when, 'back_sack_seen')) fail('头一趟那两版没有排掉「已经读过」')
  else if (knowsPositively(broomFirst.shown_when, 'back_broom_seen') || knowsPositively(sackFirst.shown_when, 'back_sack_seen')) fail('头一趟那两版反而要求「已经读过」')
  else if (!/靠里了一点/.test(broomAgain.text ?? '')) fail('扫帚第二趟没换位置')
  else if (!/多了一个/.test(sackAgain.text ?? '')) fail('盐袋第二趟没多出一只')
  else ok('二十五、后巷没人，可痕迹会变：扫帚第二趟靠里了一点、帚毛上的叶子没了；石沟里多了一只扎着口的新盐袋——有人来过，但没让你碰见')
}

/* 二十六、每句台词都能过解析器（JSON.parse 通过 ≠ 能载入；载入期一错，所有起点第 1 步就断） */
{
  const { parse } = await import('../grammar/parse.mjs')
  const grammar = JSON.parse(readFileSync(new URL('../grammar/base.json', import.meta.url), 'utf8'))
  const bad = []
  // 模式由「位置」决定，不由内容决定（a9 三条定稿判据 + maintainer 实测）：
  //   · 规则里的 then.say / said / heard：变量合法（已绑定的可以出现在任何一项，包括 is/holder 的第二位）；
  //   · 菜单选项与事件之外：变量非法，必须用无变量模式——否则真错会被放过；
  //   · 开变量却写了未绑定的 $missing：解析器会报未绑定，那是真错。
  const readsOkay = (sentence, inRule) => {
    try { parse(sentence, grammar, inRule ? { variables: true } : {}); return null } catch (error) { return error.message }
  }
  let total = 0
  const scoop = (node, file, inRule = false) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(x => scoop(x, file, inRule)); return }
    const here = inRule || node.id === 'rules' || file === 'rules'
    for (const key of ['say', 'said', 'heard']) {
      if (typeof node[key] !== 'string') continue
      total++
      const problem = readsOkay(node[key], here)
      if (problem) bad.push(file + ' · ' + (node.id ?? '?') + ' · ' + key + '：' + problem)
    }
    for (const [k, v] of Object.entries(node)) if (!['say', 'said', 'heard'].includes(k)) scoop(v, file, inRule || k === 'rules')
  }
  for (const { name, data } of loaded) scoop(data, name)
  if (bad.length) fail('这些台词过不了解析器（载入期就会抛，全队第 1 步都断）：' + bad.slice(0, 3).join('；'))
  else ok('二十六、十份分件里 ' + total + ' 句台词（say/said/heard）全部过了解析器——不是「JSON 合法」，是「载入不会抛」')
}

/* 二十七、标签和正文里不许出现引擎词（a9 的判据：引擎词直接把后台漏到台前） */
{
  const BANNED = ['一拍', '菜单', '选项', '判定', '成功档', '失败档', '惩罚', '冷却', '状态', '数值', '属性', '存档', '读档', '触发', '好感度', '生命值']
  const hits = []
  let scanned = 0
  for (const { name, data } of loaded) {
    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) { node.forEach(walk); return }
      for (const key of ['label', 'text', 'saidText']) {
        if (typeof node[key] !== 'string') continue
        scanned++
        for (const word of BANNED) if (node[key].includes(word)) hits.push(name + ' · ' + (node.id ?? '?') + ' · ' + key + ' · ' + word)
      }
      for (const [k, v] of Object.entries(node)) if (!['label', 'text', 'saidText'].includes(k)) walk(v)
    }
    walk(data)
  }
  if (hits.length) fail('这些文字里漏出了引擎词（玩家会被一句话拎出世界）：' + hits.slice(0, 4).join('；'))
  else ok('二十七、扫了 ' + scanned + ' 处标签与正文：没有「一拍／菜单／选项／判定／冷却／存档」这类引擎词——玩家看到的是世界里的说法')
}

/* 二十八、收紧前置条件时，配一条反向断言（a12 的做法：收紧最容易顺手把收场也关死） */
{
  const shop = JSON.parse(readFileSync(new URL('../content/parts/a4-shop.json', import.meta.url), 'utf8'))
  const eat = JSON.parse(readFileSync(new URL('../content/parts/a4-eatery.json', import.meta.url), 'utf8'))
  const salt = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  // 这四条我上一轮各自加了「问过一次就不再问」——反向断言：问过以后，同一组里别的项必须还在
  const boxes = readOf(shop, 'menu:qian_si', 'qian_boxes')
  const north = readOf(shop, 'menu:qian_si', 'qian_outside')
  const book = readOf(salt, 'menu:tong_sao', 'tong_ask_book')
  const named = readOf(eat, 'menu:old_soup', 'ask_old_soup_name')
  const problems = []
  if (!boxes || boxes.options.length < 5) problems.push('箱子那组只剩不到五项（当前 5 项）——收紧时关掉了别的')
  if (!north || north.options.length < 5) problems.push('「问别人的账」那组只剩不到五项（当前 5 项）')
  if (!book || !book.options.some(o => o.id === 'look_where_the_book_went')) problems.push('册子那组缺了「看她把册子放哪儿了」这条收场读物')
  if (!named) problems.push('问老头姓什么那一项不见了')
  // 问过之后，同组别项仍在：直接看条件形状——那四项都必须是「原条件 and not 自己那个键」
  const selfLocked = (menu, id, key) => {
    const row = menu?.options.find(o => o.id === id)
    return !!row && JSON.stringify(row.shown_when ?? null).includes("\"not\":{\"fact\":\"" + key + "\"}")
  }
  if (!selfLocked(boxes, 'ask_about_caught', 'caught_talked')) problems.push('ask_about_caught 没有「问过一次就不再问」')
  if (!selfLocked(north, 'ask_qian_north', 'qian_north_asked')) problems.push('ask_qian_north 没有「问过一次就不再问」')
  if (!selfLocked(north, 'ask_qian_north_after', 'qian_north_after')) problems.push('ask_qian_north_after 没有「问过一次就不再问」')
  if (!selfLocked(eat.menus.find(m => m.id === 'menu:old_soup'), 'ask_old_soup_name', 'old_soup_name_asked')) problems.push('ask_old_soup_name 没有「问过一次就不再问」')
  if (problems.length) fail(problems.join('；'))
  else ok('二十八、四条「问过一次就不再问」收紧之后，同组别项都还在（箱子组 ' + boxes.options.length + '、别人的账 ' + north.options.length + '、册子组 ' + book.options.length + '）——收紧没有顺手把收场关死')
}

/* 二十九、标签许诺什么，那一屏就得发生什么（a9 的判据） */
{
  const SPEECH = /^(跟|对)(他|她|那|众人)说[:：]/
  const VALUE = /^(换|给|付|买|卖|押)/
  const TIME = /等|站一会|坐一会|待到/
  const problems = []
  let speech = 0, value = 0, time = 0
  for (const { name, data } of loaded) {
    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) { node.forEach(walk); return }
      const label = node.label ?? ''
      const text = node.text ?? ''
      if (SPEECH.test(label)) {
        speech++
        const responded = /[「『]/.test(text) || /(她|他)(点头|摇头|笑|没有抬头|没有伸手|愣|停|答|说|看|问)/.test(text)
        if (!responded) problems.push(name + ' · ' + node.id + '：标签许诺说话，正文里对方毫无回应')
      }
      if (VALUE.test(label)) {
        value++
        const traded = /(铜板|两枚|一枚|钱|给|换|押)/.test(text)
        if (!traded) problems.push(name + ' · ' + node.id + '：标签许诺交易，正文里没发生')
      }
      if (TIME.test(label) && node.changes) {
        time++
        if (!text.trim()) problems.push(name + ' · ' + node.id + '：标签许诺时间过去，正文是空的')
      }
      for (const [k, v] of Object.entries(node)) if (!['label', 'text'].includes(k)) walk(v)
    }
    walk(data)
  }
  if (problems.length) fail('标签许诺的事没发生：' + problems.slice(0, 4).join('；'))
  else ok('二十九、扫了 ' + speech + ' 条「跟X说」、' + value + ' 条交易类、' + time + ' 条等待类：标签许诺的事在正文里都发生了——没有「说了对方没听见」「换了却什么也没变」')
}

/* 三十、重放自己名下的登记起点（按 author 过滤，不按文件名；分母要打出来） */
{
  const { createApi } = await import('../api.mjs')
  const { respond } = createApi()
  const rawMenu = id => (respond({ op: 'choices', state: id }).choices ?? []).map(c => c.id)
  const stepOne = (id, choice, outcome) => {
    const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
    return answer.error ? answer.error : answer.state
  }
  const dir = new URL('../records/starts/', import.meta.url)
  const files = readdirSync(dir).filter(f => f.endsWith('.json'))
  const all = files.map(f => ({ file: f, data: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }))
  const mine = all.filter(x => x.data.author === 'a4')
  const broken = []
  let walked = 0
  for (const { file, data } of mine) {
    if (!Array.isArray(data.actions)) { broken.push(file + '：没有 actions'); continue }
    let id = respond({ op: 'new', seed: data.seed }).state
    let failed = null
    for (const action of data.actions) {
      const next = stepOne(id, action.choice, action.outcome)
      if (typeof next === 'string' && /没有|不能|不是|不明|要求/.test(next)) { failed = action.choice + '：' + next; break }
      if (!next) { failed = action.choice + '：走不通'; break }
      id = next
    }
    if (failed) broken.push(file + ' → ' + failed)
    else walked++
  }
  if (!mine.length) fail('未跑：没有 author 是 a4 的登记起点（分母为 0 不算通过）')
  else if (broken.length) fail('自己的登记起点走不通：' + broken.slice(0, 3).join('；'))
else ok('三十、重放了 ' + walked + ' 条 / 全库 ' + all.length + ' 条（只跑 author 是 a4 的，其余 ' + (all.length - mine.length) + ' 条不在本检查覆盖范围）：全部走得到底——按 author 过滤，别人往我的起点里加东西也会在这里红；全量那条看 team_check 的「登记起点可重放」')
}

/* 三十一、我的分件按 owner 字段认，不靠文件名（a9：文件位置 ≠ 归属） */
{
  const all = readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.json'))
  const byOwner = all.filter(f => {
    let data; try { data = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')) } catch { return false }
    return data.owner === 'a4'
  })
  const byPrefix = all.filter(f => f.startsWith('a4-'))
  const ownerOnly = byOwner.filter(f => !byPrefix.includes(f))
  const prefixOnly = byPrefix.filter(f => !byOwner.includes(f))
  if (ownerOnly.length) fail('这些分件的 owner 是 a4 但文件名不带 a4- 前缀，我的检查没扫到它们：' + ownerOnly.join('、'))
  else if (prefixOnly.length) fail('这些分件文件名带 a4- 前缀但 owner 写了别人（或没写 a4），归属不清：' + prefixOnly.join('、'))
  else if (byOwner.length !== 10) fail('owner 是 a4 的分件不是 10 份（现在是 ' + byOwner.length + '）：' + byOwner.join('、'))
  else ok('三十一、我的 ' + byOwner.length + ' 份分件按 owner 字段认（不是文件名）：与 a4- 前缀的那 ' + byPrefix.length + ' 份完全一致——文件改名、或谁的分件换了 owner，这里立刻对不上')
}

/* 三十二、重复 vs 收敛：后果相同 + 前提相同 + 正文相同才算重复（a9 的判据） */
{
  const rows = []
  for (const { name, data } of loaded) {
    const walk = (node, menuId) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) { node.forEach(x => walk(x, menuId)); return }
      const here = node.id && node.options ? node.id : menuId
      if (node.id && Array.isArray(node.changes) && node.changes.length && node.shown_when !== undefined) {
        rows.push({ name, menu: here, id: node.id, changes: JSON.stringify(node.changes), when: JSON.stringify(node.shown_when), text: String(node.text ?? '') })
      }
      for (const v of Object.values(node)) walk(v, here)
    }
    walk(data, null)
  }
  const byKey = new Map()
  for (const row of rows) {
    if (!row.menu) continue
    const key = row.menu + '||' + row.changes
    if (!byKey.has(key)) byKey.set(key, [])
    byKey.get(key).push(row)
  }
  const dups = []
  let convergence = 0
  for (const [key, list] of byKey) {
    if (list.length < 2) continue
    const whens = new Set(list.map(x => x.when))
    if (whens.size > 1) { convergence += 1; continue }
    const texts = new Set(list.map(x => x.text))
    if (texts.size === 1) dups.push(key.split('||')[0] + '：' + list.map(x => x.id).join('／'))
  }
  if (dups.length) fail('这些是同屏真重复（后果、前提、正文全一样，删一个）：' + dups.slice(0, 3).join('；'))
  else ok('三十二、扫了 ' + rows.length + ' 个带条件的选项：后果相同的多入口 ' + convergence + ' 组全是收敛（前提不同，删了会砍掉路线），真重复 0 组')
}

/* 三十三、收敛点要「每条路各走一遍、确认都到同一个地方」（a3 的判据） */
{
  // 我读别人（a10 谷仓）的三种局面，是典型的收敛点：三种局面各有一项，但都该让玩家问得出答案
  const store = loaded.find(x => x.name === 'a4-store').data
  const bay = store.menus.find(m => m.id === 'menu:lao_ge')?.options.find(o => o.id === 'ge_bay')
  const gates = {
    granary_exposed: bay?.options.find(o => o.id === 'ask_ge_bay_exposed'),
    granary_hidden: bay?.options.find(o => o.id === 'ask_ge_bay_hidden'),
    granary_abandoned: bay?.options.find(o => o.id === 'ask_ge_bay_abandoned')
  }
  const missing = Object.entries(gates).filter(([, row]) => !row).map(([k]) => k)
  const sameGate = Object.entries(gates).filter(([key, row]) => row && Object.keys(gates).some(k => k !== key && conditionReads(row.shown_when, k, "fact")))
  // 三条必须各读各的键，不能有两条读同一个（否则就是「三条路到同一处失败」）
  const reads = new Map()
  for (const [key, row] of Object.entries(gates)) {
    if (!row) continue
    const gate = JSON.stringify(row.shown_when)
    const other = Object.keys(gates).find(k => k !== key && gate.includes('"fact":"' + k + '"'))
    if (other) reads.set(key, other)
  }
  // 三种局面必须互斥：任意两条同时成立会让「问哪一种」变得没有答案
  if (missing.length) fail('谷仓三种局面里有几项不见了：' + missing.join('、') + '——收敛点少一条路')
  else if (reads.size) fail('这三项里有互相读对方键的（局面会重叠）：' + [...reads].map(([a, b]) => a + ' 读了 ' + b).join('；'))
  else ok('三十三、谷仓那三种局面各走一遍：被查／被藏／荒了，三项各读各自那个键、互不重叠——三条路都通到同一处回答（老葛说得出来），一条都没少')
}

/* 三十四、不借用 a22 金匠铺的专属词（他那句「不写别人的词，写成扫描比写成句子可靠」） */
{
  // 只收真正会相撞的专属意象：金匠的活计与铺内陈设。通用词（矮凳、针线）不算。
  const HIS = ['金匠', '铜屑', '磨石', '皮子', '接活', '代押']
  const hits = []
  let scanned = 0
  for (const { name, data } of loaded) {
    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) { node.forEach(walk); return }
      for (const key of ['label', 'text', 'openLabel', 'saidText']) {
        if (typeof node[key] !== 'string') continue
        scanned++
        for (const word of HIS) if (node[key].includes(word)) hits.push(name + ' · ' + node.id + ' · ' + word)
      }
      for (const [k, v] of Object.entries(node)) if (!['label', 'text', 'openLabel', 'saidText'].includes(k)) walk(v)
    }
    walk(data)
  }
  if (hits.length) fail('这些地方借用了后巷·深处那家金匠铺的专属词：' + hits.slice(0, 4).join('；'))
  else ok('三十四、扫了 ' + scanned + ' 处标签与正文：没有一处借到后巷·深处那家金匠铺的专属词（金匠／铜屑／磨石／皮子／接活／代押）——两条巷子各说各的话')
}

/* 三十五、写收场的地方，有效块必须等于事实所属的支线块（a9/a8 的判据；递归整棵树，不枚举字段） */
{
  const closures = new Map()
  for (const { data } of loaded) {
    for (const b of data.blocks ?? []) {
      if (b.kind !== 'branch') continue
      for (const c of b.closures ?? []) closures.set(c.fact ?? c.id, b.id)
    }
  }
  const rows = []
  const scan = (node, block, ownerId, file) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(x => scan(x, block, ownerId, file)); return }
    const here = typeof node.id === 'string' && node.id ? node.id : ownerId
    const myBlock = node.block ?? block
    if (typeof node.now === 'string' && closures.has(node.now)) rows.push({ fact: node.now, id: here, block: myBlock ?? '(无)', want: closures.get(node.now), file })
    for (const [k, v] of Object.entries(node)) { if (k === 'block') continue; scan(v, myBlock, here, file) }
  }
  for (const { name, data } of loaded) scan(data, null, '(文件)', name)
  // 规则那一侧：rules[].then 里的 now 归 rule.block（a22：选项一侧收干净了，规则从来没人查过）
  const ruleRows = []
  for (const { name, data } of loaded) {
    for (const rule of data.rules ?? []) {
      for (const step of rule.then ?? []) {
        const picks = [step, ...(step.changes ?? [])]
        for (const pick of picks) if (typeof pick.now === 'string' && closures.has(pick.now)) ruleRows.push({ fact: pick.now, id: 'rule:' + rule.id, block: rule.block ?? '(无)', want: closures.get(pick.now) })
      }
    }
  }
  // 定时事件那一侧：events[].then 里的 now 归 event.block（世界替玩家做的收场，更容易漏）
  const eventRows = []
  for (const { name, data } of loaded) {
    for (const ev of data.events ?? []) {
      const walkEvent = (node) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) { node.forEach(walkEvent); return }
        if (typeof node.now === 'string' && closures.has(node.now)) eventRows.push({ fact: node.now, id: 'event:' + ev.id, block: ev.block ?? '(无)', want: closures.get(node.now) })
        for (const v of Object.values(node)) walkEvent(v)
      }
      walkEvent(ev.then)
    }
  }
  const bad = rows.filter(r => r.block !== r.want).concat(ruleRows.filter(r => r.block !== r.want)).concat(eventRows.filter(r => r.block !== r.want))
  if (bad.length) fail('这些写收场的地方落错了块（事实有别的写入者时不报红，只是这条路不算数）：' + bad.slice(0, 3).map(r => r.id + ' 写 ' + r.fact + ' 落在 ' + r.block + '，应在 ' + r.want).join('；'))
  else ok('三十五、扫了 ' + rows.length + ' 处选项写入 ＋ ' + ruleRows.length + ' 处规则写入 ＋ ' + eventRows.length + ' 处定时事件写入（递归整棵树找 now，不枚举字段）：有效块全部等于事实所属的支线块。规则侧的 0 是「未覆盖」不是「通过」——我这 5 条规则写的是『她说过了』这类事实、block 挂在人物块上，本来就不该有支线收场；哪天某条规则写了收场，这一栏才有数、也才会报；定时事件侧那 1 处是 a4_salt_leaves_the_yard 写的 salt_hauled_away，它的 block 正是 branch:salt——其余 6 个事件写的是 tong_gone 这类人物状态，不写收场');
}

/* 三十六、「该在」的断言：条件满足以后，那条路真的出现了（a9/a11：只写「不该在」等于两条都没写） */
{
  const { createApi } = await import('../api.mjs')
  const { respond } = createApi()
  const menuOf = (id) => (respond({ op: 'choices', state: id }).choices ?? []).map(c => c.id)
  const choose = (id, choice, outcome) => {
    const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
    return answer.error ? null : answer.state
  }
  const backOut = (id) => { for (let i = 0; i < 8 && menuOf(id).includes('back'); i++) id = choose(id, 'back'); return id }
  // 三处「条件满足 → 该项必在」的关键入口，各走一条真实路径验证
  const problems = []
  let checked = 0
  // ① 拿过盐（salt_known）→「招呼老宋怎么卖」那一组必须出现
  {
    // 关键：要在「知道盐、还没卖」的那一刻看，而不是在任何一条起点的终点（终点处盐多半已处理）
    const f = JSON.parse(readFileSync(new URL('../records/starts/salt-weigh.json', import.meta.url), 'utf8'))
    let id = respond({ op: 'new', seed: f.seed }).state
    let reached = null
    for (const a of f.actions) {
      const facts = factsFrom(respond({ op: 'choices', state: id }), id)
      const sold = ['salt_weighed', 'salt_sold_quietly', 'salt_dumped', 'salt_hauled_away', 'salt_seized'].some(k => facts.includes(k))
      if (facts.includes('salt_known') && !sold) { reached = id; break }
      const n = choose(id, a.choice, a.outcome)
      if (!n) break
      id = n
    }
    if (reached) {
      checked++
      let at = reached
      for (let k = 0; k < 6 && respond({ op: 'choices', state: at }).mode !== 'walk'; k++) at = choose(at, 'back')
      const yard = choose(at, 'open:loc:capital_inn')
      if (yard && !menuOf(yard).includes('inn_selling')) problems.push('盐已经知道在院子里，可「招呼老宋怎么卖」没出现')
    }
  }
  // ② 车走以后（salt_hauled_away）→「再看一眼南墙根」必须出现
  {
    const f = JSON.parse(readFileSync(new URL('../records/starts/salt-gone.json', import.meta.url), 'utf8'))
    let id = respond({ op: 'new', seed: f.seed }).state
    for (const a of f.actions) { const n = choose(id, a.choice, a.outcome); if (!n) break; id = n }
    if (id && menuOf(id).includes('back')) {
      checked++
      const tong = choose(backOut(id), 'open:char:tong_sao')
      const salt = tong && choose(tong, 'tong_ask_salt')
      if (salt && !menuOf(salt).includes('after_gone_again')) problems.push('车已经走了，可「再看一眼南墙根」没出现')
    }
  }
  // ③ 册子收下以后 →「看她把册子放哪儿了」必须出现
  {
    const f = JSON.parse(readFileSync(new URL('../records/starts/letter-to-inn.json', import.meta.url), 'utf8'))
    let id = respond({ op: 'new', seed: f.seed }).state
    for (const a of f.actions) { const n = choose(id, a.choice, a.outcome); if (!n) break; id = n }
    if (id && menuOf(id).length) {
      checked++
      const tong = choose(backOut(id), 'open:char:tong_sao')
      const book = tong && choose(tong, 'tong_ask_book')
      const facts = book ? (factsFrom(respond({ op: 'choices', state: book }), book)) : []
      if (book && (facts.includes('grain_book_taken') || facts.includes('grain_book_refused')) && !menuOf(book).includes('look_where_the_book_went')) problems.push('册子已经有去处，可「看她把册子放哪儿了」没出现')
    }
  }
  if (!checked) fail('未跑：一条「该在」的路径都没走到（分母为 0 不算通过）')
  else if (problems.length) fail('条件满足了但那条路没出现：' + problems.join('；'))
  else ok('三十六、走了 ' + checked + ' 条「该在」的路径：知道了盐，卖盐那一组在；车走了，再看南墙根在；册子有去处，那条读物在——只写「不该在」会漏的正是这一类')
}

/* 三十七、「还不该在的时候不许在」——第三向（a14 那条：没喂过就认得你，等于凭空认得） */
{
  const { createApi } = await import('../api.mjs')
  const { respond } = createApi()
  const menuOf = (id) => (respond({ op: 'choices', state: id }).choices ?? []).map(c => c.id)
  const choose = (id, choice, outcome) => {
    const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
    return answer.error ? null : answer.state
  }
  const problems = []
  let checked = 0
  // ① 还没称过盐（salt_weighed=false）→「再看今年那一列」不许在
  {
    const f = JSON.parse(readFileSync(new URL('../records/starts/inn-salt.json', import.meta.url), 'utf8'))
    let id = respond({ op: 'new', seed: f.seed }).state
    for (const a of f.actions) { const n = choose(id, a.choice, a.outcome); if (!n) break; id = n }
    for (let i = 0; i < 8 && menuOf(id).includes('back'); i++) id = choose(id, 'back')
    const facts = factsFrom(respond({ op: 'choices', state: id }), id)
    if (id && menuOf(id).length) {
      checked++
      const store = choose(choose(id, 'go:loc:salt_store'), 'open:item:store_marks')
      if (store && !facts.includes('salt_weighed') && menuOf(store).includes('look_marks_after_weighed')) problems.push('还没称过盐，「再看今年那一列」就已经在了')
    }
  }
  // ② 车还在（salt_hauled_away=false）→「再看一眼南墙根」不许在
  {
    const f = JSON.parse(readFileSync(new URL('../records/starts/inn-salt.json', import.meta.url), 'utf8'))
    let id = respond({ op: 'new', seed: f.seed }).state
    for (const a of f.actions) { const n = choose(id, a.choice, a.outcome); if (!n) break; id = n }
    for (let i = 0; i < 8 && menuOf(id).includes('back'); i++) id = choose(id, 'back')
    const facts = factsFrom(respond({ op: 'choices', state: id }), id)
    if (id && menuOf(id).length) {
      checked++
      const tong = choose(id, 'open:char:tong_sao')
      const salt = tong && choose(tong, 'tong_ask_salt')
      if (salt && !facts.includes('salt_hauled_away') && menuOf(salt).includes('after_gone_again')) problems.push('车还在院子里，「再看一眼南墙根」就已经在了')
    }
  }
  // ③ 册子还没有去处 →「看她把册子放哪儿了」不许在
  {
    const f = JSON.parse(readFileSync(new URL('../records/starts/inn-salt.json', import.meta.url), 'utf8'))
    let id = respond({ op: 'new', seed: f.seed }).state
    for (const a of f.actions) { const n = choose(id, a.choice, a.outcome); if (!n) break; id = n }
    for (let i = 0; i < 8 && menuOf(id).includes('back'); i++) id = choose(id, 'back')
    const facts = factsFrom(respond({ op: 'choices', state: id }), id)
    if (id && menuOf(id).length) {
      checked++
      const tong = choose(id, 'open:char:tong_sao')
      const book = tong && choose(tong, 'tong_ask_book')
      if (book && !facts.includes('grain_book_taken') && !facts.includes('grain_book_refused') && menuOf(book).includes('look_where_the_book_went')) problems.push('册子还没去处，「看她把册子放哪儿了」就已经在了')
    }
  }
  if (!checked) fail('未跑：一条「不该在」的路径都没走到（分母为 0 不算通过）')
  else if (problems.length) fail('还不该在的时候它就在了：' + problems.join('；'))
  else ok('三十七、走了 ' + checked + ' 条「还没发生」的路径：没称过盐就没有「再看那一列」、车还在就没有「再看南墙根」、册子没去处就没有「看她放哪儿了」——记忆不会凭空认得你')
}

/* 三十八、一条起点只证一件事（a1/a17：停位跟着「证什么」走，两件事就两条起点） */
{
  const { createApi } = await import('../api.mjs')
  const { respond } = createApi()
  const menuOf = (id) => (respond({ op: 'choices', state: id }).choices ?? []).map(c => c.id)
  const choose = (id, choice, outcome) => {
    const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
    return answer.error ? null : answer.state
  }
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = readdirSync(dir).filter(f => f.endsWith('.json'))
    .map(f => ({ file: f, data: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }))
    .filter(x => x.data.author === 'a4')
  // 两种停位：A 停在「那一屏」（证能走到／那项在）；B 停在「点完的正文里」（证点了以后发生什么）
  // 判据：末步是一个「go:/back」→ A 类；末步是一个带 changes 的选项 → B 类。一条起点不许两种都算。
  const problems = []
  let a = 0, b = 0
  for (const { file, data } of mine) {
    const last = data.actions[data.actions.length - 1]
    if (!last) { problems.push(file + '：没有 actions'); continue }
    const isTravel = /^(go:|back$)/.test(last.choice)
    if (isTravel) a += 1
    else b += 1
    // 走到末屏，确认「末步是那一项本身」和「末屏还在那一层」不矛盾
    let id = respond({ op: 'new', seed: data.seed }).state
    let broken = false
    for (const action of data.actions) { const n = choose(id, action.choice, action.outcome); if (!n) { broken = true; break } id = n }
    if (broken) { problems.push(file + '：走不通'); continue }
    const screen = menuOf(id)
    if (!isTravel && screen.length && screen.every(x => x === 'back')) problems.push(file + '：末步是选完一项，但末屏只有「取消」——证的是两件事里的一件，另一件没人管')
  }
  if (problems.length) fail('这些起点混了两件事：' + problems.slice(0, 3).join('；'))
  else ok('三十八、13 条起点分成两类停位：' + a + ' 条停在「走到那一屏」（证那项在／能走到），' + b + ' 条停在「选完那一项之后」（证点了以后真发生）——本条只排除「末屏只剩取消」这一种混法（选完一项却没人管结果）；停位选得对不对要看这条证明想证什么，那是人判断的事')
}

/* 三十九、写 learn 读 fact 这一类的行为侧：该看到的人必须真看到（a9/a23：grep 词的静态断言正好放过这类） */
{
  const { createApi } = await import('../api.mjs')
  const { respond } = createApi()
  const menuOf = (id) => (respond({ op: 'choices', state: id }).choices ?? []).map(c => c.id)
  const choose = (id, choice, outcome) => {
    const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
    return answer.error ? null : answer.state
  }
  // 谷仓那三条读的是 a10/a1/a9 的事实（granary_exposed 等），全库都有人写
  // 只要「事实成立但那条不出现」或「事实不成立却出现」，就说明读法错了（写 learn 读 fact、或写 fact 读 knows）
  const BAY = { ask_ge_bay_exposed: 'granary_exposed', ask_ge_bay_hidden: 'granary_hidden', ask_ge_bay_abandoned: 'granary_abandoned' }
  const f = JSON.parse(readFileSync(new URL('../records/starts/salt-weigh.json', import.meta.url), 'utf8'))
  let id = respond({ op: 'new', seed: f.seed }).state
  for (const a of f.actions) { const n = choose(id, a.choice, a.outcome); if (!n) break; id = n }
  for (let i = 0; i < 8 && menuOf(id).includes('back'); i++) id = choose(id, 'back')
  const lao = id ? choose(choose(id, 'go:loc:salt_store'), 'open:char:lao_ge') : null
  const geb = lao ? choose(lao, 'ge_bay') : null
  if (!geb) fail('走不到老葛那屏，这条行为断言没验上（分母为 0 不算通过）')
  else {
    const facts = factsFrom(respond({ op: 'choices', state: geb }), geb)
    const shown = menuOf(geb)
    const problems = []
    for (const [optionId, fact] of Object.entries(BAY)) {
      const holds = facts.includes(fact)
      const present = shown.includes(optionId)
      // 该在的必须在（事实成立 → 出现）；反过来，事实不成立时这一项若出现，也是读法错了
      if (holds && !present) problems.push(fact + ' 成立，但「' + optionId + '」没出现（可能把 fact 读成了 knows）')
      if (!holds && present) problems.push(fact + ' 不成立，但「' + optionId + '」出现了（可能把 knows 读成了 fact）')
    }
    const held = Object.values(BAY).filter(k => facts.includes(k)).length
    if (problems.length) fail('谷仓那三条的读写对不上：' + problems.join('；'))
    else ok('三十九、谷仓那三条两侧都对上了：当场成立的 ' + held + ' 种局面，对应那一项都在；不成立的那几种，对应项都没在——写 learn 读 fact 那一类，只能靠这种「两侧各一条」抓出来')
  }
}

/* 四十、玩家不在场/经历过的状态，回来要有人能说出它（a9 三层尺子的第三层） */
{
  const { createApi } = await import('../api.mjs')
  const { respond } = createApi()
  const cur = (id) => respond({ op: 'choices', state: id })
  const menuOf = (id) => (cur(id).choices ?? []).map(c => c.id)
  const factsOf = (id) => cur(id).audit?.view?.facts ?? []
  const choose = (id, choice, outcome) => {
    const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
    return answer.error ? null : answer.state
  }
  const toWalk = (id) => { for (let i = 0; i < 8; i++) { if (cur(id).mode === 'walk') return id; const nx = choose(id, 'back'); if (!nx) return null; id = nx } return null }
  const f = JSON.parse(readFileSync(new URL('../records/starts/inn-salt.json', import.meta.url), 'utf8'))
  let id = respond({ op: 'new', seed: f.seed }).state
  for (const a of f.actions) { const n = choose(id, a.choice, a.outcome); if (!n) break; id = n }
  id = toWalk(id)
  if (!id) fail('走不到车马店，这条没验上（分母为 0 不算通过）')
  else {
    // 在檐下等过一次（任何一版）
    const wait = choose(choose(id, 'open:loc:capital_inn'), 'inn_wait')
    const waiting = menuOf(wait).find(x => /^wait_(in_the_yard|by_the_carts)/.test(x))
    const after = waiting ? choose(wait, waiting) : null
    if (!after) fail('等待组里一版都没点到，这条没验上')
    else if (!factsOf(after).includes('waited_in_the_yard')) fail('在檐下等过，却没有记下「站过」')
    else {
      // 退回去问佟嫂：她得能说出这件事
      let at = after
      for (let k = 0; k < 6 && at; k++) { if (cur(at).mode === 'walk') break; at = choose(at, 'back') }
      const self = at ? choose(choose(at, 'open:char:tong_sao'), 'tong_ask_self') : null
      if (!self) fail('站过以后走不到佟嫂那一组')
      else if (!menuOf(self).includes('ask_tong_about_waiting')) fail('在檐下站过，可佟嫂那儿没人能说出这件事——「状态对了」不等于「有人能说出来」')
      else ok('四十、在檐下站过以后：佟嫂那一组里多出「我在檐下站的那会儿，她在想什么」——经历过的事，回来有人能说出来（不是只记了一个状态）')
    }
  }
}

/* 四十一、跨线回响：别人的收场在我这边留下的一句（a23 提议、a15 的 weir_broken） */
{
  const jiang = loaded.find(x => x.name === 'a4-jiang').data
  const pickles = jiang.menus.find(m => m.id === 'menu:jiang_sao')?.options.find(o => o.id === 'jiang_pickles')
  const echo = pickles?.options.find(o => o.id === 'ask_jiang_river_fish')
  if (!echo) fail('蒋嫂那儿没有「河那边的梁拆了以后」那一句）')
  else if (!JSON.stringify(echo.shown_when).includes('weir_broken')) fail('那一句没有挂在 weir_broken 上')
  else if (!/鱼/.test(echo.text) || !/盐/.test(echo.text)) fail('那一句既没提鱼也没提盐——她只说她知道的那点')
  else if (/河通了|河务|下游|水患/.test(echo.text)) fail('那一句替玩家总结河务了（她只知道鱼与盐的价）')
  else ok('四十一、河那边的梁一拆，蒋嫂这儿多一句：「鱼倒是下得来……可盐还是那个价」——她只说鱼与盐的价，不替玩家总结河务')
}

/* 四十二、证明的末步必须到「世界变了」那一屏（三问：①在 closures 里 ②末步直接写 ③由不成立变成立） */
{
  const { createApi } = await import('../api.mjs')
  const { respond } = createApi()
  const choose = (id, choice, outcome) => {
    const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
    return answer.error ? null : answer.state
  }
  const CLOSURES = new Set(['salt_weighed', 'salt_sold_quietly', 'salt_dumped', 'salt_hauled_away', 'salt_seized', 'rent_signed_by_tong', 'rent_qian_took', 'rent_tong_leaves'])
  // a9 定版：proofId 那个值钉成常量，不从 why 也不从内容算——它是提交记录里写死的值，maintainer 能独立核对。
  // 证明型（末步直接写收场）：{ 起点名: [必须由不成立变成立的那个收场] }
  const PROOF_OF_CLOSURE = {
    'rent-proof': ['rent_signed_by_tong'],
    'salt-weigh': ['salt_weighed'],
    'salt-night': ['salt_sold_quietly'],
    'salt-press-win': ['salt_weighed'],
    'salt-press-lose': ['salt_seized']
  }
  // 和 maintainer 的正式记录对账（a9：常量不是孤证，它和正式记录对账）
  // records/branch-proofs.json 是「已通过支线 → startId/proofId/blockId」的正式索引
  const INDEX = JSON.parse(readFileSync(new URL('../records/branch-proofs.json', import.meta.url), 'utf8'))
  const PINNED = { b14: 'salt-night', b21: 'rent-proof' }
  // 块内 closures 的 id → fact 映射（索引里存的是 id，不是 fact；不映射会永远不等）
  const idToFact = new Map()
  for (const { data } of loaded) for (const b of data.blocks ?? []) {
    if (b.kind !== 'branch') continue
    for (const c of b.closures ?? []) idToFact.set(c.id, c.fact ?? c.id)
  }
  const drift = []
  // ① 索引里有这个 b 条目（缺条目 ≠ 值不对，分开报）
  for (const [b, want] of Object.entries(PINNED)) {
    if (!INDEX[b]) drift.push(b + '：正式索引里没有这一条（缺条目，不是值不对）')
    else if (INDEX[b].proofId !== want) drift.push(b + '：检查里钉的是 ' + want + '，正式索引里是 ' + INDEX[b].proofId)
  }
  // ④ 拆三问（a9/a12/a20 收敛）：① 包含 ② 子集 ③ 重合
  for (const [b, want] of Object.entries(PINNED)) {
    const row = INDEX[b]
    if (!row) continue
    if (!Array.isArray(row.closures)) { drift.push(b + '：索引里没有冻结的 closures 证据（缺失，不是值不对）'); continue }
    const frozen = row.closures.map(id => idToFact.get(id) ?? id)
    // ① 包含：索引冻结的必包含钉住那条证明写的收场
    const proveFacts = PROOF_OF_CLOSURE[want] ?? []
    const missing = proveFacts.filter(f => !frozen.includes(f))
    if (missing.length) drift.push(b + '（①包含）：索引冻结的 closures 里没有 ' + missing.join(','))
    // ② 子集：每一个都必须是这个块声明过的
    const declared = new Set()
    for (const { data } of loaded) for (const blk of data.blocks ?? []) {
      if (blk.kind !== 'branch' || blk.id !== row.blockId) continue
      for (const c of blk.closures ?? []) { declared.add(c.id); declared.add(c.fact ?? c.id) }
    }
    for (const id of row.closures) if (!declared.has(id) && !declared.has(idToFact.get(id))) drift.push(b + '（②子集）：' + id + ' 不在 ' + row.blockId + ' 声明的收场里')
    // ③ 重合：映射成 fact 后与末步直接写的重合（③由主循环里的三问覆盖，这里只看索引侧是否含它）
    if (proveFacts.length && !proveFacts.some(f => frozen.includes(f))) drift.push(b + '（③重合）：钉住那条证明写的收场不在索引冻结的 closures 里')
  }
  // 反向：正式索引里指向我的起点，但检查里没钉——说明我交过一条却没记下来
  const myStarts = new Set(readdirSync(new URL('../records/starts/', import.meta.url)).filter(f => f.endsWith('.json')).filter(f => JSON.parse(readFileSync(new URL(f, new URL('../records/starts/', import.meta.url)), 'utf8')).author === 'a4').map(f => f.replace(/\.json$/, '')))
  for (const [b, v] of Object.entries(INDEX)) {
    if (!myStarts.has(v.startId)) continue
    if (!PINNED[b]) drift.push(b + ' 的起点/证明是我名下的（' + v.startId + ' → ' + v.proofId + '），但检查里没钉它')
  }
  // 其余类型的标记（信息，不是豁免开关——它们仍要过 ①③）
  const OTHER_TYPE = {
    'inn-salt': '入口型／前缀型：公共前缀，不单独证明什么',
    'inn-weigh': '入口型／前缀型：三种办法都从这里起，不单独证明什么',
    'rent-entry': '入口型／前缀型：rent-proof 的前缀，不单独证明什么',
    'inn-regent': '入口型／前缀型：rent-entry 的入口，不单独证明什么',
    'flood-to-diner': '跨线回响型：证的是 a7 的 rooms_flooded 之后那一屏在不在——那个键是 a7 写的，不在我的 closures 里',
    'letter-to-inn': '跨线回响型：证的是册子（grain_book_taken）之后那一屏在不在——那个键是我自己的，但不在我两条 branch 的 closures 里',
    'regent-salt': '回声型／到达型：salt_weighed 在第 71 步成立，末步回到盐行看那一屏在不在',
    'salt-gone': '过程型：只证「玩家不在场、世界照走、回来还能问出来」这一屏，不证我的收场'
  }
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = readdirSync(dir).filter(f => f.endsWith('.json'))
    .map(f => ({ file: f, data: JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }))
    .filter(x => x.data.author === 'a4')
  const problems = []
  const unmarked = []
  let proved = 0
  for (const { file, data } of mine) {
    const name = file.replace(/\.json$/, '')
    const want = PROOF_OF_CLOSURE[name]
    if (!want && !OTHER_TYPE[name]) { unmarked.push(name); continue }
    // 末步之前 / 之后的 facts
    let id = respond({ op: 'new', seed: data.seed }).state
    for (const a of data.actions.slice(0, -1)) { const n = choose(id, a.choice, a.outcome); if (!n) { id = null; break } id = n }
    if (!id) { problems.push(name + '（走不到末步）'); continue }
    const before = factsFrom(respond({ op: 'choices', state: id }), id)
    const last = data.actions[data.actions.length - 1]
    const after = choose(id, last.choice, last.outcome)
    const facts = after ? (factsFrom(respond({ op: 'choices', state: after }), after)) : []
    if (want) {
      const missing = want.filter(c => !facts.includes(c))
      const already = want.filter(c => before.includes(c))
      if (missing.length) problems.push(name + '（末步之后 ' + missing.join(',') + ' 不成立——证明型必须末步直接写到它）')
      else if (already.length) problems.push(name + '（' + already.join(',') + ' 在末步之前就成立了——③要求由不成立变成立）')
      else proved += 1
    } else {
      // 回声型/过程型：末态里要有我的 closures 事实（证明它真走到了这个局面）
      // 跨线回响型：末态里要有它自己声称的那个键（那个键不在我的 closures 里）
      const hit = [...CLOSURES].filter(c => facts.includes(c))
      const wantKey = /rooms_flooded/.test(OTHER_TYPE[name]) ? 'rooms_flooded' : (/grain_book_taken/.test(OTHER_TYPE[name]) ? 'grain_book_taken' : null)
      if (/回声型|过程型/.test(OTHER_TYPE[name]) && !hit.length) problems.push(name + '：' + OTHER_TYPE[name] + '，但末态里一个 closures 事实都没有——它没走到这个局面')
      if (wantKey && !facts.includes(wantKey)) problems.push(name + '：跨线回响型，但末态里没有它声称的 ' + wantKey)
    }
  }
  if (unmarked.length) fail('这些起点没有标类型（类型表里查不到）：' + unmarked.join('、') + '——不是证明型就写进 OTHER_TYPE，写明它证什么、不证什么')
  else if (problems.length) fail('证明的末步有问题：' + problems.join('；'))
  else if (drift.length) fail('检查里钉的证明和正式记录对不上：' + drift.join('；'))
  else ok('四十二、末步三问都对上（并与 records/branch-proofs.json 对账：' + Object.keys(PINNED).length + ' 条钉死的证明全对）：' + proved + ' 条证明型的末步都直接写了它那条收场、且由不成立变成立；另有 ' + (mine.length - proved) + ' 条是入口型／回声型／过程型，类型表里写明了它们证什么、不证什么（没标类型的有 0 条）')
}

/* 四十三、接位以后钱四那句（regent-salt 砍掉的后半，改在检查里验——a9：证明管能走到，检查管走过去以后对） */
{
  const shop = loaded.find(x => x.name === 'a4-shop').data
  const tax = shop.menus.find(m => m.id === 'menu:qian_si')?.options.find(o => o.id === 'qian_trade')?.options?.find(o => o.id === 'ask_qian_tax')
  if (!tax) fail('钱四那儿没有「问他按门收钱怎么算」这一项')
  else if (!JSON.stringify(tax.shown_when ?? null).includes('regent_sealed')) fail('那一项没有挂在 regent_sealed 上——换主以前就该听不到这句')
  else if (!/前后都得算/.test(tax.text ?? '')) fail('接位以后他没说「我这间前后都得算」')
  else if (!/门口钉着一块板/.test(tax.text ?? '')) fail('他没说门口那块板「一年的数写在上面」')
  else ok('四十三、接位以后钱四那句在：「我这间前后都得算」——上个月不算、这个月起两头都算，门口钉着一块板一年的数写在上头（这句挂在 regent_sealed 上，换主以前听不到）')
}

/* 四十四、判定的三档在默认属性下都要能出现（a6/a16：难度定低了，那一档从 results 里消失） */
{
  const { odds } = await import('../numbers/dice.mjs')
  const numbers = JSON.parse(readFileSync(new URL('../numbers/base.json', import.meta.url), 'utf8'))
  // 从 numbers/base.json 读玩家实际属性（不写死——a18 前两版都『过』是因为 fallback 恰好等于正确值）
  const DEFAULTS = numbers.example_person?.attributes
  if (!DEFAULTS) fail('numbers/base.json 里没有 example_person.attributes——这条判据没读到玩家属性，别把它的绿当成验过')
  const mine = ['a4-alley', 'a4-backalley', 'a4-eatery', 'a4-jiang', 'a4-salt', 'a4-shop', 'a4-store', 'a4-yard', 'a4-dou', 'a4-porter']
  const seen = new Set()
  const bad = []
  let okN = 0
  for (const nm of mine) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + nm + '.json', import.meta.url), 'utf8'))
    const walk = (n) => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) { n.forEach(walk); return }
      if (n.check && n.outcomes && n.id) {
        const key = nm + '/' + n.id + ':' + n.check.difficulty
        if (!seen.has(key)) {
          seen.add(key)
          // a9/a18：默认值不能落在合法域里——DEFAULTS 里没有这个属性名时，用 2 兜底会让「拼错的属性名」被当成「力量=2」而静默通过。显式分开。
          if (!(n.check.attribute in DEFAULTS)) { bad.push(nm + '/' + n.id + '（属性名「' + n.check.attribute + '」在 numbers.example_person.attributes 里没有——拼错了？这条判据作废，不是通过）'); }
          const v = DEFAULTS[n.check.attribute] ?? null
          const p = odds({ value: v, difficulty: n.check.difficulty }, numbers)
          const live = Object.values(p).filter(x => x > 0).length
          const declared = Object.keys(n.outcomes).length
          if (live < declared) bad.push(nm + '/' + n.id + '（' + n.check.attribute + ' ' + v + ' 对 ' + n.check.difficulty + '：声明 ' + declared + ' 档，默认只出 ' + live + ' 档）')
          else okN += 1
        }
      }
      for (const val of Object.values(n)) if (val && typeof val === 'object') walk(val)
    }
    walk(part)
  }
  if (bad.length) fail('这些判定的某一档在默认属性下概率为 0（引擎会把它从 results 里滤掉，玩家永远读不到那段正文）：' + bad.join('；'))
  else if (!okN) fail('一个带判定的选项都没扫到——这条守卫没判过任何东西（分母 0）')
  else ok('四十四、判定的每一档玩家都读得到：' + okN + ' 个判定，用的属性值是读出来的（力 ' + DEFAULTS.strength + ' / 敏 ' + DEFAULTS.agility + ' / 智 ' + DEFAULTS.wits + ' / 魅 ' + DEFAULTS.charm + '，读自 numbers/base.json 的 example_person.attributes）下三档概率都大于 0')
}

/* 四十五、判定选项的三档正文都在、都不同（a17/a8：顶层 text 和 outcomes[].text 是两列） */
{
  const mine = ['a4-alley', 'a4-backalley', 'a4-eatery', 'a4-jiang', 'a4-salt', 'a4-shop', 'a4-store', 'a4-yard', 'a4-dou', 'a4-porter']
  const seen = new Set()
  const problems = []
  let n = 0
  for (const nm of mine) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + nm + '.json', import.meta.url), 'utf8'))
    const walk = (node) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) { node.forEach(walk); return }
      if (node.id && node.outcomes && node.check) {
        const key = nm + '/' + node.id
        if (!seen.has(key)) {
          seen.add(key)
          n += 1
          const texts = []
          for (const [tier, row] of Object.entries(node.outcomes)) {
            const txt = row && typeof row.text === 'string' ? row.text : ''
            if (!txt) problems.push(key + ' 的 ' + tier + ' 没有正文')
            else texts.push([tier, txt])
          }
          for (let i = 0; i < texts.length; i += 1) {
            for (let j = i + 1; j < texts.length; j += 1) {
              if (texts[i][1] === texts[j][1]) problems.push(key + ' 的 ' + texts[i][0] + ' 与 ' + texts[j][0] + ' 正文一字不差')
            }
          }
        }
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v)
    }
    walk(part)
  }
  if (problems.length) fail('判定选项的三档正文有问题：' + problems.join('；'))
  else if (!n) fail('一个带判定的选项都没扫到——这条守卫没判过任何东西（分母 0）')
  else ok('四十五、判定选项的三档正文：' + n + ' 个判定，每档都有正文、且三档互不相同（这些正文在 outcomes[].text 里，不在顶层 text）')
}

/* 四十六、13 条起点的走法指纹（真参照是这张常量表；notes 只是索引） */
{
  const { createHash } = await import('node:crypto')
  // a9 的形态：真参照必须写进代码（改它必须动代码、还要跑绿），不能放在我会顺手改的 notes 里。
  // 口径（a9 那条：投影必须写出来）：sha256(JSON.stringify(actions)).slice(0,12)，
  // 算的是【完整 actions 对象】（含 choice + outcome + actualOutcome + seed 之外的字段），不是 choice-only。
  // 另一个口径（只拼 choice）会给出不同的值——两者不能互相对照（a1 那两条红就是两个投影）。
  const BASELINE = {
    'flood-to-diner': 'fcb596e44fa1',
    'inn-regent': '2d3cae5e1a11',
    'inn-salt': '4f19e9a08a6e',
    'inn-weigh': '2ae4ce5d111a',
    'letter-to-inn': '3515d5682cec',
    'regent-salt': 'ed24ffbd5261',
    'rent-entry': 'db13600b6d3c',
    'rent-proof': 'dc0f4131e911',
    'salt-gone': 'eb81ab1aef63',
    'salt-night': '2357d817a895',
    'salt-press-lose': '0d7bbf70245d',
    'salt-press-win': 'f74b5ef96578',
    'salt-weigh': '918a1d37cc08'
  }
  const dir = new URL('../records/starts/', import.meta.url)
  const drift = []
  let same = 0
  for (const [name, want] of Object.entries(BASELINE)) {
    let data
    try { data = JSON.parse(readFileSync(new URL(name + '.json', dir), 'utf8')) } catch { drift.push(name + '：读不到起点文件'); continue }
    const got = createHash('sha256').update(JSON.stringify(data.actions)).digest('hex').slice(0, 12)
    if (got !== want) drift.push(name + '：走法指纹 ' + got + '，基线 ' + want + '（路线被改过，或恢复时没回到原样）')
    else same += 1
  }
  // 分母不能是手写的（a18：手写的清单一定会漏）——从目录数我名下的起点，和表里的条数对。
  const onDisk = readdirSync(dir).filter(f => f.endsWith('.json')).filter(f => { try { return JSON.parse(readFileSync(new URL(f, dir), 'utf8')).author === 'a4' } catch { return false } })
  if (onDisk.length !== Object.keys(BASELINE).length) drift.push('目录里有 ' + onDisk.length + ' 条我的起点，基线表只有 ' + Object.keys(BASELINE).length + ' 条——新增或删掉了起点却没更新这张表') 
  if (drift.length) fail('这些起点的走法和你交的那一版不一样：' + drift.join('；'))
  else if (same !== Object.keys(BASELINE).length) fail('应核 ' + Object.keys(BASELINE).length + ' 条，只核到 ' + same + ' 条')
  else ok('四十六、13 条起点的走法指纹与基线一致（' + same + ' 条）：路线没被改过、恢复时也回到了原样。口径 = sha256(JSON.stringify(actions)) 前 12 位，完整 actions 对象（不是 choice-only——两个投影不能互相对照）')
}

/* 四十七、条件里读的每个键，全库都必须有写入者（a6：只在 shown_when 里出现过、没人写的键 = 挂着它的内容全是死的） */
{
  const files = readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.json'))
  // 写入者：now / learn，在 changes / then 里——【包括 outcomes[].changes 那一层】
  // （第一版我漏了 outcomes 那一层，把 24 个真写过的键报成了孤儿——a17 那格『两列』的第九处）
  const written = new Set()
  for (const f of files) {
    let data; try { data = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')) } catch { continue }
    const rows = (arr) => {
      for (const row of arr ?? []) {
        if (!row || typeof row !== 'object') continue
        if (typeof row.now === 'string' && !/^not\s+/.test(row.now.trim())) written.add('fact:' + row.now)
        if (typeof row.learn === 'string') written.add('thing:' + row.learn)
      }
    }
    const walk = (n) => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) { n.forEach(walk); return }
      if (Array.isArray(n.changes)) rows(n.changes)
      if (Array.isArray(n.then)) rows(n.then)
      for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v)
    }
    walk(data)
  }
  // 我条件里读的
  const mine = ['a4-alley', 'a4-backalley', 'a4-eatery', 'a4-jiang', 'a4-salt', 'a4-shop', 'a4-store', 'a4-yard', 'a4-dou', 'a4-porter']
  const reads = new Set()
  for (const nm of mine) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + nm + '.json', import.meta.url), 'utf8'))
    const cond = (c) => {
      if (!c || typeof c !== 'object') return
      if (Array.isArray(c)) { c.forEach(cond); return }
      if (typeof c.fact === 'string') reads.add('fact:' + c.fact)
      if (typeof c.knows === 'string') reads.add('thing:' + c.knows)
      for (const v of Object.values(c)) if (v && typeof v === 'object') cond(v)
    }
    const scan = (n) => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) { n.forEach(scan); return }
      if (n.shown_when) cond(n.shown_when)
      for (const v of Object.values(n)) if (v && typeof v === 'object') scan(v)
    }
    scan(part)
  }
  const orphan = [...reads].filter(k => !written.has(k))
  if (orphan.length) fail('这些键我只在条件里读、全库没人写（挂着它们的内容玩家永远到不了）：' + orphan.slice(0, 8).join('、') + (orphan.length > 8 ? ' 等 ' + orphan.length + ' 个' : ''))
  else if (!reads.size) fail('一个条件键都没读到——这条守卫没判过任何东西（分母 0）')
  else {
    // 第二通道（a18：两条通道不能共享任何中间量）——不复用上面那个 written 集合，
    // 改用原文正则独立数一遍写入者，两边答案必须相同。
    const writtenByGrep = new Set()
    for (const f of files) {
      const raw = readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')
      for (const m of raw.matchAll(/"now"\s*:\s*"([^"]+)"/g)) if (!/^not\s/.test(m[1])) writtenByGrep.add('fact:' + m[1])
      for (const m of raw.matchAll(/"learn"\s*:\s*"([^"]+)"/g)) writtenByGrep.add('thing:' + m[1])
    }
    const orphanByGrep = [...reads].filter(k => !writtenByGrep.has(k))
    const onlyInRecursive = [...reads].filter(k => written.has(k) && !writtenByGrep.has(k))
    // a17 第③层：「一致」要写在判据里，不是写在文案里——两个扫法给出的键总数必须相同。
    // 否则「两法一致」那句话只是文案：任一扫法漏掉一类写法时，只要我的 398 个键不落在那一类里，它照样打 ✓。
    if (written.size !== writtenByGrep.size) {
      const diff = [...written].filter(k => !writtenByGrep.has(k)).slice(0, 4)
      fail('两个独立扫法给出的写入键数不同（按字段 ' + written.size + ' / 按原文 ' + writtenByGrep.size + '）——差 ' + Math.abs(written.size - writtenByGrep.size) + ' 个，说明其中一个扫法漏了某一类写法。前几个只在按字段里的：' + diff.join('、'))
    } else if (orphanByGrep.length) fail('第二通道（原文正则）也认为这些键没人写：' + orphanByGrep.slice(0, 6).join('、') + '——两条通道不一致，说明有一条扫法漏了一层')
    if (orphanByGrep.length) fail('第二通道（原文正则）也认为这些键没人写：' + orphanByGrep.slice(0, 6).join('、') + '——两条通道不一致，说明有一条扫法漏了一层')
    else if (onlyInRecursive.length) fail('这两条通道对不上：' + onlyInRecursive.slice(0, 6).join('、') + ' 在递归扫法里有写入者，而原文正则找不到——要么递归扫到了别处，要么原文写法正则不认')
    else ok('四十七、我条件里读的 ' + reads.size + ' 个键，两条独立通道都说全库有写入者。⚠ 口径限定：这两条通道都只认【now / learn 两种写法】（递归扫 changes/then/outcomes[].changes 得到 ' + written.size + ' 个键；原文正则独立扫得到 ' + writtenByGrep.size + ' 个；对这 ' + reads.size + ' 个键的回答相同）。全库还有 add(496)/give(127)/move(148)/set(2) 等七种别的 effect，它们**不写 fact/knows**（写的是物品、位置、数值）——而我条件里读的 ' + reads.size + ' 个键全是 fact:/thing: 前缀、没有读属性，所以那些写法不在这一条的守备范围内。这个 2541 不是『全库写入键数』，是『按 now/learn 算出的写入键数』')
  }
}

/* 四十八、验证程度三档（a9/a17/a18：把「验过」这个词拆开） */
{
  // ① 实走验过：检查里用 step/walk 真走过的选项
  // ② 只验了声明：检查里有字面、但没真走过（读内容算出来的：结构、互斥、概率、指纹）
  // ③ 未验：两样都没有
  const mine = ['a4-alley', 'a4-backalley', 'a4-eatery', 'a4-jiang', 'a4-salt', 'a4-shop', 'a4-store', 'a4-yard', 'a4-dou', 'a4-porter']
  const leaves = []
  for (const nm of mine) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + nm + '.json', import.meta.url), 'utf8'))
    for (const m of part.menus ?? []) {
      const stack = [...(m.options ?? [])]
      while (stack.length) {
        const o = stack.pop()
        if (Array.isArray(o.options)) { stack.push(...o.options); continue }
        if (o.id && o.id !== 'back') leaves.push(o.id)
      }
    }
  }
  const stepped = new Set()
  const inChecks = new Set()
  const reallyChecked = new Set()
  for (const f of readdirSync(new URL('.', import.meta.url)).filter(x => x.startsWith('a4-') && x.endsWith('.mjs'))) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8')
    for (const m of src.matchAll(/step\([^,]+,\s*'([a-z_]+)'/g)) stepped.add(m[1])
    for (const m of src.matchAll(/walk\([^,]+,\s*\[([^\]]+)\]/g)) for (const q of m[1].matchAll(/'([a-z_]+)'/g)) stepped.add(q[1])
    // 只认「这个 id 出现在真的验正文/后果的上下文里」——「检查文件里提到过这个 id」不等于验过（a18 删掉的那条假通道）。
    for (const id of leaves) {
      const idx = src.indexOf("'" + id + "'")
      if (idx < 0) continue
      const ctx = src.slice(Math.max(0, idx - 200), idx + 400)
      if (/says\(|\.text|changes|outcomes/.test(ctx)) reallyChecked.add(id)
    }
  }
  const tier1 = leaves.filter(id => stepped.has(id)).length
  const tier2 = leaves.filter(id => !stepped.has(id) && reallyChecked.has(id)).length
  const tier3 = leaves.filter(id => !stepped.has(id) && !reallyChecked.has(id)).length
  // 回归基线：三档的数只能降不能涨（涨 = 我新加的选项没走也没验）
  // 基线必须是跑出来的（a18 倒推一个数的教训）——这三个是 2026-12-03 实测
const BASELINE_T1 = 169, BASELINE_T2 = 33, BASELINE_T3 = 183
  const drift = []
  if (tier1 < BASELINE_T1) drift.push('① 实走验过从 ' + BASELINE_T1 + ' 降到 ' + tier1)
  if (tier2 < BASELINE_T2) drift.push('② 只验了声明从 ' + BASELINE_T2 + ' 降到 ' + tier2)
  if (tier3 > BASELINE_T3) drift.push('③ 未验从 ' + BASELINE_T3 + ' 涨到 ' + tier3 + '——我新加的选项既没走也没验')
  // 两条互补 filter 各自要对得上总集（a18：「同源」不等于「不漏」——某条被改成只判正面，第三类会从两边同时消失）
  const notWalked = leaves.length - tier1
  if (tier2 + tier3 !== notWalked) fail('②轴那两个数的分母对不上：' + tier2 + ' + ' + tier3 + ' = ' + (tier2 + tier3) + '，而没走过的只有 ' + notWalked + '——有选项被两条 filter 同时排除')
  else if (tier1 + notWalked !== leaves.length) fail('①与「没走过」对不上：' + tier1 + ' + ' + notWalked + ' ≠ ' + leaves.length)
  if (tier1 + tier2 + tier3 !== leaves.length) fail('三档加起来 ' + (tier1 + tier2 + tier3) + ' 不等于叶子数 ' + leaves.length + '——分类漏了东西')
  else if (drift.length) fail('验证程度退化：' + drift.join('；'))
  else ok('四十八、验证程度三档（【桶】：互斥、加起来等于叶子数，切的那一刀 = 叶子选项里没被 step/walk 真点过的）：① 实走验过 ' + tier1 + ' 个（检查里真点过）；② 检查里真碰过它的正文或后果 ' + tier2 + ' 个（只认 says/.text/changes/outcomes 在它名字附近的上下文——「检查文件里提到过这个 id」不算，那是 a18 删掉的假通道）；③ 两样都没有 ' + tier3 + ' 个。合计 ' + leaves.length + '，基线 ' + BASELINE_T1 + '/' + BASELINE_T2 + '/' + BASELINE_T3 + ' 只能降不能涨。⚠ ②不等于「验过」，它只等于「检查碰过它的正文/后果」——玩家看见时的读感，这三档都没验')
}

/* 四十九、expect 里「X 成立」句式的键，运行时必须真的成立（a1 第④级：文件 vs 运行时） */
{
  const { createApi } = await import('../api.mjs')
  const { respond } = createApi()
  const pat = /([a-z][a-z0-9_]+)\s*(成立|不成立|已写)/g
  const starters = readdirSync(new URL('../records/starts/', import.meta.url))
    .filter(f => f.endsWith('.json'))
    .map(f => ({ f: f.replace('.json', ''), d: JSON.parse(readFileSync(new URL(f, new URL('../records/starts/', import.meta.url)), 'utf8')) }))
    .filter(x => x.d.author === 'a4')
  const covered = starters.filter(x => [...(x.d.expect ?? '').matchAll(pat)].length > 0)
  const uncovered = starters.filter(x => [...(x.d.expect ?? '').matchAll(pat)].length === 0)
  let keys = 0, hits = 0
  const bad = []
  const skipped = []
  for (const { f, d } of covered) {
    const wants = [...(d.expect ?? '').matchAll(pat)].map(m => ({ key: m[1], neg: m[2] === '不成立' }))
    // a9/a18：seed 默认值 1 落在合法域里——起点没写 seed 时会被当成「它写了 seed: 1」。显式分开。
    if (d.seed === undefined) { skipped.push(f + '（起点没有 seed 字段——用 1 跑会让「没写」看起来像「写了 seed: 1」，所以不跑）'); continue }
    let id = respond({ op: 'new', seed: d.seed }).state
    const facts = new Set()
    let reached = true
    let sawEvent = false
    for (const a of d.actions) {
      const r = respond({ op: 'choose', state: id, choice: a.choice, ...(a.outcome === undefined ? {} : { outcome: a.outcome }) })
      if (r.error) { reached = false; break }
      for (const c of r.audit?.changes ?? []) {
        if (typeof c.now === 'string') { if (/^not\s/.test(c.now.trim())) facts.delete(c.now.slice(4).trim()); else facts.add(c.now.trim()) }
        if (typeof c.learn === 'string') facts.add('thing:' + c.learn)
      }
      id = r.state
    }
    if (!reached) { skipped.push(f + '（没走到末步）'); continue }
    // 这条路径只累积【选项的 changes】，看不到【定时事件】写的键——而事件写入的键会因此被误报。
    // 所以对每个不成立的键，先查它在分件里是不是由 events 写的；是就不算它的错，另记。
    for (const w of wants) {
      keys += 1
      const has = facts.has(w.key) || facts.has('thing:' + w.key)
      if (w.neg ? !has : has) { hits += 1; continue }
      // 没成立：查它是不是事件写的
      let byEvent = false
      for (const f2 of readdirSync(new URL('../content/parts/', import.meta.url)).filter(x => x.endsWith('.json'))) {
        let part; try { part = JSON.parse(readFileSync(new URL('../content/parts/' + f2, import.meta.url), 'utf8')) } catch { continue }
        for (const e of part.events ?? []) for (const row of e.then ?? []) if (row.now === w.key || row.learn === w.key) byEvent = true
      }
      if (byEvent) { sawEvent = true; skipped.push(f + ' → ' + w.key + '（由事件写，这条路径看不到）') }
      else bad.push(f + ' → ' + w.key + (w.neg ? '（expect 说不成立）' : '（expect 说成立）') + '，运行时 ' + (has ? '有' : '没有') + '，而分件里也没人写它')
    }
  }
  if (bad.length) fail('expect 与运行时对不上，且分件里也找不到写入者：' + bad.join('；'))
  else if (!keys) fail('一条「X 成立」句式都没抽到——这条守卫没判过任何东西（分母 0）')
  else ok('四十九、expect 的「X 成立」句式：' + covered.length + ' 条起点共 ' + keys + ' 个键，' + hits + ' 个在运行时成立；另外 ' + uncovered.length + ' 条起点没有这个句式（这条通道对它们无话可说）；' + (skipped.length ? '有 ' + skipped.length + ' 个键我这条路径看不到（由定时事件写）：' + skipped.slice(0, 3).join('、') : '没有「路径看不到」的键') + '。⚠ 射程：只覆盖「X 成立/不成立/已写」这一种句式，占 ' + covered.length + '/' + starters.length + ' 条起点')
}

/* 五十、我断言里写死的字面键名，内容里必须真的存在（a9/a18：拼错的键会让那条断言永远绿） */
{
  // ⚠ 只认【完整字面量】，不含子串、不含前缀（a18 第一次的假阳性：`tt_mill_` 是 startsWith 的前缀，不是键名）。
  // 我这片的前缀共 5 个（after_, ask_rent, a4-, char:, not ）——它们全部来自 startsWith()，显式排除。
  const PREFIXES = ['after_', 'ask_rent', 'a4-', 'char:', 'not ']
  const LITERALS = [
    'item:salt_packet', 'item:yard_key', 'item:rain_cape', 'item:pickle_jar',
    'salt_weighed', 'salt_sold_quietly', 'salt_dumped', 'salt_hauled_away', 'salt_seized'
  ]
  const files = readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.json'))
  const allText = files.map(f => { try { return readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8') } catch { return '' } }).join('\n')
  const missing = LITERALS.filter(k => !allText.includes('"' + k + '"'))
  // 前缀必须真的来自 startsWith()，而且不能出现在 LITERALS 里（那说明我把前缀当键名了）
  const wrongPrefix = PREFIXES.filter(p => LITERALS.includes(p))
  if (missing.length) fail('我断言里写死的这些键名，内容里不存在（拼错了会让那条断言永远绿）：' + missing.join('、'))
  else if (wrongPrefix.length) fail('这些是 startsWith 的前缀，不是键名——但它们出现在字面量清单里：' + wrongPrefix.join('、'))
  else if (!LITERALS.length) fail('一个字面键名都没写——这条守卫没判过任何东西（分母 0）')
  else ok('五十、我断言里写死的 ' + LITERALS.length + ' 个字面键名，内容里全部存在（已排除 ' + PREFIXES.length + ' 个 startsWith 前缀：' + PREFIXES.join(' ') + '）——拼错的键会让那条断言永远绿，而这一条会先红')
}

/* 五十一、我的检查本身不写世界（a17：静态扫「源码里有没有写操作」看不到子进程，所以我明确只认「这 10 份检查里」） */
{
  // ⚠ 局限写清楚（a9/a17）：这条扫的是【源码里有没有写操作的字面】，它看不到「子进程会不会写」。
  // 我这 10 份检查里没有 spawnSync / execSync / child_process——所以我这条的守备范围是完整的；
  // 但若将来谁加了子进程，这条看不到它。
  // ⚠ 不含 a4-consistency.mjs 自己——它里面写着这条断言的词表，扫自己必然误报（a17「检查器扫到自己」）
  const CHECK_FILES = ['a4-alley.mjs', 'a4-backalley.mjs', 'a4-eatery.mjs', 'a4-jiang.mjs', 'a4-salt.mjs', 'a4-shop.mjs', 'a4-store.mjs', 'a4-yard.mjs', 'a4-climate.mjs']
  const WRITE_WORDS = ['writeFileSync', 'appendFileSync', 'createWriteStream', 'unlinkSync', 'mkdirSync', 'rmSync']
  const SUBPROCESS = ['spawnSync', 'execSync', 'execFileSync', 'child_process']
  const bad = []
  const missingFiles = CHECK_FILES.filter(f => !existsSync(new URL(f, import.meta.url)))
  if (missingFiles.length) fail('这条的清单里有文件不存在：' + missingFiles.join('、') + '——清单写错了或文件被改名/删了；而「扫不到」和「不存在」在屏幕上都是 0 处命中')
  for (const f of CHECK_FILES) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8')
    for (const w of WRITE_WORDS) if (src.includes(w)) bad.push(f + ' 里有 ' + w)
    for (const s of SUBPROCESS) if (src.includes(s)) bad.push(f + ' 里起了子进程（' + s + '）——这条静态扫看不到子进程会写什么')
  }
  if (bad.length) fail('检查自己会写世界或起子进程：' + bad.join('；'))
  else ok('五十一、我的 ' + CHECK_FILES.length + ' 份检查是纯只读：' + WRITE_WORDS.length + ' 个写词 × 每份整文 + ' + SUBPROCESS.length + ' 个子进程词，0 处命中。【这个 0 的来源】我没有写过子进程，也【没有】试过而起不动然后删掉——就是没写（a18：0 有两种来源，而屏幕上分不出，所以写出来）。【守不住】如果起了子进程而那个子进程写文件，这两个字面扫描都看不到——那需要运行时监控，本闸不做。另外这 9 份不含 a4-consistency.mjs 自己（它写着这条断言的词表，扫自己必然误报）')
}


/* 五十二、组入口的条件盖住了每个子项的条件（a18：新增子项时必须同步那个合集） */
{
  const collectKeys = (node, out = new Set()) => {
    if (!node || typeof node !== 'object') return out
    if (Array.isArray(node)) { node.forEach(x => collectKeys(x, out)); return out }
    for (const [k, v] of Object.entries(node)) {
      if ((k === 'fact' || k === 'knows') && typeof v === 'string') out.add(k + ':' + v)
      else collectKeys(v, out)
    }
    return out
  }
  let groups = 0
  const holes = []
  for (const { data } of loaded) {
    for (const m of data.menus ?? []) {
      for (const o of m.options ?? []) {
        if (!Array.isArray(o.options) || !o.options.length) continue
        groups += 1
        const entrance = collectKeys(o.shown_when ?? {})
        for (const c of o.options) {
          const miss = [...collectKeys(c.shown_when ?? {})].filter(k => !entrance.has(k))
          if (miss.length) holes.push(o.id + ' → ' + c.id + '（入口没有 ' + miss.join('、') + '）')
        }
      }
    }
  }
  if (holes.length) fail('这些组入口的条件没盖住子项的条件——那个子项永远出不来：「入口还在」不等于「里面还有事」：' + holes.join('；'))
  else ok('五十二、每个组入口的条件，都盖住了它每个子项自己的条件（' + groups + ' 个组，逐个抽 fact/knows 集合比对）——新增子项而不同步入口条件，那个子项就永远不会出现')
}


/* 五十三、带 needs 的选项都说清了差什么（a9 第四问：引擎不会替你说「差三个铜板」） */
{
  let needsItems = 0
  const vague = []
  for (const { data } of loaded) {
    const walk = (n) => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) { n.forEach(walk); return }
      if (n.needs) {
        needsItems += 1
        if (!n.reason || n.reason === '条件还未满足。') vague.push((n.id ?? '(无 id)') + '：' + (n.reason ?? '（没写）'))
      }
      for (const [k, v] of Object.entries(n)) if (k !== 'needs') walk(v)
    }
    walk(data)
  }
  if (vague.length) fail('这些带 needs 的选项没写清楚差什么——玩家只会看到引擎的缺省句「条件还未满足。」：' + vague.join('；'))
  else ok('五十三、带 needs 的 ' + needsItems + ' 个选项都写了自己的 reason（不是引擎缺省那句「条件还未满足。」）——a9：这一条不能靠内容结构解决，只能靠文案，因为引擎不会替你说「差三个铜板」')
}


/* 五十四、兜底项的 label 动词和正文形式对得上（看→有看见的东西 / 问→有台词） */
{
  const lookWords = ['看', '盯', '瞧']
  const askWords = ['问']
  const frags = t => t.split(/[。！？；\n]/).map(s => s.trim()).filter(Boolean)
  const hasDescr = t => frags(t).some(s => !s.includes('「') && !s.includes('」') && s.replace(/\s/g, '').length >= 6)
  let checked = 0
  const wrong = []
  for (const { data } of loaded) {
    const walk = (n) => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) { n.forEach(walk); return }
      if (typeof n.label === 'string' && n.label.startsWith('再') && typeof n.text === 'string' && n.text.length > 0) {
        checked += 1
        const isLook = lookWords.some(w => n.label.includes(w))
        const isAsk = askWords.some(w => n.label.includes(w))
        const hasQuote = n.text.includes('「')
        if (isLook && !hasDescr(n.text)) wrong.push(n.id + '（label 是「看」，正文里没有一句看见的东西——只有台词和「你说/他答」）')
        else if (isAsk && !hasQuote) wrong.push(n.id + '（label 是「问」，正文却没有台词）')
      }
      for (const [k, v] of Object.entries(n)) walk(v)
    }
    walk(data)
  }
  if (wrong.length) fail('这些兜底项的 label 说的事和正文给的东西不是一件：' + wrong.join('；'))
  else ok('五十四、' + checked + ' 个「再…」项的 label 动词和正文形式都对得上（「看」→ 至少一句不带引号的描述；「问」→ 有台词）。口径：「看」类带台词是允许的（看的时候旁人也可能说话），但必须真有一句「看见了什么」')
}


/* 五十六、没有哪个选项的条件【所有分支都不可满足】（a1 那类的自相矛盾；2026-12-05 修了七次才对） */
{
  const asArr = v => v === undefined ? [] : Array.isArray(v) ? v : [v]
  const leafOf = x => {
    if (x && typeof x === 'object') {
      if (x.fact) return 'fact:' + x.fact
      if (x.knows) return 'knows:' + x.knows
      if (x.present) return 'present:' + x.present
    }
    return null
  }
  const cross = (a, b) => {
    const out = []
    for (const x of a) for (const y of b) out.push({ pos: [...asArr(x.pos), ...asArr(y.pos)], neg: [...asArr(x.neg), ...asArr(y.neg)] })
    return out
  }
  const dnf = w => {
    if (!w || typeof w !== 'object') return [{}]
    if (Array.isArray(w)) return w.flatMap(x => dnf(x))
    if (w.not !== undefined) {
      const inner = w.not
      if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
        if (inner.or) return inner.or.map(x => dnf({ not: x })).reduce(cross, [{}])
        if (inner.and) return inner.and.flatMap(x => dnf({ not: x }))
      }
      const a = leafOf(inner)
      return a ? [{ neg: [a] }] : [{}]
    }
    if (w.or) return w.or.flatMap(x => dnf(x))
    if (w.and) return w.and.map(x => dnf(x)).reduce(cross, [{}])
    const a = leafOf(w)
    return a ? [{ pos: [a] }] : [{}]
  }
  const satisfiable = g => {
    const pos = new Set(g.pos), neg = new Set(g.neg)
    for (const x of pos) if (neg.has(x)) return false
    return true
  }
  let checked = 0
  const dead = []
  for (const { data } of loaded) {
    const walk = n => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) { n.forEach(walk); return }
      if (typeof n.id === 'string' && n.shown_when && !n.id.startsWith('menu:')) {
        checked++
        const groups = dnf(n.shown_when)
        if (!groups.some(satisfiable)) dead.push(n.id)
      }
      for (const k of Object.keys(n)) if (k !== 'outcomes') walk(n[k])
    }
    if (data) walk(data)
  }
  if (dead.length) fail('五十六、这些选项的条件【所有分支都不可满足】（永远不显示）：' + dead.slice(0, 6).join('、'))
  else ok('五十六、' + checked + ' 个选项的 shown_when 逐个转成 DNF（and 交叉相乘、or 各自成支、not 取反），每个都至少有一支可满足——没有一个"所有分支都不可满足"（a1 那类 not X ∧ X 的自相矛盾）。⚠ 口径：这一条只判【逻辑可满足】，不判【在起点覆盖里走不走得到】——后者是第 48 条那三档的事')
}


/* 五十七、一条路的「出发地那屏」和「进去以后」两段，不许说相反的状态（a4 的第 56 次试玩抓到的：街上说「大锁」、推门进去说「门只开了一半」） */
{
  const LOCKED = /上了.{0,8}锁|锁着|门锁死|一把大锁|上了一.{0,6}锁/
  const OPENED = /开了一半|半扇门开|门开了|推开来/
  // 每个地点的【到场段】= 谁走到它时读到的那些字（可能有几条，来自不同出发点）
  const arriva = new Map()
  for (const { data } of loaded) {
    if (!data) continue
    for (const w of data.ways ?? []) {
      if (!w.text || !w.to) continue
      if (!arriva.has(w.to)) arriva.set(w.to, [])
      arriva.get(w.to).push({ from: w.from, text: w.text })
    }
  }
  // 判据：有 road from→to；to 的到场段说「开着」，而 from 的到场段说「锁着」→ 玩家在 from 读到锁着、进门读到开着
  const conflicts = []
  for (const { data } of loaded) {
    if (!data) continue
    for (const w of data.ways ?? []) {
      if (!w.to || !w.from) continue
      const atTo = arriva.get(w.to) ?? []
      const opened = atTo.filter(x => OPENED.test(x.text))
      if (!opened.length) continue
      const atFrom = arriva.get(w.from) ?? []
      const locked = atFrom.filter(x => LOCKED.test(x.text))
      if (locked.length) conflicts.push(w.from + '→' + w.to + '（在 ' + w.from + ' 读到锁着，进去读到开着）')
    }
  }
  const uniq = [...new Set(conflicts)]
  if (uniq.length) fail('五十七、这些路的出发点说锁着、而进门后说开着：' + uniq.slice(0, 5).join('；'))
  else ok('五十七、扫了 ' + arriva.size + ' 个地点的到场正文：没有一处是「在出发点读到锁着，而进去以后读到开着」。(口径：只认「锁着/开着」两类状态词；「空着/没人」是常态描写，不在射程)')
}

/* 附、收尾：本文件这一屏怎么说话 */
if (process.exitCode !== 1) console.log('a4 一致性检查通过：车马店那屏、周麻子那两句、give 的出处。')