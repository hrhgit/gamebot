// 支线「被留下的那个人」：三种收场 + 一条失败路线，全部从开局按玩家的走法走。
//
//   一、带他回去：沼泽·枯树坐下问出那一夜 → 问他商队里还有没有别人 → 带他出沼泽 → 客栈里玛尔塔端来热的
//   二、只把话带回来：问出那一夜 → 回客栈告诉玛尔塔 → 她去城里 → 巴托那边一句冷话 → 人还是被沼泽留下了
//   三、不管他：问出那一夜就走开，过十四拍再回枯树 → 树根底下只剩一只鞋 → 巫婆那边有人提起
//   四、失败路线：先问不出（他怕）→ 再问只问出一半 → 带他出沼泽只走到边缘 → 再劝一次仍然带得出去；
//       另外巴托那边问不出来、被轰出去，也还有别的入口
//   五、树杈上那只鞋：在枯树底下问他“最近在担心什么”（怕再看见那棵树），他不再只是复述，
//       先接上树杈上那只孩子鞋，再说出他还缺什么才能走；问够了再带他出去；到了客栈这一问回到短句
//   六、商队旧营那页货单：没读过那页纸时巴托菜单里没有那一项；到旧营读了，再回金鹿客栈，
//       他才肯讲那道划——只讲自己的车，不讲纸上那行小字是谁写的
//   七、只点默认项的人：问“他怕什么”时最后一个空的第一项是「直接问「什么」」（发出去是 ?）。
//       这一趟三次追问全点第一项——听到的必须还是作者写的那段，不是 characters.json 生成的复述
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
const people = state => game.view(state).people.map(person => person.id)
const has = (state, fact) => game.view(state).facts.includes(fact)

/** 整局看到过的字（路上、等待时都记）：有些 tick 旁白会在半路那一拍播掉。 */
const seenText = []
const note = result => {
  for (const part of [...(result?.actionPrefixes ?? []), result?.text, ...(result?.travelLines ?? [])]) {
    if (part) seenText.push(part)
  }
}

function travel(state, place, budget = 600) {
  let current = state
  for (let i = 0; i < budget; i++) {
    if (where(current) === place) return current
    const trip = game.go(current, place)
    for (const step of trip.steps ?? []) note(step.result)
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

function menuOf(state, id) {
  try {
    return game.objectMenu(state, id).state
  } catch (error) {
    problem(`打不开 ${id}：${error.message}`)
    return null
  }
}

/** 按动作名挑（有同名的就用标签区分）。 */
function option(state, wanted, label) {
  const choices = game.choices(state).choices
  const found = choices.filter(choice => (wanted.action ? choice.action === wanted.action : true) &&
    (label ? choice.label === label : true))
  if (found.length === 1) return found[0]
  problem(`菜单里找不到「${label ?? wanted.action}」，现在是：${choices.map(choice => `${choice.label}[${choice.action ?? ''}]`).join(' / ')}`)
  return null
}

function choose(state, wanted, label, settings) {
  const found = option(state, wanted, label)
  if (!found) return null
  return game.select(state, found.id, settings).state
}

/** 从对话里退出来：回到能走路、能等待的那一屏。 */
function leaveTalk(state) {
  let current = state
  for (let i = 0; i < 6; i++) {
    const cancel = game.choices(current).choices.find(choice => choice.action === 'cancel')
    if (!cancel) break
    current = game.select(current, cancel.id).state
  }
  return current
}

/** 一句话要填的空：一直填到这一拍真的走完（`advanced`）。 */
function fillAndSpeak(state, settings) {
  let current = state
  for (let i = 0; i < 6; i++) {
    const slot = game.choices(current).choices.find(choice => choice.action === 'talk')
    if (!slot) break
    const answer = game.select(current, slot.id, settings)
    current = answer.state
    if (answer.advanced) break
  }
  return leaveTalk(current)
}

/** 跟他/她说一句话（打招呼）：规则是按「听到一句招呼」写的，所以必须真的把那句话说完。 */
const talk = (state, who) => {
  let current = leaveTalk(state)
  const menu = menuOf(current, who)
  if (!menu) return null
  current = choose(menu, { action: 'talk' }, '说话')
  if (!current) return null
  current = choose(current, { action: 'talk' }, '打招呼')
  if (!current) return null
  return fillAndSpeak(current)
}

/** 在客栈里等某个人走到这一格（两个人都爱走动）。 */
function waitForPerson(state, who, place, budget = 80) {
  let current = leaveTalk(state)
  if (where(current) !== place) current = travel(current, place)
  for (let i = 0; i < budget; i++) {
    if (where(current) === place && people(current).includes(who)) return current
    const next = choose(current, { action: 'wait' }, '在这儿站一会儿')
    if (!next) return current
    current = next
  }
  return current
}

function waitForFact(state, fact, budget = 40) {
  let current = leaveTalk(state)
  for (let i = 0; i < budget; i++) {
    if (has(current, fact)) return current
    const next = choose(current, { action: 'wait' }, '在这儿站一会儿')
    if (!next) return current
    current = next
  }
  return current
}

/** 走到某一格，把路上的文字攒起来——有的 tick 旁白在“走进去”那一拍就播了，光等是等不到的。 */
function travelCapture(state, place, budget = 600) {
  let current = state
  const texts = []
  // 一拍里“有人开口”的话在 actionPrefixes 里，正文在 text，换地方另有 travelLines。
  const push = result => {
    for (const part of [...(result?.actionPrefixes ?? []), result?.text, ...(result?.travelLines ?? [])]) {
      if (part) texts.push(part)
    }
  }
  for (let i = 0; i < budget; i++) {
    if (where(current) === place) return { state: current, text: texts.join('\n') }
    const trip = game.go(current, place)
    for (const step of trip.steps ?? []) push(step.result)
    current = trip.state
    if (where(current) === place) return { state: current, text: texts.join('\n') }
    if (trip.next) {
      const run = game.execute(current, trip.next, { want: 'success' })
      if (!run.state) return { state: current, text: texts.join('\n') }
      push(run)
      current = run.state
      continue
    }
    if (!trip.steps.length) return { state: current, text: texts.join('\n') }
  }
  return { state: current, text: texts.join('\n') }
}

/**
 * 走到某一格、等若干事实成真，把路上的和等时候的文字合起来。
 * tail：事实刚落的那一拍引擎可能还没把这句话排出来，再站一拍才看得到（试过：不等就跟不上）。
 */
function arriveForFacts(state, place, facts, budget = 8, tail = 1) {
  const arrived = travelCapture(state, place)
  let current = arrived.state
  const texts = [arrived.text].filter(Boolean)
  if (!facts.every(fact => has(current, fact))) {
    const waited = waitUntilFacts(current, facts, budget)
    current = waited.state
    if (waited.text) texts.push(waited.text)
  }
  for (let i = 0; i < tail; i++) {
    const choices = game.choices(current).choices
    const wait = choices.find(choice => choice.action === 'wait')
    if (!wait) break
    const run = game.select(current, wait.id)
    current = run.state
    if (run.text) texts.push(run.text)
  }
  return { state: current, text: texts.join('\n') }
}

/**
 * 站在一格上等若干事实全部成真，把这期间每一拍看到的话都攒起来。
 * 同一条 tick 上可能同时播两个人的话（他坐下 + 玛尔塔添柴），要按行断言就得把整段拿全。
 */
function waitUntilFacts(state, facts, budget = 25) {
  let current = leaveTalk(state)
  const texts = []
  for (let i = 0; i < budget; i++) {
    if (facts.every(fact => has(current, fact))) return { state: current, text: texts.join('\n') }
    const choices = game.choices(current).choices
    const wait = choices.find(choice => choice.action === 'wait')
    if (!wait) return { state: current, text: texts.join('\n') }
    const run = game.select(current, wait.id)
    if (run.text) texts.push(run.text)
    current = run.state
  }
  return { state: current, text: texts.join('\n') }
}

function waitTicks(state, times) {
  let current = leaveTalk(state)
  for (let i = 0; i < times; i++) {
    const next = choose(current, { action: 'wait' }, '在这儿站一会儿')
    if (!next) return current
    current = next
  }
  return current
}

const SIT = { action: 'sit_with_the_lost_man' }
const ASK_OTHERS = { action: 'ask_who_else_was_with_him' }
const WALK_OUT = { action: 'walk_him_out' }
const MENU_LOST = { action: 'lost_man_at_the_tree' }

/** 按“文字里含这一截”挑一项，返回整条结果（要拿 text / advanced）。 */
function pickLike(state, includes) {
  const choices = game.choices(state).choices
  const found = choices.find(choice => (choice.label ?? '').includes(includes))
  if (!found) {
    problem(`菜单里找不到含「${includes}」的一项，现在是：${choices.map(choice => choice.label).join(' / ')}`)
    return null
  }
  return game.select(state, found.id)
}

/**
 * 问“你最近在担心什么 → 再看见那棵树”。玩家真的把这一句说完，返回最后那一下的结果。
 * plain 为真时走默认问法：最后一个空点第一项「直接问「什么」」（发出去的是 ?）。
 * 两条路都是玩家会走的——只写点名那一条，默认那条永远测不到。
 */
function askFear(state, who, plain = false) {
  const menu = menuOf(leaveTalk(state), who)
  if (!menu) return null
  const openTalk = pickLike(menu, '说话')
  if (!openTalk) return null
  let step = pickLike(openTalk.state, '问一问')
  if (!step) return null
  step = pickLike(step.state, '最近在担心什么')
  if (!step) return null
  step = pickLike(step.state, '走丢')
  if (!step) return null
  if (!plain) return pickLike(step.state, '再看见那棵树')
  const choices = game.choices(step.state).choices
  if (!(choices[0]?.label ?? '').includes('直接问')) {
    problem(`默认项不是「直接问「什么」」，现在是：${choices.map(choice => choice.label).join(' / ')}`)
    return null
  }
  return game.select(step.state, choices[0].id)
}

// ---------- 一、带他回去 ----------
{
  let state = travel(game.start(1).state, 'loc:swamp_dead_tree')
  if (where(state) !== 'loc:swamp_dead_tree') problem('一：走不到沼泽·枯树')
  else if (!people(state).includes('char:lost_traveler')) problem('一：枯树底下没有那个走丢的人')
  else {
    let menu = menuOf(state, 'char:lost_traveler')
    if (!menu) problem('一：打不开他的菜单')
    else {
      const labels = game.choices(menu).choices.map(choice => choice.label)
      if (!labels.includes('说话')) problem(`一：新加的性质把「说话」挤掉了，现在只有：${labels.join(' / ')}`)
    }
    state = choose(menuOf(state, 'char:lost_traveler'), SIT, '在他旁边坐下', { want: 'success' })
    if (!state) problem('一：坐下问不出话')
    else if (!has(state, 'he_told_you_the_fire(player)')) problem('一：坐下问了，他没说那一夜的火')
    else say('一：他坐开半个身子，说三天前那一夜的火是有人踩灭的。')

    state = choose(menuOf(state, 'char:lost_traveler'), ASK_OTHERS, '问他商队里还有没有别人')
    if (!state) problem('一：问不出商队里还有谁')
    else if (!has(state, 'he_told_you_about_the_bridge_night(player)')) problem('一：他没说过桥那一夜也少过一个')
    else say('一：他说起过桥那一夜也少过一个——两个被留下的人对上了。')

    state = choose(menuOf(state, 'char:lost_traveler'), WALK_OUT, '带他出沼泽', { want: 'success' })
    if (!state) problem('一：带他不走')
    else if (!has(state, 'the_lost_man_came_back(player)')) problem('一：带他出沼泽，世界没有记下他回来了')
    else if (!has(state, 'at(char:lost_traveler, loc:inn)')) problem('一：他“回来了”，但不在客栈')
    else say('一：他跟着你的鞋印走出沼泽，先去客栈等。')

    // 玩家还在别处跑的时候，客栈那边的重逢不能提前播
    if (has(state, 'the_lost_man_came_back(player)')) {
      state = travel(state, 'loc:city_inn')
      state = waitTicks(state, 2)
      if (has(state, 'marta_saw_the_man_from_the_caravan(player)')) problem('一：玩家还在城里，柳渡客栈的重逢就播了（旁白没看玩家在哪一格）')
      else say('一：玩家不在客栈的时候，客栈那边没有先替他演一遍。')
    }

    state = travel(state, 'loc:inn')
    state = waitForFact(state, 'marta_saw_the_man_from_the_caravan(player)')
    if (!has(state, 'marta_saw_the_man_from_the_caravan(player)')) problem('一：他坐在客栈里，玛尔塔没有出来')
    else say('一：玛尔塔端出一碗热的，放在他手边，没有说话。')

    state = waitForFact(state, 'he_asked_marta_about_the_others(player)', 20)
    if (!has(state, 'he_asked_marta_about_the_others(player)')) problem('一：他一直没有开口问她那一队还有谁没回来')
    else say('一：他问她「你们那一队还有别人没回来吗」，她没答。')

    // 人已经在客栈里了：那条“只把话带回来”的入口要关掉
    state = waitForPerson(state, 'char:innkeeper', 'loc:inn')
    if (people(state).includes('char:innkeeper')) {
      const labels = game.choices(menuOf(state, 'char:innkeeper')).choices.map(choice => choice.label)
      if (labels.includes('告诉她商队那夜有人压了火')) problem('一：人已经带回来了，她菜单里还留着「告诉她商队那夜有人压了火」')
      else say('一：人已经在店里，那一项不再出现——两条收场不再叠在一起。')
    }

    state = waitForPerson(state, 'char:innkeeper', 'loc:inn')
    if (!people(state).includes('char:innkeeper')) problem('一：玛尔塔一直没回客栈，问不了她那句话')
    else {
      state = waitForFact(state, 'marta_counts_the_caravan_in_the_dark(player)', 20)
      if (!has(state, 'marta_counts_the_caravan_in_the_dark(player)')) problem('一：她没说出「我连那队里有几个人都不知道」')
      else say('一：她说她连那队里有几个人都不知道。')
    }

    // 火塘：一个因为火被人踩灭才被留下的人，回到一个火没灭过的地方。
    // 三个人盲读（player_reaction ×3）把他读成玛尔塔的男人，所以这里除了“说没说话”，
    // 还按行钉住两件事：他不许替这塘火作证（他不知道它一直没灭），玛尔塔说火时不许看着他。
    state = travel(state, 'loc:inn')
    const hearth = waitUntilFacts(state, ['the_lost_man_sat_by_the_hearth(player)', 'marta_said_why_the_fire_stayed_lit(player)'], 25)
    state = hearth.state
    const hearthLines = (hearth.text ?? '').split('\n')
    const hisFire = hearthLines.filter(line => line.includes('我们那夜的火'))
    const martaFire = hearthLines.filter(line => line.includes('我男人跟着商队走的那天'))
    if (!has(state, 'the_lost_man_sat_by_the_hearth(player)')) problem('一：他坐在客栈里，没有一句关于火塘的话')
    else if (!hisFire.length) problem('一：火塘那一句里没有“我们那夜的火，也是这么大”')
    else if (hisFire.some(line => /没灭过/.test(line))) problem(`一：他替这塘火作证了——他刚被带出沼泽，不该知道它一直没灭（盲读会把他读成玛尔塔的男人）：${hisFire.join(' / ')}`)
    else say('一：他挑了能看见火塘的那张桌子，只说「我们那夜的火，也是这么大」——不说这塘火的事。')

    if (!has(state, 'marta_said_why_the_fire_stayed_lit(player)')) problem('一：火塘那一步之后，玛尔塔没有说火为什么一直没灭')
    else if (!martaFire.length) problem('一：玛尔塔那一句里没有“我男人跟着商队走的那天”')
    else if (martaFire.some(line => line.includes('没看桌边那个人'))) problem(`一：又写回“她没看那个人”了——三个人盲读把这句读成“认出来了却不敢认”，比不写更糟：${martaFire.join(' / ')}`)
    else say('一：玛尔塔把一根柴往里推——「我男人跟着商队走的那天，我就没让它灭」。')

    // 玩家刚把人带回来、也听过那一夜：这句话不能再是“客栈里多了个人”的新闻口气（r5 报过）。
    // 先来渡口再回客栈找人——找人的助手会为了找老柯走动，路上要是先经过渡口，
    // 这句话就在那一拍播掉，文字就抓不到了（只落事实）。
    const wharfEcho = arriveForFacts(state, 'loc:wharf_jetty', ['ferryman_heard_about_the_man_from_the_swamp(player)'], 8)
    state = wharfEcho.state
    if (!people(state).includes('char:ferryman')) problem('一：渡口没有格里姆')
    else if (!has(state, 'ferryman_heard_about_the_man_from_the_swamp(player)')) problem('一：渡口没有人说起那个走出来的泥人')
    // 这一句可能在半路的哪一拍就播掉了，所以按整局看到过的字查，而不是按“最后那一屏”。
    else if (/客栈里多了个人/.test(seenText.join('\n'))) problem('一：格里姆又把玩家自己的事当新闻讲（「客栈里多了个人」）——r5 报过的那个口气回来了')
    else if (!/你带回来的那个人/.test(seenText.join('\n'))) problem(`一：那句“你带回来的那个人”整局都没出现（r5 报过：他会把玩家带回来的人当新消息讲）：${seenText.slice(-3).join(' / ')}`)
    else say('一：格里姆抬眼说「你带回来的那个人」，然后才说他自己问过什么——不是把玩家自己的事当新闻讲回来。')

    state = travel(state, 'loc:inn')
    state = waitForPerson(state, 'char:old_soldier', 'loc:inn')
    if (people(state).includes('char:old_soldier')) {
      state = talk(state, 'char:old_soldier')
      if (!has(state, 'old_soldier_noticed_the_soup(player)')) problem('一：同在客栈的老柯没有提起那碗热的')
      else say('一：老柯说「十五年，她只给要死的人端热的」。')
    }
  }
}

// ---------- 二、只把话带回来 ----------
{
  let state = travel(game.start(1).state, 'loc:swamp_dead_tree')
  if (where(state) !== 'loc:swamp_dead_tree') problem('二：走不到沼泽·枯树')
  else {
    state = choose(menuOf(state, 'char:lost_traveler'), SIT, '在他旁边坐下', { want: 'success' })
    if (!has(state, 'he_told_you_the_fire(player)')) problem('二：问不出那一夜，后面的都谈不上')
    else {
      state = travel(state, 'loc:inn')
      state = waitForPerson(state, 'char:innkeeper', 'loc:inn')
      if (!people(state).includes('char:innkeeper')) problem('二：玛尔塔不在客栈，告诉不了她')
      else {
        state = choose(menuOf(state, 'char:innkeeper'), { action: 'tell_marta_about_the_fire' }, '告诉她商队那夜有人压了火')
        if (!has(state, 'marta_knows_bato_put_out_the_fire(player)')) problem('二：告诉了她，她那边什么也没有落下')
        else say('二：她解下围裙，说「我一直知道他在撒谎，只是没人替我把那句话说出来」。')

        // 她答自己那一句：不留一个没人能接的问句（试玩报过）
        state = waitForPerson(state, 'char:innkeeper', 'loc:inn')
        if (people(state).includes('char:innkeeper')) {
          state = waitTicks(state, 1)
          if (!has(state, 'marta_went_to_find_barto(player)')) problem('二：她听过之后没有关店去城里')
          else say('二：她没等你答，自己接下那句——还在就还没到最坏的时候；然后关店去城里。')
        }
      }

      state = travel(state, 'loc:city_inn')
      if (!people(state).includes('char:caravan_master')) problem('二：银冠城客栈没有巴托')
      else {
        state = waitTicks(state, 1)
        if (!has(state, 'bato_has_nothing_to_say_to_marta(player)')) problem('二：玛尔塔去过之后，巴托那边还是原来那句话')
        else say('二：一进金鹿客栈他就开口：「你回去告诉她，路不通」。')

        // 人还在沼泽里：他只肯在账上记一笔，不肯派人去（进门就说，不用玩家再走一遍打招呼）
        state = choose(menuOf(state, 'char:caravan_master'), { action: 'tell_barto_the_man_is_alive' }, '告诉他沼泽里那个人还活着')
        if (!has(state, 'bato_knew_and_did_nothing(player)')) problem('二：告诉他那个人还活着，他那边什么也没落下')
        else {
          state = waitTicks(state, 1)
          if (!has(state, 'bato_put_the_man_on_the_account(player)')) problem('二：人还在沼泽里，他那句「别指望我派人去」没有出来')
          else say('二：他说「派一个人进沼泽，回来得换一双鞋」。')
        }
      }

      // 世界自己往前走：人还留在沼泽里
      state = waitTicks(state, 16)
      state = travel(state, 'loc:swamp_dead_tree')
      if (!has(state, 'the_swamp_kept_the_lost_man(player)')) problem('二：话带回来了、人没人管，十几拍之后他还坐在树根底下')
      else if (people(state).includes('char:lost_traveler')) problem('二：事实说他被沼泽留下了，可他还在场上')
      else say('二：再回枯树，树根底下只剩一只鞋——世界自己走完了这一步。')

      // 人被沼泽留下之后，不能还有人“在世界里”给玛尔塔留话头
      const keptEcho = arriveForFacts(state, 'loc:wharf_jetty', ['ferryman_heard_the_swamp_kept_him(player)'], 6)
      state = keptEcho.state
      if (!has(state, 'ferryman_heard_the_swamp_kept_him(player)')) problem('二：人被沼泽留下，渡口那边一句闲话都没有')
      else if (/前几天/.test(keptEcho.text ?? '')) problem(`二：同一夜换了个天数（引子里说三天前，这里说前几天，r5 报过）：${keptEcho.text}`)
      else if (!/那天夜里/.test(keptEcho.text ?? '')) problem(`二：渡口那句没说清是哪一夜：${keptEcho.text}`)
      else say('二：格里姆把船篙横在膝上——「那天夜里喊过两声的那个，也没了」。')

      state = travel(state, 'loc:inn')
      state = waitForPerson(state, 'char:innkeeper', 'loc:inn')
      state = waitTicks(state, 1)
      if (!has(state, 'marta_heard_the_swamp_kept_him(player)')) problem('二：人被沼泽留下，告诉过她的玛尔塔一句话都没有')
      else say('二：她问了一句「那边还有动静吗」，自己把话收住：「我男人那年，也没有人回来跟我说一句。」')
    }
  }
}

// ---------- 三、不管他 ----------
{
  let state = travel(game.start(1).state, 'loc:swamp_dead_tree')
  if (where(state) !== 'loc:swamp_dead_tree') problem('三：走不到沼泽·枯树')
  else {
    state = choose(menuOf(state, 'char:lost_traveler'), SIT, '在他旁边坐下', { want: 'success' })
    if (!has(state, 'he_told_you_the_fire(player)')) problem('三：问不出那一夜')
    else {
      state = travel(state, 'loc:inn')
      state = waitTicks(state, 18)
      state = travel(state, 'loc:swamp_dead_tree')
      if (!has(state, 'the_swamp_kept_the_lost_man(player)')) problem('三：见过面、走了、过了十几拍，他还在原地')
      else say('三：什么都没做，回来时树根底下只剩一只鞋。')

      state = travel(state, 'loc:witch_hut')
      if (!people(state).includes('char:witch')) problem('三：巫婆屋没有人')
      else {
        state = talk(state, 'char:witch')
        if (!has(state, 'witch_heard_the_swamp_kept_him(player)')) problem('三：沼泽收了人，巫婆那边一句话都没有')
        else say('三：莫尔佳说「沼泽收东西不打商量，也不还」。')
      }

      // 人都没了，就不能再跟巴托说“他还活着”
      state = travel(state, 'loc:city_inn')
      if (!people(state).includes('char:caravan_master')) problem('三：银冠城客栈没有巴托')
      else {
        const labels = game.choices(menuOf(state, 'char:caravan_master')).choices.map(choice => choice.label)
        if (labels.includes('告诉他沼泽里那个人还活着')) problem('三：人已经被沼泽留下了，巴托菜单里还留着「告诉他沼泽里那个人还活着」')
        else say('三：人被沼泽留下之后，「告诉他沼泽里那个人还活着」这一项不再出现。')
      }
    }
  }
}

// ---------- 四、失败路线 ----------
{
  let state = travel(game.start(1).state, 'loc:swamp_dead_tree')
  if (where(state) !== 'loc:swamp_dead_tree') problem('四：走不到沼泽·枯树')
  else {
    state = choose(menuOf(state, 'char:lost_traveler'), SIT, '在他旁边坐下', { want: 'failure' })
    if (!has(state, 'he_was_afraid_of_you(player)')) problem('四：问砸了，他那边没有任何变化')
    else say('四：先笑了，然后怕——这一问砸了。')

    // 失败之后还有别的路：给吃的、再问一次
    state = choose(menuOf(state, 'char:lost_traveler'), { action: 'give' }, '给东西')
    if (state) state = choose(state, { action: 'give' }, '一块黑面包')
    if (!has(state, 'he_ate_your_bread(player)')) problem('四：把面包给他，他没有收下（失败之后这条路也堵着）')

    state = choose(menuOf(state, 'char:lost_traveler'), SIT, '在他旁边坐下', { want: 'partial' })
    if (!has(state, 'he_told_you_half_the_fire(player)')) problem('四：只问出一半的路不通')
    else say('四：第二次只问出一半——「你别问了，你问这一句的时候跟他们中间有一个人像」。')

    state = choose(menuOf(state, 'char:lost_traveler'), SIT, '再问一遍那一夜', { want: 'success' })
    if (!has(state, 'he_told_you_the_fire(player)')) problem('四：一半之后再问一遍，仍然问不出完整的')
    else say('四：再问一遍，他把那一夜说完了。')

    state = choose(menuOf(state, 'char:lost_traveler'), WALK_OUT, '带他出沼泽', { want: 'partial' })
    if (!has(state, 'he_stopped_halfway(player)')) problem('四：带他走的那一步没有“停在半路”这一档')
    else if (!has(state, 'at(char:lost_traveler, loc:swamp_edge)')) problem('四：他停在半路，可位置没有挪')
    else say('四：只走到沼泽边上，他就坐下不动了。')

    state = travel(state, 'loc:swamp_edge')
    if (where(state) !== 'loc:swamp_edge') problem('四：走不到沼泽·边缘')
    else if (!people(state).includes('char:lost_traveler')) problem('四：沼泽边缘找不到他')
    else {
      state = talk(state, 'char:lost_traveler')
      if (!has(state, 'he_stopped_halfway(player)')) problem('四：在边缘跟他说话，他那边什么也没有')
      state = choose(menuOf(state, 'char:lost_traveler'), WALK_OUT, '带他出沼泽', { want: 'success' })
      if (!has(state, 'the_lost_man_came_back(player)')) problem('四：停在半路之后再劝一次，仍然带不出去')
      else say('四：停在半路的人，再劝一次还是带得出沼泽。')
    }

    state = travel(state, 'loc:city_inn')
    if (!people(state).includes('char:caravan_master')) problem('四：银冠城客栈没有巴托')
    else {
      state = choose(menuOf(state, 'char:caravan_master'), { action: 'ask_barto_about_the_man_he_left' }, '问他这一趟是不是少了人', { want: 'failure' })
      if (!has(state, 'bato_threw_you_out(player)')) problem('四：问砸了巴托，他那边没有任何变化')
      else say('四：问巴托问砸了，他把你轰回河边。')

      state = choose(menuOf(state, 'char:caravan_master'), { action: 'ask_barto_about_the_man_he_left' }, '问他这一趟是不是少了人', { want: 'success' })
      if (!has(state, 'bato_admitted_he_put_out_the_fire(player)')) problem('四：被轰出去之后再问，就问不出来了')
      else say('四：第二次问，他承认夜里火是他叫人压的。')

      state = choose(menuOf(state, 'char:caravan_master'), { action: 'tell_barto_the_man_is_alive' }, '告诉他沼泽里那个人还活着')
      if (!has(state, 'bato_knew_and_did_nothing(player)')) problem('四：告诉他那个人还活着，他没有反应')
      else say('四：他说「他手上有我的东西吗？没有？那就不是我的事」。')

      state = waitTicks(state, 1)
      if (!has(state, 'bato_put_the_man_on_the_account(player)')) problem('四：下一次见他，他把这件事忘了')
      else say('四：他把这件事记在账上——「人还在，鞋要重买」。')
    }
  }
}

// ---------- 五、树杈上那只鞋 ----------
{
  let state = travel(game.start(1).state, 'loc:swamp_dead_tree')
  if (where(state) !== 'loc:swamp_dead_tree') problem('五：走不到沼泽·枯树')
  else {
    let asked = askFear(state, 'char:lost_traveler', true)
    if (!asked) problem('五：问不出“你最近在担心什么”')
    else if (!asked.advanced) problem('五：问“怕什么”这一句没说完（advanced 是假的），后面的断言都不算')
    else if (!has(asked.state, 'he_told_you_about_the_shoe(player)')) problem('五：问“怕再看见那棵树”，他没有接上树杈上那只孩子鞋')
    else if (!/老何|树杈/.test(asked.text ?? '')) problem(`五：接上了，但不是这一格的话：${asked.text}`)
    else if (/也怕看不见它/.test(asked.text ?? '')) problem('五：还是那句复述——问完什么都没多出来')
    else say('五：问“怕再看见那棵树”，他先指树杈：那只孩子鞋不是他们那一队的，老何说这地方收过什么就挂出来给走过的人看。')

    asked = askFear(asked?.state ?? state, 'char:lost_traveler', true)
    if (!asked) problem('五：第二次问“怕什么”就问不出来了')
    else if (!has(asked.state, 'he_told_you_what_he_needs_to_leave(player)')) problem('五：问过树上的鞋，他仍然没说出自己缺什么才能走')
    else if (!/点数/.test(asked.text ?? '')) problem(`五：他说了缺什么，但没落到“这回点数会数到我”：${asked.text}`)
    else say('五：再问一次，他说缺的不只是鞋——是有人跟他说一句“这回点数会数到我”。')

    asked = askFear(asked?.state ?? state, 'char:lost_traveler', true)
    if (!asked) problem('五：第三次问“怕什么”就问不出来了')
    else if (!has(asked.state, 'he_has_nothing_more_to_say_about_the_tree(player)')) problem('五：说完了还在说，没有“没有了”这一收')
    else say('五：第三次问，他把话收住：树上的事、他缺什么都说了，只托你到客栈带一句出去。')

    state = leaveTalk(asked?.state ?? state)
    state = choose(menuOf(state, 'char:lost_traveler'), SIT, '在他旁边坐下', { want: 'success' })
    if (!has(state, 'he_told_you_his_night(player)')) problem('五：问过鞋之后，那一夜反而问不出了')
    else {
      state = choose(menuOf(state, 'char:lost_traveler'), WALK_OUT, '带他出沼泽', { want: 'success' })
      if (!has(state, 'the_lost_man_came_back(player)')) problem('五：知道了他缺什么，还是带不出去')
      else say('五：知道他缺什么之后带他走，他起来跟着你的鞋印出了沼泽。')
    }

    if (has(state, 'the_lost_man_came_back(player)')) {
      state = travel(state, 'loc:inn')
      const inn = askFear(state, 'char:lost_traveler', true)
      if (!inn) problem('五：到了客栈，问不出他怕什么')
      else if (/老何/.test(inn.text ?? '')) problem('五：在客栈里问，他把沼泽里那一大段又搬了一遍')
      else if (!has(inn.state, 'he_said_the_short_fear_at_the_inn(player)')) problem('五：客栈里这一问没人接（引擎只把问句复述一遍）')
      else if (!/看不见它/.test(inn.text ?? '')) problem(`五：客栈里这一问答的不是那句短话：${inn.text}`)
      else say('五：到了客栈，这一问回到短句——「怕再看见那棵树，也怕看不见它」；树杈上那只鞋的话只在沼泽里说得出来。')
    }
  }
}

// ---------- 六、商队旧营那页货单 ----------
{
  const PAGE = '说旧营那页货单的事'
  let state = travel(game.start(1).state, 'loc:city_inn')
  if (where(state) !== 'loc:city_inn') problem('六：走不到金鹿客栈')
  else if (!people(state).includes('char:caravan_master')) problem('六：金鹿客栈没有巴托')
  else {
    const before = game.choices(menuOf(state, 'char:caravan_master')).choices.map(choice => choice.label)
    if (before.includes(PAGE)) problem('六：还没读过那页货单，巴托菜单里就有这一项')
    else say('六：没读过那页纸，他菜单里没有这一项。')

    state = leaveTalk(state)
    state = travel(state, 'loc:caravan_old_camp')
    if (where(state) !== 'loc:caravan_old_camp') problem('六：走不到商队旧营')
    else {
      const menu = menuOf(state, 'item:caravan_manifest')
      const labels = menu ? game.choices(menu).choices.map(choice => choice.label) : []
      const read = menu && game.choices(menu).choices.find(choice => (choice.label ?? '').includes('读'))
      if (!read) problem(`六：那页货单没有「读」这一项，现在是：${labels.join(' / ')}`)
      else {
        const result = game.select(menu, read.id)
        state = result.state
        if (!has(state, 'read(player, item:caravan_manifest)')) problem('六：读了那页纸，世界没有记下 read(player, item:caravan_manifest)')
        else if (!/人自行离队/.test(result.text ?? '')) problem(`六：读了，但纸上那行小字没有出来：${result.text}`)
        else say('六：在旧营读到那页纸——八辆，前七辆对号，第八辆后面一道；底下另有一行写得齐的小字。')
      }
    }

    state = leaveTalk(state)
    state = travel(state, 'loc:city_inn')
    if (where(state) !== 'loc:city_inn') problem('六：从旧营走不回金鹿客栈')
    else if (!people(state).includes('char:caravan_master')) problem('六：回去时巴托不在客栈')
    else {
      const menu = menuOf(state, 'char:caravan_master')
      const labels = menu ? game.choices(menu).choices.map(choice => choice.label) : []
      if (!menu || !labels.includes(PAGE)) problem(`六：读过那页纸了，巴托菜单里还是没有这一项，现在是：${labels.join(' / ')}`)
      else {
        const told = pickLike(menu, PAGE)
        state = told.state
        if (!has(state, 'bato_answered_about_the_ledger_page(player)')) problem('六：把货单说给他听，他那边什么也没有落下')
        else if (!/八辆/.test(told.text ?? '') || !/勾了七个/.test(told.text ?? '')) problem(`六：他没按纸上的数说话：${told.text}`)
        else if (/是我写的|不是我写的/.test(told.text ?? '')) problem('六：他替纸上那行小字下了结论（谁写的应该留给玩家自己想）')
        else say('六：他只讲自己的车——「我的车八辆。勾了七个」，不讲那行小字是谁写的。')

        const again = game.choices(menuOf(state, 'char:caravan_master')).choices.map(choice => choice.label)
        if (again.includes(PAGE)) problem('六：把货单的事说过了，那一项还留着')
        else say('六：说过一次之后，那一项不再出现。')
      }
    }
  }
}

// ---------- 七、只点默认项的人 ----------
// 问「他怕什么」时，最后一个空的第一项是「直接问「什么」」，发出去的是 ?。
// 世界里的生成规则（voice_lost_traveler_fear）也盯着这个 ?——只写点名那条，
// 玩家点第一项听到的是生成的那句，我写的三段全藏在后面。这一趟只点第一项。
{
  // 认“这是不是我写的那句”靠**旁白开头**，不靠标点。生成那句只差一个逗号——
  // 拿 `/看不见就说明/` 当闸门很脆，而且它坏的方向是“放过 bug”（匹配不到 = 绿）。
  // 四段的旁白各不相同，也只属于这四段；旁白对不上就是没人接。
  const OPENING = {
    shoe: '（他没有马上答。他抬手指了指树杈。）',
    needs: '（他把那只鞋往脚上套了一下，又褪下来，摆在脚边。）',
    done: '（他想了想，摇头。）',
    inn: '（他看着那只鞋，没有抬头。）',
  }
  const opens = (run, which) => (run?.text ?? '').includes(OPENING[which])
  // 余量的直接证据：生成规则赢了会落 heard_what_they_fear。它不出现，才说明是我的规则接住的，
  // 而不是“生成的句子碰巧也排成这样”。具体度那一千分一旦被削薄，这条最先红。
  const generatedTookIt = state => game.view(state).facts.some(fact => fact.startsWith('heard_what_they_fear'))
  let state = travel(game.start(1).state, 'loc:swamp_dead_tree')
  if (where(state) !== 'loc:swamp_dead_tree') problem('七：走不到沼泽·枯树')
  else {
    let asked = askFear(state, 'char:lost_traveler', true)
    if (!asked) problem('七：默认问法问不出“你最近在担心什么”')
    else if (generatedTookIt(asked.state)) problem('七：默认问法被生成规则接走了（heard_what_they_fear）——具体度余量不够了')
    else if (!has(asked.state, 'he_told_you_about_the_shoe(player)')) problem('七：点默认项（?），他没接上树杈上那只鞋——听到的是生成的那句')
    else if (!opens(asked, 'shoe')) problem(`七：点默认项，听到的不是我写的那段（旁白对不上，多半是生成那句）：${asked.text}`)
    else if (!/老何|树杈/.test(asked.text ?? '')) problem(`七：点默认项，接上的不是这一段：${asked.text}`)
    else say('七：点默认项（问「什么」），他照样先指树杈——那一段没有藏在点名后面。')

    asked = askFear(asked?.state ?? state, 'char:lost_traveler', true)
    if (!asked) problem('七：第二次用默认问法问不出来')
    else if (!has(asked.state, 'he_told_you_what_he_needs_to_leave(player)')) problem('七：默认问法第二次，他没说出自己缺什么')
    else if (!opens(asked, 'needs')) problem(`七：默认问法第二次，听到的不是我写的那段：${asked.text}`)
    else if (!/点数/.test(asked.text ?? '')) problem(`七：默认问法第二次，没落到“这回点数会数到我”：${asked.text}`)
    else say('七：第二次点默认项，他说缺的不只是鞋，是那句“这回点数会数到我”。')

    asked = askFear(asked?.state ?? state, 'char:lost_traveler', true)
    if (!asked) problem('七：第三次用默认问法问不出来')
    else if (!has(asked.state, 'he_has_nothing_more_to_say_about_the_tree(player)')) problem('七：默认问法第三次，他没有把话收住')
    else if (!opens(asked, 'done')) problem(`七：默认问法第三次，听到的不是我写的那段：${asked.text}`)
    else if (!/没有了/.test(asked.text ?? '')) problem(`七：默认问法第三次，话没收住：${asked.text}`)
    else say('七：第三次点默认项，他把话收住，只托你到客栈带一句出去。')

    state = leaveTalk(asked?.state ?? state)
    state = choose(menuOf(state, 'char:lost_traveler'), SIT, '在他旁边坐下', { want: 'success' })
    state = choose(menuOf(state, 'char:lost_traveler'), WALK_OUT, '带他出沼泽', { want: 'success' })
    if (!has(state, 'the_lost_man_came_back(player)')) problem('七：默认问法走完，带他不出沼泽')
    else {
      state = travel(state, 'loc:inn')
      const inn = askFear(state, 'char:lost_traveler', true)
      if (!inn) problem('七：到了客栈，默认问法问不出他怕什么')
      else if (!has(inn.state, 'he_said_the_short_fear_at_the_inn(player)')) problem('七：客栈里点默认项，没人接（听到的是问句复述）')
      else if (!opens(inn, 'inn')) problem(`七：客栈里点默认项，听到的不是客栈那段：${inn.text}`)
      else say('七：客栈里点默认项，这一问回到短句——「在这儿它挂不着我」。')
    }
  }
}

// ---------- 八、渡口那句的时间 ----------
// r5：沼泽里那两声在渡口有「前天」和「前几天」两种说法（I10992161）。他自己那一夜说得很清楚：
// 「三天前的夜里，我起来解手……我喊了两声。」所以引子也得是三天前，别让玩家自己在心里数不上。
{
  const intro = arriveForFacts(game.start(1).state, 'loc:wharf_jetty', ['ferryman_said_someone_shouted(player)'], 6)
  if (where(intro.state) !== 'loc:wharf_jetty') problem('八：走不到渡口')
  else {
    const line = (intro.text ?? '').split('\n').find(text => text.includes('喊过两声'))
    if (!has(intro.state, 'ferryman_said_someone_shouted(player)')) problem('八：渡口没有那句引子')
    else if (!line) problem(`八：引子落了事实，但那一屏没有“喊过两声”这句：${intro.text}`)
    else if (/前天/.test(line)) problem(`八：引子说「前天夜里」——他自己那一夜是三天前，玩家会数不上：${line}`)
    else if (!/三天前/.test(line)) problem(`八：引子没有说清是哪一夜：${line}`)
    else say('八：引子是「三天前的夜里有人喊过两声」——和他自己那一夜对得上。')
  }
}

// ---------- 九、客栈里那句（离开局最近的一步） ----------
// a2 提的：审查台的玩家从开局一路走，走到沼泽要十二步，常常没到就被砍了。
// 所以三只鸦客栈里玛尔塔先说一句——两步入局，主线（照玩家走法）才有机会看见收场。
{
  const hook = arriveForFacts(game.start(1).state, 'loc:inn', ['marta_asked_you_to_look(player)'], 6)
  if (where(hook.state) !== 'loc:inn') problem('九：走不到三只鸦客栈')
  else if (!has(hook.state, 'marta_asked_you_to_look(player)')) problem('九：客栈里玛尔塔没有把沼泽那两声说出来（开局最近的那个入口）')
  else if (!/枯树/.test(hook.text ?? '')) problem(`九：她那句没有把地点指出来：${hook.text}`)
  else if (/前天|前几天|三天前/.test(hook.text ?? '')) problem(`九：她这一句报天数了——天数留给渡口那句「三天前」，一句里只放一个数：${hook.text}`)
  else say('九：开局两步入客栈，玛尔塔就说「沼泽那边有人喊过两声……路过那棵枯树，替我看一眼」——最近的入口在她嘴里。')

  // 一次性的：再站两拍不许重播
  const again = waitUntilFacts(hook.state, ['marta_asked_you_to_look(player)'], 2)
  if ((again.text ?? '').includes('替我看一眼')) problem('九：她又说了一遍——这一句不是一次性的')
}

console.log('支线「被留下的那个人」：')
for (const line of lines) console.log(`  · ${line}`)
if (problems.length) {
  console.log('\n问题：')
  for (const item of problems) console.log(`  · ${item}`)
  process.exitCode = 1
} else {
  console.log('\n三种收场与失败路线都走得通。')
}
