/*
 * a4 南仓后巷：四扇后门、墙上那片白印子。
 * 1. 不知道后巷的人走不进去：得让挑担的说（帮他挑一段），或者问盐行掌柜有没有后门。
 * 2. 后门上一块写着「仓」的牌子，是盐行的后门。
 * 3. 夜里从后门出去的那批盐，在墙上和石沟边留下新印子；没走过那条路的，什么都不留。
 */
import { createApi } from '../api.mjs'
import { readFileSync } from 'node:fs'

// 自锚（a9：截断不报错、只少东西）：下限 = 写死的当前值，少一行就红
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = own.split('\n').length
  if (lines < 242) {
    console.error('✗ 自锚：本文件 ' + lines + ' 行（应 ≥242 行）')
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
const view = id => respond({ op: 'choices', state: id }).audit.view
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
    if (next.error) return next
    current = next.id
  }
  return { id: current }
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
const fromStart = (startId, extra = []) => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  const head = walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
  if (head.error) return head
  return extra.length ? walk(head.id, extra) : head
}

/* 一、后巷要有人告诉你怎么走 */
{
  const head = fromStart('inn-salt')
  const street = head.error ? head : step(head.id, 'go:loc:south_alley')
  if (street.error) fail('走到南仓口：' + street.error)
  else if (menu(street.id).includes('go:loc:back_alley')) fail('还没人跟你说后巷，街口就能绕过去')
  else {
    const porter = walk(street.id, ['open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success'])
    if (porter.error) fail('帮挑担的挑一段：' + porter.error)
    else if (!view(porter.id).knownThings.includes('street_backdoors')) fail('挑稳了，他没说那条后巷')
    else {
      const here = toWalk(porter.id)
      if (!menu(here).includes('go:loc:back_alley')) fail('知道了后巷，街口还是绕不过去')
      else ok('后巷得有人告诉你怎么走：帮他挑一段，他说「盐行、饭铺、箍桶铺，都通那儿」，街口才多出那条路')
    }
  }
}

/* 二、四扇后门里的「仓」 */
function toShop() {
  const head = fromStart('salt-night')
  if (head.error) return head
  let current = toWalk(head.id)
  const street = step(current, 'go:loc:south_alley')
  if (street.error) return street
  const shop = step(street.id, 'go:loc:salt_shop')
  return shop.error ? shop : { id: shop.id }
}
{
  const shop = toShop()
  const qian = shop.error ? shop : step(shop.id, 'open:char:qian_si')
  const asked = qian.error ? qian : step(qian.id, 'ask_backdoor')
  if (asked.error) fail('问盐行有没有后门：' + asked.error)
  else {
    const out = step(toWalk(asked.id), 'go:loc:south_alley')
    const alley = out.error ? out : step(out.id, 'go:loc:back_alley')
    const room = alley.error ? alley : step(alley.id, 'open:loc:back_alley')
    const list = room.error ? [] : menu(room.id)
    if (alley.error) fail('进后巷：' + alley.error)
    else if (!list.includes('look_doors')) fail('后巷里没有「看那几扇后门」')
    else {
      const doors = step(room.id, 'look_doors')
      if (says(doors.answer, /「仓」|仓/, '后门上没有写着「仓」的那块牌子'))
      ok('四扇后门：最里头那扇挂着写「仓」的小木牌，另外两扇门框上各刻着一道一样高的横线——是拿同一个东西量出来的')
    }
  }
}

/* 三、夜里出的那批盐在墙上留了印子 */
{
  const head = fromStart('salt-night')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  const porter = street.error ? street : walk(street.id, ['open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success'])
  const atStreet = porter.error ? porter : { id: toWalk(porter.id) }
  const alley = atStreet.error ? atStreet : step(atStreet.id, 'go:loc:back_alley')
  const room = alley.error ? alley : step(alley.id, 'open:loc:back_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里出货以后进后巷：' + room.error)
  else if (!list.includes('look_salt_marks')) fail('夜里从后门出去的盐，墙上没有留印子')
  else {
    const marks = step(room.id, 'look_salt_marks')
    const tracks = step(room.id, 'look_quiet_tracks')
    says(marks.answer, /盐/, '墙上那片白印子没写清')
    if (says(tracks.answer, /车辙/, '石沟边上那道车辙没写'))
    ok('夜里从后门出去的盐：墙上新印子压在旧印子上，石沟里几粒盐没化开，边上有一道只压出一个轮子的车辙，扫帚印子扫到一半就停了')
  }
}

/* 四、写着「仓」的那扇门真的能推开：后巷和盐仓从这儿连成一条回路 */
{
  const head = fromStart('inn-salt')
  if (head.error) fail('inn-salt 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success']).id
    id = toWalk(id)
    const alley = step(id, 'go:loc:back_alley')
    if (alley.error) fail('进后巷：' + alley.error)
    else if (!menu(alley.id).includes('go:loc:salt_store')) fail('盐车就在院子里，写着「仓」的那扇后门却推不开')
    else {
      const store = step(alley.id, 'go:loc:salt_store')
      if (store.error) fail('从后门进仓房：' + store.error)
      else if (!/老葛/.test(store.answer.text ?? '')) fail('从后门进仓房，没写老葛（后门那一版进场文字不对）')
      else if (!menu(store.id).includes('go:loc:back_alley')) fail('进了仓房，没有再回后巷的路')
      else ok('后门能推：门闩插得浅，一推就开，老葛回头说「后头进来的」——后巷和盐仓现在是一条回路')
    }
  }
}

/* 五、后巷那个空盐袋：一句话把后巷和她接上 */
{
  const head = fromStart('salt-weigh')
  if (head.error) fail('salt-weigh 起点断了：' + head.error)
  else {
    const alley = walk(toWalk(head.id), ['go:loc:south_alley', 'open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success', 'back', 'go:loc:back_alley'])
    const inside = alley.error ? alley : step(alley.id, 'open:loc:back_alley')
    const sack = inside.error ? inside : step(inside.id, 'look_the_empty_sack')
    if (!says(sack.answer, /腌菜/, '后巷那个空盐袋上没有铺子的印')) {}
    else {
      const inn = walk(toWalk(sack.id), ['go:loc:south_alley', 'go:loc:capital_inn'])
      const jiang = inn.error ? inn : step(inn.id, 'open:char:jiang_sao')
      const told = jiang.error ? jiang : step(jiang.id, 'ask_jiang_sack')
      if (says(told.answer, /就知道你今年腌了几缸/, '她不说空袋子为什么不敢留在门口'))
      ok('后巷那个空盐袋：袋角上印着「腌菜」，她认得是自己的——「洗过了，晾过，还是有一层白」「空袋子不敢留在门口。留在门口，人家就知道你今年腌了几缸」')
    }
  }
}


/* 十、兜底项的实走：先看一次，才能「再看一次」（两个都穿过别人的前置） */
{
  // 为什么这条链这么长：look_the_broom 的入场要穿过五个别人的选项
  //（钱四问后门 → 后巷看扫痕 → 饭铺问老头够不够 → 问扫痕 → 才解锁扫帚）
  let cur = toWalk(fromStart('salt-night').id)
  const sa = step(cur, 'go:loc:south_alley')
  const sh = sa.error ? sa : step(sa.id, 'go:loc:salt_shop')
  const qian = sh.error ? sh : step(sh.id, 'open:char:qian_si')
  const trade = qian.error ? qian : step(qian.id, 'qian_trade')
  const price = trade.error ? trade : step(trade.id, 'ask_price')
  const b1 = price.error ? price : step(price.id, 'back')
  const self = b1.error ? b1 : step(b1.id, 'qian_self')
  const door = self.error ? self : step(self.id, 'ask_backdoor')
  if (door.error) fail('问钱四后门（后巷的钥匙）：' + door.error)
  else {
    const out = step(toWalk(door.id), 'go:loc:south_alley')
    const alley = out.error ? out : step(out.id, 'go:loc:back_alley')
    const room = alley.error ? alley : step(alley.id, 'open:loc:back_alley')
    const sack1 = room.error ? room : step(room.id, 'look_the_empty_sack')
    const sack2 = sack1.error ? sack1 : step(sack1.id, 'look_the_empty_sack_again')
    if (sack2.error) fail('先看过石沟边那个空袋，再看一次却没有那一项：' + sack2.error)
    else {
      const atAlley = { id: toWalk(sack2.id) }
      const inAlley = menu(atAlley.id).includes('open:loc:back_alley') ? atAlley : step(atAlley.id, 'go:loc:back_alley')
      const look = inAlley.error ? inAlley : step(inAlley.id, 'open:loc:back_alley')
      const tr = look.error ? look : step(look.id, 'look_quiet_tracks')
      const out2 = tr.error ? tr : step(toWalk(tr.id), 'go:loc:south_alley')
      const eat = out2.error ? out2 : step(out2.id, 'go:loc:eatery')
      const old = eat.error ? eat : step(eat.id, 'open:char:old_soup')
      const why = old.error ? old : step(old.id, 'ask_old_soup_why')
      const sweep = why.error ? why : step(why.id, 'ask_old_soup_sweep')
      const home = sweep.error ? sweep : { id: (() => { let c = sweep.id; for (let k = 0; k < 30; k++) { if (!menu(c).includes('back')) break; const r = step(c, 'back'); if (r.error) break; c = r.id } return c })() }
      const street2 = home.error ? home : step(home.id, 'go:loc:south_alley')
      const alley2 = street2.error ? street2 : step(street2.id, 'go:loc:back_alley')
      const room2 = alley2.error ? alley2 : step(alley2.id, 'open:loc:back_alley')
      const broom1 = room2.error ? room2 : step(room2.id, 'look_the_broom')
      const broom2 = broom1.error ? broom1 : step(broom1.id, 'look_the_broom_again')
      if (sweep.error) fail('问老头那道扫痕（扫帚那一项的入场）：' + sweep.error)
      else if (broom1.error) fail('问过扫痕，后巷里还是没有「再看那把扫帚」的原版：' + broom1.error)
      else if (broom2.error) fail('看过那把扫帚，再没有第二眼：' + broom2.error)
      else ok('两个兜底项的实走：石沟边的空袋看一眼、再看一眼，它旁边多了一个新袋子；扫帚那个要穿过钱四问后门→后巷看扫痕→饭铺问老头够不够→问扫痕四道前置才出现，看过以后「再看」时帚尖朝了门、地上留了一道扫到一半的痕')
    }
  }
}

if (process.exitCode !== 1) console.log('a4 南仓后巷检查通过：后门、墙上的白印子，和一道只压出一个轮子的车辙。')