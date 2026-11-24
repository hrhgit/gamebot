// 「一张干纸」：小蒂描告示上被雨泡糊的那半行，再拿去问老柯。
//
//   node checks/a1-ti-paper.mjs
//
// 一、小礼拜堂长凳底下那张干纸拿得起来。
// 二、把纸给小蒂：她说要描（这是她自己想做的事），世界记下她手上有纸。
// 三、再问她任何一件事：她把描出来的半行念给你听——「本年缓，明春并征」。
// 四、老柯看到那行字，把「并」讲明白。
//
// 判据：玩家给小蒂的是一张**纸**，不是一句话；她回给你的也不是「谢谢你」——是那半行字本身。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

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
const back = state => {
  for (let i = 0; i < 8 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}
const go = (state, place) => {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  return game.add(fresh)
}

let state = game.newGame(311)
state = go(state, 'loc:chapel')

// 一、拿纸
{
  // 先打开物件（别 back：back 会按「取消」把物件菜单关掉，人退回房间）
  state = choose(state, 'open:item:dry_sheet').state
  const take = choices(state).find(choice => /拿/.test(String(choice.label)))
  if (!take) problems.push(`一：小礼拜堂那张纸打不开也拿不起来：${choices(state).map(choice => choice.label).join(' / ')}`)
  else state = back(choose(state, take.id).state)
  if (!has(state, 'holder(item:dry_sheet, player)')) problems.push('一：那张干纸拿不到手上')
  else console.log('一、小礼拜堂长凳底下那张干纸：拿到了')
}

// 二、给她
{
  state = go(state, 'loc:village_road_fork')
  state = choose(state, '小蒂').state
  // 先把「给东西」那一屏拿来读选项——别急着 back：back 会按「取消」把它关掉，人退回房间。
  const giveMenu = choose(state, '给东西').state
  const sheet = choices(giveMenu).find(choice => /干纸/.test(String(choice.label)))
  if (!sheet) problems.push(`二：给东西时没有那张纸：${choices(giveMenu).map(choice => choice.label).join(' / ')}`)
  else {
    const answer = choose(giveMenu, sheet.id)
    state = back(answer.state)
    if (!has(state, 'ti_has_the_dry_sheet(char:child_ti)')) problems.push('二：她收下了纸，世界没有记下这件事')
    if (!/描/.test(answer.text ?? '')) problems.push(`二：她收下纸时没说要描：${(answer.text ?? '').split('\n').slice(1).join(' ')}`)
    else console.log('二、把纸给她：她说要描，描完念给我听')
  }
}

// 三、她念出来
{
  let current = choose(state, '小蒂').state
  for (const step of ['说话', '问一问', 'p:ask.where']) current = choose(current, step).state
  const first = choices(current).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
  current = choose(current, first.id).state
  const second = choices(current).find(choice => String(choice.id).startsWith('w1:') && choice.id !== 'w1:?')
  const answer = choose(current, second.id)
  state = back(answer.state)
  if (!has(state, 'ti_read_out_the_blurred_line(char:child_ti)')) problems.push('三：问了她一句，她没有把描出来的那半行念出来')
  if (!/明春并征/.test(answer.text ?? '')) problems.push('三：她念的话里没有那半行字本身')
  else console.log('三、再问她一件事：她把泡糊的那半行念了出来——「本年缓，明春并征」')
}

// 四、老柯把那行讲明白
{
  state = go(state, 'loc:inn_back')
  let current = choose(state, '老柯').state
  for (const step of ['说话', 't:greet']) current = choose(current, step).state
  const template = choices(current).find(choice => String(choice.id).startsWith('p:'))
  if (template) current = choose(current, template.id).state
  const word = choices(current).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
  const answer = choose(current, word.id)
  state = back(answer.state)
  if (!has(state, 'old_soldier_read_the_blurred_line(char:old_soldier)')) problems.push('四：把那张纸给老柯看，他没有读')
  else if (!/并征/.test(answer.text ?? '')) problems.push('四：老柯读了，却没讲到「并征」是什么意思')
  else console.log('四、老柯：今年这份不消，明年连明年的这一份一起算——写这行的人知道没人会读到这儿')
}

// 五、南头那张告示：同一天贴的，两个版本
{
  state = go(state, 'loc:square_south')
  let current = choose(state, choices(state).find(choice => String(choice.label).includes('告示'))?.id).state
  const read = choices(current).find(choice => /读/.test(String(choice.label)))
  if (!read) problems.push(`五：广场南头那块告示板读不了：${choices(current).map(choice => choice.label).join(' / ')}`)
  else {
    const answer = choose(current, read.id)
    state = back(answer.state)
    if (!has(state, 'you_compared_the_two_notices(player)')) problems.push('五：读了南头那张，没有认出它是另一个版本')
    else if (!/两个版本/.test(answer.text ?? '')) problems.push('五：那一拍没有写出"两个版本"这件事')
    else console.log('五、广场·南头：字大、行少，没有那一行小的——同一天贴的，一张写给人读完的，一张写给人读不完的')
  }
}

if (problems.length) {
  console.log('\n还有这些没做到：')
  for (const item of problems) console.log(' -', item)
  process.exit(1)
}
console.log('\n一张干纸：给小蒂 → 她描出那半行 → 老柯把它讲明白。')
