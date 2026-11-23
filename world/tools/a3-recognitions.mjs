import { readFileSync, writeFileSync } from 'node:fs'
// 1) story 里第五个结局的走法，改成规则里真正能走通的那条
const storyFile = 'content/story.json'
const story = JSON.parse(readFileSync(storyFile, 'utf8'))
for (const ending of story.endings) {
  if (ending.id !== 'ending:the_bargain_cancelled') continue
  ending.how = '从女巫那儿知道解约的规矩，也知道湖边那笔旧约，把银戒指放在湖边的平石上——不喊，也不许愿。约就自己了结了。'
  ending.needs = ['item:silver_ring', 'at(player, loc:lake_altar)', 'knows(player, secret:ritual_cure)', 'knows(player, secret:lake_bargain)']
}
writeFileSync(storyFile, JSON.stringify(story, null, 2) + '\n', 'utf8')
// 2) 东西被认出来：六条"他看见你手上那件东西"的问候
const rulesFile = 'rules/characters.json'
const rules = JSON.parse(readFileSync(rulesFile, 'utf8'))
const recognitions = [
  { id: 'smith_wants_the_whetstone', who: 'char:smith', item: 'item:whetstone', lock: 'smith_saw_the_whetstone',
    text: '（她伸手要那块磨刀石，翻过来看了一眼中间那个凹。）这块石头比我那块还熟。（她把石头放在自己腿边，没还——）你从哪儿捡的？篱笆根底下？那是我的。' },
  { id: 'watchman_reads_the_broken_bolt', who: 'char:watchman', item: 'item:broken_bolt', lock: 'watchman_saw_the_bolt',
    text: '（他看见你手里那支断弩箭，把本子合上了。）这不是弓手的——是墙上的。（他指了一下城墙那边）角楼底下试过箭，试完不收。这一支断得早，没上过弦。' },
  { id: 'priest_turns_the_marked_tile', who: 'char:old_priest', item: 'item:marked_tile', lock: 'priest_saw_the_tile',
    text: '（他把碎瓦接过去，用拇指摸那个字的笔画。）是半个。（他翻过来看背面。）年志上有一页记过这么刻的字——后来那页被人裁了。你在哪儿捡的？' },
  { id: 'hunter_smells_the_resin', who: 'char:hunter', item: 'item:pine_resin', lock: 'hunter_saw_the_resin',
    text: '（他捏了捏那块松脂，凑到鼻子底下。）北边那棵倒的。（他把松脂还给你。）松脂裹虫，虫不烂——林子里的老猎人都收这个，留着顶灯。' },
  { id: 'ferryman_knows_the_rope_end', who: 'char:ferryman', item: 'item:rope_end', lock: 'ferryman_saw_the_rope_end',
    text: '（他看见那段绳头，伸手把结翻过来。）这结是我打的。（他看了你一眼。）去年有人借我的绳子去桥上拴东西，说第二天还——绳头就是这么剪下来的。' },
  { id: 'frog_asks_for_the_reed_whistle', who: 'char:swamp_frog', item: 'item:reed_whistle', lock: 'frog_saw_the_whistle',
    text: '（他盯着你手里那段苇子看了一会儿。）吹一下。（等你吹完，他点点头。）这是我做的。去年灌水的时候丢的。（他伸出手）还我？不还也行，别在这儿吹——这声音会把泥里的东西叫上来。' },
]
let added = 0
for (const entry of recognitions) {
  if (rules.rules.some(rule => rule.id === entry.id)) continue
  rules.rules.push({
    id: entry.id,
    meaning: `他认出玩家手上那件东西（${entry.item}）`,
    who: entry.who,
    when: { heard: '{greet: $what}' },
    if: [
      { fact: `holder(${entry.item}, player)` },
      { fact: `not ${entry.lock}($self)` },
    ],
    then: [
      { say: '{greet nod: $what}', to: 'player', text: entry.text },
      { now: `${entry.lock}($self)` },
    ],
  })
  added++
}
writeFileSync(rulesFile, JSON.stringify(rules, null, 2) + '\n', 'utf8')
console.log(`story 改了第五个结局的走法；加了 ${added} 条认东西的规则`)
