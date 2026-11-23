// 「旧年志里那个字」：主线「怎么解」这一站的第三条路——不是问女巫、不是问药婆，是从大教堂那本书里读出来。
//
// 走法：
//   一、从开局走到大教堂，翻旧年志：收获节后面多出来一行「王祷于静湖。归而雨」（真的走得到、读得到）
//   二、只翻到那一行、还不知道王为什么睡着：修士不肯解那个字（给回头的路）
//   三、已经知道王为什么睡着、再回来：他说出那个字——不是祷，是还；`knows(player, secret:ritual_cure)`
//   四、学到之后再见他：他要你一个字也别写下来；大教堂柜子上的年志还摊在那一页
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

// ---------- 一、真的走过去、真的读到那一行 ----------
{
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
  function choose(state, wanted) {
    const choice = game.choices(state).choices.find(item => item.id === wanted || String(item.label) === wanted)
    if (!choice) { problem(`一：菜单里没有「${wanted}」，现在是：${menu(state).join(' / ')}`); return null }
    return game.select(state, choice.id).state
  }
  let state = travel(game.start(31).state, 'loc:cathedral')
  if (where(state) !== 'loc:cathedral') problem(`一：走不到大教堂，停在 ${where(state)}`)
  else {
    const opened = game.objectMenu(state, 'item:old_chronicle')
    if (!opened) problem('一：大教堂里点不到旧年志')
    else {
      state = opened.state
      const read = game.choices(state).choices.find(choice => String(choice.label).includes('读'))
      if (!read) problem(`一：旧年志不能读：${menu(state).join(' / ')}`)
      else {
        state = game.select(state, read.id).state
        if (!has(state, 'you_read_about_the_kings_prayer(player)')) problem('一：读了旧年志，没有读到收获节后面多出来的那一行')
        else say('一、走到大教堂、翻开旧年志：收获节后面多出一行「王祷于静湖。归而雨」。')
      }
    }
  }
}

// ---------- 二和四、修士：先不肯说，知道了才说 ----------
// 这一段用"把已经知道的那件事直接放进局面"的装置（主线那条长路另有 a1-story 在走）。
{
  const game = await createGame()
  const facts = state => game.get(state).facts
  const has = (state, fact) => facts(state).some(item => item.includes(fact))
  function choose(state, wanted) {
    const choice = game.handle({ op: 'choices', state }).choices.find(item => item.id === wanted || String(item.label) === wanted)
    if (!choice) { problem(`二：菜单里没有「${wanted}」`); return null }
    return game.handle({ op: 'choose', state, choice: choice.id }).state
  }
  function toWalk(state) {
    let current = state
    for (let i = 0; i < 10 && game.handle({ op: 'choices', state: current }).mode !== 'walk'; i++) current = choose(current, '取消')
    return current
  }
  function greet(state, who) {
    const open = game.handle({ op: 'choices', state }).choices.find(choice => String(choice.label).includes(who))
    let current = game.handle({ op: 'choose', state, choice: open.id }).state
    current = choose(current, '说话')
    current = choose(current, '打招呼')
    current = choose(current, '说自己到了哪儿')
    const word = game.handle({ op: 'choices', state: current }).choices[0]
    const answer = game.handle({ op: 'choose', state: current, choice: word.id })
    return { state: toWalk(answer.state), text: String(answer.text ?? '') }
  }
  function seat(factList) {
    let state = game.newGame(32)
    const fresh = game.get(state)
    setValueFact(fresh, 'at', PLAYER, 'loc:cathedral')
    fresh.ui = { mode: 'walk' }
    for (const fact of factList) fresh.facts.push(fact)
    return game.add(fresh)
  }

  // 二、只知道那一行、不知道原因：他不说
  {
    let state = seat(['you_read_about_the_kings_prayer(player)', 'read(player, item:old_chronicle)'])
    const answer = greet(state, '伊尔玛')
    if (has(answer.state, 'knows(player, secret:ritual_cure)')) problem('二：还不知道王为什么睡着，修士就把那个字说出来了')
    else if (answer.text && !answer.text.includes('知道')) problem(`二：他没有把"先得知道王为什么睡着"说出来：${answer.text.split('\n').slice(1).join(' ')}`)
    else say('二、只翻到那一行、不知道原因：修士把年志按回桌上——"你先得知道王为什么睡着"。')
  }

  // 三、知道了原因再回来：他说出那个字
  let learned
  {
    let state = seat(['you_read_about_the_kings_prayer(player)', 'read(player, item:old_chronicle)', 'knows(player, secret:kings_sleep)'])
    const answer = greet(state, '伊尔玛')
    learned = answer.state
    if (!has(learned, 'knows(player, secret:ritual_cure)')) problem('三：已经知道原因、又翻过那一页，修士还是没有说出那个字')
    else if (answer.text && !answer.text.includes('还')) problem(`三：修士说的是那个字，可话里没有"还"：${answer.text.split('\n').slice(1).join(' ')}`)
    else say('三、知道原因之后再回来：他说「原来写的是"还"。这一步不是求，是还」——解法到手。')
  }

  // 四、学到之后再见他：他要你一个字也别写下来；柜子上的年志还摊着
  {
    let state = learned
    const answer = greet(state, '伊尔玛')
    if (!has(answer.state, 'chronicle_the_monk_asked_you_to_keep_quiet(player)')) problem('四：学到之后再见他，他没有要你别说出去')
    let watched = answer.state
    if (game.handle({ op: 'choices', state: watched }).mode !== 'walk') watched = toWalk(watched)
    watched = choose(watched, 'wait')
    if (!has(watched, 'chronicle_you_saw_the_page_left_open(player)')) problem('四：大教堂柜子上的年志没有留在那一页')
    else say('四、学到之后：他要你一个字也别写；柜子上的年志还摊在收获节那几页。')
  }
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n三条走法都走得通：读到那一行 / 不知道原因时他先不说 / 知道原因之后他说出那个字。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
