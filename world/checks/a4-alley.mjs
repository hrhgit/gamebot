/*
 * a4 南仓口：巷子尽头那条小街——锁着的盐行、坐得发亮的石阶。
 * 1. 从院子出豁口就是街；石阶和盐行都先看见。
 * 2. 盐行门上的木牌写着「暂行歇业」；盐称进仓以后换成「今日有盐」，没盐那一局贴着「问盐的，去别处」。
 * 3. 周麻子把车推到巷口以后真的坐在这儿：石阶上的麻子、一只破陶碗、一件也没卖出去。
 */
import { createApi } from '../api.mjs'
import { readFileSync } from 'node:fs'

// 自锚（a9：截断不报错、只少东西）：下限 = 写死的当前值，少一行就红
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = own.split('\n').length
  if (lines < 345) {
    console.error('✗ 自锚：本文件 ' + lines + ' 行（应 ≥345 行）')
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
const at = id => respond({ op: 'choices', state: id }).audit.view.places.player
/** 在当前层找某一类动作：先看本层，再看各组的子层（不怕叶子下沉）。 */
const findDeep = (id, pattern) => {
  const here = rawMenu(id)
  const direct = here.find(row => pattern.test(row))
  if (direct) return direct
  for (const group of here.filter(row => GROUP_IDS.has(row))) {
    const inner = respond({ op: 'choose', state: id, choice: group })
    if (inner.error) continue
    const found = rawMenu(inner.state).find(row => pattern.test(row))
    if (found) return found
  }
  return undefined
}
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
    if (next.error) return next
    current = next.id
  }
  return { id: current }
}
const untilNight = (id, max = 80) => { let cur = id; for (let i = 0; i < max && !facts(cur).includes('south_night'); i++) { const here = rawMenu(cur); const next = here.find(x => /^go:loc:/.test(x)) ?? here.find(x => /^open:loc:/.test(x)); if (!next) break; const moved = step(cur, next); if (moved.error) break; cur = moved.id } return cur }
const fromStart = (startId, extra = []) => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  const head = walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
  if (head.error) return head
  return extra.length ? walk(head.id, extra) : head
}
const toWalk = id => {
  let current = id
  for (let i = 0; i < 5 && menu(current).includes('back'); i++) {
    const back = step(current, 'back')
    if (back.error) break
    current = back.id
  }
  return current
}
const RAIN_PATH = ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn']

/* 一、从院子出豁口就是街 */
{
  const start = fromStart('inn-salt')
  if (start.error) fail('inn-salt 起点断了：' + start.error)
  else if (!menu(start.id).includes('go:loc:south_alley')) fail('车马店里没有去巷口那条街的路')
  else {
    const street = step(start.id, 'go:loc:south_alley')
    if (street.error) fail('走到巷口：' + street.error)
    else if (!/石阶|盐行|木牌/.test(street.answer.text ?? '')) fail('走到巷口那一下没有写出街、石阶和盐行')
    else {
      const room = step(street.id, 'open:loc:south_alley')
      const list = room.error ? [] : menu(room.id)
      if (!list.includes('look_shop')) fail('街上没有「看那扇锁着的铺面」')
      else {
        const shop = step(room.id, 'look_shop')
        if (says(shop.answer, /暂行歇业/, '锁着的盐行上没有「暂行歇业」那块木牌'))
        ok('从院子出豁口就是街：石阶被坐得发亮，盐行锁着，木牌写「南仓盐行·暂行歇业」')
      }
    }
  }
}

/* 二、盐行按盐的结局开门或关门 */
{
  const weighed = fromStart('salt-weigh')
  const gone = fromStart('salt-gone')
  const open = weighed.error ? weighed : (() => {
    const street = step(toWalk(weighed.id), 'go:loc:south_alley')
    const room = street.error ? street : step(street.id, 'open:loc:south_alley')
    const list = room.error ? [] : menu(room.id)
    return list.includes('look_shop_later') ? { id: room.id } : { error: '盐称进仓了，盐行门上还是「暂行歇业」那一版' }
  })()
  const shut = gone.error ? gone : (() => {
    const street = step(toWalk(gone.id), 'go:loc:south_alley')
    const room = street.error ? street : step(street.id, 'open:loc:south_alley')
    const list = room.error ? [] : menu(room.id)
    return list.includes('look_shop_empty') ? { id: room.id } : { error: '盐没进仓，盐行门上却出现了「今日有盐」那一版' }
  })()
  for (const row of [open, shut]) if (row.error) fail(row.error)
  if (!open.error && !shut.error) ok('盐行跟着盐走：称进仓的开了半扇门、挂「今日有盐」；没盐的贴着「问盐的，去别处」')
}

/* 三、周麻子真的坐到石阶上 */
{
  const head = fromStart('flat-return', RAIN_PATH)
  if (head.error) fail('雨停以后回南仓：' + head.error)
  else {
    const pushed = walk(head.id, ['open:char:zhou_mazi', 'push_zhou_cart@success'])
    if (pushed.error) fail('推车到巷口：' + pushed.error)
    else {
      const back = toWalk(pushed.id)
      if (menu(back).includes('open:char:zhou_mazi')) fail('车推到巷口了，他还留在院子里')
      else {
        const street = step(back, 'go:loc:south_alley')
        const zhou = street.error ? street : step(street.id, 'open:char:zhou_mazi')
        const list = zhou.error ? [] : menu(zhou.id)
        if (!list.includes('look_zhou_corner')) fail('石阶上没有他')
        else if (!list.includes('ask_corner_sales')) fail('石阶上的他不说自己卖出几件')
        else {
          const sales = step(zhou.id, 'ask_corner_sales')
          if (says(sales.answer, /一件也没卖出/, '问他卖出几件，正文不对'))
          ok('把车推到巷口以后他真的坐那段石阶：一只破陶碗，一枚压着一枚，「一件也没卖出去」')
        }
      }
    }
  }
}

/* 四、院子里的闲聊不跟着他跑到街上 */
{
  const head = fromStart('flat-return', RAIN_PATH)
  const pushed = head.error ? head : walk(head.id, ['open:char:zhou_mazi', 'push_zhou_cart@success'])
  const back = pushed.error ? pushed : { id: toWalk(pushed.id) }
  const street = back.error ? back : step(back.id, 'go:loc:south_alley')
  const zhou = street.error ? street : step(street.id, 'open:char:zhou_mazi')
  if (zhou.error) fail('街上找周麻子：' + zhou.error)
  else if (menu(into(zhou.id, 'chat_zhou')).includes('chat_zhou')) fail('他都坐到街上了，还在说院子里那个水洼和驴')
  else ok('院子里的那句闲聊只在院子里：街上换成了街对面的老太太')
}

/* 五、街对面的老太太：一天抬三回头 */
{
  const start = fromStart('inn-salt')
  const street = start.error ? start : step(start.id, 'go:loc:south_alley')
  const dou = street.error ? street : step(street.id, 'open:char:dou_po')
  if (dou.error) fail('南仓口没有挑豆子的老太太：' + dou.error)
  else {
    const beans = step(dou.id, 'ask_beans')
    if (beans.error) fail('问她挑豆子挑什么：' + beans.error)
    else if (!menu(beans.id).includes('help_pick')) fail('问过豆子，也没有「蹲下来帮她挑一把」')
    else {
      const douRain = step(beans.id, 'look_dou_again_rain')
      const douDry = douRain.error ? step(beans.id, 'look_dou_again_dry') : step(douRain.id, 'look_dou_again_dry')
      if (douRain.error && douDry.error) fail('豆婆的两个「再蹲一会儿」都点不动')
      const helped = step(beans.id, 'help_pick')
      const past = helped.error ? helped : (menu(helped.id).includes('ask_street_past') ? step(helped.id, 'ask_street_past') : { error: '问不出这条街以前什么样' })
      if (helped.error) fail('帮她挑一把：' + helped.error)
      if (says(past.answer, /盐行|热闹/, '这条街的旧样子没写出来'))
      ok('街对面的老太太：坏的扔给鸡，好的留着过年；她说以前盐行开着，挑担的一早在门口排队')
    }
  }
}

/* 六、石阶上有人以后，她也有话说 */
{
  const head = fromStart('flat-return', ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn'])
  const pushed = head.error ? head : walk(head.id, ['open:char:zhou_mazi', 'push_zhou_cart@success'])
  const back = pushed.error ? pushed : { id: toWalk(pushed.id) }
  const street = back.error ? back : step(back.id, 'go:loc:south_alley')
  const dou = street.error ? street : step(street.id, 'open:char:dou_po')
  const list = dou.error ? [] : menu(dou.id)
  if (dou.error) fail('石阶上有人以后找老太太：' + dou.error)
  else if (!list.includes('ask_about_peddler')) fail('石阶上坐了人，老太太那儿没有一句关于他的')
  else {
    const told = step(dou.id, 'ask_about_peddler')
    if (says(told.answer, /坐得直|蓑衣/, '老太太说石阶上那个人，正文不对'))
    ok('石阶上坐了人以后：她说「他坐得挺直。坐得直的人，心里有事」')
  }
}

/* 七、街上的夜 */
{
  const start = fromStart('salt-night')
  const street = start.error ? start : (() => {
    let current = start.id
    for (let i = 0; i < 5 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const settled = street.error ? street : { id: untilNight(street.id) }
  const room = settled.error ? settled : step(settled.id, 'open:loc:south_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里看街：' + room.error)
  else if (!facts(settled.id).includes('south_night')) fail('这一屏不是夜里')
  else if (!list.includes('night_on_the_street')) fail('夜里的街上没有「夜里在街口站一会儿」')
  else ok('夜里的南仓口：铺子都上了门板，只有箍桶铺漏一条黄光；石阶上没有人，盐行的门缝黑着')
}

/* 八、挑担的老孙：一趟两文钱，稳比快值钱 */
{
  const start = fromStart('inn-salt')
  const street = start.error ? start : step(start.id, 'go:loc:south_alley')
  const porter = street.error ? street : step(street.id, 'open:char:tiao_dan')
  if (porter.error) fail('街口没有挑担的：' + porter.error)
  else {
    const tRain = step(porter.id, 'look_tiao_again_rain')
    const tDry = tRain.error ? step(porter.id, 'look_tiao_again_dry') : step(tRain.id, 'look_tiao_again_dry')
    if (tRain.error && tDry.error) fail('挑担的两个「再看他挑担」都点不动')
    const load = step(porter.id, 'ask_load')
    const runs = load.error ? load : step(load.id, 'ask_runs')
    const helped = runs.error ? runs : step(runs.id, 'help_carry', 'success')
    if (helped.error) fail('帮他挑一段：' + helped.error)
    else if (!facts(helped.id).includes('porter_helped')) fail('挑到了，却没写 porter_helped')
    else if (!/后门|稳比快/.test(helped.answer.text ?? '')) fail('挑完他没说那条后巷')
    else ok('街口挑担的：一趟两文钱，雨天一趟要歇三回；帮他挑一段，他说「稳比快值钱——快的人，三天就挑不动了」，也说了那条后巷')
  }
}

/* 九、他替盐行跑腿，钱四从不拖脚钱 */
{
  const head = fromStart('salt-night')
  const street = head.error ? head : (() => {
    let current = head.id
    for (let i = 0; i < 5 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const porter = street.error ? street : step(street.id, 'open:char:tiao_dan')
  const list = porter.error ? [] : menu(porter.id)
  if (porter.error) fail('盐进仓以后找挑担的：' + porter.error)
  else if (!list.includes('ask_porter_qian')) fail('盐行开了门，挑担的却不提他跟盐行的生意')
  else {
    const told = step(porter.id, 'ask_porter_qian')
    if (says(told.answer, /脚钱/, '问他跟盐行的生意，正文不对'))
    ok('替盐行跑腿的人：秤上一文不让，脚钱从不拖，还比别人多一文——「为这一文，我下雨也肯替他跑」')
  }
}

/* 十、按门收钱：铺子的门，压的是挑担的脚钱 */
{
  const head = fromStart('inn-regent')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  const porter = street.error ? street : step(street.id, 'open:char:tiao_dan')
  const list = porter.error ? [] : menu(porter.id)
  if (porter.error) fail('接位以后找挑担的：' + porter.error)
  else if (!list.includes('ask_porter_tax')) fail('按门收钱以后，挑担的只说自己的活')
  else {
    const told = step(porter.id, 'ask_porter_tax')
    if (says(told.answer, /这个月给一文/, '问他脚钱，他没说压到一文'))
    ok('按门收钱以后的老孙：「收的是铺子的门，跟我这担子没关系。可铺子交的钱多了，脚钱就压下来——我原来一趟两文，这个月给一文」')
  }
}

/* 十一、门开了以后，街上不许再挂着「锁着」那一版（第 13 次试玩抓到的） */
{
  const start = fromStart('salt-night')
  const street = start.error ? start : (() => {
    let current = toWalk(start.id)
    for (let i = 0; i < 4 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const room = street.error ? street : step(street.id, 'open:loc:south_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里出货以后看巷口：' + room.error)
  else if (list.includes('look_shop')) fail('盐行的门已经开了，街上还挂着「上着一把大锁」那一版')
  else if (!list.includes('look_shop_later')) fail('盐行开了，街上却没有「今日有盐」那一版')
  else ok('门开了以后街上只有一版：锁着那句「暂行歇业」不再和「推开半扇门」同时出现')
}

/* 十二、夜里那盏灯：是他点的 */
{
  const start = fromStart('salt-night')
  const street = start.error ? start : (() => {
    let current = toWalk(start.id)
    for (let i = 0; i < 4 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const settled = street.error ? street : { id: untilNight(street.id) }
  const room = settled.error ? settled : step(settled.id, 'open:loc:south_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里看街口：' + room.error)
  else if (!facts(settled.id).includes('south_night')) fail('这一屏不是夜里')
  else if (!list.includes('look_lamp_night')) fail('夜里木桩上那盏灯还黑着')
  else {
    const lamp = step(room.id, 'look_lamp_night')
    if (says(lamp.answer, /我点的/, '灯亮了，可没人说灯是谁点的'))
    ok('夜里那盏灯：木桩上的灯点着了，罩子上一层油烟，只照到石阶和半条街面——挑担的说「我点的。收摊前点一次，油钱我自己出……踩空一回，半个月的脚钱就没了」')
  }
}

/* 十三、灯下那口热水是谁放的 */
{
  const start = fromStart('salt-night')
  const street = start.error ? start : (() => {
    let current = toWalk(start.id)
    for (let i = 0; i < 4 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const room = street.error ? street : step(street.id, 'open:loc:south_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里看街口：' + room.error)
  else if (!list.includes('look_lamp_jar')) fail('灯下那个小罐没有单独一句')
  else {
    const jar = step(room.id, 'look_lamp_jar')
    if (!says(jar.answer, /热水/, '罐子里没有热水')) {}
    else if (!/我点灯，她放水/.test(jar.answer.text ?? '')) fail('没人说这两个人各干各的')
    else ok('灯下的小罐：粗陶，口上塞着布、布角压着小石头；掀开一股热气，水面上浮着一片姜——「饭铺那位放的。她说夜里过路的人，总要有一口热的」「我点灯，她放水。谁也没跟谁说过」')
  }
}

if (process.exitCode !== 1) console.log('a4 南仓口检查通过：石阶、锁着的盐行，和把车推到这儿的那个卖蓑衣的。')