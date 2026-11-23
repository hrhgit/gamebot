import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/characters.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const specs = {
  smith_wants_the_whetstone: { who: 'char:smith', item: 'item:whetstone', lock: 'smith_saw_the_whetstone',
    text: '（她伸手把那块磨刀石要过去，翻过来看了一眼中间那个凹。）这块比我这块还熟。（她把石头放在腿边，没还。）篱笆根底下那块是我的——你在哪儿捡的？' },
  watchman_reads_the_broken_bolt: { who: 'char:watchman', item: 'item:broken_bolt', lock: 'watchman_saw_the_bolt',
    text: '（他看见你手里那支断弩箭，把本子合上了。）这不是弓手的，是墙上的。（他往城墙那边偏了偏下巴。）角楼底下有人试过箭，试完不收。' },
  priest_turns_the_marked_tile: { who: 'char:old_priest', item: 'item:marked_tile', lock: 'priest_saw_the_tile',
    text: '（他把那块碎瓦接过去，用拇指摸那个字的笔画。）是半个。（他翻过来看背面。）年志上记过这种刻法，后来那页被人裁了。你在哪儿捡的？' },
  hunter_smells_the_resin: { who: 'char:hunter', item: 'item:pine_resin', lock: 'hunter_saw_the_resin',
    text: '（他捏了捏那块松脂，凑到鼻子底下。）北边那棵倒的。（他把松脂还给你。）松脂裹虫，虫不烂。老猎人收这个顶灯。' },
  ferryman_knows_the_rope_end: { who: 'char:ferryman', item: 'item:rope_end', lock: 'ferryman_saw_the_rope_end',
    text: '（他看见那段绳头，伸手把结翻过来。）这结是我打的。（他看了你一眼。）去年有人借我的绳去桥上拴东西，说第二天还——绳头就是这么剪下来的。' },
  frog_asks_for_the_reed_whistle: { who: 'char:swamp_frog', item: 'item:reed_whistle', lock: 'frog_saw_the_whistle',
    text: '（他盯着你手里那段苇子看了一会儿。）这是我做的。去年灌水的时候丢的。（他伸手又收回去。）不还也行。别在这儿吹——这声音会把泥里的东西叫上来。' },
}
for (const rule of data.rules) {
  const spec = specs[rule.id]
  if (!spec) continue
  rule.who = spec.who
  rule.meaning = `他看见你手上那件东西（${spec.item}）`
  rule.when = { saw: '$who: look(on=$self)' }
  rule.if = [{ fact: `holder(${spec.item}, player)` }, { fact: `not ${spec.lock}($self)` }]
  rule.then = [
    { say: '{tell nod: holder(item:x, player)}'.replace('item:x', spec.item).replace('holder(item:x', `holder(${spec.item}`), to: 'player', text: spec.text },
    { now: `${spec.lock}($self)` },
  ]
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('六条重写')
