// 审查 r2 的三处修正：
// ① 手上只有名册、他还不信你时，也能把那一页按到他面前（原来说明写的顺序反了，卡住玩家）；
// ② 他真挪到深处之后，洼地得留一条能跟着走的痕，不然玩家以为线没触发；
// ③ 沃自己走回来之后，洛德那两句要能**点得到**（原来只在打招呼里出现，玩家常常听不到）。
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'behaviors/branch_deserter.json'
const doc = JSON.parse(readFileSync(path, 'utf8'))

doc.actions.press_the_page_on_him = {
  meaning: '手里有名册那一页、他还不信你：把纸按到他面前（**不需要信任**，比「递给他看」硬）',
  shown_when: {
    all: [
      { fact: 'holder(item:roster_page, player)' },
      { fact: 'not wals_trusts(player)' },
      { fact: 'not wals_saw_his_name(player)' },
      { fact: 'not wal_settled(player)' },
    ],
  },
  changes: [{ now: 'wals_saw_his_name(player)' }],
  text: '（他没接。你把纸按在他膝盖上。）\n（他低下头，看了很久。看到第七行的时候，手指停住了。）\n「这是我。」\n（他没有把纸还给你，也没有抬头。）「你从哪儿弄来的。」',
  event: '$actor: press_the_page_on_him(on=$target)',
}

doc.actions.follow_the_trail = {
  meaning: '他挪走之后，洼地的火边留下一条能跟着走的痕（不然玩家以为这条线没触发）',
  shown_when: { fact: 'moved_deeper(player)' },
  changes: [],
  text: '（火是凉的。灰被人扒开过，又照原样盖上。从火边往北，草一段一段倒下去，像有人跪着爬过去。）\n（北边过了兽径又折向东。）',
  event: '$actor: follow_the_trail(at=$here)',
}

doc.actions.ask_the_captain_how_he_ll_write_it = {
  meaning: '沃自己走回来之后：问他打算把这一笔记成什么（原来只在打招呼里说，玩家常常听不到）',
  shown_when: { fact: 'wal_went_back(player)' },
  changes: [],
  text: '「今年冬天不用派人了。」他说。「他自己走进来的——从北门，白天，没有藏。」\n（他把本子翻开，又合上。）「名册上那一行我划了，可『归营』两个字不该是我写的。」\n「我在外庭站了六年，头一回不知道该把一件事记在哪一栏。」',
  event: '$actor: ask_the_captain_how_he_ll_write_it(on=$target)',
}

const insertAfter = (menu, label, entry) => {
  const at = menu.findIndex(one => one.label === label)
  if (at < 0) throw new Error('菜单里没有：' + label)
  menu.splice(at + 1, 0, entry)
}

insertAfter(doc.traits.deserter_at_bay.menu, '把这一页纸递给他看',
  { label: '把那一页纸按在他面前', does: 'press_the_page_on_him' })
doc.traits.deserters_camp.menu.push({ label: '顺着压倒的草看', does: 'follow_the_trail' })
insertAfter(doc.traits.captain_post.menu, '「你为什么把我记下来？」',
  { label: '「这一笔你打算怎么记？」', does: 'ask_the_captain_how_he_ll_write_it' })

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n', 'utf8')
console.log('加了三个动作：press_the_page_on_him / follow_the_trail / ask_the_captain_how_he_ll_write_it')
