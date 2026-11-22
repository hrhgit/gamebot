// 支线「石滩上的名字」：三种收场能不能真的走到，以及「什么都没做」的那一条会不会自己发生。
//
// 四种走法，每种都从开局走：
//   一、说给她听：问出九年前给出去的是什么 → 给面包 → 拿起发带 → 还给她 → 到平石前 → 回小屋问老鸦两次
//   二、带她走：给面包 → 告辞说往客栈去 → 到客栈，她跟了进来
//   三、不管她：见一面就走、回来、再走 —— 她自己走进水里，客栈里有人提起
//   四、失败路线：当着他的面把戒指拿走 → 把铜币交给水里的东西（它不收）→ 仍然能走到收场一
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

console.log('支线「石滩上的名字」：')
for (const line of lines) console.log(`  · ${line}`)
if (problems.length) {
  console.log('\n问题：')
  for (const item of problems) console.log(`  · ${item}`)
  process.exitCode = 1
} else {
  console.log('\n三种收场与失败路线都走得通。')
}
