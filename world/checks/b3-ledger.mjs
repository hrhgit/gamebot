// 支线「一页账」走一遍：柳渡的告示 → 老周 → 市集东头的佩尔 → 簿子 → 撕掉的那一页 → 四种收场。
//
// 这条检查不看规则文件长什么样，只看玩家真走的时候：话说不说得出口、东西到不到得了手、
// 每一种收场是不是改到了世界里、之后有没有别人提起。
//
//   node checks/b3-ledger.mjs
import { createGame } from '../engine/game.mjs'
import { PLAYER, addFact, setValueFact } from '../engine/model.mjs'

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

/** 问「怕什么」或「想要什么」：句型 → 这个人 → 菜单里第一个填空（他的怕/想要各只有一两个）。 */
const askWithFirstTerm = (state, shapeId, whoId, whoName) => {
  let current = openTarget(state, whoId)
  let text = current.text
  const talk = take(current.state, byLabel(current.state, '说话'))
  current = talk.state
  text += talk.text
  const askType = take(current, byId(current, 't:ask'))
  current = askType.state
  text += askType.text
  const shape = take(current, byId(current, shapeId))
  current = shape.state
  text += shape.text
  const person = take(current, byLabel(current, whoName))
  current = person.state
  text += person.text
  const list = choices(current)
  const term = list.find(entry => !/取消|不问了/.test(entry.label)) ?? list[0]
  if (!term) {
    problems.push(`问不出「${shapeId}」`)
    return { state: closeMenu(current), text }
  }
  const filled = take(current, term)
  return { state: closeMenu(filled.state), text: text + filled.text }
}

/** 读一样在手上的东西。 */const readHeld = (state, id) => {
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

/** 在市集东头跟罗普讲这块铁的价（旧货摊上的动作，不是铁锭本身上的动作）。 */
const haggle = state => {
  const cleared = closeMenu(state)
  const choice = choices(cleared).find(entry => /讲讲这块铁/.test(entry.label))
  if (!choice) return { state: cleared, text: '' }
  const answer = take(cleared, choice)
  return { state: closeMenu(answer.state), text: answer.text }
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
  check(/埠头/.test(greeting.text) && /东门/.test(greeting.text), `老周没把去城里的路说清（玩家从柳渡一路找不到市集东头）：${greeting.text.slice(-120)}`)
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

  // 第三条入口：问「你想要什么」——走菜单**第一项**（默认问法，不带「王印」两个字）
  let want = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:market_east')
  const asked = askWithFirstTerm(want, 'p:ask.want', 'char:tax_collector', '佩尔')
  want = asked.state
  check(!/一本能对得上的账/.test(asked.text), `默认问法问「想要什么」，听到的是生成的那句、没进账这条线：${asked.text.replace(/\n/g, ' ').slice(-150)}`)
  check(/对过账的纸|田地|归到别人名下/.test(asked.text), `默认问法问「想要什么」，他没把账的事说出来：${asked.text.replace(/\n/g, ' ').slice(-150)}`)
  check(has(want, 'heard_the_tax_ledger_story(player)'), '默认问法问完「想要什么」，账这条线没被打开')
  log.push(['入口·问想要什么（默认项）', asked.text.replace(/\n/g, ' ').slice(-70)])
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

  // 押到开春之后问「怕什么」「想要什么」：这是推不是免，答的话不能还是没账时那一句。
  const delayedFear = askWithFirstTerm(state, 'p:ask.fear', 'char:tax_collector', '佩尔')
  state = delayedFear.state
  check(/还怕|不是免了|推到开春/.test(delayedFear.text), `押到开春之后问「怕什么」，他没说清这是推不是免：${delayedFear.text.replace(/\n/g, ' ').slice(-150)}`)
  check(!/这些田就要归到别人名下/.test(delayedFear.text), `押到开春之后问「怕什么」，他还是那句没对账时的旧话：${delayedFear.text.replace(/\n/g, ' ').slice(-150)}`)
  check(!has(state, 'heard_what_they_fear(char:tax_collector, dread:fields_lost)'), '押到开春之后问「怕什么」，赢的是生成那条（余量不够了）')
  const delayedWant = askWithFirstTerm(state, 'p:ask.want', 'char:tax_collector', '佩尔')
  state = delayedWant.state
  check(!/一本能对得上的账/.test(delayedWant.text), `押到开春之后问「想要什么」，他还在要「一本能对得上的账」：${delayedWant.text.replace(/\n/g, ' ').slice(-150)}`)
  check(/开春/.test(delayedWant.text), `押到开春之后问「想要什么」，他没说开春在等什么：${delayedWant.text.replace(/\n/g, ' ').slice(-150)}`)

  const echo = greet(state, 'char:iron_monger')
  check(/墨/.test(echo.text), `拖到开春之后，罗普没有提这件事：${echo.text.slice(0, 80)}`)
}

// ---------------------------------------------------------------- 拖延（另一条走法）：先议价没成，罗普把铁收起来，还能再议价
{
  let state = teleport(game.handle({ op: 'new', seed: 0 }).state, 'loc:market_east')
  const plan = ['t:ask', 'p:ask.know', '佩尔', '税簿上的窟窿']
  state = say(state, plan, 'char:tax_collector').state
  state = say(state, plan, 'char:tax_collector').state
  state = readHeld(state, 'item:tax_ledger').state
  state = say(state, plan, 'char:tax_collector').state

  const failed = haggle(state)
  state = failed.state
  check(has(state, 'holder(item:iron_ingot, char:iron_monger)'), `议价没成，铁锭该被罗普收起来：${failed.text.slice(0, 100)}`)
  check(!has(state, 'at(item:iron_ingot, loc:market_east)'), '铁锭到了罗普手里，地上却还留着一块')
  check(choices(closeMenu(state)).some(entry => /讲讲这块铁/.test(entry.label)), '铁锭被收起来之后，没有留下再议价的入口')

  const again = haggle(state)
  state = again.state
  check(has(state, 'holder(item:iron_ingot, player)'), `再议价没把铁锭拿回手上：${again.text.slice(0, 100)}`)
  const gift = giveTo(state, 'char:tax_collector', 'item:iron_ingot')
  state = gift.state
  check(has(state, 'tax_ledger_delayed(player)'), `议价失败又重来这一路，铁给了他却没有押到开春：${gift.text.slice(-120)}`)
  log.push(['收场·拖到开春（议价失败再谈）', gift.text.replace(/\n/g, ' ').slice(-80)])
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

  // 账已经定了：再递一块铁，他该推回来，而不是当成“又一条路”收下
  const spare = pickup(state, 'item:iron_ingot')
  state = spare.state
  const tooLate = giveTo(state, 'char:tax_collector', 'item:iron_ingot')
  state = tooLate.state
  check(/用不上|账已经有主/.test(tooLate.text), `保田之后再给他铁，他没有说用不上：${tooLate.text.slice(-100)}`)
  check(has(state, 'holder(item:iron_ingot, player)'), '保田之后再给他铁，铁被收走了（没有退回来）')

  // 保田之后连着打招呼：第一次是那番长话，第二次也不能退回「你交税吗」。
  const keptGreet = greet(state, 'char:tax_collector')
  state = keptGreet.state
  const keptAgain = greet(state, 'char:tax_collector')
  state = keptAgain.state
  check(!/你交税吗/.test(keptAgain.text), `保田之后再打招呼，佩尔退回了「你交税吗」：${keptAgain.text.slice(0, 120)}`)
  check(/押/.test(keptAgain.text), `保田之后的问候没记住账已经押过：${keptAgain.text.slice(0, 120)}`)

  log.push(['收场·保田', press.text.replace(/\n/g, ' ').slice(-80)])

  const echo = greet(state, 'char:iron_monger')
  check(/太阳底下晒|摊/.test(echo.text), `保田之后罗普没提他把簿子摊开晒：${echo.text.slice(0, 80)}`)

  // 主线那边读它（a1 的 rules/branch_ledger_links.json）：总管认得是谁押的印，老周把车拉回院里。
  state = teleport(state, 'loc:castle_hall')
  const stewardEcho = greet(state, 'char:steward')
  state = stewardEcho.state
  check(/押了印|押的印|印是真的/.test(stewardEcho.text), `保田之后总管没认出柳渡的印是谁押的：${stewardEcho.text.slice(0, 120)}`)

  // 账已经有主了：这时候再把簿子交给总管，他不接（四种收场互斥）
  const lateSale = giveTo(state, 'char:steward', 'item:tax_ledger')
  state = lateSale.state
  check(!has(state, 'tax_ledger_sold_the_fields(player)'), `保田之后把簿子交给总管，居然卖成功了：${lateSale.text.slice(-120)}`)
  check(has(state, 'holder(item:tax_ledger, player)'), '他推回来了，簿子却不在玩家手上')
  check(!has(state, 'fields_taken(char:steward)'), '账已经押过了，总管的名下却多了一笔田')
  check(/做不成名义|抢/.test(lateSale.text), `账已经有主了，总管该说清为什么不接：${lateSale.text.slice(-140)}`)

  state = teleport(state, 'loc:village_road_north')
  const zhouEcho = greet(state, 'char:leaving_man')
  state = zhouEcho.state
  check(/不走了/.test(zhouEcho.text), `保田之后老周没有把车拉回来：${zhouEcho.text.slice(0, 100)}`)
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
  check(/镇纸|今晚就写|门房/.test(sold.text), `卖田当场没有落点（只有一句「我记下了」）：${sold.text.slice(-160)}`)
  log.push(['收场·卖田', sold.text.replace(/\n/g, ' ').slice(-80)])

  // 卖田之后再去打招呼：第一次是那番长话，第二次不能退回「你交税吗」。
  state = teleport(state, 'loc:market_east')
  const firstGreet = greet(state, 'char:tax_collector')
  state = firstGreet.state
  check(/本子给他了|我把我的本子给他了/.test(firstGreet.text), `卖田之后佩尔没提簿子已经交出去：${firstGreet.text.slice(0, 120)}`)
  const secondGreet = greet(state, 'char:tax_collector')
  state = secondGreet.state
  check(!/你交税吗/.test(secondGreet.text), `卖田之后再打招呼，佩尔退回了「你交税吗」：${secondGreet.text.slice(0, 120)}`)
  check(/本子给他了|大厅/.test(secondGreet.text), `卖田之后的问候没有记住账已经交出去：${secondGreet.text.slice(0, 120)}`)

  state = teleport(state, 'loc:village_road_fork')
  const echo = greet(state, 'char:child_ti')
  check(/绳子|量/.test(echo.text), `卖了田之后，小蒂没有提有人来量地：${echo.text.slice(0, 80)}`)

  // 主线那边读它：总管把柳渡的田当成已经到手的账（a1 的 branch_ledger_links.json）。
  state = teleport(state, 'loc:castle_hall')
  const stewardEcho = greet(state, 'char:steward')
  state = stewardEcho.state
  check(/记在我名下/.test(stewardEcho.text), `卖了田，总管没有把柳渡的田记到自己名下：${stewardEcho.text.slice(0, 120)}`)
}

// ---------------------------------------------------------------- 总管被架空（b7 的空仓线揭发之后）：簿子他不接
{
  let state = reachThePage(3)
  state = teleport(state, 'loc:castle_hall')
  // `steward_lost_the_hall` 由 b7 的 `rules/branch_granary.json` 两种揭发收场落下来，这里直接摆上。
  const fresh = game.get(state)
  addFact(fresh, 'steward_lost_the_hall(char:steward)')
  fresh.ui = { mode: 'walk' }
  state = game.add(fresh)

  const late = giveTo(state, 'char:steward', 'item:tax_ledger')
  state = late.state
  check(!has(state, 'tax_ledger_sold_the_fields(player)'), `总管被架空之后，居然还是把柳渡的田卖了：${late.text.slice(-140)}`)
  check(!has(state, 'fields_taken(char:steward)'), '总管被架空，田却记到了他名下')
  check(has(state, 'holder(item:tax_ledger, player)'), '他不接，簿子却不在玩家手上')
  check(/没人认|没有那枚印|不由我说/.test(late.text), `被架空之后该说清为什么写不了：${late.text.slice(-160)}`)
  check(/市集东头|收账的/.test(late.text), `他推回来，却没指回还开着的那两条路：${late.text.slice(-160)}`)
  log.push(['关口·总管被架空', late.text.replace(/\n/g, ' ').slice(-80)])
}

// ---------------------------------------------------------------- 问「你怕什么」「你想要什么」：账定了之后不能还答旧词
{

  // ① 还没走到任何收场：他说的仍是原来那句（入口处的铺垫不能被改掉）
  const fresh = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:market_east')
  const before = askWithFirstTerm(fresh, 'p:ask.fear', 'char:tax_collector', '佩尔')
  check(/开春/.test(before.text) && /归到别人名下/.test(before.text), `还没走到收场时问「怕什么」，他说错了：${before.text.replace(/\n/g, ' ').slice(0, 160)}`)

  // ② 保田之后：不再怕田归别人；第二次问走短答，不退回旧词
  let state = reachThePage(3)
  state = teleport(state, 'loc:night_room')
  state = pickup(state, 'item:royal_seal').state
  state = teleport(state, 'loc:market_east')
  state = giveTo(state, 'char:tax_collector', 'item:royal_seal').state
  check(has(state, 'tax_ledger_kept_the_fields(player)'), '这一段没走到保田')

  const fear1 = askWithFirstTerm(state, 'p:ask.fear', 'char:tax_collector', '佩尔')
  state = fear1.state
  check(!/归到别人名下/.test(fear1.text), `保田之后他还在怕田归到别人名下：${fear1.text.replace(/\n/g, ' ').slice(0, 160)}`)
  check(/不怕了|怕的是别的/.test(fear1.text), `保田之后问「怕什么」，他该说清现在怕的是什么：${fear1.text.replace(/\n/g, ' ').slice(0, 160)}`)
  const fear2 = askWithFirstTerm(state, 'p:ask.fear', 'char:tax_collector', '佩尔')
  state = fear2.state
  check(/不问了|印在那儿/.test(fear2.text), `第二次问「怕什么」没有走短答：${fear2.text.replace(/\n/g, ' ').slice(0, 140)}`)

  const want1 = askWithFirstTerm(state, 'p:ask.want', 'char:tax_collector', '佩尔')
  state = want1.state
  check(!/一本能对得上的账/.test(want1.text), `保田之后问「想要什么」，他还在要一本对得上的账：${want1.text.replace(/\n/g, ' ').slice(0, 160)}`)
  check(/新簿子|对上了/.test(want1.text), `保田之后问「想要什么」，他没说出换了什么：${want1.text.replace(/\n/g, ' ').slice(0, 160)}`)
  check(!has(state, 'heard_what_they_fear(char:tax_collector, dread:fields_lost)'), '保田之后问「怕什么」，赢的是生成那条（余量不够了）')
  log.push(['保田之后·问怕什么/想要什么', fear1.text.replace(/\n/g, ' ').slice(-70)])

  // ③ 卖田之后：想要的不是「一本对得上的账」，而是原来那本；怕的也不是「田归别人」
  let sold = reachThePage(3)
  sold = teleport(sold, 'loc:castle_hall')
  sold = giveTo(sold, 'char:steward', 'item:tax_ledger').state
  check(has(sold, 'tax_ledger_sold_the_fields(player)'), '这一段没走到卖田')
  sold = teleport(sold, 'loc:market_east')
  const soldWant = askWithFirstTerm(sold, 'p:ask.want', 'char:tax_collector', '佩尔')
  sold = soldWant.state
  check(/原来那本|原来/.test(soldWant.text), `卖田之后问「想要什么」，他没说想要原来那本：${soldWant.text.replace(/\n/g, ' ').slice(0, 160)}`)
  const soldFear = askWithFirstTerm(sold, 'p:ask.fear', 'char:tax_collector', '佩尔')
  sold = soldFear.state
  check(!/这些田就要归到别人名下/.test(soldFear.text), `卖田之后他还在怕田要归别人（已经归了）：${soldFear.text.replace(/\n/g, ' ').slice(0, 160)}`)
  check(/已经发生|归到总管名下/.test(soldFear.text), `卖田之后问「怕什么」，他没承认那件事已经发生：${soldFear.text.replace(/\n/g, ' ').slice(0, 160)}`)
  check(!has(sold, 'heard_what_they_fear(char:tax_collector, dread:fields_lost)'), '卖田之后问「怕什么」，赢的是生成那条（余量不够了）')
  log.push(['卖田之后·问想要什么', soldWant.text.replace(/\n/g, ' ').slice(-70)])
}

// ---------------------------------------------------------------- 打量他：簿子不在他手上时，「把簿子往怀里抱紧」是假的
{
  const look = (state, whoId) => {
    const opened = openTarget(state, whoId)
    const seen = take(opened.state, byLabel(opened.state, '打量'))
    return { state: seen.state, text: opened.text + seen.text }
  }

  // ① 簿子在玩家手上（第二次问完就交出来了）
  const held = reachThePage(3)
  check(has(held, 'holder(item:tax_ledger, player)'), '这一段簿子该在玩家手上')
  const onHands = look(held, 'char:tax_collector')
  check(!/往怀里抱紧/.test(onHands.text), `簿子在玩家手上，打量佩尔时他还抱着簿子：${onHands.text.replace(/\n/g, ' ').slice(-130)}`)
  check(/你翻吧|页边脆/.test(onHands.text), `簿子在玩家手上，打量佩尔时没说清他的手是空的：${onHands.text.replace(/\n/g, ' ').slice(-130)}`)

  // ② 卖田之后（簿子在总管那儿）——**先看一眼再卖**：大多数人会先打量再谈，
  //    以前的写法共用 hands_told 锁，先看过一眼的人卖完之后就再也没有新东西可看了。
  let sold = reachThePage(3)
  sold = look(sold, 'char:tax_collector').state
  sold = teleport(sold, 'loc:castle_hall')
  sold = giveTo(sold, 'char:steward', 'item:tax_ledger').state
  sold = teleport(sold, 'loc:market_east')
  const afterSale = look(sold, 'char:tax_collector')
  check(!/往怀里抱紧/.test(afterSale.text), `卖田之后打量佩尔，他还抱着簿子：${afterSale.text.replace(/\n/g, ' ').slice(-130)}`)
  check(/抄来的|手里空着/.test(afterSale.text), `卖田之前看过一眼的人，卖完之后再看他没有新东西了：${afterSale.text.replace(/\n/g, ' ').slice(-130)}`)

  // ③ 收手之后（簿子包在脚边的布里）——同样先看一眼再让世界走
  let gone = reachThePage(3)
  gone = look(gone, 'char:tax_collector').state
  gone = teleport(gone, 'loc:village_road_north')
  const skipped = game.get(gone)
  skipped.step = 5 * 24 - 8 + 20
  skipped.ui = { mode: 'walk' }
  gone = game.add(skipped)
  gone = take(gone, byId(gone, 'wait')).state
  gone = take(gone, byId(gone, 'wait')).state
  check(has(gone, 'tax_ledger_abandoned(player)'), '③ 这一段没走到「他收手」')
  gone = teleport(gone, 'loc:market_east')
  const afterWrap = look(gone, 'char:tax_collector')
  check(!/往怀里抱紧/.test(afterWrap.text), `收手之后打量佩尔，他还抱着簿子：${afterWrap.text.replace(/\n/g, ' ').slice(-130)}`)
  check(/布包|膝盖/.test(afterWrap.text), `收手之后打量佩尔，他没说清簿子去了哪儿：${afterWrap.text.replace(/\n/g, ' ').slice(-130)}`)
  log.push(['回声·打量他的手', afterSale.text.replace(/\n/g, ' ').slice(-70)])
}

// ---------------------------------------------------------------- 广场·北：摊子底下那张税单（读过簿子才认得那个划法）
{
  let state = reachThePage(3)
  state = teleport(state, 'loc:square_north')
  const opened = openTarget(state, 'item:stall_table')
  state = opened.state
  const look = take(state, byLabel(state, '打量'))
  state = look.state
  check(/本年已纳/.test(look.text), `摊子上那张纸没露出来：${look.text.slice(-100)}`)
  check(/三道/.test(look.text) && /簿子/.test(look.text), `读过簿子之后打量那张税单，没认出是谁的记数划法：${look.text.slice(-140)}`)
  check(has(state, 'tax_ledger_saw_the_tally_elsewhere(player)'), '认出了划法，却没留下记录')

  // 没读过簿子的人只看见一张税单，不该提前认出那是佩尔的手。
  let fresh = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:square_north')
  const freshOpen = openTarget(fresh, 'item:stall_table')
  const freshLook = take(freshOpen.state, byLabel(freshOpen.state, '打量'))
  check(/本年已纳/.test(freshLook.text), '没读过簿子的人也该看得见那张税单')
  check(!/簿子|佩尔/.test(freshLook.text), `没读过簿子的人不该认出那是佩尔的手：${freshLook.text.slice(-120)}`)
  check(!has(freshLook.state, 'tax_ledger_saw_the_tally_elsewhere(player)'), '没读过簿子却记下了「认出划法」')
  log.push(['回声·广场北', freshLook.text.replace(/\n/g, ' ').slice(-70)])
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

  // 收手之后问「怕什么」「想要什么」：人不收账了，答的话要跟着变
  const goneFear = askWithFirstTerm(state, 'p:ask.fear', 'char:tax_collector', '佩尔')
  state = goneFear.state
  check(!/这些田就要归到别人名下/.test(goneFear.text), `收手之后问「怕什么」，他还是那句没对账时的旧话：${goneFear.text.replace(/\n/g, ' ').slice(-150)}`)
  check(/不收了|明年/.test(goneFear.text), `收手之后问「怕什么」，他没说清今年的打算：${goneFear.text.replace(/\n/g, ' ').slice(-150)}`)
  check(!has(state, 'heard_what_they_fear(char:tax_collector, dread:fields_lost)'), '收手之后问「怕什么」，赢的是生成那条（余量不够了）')
  const goneWant = askWithFirstTerm(state, 'p:ask.want', 'char:tax_collector', '佩尔')
  check(!/一本能对得上的账/.test(goneWant.text), `收手之后问「想要什么」，他还在要「一本能对得上的账」：${goneWant.text.replace(/\n/g, ' ').slice(-150)}`)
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

// ---------------------------------------------------------------- 账定了之后再递东西：推回来，别收走
{
  let state = reachThePage(3)
  const fresh = game.get(state)
  fresh.step = 6 * 24
  fresh.ui = { mode: 'walk' }
  state = game.add(fresh)
  state = take(state, byId(state, 'wait')).state
  check(has(state, 'tax_ledger_abandoned(player)'), '这一段没走到收手')

  const iron = pickup(state, 'item:iron_ingot')
  state = iron.state
  const ironGift = giveTo(state, 'char:tax_collector', 'item:iron_ingot')
  state = ironGift.state
  check(/用不上|账已经有主/.test(ironGift.text), `收手之后给他铁，他没有说账已经定了：${ironGift.text.slice(-100)}`)
  check(has(state, 'holder(item:iron_ingot, player)'), '收手之后给他铁，铁被他收走了（没有退回来）')
  check(!has(state, 'tax_ledger_delayed(player)'), '收手之后给他铁，居然押到了开春')

  state = teleport(state, 'loc:night_room')
  state = pickup(state, 'item:royal_seal').state
  state = teleport(state, 'loc:market_east')
  const sealGift = giveTo(state, 'char:tax_collector', 'item:royal_seal')
  state = sealGift.state
  check(has(state, 'holder(item:royal_seal, player)'), '收手之后给他印，印被收走了（主线还要用它）')
  check(!has(state, 'tax_ledger_kept_the_fields(player)'), '收手之后给他印，田却保住了')
  log.push(['关账之后·递东西', sealGift.text.replace(/\n/g, ' ').slice(-80)])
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
  check(/佩尔记的是人/.test(text), `罗普认那张纸时没有把佩尔那一份证词分开：${text.slice(-120)}`)
  check((text.match(/不是我们的/g) ?? []).length === 1, `同一屏里有两句「不是我们的」，分不清是谁说的：${text.slice(-120)}`)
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
// ---------------------------------------------------------------- 回访一致性（r5：I901b5c30 / I152e71d9 / Ie07c2d43 / I95dc78af / Ieae28819）
{
  const askKnow = state => say(state, ['t:ask', 'p:ask.know', '佩尔', '税簿上的窟窿'], 'char:tax_collector')
  const holders = state => facts(state).filter(f => f.startsWith('holder(item:tax_ledger'))
  const expectHolder = (state, who, label) => {
    const list = holders(state)
    check(list.length === 1, label + '：簿子的持有人有 ' + list.length + ' 个（' + list.join(' / ') + '），应当只有一个')
    check(list.includes('holder(item:tax_ledger, ' + who + ')'), label + '：簿子该在 ' + who + ' 手上，实际 ' + (list.join(' / ') || '无人持有'))
  }
  const replyOf = t => (t.split('你问佩尔：')[1] ?? t).trim()

  // ① 保田：簿子在玩家手里（他在簿子上押印，没有收走）；田没被拿走
  let kept = reachThePage(3)
  kept = teleport(kept, 'loc:night_room')
  kept = pickup(kept, 'item:royal_seal').state
  kept = teleport(kept, 'loc:market_east')
  kept = giveTo(kept, 'char:tax_collector', 'item:royal_seal').state
  expectHolder(kept, 'player', '保田之后')
  check(!has(kept, 'fields_taken(char:steward)'), '保田之后田却记到了总管名下')
  const keptA = askKnow(kept)
  kept = keptA.state
  check(/自己翻|你那本|你手里/.test(keptA.text), '保田之后问账，他没说簿子在玩家手里：' + keptA.text.replace(/\n/g, ' ').slice(-120))
  check(!/在我这儿/.test(keptA.text), '保田之后问账，他说簿子在他这儿（簿子其实在玩家手上）：' + keptA.text.replace(/\n/g, ' ').slice(-120))
  const keptB = askKnow(kept)
  check(replyOf(keptA.text) !== replyOf(keptB.text), '保田之后连问两次账，第二遍把第一遍的话原样念了一遍')
  check(replyOf(keptB.text).length < replyOf(keptA.text).length, '保田之后第二遍问账没有变短')

  // ② 卖田：簿子在总管手里；「缺的那页」不是他拿着的
  let sold = reachThePage(3)
  sold = teleport(sold, 'loc:castle_hall')
  const soldGive = giveTo(sold, 'char:steward', 'item:tax_ledger')
  sold = soldGive.state
  expectHolder(sold, 'char:steward', '卖田之后')
  check(has(sold, 'fields_taken(char:steward)'), '卖田之后田没有记到总管名下')
  check(!/缺的那页在我这儿/.test(soldGive.text), '卖田时总管说「缺的那页在我这儿」——那页是佩尔撕的：' + soldGive.text.replace(/\n/g, ' ').slice(-120))
  check(/发下去/.test(soldGive.text), '卖田时总管没说清那页的来处：' + soldGive.text.replace(/\n/g, ' ').slice(-120))
  sold = teleport(sold, 'loc:market_east')
  const soldA = askKnow(sold)
  check(/总管/.test(soldA.text), '卖田之后问账，他没说簿子在总管那儿：' + soldA.text.replace(/\n/g, ' ').slice(-120))

  // ③ 押到开春：簿子在玩家手里（他照着抄，抄完推回来）；问账不能掉回「我不知道」
  let delayed = reachThePage(3)
  delayed = pickup(delayed, 'item:iron_ingot').state
  delayed = giveTo(delayed, 'char:tax_collector', 'item:iron_ingot').state
  expectHolder(delayed, 'player', '押到开春之后')
  check(!has(delayed, 'fields_taken(char:steward)'), '押到开春之后田却记到了总管名下')
  const delayedA = askKnow(delayed)
  delayed = delayedA.state
  check(!/我不知道税簿上的窟窿/.test(delayedA.text), '押到开春之后问账，他退回「我不知道税簿上的窟窿」：' + delayedA.text.replace(/\n/g, ' ').slice(-140))
  check(/抄|开春/.test(delayedA.text), '押到开春之后问账，他没说清押的是哪一本：' + delayedA.text.replace(/\n/g, ' ').slice(-140))
  const delayedB = askKnow(delayed)
  check(replyOf(delayedA.text) !== replyOf(delayedB.text), '押到开春之后连问两次账，第二遍原样重复')

  // ④ 收手：田已经归了人（同一个事实）
  let gone = reachThePage(3)
  gone = teleport(gone, 'loc:village_road_north')
  const skip = game.get(gone)
  skip.step = 5 * 24 - 8 + 20
  skip.ui = { mode: 'walk' }
  gone = game.add(skip)
  gone = take(gone, byId(gone, 'wait')).state
  gone = take(gone, byId(gone, 'wait')).state
  check(has(gone, 'tax_ledger_abandoned(player)'), '④ 这一段没走到收手')
  expectHolder(gone, 'player', '收手之后')
  check(has(gone, 'fields_taken(char:steward)'), '收手之后田的事没有下文')
  gone = teleport(gone, 'loc:market_east')
  const goneA = askKnow(gone)
  check(/田已经归了人|总管的地/.test(goneA.text), '收手之后问账，他没说清田已经归了人：' + goneA.text.replace(/\n/g, ' ').slice(-140))
  check(!/开春自然有人来量/.test(goneA.text), '收手之后问账，他把已经归人的田说成「开春才量」：' + goneA.text.replace(/\n/g, ' ').slice(-140))

  // ⑤ 王印条子：读完之后再跟佩尔打招呼，他说清这纸不是凭据
  let note = teleport(game.handle({ op: 'new', seed: 3 }).state, 'loc:market_east')
  const opened = openTarget(note, 'item:sealed_note')
  note = opened.state
  const read = take(note, choices(note).find(entry => /读上面的字|读/.test(entry.label) && !/打量/.test(entry.label)))
  note = read.state
  const judged = greet(note, 'char:tax_collector')
  note = judged.state
  check(/不顶事|没写一句|不是凭据/.test(judged.text), '读过王印条子之后跟佩尔打招呼，他没说清这不是凭据：' + judged.text.replace(/\n/g, ' ').slice(-150))
  check(/本子|对过/.test(judged.text), '他没把玩家引向真正能办事的那本簿子：' + judged.text.replace(/\n/g, ' ').slice(-150))
}
console.log(`支线「一页账」：${log.length} 个场景走过，${problems.length} 个问题。`)
for (const [step, text] of log) console.log(`  ${step}：${text}…`)
for (const problem of problems) console.log(`  · ${problem}`)
process.exitCode = problems.length ? 1 : 0
