// 支线「一张免赋的纸」（阿德里安）：三种收场 + 一条失败路线，都从开局走。
//
// 引子：柳渡 → 教堂后巷翻墙 → 银冠堡外庭 → 大厅。第一回说话他给你看那张纸，
//       第二回他说三口门都敲过了（总管／王后／队长）。
//   一、把「总管要那枚印」说给他 → 他走了（人真的挪到南门，洛德记了一笔"出门，未归"）
//   二、把「国王不会再醒」说给他 → 他留下等印落到谁手里
//   三、给他一壶酒 → 他把纸交给你保管，自己空着手站在那个角上
//   四、什么都不做 → 八拍后他自己走，一句告别的话都没有
//   五、失败路线：还没等他说完那三口门就把话端出来 → 他不接（世界不变，还有别的走法）
//
// 退出码：0 全过；1 世界坏了；2 这条检查自己坏了。
import { openGame } from './kit/index.mjs'
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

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

function travel(state, place, budget = 600) {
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
    // 有些关口是"一个动作"，地图边上没有 next：门房、翻墙、桥上的戈姆、摆渡。
    // 停在这一屏时从眼前的选项里挑一条，按成功走；挑不到就当没路。
    const way = game.choices(current).choices.find(choice =>
      /跟门房说一声|翻墙过去|过桥|给它|猜它的谜语|跟它讲道理|趁它打盹|硬闯|划过去|带我过去/.test(String(choice.label)))
    if (way) {
      let next = null
      for (const options of [undefined, { want: 'success' }]) {
        try {
          const run = options ? game.select(current, way.id, options) : game.select(current, way.id)
          if (run.state && where(run.state) !== where(current)) { next = run.state; break }
        } catch { /* 换一档 */ }
      }
      if (next) { current = next; continue }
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

function choose(state, wanted, note = '') {
  const choice = pick(state, wanted)
  if (!choice) return null
  const answer = game.select(state, choice.id)
  if (note && answer.text) say(`${note}${String(answer.text).split('\n')[1] ?? ''}`)
  return answer.state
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

/** 会走动的人（阿德里安会离席）：按他此刻在哪一格找过去，别按开场那一格。 */
function openPerson(state, id) {
  const fact = facts(state).find(item => String(item).startsWith(`at(${id}, `))
  const place = fact ? String(fact).slice(`at(${id}, `.length).replace(')', '') : null
  let current = toWalk(state)
  if (place && where(current) !== place) current = travel(current, place)
  try {
    return game.objectMenu(current, id).state
  } catch {
    // 打不开就说清是在哪儿打不开（别把检查本身弄崩，那是 exit 2 的来源）
    problem(`打不开 ${id}：他应当在 ${place ?? '(位置不知道)'}，玩家在 ${where(current)}，这一屏：${menu(current).join(' / ')}`)
    return current
  }
}

function greet(state, who) {
  // 先退回走路那一屏：objectMenu 在对话/菜单里打不开（「当前打不开这个对象，请先看这一屏」）。
  let current = openPerson(state, who)
  if (!current) return { state: toWalk(state), text: '' }
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) {
    if (!current) return { state: toWalk(state), text: '' }
    current = choose(current, step)
  }
  if (!current) return { state: toWalk(state), text: '' }
  const word = firstWord(current)
  if (!word) {
    problem(`跟 ${who} 打招呼时没有词可选：${menu(current).join(' / ')}`)
    return { state: toWalk(current), text: '' }
  }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

/** 把「某人知不知道某件事」说给阿德里安听 */
function tellKnow(state, about, secret) {
  let current = openPerson(state, 'char:noble')
  current = choose(current, '说话')
  current = choose(current, '说一下')
  const template = game.choices(current).choices.find(choice => String(choice.label ?? '').endsWith('知不知情'))
  if (!template) {
    problem(`跟阿德里安说话时没有「说知不知情」这一型：${menu(current).join(' / ')}`)
    return null
  }
  current = choose(current, template.label)
  current = choose(current, about)
  if (!current) return null
  const word = game.choices(current).choices.find(choice => choice.label === secret)
  if (!word) {
    problem(`说「${about}」的事时没有「${secret}」这个词：${menu(current).join(' / ')}`)
    return null
  }
  const answer = game.select(current, word.id)
  return toWalk(answer.state)
}

// 外庭往北那道门现在要 castle_gate_passed（门房那一关，a1-watch 十二验的就是它）。
// 只翻墙进外庭已经走不进大厅了——以前这里直接 travel(loc:castle_hall)，被门挡住之后
// base 是 undefined，后面 fact() 崩成 exit 2（watch-loren 定位的；修法和 a1-paper 的 passTheGate 一样）。
function passTheGate(state) {
  if (has(state, 'castle_gate_passed(player)')) return state
  const current = travel(state, 'loc:cathedral_front')
  if (where(current) !== 'loc:cathedral_front') return current
  const talk = game.choices(current).choices.find(choice => String(choice.label) === '跟门房说一声')
  if (!talk) { problem('引子：教堂门前没有「跟门房说一声」，进不了大厅'); return current }
  return game.select(current, talk.id, { want: 'success' }).state
}

function reachHall(state, place = 'loc:castle_hall') {
  state = travel(state, 'loc:cathedral_lane')
  if (where(state) !== 'loc:cathedral_lane') return state
  for (let i = 0; i < 6 && where(state) !== 'loc:castle_outer'; i++) state = choose(state, '翻墙过去')
  if (where(state) !== 'loc:castle_outer') return state
  state = passTheGate(state)
  return travel(state, place)
}

// ---------- 引子 ----------
let base
{
  let state = reachHall(game.start(7).state)
  if (where(state) !== 'loc:castle_hall') problem(`引子：走不到银冠堡大厅，停在 ${where(state)}`)
  else {
    const first = greet(state, 'char:noble')
    if (!has(first.state, 'noble_showed_you_the_paper(player)')) problem('引子：第一回跟他说话，他没有把那张纸给你看')
    const second = greet(first.state, 'char:noble')
    base = second.state
    if (!has(base, 'noble_named_the_three_doors(player)')) problem('引子：他没有说那三口门都敲过了')
    say('引子：第一回看见那张纸（边都起毛了），第二回听见三口门都敲过了。')
  }
}

// ---------- 一、把总管要印这件事告诉他 ----------
{
  let state = structuredClone(base)
  state = tellKnow(state, '塞维尔', '总管想要什么')
  if (!state) problem('一：没能把「总管想要什么」说给他')
  else if (!has(state, 'noble_left_the_castle(player)')) problem('一：知道总管要那枚印自己用，他还是没走')
  else {
    if (!has(state, 'at(char:noble, loc:city_gate_south)')) problem('一：他说走了，人还在大厅')
    const trip = travel(state, 'loc:castle_outer')
    const echo = greet(trip, 'char:captain')
    if (!has(echo.state, 'captain_noted_the_noble(player)')) problem('一：贵族走了，洛德的簿子上没有这一笔')
    else say('一、告诉他总管要印 → 他出了南门；洛德记下「出门，未归」。')
  }
}

// ---------- 二、把国王为什么不会醒告诉他 ----------
{
  let state = structuredClone(base)
  state = tellKnow(state, '伊瑟', '国王为什么不醒')
  if (!state) problem('二：没能把「国王为什么不醒」说给他')
  else if (!has(state, 'noble_waits_for_the_seal(player)')) problem('二：知道国王不会醒之后，他没有选择留下等印')
  else {
    const after = greet(state, 'char:noble')
    if (after.text && !after.text.includes('印')) problem(`二：他留下等印，再见时说的不是这件事：${after.text.split('\n').slice(1).join(' ')}`)
    if (has(state, 'noble_left_the_castle(player)')) problem('二：这一档也把他算成走了（两档互斥）')
    say('二、告诉他国王不会醒 → 他坐下等那枚印落到谁手里。')
  }
}

// ---------- 三、给他一壶酒 ----------
{
  let state = travel(game.start(8).state, 'loc:inn')
  const wine = game.objectMenu(state, 'item:wine')
  if (!wine) problem('三：柳渡客栈里没有酒可拿')
  else {
    const taken = choose(wine.state, '拿起')
    state = taken ? toWalk(taken) : state
    if (!has(state, 'holder(item:wine, player)')) problem('三：酒拿不起来')
    state = reachHall(state)
    state = greet(state, 'char:noble').state
    state = openPerson(state, 'char:noble')
    state = choose(state, '给东西')
    const given = state ? choose(state, '一壶酒') : null
    state = given ? toWalk(given) : state
    if (!has(state, 'you_hold_the_nobles_paper(player)')) problem('三：给了酒，他没有把那张纸交给你')
    else say('三、给他一壶酒 → 纸到了你手上，他空着手站在那个角上。')
  }
}

// ---------- 四、什么都不做（而且人不在大厅）----------
// 这一段验的是"世界自己往前走"：玩家看完那张纸就走开，在别处站够日子，回来时他已经不在了。
// 所以他身上那个计数器必须在他不在场的时候也走（`active`）。
{
  let state = structuredClone(base)
  // 等的地方放在城堡外（教堂后巷）：外庭往里那一圈只有厨房侧门通，`route` 会把人从那儿带进去卡住。
  // 这一段要验的是"玩家不在大厅"，在外庭还是后巷都一样。
  state = travel(state, 'loc:cathedral_lane')
  if (where(state) !== 'loc:cathedral_lane') problem('四：走不到教堂后巷')
  for (let i = 0; i < 11; i++) {
    if (game.choices(state).mode !== 'walk') state = toWalk(state)
    state = choose(state, 'wait')
    if (!state) break
  }
  if (!has(state, 'noble_left_the_castle(player)')) problem('四：玩家不在大厅时，他并没有自己走')
  else {
    if (!has(state, 'noble_left_without_a_word(player)')) problem('四：他自己走了，可世界没有记下"他一句话也没留"')
    if (!has(state, 'at(char:noble, loc:city_gate_south)')) problem('四：人还在大厅')
    if (!has(state, 'at(player, loc:cathedral_lane)')) problem('四：玩家被挪走了（这一段里他该待在别处）')
    const gate = travel(state, 'loc:city_gate_south')
    const spoken = greet(gate, 'char:noble')
    if (spoken.text && !spoken.text.includes('没跟谁')) problem(`四：在南门碰上他，他没有说出自己没告别：${spoken.text.split('\n').slice(1).join(' ')}`)
    say('四、什么都不做：玩家走开、在别处站十一拍，回来时他已经走了；在南门碰上他，他说他没跟谁说。')
  }
}

// ---------- 五、失败路线：话说得太早 ----------
{
  let state = reachHall(game.start(9).state)
  const first = greet(state, 'char:noble')
  if (!has(first.state, 'noble_showed_you_the_paper(player)')) problem('五：第一回他也没有给你看那张纸')
  else {
    state = tellKnow(first.state, '塞维尔', '总管想要什么')
    if (!state) problem('五：太早那句话说不出口')
    else {
      if (has(state, 'noble_left_the_castle(player)')) problem('五：还没听他说三口门，他倒先走了（失败档不该改世界）')
      if (has(state, 'noble_waits_for_the_seal(player)')) problem('五：失败档把他算成"留下等印"了')
      say('五、失败路线：话端得太早，他不接——但还来得及再问一次。')
      const later = greet(state, 'char:noble')
      if (!has(later.state, 'noble_named_the_three_doors(player)')) problem('五：失败之后，那三口门的话再也要不到了（死了）')
    }
  }
}

// ---------- 六、他看见那枚印在你手里 ----------
// 这一段是"把王印直接塞到玩家手上"的装置（值夜室那道门要过塔梯，另有一条线在验），
// 验的是他的反应本身：他等了三个星期的那枚印，一出现他会怎么说话。
{
  const engine = await createGame()
  let state = engine.newGame(31)
  const fresh = engine.get(state)
  setValueFact(fresh, 'at', PLAYER, 'loc:castle_hall')
  fresh.ui = { mode: 'walk' }
  fresh.facts.push('holder(item:royal_seal, player)', 'noble_showed_you_the_paper(player)', 'noble_named_the_three_doors(player)')
  state = engine.add(fresh)
  const open = engine.handle({ op: 'choices', state }).choices.find(choice => String(choice.label).includes('阿德里安'))
  if (!open) problem('六：大厅里找不到阿德里安')
  else {
    let current = engine.handle({ op: 'choose', state, choice: open.id }).state
    for (const label of ['说话', '打招呼', '说自己到了哪儿']) {
      const choice = engine.handle({ op: 'choices', state: current }).choices.find(item => item.label === label)
      if (!choice) { problem(`六：菜单里没有「${label}」`); break }
      current = engine.handle({ op: 'choose', state: current, choice: choice.id }).state
    }
    const word = engine.handle({ op: 'choices', state: current }).choices[0]
    const answer = engine.handle({ op: 'choose', state: current, choice: word.id })
    const text = String(answer.text ?? '')
    if (!text.includes('印')) problem(`六：手里拿着王印去见他，他没有说那枚印：${text.split('\n').slice(1).join(' ')}`)
    else say('六、他看见那枚印在你手里：先问你要拿它去哪儿。')
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n四种收场加一条失败路线都走得通：他走 / 他留 / 纸在你手上 / 他自己走 / 话说早了；手里有王印时他会先问那枚印要去哪儿。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
