// 小事件「那一格一直空着」（城堡马夫贝恩）：一次跑腿 + 一句"那不是北边"。
//
// 走法（都从开局走，不瞬移；人会走动，按实时位置追）：
//   一、先在路上遇见那个报信的（卡尔），听他讲三天没人换马
//   二、进城堡（后巷翻墙）到马厩，跟贝恩说话：少了一匹马、总管说调去北边、那一格一直空着
//   三、自己走到那一格前站一拍：草是后来扫的、笼头少一副
//   四、再见贝恩：他托你路上问一句"还有没有换下来的马"
//   五、把报信的话告诉他：他把干草铺进那一格——"承认它不回来了，也比天天替它扫草强"
//   六、马厩站一拍：那一格铺了新干草，四角压住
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

function choose(state, wanted) {
  const choice = game.choices(state).choices.find(item => item.id === wanted || String(item.label) === wanted)
  if (!choice) { problem(`菜单里没有「${wanted}」，现在是：${menu(state).join(' / ')}`); return null }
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

function findPerson(state, id, namePart) {
  let current = state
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

/** 从城里进城堡：走后巷翻墙，再走去某一格。 */
function enterCastle(state, place) {
  let current = travel(state, 'loc:cathedral_lane')
  for (let i = 0; i < 8 && where(current) !== 'loc:castle_outer'; i++) {
    const choice = game.choices(current).choices.find(item => String(item.label) === '翻墙过去')
    if (!choice) break
    const run = game.select(current, choice.id, { want: 'success' })
    if (!run.state) break
    current = toWalk(run.state)
  }
  if (where(current) !== 'loc:castle_outer') { problem(`进不了城堡，停在 ${where(current)}`); return current }
  return travel(current, place)
}

// ---------- 一、先遇见报信的 ----------
let afterRunner
{
  let state = findPerson(game.start(171).state, 'char:message_runner', '卡尔')
  const told = greet(state, '卡尔')
  afterRunner = told.state
  if (!has(afterRunner, 'carl_told_you_about_the_letter(player)')) problem('一：没听到报信的说"三天没人换马"')
  else say('一、路上遇见报信的：信该骑马送，他跑了三天没人换马。')
}

// ---------- 二、三、马夫与那一格 ----------
let bain
{
  let state = enterCastle(afterRunner, 'loc:castle_stables')
  if (where(state) !== 'loc:castle_stables') problem(`二：走不到马厩，停在 ${where(state)}`)
  else {
    const first = greet(state, '贝恩')
    bain = first.state
    if (!has(bain, 'bain_told_you_about_the_horse(player)')) problem('二：他没有说少了一匹马、那一格一直空着')
    else if (!first.text.includes('北边')) problem(`二：他没有说总管说是调去北边：${first.text.split('\n').slice(1).join(' ')}`)
    else say('二、贝恩说：那夜少了一匹马，总管说调去北边；那一格他一直空着——"放了，就像承认它不回来了"。')

    let stall = travel(bain, 'loc:castle_stables')
    if (game.choices(stall).mode !== 'walk') stall = toWalk(stall)
    stall = choose(stall, 'wait')
    if (!has(stall, 'you_saw_the_empty_stall(player)')) problem('三：那一格没有被看见')
    else {
      const second = greet(stall, '贝恩')
      bain = second.state
      if (!has(bain, 'bain_asked_you_to_ask_about_the_horse(player)')) problem('四：看过那一格之后，他没有托我问路上的人')
      else if (!second.text.includes('扫')) problem(`四：他没有说草是后来扫的：${second.text.split('\n').slice(1).join(' ')}`)
      else say('四、他看见我去看过：草是后来扫的，有人回来过；他托我问路上还有没有换下来的马。')

      // ---------- 五、把报信的话带回来 ----------
      const third = greet(bain, '贝恩')
      if (!has(third.state, 'bain_filled_the_stall_with_hay(player)')) problem('五：我把"三天没人换马"告诉他，他没有把干草铺进去')
      else if (!third.text.includes('干草')) problem(`五：他没有铺干草：${third.text.split('\n').slice(1).join(' ')}`)
      else {
        say('五、把报信的话告诉他：他说"那就不是北边"，然后把干草铺进那一格。')
        // ---------- 六、马厩站一拍 ----------
        let echo = third.state
        if (game.choices(echo).mode !== 'walk') echo = toWalk(echo)
        echo = choose(echo, 'wait')
        if (!has(echo, 'you_saw_the_new_straw(player)')) problem('六：那一格的新干草没有出现')
        else {
          say('六、马厩站一拍：那一格铺了新干草，四角压住，笼头还是少一副。')
          // ---------- 七、队长那边也看见了 ----------
          let hall = findPerson(echo, 'char:captain', '洛德')
          const captain = greet(hall, '洛德')
          if (!has(captain.state, 'captain_noted_the_stall_was_filled(player)')) problem('七：那一格铺了草，队长没有注意到')
          else if (!captain.text.includes('空了半个月')) problem(`七：队长说的话对不上那一格：${captain.text.split('\n').slice(1).join(' ')}`)
          else say('七、队长翻着本子：“马厩那一格，铺上草了。……铺上就铺上吧。草是要钱的，草不要命。”')
        }
      }
    }
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n一条链走通了：马没了 → 那一格空着 → 不是北边 → 铺上干草。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
