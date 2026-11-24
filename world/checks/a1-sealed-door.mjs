// 南街·钉死的门：门口两只靴子，门板上几颗钉子，两个住得近的人各说一半。
//
//   node checks/a1-sealed-door.mjs
//
// 一、在门前站一会儿：靴子是进去之前脱的（鞋头冲门），钉子是弯腰、站在原地、一颗一颗往里送的。
// 二、玛尔塔知道那间住的是谁——一个接生的女人；钉门的是她儿子，钉完在门口坐了三天。
// 三、老柯看得懂那几颗钉子——不是木匠钉的，站在门外隔着门板敲，敲一下停一停。
//
// 判据：**一件事分给两个知道的人，各一半。** 玛尔塔知道"是谁"，老柯知道"怎么钉的"；
// 没有一个人替玩家下结论——他得自己把两半对上。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, addFact } from '../engine/model.mjs'

const game = await createGame()
const problems = []
const lines = []
const say = text => lines.push(text)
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
const back = state => {
  for (let i = 0; i < 8 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}
const go = (state, place, ...extra) => {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  for (const fact of extra) addFact(fresh, fact)
  return game.add(fresh)
}
const greet = (state, who) => {
  let current = choose(state, who).state
  for (const step of ['说话', 't:greet']) current = choose(current, step).state
  const template = choices(current).find(choice => String(choice.id).startsWith('p:'))
  if (template) current = choose(current, template.id).state
  const word = choices(current).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
  const answer = choose(current, word.id)
  return { state: back(answer.state), text: answer.text ?? '' }
}

let state = game.newGame(331)

// 一、门前
{
  state = go(state, 'loc:south_lane_w1')
  const step = choose(state, '在这儿站一会儿')
  state = step.state
  if (!has(state, 'you_looked_at_the_sealed_door(player)')) problems.push('一：在门前站了一拍，世界没有记下"他看过这扇门"')
  if (!/靴子/.test(step.text ?? '')) problems.push('一：那一拍没有写到门口那两只靴子')
  else if (!/鞋头/.test(step.text ?? '')) problems.push('一：写了靴子，却没写它们是冲着门的（进去之前脱的）')
  else console.log('一、门前那两只靴子：鞋头冲着门，是进去之前脱下来摆好的；钉子都往右斜，钉的人弯着腰一颗一颗送。')
}

// 二、玛尔塔
{
  state = go(state, 'loc:inn')
  const talk = greet(state, 'open:char:innkeeper')
  state = talk.state
  if (!has(state, 'martha_told_you_about_the_nailed_door(char:innkeeper)')) problems.push('二：跟玛尔塔打招呼，她没说那间住的是谁')
  else if (!talk.text.includes('接生')) problems.push(`二：她说了，却没提到那是个接生的女人：${talk.text.split('\n').slice(1).join(' ')}`)
  else console.log('二、玛尔塔：那间住的是个接生的女人，村里一半的孩子是她接的；钉门的是她儿子，钉完在门口坐了三天。')
}

// 三、老柯
{
  state = go(state, 'loc:inn_back')
  const talk = greet(state, 'open:char:old_soldier')
  state = talk.state
  if (!has(state, 'old_soldier_read_the_nails(char:old_soldier)')) problems.push('三：跟老柯打招呼，他没有读那几颗钉子')
  else if (!talk.text.includes('斜')) problems.push(`三：他读了，却没说到"钉子往同一个方向斜"：${talk.text.split('\n').slice(1).join(' ')}`)
  else console.log('三、老柯：钉子不是木匠钉的——站在门外、隔着门板往里敲，敲一下停一停。不是怕吵到屋里，是怕屋里听见他停了。')
}

// ---------- 四、礼拜堂门后那束草：讨药的人没回来拿另一半 ----------
{
  let state = game.newGame(351)
  state = go(state, 'loc:chapel')
  const bundle = choices(state).find(choice => /草/.test(String(choice.label)))
  if (!bundle) problem(`四：小礼拜堂门后没有那束草：${choices(state).map(choice => choice.label).join(' / ')}`)
  else {
    let current = choose(state, bundle.id).state
    const look = choices(current).find(choice => String(choice.label) === '打量')
    if (!look) problem(`四：那束草打不开也打量不了：${choices(current).map(choice => choice.label).join(' / ')}`)
    else {
      const answer = choose(current, look.id)
      current = back(answer.state)
      if (!has(current, 'you_looked_at_the_herb_bundle(player)')) problem('四：打量那束草，世界没有记下')
      else if (!String(answer.text ?? '').includes('红线')) problem(`四：那一拍没写出夹在草里的那截红线：${String(answer.text ?? '').split('\n').slice(1).join(' ')}`)
      else {
        say('四、礼拜堂门后那束草：扎法是提着走的（拦腰扎住、留出提手），草里夹着一小截红线，挂钩上的灰积了一层。')
        // 布兰在祭坛那一格，不在礼拜堂（两格之间要走一步）
        current = go(current, 'loc:chapel_altar')
        let talk = choose(current, 'open:char:old_priest').state
        for (const step of ['说话', 't:greet']) talk = choose(talk, step).state
        const template = choices(talk).find(choice => String(choice.id).startsWith('p:'))
        if (template) talk = choose(talk, template.id).state
        const word = choices(talk).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
        const said = choose(talk, word.id)
        current = back(said.state)
        if (!has(current, 'priest_said_who_asked_for_the_herbs(char:old_priest)')) problem('四：把草的事说给布兰听，他没说那是谁讨的')
        else if (!said.text.includes('没回来')) problem(`四：他说了，却没说到「她没回来」：${said.text.split('\n').slice(1).join(' ')}`)
        else say('四、布兰：去年入秋有个女人来讨驱虫的草，他给了一半，说好回来拿另一半——她没回来。')
      }
    }
  }
}

// ---------- 五、老柯把两半对上：来讨草的就是那家的女人 ----------
{
  let state = go(game.newGame(352), 'loc:inn_back', 'priest_said_who_asked_for_the_herbs(char:old_priest)', 'martha_told_you_about_the_nailed_door(char:innkeeper)')
  let current = choose(state, 'open:char:old_soldier').state
  for (const step of ['说话', 't:greet']) current = choose(current, step).state
  const template = choices(current).find(choice => String(choice.id).startsWith('p:'))
  if (template) current = choose(current, template.id).state
  const word = choices(current).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
  const answer = choose(current, word.id)
  state = back(answer.state)
  if (!has(state, 'old_soldier_put_the_herbs_and_the_door_together(char:old_soldier)')) problem('五：两边都问过之后，老柯没有把这两件事对上')
  else if (!answer.text.includes('药还没拿回来')) problem(`五：他对上了，却没说出「药还没拿回来」：${answer.text.split('\n').slice(1).join(' ')}`)
  else say('五、老柯：来讨草的就是那家的女人；门钉死那天她儿子在客栈门口坐了一天，只说了一句「药还没拿回来」——那一半草还挂在礼拜堂门后。')
}

console.log(lines.join('\n'))
if (problems.length) {
  console.log('\n还有这些没做到：')
  for (const item of problems) console.log(' -', item)
  process.exit(1)
}
console.log('\n一扇钉死的门：靴子、钉子、两个住得近的人各说一半；再加上礼拜堂门后那半束没人来取的草——三张嘴才拼出一件事。')
