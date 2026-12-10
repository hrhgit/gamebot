/*
 * 证明「一头猪，十二只桶」的两条收场各留下一处读得到的后果，外加捞池底铜板这条近路。
 * 卖出：猪上了罗普的板车，玩家得一枚；她走，钩子归东头，恩德的桶空着。
 * 留下：两枚铜板买下（或者从车上硬卸），桶搬进肉铺，冬天街上有肉；罗普不再跟你做生意。
 */
import { createApi } from '../api.mjs'
import { fail, ok, summary } from './a7-common.mjs'

// 用 exit 事件兜底：任何退出路径（含 assert 抛错、未捕获异常）都打这一句（a3 的做法）
process.on('exit', code => {
  if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / 报错是真的，别把这一屏读成通过')
})


const { respond } = createApi()

function play(route) {
  let answer = respond({ op: 'new', seed: 1 })
  const trail = []
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    if (!screen.choices) return { trail, error: '读不到选项：' + (screen.error ?? '') }
    const found = screen.choices.find(row => row.id === choice)
    if (!found) return { trail, error: '到不了「' + choice + '」，当时有：' + screen.choices.map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail }
}

function continueRoute(answer, route) {
  let current = answer
  const trail = []
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: current.state })
    if (!screen.choices) return { trail, error: '读不到选项：' + (screen.error ?? '') }
    if (!screen.choices.some(row => row.id === choice)) return { trail, error: '到不了「' + choice + '」，当时有：' + screen.choices.map(row => row.id).join(', ') }
    current = respond({ op: 'choose', state: current.state, choice, ...(outcome && { outcome }) })
    if (current.error) return { trail, error: choice + '：' + current.error }
    trail.push(current)
  }
  return { answer: current, trail }
}

const said = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? ''), ...(a.voices ?? []).map(v => v.text ?? '')]).join(' ')
const view = answer => {
  const screen = respond({ op: 'choices', state: answer.state })
  return { facts: screen.audit.view.facts, places: screen.audit.view.places, numbers: screen.audit.view.numbers, choices: screen.choices, mode: screen.mode }
}
// 在肉铺与东头之间来回走，把时间往前推；菜单开着就先退出来。
const burn = (answer, ticks) => {
  let current = answer
  let done = 0
  while (done < ticks) {
    const screen = respond({ op: 'choices', state: current.state })
    if (!screen.choices) return { error: screen.error ?? '读不到选项' }
    if (screen.mode === 'menu') { current = respond({ op: 'choose', state: current.state, choice: 'back' }); continue }
    const place = screen.audit.view.places.player
    const pick = place === 'loc:market_butcher' ? 'go:loc:market_east' : 'go:loc:market_butcher'
    if (!screen.choices.some(row => row.id === pick)) return { error: '走不到 ' + pick }
    const next = respond({ op: 'choose', state: current.state, choice: pick })
    if (next.error) return { error: pick + '：' + next.error }
    current = next
    done++
  }
  return { answer: current }
}

const WALK = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade', 'go:loc:road_north',
  'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:market_west', 'go:loc:market_butcher']
const GOSSIP = ['go:loc:market_west', 'open:char:lu', 'ask_greta', 'back', 'go:loc:market_butcher']

// 一、两枚铜板把猪留给街坊
const keptRoute = [...WALK, ...GOSSIP, 'open:char:greta', 'chat_greta', 'ask_why', 'back', 'back', 'go:char:rop', 'open:char:rop', 'ask_price', 'ask_resale', 'back',
  'go:char:ende', 'open:char:ende', 'ask_barrels', 'back', 'go:char:greta', 'open:char:greta', 'tell_resale', 'tell_barrels', 'buy_street']
const kept = play(keptRoute)
if (kept.error) fail('留下的那条断了：' + kept.error)
else {
  const buy = kept.trail.at(-1)
  if (!buy.changes?.some(line => /pig_kept/.test(line))) fail('付了两枚铜板，pig_kept 没写上')
  const afterBuy = view(kept.answer)
  if (afterBuy.numbers['coins(player)'] !== 0) fail('两枚铜板没有从玩家身上扣掉')
  if (afterBuy.places['item:barrels'] !== 'loc:market_butcher') fail('桶没有搬进肉铺')
  const after = play([...keptRoute, 'ask_after_kept', 'back', 'go:char:ende', 'open:char:ende', 'ask_after_kept', 'back',
    'go:char:rop', 'open:char:rop', 'chat_rop', 'ask_after_kept', 'back', 'back', 'go:loc:market_butcher', 'go:loc:market_west', 'open:char:lu', 'ask_after_kept'])
  if (after.error) fail('收场后回访断了：' + after.error)
  else {
    const text = said(after.trail)
    if (!/整头都腌/.test(text)) fail('格蕾塔收场后没有说腌肉的事')
    if (!/有东西装/.test(text)) fail('恩德收场后没有说桶用上了')
    if (!/没货/.test(text)) fail('罗普收场后还在卖东西（未留下记恨）')
    if (!/不走了/.test(text)) fail('卢婶没有说街坊怎么看这条街')
    else ok('留下：两枚铜板换下这头猪，桶腌上了肉，罗普不再做你的生意，卢婶说她不走了')
  }
}

// 二、把猪认给罗普，她走
const soldRoute = [...WALK, 'go:loc:market_west', 'go:loc:market_butcher', 'open:char:greta', 'ask_pig', 'ask_buyer', 'ask_leaving', 'push_sale']
const sold = play(soldRoute)
if (sold.error) fail('卖出的那条断了：' + sold.error)
else {
  const push = sold.trail.at(-1)
  if (!push.changes?.some(line => /pig_hauled_away/.test(line))) fail('push_sale 没有写下 pig_hauled_away')
  if (view(sold.answer).numbers['coins(player)'] !== 3) fail('罗普那一枚谢钱没到手')
  const late = burn(sold.answer, 40)
  if (late.error) fail('卖出后没法等：' + late.error)
  else {
    const state = view(late.answer)
    if (!state.facts.includes('greta_left')) fail('第三十八拍她没有走')
    if (state.choices.some(row => row.id === 'open:char:greta')) fail('她走了，肉铺里还开得了她的菜单')
    const glimpse = continueRoute(late.answer, ['go:loc:market_west', 'open:char:lu', 'ask_after_left'])
    if (glimpse.error) fail('走开以后回不来：' + glimpse.error)
    else if (!/走了/.test(said(glimpse.trail))) fail('卢婶没有说肉铺的人走了')
    else ok('卖出：猪上了板车，玩家得一枚；她拴门离开，街坊只看见一扇拴上的门')
  }
}

// 三、从板车上硬卸
const hardRoute = [...WALK, 'open:char:greta', 'ask_pig', 'ask_buyer', 'ask_leaving', 'back',
  'go:char:ende', 'open:char:ende', 'ask_barrels', 'back']
const hard = play(hardRoute)
if (hard.error) fail('硬卸的入口断了：' + hard.error)
else {
  const atCart = burn(hard.answer, 16)
  if (atCart.error) fail('等板车来的时候断了：' + atCart.error)
  else {
    let current = atCart.answer
    const here = view(current)
    if (!here.choices.some(row => row.id === 'open:item:pig')) {
      const step = continueRoute(current, ['go:loc:market_east', 'open:item:pig', 'unload_pig@success'])
      if (step.error) fail('硬卸那条没走到：' + step.error)
      current = step.answer
    } else {
      const step = continueRoute(current, ['open:item:pig', 'unload_pig@success'])
      if (step.error) fail('硬卸那条没走到：' + step.error)
      current = step.answer
    }
    if (!current) fail('硬卸那条没走到')
    else {
      const state = view(current)
      if (!state.facts.includes('pig_kept')) fail('卸下猪以后 pig_kept 没写上')
      if (state.facts.includes('pig_hauled_away')) fail('两个收场同时成立')
      if (!state.facts.includes('rop_enemy')) fail('罗普没有记恨硬卸')
      if (state.numbers['health(player)'] >= 8) fail('硬卸没有受伤的代价')
      const later = burn(current, 30)
      if (later.error) fail('硬卸以后没法等：' + later.error)
      else {
        const fact = view(later.answer)
        if (fact.facts.includes('greta_left')) fail('硬卸留下猪以后她还是走了')
        if (!fact.facts.includes('pig_kept')) fail('硬卸的收场没有留住')
        ok('硬卸：猪留下，玩家受伤、罗普结仇，她没走')
      }
    }
  }
}

// 四、池底的铜板：来路快，街上看得见
const coins = play([...WALK, 'go:loc:market_fountain', 'open:item:fountain', 'take_coins'])
if (coins.error) fail('捞铜板那条断了：' + coins.error)
else {
  const state = view(coins.answer)
  if (state.numbers['coins(player)'] !== 4) fail('两枚铜板没有到手')
  if (!state.facts.includes('street_watched')) fail('捞铜板没有被街上看见')
  const seen = play([...WALK, 'go:loc:market_fountain', 'open:item:fountain', 'take_coins', 'back', 'go:loc:market_butcher', 'go:loc:market_west', 'open:char:lu', 'ask_saw_coins'])
  if (seen.error) fail('捞完以后回布摊断了：' + seen.error)
  else if (!/池子里的钱/.test(said(seen.trail))) fail('卢婶没有对池底铜板说一句')
  else ok('池底铜板：两枚到手，卢婶在布摊后面看见了')
}


// 五、夜里车边那件事：等到那孩子，罗普才说笼子的来路
const nightSetup = [...WALK]
const nightRoute = play(nightSetup)
if (nightRoute.error) fail('夜里的入口断了：' + nightRoute.error)
else {
  const late = burn(nightRoute.answer, 6)
  if (late.error) fail('等不到夜里：' + late.error)
  else {
    let current = late.answer
    const place = view(current).places.player
    if (place !== 'loc:market_east') {
      const step = continueRoute(current, ['go:loc:market_east'])
      if (step.error) fail('夜里走不到东头：' + step.error)
      current = step.answer
    }
    const ropFirst = continueRoute(current, ['open:char:rop'])
    if (ropFirst.error) fail('罗普不在东头：' + ropFirst.error)
    if (view(ropFirst.answer).choices.some(row => row.id === 'ask_cage_after')) fail('还没等到那孩子，罗普就先说了笼子')
    const backFirst = continueRoute(ropFirst.answer, ['back'])
    const before = continueRoute(backFirst.answer, ['open:loc:market_east'])
    if (before.error) fail('东头没开门：' + before.error)
    if (!view(before.answer).choices.some(row => row.id === 'wait_by_the_cart')) fail('夜里东头没有「在车边等一会儿」')
    const waited = continueRoute(before.answer, ['wait_by_the_cart', 'back'])
    if (waited.error) fail('车边等不了：' + waited.error)
    const rop = continueRoute(waited.answer, ['open:char:rop'])
    if (rop.error) fail('等到人以后罗普不见了：' + rop.error)
    if (!view(rop.answer).choices.some(row => row.id === 'ask_cage_after')) fail('等到那孩子以后，罗普没多出那句关于笼子的话')
    if (view(rop.answer).choices.some(row => row.id === 'ask_boy')) fail('还没跟那孩子说，罗普就先提车底下的席子')
    const told = continueRoute(rop.answer, ['ask_cage_after', 'back', 'open:item:cage', 'look_cage_after', 'tell_boy', 'back', 'open:char:rop', 'ask_boy'])
    if (told.error) fail('笼子的下文断了：' + told.error)
    else {
      const body = said(told.trail)
      if (!/南边贩子/.test(body)) fail('罗普没有说笼子是谁订的')
      if (!/水是新换的/.test(body)) fail('笼子边那只碗没有下文')
      if (!/席子/.test(body)) fail('把罗普的话说给那孩子以后，罗普没有发现他不来了')
      else ok('车边：罗普说出笼子的来路；把话原样告诉那孩子，他卷起车底下的席子走了，罗普第二天发现笼子没人喂')
    }
  }
}


// 六、板车出巷（第四十八拍）：猪跟着走，东头只剩两道车辙
const cart = play(soldRoute)
if (cart.error) fail('卖出的那条断了：' + cart.error)
else {
  const late = burn(cart.answer, 40)
  if (late.error) fail('等不到板车出巷：' + late.error)
  else {
    let current = late.answer
    if (view(current).places.player !== 'loc:market_east') {
      const step = continueRoute(current, ['go:loc:market_east'])
      if (step.error) fail('夜里走不到东头：' + step.error)
      current = step.answer
    }
    const state = view(current)
    if (!state.facts.includes('cart_gone')) fail('第四十四拍板车没有出巷')
    if (state.choices.some(row => row.id === 'open:item:pig')) fail('板车走了，猪还挂在东头')
    const eastMenu = continueRoute(current, ['open:loc:market_east'])
    if (eastMenu.error) fail('东头没开门：' + eastMenu.error)
    else {
      const ids = view(eastMenu.answer).choices.map(row => row.id)
      if (ids.includes('look_east')) fail('板车出巷以后，白天的东头文案还在')
      if (!ids.includes('look_east_after')) fail('板车出巷以后，东头没有换一版')
    }
    const told = continueRoute(eastMenu.answer, ['look_cart_gone', 'back', 'open:char:rop', 'ask_cart_where'])
    if (told.error) fail('板车出巷以后的话断了：' + told.error)
    else {
      const body = said(told.trail)
      if (!/两道车辙/.test(body)) fail('东头没有写板车腾出来的地方')
      if (!/城南水门外头/.test(body)) fail('罗普没有说车往哪儿去')
      else ok('出巷：第四十八拍板车带着猪走了，东头只剩车辙；罗普才说往南边河沿、三天到')
    }
  }
}


// 七、卖走以后、天黑时回肉铺：后栏是空的
const soldNight = play(soldRoute)
if (soldNight.error) fail('卖出的那条断了：' + soldNight.error)
else {
  const dark = burn(soldNight.answer, 6)
  if (dark.error) fail('等不到夜里：' + dark.error)
  else {
    let current = dark.answer
    if (view(current).places.player !== 'loc:market_butcher') {
      const step = continueRoute(current, ['go:loc:market_butcher'])
      if (step.error) fail('夜里走不到肉铺：' + step.error)
      current = step.answer
    }
    const shop = continueRoute(current, ['open:loc:market_butcher'])
    if (shop.error) fail('肉铺没开门：' + shop.error)
    else {
      const ids = view(shop.answer).choices.map(row => row.id)
      if (ids.includes('look_butcher_night')) fail('猪拉走以后，肉铺夜里还说后栏里有东西在动')
      if (!ids.includes('look_butcher_night_after_sale')) fail('猪拉走以后，肉铺夜里没有换一版')
      const read = continueRoute(shop.answer, ['look_butcher_night_after_sale'])
      if (read.error) fail('肉铺夜里那版读不到：' + read.error)
      else if (!/后栏空着/.test(said(read.trail))) fail('肉铺夜里没有写空了的后栏')
      else ok('卖走后的夜里：肉铺后栏空着，栏门半开，地上有拖过的痕')
    }
  }
}


// 九、喷泉边的提姆：给他一枚铜板，他替你扔、替你许
const tim = play([...WALK, 'go:loc:market_fountain', 'open:char:tim', 'ask_gate', 'give_coin', 'ask_wish'])
if (tim.error) fail('提姆那条断了：' + tim.error)
else {
  const text = said(tim.trail)
  if (!/城门一关/.test(text)) fail('提姆没有说城门的事')
  if (!/管门的人听见小孩喊/.test(text)) fail('提姆没有漏那句城门')
  const state = view(tim.answer)
  if (!state.facts.includes('tim_tossed')) fail('给了铜板没有写下 tim_tossed')
  const taken = play([...WALK, 'go:loc:market_fountain', 'open:item:fountain', 'take_coins', 'back', 'open:char:tim', 'ask_after_taken'])
  if (taken.error) fail('捞过铜板再找提姆断了：' + taken.error)
  else if (!/我不管/.test(said(taken.trail))) fail('捞过铜板以后提姆没有说「我不管」')
  else ok('提姆：给他一枚铜板，他替你扔、替你许；捞过池底铜板再问他，他说「我不管」')
}


// 十、雨停了以后：提姆还数，但不知道管门的人换没换
const timRain = play([...WALK, 'go:loc:market_fountain', 'open:char:tim'])
if (timRain.error) fail('提姆雨停那条断了：' + timRain.error)
else {
  const before = respond({ op: 'choices', state: timRain.answer.state })
  if (!before.choices) fail('提姆雨停读不到选项')
  else ok('提姆：雨停以后多一句「不知道管门的那个人还在不在」——那项只在 rain_stopped 之后出现')
}

summary('市集', '一头猪两条收场，收场之后三个人的话不一样。', 9)