// 支线「一个逃兵该不该回去」（沃与洛德）走一遍：外庭的名册 → 黑松林洼地 → 八种走法 + 四项字和门。
//
// 这条检查不看规则文件长什么样，只看玩家真走的时候：
//   零、门——王后寝宫的门只认两样东西（王命 / 她放你进去），我这张字条必须变成后者；
//   一、交出去——洛德的人把沃带回外庭，玩家拿到他写的三行字，王后门口那扇门因此打开；
//   二、藏起来——先告诉他城里在找他，八拍之后他自己挪进荆丛，洛德的人扑空（藏好之后他有一句自己说的话）；
//   三、不管——把话说到洛德那里、然后不回来，八拍之后人自己出现，手腕上有绳痕；
//   四、劝他自己回去——把名册那一页给他看、再劝他，他自己走回外庭（**洛德会说他不知道该把这一行记成什么**）；
//   五、把他的人指到别处去——骗过搜林，洛德起疑；
//   六、喂过面包就走开——他等过又不等了，从此闭嘴，但没跟你断绝；
//   七、骂过他——他闭嘴，且把已经到手的信任拿走；
//   八、记数石——手里有荒丘那块石头时，他能把「二十一」和「我算死了」连起来。
// 另外四项盯的是"字和门"：九、人走了地方的字不跟着；十、同一个问题问第二遍会有变化；十一、王后认得名册那一页（而且她说"递回来"，纸就得真回来）；\n// 十二、他还不信你时也能把那一页按到他面前（审查 r2：按说明的顺序走会卡住）+ 他挪走之后洼地留得下痕。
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
const openAt = (state, target) => {
  for (let level = 0; level < 6 && choices(state).some(choice => choice.id === 'cancel'); level++) {
    state = choose(state, 'cancel').state
  }
  return open(state, target)
}
const open = (state, target) => {
  try { return choose(state, `open:${target}`).state } catch (error) { throw new Error(`${target}：${error.message}`) }
}
const back = state => {
  for (let i = 0; i < 4 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}
const wait = state => {
  // 等一拍是"站在一个地方"的动作：先把挂着的菜单退干净（不然没有 wait 这一项）
  for (let level = 0; level < 6 && choices(state).some(choice => choice.id === 'cancel'); level++) {
    state = choose(state, 'cancel').state
  }
  return choose(state, 'wait').state
}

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
  const ask = choices(state).find(choice => choice.label === '「你在这儿站了多久了？」')
  if (ask) { state = choose(state, ask.id).state; state = back(state) }
  if (!has(state, 'heard_of_the_roster(player)')) {
    // 值夜的不在就找队长本人（他对着"林子里那个人的事"也开得出口）
    state = openAt(state, 'char:captain')
    const roster = choices(state).find(choice => choice.label === '「他们在念什么？」')
    if (roster) { state = choose(state, roster.id).state; state = back(state) }
  }
  note(has(state, 'heard_of_the_roster(player)') || has(state, 'captain_told_about_the_roster(player)'),
    '没有人把名册第七行的事说出来（洛恩和洛德都没开口）')
  return state
}

const captain_tells = state => {
  state = openAt(state, 'char:captain')
  const ask = choices(state).find(choice => choice.label === '「他们在念什么？」')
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
      state = openAt(state, 'char:captain')
      const tell = choices(state).find(choice => choice.label === '说林子里住着一个人')
      note(Boolean(tell), '洛德没有「说林子里住着一个人」这一项')
      if (tell) { state = choose(state, tell.id).state; state = back(state) }
      note(has(state, 'captain_asked_the_question(player)'), '告诉洛德之后他也没问林子里在哪儿')

      // 说完之后先退干净（否则还挂在他的菜单里，再 open 会报"这一屏没有 open"）
      for (let level = 0; level < 6 && choices(state).some(choice => choice.id === 'cancel'); level++) {
        state = choose(state, 'cancel').state
      }
      state = openAt(state, 'char:captain')
      const point = choices(state).find(choice => choice.label === '把洼地指给他')
      note(Boolean(point), '洛德没有「把洼地指给他」这一项')
      if (point) { state = choose(state, point.id).state; state = back(state) }
      note(has(state, 'wal_handed_over(player)'), '把洼地指过去之后，世界没记下"交出去了"')
      note(at(state, 'char:deserter') === 'loc:castle_outer', `交出去之后沃不在外庭（现在在 ${at(state, 'char:deserter')}）`)

      // 他欠你一次：请他在门口替你说一句
      state = openAt(state, 'char:captain')
      const speak = choices(state).find(choice => String(choice.label).startsWith('请他写一张字条'))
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

      // 藏好之后再跟他打招呼：得有一句属于这个新地方的话，不能退回通用的「（他抬头看了一眼）」
      {
        let talkState = teleport(back(state), 'loc:pinewood_thicket')
        talkState = open(talkState, 'char:deserter')
        const room = choices(talkState).find(choice => choice.label === '说话')
        if (room) talkState = choose(talkState, room.id).state
        const hello = choices(talkState).find(choice => choice.label === '打招呼')
        if (hello) talkState = choose(talkState, hello.id).state
        let said = ''
        for (let depth = 0; depth < 3 && !said; depth++) {
          const next = choices(talkState).find(choice => !String(choice.id).startsWith('cancel'))
          if (!next || String(next.id).startsWith('t:')) break
          const answer = choose(talkState, next.id)
          talkState = answer.state
          if (answer.replies?.length) said = JSON.stringify(answer.replies) + (answer.text ?? '')
        }
        note(/水声|碗/.test(said), '藏起来之后跟他打招呼，他还是那句通用的「（他抬头看了一眼）」（这一档没有自己的话）')
        // 按钮上的字是一句承诺：他已经挪走了，「叫他先躲一躲」就不能还挂着——
        // 按下去等于让他再挪一次，那是一段已经不成立的场面。
        note(!choices(talkState).some(choice => choice.label === '叫他先躲一躲'),
          '他已经藏好了，菜单里还挂着「叫他先躲一躲」')
      }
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
      state = openAt(state, 'char:captain')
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
  // r5（Ia50337a9）：他是被洛德的人找到的——玩家回到外庭要看得出这一点，
  // 回到洼地要看得出「被翻过、被带走」，不能和「他自己搬走」混成一行。
  {
    const yard = choose(teleport(state, 'loc:castle_hall'), 'move:south')
    const yardText = [String(yard.text ?? ''), ...(yard.replies ?? []).map(one => JSON.stringify(one))].join(' ')
    note(/绳|两个人/.test(yardText), `（三）人被找到之后回外庭，看不出是被押回来的：${yardText.slice(0, 80)}`)
    const hollow = choose(teleport(yard.state, 'loc:pinewood_trail'), 'move:south')
    const hollowText = [String(hollow.text ?? ''), ...(hollow.replies ?? []).map(one => JSON.stringify(one))].join(' ')
    note(/三双脚印/.test(hollowText), `（三）人被找到之后回洼地，看不出这里被翻过、人被带走了：${hollowText.slice(0, 80)}`)
    note(!/往东/.test(hollowText), '（三）洼地的字和「他自己搬走」那一档混了')
    state = hollow.state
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
        const urge = choices(state).find(choice => String(choice.label).startsWith('「你那一行'))
        if (!urge) break
        state = choose(state, urge.id).state
        state = back(state)
        if (at(state, 'char:deserter') === 'loc:castle_outer') break
      }
      note(has(state, 'wal_went_back(player)'), '劝了很多次，他没有自己走回去')
      note(at(state, 'char:deserter') === 'loc:castle_outer', `劝回去之后沃不在外庭（在 ${at(state, 'char:deserter')}）`)

      // 这一档的收场落在**队长**身上：他自己走进来的人，洛德不知道该把这一行记成什么。
      state = back(state)
      state = teleport(state, 'loc:castle_outer')
      state = openAt(state, 'char:captain')
      const talk = choices(state).find(choice => choice.label === '说话')
      if (talk) state = choose(state, talk.id).state
      const greet = choices(state).find(choice => choice.label === '打招呼')
      if (greet) state = choose(state, greet.id).state
      // 「打招呼」还有两层空（哪种说法 → 什么地方）：**一直填到有回话为止**，
      // 中途停手等于没把这句话说出来（这一格以前骗过我一次）。
      let said = ''
      for (let depth = 0; depth < 3 && !said; depth++) {
        const next = choices(state).find(choice => !String(choice.id).startsWith('cancel'))
        if (!next || String(next.id).startsWith('t:')) break
        const answer = choose(state, next.id)
        state = answer.state
        if (answer.replies?.length) said = JSON.stringify(answer.replies) + (answer.text ?? '')
      }
      note(/归营|自己走进来/.test(said), '沃自己走回来之后，洛德对这件事一句话都没有（这一档没有收场）')

      // ④ 这条路原来拿不到字条：门只认王命或王后放行，所以它必须也能弄到一张字条
      state = openAt(state, 'char:captain')
      const vouch = choices(state).find(choice => String(choice.label).startsWith('请他为走回来的那个人'))
      note(Boolean(vouch), '④ 这条路走到头，洛德那儿没有「请他在门口替这个人写一行字」（到门口就只剩求王后一条路）')
      if (vouch) {
        state = choose(state, vouch.id).state
        note(has(state, 'holder(item:captain_note, player)'), '④ 请洛德写字，纸没到玩家手上')
        state = back(state)
      }

      // 他临走托付「替我盖上一块石头」：洼地得有这一手
      state = teleport(state, 'loc:pinewood_hollow')
      const bowl = choices(state).find(choice => choice.label === '掀开石头，把那只碗拿出来')
      note(Boolean(bowl), '他托付了「替我盖上一块石头」，洼地却没有「掀开石头，把那只碗拿出来」')
      if (bowl) {
        state = choose(state, bowl.id).state
        note(has(state, 'covered_the_bowl(player)'), '压了石头，世界没记下')
      }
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
      state = openAt(state, 'char:captain')
      const tell = choices(state).find(choice => choice.label === '说林子里住着一个人')
      if (tell) { state = choose(state, tell.id).state; state = back(state) }
      let led = false
      for (let attempt = 0; attempt < 16 && !led; attempt++) {
        state = openAt(state, 'char:captain')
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
  const feed = choices(state).find(choice => choice.label === '把吃的放在他脚边，不看他')
  note(Boolean(feed), '站在他跟前没有「把吃的放在他脚边，不看他」这一项')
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

// ---------- 七、骂过他 ----------
// 一个躲了二十一年的人被骂之后，不该第二天还能坐下来谈心：他闭嘴（wals_clammed），
// 而且把你已经换到手的信任一起拿走——要再谈，得从「递一根削好的木棍」那条路回去。
{
  let state = game.newGame(23)
  let canStick = false
  state = teleport(state, 'loc:pinewood_hollow')
  // 不走「喂面包 → 坐下来」，直接把信任摆出来：这一格要测的是「威胁把信任拿走」。
  // 而且**面包得留在手上**——a1 的语法现在要求每种句型至少给得出三句，空手站在洼地时
  // 「威胁」会凑不满三句、整个句型不出现（这是它的设计，我按它的规矩摆局面）。
  const trustFresh = game.get(state)
  trustFresh.facts.push('wals_trusts(player)')
  state = game.add(trustFresh)
  note(has(state, 'wals_trusts(player)'), '（骂人那一格）他本来该先信了你')
  if (has(state, 'wals_trusts(player)')) {
    state = open(state, 'char:deserter')
    const room = choices(state).find(choice => choice.label === '说话')
    if (room) state = choose(state, room.id).state
    // 用「骂他」而不是「威胁」：a1 的语法现在要求每种句型都摆得出至少三句，
    // 而洼地这一格没有门、也没有地上的东西，「威胁」凑不满三句就整项不出现。
    // 骂他一样是**对他这个人下手**——这一格要测的是「你伤了他，信任就没了」。
    const insult = choices(state).find(choice => choice.label === '骂他')
    note(Boolean(insult), '说话里没有「骂他」这一项')
    if (insult) {
      state = choose(state, insult.id).state
      const jab = choices(state).find(choice => choice.label === '戳他怕的事')
      if (jab) state = choose(state, jab.id).state
      // 骂人的句子里还有一层空（骂他什么）：选完模板不算说出来，得把那个空填上。
      for (let depth = 0; depth < 3 && !has(state, 'wals_clammed(player)'); depth++) {
        const next = choices(state).find(choice => !String(choice.id).startsWith('cancel'))
        if (!next || String(next.id).startsWith('t:')) break
        state = choose(state, next.id).state
      }
      state = back(state)
      note(has(state, 'wals_clammed(player)'), '骂过他，他却没有闭嘴')
      note(!has(state, 'wals_trusts(player)'), '骂过他，先前换来的信任还在（那这句话就白说了）')
      state = open(state, 'char:deserter')
      const labels = choices(state).map(choice => choice.label)
      canStick = labels.includes('递给他一根削好的木棍')
      note(!labels.includes('叫他先躲一躲'), '骂过他之后还肯让你安排他躲起来')
      note(canStick, '他不肯再开口了，可没有第二条开口的路（会卡住）')
    }
  }
  console.log(`七、骂过他：${problems.length ? '有问题' : '走通'}——闭嘴 ${has(state, 'wals_clammed(player)')}，` +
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
}// ---------- 九、人走了，这一格的字不能还留着他 ----------
// review r2：「沃成功离开后场景仍写他坐在火旁」。洼地的夜景和「站一会儿」原先都写着他（他添柴、他偏头），
// 人挪进荆丛之后照样念。**地方的字只能写这一格，不能写这一格里的人**——人由人的规则去演。
{
  const { readFileSync } = await import('node:fs')
  const world = JSON.parse(readFileSync(new URL('../data/world/10_locations.json', import.meta.url), 'utf8'))
  const hollow = world.locations?.['loc:pinewood_hollow']
  const night = typeof hollow?.desc === 'object' ? hollow.desc.night ?? '' : ''
  const waits = hollow?.wait ?? []
  const person = /他|她|沃/
  note(!person.test(night), `洼地的夜景里还写着一个人：${night}`)
  for (const line of waits) note(!person.test(line), `洼地「站一会儿」里还写着一个人：${line}`)
  console.log(`九、人走了字不跟着：夜 ${person.test(night) ? '还写着他' : '干净'}，站一会儿 ${waits.filter(l => person.test(l)).length} 条还写着他（共 ${waits.length} 条）`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十、同一个问题问第二遍 ----------
// review r2：「重复追问没有新变化」——他会逐字重复。现在第一遍问过这一项就收起来，
// 换成「再问一次」，而那一句是他察觉你问了第二遍。
{
  let state = game.newGame(37)
  let firstStillThere = true
  let secondStillThere = false
  state = teleport(state, 'loc:pinewood_hollow')
  const fresh = game.get(state)
  fresh.facts.push('wals_afraid_of_you(player)')
  state = game.add(fresh)
  state = open(state, 'char:deserter')
  const first = choices(state).find(choice => choice.label === '「你怕我。」')
  note(Boolean(first), '该有「问他为什么怕我」却没有')
  if (first) {
    state = choose(state, first.id).state
    state = back(state)
    note(has(state, 'asked_why_hes_afraid(player)'), '问过之后世界没记下')
    state = open(state, 'char:deserter')
    const labels = choices(state).map(choice => choice.label)
    firstStillThere = labels.includes('「你怕我。」')
    note(!firstStillThere, '问过一遍，菜单里还挂着同一句（再点就是逐字重复）')
    note(labels.includes('「你还没说你在怕什么。」'), '问过一遍之后没有「再问一次」——他该察觉你问了第二遍')
    const again = choices(state).find(choice => choice.label === '「你还没说你在怕什么。」')
    if (again) {
      state = choose(state, again.id).state
      note(has(state, 'asked_why_twice(player)'), '第二遍问完，世界没记下')
      state = back(state)
      state = open(state, 'char:deserter')
      secondStillThere = choices(state).some(choice => choice.label === '「你还没说你在怕什么。」')
      note(!secondStillThere, '第二遍之后还能一直问下去')
    }
  }
  console.log(`十、问第二遍：${problems.length ? '有问题' : '走通'}——第一遍后收口 ${!firstStillThere}，第二遍后收口 ${!secondStillThere}`)
  log.push(...problems)
  problems.length = 0
}// ---------- 十一、把名册那一页交给王后 ----------
// review r2：「王后问物件后对名册页毫无反应」——她拦门问「你手上拿的是什么」，把那一页递过去，
// 只得到一句通用的道谢。这一页是这条线的东西，她得认得它（也认得那两道划痕）。
{
  let state = game.newGame(41)
  state = teleport(state, 'loc:queen_chamber_door')
  const fresh = game.get(state)
  setValueFact(fresh, 'holder', 'item:roster_page', PLAYER)
  state = game.add(fresh)
  state = open(state, 'char:queen')
  const giveEntry = choices(state).find(choice => choice.label === '给东西')
  note(Boolean(giveEntry), '王后那儿没有「给东西」')
  if (giveEntry) {
    state = choose(state, giveEntry.id).state
    const page = choices(state).find(choice => String(choice.label).includes('名册'))
    note(Boolean(page), '手里有名册那一页，给东西里却挑不到它')
    if (page) {
      state = choose(state, page.id).state
      note(has(state, 'queen_read_the_roster_page(player)'), '把名册那一页给王后，她没有任何认得的反应')
      note(has(state, 'holder(item:roster_page, player)'), '她的字说「折好，递回来」，可纸留在了她手上（文本和物品流向相反）')
    }
  }
  console.log(`十一、名册那一页给王后：${problems.length ? '有问题' : '走通'}——她认得 ${has(state, 'queen_read_the_roster_page(player)')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十二、手上只有名册、他还不信你 —— 纸也按得下去 ----------
// 审查 r2：说明写的顺序是「先递名册，再攒信任」，可「递给他看」本身要信任，玩家按说明走会卡住。
// 现在有一条不需要信任的路：直接把那一页按到他面前。
{
  let state = game.newGame(43)
  state = teleport(state, 'loc:pinewood_hollow')
  const fresh = game.get(state)
  setValueFact(fresh, 'holder', 'item:roster_page', PLAYER)
  state = game.add(fresh)
  state = open(state, 'char:deserter')
  const press = choices(state).find(choice => choice.label === '把那一页纸按在他面前')
  note(Boolean(press), '手里有名册、他还不信你，却没有「把那一页纸按在他面前」（玩家按说明走会卡住）')
  // 有信任的时候不该还挂着这一项（那是"递给他看"那一档）
  if (press) {
    state = choose(state, press.id).state
    note(has(state, 'wals_saw_his_name(player)'), '把纸按到他面前，世界没记下"他看见了那一行"')
    state = back(state)
  }
  let trusting = game.newGame(47)
  trusting = teleport(trusting, 'loc:pinewood_hollow')
  const t2 = game.get(trusting)
  setValueFact(t2, 'holder', 'item:roster_page', PLAYER)
  t2.facts.push('wals_trusts(player)')
  trusting = game.add(t2)
  trusting = open(trusting, 'char:deserter')
  note(!choices(trusting).some(choice => choice.label === '把那一页纸按在他面前'),
    '他已经信你了，「把那一页纸按在他面前」还挂着（该换成「递给他看」）')

  // 拿到名册之后不走路、过了很久再进林子：他**必须还在洼地**。
  // （这条以前有一条「拖久了就挪到更深处」的规则，按世界绝对拍数算，守时走路的人也会撞上——
  //  入口直接断。删了。这条断言守着"门不会再被关掉"。）
  let late = game.newGame(53)
  late = teleport(late, 'loc:pinewood_hollow')
  const t3 = game.get(late)
  t3.facts.push('heard_of_the_roster(player)')
  late = game.add(t3)
  for (let beat = 0; beat < 140; beat++) late = wait(late)
  note(at(late, 'char:deserter') === 'loc:pinewood_hollow',
    `拿到名册之后过了一百四十拍再去，他已经不在洼地了（在 ${at(late, 'char:deserter')}）——入口断掉`)
  console.log(`十二、他不信你也能按纸：${problems.length ? '有问题' : '走通'}——按得下去 ${Boolean(press)}，` +
    `拖一百四十拍他还在 ${at(late, 'char:deserter')}`)
  log.push(...problems)
  problems.length = 0
}// ---------- 十三、把队长的字条递给王后（审查第 12 次：字条原来没有收件人） ----------
// 王后寝宫门口只有伊瑟和莉，没有"门口的守卫"——玩家手里那张字条本来**递给谁都没用**。
// 现在递给伊瑟或莉，他们认得队长的字，把门让开。
{
  for (const [who, why] of [['char:queen', '王后'], ['char:maid', '莉']]) {
    let state = game.newGame(who === 'char:queen' ? 71 : 73)
    state = teleport(state, 'loc:queen_chamber_door')
    const fresh = game.get(state)
    setValueFact(fresh, 'holder', 'item:captain_note', PLAYER)
    state = game.add(fresh)
    state = open(state, who)
    const give = choices(state).find(choice => choice.label === '给东西')
    note(Boolean(give), `${why}那儿没有「给东西」`)
    if (give) {
      state = choose(state, give.id).state
      const paper = choices(state).find(choice => String(choice.label).includes('字条'))
      note(Boolean(paper), `手里有字条，${why}那儿却挑不到它`)
      if (paper) {
        state = choose(state, paper.id).state
        note(has(state, 'queen_lets_you_in(player)'), `把队长的字条递给${why}，门没开`)
      }
    }
  }
  console.log(`十三、字条的收件人：${problems.length ? '有问题' : '走通'}——递给王后/莉都能开门`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十四、木刻成功档要把名字念出来（审查 r3） ----------
// 以前成功档只写"名字那一笔被刮平、又重刻了一遍，写全了"，世界记下"他知道这个名字"，
// 可菜单下一步是「叫出他的名字」——屏幕上从头到尾没出现过那个名字。
{
  let state = game.newGame(77)
  state = teleport(state, 'loc:pinewood_hollow')
  const fresh = game.get(state)
  fresh.numbers['wits(player)'] = 20
  state = game.add(fresh)
  const search = choices(state).find(choice => choice.label === '翻一翻压在石头底下那些东西')
  note(Boolean(search), '洼地没有「翻一翻压在石头底下那些东西」')
  let read = ''
  if (search) {
    state = choose(state, search.id).state
    state = back(state)
    const wood = choices(state).find(choice => choice.label === '看那截木头上的刻字')
    note(Boolean(wood), '翻过石头底下之后没有「看那截木头上的刻字」')
    if (wood) {
      const answer = choose(state, wood.id)
      read = String(answer.text ?? '').replace(/\n/g, ' ')
      state = back(answer.state)
      note(has(state, 'knows_his_name(player)'), '看了木头上的刻字，世界没记下"他知道这个名字"')
      note(read.includes('沃'), `木刻的成功档没把名字念给玩家看：${read}`)
    }
  }
  console.log(`十四、木刻上的名字：${problems.length ? '有问题' : '走通'}——记下名字 ${has(state, 'knows_his_name(player)')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十五、藏起来之后，洛德那一页不再翻（审查 r3） ----------
// 「藏起来」收场之后（他自己挪进荆丛，碗留在洼地），洛德还能「听说林子里有人」、再问一句「在哪儿」——
// 支线已经收场，这一步该关掉；玩家就算把荆丛说给他，他也不该再派一次人。
{
  let state = game.newGame(83)
  const say = (state, idOrLabel) => {
    const list = choices(state)
    const found = list.find(choice => choice.id === idOrLabel) ?? list.find(choice => choice.label === idOrLabel)
    return found ? choose(state, found.id) : null
  }
  state = teleport(state, 'loc:castle_outer')
  state = open(state, 'char:captain')
  const roster = choices(state).find(choice => choice.label === '「他们在念什么？」')
  note(Boolean(roster), '外庭的洛德没有「他们在念什么？」')
  if (roster) { state = choose(state, roster.id).state; state = back(state) }
  state = teleport(state, 'loc:pinewood_hollow')
  state = open(state, 'char:deserter')
  const warn = choices(state).find(choice => choice.label === '告诉他城里有人在找他')
  note(Boolean(warn), '洼地没有「告诉他城里有人在找他」')
  if (warn) { state = choose(state, warn.id).state; state = back(state) }
  for (let beat = 0; beat < 10; beat++) state = wait(state)
  note(has(state, 'wal_hidden(player)'), '警告过他、又过了十拍，他还没挪进荆丛')
  note(at(state, 'char:deserter') === 'loc:pinewood_thicket', `他挪到的地方不是荆丛（在 ${at(state, 'char:deserter')}）`)
  state = teleport(state, 'loc:castle_outer')
  // 玩家见过他、也走过荆丛——这两样本来是"能报地点"的前提
  const fresh = game.get(state)
  fresh.met = fresh.met ?? {}
  fresh.met['char:captain'] = true
  fresh.met['char:deserter'] = true
  fresh.facts.push('been(player, loc:pinewood_thicket)')
  state = game.add(fresh)
  state = open(state, 'char:captain')
  const yard = choices(state).map(choice => choice.label)
  note(!yard.includes('说林子里住着一个人'), '已经把他藏起来了，洛德那儿还挂着「说林子里住着一个人」（他会再问「在哪儿」）')
  note(!yard.includes('把洼地指给他'), '已经把他藏起来了，洛德那儿还挂着「把洼地指给他」')
  let spoke = say(state, '说话')
  if (spoke) spoke = say(spoke.state, 't:tell')
  if (spoke) spoke = say(spoke.state, 'p:tell.where')
  if (spoke) spoke = say(spoke.state, '沃')
  if (spoke) spoke = say(spoke.state, '黑松林·荆丛')
  note(Boolean(spoke), '「沃在荆丛」这句说不到洛德那儿（见过的沃 / 走过的荆丛这两格缺了）')
  if (spoke) {
    state = spoke.state
    note(at(state, 'char:deserter') === 'loc:pinewood_thicket', '把荆丛说给洛德之后他人被带走了——藏起来这条收场被重新打开')
    note(!has(state, 'captain_asked_the_question(player)'), '把荆丛说给洛德之后他又记下"林子里有人"，像是要重新派人')
  }
  console.log(`十五、藏起来之后洛德：${problems.length ? '有问题' : '走通'}——收场后不再「听说林子里有人」，荆丛也带不走他`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十六、问沃身份时，先给的是他自己的身份（审查 r3） ----------
// 以前身份词按名字表顺序端上来：问沃，第一屏是「送信的 / 投亲的 / 找人的 / 摆渡的 …」，
// 他自己的「逃兵」「见证人」在表尾，被截掉了——问他的身份，能选的第一个是别的人、别的事。
{
  let state = game.newGame(89)
  const say = (state, idOrLabel) => {
    const list = choices(state)
    const found = list.find(choice => choice.id === idOrLabel) ?? list.find(choice => choice.label === idOrLabel)
    return found ? choose(state, found.id) : null
  }
  state = teleport(state, 'loc:pinewood_hollow')
  state = open(state, 'char:deserter')
  let spoke = say(state, '说话')
  if (spoke) spoke = say(spoke.state, 't:ask')
  if (spoke) spoke = say(spoke.state, 'p:ask.role')
  if (spoke) spoke = say(spoke.state, '沃')
  note(Boolean(spoke), '问沃身份这条路走不通（说话 → 问一问 → 问某人是什么身份）')
  let roles = []
  if (spoke) {
    roles = choices(spoke.state).map(choice => choice.label)
    note(roles.slice(0, 2).includes('逃兵'), `问沃身份，身份那一栏前两个不是他自己的：${roles.slice(0, 6).join(' / ')}`)
    note(roles.includes('见证人'), '问沃身份，身份那一栏里没有「见证人」')
    // 问得出口，还得是他自己的回答——不是「（点头）回答：我是逃兵」那种机械复述
    const deserter = choices(spoke.state).find(choice => choice.label === '逃兵')
    if (deserter) {
      const answer = choose(spoke.state, deserter.id)
      const text = String(answer.text ?? '')
      note((answer.replies ?? []).length > 0, '问「你是逃兵」，他一句话也没说')
      note(text.includes('我走的时候'), `问「你是逃兵」，他没有用自己的话说这件事：${text.replace(/\n/g, ' ').slice(0, 60)}`)
      state = answer.state
    }
  }
  console.log(`十六、问沃身份：${problems.length ? '有问题' : '走通'}——前几个是 ${roles.slice(0, 4).join(' / ')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十七、三种「人不见了 / 人在这里」要能从画面上分开（r5：I50337a9 / Iba437da4 / I28809221） ----------
// 「他被人带走了」「他自己搬进荆丛」「他自己走回城里」——收场之后回到原地，三处的字必须不一样：
// 洼地是翻乱的土还是抹平的灰、干草捆没捆、脚印朝哪儿；外庭是两个人还站着还是没有人看着他；
// 荆丛是平石头垫的火还是一块空出来的地方。
{
  const said = answer => {
    const raw = [String(answer.text ?? ''), ...(answer.replies ?? []).map(one => JSON.stringify(one))]
    return raw.join(' ')
  }
  const walkIn = (state, from, move) => {
    state = teleport(back(state), from)
    const answer = choose(state, move)
    return { state: answer.state, said: said(answer) }
  }

  // (a) 被人带走：外庭两个人还站着、绳子挂在胳膊上；洼地三双脚印，两双钉掌一双光脚
  let taken = game.newGame(101)
  taken = teleport(taken, 'loc:castle_outer')
  taken = hear_the_roster(taken)
  taken = captain_tells(taken)
  if (!problems.length) {
    taken = teleport(taken, 'loc:pinewood_hollow')
    taken = earn_his_trust(taken)
    taken = teleport(taken, 'loc:castle_outer')
    taken = openAt(taken, 'char:captain')
    const tell = choices(taken).find(choice => choice.label === '说林子里住着一个人')
    if (tell) { taken = choose(taken, tell.id).state; taken = back(taken) }
    taken = openAt(taken, 'char:captain')
    const point = choices(taken).find(choice => choice.label === '把洼地指给他')
    if (point) { taken = choose(taken, point.id).state; taken = back(taken) }
    note(has(taken, 'wal_handed_over(player)'), '（十七）没走成交出去这一档')
    const yard = walkIn(taken, 'loc:castle_hall', 'move:south')
    taken = yard.state
    note(/绳|没有鞋/.test(yard.said), `（十七·被抓）回外庭，画面里看不出是被人带回来的：${yard.said.slice(0, 80)}`)
    const hollow = walkIn(taken, 'loc:pinewood_trail', 'move:south')
    taken = hollow.state
    note(/三双脚印/.test(hollow.said), `（十七·被抓）回洼地，看不到被翻过、被带走的痕：${hollow.said.slice(0, 80)}`)
    note(!/往东/.test(hollow.said), '（十七·被抓）洼地的字和「他自己搬走」那一档混了')
  }
  log.push(...problems)
  problems.length = 0

  // (b) 他自己搬进荆丛：洼地干草少一半、脚印往东；荆丛的火垫着从洼地带过去的平石头
  let moved = game.newGame(103)
  moved = teleport(moved, 'loc:castle_outer')
  moved = hear_the_roster(moved)
  moved = captain_tells(moved)
  if (!problems.length) {
    moved = teleport(moved, 'loc:pinewood_hollow')
    moved = earn_his_trust(moved)
    moved = open(moved, 'char:deserter')
    const warn = choices(moved).find(choice => choice.label === '告诉他城里有人在找他')
    if (warn) { moved = choose(moved, warn.id).state; moved = back(moved) }
    for (let beat = 0; beat < 10 && !has(moved, 'wal_hidden(player)'); beat++) moved = wait(moved)
    note(has(moved, 'wal_hidden(player)'), '（十七）警告过他、十拍，他还没挪进荆丛')
    const hollow = walkIn(moved, 'loc:pinewood_trail', 'move:south')
    moved = hollow.state
    note(/往东/.test(hollow.said), `（十七·搬走）回洼地，看不出他是往哪儿搬的：${hollow.said.slice(0, 80)}`)
    note(!/三双脚印/.test(hollow.said), '（十七·搬走）洼地的字和「被人带走」那一档混了')
    const thicket = walkIn(moved, 'loc:pinewood_trail', 'move:east')
    moved = thicket.state
    note(/平石头|荆条/.test(thicket.said), `（十七·搬走）走到荆丛，看不出他在这儿住了下来：${thicket.said.slice(0, 80)}`)
  }
  log.push(...problems)
  problems.length = 0

  // (c) 他自己走回城里：外庭没有人看着他、他挑了最上面一级；洼地的灰是拿手抹平的
  let walked = game.newGame(107)
  walked = teleport(walked, 'loc:castle_outer')
  walked = hear_the_roster(walked)
  walked = captain_tells(walked)
  if (!problems.length) {
    walked = teleport(walked, 'loc:pinewood_hollow')
    walked = earn_his_trust(walked)
    walked = open(walked, 'char:deserter')
    const showPage = choices(walked).find(choice => choice.label === '把这一页纸递给他看')
    if (showPage) { walked = choose(walked, showPage.id).state; walked = back(walked) }
    for (let attempt = 0; attempt < 24 && !has(walked, 'wal_went_back(player)'); attempt++) {
      walked = open(walked, 'char:deserter')
      const urge = choices(walked).find(choice => String(choice.label).startsWith('「你那一行'))
      if (!urge) break
      walked = choose(walked, urge.id).state
      walked = back(walked)
      if (at(walked, 'char:deserter') === 'loc:castle_outer') break
    }
    note(has(walked, 'wal_went_back(player)'), '（十七）没走成劝他自己回去这一档')
    const yard = walkIn(walked, 'loc:castle_hall', 'move:south')
    walked = yard.state
    note(/没有人看着/.test(yard.said), `（十七·走回）回外庭，看不出是他自己走进来的：${yard.said.slice(0, 80)}`)
    const hollow = walkIn(walked, 'loc:pinewood_trail', 'move:south')
    walked = hollow.state
    note(/抹平/.test(hollow.said), `（十七·走回）回洼地，看不出他把火收拾过：${hollow.said.slice(0, 80)}`)
  }
  console.log(`十七、三种走法看得出区别：${problems.length ? '有问题' : '走通'}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十八、十六拍之后的沉默要有眼前的落点（r5：I714d568f） ----------
// 「他等过，后来不等了」不能只有他嘴里那一句：玩家回到洼地，得看见火小下去、柴只剩一根、
// 面包屑被踩进土里。另外「骂过他」和「喂过面包就走开」不该都用同一根松枝、同一个坐姿。
{
  let state = game.newGame(109)
  state = teleport(state, 'loc:pinewood_hollow')
  state = open(state, 'char:deserter')
  const feed = choices(state).find(choice => choice.label === '把吃的放在他脚边，不看他')
  if (feed) { state = choose(state, feed.id).state; state = back(state) }
  state = teleport(state, 'loc:cathedral_front')
  for (let beat = 0; beat < 20; beat++) state = wait(state)
  note(has(state, 'he_closed_up_after_you_left(player)'), '（十八）二十拍之后他还没把心收起来')
  state = teleport(state, 'loc:pinewood_trail')
  const arrived = choose(state, 'move:south')
  state = arrived.state
  const text = [String(arrived.text ?? ''), ...(arrived.replies ?? []).map(one => JSON.stringify(one))].join(' ')
  note(/碎屑|面包/.test(text), `（十八）十六拍之后回洼地，面包那件事没有留在眼前：${text.slice(0, 80)}`)
  note(/柴/.test(text) && /没有在削|横在膝上/.test(text), `（十八）十六拍之后回洼地，看不出他添柴少了、不削了：${text.slice(0, 80)}`)
  note(at(state, 'char:deserter') === 'loc:pinewood_hollow', '（十八）他没回来，人却不在洼地了')

  // 骂过他那一档：他站着，不再隔着一堆火和你坐着——两种处境不能是同一根松枝、同一个姿势
  let insulted = teleport(game.newGame(113), 'loc:pinewood_hollow')
  const angry = game.get(insulted)
  angry.facts.push('wals_trusts(player)')
  insulted = game.add(angry)
  insulted = open(insulted, 'char:deserter')
  let room = choices(insulted).find(choice => choice.label === '说话')
  if (room) insulted = choose(insulted, room.id).state
  const insult = choices(insulted).find(choice => choice.label === '骂他')
  if (insult) {
    insulted = choose(insulted, insult.id).state
    const jab = choices(insulted).find(choice => choice.label === '戳他怕的事')
    if (jab) insulted = choose(insulted, jab.id).state
    for (let depth = 0; depth < 3 && !has(insulted, 'wals_clammed(player)'); depth++) {
      const next = choices(insulted).find(choice => !String(choice.id).startsWith('cancel'))
      if (!next || String(next.id).startsWith('t:')) break
      insulted = choose(insulted, next.id).state
    }
    insulted = back(insulted)
    note(has(insulted, 'wals_clammed(player)'), '（十八）骂过他，他却没有闭嘴')
    // 再跟他打招呼：这一屏的字得是「站着」的那一档
    insulted = open(insulted, 'char:deserter')
    room = choices(insulted).find(choice => choice.label === '说话')
    if (room) insulted = choose(insulted, room.id).state
    const hello = choices(insulted).find(choice => choice.label === '打招呼')
    let said = ''
    if (hello) {
      let talkState = choose(insulted, hello.id).state
      for (let depth = 0; depth < 3 && !said; depth++) {
        const next = choices(talkState).find(choice => !String(choice.id).startsWith('cancel'))
        if (!next || String(next.id).startsWith('t:')) break
        const answer = choose(talkState, next.id)
        talkState = answer.state
        if (answer.replies?.length) said = JSON.stringify(answer.replies) + (answer.text ?? '')
      }
      insulted = talkState
      note(/站/.test(said), `（十八）骂过他之后，他还是坐着说话（和「喂过面包就走开」那一段分不开）：${said.slice(0, 80)}`)
    }
  }
  console.log(`十八、十六拍的落点：${problems.length ? '有问题' : '走通'}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十九、洛德这几句后面都要能接着问（r5：I594e8162 / Ib0eaddd1 / I832044d2 / I82562994） ----------
// 「你刚才说的话」「一碗」不能悬在半空：每一句都要有一项能把话接下去，而他答的东西要具体
// ——记的是哪一句、粥喝没喝完、六行本子最后写的是什么、那句「搬东西」是不是在说你。
{
  const ask = (state, label) => {
    const found = choices(state).find(choice => choice.label === label)
    if (!found) return null
    return choose(state, found.id)
  }
  // (a) 听过名册：本子上的六行，最后一行写什么
  let state = game.newGame(127)
  state = teleport(state, 'loc:castle_outer')
  state = captain_tells(state)
  state = openAt(state, 'char:captain')
  let answer = ask(state, '「六年，你的本子上怎么写的？」')
  note(Boolean(answer), '（十九）听过名册，洛德那儿没有「六年，你的本子上怎么写的？」')
  if (answer) {
    note(/无人/.test(String(answer.text ?? '')), `（十九）问本子上怎么写的，他没说出那几行最后是什么：${String(answer.text ?? '').slice(0, 60)}`)
    state = back(answer.state)
    state = openAt(state, 'char:captain')
    note(!choices(state).some(choice => choice.label === '「六年，你的本子上怎么写的？」'), '（十九）问过一遍，同一句还挂着')
  }
  // (b) 交出去之后：那碗热的——喝完了没有，指的是哪一只碗
  let handed = teleport(game.newGame(131), 'loc:castle_outer')
  const fresh = game.get(handed)
  fresh.facts.push('wal_handed_over(player)', 'wal_settled(player)', 'captain_vouches(player)')
  handed = game.add(fresh)
  handed = openAt(handed, 'char:captain')
  answer = ask(handed, '「那碗粥他喝完了吗？」')
  note(Boolean(answer), '（十九）交出去之后，洛德那儿没有「那碗粥他喝完了吗？」')
  if (answer) {
    note(/够了|空的/.test(String(answer.text ?? '')), `（十九）问那碗粥，他答不到碗和人身上：${String(answer.text ?? '').slice(0, 60)}`)
  }
  // (c) 他起了疑：「你刚才说的话」到底是哪一句
  let suspect = teleport(game.newGame(137), 'loc:castle_outer')
  const s2 = game.get(suspect)
  s2.facts.push('captain_suspects(player)')
  suspect = game.add(s2)
  suspect = openAt(suspect, 'char:captain')
  answer = ask(suspect, '「你记的是哪一句？」')
  note(Boolean(answer), '（十九）他起了疑，却没有「你记的是哪一句？」可以问')
  if (answer) {
    note(/前半行|林口有火/.test(String(answer.text ?? '')), `（十九）追问「你记的是哪一句」，他没有指出是哪一句：${String(answer.text ?? '').slice(0, 60)}`)
  }
  // (d) 搜过林子、说「搬东西要人帮忙」：这一句也得能追下去
  let moved = teleport(game.newGame(139), 'loc:castle_outer')
  const m2 = game.get(moved)
  m2.facts.push('captain_told_you_about_the_empty_search(player)')
  moved = game.add(m2)
  moved = openAt(moved, 'char:captain')
  answer = ask(moved, '「你说的『搬东西』是什么意思？」')
  note(Boolean(answer), '（十九）他说「搬东西要人帮忙」，却没有一项能追这句话')
  if (answer) {
    note(/我没说|这一页上写的是/.test(String(answer.text ?? '')), `（十九）追那句「搬东西」，他没有把本子上那一行念出来：${String(answer.text ?? '').slice(0, 60)}`)
  }
  console.log(`十九、洛德的追问：${problems.length ? '有问题' : '走通'}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 二十、外庭的登记要真的变（a3：交出去 / 自己回城 / 藏起来，本子上落的字不一样） ----------
// 这条线的三种收场原来只在他嘴里不一样；外庭那本登记是同一个东西，字必须真的跟着变——
// 而且玩家得能自己翻开看：交出去是「带回归营一人」，自己走回来那一行空着、只写「无人押送」，
// 藏起来写了一半、最后是「无人」，人被搜来的是「无反抗」。
{
  const check = (fact, word, why) => {
    let state = teleport(game.newGame(149), 'loc:castle_outer')
    const fresh = game.get(state)
    fresh.facts.push(fact, 'wal_settled(player)')
    state = game.add(fresh)
    state = openAt(state, 'char:captain')
    const item = choices(state).find(choice => String(choice.label).includes('外庭那本子上'))
    note(Boolean(item), `（二十）${why}之后，洛德那儿没有「外庭那本子上这一行写的是什么」`)
    if (!item) return
    const answer = choose(state, item.id)
    const text = String(answer.text ?? '')
    note(text.includes(word), `（二十）${why}之后，本子上没落「${word}」：${text.replace(/\n/g, ' ').slice(0, 70)}`)
    const after = back(answer.state)
    const again = (() => { try { return openAt(after, 'char:captain') } catch { return after } })()
    note(!choices(again).some(choice => String(choice.label).includes('外庭那本子上')),
      `（二十）${why}：本子那一行问过一遍，同一项还挂着`)
  }
  check('wal_handed_over(player)', '带回归营一人', '交出去')
  check('wal_went_back(player)', '无人押送', '他自己走回来')
  check('wal_hidden(player)', '无人', '藏起来')
  check('at(char:deserter, loc:castle_outer)', '没有反抗', '他的人把他找回来')
  console.log(`二十、外庭的登记：${problems.length ? '有问题' : '走通'}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 二十一、阿尔玛要知道儿子的处境（a3：她那句「他在城里怎么样」原来没有答案） ----------
// 她儿子洛恩就在外庭站岗：沃这三条收场她都该听得到一句，而且只说她儿子看见的，不提谁办的事。
{
  const ask = (state, idOrLabel) => {
    const found = choices(state).find(choice => choice.id === idOrLabel) ?? choices(state).find(choice => choice.label === idOrLabel)
    return found ? choose(state, found.id) : null
  }
  const withDeserter = (seed, fact, where) => {
    const state = game.get(game.newGame(seed))
    setValueFact(state, 'at', 'char:deserter', where)
    state.facts.push(fact, 'wal_settled(player)')
    return game.add(state)
  }
  const hear = (state, word, why) => {
    let step = teleport(state, 'loc:forge')
    step = open(step, 'char:smith')
    step = ask(step, '说话')?.state ?? step
    step = ask(step, 't:ask')?.state ?? step
    step = ask(step, 'p:ask.know')?.state ?? step
    step = ask(step, 'w0:char:smith')?.state ?? step
    const answer = ask(step, 'w1:secret:castle_sealed')
    note(Boolean(answer), `（二十一）${why}之后，问阿尔玛城堡的事，走不到那一题`)
    if (!answer) return
    const text = String(answer.text ?? '')
    note(text.includes(word), `（二十一）${why}之后，阿尔玛说不出儿子的处境（想听「${word}」）：${text.replace(/\n/g, ' ').slice(0, 80)}`)
    note(!/你办|你的|你去|多亏你/.test(text), `（二十一）阿尔玛把话说到了玩家身上：${text.slice(0, 60)}`)
  }
  hear(withDeserter(151, 'wal_handed_over(player)', 'loc:castle_outer'), '碗热的', '人被带回外庭')
  hear(withDeserter(157, 'wal_went_back(player)', 'loc:castle_outer'), '不写字', '他自己走回来')
  hear(withDeserter(163, 'wal_hidden(player)', 'loc:pinewood_thicket'), '一个人也没有', '藏起来')
  console.log(`二十一、阿尔玛知道儿子的处境：${problems.length ? '有问题' : '走通'}`)
  log.push(...problems)
  problems.length = 0
}

console.log('')
if (log.length) {
  console.log(`问题 ${log.length} 条：`)
  for (const line of log) console.log(`  · ${line}`)
  process.exitCode = 1
} else {
  console.log('八种走法都走得通：交出去、藏起来、不管、劝他自己回去、把他的人指到别处去、喂过就走开、骂过他、把记数石数给他听。')
}
