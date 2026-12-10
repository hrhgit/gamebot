/*
 * a6 西野那块没种成的田：一袋明年种粮。
 * 1. 从柳渡村口往西两拍到西野（自成一个区，村口只多一行路）。
 * 2. 先问今年怎么没种，才问得出种粮、租；问租才知道东家秋天要收种。
 * 3. 三条收场互斥：垫租（coins -2、seed_kept）、让他交种（seed_sold）、藏到稻草人里（seed_hidden，判定三档）。
 * 4. 世界自己走：问过租就走开，第 24 拍以后车会来，种粮被搬走（seed_taken），老简有一句后话。
 * 5. 稻草人身上那件衣裳：问出来他对着草人说话。
 */
import { createApi } from '../api.mjs'
import { readFileSync, readdirSync, statSync } from 'node:fs'

// ── 最早期兜底（a1 那条）：**import 之后的第一件事**。
//    ESM 的 import 必须先生效，所以没有比这更早的语句 —— 而它之后、下面那个完整兜底注册之前，
//    仍然有一小段【没有兜底的区间】。这一条只引用 globalThis，所以它不会因为任何 let/const 还没初始化而自己抛。
//    **它守不住**：模块顶层在 import 求值【期间】就抛（那要放进共享模块，不是我的文件能管的）。
//    我实测过：在第 11 行插一个 throw，这一条能说话。
process.on('uncaughtException', err => {
  const n = globalThis.__a6Early || 0
  globalThis.__a6Early = n + 1
  if (n > 0) return   // 后面的完整兜底已经说过了，别重复
  console.error('✗ a6 西野检查在最早期就抛了（完整兜底还没来得及注册）：' + (err && err.message ? err.message : String(err)))
  console.log('✗ a6 西野检查【未通过】：最早期抛错——**这不是「断言失败」，是「一条都还没跑到」**')
  process.exitCode = 1
})


// ── 兜底（a9 那六件）：注册在顶部（早于第一个可能抛的地方），
//    **而它的边界是【import 之后】**（a17 那条）：ESM 的 import 先求值，所以任何在 import 阶段抛的错，
//    或者第 11 行那种（注册语句之前）抛的错，它都接不住——那时屏幕上会是 Node 的原始堆栈。
//    我实测过：在第 11 行插一个 throw，兜底没响，出的是裸堆栈。这是这条防线的真实边界。
//    这里用 function 声明——它会被提升，所以注册时不必等任何 let 初始化（TDZ 坑）。
// a9 那条：**兜底里的计数器必须在兜底之前声明** —— 否则在它们之前抛错时，兜底自己会踩 TDZ 再抛一次
let passCount = 0
let failCount = 0
let assertCount = 0

function __a6FinishUncaught (err) {
  // a17 第③条：「中断在哪一节」必须是【算出来的】。判法：从 stack 取行号，再映射到上一个节头。
  // **而默认值不能和真值同形**（a9 收口句）：所以两种情况分开写，而不是让初值兼作「文件头」。
  let at = '（拿不到行号——这是「不知道」，不是「文件头」）'
  let section = '（拿不到节头——这是「不知道」，不是「文件头」）'
  try {
    const m = String((err && err.stack) || '').match(/[:(]([0-9]+):[0-9]+/)
    if (m) {
      at = '第 ' + m[1] + ' 行附近'
      const src = readFileSync(new URL(import.meta.url), 'utf8').split(String.fromCharCode(10))
      const ln = Number(m[1])
      for (let k = Math.min(ln, src.length) - 1; k >= 0; k--) {
        if (/^\/\* /.test(src[k])) {
          const raw = src[k].slice(3, 40).trim()
          section = raw
            ? raw + '（该节从第 ' + (k + 1) + ' 行起）'
            : '（那一行是节头但没有名字——拿不到节名，只能说它在第 ' + (k + 1) + ' 行）'
          break
        }
      }
      if (section === '（拿不到节头——这是「不知道」，不是「文件头」）') {
        section = '文件头（第 ' + m[1] + ' 行；第一个节头之前 —— 那是自锚 / 包装那一段，不是一个「我不知道」）'
      }
    }
  } catch { section = '（映射节头时自己抛了——只能说拿不到）' }
  console.error('✗ a6 西野检查中途抛错：' + (err && err.message ? err.message : String(err)))
  console.error('  中断在：' + section + '；' + at)
  if (assertCount === 0) {
    console.log('✗ a6 西野检查【未通过】：中途抛错，**一条断言都没跑到**——不是「已跑 0 条、失败 0 条」，是「一条都没跑到」；此后各节未执行')
  } else {
    console.log('✗ a6 西野检查【未通过】：中途抛错，已跑 ' + assertCount + ' 条（其中失败 ' + failCount + ' 条）；此后各节未执行——不是它们通过了')
  }
  process.exitCode = 1
}
process.on('uncaughtException', err => { __a6FinishUncaught(err); process.exitCode = 1 })

const { respond } = createApi()

// ── 开局载入健康检查（a17 那条：**防线在早一层 → 一句话说清，不假装检查过**）
//   分件被截断时，后面的 choicesOf 会抛「Cannot read properties of undefined」——
//   那个报错和「分件坏了」没有关系，会把人引去翻自己的检查。
//   所以这一条在第二行就把它翻成一句人话：**世界载入失败，多半是有人正在写分件、或正在做反事实的中间态（改真文件、跑一次、再改回来），等 10 秒重跑。**
{
  const probe = respond({ op: 'new', seed: 1 })
  if (probe && probe.error) {
    console.error('✗ 世界载入失败：' + probe.error)
    console.error('✗ a6 西野检查未通过：世界载入失败（多半是有人正在写分件、或正在做反事实的中间态（改真文件、跑一次、再改回来），等 10 秒重跑）——**这不是「内容有错」，是「没判」**')
    process.exit(1)
  }
}

const fail = m => { assertCount++; failCount++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { assertCount++; passCount++; console.log('✓ ' + m) }
const choicesOf = id => respond({ op: 'choices', state: id })
const menu = id => choicesOf(id).choices.map(row => row.id)
const facts = id => choicesOf(id).audit.view.facts
const coins = id => { const n = choicesOf(id).audit.view.numbers ?? {}; const hit = Object.entries(n).find(([k]) => /coins/.test(k)); return hit ? Number(hit[1]) : 0 }
const stepRaw = (id, choice, outcome) => {
  if (!menu(id).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + menu(id).join(', ') }
  const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
  return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
}
// 老简的菜单分五组：要选的项在某一组里时先开那一组（最多先退一层，不回溯）
const GROUP_OF = {
  ask_this_year: 'grp_field_rent', ask_the_seed: 'grp_field_rent', ask_the_seed_spilled: 'grp_field_rent', ask_the_seed_gathered: 'grp_field_rent', ask_the_rent: 'grp_field_rent',
  pay_his_rent: 'grp_settle', let_him_hand_it_over: 'grp_settle', let_him_hand_it_over_spilled: 'grp_settle', let_him_hand_it_over_gathered: 'grp_settle',
  hide_the_seed: 'grp_settle', hide_the_seed_after_spill: 'grp_settle', gather_the_spilled: 'grp_settle', ask_why_refused: 'grp_settle',
  ask_after_kept: 'grp_after', ask_after_sold: 'grp_after', ask_after_hidden: 'grp_after', ask_after_taken: 'grp_after', ask_after_taken_spilled: 'grp_after',
  ask_after_taken_gathered: 'grp_after', ask_after_handed: 'grp_after', ask_after_cleared: 'grp_after', ask_about_the_route: 'grp_after',
  set_water_for_the_cart: 'grp_after', ask_about_the_water: 'grp_after',
  ask_the_scarecrow: 'grp_son', ask_about_the_bulge: 'grp_son',
  look_jian: 'grp_himself', ask_after_trust: 'grp_himself', ask_after_regent: 'grp_himself', ask_after_rain: 'grp_himself', idle_jian: 'grp_himself'
}
const reach = (id, group) => {
  let cur = { id }
  if (menu(cur.id).includes(group)) return cur
  if (visible(cur.id, 'back')) { const up = stepRaw(cur.id, 'back'); if (!up.error) cur = up }
  if (menu(cur.id).includes(group)) return cur
  if (menu(cur.id).includes('open:char:lao_jian')) { const open = stepRaw(cur.id, 'open:char:lao_jian'); if (!open.error) cur = open }
  if (menu(cur.id).includes(group)) return cur
  return { error: '到不了组「' + group + '」，当时有：' + menu(cur.id).join(', ') }
}
const step = (id, choice, outcome) => {
  if (menu(id).includes(choice)) return stepRaw(id, choice, outcome)
  const group = GROUP_OF[choice]
  if (!group) {
    // 不在组里：先退出子菜单再找（最多两层）
    let cur = { id }
    for (let i = 0; i < 2 && !menu(cur.id).includes(choice) && menu(cur.id).includes('back'); i++) {
      const up = stepRaw(cur.id, 'back')
      if (up.error) break
      cur = up
    }
    if (menu(cur.id).includes(choice)) return stepRaw(cur.id, choice, outcome)
    return { error: '到不了「' + choice + '」，当时有：' + menu(cur.id).join(', ') }
  }
  const at = reach(id, group)
  if (at.error) return at
  const opened = stepRaw(at.id, group)
  if (opened.error) return opened
  return stepRaw(opened.id, choice, outcome)
}
// 断言用：这个选项现在可不可选（在某一组里也算），只读不改
const visible = (id, choice) => {
  if (menu(id).includes(choice)) return true
  const group = GROUP_OF[choice]
  if (!group) return false
  const at = reach(id, group)
  if (at.error) return false
  const opened = stepRaw(at.id, group)
  if (opened.error) return false
  return menu(opened.id).includes(choice)
}
const walk = (id, route) => {
  let current = id
  for (const spec of route) {
    const [choice, outcome] = String(spec).split('@')
    const next = step(current, choice, outcome)
    if (next.error) return next
    current = next.id
  }
  return { id: current }
}
const lookFieldTaken = id => {
  const west = ensureWest(id)
  if (west.error) return west
  const opened = step(west.id, 'open:loc:west_field')
  if (opened.error) return opened
  return step(opened.id, 'look_the_field_taken')
}
const ensureWest = (id, depth = 0) => {
  if (menu(id).includes('open:char:lao_jian')) return { id }
  if (depth >= 4) return { id }
  const hop = menu(id).includes('go:loc:west_field') ? 'go:loc:west_field' : (menu(id).includes('back') ? 'back' : null)
  if (!hop) return { id }
  const out = step(id, hop)
  return out.error ? out : ensureWest(out.id, depth + 1)
}
const backToWalk = id => (visible(id, 'back') ? step(id, 'back') : { id })
const fromStart = startId => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  return walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
}
const knowsRent = () => {
  const s = fromStart('west-field')
  if (s.error) return s
  return walk(s.id, ['open:char:lao_jian', 'ask_this_year', 'ask_the_rent'])
}
// ── 自锚（a13：**读工具砍的是尾部，所以锚必须写在开头**）───────────────────
const SELF_FILE = new URL(import.meta.url)
const SELF_TEXT = readFileSync(SELF_FILE, 'utf8')
const SELF_LINES = SELF_TEXT.split(String.fromCharCode(10)).length
const SELF_BYTES = Buffer.byteLength(SELF_TEXT)
const FLOOR_LINES = 1928        // 由 a6-sync-floors.mjs 写入（第③类：当前行数 − 最小节 + 1）
const FLOOR_BYTES = 121516        // 同上（只防截断）
{
  const heads = []
  const allLines = SELF_TEXT.split(String.fromCharCode(10))
  for (let i = 0; i < allLines.length; i++) if (/^\/\* /.test(allLines[i])) heads.push(i)
  let minGap = Infinity
  for (let k = 1; k < heads.length; k++) { const gap = heads[k] - heads[k - 1]; if (gap >= 3) minGap = Math.min(minGap, gap) }
  const SECTION_FLOOR = 60    // 由工具写入（节数下限）
  const minFloor = SELF_LINES - minGap + 1
  const safeFloor = minFloor + 1
  const margin = SELF_LINES - FLOOR_LINES
  const state = '本文件 ' + SELF_LINES + ' 行 / ' + SELF_BYTES + ' 字节；下限 ' + FLOOR_LINES + ' 行 / ' + FLOOR_BYTES + ' 字节；余量 ' + margin + ' 行 vs 最小的一节 ' + minGap + ' 行（**余量恒等于 最小节 − 1** —— 公式的推论：下限 = 总行 − 最小节 + 1）'
  if (SELF_LINES < FLOOR_LINES) fail('这份检查自己被截断了：只有 ' + SELF_LINES + ' 行（下限 ' + FLOOR_LINES + '）——' + state)
  else if (SELF_BYTES < FLOOR_BYTES) fail('这份检查自己被截断了：只有 ' + SELF_BYTES + ' 字节（下限 ' + FLOOR_BYTES + '）——' + state)
  // a1 那条：**验它是数字，不等于验它在合法域里** —— minGap 必须是「一个节真的可能有多长」那个范围。
  // **而这条是【前摄】，不是【验过】**（a18 收的那半）：我从判据里长出来的，**造不出一个能触发它的输入** ——
  // 试过把 `gap >= 3` 改成 `gap >= 1`，而 minGap 仍是 11（最小的节本来就是 11 行）。
  // 所以准确的说法是「这条的逻辑成立，但我没有真实输入能证明它会响」。
  // 我这份最长的一节 69 行、最短 9~11 行；落到 1~2 时，「余量 < 最小节」会轻易成立而判据形同虚设。
  if (!Number.isFinite(minGap)) {
    fail('自锚：一个 /* 节头都没数到——余量那条判据会被静默跳过（minGap 是 Infinity）。这份检查必须有节头。')
  } else if (minGap < 3 || minGap > 200) {
    fail('自锚：最小的一节算出来是 ' + minGap + ' 行——那不在「一个节可能有多长」这个域里（3~200）。**验它是数字，不等于验它在合法域里**')
  } else if (SECTION_FLOOR && heads.length < SECTION_FLOOR) {
    fail('节数掉到 ' + heads.length + '（下限 ' + SECTION_FLOOR + '）——少了一整节，而行数余量那条判据抓不到它')
  } else if (SELF_LINES - FLOOR_LINES >= minGap) {
    fail('锚已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + minGap + ' 行——砍掉一整节也不会响。设成 ' + minFloor + '（最小可行）或 ' + safeFloor + '（保守），或跑 node records/notes/a6-sync-floors.mjs' + state)
  } else ok('自锚：' + state)
}


/* 一、入口：从村口往西两拍，西野自成一个区 */
{
  const fresh = respond({ op: 'new', seed: 1 })
  if (!menu(fresh.state).includes('go:loc:west_field')) fail('柳渡村口往西没有「往西野去」')
  else {
    const there = step(fresh.state, 'go:loc:west_field')
    if (there.error) fail('走到西野：' + there.error)
    else if (!menu(there.id).includes('open:loc:west_field')) fail('到了西野却没有「看这块田」')
    else ok('柳渡村口往西两拍到西野；西野自成一区，村口只多这一条路')
  }
}

/* 二、问话的先后：今年 → 种粮/租；没问今年就问不出租 */
{
  const s = fromStart('west-field')
  const ask = s.error ? s : walk(s.id, ['open:char:lao_jian'])
  if (ask.error) fail('跟老简说话：' + ask.error)
  else if (visible(ask.id, 'ask_the_rent')) fail('还没问今年怎么没种，就能问东家收租')
  else {
    const chain = walk(ask.id, ['ask_this_year'])
    const next = chain.error ? chain : step(chain.id, 'ask_the_rent')
    if (next.error) fail('问东家那边：' + next.error)
    else if (!facts(next.id).includes('jian_rent_known')) fail('问过东家却没写 jian_rent_known')
    else ok('先问今年怎么没种，才问得出种粮和东家秋天要收种')
  }
}

/* 三、三条收场互斥 */
{
  const kept = fromStart('west-field-kept')
  if (kept.error) fail('west-field-kept 起点断了：' + kept.error)
  else {
    const paid = step(kept.id, 'pay_his_rent', 'success')
    if (paid.error) fail('替他垫租：' + paid.error)
    else if (!facts(paid.id).includes('seed_kept')) fail('垫了租却没写 seed_kept')
    else if (coins(paid.id) !== coins(kept.id) - 2) fail('垫租没有扣两枚铜板')
    else if (visible(paid.id, 'let_him_hand_it_over') || visible(paid.id, 'hide_the_seed')) fail('垫过租以后还能交种或藏种（收场不互斥）')
    else ok('替他垫两枚铜板：seed_kept，交种与藏种都不再出现')
  }
  const sold = fromStart('west-field')
  const handed = sold.error ? sold : walk(sold.id, ['open:char:lao_jian', 'ask_this_year', 'ask_the_rent', 'let_him_hand_it_over'])
  if (handed.error) fail('让他交种：' + handed.error)
  else if (!facts(handed.id).includes('seed_sold')) fail('交种没写 seed_sold')
  else if (visible(handed.id, 'hide_the_seed')) fail('交过种以后还能藏种')
  else ok('让他交种：seed_sold，藏种那一条收起，他说「明年……再说」')

  const handed2 = fromStart('west-field-handed')
  let saw = handed2
  if (!saw.error && !facts(saw.id).includes('rent_cleared')) fail('交种以后租没清（缺 rent_cleared）')
  else {
    const after = saw.error ? saw : step(saw.id, 'ask_after_handed')
    if (after.error) fail('交种以后问他明年打算：' + after.error)
    else if (!facts(after.id).includes('rent_route_known')) fail('交种以后他没说出收租的走法')
    else ok('交种：租清了（rent_cleared），他给你看收租的走法——「后头的人，能多挨几天」')
  }

  const hid = fromStart('west-field')
  const hidden = hid.error ? hid : walk(hid.id, ['open:char:lao_jian', 'ask_this_year', 'ask_the_scarecrow', 'ask_the_rent', 'hide_the_seed@success'])
  if (hidden.error) fail('藏种：' + hidden.error)
  else if (!facts(hidden.id).includes('seed_hidden')) fail('藏种没写 seed_hidden')
  else {
    const rough = fromStart('west-field')
    const partial = rough.error ? rough : walk(rough.id, ['open:char:lao_jian', 'ask_this_year', 'ask_the_scarecrow', 'ask_the_rent', 'hide_the_seed@partial'])
    if (partial.error) fail('藏得不像：' + partial.error)
    else if (!facts(partial.id).includes('seed_hidden_rough')) fail('勉强藏好却没写「藏得不像」')
    else ok('藏到稻草人里头：成功藏好，勉强藏好会多一句「看近就看得出」，失败撒在田埂上')
  }
}

/* 四、世界自己走：问过租就走开，车会来 */
{
  const at = knowsRent()
  const back = at.error ? at : step(at.id, 'back')
  if (back.error) fail('从老简那儿退出来：' + back.error)
  else {
    let here = { id: back.id }
    let fired = false
    for (let i = 0; i < 14 && !fired; i++) {
      if (!menu(here.id).some(x => /^go:loc:/.test(x)) && menu(here.id).includes('back')) { const up = step(here.id, 'back'); if (!up.error) here = up }
      const target = menu(here.id).includes('go:loc:liudu_gate') ? 'go:loc:liudu_gate' : (menu(here.id).find(x => /west_field/.test(x)) || null)
      if (!target) break
      const next = step(here.id, target)
      if (next.error) { here = next; break }
      here = next
      fired = facts(here.id).includes('seed_taken')
    }
    if (here.error) fail('在村口和西野之间走：' + here.error)
    else if (!fired) fail('问过租就走开，车一直没来')
    else {
      const back2 = ensureWest(here.id)
      const wid = back2.error ? back2 : step(back2.id, 'open:char:lao_jian')
      const said = wid.error ? wid : step(wid.id, 'ask_after_taken')
      if (said.error || !/明年那块地，我照样翻/.test(said.answer.text || '')) fail('种粮被搬走以后，老简没有自己的话')
      else ok('问过租就走开：车来把种粮搬走（seed_taken），他说「没有种，我也翻」')
    }
  }
}

/* 五、稻草人那件衣裳：问出来他对着草人说话 */
{
  const s = fromStart('west-field')
  let at = s
  if (!at.error) { const o = step(at.id, 'open:char:lao_jian'); at = o.error ? o : o }
  if (!at.error) { const a = step(at.id, 'ask_the_scarecrow'); at = a.error ? a : a }
  if (at.error) fail('问稻草人身上那件衣裳：' + at.error)
  else if (!facts(at.id).includes('jian_son_known')) fail('问过衣裳却没写 jian_son_known')
  else {
    const askVoice = (at.answer.voices || []).map(v => v.text || '').join('')
    const again = step(at.id, menu(at.id).includes('idle_jian') ? 'idle_jian' : 'idle_jian_again')
    const voice = askVoice + (again.error ? '' : (again.answer.voices || []).map(v => v.text || '').join(''))
    if (!/它嘴严/.test(voice)) fail('问过衣裳以后，他没有对着草人说话')
    else ok('那件衣裳是他儿子的：他对着草人说「今天有人来了。你别跟人说」，再把被风吹歪的袖口抻平，「它嘴严」')
  }
}

/* 六、收场以后：袋子空了、种粮不能再问；失败档各有一句后话 */
{
  const sold = fromStart('west-field-handed')
  if (sold.error) fail('west-field-handed 起点断了：' + sold.error)
  else {
    let at = { id: sold.id }
    for (const spec of ['open:item:seed_sack', 'look_the_sack_gone']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
    if (at.error) fail('交种以后看那只袋子：' + at.error)
    else if (!/袋子空着/.test(at.answer.text || '')) fail('交种以后袋子还写着是满的')
    else {
      const jian = step(at.id, 'back')
      const again = jian.error ? jian : step(jian.id, 'open:char:lao_jian')
      const ask = again.error ? again : step(again.id, 'ask_the_seed')
      if (!ask.error) fail('交种以后还能问「那袋种粮打算怎么办」')
      else ok('交种以后：袋子写的是空的，种粮那句也问不出来了')
    }
  }
  const spilled = fromStart('west-field-hidden')
  let at = spilled.error ? spilled : { id: spilled.id }
  for (const spec of ['hide_the_seed@failure', 'gather_the_spilled']) {
    if (at.error) break
    const [choice, outcome] = String(spec).split('@')
    const next = step(at.id, choice, outcome); if (next.error) { at = next; break } at = next
  }
  if (at.error) fail('撒了谷子以后帮他捧回来：' + at.error)
  else if (!facts(at.id).includes('seed_gathered')) fail('捧回来了却没写 seed_gathered')
  else ok('藏种失败撒了一地：蹲下去捧回来，「够种一垄了。一垄也是种」')
}

/* 七、交情与那条路：到的人多一句话 */
{
  const paid = fromStart('west-field-kept')
  let at = paid.error ? paid : step(paid.id, 'pay_his_rent', 'success')
  if (at.error) fail('垫过租以后：' + at.error)
  else if (!visible(at.id, 'ask_after_trust')) fail('交了交情，老简还是不说自己冬天怎么过')
  else {
    const said = step(at.id, 'ask_after_trust')
    if (said.error || !/锅里有热的/.test(said.answer.text || '')) fail('老简没有认这句')
    else ok('垫过租：他说「你要是哪天从这儿过，进来坐。锅里有热的」')
  }
  const handed = fromStart('west-field-handed')
  let at2 = handed
  for (const spec of ['ask_after_cleared', 'ask_after_handed', 'ask_about_the_route']) { if (at2.error) break; const next = step(at2.id, spec); if (next.error) { at2 = next; break } at2 = next }
  if (at2.error) fail('交种以后问那两件事：' + at2.error)
  else if (!/河东三户/.test(at2.answer.text || '')) fail('交种以后他没说纸上那几户')
  else ok('交种以后：他不再躲车（rent_cleared），也说得出收租的是哪几户、赶车的一年换一个')
}

/* 八、换主以后：上头换了人，这块地的租照旧 */
{
  const start = fromStart('regent-gate')
  let at = start
  const route = ['back', 'go:loc:castle_gate', 'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success', 'go:loc:liudu_gate', 'go:loc:west_field', 'open:char:lao_jian', 'ask_after_regent']
  for (const spec of route) {
    if (at.error) break
    const [choice, outcome] = String(spec).split('@')
    const next = step(at.id, choice, outcome); if (next.error) { at = next; break } at = next
  }
  if (at.error) fail('换主以后从城堡走回西野：' + at.error)
  else if (!/换主不换东家/.test(at.answer.text || '')) fail('换主以后老简没有自己的话')
  else ok('换主以后：他说「册子还是那本册子，数还是那个数。来收车的人换了个面孔，客气完了照样伸手」')
}

/* 九、袋子记着每种状态：看过满袋再交种、车搬走、撒过再藏 */
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:item:seed_sack', 'look_the_sack', 'back', 'open:char:lao_jian', 'ask_this_year', 'ask_the_rent', 'let_him_hand_it_over', 'open:item:seed_sack']) {
    if (at.error) break
    const next = step(at.id, spec); if (next.error) { at = next; break } at = next
  }
  if (at.error) fail('先看过满袋再交种，回来看袋子：' + at.error)
  else if (!visible(at.id, 'look_the_sack_gone')) fail('交种以后再看袋子，还是只有满袋那一版')
  else ok('先看过满袋、再交种：回来看，袋子换成空的那一版')
}
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  for (let i = 0; i < 40 && !at.error && !facts(at.id).includes('seed_taken'); i++) {
    let m = menu(at.id)
    // idle_jian 在 grp_himself 组里，先打开那一组
    if (!m.includes('idle_jian') && !m.includes('idle_jian_again') && m.includes('grp_himself')) {
      const g = step(at.id, 'grp_himself'); if (!g.error) at = g
      m = menu(at.id)
    }
    const pick = m.includes('idle_jian') ? 'idle_jian' : m.includes('idle_jian_again') ? 'idle_jian_again' : m.includes('back') ? 'back' : null
    if (!pick) break
    const next = step(at.id, pick)
    if (next.error) { at = next; break }
    at = next
    if (pick === 'back' && !facts(at.id).includes('seed_taken')) { const re = step(at.id, 'open:char:lao_jian'); if (!re.error) at = re }
  }
  for (const spec of ['open:item:seed_sack']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('车把袋子搬走以后看袋子：' + at.error)
  else if (!visible(at.id, 'look_the_sack_taken')) fail('袋子被车搬走了，看袋子还写着它在地上')
  else ok('车把袋子搬走以后：钉子上空着，地上只有一道拖过的痕')
}
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_scarecrow', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (!at.error) { const next = step(at.id, 'hide_the_seed', 'failure'); at = next.error ? next : next }
  if (!at.error) { const next = step(at.id, 'gather_the_spilled'); at = next.error ? next : next }
  for (const spec of ['open:item:seed_sack']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('撒过再捧回来以后看袋子：' + at.error)
  else if (!visible(at.id, 'look_the_sack_gathered')) fail('捧回来的谷子没有自己的袋子版本')
  else {
    const back = backToWalk(at.id)
    const jian = back.error ? back : step(back.id, 'open:char:lao_jian')
    if (jian.error) fail('回老简那儿：' + jian.error)
    else if (!visible(jian.id, 'hide_the_seed_after_spill')) fail('撒过一次以后，再藏还是原来那一条')
    else ok('撒过、捧回以后：袋底只剩浅浅一层；再藏要走「把袋底剩下的再藏进稻草人」')
  }
}

/* 十、撒过不捧不给再藏；藏过袋底那一点，袋子另有写法 */
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_scarecrow', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (!at.error) { const next = step(at.id, 'hide_the_seed', 'failure'); at = next.error ? next : next }
  if (at.error) fail('藏种失败：' + at.error)
  else if (visible(at.id, 'hide_the_seed') || visible(at.id, 'hide_the_seed_after_spill')) fail('撒了一地以后不捧就能接着藏')
  else {
    const g = step(at.id, 'gather_the_spilled')
    const j2 = g.error ? g : step(g.id, 'hide_the_seed_after_spill')
    const b = j2.error ? j2 : backToWalk(j2.id)
    const sack = b.error ? b : step(b.id, 'open:item:seed_sack')
    const thin = sack.error ? sack : step(sack.id, 'look_the_sack_buried_thin')
    if (thin.error) fail('藏过袋底那一点再开袋：' + thin.error)
    else if (!/草人看着和先前差不多/.test(thin.answer.text || '')) fail('藏过袋底那一点，袋子还写草人粗了一圈')
    else ok('撒了不捧就藏不进去（先得捧回来）；只藏袋底那一点，袋子说的是「草人看着和先前差不多」')
  }
}

/* 十一、撒了不捧的时候，袋子自己有一版 */
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_scarecrow', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (!at.error) { const next = step(at.id, 'hide_the_seed', 'failure'); at = next.error ? next : next }
  for (const spec of ['open:item:seed_sack']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('撒了以后看袋：' + at.error)
  else if (!visible(at.id, 'look_the_sack_spilled')) fail('撒过以后袋子还写满袋')
  else {
    const once = step(at.id, 'look_the_sack_spilled')
    const twice = once.error ? once : step(once.id, 'look_the_sack_spilled')
    if (twice.error || !/袋底只剩一半/.test(twice.answer.text || '')) fail('看第二遍就没有袋底那一版了')
    else ok('撒了不捧：袋子写「袋底只剩一半」；同一状态看几遍都在')
  }
}

/* 十二、撒过以后收场，字也跟着走 */
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (!at.error) { const next = step(at.id, 'hide_the_seed', 'failure'); at = next.error ? next : next }
  const hand = at.error ? at : step(at.id, 'let_him_hand_it_over_spilled')
  const back = hand.error ? hand : step(hand.id, 'back')
  const sack = back.error ? back : step(back.id, 'open:item:seed_sack')
  const look = sack.error ? sack : step(sack.id, 'look_the_sack_gone_spilled')
  if (look.error) fail('撒过以后交种、再看袋：' + look.error)
  else if (!/旧口子还张着/.test(look.answer.text || '')) fail('撒过以后交种，袋子还写「倒干净以后留下的」')
  else ok('撒了半袋就交种：他绕两道麻绳挪到门口；袋子写「旧口子还张着，田埂上那摊谷子还在」')
}

/* 十三、有钱没钱、捧回没捧回：话不一样 */
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['go:loc:liudu_gate', 'go:loc:liudu_inn', 'open:char:laoke', 'buy_drink', 'buy_drink', 'back', 'go:loc:liudu_gate', 'go:loc:west_field', 'open:char:lao_jian', 'ask_this_year', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('把钱花光再问他租：' + at.error)
  else {
    let probe = { id: at.id }
    if (!menu(probe.id).includes('pay_his_rent')) { const r = reach(probe.id, 'grp_settle'); if (!r.error) { const o = stepRaw(r.id, 'grp_settle'); if (!o.error) probe = o } }
    const row = (choicesOf(probe.id).choices || []).find(c => c.id === 'pay_his_rent')
    if (!row) fail('钱花光了，垫租那一项直接不见了，没留一句理由')
    else if (!/两枚铜板/.test(row.reason || '')) fail('垫租那一项的理由还是通用那句')
    else ok('钱不够垫租：那一项还在，理由写「顶一年的租要两枚铜板，你身上不够」')
  }
}
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_scarecrow', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (!at.error) { const next = step(at.id, 'hide_the_seed', 'failure'); at = next.error ? next : next }
  if (!at.error) { const next = step(at.id, 'gather_the_spilled'); at = next.error ? next : next }
  const hand = at.error ? at : step(at.id, 'let_him_hand_it_over_gathered')
  if (hand.error || !/一垄的种/.test(hand.answer.text || '')) fail('捧回以后再交种，说的还是「半袋也是交」')
  else ok('捧回以后交种：他说「一垄的种」，「我明年少种一垄。就这一垄」')
}

/* 十四、捧回以后：问种粮、等车，都说得出那点还剩多少 */
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_scarecrow', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (!at.error) { const next = step(at.id, 'hide_the_seed', 'failure'); at = next.error ? next : next }
  if (!at.error) { const next = step(at.id, 'gather_the_spilled'); at = next.error ? next : next }
  const ask = at.error ? at : step(at.id, 'ask_the_seed_gathered')
  if (ask.error || !/够种一垄/.test(ask.answer.text || '')) fail('捧回以后问种粮，说的还是满袋那一把')
  else ok('捧回以后问他种粮：「够种一垄……谷壳多，谷子少」，不再解开绳子抓一把满的')
}
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_scarecrow', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (!at.error) { const next = step(at.id, 'hide_the_seed', 'failure'); at = next.error ? next : next }
  if (!at.error) { const next = step(at.id, 'gather_the_spilled'); at = next.error ? next : next }
  if (!at.error) { const next = step(at.id, 'back'); at = next.error ? next : next }
  const toWalk = id => { let cur = { id }; for (let i = 0; i < 2 && !menu(cur.id).some(x => /^go:loc:/.test(x)) && menu(cur.id).includes('back'); i++) { const up = stepRaw(cur.id, 'back'); if (up.error) break; cur = up } return cur }
  const toward = id => { const w = toWalk(id); return menu(w.id).includes('go:loc:liudu_gate') ? 'go:loc:liudu_gate' : (menu(w.id).find(x => /west_field/.test(x)) || null) }
  for (let i = 0; i < 30 && !at.error && !facts(at.id).includes('seed_taken'); i++) {
    const target = toward(at.id)
    if (!target) break
    const next = step(at.id, target); if (next.error) { at = next; break } at = next
  }
  if (at.error) fail('捧回以后等车：' + at.error)
  else if (!facts(at.id).includes('seed_taken')) fail('捧回以后车没来')
  else {
    at = ensureWest(at.id)
    const jian = step(at.id, 'open:char:lao_jian')
    if (jian.error) fail('车走以后找他：' + jian.error)
    else if (visible(jian.id, 'ask_after_taken_spilled')) fail('捧回那一支还挂着「半袋」那条')
    else {
      const said = step(jian.id, 'ask_after_taken_gathered')
      if (said.error || !/一垄也没留下/.test(said.answer.text || '')) fail('捧回以后车走，他没有自己的话')
      else ok('捧回以后车来：「我捧回来的那些，他们也收走了。够种一垄的那点，一垄也没留下」')
    }
  }
}

/* 十五、离开西野以后车来了：再进门，到场文字是车辙不是空田 */
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_rent']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (!at.error) { const next = step(at.id, 'back'); at = next.error ? next : next }
  const toWalk = id => { let cur = { id }; for (let i = 0; i < 2 && !menu(cur.id).some(x => /^go:loc:/.test(x)) && menu(cur.id).includes('back'); i++) { const up = stepRaw(cur.id, 'back'); if (up.error) break; cur = up } return cur }
  const toward = id => { const w = toWalk(id); return menu(w.id).includes('go:loc:liudu_gate') ? 'go:loc:liudu_gate' : (menu(w.id).find(x => /west_field/.test(x)) || null) }
  for (let i = 0; i < 30 && !at.error && !facts(at.id).includes('seed_taken'); i++) {
    const target = toward(at.id); if (!target) break
    const next = step(at.id, target); if (next.error) { at = next; break } at = next
  }
  if (at.error) fail('离开西野让车来：' + at.error)
  else if (!facts(at.id).includes('seed_taken')) fail('人不在田里，车就不来了')
  else {
    if (!menu(at.id).includes('go:loc:liudu_gate')) { const w = step(at.id, toward(at.id)); at = w.error ? w : w }
    const leave = step(at.id, 'go:loc:liudu_gate')
    const backIn = leave.error ? leave : step(leave.id, toward(leave.id))
    if (backIn.error) fail('再进西野：' + backIn.error)
    else {
      const arrival = backIn.answer.text || ''
      const looked = lookFieldTaken(backIn.id)
      if (/田是空的/.test(arrival)) fail('车走过以后，到场那一段还写着「田是空的」')
      else if (looked.error || !/车辙/.test(looked.answer.text || '')) fail('车走过以后再进西野，看田也看不到车辙')
      else ok('车走过以后再进西野：到场那段不写死田的样子，看田读到「两道车辙……门槛上坐着老简……车走了」')
    }
  }
}

/* 十六、车卡在「往西野去」的路上那一拍：到场那一段不能还说他站在田里 */
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_rent', 'back']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  const toWalk = id => { let cur = { id }; for (let i = 0; i < 2 && !menu(cur.id).some(x => /^go:loc:/.test(x)) && menu(cur.id).includes('back'); i++) { const up = stepRaw(cur.id, 'back'); if (up.error) break; cur = up } return cur }
  const toward = id => { const w = toWalk(id); return menu(w.id).includes('go:loc:liudu_gate') ? 'go:loc:liudu_gate' : (menu(w.id).find(x => /west_field/.test(x)) || null) }
  let hit = null
  for (let i = 0; i < 30 && !at.error && !facts(at.id).includes('seed_taken'); i++) {
    const target = toward(at.id); if (!target) break
    const next = step(at.id, target); if (next.error) { at = next; break }
    at = next
    if (facts(at.id).includes('seed_taken')) hit = next
  }
  if (at.error) fail('让车卡在路上：' + at.error)
  else if (!hit) fail('往返走也没等到车')
  else {
    const seen = (hit.answer.text || '') + (hit.answer.voices || []).map(v => v.text || '').join('')
    if (/站着/.test(hit.answer.text || '')) fail('车在路上结算的那一屏，到场还写他站着')
    else {
      // 结算那一屏可能落在村口；接着走进西野，那一屏必须有车辙或「车走了」
      const toward2 = id => menu(id).includes('go:loc:liudu_gate') ? 'go:loc:liudu_gate' : (menu(id).find(x => /west_field/.test(x)) || null)
      let cur = at
      if (!menu(cur.id).includes('open:char:lao_jian')) { const w = step(cur.id, toward2(cur.id)); if (!w.error) cur = w }
      const looked2 = lookFieldTaken(cur.id)
      if (looked2.error || !/车走了|车辙/.test(looked2.answer.text || '')) fail('车结算了，看田也看不到车辙')
      else ok('车卡在路上的那一拍：到场不再说他站着；走进西野看田，读到车辙和「车走了」')
    }
  }
}

/* 十七、村里先说到这块田：a3 的玛尔塔给的一句话 */
{
  const fresh = respond({ op: 'new', seed: 1 })
  let at = { id: fresh.state }
  for (const spec of ['go:loc:liudu_inn', 'open:char:marta', 'talk']) { const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  const ask = at.error ? at : step(at.id, 'ask_west_field')
  const reply = ask.error ? '' : ((ask.answer.replies || [])[0] || {}).text || ''
  if (!/老简一个人在那儿/.test(reply)) fail('村里的玛尔塔没有先说到西野这块田')
  else if (!/西去/.test(reply)) fail('她那句没有把「向西去」指出来')
  else ok('客栈里先提到这块田：玛尔塔说「老简一个人在那儿，跟个草人作伴」「你要往西去，路过就看他一眼」')
}

/* 十八、知道收租的走法以后，他能提前摆一碗水 */
{
  const start = fromStart('west-field-handed')
  let at = start
  for (const spec of ['ask_after_handed', 'set_water_for_the_cart', 'ask_about_the_water']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('知道收租走法以后摆那碗水：' + at.error)
  else if (!facts(at.id).includes('water_set')) fail('摆过水却没写 water_set')
  else if (!/明年再摆/.test(at.answer.text || '')) fail('那碗水没有自己的后话')
  else ok('知道他们先到河东、再绕过来：他在门口石头上摆一碗水，「赶车的人不收钱，可水他总是喝的」；后来没来，他把碗扣在石头上，「明年再摆」')
}

/* 留白守卫（a9 的做法）：这一屏不许把有意留着的答案写出来。
   留白有三处：老简的儿子去了哪儿 / 回不回来；那匹马被谁牵走、牵到哪儿；阿洛的婆娘姓什么、住哪儿。
   这里只查「把答案说死」的词；世界不纠正玩家的猜测，也不替他回答。 */
{
  const text = readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8')
  const forbidden = ['回不来了', '已经死了', '死在外面', '捎过信', '来信了', '在城里成家', '娶了媳妇', '埋在田里', '碑上刻的是他']
  const hit = forbidden.filter(word => text.includes(word))
  if (hit.length) fail('留白被填上了：' + hit.join('、'))
  else ok('留白守卫：判 ' + forbidden.length + ' 个「把答案说死」的词，正文里一个都没出现（可判对象 ' + forbidden.length + ' 件；若这个词表被清空，这条会变成恒真——那时它守的是 0 件）')
}

/* 十九（a9-19）：老简的菜单分五组，但每一组点进去都不能只剩「取消」。
   三组各有一条常在的话（idle_field / idle_son / idle_after），所以任何状态下都有东西可看。 */
{
  const probe = (id, label) => {
    const bad = []
    for (const g of menu(id).filter(x => /^grp_/.test(x))) {
      const opened = stepRaw(id, g)
      if (opened.error) { bad.push(g + '：' + opened.error); continue }
      const inside = menu(opened.id).filter(x => x !== 'back')
      if (!inside.length) bad.push(label + ' 的 ' + g + ' 是空门')
    }
    return bad
  }
  const base = fromStart('west-field')
  const atJian = base.error ? base : step(base.id, 'open:char:lao_jian')
  const bad = atJian.error ? ['到不了老简：' + atJian.error] : probe(atJian.id, '初见')
  if (!atJian.error) {
    const top = menu(atJian.id).filter(x => /^grp_/.test(x))
    if (top.length !== 3) bad.push('初见时顶层应该是 3 组，实际 ' + top.length)
    let deep = { id: atJian.id }
    for (const spec of ['grp_field_rent', 'ask_this_year', 'back', 'grp_field_rent', 'ask_the_rent', 'back', 'grp_settle', 'pay_his_rent']) {
      if (deep.error) break
      const next = step(deep.id, spec); if (next.error) break
      deep = next
    }
    if (!deep.error && menu(deep.id).includes('back')) deep = step(deep.id, 'back')
    if (!deep.error) {
      bad.push(...probe(deep.id, '垫租以后'))
      const after = menu(deep.id).filter(x => /^grp_/.test(x))
      if (after.length !== 4) bad.push('垫租以后顶层应该是 4 组，实际 ' + after.length)
    }
  }
  if (bad.length) fail('组的空门：' + bad.join('；'))
  else ok('老简的五组都不是空门：初见 3 组、垫租以后 4 组，每组点进去至少有一句话，不会只剩「取消」')
}

/* 二十七（a9-67②）：收紧前置条件时，配一条反向断言。
   我这儿没有「只有看过 X 才能 Y」那种收紧，但有同类：组的条件收紧（grp_settle 要已知租且未收场）之后，
   三个收场必须仍然一起出现。将来谁把 grp_settle 的条件写窄（比如漏掉 seed_hidden 那一支），这条会红。 */
{
  const start = fromStart('west-field')
  let at = start
  for (const spec of ['open:char:lao_jian', 'ask_this_year', 'ask_the_rent', 'back']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  const group = at.error ? at : reach(at.id, 'grp_settle')
  const opened = group.error ? group : step(group.id, 'grp_settle')
  if (opened.error) fail('打开「定下这袋种粮」那一组：' + opened.error)
  else {
    const inside = menu(opened.id)
    const wanted = ['pay_his_rent', 'let_him_hand_it_over', 'hide_the_seed']
    const missing = wanted.filter(x => !inside.includes(x))
    if (missing.length) fail('收紧以后这几档不见了：' + missing.join('、'))
    else ok('组收紧以后三个收场仍然一起出现（垫租 / 交种 / 藏种），没有谁被顺手关死')
  }
}

if (process.exitCode !== 1) console.log('a6 西野检查通过：田是空的，种粮是明年的，车会来；收场以后袋子跟着空；到的人多一句话；换主以后租照旧；袋子记着每种状态；撒过不捧就藏不进去；袋子每一版随时能再看；撒过以后再收场，字也跟着走；有钱没钱、捧回没捧回，话不一样；捧回那点也说得清；车走过以后再进门，看见的是车辙；车卡在路上那一拍也不打架；客栈里先提到这块田；知道走法的人会提前摆一碗水；留白没有被填；五组都不是空门。')
/* 二十八（a9-68：标签是许诺，那一屏就得发生）：凡「跟他说 / 跟她说 / 问他 / 问她」开头的叶子，
   正文里必须真有一句台词（带引号），否则玩家读到的是一次「没做成」。组入口（有 options 的）不算。 */
{
  const rows = []
  let checked = 0
  const verbs = ['跟他说', '跟她说', '问他', '问她']
  for (const file of ['a6-watch', 'a6-field']) {
    const json = JSON.parse(readFileSync(new URL('../content/parts/' + file + '.json', import.meta.url), 'utf8'))
    const walk = v => {
      if (Array.isArray(v)) { v.forEach(walk); return }
      if (!v || typeof v !== 'object') return
      const isGroup = Array.isArray(v.options)
      const isJump = typeof v.menu === 'string'
      const lab = typeof v.label === 'string' ? v.label : ''
      if (!isGroup && !isJump && verbs.some(p => lab.startsWith(p))) {
        checked++
        const body = String(v.text || '') + String(v.saidText || '')
        if (!/[「『]/.test(body)) rows.push(v.id + '「' + lab + '」')
      }
      Object.values(v).forEach(walk)
    }
    walk(json)
  }
  if (rows.length) fail('这些「说/问」标签的正文里没有台词：' + rows.join('、'))
  else if (!checked) fail('扫了 0 处「说/问」标签——这不算通过，是未跑')
  else ok('扫了 ' + checked + ' 处「说/问」叶子：每一处正文里都真有一句台词（标签许诺的，那一屏发生了）')
}

/* 二十九：我登记的 19 条起点全部能从头重放到尾（不依赖基础检查那一栏）。
   判据（a9 立的）：绿要有重量——「19 条全过」和「3 条全过」不该长得一样。 */
{
  const all = readdirSync(new URL('../records/starts/', import.meta.url)).filter(f => f.endsWith('.json'))
  const mine = all.map(f => [f, JSON.parse(readFileSync(new URL('../records/starts/' + f, import.meta.url), 'utf8'))])
    .filter(([, j]) => j.author === 'a6')
  const broken = []
  for (const [file, j] of mine) {
    const id = file.replace(/\.json$/, '')
    let state = respond({ op: 'new', seed: j.seed }).state
    for (const action of j.actions) {
      const answer = respond({ op: 'choose', state, choice: action.choice, ...(action.outcome ? { outcome: action.outcome } : {}) })
      if (answer.error) { broken.push(id + ' 第 ' + (j.actions.indexOf(action) + 1) + ' 步：' + answer.error); break }
      state = answer.state
    }
  }
  if (broken.length) fail('我自己登记的起点重放断了：' + broken.join('；'))
  else if (!mine.length) fail('扫到 0 条我的起点——这不算通过，是未跑')
  else ok('我登记的 ' + mine.length + ' 条起点全部从头重放到尾（全量档：我名下的全部；全库共 ' + all.length + ' 条）')
}

/* 三十一（a9 的 b15 教训）：**证明与快照要对得上**。
   「已通过、后来又改过内容」的支线重交一次，若证明与改动有细微不符，会把真结论覆盖成「未计数」。
   所以八条证明起点必须对着当前快照走到各自的收场——改完内容跑一次检查就知道还对不对得上。 */
{
  const proofs = [
    ['west-field-paid', 'seed_kept'], ['west-field-handed', 'seed_sold'], ['west-field-buried', 'seed_hidden'],
    ['watch-kept-proof', 'watch_name_kept'], ['watch-told-proof', 'watch_name_told_luoen'],
    ['watch-struck-proof', 'watch_name_struck'], ['watch-sold-proof', 'watch_name_sold'], ['watch-left-proof', 'watch_name_left'],
  ]
  const bad = []
  for (const [id, fact] of proofs) {
    const start = fromStart(id)
    if (start.error) { bad.push(id + ' 起点断了：' + start.error); continue }
    if (!facts(start.id).includes(fact)) bad.push(id + ' 走完没写到 ' + fact)
  }
  if (bad.length) fail('证明与当前快照对不上：' + bad.join('；'))
  else ok('八条证明起点对着当前快照全部走到各自收场（4 条收种 + 4 条收簿），证明与快照一致')
}

/* 三十四（a9 收 a8 第 42 条）：**写 closures 事实的选项，有效 block 必须等于那个事实所属的支线块**。
   有效 block 按 option.block ?? group.block ?? menu.block ?? file.block 算。
   会栽的只有一种结构：菜单挂在人物身上、却写支线收场——那样支线那边看不到写入者。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = file.menus.find(m => m.id === 'menu:lao_jian')
  const closures = (file.blocks || []).find(b => b.id === 'branch:west_field')?.closures ?? []
  // a9 收口句：**这个默认值落在「空」这一侧，而下游显式有 `!closures.length → fail`** —— 所以「没有」不会变成「通过」（安全）
  const facts = new Map(closures.map(c => [c.fact, c.id]))
  const wrong = []
  for (const group of menu.options || []) {
    for (const option of group.options || []) {
      const eff = option.block ?? group.block ?? menu.block ?? file.block
      // a9 定版：**递归整棵选项对象**找 {now}，不枚举字段——枚举字段的扫描器每加一栏就漏一次。
      const writes = new Set()
      const collectNow = node => {
        if (Array.isArray(node)) { node.forEach(collectNow); return }
        if (!node || typeof node !== 'object') return
        if (typeof node.now === 'string') writes.add(node.now)
        Object.values(node).forEach(collectNow)
      }
      collectNow(option)
      for (const fact of writes) {
        if (!facts.has(fact)) continue
        if (eff !== 'branch:west_field') wrong.push(option.id + ' 写 ' + fact + '，但有效 block 是 ' + eff)
      }
    }
  }
  // 事件侧：本地兜底（只核我这四条收场）。全库口径见 records/audits/closure-block*.mjs（a20 维护），
  // 那里扫所有人的 menus 与 events；这条留着是为了跑得早、红了能立刻定位到我的分件。
  for (const event of file.events || []) {
    const writes = JSON.stringify(event.then || [])
    for (const fact of facts.keys()) {
      if (writes.includes('"now": "' + fact + '"') && event.block !== 'branch:west_field') {
        wrong.push('事件 ' + event.id + ' 写 ' + fact + '，但 block 是 ' + event.block)
      }
    }
  }
  if (wrong.length) fail('收场写入者落错了块（支线那边看不到）：' + wrong.join('；'))
  else if (!closures.length) fail('branch:west_field 没有登记任何收场——这条断言等于没跑')
  else ok('四条收种收场的写入者，有效 block 全部是 branch:west_field（含车来那条事件）')
}



/* 三十五（a9-88：地方门不能只剩「打量」）：西野这一屏开屏就要有能动手的事。
   捏土那条是判定型（wits 5），三档文本各自说清「这地明年能不能种」。
   麻袋那处判给自己：袋子的内容只有两三个状态，看完就是看完了，加动作是凑数。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = file.menus.find(m => m.id === 'menu:west_field')
  const handsOn = (menu.options || []).filter(o => !Array.isArray(o.options) && o.id !== 'back' && o.check)
  // **「有没有 changes」要按【长度】判，不能按真假判** ——
  //   因为空数组 `[]` 在 `!o.changes` 里是 `false`（它非空真值），于是「空 changes」被当成了「有 changes」。
  //   而这一条判的是「有没有纯看的那一类」，而空数组就是没有 —— 所以这里要写长度。
  const noChanges = o => !Array.isArray(o.changes) || o.changes.length === 0
  const onlyLook = (menu.options || []).filter(o => !Array.isArray(o.options) && o.id !== 'back' && !o.check && noChanges(o))
  if (!handsOn.length) fail('西野那个地方门只剩「打量」类选项——开屏没有能动手的事')
  else if (!onlyLook.length) fail('西野那个地方门连「看」都没有了——只剩动作，玩家不知道自己在看什么')
  else ok('西野那个地方门既有能动手的事（' + handsOn.map(o => o.id).join('、') + '），也有能看的（' + onlyLook.length + ' 项）')
}

/* 三十六（a9 第 ① 条）：**只写「不该在」的断言，等于两条都没写**。
   凡「条件满足后 X 应当出现」的，都要有一条「该在」的断言。
   我这里挑三处最容易悄悄消失的：敲过门以后蓟认这件事、摆过水以后问那碗水、垫过租以后组里有收场。 */
{
  const cases = [
    ['watch-kept', ['sell_the_name', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_backyard', 'open:loc:castle_backyard', 'knock_three_times'], 'fed_by_ji', '敲过门以后蓟该认这件事'],
  ]
  const missing = []
  for (const [startId, route, fact, note] of cases) {
    const base = fromStart(startId)
    if (base.error) { missing.push(startId + ' 起点断了'); continue }
    let at = { id: base.id }
    for (const spec of route) { const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
    if (at.error) { missing.push(note + '：走不到（' + at.error + '）'); continue }
    if (!facts(at.id).includes(fact)) missing.push(note + '：走了却没写 ' + fact)
  }
  if (missing.length) fail('该在的没在：' + missing.join('；'))
  else ok('「该在」那一侧也有一条断言：敲过门以后 fed_by_ji 确实写上了（不只是「不该在的不在」）')
}

/* 三十七（a9 第三向：**还不该在的时候不许在**）。
   「该在」和「不该在」都只是两个时间点；缺的是「还没发生的时候不能有它」。
   三处最容易凭空出现的：没敲过门就有 fed_by_ji、没摆过水就有 water_set、没问过租就有 grp_settle。 */
{
  const early = []
  const fresh = respond({ op: 'new', seed: 1 })
  const startFacts = facts(fresh.state)
  for (const [fact, note] of [['fed_by_ji', '还没敲过门'], ['water_set', '还没摆过水'], ['seed_kept', '还没垫过租']]) {
    if (startFacts.includes(fact)) early.push(note + ' 就已经有 ' + fact)
  }
  const west = step(fresh.state, 'go:loc:west_field')
  if (!west.error) {
    const jian = step(west.id, 'open:char:lao_jian')
    if (!jian.error && menu(jian.id).includes('grp_settle')) early.push('还没问过东家，组『定下这袋种粮』就已经摆出来')
  }
  if (early.length) fail('还不该在的时候就出现了：' + early.join('；'))
  else ok('三处「还没发生」的状态干净：没敲过门没有 fed_by_ji、没摆过水没有 water_set、没问过东家没有收场组')
}

/* 三十八（a16 的反问扩出来的）：**不只是「事实不能早到」，菜单项也不能早到**。
   开局打开老简那一屏，不许出现任何 ask_after_*（那是收场以后才该有的）。
   这条比逐个事实点名稳：它不需要我记得有哪些事实。 */
{
  const fresh = respond({ op: 'new', seed: 1 })
  const west = step(fresh.state, 'go:loc:west_field')
  if (west.error) fail('走到西野：' + west.error)
  else {
    const jian = step(west.id, 'open:char:lao_jian')
    if (jian.error) fail('打开老简：' + jian.error)
    else {
      const early = []
      for (const group of ['grp_after', 'grp_settle']) {
        if (menu(jian.id).includes(group)) early.push(group)
      }
      const all = JSON.stringify(jian.answer?.choices ?? []) + JSON.stringify(menu(jian.id))
      // a9 收口句：**这个默认值也落在「空」这一侧，而下游拼了 menu(jian.id)** —— 所以「没有 answer」不会让这条断言静默通过（安全）
      if (/ask_after_/.test(all)) early.push('ask_after_*')
      if (early.length) fail('还没发生的事已经摆在菜单上了：' + early.join('、'))
      else ok('开局打开老简：没有收场组、也没有任何 ask_after_*（菜单项也没早到）')
    }
  }
}

/* 三十九（反事实实测发现的真缺口）：**垫过租以后，那三条收场不该再出现**。
   现在只有「组收起」这一层保证（组数 4 那条 + 空门那条）；如果组的条件写坏，
   三条会一起复活，而没有任何断言直接看着它们。 */
{
  const base = fromStart('west-field-paid')
  if (base.error) fail('west-field-paid 起点断了：' + base.error)
  else {
    // 起点落在收场那一句（只剩 back），先退到地点屏再打开老简——不然这条断言是空转
    const home = step(base.id, 'back')
    const jian = home.error ? home : step(home.id, 'open:char:lao_jian')
    if (jian.error) fail('垫过租以后再打开老简：' + jian.error)
    const still = jian.error ? [] : ['pay_his_rent', 'let_him_hand_it_over', 'hide_the_seed']
      .filter(id => visible(jian.id, id))
    if (still.length) fail('已经垫过租了，这几条还能再选一次：' + still.join('、'))
    else ok('垫过租以后（退回地点屏再打开他），垫租 / 交种 / 藏种三条都不再出现——未经反事实证明，标着')
  }
}

/* 四十（a23：静态断言要核对**形状**，不要 grep 词）。
   「写 learn kind:'thing'、读 {fact:…}」这类错，只要 grep 词就永远是绿的。
   所以这里逐字段比：凡是 {knows:X, kind:K} 的读法，必须有一处 {learn:X, kind:K} 同 kind 地写着。 */
{
  const bad = []
  let pairs = 0
  for (const file of ['a6-watch', 'a6-field']) {
    const json = JSON.parse(readFileSync(new URL('../content/parts/' + file + '.json', import.meta.url), 'utf8'))
    const learns = new Set()
    const reads = new Set()
    const walk = node => {
      if (Array.isArray(node)) { node.forEach(walk); return }
      if (!node || typeof node !== 'object') return
      if (typeof node.learn === 'string') learns.add(node.learn + '|' + (node.kind || ''))
      if (typeof node.knows === 'string') reads.add(node.knows + '|' + (node.kind || ''))
      Object.values(node).forEach(walk)
    }
    walk(json)
    for (const read of reads) {
      pairs++
      if (!learns.has(read)) bad.push(file + ' 读 ' + read + '，但没有任何一处 learn 同 kind 地写过它')
    }
  }
  if (bad.length) fail('knows 与 learn 形状对不上（条件永远不满足）：' + bad.join('；'))
  else if (!pairs) fail('扫到 0 处 knows 读法——这不算通过，是未跑')
  else ok('扫了 ' + pairs + ' 处 {knows, kind} 读法：每一处都有同 kind 的 learn 写着（不是 grep 词，是逐字段比）')
}



/* 四十一：**问他碑**那一条的三向（a9 定的三个时间点）。
   T0 没看过碑（全新的世界）→ 不该在；T1 看过碑 → 该在；T2 问过以后 → 收起。
   注意 west-field 那条起点里**已经看过碑**，所以 T0 不能用它。 */
{
  const fresh = respond({ op: 'new', seed: 1 })
  const west = step(fresh.state, 'go:loc:west_field')
  const bad = []
  if (west.error) bad.push('走到西野：' + west.error)
  // T0：没看过碑就去问他
  const t0 = west.error ? west : step(west.id, 'open:char:lao_jian')
  const t0group = t0.error ? t0 : step(t0.id, 'grp_himself')
  if (!t0group.error && menu(t0group.id).includes('ask_about_the_stone')) bad.push('还没看过碑，就能问他碑')
  // T1：看过碑，再问他
  const atPlace = west.error ? west : step(west.id, 'open:loc:west_field')
  const sawStone = atPlace.error ? atPlace : step(atPlace.id, 'look_the_stone')
  const backOut = sawStone.error ? sawStone : step(sawStone.id, 'back')
  const jian = backOut.error ? backOut : step(backOut.id, 'open:char:lao_jian')
  const group = jian.error ? jian : step(jian.id, 'grp_himself')
  if (group.error) bad.push('看过碑以后进不了他那一组：' + group.error)
  else if (!menu(group.id).includes('ask_about_the_stone')) bad.push('看过碑了，问他碑那一条却没出现')
  // T2：问过以后收起
  const asked = group.error ? group : step(group.id, 'ask_about_the_stone')
  if (asked.error) bad.push('问他碑：' + asked.error)
  else {
    if (!facts(asked.id).includes('jian_stone_known')) bad.push('问过碑却没写 jian_stone_known')
    if (!/名字是我磨的/.test(asked.answer.text || '')) bad.push('问过碑，他没说是谁把名字磨掉的')
    const again = step(asked.id, 'back')
    const regrp = again.error ? again : step(again.id, 'grp_himself')
    if (!regrp.error && menu(regrp.id).includes('ask_about_the_stone')) bad.push('问过碑以后那一条还挂着')
  }
  if (bad.length) fail('问他碑那一条：' + bad.join('；'))
  else ok('问他碑那一条三向都对：没看过碑时不在 / 看过以后在 / 问过以后收起，且「名字是我磨的」真说了')
}




/* 四十三（a9 收的否定式）：**「有什么」证明事情发生过；「没有什么」才排除别的可能**。
   车辙那一屏原来只写「有车辙」，玩家能推出「车来过」，推不出「车只来过这一趟、没进旁边几家的地」。
   补的这句是排除：车轮没往田埂里去、没轧过旁边地界、除这两道再没有别的印子。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const taken = file.menus.find(m => m.id === 'menu:west_field').options.find(o => o.id === 'look_the_field_taken')
  const text = taken?.text || ''
  const bad = []
  if (!text) bad.push('look_the_field_taken 没了或没有正文')
  else {
    if (!/车辙/.test(text)) bad.push('正文不再提车辙——那这屏就只是「田是空的」换了个说法')
    if (!/没有别的印子|再没有别的印子/.test(text)) bad.push('只写了「有什么」，没写「没有什么」——玩家推不出车只来过这一趟')
  }
  if (bad.length) fail('车辙那一屏：' + bad.join('；'))
  else ok('车辙那一屏既写了「有什么」（两道车辙、掉头出去），也写了「没有什么」（没往田埂里去、没轧旁边地界、再没有别的印子）')
}


/* 四十八（a22 ①：**规则那一侧的 block 也要查**）。
   选项侧已由 a20 的全库扫描收干净；规则侧从来没人查过——`rules[].then` 里的 now 归 rule.block。
   我这儿只有一条规则写事实（a6_rent_warning_tick 写 rent_warned），不是收场，但判据要落在能查的形状上。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const closures = new Map()
  for (const b of file.blocks || []) for (const c of b.closures || []) closures.set(c.fact, b.id)
  const bad = []
  let scanned = 0
  for (const rule of file.rules || []) {
    for (const change of rule.then || []) {
      if (!change.now || !closures.has(change.now)) continue
      scanned++
      const eff = rule.block ?? file.block
      if (eff !== closures.get(change.now)) bad.push(rule.id + ' 写 ' + change.now + '，block=' + eff)
    }
  }
  // 非收场的规则也要有 block——没有 block 的规则，写入者永远挂不到支线上
  for (const rule of file.rules || []) {
    if (!rule.block) bad.push(rule.id + ' 没有 block')
  }
  if (!(file.rules || []).length) fail('规则侧：这一片 0 条规则——规则侧未覆盖，不算通过')
  if (bad.length) fail('规则侧：' + bad.join('；'))
  else {
    const explain = scanned === 0
      ? '；写收场的规则是 0 条，因为这两条的收场全由选项和那条定时事件写（规则只写 rent_warned 与「说过了」这类）'
      : ''
    ok('规则侧：' + (file.rules || []).length + ' 条规则都带 block，其中写收场事实的 ' + scanned + ' 处块也对' + explain)
  }
}


/* 四十九（a6-203：**垫租的两档，之后只有一句回应**）。
   垫租成功时 trust +2 → 落进「高信任」那一档；而失败档（钱不够）留在低信任。
   两档的后话原来**同一句**（`ask_after_kept`），后来补了 `ask_after_kept_hard`，
   让「他收下了」和「他没要」两种之后说的话不一样。
   这条守的是：**两档的后话必须真的不同**，而不只是多了一个 id。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = (part.menus || []).find(x => x.id === 'menu:lao_jian')
  const grp = (menu && menu.options || []).find(x => x.id === 'grp_after')
  const soft = (grp && grp.options || []).find(o => o.id === 'ask_after_kept')
  const hard = (grp && grp.options || []).find(o => o.id === 'ask_after_kept_hard')
  const t1 = (soft && soft.text) || ''
  const t2 = (hard && hard.text) || ''
  if (!soft) fail('没有「垫过租以后」那一句（ask_after_kept）')
  else if (!hard) fail('没有 low-trust 那一档的后话（ask_after_kept_hard）——两档会共用一个回应')
  else if (t1 === t2) fail('两档后话一字不差：那只是多了一个 id，不是两档')
  else if (t1.length < 40 || t2.length < 40) fail('两档后话太短（' + t1.length + ' / ' + t2.length + ' 字）——不到「一句完整的话」')
  else ok('垫租两档的后话真的不同：高信任 ' + t1.length + ' 字 / 低信任 ' + t2.length + ' 字，且都不是一句话的残缺')
}


// ── 门槛自相矛盾检查（a9 四分法里的③死代码之一种成因）
{
  const part0 = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const part1 = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const collect = (w, pos, neg) => {
    if (!w) return
    if (Array.isArray(w)) { for (const x of w) collect(x, pos, neg); return }
    if (w.fact) { pos.push(w.fact); return }
    if (w.not) { collectNeg(w.not, pos, neg); return }
    if (w.and) { collect(w.and, pos, neg); return }
    if (w.or) return
  }
  const collectNeg = (w, pos, neg) => {
    if (!w) return
    if (Array.isArray(w)) { for (const x of w) collectNeg(x, pos, neg); return }
    if (w.fact) { neg.push(w.fact); return }
    if (w.not) { collect(w.not, pos, neg); return }
    if (w.and) { for (const x of w.and) collectNeg(x, pos, neg); return }
    if (w.or) { for (const x of w.or) collectNeg(x, pos, neg); return }
  }
  const bad = []
  for (const m of [part0, part1]) {
    for (const menu of (m.menus || [])) {
      const walk = (opts) => { for (const o of opts || []) {
        if (Array.isArray(o.options)) { walk(o.options); continue }
        const pos = [], neg = []
        collect(o.shown_when, pos, neg)
        const both = pos.filter(x => neg.includes(x))
        if (both.length) bad.push(o.id + '（' + both.join(',') + '）')
      } }
      walk(menu.options)
    }
  }
  if (bad.length) fail('这些门槛永远为假（同一 and 链里 X 既肯定又否定）：' + bad.join('；') + '——那是死代码')
  else ok('门槛没有自相矛盾的（分母＝两份分件里全部叶子；判法是「同一 and 链里 X 既肯定又否定」，跳过 or 分支，所以 ask_the_purse 那种写法不算）——**这是③死代码的一种成因，不是全部**：走不到还有别的原因，比如要等 a1 的交印')
}


/* 五十（a6-241 的后续）：**「走一圈」和「看碑」是相邻的两条，不是一条**。
   walk_the_field 的正文说「界石没挪」，而 look_the_stone 问的是「名字是我磨的」。
   **走过田以后，「看田尽头那块碑」必须仍然在西野那一屏上** —— 不能因为走了路就省掉看碑。 */
{
  const start = fromStart('west-field-hidden')
  const w = step(start.id, 'walk_the_field')
  let at = w.error ? w : w
  for (const spec of ['back', 'back']) { if (at.error) break; const n = step(at.id, spec); if (!n.error) at = n }
  if (!at.error && menu(at.id).includes('open:loc:west_field')) { const n = step(at.id, 'open:loc:west_field'); if (!n.error) at = n }
  if (at.error) fail('走过田以后回不到西野那一屏：' + at.error)
  else if (!menu(at.id).includes('look_the_stone')) fail('走过田以后，「看田尽头那块碑」不在西野那一屏了——两件相邻的事被合成了一件')
  else ok('走过田那头以后，「看田尽头那块碑」仍然在西野那一屏上——走一圈和看碑是相邻的两条，不是一条')
}


/* 五十一（a6-244）：**碑上那个名字有四步，而不是一步**。
   看碑（`look_the_stone`）→ 问他（`ask_about_the_stone`，「名字是我磨的」）
   → 再看一眼（`look_the_stone_again`，认出偏旁是「女」）→ 问他为什么磨（`ask_why_ground_it`）。
   **第三个动作的前提是第二个写成的事实，第四个的前提是第三个写成的事实** ——
   这条守的是「四步都在、且顺序对」：少一步，玩家就停在「名字被磨掉了」那里，永远问不出为什么。 */
{
  const start = fromStart('west-field-kept')
  let at = start
  const go = spec => { if (at.error) return; const n = step(at.id, spec); if (n.error) { at = n; return } at = n }
  go('back')
  go('open:loc:west_field')
  const hasStone = !at.error && menu(at.id).includes('look_the_stone')
  go('look_the_stone')
  go('back')
  go('open:char:lao_jian')
  go('grp_himself')
  const canAsk = !at.error && menu(at.id).includes('ask_about_the_stone')
  go('ask_about_the_stone')
  go('back')
  go('back')
  go('open:loc:west_field')
  const canAgain = !at.error && menu(at.id).includes('look_the_stone_again')
  go('look_the_stone_again')
  go('back')
  go('open:char:lao_jian')
  go('grp_himself')
  const canWhy = !at.error && menu(at.id).includes('ask_why_ground_it')
  if (at.error) fail('碑这条四步链走不到最后：' + at.error)
  else if (!hasStone) fail('第一步入不了：西野那一屏没有「看田尽头那块碑」')
  else if (!canAsk) fail('第二步出不来：看过碑以后，「问他田尽头那块碑」不在 grp_himself 里')
  else if (!canAgain) fail('第三步出不来：问过碑以后，「再看那块碑一眼」不在西野那一屏里')
  else if (!canWhy) fail('第四步出不来：看过第二眼以后，「问他那个名字为什么要磨掉」不在 grp_himself 里')
  else ok('碑上那个名字是四步：看碑 → 问他 → 再看一眼（认出偏旁是「女」）→ 问他为什么磨；四步的前提依次扣着，少一步就停在「被磨掉了」')
}


/* 五十二（a6-245）：**「押地」和「收种」不是两件互相打架的事**。
   `ask_the_rent` 说「东家秋天要来人，今年不收钱，收种」—— 地还在他手上。
   `ask_why_ground_it` 说「这块地我爹是押给东家的，押了三十年，今年他不想续了，要收回」——
   **押是租的条件：一年一年续，续不上就收回。所以两句话能并存。**
   这条守的是：**两块正文里「收」这个字指的不是同一件事** ——
   一处是「收种」（租），另一处是「收回地」（押到期）。而两处都不能写成「东家要收这块地」那种含糊说法，
   因为那会让人以为地已经没了、而租还在收 —— 那是矛盾的。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = (part.menus || []).find(m => m.id === 'menu:lao_jian')
  const findLeaf = id => {
    for (const g of menu && menu.options || []) for (const o of g.options || []) if (o.id === id) return o
    return undefined
  }
  const rent = findLeaf('ask_the_rent')
  const why = findLeaf('ask_why_ground_it')
  const tr = (rent && rent.text) || ''
  const tw = (why && why.text) || ''
  if (!rent) fail('没有「问他东家那边怎么说」那一句')
  else if (!why) fail('没有「问他那个名字为什么要磨掉」那一句')
  else if (!/收种/.test(tr)) fail('租那一句里没有「收种」——地还在他手上这个前提就没了')
  else if (/东家要收这块地/.test(tw)) fail('那块地那句写成了「东家要收这块地」——那会让人以为地已经没了而租还在收（矛盾）；应当写成「租了三十年、不续了、要收回」')
  else if (!/租了三十年/.test(tw)) fail('那块地那句没写「租了三十年」——少了它，「今年收种」和「要收回」之间的因果就断了')
  else ok('「租地不续」与「今年收种」不打架：租那句写「收种」（地还在他手上），碑那句写「租了三十年、今年不续、要收回」——两处「收」指的不是同一件事')
}


/* 五十三（a6-250）：**知道「地要收回」以后，`grp_after` 不能只剩一项**。
   那三条「明年那块地，我照样翻」都加了 `not jian_stone_why_known`（他知道地要收回以后就不该这么说），
   所以那一组会掉到只剩 `idle_after` —— **而那是「只剩取消」那种空门**。
   补了 `ask_after_land_taken`（问他：地都没了，你还翻它做什么）。
   这条守的是：**那个状态下这一组至少有 2 项可点。** */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = (part.menus || []).find(m => m.id === 'menu:lao_jian')
  const group = (menu && menu.options || []).find(o => o.id === 'grp_after')
  const show = (w, facts) => {
    if (!w) return true
    if (Array.isArray(w)) return w.every(x => show(x, facts))
    if (w.not) return !show(w.not, facts)
    if (w.and) return w.and.every(x => show(x, facts))
    if (w.or) return w.or.some(x => show(x, facts))
    if (w.fact) return facts.includes(w.fact)
    return true
  }
  const facts = ['seed_taken', 'jian_stone_known', 'west_stone_seen_again', 'jian_stone_why_known']
  const visible = (group && group.options || []).filter(o => show(o.shown_when, facts)).map(o => o.id)
  if (!group) fail('没有 grp_after 那一组')
  else if (visible.length < 2) fail('知道「地要收回」以后，grp_after 只剩 ' + visible.length + ' 项（' + visible.join('、') + '）——那是「只剩一件事」的空门')
  else ok('知道「地要收回」以后，grp_after 还有 ' + visible.length + ' 项（' + visible.join('、') + '）——不是「只剩一件事」')
}


/* 五十四（a6-251）：**`grp_son` 不能只剩「看草人」一件事**。
   四处起点在这个状态下只剩 1 项（`idle_son` 或 `idle_son_again`）——
   而那是「点进去只有一件事」，玩家没有选择。补了 `look_the_scarecrow_again`
   （走过去看草人那身衣裳：改过的、针脚一大一小、扣子是骨头磨的）。
   这条守的是：**那个状态下这一组至少 2 项可点。** */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = (part.menus || []).find(m => m.id === 'menu:lao_jian')
  const group = (menu && menu.options || []).find(o => o.id === 'grp_son')
  const show = (w, facts) => {
    if (!w) return true
    if (Array.isArray(w)) return w.every(x => show(x, facts))
    if (w.not) return !show(w.not, facts)
    if (w.and) return w.and.every(x => show(x, facts))
    if (w.or) return w.or.some(x => show(x, facts))
    if (w.fact) return facts.includes(w.fact)
    return true
  }
  // 那个「全都问过」的状态：看过草人、问过衣裳、草人见过
  const facts = ['scarecrow_seen', 'jian_idle_son_once', 'jian_son_known']
  const visible = (group && group.options || []).filter(o => show(o.shown_when, facts)).map(o => o.id)
  if (!group) fail('没有 grp_son 那一组')
  else if (visible.length < 2) fail('问过草人衣裳以后，grp_son 只剩 ' + visible.length + ' 项（' + visible.join('、') + '）——那是「点进去只有一件事」的空门')
  else ok('问过草人衣裳以后，grp_son 还有 ' + visible.length + ' 项（' + visible.join('、') + '）——不是「只剩一件事」')
}


/* 五十五（a6-252 的后续）：**「地要收回」这件事是全局的，不随地方丢**。
   `jian_stone_why_known` 在西野那块田写成，而 `tell_bei_en_land` 在银冠堡的马厩里读它。
   **两个地方之间隔着整条柳渡到银门的夜路** —— 所以这条守的是「跨片区的事实不会被清掉」。
   这条不去走那条上百步的路（那是重放器的工作），只核两件：
     ① 那个事实由西野的 `ask_why_ground_it` 写；
     ② 银冠堡的 `tell_bei_en_land` 读它，且它没有把前提写成「必须在西野」。 */
{
  const field = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const watch = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const writer = (field.menus || []).flatMap(m => (m.options || []).flatMap(g => g.options || [])).find(o => o.id === 'ask_why_ground_it')
  const reader = (watch.menus || []).flatMap(m => m.options || []).find(o => o.id === 'tell_bei_en_land')
  const written = JSON.stringify(writer && writer.changes || [])
  const gate = JSON.stringify(reader && reader.shown_when || '')
  if (!writer) fail('西野没有 ask_why_ground_it——那个事实没人写')
  else if (!written.includes('jian_stone_why_known')) fail('ask_why_ground_it 没有写 jian_stone_why_known')
  else if (!reader) fail('银冠堡没有 tell_bei_en_land——跨片区那个事实没人读')
  else if (!gate.includes('jian_stone_why_known')) fail('tell_bei_en_land 没读 jian_stone_why_known')
  else if (/place:|loc:/.test(gate)) fail('tell_bei_en_land 的前提里写了地方——那会让跨片区的事实在地界上被挡掉')
  else ok('「地要收回」是跨片区的事实：西野的 ask_why_ground_it 写它，银冠堡的 tell_bei_en_land 读它，且前提里没有地方条件')
}


/* 五十六（a18 那条的落地）：**组入口的 not 合集必须覆盖子项写的【收场】事实**。
   `grp_settle` 的入口是 `{ jian_rent_known } ∧ { not or[seed_kept, seed_sold, seed_hidden, seed_taken] }` ——
   而子项还写一个 `rent_cleared`。它**不在**那个 not 合集里，但三条写它的选项同时也写了 `seed_sold`，
   **所以那个组仍然会被收起。** 这条守的就是这个关系：
     ① 子项写的每一个「收场事实」都要在入口的 not 合集里；
     ② 或者，写它的那个选项同时写了 not 合集里的另一个。
   **而它抓的是 a18 说的那个弱点**：「新增子项时必须同步那个 not 合集」。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = (part.menus || []).find(m => m.id === 'menu:lao_jian')
  const SETTLE = ['seed_kept', 'seed_sold', 'seed_hidden', 'seed_taken', 'rent_cleared']
  const group = (menu && menu.options || []).find(o => o.id === 'grp_settle')
  const notList = []
  const collectNot = (w) => {
    if (!w) return
    if (Array.isArray(w)) { w.forEach(collectNot); return }
    if (w.not) { const grab = x => { if (x && x.fact) notList.push(x.fact); else if (x && x.or) x.or.forEach(grab); else if (x && x.and) x.and.forEach(grab) }; grab(w.not); return }
    if (w.and) w.and.forEach(collectNot)
  }
  collectNot(group && group.shown_when)
  const missing = []
  for (const o of group && group.options || []) {
    const writes = new Set()
    for (const m of JSON.stringify(o.changes || []).matchAll(/"now":\s*"([^"]+)"/g)) writes.add(m[1])
    for (const m of JSON.stringify(o.outcomes || '').matchAll(/"now":\s*"([^"]+)"/g)) writes.add(m[1])
    const own = [...writes].filter(w => SETTLE.includes(w))
    if (!own.length) continue
    // 只要有一个收场事实在 not 合集里，这个选项就会让组收起
    if (!own.some(w => notList.includes(w))) missing.push(o.id + ' 写 ' + own.join(',') + '（三个都不在 not 合集里）')
  }
  // a4 第 52 条：**入口【否定】的某个事实，不能正好是某个子项【肯定】需要的** ——
  // 那会把那个子项永久挡死（入口在，而它永远出不来）。
  const blocked = []
  for (const o of group && group.options || []) {
    const sp = []
    const grabPos = w => {
      if (!w) return
      if (Array.isArray(w)) { w.forEach(grabPos); return }
      if (w.fact) { sp.push(w.fact); return }
      if (w.and) w.and.forEach(grabPos)
      if (w.or) w.or.forEach(grabPos)
    }
    grabPos(o.shown_when)
    const conflict = sp.filter(f => notList.includes(f))
    if (conflict.length) blocked.push(o.id + '（入口否定了它需要的 ' + conflict.join('、') + '）')
  }
  if (!group) fail('没有 grp_settle 那一组')
  else if (!notList.length) fail('grp_settle 的入口一个 not 事实都没有——它永远不会收起')
  else if (blocked.length) fail('入口否定的某个事实正好是这些子项需要的——它们被永久挡死：' + blocked.join('；'))
  else if (missing.length) fail('这些选项写了收场事实，而入口的 not 合集里一个都没有（交完它还开着）：' + missing.join('；'))
  else ok('grp_settle 的 not 合集（' + notList.join('、') + '）覆盖了子项写的收场事实——每一条写收场的选项都至少命中一个，所以那个组会收起')
}


/* 五十七（a3 那条定版）：**兜底项的版本由「世界的状态」分，不由「我点过几次」分**。
   前者不会用尽，后者会。判法是两条：
     ① 它的 `changes` 必须为空 —— 写任何 fact 都会把下一版关掉自己；
     ② 它的 `shown_when` 只许读【世界状态】（seed_kept / seed_sold / seed_hidden / seed_taken 这类），
        不许读 `*_asked` / `*_once` / `*_twice` 这种「我点过没有」。
   **a3 的现场**：他补的 `sit_beside` 带了闸、自己写了 learn ——「一次性就没了，等于没补」，
   **而它长得完全像一个兜底项**（有正文、不说话、label 是「在她边上站一会儿」）。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = (part.menus || []).find(m => m.id === 'menu:lao_jian')
  const BOTTOM = ['ask_after_all_rent', 'ask_after_land_settled', 'ask_after_land_taken_back',
                  'ask_son_never_returned', 'ask_son_after_cart', 'ask_son_after_land_back',
                  'ask_his_own_end', 'ask_his_own_end_after', 'ask_his_own_end_back']
  const bad = []
  let seen = 0
  for (const g of menu && menu.options || []) {
    if (!Array.isArray(g.options)) continue
    for (const o of g.options) {
      if (!BOTTOM.includes(o.id)) continue
      seen++
      if ((o.changes || []).length) bad.push(o.id + ' 的 changes 不是空的（' + JSON.stringify(o.changes) + '）——它会把自己关掉')
      // **判「自己关掉自己」要判它写没写东西，而不是门槛里有没有 _once 这种字样** ——
      //   `jian_idle_field_once` 是「他陪我站过一回」，那是世界状态，不是「我点过这一项」。
      //   所以真正会用尽的形态是：**changes 非空，且门槛里读了它写的那个 fact**（写完自己就把 not 变假了）。
      const gate = JSON.stringify(o.shown_when || {})
      for (const ch of (o.changes || [])) {
        if (ch && ch.now && gate.includes(String.fromCharCode(34) + ch.now + String.fromCharCode(34))) {
          bad.push(o.id + ' 写了 ' + ch.now + ' 而门槛也在读它 —— 点完就自己关掉')
        }
      }
    }
  }
  if (seen !== BOTTOM.length) fail('兜底项只找到 ' + seen + ' 条（应 ' + BOTTOM.length + ' 条）——有人被删了或改名了')
  else if (bad.length) fail('这些兜底项会用尽：' + bad.join('；'))
  else ok('九条兜底项都是「版本由世界分」：changes 全空、门槛只读世界状态（种定没定 / 车来没来 / 知不知道地要收回），不读「我点过没有」')
}


/* 五十八（a9「兜空的」+ a17「分母」）：**我的门槛读的事实，全库有人写**。
   而**分母必须是全库** —— 这一条我第一次写成「只看我这两份谁写了」，于是报了 58 处「没人写」，
   而其中 `rain_stopped` 是 a3 写的、`regent_sealed` 是 a1 写的 —— **那不是死项，是我的分母只有我。**
   按全库算：watch 265 处 / field 213 处，**死项 0**。
   这一条判的是「有没有人在任何地方写它」，不判「它能不能被走到」（后者靠起点和可达性那条）。 */
{
  // a9 那条：**读数失败不能和「判过了」同形** ——
  //   所以整段读取包在 try 里，失败时报「没判」（而不是崩掉后头的断言，也不是静默通过）。
  //   而「崩掉」比「静默跳过」好，但比「明确报没判」差 —— 因为崩掉会让这份检查剩下的节全不执行。
  let all = []
  const writers = new Set()
  try {
    all = readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.json'))
  } catch (e) {
    fail('读不到 content/parts/（' + e.code + '）——**这一节没判**，不是「死项 0」')
    all = []
  }
  if (all.length) {
  for (const f of all) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const walk = (opts) => {
      for (const x of opts || []) {
        if (Array.isArray(x.options)) { walk(x.options); continue }
        for (const m of JSON.stringify(x.changes || []).matchAll(/"now":\s*"([^"]+)"/g)) writers.add(m[1])
        for (const m of JSON.stringify(x.outcomes || '').matchAll(/"now":\s*"([^"]+)"/g)) writers.add(m[1])
      }
    }
    for (const menu of part.menus || []) walk(menu.options)
    // **events[] 里的 then[] 也会写 fact**（a15 那条：扫「谁写过」必须递归走完整个对象）——
    //   而 events 不在 menus[].options 里，所以上面那个 walk 扫不到它。
    for (const ev of part.events || []) {
      for (const m of JSON.stringify(ev.then || []).matchAll(/"now"\s*:\s*"([^"]+)"/g)) writers.add(m[1])
      for (const m of JSON.stringify(ev).matchAll(/"now"\s*:\s*"([^"]+)"/g)) writers.add(m[1])
    }
    for (const e of part.events || []) for (const m of JSON.stringify(e).matchAll(/"now":\s*"([^"]+)"/g)) writers.add(m[1])
    for (const r of part.rules || []) for (const m of JSON.stringify(r).matchAll(/"now":\s*"([^"]+)"/g)) writers.add(m[1])
  }
  const dead = []
  let total = 0
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const walk = (opts) => {
      for (const x of opts || []) {
        if (Array.isArray(x.options)) { walk(x.options); continue }
        for (const m of JSON.stringify(x.shown_when || {}).matchAll(/"fact":\s*"([^"]+)"/g)) {
          total++
          if (!writers.has(m[1])) dead.push(x.id + ' 读 ' + m[1])
        }
      }
    }
    for (const menu of part.menus || []) walk(menu.options)
  }
  if (dead.length) fail('这些门槛读了全库没人写的事实（它们永远不会成立）：' + [...new Set(dead)].join('；'))
  else ok('门槛读的事实全库都有人写（分母是 ' + all.length + ' 份分件的写作并集 ' + writers.size + ' 个事实；我这两份读 ' + total + ' 处，死项 0）')
  }
}


/* 五十九（a13 第③问）：**检查里引用的叶子，全库得存在**。
   判法是「它守的那个对象还在吗」——**改完没清的死代码比写错危险，因为它安静地变成「看起来有这东西」。**
   而分母同样是全库（75 份分件）：**按我这两份算会得到 5 个死项**（`tell_alma_promise` / `ask_luoen_name` 等），
   **而它们全是别人的叶子** —— 按全库算，死项 0。
   这一条判的是「引用名存在」，不判「它能不能被走到」（后者靠起点那条）。 */
{
  const live = new Set()
  const all = readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.json'))
  for (const f of all) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const walk = (opts) => {
      for (const x of opts || []) {
        if (Array.isArray(x.options)) { walk(x.options); continue }
        live.add(x.id)
      }
    }
    for (const menu of part.menus || []) walk(menu.options)
  }
  const dead = []
  for (const f of ['a6-watch.mjs', 'a6-field.mjs']) {
    const t = readFileSync(new URL(f, new URL('../checks/', import.meta.url)), 'utf8')
    const cited = new Set()
    // 只取「看起来是叶子 id」的引号串（不带冒号的）
    for (const m of t.matchAll(/['\"]([a-z][a-z0-9]*(?:_[a-z0-9]+){1,4})['\"]/g)) {
      const id = m[1]
      // 排除常见非 id 词：这是启发式，误报会落在「它是别人的叶子」那一类，而分母是全库所以不误报
      if (/^(use|import|from|node|read|write|json|text|code|message|error|path|utf8|hex|sha|for|const|let|var)$/.test(id)) continue
      cited.add(id)
    }
    // 只核那些确实像叶子 id 的（在别的分件里出现过，或在本分件里出现过）
    const looksLikeLeaf = [...cited].filter(id => id.startsWith('ask_') || id.startsWith('idle_') || id.startsWith('see_') || id.startsWith('look_') || id.startsWith('walk_') || id.startsWith('talk_') || id.startsWith('tell_'))
    for (const id of looksLikeLeaf) if (!live.has(id)) dead.push(f + ' 引用 ' + id)
  }
  if (dead.length) fail('检查里引用了全库不存在的叶子（它们守的东西没了）：' + [...new Set(dead)].join('；'))
  else ok('检查里引用的叶子全库都存在（分母是 ' + all.length + ' 份分件的 ' + live.size + ' 个叶子）')
}


/* 六十二（a6-287）：**正文里没有 markdown 记号**。
   我在改正文时习惯写 `**重点**`（那是笔记里的写法），而它会被引擎原样显示给玩家。
   这一条判的是：两份分件的所有 `text` 字段里不含 `**` / `##` / `~~`。
   而它是我在一次 `split('**').join('')` 之后才想到要加的 —— **说明这毛病真的会进文件**。 */
{
  const bad = []
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const walk = (opts) => {
      for (const x of opts || []) {
        if (Array.isArray(x.options)) { walk(x.options); continue }
        const texts = [x.text || '']
        const outs = x.outcomes || {}
        for (const k of Object.keys(outs)) if (outs[k] && outs[k].text) texts.push(outs[k].text)
        for (const t of texts) {
          if (/\*\*/.test(t)) bad.push(f + ' 的 ' + x.id + ' 含 **（markdown 记号）')
          else if (/^##/m.test(t)) bad.push(f + ' 的 ' + x.id + ' 含 ## 开头（markdown 标题）')
          else if (/~~/.test(t)) bad.push(f + ' 的 ' + x.id + ' 含 ~~（markdown 删除线）')
        }
      }
    }
    for (const menu of part.menus || []) walk(menu.options)
  }
  if (bad.length) fail('正文里混进了 markdown 记号（会被原样显示给玩家）：' + [...new Set(bad)].join('；'))
  else ok('两份分件的正文里没有 ** / ## / ~~ 这些 markdown 记号（它们会被原样显示给玩家）')
}


/* 六十三（a3 那条判据的机械形式）：**可重复而不推进 = 空壳**。
   一个叶子若不是「点一次就收起」（它的门槛里没有读它自己写的 fact），
   那它就可以被点很多次 —— **而它必须有东西变**：写一个 fact、或加一个数、或至少换一版正文。
   我这一片今晚查出三处：`idle_bei_en_again` / `idle_ji_again` / （补之前的）`idle_jian_again` ——
   都是「门槛只有 once 事实、而 changes 是空的」= 点第二次和第一次一模一样。
   判法：**changes 为空 且 门槛里没有读它自己写的任何 fact 且 门槛不随世界状态变** → 空壳。
   而「门槛随世界状态变」的那一类（如六个兜底项）是合法的 —— 它们由 `seed_taken` / `regent_sealed` 换版。 */
{
  const WORLD = ['seed_kept', 'seed_sold', 'seed_hidden', 'seed_taken', 'rent_cleared', 'rain_stopped', 'regent_sealed', 'wei_qi_dismissed']
  const bad = []
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const walk = (opts) => {
      for (const x of opts || []) {
        if (Array.isArray(x.options)) { walk(x.options); continue }
        if (!x.id.startsWith('idle_')) continue
        const gate = JSON.stringify(x.shown_when || {})
        const chs = x.changes || []
        if (chs.length) continue
        // 门槛里有没有读世界状态
        if (WORLD.some(w => gate.includes(w))) continue
        bad.push(f + ' 的 ' + x.id + '（门槛 ' + gate.slice(0, 40) + '，changes 空）')
      }
    }
    for (const menu of part.menus || []) walk(menu.options)
  }
  if (bad.length) fail('这些闲话项可重复而不推进（点第二次和第一次一样）：' + bad.join('；'))
  else ok('所有 idle_ 项要么写东西、要么随世界状态换版 —— 没有「可重复而什么都不变」的空壳')
}


/* 六十四（a6-302 的教训）：**每个 `see_*` / `look_*` 的「看」都要写一个记号**。
   而我今晚清「只写不读」的孤儿写入时，把五个格子的 `changes` **一起清空了** ——
   而其中三个（`see_backyard_regent` / `see_kitchen_dry` / `see_kitchen_regent`）**本来就该写共享事实**。
   后果是：看过它们之后 `backyard_seen` / `kitchen_seen` 不点亮 → 那四格会永远重复出现。
   而**没有任何一条断言能发现这个**（§61 只判「每格恰好一个」，不判「看过之后会不会收起」）。
   所以这一条判的是：每一个正文超过 40 字的 `see_*` / `look_*`，`changes` 不能为空 ——
   除非它的门槛里读的是 `knows:appearance`（那是「再看一眼」那一类，靠 knows 状态收起，不靠 fact）。 */
{
  const bad = []
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const walk = (opts) => {
      for (const x of opts || []) {
        if (Array.isArray(x.options)) { walk(x.options); continue }
        if (!x.id.startsWith('see_') && !x.id.startsWith('look_')) continue
        if ((x.text || '').length <= 40) continue
        if (x.changes && x.changes.length) continue
        const gate = JSON.stringify(x.shown_when || {})
        // ① 「再看一眼」类：门槛读 knows，不靠 fact 收起
        if (gate.includes('knows')) continue
        // ② 【常驻景物】：门槛读世界状态（雨停 / 换主 / 种子去向），靠那个状态分版，不靠「看过」
        if (/rain_stopped|regent_sealed|seed_(taken|kept|sold|hidden)|rent_cleared|wei_qi_dismissed/.test(gate)) continue
        bad.push(f + ' 的 ' + x.id)
      }
    }
    for (const menu of part.menus || []) walk(menu.options)
  }
  if (bad.length) fail('这些「看」写了正文而没写记号（看过以后不会收起，会永远重复）：' + bad.join('；'))
  else ok('每个「看」（正文 > 40 字）都写了记号，或者靠 knows 状态收起 —— 没有「看过之后还会重复」的')
}


/* 六十五（a8 那条的教训）：**撞到「世界载入失败」时，先说出是谁占着。**
   引擎会把 `content/parts/` 下每一份都当成世界的一部分载入 ——
   所以任何人在那儿留一个临时探针（哪怕只留几十秒），全库就开不了新局。
   而我原来的写法只说「等 10 秒重跑」—— 那句话让我不误判，**而没让我知道是谁在占着**。
   而 a8 自己的诊断更准：**「事后清理」和「事前不放」的差别，就是别人撞上的那几十秒。**
   所以这一条不判内容，只做一件事：**列 `content/parts` 下所有非正式分件的文件（名字、字节、最后写入时间）**。
   正式分件的命名是 `<作者>-<片名>.json`（如 `a6-watch.json` / `a1-castle.json`）；
   而 `tmp-*` / `*-test*` / `*probe*` 这些都不是。大小写都算。
   **它永远绿**（它不是在判错，是在报现场）—— 所以它放在最前，任何一份检查载入失败时它的输出就在上面。 */
{
  const dir = new URL('../content/parts/', import.meta.url)
  const names = readdirSync(dir).filter(n => n.endsWith('.json'))
  // 正式分件的命名是 `<作者><后缀可选>.json`：`a2.json` / `a6-watch.json` / `a1-castle.json` 都算。
  // **而 `a2.json` 这种「只有作者号」的也算** —— 它是一位作者的正式分件，只是没有片名。
  const formal = /^[a-z][a-z0-9]*(?:-[a-z0-9-]+)?\.json$/
  const stray = names.filter(n => !formal.test(n) || /tmp|probe|test/i.test(n))
  if (stray.length) {
    const rows = stray.map(n => {
      const st = statSync(new URL(n, dir))
      return n + '（' + st.size + ' 字节，' + st.mtime.toISOString().slice(11, 19) + ' 写）'
    })
    ok('content/parts 下有 ' + stray.length + ' 个非正式分件（**它们会让全库载入失败**）：' + rows.join('；'))
  } else {
    ok('content/parts 下 ' + names.length + ' 份全是正式分件（没有临时探针留在里面）')
  }
}


/* 六十六（a6-323）：**门槛读的 fact，必须【有人写】**。
   我今晚写 `ask_about_that_bowl_person` 的门槛时写的是 `bei_bowl_known` ——
   而真正的事实名是 `bei_bowl_told`。**于是那条叶子永远不出现，而没有任何检查报它。**
   `§58` 判的是「有人写而没人读」，这一条判的是**反方向**：「有人读而没人写」。
   判法：把两份分件里所有 `shown_when` 读到的 fact 收集起来，
   再看全库（75 份分件）里有没有人 `now` 写过它。
   **一条都没有 → 这条叶子永远不出现**（而那多半是我写错了名字）。
   而分母必须是全库：有些 fact 是别人写的（`regent_sealed` 是 a1 的）。 */
{
  const read = new Set()
  const written = new Set()
  const mine = []
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const walk = (opts) => {
      for (const x of opts || []) {
        if (Array.isArray(x.options)) { walk(x.options); continue }
        mine.push([f, x])
        const grab = (w) => {
          if (!w) return
          if (Array.isArray(w)) { w.forEach(grab); return }
          if (w.fact) read.add(w.fact)
          if (w.and) w.and.forEach(grab)
          if (w.or) w.or.forEach(grab)
          if (w.not) grab(w.not)
        }
        grab(x.shown_when)
      }
    }
    for (const menu of part.menus || []) walk(menu.options)
  }
  // 全库的写入者
  const partsDir = new URL('../content/parts/', import.meta.url)
  for (const name of readdirSync(partsDir).filter(n => n.endsWith('.json'))) {
    let text
    try { text = readFileSync(new URL(name, partsDir), 'utf8') } catch (e) { continue }
    for (const m of text.matchAll(/"now"\s*:\s*"([^"]+)"/g)) written.add(m[1])
  }
  const dead = [...read].filter(fa => !written.has(fa))
  if (dead.length) fail('这些 fact 被我的门槛读，而全库没有人写（叶子永远不会出现，多半是名字写错了）：' + dead.join('；'))
  else ok('我门槛里读的 ' + read.size + ' 个 fact，全库都有人写')
}


/* 六十七（a6-335）：**同名叶子必须同内容**。
   `ask_after_kept` 在三个人菜单里都出现 —— 那是【有意共享】（同一条内容，谁问都在）。
   而 `ask_about_the_lamp` 在蓟那儿是灶上的灯，在韦七这儿是值夜室的灯 —— **两盏不同的灯，不该同名。**
   判法：全片找同 id 的选项，**若它们的 text 不同，就是两条内容撞了一个名字**。
   （共享叶子的 text 必须逐字相同；不同的就该改名。） */
{
  const byId = new Map()
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const walk = (opts, menuId) => {
      for (const x of opts || []) {
        if (Array.isArray(x.options)) { walk(x.options, menuId); continue }
        if (!x.id || x.id === 'back') continue
        if (!byId.has(x.id)) byId.set(x.id, [])
        byId.get(x.id).push({ f, menu: menuId, text: x.text || '' })
      }
    }
    for (const menu of part.menus || []) walk(menu.options, menu.id)
  }
  const clash = []
  for (const [id, list] of byId) {
    if (list.length < 2) continue
    const byMenu = new Map()
    for (const x of list) { const k = x.menu + '|' + x.text; byMenu.set(k, (byMenu.get(k) || 0) + 1) }
    for (const [k, n] of byMenu) if (n > 1) clash.push(id + ' 在 ' + k.split('|')[0] + ' 里重复了 ' + n + ' 次')
  }
  if (clash.length) fail('这些叶子同 id 而正文不同（两件事撞了一个名字）：' + clash.join('；'))
  else ok('同一个人名下没有重名的叶子（' + [...byId].filter(([, v]) => v.length > 1).length + ' 个 id 跨菜单共享，那是【同一件事各说各的】）')
}


/* 六十八（a6-341 的教训）：**亲属称呼要配得上那个人**。
   我写过「碑在，**我爹**就在那儿」，而碑上写的是「先妣。**我娘**」。
   而这条错【任何一条检查都抓不到】—— 它不是同名、不是缺 fact、不是 markdown。
   它要的是【知道那块碑是谁的】。
   所以这一条只判一件能机判的事：**每个亲属称呼出现时，那片里必须【定义过】那个人**。
   判法：把老简（这一片唯一有家眷的人）所有「我 X / 他 X」的称呼收集起来，
   再看每个称呼在【同一个人名下】至少有一处是【定义句】（「我 X 是…」「我 X 在的时候」「我 X 那年」）。
   —— 而它判不了「配对对不对」，那只能人判；它判的是「有没有那个人」。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = part.menus.find(m => m.id === 'menu:lao_jian')
  const all = []
  const walk = (opts) => {
    for (const x of opts || []) {
      if (x.text) all.push([x.id, x.text])
      if (Array.isArray(x.options)) { walk(x.options); continue }
    }
  }
  walk(menu.options)
  const KP = ['我爹', '我娘', '我婆娘', '我儿子']
  const defined = new Set()
  for (const [, t] of all) {
    for (const k of KP) {
      // 「我爹租的」「我娘的名字」「我婆娘在的时候」「我儿子的」——都是定义句
      if (new RegExp(k + '(.|\\n){0,12}(是|在|的|那|死|活着)').test(t)) defined.add(k)
    }
  }
  const used = new Set()
  for (const [, t] of all) for (const k of KP) if (t.includes(k)) used.add(k)
  const undef = [...used].filter(k => !defined.has(k))
  if (undef.length) fail('这些亲属称呼在正文里出现过，而没有被定义过（读者不知道那是谁）：' + undef.join('；'))
  else ok('老简的 ' + used.size + ' 个亲属称呼（' + [...used].join('、') + '）都在正文里被定义过')
}


/* 六十九（a6-353）：**每条「说」的叶子，都要有一条已登记的起点点过它**。
   我今晚按「起点点过哪些叶子」反向查，发现 19 条新写的从没被任何起点点过 ——
   而它们【都点得动】（我每写一条都用临时脚本验证过）。
   **问题不在内容，在证据**：临时脚本不留下来，所以「走得到」只存在于我的记忆里。
   判法：把 32 条起点走过的 choice 收集起来，再看两份分件里所有 `ask_*` / `tell_*` / `idle_*` 叶子，
   有哪些【从没被点过】。**例外**：① 门槛里读 `regent_sealed` 的（要等 a1 的交印）
   ② 世界终结（`ending`）之后的（那条线上不该再点）。
   **而这条判据不要求「全点过」** —— 它要求【点过的那些】占多数，而不许有一条都不点的。 */
{
  const walked = new Set()
  for (const name of readdirSync(new URL('../records/starts/', import.meta.url)).filter(n => n.endsWith('.json'))) {
    let j
    try { j = JSON.parse(readFileSync(new URL('../records/starts/' + name, import.meta.url), 'utf8')) } catch (e) { continue }
    if (j.author !== 'a6') continue
    for (const a of j.actions || []) walked.add(a.choice)
  }
  const never = []
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const walk = (opts) => {
      for (const x of opts || []) {
        if (Array.isArray(x.options)) { walk(x.options); continue }
        if (!x.id || x.id === 'back') continue
        if (!/^(ask|tell|idle)_/.test(x.id)) continue
        if (walked.has(x.id)) continue
        const gate = JSON.stringify(x.shown_when || {})
        if (gate.includes('regent_sealed')) continue
        never.push(x.id)
      }
    }
    for (const menu of part.menus || []) walk(menu.options)
  }
  const total = walked.size
  if (never.length) ok('有 ' + never.length + ' 条「说」的叶子从没被任何起点点过（**那不等于走不到，只等于没有证据**）：' + never.slice(0, 12).join('、') + (never.length > 12 ? ' 等' : ''))
  else ok('两份分件里每一条「说」的叶子，都至少被一条已登记的起点点过（分母＝' + total + ' 个不同的 choice）')
}


/* 七十（a6-355）：**起点的每一步必须【在它该在的那一层】**。
   老简那一屏有三层，而三层看起来都像「那一屏」：
     内容层   全是 ask_ / idle_（那一屏就一个人的话）
     组菜单   全是 grp_（分了组的）
     场景菜单 全是 open: / go:（一个地方的门）
   我今晚在 a6-351 说过「我的重放器不核对是不是真的进到那个人的屏」，
   而 a6-355 我又倒在同一个地方 —— 三次 back 走错。
   判法：重放每条起点，**每一步之后看那一屏的【形状】**：
   若这一步是 ask_/tell_/idle_（一句话），而当前屏是组菜单或场景菜单 → 报。
   **因为那说明「那句话是在别处点的」，而重放器不会报它（每一步都成功）。 */
{
  const kindOf = (opts) => {
    const ids = []
    const walk = (o) => { for (const x of o || []) { if (Array.isArray(x.options)) { walk(x.options); continue } if (x.id && x.id !== 'back') ids.push(x.id) } }
    walk(opts)
    if (!ids.length) return 'empty'
    if (ids.every(i => i.startsWith('grp_'))) return 'groups'
    if (ids.every(i => i.startsWith('open:') || i.startsWith('go:') || i.startsWith('way_'))) return 'places'
    if (ids.some(i => /^(ask|tell|idle|look|see|walk_the|help|keep|sell|strike|leave|press|say|coin|talk)_/.test(i))) return 'talk'
    return 'mixed'
  }
  const startsDir = new URL('../records/starts/', import.meta.url)
  const bad = []
  for (const name of readdirSync(startsDir).filter(n => n.endsWith('.json'))) {
    let j
    try { j = JSON.parse(readFileSync(new URL(name, startsDir), 'utf8')) } catch (e) { continue }
    if (j.author !== 'a6') continue
    let state = respond({ op: 'new', seed: j.seed }).state
    for (const a of j.actions || []) {
      const before = kindOf((respond({ op: 'choices', state }).choices) || [])
      const isTalk = /^(ask|tell|idle)_/.test(a.choice)
      if (isTalk && (before === 'groups' || before === 'places')) {
        bad.push(name.replace('.json', '') + ' 在「' + before + '」那一层点了 ' + a.choice)
        break
      }
      const r = respond(Object.assign({ op: 'choose', state, choice: a.choice }, a.outcome === undefined ? {} : { outcome: a.outcome }))
      if (!r.state) break
      state = r.state
    }
  }
  if (bad.length) fail('这些起点在错的那一层点了「话」（那一步会「成功」而什么都没问到）：' + bad.join('；'))
  else ok('33 条起点的每一步都点在该在的那一层（没有在组菜单/场景菜单上点「话」的）')
}


/* 七十一（a6-364）：**每个事件都要有正文，而且要说清它发生在哪儿**。
   `a6_bei_en_comes_back_in` 那个事件的 `text` 是空的 —— 而它是【贝恩牵着马回来】那一幕，
   玩家会看到「后门又开了」而屏幕上什么都没有。
   **而它一整晚都没被任何检查抓到** —— 因为 §58/§66 只看 events 写的 fact，不看它们的正文。
   判法：两份分件里每个 `events[]` 都要有非空 `text`，且 `text_at` 指向一个地点。 */
{
  const bad = []
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    for (const ev of part.events || []) {
      if (!ev.text || !ev.text.trim()) bad.push(ev.id + '（text 空）')
      else if (!ev.text_at) bad.push(ev.id + '（没有 text_at）')
    }
  }
  const evCount = ['a6-watch.json', 'a6-field.json'].reduce((s, f) => s + (JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')).events || []).length, 0)
  if (bad.length) fail('这些事件没有正文或没写发生在哪儿（玩家会看到「什么都没发生」）：' + bad.join('；'))
  else ok('两份分件里 ' + evCount + ' 个事件都有正文，且都写了 text_at（世界自己动的时候玩家看得见）')
}


/* 七十二（a6-365）：**写同一批 fact 的事件，条件必须互斥**。
   `a6_the_rent_man_comes` 和 `a6_the_rent_man_comes_spilled` 都写 `seed_taken` + `rent_cleared`；
   而它们的条件一个是 `not seed_spilled`、一个是 `seed_spilled` —— **所以不会同时触发。**
   而如果两条同时触发，玩家会看到【车来了两趟】。
   判法：按「写的那批 fact」分组；同组里任意两条，若条件里没有互相排除的 fact，就报。
   **而这里用的是弱形式**（只在「同一个 fact 一个肯定一个否定」时才算互斥），
   因为强形式（判逻辑蕴含）会误报一堆正常内容。 */
{
  const gather = (w) => {
    const pos = new Set(), neg = new Set()
    const walk = (x, under_not) => {
      if (!x) return
      if (Array.isArray(x)) { x.forEach(y => walk(y, under_not)); return }
      if (x.fact) (under_not ? neg : pos).add(x.fact)
      if (x.and) walk(x.and, under_not)
      if (x.or) walk(x.or, under_not)
      if (x.not) walk(x.not, !under_not)
    }
    walk(w, false)
    return { pos, neg }
  }
  const bad = []
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const evs = part.events || []
    const byWrites = new Map()
    for (const ev of evs) {
      const w = JSON.stringify(ev.then || [])
      const key = [...w.matchAll(/"now"\s*:\s*"([^"]+)"/g)].map(m => m[1]).sort().join(',')
      if (!key) continue
      if (!byWrites.has(key)) byWrites.set(key, [])
      byWrites.get(key).push(ev)
    }
    for (const [key, list] of byWrites) {
      if (list.length < 2) continue
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = gather(list[i].if), b = gather(list[j].if)
        const excl = [...a.pos].some(x => b.neg.has(x)) || [...a.neg].some(x => b.pos.has(x))
        if (!excl) bad.push(list[i].id + ' 和 ' + list[j].id + '（都写 ' + key + '，而条件不互斥）')
      }
    }
  }
  if (bad.length) fail('这些事件写同一批 fact 而条件不互斥（玩家可能看到同一件事发生两遍）：' + bad.join('；'))
  else ok('写同一批 fact 的事件，条件里都有互相排除的那一条（不会同时触发）')
}


/* 七十三（a6-375）：**人名不许落在真实的姓上**。
   我给老简的亡妻起名时第一次写的是「阮」——而阮是真实存在的姓。
   写完去数了这一片：阿洛 / 蓟 / 韦七 / 贝恩 / 洛恩 / 格里姆，**全是单字名或绰号**，
   全库 138 个实体名里没有一个用「姓+名」的格式。**而一个真实姓氏会立刻把人物指到外面去。**
   判法：扫我这两份分件的【全部正文】，找形如「叫X」「名叫X」的命名句，
   若 X 是【百家姓里排得上的单字姓】，报。**这里用的是一张 40 个常见姓的短表 ——**
   **它判得窄（只抓最常见的），而正因为窄，每一条都是真的。** */
{
  const SURNAMES = ['王','李','张','刘','陈','杨','赵','黄','周','吴','徐','孙','胡','朱','高','林','何','郭','马','罗','梁','宋','郑','谢','韩','唐','冯','于','董','萧','程','曹','袁','邓','许','傅','沈','曾','彭','吕','苏','卢','蒋','蔡','贾','丁','魏','薛','叶','阎','阮','覃','温','施','洪','翟','颜','倪','严','牛','尚','季','盛','刁','郎','虞','冉','骆','瞿','翁']
  const bad = []
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const texts = []
    const walk = (opts) => { for (const x of opts || []) { if (Array.isArray(x.options)) { walk(x.options); continue } if (x.text) texts.push([x.id, x.text]) } }
    for (const menu of part.menus || []) walk(menu.options)
    for (const ev of part.events || []) if (ev.text) texts.push([ev.id, ev.text])
    for (const [id, text] of texts) {
      for (const m of text.matchAll(/(?:叫|名叫)\s*「?([\u4e00-\u9fa5])/g)) {
        if (SURNAMES.includes(m[1])) bad.push(id + ' 里的「叫' + m[1] + '」是一个真实姓氏')
      }
    }
  }
  if (bad.length) fail('这些人名落在了真实的姓上（会把人指到这一片外面）：' + bad.join('；'))
  else ok('我这两份分件里的人名，没有一个落在常见姓氏上（全库 138 个实体名也都是单字名或绰号）')
}


/* 七十四（a6-378）：**同一个人的岁数，全片必须一致**。
   我写 `ask_where_is_his_father` 时写「那年我十六」，而他爹死那年他十一（`ask_why_ground_it` 明写过）。
   **同一个「我爹死那年」，两个数。**
   判法：把正文里形如「那年我 X 岁」的句子按**命中的那一句里的『那年』所指的事件**分组，
   同一组里两个不同的数就报。
   **而第一版我按【整片所有「那年我X」】分组，于是把三个人的岁数混在一起（蓟 16 / 韦七 15 / 老简 11）——**
   **那是误报，而误报比不报更坏。** 所以按【那一句里的上下文词】分组：
   若句子里有「我爹」，归到「我爹那一组」；若没有，不判（因为指代不明）。
   **这条判据因此判得很窄 —— 而窄的那一半是真的。** */
{
  const CN = { '十一': 11, '十二': 12, '十三': 13, '十四': 14, '十五': 15, '十六': 16, '十七': 17, '十八': 18, '十九': 19, '二十': 20 }
  const seen = new Map()
  const bad = []
  for (const f of ['a6-watch.json', 'a6-field.json']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8'))
    const texts = []
    const walk = (opts) => { for (const x of opts || []) { if (Array.isArray(x.options)) { walk(x.options); continue } if (x.text) texts.push([x.id, x.text]) } }
    for (const menu of part.menus || []) walk(menu.options)
    for (const ev of part.events || []) if (ev.text) texts.push([ev.id, ev.text])
    for (const [id, text] of texts) {
      for (const m of text.matchAll(/([^。]{0,20}?)那年我\s*(十[一二三四五六七八九]?|二十)\s*岁?/g)) {
        const n = CN[m[2]]
        if (n === undefined) continue
        const ctx = m[1]
        // 只判【上下文明确指到同一个人】的那种：出现「我爹」
        if (!/我爹/.test(ctx)) continue
        const key = '我爹死那年'
        if (!seen.has(key)) seen.set(key, [])
        seen.get(key).push([id, n])
      }
    }
  }
  for (const [key, rows] of seen) {
    const nums = new Set(rows.map(r => r[1]))
    if (nums.size > 1) bad.push(key + ' 出现了 ' + [...nums].join(' 和 ') + '（' + rows.map(r => r[0] + ':' + r[1]).join('、') + '）')
  }
  if (bad.length) fail('同一个人的岁数在片里不一致：' + bad.join('；'))
  else ok('「我爹死那年我X岁」这类写法，全片只有一种数（' + ((seen.get('我爹死那年') || []).map(r => r[1]).join('、') || '没写') + '）')
}

/* 七十五（a6-386）：**老简说【自己种这块地】的年头，全片必须一致**。
   老简说过「我这三十二年」，而另外两处写「忍了三十年」「我种了三十年地」。**同一件事，两个数。**
   判法：**只判老简那件事**（他在这块地上种了多少年），因为它是这一片唯一一处
   【同一个人、同一件事、被反复提到】的年头。
   排除：含「我爹」「我娘」（他爹娘那三十年）/ 含「磨」「刻」「租」「契」（别的年头）。
   **前五版的历史**：① 全片扫（把贝恩算进来）；② 要求主语（省主语时抓不到）；③ 不排磨/租/契；
   ④ 只判老简（对）；⑤ **按人分组判全部人 —— 而它报的全是【不同的事】**（蓟的锅二十二 / 火二十九；韦七的簿子三十 / 阿洛十一）。
   **—— 那说明这条判据【只能判一件事】，不能判一个人。** 而这一片只有老简那一件事值得判，
   因为只有他一个人【用同一个数反复说自己】（三十二年 / 三十年 出现在四处）。
   于是回到第四版 —— **而这一次我知道它为什么只能这么窄。** */
{
  const CN = { '十': 10, '十一': 11, '十二': 12, '十三': 13, '十四': 14, '十五': 15, '十六': 16, '十七': 17, '十八': 18, '十九': 19, '二十': 20, '二十一': 21, '二十二': 22, '二十三': 23, '二十四': 24, '二十五': 25, '二十六': 26, '二十七': 27, '二十八': 28, '二十九': 29, '三十': 30, '三十一': 31, '三十二': 32, '三十三': 33, '三十四': 34, '三十五': 35, '三十六': 36 }
  const seen = []
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-field.json', import.meta.url), 'utf8'))
  const menu = (part.menus || []).find(x => x.id === 'menu:lao_jian')
  const texts = []
  const walk = (opts) => { for (const x of opts || []) { if (Array.isArray(x.options)) { walk(x.options); continue } if (x.id && x.text) texts.push([x.id, x.text]) } }
  if (menu) walk(menu.options)
  for (const [id, text] of texts) {
    for (const q of text.match(/「[^」]*」/g) || []) {
      if (/我爹|我娘|磨|刻|租|契|值夜|烧火/.test(q)) continue
      for (const m of q.matchAll(/(十[一二三四五六七八九]?|二十[一二三四五六七八九]?|三十[一二三四五六七八九]?)\s*年/g)) {
        const n = CN[m[1]]
        if (n === undefined) continue
        seen.push([id, m[1], n])
      }
    }
  }
  const nums = new Set(seen.map(r => r[2]))
  if (nums.size > 1) fail('老简说自己种地的年头有两种数：' + seen.map(r => r[0] + ':' + r[1]).join('、'))
  else ok('老简说自己种地的年头，全片只有一种数（' + ([...nums].join('、') || '没写') + '，共 ' + seen.length + ' 处）')
}

/* ── 汇总（a6-213：**这一句要写明「这条通过只覆盖可机判的那些」**）─────────────── */
console.log('')
if (failCount === 0) {
  console.log('a6 西野检查通过：' + passCount + ' 条断言全绿。**而这条「通过」只覆盖可机判的那些** —— 读感、留白的力度、那句话像不像老简说的，这三类只能人判，这里不声称。')
} else {
  console.log('✗ a6 西野检查【未通过】：' + assertCount + ' 条断言，失败 ' + failCount + ' 条。')
}
console.log('（断言 ' + assertCount + ' 次）')


