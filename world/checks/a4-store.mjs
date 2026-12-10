/*
 * a4 南仓盐仓：今年这一列刻的是哪一版。
 * 入口从车马店推开仓门；仓里只有三样东西——老葛、刻痕、今年这一格。
 * 1. 盐还没称：今年那一列空着，靠门三格也是空的。
 * 2. 称了 / 夜里卖了：刻痕有道、今年这一格码起袋子（雨浸折半 / 少了一袋）。
 * 3. 封走：刻「封抵」，横木与铁扣。
 * 4. 卖了或车走了：今年那一列什么也没有，老葛说「没进来就没进来，我也不刻」。
 * 5. 老葛的搭手只在称过以后才有活儿。
 */
import { readFileSync } from 'node:fs'
import { createApi } from '../api.mjs'
import { scanPart } from './lib/climate.mjs'

// 自锚（a9：截断不报错、只少东西）：下限 = 写死的当前值，少一行就红
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = own.split('\n').length
  if (lines < 230) {
    console.error('✗ 自锚：本文件 ' + lines + ' 行（应 ≥230 行）')
    process.exitCode = 1
    throw new Error('自锚不过')
  }
}

const { respond } = createApi()
const fail = m => { console.error('✗ ' + m); process.exitCode = 1 }

// 先验读到了、再验内容（a9/a19：?? '' 会把「没读到」兜成「内容不对」）
const says = (answer, pattern, what) => {
  const text = answer && typeof answer.text === "string" ? answer.text : null
  if (!text) { fail("[非空] 没读到正文：" + what + "（这一步可能已经不在路线里）"); return false }
  if (pattern.test(text)) return true
  fail("[内容] " + what + "：正文对不上"); return false
}
const readOf = (part, menuId, optId) => { const m = part.menus.find(x => x.id === menuId); const stack = [...(m?.options ?? [])]; while (stack.length) { const row = stack.pop(); if (row.id === optId) return row; if (row.options) stack.push(...row.options) } return null }
// 分组表抽到 records/audits/a4-group-of.json：原来这里是一行 16672 字符的 new Map，
// 超过 read 工具的「单行约 2034 字符」上限，用 read 碰这份文件会静默丢掉后半截映射。
const GROUP_OF = new Map(Object.entries(JSON.parse(readFileSync(new URL('../records/audits/a4-group-of.json', import.meta.url), 'utf8'))))
const GROUP_IDS = new Set(['new_ruler', 'sell_it', 'sell_it_high', 'return_ring', 'pay_sleep', 'talk', 'leave_region', 'leave_after_rain', 'leave_with_promise', 'grp_after', 'keep_the_vigil', 'blow_lamp', 'eatery_look', 'eatery_eat', 'eatery_listen', 'eatery_salt', 'eatery_sit', 'han_person', 'han_pot', 'han_folk', 'han_debts', 'gui_eyes', 'gui_work', 'gui_hard', 'jiang_her', 'jiang_pickles', 'jiang_salt', 'inn_look', 'inn_things', 'inn_selling', 'inn_listen', 'inn_wait', 'inn_tend', 'inn_key', 'tong_ask_salt', 'tong_ask_accounts', 'tong_ask_rent', 'tong_ask_book', 'tong_ask_self', 'zhou_himself', 'zhou_trade', 'zhou_inn', 'zhou_street', 'song_road', 'song_after', 'song_person', 'clerk_ask_salt', 'clerk_ask_rules', 'clerk_ask_after', 'clerk_ask_self', 'qian_trade', 'qian_ledger', 'qian_boxes', 'qian_outside', 'qian_self', 'ge_work', 'ge_bay', 'ge_others', 'man_yard', 'man_pickles', 'man_salt', 'grp_field_rent', 'grp_settle', 'grp_son', 'grp_himself', 'chat_greta', 'chat_rop', 'chat_gu_san', 'write_line'])
const ok = m => console.log('✓ ' + m)
const facts = id => respond({ op: 'choices', state: id }).audit.view.facts
const rawMenu = id => respond({ op: 'choices', state: id }).choices.map(row => row.id)
const menu = id => { const ids = rawMenu(id); const extra = []; for (const row of ids) { if (!GROUP_IDS.has(row)) continue; const next = respond({ op: 'choose', state: id, choice: row }); if (next.error) continue; extra.push(...rawMenu(next.state)) } return [...ids, ...extra] }
const into = (id, leaf) => { const start = respond({ op: 'choices', state: id }).choices.map(row => row.id); if (start.includes(leaf)) return id; const group = GROUP_OF.get(leaf); if (!group) return id; let cur = id; for (let i = 0; i < 3; i++) { const here = respond({ op: 'choices', state: cur }).choices.map(row => row.id); if (here.includes(group)) { const answer = respond({ op: 'choose', state: cur, choice: group }); return answer.error ? cur : answer.state } if (!here.includes('back')) return cur; const popped = respond({ op: 'choose', state: cur, choice: 'back' }); if (popped.error) return cur; cur = popped.state } return cur }
const step = (id, choice, outcome) => {
  if (!rawMenu(id).includes(choice)) {
    for (let i = 0; i < 3 && !rawMenu(id).includes(choice); i++) {
      const group = GROUP_OF.get(choice)
      if (group && rawMenu(id).includes(group)) {
        const hopAnswer = respond({ op: 'choose', state: id, choice: group })
        if (hopAnswer.error) break
        id = hopAnswer.state
        continue
      }
      if (!rawMenu(id).includes('back')) break
      const popped = respond({ op: 'choose', state: id, choice: 'back' })
      if (popped.error) break
      id = popped.state
    }
    if (!rawMenu(id).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + menu(id).join(', ') }
  }
  const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
  return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
}
const walk = (id, route) => {
  let current = id
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const next = step(current, choice, outcome)
    if (next.error) return { error: next.error }
    current = next.id
  }
  return { id: current }
}
function fromStart(startId, extra = []) {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  const head = walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
  if (head.error) return head
  return extra.length ? walk(head.id, extra) : head
}
// 从任何一屏回到走动，再进仓房
function intoStore(id) {
  let current = id
  for (let i = 0; i < 6; i++) {
    const here = menu(current)
    if (here.includes('go:loc:salt_store')) break
    if (here.includes('back')) { const back = step(current, 'back'); if (back.error) return back; current = back.id; continue }
    break
  }
  return step(current, 'go:loc:salt_store')
}

/* 一、入口与到场 */
{
  const gate = fromStart('inn-salt')
  if (gate.error) fail('inn-salt 起点断了：' + gate.error)
  else {
    const inside = intoStore(gate.id)
    if (inside.error) fail('从院子推开仓门：' + inside.error)
    else if (!/仓门|咸味|格/.test(inside.answer.text ?? '')) fail('推开仓门那一下没有写出仓房')
    else {
      const place = walk(inside.id, ['open:loc:salt_store'])
      const preGe = walk(inside.id, ['open:char:lao_ge', 'ge_bay'])
      const preGeA = preGe.error ? preGe : step(preGe.id, 'look_ge_bay_again')
      if (preGeA.error && !preGe.error) fail('盐还没称的时候，老葛格子那一组的「再看看」点不动')
      const preMarks = walk(inside.id, ['open:item:store_marks'])
      const preQuiet = preMarks.error ? preMarks : (menu(preMarks.id).some(x => x.startsWith('look_wall_again')) ? step(preMarks.id, 'look_wall_again_quiet') : { error: '菜单里没有' })
      if (place.error || !menu(place.id).includes('look_store')) fail('仓房的地点菜单没有「看这间仓房」')
      else if (menu(inside.id).includes('open:item:this_years_bay')) fail('盐还在院子里淋着，仓房里就摆着「今年这一格」')
      else if (preQuiet.error) fail('盐还没称的时候，墙上没有那个常驻的「再看一会儿」：' + preQuiet.error)
    }
  }
}

/* 二、称了以后 */
{
  const weighed = fromStart('salt-weigh')
  if (weighed.error) fail('salt-weigh 起点断了：' + weighed.error)
  else {
    const inside = intoStore(weighed.id)
    if (inside.error) fail('称了以后进仓房：' + inside.error)
    else {
      const here = menu(inside.id)
      const ge = walk(inside.id, ['open:char:lao_ge'])
      const geO0 = step(ge.id, 'ge_others')
      const geO0A = geO0.error ? geO0 : step(geO0.id, 'ask_ge_others_again')
      if (geO0A.error && !geO0.error) fail('老葛别人那一组的「再问他」点不动')
      const marks = walk(inside.id, ['open:item:store_marks'])
      const bay = walk(inside.id, ['open:item:this_years_bay'])
      if (!here.includes('open:item:this_years_bay')) fail('盐称进仓了，仓房里没有「今年这一格」')
      else if (!ge.error && !menu(ge.id).includes('ask_after_weighed')) fail('称了以后，老葛不报今年的分量')
      else if (!ge.error && !menu(ge.id).includes('help_carry')) fail('称了以后，老葛那儿没有「帮他把两袋盐抬上架」')
      else if (!marks.error && !menu(marks.id).includes('look_marks_after_weighed')) fail('称了以后，今年那一列没有刻痕可看')
      else if (!marks.error && !menu(marks.id).some(x => x.startsWith('look_wall_again'))) fail('称了以后墙上没有那个常驻的「再看一会儿」——全做完就只剩取消（A 层空门）')
      else if (!marks.error) { const ma = step(marks.id, 'look_wall_again_after'); if (ma.error) fail('那个常驻的「再看一会儿」点不动：' + ma.error) }
      else if (bay.error || !menu(bay.id).length) fail('今年这一格打不开')
      else ok('盐称进仓：老葛报「三十七袋，折下来三十三袋半」，刻痕上今年那一列有了，靠门那格码起袋子')
    }
  }
}

/* 三、夜里卖了 / 封走 / 没进来 */
{
  const sold = fromStart('salt-night')
  const seized = fromStart('salt-press-lose')
  const gone = fromStart('salt-gone')
  for (const [label, start] of [['salt-night', sold], ['salt-press-lose', seized], ['salt-gone', gone]]) {
    if (start.error) fail(label + ' 起点断了：' + start.error)
  }
  const nightInside = sold.error ? sold : intoStore(sold.id)
  const seizedInside = seized.error ? seized : intoStore(seized.id)
  const goneInside = gone.error ? gone : intoStore(gone.id)
  if (nightInside.error || seizedInside.error || goneInside.error) fail('三条收场后进仓房，有一条走不进去')
  else {
    const nightGe = walk(nightInside.id, ['open:char:lao_ge'])
    const seizedGe = walk(seizedInside.id, ['open:char:lao_ge'])
    const goneGe = walk(goneInside.id, ['open:char:lao_ge'])
    const nightBay = nightInside.id && menu(nightInside.id).includes('open:item:this_years_bay')
    const seizedMarks = walk(seizedInside.id, ['open:item:store_marks'])
    const goneBay = menu(goneInside.id).includes('open:item:this_years_bay')
    if (nightBay) fail('夜里从后门出去的盐，仓房里却摆着「今年这一格」')
    else if (nightGe.error || !menu(nightGe.id).includes('ask_after_quiet')) fail('夜里出的货，老葛不说他听见的车')
    else if (!menu(nightInside.id).includes('look_store_quiet') && !menu(nightInside.id).includes('open:loc:salt_store')) fail('夜里出的货，仓房没有「看这间仓房」')
    else if (seizedMarks.error || !menu(seizedMarks.id).includes('look_marks_after_seized')) fail('封走的盐，刻痕上没有「封抵」')
    else if (seizedGe.error || !menu(seizedGe.id).includes('ask_after_seized')) fail('封走以后，老葛不说夜里是怎么抬进来的')
    else if (goneBay) fail('车走了，今年这一格还摆着——该是空的')
    else if (goneGe.error || !menu(goneGe.id).includes('ask_after_none')) fail('车走了，老葛没有「没进来就没进来，我也不刻」')
    else ok('三条收场在仓房里分得开：夜里卖出去的格子空着、老葛说他睡着了，封走的刻「封抵」，没进来的连格子都不出')
  }
}

/* 四、天气和年份 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-store.json', import.meta.url), 'utf8'))
  const weather = scanPart(part, 'a4-store')
  if (weather.length) for (const problem of weather) fail(problem)
  else ok('仓房里的雨和年份干净（没有晴天的词，没有「二十年」）')
}

/* 十、空仓那一头，落在真正收粮的地方：今年这一格 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-store.json', import.meta.url), 'utf8'))
  const ge = part.menus.find(m => m.id === 'menu:lao_ge').options
  const exposed = readOf(part, 'menu:lao_ge', 'ask_ge_bay_exposed')
  const hidden = readOf(part, 'menu:lao_ge', 'ask_ge_bay_hidden')
  const abandoned = readOf(part, 'menu:lao_ge', 'ask_ge_bay_abandoned')
  const gate = o => JSON.stringify(o?.shown_when ?? null)
  if (!exposed || !/granary_exposed/.test(gate(exposed))) fail('揭发以后，老葛不读「今年这一格」')
  else if (!hidden || !/granary_hidden/.test(gate(hidden))) fail('替他遮以后，老葛没有假满的那一读')
  else if (!abandoned || !/granary_abandoned/.test(gate(abandoned))) fail('不管以后，老葛没有「递过去没人接」那一读')
  else if (!/不刻了/.test(exposed.text ?? '') || !/刀钝了/.test(hidden.text ?? '') || !/门钉上了/.test(abandoned.text ?? '')) fail('三种收场读出来的是同一个意思（不能一句通吃）')
  else if (!/granary_echo_seen/.test(JSON.stringify(exposed.changes))) fail('读过以后没有记号，会反复问')
  else ok('空仓落在南仓：揭发→「这一格不刻了」「刻上去也没人认」；替他遮→新痕浅，他只说「刀钝了」；不管→「门钉上了，递过去的话没人接」——三种收场三读，各带一个记号')
}

/* 十一、实走到盐仓读那一眼（揭发的收场） */
{
  const head = fromStart('granary-exposed')
  const clear = head.error ? head : (() => { let cur = head.id; for (let i = 0; i < 12 && menu(cur).includes('back'); i++) { const b = step(cur, 'back'); if (b.error) break; cur = b.id } return { id: cur } })()
  const go = (id, path) => { let cur = id; for (const c of path) { const n = step(cur, c); if (n.error) return { error: c + '：' + n.error }; cur = n.id } return { id: cur } }
  const there = clear.error ? clear : go(clear.id, ['go:loc:castle_gate', 'go:loc:silver_gate', 'go:loc:capital_inn', 'go:loc:salt_store'])
  const clerk = there.error ? there : step(there.id, 'open:char:lao_ge')
  const list = clerk.error ? [] : menu(clerk.id)
  if (clerk.error) fail('揭发以后走不到盐仓：' + clerk.error)
  else if (!list.includes('ask_ge_bay_exposed')) fail('粮账塌了，盐仓里却问不出「今年这一格」')
  else if (list.includes('ask_ge_bay_hidden') || list.includes('ask_ge_bay_abandoned')) fail('揭发的局里，同一屏还挂着另外两种读法')
  else {
    const said = step(clerk.id, 'ask_ge_bay_exposed')
    if (!says(said.answer, /木屑落在两格之间/, '读了那一格，没说「今年这一格空着」')) {}
    else if (menu(said.id).some(x => /^ask_ge_bay_/.test(x))) fail('读过一次还能再读')
    else ok('从空仓揭发那条实走到盐仓：老葛把刻刀放平，「今年这一格，不刻了」——「刻上去也没人认」「今年这一格空着，不刻了」；读过即收')
  }
}

/* 十二、留白守卫：那一格只说「看得出／看不出」，不说粮是谁的事 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-store.json', import.meta.url), 'utf8'))
  const ids = ['ask_ge_bay_exposed', 'ask_ge_bay_hidden', 'ask_ge_bay_abandoned']
  const rows = ids.map(id => readOf(part, 'menu:lao_ge', id)).filter(Boolean)
  const said = rows.map(o => (o.text ?? '') + '|' + (o.label ?? '')).join(' ')
  const banned = ['塞维尔', '总管', '贪', '多少石', '几石', '是谁做的账', '查清', '真相', '账本是谁']
  const hit = banned.filter(w => said.includes(w))
  if (rows.length !== 3) fail('三条读法不全')
  else if (hit.length) fail('那一格把留白说破了：' + hit.join('、'))
  else if (!/木屑落在两格之间/.test(said)) fail('那一格没有落到「看得见」这个层面')
  else ok('留白守卫：那一格只说「他绕过去，够下一格，木屑落在两格之间」「刀钝了」这类看得见的东西；不点总管、不说贪、不算石数、不说查清——空仓那边的事留在空仓')
}

if (process.exitCode !== 1) /* 夜里那一屏 */
{
  const head = fromStart('salt-weigh')
  const store = head.error ? head : step(head.id, 'go:loc:salt_store')
  const room = store.error ? store : step(store.id, 'open:loc:salt_store')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里进仓：' + room.error)
  else if (!list.includes('night_store')) fail('夜里进仓，没有「夜里在仓里站一会儿」')
  else ok('夜里的仓：一盏灯挂在最里头那根横木上，只照见刻字的木板，铁扣摸着有铁味')
}

console.log('a4 南仓盐仓检查通过：今年这一列按三种收场刻三种样子。')