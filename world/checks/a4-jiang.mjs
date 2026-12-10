/*
 * a4 腌菜的蒋嫂：站在车马店门口等盐价的那个人。
 * 1. 盐还没称的时候，她在门口等第一批盐；问过她腌什么，才有「杵在这儿等什么」。
 * 2. 跟她说湿的盐要不要，她当场应下——这一句让劝老宋贱卖更容易（判定加 2）。
 * 3. 半价的盐卖掉以后，她说这罐萝卜会苦；盐称进仓，她说价一枚也不肯让。
 */
import { createApi } from '../api.mjs'
import { readFileSync } from 'node:fs'

// 自锚（a9：截断不报错、只少东西）：下限 = 写死的当前值，少一行就红
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = own.split('\n').length
  if (lines < 243) {
    console.error('✗ 自锚：本文件 ' + lines + ' 行（应 ≥243 行）')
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
const rawMenu = id => respond({ op: 'choices', state: id }).choices.map(row => row.id)
const menu = id => { const ids = rawMenu(id); const extra = []; for (const row of ids) { if (!GROUP_IDS.has(row)) continue; const next = respond({ op: 'choose', state: id, choice: row }); if (next.error) continue; extra.push(...rawMenu(next.state)) } return [...ids, ...extra] }
const into = (id, leaf) => { const start = respond({ op: 'choices', state: id }).choices.map(row => row.id); if (start.includes(leaf)) return id; const group = GROUP_OF.get(leaf); if (!group) return id; let cur = id; for (let i = 0; i < 3; i++) { const here = respond({ op: 'choices', state: cur }).choices.map(row => row.id); if (here.includes(group)) { const answer = respond({ op: 'choose', state: cur, choice: group }); return answer.error ? cur : answer.state } if (!here.includes('back')) return cur; const popped = respond({ op: 'choose', state: cur, choice: 'back' }); if (popped.error) return cur; cur = popped.state } return cur }
const facts = id => respond({ op: 'choices', state: id }).audit.view.facts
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
const fromStart = startId => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  let id = respond({ op: 'new', seed: file.seed }).state
  for (const action of file.actions) {
    const next = step(id, action.choice, action.outcome)
    if (next.error) return next
    id = next.id
  }
  return { id }
}

/* 一、她在那儿等第一批盐 */
{
  const start = fromStart('inn-salt')
  if (start.error) fail('inn-salt 起点断了：' + start.error)
  else {
    const jiang = walkTo(start.id)
    const first = jiang.error ? jiang : step(jiang.id, 'open:char:jiang_sao')
  const jh0 = jiang.error ? jiang : step(jiang.id, 'open:char:jiang_sao')
  const jh1 = jh0.error ? jh0 : step(jh0.id, 'jiang_her')
  const jhA = jh1.error ? jh1 : step(jh1.id, 'look_jiang_again')
  if (jhA.error && !jh1.error) fail('蒋嫂她本人那一组的「再看她一会儿」点不动')
  const jp1 = jh0.error ? jh0 : step(jh0.id, 'jiang_pickles')
  const jpA = jp1.error ? jp1 : step(jp1.id, 'ask_jiang_pickles_again')
  if (jpA.error && !jp1.error) fail('蒋嫂腌菜那一组的「再问问」点不动')
  const js1 = jh0.error ? jh0 : step(jh0.id, 'jiang_salt')
  const jsA = js1.error ? js1 : step(js1.id, 'ask_jiang_salt_again')
  if (jsA.error && !js1.error) fail('蒋嫂盐那一组的「再问问」点不动')
    if (first.error) fail('跟她打交道：' + first.error)
    else if (!menu(first.id).includes('ask_pickles')) fail('蒋嫂那儿没有「问她今年腌什么」')
    else if (menu(into(first.id, 'ask_wait')).includes('ask_wait')) fail('还没问过她腌什么，就能问「杵在这儿等什么」')
    else {
      const pickles = step(first.id, 'ask_pickles')
      if (pickles.error) fail('问她腌什么：' + pickles.error)
      else if (!menu(into(pickles.id, 'ask_wait')).includes('ask_wait')) fail('问过她腌什么，还是问不出「杵在这儿等什么」')
      else ok('蒋嫂在门口等第一批盐：先问她腌什么，才问得出她为什么站在这儿')
    }
  }
}

/* 二、跟她说湿盐，她当场应下；劝老宋贱卖更容易 */
{
  const start = fromStart('inn-salt')
  const tell = start.error ? start : step(walkTo(start.id).id, 'open:char:tong_sao')
  const know = tell.error ? tell : step(tell.id, 'ask_salt')
  const back = know.error ? know : step(know.id, 'back')
  const jiang = back.error ? back : step(back.id, 'open:char:jiang_sao')
  if (jiang.error) fail('回去找蒋嫂：' + jiang.error)
  else if (!menu(jiang.id).includes('ask_buy_wet')) fail('知道盐的事以后，蒋嫂那儿没有「湿的盐要不要」')
  else {
    const ready = step(jiang.id, 'ask_buy_wet')
    if (ready.error) fail('跟她说湿盐：' + ready.error)
    else if (!facts(ready.id).includes('wet_buyer_ready')) fail('她应下了，却没写 wet_buyer_ready')
    else ok('跟蒋嫂说一句湿盐，她当场应下（有铜板，当场给）——这一句让劝老宋贱卖的判定加 2')
  }
}

/* 二之二：她等在门口的时候，院子里那两个女人会说话 */
{
  const start = fromStart('inn-salt')
  const base = start.error ? start : walkTo(start.id)
  const jiang = base.error ? base : step(base.id, 'open:char:jiang_sao')
  // 蒋嫂这一屏是三个组，ask_pickles 在 jiang_pickles 里、ask_wait 在 jiang_with_tong 里 —— 顶层都点不到，得进组再退回来
  const waiting = jiang.error ? jiang : (() => {
    const pk = step(jiang.id, 'jiang_pickles')
    if (pk.error) return pk
    const one = step(pk.id, 'ask_pickles')
    if (one.error) return one
    let cur = one.id
    for (let i = 0; i < 4 && !menu(cur).includes('jiang_with_tong'); i++) { const up = step(cur, 'back'); if (up.error) break; cur = up.id }
    const grp = step(cur, 'jiang_with_tong')
    if (grp.error) return grp
    return step(grp.id, 'ask_wait')
  })()
  // 她那一屏收成三组以后，问完话还在组里，得一路退回院子那一层
  const place = waiting.error ? waiting : (() => { let cur = waiting.id; for (let i = 0; i < 6 && !menu(cur).includes('open:loc:capital_inn'); i++) { const up = step(cur, 'back'); if (up.error) break; cur = up.id } return { id: cur } })()
  const yard = place.error ? place : step(place.id, 'open:loc:capital_inn')
  const list = yard.error ? [] : menu(yard.id)
  if (!list.includes(GROUP_OF.get('listen_women') ?? 'listen_women')) fail('蒋嫂在门口等盐价，院子里听不到她和佟嫂说话')
  else {
    const inside = step(yard.id, GROUP_OF.get('listen_women') ?? 'listen_women')
    const heard = inside.error ? inside : step(inside.id, 'listen_women')
    if (!says(heard.answer, /腌萝卜/, '「听门口那两个女人说话」没有内容')) {}
    else if (!/苦的也是盐/.test(heard.answer.text ?? '') && !/去年这时候/.test(heard.answer.text ?? '')) fail('两个女人说的话没落到盐上')
    else ok('门口那两个女人会说话：今年腌萝卜，去年这时候还没下雨')
  }
}

function finished(id, route) {
  // 这条路线上每一项都应当点得到；点不到就是内容变了，必须红（a9-22：别写成兜底）
  let current = id
  for (const choice of route) {
    const next = step(current, choice)
    if (next.error) return next
    current = next.id
  }
  return { id: current }
}

/* 三、半价卖掉 / 称进仓，她说的是两件事 */
{
  const start = fromStart('inn-salt')
  let id = start.error ? null : walkTo(start.id).id
  if (!id) fail('inn-salt 起点断了')
  else {
    const dump = walkPath(id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:item:salt_carts', 'push_sell@success'])
    if (dump.error) fail('贱卖那条断了：' + dump.error)
    else {
      const backToWalk = menu(dump.id).includes('back') ? step(dump.id, 'back') : { id: dump.id }
      const after = backToWalk.error ? { error: backToWalk.error } : walkPath(backToWalk.id, ['open:char:jiang_sao'])
      const list = after.error ? [] : menu(after.id)
      if (!list.includes('ask_after_wet')) fail('半价的盐卖了，蒋嫂不接话')
      else {
        const told = step(after.id, 'ask_after_wet')
        if (says(told.answer, /苦/, '半价盐那一版，她没说腌出来会苦'))
        ok('半价盐卖了：她说「今年这罐萝卜会苦。苦也得腌——冬天总得有点咸的」')
      }
    }
  }
  const weighed = fromStart('salt-weigh')
  if (weighed.error) fail('salt-weigh 起点断了：' + weighed.error)
  else {
    const j = walkTo(weighed.id)
    const list = j.error ? [] : (step(j.id, 'open:char:jiang_sao').error ? [] : menu(step(j.id, 'open:char:jiang_sao').id))
    if (!list.includes('ask_after_full')) fail('盐称进仓了，蒋嫂不说第一批盐买着没有')
    else {
      const told = step(step(j.id, 'open:char:jiang_sao').id, 'ask_after_full')
      if (says(told.answer, /价/, '称进仓那一版，她不说价'))
      ok('盐称进仓：她说价一枚也不肯让，「今年冬天，咸菜要省着吃」')
    }
  }
}

function walkTo(id) {
  // 起点可能在菜单里，也可能在走动里：回到走动再找人
  let current = id
  for (let i = 0; i < 5; i++) {
    const here = menu(current)
    if (here.includes('open:char:jiang_sao')) return { id: current }
    if (here.includes('back')) { const back = step(current, 'back'); if (back.error) return back; current = back.id; continue }
    break
  }
  return { id: current }
}
function walkPath(id, route) {
  let current = id
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const next = step(current, choice, outcome)
    if (next.error) return next
    current = next.id
  }
  return { id: current }
}

/* 四、盐放在她家缸边以后 */
{
  const start = fromStart('salt-weigh')
  if (start.error) fail('salt-weigh 起点断了：' + start.error)
  else {
    const bought = walkPath(start.id, ['open:char:tong_sao', 'buy_salt', 'back', 'go:loc:jiang_yard'])
    const man = bought.error ? bought : step(bought.id, 'open:char:jiang_man')
    const gave = man.error ? man : step(man.id, 'give_salt')
    const back = gave.error ? gave : walkPath(gave.id, ['back', 'go:loc:capital_inn'])
    const jiang = back.error ? back : step(back.id, 'open:char:jiang_sao')
    if (jiang.error) fail('盐放下以后回门口找蒋嫂：' + jiang.error)
    else if (!menu(jiang.id).includes('ask_jiang_gift')) fail('盐放在她家缸边了，蒋嫂这儿没有这一句')
    else {
      const told = step(jiang.id, 'ask_jiang_gift')
      if (says(told.answer, /明年开春/, '跟她说盐放下了，她不说要留一坛'))
      ok('跟她说「盐放在你家缸边了」：她抱着罐子说「我拿什么还你」，然后答应明年开春留头一坛')
    }
  }
}

/* 七、腌好的萝卜：一枚铜板，买下来 */
{
  const head = fromStart('salt-weigh')
  if (head.error) fail('salt-weigh 起点断了：' + head.error)
  else {
    const out = (() => { let cur = head.id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) { const n = step(cur, 'back'); if (n.error) break; cur = n.id } return cur })()
    const go = (src, choice) => { const n = step(src, choice); return n.error ? { error: n.error } : { id: n.id } }
    const yard = go(out, 'go:loc:jiang_yard')
    const man = yard.error ? yard : step(yard.id, 'open:char:jiang_man')
    const full = man.error ? man : step(man.id, 'ask_pickles_full')
    const inn = full.error ? full : go((() => { let cur = full.id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return cur })(), 'go:loc:capital_inn')
    const jiang = inn.error ? inn : step(inn.id, 'open:char:jiang_sao')
    const list = jiang.error ? [] : menu(jiang.id)
    if (jiang.error) fail('回到车马店找蒋嫂：' + jiang.error)
    else if (!list.includes('buy_her_pickles')) fail('他男人说腌好了一坛，她却不卖')
    else {
      const before = respond({ op: 'choices', state: jiang.id }).audit.view.numbers['coins(player)']
      const bought = step(jiang.id, 'buy_her_pickles')
      const after = bought.error ? before : respond({ op: 'choices', state: bought.id }).audit.view.numbers['coins(player)']
      if (bought.error) fail('买萝卜：' + bought.error)
      else if (!(after === before - 1)) fail('买了一坛，钱没少一枚')
      else if (!facts(bought.id).includes('bought_pickles')) fail('买了却没写 bought_pickles')
      else if (!/草绳捆上/.test(bought.answer.text ?? '')) fail('她没有捆坛子')
      else ok('腌好的萝卜：他男人说腌了一坛，她卖你半罐——「一枚」，装粗瓷坛、布蒙口、草绳捆上；玩家身上最后一枚铜板换了一个坛子')
    }
  }
}

if (process.exitCode !== 1) console.log('a4 蒋嫂检查通过：她在门口等盐价，湿盐卖了她那罐萝卜会苦。')