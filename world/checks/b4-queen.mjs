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
const askTheQueen = state => say(state, 'char:queen', 't:ask', 'p:ask.know', ['w0:char:queen', 'w1:secret:kings_last_words'])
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

  const fresh = game.get(state)
  addFact(fresh, 'queen_had_you_watched(player)')
  state = game.add(fresh)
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

console.log('')
if (log.length) {
  console.log(`问题 ${log.length} 条：`)
  for (const line of log) console.log(`  · ${line}`)
  process.exitCode = 1
} else {
  console.log('三个入口、三种收场都走得通：替她瞒、让她说出去、你替她担；没开口就还外袍也不会被吞掉；门被挡死时「在门外坐下」能等到她开自己的寝宫门（往北那条路仍得她让开）；一直没开口的人，第四天会从莉那里听见夫人不再叠那件外袍。')
}
