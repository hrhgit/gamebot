// 支线「被留下的那个人」：三种收场 + 一条失败路线，全部从开局按玩家的走法走。
//
//   一、带他回去：沼泽·枯树坐下问出那一夜 → 问他商队里还有没有别人 → 带他出沼泽 → 客栈里玛尔塔端来热的
//   二、只把话带回来：问出那一夜 → 回客栈告诉玛尔塔 → 她去城里 → 巴托那边一句冷话 → 人还是被沼泽留下了
//   三、不管他：问出那一夜就走开，过十四拍再回枯树 → 树根底下只剩一只鞋 → 巫婆那边有人提起
//   四、失败路线：先问不出（他怕）→ 再问只问出一半 → 带他出沼泽只走到边缘 → 再劝一次仍然带得出去；
//       另外巴托那边问不出来、被轰出去，也还有别的入口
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

function travel(state, place, budget = 600) {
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

    state = waitForPerson(state, 'char:old_soldier', 'loc:inn')
    if (people(state).includes('char:old_soldier')) {
      state = talk(state, 'char:old_soldier')
      if (!has(state, 'old_soldier_noticed_the_soup(player)')) problem('一：同在客栈的老柯没有提起那碗热的')
      else say('一：老柯说「十五年，她只给要死的人端热的」。')
    }

    state = travel(state, 'loc:wharf_jetty')
    if (!people(state).includes('char:ferryman')) problem('一：渡口没有格里姆')
    else {
      state = talk(state, 'char:ferryman')
      if (!has(state, 'ferryman_heard_about_the_man_from_the_swamp(player)')) problem('一：渡口没有人说起那个走出来的泥人')
      else say('一：格里姆说「走进去的多，走出来的少」。')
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

        state = waitForPerson(state, 'char:innkeeper', 'loc:inn')
        if (people(state).includes('char:innkeeper')) {
          state = talk(state, 'char:innkeeper')
          if (!has(state, 'marta_went_to_find_barto(player)')) problem('二：她听过之后没有关店去城里')
          else say('二：她关店去了城里——不是去吵，是去问那一夜是谁点的头。')
        }
      }

      state = travel(state, 'loc:city_inn')
      if (!people(state).includes('char:caravan_master')) problem('二：银冠城客栈没有巴托')
      else {
        state = talk(state, 'char:caravan_master')
        if (!has(state, 'bato_has_nothing_to_say_to_marta(player)')) problem('二：玛尔塔去过之后，巴托那边还是原来那句话')
        else say('二：巴托说「你回去告诉她，路不通」。')

        // 人还在沼泽里：他只肯在账上记一笔，不肯派人去
        state = choose(menuOf(state, 'char:caravan_master'), { action: 'tell_barto_the_man_is_alive' }, '告诉他沼泽里那个人还活着')
        if (!has(state, 'bato_knew_and_did_nothing(player)')) problem('二：告诉他那个人还活着，他那边什么也没落下')
        else {
          state = talk(state, 'char:caravan_master')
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

      state = talk(state, 'char:caravan_master')
      if (!has(state, 'bato_put_the_man_on_the_account(player)')) problem('四：下一次见他，他把这件事忘了')
      else say('四：他把这件事记在账上——「人还在，鞋要重买」。')
    }
  }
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
