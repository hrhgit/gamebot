/*
 * 证明「河沿的笼子」三条收场（说破 / 替他瞒 / 替他还钱）各有一处读得到的后果，
 * 以及没人管时顾三照旧上路、孩子再没回来。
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
    if (!screen.choices.some(row => row.id === choice)) return { trail, error: '到不了「' + choice + '」，当时有：' + screen.choices.map(row => row.id).join(', ') }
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

const WALK = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade', 'go:loc:road_north',
  'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:market_west', 'go:loc:market_butcher']
const NIGHT = ['go:loc:market_east', 'go:loc:market_butcher', 'go:loc:market_east', 'go:loc:market_butcher', 'go:loc:market_east', 'go:loc:market_butcher']
const TO_BOY = [...WALK, ...NIGHT, 'go:loc:market_east', 'open:loc:market_east', 'wait_by_the_cart', 'back',
  'open:char:rop', 'ask_cage_after', 'back', 'open:item:cage', 'tell_boy', 'back']
const TO_CAMP = ['go:loc:south_watergate', 'go:loc:trader_camp', 'open:char:gu_san']

// 门槛：没在车边听过、没把话转告过的人，顾三不会说车夫的事
const plain = play([...WALK, 'go:loc:market_east', 'go:loc:south_watergate', 'go:loc:trader_camp', 'open:char:gu_san'])
if (plain.error) fail('水门那条路断了：' + plain.error)
else {
  const ids = view(plain.answer).choices.map(row => row.id)
  if (ids.includes('ask_boy')) fail('还没跟那孩子说过话，顾三就先提起车夫')
  if (!ids.includes('ask_cages')) fail('顾三的笼子问不出来')
  else ok('门槛：没在车边等到孩子的玩家，顾三只说收活的、笼子谁订的，不提车夫')
}

const reachBoys = play([...TO_BOY, ...TO_CAMP])
if (reachBoys.error) fail('到不了顾三的营：' + reachBoys.error)
else {
  const ids = view(reachBoys.answer).choices.map(row => row.id)
  if (!ids.includes('ask_boy')) fail('把话转告孩子以后，顾三还是没有车夫那句话')
  // 甲：说破
  const found = continueRoute(reachBoys.answer, ['ask_boy', 'tell_boy_south'])
  if (found.error) fail('说破那条断了：' + found.error)
  else {
    const state = view(found.answer)
    if (!state.facts.includes('boy_found')) fail('说破以后没有写下 boy_found')
    if (state.numbers['coins(player)'] !== 3) fail('顾三那一枚谢钱没到手')
    if (state.choices.some(row => row.id === 'cover_boy' || row.id === 'pay_boy_debt')) fail('说破以后另外两条还开着')
    const after = continueRoute(found.answer, ['chat_gu_san', 'ask_after_found'])
    if (after.error) fail('说破以后没话说了：' + after.error)
    else if (!/车后头捆绳子/.test(said(after.trail))) fail('顾三没有说那孩子回来了')
    else ok('说破：孩子在车后头捆绳子，顾三给一枚谢钱，一晚上没说话')
  }
  // 乙：替他瞒
  const hidden = continueRoute(reachBoys.answer, ['ask_boy', 'cover_boy', 'chat_gu_san', 'ask_after_hidden'])
  if (hidden.error) fail('瞒着那条断了：' + hidden.error)
  else {
    const state = view(hidden.answer)
    if (!state.facts.includes('boy_hidden')) fail('瞒着以后没有写下 boy_hidden')
    if (!/工钱我不要了/.test(said(hidden.trail))) fail('顾三没有说工钱不要了')
    else ok('替他瞒：顾三自己赶车走，只留一句「工钱我不要了，别再来水门这一带」')
  }
  // 丙：替他还钱
  const freed = continueRoute(reachBoys.answer, ['ask_boy', 'pay_boy_debt', 'chat_gu_san', 'ask_after_freed'])
  if (freed.error) fail('还钱那条断了：' + freed.error)
  else {
    const state = view(freed.answer)
    if (!state.facts.includes('boy_freed')) fail('还钱以后没有写下 boy_freed')
    if (state.numbers['coins(player)'] !== 0) fail('两枚铜板没有扣掉')
    if (!/回来就回来/.test(said(freed.trail))) fail('顾三没有说孩子回来会怎样')
    else ok('替他还钱：两枚铜板还上半个月工钱，顾三说「回来就回来」')
  }
}

// 回市集：罗普读得到三条收场
const rop = play([...TO_BOY, ...TO_CAMP, 'ask_boy', 'tell_boy_south', 'back', 'go:loc:south_watergate', 'go:loc:market_east', 'open:char:rop', 'ask_boy_found'])
if (rop.error) fail('说破以后回不了市集：' + rop.error)
else if (!/印子/.test(said(rop.trail))) fail('罗普没有听说那孩子回来了')
else ok('回响：说破以后回到东头，罗普说那孩子手背上多了两道印子')

// 没人管：见过那孩子，却什么也没跟顾三说，第六十拍他照旧上路，孩子再没回来
const idle = play([...TO_BOY, ...TO_CAMP, 'back'])
if (idle.error) fail('空营地那条断了：' + idle.error)
else {
  let current = idle.answer
  for (let i = 0; i < 70; i++) {
    const screen = respond({ op: 'choices', state: current.state })
    if (!screen.choices) { current = null; break }
    const pick = screen.choices.some(row => row.id === 'go:loc:trader_camp') ? 'go:loc:trader_camp' : 'go:loc:south_watergate'
    if (!screen.choices.some(row => row.id === pick)) break
    const next = respond({ op: 'choose', state: current.state, choice: pick })
    if (next.error) break
    current = next
  }
  if (!current) fail('等不到第六十拍')
  else {
    const state = view(current)
    if (!state.facts.includes('trader_gone')) fail('第六十拍顾三没有上路')
    if (!state.facts.includes('boy_lost')) fail('没人管的时候没有写下孩子再没回来')
    const camp = state.places.player === 'loc:trader_camp' ? state : view(continueRoute(current, ['go:loc:trader_camp']).answer)
    if (camp.choices.some(row => row.id === 'open:char:gu_san')) fail('顾三走了，还能打开他的菜单')
    if (!camp.choices.some(row => row.id === 'open:loc:trader_camp')) fail('空营地没有可看的地方')
    else {
      ok('没人管：第六十拍顾三拆棚上路，孩子再没回来，营地只剩压石头的印子')
      let at = current
      if (view(at).places.player !== 'loc:south_watergate') {
        const go = continueRoute(at, ['go:loc:south_watergate'])
        if (go.error) fail('回不到水门：' + go.error)
        else at = go.answer
      }
      const cloth = continueRoute(at, ['open:loc:south_watergate', 'look_ditch', 'back', 'go:loc:market_east', 'go:char:lu', 'open:char:lu', 'show_cloth_lu'])
      if (cloth.error) fail('布条那条断了：' + cloth.error)
      else if (!/裹脚的/.test(said(cloth.trail))) fail('卢婶没有认那截布条')
      else ok('台阶下的布条：孩子没回来那条，水门下一截裹脚的布条能捞起来，卢婶认得')
    }
  }
}


// 七、第五十六拍：替人跑腿的把黄毛的笼子提走
const buyer = play([...WALK, 'go:loc:market_east', 'go:loc:south_watergate', 'go:loc:trader_camp', 'open:loc:trader_camp', 'back'])
if (buyer.error) fail('提笼子那条断了：' + buyer.error)
else {
  let current = buyer.answer
  let seen = false
  for (let i = 0; i < 80; i++) {
    const screen = respond({ op: 'choices', state: current.state })
    if (!screen.choices) break
    if (screen.audit.view.facts.includes('yellow_taken')) { seen = true; break }
    const pick = screen.audit.view.places.player === 'loc:trader_camp' ? 'go:loc:south_watergate' : 'go:loc:trader_camp'
    if (!screen.choices.some(row => row.id === pick)) break
    current = respond({ op: 'choose', state: current.state, choice: pick })
    if (current.error) break
  }
  if (!seen) fail('第五十六拍没有人来提笼子')
  else {
    if (view(current).places.player !== 'loc:trader_camp') current = continueRoute(current, ['go:loc:trader_camp']).answer
    const told = continueRoute(current, ['open:item:cages', 'look_cages_after_yellow', 'back', 'open:char:gu_san', 'chat_gu_san', 'ask_buyer'])
    if (told.error) fail('提走以后的笼子与顾三断了：' + told.error)
    else {
      const body = said(told.trail)
      if (!/浅浅的窝/.test(body)) fail('空笼子没有留下草窝')
      if (!/它叫不叫/.test(body)) fail('顾三没有说那个人问的那一句')
      else ok('提笼子：第五十六拍有人来把黄毛的笼子提走，往北；空笼子里留着一个浅浅的草窝')
    }
  }
}


// 八、墙根那捆柴：门里的口信传到贩子那儿，第五十九拍钱压在门槛上
const errand = play([...WALK, 'go:loc:market_east', 'go:loc:south_watergate', 'go:loc:watergate_rooms', 'open:loc:watergate_rooms', 'knock_door', 'back',
  'go:loc:trader_camp', 'open:char:gu_san', 'say_firewood', 'back'])
if (errand.error) fail('柴那件事断了：' + errand.error)
else {
  let current = errand.answer
  for (let i = 0; i < 60; i++) {
    const screen = respond({ op: 'choices', state: current.state })
    if (!screen.choices) break
    if (screen.audit.view.facts.includes('coin_on_step')) break
    const here = screen.audit.view.places.player
    const pick = here === 'loc:trader_camp' ? 'go:loc:south_watergate' : 'go:loc:trader_camp'
    if (!screen.choices.some(row => row.id === pick)) break
    current = respond({ op: 'choose', state: current.state, choice: pick })
    if (current.error) break
  }
  const state = view(current)
  if (!state.facts.includes('coin_on_step')) fail('第五十九拍没有人把钱压在门槛上')
  else {
    if (state.places.player !== 'loc:watergate_rooms') current = continueRoute(current, ['go:loc:watergate_rooms']).answer
    const looked = continueRoute(current, ['open:loc:watergate_rooms', 'look_step'])
    if (looked.error) fail('门槛那条断了：' + looked.error)
    else if (!/铜板/.test(said(looked.trail))) fail('门槛上没看见铜板')
    else ok('墙根那捆柴：门里的口信传到顾三那儿，第五十九拍一枚铜板压在她门槛上，柴少了一捆')
  }
}


// 九、第五十二拍水涨上水门：垒沙袋堵住，或者不管它漫进灶房
const toRooms = [...WALK, 'go:loc:market_east', 'go:loc:south_watergate', 'go:loc:watergate_rooms']
const waitAtRooms = (start, ticks, until) => {
  let current = start
  for (let i = 0; i < ticks; i++) {
    const screen = respond({ op: 'choices', state: current.state })
    if (!screen.choices) return { error: screen.error ?? '读不到选项' }
    if (screen.audit.view.facts.includes(until)) return { answer: current }
    const here = screen.audit.view.places.player
    const pick = here === 'loc:watergate_rooms' ? 'go:loc:south_watergate' : 'go:loc:watergate_rooms'
    if (!screen.choices.some(row => row.id === pick)) return { answer: current }
    const next = respond({ op: 'choose', state: current.state, choice: pick })
    if (next.error) return { error: pick + '：' + next.error }
    current = next
  }
  return { answer: current }
}
const flood = play(toRooms)
if (flood.error) fail('水涨那条断了：' + flood.error)
else {
  const waited = waitAtRooms(flood.answer, 45, 'water_rose')
  if (waited.error) fail('等不到水涨：' + waited.error)
  else {
    let at = waited.answer
    if (view(at).places.player !== 'loc:watergate_rooms') at = continueRoute(at, ['go:loc:watergate_rooms']).answer
    const state = view(at)
    if (!state.facts.includes('water_rose')) fail('第五十二拍水没有涨上来')
    else {
      const bags = continueRoute(at, ['open:loc:watergate_rooms', 'build_sandbags@success', 'look_saved'])
      const idlePlay = play(toRooms)
      const idle = idlePlay.error ? idlePlay : waitAtRooms((() => {
        let cur = idlePlay.answer
        for (let i = 0; i < 45; i++) {
          const screen = respond({ op: 'choices', state: cur.state })
          if (!screen.choices || screen.audit.view.facts.includes('water_rose')) break
          const here = screen.audit.view.places.player
          const pick = here === 'loc:watergate_rooms' ? 'go:loc:south_watergate' : 'go:loc:watergate_rooms'
          if (!screen.choices.some(row => row.id === pick)) break
          cur = respond({ op: 'choose', state: cur.state, choice: pick })
        }
        return cur
      })(), 12, 'rooms_flooded')
      if (bags.error) fail('垒沙袋断了：' + bags.error)
      else if (!view(bags.answer).facts.includes('rooms_saved')) fail('垒成功了却没写下 rooms_saved')
      else if (!/两排沙袋/.test(said(bags.trail))) fail('堵住以后门外没有沙袋')
      else if (idle.error || !view(idle.answer).facts.includes('rooms_flooded')) fail('不管它，水没有漫进灶房')
      else ok('水涨：垒沙袋能把门槛堵住，门外两排沙袋；不管它，第五十四拍水漫进灶房')
    }
  }
}


// 十、出门往南：只有车辙、岔口和一块被凿掉半边的界石，再往南没有地方
const south = play([...WALK, 'go:loc:market_east', 'go:loc:south_watergate', 'go:loc:south_road', 'open:loc:south_road'])
if (south.error) fail('水门外那条路断了：' + south.error)
else {
  const screen = respond({ op: 'choices', state: south.answer.state })
  const ids = screen.choices ? screen.choices.map(row => row.id) : []
  for (const id of ['look_ruts', 'look_milestone', 'look_beyond']) if (!ids.includes(id)) fail('水门外缺少「' + id + '」')
  const looks = play([...WALK, 'go:loc:market_east', 'go:loc:south_watergate', 'go:loc:south_road', 'open:loc:south_road', 'look_ruts', 'look_milestone', 'look_beyond'])
  if (looks.error) fail('水门外的三处看点断了：' + looks.error)
  else if (!/被凿掉/.test(said(looks.trail))) fail('界石上没有凿痕')
  else if (!/看不清/.test(said(looks.trail))) fail('往南的路没有写「看不清」')
  else ok('出门往南：两道车辙、一块字被凿掉半边的界石；再往南雨把路搅成一片灰，没有地方')
}

summary('河沿', '说破 / 瞒着 / 还钱三条收场，各自有人接着说话。', 11)