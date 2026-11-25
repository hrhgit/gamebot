// 「旧年志里那个字」：主线「怎么解」这一站的第三条路——不是问女巫、不是问药婆，是从大教堂那本书里读出来。
//
// 走法：
//   一、从开局走到大教堂，翻旧年志：收获节后面多出来一行「王祷于静湖。归而雨」（真的走得到、读得到）
//   二、只翻到那一行、还不知道王为什么睡着：修士不肯解那个字（给回头的路）
//   三、已经知道王为什么睡着、再回来：他说出那个字——不是祷，是还；`knows(player, secret:ritual_cure)`
//   四、学到之后再见他：他要你一个字也别写下来；大教堂柜子上的年志还摊在那一页
//   五、他答「年志」那两件事（试玩 r5 第 31 行）：缺了三个月的那本 / 那三页被谁拿走——各答各的，都不是「我知道…」的复述；
//       他把一句「我查过」推回来之后，玩家当着他的面翻过年志再问，他才肯多说一句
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
    // 试玩 r5 第 31 行的第二件事：他可以说"我不告诉你"，不可以说"我说不清"——
    // 阶段旁白里那句「缺的那一头他也说不清」会在这一屏一起打印，「他」会被读成修士。
    // 所以他自己那句必须把两头分开（「不是我不知道」），否则玩家读到的是"他也不知道"。
    else if (answer.text && !answer.text.includes('不是我不知道')) problem(`三：他说了那个字，却没有把"我不告诉你"和"我不知道"分开：${answer.text.split('\n').slice(1).join(' ')}`)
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

// ---------- 五、他答「年志」那两件事：各答各的，问句不许被照抄成「我知道」 ----------
// 试玩 r5 第 31 行：问年志的事，他有时把问句原样答成「我知道年志那三页去哪了」——
// 因为顶上那条规则只把问句照抄成陈述句、没有自己的话。这里钉住的四件事：
//   1. 问「那三页去哪了」：他要说是谁来的、他为什么给，不是「我知道…」的复述；
//   2. 问「缺了三个月的那本年志」：答的是他抄过、缺口在哪、他当时以为是虫蛀——和上一条不是同一句；
//   3. 他推回一句「我查过」之后，同一句再问一遍还是推回去（凭据是那条回来的路，不是时间）；
//   4. 玩家当着他的面翻过旧年志、再问同一句：他肯多说一句——年志少了三个月，那是他查的时候看见的。
{
  const game = await createGame()
  const facts = state => game.get(state).facts
  const has = (state, fact) => facts(state).some(item => item.includes(fact))
  const menu = state => game.handle({ op: 'choices', state }).choices
  let asked = 0

  function step(state, wanted) {
    const list = menu(state)
    const choice = list.find(item => item.id === wanted)
      || (wanted.startsWith('action:') ? list.find(item => item.action === wanted.slice(7)) : undefined)
      || list.find(item => String(item.label) === wanted)
      || (wanted.startsWith('label:') ? list.find(item => String(item.label).includes(wanted.slice(6))) : undefined)
    if (!choice) { problem('五：菜单里没有「' + wanted + '」，现在是：' + list.map(item => item.id).join(' / ')); return null }
    return game.handle({ op: 'choose', state, choice: choice.id })
  }
  function toWalk(state) {
    let current = state
    for (let i = 0; i < 12 && menu(current).length && game.handle({ op: 'choices', state: current }).mode !== 'walk'; i++) {
      const cancel = menu(current).find(item => String(item.id) === 'cancel')
      if (!cancel) break
      current = game.handle({ op: 'choose', state: current, choice: cancel.id }).state
    }
    return current
  }
  function seat(factList) {
    const state = game.newGame(32)
    const fresh = game.get(state)
    setValueFact(fresh, 'at', PLAYER, 'loc:cathedral')
    fresh.ui = { mode: 'walk' }
    for (const fact of factList ?? []) fresh.facts.push(fact)
    // 这组断言只验点名后的应答，给玩家两件内情的名字，保留剧情的 knows 前提。
    game.rememberNames(fresh, ['secret:chronicle_gone', 'secret:missing_records'].map(game.world.word).join('。'))
    return game.add(fresh)
  }
  // 问一个人「你知道这件内情吗」：菜单里先点人（第一个候选就是他），再点那件内情。
  function askKnow(state, secret) {
    let current = toWalk(state)
    for (const wanted of ['open:char:cathedral_monk', 'action:talk', 't:ask', 'p:ask.know', 'w0:char:cathedral_monk']) {
      const answer = step(current, wanted)
      if (!answer) return null
      current = answer.state
    }
    const answer = step(current, secret)
    if (!answer) return null
    asked += 1
    return { state: toWalk(answer.state), text: String(answer.text ?? '') }
  }
  const spoken = text => text.split('\n').slice(1).join(' ').trim()
  const echoesIKnow = text => text.includes('「我知道')

  // 五之一：问「年志那三页去哪了」——他自己的话，不是把问句照抄成陈述句
  const gone = askKnow(seat(), 'w1:secret:chronicle_gone')
  if (!gone) problem('五：问不到「你知道年志那三页去哪了」')
  else if (echoesIKnow(gone.text)) problem('五：问年志那三页去哪了，回话是把问句照抄成的陈述句：' + spoken(gone.text))
  else if (!/总管|王印/.test(spoken(gone.text)) || !/我为什么要给/.test(spoken(gone.text))) {
    problem('五：问年志那三页去哪了，他没说自己的话（要说到总管和王印、以及「我为什么要给」）：' + spoken(gone.text))
  } else if (!has(gone.state, 'knows(player, secret:chronicle_gone)')) {
    problem('五：他说了年志那三页被谁拿走，玩家的账上却没有这一条')
  } else say('五、问「你知道年志那三页去哪了」：总管亲自来的、条子上押着王印；「给完我才想——我为什么要给」。')

  // 五之二：问「缺了三个月的那本年志」——另一件事，另一句话
  const missing = askKnow(seat(), 'w1:secret:missing_records')
  if (!missing) problem('五：问不到「你知道缺了三个月的那本年志」')
  else if (echoesIKnow(missing.text)) problem('五：问年志缺的那三个月，回话也是把问句照抄成的陈述句：' + spoken(missing.text))
  else if (!/抄过|虫蛀/.test(spoken(missing.text))) {
    problem('五：问年志缺的那三个月，他没说自己的话（要说到他抄过年志、以及他当时以为是虫蛀）：' + spoken(missing.text))
  } else if (gone && spoken(missing.text) === spoken(gone.text)) {
    problem('五：两条内情答得一模一样——它们不是一件事')
  } else if (!has(missing.state, 'knows(player, secret:missing_records)')) {
    problem('五：他说了缺的是哪三个月，玩家的账上却没有这一条')
  } else say('五、问「你知道缺了三个月的那本年志」：他抄过、缺口在他接手以前就有，缺的是大旱第三年的秋——他第一次翻到那儿以为是虫蛀。')

  // 五之三：推回一句「我查过」，之后没有凭据再问——还是推回去（回来的路是凭据，不是时间）
  const refused = askKnow(seat(), 'w1:?')
  if (!refused) problem('五：问不到「你知道什么」（默认那一项）')
  else if (!refused.text.includes('我查过')) problem('五：问他「你知道什么」，他没有用「我查过」那句推回去：' + spoken(refused.text))
  else if (!has(refused.state, 'answered_off_limits(char:cathedral_monk)')) problem('五：他推回一句，世界却没记下「他答过这一格」')
  else {
    const stubborn = askKnow(refused.state, 'w1:?')
    if (!stubborn) problem('五：他推回之后再问一次，问不出口')
    else if (has(stubborn.state, 'chronicle_the_monk_opened_the_ledger(player)')) {
      problem('五：手里什么凭据都没有，再问一遍他就把年志那一处说出来了——回来的路不该只是时间')
    } else say('五、先问他「你知道什么」：「不知道。记录里没有这一条——我查过。」再问一遍、手里没有凭据：还是推回来。')

    // 五之四：当着他的面翻旧年志，再问同一句——他肯多说一句
    let read = toWalk(stubborn ? stubborn.state : refused.state)
    let opened = step(read, 'open:item:old_chronicle')
    if (!opened) problem('五：大教堂里点不到旧年志')
    else {
      read = opened.state
      const readChoice = menu(read).find(item => item.action === 'read') || menu(read).find(item => String(item.label).includes('读'))
      if (!readChoice) problem('五：旧年志不能读')
      else {
        read = toWalk(game.handle({ op: 'choose', state: read, choice: readChoice.id }).state)
        if (!has(read, 'read(player, item:old_chronicle)')) problem('五：读了旧年志，世界却没记下他翻过这本书')
        const back = askKnow(read, 'w1:?')
        if (!back) problem('五：带着凭据回来，他那一问又走不到')
        else if (back.text === refused.text) problem('五：当着他的面翻过年志再问，他还是只说「我查过」——没有回来的路')
        else if (!back.text.includes('三个月')) problem('五：带着凭据回来，他还是没多说一句（要说出年志少了三个月）：' + spoken(back.text))
        else if (!has(back.state, 'knows(player, secret:missing_records)')) problem('五：他多说了那三个月，玩家的账上却没有这一条')
        else if (!has(back.state, 'chronicle_the_monk_opened_the_ledger(player)')) problem('五：他多说了那三个月，世界却没记下「这一次他说过」')
        else say('五、带着凭据回来（当着他的面翻过旧年志）：「上回我推回去了……查的时候，我翻见一处不对：大旱那一年，年志少了三个月。」')
      }
    }
  }
  say('（第五段问了 ' + asked + ' 次「你知道这件内情吗」，两件内情各问了一次、那句推回来的话问了三次。）')
}

console.log(lines.join('\n'))
console.log(problems.length ? '\n问题 ' + problems.length + ' 条：' : '\n五段都走得通：读到那一行 / 不知道原因时他先不说 / 知道原因之后他说出那个字 / 年志那两件事各答各的 / 推回之后带着凭据回来才有下文。')
for (const text of problems) console.log('  · ' + text)
process.exitCode = problems.length ? 1 : 0
