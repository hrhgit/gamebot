// 支线「一个逃兵该不该回去」（沃与洛德）走一遍：外庭的名册 → 黑松林洼地 → 三种收场。
//
// 这条检查不看规则文件长什么样，只看玩家真走的时候：
//   一、交出去——洛德的人把沃带回外庭，玩家拿到他写的三行字，王后门口那扇门因此打开；
//   二、藏起来——先告诉他城里在找他，八拍之后他自己挪进荆丛，洛德的人扑空；
//   三、不管——把话说到洛德那里、然后不回来，八拍之后人自己出现，手腕上有绳痕。
//
//   node checks/b2-deserter.mjs
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const game = await createGame()
const problems = []
const log = []

const note = (ok, message) => { if (!ok) problems.push(message); return ok }
const choices = state => game.handle({ op: 'choices', state }).choices ?? []
const choose = (state, idOrLabel) => {
  const list = choices(state)
  const choice = list.find(item => item.id === idOrLabel) ?? list.find(item => item.label === idOrLabel)
  if (!choice) throw new Error(`这一屏没有「${idOrLabel}」：${list.map(item => item.label).join(' | ')}`)
  const answer = game.handle({ op: 'choose', state, choice: choice.id })
  if (!answer || answer.error) throw new Error(`${idOrLabel}: ${answer?.error}`)
  return answer
}
const facts = state => game.get(state).facts ?? []
const has = (state, fact) => facts(state).includes(fact)
const at = (state, id) => facts(state).find(fact => fact.startsWith(`at(${id}, `))?.slice(`at(${id}, `.length, -1) ?? null

const teleport = (state, place) => {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  return game.add(fresh)
}

/** 打开一个对象；打不开就返回原状态（有的对象只在特定地方有菜单）。 */
const open = (state, target) => {
  try { return choose(state, `open:${target}`).state } catch (error) { throw new Error(`${target}：${error.message}`) }
}
const back = state => {
  for (let i = 0; i < 4 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}
const wait = state => choose(state, 'wait').state

/** 在离他三步的地方坐下来，直到他信你或者他闭门（闭门之后递木棍——这是另一条开口的路）。 */
const earn_his_trust = state => {
  state = open(state, 'char:deserter')
  const bread = choices(state).find(choice => choice.label === '给东西')
  if (bread) {
    state = choose(state, bread.id).state
    const food = choices(state).find(choice => String(choice.label).includes('黑面包'))
    if (food) state = choose(state, food.id).state
    state = back(state)
    note(has(state, 'fed_the_deserter(player)'), '他没收下那块面包')
  }
  for (let attempt = 0; attempt < 12 && !has(state, 'wals_trusts(player)'); attempt++) {
    state = open(state, 'char:deserter')
    const sit = choices(state).find(choice => choice.label === '在离他三步的地方坐下来')
    if (!sit) break
    state = choose(state, sit.id).state
    state = back(state)
    if (has(state, 'wals_clammed(player)')) {
      state = open(state, 'char:deserter')
      const stick = choices(state).find(choice => choice.label === '递给他一根削好的木棍')
      if (stick) { state = choose(state, stick.id).state; state = back(state) }
    }
  }
  note(has(state, 'wals_trusts(player)'), '怎么也让他开不了口（坐、递木棍都没成）')
  return state
}

const hear_the_roster = state => {
  state = open(state, 'char:watchman')
  const ask = choices(state).find(choice => choice.label === '问老兵念过的那份名册')
  if (ask) { state = choose(state, ask.id).state; state = back(state) }
  if (!has(state, 'heard_of_the_roster(player)')) {
    // 值夜的不在就找队长本人（他对着"林子里那个人的事"也开得出口）
    state = open(state, 'char:captain')
    const roster = choices(state).find(choice => choice.label === '问他名册上被划掉的那一行')
    if (roster) { state = choose(state, roster.id).state; state = back(state) }
  }
  note(has(state, 'heard_of_the_roster(player)') || has(state, 'captain_told_about_the_roster(player)'),
    '没有人把名册第七行的事说出来（洛恩和洛德都没开口）')
  return state
}

const captain_tells = state => {
  state = open(state, 'char:captain')
  const ask = choices(state).find(choice => choice.label === '问他名册上被划掉的那一行')
  if (ask) { state = choose(state, ask.id).state; state = back(state) }
  note(has(state, 'captain_told_about_the_roster(player)'), '洛德没说名册第七行的事')
  return state
}

// ---------- 零、门上的两个条件还在不在 ----------
// 这条线的「连主线」全靠寝宫外往北那道门。它现在认两样东西：本子，或者玩家身上 `queen_lets_you_in`。
// 谁要是改写那道 gate（只留一条、或者换成别的事实），这里先红——不然要等到玩家走进死路才发现。
{
  const { readFileSync } = await import('node:fs')
  const world = JSON.parse(readFileSync(new URL('../data/world/10_locations.json', import.meta.url), 'utf8'))
  const gate = world.locations?.['loc:queen_chamber_door']?.exits?.north?.gate
  const allowed = (gate?.any ?? [gate]).map(one => one?.fact).filter(Boolean)
  note(allowed.includes('holder(item:order_book, player)') || allowed.includes('queen_lets_you_in(player)'),
    `寝宫外往北那道门不再认「本子」或「queen_lets_you_in」了（现在认：${JSON.stringify(gate)}）`)
  note(allowed.includes('queen_lets_you_in(player)'),
    '寝宫外往北那道门不认 queen_lets_you_in 了——队长写的那张字条从此没用')
  console.log(`零、门：认 ${allowed.join(' / ')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 一、交出去 ----------
{
  let state = game.newGame(3)
  state = teleport(state, 'loc:castle_outer')
  state = hear_the_roster(state)
  state = captain_tells(state)
  if (!problems.length) {
    state = teleport(state, 'loc:pinewood_hollow')
    note(at(state, 'char:deserter') === 'loc:pinewood_hollow', '沃不在黑松林洼地')
    state = earn_his_trust(state)
    if (!problems.length) {
      state = teleport(state, 'loc:castle_outer')
      state = open(state, 'char:captain')
      const tell = choices(state).find(choice => choice.label === '说林子里住着一个人')
      note(Boolean(tell), '洛德没有「说林子里住着一个人」这一项')
      if (tell) { state = choose(state, tell.id).state; state = back(state) }
      note(has(state, 'captain_asked_the_question(player)'), '告诉洛德之后他也没问林子里在哪儿')

      state = open(state, 'char:captain')
      const point = choices(state).find(choice => choice.label === '把洼地指给他')
      note(Boolean(point), '洛德没有「把洼地指给他」这一项')
      if (point) { state = choose(state, point.id).state; state = back(state) }
      note(has(state, 'wal_handed_over(player)'), '把洼地指过去之后，世界没记下"交出去了"')
      note(at(state, 'char:deserter') === 'loc:castle_outer', `交出去之后沃不在外庭（现在在 ${at(state, 'char:deserter')}）`)

      // 他欠你一次：请他在门口替你说一句
      state = open(state, 'char:captain')
      const speak = choices(state).find(choice => choice.label === '请他替你在门口说一句话')
      note(Boolean(speak), '交出去之后洛德不肯替你说话（captain_vouches 没落）')
      if (speak) { state = choose(state, speak.id).state; state = back(state) }
      note(has(state, 'holder(item:captain_note, player)'), '洛德写了字，但纸没到玩家手上')

      if (has(state, 'holder(item:captain_note, player)')) {
        state = teleport(state, 'loc:queen_chamber_door')
        state = choose(state, 'open:player').state
        state = choose(state, 'hold:item:captain_note').state
        const hand = choices(state).find(choice => choice.label === '把纸条交给门口那个人')
        note(Boolean(hand), '在寝宫门口没有「把纸条交给门口那个人」这一项')
        if (hand) { state = choose(state, hand.id).state }
        note(has(state, 'queen_lets_you_in(player)'), '纸条交出去，门没开')
      }
    }
  }
  console.log(`一、交出去：${problems.length ? '有问题' : '走通'}——沃在外庭 ${at(state, 'char:deserter')}，` +
    `名册 ${has(state, 'captain_told_about_the_roster(player)') ? '说过' : '没说'}，` +
    `纸条 ${has(state, 'holder(item:captain_note, player)') ? '到手' : '没有'}，` +
    `门 ${has(state, 'queen_lets_you_in(player)') ? '开了' : '没开'}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 二、藏起来 ----------
{
  let state = game.newGame(5)
  state = teleport(state, 'loc:castle_outer')
  state = hear_the_roster(state)
  state = captain_tells(state)
  if (!problems.length) {
    state = teleport(state, 'loc:pinewood_hollow')
    state = earn_his_trust(state)
    if (!problems.length) {
      state = open(state, 'char:deserter')
      const warn = choices(state).find(choice => choice.label === '告诉他城里有人在找他')
      note(Boolean(warn), '他没有「告诉他城里有人在找他」这一项（要先听过洛德开口）')
      if (warn) { state = choose(state, warn.id).state; state = back(state) }
      note(has(state, 'warned_the_deserter(player)'), '说完之后世界没记下"警告过他"')
      // 八拍：他自己挪进荆丛
      for (let beat = 0; beat < 10 && !has(state, 'wal_hidden(player)'); beat++) state = wait(state)
      note(has(state, 'wal_hidden(player)'), '警告过他、也等够了八拍，他并没有挪进荆丛')
      note(at(state, 'char:deserter') !== 'loc:castle_outer', '藏起来之后他人反而在外庭（被带走了）')
    }
  }
  console.log(`二、藏起来：${problems.length ? '有问题' : '走通'}——沃在 ${at(state, 'char:deserter')}，` +
    `藏好了 ${has(state, 'wal_hidden(player)')}，洛德扑空 ${has(state, 'captain_told_you_about_the_empty_search(player)')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 三、不管 ----------
{
  let state = game.newGame(7)
  state = teleport(state, 'loc:castle_outer')
  state = hear_the_roster(state)
  state = captain_tells(state)
  if (!problems.length) {
    state = teleport(state, 'loc:pinewood_hollow')
    state = earn_his_trust(state)
    if (!problems.length) {
      state = teleport(state, 'loc:castle_outer')
      state = open(state, 'char:captain')
      const tell = choices(state).find(choice => choice.label === '说林子里住着一个人')
      if (tell) { state = choose(state, tell.id).state; state = back(state) }
      // 把话说到这儿，然后走开：八拍之后他自己被带回来
      state = teleport(state, 'loc:cathedral_front')
      for (let beat = 0; beat < 12 && !has(state, 'wal_settled(player)'); beat++) state = wait(state)
      note(has(state, 'wal_settled(player)'), '说过有人在林子里、然后不管，八拍之后没有任何事发生')
      note(at(state, 'char:deserter') === 'loc:castle_outer', `不管这一档，人没被带回来（在 ${at(state, 'char:deserter')}）`)
      note(!has(state, 'wal_handed_over(player)'), '不管这一档，世界却记成"玩家交出去的"（不该记在玩家头上）')
    }
  }
  console.log(`三、不管：${problems.length ? '有问题' : '走通'}——沃在 ${at(state, 'char:deserter')}，` +
    `settled ${has(state, 'wal_settled(player)')}，记在玩家头上 ${has(state, 'wal_handed_over(player)')}`)
  log.push(...problems)
}

// ---------- 四、劝他自己回去 ----------
{
  let state = game.newGame(11)
  state = teleport(state, 'loc:castle_outer')
  state = hear_the_roster(state)
  state = captain_tells(state)
  if (!problems.length) {
    note(has(state, 'holder(item:roster_page, player)'), '问了名册，洛德却没把那一页抄件给玩家')
    state = teleport(state, 'loc:pinewood_hollow')
    state = earn_his_trust(state)
    if (!problems.length) {
      state = open(state, 'char:deserter')
      const showPage = choices(state).find(choice => choice.label === '把这一页纸递给他看')
      note(Boolean(showPage), '他信了你，却没有「把这一页纸递给他看」')
      if (showPage) { state = choose(state, showPage.id).state; state = back(state) }
      note(has(state, 'wals_saw_his_name(player)'), '给他看了那一页，他没看自己的名字')
      for (let attempt = 0; attempt < 24 && !has(state, 'wal_went_back(player)'); attempt++) {
        state = open(state, 'char:deserter')
        const urge = choices(state).find(choice => choice.label === '劝他自己回去')
        if (!urge) break
        state = choose(state, urge.id).state
        state = back(state)
        if (at(state, 'char:deserter') === 'loc:castle_outer') break
      }
      note(has(state, 'wal_went_back(player)'), '劝了很多次，他没有自己走回去')
      note(at(state, 'char:deserter') === 'loc:castle_outer', `劝回去之后沃不在外庭（在 ${at(state, 'char:deserter')}）`)
    }
  }
  console.log(`四、劝他自己回去：${problems.length ? '有问题' : '走通'}——沃在 ${at(state, 'char:deserter')}，` +
    `went_back ${has(state, 'wal_went_back(player)')}，玩家头上多记了一次"劝" ${has(state, 'deserter_urged_once(player)')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 五、把他的人指到别处去 ----------
{
  let state = game.newGame(13)
  state = teleport(state, 'loc:castle_outer')
  state = hear_the_roster(state)
  state = captain_tells(state)
  if (!problems.length) {
    state = teleport(state, 'loc:pinewood_hollow')
    state = earn_his_trust(state)
    if (!problems.length) {
      state = teleport(state, 'loc:castle_outer')
      state = open(state, 'char:captain')
      const tell = choices(state).find(choice => choice.label === '说林子里住着一个人')
      if (tell) { state = choose(state, tell.id).state; state = back(state) }
      let led = false
      for (let attempt = 0; attempt < 16 && !led; attempt++) {
        state = open(state, 'char:captain')
        const wrong = choices(state).find(choice => choice.label === '把他的人指到别处去')
        if (!wrong) break
        state = choose(state, wrong.id).state
        state = back(state)
        led = has(state, 'warded_off_the_search(player)')
      }
      note(led, '把洛德的人指到别处去，掷了很多次都没挡住搜林')
      for (let beat = 0; beat < 10; beat++) state = wait(state)
      note(!has(state, 'wal_settled(player)') || at(state, 'char:deserter') !== 'loc:castle_outer',
        '骗过了洛德，八拍之后人还是被带回了外庭')
    }
  }
  console.log(`五、把他的人指到别处去：${problems.length ? '有问题' : '走通'}——沃在 ${at(state, 'char:deserter')}，` +
    `挡住搜林 ${has(state, 'warded_off_the_search(player)')}，洛德起疑 ${has(state, 'captain_suspects(player)')}`)
  log.push(...problems)
}

// ---------- 六、喂过面包就走开 ----------
// 主人这一轮的话：「世界的变化也来自玩家没做什么。」喂过面包再走开是最典型的那一种：
// 玩家给过东西、见过这个人，然后一去不回——世界不能因此停着，也不该在玩家找到他之前就动手。
{
  let state = game.newGame(17)
  state = teleport(state, 'loc:pinewood_hollow')
  state = open(state, 'char:deserter')
  const feed = choices(state).find(choice => choice.label === '把吃的放在他脚边')
  note(Boolean(feed), '站在他跟前没有「把吃的放在他脚边」这一项')
  if (feed) { state = choose(state, feed.id).state; state = back(state) }
  note(has(state, 'fed_the_deserter(player)'), '面包放在他脚边，世界没记下')

  // 走开：到教堂门前站着，二十拍
  state = teleport(state, 'loc:cathedral_front')
  for (let beat = 0; beat < 20; beat++) state = wait(state)
  state = teleport(state, 'loc:pinewood_hollow')
  const moved = at(state, 'char:deserter')
  note(has(state, 'he_closed_up_after_you_left(player)'), '喂过面包、二十拍没回来，世界没记下「他等过又不等了」（世界停着）')
  note(has(state, 'wals_clammed(player)'), '他该戒备起来，可是没有——再见面还给同样的半句话')
  note(moved === 'loc:pinewood_hollow', `他还在洼地才对（现在在 ${moved}）——「没回来」不该把人挪走，那会把正在跑这条线的玩家卡在门外`)
  note(!has(state, 'wal_settled(player)'), '喂过面包就走开，这条线被世界单方面收掉了（玩家回来还能接着走）')
  note(has(state, 'fed_the_deserter(player)'), '前面那块面包的账被抹了')

  // 没喂过的人不该被这样对待：从没接近过他，等二十拍，他还在原地
  let quiet = game.newGame(19)
  quiet = teleport(quiet, 'loc:cathedral_front')
  for (let beat = 0; beat < 20; beat++) quiet = wait(quiet)
  note(at(quiet, 'char:deserter') === 'loc:pinewood_hollow',
    `没跟他说过话的玩家，沃却已经不在洼地了（在 ${at(quiet, 'char:deserter')}）——他该在原地等到有人来`)

  console.log(`六、喂过面包就走开：${problems.length ? '有问题' : '走通'}——二十拍后沃在 ${moved}，` +
    `记下「他等过又不等了」${has(state, 'he_closed_up_after_you_left(player)')}，戒备了 ${has(state, 'wals_clammed(player)')}，没过河拆桥 ${!has(state, 'wal_settled(player)')}`)
  log.push(...problems)
}

// ---------- 七、威胁过他 ----------
// 一个躲了二十一年的人被威胁之后，不该第二天还能坐下来谈心：他闭嘴（wals_clammed），
// 而且把你已经换到手的信任一起拿走——要再谈，得从「递一根削好的木棍」那条路回去。
{
  let state = game.newGame(23)
  let canStick = false
  state = teleport(state, 'loc:pinewood_hollow')
  state = earn_his_trust(state)
  note(has(state, 'wals_trusts(player)'), '（威胁那一格）他本来该先信了你')
  if (has(state, 'wals_trusts(player)')) {
    state = open(state, 'char:deserter')
    const room = choices(state).find(choice => choice.label === '说话')
    if (room) state = choose(state, room.id).state
    const threaten = choices(state).find(choice => choice.label === '威胁')
    note(Boolean(threaten), '说话里没有「威胁」这一项')
    if (threaten) {
      state = choose(state, threaten.id).state
      const fight = choices(state).find(choice => choice.label === '说要跟他动手')
      if (fight) state = choose(state, fight.id).state
      // 「威胁」还有一层「对谁」的空：选完模板不算说出来，得把他的名字挑上。
      for (let depth = 0; depth < 3 && !has(state, 'wals_clammed(player)'); depth++) {
        const next = choices(state).find(choice => !String(choice.id).startsWith('cancel'))
        if (!next || String(next.id).startsWith('t:')) break
        state = choose(state, next.id).state
      }
      state = back(state)
      note(has(state, 'wals_clammed(player)'), '威胁过他，他却没有闭嘴')
      note(!has(state, 'wals_trusts(player)'), '威胁过他，先前换来的信任还在（那威胁就白说了）')
      state = open(state, 'char:deserter')
      const labels = choices(state).map(choice => choice.label)
      canStick = labels.includes('递给他一根削好的木棍')
      note(!labels.includes('叫他先躲一躲'), '威胁过他之后还肯让你安排他躲起来')
      note(canStick, '他不肯再开口了，可没有第二条开口的路（会卡住）')
    }
  }
  console.log(`七、威胁过他：${problems.length ? '有问题' : '走通'}——闭嘴 ${has(state, 'wals_clammed(player)')}，` +
    `信任 ${has(state, 'wals_trusts(player)') ? '还在' : '拿走了'}，还能递木棍 ${canStick}`)
  log.push(...problems)
  problems.length = 0
}// ---------- 八、把荒丘的记数石数给他听 ----------
// 这条线跟荒丘（b6 的「数到二十一」）共用「第三营」：鬼兵数的是埋在荒丘的二十一个，
// 而沃是第三营里跑掉的那一个——他不在石头上。手里有记数石时，他能把这句话说给你听。
{
  let state = game.newGame(29)
  state = teleport(state, 'loc:pinewood_hollow')
  const fresh = game.get(state)
  setValueFact(fresh, 'holder', 'item:tally_stone', PLAYER)
  state = game.add(fresh)
  state = open(state, 'char:deserter')
  const count = choices(state).find(choice => choice.label === '把记数石上的横杠数给他听')
  note(Boolean(count), '手上有记数石，他那儿却没有「把记数石上的横杠数给他听」这一项')
  if (count) {
    state = choose(state, count.id).state
    note(has(state, 'wal_counted_his_company(player)'), '数完记数石，世界没记下这件事')
    state = back(state)
    note(has(state, 'found_his_things(player)') === false, '（不该顺手设别的）')
  }
  // 手里没有石头的时候，这一项不该出现
  let empty = teleport(game.newGame(31), 'loc:pinewood_hollow')
  empty = open(empty, 'char:deserter')
  note(!choices(empty).some(choice => choice.label === '把记数石上的横杠数给他听'),
    '手里没有记数石，也出现了「把记数石上的横杠数给他听」')
  console.log(`八、记数石：${problems.length ? '有问题' : '走通'}——有石头时能数 ${Boolean(count)}，` +
    `数完记下 ${has(state, 'wal_counted_his_company(player)')}`)
  log.push(...problems)
  problems.length = 0
}console.log('')
if (log.length) {
  console.log(`问题 ${log.length} 条：`)
  for (const line of log) console.log(`  · ${line}`)
  process.exitCode = 1
} else {
  console.log('八种走法都走得通：交出去、藏起来、不管、劝他自己回去、把他的人指到别处去、喂过就走开、威胁过他、把记数石数给他听。')
}
