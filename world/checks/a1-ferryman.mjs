// 支线「压在船板底下的钱」（格里姆，灰水河上的摆渡人）：两条小收场 + 一处地方回声。
//
// 走法（都从开局走，不瞬移）：
//   一、打量他的船：他掀起船板一角，底下压着那笔没花的钱
//   二、问他是谁拿来的：王城来的当差的，说船不许再往上游
//   三、把「老柯知道湖边那笔旧约」说给他：他把河的退水按到别处去想，刻一道新的水痕
//   四、栈桥站一拍：桩子上那道新痕还在，木屑挂在水边
//
// 退出码：0 全过；1 世界坏了；2 这条检查自己坏了。
import { openGame } from './kit/index.mjs'

const problems = []
const lines = []
const say = text => lines.push(text)
const problem = text => problems.push(text)

process.on('uncaughtException', error => {
  console.log('这条检查自己坏了（不是世界坏了）：', error?.stack ?? error)
  process.exitCode = 2
})
process.on('unhandledRejection', error => {
  console.log('这条检查自己坏了（不是世界坏了）：', error?.stack ?? error)
  process.exitCode = 2
})

const game = await openGame()
const where = state => game.view(state).location
const facts = state => game.view(state).facts
const has = (state, fact) => facts(state).includes(fact)
const menu = state => game.choices(state).choices.map(choice => String(choice.label))

function travel(state, place, budget = 500) {
  let current = state
  for (let i = 0; i < budget; i++) {
    if (where(current) === place) return current
    const trip = game.go(current, place)
    current = trip.state
    if (where(current) === place) return current
    if (trip.next) {
      const run = game.execute(current, trip.next, { want: 'success' })
      if (!run.state) return current
      current = run.state
      continue
    }
    if (!trip.steps.length) return current
  }
  return current
}

function pick(state, wanted) {
  const found = game.choices(state).choices.find(choice => choice.id === wanted || choice.label === wanted)
  if (!found) problem(`菜单里没有「${wanted}」，现在是：${menu(state).join(' / ')}`)
  return found
}

function choose(state, wanted) {
  const choice = pick(state, wanted)
  if (!choice) return null
  return game.select(state, choice.id).state
}

function toWalk(state) {
  let current = state
  for (let i = 0; i < 10 && game.choices(current).mode !== 'walk'; i++) current = choose(current, '取消')
  return current
}

function firstWord(state) {
  return game.choices(state).choices.find(choice => {
    const id = String(choice.id ?? '')
    return id.startsWith('["word"') && id.includes('"w0:')
  })
}

function greet(state) {
  let current = game.objectMenu(state, 'char:ferryman').state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) {
    problem(`跟格里姆打招呼时没有词可选：${menu(current).join(' / ')}`)
    return { state: toWalk(current), text: '' }
  }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

/** 把「老柯知道湖边那笔旧约」说给他听 */
function tellAboutTheWell(state) {
  let current = game.objectMenu(state, 'char:ferryman').state
  current = choose(current, '说话')
  current = choose(current, '说一下')
  const template = game.choices(current).choices.find(choice => String(choice.label ?? '').endsWith('知不知情'))
  if (!template) { problem(`跟格里姆说话时没有「说知不知情」这一型：${menu(current).join(' / ')}`); return null }
  current = choose(current, template.label)
  current = choose(current, '老柯')
  if (!current) return null
  const word = game.choices(current).choices.find(choice => String(choice.label ?? '').includes('旧约'))
  if (!word) { problem(`说老柯知情时没有"旧约"那件事：${menu(current).join(' / ')}`); return null }
  return toWalk(game.select(current, word.id).state)
}

// ---------- 一、打量他的船 ----------
let wharf
{
  let state = travel(game.start(71).state, 'loc:wharf_jetty')
  if (where(state) !== 'loc:wharf_jetty') problem(`一：走不到渡口栈桥，停在 ${where(state)}`)
  else {
    const boat = game.objectMenu(state, 'item:ferry_boat')
    if (!boat) problem('一：渡口点不到那条船')
    else {
      state = boat.state
      const look = game.choices(state).choices.find(choice => String(choice.label) === '打量')
      if (!look) problem(`一：船不能打量：${menu(state).join(' / ')}`)
      else {
        state = toWalk(game.select(state, look.id).state)
        wharf = state
        if (!has(state, 'you_saw_the_banned_money_under_the_boards(player)')) problem('一：打量他的船，他没有掀船板给你看那笔钱')
        else say('一、打量他的船：他掀起船板一角，底下压着用布包着的钱。')
      }
    }
  }
}

// ---------- 二、问他是谁拿来的 ----------
{
  let state = structuredClone(wharf)
  state = travel(state, 'loc:wharf_jetty')
  const first = greet(state)
  if (!has(first.state, 'he_told_you_who_brought_the_money(player)')) problem('二：看见那笔钱之后再问他，他没有说是谁拿来的')
  else if (!first.text.includes('上游')) problem(`二：他没有说船不许往上游：${first.text.split('\n').slice(1).join(' ')}`)
  else say('二、他说：王城来的当差的，说船不许再往上游；钱他没花——收了钱就等于答应了。')
  wharf = first.state
}

// ---------- 三、把井的事告诉他，他刻水痕 ----------
{
  let state = structuredClone(wharf)
  state = tellAboutTheWell(state)
  if (!state) problem('三：井的事说不出口')
  else if (!has(state, 'he_cut_a_new_waterline(player)')) problem('三：知道井见了底，他没有刻那道新水痕')
  else {
    const after = greet(state)
    if (!after.text.includes('桩子') && !after.text.includes('水')) problem(`三：刻完水痕之后，他没有提那道痕：${after.text.split('\n').slice(1).join(' ')}`)
    say('三、把老柯那笔旧约说给他：他把河的退水按到别处去想，拿桨柄在桩子上刻了一道新的水痕。')

    // ---------- 四、栈桥站一拍 ----------
    let wait = after.state
    if (game.choices(wait).mode !== 'walk') wait = toWalk(wait)
    wait = choose(wait, 'wait')
    if (!has(wait, 'you_saw_the_fresh_notch(player)')) problem('四：栈桥桩子上那道新痕没有出现')
    else say('四、栈桥站一拍：桩子上那道新痕，木屑还挂在水边。')
  }
}

// ---------- 四、埠头那只船桨箱：桨是刚才被拿出去的，他把为什么说出来 ----------
{
  let state = travel(game.start(74).state, 'loc:wharf')
  if (where(state) !== 'loc:wharf') problem(`五：走不到埠头，停在 ${where(state)}`)
  else {
    // 「看里面」是引擎的 show 动作，不发事件——所以这一拍挂在"在埠头站一会儿"上。
    state = toWalk(choose(state, '在这儿站一会儿') ?? state)
    if (!has(state, 'you_saw_the_oar_was_out(player)')) problem('五：在埠头站了一拍，没有看见桨被拿出去过')
    else {
      say('五、埠头那半箱湿绳：箱盖没盖严，绳上还滴水，箱底两道槽里积的是水——桨被拿出去过，就是刚才。')
      let jetty = travel(state, 'loc:wharf_jetty')
      const talk = greet(jetty)
      if (!has(talk.state, 'ferryman_said_why_the_oar_is_out(char:ferryman)')) problem('五：把桨的事带到栈桥，他没有说为什么不挡')
      else if (!String(talk.text ?? '').includes('塞铁')) problem(`五：他说了，却没提桨柄上那块塞过的铁：${String(talk.text ?? '').split('\n').slice(1).join(' ')}`)
      else say('五、格里姆：桨是他拿出来的——船不让往上走，桨搁在箱里就是给人拿去用的，谁想过去夜里自己会来拿；桨柄那道裂是往里塞铁塞的，塞了又抠走。')
    }
  }
}

// ---------- 六、广场那口井的井绳：断口是割的 ----------
{
  let state = travel(game.start(76).state, 'loc:square_well')
  if (where(state) !== 'loc:square_well') problem(`六：走不到井台，停在 ${where(state)}`)
  else {
    const well = pick(toWalk(state), '村里的井')
    if (!well) problem('六：井台点不到那口井')
    else {
      let opened = game.select(state, well.id).state
      const look = pick(opened, '打量')
      if (!look) problem(`六：井不能打量：${menu(opened).join(' / ')}`)
      else {
        const answer = game.select(opened, look.id)
        state = toWalk(answer.state)
        if (!has(state, 'you_looked_at_the_well_rope(player)')) problem('六：打量那口井，世界没有记下井绳不见了')
        else if (!String(answer.text ?? '').includes('割')) problem(`六：那一拍没写出断口是割的：${String(answer.text ?? '').split('\n').slice(1).join(' ')}`)
        else {
          say('六、广场·井台：井绳不见了，钩子上留着一指长的绳头——断口是割的，不是磨断的；石头缝里还有新麻屑。')
          // 七、拿到渡口：他身上还有两条 tick 规则排在前面，所以等几拍
          let jetty = travel(state, 'loc:wharf_jetty')
          let heard = ''
          for (let i = 0; i < 5; i++) {
            const step = choose(toWalk(jetty), '在这儿站一会儿')
            if (!step) break
            jetty = step
            if (has(jetty, 'ferryman_said_whose_rope_it_was(char:ferryman)')) { break }
          }
          if (!has(jetty, 'ferryman_said_whose_rope_it_was(char:ferryman)')) problem('七：到栈桥站了几拍，格里姆没认那根绳')
          else say('七、格里姆：那种麻绳是他晾网的同一批，上个月少了一卷；断口那么齐是「一刀」——摘旗那天早上，桥头地上也有麻屑，他没拾。')
        }
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n两条收场加一条地方回声都走得通：船板底下的钱 / 那道新水痕。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
