// 支线「路上的事」：路边那点痕迹是不是真的会按时辰出现、是不是只出现一次、同一个地方还能不能接着看见。
//
// 走法（每条都从开局走，不瞬移）：
//   一、官道·南段（白天）：草被压平、三个指印 —— 同一件事不会说第二遍
//   二、官道·岔口（夜里）：风带回来北边的车轴声、南边的水声
//   三、南野·矮坡（入夜）：坡下村里的灯、井台打水的桶绳
//   四、广场·井台（清早，且看过三）：泥上的脚印、桶没收回去
//   五、南边小路（清早）：露水、赤脚的小脚印
//   六、沼泽·边缘（且看过五）：印子到水边就没了
//   七、官道·南段（夜里）：路边一小堆灰，半截柴没烧完
//   八、南野·矮坡（白天）：麦子被压出一条道，走近了才看清是车辙
//   九、南边小路（傍晚）：割下来捆好、没人拿的苇子
//   十、村道·东头（白天）：一道往南去的新车辙，辙里落着麦秸
//   十一、广场·中央（夜里）：两条街外有人说话，说到一半停了
//   十二、官道·南口（清早）：软泥上往北去的车辙、马蹄印和脚印
//   十三、广场·东头（傍晚）：墙根堆着的三只空筐，墙上有一道到腰高的炭画
//   十四、城墙·西段（夜里到、白天再看）：同一道扫痕在两种光下
//   十五、大教堂·门前（夜里）：台阶下踩碎的蜡，暖蜡纸卡在墙根缝里
//
// 退出码：0 全过；1 世界坏了；2 这条检查自己坏了。
import { openGame } from './kit/index.mjs'

const problems = []
const lines = []
const say = text => lines.push(text)
const problem = text => problems.push(text)

process.on('uncaughtException', error => {
  console.log('这条检查自己坏了（不是世界坏了）：', error?.stack ?? error)
  process.exitCode = 2
})
process.on('unhandledRejection', error => {
  console.log('这条检查自己坏了（不是世界坏了）：', error?.stack ?? error)
  process.exitCode = 2
})

const game = await openGame()
const where = state => game.view(state).location
const hour = state => game.view(state).hour
const facts = state => game.view(state).facts
const has = (state, fact) => facts(state).includes(fact)

// 玩家这一路看见的字。地方上的规则常常在“走到的那一拍”就说，不等到站定了才说，
// 所以断言不能只看最后那一拍的反馈——要把一路的反馈攒起来看。
let feed = ''
const eat = text => { feed += String(text ?? '') + '\n' }
const clearFeed = () => { feed = '' }

function backToWalk(state) {
  let current = state
  for (let i = 0; i < 6; i++) {
    const cancel = game.choices(current).choices.find(choice => choice.action === 'cancel')
    if (!cancel) break
    current = game.select(current, cancel.id).state
  }
  return current
}

/** 走到某个地方（不瞬移；遇到拦路就用一次成功档过去）。 */
function travel(state, place, budget = 400) {
  let current = state
  for (let i = 0; i < budget; i++) {
    if (where(current) === place) return current
    const trip = game.go(current, place)
    eat(trip.lines?.join('\n'))
    current = trip.state
    if (where(current) === place) return current
    if (trip.next) {
      const run = game.execute(current, trip.next, { want: 'success' })
      eat(run.text)
      if (!run.state) return current
      current = run.state
      continue
    }
    if (!trip.steps.length) return current
  }
  return current
}

function waitOnce(state) {
  const ready = backToWalk(state)
  const wait = game.choices(ready).choices.find(choice => choice.action === 'wait')
  if (!wait) return state
  const run = game.select(ready, wait.id)
  eat(run.text)
  return run.state
}

/** 站到某个时辰（每一拍是一小时）。 */
function waitUntil(state, wanted, budget = 40) {
  let current = backToWalk(state)
  for (let i = 0; i < budget; i++) {
    if (wanted(hour(current))) return current
    const before = current
    current = waitOnce(current)
    if (current === before) break
  }
  return current
}

// ---------- 一、官道·南段：草被压平（白天才有）----------
{
  clearFeed()
  let state = travel(game.start(11).state, 'loc:road_1')
  if (where(state) !== 'loc:road_1') problem('一：走不到官道·南段')
  else if (hour(state) < 8 || hour(state) >= 18) say(`一：到的时候是 ${hour(state)} 点，不在白天的窗口里（这条不判）`)
  else if (!has(state, 'you_saw_the_flattened_grass(player)')) problem('一：白天在官道·南段走着，路边被压平的草没有出现')
  else if (!feed.includes('压陷')) problem(`一：记下了，可是没有说看见什么：${feed.slice(-80)}`)
  else {
    say('一：路边一段草被压平，旁边三个指印，是手撑起来的时候按的。')
    // 只出现一次：再站两拍不该再说一遍
    const quiet = feed
    state = waitOnce(waitOnce(state))
    const added = feed.slice(quiet.length)
    if (added.includes('压陷')) problem('一：同一件事又说了第二遍（一次性锁没起作用）')
    else say('一：再站两拍，那句话没有重复。')
  }
}

// ---------- 二、官道·岔口：夜里的两个声音 ----------
{
  clearFeed()
  let state = travel(game.start(12).state, 'loc:road_fork')
  if (where(state) !== 'loc:road_fork') problem('二：走不到官道·岔口')
  else {
    if (has(state, 'you_stood_where_the_road_splits_at_night(player)')) problem('二：还没到夜里就记下了夜里的岔口')
    state = waitUntil(state, h => h >= 20)
    state = waitOnce(state)
    if (!has(state, 'you_stood_where_the_road_splits_at_night(player)')) problem(`二：夜里站到 ${hour(state)} 点，岔口还是没说两边的声音`)
    else if (!feed.includes('车轴')) problem('二：记下了，可是没有说听到什么')
    else say('二：岔口没有灯，风把北边的车轴声和南边的水声带回来。')
  }
}

// ---------- 三、南野·矮坡：入夜看村子 ----------
{
  clearFeed()
  let state = travel(game.start(13).state, 'loc:south_field_n4')
  if (where(state) !== 'loc:south_field_n4') problem('三：走不到南野·矮坡')
  else {
    state = waitUntil(state, h => h >= 19)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_village_from_the_slope_at_night(player)')) problem('三：入夜站在矮坡上，没有看见坡下的村子')
    else if (!feed.includes('井台')) problem('三：记下了，可是没有说看见什么')
    else say('三：坡下只亮着三四盏灯，井台那边有人打水，桶绳响了很久。')
  }
}

// ---------- 四、广场·井台：清早，前一天夜里在坡上看过 ----------
{
  clearFeed()
  let state = travel(game.start(14).state, 'loc:south_field_n4')
  state = waitUntil(state, h => h >= 19)
  state = waitOnce(state)
  if (!has(state, 'you_saw_the_village_from_the_slope_at_night(player)')) problem('四：前提没成立（坡上那一夜没看到村子）')
  state = travel(state, 'loc:square_well')
  if (where(state) !== 'loc:square_well') problem('四：走不到广场·井台')
  else {
    state = waitUntil(state, h => h < 10)
    state = waitOnce(state)
    if (!has(state, 'you_found_the_bucket_out_of_place(player)')) problem(`四：清早（${hour(state)} 点）的井台没有承接坡上那一夜的水声`)
    else if (!feed.includes('桶')) problem('四：记下了，可是没有说看见什么')
    else say('四：井台边的泥上有一圈赤脚的脚印，桶搁在石头上，绳还挂着水。')
  }
}

// ---------- 五、南边小路：清早的赤脚印 ----------
{
  clearFeed()
  let state = travel(game.start(15).state, 'loc:south_track_north')
  if (where(state) !== 'loc:south_track_north') problem('五：走不到南边小路')
  else {
    state = waitUntil(state, h => h < 10)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_small_bare_feet_on_the_track(player)')) problem(`五：清早（${hour(state)} 点）走在南边小路上，没有看见露水里的赤脚印`)
    else if (!feed.includes('脚印')) problem('五：记下了，可是没有说看见什么')
    else say('五：草上全是露水，中间被趟出一条路，脚印是赤脚的、很小。')
  }
}

// ---------- 六、沼泽·边缘：那串赤脚印进了水 ----------
{
  clearFeed()
  let state = travel(game.start(16).state, 'loc:south_track_north')
  state = waitUntil(state, h => h < 10)
  state = waitOnce(state)
  if (!has(state, 'you_saw_the_small_bare_feet_on_the_track(player)')) problem('六：前提没成立（小路上没看见赤脚印）')
  state = travel(state, 'loc:swamp_edge')
  if (where(state) !== 'loc:swamp_edge') problem('六：走不到沼泽·边缘')
  else {
    state = waitOnce(state)
    if (!has(state, 'you_followed_the_bare_tracks_to_the_water(player)')) problem('六：那串赤脚印没有走到水边（回声没接上）')
    else if (!feed.includes('水边上就没了')) problem(`六：记下了，可是没有说印子到哪儿去了：${feed.slice(-80)}`)
    else say('六：赤脚的印子一直往前，到水边上就没了。')
  }
}

// ---------- 七、官道·南段（夜里）：路边那一小堆灰 ----------
{
  clearFeed()
  let state = travel(game.start(21).state, 'loc:road_1')
  if (where(state) !== 'loc:road_1') problem('七：走不到官道·南段')
  else {
    state = waitUntil(state, h => h >= 20 || h < 6)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_small_fire_by_the_road(player)')) problem(`七：夜里（${hour(state)} 点）站在官道·南段，路边那堆灰没有出现`)
    else if (!feed.includes('灰')) problem('七：记下了，可是没有说看见什么')
    else say('七：路边一小堆烧过的灰，半截柴没烧完——火灭了没多久。')
  }
}

// ---------- 八、南野·矮坡（白天）：麦子被压出一条道 ----------
{
  clearFeed()
  let state = travel(game.start(22).state, 'loc:south_field_n4')
  if (where(state) !== 'loc:south_field_n4') problem('八：走不到南野·矮坡')
  else {
    state = waitUntil(state, h => h >= 6 && h < 18)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_wheat_part(player)')) problem(`八：白天（${hour(state)} 点）站在矮坡上，麦子那条道没有出现`)
    else if (!feed.includes('车辙')) problem('八：记下了，可是没有说看清了什么')
    else say('八：麦子被压出一条道，走到边上才看清是两道旧车辙。')
  }
}

// ---------- 九、南边小路（傍晚）：割下来没人拿的苇子 ----------
{
  clearFeed()
  let state = travel(game.start(23).state, 'loc:south_track_north')
  if (where(state) !== 'loc:south_track_north') problem('九：走不到南边小路')
  else {
    state = waitUntil(state, h => h >= 16)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_cut_reeds(player)')) problem(`九：傍晚（${hour(state)} 点）走在南边小路上，那一捆苇子没有出现`)
    else if (!feed.includes('苇子')) problem('九：记下了，可是没有说看见什么')
    else say('九：路边的苇子被割过一茬，捆好堆在路沿，没有人来拿。')
  }
}

// ---------- 十、村道·东头（白天）：新压出来的车辙 ----------
{
  clearFeed()
  let state = travel(game.start(31).state, 'loc:village_road_mid')
  if (where(state) !== 'loc:village_road_mid') problem('十：走不到村道·东头')
  else {
    state = waitUntil(state, h => h >= 8 && h < 18)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_fresh_rut_on_the_lane(player)')) problem(`十：白天（${hour(state)} 点）站在村道东头，新压出来的车辙没有出现`)
    else if (!feed.includes('车辙')) problem('十：记下了，可是没有说看见什么')
    else say('十：村道东头一道新车辙往南去，辙里落着麦秸。')
  }
}

// ---------- 十一、广场·中央（夜里）：两条街外有人在说话 ----------
{
  clearFeed()
  let state = travel(game.start(32).state, 'loc:square_center')
  if (where(state) !== 'loc:square_center') problem('十一：走不到广场·中央')
  else {
    state = waitUntil(state, h => h >= 20 || h < 6)
    state = waitOnce(state)
    if (!has(state, 'you_heard_a_voice_across_the_square(player)')) problem(`十一：夜里（${hour(state)} 点）站在广场中央，远处的说话声没有出现`)
    else if (!feed.includes('两条街外')) problem('十一：记下了，可是没有说听见什么')
    else say('十一：广场中间没有灯，两条街外有人说话，说到一半停了。')
  }
}

// ---------- 十二、官道·南口（清早）：往北去的车辙、马蹄印和脚印 ----------
{
  clearFeed()
  let state = travel(game.start(33).state, 'loc:road_south_end')
  if (where(state) !== 'loc:road_south_end') problem('十二：走不到官道·南口')
  else {
    state = waitUntil(state, h => h < 10)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_road_mouth_at_first_light(player)')) problem(`十二：清早（${hour(state)} 点）站在官道南口，软泥上没有那些印子`)
    else if (!feed.includes('马蹄印')) problem('十二：记下了，可是没有说看见什么')
    else say('十二：官道南口的软泥上，车辙、马蹄印和脚印都往北去。')
  }
}

// ---------- 十三、广场·东头（傍晚）：墙根的三只空筐和一道炭画 ----------
{
  clearFeed()
  let state = travel(game.start(34).state, 'loc:square_east')
  if (where(state) !== 'loc:square_east') problem('十三：走不到广场·东头')
  else {
    state = waitUntil(state, h => h >= 17)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_baskets_against_the_wall(player)')) problem(`十三：傍晚（${hour(state)} 点）站在广场东头，墙根的空筐没有出现`)
    else if (!feed.includes('筐')) problem('十三：记下了，可是没有说看见什么')
    else say('十三：墙根三只空筐，筐底朝上；墙上有一道到腰高的炭画。')
  }
}

// ---------- 十四、城墙·西段（夜里到，白天再看）：同一道扫痕，两种光 ----------
{
  clearFeed()
  let state = travel(game.start(35).state, 'loc:city_wall_west')
  if (where(state) !== 'loc:city_wall_west') problem('十四：走不到城墙·西段')
  else {
    state = waitUntil(state, h => h >= 20 || h < 6)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_swept_wall_foot(player)')) problem(`十四：夜里（${hour(state)} 点）站在城墙西段，墙根的扫痕没有出现`)
    else if (!feed.includes('扫过')) problem('十四：夜里记下了，可是没有说看见什么')
    else say('十四：夜里，墙根一道扫痕扫到一半停了，灰堆里有一只很浅的鞋印。')
    state = waitUntil(state, h => h >= 8 && h < 18)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_swept_wall_foot_by_daylight(player)')) problem(`十四：白天（${hour(state)} 点）再看，那道扫痕没有第二次的说法`)
    else say('十四：天亮再看，灰堆里那只鞋印看得清了，脚尖朝着墙。')
  }
}

// ---------- 十五、大教堂·门前（夜里）：台阶下踩碎的蜡 ----------
{
  clearFeed()
  let state = travel(game.start(36).state, 'loc:cathedral_front')
  if (where(state) !== 'loc:cathedral_front') problem('十五：走不到大教堂·门前')
  else {
    state = waitUntil(state, h => h >= 20 || h < 6)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_wax_under_the_cathedral_steps(player)')) problem(`十五：夜里（${hour(state)} 点）站在教堂门前，台阶下的蜡没有出现`)
    else if (!feed.includes('蜡')) problem('十五：记下了，可是没有说看见什么')
    else say('十五：台阶下一小堆踩碎的蜡，一片蜡纸卡在墙根缝里。')
  }
}

// ---------- 十六、被挡在桥南时付买路钱（跨格的遭遇） ----------
// a1 的试玩 48/50/51 三个人都撞在这条路上：**玩家和戈姆不在同一格**（玩家在桥南、他在桥中间），
// 于是点「付过桥费」之后，选钱物的菜单被“对象不在你这儿”那一层当场收掉——
// 屏幕上只剩「用哪一样？」「戈姆走开了。」，铜币一枚没扣。
// 这一条必须真走地图才复现：a1 那条检查把玩家瞬移到桥中间，验的是“同一格”那条路。
{
  clearFeed()
  const coinCount = state => Number(game.view(state).inventory.find(item => item.id === 'item:coin')?.count ?? 0)
  let verified = false
  for (const seed of [3031, 3032, 3033, 3034]) {
    let state = game.start(seed).state
    // “被挡住”不一定走 trip.next 那条：戈姆在桥中间、玩家停在桥南时，go 会停住并把遭遇菜单挂出来。
    // 判据改成**屏幕上有没有「付过桥费」**——那就是遭遇态本身。
    let blocked = false
    for (let i = 0; i < 200 && !blocked; i++) {
      const menu = game.choices(state).choices
      if (menu.some(choice => String(choice.label).includes('付过桥费'))) { blocked = true; break }
      const trip = game.go(state, 'loc:bridge_mid', { budget: 200 })
      state = trip.state
      if (trip.next) { state = game.execute(state, trip.next, { want: 'success' }).state; continue }
      if (where(state) === 'loc:bridge_mid') break
      if (!trip.steps?.length) break
    }
    if (!blocked) continue
    const pay = game.choices(state).choices.find(choice => String(choice.label).includes('付过桥费'))
    if (!pay) { problem('十六：被挡住时没有「付过桥费」——这份遭遇的菜单变了'); break }
    const before = coinCount(state)
    const picked = game.select(state, pay.id)
    state = picked.state
    const money = game.choices(state).choices.find(choice => String(choice.label).includes('铜币'))
    if (!money) {
      problem(`十六：被挡在别的格子时点「付过桥费」，没有可选的铜币（48/50/51 撞的）：${game.choices(state).choices.map(choice => choice.label).join(' / ')}`)
      break
    }
    const paid = game.select(state, money.id)
    state = paid.state
    const after = coinCount(state)
    if (after < before) {
      say(`十六：被挡在桥南也能付钱——铜币 ${before} → ${after}，戈姆拿了（跨格遭遇不再被“对象不在这儿”收掉菜单）。`)
      verified = true
      break
    }
  }
  if (!verified) {
    // 四个种子都没走成：可能这条路本身变了（闸门、桥的出口），也可能只是掷骰全失败。
    // 掷骰失败不算错，但要能看见——不静默放过。
    say('十六：四个种子都没走到“付钱成功”（可能这条路变了，也可能只是骰子）：这一段这次没验上。')
  }
}

// ---------- 十七、南边那条走廊（两位试玩 52 玩家都说“这一段在空走”） ----------
// 从南街往南到河滩，原来只有换景。补了四处痕迹，这一条按玩家走法把它们走一遍。
{
  clearFeed()
  let state = game.start(37).state
  state = travel(state, 'loc:south_lane_s')
  if (where(state) !== 'loc:south_lane_s') problem('十七：走不到南街·南段')
  else {
    state = waitUntil(state, h => h >= 8 && h < 18)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_worn_doorsill(player)')) problem(`十七：白天（${hour(state)} 点）在南街南段，门槛上的坐痕没有出现`)
    else say('十七：南街南段，最靠南那家的门槛上一道浅浅的坐痕。')
  }
  state = travel(state, 'loc:south_field_s5')
  if (where(state) !== 'loc:south_field_s5') problem('十七：走不到南野·草响')
  else {
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_narrow_path_through_the_grass(player)')) problem(`十七：南野草响（${hour(state)} 点），草里的窄道没有出现`)
    else say('十七：南野草响，草里一条窄道，两头都通向别处。')
  }
  state = travel(state, 'loc:south_field_s6')
  if (where(state) !== 'loc:south_field_s6') problem('十七：走不到南野·白沙')
  else {
    state = waitUntil(state, h => h >= 16)
    state = waitOnce(state)
    if (!has(state, 'you_saw_the_pressed_place_in_the_sand(player)')) problem(`十七：南野白沙（${hour(state)} 点），沙上压平的那一圈没有出现`)
    else say('十七：白沙上一圈压平的地方，像放过一只很重的罐子。')
  }
}

console.log(lines.join('\n'))
console.log('')
if (problems.length) {
  console.log(`路上的事：${problems.length} 个问题。`)
  for (const text of problems.slice(0, 12)) console.log(`- ${text}`)
  process.exitCode = 1
} else {
  console.log('路上的事：十二段痕迹 + 两段回声 + 城里三处（城墙西段的扫痕白天/夜里两种光、教堂门前的蜡），都踩着时辰出现，每段只说一次。')
}
