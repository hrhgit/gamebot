// 小事件「车是我借的」：老周（村道北口）三天后自己赶车走了，村口只留两道车辙。
//
//   node checks/a1-zhou.mjs
//
// 走法（都从开局走，不瞬移）：
//   零、不跟他说话、只在岔口站着：他数日子这件事不该自己启动——他不会走
//   一、跟他打招呼：车是借的，明天就得还，今天走
//   二、问他怕什么（走了就回不来）：他说清为什么非走不可——娘埋在村西边
//   三、不管他，在岔口站几拍：第三天他自己走了，村道北口只剩两道车辙
//   四、他此刻在北边的路上（loc:road_2）
//   五、在北边的路上再见他：他把水囊递过来
//   六、村西那块碑：玩家自己走过去读过，回来他才会说那是他娘的（b1 之后加的：物件有人读了）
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

function travel(state, place, budget = 900) {
  let current = toWalk(state)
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

function choose(state, wanted) {
  const choice = game.choices(state).choices.find(item => item.id === wanted || String(item.label) === wanted)
  if (!choice) { problem(`菜单里没有「${wanted}」，现在是：${menu(state).join(' / ')}`); return null }
  return game.select(state, choice.id).state
}

function toWalk(state) {
  let current = state
  for (let i = 0; i < 10 && current && game.choices(current).mode !== 'walk'; i++) current = choose(current, '取消') ?? current
  return current ?? state
}

function firstWord(state) {
  return game.choices(state).choices.find(choice => {
    const id = String(choice.id ?? '')
    return id.startsWith('["word"') && id.includes('"w0:')
  })
}

function findPerson(state, id, namePart) {
  let current = toWalk(state)
  for (let i = 0; i < 6; i++) {
    const spot = facts(current).find(fact => String(fact).startsWith(`at(${id}, `))
    const place = spot ? spot.slice(`at(${id}, `.length).replace(')', '') : null
    if (!place) { problem(`世界里没有 ${id} 的位置`); return current }
    current = travel(current, place)
    if (menu(current).some(label => String(label).includes(namePart))) return current
  }
  problem(`走了几趟都没追上 ${namePart}`)
  return current
}

function greet(state, namePart) {
  let current = toWalk(state)
  const open = game.choices(current).choices.find(choice => String(choice.label).includes(namePart))
  if (!open) { problem(`屏上没有 ${namePart}`); return { state: current, text: '' } }
  current = game.select(current, open.id).state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) { problem(`跟 ${namePart} 打招呼时没有词可选：${menu(current).join(' / ')}`); return { state: toWalk(current), text: '' } }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

/** 问他一件具体的事（问一问 → 某个句型 → 老周 → 一个词） */
function ask(state, sayLabel, wordLabel) {
  let current = toWalk(state)
  const open = game.choices(current).choices.find(choice => String(choice.label).includes('老周'))
  if (!open) { problem('屏上没有老周'); return { state: current, text: '' } }
  current = game.select(current, open.id).state
  current = choose(current, '说话')
  current = choose(current, '问一问')
  const template = game.choices(current).choices.find(choice => String(choice.label).includes(sayLabel))
  if (!template) { problem(`问句里没有「${sayLabel}」：${menu(current).join(' / ')}`); return { state: toWalk(current), text: '' } }
  current = game.select(current, template.id).state
  const person = game.choices(current).choices.find(choice => String(choice.id).includes('w0:char:leaving_man'))
  if (person) current = game.select(current, person.id).state
  const word = game.choices(current).choices.find(choice => String(choice.label ?? '').includes(wordLabel) || String(choice.id ?? '').includes(wordLabel))
  if (!word) { problem(`这个词里没有「${wordLabel}」：${game.choices(current).choices.map(choice => choice.label).join(' / ')}`); return { state: toWalk(current), text: '' } }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

// ---------- 零、不跟他说话，他不会自己走 ----------
{
  let state = game.start(271).state
  state = travel(state, 'loc:village_road_fork')
  for (let i = 0; i < 5; i++) state = choose(toWalk(state), '在这儿站一会儿') ?? state
  if (has(state, 'zhou_left_with_the_cart(player)')) problem('零：没跟他说话，他也走了——"世界自己走"不该在他不知情时启动')
  else say('零、在岔口站了五拍、没去找他：他没有动。')
}

// ---------- 一、跟他打招呼：车是借的 ----------
let base = null
{
  let state = game.start(272).state
  state = travel(state, 'loc:village_road_north')
  const talk = greet(state, '老周')
  state = talk.state
  if (!has(state, 'zhou_told_you_about_the_cart(player)')) problem('一：跟他打招呼，他没有说车是借的')
  else if (!talk.text.includes('借')) problem(`一：他说了，却没提「借」：${talk.text.split('\n').slice(1).join(' ')}`)
  else say('一、他扶着车辕：车是借的，明天就得还，今天走。')
  base = state
}

// ---------- 二、问他怕什么：走不回来 ----------
{
  let state = base
  const talk = ask(state, '担心', '走了就回不来')
  state = talk.state
  if (!has(state, 'zhou_said_why_he_must_go(player)')) problem('二：问他怕什么，他没有说清为什么非走不可')
  else if (!talk.text.includes('西')) problem(`二：他没说娘埋在村西：${talk.text.split('\n').slice(1).join(' ')}`)
  else say('二、他说：娘埋在村西，这一走明年清明没人添土——怕回不来，可回不去也得回去。')
}

// ---------- 三、不管他：第三天他自己走了 ----------
{
  let state = game.start(273).state
  state = travel(state, 'loc:village_road_north')
  state = greet(state, '老周').state
  state = ask(state, '担心', '走了就回不来').state
  state = travel(state, 'loc:village_road_fork')
  for (let i = 0; i < 6; i++) state = choose(toWalk(state), '在这儿站一会儿') ?? state
  if (!has(state, 'zhou_left_with_the_cart(player)')) problem('三：他没跟他多说、玩家又走开了，可他一直没走')
  else {
    const spot = facts(state).find(fact => String(fact).startsWith('at(char:leaving_man, '))
    if (!spot || spot === 'at(char:leaving_man, loc:village_road_north)') problem(`三：他走了，可还在村道北口：${spot ?? '没有位置'}`)
    else {
      let back = travel(state, 'loc:village_road_north')
      back = choose(toWalk(back), '在这儿站一会儿') ?? back
      if (!has(back, 'you_saw_the_wheel_ruts(player)')) problem('三：回村道北口站着，地上没有车辙')
      else say('三、回村道北口：板车不在了，地上两道车辙往北去。')
      const here = facts(back).find(fact => String(fact).startsWith('at(char:leaving_man, '))
      if (here !== 'at(char:leaving_man, loc:road_2)') problem(`四：他此刻不在北边的路上：${here ?? '没有位置'}`)
      else {
        say('四、他此刻在北边的路上（loc:road_2）。')
        const road = findPerson(back, 'char:leaving_man', '老周')
        const goodbye = greet(road, '老周')
        if (!has(goodbye.state, 'said_goodbye_to_zhou(player)')) problem('五：到路上找他，他没有说那句再见')
        else if (!goodbye.text.includes('水囊')) problem(`五：他没有把水囊递过来：${goodbye.text.split('\n').slice(1).join(' ')}`)
        else say('五、在北边的路上再见他：他坐在车辕上歇脚，把水囊递过来——前面那段路没水。')
      }
    }
  }
}

// ---------- 六、村西那块碑：玩家自己走过去读过，回来他才会说那是他娘的 ----------
{
  let state = game.start(281).state
  state = toWalk(travel(state, 'loc:west_field_end'))
  if (where(state) !== 'loc:west_field_end') problem(`六：走不到村西尽头，停在 ${where(state)}`)
  else {
    // 别把「在坟前站一会儿」当成那块碑——那是等待项，不是物件。
    // a3 把名字从「西野的坟」改成「西野那块碑」（名字里要有「碑」这个字）。
    const grave = game.choices(state).choices.find(item => /西野/.test(String(item.label)) && /碑|坟/.test(String(item.label)))
    if (!grave) problem(`六：村西尽头屏上没有那块碑：${menu(state).join(' / ')}`)
    else {
      // 打开物件之后**不能** toWalk：那会按「取消」把物件菜单关掉，人又退回房间。
      let current = game.select(state, grave.id).state
      const read = game.choices(current).choices.find(item => String(item.label) === '读上面的字')
      if (!read) problem(`六：碑打开以后没有「读上面的字」：${menu(current).join(' / ')}`)
      else {
        current = game.select(current, read.id).state
        if (!has(current, 'you_read_the_grave(player)')) problem('六：读了碑，世界没有记下「他看过这块碑」')
        else {
          // 他这时候还在村道北口（没走之前）
          const zhou = findPerson(toWalk(current), 'char:leaving_man', '老周')
          const talk = greet(zhou, '老周')
          if (!has(talk.state, 'zhou_heard_you_went_to_the_grave(char:leaving_man)')) problem('六：读过碑再去见他，他没有开口说那块碑')
          else if (!talk.text.includes('碑') || !talk.text.includes('草')) problem(`六：他说了碑，却没说到「替她压一把草」：${talk.text.split('\n').slice(1).join(' ')}`)
          else say('六、村西那块碑：玩家自己走过去读过，回来他才说——石头是从矮墙上拆的、「周」刻得深是因为手抖了，托玩家路过时替她压一把草。')
          const again = greet(talk.state, '老周')
          if (again.text.includes('矮墙')) problem('六：他把碑的来历说了两遍')
        }
      }
    }
  }
}

// ---------- 七、西野麦田那个稻草人：衣服是真的，衣角有一圈绣线 ----------
{
  let state = game.start(291).state
  state = toWalk(travel(state, 'loc:west_field_wheat'))
  if (where(state) !== 'loc:west_field_wheat') problem(`七：走不到西野麦田，停在 ${where(state)}`)
  else {
    const scarecrow = game.choices(state).choices.find(item => String(item.label) === '稻草人')
    if (!scarecrow) problem(`七：麦田里屏上没有那个稻草人：${menu(state).join(' / ')}`)
    else {
      let current = game.select(state, scarecrow.id).state
      const look = game.choices(current).choices.find(item => String(item.label) === '打量')
      if (!look) problem(`七：稻草人打不开也打量不了：${menu(current).join(' / ')}`)
      else {
        const answer = game.select(current, look.id)
        current = toWalk(answer.state)
        if (!has(current, 'you_looked_at_the_scarecrow(player)')) problem('七：打量那个稻草人，世界没有记下')
        else if (!String(answer.text ?? '').includes('绣线')) problem(`七：那一拍没写出袖口那圈绣线：${String(answer.text ?? '').split('\n').slice(1).join(' ')}`)
        else {
          say('七、西野麦田的稻草人：衣服是真的，袖口缝过、留着一圈看不出颜色的绣线；白布脸上两道眉一边高一边低——画的人是对着谁的脸画的。')
          // 他这时候还在村道北口（没走之前），而且「车是我借的」先说过
          let zhou = findPerson(current, 'char:leaving_man', '老周')
          // 他先说「车是我借的」（我这条排在它后面），所以先打一次招呼，再来一次才轮到稻草人
          zhou = greet(zhou, '老周').state
          zhou = findPerson(zhou, 'char:leaving_man', '老周')
          const talk = greet(zhou, '老周')
          if (!has(talk.state, 'zhou_said_whose_clothes_the_scarecrow_wears(char:leaving_man)')) problem('七：看过稻草人再去找他，他没说那件衣服是谁的')
          else if (!talk.text.includes('鸟')) problem(`七：他说了，却没说到「鸟不往那边落」：${talk.text.split('\n').slice(1).join(' ')}`)
          else say('七、老周：衣服是他娘的——她走那年穿在稻草人身上，鸟就不往村西那边落。他这一走，稻草人还在，衣裳经不了几年雨。')
        }
      }
    }
  }
}

// ---------- 八、问「你怕什么」点**默认那一项**，也要听到老周自己那段 ----------
//
// 这条来自 a2 的 lint 3m 和 b3 的实测：支线写了「点名具体那件事」的答案，
// 玩家在菜单第一项（「直接问『什么』」，发出去的是 `?`）却听不到——他听到的是生成层那句。
// 所以不能只验「点名那一项」。
{
  const spot = (facts(game.start(88).state) ?? []).find(fact => String(fact).startsWith('at(char:leaving_man, '))
  const place = spot ? spot.slice('at(char:leaving_man, '.length).replace(')', '') : ''
  let state = place ? travel(game.start(88).state, place) : game.start(88).state
  if (!place || where(state) !== place) problem(`八：找不到老周，停在 ${where(state)}`)
  else {
    const found = findPerson(state, 'char:leaving_man', '老周')
    if (!found) problem(`八：屏上没有老周：${menu(state).join(' / ')}`)
    else {
      // findPerson 给的是"他站在这一格"的走路屏，先把他点开
      const opened = game.choices(found).choices.find(choice => String(choice.label).includes('老周'))
      let talk = opened ? game.select(found, opened.id).state : null
      for (const step of ['说话', '问一问']) {
        const next = choose(talk, step)
        if (!next) break
        talk = next
      }
      // 问法有十几种，按子串挑「问他怕不怕」
      if (talk) {
        const fear = game.choices(talk).choices.find(choice => String(choice.label).includes('怕不怕'))
        if (!fear) problem(`八：问法列表里没有「问他怕不怕」：${menu(talk).join(' / ')}`)
        else talk = game.select(talk, fear.id).state
      }
      if (!talk) problem('八：跟老周问不下去')
      else {
        const person = game.choices(talk).choices.find(choice => String(choice.id).includes('leaving_man'))
        if (person) talk = game.select(talk, person.id).state
        // 菜单第一项是「直接问『什么』」——**玩家默认会点的那一项**
        const general = game.choices(talk).choices.find(choice => String(choice.label).includes('直接问'))
        if (!general) problem(`八：怕什么的那个空没有「直接问"什么"」这一项：${menu(talk).join(' / ')}`)
        else {
          const answer = game.select(talk, general.id)
          const text = String(answer.text ?? '')
          if (!/回不去/.test(text)) problem(`八：点默认项听到的不是他说的那段：${text.split('\n').slice(1).join(' ')}`)
          else if (!has(answer.state, 'zhou_said_why_he_must_go(player)')) problem('八：文本对了，但世界没记下他说过为什么非走不可')
          else say('八、问「你怕什么」点**默认那一项**：他说的还是自己那段（车明天要还、娘埋在村西、怕回不去）。')
        }
      }
    }
  }
}
console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n世界自己走了：三天后他赶着车往北去了，村口只留车辙；玩家往北走，还能在路上再见他一面。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
