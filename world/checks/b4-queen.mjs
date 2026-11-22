// 支线「她每天叠的那件外袍」（王后伊瑟）走一遍：三个入口 → 那一夜 → 三种收场。
//
//   node checks/b4-queen.mjs
//
// 一、替她瞒：拿着外袍去门口，她开口；把外袍还给她，她说「别让这件事传出去」。
// 二、让她说出去：读过值夜室的排班表再问她；然后把她知道这件事说给总管听；她真的下楼。
// 三、你替她担：从莉那里听来蜡烛的事再问她；把外袍带出城堡，世界记下这件事。
//
// 这条检查不看规则文件长什么样，只看玩家真走的时候话说不说得出口、每一条路是不是都走得通。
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
const labelled = (state, label) => choices(state).find(choice => choice.label === label)
const teleport = (state, place) => {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  return game.add(fresh)
}
const back = state => {
  for (let i = 0; i < 4 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}

/** 跟一个人打招呼；返回 { state, text } */
const greet = (state, who) => {
  state = choose(state, `open:${who}`).state
  state = choose(state, '说话').state
  state = choose(state, 't:greet').state
  const template = choices(state).find(choice => String(choice.id).startsWith('p:'))
  state = choose(state, template.id).state
  const word = choices(state).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
  const answer = choose(state, word.id)
  return { state: back(answer.state), text: answer.text ?? '' }
}

/** 问一个人「你知不知道某件事」 */
const askKnow = (state, who, secret) => {
  state = choose(state, `open:${who}`).state
  state = choose(state, '说话').state
  state = choose(state, 't:ask').state
  const template = choices(state).find(choice => choice.id === 'p:ask.know')
  note(Boolean(template), `${who} 没有「问对方知不知道这件内情」`)
  state = choose(state, template.id).state
  state = choose(state, `w0:${who}`).state
  const word = choices(state).find(choice => choice.id === `w1:${secret}`)
  note(Boolean(word), `${who} 的候选里没有 ${secret}`)
  const answer = choose(state, word.id)
  return { state: back(answer.state), text: answer.text ?? '' }
}

/** 跟一个人说「某个人知不知道某件事」 */
const tellKnow = (state, who, about, secret) => {
  state = choose(state, `open:${who}`).state
  state = choose(state, '说话').state
  state = choose(state, 't:tell').state
  const template = choices(state).find(choice => choice.id === 'p:tell.know')
  if (!template) throw new Error('没有「说他知不知情」这个说法')
  state = choose(state, template.id).state
  const person = choices(state).find(choice => choice.id === `w0:${about}`)
  if (!person) {
    problems.push(`跟 ${who} 说话时，选项里没有 ${about}（说不了「王后知道」）`)
    return { state: back(state), text: '' }
  }
  state = choose(state, person.id).state
  const word = choices(state).find(choice => choice.id === `w1:${secret}`)
  if (!word) {
    problems.push(`说「${about}知道」时没有 ${secret} 这个词`)
    return { state: back(state), text: '' }
  }
  const answer = choose(state, word.id)
  return { state: back(answer.state), text: answer.text ?? '' }
}

/** 拿起外袍（它按「拿起来」的规矩放在王后寝宫里） */
const takeTheCloak = state => {
  state = teleport(state, 'loc:queen_chamber')
  state = choose(state, 'open:item:queen_cloak').state
  const take = labelled(state, '拿起来') ?? labelled(state, '拿起')
  note(Boolean(take), '外袍没有「拿起来」这一项')
  state = choose(state, take.id).state
  state = back(state)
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

// ---------- 一、替她瞒（入口：外袍） ----------
{
  let state = game.newGame(3)
  state = takeTheCloak(state)
  state = teleport(state, 'loc:queen_chamber_door')
  let answer = greet(state, 'char:queen')
  state = answer.state
  note(has(state, 'queen_noticed_the_cloak(player)'), '拿着外袍去门口，她没有注意到（第一站没开）')
  answer = greet(state, 'char:queen')
  state = answer.state
  note(has(state, 'queen_told_you_about_the_night(player)'), '第二次去她还是没说那一夜')
  answer = giveTheCloak(state)
  state = answer.state
  note(has(state, 'queen_told_you_to_keep_it(player)'), '把外袍还给她，她没说「别让这件事传出去」')
  const maid = greet(state, 'char:maid')
  state = maid.state
  note(/没发生过|谢谢你/.test(maid.text), '莉没有对这件事有任何反应')
  console.log(`一、替她瞒：${problems.length ? '有问题' : '走通'}——看得出外袍 ${has(state, 'queen_noticed_the_cloak(player)')}，说了那一夜 ${has(state, 'queen_told_you_about_the_night(player)')}，让你瞒住 ${has(state, 'queen_told_you_to_keep_it(player)')}，把负担带出去 ${has(state, 'you_took_her_burden(player)')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 二、让她说出去（入口：值夜室的排班表） ----------
{
  let state = game.newGame(5)
  state = teleport(state, 'loc:night_room')
  state = choose(state, 'open:item:night_roster').state
  const read = labelled(state, '读上面的字')
  note(Boolean(read), '排班表没有「读上面的字」')
  if (read) state = back(choose(state, read.id).state)
  note(has(state, 'read(player, item:night_roster)'), '读了排班表，世界没记下「读过」')
  state = teleport(state, 'loc:queen_chamber_door')
  let answer = greet(state, 'char:queen')
  state = answer.state
  note(has(state, 'queen_told_you_about_the_night(player)'), '拿着「读过排班表」来问她，她还是没说那一夜')
  state = teleport(state, 'loc:castle_hall')
  answer = tellKnow(state, 'char:steward', 'char:queen', 'secret:kings_last_words')
  state = answer.state
  note(has(state, 'you_told_the_steward_the_queen_knows(player)'), '跟总管说「王后知道」，他没接住')
  state = teleport(state, 'loc:queen_chamber_door')
  answer = greet(state, 'char:queen')
  state = answer.state
  note(has(state, 'queen_will_speak_in_the_hall(player)'), '她答应去说，世界没记下')
  note(at(state, 'char:queen') === 'loc:castle_hall', `她说要去说，人却还在 ${at(state, 'char:queen')}`)
  note(has(state, 'queen_lets_you_in(player)'), '她下楼了，门却没有留给你')
  state = teleport(state, 'loc:castle_hall')
  answer = greet(state, 'char:steward')
  state = answer.state
  note(/下楼/.test(answer.text), '她下楼之后，总管没有提这件事')
  console.log(`二、让她说出去：${problems.length ? '有问题' : '走通'}——她说那一夜 ${has(state, 'queen_told_you_about_the_night(player)')}，告诉总管 ${has(state, 'you_told_the_steward_the_queen_knows(player)')}，她下楼 ${has(state, 'queen_will_speak_in_the_hall(player)')}，门开了 ${has(state, 'queen_lets_you_in(player)')}`)
  log.push(...problems)
  problems.length = 0
}

// ---------- 三、你替她担（入口：莉说的蜡烛） ----------
{
  let state = game.newGame(7)
  state = takeTheCloak(state)
  state = teleport(state, 'loc:queen_chamber_door')
  const maid = askKnow(state, 'char:maid', 'secret:queen_grief')
  state = maid.state
  note(has(state, 'knows(player, secret:queen_grief)'), '莉说了蜡烛，玩家却没有知道这件事')
  let answer = greet(state, 'char:queen')
  state = answer.state
  answer = greet(state, 'char:queen')
  state = answer.state
  note(has(state, 'queen_told_you_about_the_night(player)'), '知道蜡烛的事再问她，她还是没说那一夜')
  // 把外袍带出城堡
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
  answer = greet(state, 'char:queen')
  state = answer.state
  note(/藏/.test(answer.text), '再见她时，她没有问你把它藏哪儿了')
  console.log(`三、你替她担：${problems.length ? '有问题' : '走通'}——知道蜡烛 ${has(state, 'knows(player, secret:queen_grief)')}，说了那一夜 ${has(state, 'queen_told_you_about_the_night(player)')}，把东西带出去 ${has(state, 'you_took_her_burden(player)')}`)
  log.push(...problems)
}

console.log('')
if (log.length) {
  console.log(`问题 ${log.length} 条：`)
  for (const line of log) console.log(`  · ${line}`)
  process.exitCode = 1
} else {
  console.log('三个入口、三种收场都走得通：替她瞒、让她说出去、你替她担。')
}
