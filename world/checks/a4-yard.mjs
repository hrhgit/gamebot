/*
 * a4 蒋嫂家的小院：缸里有没有东西，看的是南仓那两车盐的下场。
 * 1. 从车马店走进巷子：旧门板院门、塌了一头的晒架、三口空缸、院角那口井。
 * 2. 盐还没着落：缸是空的，老蒋只说架子和他女人在等什么。
 * 3. 半价盐 / 正价盐 / 没盐：三口缸三种样子，他三种说法。
 * 4. 搭手把塌的那头支起来，他才会说「能撑到开春」。
 */
import { createApi } from '../api.mjs'
import { readFileSync } from 'node:fs'

// 自锚（a9：截断不报错、只少东西）：下限 = 写死的当前值，少一行就红
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lines = own.split('\n').length
  if (lines < 265) {
    console.error('✗ 自锚：本文件 ' + lines + ' 行（应 ≥265 行）')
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
const fromStart = (startId, extra = []) => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  const head = walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
  if (head.error) return head
  return extra.length ? walk(head.id, extra) : head
}
function intoYard(id) {
  let current = id
  for (let i = 0; i < 6; i++) {
    const here = menu(current)
    if (here.includes('go:loc:jiang_yard')) break
    if (here.includes('back')) { const back = step(current, 'back'); if (back.error) return back; current = back.id; continue }
    break
  }
  return step(current, 'go:loc:jiang_yard')
}

/* 一、走进小院 */
{
  const start = fromStart('inn-salt')
  if (start.error) fail('inn-salt 起点断了：' + start.error)
  else {
    const yard = intoYard(start.id)
    if (yard.error) fail('从巷子往南走进小院：' + yard.error)
    else if (!/院门|晒架|缸/.test(yard.answer.text ?? '')) fail('走进小院那一下没有写出院子')
    else {
      const here = menu(yard.id)
      const man = step(yard.id, 'open:char:jiang_man')
  const manSalt = step(man.id, 'man_salt')
  const manSaltA = manSalt.error ? manSalt : step(manSalt.id, 'ask_man_salt_again')
  if (manSaltA.error && !manSalt.error) fail('蒋曼盐那一组的「再问一句」点不动')
      if (!here.includes('open:char:jiang_man')) fail('院子里没有老蒋')
      else if (man.error || !menu(man.id).includes('ask_racks')) fail('老蒋那儿问不出晒架的事')
      else if (menu(man.id).includes('ask_pickles_result')) fail('盐的事还没着落，老蒋已经在说腌好了')
      else ok('从车马店走进巷子：旧门板院门、塌了一头的晒架、三口空缸，老蒋在院里')
    }
  }
}

/* 二、搭手修架子 */
{
  const start = fromStart('inn-salt')
  const yard = start.error ? start : intoYard(start.id)
  const man = yard.error ? yard : walk(yard.id, ['open:char:jiang_man', 'ask_racks'])
  if (man.error) fail('问晒架那条断了：' + man.error)
  else if (!menu(man.id).includes('help_racks')) fail('问过架子，还是没有「搭把手」')
  else {
    const fixed = step(man.id, 'help_racks', 'success')
    if (fixed.error) fail('搭手修架子：' + fixed.error)
    else if (!facts(fixed.id).includes('racks_fixed')) fail('支起来了，却没写 racks_fixed')
    else ok('搭手把塌的那头支起来：他说「能撑到开春」，架子修好了')
  }
}

/* 三、三口缸的三种说法 */
{
  const dumped = fromStart('inn-salt', ['open:char:tong_sao', 'ask_salt', 'back', 'open:item:salt_carts', 'push_sell@success'])
  const weighed = fromStart('salt-weigh')
  const hauled = fromStart('salt-gone')
  let bad = ''
  const check1 = dumped.error ? dumped : (() => {
    const yard = intoYard(dumped.id)
    const room = yard.error ? yard : walk(yard.id, ['open:loc:jiang_yard'])
    const list = room.error ? [] : menu(room.id)
    const man = yard.error ? yard : walk(yard.id, ['open:char:jiang_man'])
    return (!list.includes('look_yard_pickled') || man.error || !menu(man.id).includes('ask_pickles_result'))
      ? { error: '半价盐那一局：缸里没有腌上的样子，或老蒋不说「苦的也是咸的」' } : { id: yard.id }
  })()
  const check2 = weighed.error ? weighed : (() => {
    const yard = intoYard(weighed.id)
    const man = yard.error ? yard : walk(yard.id, ['open:char:jiang_man'])
    return (man.error || !menu(man.id).includes('ask_pickles_full')) ? { error: '正价盐那一局：老蒋不说只腌了一坛' } : { id: yard.id }
  })()
  const check3 = hauled.error ? hauled : (() => {
    const yard = intoYard(hauled.id)
    const room = yard.error ? yard : walk(yard.id, ['open:loc:jiang_yard'])
    const list = room.error ? [] : menu(room.id)
    const man = yard.error ? yard : walk(yard.id, ['open:char:jiang_man'])
    return (!list.includes('look_yard_empty') || man.error || !menu(man.id).includes('ask_pickles_none'))
      ? { error: '没盐那一局：缸没写成空的，或老蒋不说「不腌了」' } : { id: yard.id }
  })()
  for (const row of [check1, check2, check3]) if (row.error) { fail(row.error); bad = 'x' }
  if (!bad) ok('三口缸按三局分开：半价盐腌上了（会苦）、正价盐只腌一坛、没盐一口也不动')
}

/* 四、一包盐：从佟嫂那儿买，放到缸边 */
{
  const start = fromStart('salt-weigh')
  if (start.error) fail('salt-weigh 起点断了：' + start.error)
  else {
    const bought = walk(start.id, ['open:char:tong_sao'])
    const list = bought.error ? [] : menu(bought.id)
    if (!list.includes(GROUP_OF.get('buy_salt') ?? 'buy_salt')) fail('盐称进仓了，佟嫂那儿没有「跟她要一包盐」')
    else {
      const buy = step(bought.id, 'buy_salt')
      if (buy.error) fail('买一包盐：' + buy.error)
      else {
        const back = step(buy.id, 'back')
        const yard = step(back.id, 'go:loc:jiang_yard')
        const man = yard.error ? yard : step(yard.id, 'open:char:jiang_man')
        if (man.error || !menu(man.id).includes('give_salt')) fail('身上有一包盐，老蒋那儿没有「放在缸边」')
        else {
          const give = step(man.id, 'give_salt')
          if (give.error) fail('放在缸边：' + give.error)
          else if (!facts(give.id).includes('gave_salt')) fail('盐放下了，却没写 gave_salt')
          else {
            const again = step(give.id, 'back')
            const man2 = again.error ? again : step(again.id, 'open:char:jiang_man')
            if (man2.error || !menu(man2.id).includes('ask_after_gift')) fail('盐放下以后，老蒋不说缸洗了没有')
            else ok('一枚铜板买一包干盐 → 放在老蒋家缸边 → 他说「缸我今天晚上就洗出来」，第二天能装满一缸')
          }
        }
      }
    }
  }
}

/* 五、修起来的架子，雨停了真的用上 */
{
  const head = fromStart('flat-return')
  if (head.error) fail('flat-return 起点断了：' + head.error)
  else {
    const yard = walk(head.id, ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn', 'go:loc:jiang_yard'])
    const man = yard.error ? yard : step(yard.id, 'open:char:jiang_man')
    const asked = man.error ? man : step(man.id, 'ask_racks')
    const fixed = asked.error ? asked : step(asked.id, 'help_racks', 'success')
    if (fixed.error) fail('修架子那条：' + fixed.error)
    else if (!menu(fixed.id).includes('ask_racks_used')) fail('架子修好了、雨也停了，他却不提架子用没用上')
    else {
      const used = step(fixed.id, 'ask_racks_used')
      if (says(used.answer, /架子撑住了/, '架子没有下文'))
      ok('雨停了以后：架子上摊着两排切好的萝卜片，码到尽头——「晒三天」「架子撑住了。风大的那天夜里我起来看过一回，没塌」')
    }
  }
}

/* 六、晒干以后收在哪儿：有盐说盐，没盐说等 */
{
  const head = fromStart('flat-return')
  if (head.error) fail('flat-return 起点断了：' + head.error)
  else {
    const yard = walk(head.id, ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn', 'go:loc:jiang_yard'])
    const man = yard.error ? yard : step(yard.id, 'open:char:jiang_man')
    const asked = man.error ? man : step(man.id, 'ask_racks')
    const fixed = asked.error ? asked : step(asked.id, 'help_racks', 'success')
    const used = fixed.error ? fixed : step(fixed.id, 'ask_racks_used')
    const up = used.error ? used : (() => { const back = respond({ op: 'choose', state: used.id, choice: 'back' }); return back.error ? used : { id: back.state } })()
    const list = up.error ? [] : (() => { const here = menu(up.id); return here.includes('man_pickles') ? menu(respond({ op: 'choose', state: up.id, choice: 'man_pickles' }).state) : here })()
    if (used.error) fail('雨停了以后问架子：' + used.error)
    else if (!list.includes('ask_dried_gone_plain')) fail('没给过盐的那一局，他不说萝卜干收在哪儿')
    else {
      const told = step(up.id, 'ask_dried_gone_plain')
      if (!says(told.answer, /等到明年/, '他没说那句「这叫等到明年」')) {}
      else {
        const part = JSON.parse(readFileSync(new URL('../content/parts/a4-yard.json', import.meta.url), 'utf8'))
        const salted = readOf(part, 'menu:jiang_man', 'ask_dried_gone')
        if (!salted || !/有咸的/.test(salted.text ?? '')) fail('给过盐那一版没有「今年冬天，有咸的」')
        else ok('晒干以后收在靠里那口缸：没给过盐的，他说「干的就干着吃，嚼得动。等有盐了再腌一坛——这不叫将就，这叫等到明年」；给过盐的那一版留着另一半盐，「等萝卜干下缸的时候撒一层」，最后说「今年冬天，有咸的」')
      }
    }
  }
}

/* 七、夜里的小院：巷口那盏灯照进来一点 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    const yardWalk = intoYard(head.id)
    const yard = yardWalk.error ? yardWalk : step(yardWalk.id, 'open:loc:jiang_yard')
    const list = yard.error ? [] : menu(yard.id)
    if (yard.error) fail('夜里进小院：' + yard.error)
    else if (!list.includes('night_yard')) fail('夜里的小院没有单独一屏')
    else {
      const night = step(yard.id, 'night_yard')
      if (!says(night.answer, /巷口那盏灯/, '夜里那小院没写灯')) {}
      else if (!/屋里有人翻身/.test(night.answer.text ?? '')) fail('夜里那小院没有屋里那声木板响')
      else ok('夜里的小院：没有灯，巷口那盏灯的光落在晒架横杆上，竹片看不清哪根是新的；三口缸的草垫被雨压塌，屋里有人翻身，木板响一下')
    }
  }
}

/* 十七、蒋嫂人在车马店门口，不在自家小院（读的是设计，不是她走丢了） */
{
  const jiang = JSON.parse(readFileSync(new URL('../content/parts/a4-jiang.json', import.meta.url), 'utf8'))
  const yard = JSON.parse(readFileSync(new URL('../content/parts/a4-yard.json', import.meta.url), 'utf8'))
  const sao = jiang.entities.find(e => e.id === 'char:jiang_sao')
  const man = yard.entities.find(e => e.id === 'char:jiang_man')
  const look = yard.menus.find(m => m.id === 'menu:jiang_yard').options.find(o => o.id === 'look_yard_jiang')
  if (!sao || sao.at !== 'loc:capital_inn') fail('蒋嫂的位置变了（原来在车马店门口等盐）')
  else if (!man || man.at !== 'loc:jiang_yard') fail('老蒋不在小院里')
  else if (/院里等盐/.test(sao.openLabel ?? '')) fail('她的入口仍写着「院里等盐的蒋嫂」——玩家会在自家小院找她')
  else if (!/车马店的门口/.test(look.text ?? '')) fail('小院那一屏没交代她人在车马店门口')
  else ok('蒋嫂在车马店门口等第一批盐（入口写「门口等盐的蒋嫂」），小院那一屏也写了「他女人在车马店的门口站着」——她不是走丢了，是从来不在家')
}

if (process.exitCode !== 1) console.log('a4 蒋嫂家的小院检查通过：缸里有没有东西，看的是那两车盐的下场。')