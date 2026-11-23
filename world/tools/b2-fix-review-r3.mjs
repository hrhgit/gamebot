// 审查（第 11 次）三条：
// ① ④「劝他回去」的玩家拿不到字条 → 王后门口只剩"求她让开"一条，一旦掷失败就没路了。
//    补一个动作：他走过来了、自己走进来的，洛德也肯替这个人写一行字。
// ② 他临走托付「替我盖上一块石头」，洼地却没有对应的动作 → 补「掀开石头，把碗拿出来，压上一块石头」。
// ③ 他已经站在外庭，打量却还是林子里那套（在削木棍）→ 补一条只在外庭生效的 hands 文案。
import { readFileSync, writeFileSync } from 'node:fs'

const behavePath = 'behaviors/branch_deserter.json'
const doc = JSON.parse(readFileSync(behavePath, 'utf8'))

doc.actions.ask_him_to_vouch_for_the_returned_man = {
  meaning: '沃自己走回来之后，请洛德在门口替这个人写一行字（④ 这条路原来拿不到字条）',
  shown_when: {
    all: [
      { fact: 'wal_went_back(player)' },
      { fact: 'not holder(item:captain_note, player)' },
    ],
  },
  changes: [],
  text: '「他走过来了。」洛德把本子合上。「自己走进来的，没有人押。（他看了你一会儿。）你要是上不去，我可以写一行字——就写在『此人办成了一件事』底下。」',
  event: '$actor: ask_him_to_vouch_for_the_returned_man(on=$target)',
}

doc.actions.cover_the_bowl = {
  meaning: '他走后托付的那句话：把碗从石头底下拿出来，替他压上一块石头',
  shown_when: { fact: 'wal_went_back(player)' },
  changes: [{ now: 'covered_the_bowl(player)' }],
  text: '（碗还在。碗底贴着土，里面落了一层灰。）\n（你把它拿出来，倒扣在旁边那块扁石头上，再压了一块石头上去。压得很稳，风掀不动。）',
  event: '$actor: cover_the_bowl(at=$here)',
}

doc.traits.deserters_camp.menu.push({ label: '掀开石头，把那只碗拿出来', does: 'cover_the_bowl' })
const captainMenu = doc.traits.captain_post.menu
const atSpeak = captainMenu.findIndex(one => one.does === 'ask_the_captain_to_speak_for_you')
captainMenu.splice(atSpeak + 1, 0, { label: '请他在门口替这个人写一行字', does: 'ask_him_to_vouch_for_the_returned_man' })

writeFileSync(behavePath, JSON.stringify(doc, null, 2) + '\n', 'utf8')

const rulePath = 'rules/branch_deserter.json'
const rules = JSON.parse(readFileSync(rulePath, 'utf8'))
const noteRule = rules.rules.find(one => one.id === 'captain_writes_a_note_for_the_door')
const copy = JSON.parse(JSON.stringify(noteRule))
copy.id = 'captain_writes_a_note_for_the_returned_man'
copy.meaning = '沃自己走回来之后：洛德也肯替他写一行字，不带任何"欠你一次"的意思'
copy.when = { saw: '$who: ask_him_to_vouch_for_the_returned_man(on=$self)' }
copy.then[0].text = '（他从本子上撕下一角，写了三行。写完把纸压平。）\n「你上去的时候把这张给门口那个人。」他说。「他看了一眼就知道是我写的。」'
rules.rules.splice(rules.rules.findIndex(one => one.id === 'captain_writes_a_note_for_the_door') + 1, 0, copy)

rules.rules.push({
  id: 'hands_deserter_in_the_yard',
  meaning: '他站在外庭的时候：不再削木棍了（林子里那套打量文案在这里不对）',
  who: 'char:deserter',
  when: { look: '$who: look(at=$self)' },
  if: [{ fact: 'at(char:deserter, loc:castle_outer)' }],
  then: [{ say: '{look: at(char:deserter, loc:castle_outer)}', to: '$who', text: '（他坐在台阶边上，两只手放在膝盖上，手背上有一道绳子勒过的红。他没有在削东西——那截木头不在他手上。）', narration: true }],
})

rules.rules.push({
  id: 'wal_in_the_yard_after_the_bowl',
  meaning: '替他压过碗之后再在外庭打招呼：他知道你去了',
  who: 'char:deserter',
  when: { heard: '{greet: $what}' },
  if: [{ fact: 'covered_the_bowl(player)' }, { fact: 'wal_went_back(player)' }],
  then: [{ say: '{greet nod: $what}', to: 'player', text: '（他抬头看你。）碗压上了？（你点头。）那就行了。风大，别让石头滚下去。' }],
})

writeFileSync(rulePath, JSON.stringify(rules, null, 2) + '\n', 'utf8')
console.log('加了两条动作、两条规则，外庭的打量有自己的一套了')
