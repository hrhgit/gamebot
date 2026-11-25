// 支线「石滩上的名字」：四种收场能不能真的走到，以及「什么都没做」的那一条会不会自己发生。
//
// 走法（每种都从开局走）：
//   一、说给她听：问出九年前给出去的是什么 → 给面包 → 拿起发带 → 还给她 → 到平石前 → 回小屋问老鸦两次
//   二、带她走：给面包 → 告辞说往客栈去 → 到客栈，她跟了进来；在客栈打量她、问她想要什么；
//       亲口告诉她爹她在哪儿以后，他的招呼从「石滩空了」换成问客栈的门朝哪边开
//   三、不管她：见一面就走、回来、再走 —— 她自己走进水里，客栈里有人提起
//   四、失败路线：当着他的面把戒指拿走 → 把铜币交给水里的东西（它不收）→ 仍然能走到收场一
//   五、还回去：拿着戒指搁在平石上（名字还没有）→ 回小屋，他自己给出名字、第一次往水边走
//       → 他到水线上叫出那一声，她当着他的面下去；浅湾里能看见她坐着
//   六、先有名字、后还戒指：一样能走到他下来叫那一声
//   七、三处原先没有下文的细节：问她爹喜不喜欢她、把发带交给他、把水下石阶读两遍
//   八、在平石前跪第一次、第二次：各有各的话
//   九、戒指在手上 / 搁在平石上 / 丢在地上时问水里的东西，三种答话；戒指交给它、老鸦、老柯，三个都指回平石
//   十、东岸等人：戒指没还时他隔水指路，还回去以后他才真的过岸
//   十一、知道解法之后把戒指交给水里的东西：先看见水面退一级、账平了，才到国王醒来
//   十二、她收着的那半块面包：她自己走后留在滩上能捡；没给过面包就没有；跟到客栈的那条路她自己吃了
//   十三、发带交给水里的东西以后回滩上跟她打招呼：她知道它不在了，不再说「发带在你身上」
//   十四、说明里点名的规则都还在：说明会过期，而没人会去读第二遍
//   十五、菜单第一项「直接问「什么」」：戒指在屋里/手上/地上/平石上、账平了以后、她怕什么，六个阶段各问一遍
//   十六、她说的话跟着世界变：说爹在桦树林/在城里不是同一句；戒指在手上/已还回平石，湖下的回应不是同一句；石头骨头船桨都留在滩上
//
// 退出码：0 全过；1 世界坏了；2 这条检查自己坏了。
import { readFileSync } from 'node:fs'
import { openGame } from './kit/index.mjs'

const problems = []
const lines = []
const say = text => lines.push(text)
const problem = text => problems.push(text)

class TopicUnavailable extends Error {}
function checkRoute(run) {
  try {
    run()
  } catch (error) {
    if (!(error instanceof TopicUnavailable)) throw error
    problem(`路线缺少点名前的线索 · ${error.message}`)
  }
}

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
  const topic = '九年前守湖人给出去的东西'
  for (const step of ['问一问', '问对方知不知道这件内情', personLabel, topic]) {
    if (!current) return null
    const choice = game.choices(current).choices.find(option => option.label === step)
    if (!choice) throw new TopicUnavailable(`${personLabel} · ${where(current)} · 问不到「${topic}」（缺「${step}」）`)
    current = game.select(current, choice.id).state
  }
  return current
}

/** 问他/她「九年前守湖人给出去的东西」，把最后那句回话也带回来（看是不是换了一句）。 */
function askAboutTheGiftText(state, who, personLabel) {
  let current = talk(state, who)
  let answer = null
  for (const step of ['问一问', '问对方知不知道这件内情', personLabel, '九年前守湖人给出去的东西']) {
    const choice = current ? pick(current, step) : null
    if (!choice) return { state: current ?? state, text: '' }
    answer = game.select(current, choice.id)
    current = answer.state
  }
  return { state: current, text: String(answer?.text ?? '') }
}

/** 一直取消到走路模式。菜单是模式不是位置：界面停在哪个人身上，站一会儿、走路都不在选项里。 */
function leaveMenu(state) {
  let current = state
  for (let i = 0; i < 10 && game.choices(current).mode !== 'walk'; i++) {
    const choice = game.choices(current).choices.find(item => item.label === '取消')
    if (!choice) break
    current = game.select(current, choice.id).state
  }
  if (game.choices(current).mode !== 'walk') problem(`退不回走路模式，现在是 ${game.choices(current).mode}`)
  return current
}

/** 在客栈/别处站一会儿，把那一段文字带回来。 */
function waitHere(state) {
  const choice = pick(state, '在这儿站一会儿')
  if (!choice) return { state: state, text: '' }
  const answer = game.select(state, choice.id)
  return { state: answer.state, text: String(answer.text ?? '') }
}

/** 打量一个人或一样东西，把那一段文字带回来。 */
function lookAt(state, id) {
  const menu = menuOf(state, id)
  const choice = menu ? pick(menu, '打量') : null
  if (!choice) return { state: state, text: '' }
  const answer = game.select(menu, choice.id)
  return { state: answer.state, text: String(answer.text ?? '') }
}

/** 直接问对方想要什么（开放问法），把最后那句回话带回来。 */
function askWhatTheyWant(state, who, personLabel) {
  let current = talk(state, who)
  let answer = null
  for (const step of ['问一问', '问某人想要什么', personLabel, '直接问「什么」']) {
    const choice = current ? pick(current, step) : null
    if (!choice) return { state: current ?? state, text: '' }
    answer = game.select(current, choice.id)
    current = answer.state
  }
  return { state: current, text: String(answer?.text ?? '') }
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
checkRoute(() => {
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
      // 他认了两个窝以后，得有一句把人往「再问一遍」上引——不然这一条路只有知道内情的人找得到。
      const admitted = askAboutTheGiftText(state, 'char:lake_keeper', '老鸦')
      state = admitted.state
      if (!has(state, 'keeper_admitted(char:lake_keeper)')) problem('一：知道内情、看过平石之后，老鸦仍然不提那两个窝')
      else if (!/你不问，我就不说/.test(admitted.text)) problem(`一：他认了两个窝，却没有一句往名字上引：${admitted.text.slice(0, 40)}`)
      else say('一：他认了两个窝，说「她叫什么，我没说过。你不问，我就不说」——再问一遍就有名字。')
      const namedAsk = askAboutTheGiftText(state, 'char:lake_keeper', '老鸦')
      state = namedAsk.state
      if (!has(state, 'keeper_said_the_name(char:lake_keeper)')) problem('一：第二次问他，他没有说出名字')
      else say('一：老鸦说出了「小禾」，托玩家带回去。')

      const again = askAboutTheGiftText(state, 'char:lake_keeper', '老鸦')
      state = again.state
      if (!again.text.includes('说一遍就够了')) problem(`一：名字说过以后再问他，掉回了旧口径：${again.text.split('\n')[0].slice(0, 40)}`)
      else say('一：再问一次，他不重复，只把玩家往水边推。')
    }

    state = travel(state, 'loc:lake_shingle')
    if (!has(state, 'rests_in_the_water(char:lake_girl)')) problem('一：回到石滩，她没有听到名字、没有歇下来')
    else if (where(state) === 'loc:lake_shingle' && game.view(state).people.some(person => person.id === 'char:lake_girl')) {
      problem('一：她歇下来之后还站在石滩上，位置没有变')
    } else say('一：名字到了，她走进浅水坐下——收场一成立。')
  }
})

// ---------- 二、带她走 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  if (where(state) !== 'loc:lake_shingle') problem('二：走不到静湖·石滩')
  else {
    // 跟试玩 49 里两个玩家一样的顺序：先空手走开一次（她那句「你还会回来吗？」落下），
    // 再回来给她面包、带她走。少了这一段，下面「两种收场不能同时开」就验不到。
    state = travel(state, 'loc:lake_north_shore')
    if (!has(state, 'asked_you_to_come_back(char:lake_girl)')) problem('二：第一次空手走开，北岸没有她那句「你还会回来吗」')
    state = travel(state, 'loc:lake_shingle')

    state = choose(menuOf(state, 'char:lake_girl'), '给东西')
    state = choose(state, '一块黑面包')
    let talking = talk(state, 'char:lake_girl')
    for (const step of ['告辞', '说自己往哪儿去', '柳渡']) {
      if (!talking) break
      talking = choose(talking, step)
    }
    state = talking ?? state
    if (!has(state, 'follows(player, char:lake_girl)')) problem('二：给了面包、说了要去哪，她并没有跟上来')

    state = travel(state, 'loc:inn')
    if (!has(state, 'at(char:lake_girl, loc:inn)')) problem('二：走到客栈之后，她不在客栈')
    else if (!game.view(state).people.some(person => person.id === 'char:lake_girl')) problem('二：客栈的事实里有她，可她在场上没出现')
    else say('二：她跟进了客栈，站在门里——收场二成立。')

    // 两种收场不能同时开：她跟着你走，就不该还有一个「她自己走进水里」的她。
    // 试玩 49 两个玩家都在北岸看见「回头，石滩上已经没有人了」——那条走开的规则当时没看 `follows`。
    if (has(state, 'went_into_the_water(char:lake_girl)')) problem('二：她明明跟着你走，世界里却还记着「她自己走进了水里」')
    if (has(state, 'at(char:lake_girl, loc:lake_shallows)')) problem('二：她跟着你到了客栈，水里还留着一个她')

    // 到了客栈以后她不是一句招呼就没了：打量她、问她想要什么，各有客栈里才说得出来的话。
    const firstLook = lookAt(state, 'char:lake_girl')
    state = firstLook.state
    if (!/怕火也会湿/.test(firstLook.text)) problem(`二：在客栈打量她，没有那一拍：${firstLook.text.slice(0, 40)}`)
    else say('二：在客栈打量她，她的手往火那边抬到一半又放下——像是怕火也会湿。')

    const firstWant = askWhatTheyWant(state, 'char:lake_girl', '湿衣服的女孩')
    state = firstWant.state
    if (!/把头发弄干/.test(firstWant.text)) problem(`二：在客栈问她想要什么，她还是只说要面包：${firstWant.text.slice(0, 40)}`)
    else if (!/看看他屋里有没有火/.test(firstWant.text)) problem('二：在客栈问她要什么，她没提她爹夜里点不点灯')
    else say('二：在客栈问她要什么，她要的不是面包了——要干的头发，还要有人回去看看他屋里有没有火。')

    const secondWant = askWhatTheyWant(state, 'char:lake_girl', '湿衣服的女孩')
    state = secondWant.state
    if (/把头发弄干/.test(secondWant.text)) problem('二：在客栈第二次问她想要什么，还是同一句客栈里的话')

    // 客栈里的人也得看见她：问完话先退回走路模式，再站一会儿——老板娘管地不管来历。
    // 这里断言「模式是 walk」而不是只点「取消」：菜单没退出来时，症状和规则没生效一样。
    state = leaveMenu(state)
    const waited = waitHere(state)
    state = waited.state
    if (!has(state, 'marta_put_a_cloth_at_her_feet(player)')) problem('二：带着一个滴水的人站在客栈里，站了一会儿，客栈里没有人看见她')
    else if (!/水别往里头带/.test(waited.text)) problem(`二：老板娘把布扔过去，却没说话：${waited.text.slice(0, 40)}`)
    else say('二：在客栈站一会儿，老板娘把一块布扔在她脚边——水别往里头带，坐门边，那儿是砖。')
    const waitedAgain = waitHere(state)
    state = waitedAgain.state
    if (/水别往里头带/.test(waitedAgain.text)) problem('二：第二次在客栈站一会儿，老板娘还在说同一句')

    // 她不是一个只站着的人：跟她打招呼有话说（这句以前绑错了人，从来没出过）。
    const greetBase = greet(state, 'char:lake_girl')
    state = greetBase.state
    if (!/火是干的/.test(greetBase.text)) problem(`二：在客栈跟她打招呼，她不说「这儿有火」：${greetBase.text.slice(0, 40)}`)
    else say('二：跟她打招呼，她说「这儿有火。火是干的」——她站在门里等。')

    // 她要人去看一眼他屋里有没有火：走一趟小屋再回来，跟她说话时她自己把答案说出来。
    state = travel(state, 'loc:lake_keeper_hut')
    if (where(state) !== 'loc:lake_keeper_hut') problem('二：从客栈走不到小屋')

    // 还没告诉他以前，他只知道石滩空了：打招呼说的是「她走路有没有声音」，他连她去了哪儿都不知道。
    if (where(state) === 'loc:lake_keeper_hut') {
      const beforeTelling = greet(state, 'char:lake_keeper')
      state = beforeTelling.state
      if (!/石滩空了/.test(beforeTelling.text)) problem(`二：还没告诉他，打招呼就不是「石滩空了」：${beforeTelling.text.slice(0, 40)}`)
      else if (!/她走路有没有声音/.test(beforeTelling.text)) problem('二：还没告诉他，他不问她走路有没有声音')
      else if (/朝哪边开/.test(beforeTelling.text)) problem('二：还没告诉他，他已经在问客栈的门朝哪边开了')
      else say('二：还没告诉他，他说石滩空了、问她走路有没有声音——他这时候不知道她去了哪儿。')
    }

    // 到了小屋，玩家可以亲口告诉他她在哪儿——他第一次知道她的落脚处（他走不到那儿）。
    if (where(state) === 'loc:lake_keeper_hut') {
      let saying = talk(state, 'char:lake_keeper')
      for (const step of ['说一下', '说某人/某样东西在哪', '湿衣服的女孩']) saying = choose(saying, step)
      const place = pick(saying, '三只鸦客栈')
      if (!place) problem('二：跟老鸦说话时，没有「她在三只鸦客栈」这句可说的')
      else {
        const told = game.select(saying, place.id)
        state = told.state
        const heard = String(told.text ?? '')
        if (!/别让她坐门边/.test(heard)) problem(`二：告诉他她在客栈，他没有一句自己的话：${heard.slice(0, 40)}`)
        else if (!has(state, 'he_knows_where_she_is(char:lake_keeper)')) problem('二：告诉他她在客栈，世界没有记下他已经知道了')
        else say('二：告诉他她在客栈，他念了一遍那个词，说那儿的地是干的——「别让她坐门边，门边漏风」。')
        // 同一件事说第二遍不该还是这句：他知道以后，那句就关了。
        let twice = talk(state, 'char:lake_keeper')
        for (const step of ['说一下', '说某人/某样东西在哪', '湿衣服的女孩']) twice = choose(twice, step)
        const again = twice ? pick(twice, '三只鸦客栈') : null
        if (again) {
          const second = game.select(twice, again.id)
          state = second.state
          if (/别让她坐门边/.test(String(second.text ?? ''))) problem('二：同一件事说第二遍，他还是那句「别让她坐门边」')
        }

        // 告诉过他以后，「石滩空了……他不问你去哪」就是假的：他知道了，而且是你告诉的。
        // 打招呼得换成他自己找的一句话——问客栈的门朝哪边开。
        if (has(state, 'he_knows_where_she_is(char:lake_keeper)')) {
          const afterTelling = greet(state, 'char:lake_keeper')
          state = afterTelling.state
          if (!/朝哪边开/.test(afterTelling.text)) problem(`二：告诉他在客栈以后，打招呼没有换话：${afterTelling.text.slice(0, 40)}`)
          else if (/石滩空了/.test(afterTelling.text)) problem('二：他知道她在客栈了，打招呼还是「石滩空了」')
          else if (/他不问你去哪/.test(afterTelling.text)) problem('二：他知道她在客栈了，那句「他不问你去哪」还在说')
          else say('二：告诉过他以后，他改问客栈的门朝哪边开——「他不问你去哪」跟着关掉了。')
          // 关掉的旧台词不会自己开回来：再打一次招呼，也还是这一句。
          const afterAgain = greet(state, 'char:lake_keeper')
          state = afterAgain.state
          if (/石滩空了/.test(afterAgain.text) || /他不问你去哪/.test(afterAgain.text)) problem('二：知道她在客栈以后，再打一次招呼，旧那句又回来了')

          // 光看文本抓不到闸：这两条规则同一个 `when`（都在小屋里打招呼），谁赢只看条件条数，
          // 旧那条现在少两条——把它那道闸拿掉，新那条照样赢，检查照样绿（反证做过）。
          // 所以这里直接看规则本身：旧那条必须有一道「他还不知道她在哪儿」的闸，
          // 否则哪天谁给它补一条条件，旧台词就自己回来了。
          const oldOne = JSON.parse(readFileSync('rules/branch_lake.json', 'utf8')).rules
            .find(rule => rule.id === 'lake_keeper_after_she_leaves_with_you')
          const gated = oldOne?.if?.some(cond => String(cond.fact ?? '').includes('he_knows_where_she_is'))
          if (!gated) problem('二：「石滩空了」那条没有「他还不知道她在哪儿」的闸——两条规则同一个招呼，谁赢只看条件条数')
        }
      }
    }

    state = travel(state, 'loc:inn')
    const fireBack = greet(state, 'char:lake_girl')
    state = fireBack.state
    if (!/他夜里从来不点/.test(fireBack.text)) problem(`二：去看过小屋再回来跟她说话，她没有问起火的事：${fireBack.text.slice(0, 40)}`)
    else say('二：看过小屋再回来跟她说话，她问「有火吗」，自己摇头——她要的是有人去看一眼。')
    const fireAgain = greet(state, 'char:lake_girl')
    state = fireAgain.state
    if (/他夜里从来不点/.test(fireAgain.text)) problem('二：第二次回来跟她说同一件事，她还在问')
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
    if (!has(state, 'asked_you_to_come_back(char:lake_girl)')) problem('三：从石滩离开时女孩没有问你会不会回来')
    const waited = waitHere(state)
    state = waited.state
    if (has(state, 'went_into_the_water(char:lake_girl)')) problem('三：在北岸等了一拍却算作第二次离开石滩')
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

    state = travel(state, 'loc:lake_keeper_hut')

    // 她自己走进水里以后，那句「她在客栈」就是假的：这层话必须关掉，不能拿来哄他。
    {
      let lying = talk(state, 'char:lake_keeper')
      for (const step of ['说一下', '说某人/某样东西在哪', '湿衣服的女孩']) lying = choose(lying, step)
      const placeLying = lying ? pick(lying, '三只鸦客栈') : null
      if (placeLying) {
        const toldLying = game.select(lying, placeLying.id)
        if (/别让她坐门边/.test(String(toldLying.text ?? ''))) problem('三：她自己走进水里了，跟他说「她在客栈」他居然应下了')
        if (has(toldLying.state, 'he_knows_where_she_is(char:lake_keeper)')) problem('三：她不在客栈，他却知道了她在客栈')
      }
    }

    const knows = greet(state, 'char:lake_keeper')
    if (!/她自己/.test(knows.text)) problem('三：她自己走进水里以后，老鸦还是那句「这么晚」——最该说话的人没有反应')
    else if (!/岸上/.test(knows.text)) problem(`三：老鸦认得出是她自己走的，却没有问玩家一句：${knows.text.split('\n')[0].slice(0, 40)}`)
    else say('三：去小屋跟老鸦打招呼，他知道今天湖没伸手——是她自己走进去的。')
  }
}

// 蹚水失败后老鸦指路，玩家离开石滩时他只留在小屋。
{
  const shore = travel(game.start(1).state, 'loc:lake_shingle')
  const attempt = game.select(shore, '蹚过去', { want: 'failure' })
  if (!has(attempt.state, 'at(char:lake_keeper, loc:lake_shingle)')) {
    problem('蹚水失败：老鸦没有来到石滩')
  }
  const departed = travel(attempt.state, 'loc:lake_north_shore')
  if (!has(departed, 'at(char:lake_keeper, loc:lake_keeper_hut)') ||
      has(departed, 'at(char:lake_keeper, loc:lake_shingle)')) {
    problem('离开石滩后，老鸦应只在小屋')
  }
}

// ---------- 四、失败路线：当着他的面拿走戒指，交铜币被水退回来，仍然能收场 ----------
checkRoute(() => {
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
})

// ---------- 五、把戒指搁回平石：水里的东西要的那一样，真的能还 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  state = travel(state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  if (!has(state, 'holder(item:silver_ring, player)')) problem('五：戒指拿不起来')
  state = travel(state, 'loc:lake_altar')
  const laying = menuOf(state, 'item:silver_ring') ? pick(menuOf(state, 'item:silver_ring'), '放下') : null
  const laid = laying ? game.select(menuOf(state, 'item:silver_ring'), laying.id) : null
  if (!laid) problem('五：平石上的戒指没有「放下」这一项')
  else {
    state = laid.state
    const laidText = String(laid.text ?? '')
    if (!has(state, 'ring_laid_on_the_stone(player)')) problem('五：把戒指搁在平石上，石头没有收')
    else if (has(state, 'at(item:silver_ring, loc:lake_altar)')) problem('五：石头收了，戒指还躺在平石上')
    else if (!/岸上——那间小屋里/.test(laidText)) problem(`五：石头收了戒指，没有指出那一声名字在哪儿：${laidText.slice(0, 60)}`)
    else say('五：戒指搁在平石上，石头收了——它多要一声名字，并且说出那一声在岸上那间小屋里。')
  }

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
  else if (!has(state, 'at(char:lake_keeper, loc:lake_shingle)') ||
           has(state, 'at(char:lake_keeper, loc:lake_keeper_hut)')) problem('五：叫完名字，老鸦应只在水线上')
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

  state = travel(state, 'loc:lake_steps')
  if (!has(state, 'saw_the_top_step_dry(player)')) problem('五：戒指还回去了，石阶最上面那一级还没有露出水面')
  else say('五：戒指回去之后再来石阶，最上面那一级是干的——水退的那一级看得见。')

  state = travel(state, 'loc:lake_shallows')
  if (!has(state, 'visited_the_shallows_twice(player)')) problem('五：第二回去浅湾看她，世界什么都没变、她也没说话')
  else say('五：第二回在浅湾，她坐得靠里一点，水绕着她走。')
}

// ---------- 六、先有名字、后还戒指：同一个收场，另一条顺序 ----------
checkRoute(() => {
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
})

// ---------- 七、原先没有下文的三处：喜不喜欢、发带、石阶上那行小字 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  state = travel(state, 'loc:lake_keeper_hut')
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
  const ribbonToKeeper = pick(state, '湿的发带')
  const ribbonAnswer = ribbonToKeeper ? game.select(state, ribbonToKeeper.id) : null
  state = ribbonAnswer ? ribbonAnswer.state : state
  if (!has(state, 'keeper_held_the_ribbon(player)')) problem('七：把发带交给他，他没有看那个字')
  else if (!has(state, 'holder(item:wet_ribbon, player)')) problem('七：他看完了没有把发带还回来')
  else if (!/等我不数了/.test(String(ribbonAnswer?.text ?? ''))) problem(`七：他认了那个字，却没有一句指向「怎么才能听见它」：${String(ribbonAnswer?.text ?? '').slice(0, 60)}`)
  else say('七：把发带交给他，他认得那个字，也说出那句「你要那个字，得等我不数了」。')

  // 水下石阶读两遍，再回小屋
  state = travel(state, 'loc:lake_steps')
  state = choose(menuOf(state, 'item:lake_steps_stone'), '读上面的字')
  state = choose(menuOf(state, 'item:lake_steps_stone'), '读上面的字')
  if (!has(state, 'read_the_steps_twice(player)')) problem('七：水下石阶读不出第二遍的东西')
  state = travel(state, 'loc:lake_keeper_hut')
  const line = greet(state, 'char:lake_keeper')
  if (!has(line.state, 'keeper_admitted_the_line(player)')) problem('七：那行划出来的小字，老鸦始终不认')
  else say('七：他说出那行小字是自己划的——「她走下去的时候，还是活的」。')

  // 同一行小字换一条走法（先把她带走）：一次性的那句话不能被一句会重复的招呼永远压住
  let other = travel(game.start(1).state, 'loc:lake_steps')
  other = choose(menuOf(other, 'item:lake_steps_stone'), '读上面的字')
  other = choose(menuOf(other, 'item:lake_steps_stone'), '读上面的字')
  other = travel(other, 'loc:lake_shingle')
  other = choose(menuOf(other, 'char:lake_girl'), '给东西')
  other = choose(other, '一块黑面包')
  let away = choose(menuOf(other, 'char:lake_girl'), '说话')
  for (const step of ['告辞', '说自己往哪儿去', '柳渡']) {
    if (!away) break
    away = choose(away, step)
  }
  other = travel(away ?? other, 'loc:inn')
  if (!has(other, 'she_left_with_you_alone(player)')) problem('七：带她走的那条路没有成立')
  other = travel(other, 'loc:lake_keeper_hut')
  const told = greet(other, 'char:lake_keeper')
  if (!has(told.state, 'keeper_admitted_the_line(player)')) problem('七：带她走以后再回来，那行划出来的小字被「石滩空了」那句会重复的招呼压死了')
  else say('七：把她带走以后再回来，他先认那行小字，之后才说石滩空了。')

  // 两件一次性的事都齐了（石阶读过两遍、戒指也搁回平石）：先给名字，再讲那行小字
  let both = travel(game.start(1).state, 'loc:lake_keeper_hut')
  both = choose(menuOf(both, 'item:silver_ring'), '拿起')
  both = travel(both, 'loc:lake_altar')
  both = choose(menuOf(both, 'item:silver_ring'), '放下')
  if (!has(both, 'ring_laid_on_the_stone(player)')) problem('七：戒指搁不回平石')
  both = travel(both, 'loc:lake_steps')
  both = choose(menuOf(both, 'item:lake_steps_stone'), '读上面的字')
  both = choose(menuOf(both, 'item:lake_steps_stone'), '读上面的字')
  both = travel(both, 'loc:lake_keeper_hut')
  const named = greet(both, 'char:lake_keeper')
  if (!has(named.state, 'heard_the_name(player)')) problem('七：戒指回平石、石阶也读过，他却没有先给名字')
  else {
    const after = greet(named.state, 'char:lake_keeper')
    if (!has(after.state, 'keeper_admitted_the_line(player)')) problem('七：名字给了，那行划出来的小字又轮不到了——两件一次性的事只能出一件')
    else say('七：两件一次性的事都齐的时候，先给名字，再讲那行小字——两件都出得来。')
  }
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

// ---------- 九、问水里的东西要什么：两种状态各有各的话，交错了地方它当场指回平石 ----------
{
  /** 问水里的东西「你想要银戒指」；返回他说的那一段。 */
  function askTheLake(state) {
    let current = menuOf(state, 'char:lake_spirit')
    const steps = ['说话', '问一问', '问某人想要什么', '水下的东西']
    for (const step of steps) {
      if (!current) return ''
      const found = game.choices(current).choices.filter(choice => choice.label === step)
      if (!found.length) { problem(`九：问水里那东西的菜单里没有「${step}」`); return '' }
      current = game.select(current, found[0].id).state
    }
    const ring = game.choices(current).choices.find(choice => choice.label === '银戒指')
    if (!ring) { problem('九：问水里的东西时，没有「银戒指」可选'); return '' }
    return String(game.select(current, ring.id).text ?? '')
  }

  // (a) 戒指在玩家手上
  let state = travel(game.start(1).state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  state = travel(state, 'loc:lake_island')
  const inHand = askTheLake(state)
  if (!/平石/.test(inHand)) problem(`九：戒指在手上时问它，它没有说搁在平石上：${inHand.slice(-80)}`)
  else say('九：戒指还在手上时问它，它说「还没还。拿来。搁在平石上」。')

  // (b) 平石收了戒指，名字还没到手
  state = travel(game.start(1).state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  state = travel(state, 'loc:lake_altar')
  state = choose(menuOf(state, 'item:silver_ring'), '放下')
  if (!has(state, 'ring_laid_on_the_stone(player)')) problem('九：平石没有收下戒指')
  state = travel(state, 'loc:lake_island')
  const laid = askTheLake(state)
  if (!/名字/.test(laid)) problem(`九：平石收了戒指、名字还没到手时，它没有说要的是名字：${laid.slice(-80)}`)
  else say('九：平石收了戒指以后问它，它说还差一声名字——不是再来一枚戒指。')

  // (c) 戒指被丢在石滩地上：地上的不算还
  state = travel(game.start(1).state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  state = travel(state, 'loc:lake_shingle')
  state = choose(menuOf(state, 'item:silver_ring'), '放下')
  if (!has(state, 'at(item:silver_ring, loc:lake_shingle)')) problem('九：戒指放不到石滩地上')
  state = travel(state, 'loc:lake_island')
  const onGround = askTheLake(state)
  if (!/平石/.test(onGround)) problem(`九：戒指丢在地上时，它没有说地上的不算还：${onGround.slice(-80)}`)
  else say('九：戒指丢在地上时问它，它说「躺在地上不算还，拿到平石上」。')

  // (d) 直接把戒指交给它（还不知道解法）：它不接，并且当场指回平石
  state = travel(game.start(1).state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  state = travel(state, 'loc:lake_island')
  let giving = choose(menuOf(state, 'char:lake_spirit'), '给东西')
  giving = choose(giving, '银戒指')
  if (!has(giving, 'holder(item:silver_ring, player)')) problem('九：把戒指交给水里的东西，戒指没有退回来')
  else say('九：直接交戒指给它，水底没有接，它把人指回平石，戒指还在手上。')

  // (e) 交给老鸦：他不接，戒指退回，并且说这不是归还
  state = travel(game.start(1).state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  let toKeeper = choose(menuOf(state, 'char:lake_keeper'), '给东西')
  toKeeper = choose(toKeeper, '银戒指')
  if (!has(toKeeper, 'keeper_handed_the_ring_back(player)')) problem('九：把戒指交给老鸦，他没有说清这算不算归还')
  else if (!has(toKeeper, 'holder(item:silver_ring, player)')) problem('九：把戒指交给老鸦，他没有退回来')
  else say('九：把戒指交给老鸦，他退回来，说「平石。不是我的屋」。')

  // (f) 交给客栈里的老柯：他认得，不接，指回湖边的平石
  state = travel(game.start(1).state, 'loc:lake_keeper_hut')
  state = choose(menuOf(state, 'item:silver_ring'), '拿起')
  state = travel(state, 'loc:inn')
  for (let i = 0; i < 5 && !game.view(state).people.some(person => person.id === 'char:old_soldier'); i++) {
    const stay = game.choices(state).choices.find(choice => choice.label === '在这儿站一会儿')
    if (!stay) break
    state = game.select(state, stay.id).state
  }
  if (!game.view(state).people.some(person => person.id === 'char:old_soldier')) {
    say('九：今天客栈里没有老柯（他会在客栈前后堂之间走），交给他的那一段没有试。')
  } else {
    let toSoldier = choose(menuOf(state, 'char:old_soldier'), '给东西')
    toSoldier = choose(toSoldier, '银戒指')
    if (!has(toSoldier, 'old_soldier_saw_the_ring(player)')) problem('九：把戒指交给老柯，他没有任何反应，只说了通用谢礼')
    else if (!has(toSoldier, 'holder(item:silver_ring, player)')) problem('九：把戒指交给老柯，他收下了没有退回来')
    else say('九：老柯认得那枚戒指（二十一年前那个夜里往湖边走的人），不接，把人指回湖边的平石。')
  }
}

// ---------- 十、东岸等人：他要是在小屋那边应声，路就开了；戒指还回去以后他真能过岸 ----------
{
  let state = travel(game.start(1).state, 'loc:lake_east_shore')
  state = choose(state, '在这儿站一会儿')
  if (!has(state, 'keeper_led_you(player)')) problem('十：在东岸等了一拍，没有路开')
  else if (has(state, 'at(char:lake_keeper, loc:lake_east_shore)')) problem('十：戒指还没还，老鸦就走过来了——他给出去以后走不开')
  else say('十：戒指还没还时在东岸等，他在小屋那边隔着水指路，人没有过来，水底那条绳的路开了。')
  state = travel(state, 'loc:lake_island')
  if (where(state) !== 'loc:lake_island') problem('十：路开了，人仍然走不到湖心岛')

  // 戒指还回去、名字给了之后：他真的过岸来，送完就回小屋
  let later = travel(game.start(1).state, 'loc:lake_keeper_hut')
  later = choose(menuOf(later, 'item:silver_ring'), '拿起')
  later = travel(later, 'loc:lake_altar')
  later = choose(menuOf(later, 'item:silver_ring'), '放下')
  later = travel(later, 'loc:lake_keeper_hut')
  const told = greet(later, 'char:lake_keeper')
  later = told.state
  if (!has(later, 'keeper_going_down(char:lake_keeper)')) problem('十：戒指还回去了，老鸦仍然走不开')
  later = travel(later, 'loc:lake_east_shore')
  later = choose(later, '在这儿站一会儿')
  if (!has(later, 'at(char:lake_keeper, loc:lake_east_shore)')) problem('十：戒指还回去以后在东岸等，他仍然只在屋里')
  else say('十：戒指还回去以后在东岸等，他真的踩着浅线过来，人进了这一格。')
  later = travel(later, 'loc:lake_island')
  if (!has(later, 'saw_the_keeper_turn_back(player)')) problem('十：他送人上岛之后没有回小屋')
  else if (!has(later, 'at(char:lake_keeper, loc:lake_keeper_hut)')) problem('十：送完以后他没有回小屋，位置留在东岸')
  else say('十：他送到对岸，看人上了岛就回小屋——东岸不留一个空在那儿的人。')
}

// ---------- 十一、把戒指交给水里的东西（知道解法）：结局那一拍看得见因果 ----------
{
  let state = travel(game.start(1).state, 'loc:witch_hut')
  for (let i = 0; i < 6 && !has(state, 'knows(player, secret:ritual_cure)'); i++) {
    if (!state) break
    const ask = game.choices(state).choices.find(choice => choice.label === '求她先开口')
    if (!ask) break
    state = game.select(state, ask.id, { want: 'success' }).state
  }
  if (!state || !has(state, 'knows(player, secret:ritual_cure)')) {
    problem('十一：走不到巫婆屋、问不出解约的规矩——这条接缝没法试')
  } else {
    state = travel(state, 'loc:lake_keeper_hut')
    state = choose(menuOf(state, 'item:silver_ring'), '拿起')
    state = travel(state, 'loc:lake_island')
    const strategies = choose(menuOf(state, 'char:lake_spirit'), '在它面前做点什么')
    const restore = pick(strategies, '把那枚戒指还回去')
    if (!restore) problem('十一：知道解法却没有把戒指搁回平石的动作')
    else {
      const success = game.select(strategies, restore.id, { want: 'success' }).state
      if (!has(success, 'ending(story:main, ending:king_wakes)') || has(success, 'asleep(char:king)')) {
        problem('十一：把戒指搁回平石成功后，国王没有醒')
      }
      const partial = game.select(strategies, restore.id, { want: 'partial' }).state
      if (has(partial, 'ending(story:main, ending:king_wakes)')) problem('十一：戒指没搁准也触发了结局')
      const recovered = choose(menuOf(leaveMenu(partial), 'item:silver_ring'), '拿起')
      if (!has(recovered, 'holder(item:silver_ring, player)')) problem('十一：没搁准的戒指捡不回来')
    }
    let giving = choose(menuOf(state, 'char:lake_spirit'), '给东西')
    const found = game.choices(giving).choices.find(choice => choice.label === '银戒指')
    if (!found) problem('十一：知道解法之后，菜单里没有「银戒指」')
    else {
      const answer = game.select(giving, found.id)
      const text = String(answer?.text ?? '')
      state = answer.state
      if (!has(state, 'ending(story:main, ending:king_wakes)')) problem('十一：交出戒指之后没有走到国王醒来的结局')
      else if (!has(state, 'saw_the_water_give_back(player)')) problem('十一：戒指沉下去之后，看不见水里发生了什么')
      else if (!/账平了/.test(text)) problem(`十一：结局那一拍的因果没有说给人看：${text.slice(-90)}`)
      else say('十一：交出戒指那一拍，水面退一级、石阶露出来、账平了——然后才到「国王醒来」。')
    }
  }
}

// ---------- 十二、她收着的那半块面包：她走了以后留在滩上，捡得起来 ----------
checkRoute(() => {
  // (a) 给过面包、名字到了、她自己走进水里：布角包着的那半块留在窝里
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  state = choose(menuOf(state, 'char:lake_girl'), '给东西')
  state = choose(state, '一块黑面包')
  if (!has(state, 'gave_the_girl_bread(player)')) problem('十二：给她面包，世界没有记下这件事')
  state = askAboutTheGift(state, 'char:lake_girl', '湿衣服的女孩')
  state = travel(state, 'loc:lake_altar')
  state = travel(state, 'loc:lake_keeper_hut')
  state = askAboutTheGift(state, 'char:lake_keeper', '老鸦')
  state = askAboutTheGift(state, 'char:lake_keeper', '老鸦')
  if (!has(state, 'keeper_said_the_name(char:lake_keeper)')) problem('十二：这条路上老鸦没有说出名字')
  state = travel(state, 'loc:lake_shingle')
  if (!has(state, 'rests_in_the_water(char:lake_girl)')) problem('十二：名字到了，她却没有走进水里')
  state = choose(state, '在这儿站一会儿')
  if (!has(state, 'at(item:half_bread, loc:lake_shingle)')) problem('十二：她走进水里以后，那半块面包没有留在石滩上')
  else if (!game.choices(state).choices.some(choice => choice.label === '半块黑面包')) problem('十二：半块面包留在滩上，走路菜单里却看不见它')
  else {
    const taken = choose(menuOf(state, 'item:half_bread'), '拿起')
    if (!taken || !has(taken, 'holder(item:half_bread, player)')) problem('十二：那半块面包捡不起来')
    else if (!has(taken, 'took_the_half_she_kept(player)')) problem('十二：捡起来的那一拍，没有说断面上的那层盐')
    else say('十二：她收着的那半块，在她走进水里以后留在窝里；捡起来时断面上还有她手上的盐。')
    state = taken ?? state
  }

  // 落在窝里的那一句得说清它就在手边——这是玩家唯一能知道「可以捡」的地方（试玩：看见了面包，不确定能不能捡）。
  // 能不能捡由上面那几行验（菜单里出得来、捡得起来），这里只管那句指路的话还在不在。
  const breadRule = JSON.parse(readFileSync('rules/branch_lake.json', 'utf8')).rules
    .find(rule => rule.id === 'the_half_she_kept_is_left_on_the_shingle')
  if (!/伸手就够得着/.test(String(breadRule?.then?.[0]?.text ?? ''))) {
    problem('十二：半块面包落在窝里，那句没有说清它就在手边')
  } else say('十二：那一句末尾写着「伸手就够得着」——落在窝里，也说得清能捡。')

  // (b) 没给过面包：滩上不该凭空多出半块面包
  let other = travel(game.start(1).state, 'loc:lake_shingle')
  other = travel(other, 'loc:lake_north_shore')
  other = travel(other, 'loc:lake_shingle')
  other = travel(other, 'loc:lake_north_shore')
  other = travel(other, 'loc:lake_shingle')
  other = choose(other, '在这儿站一会儿')
  if (has(other, 'at(item:half_bread, loc:lake_shingle)')) problem('十二：没给过面包，石滩上却出现了半块面包')
  else if (game.choices(other).choices.some(choice => choice.label === '半块黑面包')) problem('十二：没给过面包，菜单里却有半块面包')
  else say('十二：没给过面包的那条路，石滩上没有多出半块面包。')

  // (c) 带她到客栈：布角里的那半块她自己掰着吃
  let inn = travel(game.start(1).state, 'loc:lake_shingle')
  inn = choose(menuOf(inn, 'char:lake_girl'), '给东西')
  inn = choose(inn, '一块黑面包')
  let talking = talk(inn, 'char:lake_girl')
  for (const step of ['告辞', '说自己往哪儿去', '柳渡']) {
    if (!talking) break
    talking = choose(talking, step)
  }
  inn = talking ?? inn
  inn = travel(inn, 'loc:inn')
  inn = choose(inn, '在这儿站一会儿')
  if (!has(inn, 'she_ate_the_half(char:lake_girl)')) problem('十二：她跟到客栈，布角里的那半块一直没有动')
  else say('十二：她跟到客栈，把那半块掰着吃了——干的她吃得下。')
})

// ---------- 十三、发带交给水里的东西以后：她认得出它不在了 ----------
{
  // (a) 她叮嘱过「别把它丢回水里」的那条：她自己把带子交到你手上
  let state = travel(game.start(1).state, 'loc:lake_shingle')
  state = choose(menuOf(state, 'item:wet_ribbon'), '拿起')
  state = choose(menuOf(state, 'char:lake_girl'), '给东西')
  state = choose(state, '湿的发带')
  if (!has(state, 'she_gave_the_ribbon_back(char:lake_girl)')) problem('十三：把发带还给她，她却没有交回来')
  state = travel(state, 'loc:lake_island')
  let giving = choose(menuOf(state, 'char:lake_spirit'), '给东西')
  giving = choose(giving, '湿的发带')
  if (!has(giving, 'the_lake_has_the_ribbon(char:lake_spirit)')) problem('十三：把发带交给水里的东西，它没有收')
  state = travel(giving, 'loc:lake_shingle')
  const back = greet(state, 'char:lake_girl')
  if (/发带在你身上/.test(back.text)) problem('十三：发带已经在湖里，她还在说「发带在你身上」')
  else if (!/不在了/.test(back.text)) problem(`十三：发带进了湖，她没有任何反应：${back.text.split('\n')[0].slice(0, 40)}`)
  else say('十三：发带进了湖，她不问，只说「不在了」——那句「别丢回水里」是她自己交到你手上时说的。')

  // (b) 她只是让你拿着的那条：她认得出它不在了，不怪
  let other = travel(game.start(1).state, 'loc:lake_shingle')
  other = choose(menuOf(other, 'item:wet_ribbon'), '拿起')
  other = travel(other, 'loc:lake_island')
  let toLake = choose(menuOf(other, 'char:lake_spirit'), '给东西')
  toLake = choose(toLake, '湿的发带')
  other = travel(toLake, 'loc:lake_shingle')
  const noticed = greet(other, 'char:lake_girl')
  if (/发带在你身上|那条带子你先拿着/.test(noticed.text)) problem('十三：带子已经在湖里，她还在说「你先拿着」')
  else if (!/带子没了/.test(noticed.text)) problem(`十三：她让你拿着的带子进了湖，她什么都没说：${noticed.text.split('\n')[0].slice(0, 40)}`)
  else say('十三：她让你拿着的带子进了湖，她说「带子没了」，没有问去哪儿了。')
}

// 十四、说明里点名的规则都还在：说明会过期，而没人会去读第二遍。
// 反过来也成立——只活在说明里的变化，验的人也走不到；所以这一节既要有四种收场，
// 点名的规则名也必须还活着（改了规则名没改说明，这里红）。
{
  const notes = readFileSync('records/branches/lake-names.md', 'utf8')
  // 这一节到下一个标题（`## ` 或 `### `）为止。写清结束处在哪儿是有原因的：
  // 说明漂移最典型的方式就是「在旁边再加一张表」——a2 的灯线就吃过这个亏，
  // 他的切分只认 `## `，后加的表格被算进了这一节，一行没写规则名就报红。
  const part = notes.split('### 收场之后回来看什么')[1]?.split(/\n#{2,3} /)[0] ?? ''
  const endings = ['说给她听', '带她走', '不管她', '把戒指还回去']
  if (!part) {
    problem('十四：说明里找不到「收场之后回来看什么」那一节')
  } else {
    // 按行点数：表格里每一行都要写规则名，四种收场各至少有一行。
    // 只数「名字够不够多」是能被凑的——空对空也是对的，所以这些行本身不能空。
    // 只认第一列写着四种收场之一的行：旁边另起的表格不归这一节管。
    const rows = part
      .split('\n')
      .filter(line => line.startsWith('|'))
      .map(line => line.split('|').map(cell => cell.trim()))
      .filter(cells => endings.includes(cells[1]))
    const perEnding = new Map()
    for (const cells of rows) {
      const ending = cells[1]
      const named = [...(cells[3] ?? '').matchAll(/`([a-z][a-z0-9_]+)`/g)].map(match => match[1])
      if (!named.length) problem(`十四：说明的表格里有一行没写规则名：${ending} / ${(cells[2] ?? '').slice(0, 12)}`)
      perEnding.set(ending, (perEnding.get(ending) ?? 0) + named.length)
    }
    for (const end of endings) {
      if (!perEnding.get(end)) problem(`十四：说明的「收场之后回来看什么」里「${end}」一行规则名都没有`)
    }
    const named = [...new Set([...part.matchAll(/`([a-z][a-z0-9_]+)`/g)].map(match => match[1]))]
    const ids = new Set(JSON.parse(readFileSync('rules/branch_lake.json', 'utf8')).rules.map(rule => rule.id))
    const missing = named.filter(name => !ids.has(name))
    if (missing.length) problem(`十四：说明里点名的规则已经不在工作里了：${missing.join('、')}`)
    else if (named.length < 15) problem(`十四：说明里只点名了 ${named.length} 条规则，四种收场都该有`)
    else say(`十四：说明里点名 ${named.length} 条规则、${rows.length} 行，都还在 rules/branch_lake.json 里。`)
  }
}

// ---------- 十五、菜单第一项「直接问「什么」」：每一段都要听见它自己的话 ----------
// 玩家最顺手点的是第一项，那一句发出去的是 `?`；`when` 里点死具体词（`item:silver_ring`）的规则匹配不上它，
// 落到 characters.json 生成的那句「还。」。所以每一段状态都要有一条用 `$what` 的版本。
// 这一节只能用默认问法：点「银戒指」那一项，点死词的那几条总在，检查看不见这个洞。
{
  /** 问水里的东西「你想要什么」，点菜单第一项（默认问法），把回话带回来。 */
  function askDefault(state) {
    let current = menuOf(state, 'char:lake_spirit')
    for (const step of ['说话', '问一问', '问某人想要什么', '水下的东西']) {
      const found = current ? game.choices(current).choices.filter(choice => choice.label === step) : []
      if (!found.length) { problem(`十五：默认问法走不到「${step}」`); return '' }
      current = game.select(current, found[0].id).state
    }
    const first = game.choices(current).choices[0]
    if (!first || first.label !== '直接问「什么」') {
      problem(`十五：问想要什么时第一项不是「直接问「什么」」，而是「${first?.label}」`)
      return ''
    }
    return String(game.select(current, first.id).text ?? '')
  }
  const hearsItsOwn = (name, text, wanted) => {
    if (!wanted.test(text)) problem(`十五：${name}——默认问法没听见它自己的话：${text.slice(-70)}`)
    else if (/「还。」/.test(text)) problem(`十五：${name}——默认问法落到了生成的那句「还。」`)
    else say(`十五：${name}——点第一项也听见它自己的话。`)
  }

  // 戒指还在小屋里
  {
    const text = askDefault(travel(game.start(1).state, 'loc:lake_island'))
    // 正面那一句由 hearsItsOwn 断言（「他那间屋子里」）。下面这条是**守卫**，不是闸门：
    // 它只在有人把这层假话写回来时才失效——戒指躺在屋里，却答成「在（谁）手里」。
    // 收成 `/手里/` 而不是那个已经改掉的原句：原句消失了，断言就会永远成立、悄悄空掉（b8 / a2 的 audit-vacuous）。
    hearsItsOwn('戒指在小屋里', text, /他那间屋子里/)
    if (/手里/.test(text)) problem('十五：戒指躺在小屋里，它却说在「手里」')
  }

  // 戒指在玩家手上
  {
    let state = travel(game.start(1).state, 'loc:lake_keeper_hut')
    state = state ? choose(menuOf(state, 'item:silver_ring'), '拿起') : null
    if (!state) problem('十五：戒指在手上这一段走不动')
    else hearsItsOwn('戒指在手上', askDefault(travel(state, 'loc:lake_island')), /还没还/)
  }

  // 戒指被丢在石滩地上
  {
    let state = travel(game.start(1).state, 'loc:lake_keeper_hut')
    state = state ? choose(menuOf(state, 'item:silver_ring'), '拿起') : null
    state = state ? travel(state, 'loc:lake_shingle') : null
    state = state ? choose(menuOf(state, 'item:silver_ring'), '放下') : null
    if (!state) problem('十五：戒指丢在地上这一段走不动')
    else hearsItsOwn('戒指丢在地上', askDefault(travel(state, 'loc:lake_island')), /躺在地上/)
  }

  // 平石收了戒指、名字还没有
  {
    let state = travel(game.start(1).state, 'loc:lake_keeper_hut')
    state = state ? choose(menuOf(state, 'item:silver_ring'), '拿起') : null
    state = state ? travel(state, 'loc:lake_altar') : null
    state = state ? choose(menuOf(state, 'item:silver_ring'), '放下') : null
    if (!state) problem('十五：平石收戒指这一段走不动')
    else hearsItsOwn('平石收了戒指、名字还没到', askDefault(travel(state, 'loc:lake_island')), /名字/)
  }

  // 戒指回去了、名字给了、她已经走进水里：它什么都不要了
  {
    let state = travel(game.start(1).state, 'loc:lake_keeper_hut')
    state = state ? choose(menuOf(state, 'item:silver_ring'), '拿起') : null
    state = state ? travel(state, 'loc:lake_altar') : null
    state = state ? choose(menuOf(state, 'item:silver_ring'), '放下') : null
    state = state ? travel(state, 'loc:lake_keeper_hut') : null
    if (state) state = greet(state, 'char:lake_keeper').state
    if (!state || !has(state, 'heard_the_name(player)')) problem('十五：收了戒指、名字却到不了手，这一段走不动')
    else if (!has(travel(state, 'loc:lake_island'), 'rests_in_the_water(char:lake_girl)')) {
      problem('十五：戒指和名字都齐了，她却没有走进水里')
    } else hearsItsOwn('账平了以后', askDefault(travel(state, 'loc:lake_island')), /不要了/)
  }

  // 湿衣服的女孩：怕什么。点第一项，听见的不能是生成的那句「不怕。水里很暖」。
  {
    let current = menuOf(travel(game.start(1).state, 'loc:lake_shingle'), 'char:lake_girl')
    current = current ? choose(current, '说话') : null
    current = current ? choose(current, '问一问') : null
    const fear = current ? game.choices(current).choices.find(choice => choice.label.includes('怕')) : null
    current = fear ? game.select(current, fear.id).state : null
    current = current ? choose(current, '湿衣服的女孩') : null
    const first = current ? game.choices(current).choices[0] : null
    if (!first || first.label !== '直接问「什么」') {
      problem('十五：问她怕什么时，第一项不是「直接问「什么」」')
    } else {
      const text = String(game.select(current, first.id).text ?? '')
      if (!/我爹一直不出来/.test(text)) problem(`十五：点第一项问她怕什么，没听见她自己的话：${text.slice(-70)}`)
      else if (/水里很暖/.test(text)) problem('十五：点第一项问她怕什么，听见的是生成的那句「水里很暖」')
      else say('十五：问她怕什么，点第一项也听见她自己的话——她怕她爹一直不出来。')
    }
  }
}

// ---------- 十六、她说的话跟着世界变：爹在哪儿、戒指在谁手里、她拿得住什么 ----------
// 这一组是 r5 试玩的三条：跟她说她爹在哪儿（原来落到生成的那句「你知道我爹在哪儿吗？」）、
// 戒指在手上/已还回平石时湖下的回应（原来都是「你来了」）、以及她收不住的东西（石头、骨头、船桨）。
{
  // (a) 跟她说老鸦在哪儿：她认得那个地方，也知道那不是她爹待的地方——不该问「你知道我爹在哪儿吗」。
  const tellWhere = (state, label) => {
    let cur = menuOf(state, 'char:lake_girl')
    cur = cur ? choose(cur, '说话') : null
    cur = cur ? choose(cur, '说一下') : null
    cur = cur ? choose(cur, '说某人/某样东西在哪') : null
    cur = cur ? choose(cur, '老鸦') : null
    const place = cur ? pick(cur, label) : null
    if (!place) return { state: cur ?? state, text: '' }
    const answer = game.select(cur, place.id)
    return { state: answer.state, text: String(answer.text ?? '') }
  }
  const base = travel(game.start(1).state, 'loc:lake_shingle')
  const shore = tellWhere(base, '静湖·桦树林')
  const city = tellWhere(base, '王城银冠城')
  if (/你知道我爹在哪儿吗/.test(shore.text)) problem('十六：告诉她爹在桦树林，她用一句「你知道我爹在哪儿吗」回了——她刚指着水那边说过他在哪儿')
  else if (!/他连水边都不下去/.test(shore.text)) problem(`十六：告诉她爹在桦树林，她没有认出那不是同一个地方：${shore.text.slice(0, 50)}`)
  else say('十六：告诉她爹在桦树林，她说「不对。他在水那边那间屋里」。')
  if (/你知道我爹在哪儿吗/.test(city.text)) problem('十六：告诉她爹在城里，她还是问「你知道我爹在哪儿吗」')
  else if (!/二十一年前有人从城里来过/.test(city.text)) problem(`十六：告诉她爹在城里，她没有说清那种地方和她爹的关系：${city.text.slice(0, 50)}`)
  else if (city.text === shore.text) problem('十六：爹在桦树林和在城里，她答的是同一句')
  else say('十六：告诉她爹在城里，她驳回去——二十一年前有人从城里来过，可她爹不会去那儿。')

  // (b) 岛上跟水里的东西打招呼：戒指在手上 / 已经搁回平石，不该都是「你来了」。
  let holding = travel(game.start(1).state, 'loc:lake_keeper_hut')
  holding = holding ? choose(menuOf(holding, 'item:silver_ring'), '拿起') : null
  holding = holding ? travel(holding, 'loc:lake_island') : null
  if (!holding) problem('十六：带着戒指上岛这一段走不动')
  else {
    const inHand = greet(holding, 'char:lake_spirit')
    if (!/也不该给我/.test(inHand.text)) problem(`十六：带着戒指上岛跟它打招呼，它没有说那东西不该给它：${inHand.text.slice(0, 50)}`)
    else say('十六：戒指在手上时跟它打招呼，它说「搁到那块平石上——石头收，我不收」。')
  }

  let laid = travel(game.start(1).state, 'loc:lake_keeper_hut')
  laid = laid ? choose(menuOf(laid, 'item:silver_ring'), '拿起') : null
  laid = laid ? travel(laid, 'loc:lake_altar') : null
  laid = laid ? choose(menuOf(laid, 'item:silver_ring'), '放下') : null
  laid = laid ? travel(laid, 'loc:lake_island') : null
  if (!laid) problem('十六：还了戒指以后上岛这一段走不动')
  else {
    const afterLaid = greet(laid, 'char:lake_spirit')
    if (!/剩下那一声不在水里/.test(afterLaid.text)) problem(`十六：戒指还回平石之后上岛，它没有说出差别：${afterLaid.text.slice(0, 50)}`)
    else if (/也不该给我/.test(afterLaid.text)) problem('十六：戒指已经还回去了，它还在说「那东西不该给我」')
    else say('十六：戒指还回平石以后再跟它打招呼，它说「收了……剩下那一声不在水里」。')
  }

  // (c) 第三条路：桦树林的划痕能读，读完她和他各有一句——原来只有「刻着名字」的描写，没有能读的东西。
  {
    let birch = travel(game.start(1).state, 'loc:lake_birch')
    const scratches = birch ? menuOf(birch, 'item:birch_scratches') : null
    const readIt = scratches ? pick(scratches, '读上面的字') : null
    if (!readIt) problem('十六：桦树林里没有「读上面的字」——刻着名字，却没有能读的东西')
    else {
      const read = game.select(scratches, readIt.id)
      birch = read.state
      if (!/第四道没有下去/.test(String(read.text ?? ''))) problem(`十六：读了桦树皮上的划痕，看不出第二个字停在哪：${String(read.text ?? '').slice(0, 60)}`)
      else say('十六：桦树皮上的划痕读得出「禾」和第二个字的起头——三道，第四道没有下去。')
      const her = greet(travel(birch, 'loc:lake_shingle'), 'char:lake_girl')
      if (!/第二个字他没划完/.test(her.text)) problem(`十六：读过划痕再跟她打招呼，她认不出那是谁划的：${her.text.slice(0, 50)}`)
      else say('十六：读过划痕再跟她打招呼，她说那是她爹划的，第二个字他没划完。')
      const his = greet(travel(birch, 'loc:lake_keeper_hut'), 'char:lake_keeper')
      if (!/第四道我下不去/.test(his.text)) problem(`十六：读过划痕再跟他打招呼，他不认那三道：${his.text.slice(0, 50)}`)
      else say('十六：读过划痕再跟他打招呼，他说头一个字是她娘起的，第二个字他只起了个头。')
    }
  }

  // (d) 她拿得住的东西只有一样：石头、骨头、船桨都该留在滩上，不是「收下了」。
  //     这三样玩家不一定同时拿得到，所以直接看规则本身，并且两边都验：接得住的 where、放回滩上的 now。
  const lakeRules = JSON.parse(readFileSync('rules/branch_lake.json', 'utf8')).rules
  let giftProblems = 0
  for (const [id, thing, label] of [
    ['she_cannot_keep_the_round_stone', 'item:home_stone', '石头'],
    ['she_cannot_keep_the_bone', 'item:bone', '骨头'],
    ['she_cannot_keep_the_oar', 'item:oar', '船桨'],
  ]) {
    const rule = lakeRules.find(item => item.id === id)
    if (!rule) { giftProblems++; problem(`十六：给她${label}的那条规则不见了（${id}）`) ; continue }
    const takes = JSON.stringify(rule.when ?? '').includes(thing)
    const putsBack = JSON.stringify(rule.then ?? '').includes('at(' + thing + ', loc:lake_shingle)')
    if (!takes) { giftProblems++; problem(`十六：${id} 的 when 里没有 ${thing}`) }
    else if (!putsBack) { giftProblems++; problem(`十六：给她${label}那条规则没有把东西放回滩上——她会「收下」一件她说拿不住的东西`) }
  }
  if (!giftProblems) say('十六：石头、骨头、船桨——她接得住、拿不住，三样都放回滩上，和她那句「我拿得住的东西只有一样」对上。')
}


for (const line of lines) console.log(`  · ${line}`)
if (problems.length) {
  console.log('\n问题：')
  for (const item of problems) console.log(`  · ${item}`)
  process.exitCode = 1
} else {
  console.log('\n四种收场、另一条顺序、三处旧细节、两次跪下、问话的两种状态、三种交错的人、东岸的两次等、她收着的那半块面包、发带进了湖以后她那句「不在了」、客栈里打量她和问她想要什么、告诉过他她在客栈以后他改问客栈的门朝哪边开、说明里点名的那批规则、默认问法的六个阶段，都走得通。')
}










