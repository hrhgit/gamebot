// 运气最差的一条主线：从开局一路把**每一次玩家判定都压到失败档**，看还能不能走到结局。
//
// 这不是搜索、不是 BFS：走法是写死的一条路（下面每一段都是一串写死的关口）。
// 每个关口先试**掷骰**的那条（强制失败）；如果失败档没把门推开，就走写死的**第二条**（付钱、
// 找别人、拿东西、等时辰）。这正是要验的“失败不是卡死”。
//
//   node checks/a1-noluck.mjs
//
// 退出码：0 = 走到了某个 ending；1 = 卡住了（卡住时把地点、阶段、整屏菜单打出来）。

process.on('uncaughtException', error => {
  if (error?.name === 'Stuck') {
    // 走不下去时把“当时在哪儿、什么阶段、整屏菜单”原样打出来，别只说卡住了。
    console.log(`\n卡住了：${error.message}`)
    try {
      const now = game.view(state)
      console.log(`地点：${now.location}（${now.place}）  阶段：${now.stage}  第 ${now.time} 拍`)
      console.log('这一屏的菜单：')
      for (const choice of game.choices(state).choices) console.log(`  · ${choice.label}（${choice.id}）`)
      console.log(`判定 ${rollCount} 次，其中强制失败 ${failedRolls} 次，掷不出失败 ${noFailureRolls} 次`)
    } catch (inner) {
      console.log('连菜单都读不出来：' + (inner?.message ?? inner))
    }
    process.exit(1)
  }
  console.log('这条检查自己坏了（不是世界坏了）：' + (error?.message ?? error))
  console.log(String(error?.stack ?? '').split('\n').slice(0, 5).join('\n'))
  process.exit(2)
})

import { openGame } from './kit/index.mjs'

const game = await openGame()

// ---------- 计数与输出 ----------
let state
let rollCount = 0 // 判定次数（玩家掷了几次）
let failedRolls = 0 // 其中压成失败档的
let noFailureRolls = 0 // 压到底也掷不出失败的
const staged = []

const view = () => game.view(state)
const here = () => view().location
const stageNow = () => view().stage
const facts = () => view().facts ?? []
const known = secret => facts().includes(`knows(player, ${secret})`)
const newFacts = before => facts().filter(fact => !before.includes(fact) && !fact.startsWith('at('))

class Stuck extends Error {
  get name() { return 'Stuck' }
}
const stuck = message => { throw new Stuck(message) }

// 阶段行：每进一个新阶段打一行 [stage] 拍数 地点
let lastStage = null
function syncStage() {
  const stage = stageNow()
  if (stage === lastStage) return
  lastStage = stage
  staged.push(stage)
  console.log(`[${stage}] ${view().time} 拍 ${here()}`)
}

function noteRolls(result, label) {
  for (const roll of result.rolls ?? []) {
    if (!roll.player) continue
    rollCount += 1
    if (roll.outcome === 'failure') {
      failedRolls += 1
      console.log(`掷骰：${label} → failure（强制）`)
    } else {
      noFailureRolls += 1
      console.log(`掷骰：${label} → ${roll.outcome}（强制，掷不出失败）`)
    }
  }
}

/** 执行一条选择记录，把里面每一次玩家判定都压到最差分档。 */
function run(spec, label) {
  const worst = game.tryWorst(state, spec)
  if (!worst || worst.reason || !worst.result) {
    console.log(`掷骰：${label} → 无法核对（${worst?.reason ?? 'tryWorst 没有结果'}）`)
    const plain = game.execute(state, spec)
    state = plain.state
    syncStage()
    return plain
  }
  noteRolls(worst.result, label)
  state = worst.result.state
  syncStage()
  return worst.result
}

// ---------- 看菜单 ----------
function findOne(menuState, test, what) {
  const all = game.choices(menuState).choices
  const found = all.filter(test)
  if (found.length !== 1) {
    stuck(`${what}：在 ${game.view(menuState).location} 这一屏找到 ${found.length} 个候选`
      + `（这一屏有：${all.map(choice => choice.label).join('、') || '（空）'}）`)
  }
  return found[0]
}

/** 从当前这一屏选一项执行（强制失败）。 */
function step(test, what) {
  const choice = findOne(state, test, what)
  return run(game.actionSpec([choice]), what)
}

/** 退出所有菜单，回到走路的菜单。 */
function leaveMenus() {
  for (let guard = 0; guard < 8; guard++) {
    const menu = game.choices(state)
    if (menu.mode === 'walk') return
    const cancel = menu.choices.filter(choice => choice.kind === 'cancel').at(-1)
    if (!cancel) return
    state = game.select(state, cancel.id).state
  }
}

/** 打开一样东西 / 一个人，再按 picks 逐层点下去；返回整条选择记录（从没打开之前算起）。 */
function chainOf(id, picks, what) {
  const opened = game.objectMenu(state, id)
  let cursor = opened.state
  const chain = [...opened.path]
  for (const test of picks) {
    const choice = findOne(cursor, test, what)
    chain.push(choice)
    cursor = game.select(cursor, choice.id).state
  }
  return chain
}

/** 说话：打开 person，点“说话”，再按 slot id 逐格说下去。 */
function talk(person, slots, what) {
  const picks = [choice => choice.label === '说话']
  for (const slot of slots) picks.push(choice => String(choice.id).includes(`"${slot}"`))
  const chain = chainOf(person, picks, what)
  const result = run(game.actionSpec(chain), what)
  leaveMenus()
  return result
}

/** 往某个方向走一步；走成了返回 true。 */
function tryMove(direction, what) {
  leaveMenus()
  const choice = game.choices(state).choices.find(item => item.direction === direction)
  if (!choice) return false
  const before = here()
  run(game.actionSpec([choice]), what ?? `往${direction}走`)
  return here() !== before
}

/** 走到一处（路上碰到人要开口就处理掉；路上有判定也强制失败）。 */
function walkTo(place, label) {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (here() === place) return true
    if (game.choices(state).mode !== 'walk') leaveMenus()
    const before = here()
    const trip = game.go(state, place)
    state = trip.state
    if (trip.next) {
      run(trip.next, label ?? `路上（${before}）`)
      continue
    }
    if (here() === place) return true
    if (!trip.steps?.length && here() === before) return false
  }
  return here() === place
}

/** 按写死的一串落脚点走过去（每一段都是相邻的一格，不给它挑长路的机会）。 */
function walkLegs(places) {
  for (const place of places) {
    if (walkTo(place)) continue
    console.log(`走不到 ${place}：现在在 ${here()}，阶段 ${stageNow()}`)
    return false
  }
  return true
}

// ---------- 走动 ----------
const { state: fresh } = game.start(1)
state = fresh
console.log('一条不看运气的走法：每一次玩家判定都强制取失败档。')
syncStage()

// ---- 1. rumor：岔口上问小蒂一句，听说国王还睡着（这里没有判定） ----
console.log('—— rumor ——')
console.log('  · 这一段世界里没有玩家判定（只是说话），所以没有可压的分档')
talk('char:child_ti', ['t:greet', 'p:greet.where', 'w0:loc:village_road_fork'], '跟小蒂打招呼')
if (stageNow() === 'rumor') stuck('跟小蒂打过招呼，主线还停在 rumor')
syncStage()

// ---- 2. road：渡口。先试扔骰子白渡，失败了付钱 ----
console.log('—— road ——')
// 村子 → 埠头（狗会开口，go 停在它那儿，接着走）
if (!walkLegs(['loc:north_field_ridge', 'loc:north_field', 'loc:north_field_river', 'loc:wharf', 'loc:wharf_jetty'])) {
  stuck('从村子走不到埠头')
}
step(choice => choice.action === 'ask_ferry', '问格里姆能不能白渡')
if (!tryMove('east', '往东过河')) {
  console.log('  · 白渡被拒（asked_and_refused），走第二条：给一枚铜币')
  const chain = chainOf('char:ferryman', [choice => choice.label === '给东西', choice => String(choice.label).includes('铜币')], '把铜币给格里姆')
  run(game.actionSpec(chain), '把一枚铜币给格里姆')
  leaveMenus()
  if (!tryMove('east', '往东过河')) stuck('给了铜币，格里姆还是不让上船')
} else {
  console.log('  · 失败档自己也把船绳解了（这一关失败不堵路）——第二条（给铜币）没用上')
}
console.log(`  · 过了河：${here()}（对岸渡口）`)
syncStage()

// 对岸 → 东门（进城的门不在河上，走过就算进过城）
if (!walkLegs(['loc:east_bank_wharf', 'loc:east_bank_reeds', 'loc:east_bank_track', 'loc:riverside_track',
  'loc:riverside_track_s', 'loc:east_bank_south', 'loc:city_gate_east'])) {
  stuck('走不到银冠城东门')
}
syncStage()

// ---- 3. castle：城门口。先跟门房讲（魅力）----
console.log('—— castle ——')
if (!walkLegs(['loc:cathedral_lane', 'loc:herb_market', 'loc:city_inn', 'loc:city_fountain', 'loc:cathedral_front'])) {
  stuck('走不到大教堂门前')
}
let before = facts()
step(choice => choice.action === 'talk_way_in', '跟门房说一声')
if (tryMove('north', '往北进银冠堡')) {
  console.log(`  · 失败档也放了人进来（${newFacts(before).join('、') || '没留新事实'}）——门房这一关失败不堵路`)
  console.log('  · 第二条（翻教堂后巷的墙）没用上；城外也就没有别的门了：王印在城堡里的值夜室，御医的好感要静湖的水')
} else {
  console.log('  · 门房这一档没放人，走第二条：翻教堂后巷的墙')
  if (!walkLegs(['loc:city_fountain', 'loc:city_gate_east', 'loc:cathedral_lane'])) stuck('走不到教堂后巷')
  step(choice => choice.action === 'climb_wall', '翻教堂后巷的墙')
  if (here() !== 'loc:castle_outer') {
    console.log('  · 翻墙也没进去，再翻一次（失败档会留下“看清了抓手”）')
    leaveMenus()
    const again = game.choices(state).choices.find(choice => String(choice.action) === 'climb_wall' || String(choice.label).includes('翻墙'))
    if (again) run(game.actionSpec([again]), '再翻一次墙')
  }
  if (here() !== 'loc:castle_outer') stuck('两条路都没进得了银冠堡')
}
console.log(`  · 到了 ${here()}（银冠堡外庭）`)
syncStage()

// 外庭 → 大厅 → 王后寝宫外
if (!walkLegs(['loc:castle_hall', 'loc:queen_chamber_door'])) stuck('走不到王后寝宫外')

// 王后门口：先“请求她让开”（魅力），失败后从城堡礼拜堂绕到塔顶
before = facts()
const begQueen = chainOf('char:queen', [choice => String(choice.label).includes('请求')], '请求王后让开')
run(game.actionSpec(begQueen), '请求王后让开')
leaveMenus()
if (tryMove('north', '往北进国王寝宫')) {
  console.log(`  · 失败档也让人进去了（${newFacts(before).join('、')}）——塔顶绕路没用上`)
} else {
  console.log('  · 王后没让开，走城堡礼拜堂和塔顶。')
  if (!walkLegs(['loc:castle_chapel', 'loc:castle_tower_top', 'loc:king_chamber'])) stuck('从塔顶绕不到寝宫')
}
syncStage()

// 寝宫里：打量国王（这不是判定，但它把阶段推到 cause）
const kingLook = chainOf('char:king', [choice => String(choice.label) === '打量他'], '打量国王')
run(game.actionSpec(kingLook), '打量睡着的国王')
leaveMenus()
if (!['credential', 'cause', 'method', 'ring', 'ending'].includes(stageNow())) stuck(`打量过国王，阶段还是 ${stageNow()}`)
syncStage()

// ---- 4. cause：回柳渡的小礼拜堂，请老神父开口（魅力）----
console.log('—— cause ——')
// 城堡 → 城里 → 东门 → 对岸 → 埠头 → 村子（不走石桥：桥上那位全失败会把人堵死）
if (!walkLegs(['loc:queen_chamber_door', 'loc:castle_hall', 'loc:castle_outer', 'loc:cathedral_front',
  'loc:city_fountain', 'loc:market_west', 'loc:market_butcher', 'loc:market_east', 'loc:city_gate_east',
  'loc:east_bank_south', 'loc:riverside_track_s', 'loc:riverside_track', 'loc:east_bank_track',
  'loc:east_bank_reeds', 'loc:east_bank_wharf'])) {
  stuck('从城堡回不到对岸渡口')
}
if (!tryMove('west', '坐船回柳渡')) {
  console.log('  · 船在对岸过不来，等格里姆把人渡回去')
  stuck('过不了河回柳渡')
}
if (!walkLegs(['loc:wharf_jetty', 'loc:east_lane_south', 'loc:square_south', 'loc:square_center', 'loc:chapel_altar'])) {
  stuck('走不到小礼拜堂的祭坛')
}
before = facts()
step(choice => choice.action === 'plead_priest', '请他开口')
if (!known('secret:kings_sleep')) {
  console.log('  · 神父只说了一半，去静湖取水，换御医的记录。')
  if (!walkTo('loc:wharf_jetty')) stuck('走不到埠头取船')
  if (!tryMove('east', '坐船过河')) {
    const pay = chainOf('char:ferryman', [choice => choice.label === '给东西', choice => choice.label.includes('铜币')], '付船钱')
    run(game.actionSpec(pay), '付船钱')
    leaveMenus()
    if (!tryMove('east', '付完船钱过河')) stuck('付船钱后过不了河')
  }
  if (!walkTo('loc:lake_shingle')) stuck('走不到静湖石滩')
  step(choice => choice.action === 'wade', '蹚水取湖水')
  if (here() !== 'loc:lake_island') {
    step(choice => choice.action === 'follow_the_stretch_he_pointed_at', '顺着守湖人指的路过去')
  }
  if (here() !== 'loc:lake_island') stuck('最差分档下没有到湖心岛')
  const takeWater = chainOf('item:lake_water', [choice => choice.action === 'take'], '拿湖水')
  run(game.actionSpec(takeWater), '拿湖水')
  leaveMenus()
  if (!walkTo('loc:herb_market')) stuck('走不到御医那儿')
  const giveWater = chainOf('char:royal_healer', [choice => choice.label === '给东西', choice => choice.engineId === 'pick:item:lake_water'], '给御医湖水')
  run(game.actionSpec(giveWater), '给御医湖水')
  leaveMenus()
  const readNotes = chainOf('item:healer_notes', [choice => choice.action === 'read'], '读御医记录')
  run(game.actionSpec(readNotes), '读御医记录')
  leaveMenus()
  if (!known('secret:kings_sleep')) stuck('读完御医记录还是不知道原因')
  if (!walkTo('loc:east_bank_wharf') || !tryMove('west', '坐船回柳渡') || !walkTo('loc:chapel_altar')) {
    stuck('拿到原因后没能回到小礼拜堂')
  }
} else {
  console.log(`  · 神父已把真相说了（${newFacts(before).join('、')}）`)
}
syncStage()

// ---- 5. method：沼泽里的巫婆屋，求她先开口（魅力）----
console.log('—— method ——')
if (!walkLegs(['loc:south_lane_s', 'loc:south_lane_mid', 'loc:south_field_n4', 'loc:south_field_gate',
  'loc:south_track_north', 'loc:swamp_edge', 'loc:swamp_mire', 'loc:witch_hut'])) {
  stuck('走不到巫婆屋')
}
before = facts()
step(choice => choice.action === 'beg_witch', '求她先开口')
if (!known('secret:ritual_cure')) {
  console.log('  · 女巫只派了活；这条走法带着已经读到的真相回城。')
} else {
  console.log(`  · 失败档也把解法给了一句（${newFacts(before).join('、')}）——这一关失败不堵路`)
}
syncStage()


// —— 全失败下"解法"这一关真的过不去（女巫不给），换一条路 ——
// DIRECTION：一个关口过不去，总有别的路。这里不硬求「叫醒国王」，而是把知道的事卖给总管：
// 他知道得和你一样多的时候，这个国家会换一种坏法——**一条更差的、但完整的收场**。
if (!known('secret:ritual_cure')) {
  console.log('  · 全失败下求不出解法——换一条路：走回城堡，把你知道的卖给总管')
  if (!walkLegs(['loc:swamp_dead_tree', 'loc:swamp_deep', 'loc:swamp_reeds', 'loc:swamp_edge',
    'loc:south_track_north', 'loc:south_field_gate', 'loc:south_field_n4', 'loc:south_lane_mid',
    'loc:chapel', 'loc:chapel_altar', 'loc:square_center', 'loc:square_well', 'loc:village_road_fork',
    'loc:village_road_mid', 'loc:village_road_north', 'loc:wharf', 'loc:wharf_jetty'])) {
    stuck('从沼泽走不回埠头')
  }
  if (!tryMove('east', '往东过河回城里')) {
    console.log('  · 东边过不去：再给一枚铜币')
    const chain = chainOf('char:ferryman', [choice => choice.label === '给东西', choice => String(choice.label).includes('铜币')], '给格里姆铜币')
    run(game.actionSpec(chain), '把最后一枚铜币给格里姆')
    leaveMenus()
  }
  if (!walkLegs(['loc:east_bank_wharf', 'loc:east_bank_reeds', 'loc:east_bank_track', 'loc:riverside_track',
    'loc:riverside_track_s', 'loc:east_bank_south', 'loc:city_gate_east', 'loc:market_east', 'loc:market_butcher',
    'loc:market_west', 'loc:city_fountain', 'loc:cathedral_front', 'loc:castle_outer', 'loc:castle_hall'])) {
    stuck('从对岸走不回城堡大厅')
  }
  talk('char:steward', ['t:tell', 'p:tell.know', 'w0:player', 'w1:secret:kings_sleep'], '把你知道的告诉总管')
  syncStage()
} else {

// ---- 6. ring：静湖。守湖人小屋拿银戒指（这一段世界里没有判定入口），再蹚水上岛 ----
console.log('—— ring ——')
if (!walkLegs(['loc:swamp_dead_tree', 'loc:swamp_deep', 'loc:swamp_reeds', 'loc:swamp_edge',
  'loc:south_track_north', 'loc:south_field_gate', 'loc:south_field_n4', 'loc:south_lane_mid',
  'loc:chapel', 'loc:chapel_altar'])) {
  stuck('从沼泽走不回村道')
}
if (!walkLegs(['loc:square_center', 'loc:square_well', 'loc:village_road_fork', 'loc:north_field_ridge',
  'loc:north_field', 'loc:north_field_river', 'loc:wharf', 'loc:wharf_jetty'])) {
  stuck('走不到埠头（要过河去静湖）')
}
if (here() === 'loc:wharf_jetty' && !tryMove('east', '往东过河去静湖')) {
  console.log('  · 东边过不去：先给一枚铜币')
  const chain = chainOf('char:ferryman', [choice => choice.label === '给东西', choice => String(choice.label).includes('铜币')], '给格里姆铜币')
  run(game.actionSpec(chain), '把一枚铜币给格里姆')
  leaveMenus()
  if (!tryMove('east', '往东过河去静湖')) stuck('过不了河去静湖')
}
if (!walkLegs(['loc:east_bank_wharf', 'loc:east_bank_reeds', 'loc:east_bank_track', 'loc:track_fork_lake',
  'loc:lake_north_shore', 'loc:lake_birch', 'loc:lake_keeper_hut'])) {
  stuck('走不到守湖人小屋')
}
// 银戒指是“守湖人小屋地上的一件可以拿的东西”——这一段世界里没有掷骰的入口，
// 所以没有“先试失败档”的那条，也没有替代路：只能直接拿起来。
console.log('  · 银戒指这一关无处可掷：它是守湖人小屋地上的一件东西，只有“拿起”（没有判定，也没有第二条路）')
const takeRing = chainOf('item:silver_ring', [choice => String(choice.label).includes('拿起')], '拿起银戒指')
run(game.actionSpec(takeRing), '拿起银戒指')
leaveMenus()
if (!facts().includes('holder(item:silver_ring, player)')) stuck('银戒指拿不起来')

// 小屋 → 石滩 → 蹚水（敏捷；失败档是守湖人过来带你过去）
if (!walkLegs(['loc:lake_birch', 'loc:lake_altar', 'loc:lake_shingle'])) stuck('走不到静湖石滩')
step(choice => choice.action === 'wade', '蹚过去')
if (here() === 'loc:lake_island') {
  console.log('  · 蹚水的失败档是守湖人过来带你过去（keeper_led_you）——但这一关只有这一条路，没有第二条')
} else if (!tryMove('east', '往东蹚到湖心岛')) {
  console.log('  · 蹚水失败也没过去，再蹚一次')
  step(choice => choice.action === 'wade', '再蹚一次')
  if (here() !== 'loc:lake_island' && !tryMove('east', '往东蹚到湖心岛')) stuck('静湖石滩过不到湖心岛')
}
syncStage()

// ---- 7. ending：把戒指交给水底下的东西 ----
console.log('—— ending ——')
before = facts()
const give = chainOf('char:lake_spirit', [choice => choice.label === '给东西', choice => String(choice.label).includes('银戒指')], '把银戒指给水下的东西')
run(game.actionSpec(give), '把银戒指交给水下的东西')
leaveMenus()
console.log(`  · 交出去之后多了：${newFacts(before).join('、') || '（什么也没有）'}`)
syncStage()

}

// ---------- 结论 ----------
const endingFact = facts().find(fact => fact.startsWith('ending(story:main, ')) ?? null
const ending = endingFact ? endingFact.replace(/^ending\(story:main, /, '').replace(/\)$/, '') : (view().ending ?? null)
console.log('')
console.log(`走到了 ${stageNow()}`)
console.log(`结局：${ending ?? '没有'}`)
console.log(`判定 ${rollCount} 次，其中强制失败 ${failedRolls} 次，掷不出失败 ${noFailureRolls} 次`)
console.log(`总拍数：${view().time}（上限 350）；走过的阶段：${staged.join(' → ')}`)

let ok = Boolean(ending) && stageNow() === 'ending'
if (!ok && !ending) {
  console.log(`没有走到任何 ending——卡在 ${here()}（阶段 ${stageNow()}）。这一屏的菜单：`)
  for (const choice of game.choices(state).choices) console.log(`  · ${choice.label}`)
}
process.exitCode = ok ? 0 : 1
