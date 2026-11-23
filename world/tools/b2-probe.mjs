// b2 的探针：不走地图，直接把玩家放到某个地方、塞几个事实，然后说一句「我到了这儿」，
// 看世界里谁接住了这句话、回了什么。
//
// 回声这种东西在菜单里看不出来（菜单是句型，不是回答），只有真的说出口才知道规则有没有被挑中。
//
//   node tools/b2-probe.mjs
import { createGame } from '../engine/game.mjs'

const game = await createGame()

function stateAt(place, facts) {
  const id = game.newGame(1)
  const state = game.get(id)
  // 先把原来的位置去掉，再放新的——`whereIs` 拿的是第一条 `at(player, …)`。
  state.facts = state.facts.filter(fact => !/^at\(player, /.test(fact))
  state.facts.unshift(`at(player, ${place})`)
  for (const fact of facts) state.facts.push(fact)
  return id
}

function say(listener, place, facts, path = ['t:greet', 'p:greet.where'], want, label, give) {
  let state = stateAt(place, facts)
  const log = []
  // 有 give 就走「给东西」：打开 → 给东西 → 挑那一件。
  if (give) {
    const opened = game.handle({ op: 'choose', state, choice: `open:${listener}` })
    state = opened.state
    const giveEntry = (game.handle({ op: 'choices', state }).choices ?? []).find(choice => choice.label === '给东西')
    if (!giveEntry) return { log: ['✗ 菜单里没有「给东西」'], state }
    state = game.handle({ op: 'choose', state, choice: giveEntry.id }).state
    const item = (game.handle({ op: 'choices', state }).choices ?? []).find(choice => String(choice.label).includes(give))
    if (!item) return { log: [`✗ 手上没有「${give}」`], state }
    const answer = game.handle({ op: 'choose', state, choice: item.id })
    return { log: [(answer.text ?? '').trim()], state: answer.state }
  }
  // labels: true —— 只打开这个人、把菜单里有什么打出来（看第一屏长什么样）
  if (label === '（只看菜单）') {
    const opened = game.handle({ op: 'choose', state, choice: `open:${listener}` })
    state = opened.state
    const list = game.handle({ op: 'choices', state }).choices ?? []
    return { log: [(opened.text ?? '').trim(), '（这是我自己的清单，不是游戏原文。真界面里这些是按钮。）' + list.map(one => one.label).join(' / ')], state }
  }
  // 有 label 就只点那一项（菜单里的一项动作），不走说话。
  if (label) {
    const opened = game.handle({ op: 'choose', state, choice: `open:${listener}` })
    state = opened.state
    const item = (game.handle({ op: 'choices', state }).choices ?? []).find(choice => choice.label === label)
    if (!item) return { log: [`✗ 这一屏没有「${label}」：` + (game.handle({ op: 'choices', state }).choices ?? []).map(one => one.label).join(' | ')], state }
    const answer = game.handle({ op: 'choose', state, choice: item.id })
    return { log: [(answer.text ?? '').trim()], state: answer.state }
  }
  for (const choice of [`open:${listener}`, 'm:0', ...path]) {
    const answer = game.handle({ op: 'choose', state, choice })
    if (answer.error) return { log: [`✗ ${choice}: ${answer.error}`], state }
    state = answer.state
    if (answer.replies?.length) log.push(answer.replies.map(reply => reply.text ?? reply.sentence).join(' / '))
  }
  // 后面剩下的空：挑第一个能选的（规则接的是句型，填什么词不影响谁接住）。
  // `want` 给了就优先挑标签里带它的那一个——「问哪一件内情」得挑到具体那一件，不能挑成通配。
  for (let depth = 0; depth < 3; depth++) {
    const options = game.handle({ op: 'choices', state }).choices ?? []
    const usable = options.filter(option => !String(option.id).startsWith('cancel'))
    const needle = Array.isArray(want) ? want[depth] : want
    const pick = (needle ? usable.find(option => String(option.label).includes(needle)) : null) ?? usable[0]
    if (!pick) return { log: [...log, '（没有可选的了）'], state }
    const answer = game.handle({ op: 'choose', state, choice: pick.id })
    state = answer.state
    log.push(`（我说：${pick.label}）`)
    if (answer.text) log.push((answer.text ?? '').trim())
    if (answer.replies?.length) log.push('回复：' + answer.replies.map(reply => reply.text ?? reply.sentence).join(' / '))
    if (answer.replies?.length) break
  }
  return { log, state }
}

const cases = [
  {
    name: '洛德 · 沃自己走回来之后（请他在门口写一行字）',
    listener: 'char:captain',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'wal_went_back(player)', 'at(char:deserter, loc:castle_outer)'],
    label: '请他在门口替这个人写一行字',
  },
  {
    name: '洼地 · 他走后（把碗拿出来压上石头）',
    listener: 'char:deserter',
    place: 'loc:pinewood_hollow',
    facts: ['wal_went_back(player)'],
    label: '（只看菜单）',
  },
  {
    name: '外庭 · 打量站在院子里的他',
    listener: 'char:captain',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'wal_went_back(player)', 'at(char:deserter, loc:castle_outer)'],
    label: '（只看菜单）',
  },
  {
    name: '王后 · 把名册那一页给她（她该把纸还回来）',
    listener: 'char:queen',
    place: 'loc:queen_chamber_door',
    facts: ['holder(item:roster_page, player)'],
    give: '名册',
  },
  {
    name: '沃 · 只有名册、他还不信你（把纸按在他面前）',
    listener: 'char:deserter',
    place: 'loc:pinewood_hollow',
    facts: ['holder(item:roster_page, player)'],
    label: '把那一页纸按在他面前',
  },
  {
    name: '洛德 · 沃自己走回来之后（问他这一笔怎么记）',
    listener: 'char:captain',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'wal_went_back(player)', 'at(char:deserter, loc:castle_outer)'],
    label: '「这一笔你打算怎么记？」',
  },
  {
    name: '沃 · 搬到荆丛之后（碗留下了）',
    listener: 'char:deserter',
    place: 'loc:pinewood_thicket',
    facts: ['wal_settled(player)', 'wal_hidden(player)', 'captain_suspects(player)', 'at(char:deserter, loc:pinewood_thicket)'],
  },
  {
    name: '沃 · 搬到荆丛之后（安安静静）',
    listener: 'char:deserter',
    place: 'loc:pinewood_thicket',
    facts: ['wal_settled(player)', 'wal_hidden(player)', 'at(char:deserter, loc:pinewood_thicket)'],
  },
  {
    name: '洛德 · 沃自己走回来之后',
    listener: 'char:captain',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'wal_went_back(player)', 'at(char:deserter, loc:castle_outer)', 'captain_told_about_the_roster(player)'],
  },
  {
    name: '洛德 · 玩家刚到外庭，打开他',
    listener: 'char:captain',
    place: 'loc:castle_outer',
    facts: [],
    label: '（只看菜单）',
  },
  {
    name: '洛恩 · 玩家刚到外庭，打开他',
    listener: 'char:watchman',
    place: 'loc:castle_outer',
    facts: [],
    label: '（只看菜单）',
  },
  {
    name: '王后 · 把名册那一页给她',
    listener: 'char:queen',
    place: 'loc:queen_chamber_door',
    facts: ['holder(item:roster_page, player)'],
    give: '名册',
  },
  {
    name: '王后 · 她已经见过名册，再听说字条',
    listener: 'char:queen',
    place: 'loc:queen_chamber_door',
    facts: ['holder(item:captain_note, player)', 'queen_read_the_roster_page(player)'],
    path: ['t:tell', 'p:tell.hold'],
    want: ['队长写的字条', '你'],
  },
  {
    name: '沃 · 数记数石（手里有那块石头）',
    listener: 'char:deserter',
    place: 'loc:pinewood_hollow',
    facts: ['holder(item:tally_stone, player)'],
    label: '把记数石上的横杠数给他听',
  },
  {
    name: '沃 · 被你威胁过（先前的信任也没了）',
    listener: 'char:deserter',
    place: 'loc:pinewood_hollow',
    facts: [],
    path: ['t:threaten', 'p:threaten.fight'],
  },
  {
    name: '沃 · 喂过面包、还没让他开口',
    listener: 'char:deserter',
    place: 'loc:pinewood_hollow',
    facts: ['fed_the_deserter(player)'],
  },
  {
    name: '沃 · 坐下来过（信了你）',
    listener: 'char:deserter',
    place: 'loc:pinewood_hollow',
    facts: ['fed_the_deserter(player)', 'wals_trusts(player)'],
  },
  {
    name: '沃 · 喂过面包就再没回来（他没走，只是不等了）',
    listener: 'char:deserter',
    place: 'loc:pinewood_hollow',
    facts: ['fed_the_deserter(player)', 'wals_clammed(player)', 'he_closed_up_after_you_left(player)'],
  },
  {
    name: '洛德 · 交出去之后',
    listener: 'char:captain',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'wal_handed_over(player)', 'captain_asked_the_question(player)', 'captain_vouches(player)'],
  },
  {
    name: '洛德 · 藏起来之后（他知道有人在林子里）',
    listener: 'char:captain',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'wal_hidden(player)', 'captain_asked_the_question(player)'],
  },
  {
    name: '洛德 · 什么都没做，他的人自己找到他',
    listener: 'char:captain',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'at(char:deserter, loc:castle_outer)', 'captain_asked_the_question(player)'],
  },
  {
    name: '洛德 · 被骗之后盯着你',
    listener: 'char:captain',
    place: 'loc:castle_outer',
    facts: ['captain_suspects(player)', 'captain_got_a_wrong_lead(player)'],
  },
  {
    name: '洛恩 · 交出去之后的回声',
    listener: 'char:watchman',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'wal_handed_over(player)'],
  },
  {
    name: '阿尔玛 · 门口有些日子没有柴了（藏起来、没跟洛德报过）',
    listener: 'char:smith',
    place: 'loc:forge',
    facts: ['wal_settled(player)', 'wal_hidden(player)'],
    path: ['t:ask', 'p:ask.know'],
    want: ['阿尔玛', '搬走'],
  },
  {
    name: '阿尔玛 · 有人来问过林子里的事（问城堡封了；跟洛德报过）',
    listener: 'char:smith',
    place: 'loc:forge',
    facts: ['wal_settled(player)', 'wal_hidden(player)', 'captain_asked_the_question(player)'],
    path: ['t:ask', 'p:ask.know'],
    want: ['阿尔玛', '封'],
  },
  {
    name: '沃 · 在外庭，被交出来之后',
    listener: 'char:deserter',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'wal_handed_over(player)', 'at(char:deserter, loc:castle_outer)'],
  },
  {
    name: '沃 · 林口那边喊了两回（被骗过的搜林）',
    listener: 'char:deserter',
    place: 'loc:pinewood_hollow',
    facts: ['warded_off_the_search(player)', 'captain_got_a_wrong_lead(player)'],
  },
  {
    name: '沃 · 他自己走回来之后',
    listener: 'char:deserter',
    place: 'loc:castle_outer',
    facts: ['wal_settled(player)', 'wal_went_back(player)', 'at(char:deserter, loc:castle_outer)'],
  },
]

for (const one of cases) {
  const { log } = say(one.listener, one.place, one.facts, one.path, one.want, one.label, one.give)
  console.log(`\n=== ${one.name}`)
  for (const line of log) console.log(line)
}
