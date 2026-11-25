// 支线「值夜簿上第三遍名字」（洛恩）走一遍：三个入口 → 他开口 → 三条去向。
//
//   node checks/a1-watch.mjs
//
// 一、给他面包 → 他信你 → 再打招呼，他说那一夜的水声。
// 二、把「洛恩知道水声」说给总管 → 他被叫去问；再见他，他说代价。
// 三、把同一句说给王后 → 她替他说进大厅；再见他，他第一次正眼看你。
// 四、说了之后拖着不管 → 十二拍后岗上换人，阿尔玛那边听到的是"调去守仓库"。
// 五、没让他信你（不给面包）→ 他不开口；但读过排班表时，他会说那三个字是刻上去的。
//
// 这条检查不看规则文件长什么样，只看玩家真走的时候话说不说得出口、每条路是不是都走得通。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'
import { openGame } from './kit/index.mjs'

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
const giveBread = state => {
  let answer = choose(state, 'open:char:watchman'); state = answer.state
  answer = choose(state, '给东西'); state = answer.state
  const bread = choices(state).find(choice => String(choice.label).includes('面包'))
  if (!bread) { problems.push('给东西时手上没有面包'); return state }
  answer = choose(state, bread.id)
  return back(answer.state)
}
const tellKnow = (state, who, about, secret) => {
  let answer = choose(state, `open:${who}`); state = answer.state
  answer = choose(state, '说话'); state = answer.state
  answer = choose(state, 't:tell'); state = answer.state
  answer = choose(state, 'p:tell.know'); state = answer.state
  const person = choices(state).find(choice => choice.id === `w0:${about}`)
  if (!person) { problems.push(`跟 ${who} 说话时没有 ${about} 可选`); return { state: back(state), text: '' } }
  answer = choose(state, person.id); state = answer.state
  const word = choices(state).find(choice => choice.id === `w1:${secret}`)
  if (!word) { problems.push(`说 ${about} 知情时没有 ${secret} 这个词`); return { state: back(state), text: '' } }
  answer = choose(state, word.id)
  return { state: back(answer.state), text: answer.text ?? '' }
}
const startAtPost = seed => {
  let state = game.newGame(seed)
  state = teleport(state, 'loc:castle_outer')
  return state
}

// 一、面包 → 信任 → 他开口
let state = startAtPost(11)
state = giveBread(state)
if (!has(state, 'watchman_trusts_you')) problems.push('给面包之后他没有信你')
let step = greet(state, 'char:watchman')
state = step.state
if (!has(state, 'watchman_told_you_the_water')) problems.push('他信了你，但再打招呼时没有说出那一夜的水声')
if (!step.text.includes('水声')) problems.push('他说那一夜时，话里没有水声——玩家读不出这是关键')
console.log(`一、面包与开口：${has(state, 'watchman_told_you_the_water') ? '走通' : '没走通'}`)

// 二、说给总管
{
  let s = startAtPost(12)
  s = giveBread(s)
  s = greet(s, 'char:watchman').state
  s = teleport(s, 'loc:castle_hall')
  const told = tellKnow(s, 'char:steward', 'char:watchman', 'secret:water_sound')
  s = told.state
  if (!has(s, 'watchman_was_questioned')) problems.push('把洛恩知道水声说给总管，他却没有被叫去问')
  if (!told.text.includes('洛恩')) problems.push('总管听到这件事时没有说出洛恩的名字')
  s = teleport(s, 'loc:castle_outer')
  const after = greet(s, 'char:watchman')
  if (!after.text.includes('问话') && !after.text.includes('问')) problems.push('被总管问过之后再见洛恩，他那句里没有提到问话')
  // 报信也要留名：总管把玩家的名字记进本子，下次再见他自己提起
  {
    let again = teleport(told.state, 'loc:castle_hall')
    let answer = choose(again, 'open:char:steward')
    again = answer.state
    answer = choose(again, 'm:0')
    again = answer.state
    answer = choose(again, 't:greet')
    again = answer.state
    const template = choices(again).find(choice => String(choice.id).startsWith('p:'))
    if (template) {
      answer = choose(again, template.id)
      again = answer.state
      const word = choices(again).find(choice => String(choice.id).startsWith('w0:'))
      if (word) {
        answer = choose(again, word.id)
        if (!String(answer.text ?? '').includes('名字')) problems.push('报过洛恩之后再见总管，他没有提起本子上多了你的名字')
      }
    }
  }
  console.log(`二、说给总管：${has(told.state, 'watchman_was_questioned') ? '走通' : '没走通'}`)
}

// 三、说给王后
{
  let s = startAtPost(13)
  s = giveBread(s)
  s = greet(s, 'char:watchman').state
  s = teleport(s, 'loc:queen_chamber_door')
  const told = tellKnow(s, 'char:queen', 'char:watchman', 'secret:water_sound')
  s = told.state
  if (!has(s, 'watchman_words_reached_the_hall')) problems.push('把同一句说给王后，她没有把它带进大厅')
  s = teleport(s, 'loc:castle_outer')
  const after = greet(s, 'char:watchman')
  if (!after.text.includes('夫人') && !after.text.includes('替我说')) problems.push('王后说过之后再见洛恩，他没有提到有人替他说')
  console.log(`三、说给王后：${has(told.state, 'watchman_words_reached_the_hall') ? '走通' : '没走通'}`)
}

// 四、拖着不管：十二拍后换岗（玩家不在外庭也一样；回来站一下才看见换人了）
{
  let s = startAtPost(14)
  s = giveBread(s)
  s = greet(s, 'char:watchman').state
  // 人先走开：世界不该要玩家站在那儿看着才往前走。
  s = teleport(s, 'loc:castle_hall')
  for (let i = 0; i < 16 && !has(s, 'watchman_transferred'); i++) {
    if (!choices(s).some(choice => choice.id === 'wait')) break
    s = choose(s, 'wait').state
  }
  if (!has(s, 'watchman_transferred')) problems.push('说了之后拖十二拍，岗上还是他——世界没有自己往前走')
  // 回来在岗前站一下：那个位置换了人，这句话得让玩家看见。
  s = teleport(s, 'loc:castle_outer')
  const seen = choose(s, 'wait')
  if (!String(seen.text ?? '').includes('生面孔') && !has(seen.state, 'watch_you_saw_the_empty_post')) {
    problems.push('回来站在外庭，没有看见岗上换了个生面孔')
  }
  console.log(`四、拖着不管：${has(s, 'watchman_transferred') ? '走通' : '没走通'}（人不在场也换岗，回来才看见）`)
}

// 五、没让他信你：不开口；读过排班表时只点出刻痕
{
  let s = startAtPost(15)
  const noTrust = greet(s, 'char:watchman')
  if (has(noTrust.state, 'watchman_told_you_the_water')) problems.push('没有给面包、没有交情，他却直接说了那一夜——门槛不见了')
  s = teleport(s, 'loc:night_room')
  let answer = choose(s, 'open:item:night_roster'); s = answer.state
  const read = choices(s).find(choice => choice.label.includes('读'))
  if (read) { answer = choose(s, read.id); s = answer.state }
  s = back(s)
  s = teleport(s, 'loc:castle_outer')
  const pointed = greet(s, 'char:watchman')
  if (!pointed.text.includes('刻')) problems.push('读过排班表之后，他没有点出那三个字是刻上去的')
  console.log(`五、没信你时不开口：${!has(noTrust.state, 'watchman_told_you_the_water') ? '走通' : '没走通'}`)
}

// 六、从王后那里知道了那一夜：再站到他面前，他装不下去（b4 那条线的话是这条的钥匙）
{
  let s = startAtPost(16)
  const fresh = game.get(s)
  fresh.facts.push('queen_told_you_about_the_night(player)')
  s = game.add(fresh)
  const step = greet(s, 'char:watchman')
  s = step.state
  if (!has(s, 'watchman_told_you_the_water')) problems.push('从王后那里知道了那一夜，洛恩却还装不知道——两条线没有缝上')
  if (!step.text.includes('水声')) problems.push('王后那条入口打开时，他的话里没有水声')
  console.log(`六、王后那边的话当钥匙：${has(s, 'watchman_told_you_the_water') ? '走通' : '没走通'}`)
}

// 七、说不说之后，值夜室那张表会变——同一间屋子留下痕迹
{
  const lookWith = fact => {
    let s = game.newGame(17)
    s = teleport(s, 'loc:night_room')
    const fresh = game.get(s)
    fresh.facts.push(fact)
    s = game.add(fresh)
    let answer = choose(s, 'open:item:night_roster')
    s = answer.state
    answer = choose(s, choices(s).find(choice => choice.label === '打量').id)
    return answer.text ?? ''
  }
  const questioned = lookWith('watchman_was_questioned(player)')
  const spoken = lookWith('watchman_words_reached_the_hall(player)')
  const moved = lookWith('watchman_transferred(player)')
  if (!questioned.includes('擦')) problems.push('被问过之后再看排班表，那一格没有任何变化')
  if (!spoken.includes('誊')) problems.push('王后说过之后再看排班表，那一格没有重新誊')
  if (!moved.includes('换了个名字')) problems.push('换岗之后再看排班表，那一格没有换名字')
  console.log('七、值夜室那张表：被问过/王后说过/换岗，三种变化')
}

// 八、和村口旗那条线缝上：玩家已经知道"城里那只手"，洛恩会想起那一夜先过去的人
{
  let s = startAtPost(18)
  {
    const fresh = game.get(s)
    fresh.facts.push('watchman_told_you_the_water(player)', 'knows(player, secret:flag_the_man)')
    s = game.add(fresh)
  }
  const first = greet(s, 'char:watchman')
  s = first.state
  if (!first.text.includes('鞋')) problems.push('知道旗那条线之后再见洛恩，他没有想起那一夜穿过去的那个人')
  const second = greet(s, 'char:watchman')
  if (!second.text.includes('回来')) problems.push('他想起那个人之后，没有问"他还会回来吗"')
  console.log('八、和旗那条线缝上：鞋上的泥 / 他还会回来吗')
}

// 九、不动手、不给面包：脑子够的人盯着他看，也走得通（属性要真的用得上）
{
  let s = game.newGame(19)
  s = teleport(s, 'loc:castle_outer')
  {
    const fresh = game.get(s)
    fresh.numbers['wits(player)'] = 3
    s = game.add(fresh)
  }
  let answer = choose(s, 'open:char:watchman')
  s = answer.state
  answer = choose(s, 'm:2')   // 打量
  s = answer.state
  if (!has(s, 'you_saw_loren_hands_shake')) problems.push('脑子足够时打量洛恩，没有看出他手在抖')
  s = back(s)
  const spoken = greet(s, 'char:watchman')
  if (!has(spoken.state, 'watchman_told_you_the_water')) problems.push('看出他手抖之后再打招呼，他还是不说')
  console.log(`九、脑子够的人看得出他手抖：${has(spoken.state, 'watchman_told_you_the_water') ? '走通' : '没走通'}`)
}

// 十、先读过值夜室那张表、脑子又够的人：他先说的不是"刻上去的"，而是自己认了——
//     看出他手抖这条路不能被那张表的那句话顶掉（同分同触发，谁先生效靠条件条数）。
{
  let s = game.newGame(20)
  s = teleport(s, 'loc:castle_outer')
  {
    const fresh = game.get(s)
    fresh.facts.push('read(player, item:night_roster)')
    fresh.numbers['wits(player)'] = 3
    s = game.add(fresh)
  }
  let answer = choose(s, 'open:char:watchman')
  s = answer.state
  answer = choose(s, 'm:2')
  s = answer.state
  s = back(s)
  const first = greet(s, 'char:watchman')
  if (!has(first.state, 'watchman_told_you_the_water')) problems.push('读过排班表、又看出他手抖的人，他还是只说"刻上去的"（那条更难的走法被顶掉了）')
  const second = greet(first.state, 'char:watchman')
  if (second.text.includes('刻上去的')) problems.push('他开口之后，再打招呼又回到"刻上去的"（同一句话退回去了）')
  console.log(`十、读过那张表的人仍然走得通：${has(first.state, 'watchman_told_you_the_water') ? '走通' : '没走通'}`)
}

// 十一、夜里从塔梯绕进值夜室：那条路不是没人看着（审查第 12 次报的"门被绕过"）
// 白天王后那道门有人拦，夜里塔梯没人拦——但走过的痕迹要留在世界上：值夜簿多一行、洛恩知道、洛德抄走、王后听见。
{
  let s = game.newGame(21)
  s = teleport(s, 'loc:castle_tower_stairs')
  // 等天黑（塔梯那道门夜里才开）——不瞬移时辰，靠时间自己走
  for (let i = 0; i < 30 && !has(s, 'night(world)'); i++) s = choose(s, 'wait').state
  if (!has(s, 'night(world)')) problems.push('等到不了夜里')
  // 真的是走过去的（不瞬移）；夜里在那间屋子里站一下，才有人看见
  let answer = choose(s, '往北走')
  s = answer.state
  answer = choose(s, 'wait')
  s = answer.state
  if (!has(s, 'someone_saw_you_at_night')) problems.push('夜里在值夜室站着，没有留下"有人看见了"这一笔')
  // 值夜簿上多一行
  answer = choose(s, 'open:item:night_roster')
  s = answer.state
  const read = choices(s).find(choice => String(choice.label).includes('读'))
  if (read) { answer = choose(s, read.id); s = answer.state }
  s = back(s)
  if (!has(s, 'the_roster_noted_a_night_walk')) problems.push('夜里走过之后再看值夜簿，纸上没有多那一行')
  // 洛恩知道
  s = teleport(s, 'loc:castle_outer')
  const watchman = greet(s, 'char:watchman')
  if (!has(watchman.state, 'watchman_asked_you_about_the_stairs')) problems.push('洛恩没有提塔梯上那盏灯')
  // 洛德抄走
  const captain = greet(watchman.state, 'char:captain')
  if (!has(captain.state, 'captain_copied_the_night_walk')) problems.push('洛德没有把那一行抄进本子')
  // 王后听见
  s = teleport(captain.state, 'loc:queen_chamber_door')
  const queen = greet(s, 'char:queen')
  if (!has(queen.state, 'queen_heard_about_your_night_walk')) problems.push('王后没有听说夜里有人从塔梯下来')
  console.log(`十一、夜路留下的痕迹：${['someone_saw_you_at_night', 'the_roster_noted_a_night_walk', 'watchman_asked_you_about_the_stairs', 'captain_copied_the_night_walk', 'queen_heard_about_your_night_walk'].every(fact => has(queen.state, fact)) ? '走通' : '没走通'}`)
}

// 十二、门口那道闸门在「查原因」阶段不死：跟门房说崩了也放人进去（a3 提醒的口子）
// 难度随阶段变难（talk_way_in 在 cause 是 11），所以这里盯的是"最差那一档还有没有路"。
{
  let s = game.newGame(22)
  s = teleport(s, 'loc:cathedral_front')
  {
    const fresh = game.get(s)
    setValueFact(fresh, 'stage', 'story:main', 'cause')
    s = game.add(fresh)
  }
  const talk = choices(s).find(choice => String(choice.label) === '跟门房说一声')
  if (!talk) problems.push('十二：教堂门前没有「跟门房说一声」')
  else {
    const kit = await openGame()
    const start = kit.restore({ format: 1, fainted: false, data: game.get(s) })
    for (const want of ['success', 'partial', 'failure']) {
      const answer = kit.select(start, '跟门房说一声', { want })
      const facts = kit.view(answer.state).facts
      if (facts.includes('likes(char:ferryman, player)')) problems.push('十二：门房放行改变了格里姆的好感')
      if (!facts.includes('castle_gate_passed(player)')) problems.push('十二：门房没有放行')
      if (facts.includes('seen_by_guards(player)') !== (want === 'partial')) problems.push('十二：门房放行时警戒状态和判定不符')
      if (facts.includes('refused_at_gate(player)') !== (want === 'failure') ||
          facts.includes('admitted_by_force(player)') !== (want === 'failure')) problems.push('十二：门房失败的警戒记录不符')
      const walked = kit.select(answer.state, '往北走')
      if (kit.view(walked.state).location !== 'loc:castle_outer') problems.push('十二：门放了人，往北还是没进外庭')
    }
    console.log('十二、门房三档都可进城，留下各自的警戒记录。')
  }
}

// 十三、三档值夜开场（r5 Ied0570ee、Ic343fd87）：按玩家已经知道什么分层，三档不能是同一句换个头。
//   一档·不知道：给面包 → 他信你 → 他一口气把那夜说完（「值的岗」「洗脸」）。
//   二档·知道水声这件事：玩家已经问过他「你知道寝宫里的水声吗」（knows 落下来，人还没信他）——他不再从头讲，
//     改说没说过的那一半（「簿子上」「第三个名字」）。
//   三档·知道他被人要求按手印并替他担了：总管的人给了他一张纸、队长翻本子说没有命令、他手没落下去——
//     他掏出纸来给你看，只说纸和他那只手（「手印」「檐沟」）。
//   判据两条一起用：文本互不相同，**而且是每一档的关键词只出现在自己那一档里**（只有一处不等不算）。
{
  const longestShared = (left, right) => {
    let best = ''
    const table = Array.from({ length: left.length + 1 }, () => new Array(right.length + 1).fill(0))
    for (let i = 1; i <= left.length; i++) {
      for (let j = 1; j <= right.length; j++) {
        if (left[i - 1] !== right[j - 1]) continue
        table[i][j] = table[i - 1][j - 1] + 1
        if (table[i][j] > best.length) best = left.slice(i - table[i][j], i)
      }
    }
    return best
  }
  const open = (extra, bread) => {
    let s = startAtPost(23)
    if (bread) s = giveBread(s)
    const fresh = game.get(s)
    for (const fact of extra) fresh.facts.push(fact)
    s = game.add(fresh)
    return greet(s, 'char:watchman')
  }
  // 只看他自己说的那一段（前面那句「你跟洛恩打招呼：……」不算他的话）
  const hisPart = text => {
    const found = /洛恩：「([\s\S]*?)」/.exec(String(text ?? ''))
    return found ? found[1] : ''
  }
  const tiers = [
    { name: '一档·不知道', facts: [], bread: true, anchors: ['值的岗', '洗脸'] },
    { name: '二档·知道水声', facts: ['knows(player, secret:water_sound)'], bread: false, anchors: ['簿子上', '第三个名字'] },
    { name: '三档·知道他被人要求按手印并替他担了', facts: [
      'watchman_trusts_you(player)',
      'watchman_told_you_the_water(player)',
      'knows(player, secret:water_sound)',
      'watchman_was_questioned(player)',
      'watch_he_said_what_it_cost_him(player)',
      'watch_he_was_told_to_sign(player)',
      'the_captain_says_there_is_no_order(player)',
      'loren_kept_his_hand_off_the_paper(player)',
    ], bread: false, anchors: ['手印', '檐沟'] },
  ]
  const said = tiers.map(tier => {
    const step = open(tier.facts, tier.bread)
    return { ...tier, text: hisPart(step.text) }
  })
  for (const item of said) {
    if (!item.text) problems.push(`十三：${item.name} 那句值夜开场没有说出来（屏幕上没有他的话）`)
  }
  for (let i = 0; i < said.length; i++) {
    for (let j = i + 1; j < said.length; j++) {
      if (said[i].text && said[i].text === said[j].text) {
        problems.push(`十三：${said[i].name} 和 ${said[j].name} 说出来的是同一句`)
      }
    }
  }
  for (const item of said) {
    for (const word of item.anchors) {
      if (!item.text.includes(word)) problems.push(`十三：${item.name} 那句里没有自己的关键词「${word}」`)
    }
    for (const other of said) {
      if (other === item) continue
      for (const word of other.anchors) {
        if (item.text.includes(word)) problems.push(`十三：${item.name} 那句里出现了 ${other.name} 的关键词「${word}」——三档不是三档`)
      }
    }
  }
  const shared = said.flatMap((item, i) => said.slice(i + 1).map(other => longestShared(item.text, other.text)))
  console.log(`十三、三档值夜开场：${said.map(item => `${item.name}（${item.text.length} 字，关键词 ${item.anchors.join('/')}）`).join('；')}；两两最长共用片段 ${shared.map(text => `「${text}」`).join('、')}`)
}

// 十四、天亮之后从值夜室下来、手上没有队长的本子：长凳还横着，玩家从门口就知道「等天黑就能上去」
//     （r5 I72486044、I6e133101；另一半"白天为什么查本子"在 branch_queen.json 的削木头人那条里）
{
  let s = game.newGame(24)
  s = teleport(s, 'loc:castle_tower_stairs')
  for (let i = 0; i < 40 && !has(s, 'night(world)'); i++) s = choose(s, 'wait').state
  if (!has(s, 'night(world)')) problems.push('十四：等到不了夜里')
  else {
    s = choose(s, '往北走').state
    if (!has(s, 'at(player, loc:night_room)')) problems.push('十四：夜里上不去值夜室')
    for (let i = 0; i < 60 && has(s, 'night(world)'); i++) s = choose(s, 'wait').state
    if (has(s, 'night(world)')) problems.push('十四：天一直不亮')
    const down = choose(s, '往南走')
    const text = String(down.text ?? '')
    if (!has(down.state, 'the_bench_told_you_to_wait')) problems.push('十四：天亮下来，长凳那边没有留下「等到夜里」这句话')
    // 只看那一句自己（整屏里别处也可能出现「夜」「黑」——不能拿整屏当真）。
    if (!text.includes('这张凳子') || !text.includes('天黑')) {
      problems.push(`十四：天亮下来，屏幕上没说清「这张凳子天黑才搬」：${text.split('\n').slice(0, 4).join(' ')}`)
    }
    const stated = has(down.state, 'the_bench_told_you_to_wait') && text.includes('这张凳子') && text.includes('天黑')
    console.log(`十四、天亮下来没拿本子：${stated ? '走通' : '没走通'}（长凳「天黑才搬」）`)
  }
}

console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n十四个走法都走得通：面包开口、说给总管、说给王后、拖着不管、不信你不开口、王后的话当钥匙、值夜室那张表三种变化、读过表的人不撞车、夜路的痕迹、门口那道闸门不死、三档值夜开场分得开、天亮下来知道等天黑。')
for (const problem of problems) console.log(`  · ${problem}`)
process.exitCode = problems.length ? 1 : 0
