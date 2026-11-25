// 支线「她每天叠的那件外袍」（王后伊瑟）走一遍：三个入口 → 那一夜 → 三种收场。
//
//   node checks/b4-queen.mjs
//
// 按玩家实际会用的动作走：**问**（问一问→问王后知不知道他最后一句话）、**给**（把外袍递过去）、
// 读（值夜室的排班表）、问莉（王后是不是很难过）。不靠「打招呼」当入口——
// 上一轮试玩就是卡在这里：玩家一直在问、在给，规则却挂在打招呼上，所以整条线没开。
import { createGame } from '../engine/game.mjs'
import { PLAYER, addFact, setValueFact } from '../engine/model.mjs'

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
const labelled = (state, label) => choices(state).find(choice => choice.label === label)
const teleport = (state, place) => {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  return game.add(fresh)
}
const back = state => {
  for (let i = 0; i < 5 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}

/** 打开一段对话，选句型、说法、第一个词 */
const say = (state, who, type, templateId, words) => {
  state = choose(state, `open:${who}`).state
  state = choose(state, '说话').state
  state = choose(state, type).state
  const template = choices(state).find(choice => choice.id === templateId)
  if (!template) throw new Error(`${who} 没有说法 ${templateId}：${choices(state).map(c => c.label).join(' | ')}`)
  state = choose(state, template.id).state
  let answer
  for (const word of words) {
    const choice = choices(state).find(item => item.id === word)
    if (!choice) {
      problems.push(`${who} 的候选里没有 ${word}（现在有：${choices(state).slice(0, 8).map(c => c.label).join('、')}）`)
      return { state: back(state), text: '' }
    }
    answer = choose(state, choice.id)
    state = answer.state
  }
  return { state: back(state), text: answer?.text ?? '' }
}

/** 问王后「你知不知道他最后一句话」 */
// 定向应答用例从听过话题名开始，保留各条路径自己的凭据条件。
const askTheQueen = state => {
  game.rememberNames(game.get(state), game.world.word('secret:kings_last_words'))
  return say(state, 'char:queen', 't:ask', 'p:ask.know', ['w0:char:queen', 'w1:secret:kings_last_words'])
}
/** 问莉「王后是不是很难过」：心情那个空取第一个选项 */
const askTheMaid = state => {
  state = choose(state, 'open:char:maid').state
  state = choose(state, '说话').state
  state = choose(state, 't:ask').state
  const template = choices(state).find(choice => choice.id === 'p:ask.feel')
  note(Boolean(template), '莉没有「问对方是不是这样」这个说法')
  if (!template) return { state: back(state), text: '' }
  state = choose(state, template.id).state
  const person = choices(state).find(choice => choice.id === 'w0:char:queen')
  note(Boolean(person), '问莉的心情句里没有王后这个人')
  if (!person) return { state: back(state), text: '' }
  state = choose(state, person.id).state
  const mood = choices(state).find(choice => String(choice.id).startsWith('w1:') && choice.id !== 'w1:?')
  const answer = choose(state, mood.id)
  return { state: back(answer.state), text: answer.text ?? '' }
}
const greet = (state, who) => say(state, who, 't:greet', 'p:greet.where', ['w0:loc:castle_hall'])
const takeTheCloak = state => {
  state = teleport(state, 'loc:queen_chamber')
  state = choose(state, 'open:item:queen_cloak').state
  const take = labelled(state, '拿起来') ?? labelled(state, '拿起')
  note(Boolean(take), '外袍没有「拿起来」这一项')
  state = back(choose(state, take.id).state)
  note(has(state, 'holder(item:queen_cloak, player)'), '外袍拿不到手上')
  return state
}
const giveTheCloak = state => {
  state = choose(state, 'open:char:queen').state
  const give = labelled(state, '给东西')
  note(Boolean(give), '王后菜单没有「给东西」')
  state = choose(state, give.id).state
  const cloak = choices(state).find(choice => String(choice.label).includes('外袍'))
  note(Boolean(cloak), '给东西的选项里没有外袍')
  const answer = choose(state, cloak.id)
  return { state: back(answer.state), text: answer.text ?? '' }
}

// ---------- 一、替她瞒（拿起外袍 → 问 → 还给她） ----------
{
  let state = game.newGame(3)
  state = takeTheCloak(state)
  state = teleport(state, 'loc:queen_chamber_door')
  let answer = askTheQueen(state)
  state = answer.state
  note(has(state, 'queen_noticed_the_cloak(player)'), '拿着外袍去问，她没有认那件东西（第一站没开）')
  answer = askTheQueen(state)
  state = answer.state
  note(has(state, 'queen_told_you_about_the_night(player)'), '再问一次，她还是没说那一夜')
  answer = giveTheCloak(state)
  state = answer.state
  note(has(state, 'queen_told_you_to_keep_it(player)'), '把外袍还给她，她没说「别让这件事传出去」')
  note(has(state, 'you_took_her_burden(player)') === false, '还给她之后反倒记成「你替她担」')
  const maid = greet(state, 'char:maid')
  state = maid.state
  note(/没发生过|谢谢你/.test(maid.text), '莉没有对这件事有任何反应')
  console.log(`一、替她瞒：${problems.length ? '有问题' : '走通'}——认得外袍 ${has(state, 'queen_noticed_the_cloak(player)')}，说了那一夜 ${has(state, 'queen_told_you_about_the_night(player)')}，让你瞒住 ${has(state, 'queen_told_you_to_keep_it(player)')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 二、让她说出去（读排班表 → 问 → 告诉总管 → 再问 → 她下楼） ----------
{
  let state = game.newGame(5)
  state = teleport(state, 'loc:night_room')
  state = choose(state, 'open:item:night_roster').state
  const read = labelled(state, '读上面的字')
  note(Boolean(read), '排班表没有「读上面的字」')
  if (read) state = back(choose(state, read.id).state)
  note(has(state, 'read(player, item:night_roster)'), '读了排班表，世界没记下「读过」')
  state = teleport(state, 'loc:queen_chamber_door')
  let answer = askTheQueen(state)
  state = answer.state
  note(has(state, 'queen_told_you_about_the_night(player)'), '读过排班表再问她，她还是没说那一夜')
  state = teleport(state, 'loc:castle_hall')
  answer = say(state, 'char:steward', 't:tell', 'p:tell.know', ['w0:char:queen', 'w1:secret:kings_last_words'])
  state = answer.state
  note(has(state, 'you_told_the_steward_the_queen_knows(player)'), '跟总管说「王后知道」，他没接住')
  state = teleport(state, 'loc:queen_chamber_door')
  answer = askTheQueen(state)
  state = answer.state
  note(has(state, 'queen_will_speak_in_the_hall(player)'), '她答应去说，世界没记下')
  note(at(state, 'char:queen') === 'loc:castle_hall', `她说要去说，人却还在 ${at(state, 'char:queen')}`)
  note(has(state, 'queen_lets_you_in(player)'), '她下楼了，门却没有留给你')
  // 门真的开了：往北走进去
  const north = choices(state).find(choice => choice.id === 'move:north')
  note(Boolean(north), '王后寝宫外没有「往北走」')
  if (north) {
    const moved = choose(state, north.id)
    state = back(moved.state)
    note(at(state, 'player') === 'loc:king_chamber', `门开了，往北走却没进去（现在在 ${at(state, 'player')}）`)
  }
  state = teleport(state, 'loc:castle_hall')
  answer = greet(state, 'char:steward')
  state = answer.state
  note(/下楼/.test(answer.text), '她下楼之后，总管没有提这件事')
  console.log(`二、让她说出去：${problems.length ? '有问题' : '走通'}——她说那一夜 ${has(state, 'queen_told_you_about_the_night(player)')}，告诉总管 ${has(state, 'you_told_the_steward_the_queen_knows(player)')}，她下楼 ${has(state, 'queen_will_speak_in_the_hall(player)')}，门开了 ${has(state, 'queen_lets_you_in(player)')}，走得进国王寝宫 ${at(state, 'player') === 'loc:king_chamber' || has(state, 'been(player, loc:king_chamber)')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 三、你替她担（问莉 → 拿着外袍问 → 带出城堡） ----------
{
  let state = game.newGame(7)
  state = takeTheCloak(state)
  state = teleport(state, 'loc:queen_chamber_door')
  const maid = askTheMaid(state)
  state = maid.state
  note(has(state, 'knows(player, secret:queen_grief)'), '莉说了蜡烛，玩家却没有知道这件事')
  let answer = askTheQueen(state)
  state = answer.state
  answer = askTheQueen(state)
  state = answer.state
  note(has(state, 'queen_told_you_about_the_night(player)'), '知道蜡烛的事再问她，她还是没说那一夜')
  state = teleport(state, 'loc:castle_hall')
  state = choose(state, 'wait').state
  state = teleport(state, 'loc:castle_outer')
  state = choose(state, 'wait').state
  note(has(state, 'you_took_her_burden(player)'), '带着外袍出了城堡，世界没记下这件事')
  state = teleport(state, 'loc:castle_hall')
  answer = greet(state, 'char:steward')
  state = answer.state
  note(/袍子/.test(answer.text), '总管没有认出你身上那件外袍')
  state = teleport(state, 'loc:queen_chamber_door')
  answer = askTheQueen(state)
  state = answer.state
  note(/藏/.test(answer.text), '再见她时，她没有问你把它藏哪儿了')
  console.log(`三、你替她担：${problems.length ? '有问题' : '走通'}——知道蜡烛 ${has(state, 'knows(player, secret:queen_grief)')}，说了那一夜 ${has(state, 'queen_told_you_about_the_night(player)')}，把东西带出去 ${has(state, 'you_took_her_burden(player)')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 四、还没说开就把外袍还给她（不该被通用一句「谢谢」吞掉） ----------
{
  let state = game.newGame(11)
  state = takeTheCloak(state)
  state = teleport(state, 'loc:queen_chamber_door')
  const answer = giveTheCloak(state)
  state = answer.state
  note(has(state, 'queen_noticed_the_cloak(player)'), '还没说开就还给她，她没有认那件东西')
  note(has(state, 'holder(item:queen_cloak, char:queen)') || has(state, 'queen_told_you_to_keep_it(player)'),
    '外袍还回去之后既不在她手上、也没有算「你替她瞒」——像是被吞掉了')
  // 手里空了也能问出那一夜；再用一句「我不拿走它」把这件事收掉（这条路上最自然的两个动作）
  const night = askTheQueen(state)
  state = night.state
  note(has(state, 'queen_told_you_about_the_night(player)'), '外袍已经还到她手上，再问她那一夜却开不出来——手上有东西才算数，这条路就断了')
  const promise = say(state, 'char:queen', 't:promise', 'p:promise.nottake', ['w0:item:queen_cloak'])
  state = promise.state
  note(has(state, 'queen_told_you_to_keep_it(player)'), '还了外袍、又保证不拿走，她却没有把那件事收掉')
  console.log(`四、先说给外袍：${problems.length ? '有问题' : '走通'}——她认得外袍 ${has(state, 'queen_noticed_the_cloak(player)')}，东西到了她手上 ${has(state, 'holder(item:queen_cloak, char:queen)')}，空了手也问得出那一夜 ${has(state, 'queen_told_you_about_the_night(player)')}，一句保证收得掉 ${has(state, 'queen_told_you_to_keep_it(player)')}`)
  log.push(...problems)
}

// ---------- 五、门外坐下（a3 加的不用掷骰的过法，b4 复核） ----------
{
  let state = game.newGame(13)
  state = teleport(state, 'loc:queen_chamber_door')
  state = choose(state, '王后寝宫的门').state
  note(!choices(state).some(choice => choice.label === '在门外坐下'), '还没被赶过，门上就有「在门外坐下」——等待这条路的代价没了')
  state = choose(state, '取消').state

  // 真的去求她让开、掷不进去才会被赶（不是手动塞一个事实）：换几个种子直到出现一次被挡回来
  let refused = null
  for (const seed of [13, 14, 15, 16]) {
    let trial = teleport(game.newGame(seed), 'loc:queen_chamber_door')
    trial = choose(trial, 'open:char:queen').state
    const request = labelled(trial, '请求她让开')
    if (!request) break
    const asked = choose(trial, request.id)
    trial = choose(asked.state, '取消').state
    if (has(trial, 'queen_had_you_watched(player)') && !has(trial, 'queen_lets_you_in(player)')) {
      refused = trial
      break
    }
  }
  note(Boolean(refused), '求她让开掷了四个种子都没被挡回来——「被赶过一次」这条路自己都走不到')
  if (refused) state = refused
  // 被挡回来的人得有一条不用她让路的路（试玩 34 的玩家在门外说了上百次话也没找到塔顶那条）
  const hint = greet(state, 'char:maid')
  state = hint.state
  note(/塔梯|塔顶/.test(hint.text), `被挡回来之后再跟莉说话，她没提塔顶那条路（她听到：${hint.text}）`)
  note(has(state, 'maid_told_you_about_the_stair(player)'), '莉说了塔梯，世界没记下这件事')
  const hintAgain = greet(state, 'char:maid')
  state = hintAgain.state
  note(!/塔梯/.test(hintAgain.text), '同一件事，莉每次打招呼都要再说一遍')
  state = choose(state, '王后寝宫的门').state
  const sit = labelled(state, '在门外坐下')
  note(Boolean(sit), '被赶过一次之后，门上还是没有「在门外坐下」——掷不进去的人只剩掷骰')
  const answer = sit ? choose(state, sit.id) : null
  if (answer) state = answer.state
  note(!answer || /背靠着墙|进来/.test(answer.text), '坐下之后她没开门')
  // 「等」换来的是她自己的寝宫，不是「从我这儿过去到国王那儿」：门开的是 her own door。
  note(has(state, 'the_queen_opened_her_door(player)'), '她在门里说「进来」，世界却没记下「她开过自己寝宫的门」')
  note(has(state, 'queen_lets_you_in(player)') === false, '「等」顺手落下了 queen_lets_you_in——主线那道门被开掉了')
  if (answer) state = choose(state, '取消').state
  // 推门进去：进得了她的寝宫
  state = choose(state, '王后寝宫的门').state
  const inside = labelled(state, '推门进去')
  note(Boolean(inside), '坐下之后门的菜单里没有「推门进去」——等来了那句话，人却进不去')
  if (inside) state = back(choose(state, inside.id).state)
  note(at(state, 'player') === 'loc:queen_chamber', `坐下之后推门进去，到了 ${at(state, 'player')}`)
  // 往北：她仍站在门前，这条路还是被挡着
  state = teleport(state, 'loc:queen_chamber_door')
  const north = choices(state).find(choice => choice.id === 'move:north')
  note(Boolean(north), '王后寝宫外没有「往北走」')
  const blocked = north ? choose(state, north.id) : null
  if (blocked) state = blocked.state
  note(at(state, 'player') === 'loc:queen_chamber_door', `等开门之后往北，人却进去了（到了 ${at(state, 'player')}）——她没让路`)
  note(!blocked || /现在谁也不能进去/.test(blocked.text), '往北被挡时没有那句「现在谁也不能进去」')
  console.log(`五、门外坐下：${problems.length ? '有问题' : '走通'}——先被赶过一次才有这一项，坐下她开自己寝宫的门，往北仍被她挡`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 六、不介入到第四天：玩家没做的事，世界也走了一点 ----------
{
  const idleToDayFour = state => {
    for (let i = 0; i < 200 && (game.get(state).numbers['day(world)'] ?? 1) < 4; i++) {
      const wait = choices(state).find(choice => choice.label === '在这儿站一会儿')
      if (!wait) break
      state = choose(state, wait.id).state
    }
    return state
  }
  let state = teleport(game.newGame(15), 'loc:queen_chamber_door')
  state = idleToDayFour(state)
  note((game.get(state).numbers['day(world)'] ?? 1) >= 4, `在门口站了 200 拍还没到第四天（第 ${game.get(state).numbers['day(world)']} 天）`)
  let answer = greet(state, 'char:maid')
  state = answer.state
  note(/不叠|没去碰|连看都不看/.test(answer.text), `第四天打招呼，莉还是那几句通用的（她听到：${answer.text}）`)
  note(has(state, 'queen_stopped_folding(player)'), '莉说过了，世界却没记下「她不叠了」')
  const again = greet(state, 'char:maid')
  state = again.state
  note(!/不叠|没去碰/.test(again.text), '同一件事每打一次招呼她就要说一遍')
  // 不用跟任何人说话也看得见：第四天去看那件外袍，它还是叠着的，但没人碰过
  const lookAtCloak = at => {
    const here = teleport(at, 'loc:queen_chamber')
    const menu = choose(here, 'open:item:queen_cloak').state
    const mark = labelled(menu, '打量')
    note(Boolean(mark), '外袍菜单里没有「打量」')
    if (!mark) return { state: back(menu), text: '' }
    const look = choose(menu, mark.id)
    return { state: back(look.state), text: look.text ?? '' }
  }
  const dayFourLook = lookAtCloak(state)
  state = dayFourLook.state
  note(/没有人碰过|没有人碰/.test(dayFourLook.text), `第四天打量外袍，看不出世界往前走（读到：${dayFourLook.text}）`)
  const dayOneLook = lookAtCloak(game.newGame(19))
  note(!/没有人碰/.test(dayOneLook.text), '第一天打量外袍，就说「这几天没有人碰过它」')
  // 已经开过这条线的人听不到——只有一直没开口的人才会撞上“世界自己走”
  let opened = teleport(game.newGame(17), 'loc:queen_chamber_door')
  const fresh = game.get(opened)
  addFact(fresh, 'queen_told_you_about_the_night(player)')
  opened = idleToDayFour(game.add(fresh))
  const afterLine = greet(opened, 'char:maid')
  note(!/不叠|没去碰/.test(afterLine.text), '已经听过那一夜的人，莉还在说她不叠了')
  console.log(`六、不介入到第四天：${problems.length ? '有问题' : '走通'}——莉说出夫人不叠了，只说一次；外袍上看得见这几天没人碰；开过线的人听不到`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 七、她肯听的那一句：告诉她 / 问她「王上还睡着」（review r3 第 43 行） ----------
{
  const state = teleport(game.newGame(21), 'loc:queen_chamber_door')
  game.rememberNames(game.get(state), game.world.name('char:king'))
  const tell = say(state, 'char:queen', 't:tell', 'p:tell.asleep', ['w0:char:king'])
  note(!/没在听/.test(tell.text), `告诉她「奥德里克还睡着」，她像没听见（读到：${tell.text}）`)
  note(/我知道|睡着/.test(tell.text), `告诉她王上还睡着，她没接这句（读到：${tell.text}）`)
  const ask = say(tell.state, 'char:queen', 't:ask', 'p:ask.asleep', ['w0:char:king'])
  note(/睡着|没醒过/.test(ask.text), `问她王上是不是还睡着，只得到一句复述（读到：${ask.text}）`)
  note(!/隔音/.test(tell.text), `没在下面看见过那三年，她也说「别在这条走廊里说」（读到：${tell.text}）`)
  // 在下面看见过那三年的人，同一句话她接得更深一层（和 b7 的粮仓线对接）
  const seen = game.get(teleport(game.newGame(22), 'loc:queen_chamber_door'))
  game.rememberNames(seen, game.world.name('char:king'))
  addFact(seen, 'you_saw_three_years_of_full(player)')
  const deeper = say(game.add(seen), 'char:queen', 't:tell', 'p:tell.asleep', ['w0:char:king'])
  note(!/没在听/.test(deeper.text), `看见过那三年的人告诉她王上还睡着，她像没听见（读到：${deeper.text}）`)
  note(/走廊|隔音/.test(deeper.text), `看见过那三年，她仍然只答一句就完了（读到：${deeper.text}）`)
  console.log(`七、王上还睡着：${problems.length ? '有问题' : '走通'}——告诉她、问她都有她自己的话，不是「没在听」`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 八、门与屋：准许之后那一步落地、进屋接住外袍（review r3 第 45 行） ----------
{
  let state = teleport(game.newGame(23), 'loc:queen_chamber_door')
  const fresh = game.get(state)
  addFact(fresh, 'queen_lets_you_in(player)')
  state = game.add(fresh)
  const wait = choices(state).find(choice => choice.label === '在这儿站一会儿')
  note(Boolean(wait), '王后寝宫外没有「在这儿站一会儿」')
  state = wait ? choose(state, wait.id).state : state
  note(has(state, 'you_were_told_which_door(player)'), '她让开之后，没有一句话说清这道门和往北那道门')
  state = choose(state, '王后寝宫的门').state
  const step = labelled(state, '推门进去')
  note(Boolean(step), '她让开之后，门的菜单里没有「推门进去」')
  const inside = step ? choose(state, step.id) : null
  note(inside !== null && /外袍|蜡烛/.test(inside?.text ?? ''), `进屋那一拍没有接住外袍/窗台（读到：${inside?.text ?? '（没有进屋）'}）`)
  console.log(`八、门与屋：${problems.length ? '有问题' : '走通'}——让开后一句说清两扇门，进屋接住外袍和蜡烛`)
  // 她让路了，但玩家不在门口：那句两扇门的话不该在别处听见（a2 的在场审计）
  {
    let away = teleport(game.newGame(24), 'loc:castle_hall')
    const patch = game.get(away)
    addFact(patch, 'queen_lets_you_in(player)')
    away = game.add(patch)
    const awayWait = choices(away).find(choice => choice.label === '在这儿站一会儿')
    if (awayWait) away = choose(away, awayWait.id).state
    note(!has(away, 'you_were_told_which_door(player)'), '人在大厅，却在别处听见了门口那句「往里是她的屋子」')
  }
  log.push(...problems)
  problems.length = 0
}

// ---------- 九、交王印：先写清因果再落结局（review r3 第 46 行） ----------
{
  let state = teleport(game.newGame(25), 'loc:queen_chamber_door')
  const fresh = game.get(state)
  addFact(fresh, 'holder(item:royal_seal, player)')
  state = game.add(fresh)
  state = choose(state, 'open:char:queen').state
  const give = labelled(state, '给东西')
  note(Boolean(give), '王后菜单没有「给东西」')
  state = give ? choose(state, give.id).state : state
  const seal = choices(state).find(choice => String(choice.label).includes('王印'))
  note(Boolean(seal), '给东西的选项里没有王印')
  const handed = seal ? choose(state, seal.id) : null
  if (handed) state = handed.state
  note(handed !== null && /队长|城门/.test(handed?.text ?? ''), `交王印之后没有交代谁接、权力怎么换手（读到：${handed?.text ?? '（没有交出）'}）`)
  note(has(state, 'ending(story:main, ending:new_ruler)'), '王印到了她手上，结局没有落下')
  // 她说了「北边那一层今天就解开」，就该真的解开：往北走得进国王寝宫（review：交了印还被同一句挡着）
  state = choose(state, '取消').state
  const north = choices(state).find(choice => choice.id === 'move:north')
  note(has(state, 'queen_lets_you_in(player)'), '交印之后她说了「北边那一层今天就解开」，世界却没把那条路解开')
  if (north) {
    const moved = choose(state, north.id)
    state = moved.state
    note(at(state, 'player') === 'loc:king_chamber', `交了印、她说北层解开，往北却还停在 ${at(state, 'player')}（读到：${moved.text ?? ''}）`)
  }
  console.log(`九、交王印：${problems.length ? '有问题' : '走通'}——她接过印、叫队长、解封那一层（往北真能过）、开城门，然后才落 new_ruler`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十、不用过她挡着的那道门：大厅 → 西走廊 → 小教堂 → 塔顶 → 她的屋子 ----------
//
// 从外庭进大厅那一道现在有门房（a1 的 r5 改动），不归这条线；这一段只走她屋子那一头。
{
  let state = teleport(game.newGame(27), 'loc:castle_hall')
  const route = [
    ['往西走', 'loc:castle_corridor'],
    ['往北走', 'loc:castle_chapel'],
    ['往北走', 'loc:castle_tower_top'],
    ['往北走', 'loc:queen_chamber']
  ]
  let arrival = ''
  for (const [dir, expected] of route) {
    const step = choices(state).find(choice => String(choice.id).startsWith('move:') && choice.label === dir)
    if (!step) {
      note(false, `在 ${at(state, 'player')} 没有「${dir}」——「从塔顶进她的屋子」这条路走不通`)
      break
    }
    const moved = choose(state, step.id)
    state = moved.state
    arrival = moved.text ?? ''
    note(at(state, 'player') === expected, `走了「${dir}」，到的却是 ${at(state, 'player')}（应该是 ${expected}）`)
  }
  note(at(state, 'player') === 'loc:queen_chamber', `大厅→西走廊→小教堂→塔顶→她的屋子 走到最后，人不在她屋里（在 ${at(state, 'player')}）`)
  note(!has(state, 'queen_lets_you_in(player)'), '从塔顶进去，世界却记成「她让你进了」——门那条路被顺手开掉了')
  note(at(state, 'char:queen') === 'loc:queen_chamber_door', `从塔顶进去时她不在门口（在 ${at(state, 'char:queen')}）`)
  note(/外袍|蜡烛/.test(arrival), `从塔顶进她屋里，屋里那两样东西没有接住（读到：${arrival}）`)
  state = choose(state, 'open:item:queen_cloak').state
  const take = labelled(state, '拿起来') ?? labelled(state, '拿起')
  note(Boolean(take), '从塔顶进去之后，外袍没有「拿起来」这一项')
  if (take) state = back(choose(state, take.id).state)
  note(has(state, 'holder(item:queen_cloak, player)'), '从塔顶进去拿不到外袍')
  console.log(`十、绕过那道门：${problems.length ? '有问题' : '走通'}——大厅→西走廊→小教堂→塔顶→她的屋子真的走得进去，不用她让路，屋里接得住外袍`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十一、回声不留在原地：小教堂那两行跪过的印子 ----------
{
  let state = takeTheCloak(game.newGame(31))
  state = teleport(state, 'loc:queen_chamber_door')
  state = askTheQueen(state).state
  state = askTheQueen(state).state
  note(has(state, 'queen_told_you_about_the_night(player)'), '第十一段：她没说那一夜，后面就无从验起')
  state = teleport(state, 'loc:castle_chapel')
  const standThere = list => list.find(choice => choice.label === '在这儿站一会儿')
  const first = standThere(choices(state))
  const answered = first ? choose(state, first.id) : null
  if (answered) state = answered.state
  note(answered !== null && /跪过的印子|小片蜡/.test(answered.text ?? ''), `听过那一夜之后站在小教堂里，那两行印子没有话说（读到：${answered?.text ?? '（这里没有「在这儿站一会儿」）'}）`)
  note(has(state, 'you_read_the_kneeling_place(player)'), '小教堂说了那两行印子，世界却没记下')
  const second = standThere(choices(state))
  const again = second ? choose(state, second.id) : null
  note(!again || !/跪过的印子/.test(again.text ?? ''), '同一句话每次站一会儿都要说一遍')
  // 还没听过那一夜的人，小教堂还是原来的样子
  let cold = teleport(game.newGame(32), 'loc:castle_chapel')
  const coldStand = standThere(choices(cold))
  const coldAnswer = coldStand ? choose(cold, coldStand.id) : null
  note(!coldAnswer || !/跪过的印子/.test(coldAnswer.text ?? ''), '还没听过那一夜，小教堂就先说了那两行印子')
  // 听过那一夜、但人不在小教堂：那两行印子不该追着他说话（a2 的在场审计）
  {
    let far = game.newGame(33)
    const patch = game.get(far)
    addFact(patch, 'queen_told_you_about_the_night(player)')
    far = teleport(game.add(patch), 'loc:castle_hall')
    const farWait = choices(far).find(choice => choice.label === '在这儿站一会儿')
    if (farWait) far = choose(far, farWait.id).state
    note(!has(far, 'you_read_the_kneeling_place(player)'), '人在大厅，小教堂那两行印子却在他耳边说话')
  }
  console.log(`十一、小教堂里的印子：${problems.length ? '有问题' : '走通'}——听过那一夜才说，只说一次`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十二、她问「你从哪儿拿的」：递回去、说「在我手上」都是回答 ----------
{
  // 递回去就是回答
  let state = takeTheCloak(game.newGame(51))
  state = teleport(state, 'loc:queen_chamber_door')
  state = askTheQueen(state).state
  note(has(state, 'queen_noticed_the_cloak(player)'), '第十二段：她还没认那件外袍')
  state = choose(state, 'open:char:queen').state
  state = choose(state, '给东西').state
  const cloak = choices(state).find(choice => String(choice.label).includes('外袍'))
  const given = cloak ? choose(state, cloak.id) : null
  if (given) state = given.state
  note(given !== null && /这儿拿的|椅子上/.test(given?.text ?? ''), `把外袍递回去之后，她没有回答她刚才那一问（读到：${given?.text ?? '（没有递）'}）`)
  note(has(state, 'queen_told_you_about_the_night(player)'), '递回去之后她没接着说出那一夜')
  note(has(state, 'knows(player, secret:kings_last_words)'), '她说了那一夜，玩家却没记下「他最后一句话」——跟总管那边的话就接不上')

  // 说「在我手上」也是回答
  let other = takeTheCloak(game.newGame(52))
  other = teleport(other, 'loc:queen_chamber_door')
  other = askTheQueen(other).state
  const said = say(other, 'char:queen', 't:tell', 'p:tell.hold', ['w0:item:queen_cloak', 'w1:player'])
  other = said.state
  note(/椅子上/.test(said.text), `说「外袍在我手上」，她像没听见（读到：${said.text}）`)
  note(has(other, 'queen_told_you_about_the_night(player)'), '说「在我手上」之后，她没有接着说出那一夜')
  console.log(`十二、回答她那一问：${problems.length ? '有问题' : '走通'}——递回去、说「在我手上」都接得住，说完还记下「他最后一句话」`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十三、手里拿着袍子许诺：她当面说「它在你手上」，放回去才收得掉 ----------
{
  let state = takeTheCloak(game.newGame(53))
  state = teleport(state, 'loc:queen_chamber_door')
  state = askTheQueen(state).state
  state = askTheQueen(state).state
  note(has(state, 'queen_told_you_about_the_night(player)'), '第十三段：她没说那一夜')
  const promised = say(state, 'char:queen', 't:promise', 'p:promise.nottake', ['w0:item:queen_cloak'])
  state = promised.state
  note(/在你手上/.test(promised.text), `手里拿着袍子许诺，她却点了头（读到：${promised.text}）`)
  note(!has(state, 'queen_told_you_to_keep_it(player)'), '手里拿着袍子许诺，她还是把「这件事就这么算了」收下了')
  // 真放回去之后，这句保证才收得掉
  state = choose(state, 'open:char:queen').state
  state = choose(state, '给东西').state
  const cloak = choices(state).find(choice => String(choice.label).includes('外袍'))
  if (cloak) state = choose(state, cloak.id).state
  note(has(state, 'queen_told_you_to_keep_it(player)'), '把外袍还回去，她仍然不收「别让这件事传出去」')
  console.log(`十三、拿着袍子许诺：${problems.length ? '有问题' : '走通'}——她当面说「它在你手上」，放回去之后这句保证才收得掉`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十四、把外袍交给莉：她不敢接，双手缩回去，袍子还给你 ----------
{
  let state = takeTheCloak(game.newGame(54))
  state = teleport(state, 'loc:queen_chamber_door')
  state = choose(state, 'open:char:maid').state
  state = choose(state, '给东西').state
  const cloak = choices(state).find(choice => String(choice.label).includes('外袍'))
  const given = cloak ? choose(state, cloak.id) : null
  if (given) state = given.state
  note(given !== null && /不敢拿|你自己给/.test(given?.text ?? ''), `把外袍交给莉，她只是通用答谢（读到：${given?.text ?? '（没有交）'}）`)
  note(has(state, 'holder(item:queen_cloak, player)'), '莉说不敢拿，袍子却不在玩家手上了')
  console.log(`十四、把外袍交给莉：${problems.length ? '有问题' : '走通'}——她把手背到身后，袍子还给你`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十五、回声到城外：那个从王城来的人（他的话被玩家改动） ----------
{
  const waitHere = state => {
    const wait = choices(state).find(choice => choice.label === '在这儿站一会儿') ?? choices(state).find(choice => choice.id === 'wait')
    return wait ? choose(state, wait.id).state : state
  }
  const meetTheCourier = state => {
    state = teleport(state, 'loc:village_road_fork')
    for (let i = 0; i < 40 && !has(state, 'arrived(char:king_courier)'); i++) state = waitHere(state)
    note(has(state, 'arrived(char:king_courier)'), '第十五段：从王城来的人没走到岔口，这条回声就无处可落')
    return state
  }
  const greetTheCourier = state => say(state, 'char:king_courier', 't:greet', 'p:greet.where', ['w0:loc:village_road_fork'])

  // (1) 她下楼去说之后，玩家把「王后在大厅」说给这个从王城来的人听
  let state = teleport(game.newGame(61), 'loc:night_room')
  state = choose(state, 'open:item:night_roster').state
  const read = labelled(state, '读上面的字')
  if (read) state = back(choose(state, read.id).state)
  state = teleport(state, 'loc:queen_chamber_door')
  state = askTheQueen(state).state
  note(has(state, 'queen_told_you_about_the_night(player)'), '第十五段（一）：她没说那一夜')
  state = teleport(state, 'loc:castle_hall')
  state = say(state, 'char:steward', 't:tell', 'p:tell.know', ['w0:char:queen', 'w1:secret:kings_last_words']).state
  state = teleport(state, 'loc:queen_chamber_door')
  state = askTheQueen(state).state
  note(has(state, 'queen_will_speak_in_the_hall(player)'), '第十五段（一）：她没去大厅，后面的话就落不下来')
  state = meetTheCourier(state)
  const toldWhere = say(state, 'char:king_courier', 't:tell', 'p:tell.where', ['w0:char:queen', 'w1:loc:castle_hall'])
  state = toldWhere.state
  note(/大厅/.test(toldWhere.text), `把「王后在大厅」说给王城来的人，他没接（读到：${toldWhere.text}）`)
  note(has(state, 'the_courier_knows_she_came_down(player)'), '他听见了，世界却没记下')
  const again = greetTheCourier(state)
  note(!/大厅？不是顶层/.test(again.text), '同一件事，他每次打招呼都要再问一遍')

  // (2) 带着外袍出城：他认得那件衣裳
  let cloak = takeTheCloak(game.newGame(62))
  cloak = teleport(cloak, 'loc:queen_chamber_door')
  cloak = askTheQueen(cloak).state
  cloak = askTheQueen(cloak).state
  cloak = teleport(cloak, 'loc:castle_hall')
  cloak = waitHere(cloak)
  cloak = teleport(cloak, 'loc:castle_outer')
  cloak = waitHere(cloak)
  note(has(cloak, 'you_took_her_burden(player)'), '第十五段（二）：带着外袍出了城堡，世界没记下')
  cloak = meetTheCourier(cloak)
  const sawCloak = greetTheCourier(cloak)
  note(/小王冠|不是你的/.test(sawCloak.text), `抱着那件外袍站到他面前，他没认出来（读到：${sawCloak.text}）`)
  note(has(sawCloak.state, 'the_courier_saw_the_cloak(player)'), '他认出来了，世界却没记下')

  // (3) 交王印之后：他背了四天的那句话换掉
  let seal = teleport(game.newGame(63), 'loc:night_room')
  seal = choose(seal, 'open:item:royal_seal').state
  const takeSeal = labelled(seal, '拿起来') ?? labelled(seal, '拿起')
  note(Boolean(takeSeal), '值夜室里的王印没有「拿起来」')
  if (takeSeal) seal = back(choose(seal, takeSeal.id).state)
  note(has(seal, 'holder(item:royal_seal, player)'), '王印拿不到手上')
  seal = teleport(seal, 'loc:queen_chamber_door')
  seal = choose(seal, 'open:char:queen').state
  seal = choose(seal, '给东西').state
  const sealChoice = choices(seal).find(choice => String(choice.label).includes('王印'))
  if (sealChoice) seal = back(choose(seal, sealChoice.id).state)
  note(has(seal, 'ending(story:main, ending:new_ruler)'), '第十五段（三）：把王印交给王后，没落 new_ruler')
  seal = meetTheCourier(seal)
  const another = greetTheCourier(seal)
  note(/另一句|门是她开的/.test(another.text), `交印之后再见他，他还在说「封了第四回」（读到：${another.text}）`)
  note(has(another.state, 'the_courier_carries_another_sentence(player)'), '他换了说法，世界却没记下')

  // (4) 把「王上还睡着」告诉从王城来的人
  let sleep = teleport(game.newGame(64), 'loc:night_room')
  sleep = choose(sleep, 'open:item:night_roster').state
  const readSleep = labelled(sleep, '读上面的字')
  if (readSleep) sleep = back(choose(sleep, readSleep.id).state)
  sleep = teleport(sleep, 'loc:queen_chamber_door')
  sleep = askTheQueen(sleep).state
  note(has(sleep, 'queen_told_you_about_the_night(player)'), '第十五段（四）：读过排班表再问她，她还是没说那一夜')
  sleep = meetTheCourier(sleep)
  game.rememberNames(game.get(sleep), game.world.name('char:king'))
  const toldSleep = say(sleep, 'char:king_courier', 't:tell', 'p:tell.asleep', ['w0:char:king'])
  note(/还睡着|这句话比/.test(toldSleep.text), `把「王上还睡着」告诉他，他只应了一声（读到：${toldSleep.text}）`)
  note(has(toldSleep.state, 'you_told_the_courier_he_still_sleeps(player)'), '他听见了，世界却没记下')

  // (5) 谁也没碰这条线，日子照旧过去：他还在岔口站着，自己开始算日子
  let idle = meetTheCourier(game.newGame(65))
  for (let i = 0; i < 200 && (game.get(idle).numbers['day(world)'] ?? 1) < 5; i++) idle = waitHere(idle)
  note((game.get(idle).numbers['day(world)'] ?? 1) >= 5, `在岔口站了 200 拍还没到第五天（第 ${game.get(idle).numbers['day(world)']} 天）`)
  note(!has(idle, 'queen_told_you_about_the_night(player)'), '第十五段（五）：这一段本该是「没碰过那条线」')
  // 他打招呼那句话不能被这条挤掉：主线还靠它把玩家引到那座封着的楼
  const hook = greetTheCourier(idle)
  note(!/站了五天/.test(hook.text), `第五天他一开口先说自己在算日子，把「封了第四回」那句挤掉了（读到：${hook.text}）`)
  game.rememberNames(game.get(hook.state), game.world.word('secret:castle_sealed'))
  const waiting = say(hook.state, 'char:king_courier', 't:ask', 'p:ask.know', ['w0:char:king_courier', 'w1:secret:castle_sealed'])
  note(/站了五天|路引/.test(waiting.text), `第五天问他封楼的事，他还像第一天那样（读到：${waiting.text}）`)
  note(has(waiting.state, 'the_courier_is_still_waiting(player)'), '他说了自己在算日子，世界却没记下')

  console.log(`十五、城外的回声：${problems.length ? '有问题' : '走通'}——她下楼的事有人带到岔口；那件外袍在城外被认出来；交印之后他换一句话背回去；王上还睡着这句话他带走；谁也没碰，他第五天还在算日子`)
  log.push(...problems)
  problems.length = 0
}


// ---------- 十六、她被叫来时，莉真的走过来（r5 I939a5a5b） ----------
{
  let state = teleport(game.newGame(71), 'loc:queen_chamber_door')
  let refused = null
  let refusalText = ''
  for (const seed of [13, 14, 15, 16, 71, 72]) {
    let trial = teleport(game.newGame(seed), 'loc:queen_chamber_door')
    trial = choose(trial, 'open:char:queen').state
    const request = labelled(trial, '请求她让开')
    if (!request) break
    const asked = choose(trial, request.id)
    trial = choose(asked.state, '取消').state
    if (has(trial, 'queen_had_you_watched(player)') && !has(trial, 'queen_lets_you_in(player)')) { refused = trial; refusalText = asked.text ?? ''; break }
  }
  note(Boolean(refused), '第十六段：找不到一次真的被赶回来的状态')
  if (refused) {
    state = refused
    note(/看着这道门/.test(refusalText), `敲门被赶的那一拍，说叫了「莉」，莉却没有真的走过来（读到：${refusalText}）`)
    note(has(state, 'the_maid_came_when_she_was_called(player)'), '莉来了，世界却没记下')
    const wait = choices(state).find(choice => choice.label === '在这儿站一会儿')
    const second = wait ? choose(state, wait.id) : null
    note(!second || !/看着这道门/.test(second.text ?? ''), '同一件事，莉每次都要再说一遍')
  }
  // 她说「进来」之后，门开着一条缝，要有话说
  let sit = teleport(game.newGame(73), 'loc:queen_chamber_door')
  const patch = game.get(sit)
  addFact(patch, 'the_queen_opened_her_door(player)')
  sit = game.add(patch)
  const waitThere = choices(sit).find(choice => choice.label === '在这儿站一会儿')
  const cracked = waitThere ? choose(sit, waitThere.id) : null
  note(cracked !== null && /一条缝|推开/.test(cracked.text ?? ''), `她说过「进来」之后，站在门外没有一句话说门开着一条缝（读到：${cracked?.text ?? '（这里没有「在这儿站一会儿」）'}）`)
  console.log(`十六、她被叫来时：${problems.length ? '有问题' : '走通'}——敲门被赶后莉真的走过来，只说一次；她说过「进来」之后，门缝有话说`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十七、外袍在手 / 没人再碰：两件事在眼前分得开（r5 I2e087991、Ic57bde58） ----------
{
  const enterHerRoom = state => {
    state = choose(state, '王后寝宫的门').state
    const inside = labelled(state, '推门进去')
    if (!inside) throw new Error('门菜单里没有「推门进去」')
    return choose(state, inside.id)
  }
  // (1) 手上有外袍：椅子上是空的
  let hand = takeTheCloak(game.newGame(74))
  hand = teleport(hand, 'loc:queen_chamber_door')
  const openDoor = game.get(hand)
  addFact(openDoor, 'queen_lets_you_in(player)')
  hand = game.add(openDoor)
  const carried = enterHerRoom(hand)
  hand = carried.state
  note(/椅子空|椅子上空/.test(carried.text ?? ''), `抱着外袍进屋，里面还说椅子上叠着它（读到：${carried.text ?? '（没进去）'}）`)
  const lookHeld = (() => {
    let menu = choose(hand, 'open:player').state
    const item = choices(menu).find(choice => String(choice.label).includes('外袍'))
    if (!item) return { state: back(menu), text: '（手上菜单里没有外袍）' }
    menu = choose(menu, item.id).state
    const look = labelled(menu, '打量')
    if (!look) return { state: back(menu), text: '（外袍菜单里没有打量）' }
    const answer = choose(menu, look.id)
    return { state: back(answer.state), text: answer.text ?? '' }
  })()
  note(/你抱着它|在你怀里/.test(lookHeld.text), `外袍在你手上，打量它却说它还在椅子上（读到：${lookHeld.text}）`)
  note(has(lookHeld.state, 'the_cloak_is_in_your_hands(player)'), '世界没记下「它在你手上」')
  // (2) 第四天以后走进去：还叠着，但边上落了灰、蜡烛没点过
  let idle = teleport(game.newGame(75), 'loc:queen_chamber_door')
  for (let i = 0; i < 220 && (game.get(idle).numbers['day(world)'] ?? 1) < 5; i++) {
    const wait = choices(idle).find(choice => choice.label === '在这儿站一会儿')
    if (!wait) break
    idle = choose(idle, wait.id).state
  }
  note((game.get(idle).numbers['day(world)'] ?? 1) >= 5, `第十七段：站了 220 拍还没到第五天（第 ${game.get(idle).numbers['day(world)']} 天）`)
  const idlePatch = game.get(idle)
  addFact(idlePatch, 'queen_lets_you_in(player)')
  idle = game.add(idlePatch)
  const late = enterHerRoom(idle)
  note(/灰|没点过/.test(late.text ?? ''), `第五天走进她的屋子，看不出这几天没人动过（读到：${late.text ?? '（没进去）'}）`)
  note(!/叠着/.test(late.text ?? '') || /没人动过|没点过/.test(late.text ?? ''), '第五天还像第一天那样写')
  console.log(`十七、外袍在眼前：${problems.length ? '有问题' : '走通'}——手上有它时椅子是空的、打量也是在你怀里；第五天进去，灰和没点过的蜡烛在眼前`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十八、塔梯：削木头的人说清白天为什么上不去（r5 I6e133101） ----------
{
  const standAt = state => {
    const wait = choices(state).find(choice => choice.label === '在这儿站一会儿')
    const answer = wait ? choose(state, wait.id) : null
    return { state: answer ? answer.state : state, text: answer?.text ?? '' }
  }
  let day = teleport(game.newGame(76), 'loc:castle_tower_stairs')
  const stand = standAt(day)
  day = stand.state
  note(/队长的本子|等天黑/.test(stand.text), `白天站在塔梯上，没有人说清为什么上不去（读到：${stand.text}）`)
  note(has(day, 'the_whittler_told_you_why(player)'), '削木头的人说了，世界却没记下')
  const up = choices(day).find(choice => choice.id === 'move:north')
  if (up) day = choose(day, up.id).state
  note(at(day, 'player') === 'loc:castle_tower_stairs', `白天往塔梯上走，人却上去了（到了 ${at(day, 'player')}）`)
  // 手上有队长的本子：不挡，也就不该说「等天黑」
  let book = teleport(game.newGame(77), 'loc:castle_tower_stairs')
  const bookPatch = game.get(book)
  setValueFact(bookPatch, 'holder', 'item:order_book', PLAYER)
  book = game.add(bookPatch)
  const bookStand = standAt(book)
  note(!/等天黑/.test(bookStand.text), `手上有队长的本子，还说「等天黑」（读到：${bookStand.text}）`)
  console.log(`十八、塔梯白天：${problems.length ? '有问题' : '走通'}——削木头的人说清要本子、不然等到天黑；有本子就不必等`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 十九、掌权之后的大厅：一眼看得出来换了手（r5 I258b6950） ----------
{
  let state = teleport(game.newGame(78), 'loc:night_room')
  state = choose(state, 'open:item:royal_seal').state
  const take = labelled(state, '拿起来') ?? labelled(state, '拿起')
  if (take) state = back(choose(state, take.id).state)
  state = teleport(state, 'loc:queen_chamber_door')
  state = choose(state, 'open:char:queen').state
  state = choose(state, '给东西').state
  const seal = choices(state).find(choice => String(choice.label).includes('王印'))
  if (seal) state = back(choose(state, seal.id).state)
  note(has(state, 'ending(story:main, ending:new_ruler)'), '第十九段：交印没有落下 new_ruler')
  state = teleport(state, 'loc:castle_hall')
  const wait = choices(state).find(choice => choice.label === '在这儿站一会儿')
  const answer = wait ? choose(state, wait.id) : null
  if (answer) state = answer.state
  note(answer !== null && /矮桌|文书|铜镇/.test(answer.text ?? ''), `掌权之后站在大厅里，看不出换了手（读到：${answer?.text ?? '（这里没有「在这儿站一会儿」）'}）`)
  note(has(state, 'the_hall_has_changed_hands(player)'), '大厅变了，世界却没记下')
  console.log(`十九、大厅换了手：${problems.length ? '有问题' : '走通'}——王座旁的矮桌、文书和铜镇，一眼看得见`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 二十、蓟：接住你说的是哪件事，不再一律回「夜里别站灯下」（r5 Iaf9aeba1 等） ----------
{
  let state = teleport(game.newGame(79), 'loc:castle_kitchen')
  const sayGreet = (state, template, word) => {
    state = choose(state, 'open:char:kitchen_girl').state
    state = choose(state, '说话').state
    state = choose(state, 't:greet').state
    const tpl = choices(state).find(choice => choice.id === template)
    note(Boolean(tpl), `蓟没有「${template}」这个说法`)
    if (!tpl) return { state: back(state), text: '' }
    state = choose(state, tpl.id).state
    const pick = choices(state).find(choice => choice.id === word)
    if (!pick) return { state: back(state), text: `（候选里没有 ${word}）` }
    const answer = choose(state, pick.id)
    return { state: back(answer.state), text: answer.text ?? '' }
  }
  game.rememberNames(game.get(state), ['loc:city_gate_south', 'loc:market_east'].map(game.world.name).join('。'))
  const leaving = sayGreet(state, 'p:greet.heading', 'w0:loc:city_gate_south')
  note(!/别站灯底下/.test(leaving.text), `说「我往王城去」，蓟还是那句「夜里别站灯底下」（读到：${leaving.text}）`)
  note(/锅|走/.test(leaving.text), `说「我往王城去」，她没接你要走这件事（读到：${leaving.text}）`)
  const here = sayGreet(leaving.state, 'p:greet.where', 'w0:loc:market_east')
  note(!/别站灯底下/.test(here.text), `说「我在市集东头」，蓟还是那句「夜里别站灯底下」（读到：${here.text}）`)
  note(/地方|锅/.test(here.text), `说「我在市集东头」，她没接（读到：${here.text}）`)
  const notHere = sayGreet(here.state, 'p:greet.not_yet', 'w0:loc:city_gate_south')
  note(!/别站灯底下/.test(notHere.text), `说「我还没到南门」，蓟还是那句「夜里别站灯底下」（读到：${notHere.text}）`)
  note(/锅|一个人/.test(notHere.text), `说「我还没到南门」，她没接（读到：${notHere.text}）`)
  console.log(`二十、蓟的回答：${problems.length ? '有问题' : '走通'}——往王城去、说自己在哪儿、说还没到，三种各有一句，不再一律「夜里别站灯下」`)
  log.push(...problems)
  problems.length = 0
}

console.log('')

if (log.length) {
  console.log(`问题 ${log.length} 条：`)
  for (const line of log) console.log(`  · ${line}`)
  process.exitCode = 1
} else {
  console.log('三个入口、三种收场都走得通：替她瞒、让她说出去、你替她担；没开口就还外袍也不会被吞掉；门被挡死时「在门外坐下」能等到她开自己的寝宫门（往北那条路仍得她让开）；一直没开口的人，第四天会从莉那里听见夫人不再叠那件外袍。')
}
