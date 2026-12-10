/*
 * 药市后巷的当铺：一把刨子，四条收场（借她、买下、讲价、不管）。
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
  for (const entry of route) {
    const [choice, outcome] = entry.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    if (!screen.choices) return { trail, error: '读不到选项：' + (screen.error ?? '') }
    if (!screen.choices.some(row => row.id === choice)) return { trail, error: '到不了「' + choice + '」，当时有：' + screen.choices.map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome ? { outcome } : {}) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail }
}
const said = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? '')]).join(' ')
const view = answer => {
  const screen = respond({ op: 'choices', state: answer.state })
  return { facts: screen.audit.view.facts, holders: (screen.audit.view.holders ?? {}), places: screen.audit.view.places, choices: screen.choices }
}
function continueTo(answer, route) {
  let current = answer
  const trail = []
  for (const entry of route) {
    const [choice, outcome] = entry.split('@')
    const screen = respond({ op: 'choices', state: current.state })
    if (!screen.choices) return { trail, error: '读不到选项：' + (screen.error ?? '') }
    if (!screen.choices.some(row => row.id === choice)) return { trail, error: '到不了「' + choice + '」，当时有：' + screen.choices.map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: current.state, choice, ...(outcome ? { outcome } : {}) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    current = next
  }
  return { answer: current, trail }
}
const WALK = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade', 'go:loc:road_north',
  'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate']
const TO_LANE = [...WALK, 'go:loc:herb_market', 'go:loc:pawnshop']
const TO_CUI = [...TO_LANE, 'open:char:cui_sao', 'ask_why', 'ask_plane']

// 一、路与铺子
const lane = play(TO_LANE)
if (lane.error) fail('巷子那条断了：' + lane.error)
else {
  const here = view(lane.answer)
  if (!here.choices.some(row => row.id === 'open:char:cui_sao')) fail('柜台边没有崔嫂')
  else {
    const shop = play([...TO_LANE, 'open:loc:pawnshop', 'look_shop'])
    if (shop.error) fail('当铺菜单断了：' + shop.error)
    else if (!/押、赎、卖/.test(said(shop.trail))) fail('当铺里没有押赎卖')
    else ok('入口：从药市背后进巷子，当铺里是押、赎、卖，崔嫂抱着刨子站着')
  }
}

// 二、把两枚给她
const kept = play([...TO_CUI, 'offer_two'])
if (kept.error) fail('借钱那条断了：' + kept.error)
else {
  const state = view(kept.answer)
  if (!state.facts.includes('plane_kept')) fail('给钱没有写下 plane_kept')
  else if (state.holders['item:plane']) fail('她带着刨子走了，刨子却到了玩家手上')
  else if (state.choices.some(row => row.id === 'open:char:cui_sao')) fail('她走了还站在柜台边')
  else ok('借她两枚：她带着刨子走，说算借的；当铺里没有那把刨子')
}

// 三、出三枚买下
const bought = play([...WALK, 'go:loc:market_west', 'go:loc:market_butcher', 'go:loc:market_east', 'go:item:fountain', 'open:item:fountain', 'take_coins',
  'back', 'go:loc:market_west', 'go:loc:silver_gate', 'go:loc:herb_market', 'go:loc:pawnshop', 'open:char:cui_sao', 'ask_why', 'ask_plane', 'buy_plane'])
if (bought.error) fail('买刨子那条断了：' + bought.error)
else {
  const state = view(bought.answer)
  if (!state.facts.includes('plane_bought')) fail('买下没有写下 plane_bought')
  else if (state.holders['item:plane'] !== 'player') fail('买下的刨子没有到玩家手上')
  else ok('买下：三枚换来刨子和布套，她拿钱走了')
}

// 四、替她讲价（强制成功）
const fair = play([...TO_CUI, 'press_broker@success'])
if (fair.error) fail('讲价那条断了：' + fair.error)
else if (!view(fair.answer).facts.includes('plane_pawned_fair')) fail('讲成了却没写下 plane_pawned_fair')
else ok('讲价：朝奉只答应这一回，两枚，刨子进了栅栏后头')

// 五、不管：第三十拍她自己当掉
const idleStart = play(TO_LANE)
if (idleStart.error) fail('不管那条断了：' + idleStart.error)
else {
  let current = idleStart.answer
  for (let i = 0; i < 40; i++) {
    const screen = respond({ op: 'choices', state: current.state })
    if (!screen.choices) break
    if (screen.audit.view.facts.includes('plane_pawned_cheap')) break
    const here = screen.audit.view.places.player
    const pick = here === 'loc:pawnshop' ? 'go:loc:back_lane' : 'go:loc:pawnshop'
    if (!screen.choices.some(row => row.id === pick)) break
    current = respond({ op: 'choose', state: current.state, choice: pick })
    if (current.error) break
  }
  const state = view(current)
  if (!state.facts.includes('plane_pawned_cheap')) fail('第三十拍她没有自己当掉那把刨子')
  else {
    if (state.choices.some(row => row.id === 'open:char:cui_sao')) fail('她当完还站着')
    let look = current
    if (view(look).places?.player !== 'loc:pawnshop') {
      const go = continueTo(look, ['go:loc:pawnshop'])
      if (go.error) { fail('回当铺那条断了：' + go.error) } else look = go.answer
    }
    const shelf = continueTo(look, ['open:loc:pawnshop', 'look_shelf_plane'])
    if (shelf.error) fail('看架子那条断了：' + shelf.error)
    else if (!/刨子/.test(said(shelf.trail))) fail('架子上没有那把刨子')
    else ok('不管：第三十拍她自己当掉，一枚走人，刨子上了栅栏后头的架子')
  }
}


// 六、第五十拍来赎壶的老头：补两枚赎回，或者看着他走
const toShop = [...WALK, 'go:loc:herb_market', 'go:loc:pawnshop']
const idleAtShop = (start, ticks, until) => {
  let current = start
  for (let i = 0; i < ticks; i++) {
    const screen = respond({ op: 'choices', state: current.state })
    if (!screen.choices) return { error: screen.error ?? '读不到选项' }
    if (screen.audit.view.facts.includes(until)) return { answer: current }
    const here = screen.audit.view.places.player
    const pick = here === 'loc:pawnshop' ? 'go:loc:back_lane' : 'go:loc:pawnshop'
    if (!screen.choices.some(row => row.id === pick)) return { answer: current }
    const next = respond({ op: 'choose', state: current.state, choice: pick })
    if (next.error) return { error: pick + '：' + next.error }
    current = next
  }
  return { answer: current }
}
const potStart = play(toShop)
if (potStart.error) fail('赎壶那条断了：' + potStart.error)
else {
  const came = idleAtShop(potStart.answer, 45, 'kuang_came')
  if (came.error) fail('等不到老头：' + came.error)
  else {
    let at = came.answer
    if (view(at).places.player !== 'loc:pawnshop') at = continueTo(at, ['go:loc:pawnshop']).answer
    const redeemed = continueTo(at, ['open:char:pawnbroker', 'ask_pot_price', 'back', 'open:char:lao_kuang', 'pay_pot'])
    if (redeemed.error) fail('赎壶断了：' + redeemed.error)
    else if (!view(redeemed.answer).facts.includes('pot_redeemed')) fail('补两枚没有写下 pot_redeemed')
    else {
      const lostPlay = play(toShop)
      const lost = idleAtShop(lostPlay.answer, 60, 'pot_lost')
      if (lost.error) fail('老头走那条断了：' + lost.error)
      else if (!view(lost.answer).facts.includes('pot_lost')) fail('第五十八拍老头没有走')
      else ok('赎壶：第五十一拍老头来问，补两枚把壶赎回去；不管他，第五十九拍他自己走，壶留在架子上')
    }
  }
}

summary('当铺', '借她 / 买下 / 讲价 / 不管，四条收场各自有人走、有人留。', 6)