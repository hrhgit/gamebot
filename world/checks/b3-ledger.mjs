// 支线「一页账」走一遍：柳渡的告示 → 老周 → 市集东头的佩尔 → 簿子 → 撕掉的那一页 → 四种收场。
//
// 这条检查不看规则文件长什么样，只看玩家真走的时候：话说不说得出口、东西到不到得了手、
// 每一种收场是不是改到了世界里、之后有没有别人提起。
//
//   node checks/b3-ledger.mjs
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const game = await createGame()
const problems = []
const log = []

const check = (ok, message) => {
  if (!ok) problems.push(message)
  return ok
}

const choices = state => game.handle({ op: 'choices', state }).choices
const take = (state, choice) => {
  if (!choice) return { state, text: '' }
  const answer = game.handle({ op: 'choose', state, choice: choice.id })
  return { state: answer.state, text: answer.text ?? '' }
}
const byId = (state, id) => choices(state).find(choice => choice.id === id)
const byLabel = (state, label) => choices(state).find(choice => choice.label === label)
const facts = state => game.get(state).facts ?? []

const teleport = (state, place) => {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  return game.add(fresh)
}

const here = state => {
  const fact = facts(state).find(item => item.startsWith('at(player, loc:'))
  return fact ? fact.slice('at(player, '.length, -1) : null
}

/** 按方向走一条路。 */
const walk = (state, directions) => {
  let current = state
  let text = ''
  for (const dir of directions) {
    const step = take(current, byId(current, `move:${dir}`))
    if (!step.text) problems.push(`走不动：往${dir}`)
    current = step.state
    text += step.text
  }
  return { state: current, text }
}

/** 离开人物菜单，回到走路（路上可能套着几层：物品 → 你手上 → 走路）。 */
const closeMenu = state => {
  let current = state
  for (let guard = 0; guard < 6; guard++) {
    const list = choices(current)
    if (list.some(entry => String(entry.id).startsWith('move:'))) return current
    const cancel = list.find(entry => entry.id === 'cancel' || entry.label === '取消')
    if (!cancel) return current
    current = take(current, cancel).state
  }
  return current
}

/** 打开一个人或一样东西。 */
const openTarget = (state, id) => {
  const cleared = closeMenu(state)
  return take(cleared, byId(cleared, `open:${id}`))
}

/** 把手上的一样东西举起来看：你手上 → 那样东西。 */
const openHeld = (state, id) => {
  const hand = take(closeMenu(state), byId(closeMenu(state), 'open:player'))
  return take(hand.state, byId(hand.state, `hold:${id}`))
}

/**
 * 说一句话。plan 里以 t:/p: 开头的是句型与模板，其余按 label 点（空里填的词）。
 * 给了 who 就先走到那个人跟前再开口；不给就假定已经在对话里。
 */
const say = (state, plan, who) => {
  let current = state
  let text = ''
  if (who) {
    const opened = openTarget(current, who)
    current = opened.state
    text += opened.text
  }
  const talk = byLabel(current, '说话')
  if (talk) {
    const opened = take(current, talk)
    current = opened.state
    text += opened.text
  }
  for (const item of plan) {
    const list = choices(current)
    const choice = item.startsWith('t:') || item.startsWith('p:')
      ? list.find(entry => entry.id === item)
      : list.find(entry => entry.label === item)
    if (!choice) {
      problems.push(`说不出来：「${item}」不在菜单里（${list.map(entry => entry.label).join(' / ')}）`)
      return { state: current, text }
    }
    const answer = take(current, choice)
    current = answer.state
    text += answer.text
  }
  return { state: current, text }
}

/** 跟人打招呼：说“我到了<脚下的地方>”，让按地方认人的回声接得上。 */
const greet = (state, who) => {
  const opened = openTarget(state, who)
  let current = opened.state
  let text = opened.text
  const talk = take(current, byLabel(current, '说话'))
  current = talk.state
  text += talk.text
  const greetType = take(current, byId(current, 't:greet'))
  current = greetType.state
  text += greetType.text
  const template = choices(current).find(entry => entry.id === 'p:greet.where') ?? choices(current)[0]
  const picked = take(current, template)
  current = picked.state
  text += picked.text
  const place = here(current)
  for (let guard = 0; guard < 4; guard++) {
    const list = choices(current).filter(entry => String(entry.id).startsWith('w'))
    if (!list.length) break
    const preferred = place ? list.find(entry => entry.id.endsWith(`:${place}`) || entry.label === game.world.name(place)) : null
    const answer = take(current, preferred ?? list[0])
    current = answer.state
    text += answer.text
  }
  return { state: closeMenu(current), text }
}

/** 读一样在手上的东西。 */
const readHeld = (state, id) => {
  const opened = openHeld(state, id)
  const read = take(opened.state, choices(opened.state).find(entry => /读上面的字|读/.test(entry.label) && !/打量/.test(entry.label)))
  return { state: closeMenu(read.state), text: opened.text + read.text }
}

const pickup = (state, id) => {
  const opened = openTarget(state, id)
  const grab = take(opened.state, choices(opened.state).find(entry => /拿起|收起来|摘/.test(entry.label)))
  return { state: closeMenu(grab.state), text: opened.text + grab.text }
}

const giveTo = (state, who, item) => {
  const opened = openTarget(state, who)
  const menu = take(opened.state, byLabel(opened.state, '给东西'))
  const picked = take(menu.state, byId(menu.state, `pick:${item}`))
  return { state: picked.state, text: opened.text + menu.text + picked.text }
}

const has = (state, fact) => facts(state).includes(fact)

/** 从市集东头问到「撕下来那一页」：问两次换来看簿子，读完再问两次。 */
const reachThePage = seed => {
  let state = teleport(game.handle({ op: 'new', seed }).state, 'loc:market_east')
  const plan = ['t:ask', 'p:ask.know', '佩尔', '税簿上的窟窿']
  state = say(state, plan, 'char:tax_collector').state
  state = say(state, plan, 'char:tax_collector').state
  check(has(state, 'holder(item:tax_ledger, player)'), '第二次问账，簿子没有到玩家手上')
  state = readHeld(state, 'item:tax_ledger').state
  check(has(state, 'read(player, item:tax_ledger)'), '读过簿子没有留下「读过」')
  state = say(state, plan, 'char:tax_collector').state
  check(has(state, 'tax_ledger_opened(player)'), '读过簿子之后再问，佩尔没有把今年的账说开')
  state = say(state, plan, 'char:tax_collector').state
  check(has(state, 'saw_the_torn_page(player)'), '再问一次，没有掏出撕下来的那一页')
  return state
}

// ---------------------------------------------------------------- 第一条入口：柳渡的告示
{
  let state = game.handle({ op: 'new', seed: 3 }).state
  const walked = walk(state, ['north', 'west', 'west'])
  state = walked.state
  check(has(state, 'at(item:village_notice, loc:village_road_north)'), '从岔口走不到村道北口那块界石')

  const notice = openTarget(state, 'item:village_notice')
  state = notice.state
  check(/界石|一张/.test(notice.text), `打开告示读不到它长什么样：${notice.text.slice(0, 60)}`)

  const read = take(state, byLabel(state, '读上面的字'))
  state = read.state
  check(/缓至|缓税/.test(read.text), '读告示没读到「缓至来年开春」')
  check(/王上/.test(read.text), '读告示没读到泡糊的「王上」两个字')
  check(/停了三天/.test(read.text), `读告示时老周没有开口：${read.text.slice(0, 80)}`)

  const greeting = greet(state, 'char:leaving_man')
  state = greeting.state
  check(/抱本子的/.test(greeting.text), `跟老周打招呼没有把账的事推到佩尔身上：${greeting.text.slice(0, 100)}`)
  check(has(state, 'heard_the_tax_ledger_story(player)'), '老周说完之后没留下「听说了税这一摊事」')
  log.push(['入口·柳渡', greeting.text.replace(/\n/g, ' ').slice(0, 80)])
}

// ---------------------------------------------------------------- 第二条入口：直接问佩尔
{
  let state = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:market_east')
  const plan = ['t:ask', 'p:ask.know', '佩尔', '税簿上的窟窿']
  const first = say(state, plan, 'char:tax_collector')
  state = first.state
  check(/别问/.test(first.text), `第一次问账，佩尔该否认并把簿子收起来：${first.text.slice(0, 80)}`)
  check(has(state, 'asked_tax_ledger_once(player)'), '第一次问账没记下来（第二次就没有变化）')

  const second = say(state, plan, 'char:tax_collector')
  state = second.state
  check(/看/.test(second.text) && /还我/.test(second.text), `第二次问账，佩尔该把簿子交出来：${second.text.slice(0, 80)}`)
  check(has(state, 'holder(item:tax_ledger, player)'), '佩尔说给你了，簿子却不在你手上')

  const read = readHeld(state, 'item:tax_ledger')
  state = read.state
  check(/撕口|后面一页/.test(read.text), `簿子读不出缺页：${read.text.slice(0, 80)}`)
  check(/后面几页本来有/.test(read.text), `读簿子时佩尔没有开口：${read.text.slice(0, 80)}`)

  const third = say(state, plan, 'char:tax_collector')
  state = third.state
  check(/田|归到别人名下/.test(third.text), `第三次问账，佩尔该说出今年的账是空的：${third.text.slice(0, 100)}`)
  check(has(state, 'tax_ledger_opened(player)'), '佩尔开了口，但「账开了口」这件事没留下')
  check(has(state, 'knows(player, secret:tax_ledger)'), '玩家知道了税簿的事，但没记成知道')

  const fourth = say(state, plan, 'char:tax_collector')
  state = fourth.state
  check(/撕/.test(fourth.text), `第四次问账，该掏出撕下来那一页：${fourth.text.slice(0, 100)}`)
  check(/总管/.test(fourth.text), '撕下来那一页没点出总管的名字')

  const fifth = say(state, plan, 'char:tax_collector')
  state = fifth.state
  check(/三条路/.test(fifth.text) && /开春/.test(fifth.text), `第五次问账，该把三条路说清：${fifth.text.slice(0, 120)}`)
  check(has(state, 'tax_ledger_knows_the_ways(player)'), '三条路说完了，没留下「知道有哪几条路」')
  log.push(['入口·佩尔', fifth.text.replace(/\n/g, ' ').slice(0, 80)])
}

// ---------------------------------------------------------------- 拖延：把摊子上那块铁给他
{
  let state = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:market_east')
  const plan = ['t:ask', 'p:ask.know', '佩尔', '税簿上的窟窿']
  state = say(state, plan, 'char:tax_collector').state
  state = say(state, plan, 'char:tax_collector').state
  state = readHeld(state, 'item:tax_ledger').state
  state = say(state, plan, 'char:tax_collector').state

  const iron = pickup(state, 'item:iron_ingot')
  state = iron.state
  check(has(state, 'holder(item:iron_ingot, player)'), '市集东头那块铁锭拿不起来')

  const gift = giveTo(state, 'char:tax_collector', 'item:iron_ingot')
  state = gift.state
  check(has(state, 'tax_ledger_delayed(player)'), `把铁给他之后，田的事没有押到开春：${gift.text.slice(0, 100)}`)
  log.push(['收场·拖到开春', gift.text.replace(/\n/g, ' ').slice(-80)])

  const echo = greet(state, 'char:iron_monger')
  check(/墨/.test(echo.text), `拖到开春之后，罗普没有提这件事：${echo.text.slice(0, 80)}`)
}

// ---------------------------------------------------------------- 保田：押印
{
  let state = reachThePage(3)
  state = teleport(state, 'loc:night_room')
  const seal = pickup(state, 'item:royal_seal')
  state = seal.state
  check(has(state, 'holder(item:royal_seal, player)'), '值夜室的王印拿不起来')

  state = teleport(state, 'loc:market_east')
  const press = giveTo(state, 'char:tax_collector', 'item:royal_seal')
  state = press.state
  check(has(state, 'tax_ledger_kept_the_fields(player)'), `看见那一页之后递印，田没有保住：${press.text.slice(-120)}`)
  check(has(state, 'holder(item:royal_seal, player)'), '印押完没有还给玩家（主线后面的门还要用它）')
  check(has(state, 'steward_knows_you_stopped_him(player)'), '保田之后总管那边没有留下印象')
  log.push(['收场·保田', press.text.replace(/\n/g, ' ').slice(-80)])

  const echo = greet(state, 'char:iron_monger')
  check(/太阳底下晒|摊/.test(echo.text), `保田之后罗普没提他把簿子摊开晒：${echo.text.slice(0, 80)}`)
}

// ---------------------------------------------------------------- 提前递印：他推回来
{
  let state = reachThePage(3)
  // 还没看见撕下来的那一页——重开一局，只走到"佩尔开口"这一步
  state = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:market_east')
  const plan = ['t:ask', 'p:ask.know', '佩尔', '税簿上的窟窿']
  state = say(state, plan, 'char:tax_collector').state
  state = say(state, plan, 'char:tax_collector').state
  state = readHeld(state, 'item:tax_ledger').state
  state = say(state, plan, 'char:tax_collector').state
  check(has(state, 'tax_ledger_opened(player)'), '提前递印这一段没走到佩尔开口')
  check(!has(state, 'saw_the_torn_page(player)'), '这一段不该已经看见那一页')

  state = teleport(state, 'loc:night_room')
  state = pickup(state, 'item:royal_seal').state
  state = teleport(state, 'loc:market_east')
  const refused = giveTo(state, 'char:tax_collector', 'item:royal_seal')
  state = refused.state
  check(/不能接|推/.test(refused.text), `还没看见那一页就递印，佩尔该推回来：${refused.text.slice(-120)}`)
  check(has(state, 'holder(item:royal_seal, player)'), '他推回来了，印却不在玩家手上')
  check(has(state, 'tax_ledger_refused_the_seal(player)'), '推印这件事没留下记录')
  log.push(['关口·提前递印', refused.text.replace(/\n/g, ' ').slice(-80)])
}

// ---------------------------------------------------------------- 卖田：簿子交给总管
{
  let state = reachThePage(3)
  state = teleport(state, 'loc:castle_hall')
  const sold = giveTo(state, 'char:steward', 'item:tax_ledger')
  state = sold.state
  check(has(state, 'tax_ledger_sold_the_fields(player)'), `把簿子交给总管之后，没有记下把田卖了：${sold.text.slice(-120)}`)
  check(has(state, 'fields_taken(char:steward)'), '卖了田，世界却不知道田换了人')
  log.push(['收场·卖田', sold.text.replace(/\n/g, ' ').slice(-80)])

  state = teleport(state, 'loc:village_road_fork')
  const echo = greet(state, 'char:child_ti')
  check(/绳子|量/.test(echo.text), `卖了田之后，小蒂没有提有人来量地：${echo.text.slice(0, 80)}`)
}

// ---------------------------------------------------------------- 不管：佩尔自己收手
{
  let state = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:market_east')
  const plan = ['t:ask', 'p:ask.know', '佩尔', '税簿上的窟窿']
  state = say(state, plan, 'char:tax_collector').state
  state = say(state, plan, 'char:tax_collector').state
  state = readHeld(state, 'item:tax_ledger').state
  state = say(state, plan, 'char:tax_collector').state
  check(has(state, 'tax_ledger_opened(player)'), '不管这一段没走到佩尔开口')

  // 把时间推到第六天晚上（看过簿子的人有一天宽限；引擎按拍算时辰，改拍数让它自己重算）
  const fresh = game.get(state)
  fresh.step = 5 * 24 - 8 + 20
  fresh.ui = { mode: 'walk' }
  state = game.add(fresh)
  const first = take(state, byId(state, 'wait'))
  state = first.state
  const stayed = take(state, byId(state, 'wait'))
  state = stayed.state
  const seen = first.text + stayed.text
  check(has(state, 'tax_ledger_abandoned(player)'), '过了几天没人理，佩尔没有收手（世界没有自己走）')
  check(has(state, 'fields_taken(char:steward)'), '佩尔收手了，但世界里田的事没有下文')
  check(/布|书脊|簿子不在/.test(seen), `他就当着玩家的面收手了，玩家却什么都没看见：${seen.replace(/\n/g, ' ').slice(-100)}`)
  log.push(['收场·不管', '第六天夜里，佩尔把簿子包起来了'])

  const echo = greet(state, 'char:iron_monger')
  check(/包起来|没有税吏/.test(echo.text), `收手之后罗普没有提这件事：${echo.text.slice(0, 80)}`)

  // 收手之后他不会再翻开簿子：再问一次，掏出来的不该是那一页
  const after = say(state, ['t:ask', 'p:ask.know', '佩尔', '税簿上的窟窿'], 'char:tax_collector')
  check(/今年不收了|开春/.test(after.text), `收手之后再问账，他没说今年不收了：${after.text.slice(0, 100)}`)
  check(!/这一页是我撕的/.test(after.text), '收手之后还把撕下来的那一页拿出来（前后对不上）')
}

// ---------------------------------------------------------------- 不管（玩家不在场）：世界自己走，回来才看见结果
{
  // 翻过簿子的人：走开，时间走到第六天，收手发生在玩家看不见的地方。
  let state = reachThePage(3)
  state = teleport(state, 'loc:village_road_north')
  const fresh = game.get(state)
  fresh.step = 5 * 24 - 8 + 20
  fresh.ui = { mode: 'walk' }
  state = game.add(fresh)
  let away = ''
  for (let i = 0; i < 3; i++) {
    const step = take(state, byId(state, 'wait'))
    state = step.state
    away += step.text
  }
  check(has(state, 'tax_ledger_abandoned(player)'), '玩家不在市集东头，佩尔就没有收手（世界只给在场的人跑钟）')
  check(has(state, 'fields_taken(char:steward)'), '玩家不在场时收手了，柳渡的田却没有跟着变')
  check(!/布|今年不收了|等了三年/.test(away), `玩家在柳渡，却收到了市集东头佩尔的话：${away.replace(/\n/g, ' ').slice(-120)}`)

  // 回到市集东头：只看见结果——簿子不见了，脚边一块布。
  state = teleport(state, 'loc:market_east')
  const back = take(state, byId(state, 'wait'))
  state = back.state
  check(/布|书脊|簿子不在/.test(back.text), `回到市集东头，摊上没有变化：${back.text.replace(/\n/g, ' ').slice(-120)}`)
  check(has(state, 'tax_ledger_saw_the_wrapped_book(player)'), '看见了包起来的簿子，却没留下记录')
  log.push(['收场·不管（不在场）', back.text.replace(/\n/g, ' ').slice(-80)])

  // 没翻过簿子的人（从柳渡听来的）：宽限少一天，第五天就走。
  let unseen = walk(game.handle({ op: 'new', seed: 3 }).state, ['north', 'west', 'west']).state
  const notice = openTarget(unseen, 'item:village_notice')
  unseen = take(notice.state, byLabel(notice.state, '读上面的字')).state
  unseen = greet(unseen, 'char:leaving_man').state
  check(has(unseen, 'heard_the_tax_ledger_story(player)'), '柳渡：读完告示跟老周说话，却没留下「听说了税这一摊事」')
  unseen = teleport(unseen, 'loc:market_east')
  unseen = say(unseen, ['t:ask', 'p:ask.know', '佩尔', '税簿上的窟窿'], 'char:tax_collector').state
  check(has(unseen, 'tax_ledger_opened(player)') && !has(unseen, 'read(player, item:tax_ledger)'),
    '柳渡那条入口没有走到「佩尔开了口、但玩家没翻簿子」')
  unseen = teleport(unseen, 'loc:village_road_fork')
  const fresh2 = game.get(unseen)
  fresh2.step = 100
  fresh2.ui = { mode: 'walk' }
  unseen = game.add(fresh2)
  unseen = take(unseen, byId(unseen, 'wait')).state
  check(has(unseen, 'tax_ledger_abandoned(player)'), '没翻过簿子的人过了第五天，佩尔却没有走')
}

// ---------------------------------------------------------------- 总管那一头
{
  let state = reachThePage(3)
  state = teleport(state, 'loc:night_room')
  state = pickup(state, 'item:royal_seal').state
  state = teleport(state, 'loc:market_east')
  state = giveTo(state, 'char:tax_collector', 'item:royal_seal').state

  state = teleport(state, 'loc:castle_hall')
  const asked = say(state, ['t:ask', 'p:ask.know', '塞维尔', '税簿上的窟窿'], 'char:steward')
  check(/押的印|柳渡/.test(asked.text), `保田之后问总管账的事，他没有把这件事记在玩家头上：${asked.text.slice(0, 100)}`)
}

// ---------------------------------------------------------------- 市集东头：王印的条子该由罗普自己认
{
  let state = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:market_east')
  const opened = openTarget(state, 'item:sealed_note')
  state = opened.state
  const read = take(state, byLabel(state, '读上面的字'))
  state = closeMenu(read.state)
  const text = opened.text + read.text
  check(/作坊/.test(text), `读王印条子时罗普没有自己开口认出那张纸：${text.slice(-100)}`)
  check(has(state, 'spoke_about_sealed_note_to_iron_monger(char:iron_monger)'), '罗普认了那张纸，却没留下记录')
  log.push(['市集·条子', text.replace(/\n/g, ' ').slice(-80)])

  const echo = greet(state, 'char:iron_monger')
  check(/五枚铜板|收的/.test(echo.text), `再跟罗普打招呼，他没有说那张纸是怎么来的：${echo.text.slice(0, 80)}`)
}

// ---------------------------------------------------------------- 第三条入口：问佩尔想要什么
{
  const state = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:market_east')
  const asked = say(state, ['t:ask', 'p:ask.want', '佩尔', '王印'], 'char:tax_collector')
  check(/对过账的纸/.test(asked.text), `问佩尔想要什么，他没有把账的事说出来：${asked.text.slice(0, 100)}`)
  check(has(asked.state, 'heard_the_tax_ledger_story(player)'), '问出了账的事，却没留下「听说了」')
}

// ---------------------------------------------------------------- 结果
console.log(`支线「一页账」：${log.length} 个场景走过，${problems.length} 个问题。`)
for (const [step, text] of log) console.log(`  ${step}：${text}…`)
for (const problem of problems) console.log(`  · ${problem}`)
process.exitCode = problems.length ? 1 : 0
