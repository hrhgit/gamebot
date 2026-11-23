// 支线「石滩上的名字」：四种收场能不能真的走到，以及「什么都没做」的那一条会不会自己发生。
//
// 走法（每种都从开局走）：
//   一、说给她听：问出九年前给出去的是什么 → 给面包 → 拿起发带 → 还给她 → 到平石前 → 回小屋问老鸦两次
//   二、带她走：给面包 → 告辞说往客栈去 → 到客栈，她跟了进来
//   三、不管她：见一面就走、回来、再走 —— 她自己走进水里，客栈里有人提起
//   四、失败路线：当着他的面把戒指拿走 → 把铜币交给水里的东西（它不收）→ 仍然能走到收场一
//   五、还回去：拿着戒指搁在平石上（名字还没有）→ 回小屋，他自己给出名字、第一次往水边走
//       → 他到水线上叫出那一声，她当着他的面下去；浅湾里能看见她坐着
//   六、先有名字、后还戒指：一样能走到他下来叫那一声
//   七、三处原先没有下文的细节：问她爹喜不喜欢她、把发带交给他、把水下石阶读两遍
//   八、在平石前跪第一次、第二次：各有各的话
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
  const found = game.choices(state).choices.filter(choice => choice.label === wanted)
  if (!found.length) {
    problem(`菜单里没有「${wanted}」，现在是：${game.choices(state).choices.map(choice => choice.label).join(' / ')}`)
    return null
  }
  return found[0]
}

function choose(state, wanted, note = '') {
  const choice = pick(state, wanted)
  if (!choice) return null
  const answer = game.select(state, choice.id)
  if (note && answer.text) say(`${note}${String(answer.text).split('\n')[0]}`)
  return answer.state
}

function menuOf(state, id) {
  try {
    return game.objectMenu(state, id).state
  } catch (error) {
    problem(`打不开 ${id}：${error.message}`)
    return null
  }
}

const talk = (state, who) => {
  const menu = menuOf(state, who)
  return menu ? choose(menu, '说话') : null
}

/** 问他/她「九年前守湖人给出去的东西」。 */
function askAboutTheGift(state, who, personLabel) {
  let current = talk(state, who)
  for (const step of ['问一问', '问对方知不知道这件内情', personLabel, '九年前守湖人给出去的东西']) {
    if (!current) return null
    current = choose(current, step)
  }
  return current
}

/** 跟一个人打招呼（规则挂在「听到一句招呼」上，要把那句招呼说完）。 */
function greet(state, who) {
  let current = menuOf(state, who)
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) {
    if (!current) return { state, text: '' }
    current = choose(current, step)
  }
  if (!current) return { state, text: '' }
  const word = game.choices(current).choices.find(choice => choice.id.startsWith('["word"'))
  if (!word) {
    problem(`跟 ${who} 打招呼时没有词可选：${game.choices(current).choices.map(choice => choice.label).join(' / ')}`)
    return { state, text: '' }
  }
  const answer = game.select(current, word.id)
  return { state: answer.state, text: String(answer.text ?? '') }
}

/** 问老鸦「对湿衣服的女孩的看法」（就是「你喜欢她吗」那一型）。 */
function askLikes(state) {
  let current = menuOf(state, 'char:lake_keeper')
  for (const step of ['说话', '问一问', '问他对某样东西的看法', '老鸦']) {
    if (!current) return { state, text: '' }
    current = choose(current, step)
  }
  if (!current) return { state, text: '' }
  const girl = game.choices(current).choices.find(choice => choice.label === '湿衣服的女孩')
  if (!girl) {
    problem('问他看法时选不到「湿衣服的女孩」')
    return { state, text: '' }
  }
  const answer = game.select(current, girl.id)
  return { state: answer.state, text: String(answer.text ?? '') }
}

// ---------- 一、说给她听 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  if (where(state) !== 'loc:lake_shingle') problem('一：走不到静湖·石滩')
  else {
    if (!has(state, 'at(char:lake_girl, loc:lake_shingle)')) problem('一：石滩上没有那个女孩')
    state = askAboutTheGift(state, 'char:lake_girl', '湿衣服的女孩')
    if (!has(state, 'knows(player, secret:keeper_gift)')) problem('一：问过她之后，玩家还不知道九年前给出去的是什么')
    else say('一：她说出「他给出去的是我」，世界记下了。')

    state = choose(menuOf(state, 'char:lake_girl'), '给东西')
    state = choose(state, '一块黑面包')
    if (!has(state, 'likes(char:lake_girl, player)')) problem('一：给她面包之后，她并没有因此记住玩家')

    state = choose(menuOf(state, 'item:wet_ribbon'), '拿起')
    if (!has(state, 'holder(item:wet_ribbon, player)')) problem('一：发带拿不起来')

    state = choose(menuOf(state, 'char:lake_girl'), '给东西')
    state = choose(state, '湿的发带')
    if (!has(state, 'knows_the_first_half(player)')) problem('一：把发带还给她，她没有说出绣的那一个字')

    state = travel(state, 'loc:lake_altar')
    if (!has(state, 'saw_the_two_hollows(player)')) problem('一：站到平石前，那两个跪出来的窝没有被说出来')

    state = travel(state, 'loc:lake_keeper_hut')
    if (where(state) !== 'loc:lake_keeper_hut') problem('一：走不到守湖人小屋')
    else {
      state = askAboutTheGift(state, 'char:lake_keeper', '老鸦')
      if (!has(state, 'keeper_admitted(char:lake_keeper)')) problem('一：知道内情、看过平石之后，老鸦仍然不提那两个窝')
      state = askAboutTheGift(state, 'char:lake_keeper', '老鸦')
      if (!has(state, 'keeper_said_the_name(char:lake_keeper)')) problem('一：第二次问他，他没有说出名字')
      else say('一：老鸦说出了「小禾」，托玩家带回去。')
    }

    state = travel(state, 'loc:lake_shingle')
    if (!has(state, 'rests_in_the_water(char:lake_girl)')) problem('一：回到石滩，她没有听到名字、没有歇下来')
    else if (where(state) === 'loc:lake_shingle' && game.view(state).people.some(person => person.id === 'char:lake_girl')) {
      problem('一：她歇下来之后还站在石滩上，位置没有变')
    } else say('一：名字到了，她走进浅水坐下——收场一成立。')
  }
}

// ---------- 二、带她走 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  if (where(state) !== 'loc:lake_shingle') problem('二：走不到静湖·石滩')
  else {
    state = choose(menuOf(state, 'char:lake_girl'), '给东西')
    state = choose(state, '一块黑面包')
    let talking = talk(state, 'char:lake_girl')
    for (const step of ['告辞', '说自己往哪儿去', '三只鸦客栈']) {
      if (!talking) break
      talking = choose(talking, step)
    }
    state = talking ?? state
    if (!has(state, 'follows(player, char:lake_girl)')) problem('二：给了面包、说了要去哪，她并没有跟上来')

    state = travel(state, 'loc:inn')
    if (!has(state, 'at(char:lake_girl, loc:inn)')) problem('二：走到客栈之后，她不在客栈')
    else if (!game.view(state).people.some(person => person.id === 'char:lake_girl')) problem('二：客栈的事实里有她，可她在场上没出现')
    else say('二：她跟进了客栈，站在门里——收场二成立。')
  }
}

// ---------- 三、不管她 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  if (where(state) !== 'loc:lake_shingle') problem('三：走不到静湖·石滩')
  else {
    const met = has(state, 'met_the_girl(player)')
    if (!met) problem('三：站到石滩上，她自己没有开口')
    state = travel(state, 'loc:lake_north_shore')   // 第一次走开：她问「你还会回来吗」
    state = travel(state, 'loc:lake_shingle')
    state = travel(state, 'loc:lake_north_shore')   // 第二次走开：她自己走进水里
    if (!has(state, 'went_into_the_water(char:lake_girl)')) problem('三：见过面、两次走开，她仍然站在石滩上没有动')
    else say('三：第二次走开，她自己走进了水里。')

    state = travel(state, 'loc:inn')
    if (!has(state, 'heard_the_innkeeper_talk_about_the_girl(player)')) problem('三：客栈里没有人提起石滩上那个孩子不见了')
    else say('三：客栈里有人提起她不见了——世界记住了玩家没做的事。')

    state = travel(state, 'loc:lake_shingle')
    if (!has(state, 'saw_the_empty_beach(player)')) problem('三：再回石滩，空下来的石滩没有一句话')
    else say('三：回石滩，只剩靠水的湿石头。')
  }
}

// ---------- 四、失败路线：当着他的面拿走戒指，交铜币被水退回来，仍然能收场 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  state = askAboutTheGift(state, 'char:lake_girl', '湿衣服的女孩')
  state = travel(state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  if (!has(state, 'keeper_told_you_to_put_it_back(player)')) problem('四：当着他的面拿走戒指，他没有说一句话')

  state = travel(state, 'loc:lake_island')
  if (where(state) !== 'loc:lake_island') problem('四：走不到湖心岛')
  else {
    state = choose(menuOf(state, 'char:lake_spirit'), '给东西')
    state = choose(state, '铜币×1')
    if (has(state, 'the_lake_has_the_ribbon(char:lake_spirit)')) problem('四：交铜币居然被当成了交发带')
    if (!has(state, 'holder(item:coin, player)')) problem('四：水里的东西把铜币收下了——它应该退回来')
    else say('四：交铜币，水把它推了回来，没有说「够了」。')
  }

  // 这条失败路线上仍然能收场：不靠发带，靠平石与老鸦
  state = travel(state, 'loc:lake_altar')
  if (!has(state, 'saw_the_two_hollows(player)')) problem('四：走失败路线时，平石不说话了')
  state = travel(state, 'loc:lake_keeper_hut')
  state = askAboutTheGift(state, 'char:lake_keeper', '老鸦')
  state = askAboutTheGift(state, 'char:lake_keeper', '老鸦')
  if (!has(state, 'keeper_said_the_name(char:lake_keeper)')) problem('四：失败路线上老鸦始终不说名字——这条线被堵死了')
  else {
    state = travel(state, 'loc:lake_shingle')
    if (!has(state, 'rests_in_the_water(char:lake_girl)')) problem('四：失败路线上拿到了名字，可她仍然没有歇下来')
    else say('四：拿走戒指、交错过东西，仍然走到了收场一。')
  }
}

// ---------- 五、把戒指搁回平石：水里的东西要的那一样，真的能还 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  state = travel(state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  if (!has(state, 'holder(item:silver_ring, player)')) problem('五：戒指拿不起来')
  state = travel(state, 'loc:lake_altar')
  state = choose(menuOf(state, 'item:silver_ring'), '放下')
  if (!has(state, 'ring_laid_on_the_stone(player)')) problem('五：把戒指搁在平石上，石头没有收')
  else if (has(state, 'at(item:silver_ring, loc:lake_altar)')) problem('五：石头收了，戒指还躺在平石上')
  else say('五：戒指搁在平石上，石头收了——它只多要一声名字。')

  // 名字还没到：只还戒指，她不会自己走
  const half = travel(state, 'loc:lake_shingle')
  if (has(half, 'rests_in_the_water(char:lake_girl)')) problem('五：名字还没到手，她已经被打发了——石头不该替名字说话')
  else say('五：只还了戒指、没有名字，她还站在石滩上。')

  // 回小屋：他第一次自己把名字给出来，并且走得开
  state = travel(state, 'loc:lake_keeper_hut')
  const told = greet(state, 'char:lake_keeper')
  state = told.state
  if (!has(state, 'keeper_said_the_name(char:lake_keeper)')) problem('五：戒指还回去了，老鸦仍不肯说名字')
  else if (!has(state, 'keeper_going_down(char:lake_keeper)')) problem('五：戒指还回去了，他还是走不到水边')
  else say('五：老鸦说出「小禾」，第一次往水边走。')

  state = travel(state, 'loc:lake_shingle')
  if (!has(state, 'the_father_stood_at_the_water(player)')) problem('五：回到石滩，他没有下来叫那一声')
  else if (!has(state, 'rests_in_the_water(char:lake_girl)')) problem('五：他叫了名字，她仍然站着')
  else if (!has(state, 'at(char:lake_keeper, loc:lake_shingle)')) problem('五：叫完名字，他不在水线上')
  else say('五：他自己走到水线，叫出「小禾」，她当着他的面下到齐腰的水里。')

  // 收场之后：水线上的老鸦有自己的话
  const waterSide = greet(state, 'char:lake_keeper')
  state = waterSide.state
  if (!/第九年/.test(waterSide.text)) problem(`五：在水线上跟他打招呼，他不说自己的话：${waterSide.text.slice(0, 80)}`)
  else say('五：水线上的老鸦说「我数到第九年，就不用再数了」。')
  // 石滩空下来（她走了之后的那一句，要再走一拍才有）
  if (!has(state, 'saw_the_empty_beach(player)')) {
    state = travel(state, 'loc:lake_north_shore')
    state = travel(state, 'loc:lake_shingle')
  }
  if (!has(state, 'saw_the_empty_beach(player)')) problem('五：她下去之后，石滩没有空下来')
  state = travel(state, 'loc:lake_shallows')
  if (!has(state, 'saw_her_sitting_in_the_water(player)')) problem('五：浅湾里看不见她坐着')
  else say('五：浅湾里能看见她坐在齐腰的水里——世界留下了一个找得到的人。')
}

// ---------- 六、先有名字、后还戒指：同一个收场，另一条顺序 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  state = askAboutTheGift(state, 'char:lake_girl', '湿衣服的女孩')
  state = travel(state, 'loc:lake_altar')
  state = travel(state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  state = askAboutTheGift(state, 'char:lake_keeper', '老鸦')
  state = askAboutTheGift(state, 'char:lake_keeper', '老鸦')
  if (!has(state, 'heard_the_name(player)')) problem('六：先问名字的那条路走不通')
  else {
    state = travel(state, 'loc:lake_altar')
    state = choose(menuOf(state, 'item:silver_ring'), '放下')
    state = travel(state, 'loc:lake_shingle')
    if (!has(state, 'the_father_stood_at_the_water(player)')) problem('六：名字先有、戒指后还，他没有下来叫那一声')
    else if (!has(state, 'rests_in_the_water(char:lake_girl)')) problem('六：他叫了名字，她仍然站着')
    else say('六：名字先有、戒指后还，他一样走下来叫完那一声。')
  }
}

// ---------- 七、原先没有下文的三处：喜不喜欢、发带、石阶上那行小字 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_keeper_hut')
  const first = askLikes(state)
  state = first.state
  if (!has(state, 'likes(char:lake_keeper, char:lake_girl)')) problem('七：问他喜不喜欢那个女孩，他不认')
  else if (!/闺女/.test(first.text)) problem(`七：问他喜不喜欢那个女孩，答得不像他：${first.text.slice(0, 80)}`)
  else say('七：问他喜不喜欢那个女孩，他认了——「她是我闺女」。')
  const again = askLikes(state)
  if (!/问过了/.test(again.text)) problem(`七：再问一遍，还是同一段话：${again.text.slice(0, 80)}`)
  state = again.state

  // 发带交给他：他认得那个字，也认得自己没给出去的后半个名字
  state = travel(state, 'loc:lake_shingle')
  state = choose(menuOf(state, 'item:wet_ribbon'), '拿起')
  state = travel(state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'char:lake_keeper'), '给东西')
  state = choose(state, '湿的发带')
  if (!has(state, 'keeper_held_the_ribbon(player)')) problem('七：把发带交给他，他没有看那个字')
  else if (!has(state, 'holder(item:wet_ribbon, player)')) problem('七：他看完了没有把发带还回来')
  else say('七：把发带交给他，他认得那个字，也认得自己没给出去的后半个名字。')

  // 水下石阶读两遍，再回小屋
  state = travel(state, 'loc:lake_steps')
  state = choose(menuOf(state, 'item:lake_steps_stone'), '读上面的字')
  state = choose(menuOf(state, 'item:lake_steps_stone'), '读上面的字')
  if (!has(state, 'read_the_steps_twice(player)')) problem('七：水下石阶读不出第二遍的东西')
  state = travel(state, 'loc:lake_keeper_hut')
  const line = greet(state, 'char:lake_keeper')
  if (!has(line.state, 'keeper_admitted_the_line(player)')) problem('七：那行划出来的小字，老鸦始终不认')
  else say('七：他说出那行小字是自己划的——「她走下去的时候，还是活的」。')
}

// ---------- 八、在平石前跪下来：第二、第三次各有自己的话 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_altar')
  const kneel = (current) => choose(menuOf(current, 'item:lake_flat_stone'), '跪下来')
  state = kneel(state)
  if (!has(state, 'kneeled_at_the_flat_stone(player)')) problem('八：第一次在平石前跪下，世界没有记下')
  const second = kneel(state)
  if (!has(second, 'kneeled_twice_at_the_flat_stone(player)')) problem('八：第二次跪下，石头底下那一声没有出来')
  else say('八：第一次跪进那个窝，第二次听见石头底下的声音——跪下不再只有同一句话。')
}

console.log('支线「石滩上的名字」：')
for (const line of lines) console.log(`  · ${line}`)
if (problems.length) {
  console.log('\n问题：')
  for (const item of problems) console.log(`  · ${item}`)
  process.exitCode = 1
} else {
  console.log('\n四种收场、另一条顺序、三处旧细节与两次跪下，都走得通。')
}

