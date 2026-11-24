// 主线接缝：村里的调查被带到王上身上（布兰这条第二路）。
//
//   node checks/a1-priest-bridge.mjs
//
// 一、什么都不知道时跟他打招呼：他不提旗，只说王上还没醒。
// 二、先「把村里这几天的事说给他听」（祭台上的动作），再问出「旗是恩德摘的」（secret:flag_taken）
//     → 他反问「谁摘的」，并说清旗是全村替城里担的那一个月。
// 三、还没查出「城里让人摘的」→ 再见他只催一句，并把路指到「那个摘旗的人那几天跟谁说过话」；只催一次。
// 四、问出 secret:flag_other_version → 他自己接过去：那一夜他送王到水边、他看见了什么、王为什么没再醒。
//    这一档不给判定：查过村子的玩家不必再掷骰；判定那条路（祭台「请他开口」）仍然在，是快的、轮不到村子。
// 五、读过那半张残信（他在场）的玩家，同一档多一段：信是王上写的，那夜水边还有宫里人的衣裳。
// 六、没先说村里的事，只是知道旗：他不用村子的口吻接话——这条路要玩家先开口。
// 七、没查村子的人仍然能靠「请他开口」推进（第二路不许把判定那条路挤掉）。
// 八、回声：客栈·后堂的老柯看见他站在门槛上——只一次，不评价玩家。
//
// 这条检查不看规则文件长什么样，只看玩家真走的时候：话说不说得出口、事实有没有落下、有没有重复。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, addFact } from '../engine/model.mjs'

const game = await createGame()
const problems = []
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
const has = (state, fact) => facts(state).some(item => item.includes(fact))
const teleport = (state, place) => {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  return game.add(fresh)
}
const learn = (state, ...texts) => {
  const fresh = game.get(state)
  for (const text of texts) addFact(fresh, text)
  return game.add(fresh)
}
const back = state => {
  for (let i = 0; i < 6 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}
const greet = (state, who) => {
  let answer = choose(state, `open:${who}`); state = answer.state
  answer = choose(state, '说话'); state = answer.state
  answer = choose(state, 't:greet'); state = answer.state
  const template = choices(state).find(choice => String(choice.id).startsWith('p:'))
  if (template) { answer = choose(state, template.id); state = answer.state }
  const word = choices(state).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
  answer = choose(state, word.id)
  return { state: back(answer.state), text: answer.text ?? '' }
}
// 祭台上那个动作：把村里这几天的事说给他听
const tellHimAboutTheVillage = state => {
  const answer = choose(state, '把村里这几天的事说给他听')
  return { state: back(answer.state), text: answer.text ?? '' }
}
const stage = state => facts(state).find(fact => fact.startsWith('stage(')) ?? '(没有阶段)'
const startAtAltar = seed => teleport(game.newGame(seed), 'loc:chapel_altar')
// 玩家总会先见他一面（他先说出「王上还没有醒」）；第二面才轮到他问旗。
const metPriest = state => greet(state, 'char:old_priest').state

// 一、空手开口：不该提旗
{
  let state = startAtAltar(21)
  const step = greet(state, 'char:old_priest')
  state = step.state
  if (/旗/.test(step.text)) problems.push('什么都没查的时候，布兰就先提了旗——他只在玩家把村里的事说出来以后才问')
  if (!/王上/.test(step.text)) problems.push('空手开口时他没提王上——开局这一面至少要说出「王上还没醒」')
  console.log(`一、空手开口：${/旗/.test(step.text) ? '不对' : '他没提旗'}`)
}

// 二、先说村里的事、并且问出旗是谁摘的 → 他反问
{
  let state = startAtAltar(22)
  state = metPriest(state)
  state = learn(state, 'knows(player, secret:flag_taken)')
  const said = tellHimAboutTheVillage(state)
  state = said.state
  if (!has(state, 'you_told_the_priest_about_the_village(player)')) problems.push('「把村里这几天的事说给他听」这个动作没有落事实，下面那几步就接不上')
  if (!said.text.includes('问得对')) problems.push('他把话说完，没有那句「问得对，我才答得出来」——玩家不知道接下来该问什么')
  const step = greet(state, 'char:old_priest')
  state = step.state
  if (!step.text.includes('谁摘的')) problems.push('把村里的事说给他、也知道旗被摘了以后，他没有反问「谁摘的」')
  if (!step.text.includes('作保') && !step.text.includes('担')) problems.push('他没说清旗意味着什么（替城里担/作保）——玩家不知道为什么问旗')
  if (!has(state, 'priest_asked_about_the_flag(player)')) problems.push('问过旗这件事没有落成事实，下一站接不上')
  console.log(`二、他反问旗：${step.text.includes('谁摘的') ? '走通' : '没走通'}`)
}

// 三、还没查回来 → 只催一次
{
  let state = startAtAltar(23)
  state = metPriest(state)
  state = learn(state, 'knows(player, secret:flag_taken)')
  state = tellHimAboutTheVillage(state).state
  state = greet(state, 'char:old_priest').state
  const second = greet(state, 'char:old_priest')
  state = second.state
  if (!second.text.includes('问出来了')) problems.push('还没查回来时再打招呼，他没有把上回那一句接上')
  if (!second.text.includes('跟谁说过话')) problems.push('催的那一句没有把路指到「摘旗的人那几天跟谁说过话」')
  if (!has(state, 'priest_waited_for_the_answer(char:old_priest)')) problems.push('催过一次没有落事实，下一次可能还催')
  const third = greet(state, 'char:old_priest')
  state = third.state
  if (third.text.includes('问出来了')) problems.push('同一次停留里他催了第二遍——催一次就够')
  console.log(`三、只催一次：${second.text.includes('问出来了') ? '走通' : '没走通'}`)
}

// 四、问出「城里让人摘的」 → 他自己接过去，不用掷骰
{
  let state = startAtAltar(24)
  state = metPriest(state)
  state = learn(state, 'knows(player, secret:flag_taken)')
  state = tellHimAboutTheVillage(state).state
  state = greet(state, 'char:old_priest').state
  state = learn(state, 'knows(player, secret:flag_other_version)')
  const step = greet(state, 'char:old_priest')
  state = step.state
  if (!has(state, 'knows(player, secret:kings_sleep)')) problems.push('查出城里让人摘旗以后，他还是不说王上那一夜——这条第二路断了')
  if (!step.text.includes('水边')) problems.push('他说的那一夜里没有水边——玩家读不出王上是怎么睡着的')
  if (!step.text.includes('肩') && !step.text.includes('抖')) problems.push('他没说水里那个东西跟他说话时王上在抖——原因还没说全')
  if (!has(state, 'priest_told_you_because_the_village_spoke_first(player)')) problems.push('这条路没有落下事实，回声读不到')
  if (!has(state, 'stage(story:main, stage:method)')) problems.push('知道原因以后主线没有往下走')
  console.log(`四、他自己接过去：${has(state, 'knows(player, secret:kings_sleep)') ? '走通' : '没走通'}（${stage(state)}）`)
}

// 五、读过残信的那一半
{
  let state = startAtAltar(25)
  state = metPriest(state)
  state = learn(state, 'knows(player, secret:flag_taken)')
  state = tellHimAboutTheVillage(state).state
  state = greet(state, 'char:old_priest').state
  state = learn(state, 'knows(player, secret:flag_other_version)', 'spoke_about_burnt_letter(char:old_priest)')
  const step = greet(state, 'char:old_priest')
  state = step.state
  if (!step.text.includes('宫里人的衣裳')) problems.push('读过残信的人再听这一遍，没有听到水边还有一个穿宫里衣裳的人')
  if (!step.text.includes('信')) problems.push('读过残信的人没听到他把那半张信摆进来')
  if (!has(state, 'knows(player, secret:kings_sleep)')) problems.push('残信那一档没有推进到王上的原因')
  console.log(`五、残信多一段：${step.text.includes('宫里人的衣裳') ? '走通' : '没走通'}`)
}

// 六、没先说村里的事：光知道旗不够，他不替你走这一步
{
  let state = startAtAltar(26)
  state = metPriest(state)
  state = learn(state, 'knows(player, secret:flag_taken)')
  const step = greet(state, 'char:old_priest')
  state = step.state
  if (step.text.includes('谁摘的')) problems.push('玩家还没把村里的事说给他听，他就先问旗了——这一步得玩家自己先开口')
  if (has(state, 'priest_asked_about_the_flag(player)')) problems.push('玩家没说村里的事，这一站却已经走掉了')
  console.log(`六、没先开口：${step.text.includes('谁摘的') ? '不对' : '他还是不说'}`)
}

// 七、判定那条路还在：没查村子的玩家仍然能靠祭台的「请他开口」推进
{
  const state = startAtAltar(27)
  const menu = choices(state)
  if (!menu.some(choice => choice.label === '请他开口')) problems.push('祭台上「请他开口」不见了——第二路不该把判定那条路挤掉')
  const fresh = learn(state, 'knows(player, secret:flag_taken)')
  if (!choices(fresh).some(choice => choice.label === '把村里这几天的事说给他听')) problems.push('知道旗的事以后，祭台上没有「把村里这几天的事说给他听」')
  console.log(`七、两条路并排：${menu.some(choice => choice.label === '请他开口') ? '都在' : '丢了一条'}`)
}

// 八、回声：老柯在客栈·后堂看见他站在门槛上
{
  let state = startAtAltar(28)
  state = learn(state, 'priest_told_you_because_the_village_spoke_first(player)')
  state = teleport(state, 'loc:inn_back')
  const step = greet(state, 'char:old_soldier')
  state = step.state
  if (!step.text.includes('门槛')) problems.push('布兰自己走到门口这件事，客栈里的老柯没看见——这条路在别处没有回声')
  const again = greet(state, 'char:old_soldier')
  state = again.state
  if (again.text.includes('门槛')) problems.push('老柯把门槛那件事说了两遍')
  console.log(`八、老柯的回声：${step.text.includes('门槛') ? '走通' : '没走通'}`)
}

// 九、旗和「城里让摘的」都已经问出来了，才第一次把村里的事说给他听：
//     他不该再问一遍「谁摘的」（那是他已经知道的事），应当直接说出那一夜
{
  let state = startAtAltar(29)
  state = metPriest(state)
  state = learn(state, 'knows(player, secret:flag_taken)', 'knows(player, secret:flag_other_version)')
  state = tellHimAboutTheVillage(state).state
  const step = greet(state, 'char:old_priest')
  state = step.state
  if (step.text.includes('谁摘的')) problems.push('玩家已经把谁摘的、谁让他摘的都问出来了，他却又问了一遍「谁摘的」')
  if (!has(state, 'knows(player, secret:kings_sleep)')) problems.push('两样都查到了再去找他，他没有直接说出那一夜')
  console.log(`九、一次说完：${has(state, 'knows(player, secret:kings_sleep)') && !step.text.includes('谁摘的') ? '走通' : '没走通'}`)
}

// 十、手里已经有村里的消息、还没说给他听：他自己把旁边那块地方空出来（试玩 36 里三个玩家都没找到那个动作）
{
  let state = startAtAltar(30)
  state = metPriest(state)
  state = learn(state, 'knows(player, secret:village_notice_lies)')
  const step = greet(state, 'char:old_priest')
  state = step.state
  if (!step.text.includes('坐下说') && !step.text.includes('说给我听')) {
    problems.push('手里有村里的消息、还没告诉他时，他没有把「坐下说」让出来——玩家找不到把事说给他听的那个动作')
  }
  if (!has(state, 'priest_invited_you(player)')) problems.push('让过一次没有落事实，他会一直让')
  const again = greet(state, 'char:old_priest')
  if (again.text.includes('空出一块地方')) problems.push('他把那块地方让了两次')
  console.log(`十、他先把地方让出来：${has(state, 'priest_invited_you(player)') ? '走通' : '没走通'}`)
}

if (problems.length) {
  console.log('\n还有这些没做到：')
  for (const item of problems) console.log(' -', item)
  process.exit(1)
}
console.log('\n布兰这条第二路：全部走通。')
