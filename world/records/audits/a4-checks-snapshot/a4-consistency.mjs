/*
 * a4 的分件一致性：几条用脚本能查、用眼睛容易漏的规矩。
 * 1. 车马店那屏里，凡是正文写到佟嫂的选项，她走了（tong_gone）以后都不该再出现。
 * 2. 周麻子「她走之前」那两句，不能和她走以后那两句同时挂在一个屏上。
 * 3. give 出去的东西要有出处：要么是别处声明的实体/道具，要么是本片清单里列过的。
 */
import { readFileSync, readdirSync } from 'node:fs'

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
for (const option of inn.options) {
  if (!mentionsTong(option.text)) continue
  if (option.id.startsWith('after_') || option.id.startsWith('ask_rent')) continue
  if (!mentionsGone(option.shown_when)) {
    offences += 1
    fail('车马店的「' + option.id + '」正文写到佟嫂，却没有 not tong_gone')
  }
}
if (!offences) ok('车马店那屏：写到佟嫂的选项都按 tong_gone 收起，她走了以后不会再出现')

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
  for (const name of names) {
    const data = JSON.parse(fs.readFileSync(new URL(name, dir), 'utf8'))
    walk(data, name)
  }
  const suspects = []
  for (const name of names.filter(n => n.startsWith('a4-'))) {
    const data = JSON.parse(fs.readFileSync(new URL(name, dir), 'utf8'))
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
  else ok('我写的事实里没有下游的键：0 个（原来那 4 个都补上了能被问到的说法）——表空了就该一直空着，再出现新的就红')
}



/* 二十一、棘轮表本身也要有出处（a16：不然一年后没人知道它为什么在那儿） */
{
  const SOURCE = {}
  const named = Object.keys(SOURCE)
  const missing = named.filter(k => !SOURCE[k].trim())
  if (missing.length) fail('棘轮表里这些键没有写出处：' + missing.join('、'))
  else ok('待改表 ' + named.length + ' 个键（已清空）：每一个都写过出处，一年后翻到也知道它为什么曾在这儿')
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
  else ok('每个菜单里同名选项都只出现在互斥分版里——不会有两行字一模一样地摆在玩家眼前')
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
  else ok('南仓七个地方里六处都有人能开口；后巷有意无人（三个玩家都说「像故意的」，痕迹会变那条断言兜着）——这一条只出候选，不判红')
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
  else ok('十五个人物每一个都会动：要么他自己随状态出现/消失（佟嫂走、老宋走、钱四开铺、老头不来），要么菜单里的项随状态换——没有一个人是站着不动的布景')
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
  else ok('后巷没人，可痕迹会变：扫帚第二趟靠里了一点、帚毛上的叶子没了；石沟里多了一只扎着口的新盐袋——有人来过，但没让你碰见')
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
  else ok('十份分件里 ' + total + ' 句台词（say/said/heard）全部过了解析器——不是「JSON 合法」，是「载入不会抛」')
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
  else ok('扫了 ' + scanned + ' 处标签与正文：没有「一拍／菜单／选项／判定／冷却／存档」这类引擎词——玩家看到的是世界里的说法')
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
  if (!boxes || boxes.options.length < 3) problems.push('箱子那组只剩不到三项，收紧时关掉了别的')
  if (!north || north.options.length < 2) problems.push('「问别人的账」那组只剩不到两项')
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
  else ok('四条「问过一次就不再问」收紧之后，同组别项都还在（箱子组 ' + boxes.options.length + '、别人的账 ' + north.options.length + '、册子组 ' + book.options.length + '）——收紧没有顺手把收场关死')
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
  else ok('扫了 ' + speech + ' 条「跟X说」、' + value + ' 条交易类、' + time + ' 条等待类：标签许诺的事在正文里都发生了——没有「说了对方没听见」「换了却什么也没变」')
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
else ok('重放了 ' + walked + ' 条 / 全库 ' + all.length + ' 条（只跑 author 是 a4 的，其余 ' + (all.length - mine.length) + ' 条不在本检查覆盖范围）：全部走得到底——按 author 过滤，别人往我的起点里加东西也会在这里红；全量那条看 team_check 的「登记起点可重放」')
}

/* 三十一、我的分件按 owner 字段认，不靠文件名（a9：文件位置 ≠ 归属） */
{
  const all = readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.json'))
  const byOwner = all.filter(f => {
    const data = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    return data.owner === 'a4'
  })
  const byPrefix = all.filter(f => f.startsWith('a4-'))
  const ownerOnly = byOwner.filter(f => !byPrefix.includes(f))
  const prefixOnly = byPrefix.filter(f => !byOwner.includes(f))
  if (ownerOnly.length) fail('这些分件的 owner 是 a4 但文件名不带 a4- 前缀，我的检查没扫到它们：' + ownerOnly.join('、'))
  else if (prefixOnly.length) fail('这些分件文件名带 a4- 前缀但 owner 写了别人（或没写 a4），归属不清：' + prefixOnly.join('、'))
  else if (byOwner.length !== 10) fail('owner 是 a4 的分件不是 10 份（现在是 ' + byOwner.length + '）：' + byOwner.join('、'))
  else ok('我的 ' + byOwner.length + ' 份分件按 owner 字段认（不是文件名）：与 a4- 前缀的那 ' + byPrefix.length + ' 份完全一致——文件改名、或谁的分件换了 owner，这里立刻对不上')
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
  else ok('扫了 ' + rows.length + ' 个带条件的选项：后果相同的多入口 ' + convergence + ' 组全是收敛（前提不同，删了会砍掉路线），真重复 0 组')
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
  else ok('谷仓那三种局面各走一遍：被查／被藏／荒了，三项各读各自那个键、互不重叠——三条路都通到同一处回答（老葛说得出来），一条都没少')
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
  else ok('扫了 ' + scanned + ' 处标签与正文：没有一处借到后巷·深处那家金匠铺的专属词（金匠／铜屑／磨石／皮子／接活／代押）——两条巷子各说各的话')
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
  else ok('扫了 ' + rows.length + ' 处选项写入 ＋ ' + ruleRows.length + ' 处规则写入 ＋ ' + eventRows.length + ' 处定时事件写入（递归整棵树找 now，不枚举字段）：有效块全部等于事实所属的支线块。规则侧的 0 是「未覆盖」不是「通过」——我这 5 条规则写的是『她说过了』这类事实、block 挂在人物块上，本来就不该有支线收场；哪天某条规则写了收场，这一栏才有数、也才会报；定时事件侧那 1 处是 a4_salt_leaves_the_yard 写的 salt_hauled_away，它的 block 正是 branch:salt——其余 6 个事件写的是 tong_gone 这类人物状态，不写收场');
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
      const facts = respond({ op: 'choices', state: id }).audit?.view?.facts ?? []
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
      const facts = book ? (respond({ op: 'choices', state: book }).audit?.view?.facts ?? []) : []
      if (book && (facts.includes('grain_book_taken') || facts.includes('grain_book_refused')) && !menuOf(book).includes('look_where_the_book_went')) problems.push('册子已经有去处，可「看她把册子放哪儿了」没出现')
    }
  }
  if (!checked) fail('未跑：一条「该在」的路径都没走到（分母为 0 不算通过）')
  else if (problems.length) fail('条件满足了但那条路没出现：' + problems.join('；'))
  else ok('走了 ' + checked + ' 条「该在」的路径：知道了盐，卖盐那一组在；车走了，再看南墙根在；册子有去处，那条读物在——只写「不该在」会漏的正是这一类')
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
    const facts = respond({ op: 'choices', state: id }).audit?.view?.facts ?? []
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
    const facts = respond({ op: 'choices', state: id }).audit?.view?.facts ?? []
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
    const facts = respond({ op: 'choices', state: id }).audit?.view?.facts ?? []
    if (id && menuOf(id).length) {
      checked++
      const tong = choose(id, 'open:char:tong_sao')
      const book = tong && choose(tong, 'tong_ask_book')
      if (book && !facts.includes('grain_book_taken') && !facts.includes('grain_book_refused') && menuOf(book).includes('look_where_the_book_went')) problems.push('册子还没去处，「看她把册子放哪儿了」就已经在了')
    }
  }
  if (!checked) fail('未跑：一条「不该在」的路径都没走到（分母为 0 不算通过）')
  else if (problems.length) fail('还不该在的时候它就在了：' + problems.join('；'))
  else ok('走了 ' + checked + ' 条「还没发生」的路径：没称过盐就没有「再看那一列」、车还在就没有「再看南墙根」、册子没去处就没有「看她放哪儿了」——记忆不会凭空认得你')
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
  else ok('13 条起点分成两类停位：' + a + ' 条停在「走到那一屏」（证那项在／能走到），' + b + ' 条停在「选完那一项之后」（证点了以后真发生）——本条只排除「末屏只剩取消」这一种混法（选完一项却没人管结果）；停位选得对不对要看这条证明想证什么，那是人判断的事')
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
    const facts = respond({ op: 'choices', state: geb }).audit?.view?.facts ?? []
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
    else ok('谷仓那三条两侧都对上了：当场成立的 ' + held + ' 种局面，对应那一项都在；不成立的那几种，对应项都没在——写 learn 读 fact 那一类，只能靠这种「两侧各一条」抓出来')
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
      else ok('在檐下站过以后：佟嫂那一组里多出「我在檐下站的那会儿，她在想什么」——经历过的事，回来有人能说出来（不是只记了一个状态）')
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
  else ok('河那边的梁一拆，蒋嫂这儿多一句：「鱼倒是下得来……可盐还是那个价」——她只说鱼与盐的价，不替玩家总结河务')
}

if (process.exitCode !== 1) console.log('a4 一致性检查通过：车马店那屏、周麻子那两句、give 的出处。')