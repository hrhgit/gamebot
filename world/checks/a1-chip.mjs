// 小事件「最后那张桌子」（金鹿客栈的伙计奇普）：那张桌子、那只永远满着的杯子。
//
// 走法（从开局走，不瞬移）：
//   〇、进城到金鹿客栈，跟奇普打招呼：最里面那张桌子的人，只要一壶水，从早坐到晚
//   一、**还没听过那张桌子**就给他一枚铜板：回话里一个字都不能提那张桌子（试玩 r5 第 30 行）
//   二、听过之后给铜板：他说那个人只问过一句话——南边路口有没有人查（回话里要点到那张桌子）
//   三、再给一枚：还是那一句，不换成别的闲聊
//   四、听过之后说巴托就在这儿：他承认，并把它接到他怕的那张桌子上（不是「要点什么？快点说」）
//   五、告辞：听过之前 / 之后说的不是同一句，听过之前不提那张桌子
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
const KNOWN = 'knows(player, secret:steward_watcher)'
// 「玩家已经听过那张桌子」只有一个来源：他说出那张桌子那一拍落下的这个事实。
// 检查里凡是问「听没听过」，都问它，不问别的——否则验的是我自己写的那面镜子。
const knowsTable = state => has(state, KNOWN)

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

function pick(state, wanted) {
  const choice = game.choices(state).choices.find(item => item.id === wanted || String(item.label) === wanted)
  if (!choice) { problem(`菜单里没有「${wanted}」，现在是：${menu(state).join(' / ')}`); return null }
  return game.select(state, choice.id)
}

function choose(state, wanted) {
  return pick(state, wanted)?.state ?? null
}

function toWalk(state) {
  let current = state
  for (let i = 0; i < 12 && game.choices(current).mode !== 'walk'; i++) {
    const next = choose(current, '取消')
    if (!next) return current
    current = next
  }
  return current
}

// 说话：说一句「说一下 / 打招呼 / 告辞」里的一个句式，把空填到底，取最后那一拍的回话。
function utter(state, typeLabel, templateLabel, fillLabel) {
  let current = game.objectMenu(state, 'char:tavern_boy').state
  current = choose(current, '说话')
  current = choose(current, typeLabel)
  let answer = pick(current, templateLabel)
  if (!answer) return { state, text: '' }
  let out = answer
  current = answer.state
  if (fillLabel) {
    answer = pick(current, fillLabel)
    if (answer) { out = answer; current = answer.state }
  }
  for (let i = 0; i < 4; i++) {
    const word = game.choices(current).choices.find(choice => String(choice.id).includes('w0:'))
    if (!word) break
    out = game.select(current, word.id)
    current = out.state
  }
  return { state: toWalk(current), text: String(out.text ?? '') }
}

// 给东西：打开奇普的菜单 → 给东西 → 选铜币。
function giveCoin(state) {
  let current = game.objectMenu(state, 'char:tavern_boy').state
  current = choose(current, '给东西')
  if (!current) return { state, text: '' }
  const coin = game.choices(current).choices.find(choice => String(choice.label).includes('铜币'))
  if (!coin) { problem('手上没有铜板，这条检查的第二段走不了'); return { state, text: '' } }
  const out = game.select(current, coin.id)
  return { state: toWalk(out.state), text: String(out.text ?? '') }
}

// 报「巴托在哪儿」：说一下 → 说某人/某样东西在哪 → 巴托 → 某个地方。
function tellBartoAt(state, placeLabel) {
  let current = game.objectMenu(state, 'char:tavern_boy').state
  current = choose(current, '说话')
  current = choose(current, '说一下')
  current = choose(current, '说某人/某样东西在哪')
  const subject = choose(current, '巴托')
  const place = game.choices(subject).choices.find(choice => String(choice.label) === placeLabel)
  if (!place) { problem(`「说人在哪」的地方池里没有「${placeLabel}」：${menu(subject).join(' / ')}`); return { state, text: '' } }
  const out = game.select(subject, place.id)
  return { state: toWalk(out.state), text: String(out.text ?? '') }
}

const theTable = text => /(?:最?里面)?那张桌子/.test(text)
const count = { 回话: 0, 走法: 0 }
const heard = (text, tag) => { count.回话++; say(`    ${tag}：${text.split('\n').slice(1).join(' ')}`); return text }

// ---------- 一、他还不知道那张桌子的时候给铜板：一个字都不能提 ----------
{
  count.走法++
  const start = travel(game.start(311).state, 'loc:city_inn')
  if (where(start) !== 'loc:city_inn') problem(`走不到金鹿客栈，停在 ${where(start)}`)
  if (knowsTable(start)) problem('一：刚进客栈，世界就说玩家已经知道那张桌子了')
  const first = giveCoin(start)
  heard(first.text, '没听过就给铜板')
  if (first.text.includes('要点什么')) problem(`一：给了他铜板，回的是通用话（说明没有一条规则接住这个动作）：${first.text.split('\n').slice(1).join(' ')}`)
  else if (theTable(first.text)) problem(`一：玩家还没听过那张桌子，他先提起来了：${first.text.split('\n').slice(1).join(' ')}`)
  else if (knowsTable(first.state)) problem('一：给了一枚铜板，世界就把「玩家知道那张桌子」记下了——那这一段的判据不成立')
  else say('一、没听过那张桌子时给铜板：只说「谢了」，一个字都没提那张桌子。')
}

// ---------- 二、听他说过那张桌子之后 ----------
let told
{
  count.走法++
  let state = travel(game.start(311).state, 'loc:city_inn')
  const first = utter(state, '打招呼', '说自己到了哪儿')
  told = first.state
  heard(first.text, '第一次跟他说话')
  if (!has(told, 'chip_told_you_about_the_back_table(player)')) problem('二：他没有说最里面那张桌子')
  else if (!knowsTable(told)) problem(`二：他说了那张桌子，却没有落下「${KNOWN}」——后面几段的判据会永远不成立`)
  else if (!first.text.includes('满')) problem(`二：他没有说杯子是满的：${first.text.split('\n').slice(1).join(' ')}`)
  else say('二、奇普说：最里面那张桌子的人只要一壶水，从早坐到晚；他走了以后杯子永远是满的。')

  // ---------- 三、听过之后给铜板：那句话，而且要点到那张桌子 ----------
  count.走法++
  const paid = giveCoin(told)
  heard(paid.text, '听过之后给铜板')
  if (!has(paid.state, 'chip_told_you_what_the_man_asked(player)')) problem(`三：给了他铜板，他没有说那个人问过的话：${paid.text.split('\n').slice(1).join(' ')}`)
  else if (!theTable(paid.text)) problem(`三：回话里没有那张桌子——玩家听过它，他却像第一次见：${paid.text.split('\n').slice(1).join(' ')}`)
  else if (!paid.text.includes('南边路口')) problem(`三：没有说出那句话「南边路口有没有人查」：${paid.text.split('\n').slice(1).join(' ')}`)
  else say('三、听过之后给铜板：最里面那张桌子上的人只问过一句——"南边路口有没有人查"。')

  // ---------- 四、再给一枚：还是那一句，不换成别的闲聊 ----------
  count.走法++
  const again = giveCoin(paid.state)
  heard(again.text, '再给一枚')
  if (again.text.includes('要点什么')) problem(`四：第二次给铜板，回的是通用话：${again.text.split('\n').slice(1).join(' ')}`)
  else if (!again.text.includes('南边路口')) problem(`四：第二次给铜板，没有把那句话再说一遍（玩家问第二次，世界说了别的）：${again.text.split('\n').slice(1).join(' ')}`)
  else say('四、再给一枚：还是那一句，没有换成别的闲聊。')

  // ---------- 五、报巴托所在：不是「要点什么？快点说」 ----------
  count.走法++
  const place = travel(again.state, 'loc:city_inn')
  const report = tellBartoAt(place, '金鹿客栈')
  heard(report.text, '报巴托在金鹿客栈')
  if (!report.text) problem('五：报巴托所在，一句回话都没有')
  else if (report.text.includes('要点什么？快点说')) problem(`五：报巴托所在，只听见那句通用话：${report.text.split('\n').slice(1).join(' ')}`)
  else if (!report.text.includes('巴托')) problem(`五：回话里没有巴托——那句话没有接住玩家说的那件事：${report.text.split('\n').slice(1).join(' ')}`)
  else if (!theTable(report.text)) problem(`五：接了话，可是没接到他怕的那张桌子上：${report.text.split('\n').slice(1).join(' ')}`)
  else say('五、报巴托所在：他承认人在哪儿，并把它接到最里面那张桌子上。')

  // ---------- 六、告辞：听过之后提那张桌子，听过之前不提 ----------
  count.走法++
  const byeAfter = utter(place, '告辞', '说自己要走了')
  heard(byeAfter.text, '听过之后告辞')
  if (!theTable(byeAfter.text)) problem(`六：听过那张桌子之后告辞，他反倒不提了：${byeAfter.text.split('\n').slice(1).join(' ')}`)

  count.走法++
  const fresh = travel(game.start(311).state, 'loc:city_inn')
  const byeBefore = utter(fresh, '告辞', '说自己要走了')
  heard(byeBefore.text, '没听过就告辞')
  if (theTable(byeBefore.text)) problem(`六：还没听过那张桌子，告辞时他先提起来了：${byeBefore.text.split('\n').slice(1).join(' ')}`)
  else if (byeBefore.text === byeAfter.text) problem('六：听过之前和听过之后，告辞说的是同一句——那句话没有跟着玩家知道的事走')
  else say('六、告辞：听过之前只说路上别停下来答；听过之后才提那张桌子。')
}

console.log(lines.join('\n'))
console.log(`\n看了 ${count.回话} 条回话 / ${count.走法} 段走法。`)
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n五段都走到了：那张桌子 / 那只满着的杯子 / 那块铜板 / 那句话 / 巴托。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
