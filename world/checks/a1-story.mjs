// 主线能不能走通：脚本化地把整条链走一遍，不靠随机点击。
//
//   村子：跟小蒂打个招呼 → 听到“国王还睡着” → rumor 变 road（或更后）
//   城堡：问队长小本子 → 拿到 item:order_book → 王后门口的门就开了 → 进寝宫 → 打量国王
//   查原因：问神父静湖畔的旧约 → 玩家知道真相 → 走到 ending 阶段
//
// 这个检查只验“规则 + 主线条件”这条链子；走路本身（gate、挡路的敌人）是引擎和世界的事，
// 所以长距离直接把人挪过去，门口的开关照常走菜单。
//
//   node checks/a1-story.mjs

import { readFileSync } from 'node:fs'
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, whereIs } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
const problems = []
const log = []
const say = text => log.push(text)

let state = game.newGame(3)
const choices = () => game.handle({ op: 'choices', state })

let steps = 0
// 一路上的属性变化（a3 要的那个数：一条真线走下来涨了几次）
// 记的时候带上**在哪一段**：主线的成长点被某条替代路线绕过去，会被"别的段落也涨了一次"盖住，
// 只看总数就会假绿（a3 指出的：数对了不等于主线那几处还在）。
const growths = []
let section = '主线'
const inMain = () => growths.filter(item => item.section === '主线').length
const attrs = () => {
  const numbers = game.get(state).numbers ?? {}
  return Object.fromEntries(['strength', 'agility', 'wits', 'charm'].map(name => [name, numbers[`${name}(player)`] ?? 0]))
}
let lastAttrs = attrs()
/**
 * 换一局（story 里会用不同种子重开）：明确重取基线。
 * 以前这里是拿 `step <= 1` 去猜“是不是新开的一局”，结果新一局的**第一拍**要是正好涨了属性，
 * 那一次会被当成“重取基线”吞掉——「划了两次船，敏捷 2→3」就是这么从账上掉下去的（世界没变）。
 */
const restart = seed => {
  state = game.newGame(seed)
  lastAttrs = attrs()
  // 第一次开的那一局是主线（第 1~4 段走的就是它）；之后每次 restart 都是另开一局的旁证，
  // 它们的成长照样记，但不该顶替主线那几次。
  section = '别的段落'
}
const noteGrowth = () => {
  const now = attrs()
  for (const [name, value] of Object.entries(now)) {
    if (value === lastAttrs[name]) continue
    growths.push({ section, text: `${name} ${lastAttrs[name]}→${value}` })
  }
  lastAttrs = now
}

const pick = id => {
  steps++
  const answer = game.handle({ op: 'choose', state, choice: id })
  if (!answer || answer.error) { problems.push(`选 ${id} 失败：${answer?.error ?? '没有回答'}`); return null }
  state = answer.state
  noteGrowth()
  return answer
}

function teleport(place) {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' } // 挪地方等于重新站在路上，菜单/对话都收起来
  state = game.add(fresh)
  return true
}

/** 走到某人跟前（直接挪过去）、打开他的菜单、选说话。 */
function startTalking(target) {
  const at = whereIs(game.get(state), target)
  if (!at) { problems.push(`不知道 ${world.name(target)} 在哪`); return false }
  if (whereIs(game.get(state), PLAYER) !== at) teleport(at)
  const open = choices().choices.find(choice => choice.id === `open:${target}`)
  if (!open) { problems.push(`在 ${world.name(at)} 看不到 ${world.name(target)}`); return false }
  pick(open.id)
  const talk = choices().choices.find(choice => choice.label === '说话')
  if (!talk) { problems.push(`对 ${world.name(target)} 没有“说话”`); return false }
  pick(talk.id)
  return choices().mode === 'talk'
}

/** 按 draft 把一句话说完，返回带 said 的那个回答。 */
function speak(draft, label) {
  if (choices().mode !== 'talk') {
    const again = choices().choices.find(choice => choice.label === '说话')
    if (!again) { problems.push(`${label}：已经不在说话状态`); return null }
    pick(again.id)
  }
  for (const id of draft) {
    const available = choices()
    if (available.mode !== 'talk') { problems.push(`${label}：说到一半退出了对话`); return null }
    const choiceId = id ?? available.choices[0]?.id
    if (!choiceId || !available.choices.some(item => item.id === choiceId)) {
      problems.push(`${label}：这个空没有 ${choiceId}`)
      return null
    }
    const answer = pick(choiceId)
    if (!answer) return null
    if (answer.said !== undefined) return answer
  }
  problems.push(`${label}：这句话没说完`)
  return null
}

const goodbye = () => {
  for (let guard = 0; guard < 6; guard++) {
    const menu = choices()
    if (menu.mode === 'walk') return
    const cancel = menu.choices.at(-1)
    if (!cancel) return
    pick(cancel.id)
  }
}

const known = secret => game.get(state).facts.includes(`knows(player, ${secret})`)

// ---- 1. 村子：打个招呼就听说国王的事 ----
say('—— 村子 ——')
if (!startTalking('char:child_ti')) problems.push('找不到小蒂')
else {
  const heard = speak(['t:greet', 'p:greet.where', null], '跟小蒂打招呼')
  if (heard) {
    const stage = game.get(state).stage
    say(`跟小蒂打招呼，阶段：${stage}`)
    if (stage === 'rumor') problems.push('打了招呼主线还停在 rumor——国王的事没说出来')
    if (!(heard.replies ?? []).some(reply => reply.sentence.includes('asleep(char:king)'))) {
      problems.push('打招呼后没人说出“国王还睡着”')
    }
  }
  goodbye()
}

const beforeMeasureStep = game.get(state).step
// ---- 1.5 随时能看到自己的数值（主人明确要的） ----
say('—— 看看自己 ——')
{
  const opened = choices().choices.find(choice => choice.id === 'measure')
  if (!opened) problems.push('走路菜单里没有「看看自己」——玩家看不到自己的数值')
  else {
    const answer = pick(opened.id)
    const text = String(answer?.text ?? '')
    say(text.split('\n').filter(Boolean).slice(0, 2).join(' / '))
    for (const word of ['力气', '手快', '脑子', '嘴']) {
      if (!text.includes(word)) problems.push(`「看看自己」里没有「${word}」`)
    }
    if (!/\d/.test(text)) problems.push('「看看自己」里没有一个数字')
    // 看一眼不该算一拍：数值检查不该花掉世界的一段时间
    const step = game.get(state).step
    if (step !== beforeMeasureStep) problems.push(`「看看自己」花掉了一拍（${beforeMeasureStep} → ${step}）`)
  }
}

// ---- 2. 城堡：队长的本子 → 王后门口 → 寝宫 ----
say('—— 城堡 ——')
// 分段测试从听过小本子的局面起跑；点名后的交接仍走玩家菜单。
game.rememberNames(game.get(state), world.word('secret:order_book'))
if (!startTalking('char:captain')) problems.push('找不到队长洛德')
else {
  const answer = speak(['t:ask', 'p:ask.know', 'w0:char:captain', 'w1:secret:order_book'], '问队长小本子')
  say(`队长回话：${(answer?.replies ?? []).map(reply => reply.sentence).join(' / ') || '（没有）'}`)
  const holds = game.get(state).facts.includes('holder(item:order_book, player)')
  say(`问过队长之后，本子在玩家手上：${holds}`)
  if (!holds) problems.push('问了队长，他没把本子交出来')
  goodbye()
}

if (game.get(state).facts.includes('holder(item:order_book, player)')) {
  teleport('loc:queen_chamber_door')
  const north = choices().choices.find(choice => choice.id === 'move:north')
  if (!north) problems.push('王后门前没有往北的出口')
  else {
    pick(north.id)
    const place = whereIs(game.get(state), PLAYER)
    say(`从王后门前往北，到了 ${world.name(place)}`)
    if (place !== 'loc:king_chamber') problems.push('拿着本子也进不了国王寝宫')
    const open = choices().choices.find(choice => choice.id === 'open:char:king')
    if (!open) problems.push('寝宫里看不到国王')
    else {
      pick(open.id)
      const look = choices().choices.find(choice => choice.label.startsWith('打量'))
      if (!look) problems.push('国王的菜单里没有“打量”')
      else {
        pick(look.id)
        const stage = game.get(state).stage
        say(`打量过睡着的国王，阶段：${stage}`)
        if (!['cause', 'ending'].includes(stage)) problems.push(`打量国王之后阶段还是 ${stage}`)
      }
    }
  }
}

// ---- 3. 查原因：神父说出旧约 ----
say('—— 查原因 ——')
if (!startTalking('char:old_priest')) problems.push('找不到老神父')
else {
  // 现在他只在你“请他开口”之后才说（魅力 9；成/勉强/败 三档都开口，代价不同）
  // 先退出对话：这个动作挂在祭坛上（place:0），不在说话菜单里
  goodbye()
  const plead = choices().choices.find(choice => /请他开口/.test(choice.label))
  const answer = plead ? pick(plead.id) : null
  if (!plead) problems.push('神父那儿没有「请他开口」')
  if (answer?.text) say(`请他开口：${String(answer.text).split('\n').filter(Boolean).slice(-2).join(' / ')}`)
  if (game.get(state).facts.includes('priest_hesitates(player)') && known('secret:kings_sleep')) {
    problems.push('神父只说了一半，追问前却已经知道了完整原因')
  }
  // 他开口之后，再问他湖边的旧约——这时那条坦白规则才成立（也才有“想通了”的成长）
  game.rememberNames(game.get(state), world.word('secret:lake_bargain'))
  startTalking('char:old_priest')
  const reply = speak(['t:ask', 'p:ask.know', 'w0:char:old_priest', 'w1:secret:lake_bargain'], '求他开口之后再问旧约')
  say(`神父回话：${(reply?.replies ?? []).map(item => item.sentence).join(' / ') || '（没有）'}`)
  say(`问过神父之后，玩家知道了真相：${known('secret:kings_sleep')}，阶段：${game.get(state).stage}`)
  if (!known('secret:kings_sleep')) problems.push('神父说了旧约，但玩家没有“知道国王为什么不醒”')
  // 现在“问出原因”只到查原因（method）这一段；还要去问女巫“怎么解”，才进 ring。
  if (!['method', 'ring', 'ending'].includes(game.get(state).stage)) problems.push(`问过神父之后阶段还是 ${game.get(state).stage}`)
  goodbye()
}

// ---- 3.5 问怎么解：女巫只肯说一句免费的，剩下的要“求她先开口”（掷骰） ----
say('—— 问怎么解 ——')
if (!startTalking('char:witch')) problems.push('找不到女巫')
else {
  // 对话只给一句免费的；解法要从动作里出（或做完人骨支线）
  goodbye()

  // 「求她先开口」挂在巫婆屋这间屋子身上（trait: witch_door），不是女巫本人
  teleport(whereIs(game.get(state), 'char:witch'))
  const beg = choices().choices.find(choice => choice.action === 'beg_witch' || /求她先开口/.test(choice.label))
  if (!beg) problems.push('巫婆屋里没有「求她先开口」')
  else {
    const answer = pick(beg.id)
    say(`求她先开口：${(answer?.text ?? '').split('\n').filter(Boolean).at(-1) ?? '（没有）'}`)
    if (game.get(state).facts.includes('witch_set_you_a_task(player)')) {
      if (choices().choices.some(choice => /求她先开口/.test(choice.label))) problems.push('女巫派活后还能重复掷骰')
      for (const item of ['item:witch_bowl', 'item:witch_salt']) {
        const open = choices().choices.find(choice => choice.id === `open:${item}`)
        if (!open) { problems.push(`巫婆屋里拿不到 ${world.name(item)}`); break }
        pick(open.id)
        const take = choices().choices.find(choice => choice.action === 'take' || /拿起|捡起/.test(choice.label))
        if (!take) { problems.push(`菜单里没有拿取 ${world.name(item)} 的选项`); break }
        pick(take.id)
        if (choices().mode !== 'walk') pick('cancel')
      }
      for (const label of ['往那只碗里放一撮盐', '把碗端回去']) {
        const action = choices().choices.find(choice => choice.label === label)
        if (!action) { problems.push(`巫婆屋里没有「${label}」`); break }
        pick(action.id)
      }
    }
    const known = game.get(state).facts.includes('knows(player, secret:ritual_cure)')
    say(`求过之后，玩家知道怎么解了：${known}，阶段：${game.get(state).stage}`)
    if (!known) problems.push('求了女巫，主线测试没有得知解法')
    if (!['ring', 'ending'].includes(game.get(state).stage)) problems.push(`求过女巫之后阶段还是 ${game.get(state).stage}`)
  }
}

// ---- 4. 了结：把银戒指交给水下的东西 ----
say('—— 了结 ——')
{
  const fresh = game.get(state)
  fresh.facts = fresh.facts.filter(fact => !fact.startsWith('holder(item:silver_ring, '))
  fresh.facts.push('holder(item:silver_ring, player)')
  fresh.ui = { mode: 'walk' }
  state = game.add(fresh)
  // 给东西要在菜单里点，不进对话
  const spiritAt = whereIs(game.get(state), 'char:lake_spirit')
  if (spiritAt) teleport(spiritAt)
  const opened = choices().choices.find(choice => choice.id === 'open:char:lake_spirit')
  if (!opened) problems.push('找不到水下的东西')
  if (opened) {
    pick(opened.id)
    const give = choices().choices.find(choice => choice.label === '给东西')
    if (!give) problems.push('水下的东西的菜单里没有“给东西”')
    else {
      pick(give.id)
      const ring = choices().choices.find(choice => choice.id === 'pick:item:silver_ring' || choice.label.includes('戒指'))
      if (!ring) problems.push('给东西的下一层没有银戒指')
      else {
        pick(ring.id)
        const facts = game.get(state).facts
        const reachedEndingStage = facts.includes('stage(story:main, stage:ending)')
        say(`戒指交出去之后：ending 有没有 ${facts.includes('ending(story:main, ending:king_wakes)')}，`
          + `主线进到“了结”这一段 ${reachedEndingStage}，国王还睡着 ${facts.includes('asleep(char:king)')}`)
        if (!facts.includes('ending(story:main, ending:king_wakes)')) problems.push('戒指给了水下的东西，但没有触发 ending:king_wakes')
        if (!reachedEndingStage) problems.push('结局事实设上了，但主线阶段没有进到 ending（玩家看不到结局那段话）')
        if (facts.includes('asleep(char:king)')) problems.push('国王醒了，但 asleep(char:king) 还在')
      }
    }
  }
}

// ---- 5. 另一局：什么都不知道就往西走（走开那种结局）----
say('—— 另一局：走到西关界碑 ——')
{
  restart(9)
  // 找一条真正走进去的路：界碑的邻居，然后从那儿往界碑走一格（走一格才算一拍，tick 才会跑）
  const target = 'loc:west_boundary'
  let approach = null
  for (const [id, thing] of world.things) {
    for (const [direction, value] of Object.entries(thing.exits ?? {})) {
      const to = typeof value === 'string' ? value : value?.to
      if (to === target) approach = { from: id, direction }
    }
  }
  if (!approach) problems.push('找不到通往西关界碑的路')
  else {
    teleport(approach.from)
    const move = choices().choices.find(choice => choice.id === `move:${approach.direction}`)
    if (!move) problems.push(`从 ${world.name(approach.from)} 走不到界碑`)
    else {
      pick(move.id)
      const place = whereIs(game.get(state), PLAYER)
      const facts = game.get(state).facts
      const reachedEnding = facts.includes('stage(story:main, stage:ending)')
      say(`走到 ${world.name(place)}、还不知道真相：ending(walked_away) 有没有 ${facts.includes('ending(story:main, ending:walked_away)')}，主线进到“了结”这一段 ${reachedEnding}`)
      if (!facts.includes('ending(story:main, ending:walked_away)')) problems.push('走到界碑也没触发 ending:walked_away')
      if (!reachedEnding) problems.push('走开的结局设上了，但主线阶段没有进到 ending')
    }
  }
}

// ---- 5.5 第五个结局：从一条支线走到的（知道规矩 + 一根骨头 → 水下石阶）----
say('—— 另一局：把旧约断了 ——')
{
  restart(11)
  {
    // 走到这一步的前提是支线：女巫说了规矩、手里有一根骨头。
    // 这里把这两件事直接放上（其余四段结局的走法也是这样：只验“接上了没有”）。
    const fresh = game.get(state)
    fresh.facts.push('knows(player, secret:contract_terms)')
    fresh.facts.push('holder(item:bone, player)')
    fresh.ui = { mode: 'walk' }
    state = game.add(fresh)
  }
  teleport('loc:lake_steps')
  const ritual = choices().choices.find(choice => String(choice.label).includes('照着规矩做'))
  if (!ritual) problems.push('静湖·水下石阶：知道规矩又拿着骨头，菜单里却没有「照着规矩做」')
  else {
    pick(ritual.id)
    const facts = game.get(state).facts
    const reachedEnding = facts.includes('stage(story:main, stage:ending)')
    say(`断了旧约之后：ending(the_bargain_cancelled) 有没有 ${facts.includes('ending(story:main, ending:the_bargain_cancelled)')}，主线进到“了结”这一段 ${reachedEnding}，骨头留在石阶上 ${facts.includes('at(item:bone, loc:lake_steps)')}`)
    if (!facts.includes('ending(story:main, ending:the_bargain_cancelled)')) problems.push('照着规矩做完了，但没有触发 ending:the_bargain_cancelled')
    if (!reachedEnding) problems.push('断约的结局设上了，但主线阶段没有进到 ending')
    if (facts.includes('holder(item:bone, player)')) problems.push('骨头放下了，但 holder(item:bone, player) 还在')
  }
}
// ---- 6. 另外两种结局：王印换主、把真相卖给总管 ----
for (const [ending, setup] of [
  ['new_ruler', { target: 'char:steward', item: 'item:royal_seal' }],
  ['secret_kept', null],
]) {
  say(`—— 另一局：${ending} ——`)
  restart(11)
  if (setup) {
    // 真路：王印在世界的某个地方（塔顶/夜里的屋子），玩家得自己走到那儿拿起来，不是直接塞进手里。
    const sealAt = whereIs(game.get(state), setup.item)
    if (!sealAt) problems.push('世界里找不到王印放在哪')
    else {
      teleport(sealAt)
      const openedSeal = choices().choices.find(choice => choice.id === `open:${setup.item}`)
      if (!openedSeal) problems.push(`在 ${world.name(sealAt)} 看不到王印`)
      else {
        pick(openedSeal.id)
        const take = choices().choices.find(choice => choice.label === '拿起')
        if (!take) problems.push('王印的菜单里没有“拿起”')
        else {
          pick(take.id)
          const got = game.get(state).facts.includes(`holder(${setup.item}, player)`)
          say(`在 ${world.name(sealAt)} 拿起了王印：${got ? '拿到了' : '没拿到'}`)
          if (!got) problems.push('拿起了王印，但没到玩家手上')
        }
      }
    }
    teleport(whereIs(game.get(state), setup.target))
    const opened = choices().choices.find(choice => choice.id === `open:${setup.target}`)
    if (!opened) problems.push(`找不到 ${world.name(setup.target)}`)
    else {
      pick(opened.id)
      const give = choices().choices.find(choice => choice.label === '给东西')
      if (!give) problems.push(`${world.name(setup.target)} 的菜单里没有“给东西”`)
      else {
        pick(give.id)
        const item = choices().choices.find(choice => choice.label.includes('王印') || choice.id.includes('royal_seal'))
        if (!item) problems.push('给东西的下一层没有王印')
        else {
          pick(item.id)
          const facts = game.get(state).facts
          const reached = facts.includes('stage(story:main, stage:ending)')
          say(`王印交给${world.name(setup.target)}之后：ending(new_ruler) 有没有 ${facts.includes('ending(story:main, ending:new_ruler)')}，`
            + `主线进到“了结”这一段 ${reached}`)
          if (!facts.includes('ending(story:main, ending:new_ruler)')) problems.push('王印交了，但没有触发 ending:new_ruler')
          if (!reached) problems.push('王印的结局设上了，但主线阶段没有进到 ending')
        }
      }
    }
  } else {
    // 把“我知道国王为什么不醒”告诉总管
    if (!startTalking('char:steward')) problems.push('找不到总管')
    else {
      const fresh = game.get(state)
      fresh.facts.push('knows(player, secret:kings_sleep)')
      state = game.add(fresh)
      speak(['t:tell', 'p:tell.know', 'w0:player', 'w1:secret:kings_sleep'], '告诉总管真相')
      const facts = game.get(state).facts
      const reached = facts.includes('stage(story:main, stage:ending)')
      say(`把真相告诉总管之后：ending(secret_kept) 有没有 ${facts.includes('ending(story:main, ending:secret_kept)')}，`
        + `paid_off 有没有 ${facts.includes('paid_off(player)')}，主线进到“了结”这一段 ${reached}`)
      if (!facts.includes('ending(story:main, ending:secret_kept)')) problems.push('把真相告诉总管，但没有触发 ending:secret_kept')
      if (!reached) problems.push('卖真相的结局设上了，但主线阶段没有进到 ending')
      goodbye()
    }
  }
}

// ---- 7. 夜路：白天厨房门过不去，站到天黑就能上塔梯 ----
say('—— 另一局：等天黑走进塔梯 ——')
{
  restart(13)
  teleport('loc:castle_kitchen_door')
  const daylightNorth = choices().choices.find(choice => choice.id === 'move:north')
  const before = choices().mode
  if (!daylightNorth) problems.push('厨房门那儿根本没有往北的出口')
  else {
    const step = pick(daylightNorth.id)
    const still = whereIs(game.get(state), PLAYER) === 'loc:castle_kitchen_door'
    // 整段（不是第一行）：第一行往往只是“你往北走到了…”，后面的“这里有人”才是内容。
  say(`白天往北：${(step?.text ?? '').split('\n').filter(Boolean).join(' / ') || '（没反应）'}；还在原地 ${still}`)
    if (!still) problems.push('白天就能从厨房门上塔梯，夜里那道 gate 没起作用')
  }
  const trySideDoor = () => {
    const door = choices().choices.find(choice => choice.id === 'open:item:lock')
    if (!door) { problems.push('厨房门外找不到城堡侧门'); return null }
    pick(door.id)
    const open = choices().choices.find(choice => choice.label === '打开')
    if (!open) { problems.push('城堡侧门没有「打开」'); pick('cancel'); return null }
    const answer = pick(open.id)
    pick('cancel')
    return answer
  }
  const daytimeDoor = trySideDoor()
  if (daytimeDoor && (daytimeDoor.step || game.get(state).facts.includes('open(item:lock)'))) {
    problems.push('白天无钥匙也打开了城堡侧门')
  }
  let waited = 0
  while (!game.get(state).facts.includes('night(world)') && waited < 30) {
    const wait = choices().choices.find(choice => choice.label.includes('站一会儿') || choice.id.startsWith('wait'))
    if (!wait) { problems.push('没有“在这儿站一会儿”这个选项'); break }
    pick(wait.id)
    waited++
  }
  say(`站了 ${waited} 拍，夜了吗：${game.get(state).facts.includes('night(world)')}`)
  const nighttimeDoor = trySideDoor()
  if (!nighttimeDoor?.step || !game.get(state).facts.includes('open(item:lock)')) {
    problems.push('入夜后还是无钥匙打不开城堡侧门')
  }
  say(`城堡侧门开门尝试 2 次：${daytimeDoor?.text ?? ''} / ${nighttimeDoor?.text ?? ''}`)
  const nightNorth = choices().choices.find(choice => choice.id === 'move:north')
  if (!nightNorth) problems.push('天黑了厨房门还是没有往北的出口')
  else {
    pick(nightNorth.id)
    const place = whereIs(game.get(state), PLAYER)
    say(`天黑了再往北：到了 ${world.name(place)}`)
    if (place !== 'loc:castle_tower_stairs') problems.push('天黑了也上不了塔梯')
  }
  void before
}

// ---- 8. 第二条门路：把真相说破给王后，她自己让开 ----
say('—— 另一局：王后的门（第二条路） ——')
{
  restart(17)
  teleport('loc:queen_chamber_door')
  const blockedNorth = choices().choices.find(choice => choice.id === 'move:north')
  if (!blockedNorth) problems.push('王后门前没有往北的出口')
  else {
    pick(blockedNorth.id)
    const still = whereIs(game.get(state), PLAYER) === 'loc:queen_chamber_door'
    say(`没有本子、也没有人情，往北：还在原地 ${still}`)
    if (!still) problems.push('什么都没做就能进国王寝宫，王后门那道 gate 没起作用')
  }
  const fresh = game.get(state)
  fresh.facts.push('knows(player, secret:kings_sleep)')
  state = game.add(fresh)
  if (!startTalking('char:queen')) problems.push('找不到王后')
  else {
    speak(['t:tell', 'p:tell.know', 'w0:player', 'w1:secret:kings_sleep'], '把真相说给王后')
    const facts = game.get(state).facts
    say(`说破之后：queen_lets_you_in 有没有 ${facts.includes('queen_lets_you_in(player)')}`)
    if (!facts.includes('queen_lets_you_in(player)')) problems.push('把真相说给王后，她却没有让路')
    goodbye()
    const north = choices().choices.find(choice => choice.id === 'move:north')
    if (!north) problems.push('王后让路之后门前还是没有往北的出口')
    else {
      pick(north.id)
      const place = whereIs(game.get(state), PLAYER)
      say(`让路之后再往北：到了 ${world.name(place)}`)
      if (place !== 'loc:king_chamber') problems.push('王后让路了，但门还是过不去')
    }
  }
}

// ---- 9. 支线的奖励要真的能用：捡起烧了一半的信 → 给玛尔塔 → 后堂的床出现“睡一觉” ----
say('—— 另一局：那半张信换来的床 ——')
{
  restart(19)
  const letterAt = whereIs(game.get(state), 'item:burnt_letter')
  if (!letterAt) problems.push('世界里找不到那半张烧了的信')
  else {
    teleport(letterAt)
    const openedLetter = choices().choices.find(choice => choice.id === 'open:item:burnt_letter')
    if (!openedLetter) problems.push(`在 ${world.name(letterAt)} 看不到那半张信`)
    else {
      pick(openedLetter.id)
      const take = choices().choices.find(choice => choice.label === '拿起')
      if (!take) problems.push('那半张信看得见、拿不起来（缺 portable）')
      else {
        pick(take.id)
        const got = game.get(state).facts.includes('holder(item:burnt_letter, player)')
        say(`在半张信那儿：拿起来了吗 ${got}`)
        if (!got) problems.push('拿起了那半张信，却没到玩家手上')
      }
    }
  }
  teleport(whereIs(game.get(state), 'char:innkeeper'))
  if (!startTalking('char:innkeeper')) problems.push('找不到玛尔塔')
  else {
    // 给东西要退出对话、用菜单
    goodbye()
    const opened = choices().choices.find(choice => choice.id === 'open:char:innkeeper')
    pick(opened.id)
    const give = choices().choices.find(choice => choice.label === '给东西')
    if (!give) problems.push('玛尔塔的菜单里没有“给东西”')
    else {
      pick(give.id)
      const item = choices().choices.find(choice => choice.id === 'pick:item:burnt_letter')
      if (!item) problems.push('给东西的下一层没有那半张信')
      else {
        pick(item.id)
        const facts = game.get(state).facts
        say(`交给玛尔塔之后：can_rest_at 有没有 ${facts.includes('can_rest_at(char:innkeeper, player)')}`)
        if (!facts.includes('can_rest_at(char:innkeeper, player)')) problems.push('支线做完了，但床还是不能用')
      }
    }
    teleport('loc:inn_back')
    const bed = choices().choices.find(choice => choice.id === 'open:item:inn_bed')
    if (!bed) problems.push('后堂没有那张床')
    else {
      pick(bed.id)
      const sleep = choices().choices.find(choice => choice.label.includes('睡'))
      say(`床上有“睡一觉”吗 ${Boolean(sleep)}`)
      if (!sleep) problems.push('支线做完了，床还是只给“打量”')
      else {
        const before = { ...game.get(state).numbers }
        pick(sleep.id)
        const after = game.get(state).numbers
        const advanced = (after['day(world)'] ?? 0) > (before['day(world)'] ?? 0)
        say(`睡了一觉：第 ${before['day(world)']} 天 ${before['hour(world)']} 点 → 第 ${after['day(world)']} 天 ${after['hour(world)']} 点`)
        if (!advanced) problems.push('睡了一觉，天数没有往前跳')
      }
    }
  }
}

// ---- 3.06 站着 60 拍：世界会动，而主线那道门不会自己开 ----
// `road` → `castle` 的条件是 `been(player, loc:city_gate_*)`——**玩家得自己走到城里**。
// 所以站着等永远停在 road：**世界自己在动，而主线那道门是玩家推开的。**
say('—— 站着 60 拍 ——')
{
  restart(1)
  const before = new Set(game.get(state).facts)
  let beats = 0
  for (let i = 0; i < 60; i++) {
    const wait = choices().choices.find(choice => String(choice.id).startsWith('wait'))
    if (!wait) break
    pick(wait.id)
    beats++
  }
  const after = new Set(game.get(state).facts)
  const stageNow = [...after].find(fact => fact.startsWith('stage(story:main,')) ?? '(没有阶段)'
  const fresh = [...after].filter(fact => !before.has(fact))
  say(`${beats} 拍没动：${stageNow}；新事实 ${fresh.length} 条`)
  if (!fresh.length) problems.push('站着 60 拍，世界一点也没变')
  if (!stageNow.includes('stage:road')) problems.push(`站着 60 拍把主线推到了 ${stageNow}——主线那道门不该自己开`)
}

// **结局写好了但没有接到路上**：`content/story.json` 里写了这个结局，
// 而 `story/base.json` 里没有一条阶段会因为它的 `ending(...)` 往前走。
//
// 形状就是第五个结局接进来时那种：**内容写了、`arrive_text` 也有人认，
// 而阶段那一头没写——于是它永远只是数据。**
{
  const design = JSON.parse(readFileSync(new URL('../content/story.json', import.meta.url), 'utf8'))
  const story = JSON.parse(readFileSync(new URL('../story/base.json', import.meta.url), 'utf8'))
  const reachable = new Set()
  for (const stage of story.stages ?? []) {
    for (const condition of stage.next_when ?? []) {
      const spelled = String(condition.fact ?? '')
      const found = /ending\(story:main,\s*(ending:[a-z_]+)\)/.exec(spelled)
      if (found) reachable.add(found[1])
    }
  }
  const orphanEndings = (design.endings ?? []).map(ending => ending.id).filter(id => !reachable.has(id))
  console.log(`\n结局写好了但没有接到路上：${orphanEndings.length} 条（定义了，而阶段不会因为它往前走）`)
  for (const id of orphanEndings) console.log(`  · ${id}`)
}
// ---- 3.05 世界不等玩家 ----
// 新 DIRECTION：**主线自己在发生**。玩家什么都不做，站在开局那一格光等，
// 消息该自己传开、该有人自己到——以前这件事靠 `idle` 把人往回拉，现在靠世界钟。
say('—— 什么都不做，站着等 ——')
{
  restart(1)
  const before = new Set(game.get(state).facts)
  let beats = 0
  for (let i = 0; i < 30; i++) {
    const wait = choices().choices.find(choice => String(choice.id).startsWith('wait'))
    if (!wait) break
    pick(wait.id)
    beats++
  }
  const after = new Set(game.get(state).facts)
  const stageNow = [...after].find(fact => fact.startsWith('stage(story:main,')) ?? '(没有阶段)'
  const fresh = [...after].filter(fact => !before.has(fact) && !fact.startsWith('at('))
  say(`${beats} 拍没动：${stageNow}；新事实 ${fresh.length} 条`)
  if (!fresh.length) problems.push('站着不动 30 拍，世界一点也没变——主线没有在自己发生')
  if (stageNow === 'stage(story:main, stage:rumor)') {
    problems.push('站着不动 30 拍还停在 rumor——消息没有自己传开')
  }
}
// ---- 3.6 重复做同一件事只涨一次 ----
// a2 给动作的 add 加了 once；这条验它真的只生效一次（不然“蹚五次水，腿就神了”）。
say('—— 同一件事做两次 ——')
{
  restart(2)
  const boatAt = whereIs(game.get(state), 'item:ferry_boat')
  if (!boatAt) problems.push('世界里找不到渡船')
  else {
    teleport(boatAt)
    const agility = () => game.get(state).numbers['agility(player)'] ?? 0
    const before = agility()
    let rowed = 0
    for (let round = 0; round < 2; round++) {
      // 划过去之后船跟着人到了对岸；挪到船现在在的地方，再划一次（往回划）
      if (round > 0) teleport(whereIs(game.get(state), 'item:ferry_boat'))
      const open = choices().choices.find(choice => choice.id === 'open:item:ferry_boat')
      if (!open) break
      pick(open.id)
      const row = choices().choices.find(choice => /划/.test(choice.label))
      if (!row) break
      pick(row.id)
      rowed++
    }
    const after = agility()
    say(`划了 ${rowed} 次船：敏捷 ${before} → ${after}`)
    // **先证明这条断言真的验到了**：只划一次的话，它测的不是“重复”。
    if (rowed < 2) problems.push(`只划了 ${rowed} 次船——这条断言没验到“重复”，它测的是一次`)
    if (rowed >= 2 && after - before > 1) problems.push(`划了两次船，敏捷涨了 ${after - before} 点——once 没生效`)
  }
}
// ---- 3.7 道谢不该复述礼物 ----
// a3 抓到的：给黑面包，格里姆回的是「他把硬币翻过来看反面」。
// 而 thanks 层自己的说明写着：**道谢时对方已经知道收到了什么**。
// 这条只有真给一次才看得见——静态读文本，每一句都语法通顺。
say('—— 给东西时的道谢 ——')
{
  restart(23)
  teleport(whereIs(game.get(state), 'char:ferryman'))
  const opened = choices().choices.find(choice => choice.id === 'open:char:ferryman')
  const gift = opened ? (pick(opened.id), choices().choices.find(choice => /给东西/.test(choice.label))) : null
  if (!gift) problems.push('格里姆的菜单里没有“给东西”')
  else {
    pick(gift.id)
    const bread = choices().choices.find(choice => String(choice.id).includes('item:bread'))
    if (!bread) problems.push('手上没有黑面包，给不了')
    else {
      const answer = pick(bread.id)
      const last = String(answer?.text ?? '').split('\n').filter(Boolean).slice(-1)[0] ?? ''
      say(`给面包：${last.slice(0, 60)}`)
      // 判据：**不能提到玩家没给的那样东西**。给面包说“硬币”是错，说“面包”没错。
      for (const word of ['铜币', '硬币', '银币']) {
        if (last.includes(word)) problems.push(`给的是黑面包，他回的话里却提到「${word}」——他说的不是手上那样东西`)
      }
      if (!game.get(state).facts.includes('ferries_free(player)')) problems.push('给了面包，他却没有让玩家免费过河')
    }
  }
}

for (const line of log) console.log(line)
for (const problem of problems.slice(0, 10)) console.log(`  断点：${problem}`)
// 每次都把“验了多少”打出来：错数字比错结论容易看出来。
console.log(`走了 ${steps} 拍、记了 ${log.length} 行。`)
console.log(growths.length ? `一路上属性涨了 ${growths.length} 次（主线 ${inMain()} 次）：${growths.map(item => item.text).join('，')}` : '一路上属性一次都没涨。')
// 下限：今天真线是 2 次。**掉下去就是“某条路被关掉、挂在它身上的成长也没了”**——
// 那种消失不会让任何单条检查变红，只有这个数会掉。
// 但只看总数会被别的段落盖住（划船那一拍也涨），所以**主线这一段自己至少要有一次**：
// 主线的成长点要是被某条替代路线绕过去了，总数照样够，那是假绿（a3 指出）。
const GROWTH_FLOOR = 2
if (!growths.length) problems.push('走完一整条主线，属性一次都没涨')
else if (growths.length < GROWTH_FLOOR) problems.push(`一路上属性只涨了 ${growths.length} 次，比下限 ${GROWTH_FLOOR} 少——有成长点跟着某条路一起消失了`)
if (growths.length && !inMain()) problems.push('这一趟的成长全在别的段落里，主线这一段一次都没涨——主线的成长点被某条替代路线绕过去了')
console.log(problems.length ? `${problems.length} 个断点。` : '主线这一段是通的。')
process.exitCode = problems.length ? 1 : 0
