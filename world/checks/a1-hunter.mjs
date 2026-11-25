// 支线「林口那几头狼」（图恩，黑松林的猎人）：两件事只有一件能成，加一条"都不做"和一条失败路线。
//
// 走法（都从开局走，不瞬移）：
//   一、跟他说话：鹿走了、兔子病了、狼饿到林口来了
//   二、给他火把：他夜里自己出去蹲 → 两夜后回来，狼没来，白的东西来了
//   三、跟他在林口下套子（脑子活，难度 8）：四夜之后套住一头，村口挂起半张狼皮
//   四、都不做（玩家走开、在别处站着）：八夜之后狼进了柳渡，村东头少两只羊
//   五、套子下到鹿道上（失败档）：他收起来，但给回头的路——"你那有火把吗"
//   六、套子下好之后离开再回来「等」：看得见套子还在 → 若干拍之后一个套子被踩开 → 再等就套住（狼没来不是死路）
//   七、火把是干什么用的：给了火把，他说的是夜里那两样会自己亮的东西（狼的眼睛、那个白的）；给别的东西不抢这句
//   八、玩家之前撞见灰狼：他认得（"它左耳缺一块"）；没见过时他说的是另一句（"你还没碰上它"）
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
  let current = game.objectMenu(state, 'char:hunter').state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) {
    problem(`跟图恩打招呼时没有词可选：${menu(current).join(' / ')}`)
    return { state: toWalk(current), text: '' }
  }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

/** 把这一格地上的一样东西拿起来（火把、猎刀都在营地地上）。 */
function takeThing(state, id) {
  if (has(state, `holder(${id}, player)`)) return state
  const opened = game.objectMenu(state, id)
  if (!opened) { problem(`这一格点不到 ${id}`); return null }
  const take = game.choices(opened.state).choices.find(choice => String(choice.label).includes('拿起'))
  if (!take) { problem(`${id} 拿不起来：${menu(opened.state).join(' / ')}`); return null }
  return toWalk(game.select(opened.state, take.id).state)
}

/** 把手上的一样东西给他，返回 { state, text }（text 要看：给火把和给别的东西不该回同一句）。 */
function handOver(state, label) {
  let current = game.objectMenu(state, 'char:hunter').state
  current = choose(current, '给东西')
  if (!current) return null
  const thing = game.choices(current).choices.find(choice => String(choice.label).includes(label))
  if (!thing) { problem(`手上没有${label}可以给他：${menu(current).join(' / ')}`); return null }
  const result = game.select(current, thing.id)
  return { state: toWalk(result.state), text: String(result.text ?? '') }
}

/** 等一拍，返回 { state, text }。 */
function waitOnce(state) {
  let current = state
  if (game.choices(current).mode !== 'walk') current = toWalk(current)
  const choice = pick(current, 'wait')
  if (!choice) return null
  const result = game.select(current, choice.id)
  return { state: result.state, text: String(result.text ?? '') }
}

function giveTorch(state) {
  const held = takeThing(state, 'item:torch')
  if (!held) return null
  const given = handOver(held, '火把')
  return given ? given.state : null
}

function waitHere(state, times) {
  let current = state
  for (let i = 0; i < times; i++) {
    if (game.choices(current).mode !== 'walk') current = toWalk(current)
    current = choose(current, 'wait')
    if (!current) break
  }
  return current
}

/** 在林子口下套子，掷骰定在某一档。 */
function setSnares(state, want) {
  const menuState = game.objectMenu(state, 'char:hunter').state
  const hand = game.choices(menuState).choices.find(choice => String(choice.label) === '跟他搭把手')
  if (!hand) { problem('图恩的菜单里没有「跟他搭把手」'); return null }
  const inside = game.select(menuState, hand.id).state
  const action = game.choices(inside).choices.find(choice => String(choice.label).includes('套子'))
  if (!action) { problem(`「跟他搭把手」之后没有下套子这一项：${menu(inside).join(' / ')}`); return null }
  const answer = game.select(inside, action.id, { want })
  if (answer.text) lines.push(`（${String(answer.text).split('\n')[1] ?? String(answer.text).split('\n')[0]}）`)
  return toWalk(answer.state)
}

// ---------- 一、跟他说话 ----------
let camp
{
  let state = travel(game.start(41).state, 'loc:pinewood_camp')
  if (where(state) !== 'loc:pinewood_camp') problem(`一：走不到猎人营地，停在 ${where(state)}`)
  else {
    const first = greet(state)
    camp = first.state
    if (!has(camp, 'hunter_told_you_about_the_wolves(player)')) problem('一：跟他说话，他没有说狼已经到林口了')
    else if (!first.text.includes('狼')) problem(`一：话里没有狼：${first.text.split('\n').slice(1).join(' ')}`)
    else say('一、他告诉你：鹿全往南跑了，兔子病了，狼饿得敢到林口来。')
  }
}

// ---------- 二、给他火把 ----------
{
  let state = structuredClone(camp)
  state = travel(state, 'loc:pinewood_camp')
  state = giveTorch(state)
  if (!state) problem('二：给火把这一步没走成')
  else if (!has(state, 'he_went_out_with_the_torch(player)')) problem('二：给了火把，他没有夜里出去蹲')
  else {
    state = waitHere(state, 3)
    if (!has(state, 'hunter_came_back_from_the_wood_mouth(player)')) problem('二：两夜过去，他没有从林口回来')
    else {
      const after = greet(state)
      if (!has(after.state, 'hunter_told_you_what_he_saw(player)')) problem('二：他回来了，却没说夜里看见的东西')
      else if (!after.text.includes('河')) problem(`二：他没有说那东西往河那边去：${after.text.split('\n').slice(1).join(' ')}`)
      else say('二、给他火把：狼没来，可林子边上有东西白的、不落地、往河边去了。')
    }
  }
}

// ---------- 三、下套子 ----------
{
  let state = structuredClone(camp)
  state = travel(state, 'loc:pinewood_camp')
  state = setSnares(state, 'success')
  if (!state) problem('三：下套子这一步没走成')
  else if (!has(state, 'the_player_set_the_snares_with_him(player)')) problem('三：套子下成了，世界没有记下')
  else {
    const hunter = game.objectMenu(state, 'char:hunter').state
    if (menu(hunter).includes('跟他搭把手')) problem('三：套子已经下好了，等狼入套时还能再下')
    state = waitHere(state, 5)
    if (!has(state, 'a_wolf_was_caught(player)')) problem('三：四夜过去，套子没有套住狼')
    else {
      const after = greet(state)
      if (!has(after.state, 'hunter_told_you_about_the_wolf_caught(player)')) problem('三：套住狼之后，他没有说这件事')
      else if (!after.text.includes('皮')) problem(`三：他没有提那半张狼皮：${after.text.split('\n').slice(1).join(' ')}`)
      else say('三、跟他在林口下套子：四夜之后套住一头，村口挂起半张狼皮。')
    }
  }
}

// ---------- 四、都不做（而且人不在林子口）----------
{
  let state = structuredClone(camp)
  state = travel(state, 'loc:inn')
  if (where(state) !== 'loc:inn') problem('四：走不到客栈')
  state = waitHere(state, 9)
  if (!has(state, 'wolves_came_to_the_village(player)')) problem('四：玩家不在林子口时，狼没有自己进村')
  else {
    const back = travel(state, 'loc:pinewood_camp')
    const after = greet(back)
    if (!has(after.state, 'hunter_told_you_about_the_sheep(player)')) problem('四：狼进了村，他却没有提那两只羊')
    else if (!after.text.includes('羊')) problem(`四：他没有说少了两只羊：${after.text.split('\n').slice(1).join(' ')}`)
    else say('四、都不做：八夜之后狼从别的路进了柳渡，村东头少了两只羊。')
  }
}

// ---------- 五、套子下到鹿道上（失败档）----------
{
  let state = structuredClone(camp)
  state = travel(state, 'loc:pinewood_camp')
  state = setSnares(state, 'failure')
  if (!state) problem('五：下套子这一步没走成')
  else if (!has(state, 'the_snares_went_in_the_wrong_place(player)')) problem('五：下错了地方，世界没有记下')
  else if (has(state, 'the_player_set_the_snares_with_him(player)')) problem('五：失败档把套子算成下成了')
  else {
    const after = greet(state)
    if (!after.text.includes('火把')) problem(`五：失败之后他没有给回头的路（火把）：${after.text.split('\n').slice(1).join(' ')}`)
    else say('五、套子下到鹿道上：他收起来，但留了一条路——"你那有火把吗"。')
  }
}

// ---------- 六、套子下好之后离开再回来「等」：看得见当前处境，若干拍之后有下文 ----------
{
  let state = structuredClone(camp)
  state = travel(state, 'loc:pinewood_camp')
  state = setSnares(state, 'success')
  if (!state) problem('六：套子没有下成，等捕狼的后续没测到')
  else if (!has(state, 'the_player_set_the_snares_with_him(player)')) problem('六：套子没有下成，等捕狼的后续没测到')
  else {
    // 「回来等」：先离开营地，再走回来
    state = travel(state, 'loc:pinewood_hollow')
    state = travel(state, 'loc:pinewood_camp')
    if (where(state) !== 'loc:pinewood_camp') problem(`六：回不到猎人营地，停在 ${where(state)}`)
    const first = waitOnce(state)
    if (!first) problem('六：回到营地之后没有「在这儿站一会儿」')
    else if (!has(first.state, 'hunter_told_you_the_snares_are_waiting(player)')) {
      problem(`六：回来等的时候他没有说套子现在什么样（只有这一格的描写）：${first.text.split('\n').join(' / ')}`)
    } else if (!first.text.includes('套子还在')) {
      problem(`六：回来的那句不是在说套子：${first.text.split('\n').join(' / ')}`)
    } else {
      // 若干拍之后：不是"又站了一会儿"，是套子真的出了事
      let after = first.state
      for (let i = 0; i < 4 && !has(after, 'a_snare_was_sprung(player)'); i++) {
        const step = waitOnce(after)
        if (!step) break
        after = step.state
      }
      if (!has(after, 'a_snare_was_sprung(player)')) problem('六：等了几拍，套子一直没有下文（既没被踩开，也没套住）')
      else {
        // 踩开那一夜不是死路：再等会套住；而且他还留了换法子的路（营地那支火把）
        let caught = after
        for (let i = 0; i < 5 && !has(caught, 'a_wolf_was_caught(player)'); i++) {
          const step = waitOnce(caught)
          if (!step) break
          caught = step.state
        }
        if (!has(caught, 'a_wolf_was_caught(player)')) problem('六：一个套子被踩开之后，再等也套不住狼——等成了死路')
        else say('六、套子下好之后回来等：先听见"套子还在、前半夜有东西到过跟前"；再等，一个套子被踩开；再等就套住一头——狼没来不是死路。')
      }
    }
  }
}

// ---------- 七、火把是干什么用的（给别的东西不许抢这句）----------
{
  // 从开局走，不瞬移；而且先给火把、还没聊过狼——先给的人也该听到这一段
  const held = takeThing(travel(game.start(41).state, 'loc:pinewood_camp'), 'item:torch')
  const given = held && handOver(held, '火把')
  const torchText = given ? given.text : ''
  if (!given) problem('七：给火把这一步没走成')
  else {
    // 给火把这一句要是"用途"，不是通用道谢
    if (!torchText.includes('眼睛')) {
      problem(`七：给了火把，他没有说火是干什么用的（夜里会自己亮的那两样）：${torchText.split('\n').join(' / ')}`)
    } else {
      // 给别的东西是另一句：不能也念火把那段
      let other = travel(game.start(41).state, 'loc:pinewood_camp')
      const knife = other && takeThing(other, 'item:hunting_knife')
      const givenKnife = knife && handOver(knife, '猎刀')
      if (!givenKnife) problem('七：拿不起营地上的猎刀，没法对照"给别的东西"')
      else if (givenKnife.text.includes('眼睛')) problem(`七：给他别的东西，也念了火把那段：${givenKnife.text.split('\n').join(' / ')}`)
      else if (givenKnife.text === torchText) problem('七：给火把和给猎刀回的是同一句')
      else say('七、火把：他终于说清为什么老要火（夜里会自己亮的两样东西，狼的眼睛和那个白的）；给猎刀回的是另一句。')
    }
  }
}

// ---------- 八、玩家之前撞见灰狼：他认得；没见过时是另一句 ----------
{
  // 没见过：从开局走到营地，第一句讲狼，第二句是"你还没碰上它"
  let alone = travel(game.start(41).state, 'loc:pinewood_camp')
  alone = greet(alone).state
  const notMet = greet(alone)
  // 见过：从开局走到空地前，往南撞上它，盯着它，掷出失败（它扑上来）→ 再回营地
  let met = travel(game.start(41).state, 'loc:pinewood_1')
  const south = met && game.choices(met).choices.find(choice => choice.direction === 'south')
  if (!south) problem('八：黑松林·北没有往南进空地的出口，撞不上那头狼')
  else {
    met = game.select(met, south.id).state
    const stare = game.choices(met).choices.find(choice => String(choice.label).includes('盯着它'))
    if (!stare) problem(`八：撞上灰狼之后没有"盯着它"：${menu(met).join(' / ')}`)
    else {
      met = game.select(met, stare.id, { want: 'failure' }).state
      met = toWalk(met)
      if (!has(met, 'wolf_charged(player)')) problem('八：狼扑过之后，世界没有记下这件事（wolf_charged）')
      met = travel(met, 'loc:pinewood_camp')
      met = greet(met).state
      const seen = greet(met)
      if (!seen.text.includes('缺一块')) {
        problem(`八：玩家之前撞见过狼，他却没有认出来：${seen.text.split('\n').join(' / ')}`)
      } else if (seen.text === notMet.text) {
        problem('八：见过狼和没见过狼，他回的是同一句')
      } else if (!notMet.text.includes('你还没碰上它')) {
        problem(`八：没见过狼时那句不对（该说"你还没碰上它"）：${notMet.text.split('\n').join(' / ')}`)
      } else {
        say('八、撞见灰狼这件事：见过之后他认得（"它左耳缺一块，去年冬天被夹的"）；没见过时他说的是另一句（"你还没碰上它"）。')
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length
  ? `\n问题 ${problems.length} 条：`
  : '\n八条走法都走得通：火把那一路 / 套子那一路 / 都不做 / 失败之后还有火把 / 回来等的下文 / 火把的用处 / 见过狼与没见过狼。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
