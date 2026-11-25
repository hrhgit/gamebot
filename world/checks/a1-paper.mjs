// 洛恩那条线的**后半段**（长支线的第二段）：「他签的那张纸」。
//
// 走法（都从开局走，不瞬移）：
//   引子：后巷翻墙进外庭 → 给洛恩面包 → 他说出水声 → 大厅把这件事说给总管 → 他被叫去问
//         → 回外庭跟他说两句话：第一句是代价，第二句才是那张纸
//   一、队长那条路：把水声说给洛德，他翻本子——今天没有这一道命令 → 把这句话带给洛恩 → 他没按
//   二、王后那条路：把水声说给王后，她带进大厅 → 回外庭再见他 → 他没按
//   三、什么都不做：拿到纸之后站着等十二拍 → 他自己按了，大厅的册子上多一句「檐沟」
//   四、来晚了：他按过之后再拿队长那句话去找他 → 他不改口，只说晚了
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

function travel(state, place, budget = 600) {
  let current = state
  let stuck = 0
  for (let i = 0; i < budget; i++) {
    if (where(current) === place) return current
    const before = where(current)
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
    stuck = where(current) === before ? stuck + 1 : 0
    if (stuck >= 3) { problem(`走不到「${place}」：被拦在 ${before}`); return current }
  }
  return current
}

/** 外庭往北那道门现在要 `castle_gate_passed`（a1-watch 十二验的就是门房那一关）：从外庭退到教堂门前，跟门房说一声。 */
function passTheGate(state) {
  if (has(state, 'castle_gate_passed(player)')) return state
  let current = travel(state, 'loc:cathedral_front')
  const talk = game.choices(current).choices.find(choice => String(choice.label) === '跟门房说一声')
  if (!talk) { problem('引子：教堂门前没有「跟门房说一声」，进不了大厅'); return current }
  return game.select(current, talk.id, { want: 'success' }).state
}

function pick(state, wanted) {
  const found = game.choices(state).choices.find(choice => choice.id === wanted || choice.label === wanted)
  if (!found) {
    problem(`菜单里没有「${wanted}」，现在是：${menu(state).join(' / ')}`)
    return null
  }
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
  for (let i = 0; i < 10 && game.choices(current).mode !== 'walk'; i++) current = choose(current, '取消')
  return current
}

function firstWord(state) {
  return game.choices(state).choices.find(choice => {
    const id = String(choice.id ?? '')
    return id.startsWith('["word"') && id.includes('"w0:')
  })
}

/** 打招呼（要先把句型、然后一个词填满，回复才算说完） */
function greet(state, who) {
  let current = game.objectMenu(state, who).state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) current = choose(current, step)
  const word = firstWord(current)
  if (!word) {
    problem(`跟 ${who} 打招呼时没有词可选：${menu(current).join(' / ')}`)
    return { state: toWalk(current), text: '' }
  }
  const answer = game.select(current, word.id)
  return { state: toWalk(answer.state), text: String(answer.text ?? '') }
}

/** 把「某人知不知道某件事」说给对方听 */
function tellKnow(state, who, about, secret) {
  let current = game.objectMenu(state, who).state
  current = choose(current, '说话')
  current = choose(current, '说一下')
  const template = game.choices(current).choices.find(choice => String(choice.label ?? '').endsWith('知不知情'))
  if (!template) {
    problem(`跟 ${who} 说话时没有「说知不知情」这一型：${menu(current).join(' / ')}`)
    return null
  }
  current = choose(current, template.label)
  current = choose(current, about)
  if (!current) return null
  const word = game.choices(current).choices.find(choice => choice.label === secret)
  if (!word) {
    problem(`跟 ${who} 说「${about}」知情时没有「${secret}」这个词：${menu(current).join(' / ')}`)
    return null
  }
  const answer = game.select(current, word.id)
  return toWalk(answer.state)
}

// ---------- 引子：走到那张纸面前 ----------
let base
{
  let state = travel(game.start(3).state, 'loc:cathedral_lane')
  if (where(state) !== 'loc:cathedral_lane') problem('引子：走不到教堂后巷')
  for (let i = 0; i < 6 && where(state) !== 'loc:castle_outer'; i++) state = choose(state, '翻墙过去')
  if (where(state) !== 'loc:castle_outer') problem(`引子：翻不进外庭，停在 ${where(state)}`)
  else {
    state = game.objectMenu(state, 'char:watchman').state
    state = choose(state, '给东西')
    state = choose(state, '一块黑面包')
    if (!has(toWalk(state), 'watchman_trusts_you(player)')) problem('引子：给面包之后他没有信你')
    state = toWalk(state)
    state = greet(state, 'char:watchman').state
    if (!has(state, 'watchman_told_you_the_water(player)')) problem('引子：给了面包，他还是没有说那一夜的水声')

    state = passTheGate(state)
    state = travel(state, 'loc:castle_hall')
    state = tellKnow(state, 'char:steward', '洛恩', '国王寝宫里的水声')
    if (!state) problem('引子：没能把这件事说给总管')
    else if (!has(state, 'watchman_was_questioned(player)')) problem('引子：说给总管之后，洛恩没有被叫去问') 

    state = travel(state, 'loc:castle_outer')
    const first = greet(state, 'char:watchman')
    if (!has(first.state, 'watch_he_said_what_it_cost_him(player)')) problem('引子：被问过之后再见他，他没有说这件事的代价')
    const second = greet(first.state, 'char:watchman')
    base = second.state
    if (!has(base, 'watch_he_was_told_to_sign(player)')) problem('引子：他没有拿出那张要他按手印的纸')
    if (second.text && !second.text.includes('檐沟')) problem('引子：那张纸上的说法（檐沟）没有说出来')
    say('引子：面包 → 水声 → 说给总管 → 被问过 → 他拿出那张纸。')
  }
}

// ---------- 一、队长那条路 ----------
{
  let state = structuredClone(base)
  state = tellKnow(state, 'char:captain', '洛恩', '国王寝宫里的水声')
  if (!state) problem('一：没能把水声说给洛德')
  else {
    if (!has(state, 'the_captain_says_there_is_no_order(player)')) problem('一：洛德翻过本子，没有说今天没有这一道命令')
    state = tellKnow(state, 'char:watchman', '洛德', '国王寝宫里的水声')
    if (!state) problem('一：没能把洛德那句话带给洛恩')
    else if (!has(state, 'loren_kept_his_hand_off_the_paper(player)')) problem('一：知道没有命令，他还是按了（这条收场走不通）')
    else {
      const after = greet(state, 'char:watchman')
      if (after.text && !after.text.includes('没按')) problem(`一：他没按，可是再见他时说的不是这件事：${after.text.split('\n').slice(1).join(' ')}`)
      // 第三档的话只说纸和他那只手（手印／檐沟），不再回到那一夜的水声（r5 Ied0570ee、Ic343fd87）
      if (!after.text.includes('手印') || !after.text.includes('檐沟')) problem(`一：他没按之后，那句没有落到纸和手印上（第三档）：${after.text.split('\n').slice(1).join(' ')}`)
      if (after.text.includes('值的岗') || after.text.includes('洗脸')) problem('一：他没按之后，又说回了第一档那段值夜开场')
      say('一、队长那条路：没有命令 → 他没按。')
    }
  }
}

// ---------- 二、王后那条路 ----------
{
  let state = structuredClone(base)
  state = travel(state, 'loc:queen_chamber_door')
  if (where(state) !== 'loc:queen_chamber_door') problem('二：走不到王后寝宫门口')
  state = tellKnow(state, 'char:queen', '洛恩', '国王寝宫里的水声')
  if (!state) problem('二：没能把水声说给王后')
  else {
    if (!has(state, 'watchman_words_reached_the_hall(player)')) problem('二：王后没有把这句话带进大厅')
    state = travel(state, 'loc:castle_outer')
    const spoken = greet(state, 'char:watchman')
    if (!has(spoken.state, 'loren_kept_his_hand_off_the_paper(player)')) problem('二：王后已经替他说过话，他仍然按了（这条收场走不通）')
    else say('二、王后那条路：她带进大厅 → 他没按。')
  }
}

// ---------- 三、什么都不做（人走开，世界也往前走）----------
{
  let state = structuredClone(base)
  // 走开：站在外庭看着他才按，那不叫世界自己走。
  state = travel(state, 'loc:castle_hall')
  for (let i = 0; i < 13; i++) {
    if (game.choices(state).mode !== 'walk') state = toWalk(state)
    state = choose(state, 'wait')
    if (!state) break
  }
  if (!has(state, 'loren_signed_the_paper(player)')) problem('三：玩家不在外庭时，他并没有自己按下去')
  else {
    if (!has(state, 'the_hall_records_the_gutter(player)')) problem('三：他按了手印，大厅的册子上没有记下那句说法')
    const after = greet(travel(state, 'loc:castle_outer'), 'char:watchman')
    if (after.text && !after.text.includes('按')) problem(`三：他按了，再见他时说的不是这件事：${after.text.split('\n').slice(1).join(' ')}`)
    // 回声：城门口的讨饭的见过那一夜走到门口又回去的人
    // 城门口那位先说檐沟那句传说（同分，他在前），再问一次才说那一夜的人
    let gate = greet(travel(after.state, 'loc:city_gate_south'), 'char:beggar')
    for (let i = 0; i < 3 && !has(gate.state, 'heard_about_the_man_at_the_gate_that_night(player)'); i++) gate = greet(gate.state, 'char:beggar')
    if (!has(gate.state, 'heard_about_the_man_at_the_gate_that_night(player)')) problem(`三：他按了手印之后，城门口的讨饭的没有说什么`)
    else if (!gate.text.includes('没出城')) problem(`三：讨饭的说的话对不上那一夜：${gate.text.split('\n').slice(1).join(' ')}`)
    else say('三、什么都不做：他自己按了；回来他改口成「檐沟」；城门口的讨饭的说，那一夜有人走到门口站住、没出城。')
  }
}

// ---------- 四、来晚了 ----------
{
  let state = structuredClone(base)
  for (let i = 0; i < 13; i++) {
    if (game.choices(state).mode !== 'walk') state = toWalk(state)
    state = choose(state, 'wait')
    if (!state) break
  }
  if (!has(state, 'loren_signed_the_paper(player)')) problem('四：这一路的前置没有成立（他没有按）')
  else {
    let current = game.objectMenu(state, 'char:watchman').state
    current = choose(current, '说话')
    current = choose(current, '说一下')
    const template = game.choices(current).choices.find(choice => String(choice.label ?? '').endsWith('知不知情'))
    current = choose(current, template.label)
    current = choose(current, '洛德')
    const word = game.choices(current).choices.find(choice => choice.label === '国王寝宫里的水声')
    const answer = game.select(current, word.id)
    const text = String(answer.text ?? '')
    if (!text.includes('晚')) problem(`四：他按过之后再拿洛德的话去找他，他没有说晚了：${text.split('\n').slice(1).join(' ')}`)
    if (has(answer.state, 'loren_kept_his_hand_off_the_paper(player)')) problem('四：按过之后又被他收回了（“晚了”那一档不该改世界）')
    say('四、来晚了：他不改口，只说晚了。')
  }
}

// ---------- 五、手印落到纸上：他自己按了以后，洛德的本子上多一行，翻开本子看得见（r5 I2cd87140） ----------
//   走法：拿到纸 → 走开 → 等十三拍让他自己按 → 回外庭见洛德（他把那一行抄进本子）→ 把本子要过来，翻开读。
{
  let state = structuredClone(base)
  state = travel(state, 'loc:castle_hall')
  for (let i = 0; i < 13; i++) {
    if (game.choices(state).mode !== 'walk') state = toWalk(state)
    state = choose(state, 'wait')
    if (!state) break
  }
  if (!has(state, 'loren_signed_the_paper(player)')) problem('五：这一路的前置没有成立（他自己没有按）')
  else {
    const captain = greet(travel(state, 'loc:castle_outer'), 'char:captain')
    if (!has(captain.state, 'the_captains_book_records_the_print(player)')) {
      problem('五：他按了手印，洛德的本子上没有落这一笔')
    } else {
      if (!captain.text.includes('檐沟') || !captain.text.includes('手印')) {
        problem(`五：洛德抄下那一行时没说清纸上是什么（檐沟／手印）：${captain.text.split('\n').slice(1).join(' ')}`)
      }
      let current = game.objectMenu(captain.state, 'char:captain').state
      current = choose(current, '说话')
      current = choose(current, '问一问')
      const template = current && game.choices(current).choices.find(choice => String(choice.label ?? '') === '问对方知不知道这件内情')
      current = template ? choose(current, template.label) : null
      if (current) current = choose(current, '洛德')
      if (current) current = choose(current, '队长的小本子')
      if (!current) problem('五：没能问洛德要那本本子')
      else {
        current = toWalk(current)
        if (!has(current, 'holder(item:order_book, player)')) problem('五：问过之后本子没有到手上')
        const bag = game.choices(current).choices.find(choice => String(choice.label).startsWith('你手上'))
        if (!bag) problem('五：背包里没有入口')
        else {
          let opened = game.select(current, bag.id).state
          const held = game.choices(opened).choices.find(choice => String(choice.label).includes('队长的小本子'))
          if (!held) problem('五：背包里没有队长的小本子')
          else {
            opened = game.select(opened, held.id).state
            const read = game.choices(opened).choices.find(choice => String(choice.label).includes('读'))
            if (!read) problem('五：本子打开之后没有「读」这一项')
            else {
              const answer = game.select(opened, read.id)
              const text = String(answer.text ?? '')
              if (!has(answer.state, 'you_saw_the_print_in_the_book(player)')) problem('五：翻开本子读，没有看见那一行下面的手印')
              if (!text.includes('手印')) problem(`五：本子上那一行没有说出「手印」：${text.split('\n').slice(-2).join(' ')}`)
              else say('五、手印落在纸上：他按了 → 洛德抄进本子（檐沟。洛恩。）→ 翻开本子看得见那个手印。')
            }
          }
        }
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n五种走法都走得通：队长保下 / 王后保下 / 他自己按了 / 来晚了 / 手印落在队长的小本子上。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
